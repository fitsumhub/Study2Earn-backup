/**
 * Rules for one mock-exam paper: the lengths offered, the time allowed, drawing the questions,
 * keeping an attempt's exact questions when it is resumed, and scoring.
 *
 * Pure functions (no React, no storage), so the rules can be tested in Node.
 */

import type { ExamCourse, MCQuestion } from "@/lib/exam-data";
import { hashString } from "@/lib/question-gen/rng";
import { pickExamQuestions } from "@/lib/question-gen/select";

/** Where a question on a paper comes from. */
export type QuestionOrigin = "hand-written" | "generated";

export type PaperQuestion = MCQuestion & {
  origin?: QuestionOrigin;
  /** True when a separate checker recomputed this calculation's answer from the question text. */
  checked?: boolean;
};

/** The longest paper one sitting offers, however large the pool is. */
export const LONGEST_PAPER = 50;
/** The middle paper length offered when the pool is large enough. */
export const EXTENDED_PAPER = 25;

type CourseTiming = Pick<ExamCourse, "durationMinutes" | "questionsPerExam">;

/**
 * Paper lengths offered for a pool: the course's standard paper, 25, and the longest (50, or the
 * standard paper itself when an admin set a longer one).
 */
export function paperLengths(course: CourseTiming, poolSize: number): number[] {
  const longest = Math.min(Math.max(LONGEST_PAPER, course.questionsPerExam), poolSize);
  const lengths = [course.questionsPerExam, EXTENDED_PAPER, longest].filter(
    (n) => n > 0 && n <= longest,
  );
  return [...new Set(lengths)].sort((a, b) => a - b);
}

/**
 * Minutes allowed for a paper. The course's standard paper keeps its set time; a longer paper keeps
 * the same pace per question, so 25 questions get 2.5 times the time of a 10-question paper rather
 * than the same time.
 */
export function examMinutesFor(course: CourseTiming, count: number): number {
  if (count <= course.questionsPerExam) return course.durationMinutes;
  const minutesPerQuestion = course.durationMinutes / course.questionsPerExam;
  return Math.ceil(count * minutesPerQuestion);
}

/**
 * Short fingerprint of a question pool (ids, wording, options and answers). Saved with an attempt,
 * so a changed question bank is noticed instead of silently giving a resumed attempt new questions.
 */
export function poolFingerprint(pool: readonly MCQuestion[]): string {
  const parts: string[] = [String(pool.length)];
  for (const q of pool) {
    parts.push(
      `${q.id}\u0001${q.question}\u0001${q.options.join("\u0002")}\u0001${q.correctIndex}`,
    );
  }
  return `${pool.length}-${hashString(parts.join("\u0003")).toString(36)}`;
}

function originOf(q: MCQuestion): QuestionOrigin {
  // Generated questions carry their source ("fact" or "calc"); hand-written ones do not.
  return "source" in q && typeof (q as { source?: unknown }).source === "string"
    ? "generated"
    : "hand-written";
}

/** Copy of a question with only the fields a paper needs (no generator internals). */
function toPaperQuestion(q: MCQuestion, checked: boolean): PaperQuestion {
  const out: PaperQuestion = {
    id: q.id,
    question: q.question,
    options: [...q.options],
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    origin: originOf(q),
  };
  if (checked) out.checked = true;
  return out;
}

/**
 * Draw one paper: `count` questions (fewer if the pool is smaller), no question twice, options
 * shuffled. Deterministic for a given seed.
 */
export function drawPaper(
  pool: readonly MCQuestion[],
  count: number,
  seed: number,
  isChecked: (q: MCQuestion) => boolean = () => false,
): PaperQuestion[] {
  if (pool.length === 0 || count <= 0) return [];
  const picked = pickExamQuestions(pool, Math.min(count, pool.length), seed);
  return picked.map((q) => toPaperQuestion(q, isChecked(q)));
}

/** A saved paper is usable when every question has an id, a stem, options and a valid answer. */
export function isValidPaper(paper: unknown): paper is PaperQuestion[] {
  if (!Array.isArray(paper) || paper.length === 0) return false;
  const ids = new Set<string>();
  for (const q of paper) {
    if (!q || typeof q !== "object") return false;
    const { id, question, options, correctIndex, explanation } = q as Partial<PaperQuestion>;
    if (typeof id !== "string" || !id || ids.has(id)) return false;
    ids.add(id);
    if (typeof question !== "string" || typeof explanation !== "string") return false;
    if (!Array.isArray(options) || options.length < 2) return false;
    if (options.some((o) => typeof o !== "string")) return false;
    if (typeof correctIndex !== "number" || correctIndex < 0 || correctIndex >= options.length)
      return false;
  }
  return true;
}

export type SavedPaperInfo = {
  attemptSeed: number;
  questionCount?: number;
  answers: Record<string, number>;
  /** Exact questions of the attempt (saved since question-bank versioning). */
  paper?: unknown;
  /** Fingerprint of the pool the attempt was drawn from. */
  poolVersion?: string;
};

export type RestoreResult =
  | { ok: true; paper: PaperQuestion[]; from: "snapshot" | "seed" }
  | { ok: false; reason: "changed" | "empty" };

/**
 * The exact paper of a saved attempt. Attempts saved with a snapshot get it back unchanged. Older
 * attempts are rebuilt from their seed only when the question bank is provably the same: the
 * fingerprint matches, or (attempts saved before fingerprints) every answered question is on the
 * rebuilt paper. Otherwise the attempt cannot be restored faithfully and the caller must say so.
 */
export function restorePaper(
  saved: SavedPaperInfo,
  pool: readonly MCQuestion[],
  fallbackCount: number,
  isChecked?: (q: MCQuestion) => boolean,
): RestoreResult {
  if (isValidPaper(saved.paper)) {
    return { ok: true, paper: saved.paper, from: "snapshot" };
  }
  if (pool.length === 0) return { ok: false, reason: "empty" };
  const rebuilt = drawPaper(
    pool,
    saved.questionCount ?? fallbackCount,
    saved.attemptSeed,
    isChecked,
  );
  if (saved.poolVersion !== undefined) {
    return saved.poolVersion === poolFingerprint(pool)
      ? { ok: true, paper: rebuilt, from: "seed" }
      : { ok: false, reason: "changed" };
  }
  const onPaper = new Set(rebuilt.map((q) => q.id));
  const answered = Object.keys(saved.answers ?? {});
  return answered.every((id) => onPaper.has(id))
    ? { ok: true, paper: rebuilt, from: "seed" }
    : { ok: false, reason: "changed" };
}

export type PaperScore = { correct: number; total: number; percent: number };

/** Score a paper: a question counts only when its saved answer is the correct option. */
export function scorePaper(
  paper: readonly MCQuestion[],
  answers: Readonly<Record<string, number>>,
): PaperScore {
  const total = paper.length;
  if (total === 0) return { correct: 0, total: 0, percent: 0 };
  let correct = 0;
  for (const q of paper) if (answers[q.id] === q.correctIndex) correct += 1;
  return { correct, total, percent: Math.round((correct / total) * 100) };
}
