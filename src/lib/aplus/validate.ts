/** Quality control for generated flashcards and exam questions. Pure functions. */
import type {
  APlusCardDraft,
  APlusQuestion,
  APlusReport,
  AnalysisResult,
  Chunk,
  ChunkField,
  ChunkResult,
  CoverageRow,
  Difficulty,
  ExamQType,
  MissingChunkEntry,
} from "./types";
import { estimateTokens, hashText } from "./analyze";
import { CHUNK_FIELDS, offlineFieldsOf } from "./concurrency";

export type Rng = () => number;

/** Small deterministic PRNG so shuffles are testable. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Function words and exam boilerplate: shared by questions that are NOT duplicates. */
const STOP = new Set(
  (
    "the and for are was were with that this these those from into over than then them they their there what which who whom whose when where why how " +
    "not but any all can may will would should could does did has have had its our your you also each such more most other some only both between within " +
    "following correct true false statement statements choose select best option options answer explain describe define discuss identify state list give " +
    "question matters matter term terms concept concepts described description called refers means mean meaning chapter unit slide page"
  ).split(" "),
);

const tokens = (s: string) =>
  new Set(
    norm(s)
      .split(" ")
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );

/** Share of the smaller token set contained in the other (1 = one is a subset). */
export function containment(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  A.forEach((t) => B.has(t) && inter++);
  return inter / Math.min(A.size, B.size);
}

/**
 * Numbers and math operators, in the order written. A hyphen or slash that joins a word to what
 * precedes it ("set-associative", "2-way", "TCP/IP") is not an operator.
 */
const FIGURES = /\p{N}+(?:[.,]\p{N}+)*|[+*×÷=^<>≤≥√∑∫]|(?<![\p{L}\p{N}])[-−/]|[-−/](?!\p{L})/gu;
const figures = (s: string) => (s.match(FIGURES) ?? []).join(" ").replace(/−/g, "-");

/**
 * Calculation items often share every word and differ only in their data, so two texts that both
 * quote figures, but not the same ones, are never duplicates of each other.
 */
function differentFigures(a: string, b: string): boolean {
  const x = figures(a);
  const y = figures(b);
  return x !== "" && y !== "" && x !== y;
}

export function similarity(a: string, b: string): number {
  if (differentFigures(a, b)) return 0;
  const A = tokens(a);
  const B = tokens(b);
  if (A.size === 0 || B.size === 0) return norm(a) === norm(b) && norm(a).length > 0 ? 1 : 0;
  // Too few distinctive words to call two items duplicates unless identical.
  if (A.size < 3 && B.size < 3) return norm(a) === norm(b) ? 1 : 0;
  let inter = 0;
  A.forEach((t) => B.has(t) && inter++);
  return inter / (A.size + B.size - inter);
}

/** "Is this the same option?": ignores case, spacing and end punctuation, keeps math symbols. */
const optionKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/−/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.;,]+$/, "");

/** A bare result such as "12 KB", "-5" or "20 bytes", where the number is the answer. */
export const isValueAnswer = (s: string) => /\p{N}/u.test(s) && tokens(s).size < 3;

/** The same result however it was typed: "12 KB" is "12kb" and "1,024" is "1024". */
const valueKey = (s: string) =>
  optionKey(s)
    .replace(/(?<=\p{N}),(?=\p{N}{3})/gu, "")
    .replace(/\s+/g, "");
export const sameValue = (a: string, b: string) => valueKey(a) === valueKey(b);

/* ── Flashcards ───────────────────────────────────────────── */

export function cardIssue(c: APlusCardDraft): string | null {
  const f = c.front.trim();
  const b = c.back.trim();
  if (f.length < 8) return "front too short";
  if (b.length < 8 && !isValueAnswer(b)) return "answer too short";
  if (norm(f) === norm(b)) return "front equals back";
  // A card whose question is just the answer sentence tests nothing.
  if (b.length > 40 && similarity(f, b) > 0.85) return "front repeats the answer";
  if (/^(true|false)$/i.test(b)) return "answer carries no content";
  return null;
}

export function cleanCards(cards: APlusCardDraft[]): { kept: APlusCardDraft[]; removed: number } {
  const kept: APlusCardDraft[] = [];
  let removed = 0;
  for (const c of cards) {
    const dup = (k: APlusCardDraft) => {
      // Different data is a different exercise, even when the worked answer reads the same.
      if (differentFigures(k.front, c.front)) return false;
      const f = similarity(k.front, c.front);
      // Many different questions share a result such as "4 KB", so only wording can match them.
      if (isValueAnswer(c.back)) return f >= 0.8;
      const b = similarity(k.back, c.back);
      return f >= 0.8 || b >= 0.9 || ((f >= 0.5 || containment(k.front, c.front) >= 1) && b >= 0.5);
    };
    if (cardIssue(c) || kept.some(dup)) {
      removed++;
      continue;
    }
    kept.push({ ...c, front: c.front.trim(), back: c.back.trim() });
  }
  return { kept, removed };
}

/* ── Questions ────────────────────────────────────────────── */

export function questionIssue(q: APlusQuestion): string | null {
  if (q.question.trim().length < 12) return "question too short";
  if (!q.explanation || q.explanation.trim().length < 15) return "missing explanation";
  switch (q.type) {
    case "mcq":
    case "scenario": {
      const o = q.options ?? [];
      if (o.length < 4) return "needs 4 options";
      if (new Set(o.map(optionKey)).size !== o.length) return "duplicate options";
      if (o.some((x) => !x.trim())) return "empty option";
      if (q.correctIndex === undefined || q.correctIndex < 0 || q.correctIndex >= o.length)
        return "answer key out of range";
      if (o.some((x) => /^(all|none) of the above$/i.test(x.trim())))
        return "ambiguous all/none option";
      return null;
    }
    case "true-false":
      if (
        !q.options ||
        q.options.length !== 2 ||
        q.correctIndex === undefined ||
        q.correctIndex > 1
      )
        return "invalid true/false";
      return null;
    case "fill-blank":
      if (!/_{3,}|\[\s*\]|\[blank\]/i.test(q.question)) return "no blank in sentence";
      if (!q.answer.trim()) return "missing answer";
      return null;
    case "matching":
      if (!q.pairs || q.pairs.length < 3) return "needs 3+ pairs";
      if (new Set(q.pairs.map((p) => optionKey(p.left))).size !== q.pairs.length)
        return "duplicate left items";
      if (new Set(q.pairs.map((p) => optionKey(p.right))).size !== q.pairs.length)
        return "duplicate right items";
      return null;
    default:
      return q.answer.trim().length < 5 && !isValueAnswer(q.answer) ? "missing model answer" : null;
  }
}

/** What makes a question that question. Matching titles are generic, so the pairs count too. */
const questionContent = (q: APlusQuestion) =>
  q.type === "matching" && q.pairs
    ? [q.question, ...q.pairs.map((p) => `${p.left} ${p.right}`).sort()].join("; ")
    : q.question;

export function cleanQuestions(
  qs: APlusQuestion[],
  threshold = 0.75,
): { kept: APlusQuestion[]; removed: number; reasons: Record<string, number> } {
  const kept: APlusQuestion[] = [];
  const reasons: Record<string, number> = {};
  let removed = 0;
  const drop = (why: string) => {
    removed++;
    reasons[why] = (reasons[why] ?? 0) + 1;
  };
  for (const q of qs) {
    const issue = questionIssue(q);
    if (issue) {
      drop(issue);
      continue;
    }
    if (kept.some((k) => similarity(questionContent(k), questionContent(q)) >= threshold)) {
      drop("duplicate question");
      continue;
    }
    kept.push(q);
  }
  return { kept, removed, reasons };
}

/** True when shuffling option order would break the question (True/False, All/None/Both of the above). */
export function shouldSkipOptionShuffle(
  options: readonly string[] | undefined,
  type?: string,
): boolean {
  if (!options || options.length < 2) return true;
  if (type === "true-false") return true;
  if (options.length === 2 && options.every((o) => /^(true|false)$/i.test(o.trim()))) return true;
  return options.some((o) =>
    /\b(?:all|none|both|neither)\s+of\s+the\s+above\b|\bboth\s+[a-d]\s+and\s+[a-d]\b/i.test(o),
  );
}

/** Build a deterministic/random safe option order and remapped correctIndex for any quiz screen. */
export function buildShuffledOptionOrder(
  options: readonly string[],
  correctIndex: number,
  type?: string,
  rng: Rng = Math.random,
): { order: number[]; options: string[]; correctIndex: number } {
  const baseOrder = options.map((_, i) => i);
  if (shouldSkipOptionShuffle(options, type)) {
    return { order: baseOrder, options: [...options], correctIndex };
  }
  const order = shuffle(baseOrder, rng);
  return {
    order,
    options: order.map((i) => options[i]),
    correctIndex: order.indexOf(correctIndex),
  };
}

/** True when `order` is a valid permutation of `0..length-1`. */
export function isValidOptionOrder(order: readonly number[] | undefined, length: number): boolean {
  if (!Array.isArray(order) || order.length !== length) return false;
  const seen = new Set<number>();
  for (const idx of order) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= length || seen.has(idx)) return false;
    seen.add(idx);
  }
  return seen.size === length;
}

/**
 * Apply a saved option shuffle order to a quiz question, keeping `correctIndex` and per-option
 * `distractorRationale` aligned with the displayed option order. Returns `q` unchanged if invalid.
 */
export function applyOptionOrder<
  T extends {
    options: readonly string[];
    correctIndex: number;
    distractorRationale?: readonly string[];
  },
>(q: T, savedOrder: readonly number[] | undefined): T {
  if (!isValidOptionOrder(savedOrder, q.options.length)) return q;
  const order = savedOrder!;
  const nextCorrect = order.indexOf(q.correctIndex);
  if (nextCorrect < 0) return q;
  return {
    ...q,
    options: order.map((oi) => q.options[oi]),
    correctIndex: nextCorrect,
    ...(Array.isArray(q.distractorRationale) && q.distractorRationale.length === q.options.length
      ? { distractorRationale: order.map((oi) => q.distractorRationale![oi]) }
      : {}),
  };
}

/** Normalize cloze / fill-in-the-blank answers identically on browser and server. */
export function normalizeClozeAnswer(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/^[.,;:!?"'`]+|[.,;:!?"'`]+$/g, "")
    .replace(/\s+/g, " ");
}

/** Randomise option order and keep the answer key correct; skip True/False and All/None/Both options. */
export function shuffleQuestion(q: APlusQuestion, rng: Rng = Math.random): APlusQuestion {
  if ((q.type === "mcq" || q.type === "scenario") && q.options && q.correctIndex !== undefined) {
    if (shouldSkipOptionShuffle(q.options, q.type)) return q;
    const shuffled = buildShuffledOptionOrder(q.options, q.correctIndex, q.type, rng);
    return {
      ...q,
      options: shuffled.options,
      correctIndex: shuffled.correctIndex,
    };
  }
  if (q.type === "matching" && q.pairs) return { ...q, pairs: q.pairs };
  return q;
}

export function difficultyCounts(qs: Pick<APlusQuestion, "difficulty">[]) {
  const c: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  qs.forEach((q) => (c[q.difficulty] += 1));
  return c;
}

/**
 * Trim over-represented difficulties toward 30/40/30 without discarding the
 * only questions that cover a chapter. Never invents questions.
 */
export function balanceDifficulty(qs: APlusQuestion[], rng: Rng = Math.random): APlusQuestion[] {
  const target: Record<Difficulty, number> = { easy: 0.3, medium: 0.4, hard: 0.3 };
  const by: Record<Difficulty, APlusQuestion[]> = {
    easy: shuffle(
      qs.filter((q) => q.difficulty === "easy"),
      rng,
    ),
    medium: shuffle(
      qs.filter((q) => q.difficulty === "medium"),
      rng,
    ),
    hard: shuffle(
      qs.filter((q) => q.difficulty === "hard"),
      rng,
    ),
  };
  // Largest total such that no bucket needs more than it has.
  const total = Math.floor(
    Math.min(
      ...(Object.keys(target) as Difficulty[]).map((d) =>
        by[d].length === 0 ? Infinity : by[d].length / target[d],
      ),
      qs.length,
    ),
  );
  if (!Number.isFinite(total) || total < 10) return qs; // too small to trim
  const keep = new Set<APlusQuestion>();
  (Object.keys(target) as Difficulty[]).forEach((d) =>
    by[d].slice(0, Math.max(1, Math.round(total * target[d]))).forEach((q) => keep.add(q)),
  );
  // Keep at least one question for every chapter that had one.
  qs.forEach((q) => {
    if (![...keep].some((k) => k.chapterId === q.chapterId)) keep.add(q);
  });
  return qs.filter((q) => keep.has(q));
}

/* ── Report ───────────────────────────────────────────────── */

/** Every chunk that still lacks notes, cards or questions, with the pages it covers. */
export function findMissingChunks(
  analysis: Pick<AnalysisResult, "chunks">,
  results: Record<string, ChunkResult>,
): MissingChunkEntry[] {
  return analysis.chunks.flatMap((c) => {
    const r = results[c.key];
    const fields: ChunkField[] = [];
    if (!r?.notes?.trim()) fields.push("notes");
    if (!r?.cards?.length) fields.push("cards");
    if (!r?.questions?.length) fields.push("questions");
    if (!fields.length) return [];
    return [
      {
        key: c.key,
        chapterId: c.chapterId,
        chapterTitle: c.chapterTitle,
        range: c.range,
        fields,
      },
    ];
  });
}

/**
 * The same for a set whose document is no longer stored: only whole chapters are known. The keys
 * match no chunk, so a retry answers that the document must be uploaded again.
 */
export function missingFromCoverage(coverage: CoverageRow[] | undefined): MissingChunkEntry[] {
  return (coverage ?? []).flatMap((row) => {
    const fields: ChunkField[] = [];
    if (!row.notes) fields.push("notes");
    if (!row.cards) fields.push("cards");
    if (!row.questions) fields.push("questions");
    return fields.length
      ? [
          {
            key: `chapter:${row.chapterId}`,
            chapterId: row.chapterId,
            chapterTitle: row.title,
            range: row.range,
            fields,
          },
        ]
      : [];
  });
}

export function buildReport(params: {
  analysis: AnalysisResult;
  results: Record<string, ChunkResult>;
  cards: APlusCardDraft[];
  questions: APlusQuestion[];
  notesChapters: Set<string>;
  removed: { cards: number; questions: number };
  verified: APlusReport["verified"];
  extraWarnings?: string[];
  tokens?: number;
}): APlusReport {
  const { analysis, results } = params;
  const doneChunks = analysis.chunks.filter((c) => results[c.key]);
  const covered = new Set<number>();
  for (const c of doneChunks) {
    for (const m of c.text.matchAll(/^\[(?:Page|Slide|Section)\s+(\d+)\]/gm))
      covered.add(Number(m[1]));
  }
  const unitsTotal = analysis.units.length;
  const warnings = [...analysis.warnings, ...(params.extraWarnings ?? [])];
  const missingChunks = findMissingChunks(analysis, results);
  const missingNotesChunks = missingChunks.filter((m) => m.fields.includes("notes"));
  if (missingNotesChunks.length) {
    warnings.push(`Notes missing for ${missingNotesChunks.map((m) => m.range).join(", ")}.`);
  }
  const missing = analysis.chapters.filter((ch) => !params.notesChapters.has(ch.id));
  if (missing.length && !missingNotesChunks.length)
    warnings.push(`Notes missing for: ${missing.map((m) => m.title).join("; ")}.`);
  const failedChunks = analysis.chunks.length - doneChunks.length;
  if (failedChunks > 0)
    warnings.push(`${failedChunks} section(s) could not be processed — use Retry to finish them.`);

  // Judge the engine per field: one chunk can have AI-written notes and offline-built questions.
  let aiFields = 0;
  let offlineFields = 0;
  for (const c of doneChunks) {
    const r = results[c.key];
    const off = offlineFieldsOf(r).length;
    offlineFields += off;
    aiFields += CHUNK_FIELDS.filter((f) => r[f] !== undefined).length - off;
  }
  const d = difficultyCounts(params.questions);
  const total = params.questions.length || 1;
  if (params.questions.length >= 10) {
    const pct = (n: number) => Math.round((n / total) * 100);
    if (Math.abs(pct(d.easy) - 30) > 15 || Math.abs(pct(d.hard) - 30) > 15)
      warnings.push(
        `Difficulty mix is ${pct(d.easy)}% easy / ${pct(d.medium)}% medium / ${pct(d.hard)}% hard (target 30/40/30).`,
      );
  }
  return {
    sourcePct: unitsTotal ? Math.round((covered.size / unitsTotal) * 100) : 0,
    unitsTotal,
    unitsCovered: covered.size,
    coverage: analysis.chapters.map((ch) => ({
      chapterId: ch.id,
      title: ch.title,
      range: ch.range,
      notes: params.notesChapters.has(ch.id),
      cards: params.cards.filter((c) => c.topic === ch.title).length,
      questions: params.questions.filter((q) => q.chapterId === ch.id).length,
    })),
    missingChunks,
    warnings,
    difficulty: d,
    removed: params.removed,
    verified: params.verified,
    engine: aiFields && offlineFields ? "mixed" : aiFields ? "ai" : "offline",
    tokensEstimated:
      params.tokens ?? doneChunks.reduce((n, c) => n + estimateTokens(c.text) * 4, 0),
  };
}

const EXAM_TYPES: ExamQType[] = [
  "mcq",
  "true-false",
  "fill-blank",
  "short-answer",
  "matching",
  "scenario",
  "calculation",
];
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];

/** The page/slide/section numbers a chunk actually holds. */
export function unitNumbers(chunk: Pick<Chunk, "text">): Set<number> {
  return new Set(
    [...(chunk.text ?? "").matchAll(/^\[(?:Page|Slide|Section)\s+(\d+)\]/gm)].map((m) =>
      Number(m[1]),
    ),
  );
}

const allWithin = (ref: string, units: Set<number>) => {
  const numbers = ref.match(/\d+/g)?.map(Number) ?? [];
  return numbers.length > 0 && numbers.every((n) => units.has(n));
};

/** A model's page reference, kept only if the chunk has those pages — never a made-up one. */
export function checkedRef(ref: unknown, chunk: Chunk): string {
  const text = typeof ref === "string" || typeof ref === "number" ? String(ref).trim() : "";
  const units = unitNumbers(chunk);
  if (!units.size) return text || chunk.range;
  return text && allWithin(text, units) ? text : chunk.range;
}

/** Removes "(Slide 9)"-style citations in notes that point outside the chunk they were written from. */
export function cleanNoteRefs(markdown: string, chunk: Chunk): string {
  const units = unitNumbers(chunk);
  if (!units.size) return markdown;
  return markdown.replace(
    /[ \t]*[[(](?:slides?|pages?|sections?|pp?\.)\s*\d+(?:\s*(?:[-–,&]|and|to)\s*(?:slides?|pages?|sections?)?\s*\d+)*[\])]/gi,
    (cite) => (allWithin(cite, units) ? cite : ""),
  );
}

/** A question exactly as a model returned it: untrusted JSON, so every field is `unknown` until checked. */
type RawQuestion = {
  question?: unknown;
  type?: unknown;
  difficulty?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  pairs?: unknown;
  answer?: unknown;
  acceptable?: unknown;
  explanation?: unknown;
  sourceRef?: unknown;
};
type RawPair = { left?: unknown; right?: unknown };

/** One question as a model returned it → the shape the app stores (or null if unusable). */
export function normaliseQuestion(input: unknown, chunk: Chunk, n: number): APlusQuestion | null {
  const raw = input as RawQuestion | null | undefined;
  if (!raw || typeof raw.question !== "string") return null;
  const type: ExamQType = EXAM_TYPES.includes(raw.type as ExamQType)
    ? (raw.type as ExamQType)
    : "mcq";
  const difficulty: Difficulty = DIFFS.includes(raw.difficulty as Difficulty)
    ? (raw.difficulty as Difficulty)
    : "medium";
  // Models fill every field of the schema, so a fill-in-the-blank often arrives with
  // "options": [] and "correctIndex": 0 — noise that must not look like a multiple-choice key.
  const choice = type === "mcq" || type === "scenario" || type === "true-false";
  const options =
    choice && Array.isArray(raw.options) && raw.options.length > 0
      ? raw.options.map((o: unknown) => stripRefs(String(o)))
      : undefined;
  const correctIndex =
    options && Number.isInteger(raw.correctIndex) ? (raw.correctIndex as number) : undefined;
  const pairs =
    type === "matching" && Array.isArray(raw.pairs)
      ? raw.pairs
          .filter((p: RawPair | null): p is RawPair => Boolean(p?.left && p?.right))
          .map((p) => ({ left: String(p.left), right: String(p.right) }))
      : undefined;
  const q: APlusQuestion = {
    id: `q-${hashText(chunk.key + n + raw.question)}`,
    chapterId: chunk.chapterId,
    chapterTitle: chunk.chapterTitle,
    type,
    difficulty,
    question: stripRefs(raw.question),
    options,
    correctIndex,
    // The option text is the single source of truth for the key, so shuffling can never desync it.
    answer:
      options && correctIndex !== undefined && options[correctIndex] !== undefined
        ? options[correctIndex]
        : stripRefs(String(raw.answer ?? "")),
    acceptable:
      Array.isArray(raw.acceptable) && raw.acceptable.length
        ? raw.acceptable.map(String)
        : undefined,
    pairs,
    explanation: String(raw.explanation ?? ""),
    sourceRef: checkedRef(raw.sourceRef, chunk),
  };
  return q;
}

/**
 * Every chunk's cards and questions as course-wide lists, in document order. Chapter names are
 * stamped from this run's chunks rather than trusted from the stored results: those can come from an
 * earlier run, or another upload of the same pages, that named the chapter differently, and the
 * coverage report and chapter filters match on the name.
 */
export function collectMaterials(
  chunks: Chunk[],
  results: Record<string, ChunkResult>,
): { cards: APlusCardDraft[]; questions: APlusQuestion[] } {
  // Each item says whether the offline engine wrote it, so the study screens can ask for a review.
  const mark = (chunk: Chunk, field: ChunkField) => ({
    offline: offlineFieldsOf(results[chunk.key]).includes(field),
  });
  return {
    cards: chunks.flatMap((c) =>
      (results[c.key]?.cards ?? []).map((card) => ({
        ...card,
        topic: c.chapterTitle,
        ...mark(c, "cards"),
      })),
    ),
    questions: chunks.flatMap((c) =>
      (results[c.key]?.questions ?? []).map((q) => ({
        ...q,
        chapterId: c.chapterId,
        chapterTitle: c.chapterTitle,
        ...mark(c, "questions"),
      })),
    ),
  };
}

/**
 * How much of a set's cards or questions were built without AI. Sets saved before items were
 * flagged carry no flags at all; then only their report says how they were built.
 */
export function offlineShare(
  items: Array<{ offline?: boolean }>,
  builtBy?: APlusReport["engine"],
): "all" | "some" | null {
  if (!items.length) return null;
  if (items.every((item) => item.offline === undefined))
    return builtBy === "offline" ? "all" : builtBy === "mixed" ? "some" : null;
  const offline = items.filter((item) => item.offline).length;
  return offline === 0 ? null : offline === items.length ? "all" : "some";
}

/**
 * The items a study set ends up with after it is (re)built: what was not built from the document
 * (the student's own cards, extra questions they asked for) stays, beside the new build.
 */
export function keepOwnItems<T extends { id: string }>(
  existing: T[] | undefined,
  built: T[],
  builtPrefix: string,
): T[] {
  return [...(existing ?? []).filter((item) => !item.id.startsWith(builtPrefix)), ...built];
}

/** A line of an ASCII diagram or flow: arrows, rules, box drawing. */
const DIAGRAM_LINE = /(-{2,}|={2,}|<-|->|[│┌└├┐┘┤─]|\+-|\|.*\|)/;
/** A quote line that opens a callout of its own: a bold label or one of the callout emoji. */
const NEW_CALLOUT = /^(\*\*[^*]{2,40}\*\*|[🎯⚠💡⚡])/u;
const LIST_MARK = /^\s*([-*•]|\d+[.)])\s+/;

/** The lines of one callout as a single paragraph; list items are separated by bullets. */
function joinQuote(lines: string[]): string {
  let out = "";
  for (const raw of lines) {
    const item = LIST_MARK.test(raw);
    const text = (item ? raw.replace(LIST_MARK, "") : raw).trim();
    if (out === "") out = text;
    else out += `${item && !/:\**$/.test(out) ? " •" : ""} ${text}`;
  }
  return out;
}

/**
 * The on-screen renderer draws every "> " line as a callout of its own, so a callout that a model
 * continued over several lines (a worked example, an ASCII diagram) shows up as a stack of one-line
 * boxes. Fold such a run into a single callout, and move diagrams and quoted code into a fenced
 * block so they keep their shape. Callouts that each open with a label or emoji stay separate.
 * Everything that is not a quote is left alone, and running it twice changes nothing more.
 */
export function tidyNotes(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!lines[i].startsWith(">")) {
      out.push(lines[i++]);
      continue;
    }
    // One run of consecutive quote lines, cut into callouts. Blank quote lines and the fence
    // markers themselves are dropped; what sat between the fences is kept as code.
    const callouts: { text: string[]; code: string[] }[] = [];
    let fenced = false;
    for (; i < lines.length && lines[i].startsWith(">"); i++) {
      const line = lines[i].replace(/^>\s?/, "").trimEnd();
      if (/^\s*```/.test(line)) {
        fenced = !fenced;
        continue;
      }
      if (!line.trim()) continue;
      let cur = callouts[callouts.length - 1];
      if (!cur || (!fenced && NEW_CALLOUT.test(line.trim())))
        callouts.push((cur = { text: [], code: [] }));
      (fenced ? cur.code : cur.text).push(line);
    }
    for (const c of callouts) {
      const [head = "", ...tail] = c.text;
      const diagram = tail.filter((l) => DIAGRAM_LINE.test(l)).length >= 2;
      const text = joinQuote(diagram ? [head] : c.text);
      const code = diagram ? [...tail, ...c.code] : c.code;
      if (text) out.push(`> ${text}`);
      if (code.length) out.push("", "```", ...code, "```", "");
    }
    // The fence above ends in a blank line; the one that already follows the quote is enough.
    if (out[out.length - 1] === "" && !lines[i]?.trim()) out.pop();
  }
  return out.join("\n");
}

/**
 * Inline "[Slide 4]" / "(Pages 3-5)" / "[Section 2]" markers belong in the reference field, not in
 * question text. ("Section" is what Word documents are divided into.)
 */
export function stripRefs(s: string): string {
  return s
    .replace(
      /\s*[[(](?:slides?|pages?|sections?|pp?\.)\s*\d+(?:\s*(?:[-–,&]|and|to)\s*(?:slides?|pages?|sections?)?\s*\d+)*[\])]/gi,
      "",
    )
    .replace(/\s+([?.!,;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/* ── Unified pre-save context-aware validator ─────────────── */

const PRONOUN_TERM =
  /^(?:they|them|their|theirs|it|its|this|that|these|those|he|him|his|she|her|hers|we|us|our|ours|you|your|yours|i|me|my|mine|there|here|someone|something|anything|everything|nothing|some|any|many|most|all|both|several|few|other|others|another|one|ones|who|whom|whose|which|what)$/i;

const GENERIC_BARE_TERMS = new Set([
  "table",
  "tables",
  "figure",
  "figures",
  "chart",
  "charts",
  "diagram",
  "diagrams",
  "graph",
  "graphs",
  "data",
  "item",
  "items",
  "thing",
  "things",
  "type",
  "types",
  "kind",
  "kinds",
  "way",
  "ways",
  "list",
  "lists",
  "example",
  "examples",
  "note",
  "notes",
  "section",
  "sections",
  "chapter",
  "chapters",
  "page",
  "pages",
  "slide",
  "slides",
  "overview",
  "summary",
  "introduction",
  "conclusion",
  "concept",
  "concepts",
  "method",
  "methods",
  "process",
  "processes",
  "system",
  "systems",
  "value",
  "values",
  "group",
  "groups",
  "part",
  "parts",
  "point",
  "points",
  "step",
  "steps",
  "factor",
  "factors",
  "issue",
  "issues",
  "area",
  "areas",
  "aspect",
  "aspects",
  "case",
  "cases",
  "form",
  "forms",
  "level",
  "levels",
  "result",
  "results",
  "reason",
  "reasons",
]);

const BROKEN_VERB_RE =
  /\b(?:is|are|was|were)\s+(?:represents|means|describes|shows|contains|consists|provides|measures|studies|explains|stores|uses|defines|gives|makes|causes|produces|allows|enables|helps|forms|creates|builds|calculates|computes|displays)\b/i;

const CHAIN_OF_THOUGHT_RE =
  /\b(?:wait,\s*let me|let me set\s+correctindex|let me reconsider|actually,\s*let me change|i need to set\s+correctindex)\b/i;

const INCOMPLETE_TAIL_RE =
  /(?:^|\s)(?:a|an|the|and|or|nor|but|of|to|in|on|at|for|with|by|from|as|that|which|who|whose|is|are|was|were|be|been|being|such|than|if|when|while|where|because|into|onto|upon|about|between|through|via|per|its|their|his|her|your|our|this|these|those|can|may|will|should|would|could|not|including|showing\s+the\s+count|displaying\s+the\s+count|showing\s+the\s+number|of\s+the|used\s+for|defined\s+as|refers\s+to|consists\s+of|known\s+as|such\s+as)\s*[.,;:\-–—]*$/i;

const SOURCE_REF_RE =
  /(?:^|\b)(?:page|pages|pp?\.?|slide|slides|section|sections|sec\.?|chapter|ch\.?|ገጽ|ክፍል)\s*\d+/iu;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Valid only when it names a specific page, slide, or section. */
export function hasValidSourceRef(ref: unknown): boolean {
  return typeof ref === "string" && SOURCE_REF_RE.test(ref.trim());
}

/**
 * Context-aware term check: rejects bare pronouns ("They") and bare generic nouns ("Tables"),
 * while accepting qualified terms ("Database table", "Frequency table", "Numerical data").
 */
export function validateTerm(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’.,:;!?]+$/g, "")
    .replace(/^(?:a|an|the)\s+/i, "")
    .trim();
  if (cleaned.length < 2) return "invalid term (too short)";
  if (/^\d+$/.test(cleaned)) return "invalid term (number only)";
  if (PRONOUN_TERM.test(cleaned)) return `invalid term (pronoun "${cleaned}")`;
  if (!cleaned.includes(" ") && GENERIC_BARE_TERMS.has(cleaned.toLowerCase())) {
    return `invalid term (generic word "${cleaned}")`;
  }
  return null;
}

/** Rejects cut-off phrases, unbalanced brackets, and doubled-verb grammar glitches. */
export function isIncompleteSentence(raw: string): boolean {
  const text = raw.trim();
  if (!text) return true;
  if (BROKEN_VERB_RE.test(text)) return true;
  if (INCOMPLETE_TAIL_RE.test(text)) return true;
  if (/[([{“][^)\]}”]*$/.test(text)) return true;
  const openParens = text.match(/\(/g)?.length ?? 0;
  const closeParens = text.match(/\)/g)?.length ?? 0;
  if (openParens !== closeParens) return true;
  const openBrackets = text.match(/\[/g)?.length ?? 0;
  const closeBrackets = text.match(/\]/g)?.length ?? 0;
  if (openBrackets !== closeBrackets) return true;
  return false;
}

/** True when a definition simply repeats its term without adding meaning. */
export function isCircularDefinition(term: string, definition: string): boolean {
  const t = norm(term.replace(/^(?:a|an|the)\s+/i, ""));
  const d = norm(definition.replace(/^(?:a|an|the)\s+/i, ""));
  if (!t || !d) return false;
  if (t === d) return true;
  const tTokens = tokens(term);
  const dTokens = tokens(definition);
  if (tTokens.size === 0 || dTokens.size === 0) return false;
  let shared = 0;
  dTokens.forEach((w) => {
    if (tTokens.has(w)) shared++;
  });
  return dTokens.size <= 4 && shared / dTokens.size >= 0.75;
}

/** Splits a cloze sentence into text segments and hides the answer everywhere before submission. */
export function maskClozeSentence(
  sentenceWithBlank: string,
  blankAnswer: string,
): { segments: string[]; hadLeak: boolean } {
  const marker = /_{3,}|\[[^\]]{0,120}\]/g;
  const rawSegments = marker.test(sentenceWithBlank)
    ? sentenceWithBlank.split(/_{3,}|\[[^\]]{0,120}\]/)
    : [sentenceWithBlank];
  const answer = blankAnswer.trim();
  let hadLeak = false;
  if (answer.length >= 3) {
    const answerRe = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(answer)}(?![\\p{L}\\p{N}])`, "giu");
    const masked = rawSegments.map((seg) => {
      if (answerRe.test(seg)) {
        hadLeak = true;
        answerRe.lastIndex = 0;
        return seg.replace(answerRe, "__________");
      }
      return seg;
    });
    return { segments: masked, hadLeak };
  }
  return { segments: rawSegments, hadLeak };
}

/** True if the answer leaks verbatim outside the blank slot or inside the hint. */
export function clozeLeaksAnswer(question: string, answer: string, hint?: string): boolean {
  const ans = answer.trim();
  if (ans.length < 3) return false;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(ans)}(?![\\p{L}\\p{N}])`, "iu");
  const withoutBlank = question.replace(/_{3,}|\[[^\]]{0,120}\]/g, " ");
  if (re.test(withoutBlank)) return true;
  if (hint && re.test(hint)) return true;
  return false;
}

function extractTestedTerm(text: string): string | null {
  const quoted = text.match(
    /(?:define|explain|what is meant by|what is|describes)\s+[“"']([^”"'—–-]{1,60})[”"']/i,
  );
  if (quoted) return quoted[1].trim();
  const bare = text.match(/^(?:define|what is meant by|what is)\s+([^?.!:]{1,50})[?.!]?$/i);
  if (bare) return bare[1].trim();
  return null;
}

export interface ValidationOutcome<T> {
  ok: boolean;
  item: T;
  reasons: string[];
}

export function validateCard(
  c: APlusCardDraft,
  opts: { requireSourceRef?: boolean } = {},
): ValidationOutcome<APlusCardDraft> {
  const requireRef = opts.requireSourceRef !== false;
  const reasons: string[] = [];
  const base = cardIssue(c);
  if (base) reasons.push(base);

  const front = c.front.trim();
  const back = c.back.trim();

  if (BROKEN_VERB_RE.test(front) || BROKEN_VERB_RE.test(back)) {
    reasons.push("broken verb phrasing");
  }
  if (isIncompleteSentence(back) && !isValueAnswer(back)) {
    reasons.push("incomplete definition");
  }
  const frontTerm = extractTestedTerm(front);
  if (frontTerm) {
    const termErr = validateTerm(frontTerm);
    if (termErr) reasons.push(termErr);
    if (isCircularDefinition(frontTerm, back)) reasons.push("circular definition");
  }
  if (/which term matches/i.test(front)) {
    const termErr = validateTerm(back);
    if (termErr) reasons.push(termErr);
  }
  if (requireRef && !hasValidSourceRef(c.sourceRef)) {
    reasons.push("missing source page/slide/section");
  }
  return { ok: reasons.length === 0, item: c, reasons: [...new Set(reasons)] };
}

export function validateQuestion(
  q: APlusQuestion & { marks?: number; hint?: string },
  opts: { requireSourceRef?: boolean } = {},
): ValidationOutcome<APlusQuestion> {
  const requireRef = opts.requireSourceRef !== false;
  const reasons: string[] = [];
  const base = questionIssue(q);
  if (base) reasons.push(base);

  const stem = q.question.trim();
  const ans = q.answer.trim();
  const exp = (q.explanation ?? "").trim();

  if (BROKEN_VERB_RE.test(stem) || BROKEN_VERB_RE.test(ans) || BROKEN_VERB_RE.test(exp)) {
    reasons.push("broken verb phrasing");
  }
  if (CHAIN_OF_THOUGHT_RE.test(exp)) {
    reasons.push("explanation leaks AI reasoning");
  }

  if (q.type === "mcq" || q.type === "scenario") {
    const o = q.options ?? [];
    if (
      q.correctIndex !== undefined &&
      o[q.correctIndex] !== undefined &&
      ans &&
      optionKey(ans) !== optionKey(o[q.correctIndex])
    ) {
      reasons.push("answer conflicts with correctIndex");
    }
    const correctText = q.correctIndex !== undefined ? (o[q.correctIndex] ?? "") : "";
    if (
      correctText.length >= 4 &&
      !isValueAnswer(correctText) &&
      new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(correctText)}(?![\\p{L}\\p{N}])`, "iu").test(stem)
    ) {
      reasons.push("answer revealed in question");
    }
    // Check if the MCQ stem asks for a description that itself is cut off
    const descMatch = stem.match(/[“"]([^”"]{8,})[”"]/);
    if (descMatch && isIncompleteSentence(descMatch[1])) {
      reasons.push("incomplete definition in question");
    }
    if (/which term is described/i.test(stem)) {
      const termErr = validateTerm(correctText || ans);
      if (termErr) reasons.push(termErr);
    }
  } else if (q.type === "fill-blank") {
    const hasBlank = /_{3,}|\[\s*\]|\[blank\]|\[[^\]]{1,120}\]/i.test(stem);
    if (!hasBlank) reasons.push("no blank in sentence");
    if (clozeLeaksAnswer(stem, ans, q.hint)) reasons.push("answer revealed in question");
    const termErr = validateTerm(ans);
    if (termErr && !isValueAnswer(ans)) reasons.push(termErr);
    if (isIncompleteSentence(stem.replace(/_{3,}|\[[^\]]{0,120}\]/g, ans))) {
      reasons.push("incomplete sentence");
    }
  } else if (q.type === "true-false") {
    const tested = extractTestedTerm(stem);
    if (tested) {
      const termErr = validateTerm(tested);
      if (termErr) reasons.push(termErr);
    }
    const descMatch = stem.match(/[“"—–-]\s*[“"']?([^”"']{12,})[”"']?\.?$/);
    if (descMatch && isIncompleteSentence(descMatch[1])) {
      reasons.push("incomplete definition in question");
    }
  } else if (q.type === "short-answer" || q.type === "calculation") {
    const marks = q.marks ?? 10;
    const words = ans.split(/\s+/).filter(Boolean).length;
    if (q.type === "short-answer" && marks >= 5 && words < 20) {
      reasons.push("written model answer too short for marks");
    }
    if (isIncompleteSentence(ans) && !isValueAnswer(ans)) {
      reasons.push("incomplete model answer");
    }
    const tested = extractTestedTerm(stem);
    if (tested) {
      const termErr = validateTerm(tested);
      if (termErr) reasons.push(termErr);
      if (isCircularDefinition(tested, ans)) reasons.push("circular definition");
    }
  }

  if (requireRef && !hasValidSourceRef(q.sourceRef)) {
    reasons.push("missing source page/slide/section");
  }

  return { ok: reasons.length === 0, item: q, reasons: [...new Set(reasons)] };
}

/** Single batch validator run before saving any card or question. */
export function validateBatch(
  cards: APlusCardDraft[],
  questions: APlusQuestion[],
  opts: { requireSourceRef?: boolean; questionDupThreshold?: number } = {},
): {
  validCards: APlusCardDraft[];
  rejectedCards: Array<{ item: APlusCardDraft; reasons: string[] }>;
  validQuestions: APlusQuestion[];
  rejectedQuestions: Array<{ item: APlusQuestion; reasons: string[] }>;
  duplicatesRemoved: number;
} {
  const validCards: APlusCardDraft[] = [];
  const rejectedCards: Array<{ item: APlusCardDraft; reasons: string[] }> = [];
  let duplicatesRemoved = 0;

  for (const raw of cards) {
    const c = { ...raw, front: raw.front.trim(), back: raw.back.trim() };
    const check = validateCard(c, opts);
    if (!check.ok) {
      rejectedCards.push({ item: c, reasons: check.reasons });
      continue;
    }
    const isDup = validCards.some((k) => {
      if (differentFigures(k.front, c.front)) return false;
      const f = similarity(k.front, c.front);
      if (isValueAnswer(c.back)) return f >= 0.8;
      const b = similarity(k.back, c.back);
      return f >= 0.8 || b >= 0.9 || ((f >= 0.5 || containment(k.front, c.front) >= 1) && b >= 0.5);
    });
    if (isDup) {
      duplicatesRemoved++;
      rejectedCards.push({ item: c, reasons: ["duplicate flashcard"] });
      continue;
    }
    validCards.push(c);
  }

  const validQuestions: APlusQuestion[] = [];
  const rejectedQuestions: Array<{ item: APlusQuestion; reasons: string[] }> = [];
  const threshold = opts.questionDupThreshold ?? 0.75;

  for (const q of questions) {
    const check = validateQuestion(q, opts);
    if (!check.ok) {
      rejectedQuestions.push({ item: q, reasons: check.reasons });
      continue;
    }
    const isDup = validQuestions.some(
      (k) => similarity(questionContent(k), questionContent(q)) >= threshold,
    );
    if (isDup) {
      duplicatesRemoved++;
      rejectedQuestions.push({ item: q, reasons: ["duplicate question"] });
      continue;
    }
    validQuestions.push(q);
  }

  return { validCards, rejectedCards, validQuestions, rejectedQuestions, duplicatesRemoved };
}

/** Deterministic content key so unchanged rebuilt items keep their ID and progress. */
export function stableItemSignature(item: {
  front?: string;
  back?: string;
  question?: string;
  options?: string[];
  answer?: string;
  prompt?: string;
  modelAnswer?: string;
  sentenceWithBlank?: string;
  blankAnswer?: string;
}): string {
  const parts = [
    item.front ?? "",
    item.back ?? "",
    item.question ?? "",
    (item.options ?? []).join("|"),
    item.answer ?? "",
    item.prompt ?? "",
    item.modelAnswer ?? "",
    item.sentenceWithBlank ?? "",
    item.blankAnswer ?? "",
  ].map(norm);
  return hashText(parts.join("||"));
}

/* ── Student-facing cloze answer redaction ────────────────── */

export interface StudentFillBlankShape {
  id: string;
  sentenceWithBlank?: string;
  blankAnswer?: string;
  acceptedAlternatives?: string[];
  explanation?: string;
  hint?: string;
  userAnswer?: string;
  isCorrect?: boolean;
  redacted?: boolean;
  [k: string]: unknown;
}

/**
 * Removes `blankAnswer`, `acceptedAlternatives`, `explanation`, masked `[answer]` markers, and
 * answer-leaking hints from an unsubmitted fill-in-the-blank before it leaves the server.
 * Submitted items (`isCorrect !== undefined`) keep their feedback.
 */
export function redactStudentFillBlank<T extends StudentFillBlankShape>(item: T): T {
  if (item.isCorrect !== undefined) return item;
  const answer = typeof item.blankAnswer === "string" ? item.blankAnswer.trim() : "";
  const rawSentence = typeof item.sentenceWithBlank === "string" ? item.sentenceWithBlank : "";
  const masked = maskClozeSentence(rawSentence, answer);
  const safeSentence = masked.segments.join("____");
  const safeHint =
    typeof item.hint === "string" &&
    answer.length >= 3 &&
    new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(answer)}(?![\\p{L}\\p{N}])`, "iu").test(item.hint)
      ? undefined
      : item.hint;

  const out: Record<string, unknown> = { ...item, sentenceWithBlank: safeSentence, redacted: true };
  delete out.blankAnswer;
  delete out.acceptedAlternatives;
  delete out.explanation;
  if (safeHint === undefined) delete out.hint;
  else out.hint = safeHint;
  return out as T;
}

/** Redacts every unsubmitted cloze item inside a study set's `data_json` payload. */
export function redactStudentStudySetData<T extends Record<string, unknown>>(data: T): T {
  if (!data || typeof data !== "object") return data;
  if (!Array.isArray(data.fillBlanks)) return data;
  return {
    ...data,
    fillBlanks: data.fillBlanks.map((fb) =>
      fb && typeof fb === "object" ? redactStudentFillBlank(fb as StudentFillBlankShape) : fb,
    ),
  };
}

/** Redacts every fill-blank question inside `aplus_exam_json` before it leaves the server. */
export function redactStudentAplusExam<T extends { questions?: unknown[] } | null>(exam: T): T {
  if (!exam || !Array.isArray(exam.questions)) return exam;
  return {
    ...exam,
    questions: exam.questions.map((raw) => {
      if (!raw || typeof raw !== "object") return raw;
      const q = raw as Record<string, unknown>;
      if (q.type !== "fill-blank") return raw;
      const answer = typeof q.answer === "string" ? q.answer.trim() : "";
      const rawQuestion = typeof q.question === "string" ? q.question : "";
      const safeQuestion = maskClozeSentence(rawQuestion, answer).segments.join("____");
      const safeHint =
        typeof q.hint === "string" &&
        answer.length >= 3 &&
        new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(answer)}(?![\\p{L}\\p{N}])`, "iu").test(q.hint)
          ? undefined
          : q.hint;
      const out: Record<string, unknown> = { ...q, question: safeQuestion, redacted: true };
      delete out.answer;
      delete out.acceptable;
      delete out.explanation;
      if (safeHint === undefined) delete out.hint;
      else out.hint = safeHint;
      return out;
    }),
  };
}

/**
 * Restores authoritative cloze answer fields from Postgres when a client snapshot sends back
 * redacted (`redacted: true`) or answer-stripped `fillBlanks` items, preventing saves from ever
 * wiping grading keys in the database.
 */
export function preserveRedactedFillBlanks<T extends Record<string, unknown>>(
  incomingData: T,
  existingData: Record<string, unknown> | null | undefined,
): T {
  if (!incomingData || typeof incomingData !== "object") return incomingData;
  if (!Array.isArray(incomingData.fillBlanks)) return incomingData;
  if (!existingData || !Array.isArray(existingData.fillBlanks)) return incomingData;
  const existingById = new Map<string, Record<string, unknown>>();
  for (const raw of existingData.fillBlanks) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : "";
    if (id) existingById.set(id, item);
  }
  return {
    ...incomingData,
    fillBlanks: incomingData.fillBlanks.map((raw) => {
      if (!raw || typeof raw !== "object") return raw;
      const fb = raw as Record<string, unknown>;
      const id = typeof fb.id === "string" ? fb.id : "";
      const prev = id ? existingById.get(id) : undefined;
      if (!prev) return raw;
      const hasPrevAnswer = typeof prev.blankAnswer === "string" && prev.blankAnswer.trim() !== "";
      const incomingBlank =
        fb.redacted === true ||
        (hasPrevAnswer && (typeof fb.blankAnswer !== "string" || fb.blankAnswer.trim() === ""));
      if (!incomingBlank) return raw;
      const merged: Record<string, unknown> = { ...fb };
      if (hasPrevAnswer) merged.blankAnswer = prev.blankAnswer;
      if (merged.acceptedAlternatives === undefined && prev.acceptedAlternatives !== undefined) {
        merged.acceptedAlternatives = prev.acceptedAlternatives;
      }
      if (
        (merged.explanation === undefined || merged.explanation === "") &&
        prev.explanation !== undefined
      ) {
        merged.explanation = prev.explanation;
      }
      if (merged.hint === undefined && prev.hint !== undefined) merged.hint = prev.hint;
      if (typeof prev.sentenceWithBlank === "string" && prev.sentenceWithBlank.trim()) {
        merged.sentenceWithBlank = prev.sentenceWithBlank;
      }
      delete merged.redacted;
      return merged;
    }),
  };
}

/**
 * Restores authoritative `fill-blank` grading keys inside `aplus_exam_json` when a client sync
 * sends back redacted `fill-blank` items hydrated from the server.
 */
export function preserveRedactedAplusExam<T extends { questions?: unknown[] } | null>(
  incomingExam: T,
  existingExam: { questions?: unknown[] } | null | undefined,
): T {
  if (!incomingExam || !Array.isArray(incomingExam.questions)) return incomingExam;
  if (!existingExam || !Array.isArray(existingExam.questions)) return incomingExam;
  const existingById = new Map<string, Record<string, unknown>>();
  for (const raw of existingExam.questions) {
    if (!raw || typeof raw !== "object") continue;
    const q = raw as Record<string, unknown>;
    const id = typeof q.id === "string" ? q.id : "";
    if (q.type === "fill-blank" && id) existingById.set(id, q);
  }
  return {
    ...incomingExam,
    questions: incomingExam.questions.map((raw) => {
      if (!raw || typeof raw !== "object") return raw;
      const q = raw as Record<string, unknown>;
      if (q.type !== "fill-blank") return raw;
      const id = typeof q.id === "string" ? q.id : "";
      const prev = id ? existingById.get(id) : undefined;
      if (!prev) return raw;
      const hasPrevAnswer = typeof prev.answer === "string" && prev.answer.trim() !== "";
      const incomingBlank =
        q.redacted === true ||
        (hasPrevAnswer && (typeof q.answer !== "string" || q.answer.trim() === ""));
      if (!incomingBlank) return raw;
      const merged: Record<string, unknown> = { ...q };
      if (hasPrevAnswer) merged.answer = prev.answer;
      if (merged.acceptable === undefined && prev.acceptable !== undefined) {
        merged.acceptable = prev.acceptable;
      }
      if (
        (merged.explanation === undefined || merged.explanation === "") &&
        prev.explanation !== undefined
      ) {
        merged.explanation = prev.explanation;
      }
      if (merged.hint === undefined && prev.hint !== undefined) merged.hint = prev.hint;
      if (typeof prev.question === "string" && prev.question.trim()) {
        merged.question = prev.question;
      }
      delete merged.redacted;
      return merged;
    }),
  };
}
