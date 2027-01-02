/**
 * Custom courses defined inline on `AdminExam.customCourse` inside `admin.exams`.
 * No database migration and never mutates the static `examCourses` array.
 *
 * Pure module (zero React, window, or server-only imports) so client, server, and tests share one
 * source of truth.
 */
import type { AdminExam, CustomCourseMeta } from "./admin-types";
import type { ExamChapter, ExamCourse } from "./exam-data";

export const CUSTOM_COURSE_PREFIX = "custom-";
export const NEW_COURSE_VALUE = "__new_course__";
export const NEW_CHAPTER_VALUE = "__new_chapter__";

export const CUSTOM_COURSE_CATEGORIES = ["Natural Science", "Social Science", "Common"] as const;

export type CustomCourseCategory = (typeof CUSTOM_COURSE_CATEGORIES)[number];

const FALLBACK_SHORT_MAX = 24;

export function isCustomCourseId(courseId: string): boolean {
  return typeof courseId === "string" && courseId.startsWith(CUSTOM_COURSE_PREFIX);
}

/** Normalize a course or chapter name for comparison and hashing (Unicode NFC, trimmed, single-spaced). */
export function normalizeCourseName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Deterministic 32-bit FNV-1a hex hash (8 chars) so "C", "C++", and Amharic names stay distinct. */
function shortHash(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** ASCII-only safe slug segment; falls back to `fallback` when the name has no ASCII alphanumerics. */
function asciiSlug(value: string, fallback: string): string {
  const cleaned = value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return cleaned || fallback;
}

/** Stable, safe, distinct course ID: `"custom-" + slug + "-" + shortHash(normalizedName)`. */
export function customCourseId(name: string): string {
  const normalized = normalizeCourseName(name);
  return `${CUSTOM_COURSE_PREFIX}${asciiSlug(normalized, "course")}-${shortHash(normalized)}`;
}

/** Stable, safe, distinct chapter ID: `"ch-" + slug + "-" + shortHash(normalizedTitle)`. */
export function customChapterId(title: string): string {
  const normalized = normalizeCourseName(title);
  return `ch-${asciiSlug(normalized, "topic")}-${shortHash(normalized)}`;
}

/** Sanitize `customCourse` metadata read from JSON or untrusted input. */
export function sanitizeCustomCourseMeta(raw: unknown): CustomCourseMeta | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const name =
    typeof rec.name === "string" ? rec.name.normalize("NFC").trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 120) return undefined;
  const codeRaw = typeof rec.code === "string" ? rec.code.trim().replace(/\s+/g, " ") : "";
  const code = codeRaw ? codeRaw.slice(0, 32) : undefined;
  const category = CUSTOM_COURSE_CATEGORIES.includes(rec.category as CustomCourseCategory)
    ? (rec.category as CustomCourseCategory)
    : "Common";
  return code ? { name, code, category } : { name, category };
}

/** Short display label derived from a custom course name. */
export function shortCourseLabel(meta: CustomCourseMeta): string {
  if (meta.code?.trim()) return meta.code.trim();
  const name = meta.name.trim();
  return name.length > FALLBACK_SHORT_MAX ? `${name.slice(0, FALLBACK_SHORT_MAX - 1)}…` : name;
}

/**
 * Derive `ExamCourse[]` objects from exams carrying `customCourse` (or a `custom-` courseId).
 * Never mutates the static `examCourses` array.
 */
export function buildCustomCourses(
  exams: readonly Partial<
    Pick<
      AdminExam,
      | "id"
      | "courseId"
      | "chapterId"
      | "chapterTitle"
      | "title"
      | "subject"
      | "duration"
      | "questions"
      | "published"
      | "archived"
      | "customCourse"
    >
  >[],
  opts?: { publishedOnly?: boolean; includeArchived?: boolean },
): ExamCourse[] {
  const publishedOnly = opts?.publishedOnly === true;
  const includeArchived = opts?.includeArchived === true;
  const map = new Map<
    string,
    {
      course: ExamCourse;
      chapterIds: Set<string>;
    }
  >();

  // Process exams in ascending numeric ID order so chapters keep creation order (Ch. 1, Ch. 2…).
  const orderedExams = [...exams].sort((a, b) => {
    const numA = parseInt(String(a?.id ?? "").replace(/\D/g, ""), 10);
    const numB = parseInt(String(b?.id ?? "").replace(/\D/g, ""), 10);
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) return numA - numB;
    return 0;
  });

  for (const exam of orderedExams) {
    if (!exam || typeof exam.courseId !== "string" || !exam.courseId) continue;
    if (!includeArchived && exam.archived === true) continue;
    if (publishedOnly && exam.published !== true) continue;
    const meta = sanitizeCustomCourseMeta(exam.customCourse);
    if (!meta && !isCustomCourseId(exam.courseId)) continue;

    let entry = map.get(exam.courseId);
    if (!entry) {
      const resolvedMeta: CustomCourseMeta = meta ?? {
        name:
          (typeof exam.title === "string" && exam.title.split(" — ")[0].trim()) || exam.courseId,
        category: CUSTOM_COURSE_CATEGORIES.includes(exam.subject as CustomCourseCategory)
          ? (exam.subject as CustomCourseCategory)
          : "Common",
      };
      const course: ExamCourse = {
        id: exam.courseId,
        name: resolvedMeta.name,
        short: resolvedMeta.name,
        category: resolvedMeta.category,
        level: "freshman",
        ...(resolvedMeta.code ? { courseCode: resolvedMeta.code } : {}),
        durationMinutes:
          typeof exam.duration === "number" && exam.duration > 0 ? exam.duration : 25,
        questionsPerExam:
          typeof exam.questions === "number" && exam.questions > 0 ? exam.questions : 10,
        chapters: [],
      };
      entry = { course, chapterIds: new Set() };
      map.set(exam.courseId, entry);
    } else if (meta) {
      // Keep the latest explicit metadata if present.
      entry.course.name = meta.name;
      entry.course.short = meta.name;
      entry.course.category = meta.category;
      if (meta.code) entry.course.courseCode = meta.code;
    }

    const chId =
      typeof exam.chapterId === "string" && exam.chapterId.trim()
        ? exam.chapterId.trim()
        : typeof exam.id === "string"
          ? exam.id
          : "";
    if (!chId || entry.chapterIds.has(chId)) continue;
    entry.chapterIds.add(chId);
    const ch: ExamChapter = {
      id: chId,
      title:
        (typeof exam.chapterTitle === "string" && exam.chapterTitle.trim()) ||
        (typeof exam.title === "string" && exam.title.trim()) ||
        chId,
      ...(typeof exam.questions === "number" && exam.questions > 0
        ? { questionCount: exam.questions }
        : {}),
      ...(typeof exam.duration === "number" && exam.duration > 0 ? { minutes: exam.duration } : {}),
    };
    entry.course.chapters.push(ch);
  }

  return [...map.values()].map((e) => e.course);
}

/**
 * Find any existing built-in or custom course whose normalized name matches `name`.
 * Optionally ignore `ignoreCourseId` (used when editing an exam already inside that custom course).
 */
export function findExistingCourseByName(
  name: string,
  builtInCourses: readonly ExamCourse[],
  existingCustomCourses: readonly ExamCourse[],
  ignoreCourseId?: string,
): ExamCourse | undefined {
  const target = normalizeCourseName(name);
  if (!target) return undefined;
  for (const c of builtInCourses) {
    if (c.id === ignoreCourseId) continue;
    if (normalizeCourseName(c.name) === target) return c;
  }
  for (const c of existingCustomCourses) {
    if (c.id === ignoreCourseId) continue;
    if (normalizeCourseName(c.name) === target) return c;
  }
  return undefined;
}

/** Public exam projection helper — keeps `customCourse` without leaking drafts or question banks. */
export function sanitizeExamListForPublic<T extends Record<string, unknown>>(
  rawList: unknown,
  allowedKeys: readonly string[],
): Partial<T>[] {
  if (!Array.isArray(rawList)) return [];
  const out: Partial<T>[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const src = item as Record<string, unknown>;
    if (src.published !== true || src.archived === true) continue;
    const clean: Record<string, unknown> = {};
    for (const k of allowedKeys) {
      if (k === "customCourse") {
        const meta = sanitizeCustomCourseMeta(src.customCourse);
        if (meta) clean.customCourse = meta;
        continue;
      }
      if (k in src && src[k] !== undefined) clean[k] = src[k];
    }
    out.push(clean as Partial<T>);
  }
  return out;
}

// ── Runtime lookup registry (populated from saved/published `admin.exams`) ────

let registered = new Map<string, ExamCourse>();

export function registerCustomCourses(courses: readonly ExamCourse[]): void {
  const next = new Map<string, ExamCourse>();
  for (const c of courses) {
    if (c?.id) next.set(c.id, c);
  }
  registered = next;
}

export function getRegisteredCustomCourse(courseId: string): ExamCourse | undefined {
  return registered.get(courseId);
}

export function getRegisteredCustomCourses(): ExamCourse[] {
  return [...registered.values()];
}
