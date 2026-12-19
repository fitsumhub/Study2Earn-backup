/**
 * The past-exam browse filters as they appear in the address bar (/past-exams?university=aau&year=2023).
 * The URL is the single source of truth, so every filtered view can be bookmarked, shared and
 * reloaded — and the server renders exactly what the link says.
 */
import {
  ACCESS_TIERS,
  EXAM_LANGUAGES,
  EXAM_TYPES,
  SEMESTERS,
  type AccessTier,
  type ExamLanguage,
  type ExamType,
  type Semester,
} from "./constants";

export const EXAM_SORTS = ["newest", "oldest", "popular", "title"] as const;
export type ExamSort = (typeof EXAM_SORTS)[number];
export const EXAM_FORMATS = ["pdf", "photos", "text"] as const;
export type ExamFormatFilter = (typeof EXAM_FORMATS)[number];

export type ExamSearch = {
  q?: string;
  university?: string;
  faculty?: string;
  department?: string;
  course?: string;
  year?: number;
  semester?: Semester;
  type?: ExamType;
  language?: ExamLanguage;
  access?: AccessTier;
  answers?: boolean;
  format?: ExamFormatFilter;
  sort?: ExamSort;
  page?: number;
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** The router JSON-parses query values ("2016" → 2016, "true" → true), so accept both shapes. */
function str(v: unknown): string | undefined {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}

function slug(v: unknown): string | undefined {
  const s = str(v)?.toLowerCase();
  return s && SLUG.test(s) ? s : undefined;
}

function oneOf<T extends string>(list: readonly T[], v: unknown): T | undefined {
  const s = str(v);
  return s && (list as readonly string[]).includes(s) ? (s as T) : undefined;
}

export function parseExamSearch(raw: Record<string, unknown>): ExamSearch {
  const q = str(raw.q)?.replace(/\s+/g, " ").trim().slice(0, 120);
  const year = Number(str(raw.year));
  const page = Number(str(raw.page));
  const answers =
    raw.answers === true || raw.answers === 1 || raw.answers === "1" || raw.answers === "true";
  const sort = oneOf(EXAM_SORTS, raw.sort);
  return {
    q: q || undefined,
    university: slug(raw.university),
    faculty: slug(raw.faculty),
    department: slug(raw.department),
    course: slug(raw.course),
    year: Number.isInteger(year) && year >= 1990 && year <= 2100 ? year : undefined,
    semester: oneOf(SEMESTERS, raw.semester),
    type: oneOf(EXAM_TYPES, raw.type),
    language: oneOf(EXAM_LANGUAGES, raw.language),
    access: oneOf(ACCESS_TIERS, raw.access),
    answers: answers || undefined,
    format: oneOf(EXAM_FORMATS, raw.format),
    sort: sort && sort !== "newest" ? sort : undefined,
    page: Number.isInteger(page) && page > 1 && page < 10_000 ? page : undefined,
  };
}

const KEYS: Array<keyof ExamSearch> = [
  "q",
  "university",
  "faculty",
  "department",
  "course",
  "year",
  "semester",
  "type",
  "language",
  "access",
  "answers",
  "format",
  "sort",
  "page",
];

/** "/blog?tab=papers&university=aau&year=2023" — preserves any query string in `base` and omits empty values. */
export function examHref(base: string, s: ExamSearch): string {
  const qIdx = base.indexOf("?");
  const path = qIdx === -1 ? base : base.slice(0, qIdx);
  const sp = new URLSearchParams(qIdx === -1 ? "" : base.slice(qIdx + 1));
  for (const k of KEYS) {
    const v = s[k];
    if (v === undefined || v === null || v === "" || v === false) {
      sp.delete(k);
      continue;
    }
    sp.set(k, v === true ? "1" : String(v));
  }
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Filters that narrow the list (sorting and paging don't count). */
export const FILTER_KEYS: Array<keyof ExamSearch> = [
  "q",
  "university",
  "faculty",
  "department",
  "course",
  "year",
  "semester",
  "type",
  "language",
  "access",
  "answers",
  "format",
];

/** Keys unique to past-exam filtering (excludes `page` so shared blog pagination does not trigger exam mode). */
export const EXAM_ONLY_KEYS: Array<keyof ExamSearch> = [
  "q",
  "university",
  "faculty",
  "department",
  "course",
  "year",
  "semester",
  "type",
  "language",
  "access",
  "answers",
  "format",
  "sort",
];

export function activeFilterCount(s: ExamSearch): number {
  return FILTER_KEYS.filter((k) => s[k] !== undefined && s[k] !== false).length;
}

export function hasExamOnlyParams(s: ExamSearch): boolean {
  return EXAM_ONLY_KEYS.some((k) => s[k] !== undefined && s[k] !== false && s[k] !== "");
}

/** The query the server functions take (a plain object, no `undefined` surprises). */
export function toExamQuery(s: ExamSearch, pageSize = 12) {
  return {
    q: s.q,
    university: s.university,
    faculty: s.faculty,
    department: s.department,
    course: s.course,
    year: s.year,
    semester: s.semester,
    type: s.type,
    language: s.language,
    access: s.access,
    answers: s.answers,
    format: s.format,
    sort: s.sort,
    page: s.page,
    pageSize,
  };
}
