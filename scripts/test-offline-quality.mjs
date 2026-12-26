/**
 * What the offline (no AI) engine is allowed to save: no pronouns as terms, no cut-off
 * definitions, grammatical cloze sentences, no junk chapter titles, and everything it wrote
 * marked as offline-built. Fewer good items beat many bad ones.
 */
import assert from "node:assert/strict";
import { analyzeDocument } from "../src/lib/aplus/analyze.ts";
import { buildTermPool, extractDefinitions, offlineChunk } from "../src/lib/aplus/offline.ts";
import {
  collectMaterials,
  keepOwnItems,
  mulberry32,
  offlineShare,
} from "../src/lib/aplus/validate.ts";
import { sectionStandIn } from "../src/lib/aplus/concurrency.ts";
import {
  describeSource,
  offlineChapterLines,
  sourceOfResults,
  sourceOfSet,
} from "../src/lib/aplus/source.ts";

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ✗ ${name}\n    ${String(err.message).split("\n").join("\n    ")}`);
  }
}

/** A one-page PDF as the extractor hands it over: one line per row of the page. */
const page = (...lines) => `--- [Page 1 of 1] ---\n${lines.join("\n")}`;
const read = (text) => {
  const analysis = analyzeDocument(text);
  return { analysis, chunk: analysis.chunks[0] };
};
const defsOf = (...lines) => extractDefinitions(read(page(...lines)).chunk);
const buildOffline = (...lines) => {
  const { analysis, chunk } = read(page(...lines));
  return offlineChunk(chunk, buildTermPool(analysis.chunks), mulberry32(1));
};

const WRAPPED = [
  "Thematic Analysis: involves identifying and analyzing patterns or",
  "themes within qualitative data.",
];
const RESEARCH = [
  ...WRAPPED,
  "A codebook is a list of codes with a short description of each one.",
  "Variables are quantities that can take different values in a study.",
  "Member checking: participants review the findings for accuracy and fairness.",
];

console.log("\n[1] Terms");

test("pronouns and pointing words are never terms; a leading article is dropped", () => {
  const defs = defsOf(
    "They are the people who collect the survey data from each household.",
    "It is a method used to reduce the number of variables in a dataset.",
    "This is the most common approach used by researchers in the field.",
    "These are the main considerations for every research project design.",
    "We are the researchers who study the principles of qualitative work.",
    "However, saturation is the point where new data adds no new codes.",
    "The reason is a lack of agreement between the two independent coders.",
    "A codebook is a list of codes with a short description of each one.",
  );
  assert.deepEqual(
    defs.map((d) => d.term),
    ["Codebook"],
  );
});

test("a numbered heading with a colon is not a term", () => {
  const defs = defsOf(
    "Chapter 1: Qualitative Research Methods and Their Main Uses",
    "Unit 2.3: Sampling Techniques in Field Research Projects",
    "Section IV: Ethics of Working With Human Participants",
    "Step 1: collect the interview recordings from every site.",
    "Member checking: participants review the findings for accuracy and fairness.",
  );
  assert.deepEqual(
    defs.map((d) => d.term),
    ["Member checking"],
  );
});

test("remarks about a thing are not its definition", () => {
  assert.deepEqual(
    defsOf(
      "Thematic analysis is widely used in psychology and health research.",
      "Triangulation is very important for the credibility of the findings.",
      "Coding is not a simple mechanical task that software can perform.",
    ),
    [],
  );
});

console.log("\n[2] Whole definitions");

test("a definition wrapped over two PDF rows is read as one sentence", () => {
  const [d] = defsOf(...WRAPPED);
  assert.equal(d.term, "Thematic Analysis");
  assert.equal(
    d.definition,
    "involves identifying and analyzing patterns or themes within qualitative data",
  );
});

test("a definition that stops mid-sentence is rejected", () => {
  for (const cut of [
    "Thematic Analysis: involves identifying and analyzing patterns or",
    "Grounded theory is a method of building a new theory from the",
    "Triangulation is a way of checking the findings (for example by",
    "Purposive sampling is a technique in which participants are chosen for,",
  ])
    assert.deepEqual(defsOf(cut), [], cut);
});

test("a complete bullet without a full stop is still a definition", () => {
  const [d] = defsOf("• Saturation is the point where new data adds no new codes");
  assert.equal(d?.term, "Saturation");
});

console.log("\n[3] Grammatical sentences");

test("cloze sentences keep the verb the document used", () => {
  const { questions } = buildOffline(...RESEARCH);
  const blank = Object.fromEntries(
    questions.filter((q) => q.type === "fill-blank").map((q) => [q.answer, q.question]),
  );
  assert.equal(
    blank["Thematic Analysis"],
    "Fill in the blank: ____ involves identifying and analyzing patterns or themes within qualitative data.",
  );
  assert.equal(
    blank["Codebook"],
    "Fill in the blank: ____ is a list of codes with a short description of each one.",
  );
  assert.equal(
    blank["Variables"],
    "Fill in the blank: ____ are quantities that can take different values in a study.",
  );
  assert.equal(
    blank["Member checking"],
    "Fill in the blank: ____: participants review the findings for accuracy and fairness.",
  );
});

test("no generated wording doubles or mismatches the verb", () => {
  const { cards, questions, notes } = buildOffline(...RESEARCH);
  const wording = [
    ...cards.flatMap((c) => [c.front, c.back]),
    ...questions.flatMap((q) => [q.question, q.explanation, q.answer]),
    notes,
  ].join("\n");
  assert.doesNotMatch(wording, /\b(is|are|as) (is|are|involves)\b/i);
  assert.doesNotMatch(wording, /\bis participants\b/i);
  assert.doesNotMatch(wording, /What is Variables\?/);
});

test("a cause-and-effect card never answers with the effect", () => {
  const { cards } = buildOffline(
    "Interviews are recorded because memory alone loses important detail.",
    "Cases are chosen purposefully therefore the findings describe specific settings.",
    "This is repeated because the first round of coding is rarely consistent.",
  );
  const causeEffect = cards.filter((c) => c.kind === "cause-effect");
  assert.deepEqual(
    causeEffect.map((c) => [c.front, c.back]),
    [
      [
        'Why does this hold: "Interviews are recorded"?',
        "Because memory alone loses important detail.",
      ],
    ],
  );
});

console.log("\n[4] Chapter titles");

const long = (pages, firstLines) =>
  Array.from({ length: pages }, (_, i) =>
    [
      `--- [Page ${i + 1} of ${pages}] ---`,
      ...(i === 0 ? firstLines : []),
      `This page continues the discussion of research design number ${i + 1}.`,
    ].join("\n"),
  ).join("\n\n");

test("punctuation debris never names a part of a long document", () => {
  const titles = analyzeDocument(long(12, ["“41 ."])).chapters.map((c) => c.title);
  assert.deepEqual(titles, ["Part 1", "Part 2"]);
});

test("the heading under a stray page number is used", () => {
  const [first] = analyzeDocument(long(12, ["“41 .", "Research Design and Methods"])).chapters;
  assert.equal(first.title, "Research Design and Methods");
  assert.equal(first.range, "Pages 1–6");
});

test("junk never names a short document", () => {
  for (const junk of [
    "“41 .",
    "# “41 .",
    "41",
    "patterns or",
    "© 2024 Example University Press",
    "www.example.org/notes",
    "... — ...",
  ])
    assert.equal(analyzeDocument(page(junk)).chapters[0].title, "Lecture", junk);
});

test("real headings are kept", () => {
  for (const [line, title] of [
    ["Research Design and Methods", "Research Design and Methods"],
    ["# Process Scheduling", "Process Scheduling"],
    ["3. Sampling Techniques", "Sampling Techniques"],
    ["2008 Financial Crisis", "2008 Financial Crisis"],
    ["ምዕራፍ አንድ መግቢያ", "ምዕራፍ አንድ መግቢያ"],
  ])
    assert.equal(analyzeDocument(page(line)).chapters[0].title, title, line);
});

console.log("\n[5] Marked as offline-built, and safe to retry");

test("every item the offline engine wrote is flagged; AI items are not", () => {
  const { analysis, chunk } = read(page(...RESEARCH));
  const offline = collectMaterials(analysis.chunks, {
    [chunk.key]: offlineChunk(chunk, buildTermPool(analysis.chunks), mulberry32(1)),
  });
  assert.ok(offline.cards.length > 0 && offline.questions.length > 0);
  assert.ok(offline.cards.every((c) => c.offline === true));
  assert.ok(offline.questions.every((q) => q.offline === true));

  const card = { front: "What does a codebook hold?", back: "Codes and descriptions.", topic: "x" };
  const ai = collectMaterials(analysis.chunks, {
    [chunk.key]: { engine: "ai", cards: [card], questions: [] },
  });
  assert.equal(ai.cards[0].offline, false);

  const mixed = collectMaterials(analysis.chunks, {
    [chunk.key]: { engine: "offline", offline: ["notes"], notes: "n", cards: [card] },
  });
  assert.equal(mixed.cards[0].offline, false, "only its notes came from the offline engine");
});

test("rebuilding a set keeps the cards the student added", () => {
  const card = (id) => ({ id, front: id, back: id });
  const existing = [card("fc-lx3k-9qpa"), card("fc-ap-old-0"), card("fc-gen-17-0")];
  assert.deepEqual(
    keepOwnItems(existing, [card("fc-ap-new-0")], "fc-ap-").map((c) => c.id),
    ["fc-lx3k-9qpa", "fc-gen-17-0", "fc-ap-new-0"],
  );
  assert.deepEqual(keepOwnItems(undefined, [card("fc-ap-new-0")], "fc-ap-").length, 1);
});

test("a failed rebuild never swaps AI-written content for offline content", () => {
  const offline = () => ({ engine: "offline", notes: "offline notes", cards: ["offline card"] });

  const written = { engine: "ai", notes: "AI notes" };
  assert.deepEqual(sectionStandIn("notes", written, offline), {
    value: "AI notes",
    usedOffline: false,
  });

  const earlierOffline = { engine: "offline", offline: ["notes"], notes: "old offline notes" };
  assert.deepEqual(sectionStandIn("notes", earlierOffline, offline), {
    value: "offline notes",
    usedOffline: true,
  });
  for (const none of [undefined, { engine: "ai", cards: [] }])
    assert.deepEqual(sectionStandIn("cards", none, offline), {
      value: ["offline card"],
      usedOffline: true,
    });
});

test("sets saved before items were flagged are still recognised from their report", () => {
  const unmarked = [{}, {}];
  assert.equal(offlineShare(unmarked, "offline"), "all");
  assert.equal(offlineShare(unmarked, "mixed"), "some");
  assert.equal(offlineShare(unmarked, "ai"), null);
  // flagged items are exact, whatever the report says about the set as a whole
  assert.equal(offlineShare([{ offline: false }, { offline: false }], "mixed"), null);
  assert.equal(offlineShare([{ offline: true }, { offline: false }], "mixed"), "some");
  assert.equal(offlineShare([{ offline: true }, { offline: true }], "offline"), "all");
  // the student's own card is not an offline one
  assert.equal(offlineShare([{ offline: true }, {}], "offline"), "some");
  assert.equal(offlineShare([], "offline"), null);
});

console.log("\n[6] Which engine built each job and chapter");

const CHUNKS = [
  { key: "a", chapterTitle: "Cells" },
  { key: "b", chapterTitle: "Cells" },
  { key: "c", chapterTitle: "Genes" },
];

test("a job's source is recorded per chapter from what wrote each section", () => {
  const job = sourceOfResults(
    {
      a: { engine: "ai", notes: "n", cards: [] },
      b: { engine: "offline", offline: ["notes"], notes: "n", questions: [] },
      c: { engine: "offline", notes: "n", cards: [] },
    },
    CHUNKS,
  );
  assert.deepEqual(job, {
    source: "mixed",
    sections: 3,
    offlineSections: 2,
    chapters: [
      { title: "Cells", source: "mixed", offline: ["notes"] },
      { title: "Genes", source: "offline", offline: ["notes", "cards"] },
    ],
  });
  assert.equal(sourceOfResults({ a: { engine: "ai", notes: "n" } }, CHUNKS).source, "ai");
  assert.equal(sourceOfResults({}, CHUNKS), null);
  assert.equal(sourceOfResults({ a: null }), null);
});

test("results stored before this was recorded still name their chapters", () => {
  const job = sourceOfResults({
    x: { engine: "offline", offline: ["notes"], notes: "## Genes\n*Source: Page 1*" },
    y: { engine: "offline", offline: ["cards"], cards: [{ topic: "Cells" }] },
  });
  assert.deepEqual(
    job.chapters.map((c) => [c.title, c.source]),
    [
      ["Genes", "offline"],
      ["Cells", "offline"],
    ],
  );
});

test("offline-built sets are found, including ones saved before this was recorded", () => {
  const old = sourceOfSet({ aplus: { report: { engine: "mixed" } } }, [
    { title: "Cells", engine: "ai" },
    { title: "Genes", engine: "offline" },
  ]);
  assert.equal(old.source, "mixed");
  assert.deepEqual(old.chapters, [{ title: "Genes", source: "offline", offline: ["notes"] }]);

  const recorded = sourceOfSet({
    aplus: { chapterSources: [{ title: "Cells", source: "offline", offline: ["cards"] }] },
  });
  assert.equal(recorded.source, "offline");

  // the server's old stand-in builder described its sets like this
  const filler = sourceOfSet({
    description: "AI-synthesized comprehensive study set covering Physics fundamentals, key…",
  });
  assert.equal(filler.source, "offline");

  assert.equal(sourceOfSet({ aplus: { report: { engine: "ai" } } }).source, "ai");
  assert.equal(sourceOfSet({ description: "My own notes on cells." }), null);
});

test("the admin screens name the source and list what the offline engine wrote", () => {
  assert.equal(describeSource("offline"), "Offline-built · needs review");
  assert.equal(describeSource("mixed"), "Partly offline-built · needs review");
  assert.equal(describeSource("ai"), "AI-written");
  assert.deepEqual(
    offlineChapterLines([
      { title: "Cells", source: "mixed", offline: ["notes", "cards"] },
      { title: "Genes", source: "ai", offline: [] },
      { title: "Energy", source: "offline", offline: ["questions"] },
    ]),
    ["Cells: notes, flashcards", "Energy: exam questions"],
  );
});

console.log("\n[7] What the admin is sent");

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
const { getDb, q, run } = await import("../src/server/db/client.server.ts");
const svc = await import("../src/server/services/ai-study.server.ts");
await getDb();
const [student] = await q("select id, name, email, role from users where role = 'student' limit 1");

async function testDb(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ✗ ${name}\n    ${String(err.message).split("\n").join("\n    ")}`);
  }
}

const job = (id, extra) => ({
  id,
  fingerprint: id,
  fileName: `${id}.pdf`,
  fileSize: 10,
  status: "done",
  stage: "save",
  percent: 100,
  ...extra,
});
const offlineResult = { engine: "offline", offline: ["notes"], notes: "## Cells\n- A cell." };
const listedJob = async (id) => (await svc.adminGetOverview()).jobs.find((j) => j.id === id);

await testDb("a finished job says which chapters the offline engine wrote", async () => {
  await svc.upsertJob(student, job("sent", { results: { a: offlineResult } }));
  assert.equal((await listedJob("sent")).generation.source, "offline");
  assert.deepEqual((await listedJob("sent")).generation.chapters[0].title, "Cells");

  // a later progress upload without results keeps what was recorded
  await svc.upsertJob(student, job("sent", { message: "Finished" }));
  assert.equal((await listedJob("sent")).generation.source, "offline");
});

await testDb("jobs saved before sources were recorded are worked out, not rewritten", async () => {
  await svc.upsertJob(student, job("old", {}));
  await run(
    "update ai_study_jobs set results_json = $1::jsonb, generation_json = null where id = 'old'",
    [JSON.stringify({ a: offlineResult })],
  );
  assert.equal((await listedJob("old")).generation.source, "offline");
  const [row] = await q("select generation_json from ai_study_jobs where id = 'old'");
  assert.equal(row.generation_json, null);
});

await testDb("offline-built study sets are listed, AI-written ones are not", async () => {
  const set = (id, extra) => ({ id, title: id, data: {}, ...extra });
  await svc.saveStudySet(student, set("s-ai", { data: { aplus: { report: { engine: "ai" } } } }));
  await svc.saveStudySet(
    student,
    set("s-mixed", {
      data: { aplus: { report: { engine: "mixed" } } },
      aplusNotes: {
        chapters: [
          { title: "Cells", engine: "ai" },
          { title: "Genes", engine: "offline" },
        ],
      },
    }),
  );
  await svc.saveStudySet(
    student,
    set("s-old", { description: "AI-synthesized comprehensive study set covering Physics." }),
  );
  const sets = (await svc.adminGetOverview()).offlineSets;
  assert.deepEqual(sets.map((s) => s.id).sort(), ["s-mixed", "s-old"]);
  const mixed = sets.find((s) => s.id === "s-mixed");
  assert.equal(mixed.generation.source, "mixed");
  assert.deepEqual(
    mixed.generation.chapters.map((c) => c.title),
    ["Genes"],
  );
});

console.log(`\n${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
