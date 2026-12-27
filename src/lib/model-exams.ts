/**
 * Model exams: one full-length practice paper per category, mixed from the hand-written question
 * banks of that category's courses. Practice only: no XP, no certificate or chapter progress.
 * Pure rules, shared by the server, the pages and the tests.
 */
import { examCourses, type ExamCourse } from "@/lib/exam-data";
import { drawPaper, type PaperQuestion } from "@/lib/exam-paper";
import type { MCQuestion } from "@/lib/exam-data";
import { createRng } from "@/lib/question-gen/rng";

/** The `course_id` of every model-exam attempt. No real course may use it. */
export const MODEL_COURSE_ID = "model";
export const MODEL_EXAMS_KEY = "study2earn-model-exams";

export const MODEL_CATEGORIES = [
  { id: "natural-science", name: "Natural Science", level: "freshman" },
  { id: "social-science", name: "Social Science", level: "freshman" },
  { id: "common", name: "Common", level: "freshman" },
  { id: "computing", name: "Computing", level: "exit" },
  { id: "business", name: "Business", level: "exit" },
  { id: "law", name: "Law", level: "exit" },
  { id: "health", name: "Health", level: "exit" },
] as const;

export type ModelCategory = (typeof MODEL_CATEGORIES)[number];
export type ModelCategoryId = ModelCategory["id"];
export type ModelCategoryConfig = { enabled: boolean; questions: number; minutes: number };
export type ModelExamsConfig = {
  enabled: boolean;
  categories: Record<ModelCategoryId, ModelCategoryConfig>;
};

export const MODEL_LIMITS = {
  questions: { min: 10, max: 200 },
  minutes: { min: 10, max: 240 },
} as const;

export const getModelCategory = (id: string) => MODEL_CATEGORIES.find((c) => c.id === id);

export function coursesInModelCategory(category: ModelCategory): ExamCourse[] {
  return examCourses.filter((c) =>
    category.level === "exit"
      ? c.level === "exit" && c.department === category.name
      : c.level !== "exit" && c.category === category.name,
  );
}

const whole = (value: unknown, fallback: number, { min, max }: { min: number; max: number }) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Whatever was saved, made safe to use. Missing values take the defaults. */
export function modelExamsConfig(saved: unknown): ModelExamsConfig {
  const raw = (saved && typeof saved === "object" ? saved : {}) as Partial<ModelExamsConfig>;
  const categories = {} as ModelExamsConfig["categories"];
  for (const { id, level } of MODEL_CATEGORIES) {
    const c = (raw.categories?.[id] ?? {}) as Partial<ModelCategoryConfig>;
    categories[id] = {
      enabled: c.enabled !== false,
      questions: whole(c.questions, level === "exit" ? 100 : 50, MODEL_LIMITS.questions),
      minutes: whole(c.minutes, level === "exit" ? 120 : 60, MODEL_LIMITS.minutes),
    };
  }
  return { enabled: raw.enabled !== false, categories };
}

/**
 * One paper of up to `count` questions, shared as evenly as the pools allow between the courses,
 * in a mixed order with shuffled options. Deterministic for a seed.
 */
export function drawModelPaper(
  pools: readonly (readonly MCQuestion[])[],
  count: number,
  seed: number,
): PaperQuestion[] {
  const quota = pools.map(() => 0);
  let left = count;
  // One question per course per round, skipping courses that have run out.
  while (left > 0) {
    let gave = false;
    for (let i = 0; i < pools.length && left > 0; i++) {
      if (quota[i] >= pools[i].length) continue;
      quota[i] += 1;
      left -= 1;
      gave = true;
    }
    if (!gave) break;
  }
  const paper = pools.flatMap((pool, i) => drawPaper(pool, quota[i], seed + i * 7919));
  return createRng(seed).shuffle(paper);
}

/** A model exam shaped like a course with one chapter, so the exam screen can run it. */
export function modelExamCourse(category: ModelCategory): ExamCourse {
  const defaults = modelExamsConfig(undefined).categories[category.id];
  return {
    id: MODEL_COURSE_ID,
    name: "Model Exam",
    short: "Model Exam",
    category: category.level === "exit" ? "Common" : category.name,
    level: category.level,
    durationMinutes: defaults.minutes,
    questionsPerExam: defaults.questions,
    chapters: [{ id: category.id, title: `${category.name} Model Exam` }],
  };
}
