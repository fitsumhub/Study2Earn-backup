/**
 * Pure schema, validation, ID/code helpers, and merge logic for dynamic Mock Exam courses.
 * Zero browser, React, or server-function imports so both client and server share one source of truth.
 */
import { examCourses, type ExamChapter, type ExamCourse } from "./exam-data";

export type MockCourseCategory = "Natural Science" | "Social Science" | "Common";

export const MOCK_COURSE_CATEGORIES: readonly MockCourseCategory[] = [
  "Natural Science",
  "Social Science",
  "Common",
] as const;

export type MockCourseChapterDef = {
  id: string;
  title: string;
  /** Marks a shipped built-in chapter as hidden/removed without mutating static examCourses. */
  removed?: boolean;
};

export type MockCourseConfig = {
  id: string;
  name: string;
  short: string;
  courseCode?: string;
  category: MockCourseCategory;
  durationMinutes: number;
  questionsPerExam: number;
  description?: string;
  coverUrl?: string;
  chapters: MockCourseChapterDef[];
  archived?: boolean;
  /** True when overriding a built-in `examCourses` entry (enables Reset to default). */
  isBuiltInOverride?: boolean;
  updatedAt?: string;
};

export type MergedMockCourse = ExamCourse & {
  description?: string;
  archived?: boolean;
  isCustom: boolean;
  isOverridden: boolean;
  /** Hidden built-in chapters kept so admins can restore them later. */
  removedChapters: ExamChapter[];
};

const BUILT_IN_FRESHMAN_IDS = new Set(
  examCourses.filter((c) => c.level !== "exit").map((c) => c.id),
);
const BUILT_IN_EXIT_IDS = new Set(examCourses.filter((c) => c.level === "exit").map((c) => c.id));

const SAFE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_CODE_RE = /^[A-Z0-9-]+$/;
const SAFE_COVER_DATA_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i;

export function isBuiltInFreshmanCourse(courseId: string): boolean {
  return BUILT_IN_FRESHMAN_IDS.has(courseId);
}

export function isSafeCourseCoverUrl(
  raw: string | undefined | null,
  opts?: { allowDataUrl?: boolean },
): boolean {
  const val = (raw ?? "").trim();
  if (!val) return true;
  if (/^\/\//.test(val)) return false;
  if (/^https?:\/\//i.test(val)) return true;
  if (val.startsWith("/")) return true;
  if (opts?.allowDataUrl !== false && SAFE_COVER_DATA_RE.test(val)) return true;
  return false;
}

export function slugifyCourseId(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "course";
}

export function buildUniqueCourseId(name: string, existingIds: Iterable<string>): string {
  const taken = new Set([...existingIds, ...BUILT_IN_EXIT_IDS]);
  let base = slugifyCourseId(name);
  if (base.startsWith("exit-")) base = `mock-${base}`;
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function suggestCourseCode(name: string, existingCodes?: Iterable<string>): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  let base = "";
  if (words.length >= 2) {
    base = words
      .slice(0, 4)
      .map((w) => w[0])
      .join("");
  } else if (words.length === 1) {
    base = words[0].slice(0, 4);
  }
  base = base.replace(/[^A-Z0-9]/g, "") || "CRS";
  if (!existingCodes) return `${base}-101`;
  const taken = new Set([...existingCodes].map((c) => c.toUpperCase()));
  let num = 101;
  while (taken.has(`${base}-${num}`)) num += 1;
  return `${base}-${num}`;
}

export function buildChapterId(title: string, existingIds: Iterable<string>): string {
  const taken = new Set(existingIds);
  let next = 1;
  for (const id of taken) {
    const m = /^ch-(\d+)$/.exec(id);
    if (m) next = Math.max(next, Number(m[1]) + 1);
  }
  const preferred = `ch-${next}`;
  if (!taken.has(preferred)) return preferred;
  const slug = slugifyCourseId(title).slice(0, 24);
  let candidate = `ch-${slug}`;
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `ch-${slug}-${n}`;
    n += 1;
  }
  return candidate;
}

export function sanitizeMockCourseConfig(
  raw: unknown,
  opts?: { allowDataUrl?: boolean },
): MockCourseConfig | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === "string" ? rec.id.trim().toLowerCase() : "";
  if (!id || !SAFE_ID_RE.test(id) || id.length > 80 || BUILT_IN_EXIT_IDS.has(id)) return null;
  if (id.startsWith("exit-") && !BUILT_IN_FRESHMAN_IDS.has(id)) return null;

  const name = typeof rec.name === "string" ? rec.name.trim() : "";
  const short = typeof rec.short === "string" ? rec.short.trim() : "";
  if (name.length < 2 || name.length > 120 || short.length < 1 || short.length > 40) return null;

  const category = MOCK_COURSE_CATEGORIES.includes(rec.category as MockCourseCategory)
    ? (rec.category as MockCourseCategory)
    : "Common";
  const durationMinutes = Math.round(Number(rec.durationMinutes));
  const questionsPerExam = Math.round(Number(rec.questionsPerExam));
  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 300) {
    return null;
  }
  if (!Number.isFinite(questionsPerExam) || questionsPerExam < 1 || questionsPerExam > 200) {
    return null;
  }

  const courseCodeRaw =
    typeof rec.courseCode === "string" ? rec.courseCode.trim().toUpperCase() : "";
  const courseCode =
    courseCodeRaw && courseCodeRaw.length <= 32 && SAFE_CODE_RE.test(courseCodeRaw)
      ? courseCodeRaw
      : undefined;
  const description =
    typeof rec.description === "string" && rec.description.trim()
      ? rec.description.trim().slice(0, 500)
      : undefined;
  const coverUrlRaw = typeof rec.coverUrl === "string" ? rec.coverUrl.trim() : "";
  const coverUrl = coverUrlRaw && isSafeCourseCoverUrl(coverUrlRaw, opts) ? coverUrlRaw : undefined;

  const seenCh = new Set<string>();
  const chapters: MockCourseChapterDef[] = [];
  if (Array.isArray(rec.chapters)) {
    for (const ch of rec.chapters) {
      if (!ch || typeof ch !== "object") continue;
      const c = ch as Record<string, unknown>;
      const chId = typeof c.id === "string" ? c.id.trim() : "";
      const chTitle = typeof c.title === "string" ? c.title.trim() : "";
      if (!chId || !SAFE_ID_RE.test(chId) || chId.length > 80 || seenCh.has(chId)) continue;
      if (!chTitle || chTitle.length > 160) continue;
      seenCh.add(chId);
      chapters.push(
        c.removed === true
          ? { id: chId, title: chTitle, removed: true }
          : { id: chId, title: chTitle },
      );
    }
  }

  return {
    id,
    name,
    short,
    ...(courseCode ? { courseCode } : {}),
    category,
    durationMinutes,
    questionsPerExam,
    ...(description ? { description } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    chapters,
    ...(rec.archived === true ? { archived: true } : {}),
    ...(BUILT_IN_FRESHMAN_IDS.has(id) || rec.isBuiltInOverride === true
      ? { isBuiltInOverride: true }
      : {}),
    ...(typeof rec.updatedAt === "string" && rec.updatedAt ? { updatedAt: rec.updatedAt } : {}),
  };
}

export function sanitizeMockCourseConfigs(
  raw: unknown,
  opts?: { allowDataUrl?: boolean },
): MockCourseConfig[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MockCourseConfig[] = [];
  for (const item of raw) {
    const clean = sanitizeMockCourseConfig(item, opts);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
  }
  return out;
}

export function validateMockCourseInput(
  input: {
    id: string;
    name: string;
    short: string;
    courseCode?: string;
    category: MockCourseCategory;
    durationMinutes: number;
    questionsPerExam: number;
    coverUrl?: string;
    chapters: MockCourseChapterDef[];
  },
  existingIds: Iterable<string>,
  editingId?: string,
): string | null {
  const id = input.id.trim().toLowerCase();
  if (!id || !SAFE_ID_RE.test(id)) {
    return "Course ID may contain only lowercase letters, numbers, and hyphens.";
  }
  if (BUILT_IN_EXIT_IDS.has(id) || (id.startsWith("exit-") && !BUILT_IN_FRESHMAN_IDS.has(id))) {
    return "Mock course IDs cannot conflict with Exit Exam programs.";
  }
  if (!editingId && [...existingIds].includes(id)) {
    return `A course with ID "${id}" already exists.`;
  }
  if (input.name.trim().length < 2) return "Course name must be at least 2 characters.";
  if (input.name.trim().length > 120) return "Course name must be 120 characters or fewer.";
  if (input.short.trim().length < 1) return "Short name is required.";
  if (input.short.trim().length > 40) return "Short name must be 40 characters or fewer.";
  const code = (input.courseCode ?? "").trim().toUpperCase();
  if (code && (code.length > 32 || !SAFE_CODE_RE.test(code))) {
    return "Course code may contain only letters, numbers, and hyphens (max 32).";
  }
  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 1 ||
    input.durationMinutes > 300
  ) {
    return "Duration must be a whole number from 1 to 300 minutes.";
  }
  if (
    !Number.isInteger(input.questionsPerExam) ||
    input.questionsPerExam < 1 ||
    input.questionsPerExam > 200
  ) {
    return "Questions per attempt must be a whole number from 1 to 200.";
  }
  if (!isSafeCourseCoverUrl(input.coverUrl)) {
    return "Cover image must be an uploaded image, site path (/...), or https:// URL.";
  }
  const seen = new Set<string>();
  for (const ch of input.chapters) {
    if (!ch.title.trim()) return "Every chapter must have a title.";
    if (!ch.id.trim() || !SAFE_ID_RE.test(ch.id.trim())) {
      return `Invalid chapter ID "${ch.id}".`;
    }
    if (seen.has(ch.id)) return `Duplicate chapter ID "${ch.id}".`;
    seen.add(ch.id);
  }
  return null;
}

/**
 * Pure merge of built-in freshman `examCourses` and dynamic `MockCourseConfig[]` records.
 * Used identically on client (Admin & Student) and server (`mock-exams.server.ts`).
 */
export function mergeMockCourses(
  baseCourses: readonly ExamCourse[],
  configs: readonly MockCourseConfig[],
  opts?: { includeArchived?: boolean },
): MergedMockCourse[] {
  const includeArchived = opts?.includeArchived === true;
  const byId = new Map(configs.map((c) => [c.id, c]));
  const result: MergedMockCourse[] = [];
  const handled = new Set<string>();

  for (const base of baseCourses) {
    if (base.level === "exit") continue;
    handled.add(base.id);
    const override = byId.get(base.id);
    if (!override) {
      result.push({
        ...base,
        level: "freshman",
        isCustom: false,
        isOverridden: false,
        removedChapters: [],
      });
      continue;
    }
    if (override.archived && !includeArchived) continue;

    const baseById = new Map(base.chapters.map((ch) => [ch.id, ch]));
    const overrideChIds = new Set<string>();
    const chapters: ExamChapter[] = [];
    const removedChapters: ExamChapter[] = [];

    for (const ch of override.chapters) {
      overrideChIds.add(ch.id);
      const orig = baseById.get(ch.id);
      const merged: ExamChapter = { ...(orig ?? {}), id: ch.id, title: ch.title };
      if (ch.removed) removedChapters.push(merged);
      else chapters.push(merged);
    }
    for (const orig of base.chapters) {
      if (!overrideChIds.has(orig.id)) chapters.push(orig);
    }

    result.push({
      ...base,
      level: "freshman",
      name: override.name,
      short: override.short,
      courseCode: override.courseCode ?? base.courseCode,
      category: override.category,
      durationMinutes: override.durationMinutes,
      questionsPerExam: override.questionsPerExam,
      description: override.description,
      coverUrl: override.coverUrl || undefined,
      chapters,
      archived: override.archived === true,
      isCustom: false,
      isOverridden: true,
      removedChapters,
    });
  }

  for (const custom of configs) {
    if (handled.has(custom.id)) continue;
    if (custom.archived && !includeArchived) continue;
    const chapters: ExamChapter[] = [];
    const removedChapters: ExamChapter[] = [];
    for (const ch of custom.chapters) {
      if (ch.removed) removedChapters.push({ id: ch.id, title: ch.title });
      else chapters.push({ id: ch.id, title: ch.title });
    }
    result.push({
      id: custom.id,
      name: custom.name,
      short: custom.short,
      courseCode: custom.courseCode,
      category: custom.category,
      level: "freshman",
      durationMinutes: custom.durationMinutes,
      questionsPerExam: custom.questionsPerExam,
      description: custom.description,
      coverUrl: custom.coverUrl,
      chapters,
      archived: custom.archived === true,
      isCustom: true,
      isOverridden: false,
      removedChapters,
    });
  }

  return result;
}

export function resolveMockCourse(
  baseCourses: readonly ExamCourse[],
  configs: readonly MockCourseConfig[],
  courseId: string,
  opts?: { includeArchived?: boolean },
): (ExamCourse & { archived?: boolean }) | undefined {
  const builtInExit = baseCourses.find((c) => c.level === "exit" && c.id === courseId);
  if (builtInExit) return builtInExit;
  return mergeMockCourses(baseCourses, configs, opts).find((c) => c.id === courseId);
}

export function resolveMockChapter(
  baseCourses: readonly ExamCourse[],
  configs: readonly MockCourseConfig[],
  courseId: string,
  chapterId: string,
  opts?: { includeArchived?: boolean },
): { course: ExamCourse & { archived?: boolean }; chapter: ExamChapter } | undefined {
  const course = resolveMockCourse(baseCourses, configs, courseId, opts);
  if (!course) return undefined;
  const chapter = course.chapters.find((ch) => ch.id === chapterId);
  return chapter ? { course, chapter } : undefined;
}
