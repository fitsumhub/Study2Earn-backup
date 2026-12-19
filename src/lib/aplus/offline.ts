/**
 * Offline (no AI provider) engine. Extractive: it never invents facts — every
 * note line, card and question is built from sentences actually present in the
 * source chunk. Quality is lower than the AI engine; results are labelled so.
 */
import type { APlusCardDraft, APlusQuestion, Chunk, ChunkResult, Difficulty } from "./types";
import { hashText } from "./analyze";
import { shuffle, type Rng } from "./validate";

interface Def {
  term: string;
  definition: string;
  ref: string;
}

const DEF_RE =
  /^(?<term>[A-Z][\p{L}\p{N}\s\-()/',&]{2,55}?)\s+(?:is|are|refers to|means|is defined as|are defined as|can be defined as|is called|are called)\s+(?<def>.{25,320})$/u;
const COLON_RE = /^(?<term>[A-Z][\p{L}\p{N}\s\-()/']{2,45}):\s+(?<def>.{25,320})$/u;

function refOf(line: string, cur: string): string {
  const m = line.match(/^\[(Page|Slide|Section)\s+(\d+)\]/);
  return m ? `${m[1]} ${m[2]}` : cur;
}

function sentences(chunk: Chunk): Array<{ s: string; ref: string }> {
  const out: Array<{ s: string; ref: string }> = [];
  let ref = chunk.range;
  for (const raw of chunk.text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const marker = line.match(/^\[(Page|Slide|Section)\s+(\d+)\]$/);
    if (marker) {
      ref = `${marker[1]} ${marker[2]}`;
      continue;
    }
    const parts = line.length > 220 ? line.split(/(?<=[.!?])\s+(?=[A-Z])/) : [line];
    for (const p of parts) {
      const s = p.replace(/^[•\-–*\d.)\s]+/, "").trim();
      if (s.length >= 25) out.push({ s, ref });
    }
  }
  return out;
}

export function extractDefinitions(chunk: Chunk): Def[] {
  const defs: Def[] = [];
  const seen = new Set<string>();
  for (const { s, ref } of sentences(chunk)) {
    const m = s.match(DEF_RE) ?? s.match(COLON_RE);
    if (!m?.groups) continue;
    const term = m.groups.term.trim();
    if (term.split(" ").length > 6 || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    defs.push({ term, definition: m.groups.def.trim().replace(/[.;]$/, ""), ref });
  }
  return defs;
}

const FORMULA_RE = /^.{0,60}[=≈≤≥∝].{1,80}$/;

export function offlineNotes(chunk: Chunk, defs: Def[]): string {
  const lines = chunk.text.split("\n");
  const formulas = lines
    .map((l) => l.trim())
    .filter(
      (l) =>
        FORMULA_RE.test(l) && /[\d\p{L}]/u.test(l) && !/^\[/.test(l) && l.split(" ").length <= 14,
    );
  const md: string[] = [];
  md.push(`## ${chunk.chapterTitle}`);
  md.push(`*Source: ${chunk.range} — compiled by the offline engine directly from your document.*`);
  if (defs.length) {
    md.push("\n### Learning objectives");
    defs.slice(0, 6).forEach((d) => md.push(`- Define and explain **${d.term}**`));
    md.push("\n### Key definitions");
    md.push("| Term | Definition | Source |\n|---|---|---|");
    defs.forEach((d) =>
      md.push(`| **${d.term}** | ${d.definition.replace(/\|/g, "/")} | ${d.ref} |`),
    );
  }
  if (formulas.length) {
    md.push("\n### Formulas and relationships");
    formulas.slice(0, 12).forEach((f) => md.push(`- \`${f.replace(/`/g, "")}\``));
  }
  md.push("\n### Detailed content");
  let ref = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const marker = line.match(/^\[(Page|Slide|Section)\s+(\d+)\]$/);
    if (marker) {
      ref = `${marker[1]} ${marker[2]}`;
      md.push(`\n#### ${ref}`);
      continue;
    }
    md.push(/^[•\-–*]\s+/.test(line) ? `- ${line.replace(/^[•\-–*]\s+/, "")}` : line);
  }
  if (defs.length) {
    md.push("\n### Key points to remember");
    defs.slice(0, 8).forEach((d) => md.push(`- **${d.term}:** ${d.definition}`));
    md.push("\n### Likely examination questions");
    defs
      .slice(0, 6)
      .forEach((d) =>
        md.push(`1. Define **${d.term}** and explain its role in ${chunk.chapterTitle}.`),
      );
  }
  return md.join("\n");
}

export function offlineCards(chunk: Chunk, defs: Def[]): APlusCardDraft[] {
  const cards: APlusCardDraft[] = [];
  const topic = chunk.chapterTitle;
  defs.forEach((d, i) => {
    const fronts = [
      `What is ${d.term}?`,
      `Define "${d.term}" in your own words.`,
      `Which concept is described as: ${d.definition.slice(0, 90)}…?`,
    ];
    if (i % 3 === 2) {
      cards.push({ front: fronts[2], back: d.term, topic, kind: "definition", sourceRef: d.ref });
    } else {
      cards.push({
        front: fronts[i % 2],
        back: d.definition,
        topic,
        kind: "definition",
        sourceRef: d.ref,
      });
    }
  });
  // cause-and-effect sentences
  for (const { s, ref } of sentences(chunk)) {
    const m = s.match(
      /^(.{15,120}?)\s+(?:because|therefore|which leads to|results in|so that)\s+(.{15,160})$/i,
    );
    if (m && cards.length < 40) {
      cards.push({
        front: `Why does this hold: "${m[1].trim()}"?`,
        back: `Because ${m[2].replace(/[.]$/, "")}.`,
        topic,
        kind: "cause-effect",
        sourceRef: ref,
      });
    }
  }
  return cards;
}

export function offlineQuestions(
  chunk: Chunk,
  defs: Def[],
  termPool: string[],
  rng: Rng,
): APlusQuestion[] {
  const out: APlusQuestion[] = [];
  const mk = (
    n: number,
    type: APlusQuestion["type"],
    difficulty: Difficulty,
    p: Partial<APlusQuestion> & { question: string; answer: string; explanation: string },
  ): APlusQuestion => ({
    id: `q-${hashText(chunk.key + n + p.question)}`,
    chapterId: chunk.chapterId,
    chapterTitle: chunk.chapterTitle,
    type,
    difficulty,
    ...p,
  });
  const distractors = (term: string) =>
    shuffle(
      termPool.filter((t) => t.toLowerCase() !== term.toLowerCase()),
      rng,
    ).slice(0, 3);

  defs.forEach((d, i) => {
    const others = distractors(d.term);
    const hidden = d.definition.replace(
      new RegExp(d.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"),
      "____",
    );
    const base = i * 10;
    if (others.length === 3) {
      const options = [d.term, ...others];
      out.push(
        mk(base, "mcq", "easy", {
          question: `Which term is described as: "${hidden}"?`,
          options,
          correctIndex: 0,
          answer: d.term,
          explanation: `${d.term} is defined in the source (${d.ref}) as: ${d.definition}.`,
          sourceRef: d.ref,
        }),
      );
    }
    if (others[0]) {
      const truth = i % 2 === 0;
      out.push(
        mk(base + 1, "true-false", "medium", {
          question: truth
            ? `True or false: ${d.term} is described as ${d.definition}.`
            : `True or false: ${others[0]} is described as ${d.definition}.`,
          options: ["True", "False"],
          correctIndex: truth ? 0 : 1,
          answer: truth ? "True" : "False",
          explanation: `According to ${d.ref}, ${d.term} is ${d.definition}.${truth ? "" : ` The statement attributes it to ${others[0]}, which is incorrect.`}`,
          sourceRef: d.ref,
        }),
      );
    }
    if (d.definition.length > 40) {
      out.push(
        mk(base + 2, "fill-blank", "medium", {
          question: `Fill in the blank: ____ ${/^(is|are)\b/i.test(d.definition) ? "" : "is "}${d.definition}.`,
          answer: d.term,
          acceptable: [d.term.toLowerCase()],
          explanation: `The source (${d.ref}) defines ${d.term} this way.`,
          sourceRef: d.ref,
        }),
      );
    }
    out.push(
      mk(base + 3, "short-answer", "hard", {
        question: `Explain ${d.term} and describe why it matters within "${chunk.chapterTitle}".`,
        answer: `${d.term}: ${d.definition}.`,
        explanation: `A full answer states the definition (${d.ref}) and connects it to the chapter's main ideas.`,
        sourceRef: d.ref,
      }),
    );
  });

  if (defs.length >= 4) {
    const group = defs.slice(0, 4);
    out.push(
      mk(900, "matching", "hard", {
        question: "Match each term with its correct description.",
        pairs: group.map((d) => ({ left: d.term, right: d.definition.slice(0, 110) })),
        answer: group.map((d) => `${d.term} → ${d.definition.slice(0, 110)}`).join("; "),
        explanation: "Each description is taken from the source definitions.",
        sourceRef: chunk.range,
      }),
    );
  }
  return out;
}

export function offlineChunk(chunk: Chunk, termPool: string[], rng: Rng): ChunkResult {
  const defs = extractDefinitions(chunk);
  return {
    notes: offlineNotes(chunk, defs),
    cards: offlineCards(chunk, defs),
    questions: offlineQuestions(chunk, defs, termPool, rng),
    engine: "offline",
  };
}

/** All definition terms in the document, used as realistic distractors. */
export function buildTermPool(chunks: Chunk[]): string[] {
  return Array.from(new Set(chunks.flatMap((c) => extractDefinitions(c).map((d) => d.term))));
}
