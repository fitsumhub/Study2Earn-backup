/**
 * Shared pure exam quality rules, answer-skew checks, full template matching, XP rule checks,
 * and safe option shuffling. Safe to import on both server and client (no React, no browser APIs).
 */
import { RULES, examPassXp } from "./business-rules";
import { questionTemplates } from "./exam-data";

// ── Single-source policy constants ────────────────────────────────────────────

/** Minimum question count before answer-letter skew checks apply. */
export const ANSWER_SKEW_MIN_QUESTIONS = 5;
/** Block publishing when one option letter is correct for 75% or more of questions (banks of 5+). */
export const ANSWER_SKEW_BLOCK_RATIO = 0.75;
/** Warn when one option letter is correct for 50% or more (up to <75%) of questions (banks of 5+). */
export const ANSWER_SKEW_WARN_RATIO = 0.5;

/** Minimum questions before single-letter repetition (period 1) is flagged as a cycle. */
export const ANSWER_CYCLE_MIN_SAME = 6;
/** Minimum questions before multi-letter repeating cycles (period 2..12) are flagged. */
export const ANSWER_CYCLE_MIN_QUESTIONS = 12;
/** Minimum full periods required to flag a multi-letter repeating answer cycle. */
export const ANSWER_CYCLE_MIN_PERIODS = 3;
/** Minimum match ratio (0..1) to flag a repeating answer cycle (catches near-exact cycles too). */
export const ANSWER_CYCLE_MATCH_RATIO = 0.9;
/** Longest repeating cycle period checked (covers ABCD, CDAB, CBDDACDD, 12-letter keys, etc.). */
export const ANSWER_CYCLE_MAX_PERIOD = 12;

export const MAX_CHAPTER_XP = examPassXp(100);

// ── Types ─────────────────────────────────────────────────────────────────────

export type QualityQuestionInput = {
  id: string;
  question: string;
  options: readonly string[];
  correctIndex: number;
  explanation?: string;
};

export type QualityExamInput = {
  id: string;
  title?: string;
  chapterTitle?: string;
  published?: boolean;
  questions: number;
  xpReward?: number;
  questionBank?: readonly QualityQuestionInput[];
};

export type ExamIssueFix = "questions" | "settings" | "shuffle" | "xp";

export type ExamIssue = {
  code:
    | "empty_bank"
    | "too_few_questions"
    | "empty_stem"
    | "fewer_than_two_options"
    | "empty_option"
    | "invalid_correct_answer"
    | "template_question"
    | "answer_skew_block"
    | "answer_skew_warn"
    | "answer_cycle_block"
    | "duplicate_stem"
    | "missing_explanation"
    | "xp_above_server_max";
  severity: "blocking" | "warning";
  message: string;
  fix: ExamIssueFix;
  questionId?: string;
  questionNumber?: number;
};

export type AnswerDistribution = {
  counts: number[];
  letters: string[];
  total: number;
  topIndex: number;
  topLetter: string;
  topCount: number;
  topRatio: number;
};

export type AnswerKeyCycle = {
  pattern: string;
  period: number;
  matches: number;
  total: number;
  ratio: number;
  exact: boolean;
};

export type ExamQualityReport = {
  canPublish: boolean;
  blocking: ExamIssue[];
  warnings: ExamIssue[];
  distribution: AnswerDistribution;
  cycle: AnswerKeyCycle | null;
  templateCount: number;
  brokenCount: number;
  duplicateCount: number;
};

export type BlockedExam = {
  id: string;
  title: string;
  reasons: string[];
};

export type ShuffleSkip = {
  id: string;
  questionNumber: number;
  reason: string;
};

export type ShuffleResult<T extends QualityQuestionInput> = {
  questions: T[];
  shuffledCount: number;
  skipped: ShuffleSkip[];
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type CompiledTemplate = {
  stemRegex: RegExp;
  optionSet: string[];
};

/**
 * Compile every shipped template into a FULL anchored stem pattern (`{course}`/`{chapter}` as
 * non-empty wildcards) paired with its exact normalized option set. Both must match so real
 * questions that merely begin with a similar phrase (e.g. "The relationship between...") pass.
 */
const COMPILED_TEMPLATES: CompiledTemplate[] = questionTemplates.map((tpl) => {
  const parts = normalize(tpl.stem).split(/(\{course\}|\{chapter\})/);
  const pattern = parts
    .map((part) => {
      if (part === "{course}" || part === "{chapter}") return ".+";
      return escapeRegex(part);
    })
    .join("");
  return {
    stemRegex: new RegExp(`^${pattern}$`),
    optionSet: tpl.options.map(normalize).sort(),
  };
});

function sameSortedSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** True only when a question matches both a known template's full stem AND its full option set. */
export function isTemplateQuestion(q: QualityQuestionInput): boolean {
  const stem = normalize(q.question ?? "");
  if (!stem || !Array.isArray(q.options) || q.options.length === 0) return false;
  const opts = q.options.map((o) => normalize(String(o ?? ""))).sort();
  return COMPILED_TEMPLATES.some(
    (tpl) => tpl.stemRegex.test(stem) && sameSortedSet(opts, tpl.optionSet),
  );
}

export function getAnswerDistribution(
  questions: readonly QualityQuestionInput[],
): AnswerDistribution {
  let maxLen = 4;
  for (const q of questions) {
    if (Array.isArray(q.options) && q.options.length > maxLen) maxLen = q.options.length;
  }
  const counts = Array.from({ length: maxLen }, () => 0);
  const letters = counts.map((_, i) => String.fromCharCode(65 + i));
  let total = 0;

  for (const q of questions) {
    if (
      Array.isArray(q.options) &&
      Number.isInteger(q.correctIndex) &&
      q.correctIndex >= 0 &&
      q.correctIndex < q.options.length
    ) {
      counts[q.correctIndex] += 1;
      total += 1;
    }
  }

  let topIndex = 0;
  let topCount = 0;
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] > topCount) {
      topCount = counts[i];
      topIndex = i;
    }
  }

  return {
    counts,
    letters,
    total,
    topIndex,
    topLetter: letters[topIndex] ?? "A",
    topCount,
    topRatio: total > 0 ? topCount / total : 0,
  };
}

/**
 * Detect exact or near-exact repeating answer-key cycles (e.g. `ABCD` × 12.5 or `CBDDACDD` × 6.25).
 * Returns the shortest repeating pattern found, or null if the answer sequence has no cycle.
 */
export function detectAnswerKeyCycle(
  questions: readonly QualityQuestionInput[],
): AnswerKeyCycle | null {
  const letters: string[] = [];
  for (const q of questions) {
    if (
      Array.isArray(q.options) &&
      Number.isInteger(q.correctIndex) &&
      q.correctIndex >= 0 &&
      q.correctIndex < q.options.length
    ) {
      letters.push(String.fromCharCode(65 + q.correctIndex));
    }
  }
  const n = letters.length;
  if (n < ANSWER_CYCLE_MIN_SAME) return null;

  const maxPeriod = Math.min(ANSWER_CYCLE_MAX_PERIOD, Math.floor(n / 2));
  for (let p = 1; p <= maxPeriod; p++) {
    if (p === 1) {
      if (n < ANSWER_CYCLE_MIN_SAME) continue;
    } else {
      if (n < Math.max(ANSWER_CYCLE_MIN_QUESTIONS, p * ANSWER_CYCLE_MIN_PERIODS)) continue;
    }
    // Pick the most frequent letter at each offset so a glitch in question #1/#2 never hides a cycle.
    const patternChars: string[] = [];
    let matches = 0;
    for (let offset = 0; offset < p; offset++) {
      const counts = new Map<string, number>();
      let bestLetter = letters[offset] ?? "A";
      let bestCount = 0;
      for (let i = offset; i < n; i += p) {
        const ch = letters[i];
        const next = (counts.get(ch) ?? 0) + 1;
        counts.set(ch, next);
        if (next > bestCount) {
          bestCount = next;
          bestLetter = ch;
        }
      }
      patternChars.push(bestLetter);
      matches += bestCount;
    }
    const ratio = matches / n;
    if (ratio >= ANSWER_CYCLE_MATCH_RATIO) {
      return {
        pattern: patternChars.join(""),
        period: p,
        matches,
        total: n,
        ratio,
        exact: matches === n,
      };
    }
  }
  return null;
}

/** Per-question plain-language validation issues. */
export function getQuestionQualityIssues(
  q: QualityQuestionInput,
  questionNumber?: number,
): ExamIssue[] {
  const issues: ExamIssue[] = [];
  const label = questionNumber ? `Question #${questionNumber}` : "Question";
  const stem = typeof q.question === "string" ? q.question.trim() : "";
  const options = Array.isArray(q.options) ? q.options : [];
  const filled = options.filter((o) => typeof o === "string" && o.trim().length > 0);
  const hasEmpty = options.some((o) => typeof o !== "string" || o.trim().length === 0);

  if (!stem) {
    issues.push({
      code: "empty_stem",
      severity: "blocking",
      message: `${label} is missing question text.`,
      fix: "questions",
      questionId: q.id,
      questionNumber,
    });
  }

  if (options.length < 2 || filled.length < 2) {
    issues.push({
      code: "fewer_than_two_options",
      severity: "blocking",
      message: `${label} needs at least 2 filled answer options.`,
      fix: "questions",
      questionId: q.id,
      questionNumber,
    });
  } else if (hasEmpty) {
    issues.push({
      code: "empty_option",
      severity: "blocking",
      message: `${label} has an empty answer option.`,
      fix: "questions",
      questionId: q.id,
      questionNumber,
    });
  }

  const validCorrect =
    Number.isInteger(q.correctIndex) &&
    q.correctIndex >= 0 &&
    q.correctIndex < options.length &&
    typeof options[q.correctIndex] === "string" &&
    options[q.correctIndex].trim().length > 0;

  if (!validCorrect) {
    issues.push({
      code: "invalid_correct_answer",
      severity: "blocking",
      message: `${label} has no valid correct answer selected.`,
      fix: "questions",
      questionId: q.id,
      questionNumber,
    });
  }

  if (isTemplateQuestion(q)) {
    issues.push({
      code: "template_question",
      severity: "blocking",
      message: `${label} is still a placeholder template question.`,
      fix: "questions",
      questionId: q.id,
      questionNumber,
    });
  }

  if (typeof q.explanation !== "string" || !q.explanation.trim()) {
    issues.push({
      code: "missing_explanation",
      severity: "warning",
      message: `${label} is missing an explanation.`,
      fix: "questions",
      questionId: q.id,
      questionNumber,
    });
  }

  return issues;
}

/**
 * Full exam-level quality evaluation shared by client UI and server publish gate.
 */
export function evaluateExamQuality(exam: QualityExamInput): ExamQualityReport {
  const bank = Array.isArray(exam.questionBank) ? exam.questionBank : [];
  const blocking: ExamIssue[] = [];
  const warnings: ExamIssue[] = [];
  const distribution = getAnswerDistribution(bank);
  let templateCount = 0;
  let brokenCount = 0;

  const shownCount = Math.max(0, Math.floor(Number(exam.questions) || 0));

  if (bank.length === 0) {
    blocking.push({
      code: "empty_bank",
      severity: "blocking",
      message: "Question bank is empty. Add questions before publishing.",
      fix: "questions",
    });
  } else if (shownCount > 0 && bank.length < shownCount) {
    blocking.push({
      code: "too_few_questions",
      severity: "blocking",
      message: `Bank has ${bank.length} question${bank.length !== 1 ? "s" : ""}, but ${shownCount} are shown per attempt.`,
      fix: "questions",
    });
  }

  // Per-question checks
  const seenStems = new Map<string, number>();
  let duplicateCount = 0;
  for (let i = 0; i < bank.length; i++) {
    const q = bank[i];
    const num = i + 1;
    const issues = getQuestionQualityIssues(q, num);
    const hasBlocking = issues.some((issue) => issue.severity === "blocking");
    if (hasBlocking) brokenCount += 1;
    if (issues.some((issue) => issue.code === "template_question")) templateCount += 1;
    for (const issue of issues) {
      if (issue.severity === "blocking") blocking.push(issue);
      else warnings.push(issue);
    }
    const normStem = typeof q.question === "string" ? normalize(q.question) : "";
    if (normStem) {
      const prevNum = seenStems.get(normStem);
      if (prevNum !== undefined) {
        duplicateCount += 1;
        warnings.push({
          code: "duplicate_stem",
          severity: "warning",
          message: `Question #${num} repeats the same wording as Question #${prevNum}.`,
          fix: "questions",
          questionId: q.id,
          questionNumber: num,
        });
      } else {
        seenStems.set(normStem, num);
      }
    }
  }

  // Answer-letter skew check (single rule with named constants)
  if (distribution.total >= ANSWER_SKEW_MIN_QUESTIONS) {
    const pct = Math.round(distribution.topRatio * 100);
    if (distribution.topRatio >= ANSWER_SKEW_BLOCK_RATIO) {
      blocking.push({
        code: "answer_skew_block",
        severity: "blocking",
        message: `Option ${distribution.topLetter} is the correct answer for ${distribution.topCount}/${distribution.total} questions (${pct}%, limit is ${Math.round(ANSWER_SKEW_BLOCK_RATIO * 100)}%). Shuffle answer positions to fix.`,
        fix: "shuffle",
      });
    } else if (distribution.topRatio >= ANSWER_SKEW_WARN_RATIO) {
      warnings.push({
        code: "answer_skew_warn",
        severity: "warning",
        message: `Option ${distribution.topLetter} is the correct answer for ${distribution.topCount}/${distribution.total} questions (${pct}%). Consider shuffling answer positions for balance.`,
        fix: "shuffle",
      });
    }
  }

  // Repeating answer-key cycle check (blocks predictable keys like ABCD... or CBDDACDD...)
  const cycle = detectAnswerKeyCycle(bank);
  if (cycle) {
    const pct = Math.round(cycle.ratio * 100);
    blocking.push({
      code: "answer_cycle_block",
      severity: "blocking",
      message: cycle.exact
        ? `Answer key repeats the pattern "${cycle.pattern}" across all ${cycle.total} questions. Shuffle answer positions to fix.`
        : `Answer key repeats the pattern "${cycle.pattern}" on ${cycle.matches}/${cycle.total} questions (${pct}%). Shuffle answer positions to fix.`,
      fix: "shuffle",
    });
  }

  // Displayed XP vs. actual server maximum warning (read from business-rules.ts)
  const serverMaxXp = getMaxChapterXp();
  if (typeof exam.xpReward === "number" && exam.xpReward > serverMaxXp) {
    warnings.push({
      code: "xp_above_server_max",
      severity: "warning",
      message: `Displayed XP (${exam.xpReward}) is above the server maximum (${serverMaxXp} XP per chapter at ${RULES.examPassPercent}%+). Students can earn at most ${serverMaxXp} XP.`,
      fix: "xp",
    });
  }

  return {
    canPublish: blocking.length === 0,
    blocking,
    warnings,
    distribution,
    cycle,
    templateCount,
    brokenCount,
    duplicateCount,
  };
}

export function getMaxChapterXp(): number {
  return examPassXp(100);
}

/** Human-readable deduplicated summary list of blocking reasons for a single exam. */
export function summarizeBlockingReasons(report: ExamQualityReport): string[] {
  const out: string[] = [];
  const counts = new Map<string, number>();

  for (const issue of report.blocking) {
    if (
      issue.code === "template_question" ||
      issue.code === "empty_stem" ||
      issue.code === "empty_option" ||
      issue.code === "fewer_than_two_options" ||
      issue.code === "invalid_correct_answer"
    ) {
      counts.set(issue.code, (counts.get(issue.code) ?? 0) + 1);
    } else {
      out.push(issue.message);
    }
  }

  const addGrouped = (code: string, single: string, plural: (n: number) => string) => {
    const n = counts.get(code) ?? 0;
    if (n === 1) out.push(single);
    else if (n > 1) out.push(plural(n));
  };

  addGrouped(
    "template_question",
    "1 placeholder template question must be replaced.",
    (n) => `${n} placeholder template questions must be replaced.`,
  );
  addGrouped(
    "empty_stem",
    "1 question is missing text.",
    (n) => `${n} questions are missing text.`,
  );
  addGrouped(
    "fewer_than_two_options",
    "1 question has fewer than 2 filled options.",
    (n) => `${n} questions have fewer than 2 filled options.`,
  );
  addGrouped(
    "empty_option",
    "1 question has an empty option.",
    (n) => `${n} questions have empty options.`,
  );
  addGrouped(
    "invalid_correct_answer",
    "1 question has no valid correct answer.",
    (n) => `${n} questions have no valid correct answer.`,
  );

  return out;
}

/**
 * Compare incoming exams against the baseline by stable exam ID.
 * Returns ONLY newly-published exams (`incoming.published === true` and baseline was not live)
 * that fail blocking quality checks. Already-live exams are never blocked here.
 */
export function findNewlyPublishedBlockedExams(
  incoming: readonly QualityExamInput[],
  baselineById: ReadonlyMap<string, { published?: boolean }>,
): BlockedExam[] {
  const blocked: BlockedExam[] = [];
  for (const exam of incoming) {
    if (!exam || typeof exam.id !== "string" || exam.published !== true) continue;
    const prev = baselineById.get(exam.id);
    if (prev?.published === true) continue; // Already live — do not block or unpublish.
    const report = evaluateExamQuality(exam);
    if (!report.canPublish) {
      blocked.push({
        id: exam.id,
        title: (exam.chapterTitle || exam.title || exam.id).trim(),
        reasons: summarizeBlockingReasons(report),
      });
    }
  }
  return blocked;
}

/** Partition a bulk publish selection into valid exams and skipped exams with reasons. */
export function partitionBulkPublish<T extends QualityExamInput>(
  exams: readonly T[],
): { publishable: T[]; skipped: BlockedExam[] } {
  const publishable: T[] = [];
  const skipped: BlockedExam[] = [];
  for (const exam of exams) {
    if (exam.published) continue;
    const report = evaluateExamQuality(exam);
    if (report.canPublish) {
      publishable.push(exam);
    } else {
      skipped.push({
        id: exam.id,
        title: (exam.chapterTitle || exam.title || exam.id).trim(),
        reasons: summarizeBlockingReasons(report),
      });
    }
  }
  return { publishable, skipped };
}

/** Parse structured `blockedExamsJson` attached to `ApiError.data` on `exam_quality_blocked`. */
export function parseBlockedExams(error: unknown): BlockedExam[] {
  const raw =
    error &&
    typeof error === "object" &&
    "data" in error &&
    (error as { data?: Record<string, unknown> }).data?.blockedExamsJson;
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is BlockedExam =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as BlockedExam).id === "string" &&
          typeof (item as BlockedExam).title === "string" &&
          Array.isArray((item as BlockedExam).reasons),
      )
      .map((item) => ({
        id: item.id,
        title: item.title,
        reasons: item.reasons.map(String),
      }));
  } catch {
    return [];
  }
}

// ── Safe option shuffling ─────────────────────────────────────────────────────

const POSITION_DEPENDENT_OPTION_PATTERNS: RegExp[] = [
  /\ball\s+of\s+the\s+above\b/i,
  /\bnone\s+of\s+the\s+above\b/i,
  /\ball\s+of\s+these\b/i,
  /\bnone\s+of\s+these\b/i,
  /\bneither\s+(?:[a-e]|option\s+[a-e])\s+nor\s+(?:[a-e]|option\s+[a-e])\b/i,
  /\bboth\s+(?:option\s+)?[a-e]\s+and\s+(?:option\s+)?[a-e]\b/i,
  /\b(?:only|options?)\s+[a-e]\s+and\s+[a-e]\b/i,
  /\b[a-e]\s+and\s+[a-e]\s+only\b/i,
  /\b(?:all|none)\s+above\b/i,
  /\babove\s+(?:options?|choices?|statements?)\b/i,
  /\b(?:first|last)\s+two\s+(?:options?|choices?)\b/i,
  /\bchoices?\s+[a-e]\s+and\s+[a-e]\b/i,
  /^(?:both\s+)?\(?[a-e]\)?\s*(?:&|and|,)\s*\(?[a-e]\)?(?:\s+only)?\.?$/i,
];

/** Returns the reason a question has position-dependent option wording, or null if safe. */
export function positionDependentOptionReason(q: QualityQuestionInput): string | null {
  if (!Array.isArray(q.options)) return null;
  for (const raw of q.options) {
    const opt = String(raw ?? "").trim();
    if (!opt) continue;
    for (const pattern of POSITION_DEPENDENT_OPTION_PATTERNS) {
      if (pattern.test(opt)) {
        return `Option references position/letters ("${opt}").`;
      }
    }
  }
  return null;
}

const EXPLANATION_LETTER_PATTERNS: RegExp[] = [
  /\b(?:option|choice|answer|letter)\s*\(?[A-E]\)?\b/i,
  /\b(?:option|choice|answer|letter)\s+is\s+\(?[A-E]\)?\b/i,
  /\b[A-E]\s+is\s+(?:the\s+)?(?:correct|right|best|true|false|wrong|incorrect)\b/i,
  /\b(?:select|choose|pick)\s+\(?[A-E]\)?\b/i,
  /\bboth\s+\(?[A-E]\)?\s+and\s+\(?[A-E]\)?\b/i,
  /\bneither\s+\(?[A-E]\)?\s+nor\s+\(?[A-E]\)?\b/i,
  /\([A-E]\)/,
  /(?:^|[.;:\n]\s*)[A-E][.)]\s+/,
];

/** True when an explanation references a specific option letter (avoiding false positives on article "a"). */
export function explanationMentionsOptionLetter(explanation: string | undefined): boolean {
  if (typeof explanation !== "string" || !explanation.trim()) return false;
  const text = explanation.trim();
  for (const pattern of EXPLANATION_LETTER_PATTERNS) {
    if (pattern.test(text)) return true;
  }
  return false;
}

/**
 * Shuffle options for each safe question while keeping `correctIndex` pointing at the same option.
 * Skips questions with position-dependent options ("All of the above", "Both A and B", etc.) or
 * explanations that mention an option letter, returning them in `skipped` for manual review.
 */
export function shuffleQuestionOptions<T extends QualityQuestionInput>(
  questions: readonly T[],
  rng: () => number = Math.random,
): ShuffleResult<T> {
  const skipped: ShuffleSkip[] = [];
  let shuffledCount = 0;

  const nextQuestions = questions.map((q, idx) => {
    const questionNumber = idx + 1;
    const posReason = positionDependentOptionReason(q);
    if (posReason) {
      skipped.push({ id: q.id, questionNumber, reason: posReason });
      return q;
    }
    if (explanationMentionsOptionLetter(q.explanation)) {
      skipped.push({
        id: q.id,
        questionNumber,
        reason: "Explanation references an option letter.",
      });
      return q;
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      skipped.push({ id: q.id, questionNumber, reason: "Fewer than 2 options." });
      return q;
    }
    if (
      !Number.isInteger(q.correctIndex) ||
      q.correctIndex < 0 ||
      q.correctIndex >= q.options.length
    ) {
      skipped.push({ id: q.id, questionNumber, reason: "No valid correct answer to track." });
      return q;
    }

    const items = q.options.map((text, optionIdx) => ({
      text,
      isCorrect: optionIdx === q.correctIndex,
    }));
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    const nextCorrect = items.findIndex((item) => item.isCorrect);
    shuffledCount += 1;
    return {
      ...q,
      options: items.map((item) => item.text),
      correctIndex: nextCorrect >= 0 ? nextCorrect : 0,
    };
  });

  return { questions: nextQuestions, shuffledCount, skipped };
}

/** Reject saving an exam with no course or chapter so planned programs cannot become orphans. */
export function getExamPlacementError(courseId: string, chapterId: string): string | null {
  if (!courseId.trim() || !chapterId.trim()) {
    return "Please select both a course and a chapter before saving so this exam lands in the right section.";
  }
  return null;
}

export const EXAM_MIN_DURATION = 5;
export const EXAM_MAX_DURATION = 300;
export const EXAM_MIN_PASS_SCORE = 40;
export const EXAM_MAX_PASS_SCORE = 100;
export const EXAM_MAX_QUESTIONS = 200;

export type ExamSettingsErrors = {
  questions?: string;
  duration?: string;
  passScore?: string;
};

/**
 * Pure validation shared by the exam editor UI and the server publish gate.
 * Rejects non-integers, out-of-range limits, and `questions > bankSize` (when bankSize > 0).
 */
export function validateExamSettings(input: {
  questions: unknown;
  duration: unknown;
  passScore: unknown;
  bankSize?: number;
}): { ok: boolean; errors: ExamSettingsErrors; summary: string[] } {
  const errors: ExamSettingsErrors = {};
  const parseStrictInt = (raw: unknown): number | null => {
    if (typeof raw === "number") return Number.isInteger(raw) ? raw : null;
    const s = String(raw ?? "").trim();
    if (!/^-?\d+$/.test(s)) return null;
    const n = Number(s);
    return Number.isSafeInteger(n) ? n : null;
  };

  const q = parseStrictInt(input.questions);
  if (q === null || q < 1) {
    errors.questions = "Enter a whole number of at least 1 question.";
  } else if (q > EXAM_MAX_QUESTIONS) {
    errors.questions = `Maximum is ${EXAM_MAX_QUESTIONS} questions per attempt.`;
  } else if (typeof input.bankSize === "number" && input.bankSize > 0 && q > input.bankSize) {
    errors.questions = `Cannot exceed the bank size (${input.bankSize} questions available).`;
  }

  const d = parseStrictInt(input.duration);
  if (d === null || d < EXAM_MIN_DURATION || d > EXAM_MAX_DURATION) {
    errors.duration = `Duration must be a whole number between ${EXAM_MIN_DURATION} and ${EXAM_MAX_DURATION} minutes.`;
  }

  const p = parseStrictInt(input.passScore);
  if (p === null || p < EXAM_MIN_PASS_SCORE || p > EXAM_MAX_PASS_SCORE) {
    errors.passScore = `Pass score must be a whole number between ${EXAM_MIN_PASS_SCORE}% and ${EXAM_MAX_PASS_SCORE}%.`;
  }

  const summary = Object.values(errors).filter((x): x is string => Boolean(x));
  return { ok: summary.length === 0, errors, summary };
}
