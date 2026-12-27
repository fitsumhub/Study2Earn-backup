/**
 * The search page's state as it appears in the address bar (/search?q=calculus&type=exam&year=2023).
 * The URL is the only source of truth, so a results page can be bookmarked, shared and reloaded.
 */
import { EXAM_TYPES, type ExamType } from "./constants";

export const SEARCH_TABS = [
  "all",
  "article",
  "exam",
  "course",
  "book",
  "mock_exam",
  "university",
  "department",
  "topic",
] as const;
export type SearchTab = (typeof SEARCH_TABS)[number];

export type SearchParams = {
  q?: string;
  type?: SearchTab;
  sort?: "relevance" | "newest";
  page?: number;
  // past-exam tab
  university?: string;
  year?: number;
  examType?: ExamType;
  answers?: boolean;
  // article tab
  category?: string;
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

const str = (v: unknown): string | undefined =>
  typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : undefined;
const slug = (v: unknown) => {
  const s = str(v)?.toLowerCase();
  return s && SLUG.test(s) ? s : undefined;
};

/** The router JSON-parses query values ("2016" → 2016, "true" → true), so accept both shapes. */
export function parseSearchParams(raw: Record<string, unknown>): SearchParams {
  const q = str(raw.q)?.replace(/\s+/g, " ").trim().slice(0, 120);
  const type = str(raw.type);
  const year = Number(str(raw.year));
  const page = Number(str(raw.page));
  const examType = str(raw.examType);
  const answers =
    raw.answers === true || raw.answers === 1 || raw.answers === "1" || raw.answers === "true";
  return {
    q: q || undefined,
    type:
      type && type !== "all" && (SEARCH_TABS as readonly string[]).includes(type)
        ? (type as SearchTab)
        : undefined,
    sort: str(raw.sort) === "newest" ? "newest" : undefined,
    page: Number.isInteger(page) && page > 1 && page < 10_000 ? page : undefined,
    university: slug(raw.university),
    year: Number.isInteger(year) && year >= 1990 && year <= 2100 ? year : undefined,
    examType:
      examType && (EXAM_TYPES as readonly string[]).includes(examType)
        ? (examType as ExamType)
        : undefined,
    answers: answers || undefined,
    category: slug(raw.category),
  };
}

const KEYS: Array<keyof SearchParams> = [
  "q",
  "type",
  "sort",
  "university",
  "year",
  "examType",
  "answers",
  "category",
  "page",
];

/** "/search?q=calculus&type=exam" — empty values are left out. */
export function searchHref(p: SearchParams): string {
  const sp = new URLSearchParams();
  for (const k of KEYS) {
    const v = p[k];
    if (v === undefined || v === null || v === "" || v === false) continue;
    sp.set(k, v === true ? "1" : String(v));
  }
  const s = sp.toString();
  return s ? `/search?${s}` : "/search";
}

/** What the server function takes. Filters only apply on the tab they belong to. */
export function toSearchQuery(p: SearchParams, pageSize = 10) {
  const exam = p.type === "exam";
  const article = p.type === "article";
  return {
    q: p.q ?? "",
    type: p.type ?? ("all" as const),
    sort: p.sort,
    page: p.page,
    pageSize,
    university: exam ? p.university : undefined,
    year: exam ? p.year : undefined,
    examType: exam ? p.examType : undefined,
    answers: exam && p.answers ? true : undefined,
    category: article ? p.category : undefined,
  };
}

/** Words worth highlighting in a result (letters/digits in any script, like the server's tokenizer). */
export function queryWords(q: string | undefined): string[] {
  if (!q) return [];
  const out: string[] = [];
  for (const m of q.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
    if (m[0].length >= 2 && !out.includes(m[0])) out.push(m[0].slice(0, 40));
    if (out.length >= 6) break;
  }
  return out;
}
