import type { MCQuestion } from "@/lib/exam-data";

import { expandChapterBank, type CourseQuestionBank } from "./types";

const cache = new Map<string, CourseQuestionBank>();

type BankModule = { default: CourseQuestionBank };

/** Lazy per-course dynamic imports keep /login and other routes completely free of exam bank weight. */
const LOADERS: Record<string, () => Promise<BankModule>> = {
  "emerging-tech": () => import("./emerging-tech"),
  "general-physics": () => import("./general-physics"),
  inclusiveness: () => import("./inclusiveness"),
  "general-biology": () => import("./general-biology"),
  "math-natural": () => import("./math-natural"),
  "math-social": () => import("./math-social"),
  "english-i": () => import("./english-i"),
  "english-ii": () => import("./english-ii"),
  "physical-fitness": () => import("./physical-fitness"),
  "moral-citizenship": () => import("./moral-citizenship"),
  economics: () => import("./economics"),
  "global-affairs": () => import("./global-affairs"),
  "geography-ethiopia": () => import("./geography-ethiopia"),
  "general-psychology": () => import("./general-psychology"),
  entrepreneurship: () => import("./entrepreneurship"),
  anthropology: () => import("./anthropology"),
  "exit-cs": () => import("./exit-cs"),
  "exit-se": () => import("./exit-se"),
  "exit-accounting": () => import("./exit-accounting"),
  "exit-management": () => import("./exit-management"),
  "exit-law": () => import("./exit-law"),
  "exit-nursing": () => import("./exit-nursing"),
};

export function hasCuratedBank(courseId: string): boolean {
  return courseId in LOADERS;
}

export function getCachedCourseBank(courseId: string): CourseQuestionBank | null {
  return cache.get(courseId) ?? null;
}

export function getCachedChapterQuestions(
  courseId: string,
  chapterId: string,
): MCQuestion[] | null {
  const bank = cache.get(courseId);
  const raw = bank?.[chapterId];
  if (!raw || raw.length === 0) return null;
  return expandChapterBank(courseId, chapterId, raw);
}

export async function loadCourseExamBank(courseId: string): Promise<CourseQuestionBank | null> {
  const existing = cache.get(courseId);
  if (existing) return existing;
  const loader = LOADERS[courseId];
  if (!loader) return null;
  try {
    const mod = await loader();
    cache.set(courseId, mod.default);
    return mod.default;
  } catch {
    return null;
  }
}

export function sampleQuestionsFromBank(
  questions: MCQuestion[],
  count: number,
  seed: number,
): MCQuestion[] {
  const arr = [...questions];
  let s = Math.abs(Math.floor(seed)) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const chosen = arr.slice(0, Math.min(Math.max(1, count), arr.length));
  return chosen.map((q, idx) => {
    let os = Math.abs(Math.floor(seed + idx * 997)) || 1;
    const indexed = q.options.map((text, i) => ({ text, isCorrect: i === q.correctIndex }));
    for (let i = indexed.length - 1; i > 0; i--) {
      os = (os * 1103515245 + 12345) & 0x7fffffff;
      const j = os % (i + 1);
      [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
    }
    return {
      ...q,
      options: indexed.map((o) => o.text),
      correctIndex: indexed.findIndex((o) => o.isCorrect),
    };
  });
}
