/**
 * Generated question banks for the chapter mock exams.
 *
 * Every chapter of each course in LOADERS gets up to GENERATED_PER_CHAPTER (1,000) distinct
 * questions built from that chapter's facts and calculation generators
 * (src/lib/question-gen/courses/*). Uniqueness is strict (see build.ts): a chapter whose content
 * cannot fill 1,000 genuinely different questions gets fewer, never repeats.
 * Course files load on demand, so only the course a student opens is downloaded.
 */

import type { MCQuestion } from "@/lib/exam-data";

import { buildChapterQuestions, RepeatGuard } from "./build";
import type { CourseSpec, GeneratedQuestion } from "./types";

export { GENERATED_PER_CHAPTER, GENERATOR_VERSION } from "./build";
export { pickExamQuestions, shuffleOptions } from "./select";
export { isIndependentlyChecked, verifyQuestion } from "./verify";
export type { GeneratedQuestion } from "./types";

/** Size of each chapter's full question pool (hand-written questions first, then generated). */
export const QUESTIONS_PER_CHAPTER = 1000;

type SpecModule = { default: CourseSpec };

const LOADERS: Record<string, () => Promise<SpecModule>> = {
  "emerging-tech": () => import("./courses/emerging-tech"),
  "general-physics": () => import("./courses/general-physics"),
  inclusiveness: () => import("./courses/inclusiveness"),
  "general-biology": () => import("./courses/general-biology"),
  "math-natural": () => import("./courses/math-natural"),
  "math-social": () => import("./courses/math-social"),
  "english-i": () => import("./courses/english-i"),
  "english-ii": () => import("./courses/english-ii"),
  "physical-fitness": () => import("./courses/physical-fitness"),
  "moral-citizenship": () => import("./courses/moral-citizenship"),
  economics: () => import("./courses/economics"),
  "global-affairs": () => import("./courses/global-affairs"),
  "geography-ethiopia": () => import("./courses/geography-ethiopia"),
  "general-psychology": () => import("./courses/general-psychology"),
  entrepreneurship: () => import("./courses/entrepreneurship"),
  anthropology: () => import("./courses/anthropology"),
};

const specCache = new Map<string, CourseSpec>();
const chapterCache = new Map<string, GeneratedQuestion[]>();

export function hasGeneratedCourse(courseId: string): boolean {
  return courseId in LOADERS;
}

export async function loadCourseSpec(courseId: string): Promise<CourseSpec | null> {
  const cached = specCache.get(courseId);
  if (cached) return cached;
  const loader = LOADERS[courseId];
  if (!loader) return null;
  try {
    const mod = await loader();
    specCache.set(courseId, mod.default);
    return mod.default;
  } catch {
    return null;
  }
}

/** Generated questions for a chapter whose course is already loaded; null otherwise. */
export function getCachedGeneratedChapter(
  courseId: string,
  chapterId: string,
): GeneratedQuestion[] | null {
  const key = `${courseId}:${chapterId}`;
  const hit = chapterCache.get(key);
  if (hit) return hit;
  const spec = specCache.get(courseId)?.[chapterId];
  if (!spec) return null;
  const built = buildChapterQuestions(courseId, chapterId, spec);
  chapterCache.set(key, built);
  return built;
}

export async function loadGeneratedChapter(
  courseId: string,
  chapterId: string,
): Promise<GeneratedQuestion[] | null> {
  await loadCourseSpec(courseId);
  return getCachedGeneratedChapter(courseId, chapterId);
}

/**
 * One chapter pool of at most `total` questions: hand-written questions first, then generated
 * questions. A generated question is skipped when it repeats a hand-written stem, or asks for the
 * same answer in nearly the same words (a paraphrase of a hand-written question).
 */
export function combineQuestionPool<T extends MCQuestion>(
  handWritten: readonly T[],
  generated: readonly GeneratedQuestion[],
  total = QUESTIONS_PER_CHAPTER,
): Array<T | GeneratedQuestion> {
  const pool: Array<T | GeneratedQuestion> = handWritten.slice(0, total);
  const handGuard = new RepeatGuard();
  for (const q of pool) handGuard.add(q.question, q.options[q.correctIndex] ?? "");
  for (const q of generated) {
    if (pool.length >= total) break;
    const answer = q.options[q.correctIndex] ?? "";
    if (handGuard.hasStem(q.question) || handGuard.check(q.question, answer)) continue;
    pool.push(q);
  }
  return pool;
}
