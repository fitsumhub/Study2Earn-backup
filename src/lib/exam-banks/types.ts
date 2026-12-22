import type { MCQuestion } from "@/lib/exam-data";

/** Compact tuple: [question, [optA, optB, optC, optD], correctIndex, explanation]. */
export type RawChapterQuestion = readonly [
  question: string,
  options: readonly [string, string, string, string],
  correctIndex: 0 | 1 | 2 | 3,
  explanation: string,
];

/** Map of chapter ID (e.g. "ch-1") -> 50 chapter-specific MCQs. */
export type CourseQuestionBank = Record<string, readonly RawChapterQuestion[]>;

/** Expand compact chapter tuples into full MCQuestion records. */
export function expandChapterBank(
  courseId: string,
  chapterId: string,
  raw: readonly RawChapterQuestion[],
): MCQuestion[] {
  return raw.map(([question, options, correctIndex, explanation], i) => ({
    id: `${courseId}-${chapterId}-q${i + 1}`,
    question,
    options: [...options],
    correctIndex,
    explanation,
  }));
}
