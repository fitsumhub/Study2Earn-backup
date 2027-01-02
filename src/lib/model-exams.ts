/**
 * Model exams: practice papers mixed from the hand-written question banks of each category.
 * Practice only: no XP, no certificate or chapter progress.
 *
 * A freshman category has one fixed paper (its banks carry no years). An exit category has one
 * paper per year and sitting slot, cut from that year's questions in the banks, so no question
 * text is used twice in a category. Pure rules, shared by the server, the pages and the tests.
 */
import {
  examCourses,
  type ExamCourse,
  type ExitDepartment,
  type MCQuestion,
} from "@/lib/exam-data";
import { drawPaper, type PaperQuestion } from "@/lib/exam-paper";
import { createRng, hashString } from "@/lib/question-gen/rng";

/** The `course_id` of every model-exam attempt. No real course may use it. */
export const MODEL_COURSE_ID = "model";
export const MODEL_EXAMS_KEY = "study2earn-model-exams";

export const MODEL_CATEGORIES = [
  { id: "natural-science", name: "Natural Science", level: "freshman", code: "NAT-MODEL" },
  { id: "social-science", name: "Social Science", level: "freshman", code: "SOC-MODEL" },
  { id: "common", name: "Common", level: "freshman", code: "COM-MODEL" },
  { id: "computing", name: "Computing", level: "exit", code: "COMP-MODEL" },
  { id: "business", name: "Business", level: "exit", code: "BUS-MODEL" },
  { id: "law", name: "Law", level: "exit", code: "LAW-MODEL" },
  { id: "health", name: "Health", level: "exit", code: "HLTH-MODEL" },
] as const;

export type ModelCategory = (typeof MODEL_CATEGORIES)[number];
export type ModelCategoryId = ModelCategory["id"];
export type ModelLevel = "freshman" | "exit";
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

// ── Papers ─────────────────────────────────────────────────────────────────────

/** Where a paper's questions come from: one chapter of one course, with its year if the bank has one. */
export type ModelSource = {
  courseId: string;
  chapterId: string;
  yearEc?: number;
  questions: readonly MCQuestion[];
};

export type ModelPaper = {
  /** `<category>-<year>-model-<n>`, or `<category>-model-1` when the banks carry no year. */
  id: string;
  categoryId: ModelCategoryId;
  /** Ethiopian Calendar year, or null when the banks carry none. */
  year: number | null;
  /** "Model I", "Model II", ... numbered within the year. */
  label: string;
  /** Question ids in paper order. The questions themselves stay on the server. */
  questionIds: string[];
  questionCount: number;
  minutes: number;
};

export type ModelPaperStats = { attempts: number; passed: number };
export type ModelPaperYou = { attempts: number; best: number; passed: boolean } | null;

/** One paper as the browser sees it: no question ids, no answers. */
export type ModelCatalogPaper = Pick<
  ModelPaper,
  "id" | "categoryId" | "year" | "label" | "questionCount" | "minutes"
> & {
  /** Every student's submitted papers on it. */
  community: ModelPaperStats;
  /** The signed-in student's submitted papers on it, or null when signed out or never tried. */
  you: ModelPaperYou;
};

export type ModelCatalogCategory = {
  id: ModelCategoryId;
  name: string;
  level: ModelLevel;
  code: string;
  /** Sittings of this category that are published. Zero means no paper can be offered. */
  publishedSittings: number;
  open: boolean;
  questions: number;
  minutes: number;
  papers: ModelCatalogPaper[];
};

export type ModelCatalog = { enabled: boolean; categories: ModelCatalogCategory[] };

/** A pass rate is shown only once a paper has this many submitted attempts. */
export const MODEL_RATE_MIN_ATTEMPTS = 5;

/** Share of the submitted papers that passed, or undefined until there are enough to show. */
export function modelPassRate(
  papers: readonly Pick<ModelCatalogPaper, "community">[],
): number | undefined {
  const attempts = papers.reduce((sum, p) => sum + p.community.attempts, 0);
  const passed = papers.reduce((sum, p) => sum + p.community.passed, 0);
  return attempts >= MODEL_RATE_MIN_ATTEMPTS ? Math.round((passed / attempts) * 100) : undefined;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export const modelLabel = (n: number) => `Model ${ROMAN[n - 1] ?? n}`;

/** The name a paper is shown under: "2019 E.C. Model I", or "Model I" when there is no year. */
export function modelPaperTitle(paper: { year: number | null; label: string }): string {
  return paper.year ? `${paper.year} E.C. ${paper.label}` : paper.label;
}

/** Minutes for a paper: the set time for a full paper, pro rata for a shorter one. */
export function modelPaperMinutes(count: number, settings: { questions: number; minutes: number }) {
  if (count >= settings.questions) return settings.minutes;
  return Math.max(
    MODEL_LIMITS.minutes.min,
    Math.ceil((count * settings.minutes) / settings.questions),
  );
}

/** The category and year a paper id names, or null when it is not a model paper id. */
export function parseModelPaperId(
  id: string,
): { categoryId: ModelCategoryId; year: number | null; index: number } | null {
  for (const category of MODEL_CATEGORIES) {
    const prefix = `${category.id}-`;
    if (!id.startsWith(prefix)) continue;
    const m = /^(?:(\d{4})-)?model-(\d+)$/.exec(id.slice(prefix.length));
    if (!m) return null;
    return { categoryId: category.id, year: m[1] ? Number(m[1]) : null, index: Number(m[2]) };
  }
  return null;
}

const normalise = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** Questions of several courses in turn, so a paper mixes them. Each list keeps its order. */
function interleave(lists: readonly (readonly MCQuestion[])[]): MCQuestion[] {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  const out: MCQuestion[] = [];
  for (let i = 0; i < longest; i++) {
    for (const list of lists) if (i < list.length) out.push(list[i]);
  }
  return out;
}

/**
 * The papers of one category, built from its banks.
 *
 * Freshman: one fixed paper of `questions` questions, drawn across the courses.
 * Exit: for each year, newest first, that year's questions in bank order, interleaved across the
 * year's courses and cut into papers of the category's length. The last paper of a year may be
 * shorter. A question text is used once in the category; a repeat is left out.
 */
export function buildModelPapers(
  category: ModelCategory,
  sources: readonly ModelSource[],
  settings: ModelCategoryConfig,
): ModelPaper[] {
  const seen = new Set<string>();
  const fresh = (questions: readonly MCQuestion[]) =>
    questions.filter((q) => {
      const key = normalise(q.question);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (category.level === "freshman") {
    const pools = sources.map((s) => fresh(s.questions));
    const paper = drawModelPaper(pools, settings.questions, hashString(category.id));
    if (paper.length === 0) return [];
    return [
      {
        id: `${category.id}-model-1`,
        categoryId: category.id,
        year: null,
        label: modelLabel(1),
        questionIds: paper.map((q) => q.id),
        questionCount: paper.length,
        minutes: modelPaperMinutes(paper.length, settings),
      },
    ];
  }

  const years = [
    ...new Set(sources.map((s) => s.yearEc).filter((y): y is number => typeof y === "number")),
  ].sort((a, b) => b - a);
  const papers: ModelPaper[] = [];
  for (const year of years) {
    const byCourse = new Map<string, MCQuestion[]>();
    for (const s of sources) {
      if (s.yearEc !== year) continue;
      byCourse.set(s.courseId, [...(byCourse.get(s.courseId) ?? []), ...s.questions]);
    }
    const merged = fresh(interleave([...byCourse.values()]));
    for (let start = 0, n = 1; start < merged.length; start += settings.questions, n++) {
      const chunk = merged.slice(start, start + settings.questions);
      papers.push({
        id: `${category.id}-${year}-model-${n}`,
        categoryId: category.id,
        year,
        label: modelLabel(n),
        questionIds: chunk.map((q) => q.id),
        questionCount: chunk.length,
        minutes: modelPaperMinutes(chunk.length, settings),
      });
    }
  }
  return papers;
}

/**
 * A category shaped like a course with one chapter per paper, so the detail and exam pages can
 * reuse the course screens. The chapter id is the paper id.
 */
export function modelCourseFor(
  category: ModelCategory,
  papers: readonly Pick<ModelPaper, "id" | "year" | "label" | "questionCount" | "minutes">[],
  settings: { questions: number; minutes: number },
): ExamCourse {
  const lead = coursesInModelCategory(category)[0];
  return {
    id: MODEL_COURSE_ID,
    name: `${category.name} Model Exams`,
    short: category.name,
    // Freshman names are course categories; an exit category takes its lead course's category.
    category:
      category.level === "freshman"
        ? (category.name as ExamCourse["category"])
        : (lead?.category ?? "Common"),
    level: category.level,
    department: category.level === "exit" ? (category.name as ExitDepartment) : undefined,
    courseCode: category.code,
    durationMinutes: settings.minutes,
    questionsPerExam: settings.questions,
    chapters: papers.map((p) => ({
      id: p.id,
      title: modelPaperTitle(p),
      yearEc: p.year ?? undefined,
      sitting: "Mock" as const,
      questionCount: p.questionCount,
      minutes: p.minutes,
    })),
    coverUrl: lead?.coverUrl,
  };
}
