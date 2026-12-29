/**
 * A+ engine acceptance tests. Builds real PPTX / DOCX / PDF fixtures, runs the
 * production extraction + analysis + offline generation + quality-control code
 * on them, and checks coverage, structure and answer-key integrity.
 * (AI-provider calls are exercised in the browser; this covers the pipeline
 * around them with the offline engine.)
 */
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";

import { analyzeDocument } from "../src/lib/aplus/analyze.ts";
import {
  extractForAplus,
  ExtractError,
  linesFromItems,
  validateUpload,
  parseDocxXml,
} from "../src/lib/aplus/extract.ts";
import { buildTermPool, offlineChunk } from "../src/lib/aplus/offline.ts";
import { parseModelJson, pickArray } from "../src/lib/aplus/aplus.server.ts";
import {
  dropOfflineFields,
  mergeChunkResult,
  offlineFieldsOf,
  pool,
  sleep,
  sleepUnlessAborted,
  withRetry,
  withTimeout,
} from "../src/lib/aplus/concurrency.ts";
import {
  applyOptionOrder,
  balanceDifficulty,
  buildReport,
  cleanCards,
  cleanQuestions,
  collectMaterials,
  difficultyCounts,
  isValueAnswer,
  mulberry32,
  normaliseQuestion,
  normalizeClozeAnswer,
  preserveRedactedAplusExam,
  preserveRedactedFillBlanks,
  questionIssue,
  redactStudentAplusExam,
  redactStudentStudySetData,
  sameValue,
  shuffleQuestion,
  stripRefs,
  tidyNotes,
} from "../src/lib/aplus/validate.ts";

let passed = 0;
const ok = (name) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

/* ── Fixture builders ─────────────────────────────────────── */

const TOPICS = [
  [
    "Network Fundamentals",
    [
      [
        "A router",
        "is a network device that forwards data packets between computer networks based on IP addresses",
      ],
      [
        "A switch",
        "is a device that connects hosts within one local network and forwards frames using MAC addresses",
      ],
      [
        "Bandwidth",
        "refers to the maximum rate of data transfer across a given network path in bits per second",
      ],
    ],
  ],
  [
    "Data Link Layer",
    [
      [
        "Framing",
        "is the process of encapsulating network layer packets into frames with headers and trailers",
      ],
      [
        "Error detection",
        "means identifying corrupted bits in a received frame using a checksum or CRC value",
      ],
      [
        "A MAC address",
        "is a unique hardware identifier assigned to a network interface card by its manufacturer",
      ],
    ],
  ],
  [
    "Network Layer",
    [
      [
        "Routing",
        "is the process of selecting the best path for packets across interconnected networks",
      ],
      [
        "Subnetting",
        "is the practice of dividing an IP network into smaller logical subnetworks to improve efficiency",
      ],
      [
        "NAT",
        "is a technique that maps private IP addresses to a public address to conserve address space",
      ],
    ],
  ],
  [
    "Transport Layer",
    [
      [
        "TCP",
        "is a connection oriented protocol that provides reliable ordered delivery using acknowledgements",
      ],
      [
        "UDP",
        "is a connectionless protocol that sends datagrams without guaranteeing delivery or ordering",
      ],
      [
        "Flow control",
        "means regulating the sender's rate so a slow receiver is not overwhelmed with data",
      ],
    ],
  ],
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function slideXml(title, bullets, extras = "") {
  const para = (t, lvl = 0) => `<a:p><a:pPr lvl="${lvl}"/><a:r><a:t>${esc(t)}</a:t></a:r></a:p>`;
  return `<?xml version="1.0"?><p:sld xmlns:a="a" xmlns:p="p"><p:cSld><p:spTree>
<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody>${para(title)}</p:txBody></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:txBody>${bullets.map((b) => para(b)).join("")}</p:txBody></p:sp>
${extras}</p:spTree></p:cSld></p:sld>`;
}

function buildPptx(slides) {
  const files = {};
  slides.forEach((s, i) => {
    files[`ppt/slides/slide${i + 1}.xml`] = strToU8(slideXml(s.title, s.bullets, s.extras));
    if (s.notes) {
      files[`ppt/notesSlides/notesSlide${i + 1}.xml`] = strToU8(
        `<p:notes xmlns:a="a" xmlns:p="p"><a:p><a:r><a:t>${esc(s.notes)}</a:t></a:r></a:p></p:notes>`,
      );
      files[`ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`] = strToU8(
        `<Relationships><Relationship Id="rId1" Target="../slides/slide${i + 1}.xml"/></Relationships>`,
      );
    }
  });
  return zipSync(files);
}

function deckFor(n) {
  const slides = [];
  let chapter = 0;
  while (slides.length < n) {
    const [name, defs] = TOPICS[chapter % TOPICS.length];
    chapter++;
    slides.push({
      title: `Chapter ${chapter}: ${name}`,
      bullets: [`Overview of ${name}`, "Learning objectives for this unit"],
    });
    for (const [base, def] of defs) {
      if (slides.length >= n) break;
      const term = chapter > TOPICS.length ? `${base} (unit ${chapter})` : base;
      slides.push({
        title: `${term}`,
        bullets: [`${term} ${def} in unit ${chapter}.`, `Remember how ${term} relates to ${name}.`],
        notes: `Lecturer note on ${term}.`,
      });
    }
  }
  return slides.slice(0, n);
}

function docxParagraph(text, style) {
  return `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t>${esc(text)}</w:t></w:r></w:p>`;
}

function buildDocx(blocks) {
  const body = blocks.join("");
  return zipSync({
    "word/document.xml": strToU8(
      `<?xml version="1.0"?><w:document xmlns:w="w" xmlns:wp="wp"><w:body>${body}</w:body></w:document>`,
    ),
  });
}

/** Minimal valid PDF; each page is text lines or nothing (scanned). */
function buildPdf(pages) {
  const objs = [];
  const add = (s) => objs.push(s) && objs.length;
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
  );
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pages.forEach((lines, i) => {
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
    );
    const stream = lines.length
      ? `BT /F1 12 Tf 50 740 Td 16 TL ${lines.map((l) => `(${l.replace(/[()\\]/g, "\\$&")}) Tj T*`).join(" ")} ET`
      : "q 612 0 0 792 0 0 cm Q"; // image-only page: no text operators
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

const asFile = (bytes, name) => new File([bytes], name);
const legacy = async () => "";

/** Same pipeline the browser engine runs, minus AI calls. */
function pipeline(text) {
  const analysis = analyzeDocument(text);
  const pool = buildTermPool(analysis.chunks);
  const rng = mulberry32(7);
  const results = {};
  for (const c of analysis.chunks) results[c.key] = offlineChunk(c, pool, rng);
  const cards = cleanCards(analysis.chunks.flatMap((c) => results[c.key].cards));
  const qs = cleanQuestions(analysis.chunks.flatMap((c) => results[c.key].questions));
  const questions = balanceDifficulty(qs.kept, rng).map((q) => shuffleQuestion(q, rng));
  const notes = new Set(
    analysis.chunks.filter((c) => results[c.key].notes).map((c) => c.chapterId),
  );
  const report = buildReport({
    analysis,
    results,
    cards: cards.kept,
    questions,
    notesChapters: notes,
    removed: { cards: cards.removed, questions: qs.removed },
    verified: { questions: 0, confirmed: 0, flagged: 0 },
  });
  return { analysis, results, cards: cards.kept, questions, report };
}

function checkIntegrity(label, r, { minChapters = 1 } = {}) {
  const { analysis, cards, questions, report } = r;
  assert.ok(
    analysis.chapters.length >= minChapters,
    `${label}: expected ≥${minChapters} chapters, got ${analysis.chapters.length}`,
  );
  assert.equal(
    report.sourcePct,
    100,
    `${label}: source coverage ${report.sourcePct}% (must be 100)`,
  );
  assert.ok(cards.length > 0, `${label}: no flashcards`);
  assert.ok(questions.length > 0, `${label}: no exam questions`);
  for (const ch of report.coverage)
    assert.ok(ch.notes, `${label}: chapter "${ch.title}" has no notes`);
  for (const q of questions) {
    if (q.type === "mcq" || q.type === "scenario") {
      assert.equal(
        new Set(q.options).size,
        q.options.length,
        `${label}: duplicate options in "${q.question}"`,
      );
      assert.equal(
        q.options[q.correctIndex],
        q.answer,
        `${label}: answer key mismatch after shuffle in "${q.question}"`,
      );
      assert.equal(q.options.length, 4);
    }
    assert.ok(q.explanation.length > 10, `${label}: missing explanation`);
  }
  const norm = (s) => s.toLowerCase();
  // Matching questions share a generic title, so their pairs are part of what they ask.
  const asked = (q) => norm(q.question + JSON.stringify(q.pairs ?? ""));
  assert.equal(
    new Set(questions.map(asked)).size,
    questions.length,
    `${label}: duplicate questions`,
  );
  assert.equal(
    new Set(cards.map((c) => norm(c.front))).size,
    cards.length,
    `${label}: duplicate flashcards`,
  );
}

/* ── 1. Short PowerPoint ──────────────────────────────────── */
console.log("\n[1] Short PowerPoint lecture (12 slides)");
{
  const f = asFile(buildPptx(deckFor(12)), "networks-lecture.pptx");
  const x = await extractForAplus(f, { legacyFallback: legacy });
  assert.equal(x.unitCount, 12);
  assert.match(x.text, /--- \[Slide 12 of 12\] ---/);
  assert.match(x.text, /Speaker notes: Lecturer note on/);
  ok("extracts all 12 slides with speaker notes");
  const r = pipeline(x.text);
  checkIntegrity("short pptx", r, { minChapters: 1 });
  ok(
    `generated ${r.analysis.chapters.length} chapter(s), ${r.cards.length} cards, ${r.questions.length} questions, 100% coverage`,
  );
}

/* ── 2. Large PowerPoint (past the old 60-slide cap) ──────── */
console.log("\n[2] Large PowerPoint lecture (150 slides)");
{
  const f = asFile(buildPptx(deckFor(150)), "big-course.pptx");
  const x = await extractForAplus(f, { legacyFallback: legacy });
  assert.equal(x.unitCount, 150, "old extractor truncated at 60 slides");
  assert.match(x.text, /--- \[Slide 150 of 150\] ---/);
  ok("all 150 slides extracted (no truncation)");
  const r = pipeline(x.text);
  checkIntegrity("large pptx", r, { minChapters: 10 });
  assert.ok(
    r.analysis.chunks.every((c) => c.text.length <= 9500),
    "chunk exceeded size budget",
  );
  ok(
    `${r.analysis.chapters.length} chapters / ${r.analysis.chunks.length} chunks, 100% source coverage, every chunk within budget`,
  );
  const d = difficultyCounts(r.questions);
  console.log(`    difficulty mix: easy ${d.easy} / medium ${d.medium} / hard ${d.hard}`);
}

/* ── 3. Normal PDF ────────────────────────────────────────── */
console.log("\n[3] Normal PDF");
{
  const pdfPages = [];
  let n = 0;
  for (const [name, defs] of TOPICS) {
    n++;
    pdfPages.push([`Chapter ${n}: ${name}`, ...defs.map(([t, d]) => `${t} ${d}.`)]);
  }
  const bytes = buildPdf(pdfPages);
  validateUpload("notes.pdf", bytes.length, bytes.slice(0, 8));
  ok("PDF signature validated");
  // Real pdf.js (legacy build runs in Node) → production line-rebuilder.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, verbosity: 0 }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    text += `--- [Page ${i} of ${doc.numPages}] ---\n${linesFromItems(content.items)}\n\n`;
  }
  assert.match(text, /Chapter 1: Network Fundamentals/);
  assert.match(text, /A router is a network device/);
  ok(`pdf.js read ${doc.numPages} pages; lines rebuilt in reading order`);
  const r = pipeline(text);
  checkIntegrity("pdf", r, { minChapters: 3 });
  assert.ok(r.analysis.chapters[0].range.startsWith("Page"), "page references preserved");
  ok(
    `${r.analysis.chapters.length} chapters detected from headings; page ranges "${r.analysis.chapters[0].range}"…`,
  );
}

/* ── 4. Scanned PDF ───────────────────────────────────────── */
console.log("\n[4] Scanned PDF (image-only pages)");
{
  const bytes = buildPdf([[], [], []]);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes, verbosity: 0 }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    text += `--- [Page ${i} of ${doc.numPages}] ---\n${linesFromItems(content.items)}\n\n`;
  }
  const a = analyzeDocument(text);
  assert.deepEqual(a.lowTextUnits, [1, 2, 3]);
  assert.ok(a.warnings.length > 0);
  ok(
    "all 3 image-only pages flagged as needing OCR (engine then runs Tesseract on them in the browser)",
  );
  assert.ok(a.warnings[0].includes("scanned") || a.warnings[0].includes("little text"));
  ok(`student sees: "${a.warnings[0]}"`);
}

/* ── 5. Word document ─────────────────────────────────────── */
console.log("\n[5] Word document");
{
  const blocks = [];
  let n = 0;
  for (const [name, defs] of TOPICS) {
    n++;
    blocks.push(docxParagraph(`Chapter ${n}: ${name}`, "Heading1"));
    for (const [t, d] of defs) blocks.push(docxParagraph(`${t} ${d}.`));
    blocks.push(
      docxParagraph("Review the diagram and discuss the trade-offs in class.", "ListParagraph"),
    );
  }
  const f = asFile(buildDocx(blocks), "networks.docx");
  const x = await extractForAplus(f, { legacyFallback: legacy });
  assert.match(x.text, /^# Chapter 1: Network Fundamentals/m);
  ok("headings preserved as structure");
  const r = pipeline(x.text);
  checkIntegrity("docx", r, { minChapters: 4 });
  assert.deepEqual(
    r.analysis.chapters.map((c) => c.title.slice(0, 9)),
    ["Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4"],
  );
  ok(
    `4 chapters detected from Heading 1 styles; ${r.cards.length} cards, ${r.questions.length} questions`,
  );
}

/* ── 6. Tables, formulas, diagrams ────────────────────────── */
console.log("\n[6] Document with tables, formulas and diagrams");
{
  const table = `<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Protocol</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Reliable</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>TCP</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Yes</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>UDP</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>No</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`;
  const drawing = `<w:p><w:r><w:drawing><wp:inline><wp:docPr id="1" name="Pic" descr="Diagram of the TCP three-way handshake"/></wp:inline></w:drawing></w:r></w:p>`;
  const docx = buildDocx([
    docxParagraph("Chapter 1: Transport Layer", "Heading1"),
    docxParagraph(
      "Throughput is the amount of data successfully delivered per unit of time across a network link.",
    ),
    docxParagraph("Throughput = Window Size / Round Trip Time"),
    table,
    drawing,
    docxParagraph(
      "Latency is the time taken for a packet to travel from the source to the destination across a network.",
    ),
  ]);
  const x = await extractForAplus(asFile(docx, "mixed.docx"), { legacyFallback: legacy });
  assert.match(x.text, /\[Table\]\nProtocol \| Reliable\nTCP \| Yes\nUDP \| No/);
  assert.match(x.text, /\[Image: Diagram of the TCP three-way handshake\]/);
  assert.match(x.text, /Throughput = Window Size \/ Round Trip Time/);
  ok("table structure kept as rows; diagram alt text captured; formula preserved");

  const pptx = buildPptx([
    {
      title: "Chapter 1: Comparison",
      bullets: [
        "Latency is the delay between sending a request and receiving the response over a network.",
      ],
      extras: `<p:graphicFrame><a:tbl><a:tr><a:tc><a:txBody><a:p><a:r><a:t>Layer</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>PDU</a:t></a:r></a:p></a:txBody></a:tc></a:tr><a:tr><a:tc><a:txBody><a:p><a:r><a:t>Transport</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>Segment</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></p:graphicFrame><p:pic><p:nvPicPr><p:cNvPr id="9" name="img" descr="Network topology diagram"/></p:nvPicPr></p:pic>`,
    },
  ]);
  const y = await extractForAplus(asFile(pptx, "table.pptx"), { legacyFallback: legacy });
  assert.match(y.text, /\[Table\]\nLayer \| PDU\nTransport \| Segment/);
  assert.match(y.text, /\[Image: Network topology diagram\]/);
  ok("PowerPoint tables and picture alt text extracted");
  const notes = offlineChunk(analyzeDocument(x.text).chunks[0], [], mulberry32(1)).notes;
  assert.match(notes, /Throughput = Window Size/);
  assert.match(notes, /\[Table\]/);
  ok("formulas and tables survive into the notes");
}

/* ── 7. Security / failure handling ───────────────────────── */
console.log("\n[7] Validation and failure handling");
{
  const fail = async (file, code) => {
    await assert.rejects(
      () => extractForAplus(file, { legacyFallback: legacy }),
      (e) => e instanceof ExtractError && e.code === code,
    );
  };
  await fail(asFile(strToU8("not really a pdf"), "fake.pdf"), "mismatch");
  ok("text disguised as .pdf is rejected");
  await fail(
    asFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0, 1, 2]), "locked.docx"),
    "password",
  );
  ok("encrypted/OLE-wrapped .docx reported as password-protected");
  await fail(asFile(strToU8("x"), "program.exe"), "unsupported");
  ok("unsupported extension rejected");
  await fail(asFile(new Uint8Array(0), "empty.pdf"), "empty");
  ok("empty file rejected");
  await fail(asFile(zipSync({ "hello.txt": strToU8("hi") }), "broken.pptx"), "corrupt");
  ok("PPTX without slides reported as corrupt");
}

/* ── 8. Quality-control rules ─────────────────────────────── */
console.log("\n[8] Quality control");
{
  const base = {
    chapterId: "c",
    chapterTitle: "C",
    difficulty: "easy",
    explanation: "Because the source says so clearly.",
  };
  const bad = [
    {
      ...base,
      id: "1",
      type: "mcq",
      question: "Which of these is the correct choice?",
      options: ["a", "a", "b", "c"],
      correctIndex: 0,
      answer: "a",
    },
    {
      ...base,
      id: "2",
      type: "mcq",
      question: "Pick the best option from the list?",
      options: ["a", "b", "c", "d"],
      correctIndex: 9,
      answer: "a",
    },
    {
      ...base,
      id: "3",
      type: "mcq",
      question: "Which one is right of these four?",
      options: ["w", "x", "y", "All of the above"],
      correctIndex: 3,
      answer: "z",
    },
    {
      ...base,
      id: "4",
      type: "fill-blank",
      question: "There is no blank in this sentence",
      answer: "x",
    },
    {
      ...base,
      id: "5",
      type: "mcq",
      question: "Which statement about routers is correct?",
      options: ["a1", "b1", "c1", "d1"],
      correctIndex: 1,
      answer: "b1",
    },
    {
      ...base,
      id: "6",
      type: "mcq",
      question: "Which statement about routers is correct?",
      options: ["a2", "b2", "c2", "d2"],
      correctIndex: 1,
      answer: "b2",
    },
    {
      ...base,
      id: "7",
      explanation: "",
      type: "short-answer",
      question: "Explain the concept in detail please",
      answer: "An answer",
    },
  ];
  const { kept, removed, reasons } = cleanQuestions(bad);
  assert.equal(
    kept.length,
    1,
    `expected 1 survivor, got ${kept.length}: ${JSON.stringify(reasons)}`,
  );
  assert.equal(removed, 6);
  ok(
    `rejected duplicate options, bad keys, all-of-the-above, missing blank, missing explanation, duplicate question (${JSON.stringify(reasons)})`,
  );

  const cards = cleanCards([
    {
      front: "What is a router?",
      back: "A device that forwards packets between networks.",
      topic: "t",
    },
    {
      front: "What is a router exactly?",
      back: "A device forwarding packets between networks.",
      topic: "t",
    },
    { front: "x", back: "tiny", topic: "t" },
    {
      front: "TCP provides reliable delivery of data",
      back: "TCP provides reliable delivery of data",
      topic: "t",
    },
  ]);
  assert.equal(cards.kept.length, 1);
  ok("flashcard QC removed near-duplicate, trivial and copy-the-answer cards");

  const mk = (d, i) => ({
    ...base,
    id: `${d}${i}`,
    difficulty: d,
    type: "true-false",
    question: `Statement number ${d} ${i} is it true?`,
    options: ["True", "False"],
    correctIndex: 0,
    answer: "True",
  });
  const skew = [...Array(40).keys()]
    .map((i) => mk("easy", i))
    .concat(
      [...Array(40).keys()].map((i) => mk("medium", i)),
      [...Array(10).keys()].map((i) => mk("hard", i)),
    );
  const bal = difficultyCounts(balanceDifficulty(skew, mulberry32(3)));
  const tot = bal.easy + bal.medium + bal.hard;
  assert.ok(
    Math.abs(bal.hard / tot - 0.3) < 0.07 && Math.abs(bal.easy / tot - 0.3) < 0.07,
    JSON.stringify(bal),
  );
  ok(
    `skewed bank rebalanced to ${Math.round((bal.easy / tot) * 100)}/${Math.round((bal.medium / tot) * 100)}/${Math.round((bal.hard / tot) * 100)} (easy/medium/hard)`,
  );

  const q = {
    ...base,
    id: "s",
    type: "mcq",
    question: "Shuffle me please now?",
    options: ["A", "B", "C", "D"],
    correctIndex: 2,
    answer: "C",
  };
  for (let s = 1; s < 30; s++) {
    const sh = shuffleQuestion(q, mulberry32(s));
    assert.equal(sh.options[sh.correctIndex], "C");
  }
  ok("shuffling never breaks the answer key (30 seeds)");

  // Calculation items share every word and differ only in their data.
  const answer = "Worked from the figures given.";
  const calc = (id, question) => ({ ...base, id, type: "short-answer", question, answer });
  const sums = cleanQuestions([
    calc("pages", "A process has 3 pages of 4 KB. How much memory does it occupy?"),
    calc("other-data", "A process has 8 pages of 2 KB. How much memory does it occupy?"),
    calc("repeat", "A process has 3 pages of 4 KB; how much memory will it occupy?"),
    calc("plus", "Solve the quadratic equation x^2 + 5x + 6 = 0 for real roots."),
    calc("minus", "Solve the quadratic equation x^2 - 5x + 6 = 0 for real roots."),
    calc("cache", "In a 2-way set-associative cache with 4 sets, how many lines exist?"),
    calc("cache-repeat", "In a 2 way set associative cache with 4 sets, how many lines exist?"),
  ]);
  assert.deepEqual(
    sums.kept.map((k) => k.id),
    ["pages", "other-data", "plus", "minus", "cache"],
  );
  const sumCard = (front) => ({ front, back: "It needs 12 KB of memory in total.", topic: "t" });
  const sumCards = cleanCards([
    sumCard("How much memory do 3 pages of 4 KB use?"),
    sumCard("How much memory do 6 pages of 2 KB use?"),
    sumCard("How much memory will 3 pages of 4 KB use?"),
  ]);
  assert.equal(sumCards.kept.length, 2, "same answer, different data: both cards stay");
  ok("calculation items with different data are kept, true repeats are still removed");

  // Options that differ only by a sign or an operator are different answers.
  const mcq = (options) => ({
    ...base,
    id: "o",
    type: "mcq",
    question: "Which of these values satisfies the equation?",
    options,
    correctIndex: 0,
    answer: options[0],
  });
  assert.equal(questionIssue(mcq(["-5", "5", "1/5", "-1/5"])), null);
  assert.equal(questionIssue(mcq(["x + 1", "x - 1", "x × 1", "x^1"])), null);
  assert.equal(
    questionIssue(mcq(["A router.", "a  router", "A switch", "A hub"])),
    "duplicate options",
  );
  assert.equal(questionIssue(mcq(["-5", "−5", "5", "6"])), "duplicate options");
  ok("answer options that differ by sign or operator are accepted, real repeats are not");

  // Matching titles are generic, so the pairs decide whether two questions are the same.
  const match = (id, pairs) => ({
    ...base,
    id,
    type: "matching",
    question: "Match each expression with its value.",
    answer: "-",
    pairs: pairs.map(([left, right]) => ({ left, right })),
  });
  const sumPairs = [
    ["2 + 7", "9"],
    ["2 × 7", "14"],
    ["7 - 2", "5"],
  ];
  const sets = cleanQuestions([
    match("sums", sumPairs),
    match("roots", [
      ["√16", "4"],
      ["√25", "5"],
      ["√36", "6"],
    ]),
    match("sums-reordered", [...sumPairs].reverse()),
  ]);
  assert.deepEqual(
    sets.kept.map((k) => k.id),
    ["sums", "roots"],
  );
  ok("matching questions with different pairs are both kept, a reordered repeat is not");

  // A short numeric result is a complete answer, and many different cards can share one.
  const card = (front, back) => ({ front, back, topic: "t" });
  const values = cleanCards([
    card("How much memory do 3 pages of 4 KB use?", "12 KB"),
    card("How much memory will 3 pages of 4 KB use?", "12 KB"),
    card("What is the page size in the worked example?", "4 KB"),
    card("What is the frame size in the worked example?", "4 KB"),
    card("How many layers does the TCP/IP model have?", "4"),
    card("How many bits are there in one nibble?", "4"),
    card("Which protocol does ping rely on underneath?", "ICMP"),
  ]);
  assert.deepEqual(
    values.kept.map((c) => c.front.split(" ").slice(0, 4).join(" ")),
    [
      "How much memory do",
      "What is the page",
      "What is the frame",
      "How many layers does",
      "How many bits are",
    ],
  );
  const typed = (answer) => ({
    ...base,
    id: "t",
    type: "short-answer",
    question: "How much memory does the process occupy?",
    answer,
  });
  assert.equal(questionIssue(typed("6")), null);
  assert.equal(questionIssue(typed("-5")), null);
  assert.equal(questionIssue(typed("no")), "missing model answer");
  assert.equal(questionIssue(typed("")), "missing model answer");
  ok("short numeric answers are accepted, and sharing one does not make two cards duplicates");

  assert.ok(isValueAnswer("12 KB"));
  assert.ok(isValueAnswer("20 bytes"));
  assert.ok(!isValueAnswer("The server listens on port 80 for web traffic"));
  assert.ok(!isValueAnswer("A router"));
  assert.ok(sameValue("12 KB", " 12kb."));
  assert.ok(sameValue("1,024", "1024"));
  assert.ok(sameValue("−5", "-5"));
  assert.ok(!sameValue("-5", "5"));
  assert.ok(!sameValue("20 bytes", "40 bytes"));
  ok("a typed numeric answer is marked by its value, not by word overlap");
}

/* ── 9. Resilience: hung provider, throttling, cancellation ── */
console.log("\n[9] Resilience (timeouts, retries, concurrency, no lost updates)");
{
  await assert.rejects(() => withTimeout(new Promise(() => {}), 30), /did not answer/);
  ok("a request that never answers is cut off instead of freezing the progress bar");

  let calls = 0;
  const fails = [];
  const v = await withRetry(() => (++calls === 1 ? new Promise(() => {}) : Promise.resolve("ok")), {
    timeoutMs: 30,
    baseDelayMs: 5,
    onFail: (a, m) => fails.push([a, m]),
  });
  assert.equal(v, "ok");
  assert.equal(calls, 2);
  assert.equal(fails.length, 1);
  ok("a hung attempt is abandoned and retried; the failure is reported");

  const elapsed = async (msg) => {
    let n = 0;
    const t0 = Date.now();
    await withRetry(() => (++n === 1 ? Promise.reject(new Error(msg)) : Promise.resolve(1)), {
      baseDelayMs: 20,
    });
    return Date.now() - t0;
  };
  const normal = await elapsed("boom");
  const throttled = await elapsed("HTTP 429 quota exceeded");
  assert.ok(
    throttled > normal + 40,
    `throttled ${throttled}ms should wait longer than normal ${normal}ms`,
  );
  ok(`rate-limit errors back off longer (${throttled}ms vs ${normal}ms)`);

  let k = 0;
  await assert.rejects(
    () => withRetry(() => (k++, Promise.reject(new Error("NO_AI_KEY"))), { baseDelayMs: 1 }),
    /NO_AI_KEY/,
  );
  assert.equal(k, 1);
  ok("a missing API key fails immediately (no pointless retries)");

  let n3 = 0;
  await assert.rejects(
    () =>
      withRetry(() => (n3++, Promise.reject(new Error("still broken"))), {
        baseDelayMs: 1,
        tries: 3,
      }),
    /still broken/,
  );
  assert.equal(n3, 3);
  ok("gives up after the configured attempts with the last error");

  const ac = new AbortController();
  let n2 = 0;
  await assert.rejects(
    () =>
      withRetry(() => (n2++, ac.abort(), Promise.reject(new Error("x"))), {
        signal: ac.signal,
        baseDelayMs: 1,
        tries: 5,
      }),
    /cancelled/,
  );
  assert.equal(n2, 1);
  ok("cancelling stops further retries");

  let active = 0;
  let peak = 0;
  let done = 0;
  await pool(
    Array.from({ length: 20 }, (_, i) => i),
    3,
    async () => {
      active++;
      peak = Math.max(peak, active);
      await sleep(5);
      active--;
      done++;
    },
  );
  assert.equal(done, 20);
  assert.equal(peak, 3);
  ok("worker pool processes every item and never exceeds the concurrency limit");

  const ac2 = new AbortController();
  let ran = 0;
  await pool(
    Array.from({ length: 50 }, (_, i) => i),
    2,
    async () => {
      if (++ran === 4) ac2.abort();
      await sleep(2);
    },
    ac2.signal,
  );
  assert.ok(ran < 50, `pool kept running after abort (${ran})`);
  ok("worker pool stops taking new work once cancelled");

  // Regression: notes / flashcards / exam of one chunk finish in any order and used to overwrite each other.
  const fields = ["notes", "cards", "questions"];
  for (let trial = 0; trial < 60; trial++) {
    const results = {};
    await Promise.all(
      fields.map(async (f) => {
        await sleep(Math.random() * 6);
        results.k = mergeChunkResult(results.k, f, `${f}-value`, false, true);
      }),
    );
    assert.deepEqual(
      Object.keys(results.k).sort(),
      ["cards", "engine", "notes", "questions"],
      `trial ${trial} lost a result`,
    );
    assert.equal(results.k.engine, "ai");
  }
  ok("concurrent tasks of one chunk never erase each other's results (60 random orderings)");

  let r = mergeChunkResult(undefined, "notes", "n", true, true);
  r = mergeChunkResult(r, "cards", ["c"], false, true);
  assert.equal(r.engine, "offline");
  ok("one offline-built piece keeps the whole chunk flagged as offline, whatever the order");

  /* ── Per-field provenance + AI recovery ── */
  assert.deepEqual(r.offline, ["notes"]);
  assert.deepEqual(offlineFieldsOf(r), ["notes"]);
  const healed = mergeChunkResult(r, "notes", "AI notes", false, true);
  assert.equal(healed.engine, "ai");
  assert.equal(healed.notes, "AI notes");
  assert.deepEqual(healed.cards, ["c"]);
  assert.ok(!("offline" in healed), "an all-AI chunk carries no offline list");
  ok(
    "an AI result replaces an offline-built field; the chunk turns AI once nothing offline is left",
  );

  assert.deepEqual(offlineFieldsOf({ engine: "offline", notes: "x", cards: [] }), [
    "notes",
    "cards",
  ]);
  assert.deepEqual(offlineFieldsOf({ engine: "ai", notes: "x" }), []);
  assert.deepEqual(offlineFieldsOf(undefined), []);
  ok("results saved before provenance existed count as offline in every field");

  const mixed = {
    engine: "offline",
    offline: ["questions"],
    notes: "n",
    cards: ["c"],
    questions: ["q"],
  };
  const dropped = dropOfflineFields(mixed);
  assert.equal(dropped.removed, 1);
  assert.deepEqual(dropped.result, { engine: "ai", notes: "n", cards: ["c"] });
  const allOff = dropOfflineFields({ engine: "offline", notes: "n", cards: ["c"] });
  assert.equal(allOff.removed, 2);
  assert.equal(allOff.result, undefined);
  const aiOnly = { engine: "ai", notes: "n" };
  assert.deepEqual(dropOfflineFields(aiOnly), { result: aiOnly, removed: 0 });
  ok('"Improve with AI" clears only the offline-built fields and keeps what the AI wrote');

  // The recovery pass races with nothing else, but several recoveries land in any order.
  for (let trial = 0; trial < 60; trial++) {
    const results = {
      k: {
        engine: "offline",
        offline: ["notes", "cards", "questions"],
        notes: "offline-notes",
        cards: ["offline-card"],
        questions: ["offline-q"],
      },
    };
    const recover = ["notes", "cards", "questions"].filter(() => Math.random() < 0.7);
    await Promise.all(
      recover.map(async (f) => {
        await sleep(Math.random() * 6);
        results.k = mergeChunkResult(results.k, f, `ai-${f}`, false, true);
      }),
    );
    const stillOffline = ["notes", "cards", "questions"].filter((f) => !recover.includes(f));
    assert.deepEqual(offlineFieldsOf(results.k), stillOffline, `trial ${trial}`);
    assert.equal(results.k.engine, stillOffline.length ? "offline" : "ai");
    for (const f of recover) assert.equal(JSON.stringify(results.k[f]).includes("ai-"), true);
    for (const f of stillOffline)
      assert.equal(JSON.stringify(results.k[f]).includes("offline"), true);
  }
  ok("partial recovery in any order leaves exactly the unrecovered fields flagged (60 trials)");

  const acAsleep = new AbortController();
  const t0 = Date.now();
  setTimeout(() => acAsleep.abort(), 25);
  await sleepUnlessAborted(5000, acAsleep.signal);
  assert.ok(Date.now() - t0 < 1000, "abort should end the wait early");
  const t1 = Date.now();
  await sleepUnlessAborted(5000, acAsleep.signal); // already aborted
  assert.ok(Date.now() - t1 < 50);
  const t2 = Date.now();
  await sleepUnlessAborted(40);
  assert.ok(Date.now() - t2 >= 35);
  ok("the pause between recovery rounds ends immediately when the student cancels");
}

/* ── 10. Inline source markers ────────────────────────────── */
console.log("\n[10] Source markers");
{
  assert.equal(
    stripRefs("How do routers differ from switches [Slide 1]?"),
    "How do routers differ from switches?",
  );
  assert.equal(
    stripRefs("Routers forward packets (Slide 2, Slide 3)."),
    "Routers forward packets.",
  );
  assert.equal(stripRefs("See [Pages 3-5] for details"), "See for details");
  // Word documents are divided into "Sections": the AI echoes that marker just like [Slide 4].
  assert.equal(
    stripRefs("Framing encapsulates packets into frames with headers and ____. [Section 2]"),
    "Framing encapsulates packets into frames with headers and ____.",
  );
  assert.equal(
    stripRefs("As defined in (Section 3.2) of the RFC"),
    "As defined in (Section 3.2) of the RFC",
  );
  assert.equal(stripRefs("Use array [0] indexing"), "Use array [0] indexing");
  assert.equal(stripRefs("Version (2) of the protocol"), "Version (2) of the protocol");
  ok("page/slide markers are moved out of question text; ordinary brackets are untouched");
}

/* ── 11. AI response parsing (shapes real models return) ──── */
console.log("\n[11] AI response parsing");
{
  const q1 = {
    type: "true-false",
    difficulty: "easy",
    question: "A router forwards packets between networks.",
    options: ["True", "False"],
    correctIndex: 0,
    explanation: "Slide 2.",
  };
  const q2 = {
    type: "mcq",
    difficulty: "hard",
    question: "Which device forwards frames using MAC addresses?",
    options: ["Router", "Switch", "Hub", "Modem"],
    correctIndex: 1,
    explanation: "Slide 3.",
  };

  // The exact failure seen live: a bare array although {"questions":[…]} was requested.
  const bare = JSON.stringify([q1, q2], null, 2);
  const a = parseModelJson(bare, { arrayKey: "questions" });
  assert.equal(a.questions.length, 2);
  ok("bare JSON array is accepted and wrapped (was rejected as 'malformed JSON' before)");

  const fenced = "Here you go:\n```json\n" + bare + "\n```";
  assert.equal(parseModelJson(fenced, { arrayKey: "questions" }).questions.length, 2);
  ok("fenced array with chatter around it is accepted");

  const cut = bare.slice(0, bare.lastIndexOf("}") - 40);
  const t = parseModelJson(cut, { arrayKey: "questions" });
  assert.ok(t && t.questions.length >= 1, "truncated array should keep the complete questions");
  ok(`truncated array keeps the complete items (${t.questions.length} of 2)`);

  assert.equal(
    parseModelJson(JSON.stringify({ questions: [q1] }), { arrayKey: "questions" }).questions.length,
    1,
  );
  ok('the documented {"questions":[…]} shape still works');

  const md =
    "## Chapter 1\n\n### Learning objectives\n- Understand routers\n\n" +
    "More detail about forwarding. ".repeat(12);
  assert.equal(parseModelJson(md, { textKey: "markdown" }).markdown, md.trim());
  ok("notes returned as plain Markdown instead of JSON are accepted");

  assert.equal(parseModelJson("I cannot help with that.", { arrayKey: "questions" }), null);
  assert.equal(parseModelJson("", {}), null);
  ok("genuine garbage is still rejected");

  assert.equal(pickArray({ flashcards: [1, 2] }, ["cards", "flashcards"]).length, 2);
  assert.equal(pickArray({ weird: [1] }, ["cards"]).length, 1);
  assert.equal(pickArray(null, ["cards"]).length, 0);
  ok("array is found under whatever key the model chose");
}

/* ── 12. Question normalisation (what models actually return) ── */
console.log("\n[12] Question normalisation");
{
  const chunk = { key: "k1", chapterId: "ch1", chapterTitle: "Chapter 1", range: "Section 2" };

  // Models fill every field of the schema: a fill-in-the-blank arrives with options [] and
  // correctIndex 0. That used to make the results page print a blank "Correct answer:".
  const fb = normaliseQuestion(
    {
      type: "fill-blank",
      difficulty: "hard",
      question: "Framing adds headers and ____. [Section 2]",
      options: [],
      correctIndex: 0,
      answer: "trailers",
      acceptable: [],
      pairs: [],
      explanation: "Defined in Section 2.",
    },
    chunk,
    0,
  );
  assert.equal(fb.options, undefined);
  assert.equal(fb.correctIndex, undefined);
  assert.equal(fb.pairs, undefined);
  assert.equal(fb.acceptable, undefined);
  assert.equal(fb.answer, "trailers");
  assert.equal(fb.question, "Framing adds headers and ____.");
  ok(
    "schema noise on a fill-in-the-blank (options [], correctIndex 0) is dropped; the answer survives",
  );

  const sa = normaliseQuestion(
    {
      type: "short-answer",
      question: "Explain NAT.",
      answer: "Maps private to public.",
      options: [],
      correctIndex: 0,
    },
    chunk,
    1,
  );
  assert.equal(sa.options, undefined);
  assert.equal(sa.correctIndex, undefined);
  assert.equal(sa.answer, "Maps private to public.");
  ok("short-answer questions carry no multiple-choice fields");

  const mc = normaliseQuestion(
    {
      type: "mcq",
      question: "Which device forwards frames using MAC addresses?",
      options: ["Router", "Switch", "Hub", "Modem"],
      correctIndex: 1,
      answer: "WRONG",
      pairs: [],
    },
    chunk,
    2,
  );
  assert.equal(mc.answer, "Switch", "the option text, not the model's answer field, is the key");
  assert.equal(mc.correctIndex, 1);
  assert.equal(mc.pairs, undefined);
  ok("multiple choice keeps its options; the answer is read from the keyed option");

  const match = normaliseQuestion(
    {
      type: "matching",
      question: "Match each device to its job.",
      options: [],
      correctIndex: 0,
      pairs: [
        { left: "Router", right: "Forwards packets" },
        { left: "Switch", right: "Forwards frames" },
        { left: "Hub", right: "Repeats signals" },
      ],
    },
    chunk,
    3,
  );
  assert.equal(match.pairs.length, 3);
  assert.equal(match.options, undefined);
  ok("matching keeps its pairs and nothing else");

  assert.equal(normaliseQuestion({ type: "mcq" }, chunk, 4), null);
  assert.equal(normaliseQuestion(null, chunk, 5), null);
  ok("a response without question text is rejected");

  // Quality control must still reject a multiple-choice question whose options went missing.
  const broken = normaliseQuestion(
    {
      type: "mcq",
      question: "Which is true about routers?",
      options: [],
      correctIndex: 0,
      explanation: "x",
    },
    chunk,
    6,
  );
  assert.equal(cleanQuestions([broken]).kept.length, 0);
  ok("a multiple-choice question with no options is still rejected by quality control");
}

/* ── 13. Notes callouts (one quote = one box) ─────────────── */
console.log("\n[13] Notes callout tidying");
{
  // A callout a model continued over several lines becomes one callout.
  const wrapped = [
    "## 2.1 Handshake",
    "",
    "> **Added explanation:** A worked example of the handshake.",
    "> Step 1: the client sends SYN.",
    "> Step 2: the server answers SYN-ACK.",
    "",
    "Body text stays.",
  ].join("\n");
  assert.equal(
    tidyNotes(wrapped),
    [
      "## 2.1 Handshake",
      "",
      "> **Added explanation:** A worked example of the handshake. Step 1: the client sends SYN. Step 2: the server answers SYN-ACK.",
      "",
      "Body text stays.",
    ].join("\n"),
  );
  ok("a callout continued over several lines is folded into one");

  // Callouts that each open with a label or emoji are different callouts.
  const several = [
    "> **Exam tip:** Know the three flags.",
    "> **Common trap:** SYN is not ACK.",
    "> 💡 The handshake costs one round trip.",
    "> ⚠️ Do not confuse it with the four-way close.",
  ].join("\n");
  assert.equal(tidyNotes(several), several, "single-line callouts are left exactly as they are");
  ok("separate labelled and emoji callouts stay separate");

  // A diagram keeps its shape in a fenced block that follows its one-line callout.
  const diagram = [
    "> **Added explanation:** The three-way handshake:",
    "> Client --SYN--> Server",
    "> Client <--SYN-ACK-- Server",
    "> Client --ACK--> Server",
    "",
    "Next paragraph.",
  ].join("\n");
  assert.equal(
    tidyNotes(diagram),
    [
      "> **Added explanation:** The three-way handshake:",
      "",
      "```",
      "Client --SYN--> Server",
      "Client <--SYN-ACK-- Server",
      "Client --ACK--> Server",
      "```",
      "",
      "Next paragraph.",
    ].join("\n"),
    "the diagram is fenced, indentation kept, and no double blank line follows it",
  );
  ok("a diagram inside a quote moves into a fenced block");

  // Quoted code arrives fenced already: keep it as code, not as one long line.
  const quotedCode = [
    "> **Added explanation:** Computing a checksum:",
    "> ```",
    ">   sum = 0",
    ">   for b in data: sum += b",
    "> ```",
  ].join("\n");
  const codeOut = tidyNotes(quotedCode);
  assert.ok(codeOut.includes("```\n  sum = 0\n  for b in data: sum += b\n```"), codeOut);
  assert.ok(codeOut.startsWith("> **Added explanation:** Computing a checksum:"));
  ok("code that a model fenced inside a quote stays code");

  // A bulleted callout reads as a list on one line; the label is not followed by a bullet.
  assert.equal(
    tidyNotes("> **Key points:**\n> - Layered design\n> - Encapsulation\n> - Reuse"),
    "> **Key points:** Layered design • Encapsulation • Reuse",
  );
  assert.equal(tidyNotes("> 1. First\n> 2. Second"), "> First • Second");
  ok("quoted lists are joined with bullets");

  // Empty quote lines vanish; ordinary notes (headings, tables, code, lists) are untouched.
  assert.equal(tidyNotes("> Only line\n>\n> "), "> Only line");
  const plain = [
    "# Title",
    "",
    "| a | b |",
    "|---|---|",
    "| 1 | 2 |",
    "",
    "```js",
    "const x = 1 > 0;",
    "```",
    "",
    "- bullet > not a quote",
    "A > B in prose",
  ].join("\n");
  assert.equal(tidyNotes(plain), plain);
  assert.equal(tidyNotes(""), "");
  ok("empty quote lines are dropped and non-quote markdown is untouched");

  // Running it again changes nothing, whatever the input looked like.
  for (const sample of [wrapped, several, diagram, quotedCode, plain]) {
    const once = tidyNotes(sample);
    assert.equal(tidyNotes(once), once);
  }
  ok("tidying is idempotent");
}

/* ── 14. Naming a short document's only chapter ───────────── */
console.log("\n[14] Short-document chapter titles");
{
  const title = (text) => analyzeDocument(text).chapters[0].title;
  const pages = (first) =>
    `--- [Page 1 of 2] ---\n${first}\nA process is a program in execution.\n\n--- [Page 2 of 2] ---\nLecture 4 (continued): Deadlock\nA deadlock occurs when processes wait on each other.`;

  assert.equal(
    title(pages("Operating Systems - Lecture 4: Process Scheduling")),
    "Operating Systems - Lecture 4: Process Scheduling",
  );
  assert.equal(
    title("# Process Scheduling\nThe scheduler picks the next process."),
    "Process Scheduling",
  );
  ok("the document's own first line names the chapter");

  for (const notATitle of [
    "A process is a program in execution. The CPU scheduler selects",
    "Scheduling criteria include CPU utilization,",
    "Algorithm | Waiting time",
    "12",
  ])
    assert.equal(title(pages(notATitle)), "Lecture", notATitle);
  ok("sentences, table rows and bare numbers are not used as titles");
}

/* ── 15. Stored results keep their old chapter names ──────── */
console.log("\n[15] Chapter names on reused results");
{
  const analysis = analyzeDocument(
    "--- [Page 1 of 1] ---\nProcess Scheduling\nA scheduler is the part of an operating system that picks the next process.",
  );
  const [chunk] = analysis.chunks;
  const stored = {
    [chunk.key]: {
      engine: "ai",
      // written under an earlier name of the same chapter
      cards: [
        { front: "What does a scheduler do?", back: "Picks the next process.", topic: "Lecture" },
      ],
      questions: [
        {
          id: "q1",
          type: "short-answer",
          difficulty: "easy",
          chapterId: "old-id",
          chapterTitle: "Lecture",
          question: "What does a scheduler do?",
          answer: "Picks the next process.",
          explanation: "It chooses which ready process runs.",
          sourceRef: "Page 1",
        },
      ],
    },
  };
  const got = collectMaterials(analysis.chunks, stored);
  assert.equal(got.cards[0].topic, "Process Scheduling");
  assert.equal(got.questions[0].chapterTitle, "Process Scheduling");
  assert.equal(got.questions[0].chapterId, chunk.chapterId);
  assert.equal(stored[chunk.key].cards[0].topic, "Lecture", "the stored result is not mutated");

  const report = buildReport({
    analysis,
    results: stored,
    cards: got.cards,
    questions: got.questions,
    notesChapters: new Set(),
    removed: { cards: 0, questions: 0 },
    verified: { questions: 0, confirmed: 0, flagged: 0 },
  });
  assert.equal(report.coverage[0].cards, 1);
  assert.equal(report.coverage[0].questions, 1);
  ok("coverage counts reused cards under the chapter's current name");
}

console.log("\n[16] Smart notes");
{
  const smart = await import("../src/lib/aplus/smart-notes.ts");
  const blocks = [
    "## Memory management",
    "### Learning objectives\n- Define paging and segmentation",
    "### Detailed explanation\n#### Paging\nPaging divides logical memory into fixed size pages mapped to physical frames by a page table.\n#### Segmentation\nSegmentation divides a program into variable length segments such as code and stack.",
    "### Examples and real-world applications\nLinux uses a multilevel page table.",
    "### Key points to remember\n- Paging removes external fragmentation.",
    "### Potential examination questions\n1. Explain how a page table maps logical pages to physical frames.",
  ];
  const question = (id, chapterId, text) => ({ id, chapterId, question: text, answer: "x" });
  const card = (id, topic, front, mastery, reviewCount) => ({
    id,
    topic,
    front,
    back: "An answer long enough.",
    mastery,
    reviewCount,
  });
  const cards = [
    card("new", "Memory management", "What is a frame?", "unfamiliar", 0),
    card("weak", "Memory management", "What does a page table map?", "learning", 2),
    card("known", "Memory management", "What is a segment?", "mastered", 3),
    card("other", "Deadlocks", "What is a deadlock?", "learning", 1),
  ];
  const weak = smart.weakItems({
    chapterId: "c1",
    title: "Memory management",
    questions: [
      question("q1", "c1", "Which structure maps logical pages to physical frames?"),
      question("q2", "c1", "What kind of fragmentation does paging remove?"),
      question("q3", "c2", "Which condition is necessary for deadlock?"),
    ],
    wrong: { q1: 2, q3: 1 },
    cards,
  });
  assert.deepEqual(
    weak.map((w) => [w.id, w.kind]),
    [
      ["q1", "question"],
      ["weak", "card"],
    ],
  );
  ok("weak spots are this chapter's missed questions and cards the student does not know yet");

  assert.equal(smart.sectionFor(weak[0], blocks), 2, "explanation, not the list of exam questions");
  assert.equal(smart.sectionFor({ prompt: "Who invented COBOL?", answer: "Hopper" }, blocks), -1);
  ok("a missed item is traced to the section that teaches it, or to none");

  assert.deepEqual(
    smart.recallCards("Memory management", cards, 3).map((c) => c.id),
    ["weak", "new", "known"],
  );
  ok("the self-check asks weak cards first, then unseen ones, from this chapter only");

  assert.deepEqual(smart.keyBlocks(blocks), [0, 4]);
  assert.deepEqual(
    smart.keyBlocks(["## Only", "### Detailed content\ntext"]),
    [0, 1],
    "a chapter with no key sections is shown whole",
  );
  ok("key-points view keeps the revision sections");
}

console.log("\n[17] Legacy binary .ppt (OLE2 CFB) and ZIP-disguised .ppt");
{
  // Minimal MS-PPT record builder
  const concat = (parts) => {
    const len = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(len);
    let pos = 0;
    for (const p of parts) {
      out.set(p, pos);
      pos += p.length;
    }
    return out;
  };
  const rec = (ver, inst, type, body) => {
    const out = new Uint8Array(8 + body.length);
    const dv = new DataView(out.buffer);
    dv.setUint16(0, (ver & 0x0f) | ((inst & 0x0fff) << 4), true);
    dv.setUint16(2, type, true);
    dv.setUint32(4, body.length, true);
    out.set(body, 8);
    return out;
  };
  const u32 = (n) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, true);
    return b;
  };
  const textHeader = (t) => rec(0, 0, 0x0f9f, u32(t));
  const textBytes = (bytes) => rec(0, 0, 0x0fa8, new Uint8Array(bytes));
  const textChars = (str) => {
    const b = new Uint8Array(str.length * 2);
    const dv = new DataView(b.buffer);
    for (let i = 0; i < str.length; i++) dv.setUint16(i * 2, str.charCodeAt(i), true);
    return rec(0, 0, 0x0fa0, b);
  };
  const slidePersistAtom = (persistIdRef, slideId) =>
    rec(0, 0, 0x03f3, concat([u32(persistIdRef), u32(0), u32(0), u32(slideId), u32(0)]));
  const slideAtom = (notesIdRef) =>
    rec(0, 0, 0x03ef, concat([u32(0), new Uint8Array(8), u32(0), u32(notesIdRef), u32(0)]));
  const notesAtom = (slideIdRef) =>
    rec(0, 0, 0x03f1, concat([u32(slideIdRef), new Uint8Array(4)]));
  const slideContainerWithShape = (extraText, notesIdRef = 0) =>
    rec(
      0x0f,
      0,
      0x03ee,
      concat([
        slideAtom(notesIdRef),
        rec(
          0x0f,
          0,
          0x040c,
          rec(
            0x0f,
            0,
            0xf002,
            rec(
              0x0f,
              0,
              0xf003,
              rec(0x0f, 0, 0xf004, rec(0x0f, 0, 0xf00d, concat([textHeader(4), textChars(extraText)]))),
            ),
          ),
        ),
      ]),
    );
  const persistDirAtom = (entries) => {
    const parts = [];
    for (const [baseId, offsets] of entries) {
      parts.push(u32((baseId & 0x000fffff) | (offsets.length << 20)));
      for (const off of offsets) parts.push(u32(off));
    }
    return rec(0, 0, 0x1772, concat(parts));
  };
  const userEditAtom = (offsetLastEdit, offsetPersistDir, docPersistIdRef) =>
    rec(
      1,
      0,
      0x0ff5,
      concat([u32(0), u32(0x03000000), u32(offsetLastEdit), u32(offsetPersistDir), u32(docPersistIdRef), u32(10), u32(0)]),
    );
  const currentUserAtom = (offsetToCurrentEdit, encrypted = false) =>
    rec(
      0,
      0,
      0x0ff6,
      concat([u32(20), u32(encrypted ? 0xf3d1c4df : 0xe391c05f), u32(offsetToCurrentEdit), u32(0), u32(0)]),
    );

  // Minimal CFB v3 writer (512-byte sectors, regular FAT chains — no mini-stream needed when padded or using direct FAT).
  const buildCfb = (streams) => {
    const SECTOR = 512;
    const ENDOFCHAIN = 0xfffffffe;
    const FATSECT = 0xfffffffd;
    const FREESECT = 0xffffffff;
    const padSectors = (bytes) => {
      const n = Math.max(1, Math.ceil(bytes.length / SECTOR));
      const out = new Uint8Array(n * SECTOR);
      out.set(bytes);
      return out;
    };
    const dataSectors = [];
    const fat = [];
    const dirMeta = [];
    let nextSid = 0;
    for (const { name, data } of streams) {
      const padded = padSectors(data);
      const count = padded.length / SECTOR;
      const start = nextSid;
      for (let i = 0; i < count; i++) {
        dataSectors.push(padded.subarray(i * SECTOR, (i + 1) * SECTOR));
        fat.push(i + 1 < count ? nextSid + 1 : ENDOFCHAIN);
        nextSid++;
      }
      dirMeta.push({ name, start, size: data.length });
    }
    // Directory sector (holds up to 4 entries: Root + 3 streams)
    const dirBuf = new Uint8Array(SECTOR);
    const dvDir = new DataView(dirBuf.buffer);
    const writeDirEntry = (idx, name, type, startSector, size) => {
      const base = idx * 128;
      for (let i = 0; i < name.length; i++) dvDir.setUint16(base + i * 2, name.charCodeAt(i), true);
      dvDir.setUint16(base + 0x40, (name.length + 1) * 2, true);
      dirBuf[base + 0x42] = type;
      dvDir.setUint32(base + 0x74, startSector, true);
      dvDir.setUint32(base + 0x78, size, true);
    };
    writeDirEntry(0, "Root Entry", 5, ENDOFCHAIN, 0);
    dirMeta.forEach((m, i) => writeDirEntry(i + 1, m.name, 2, m.start, m.size));
    const dirSid = nextSid++;
    fat.push(ENDOFCHAIN);
    const fatSid = nextSid++;
    fat.push(FATSECT);
    const fatBuf = new Uint8Array(SECTOR);
    const dvFat = new DataView(fatBuf.buffer);
    for (let i = 0; i < SECTOR / 4; i++) dvFat.setUint32(i * 4, i < fat.length ? fat[i] : FREESECT, true);

    const header = new Uint8Array(SECTOR);
    header.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
    const dvHdr = new DataView(header.buffer);
    dvHdr.setUint16(0x18, 0x003e, true);
    dvHdr.setUint16(0x1a, 0x0003, true);
    dvHdr.setUint16(0x1c, 0xfffe, true);
    dvHdr.setUint16(0x1e, 9, true);
    dvHdr.setUint16(0x20, 6, true);
    dvHdr.setUint32(0x2c, 1, true); // 1 FAT sector
    dvHdr.setUint32(0x30, dirSid, true);
    dvHdr.setUint32(0x38, 0, true); // miniStream cutoff 0 so all streams use regular FAT
    dvHdr.setUint32(0x3c, ENDOFCHAIN, true);
    dvHdr.setUint32(0x44, ENDOFCHAIN, true);
    dvHdr.setUint32(0x4c, fatSid, true);
    for (let i = 1; i < 109; i++) dvHdr.setUint32(0x4c + i * 4, FREESECT, true);
    return concat([header, ...dataSectors, dirBuf, fatBuf]);
  };

  // Fixture 1: real OLE2 .ppt with Windows-1252, UTF-16LE Amharic, master boilerplate (skipped),
  // grouped shape text, and speaker notes.
  const win1252Bullet = [...Buffer.from("Bandwidth \x97 key term \x95 fast link", "latin1")];
  const docContainer = rec(
    0x0f,
    0,
    0x03e8,
    concat([
      // Master list (inst=1) — MUST be ignored
      rec(
        0x0f,
        1,
        0x0ff0,
        concat([
          slidePersistAtom(99, 99),
          textHeader(0),
          textChars("Click to edit Master title style"),
        ]),
      ),
      // Slide list (inst=0)
      rec(
        0x0f,
        0,
        0x0ff0,
        concat([
          slidePersistAtom(2, 256),
          textHeader(0),
          textChars("Chapter 1: Networking"),
          textHeader(1),
          textBytes(win1252Bullet),
          slidePersistAtom(3, 257),
          textHeader(0),
          textChars("የኔትወርክ መሰረታዊያን"),
          textHeader(1),
          textChars("TCP ensures reliable ordered delivery."),
        ]),
      ),
      // Notes list (inst=2)
      rec(
        0x0f,
        2,
        0x0ff0,
        concat([
          slidePersistAtom(4, 300),
          textHeader(2),
          textChars("Explain latency vs throughput here."),
        ]),
      ),
    ]),
  );
  const slide1 = slideContainerWithShape("Table cell: Layer | Transport", 300);
  const slide2 = slideContainerWithShape("UDP sends datagrams without guarantees.");
  const notes1 = rec(0x0f, 0, 0x03f0, notesAtom(256));
  const offDoc = 0;
  const offS1 = docContainer.length;
  const offS2 = offS1 + slide1.length;
  const offN1 = offS2 + slide2.length;
  const offPdir = offN1 + notes1.length;
  const pdir = persistDirAtom([[1, [offDoc, offS1, offS2, offN1]]]);
  const offEdit = offPdir + pdir.length;
  const edit = userEditAtom(0, offPdir, 1);
  const docStream = concat([docContainer, slide1, slide2, notes1, pdir, edit]);
  const pptBytes = buildCfb([
    { name: "Current User", data: currentUserAtom(offEdit) },
    { name: "PowerPoint Document", data: docStream },
  ]);
  const pptRes = await extractForAplus(asFile(pptBytes, "lecture.ppt"), {
    legacyFallback: async () => "SHOULD_NOT_FALL_BACK",
  });
  assert.equal(pptRes.unitKind, "slide");
  assert.equal(pptRes.unitCount, 2);
  assert.equal(pptRes.legacy, false);
  assert.deepEqual(pptRes.warnings, []);
  assert.match(pptRes.text, /--- \[Slide 1 of 2\] ---/);
  assert.match(pptRes.text, /Chapter 1: Networking/);
  assert.match(pptRes.text, /Bandwidth — key term • fast link/);
  assert.match(pptRes.text, /Table cell: Layer \| Transport/);
  assert.match(pptRes.text, /Speaker notes: Explain latency vs throughput here\./);
  assert.match(pptRes.text, /--- \[Slide 2 of 2\] ---/);
  assert.match(pptRes.text, /የኔትወርክ መሰረታዊያን/);
  assert.match(pptRes.text, /UDP sends datagrams without guarantees\./);
  assert.ok(!pptRes.text.includes("Click to edit Master title style"));
  ok("OLE2 .ppt extracts slides, grouped shapes, notes, Windows-1252, and Ethiopic with zero warnings");

  // Fixture 2: incrementally edited .ppt (newer UserEditAtom supersedes Slide 1)
  const slide1V2 = slideContainerWithShape("Updated latest slide version");
  const offS1V2 = docStream.length;
  const offPdir2 = offS1V2 + slide1V2.length;
  const pdir2 = persistDirAtom([[2, [offS1V2]]]);
  const offEdit2 = offPdir2 + pdir2.length;
  const edit2 = userEditAtom(offEdit, offPdir2, 1);
  const incBytes = buildCfb([
    { name: "Current User", data: currentUserAtom(offEdit2) },
    { name: "PowerPoint Document", data: concat([docStream, slide1V2, pdir2, edit2]) },
  ]);
  const incRes = await extractForAplus(asFile(incBytes, "edited.ppt"), { legacyFallback: legacy });
  assert.match(incRes.text, /Updated latest slide version/);
  assert.ok(!incRes.text.includes("Table cell: Layer | Transport"));
  ok("incremental .ppt save resolves only the latest edit");

  // Fixture 3: encrypted .ppt reports password error
  const encBytes = buildCfb([
    { name: "Current User", data: currentUserAtom(offEdit, true) },
    { name: "PowerPoint Document", data: docStream },
  ]);
  await assert.rejects(
    () => extractForAplus(asFile(encBytes, "locked.ppt"), { legacyFallback: legacy }),
    (e) => e instanceof ExtractError && e.code === "password",
  );
  ok("encrypted .ppt is reported as password-protected");

  // Fixture 4: modern PPTX ZIP renamed as .ppt parses cleanly as PPTX
  const disguised = buildPptx(deckFor(4));
  const disRes = await extractForAplus(asFile(disguised, "actually-pptx.ppt"), {
    legacyFallback: legacy,
  });
  assert.equal(disRes.unitKind, "slide");
  assert.equal(disRes.unitCount, 4);
  assert.equal(disRes.legacy, false);
  assert.deepEqual(disRes.warnings, []);
  ok("PPTX saved with a .ppt extension extracts cleanly with zero warnings");

  // Fixture 5: unreadable OLE .ppt still falls back gracefully with warning
  const emptyOle = buildCfb([{ name: "Dummy", data: strToU8("not powerpoint") }]);
  const fbRes = await extractForAplus(asFile(emptyOle, "corrupt.ppt"), {
    legacyFallback: async () => "Approximate recovered text from fallback scanner",
  });
  assert.equal(fbRes.legacy, true);
  assert.ok(fbRes.warnings.some((w) => w.includes("old binary format")));
  ok("unreadable OLE .ppt falls back with approximate warning");
}

console.log("\n[18] Universal book & document formats");
{
  // EPUB with container.xml → OPF spine order
  const epub = zipSync({
    "META-INF/container.xml": strToU8(
      `<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    ),
    "OEBPS/content.opf": strToU8(
      `<package><manifest><item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`,
    ),
    "OEBPS/ch1.xhtml": strToU8(
      `<html><head><style>body{color:red}</style></head><body><h1>Chapter 1: Cells</h1><p>Mitochondria generate ATP for cellular respiration.</p><script>evil()</script></body></html>`,
    ),
    "OEBPS/ch2.xhtml": strToU8(
      `<html><body><h2>Chapter 2: Enzymes</h2><table><tr><th>Term</th><th>Role</th></tr><tr><td>Catalyst</td><td>Lowers activation energy</td></tr></table></body></html>`,
    ),
  });
  const epubRes = await extractForAplus(asFile(epub, "biology.epub"), { legacyFallback: legacy });
  assert.equal(epubRes.unitCount, 2);
  assert.ok(epubRes.text.indexOf("Chapter 1: Cells") < epubRes.text.indexOf("Chapter 2: Enzymes"));
  assert.match(epubRes.text, /Catalyst \| Lowers activation energy/);
  assert.ok(!epubRes.text.includes("evil()"));
  ok("EPUB extracts chapters in spine order, keeps tables, strips scripts");

  // Unencrypted MOBI (PalmDOC uncompressed + UTF-8) and DRM rejection
  const makeMobi = (bodyText, encryption = 0) => {
    const body = strToU8(bodyText);
    const rec0 = new Uint8Array(32);
    const dv0 = new DataView(rec0.buffer);
    dv0.setUint16(0, 1, false); // uncompressed
    dv0.setUint16(8, 1, false); // 1 text record
    dv0.setUint16(12, encryption, false);
    rec0.set([0x4d, 0x4f, 0x42, 0x49], 16);
    dv0.setUint32(20, 16, false);
    dv0.setUint32(28, 65001, false); // UTF-8
    const header = new Uint8Array(78 + 16);
    const dvH = new DataView(header.buffer);
    dvH.setUint16(76, 2, false);
    dvH.setUint32(78, header.length, false);
    dvH.setUint32(86, header.length + rec0.length, false);
    const out = new Uint8Array(header.length + rec0.length + body.length);
    out.set(header, 0);
    out.set(rec0, header.length);
    out.set(body, header.length + rec0.length);
    return out;
  };
  const mobiRes = await extractForAplus(
    asFile(makeMobi("<html><body><h1>Thermodynamics</h1><p>Entropy measures disorder in an isolated system.</p></body></html>"), "physics.mobi"),
    { legacyFallback: legacy },
  );
  assert.match(mobiRes.text, /Entropy measures disorder/);
  await assert.rejects(
    () => extractForAplus(asFile(makeMobi("secret", 2), "drm.azw3"), { legacyFallback: legacy }),
    (e) => e instanceof ExtractError && e.code === "password",
  );
  ok("MOBI/AZW3 extracts unencrypted ebooks and rejects DRM-protected files");

  // RTF skipping metadata groups and decoding Windows-1252 + Ethiopic \uN escapes
  const rtf = `{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}{\\info{\\title Ignored Meta}}Chapter 1: Law\\par Justice \\'97 fairness\\par \\u4656?\\u4619?\\u4637?}`;
  const rtfRes = await extractForAplus(asFile(strToU8(rtf), "law.rtf"), { legacyFallback: legacy });
  assert.match(rtfRes.text, /Justice — fairness/);
  assert.match(rtfRes.text, /ሰላም/);
  assert.ok(!rtfRes.text.includes("Arial"));
  assert.ok(!rtfRes.text.includes("Ignored Meta"));
  ok("RTF skips metadata groups and decodes Windows-1252 and Ethiopic Unicode escapes");

  // ODT and ODP
  const odt = zipSync({
    "content.xml": strToU8(
      `<office:document-content><office:body><office:text><text:h text:outline-level="1">Organic Chemistry</text:h><text:p>Alkanes contain only single covalent bonds between carbon atoms.</text:p></office:text></office:body></office:document-content>`,
    ),
  });
  const odtRes = await extractForAplus(asFile(odt, "chem.odt"), { legacyFallback: legacy });
  assert.match(odtRes.text, /# Organic Chemistry/);
  assert.match(odtRes.text, /single covalent bonds/);

  const odp = zipSync({
    "content.xml": strToU8(
      `<office:document-content><draw:page><text:p>Macroeconomics GDP</text:p><presentation:notes><text:p>Mention nominal vs real GDP.</text:p></presentation:notes></draw:page></office:document-content>`,
    ),
  });
  const odpRes = await extractForAplus(asFile(odp, "econ.odp"), { legacyFallback: legacy });
  assert.equal(odpRes.unitKind, "slide");
  assert.match(odpRes.text, /Speaker notes: Mention nominal vs real GDP\./);
  ok("ODT and ODP extract headings, slides, and speaker notes");

  // FB2, HTML, XPS, XLSX, LaTeX, CSV, Markdown
  const fb2 = `<FictionBook><description><title-info><book-title>World History</book-title></title-info></description><body><section><title><p>Ancient Aksum</p></title><p>Aksum traded gold and ivory across the Red Sea.</p></section></body></FictionBook>`;
  const fb2Res = await extractForAplus(asFile(strToU8(fb2), "history.fb2"), { legacyFallback: legacy });
  assert.match(fb2Res.text, /World History/);
  assert.match(fb2Res.text, /Ancient Aksum/);

  const htmlRes = await extractForAplus(
    asFile(strToU8("<html><body><h1>Databases</h1><p>Normalization reduces redundancy.</p></body></html>"), "db.html"),
    { legacyFallback: legacy },
  );
  assert.match(htmlRes.text, /# Databases/);

  const xps = zipSync({
    "Documents/1/Pages/1.fpage": strToU8(`<FixedPage><Glyphs UnicodeString="Linear algebra studies vector spaces."/></FixedPage>`),
  });
  const xpsRes = await extractForAplus(asFile(xps, "math.xps"), { legacyFallback: legacy });
  assert.equal(xpsRes.unitKind, "page");
  assert.match(xpsRes.text, /vector spaces/);

  const xlsx = zipSync({
    "xl/sharedStrings.xml": strToU8(`<sst><si><t>Formula</t></si><si><t>F = ma</t></si></sst>`),
    "xl/workbook.xml": strToU8(`<workbook><sheets><sheet name="Mechanics"/></sheets></workbook>`),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row></sheetData></worksheet>`),
  });
  const xlsxRes = await extractForAplus(asFile(xlsx, "sheet.xlsx"), { legacyFallback: legacy });
  assert.match(xlsxRes.text, /Mechanics/);
  assert.match(xlsxRes.text, /Formula \| F = ma/);

  const tex = `\\documentclass{article}\n\\begin{document}\n\\section{Calculus}\n% ignored comment\nThe derivative measures instantaneous rate of change.\n\\end{document}`;
  const texRes = await extractForAplus(asFile(strToU8(tex), "calc.tex"), { legacyFallback: legacy });
  assert.match(texRes.text, /## Calculus/);
  assert.ok(!texRes.text.includes("ignored comment"));

  const csvRes = await extractForAplus(asFile(strToU8("Term,Meaning\nAtom,Smallest unit of matter"), "gloss.csv"), { legacyFallback: legacy });
  assert.match(csvRes.text, /Atom \| Smallest unit of matter/);

  const mdRes = await extractForAplus(asFile(strToU8("# Ethics\nMoral philosophy examines right and wrong conduct."), "ethics.md"), { legacyFallback: legacy });
  assert.match(mdRes.text, /Moral philosophy/);
  ok("FB2, HTML, XPS, XLSX, LaTeX, CSV, and Markdown all extract cleanly");
}

/* ── 19. Grading integrity & redaction preservation ───────── */
console.log("\n[19] Grading integrity & redaction preservation");
{
  // applyOptionOrder must reorder options, correctIndex, AND distractorRationale together.
  const q = {
    id: "phys-q1",
    question: "Why do passengers lean backward when a bus accelerates?",
    options: ["Centripetal force", "Gravity", "Action-reaction pair", "Pseudo-force"],
    correctIndex: 3,
    distractorRationale: [
      "Wrong A: centripetal",
      "Wrong B: gravity",
      "Wrong C: third law",
      "Right D: pseudo-force",
    ],
  };
  const shuffled = applyOptionOrder(q, [2, 3, 0, 1]);
  assert.deepEqual(shuffled.options, [
    "Action-reaction pair",
    "Pseudo-force",
    "Centripetal force",
    "Gravity",
  ]);
  assert.equal(shuffled.correctIndex, 1);
  assert.equal(shuffled.options[shuffled.correctIndex], "Pseudo-force");
  assert.equal(shuffled.distractorRationale[shuffled.correctIndex], "Right D: pseudo-force");
  assert.deepEqual(shuffled.distractorRationale, [
    "Wrong C: third law",
    "Right D: pseudo-force",
    "Wrong A: centripetal",
    "Wrong B: gravity",
  ]);
  // Invalid permutations leave the question intact instead of producing correctIndex = -1.
  assert.deepEqual(applyOptionOrder(q, [0, 0, 1, 2]), q);
  assert.deepEqual(applyOptionOrder(q, [0, 1]), q);
  assert.deepEqual(applyOptionOrder(q, [0, 1, 2, 9]), q);
  ok("applyOptionOrder keeps options, correctIndex, and distractorRationale aligned and rejects bad orders");

  // normalizeClozeAnswer matches server normalization.
  assert.equal(normalizeClozeAnswer("  Force. "), "force");
  assert.equal(normalizeClozeAnswer("Newton's   Second  Law!"), "newton's second law");
  assert.equal(normalizeClozeAnswer('"Inertia;"'), "inertia");
  ok("normalizeClozeAnswer strips edge punctuation, case, and repeated whitespace");

  // Redacting then saving back preserves DB answer keys for both fillBlanks and aplusExam.
  const originalData = {
    fillBlanks: [
      {
        id: "fb-1",
        sentenceWithBlank: "F = m * [acceleration].",
        blankAnswer: "acceleration",
        acceptedAlternatives: ["acc"],
        hint: "Rate of change of velocity (acceleration)",
        explanation: "Newton's second law.",
      },
    ],
  };
  const redactedData = redactStudentStudySetData(originalData);
  assert.equal(redactedData.fillBlanks[0].redacted, true);
  assert.equal(redactedData.fillBlanks[0].blankAnswer, undefined);
  const restoredData = preserveRedactedFillBlanks(redactedData, originalData);
  assert.equal(restoredData.fillBlanks[0].redacted, undefined);
  assert.equal(restoredData.fillBlanks[0].blankAnswer, "acceleration");
  assert.deepEqual(restoredData.fillBlanks[0].acceptedAlternatives, ["acc"]);
  assert.equal(restoredData.fillBlanks[0].explanation, "Newton's second law.");
  assert.equal(restoredData.fillBlanks[0].sentenceWithBlank, "F = m * [acceleration].");

  const originalExam = {
    questions: [
      {
        id: "aq-1",
        type: "fill-blank",
        question: "Rate of change of momentum is net ____.",
        answer: "force",
        acceptable: ["net force"],
        explanation: "F_net = dp/dt.",
      },
    ],
  };
  const redactedExam = redactStudentAplusExam(originalExam);
  assert.equal(redactedExam.questions[0].redacted, true);
  assert.equal(redactedExam.questions[0].answer, undefined);
  const restoredExam = preserveRedactedAplusExam(redactedExam, originalExam);
  assert.equal(restoredExam.questions[0].redacted, undefined);
  assert.equal(restoredExam.questions[0].answer, "force");
  assert.deepEqual(restoredExam.questions[0].acceptable, ["net force"]);
  assert.equal(restoredExam.questions[0].explanation, "F_net = dp/dt.");
  ok("preserveRedactedFillBlanks and preserveRedactedAplusExam protect server answer keys");
}

console.log(`\nAll ${passed} A+ engine checks passed.\n`);
