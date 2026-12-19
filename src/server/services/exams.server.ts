/**
 * Public read side of the past-exam archive.
 *
 * Only VERIFIED, non-deleted papers are ever listed, counted or indexed. The submitter and
 * staff may also open their own pending/rejected papers (that is what the review flow needs),
 * but those pages are `noindex` and their PDFs stay private until a reviewer verifies them.
 * All counters (views, downloads, saves) are real: nothing here invents popularity.
 */
import {
  ApiError,
  EXAM_LANGUAGES,
  EXAM_TYPES,
  EXAM_TYPE_LABELS,
  SEMESTERS,
  SEMESTER_LABELS,
  roleCan,
  type AccessTier,
  type ExamLanguage,
  type ExamType,
  type Semester,
  type SessionUser,
} from "../../lib/platform/constants";
import {
  MIN_EXAM_YEAR_GC,
  formatAcademicYear,
  maxExamYearGc,
  truncate,
} from "../../lib/platform/text";
import type {
  ExamCardDto,
  ExamDetailDto,
  ExamFacetsDto,
  ExamHistoryRow,
  ExamLandingDto,
  ExamTaxonomyDto,
  MyExamRow,
  Paged,
} from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run } from "../db/client.server";
import { cached } from "./cache.server";
import { getSetting } from "./settings.server";
import { isBot, recordPageView } from "./traffic.server";

type Row = Record<string, any>;
const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

export const PUBLIC_EXAM = `e.verification_status = 'verified' and e.deleted_at is null`;

/** A paper "has answers" if it carries an answer-key file, pasted answer text, has a verified solution entry, or IS one. */
export const HAS_ANSWERS = `(e.exam_type in ('solution','answer_sheet') or e.answer_file_id is not null
  or nullif(btrim(e.answer_text), '') is not null
  or exists (select 1 from exams s where s.related_exam_id = e.id and s.verification_status = 'verified' and s.deleted_at is null))`;

export const EXAM_COLS = `e.id, e.slug, e.title, e.course_name, e.course_code, c.slug as course_slug,
  u.slug as uni_slug, u.name as uni_name, u.name_am as uni_name_am, u.short_name as uni_short,
  fa.slug as fac_slug, fa.name as fac_name, fa.name_am as fac_name_am,
  d.slug as dept_slug, d.name as dept_name, d.name_am as dept_name_am,
  e.year_start, e.semester, e.exam_type, e.language, e.page_count, e.access_tier, e.verification_status,
  e.view_count, e.download_count, e.bookmark_count, e.published_at, e.uploader_name,
  e.file_id, fl.kind as file_kind,
  (e.file_id is null and nullif(btrim(e.paper_text), '') is not null) as is_text,
  left(e.paper_text, 420) as text_snippet,
  coalesce(fl.size_bytes + coalesce((select sum(xf.size_bytes)::int from files xf where xf.id = any(e.extra_file_ids)), 0), octet_length(e.paper_text)) as file_size,
  ${HAS_ANSWERS} as has_answers`;

export const EXAM_FROM = `from exams e
  left join universities u on u.id = e.university_id
  left join departments d on d.id = e.department_id
  left join faculties fa on fa.id = coalesce(e.faculty_id, d.faculty_id)
  left join courses c on c.id = e.course_id
  left join files fl on fl.id = e.file_id`;

export function mapExamCard(r: Row): ExamCardDto {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    courseName: r.course_name,
    courseCode: r.course_code,
    courseSlug: r.course_slug,
    university: r.uni_slug
      ? { slug: r.uni_slug, name: r.uni_name, nameAm: r.uni_name_am, shortName: r.uni_short }
      : null,
    faculty: r.fac_slug ? { slug: r.fac_slug, name: r.fac_name, nameAm: r.fac_name_am } : null,
    department: r.dept_slug
      ? { slug: r.dept_slug, name: r.dept_name, nameAm: r.dept_name_am }
      : null,
    yearStart: r.year_start,
    semester: r.semester,
    examType: r.exam_type,
    language: r.language,
    pageCount: r.page_count,
    hasAnswers: !!r.has_answers,
    access: r.access_tier,
    status: r.verification_status,
    viewCount: r.view_count,
    downloadCount: r.download_count,
    bookmarkCount: r.bookmark_count,
    publishedAt: iso(r.published_at),
    uploaderName: r.uploader_name,
    fileSize: r.file_size ?? null,
    mediaKind: r.file_kind === "image" ? "photos" : r.file_id ? "pdf" : r.is_text ? "text" : "pdf",
    coverPhotoUrl:
      r.file_kind === "image" &&
      r.file_id &&
      r.access_tier !== "premium" &&
      r.verification_status === "verified"
        ? `/api/files/${r.file_id}?w=640`
        : null,
    textPreview: r.is_text && r.access_tier !== "premium" ? (r.text_snippet ?? null) : null,
  };
}

/** Public cards for specific papers (a student's saved / recent lists). Unverified ones are simply absent. */
export async function examCardsByIds(ids: string[]): Promise<Map<string, ExamCardDto>> {
  if (!ids.length) return new Map();
  const rows = await q<Row>(
    `select ${EXAM_COLS} ${EXAM_FROM} where ${PUBLIC_EXAM} and e.id = any($1::uuid[])`,
    [ids],
  );
  return new Map(rows.map((r) => [r.id as string, mapExamCard(r)]));
}

/** "Calculus I (MATH 101) — Final exam, Semester II 2016 E.C. (2023/24) · AAU" */
export function generateExamTitle(m: {
  courseName: string;
  courseCode?: string | null;
  examType: ExamType;
  yearStart: number;
  semester: Semester;
  university?: string | null;
}): string {
  const sem = m.semester !== "unspecified" ? `, ${SEMESTER_LABELS[m.semester].en}` : "";
  const code = m.courseCode ? ` (${m.courseCode})` : "";
  const uni = m.university ? ` · ${m.university}` : "";
  return `${m.courseName}${code} — ${EXAM_TYPE_LABELS[m.examType].en}${sem} ${formatAcademicYear(m.yearStart)}${uni}`;
}

// ── Filters ─────────────────────────────────────────────────────────────────

export type ExamListOpts = {
  q?: string;
  university?: string;
  faculty?: string;
  department?: string;
  course?: string;
  year?: number;
  semester?: string;
  type?: string;
  language?: string;
  access?: string;
  answers?: boolean;
  format?: "pdf" | "photos" | "text";
  sort?: "newest" | "oldest" | "popular" | "title";
  page?: number;
  pageSize?: number;
};

type FacetKey =
  | "university"
  | "faculty"
  | "department"
  | "course"
  | "year"
  | "semester"
  | "type"
  | "language";

const STOP_WORDS = new Set([
  "exam",
  "exams",
  "paper",
  "papers",
  "past",
  "pdf",
  "question",
  "questions",
  "download",
  "free",
  "and",
  "the",
  "of",
  "for",
  "with",
]);

/** "Calculus final 2023/24 AAU" → ["calculus","final","2023","aau"]. Filler words are dropped. */
export function searchTokens(raw: string): string[] {
  const cleaned = String(raw ?? "")
    .toLowerCase()
    .replace(/(\d{4})\s*\/\s*\d{2,4}/g, "$1")
    .replace(/[^\p{L}\p{N}.\-+# ]+/gu, " ");
  const all = cleaned.split(/\s+/).filter(Boolean).slice(0, 8);
  const meaningful = all.filter((t) => !STOP_WORDS.has(t));
  return (meaningful.length ? meaningful : all).slice(0, 6);
}

const HAYSTACK = `lower(concat_ws(' ', e.title, e.course_name, e.course_code, u.name, u.short_name, u.name_am, d.name, d.name_am, fa.name,
  replace(e.exam_type, '_', ' '), e.year_start::text, (e.year_start - 7)::text, e.description, left(e.paper_text, 4000)))`;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

function buildWhere(opts: ExamListOpts, omit?: FacetKey): { where: string; params: unknown[] } {
  const where = [PUBLIC_EXAM];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replaceAll("?", `$${params.length}`));
  };
  const slug = (v: unknown) =>
    String(v ?? "")
      .toLowerCase()
      .slice(0, 120);
  if (opts.university && omit !== "university") add("u.slug = ?", slug(opts.university));
  if (opts.faculty && omit !== "faculty") add("fa.slug = ?", slug(opts.faculty));
  if (opts.department && omit !== "department") add("d.slug = ?", slug(opts.department));
  if (opts.course && omit !== "course") add("c.slug = ?", slug(opts.course));
  const year = Number(opts.year);
  if (Number.isInteger(year) && year > 0 && omit !== "year") add("e.year_start = ?", year);
  if (
    opts.semester &&
    (SEMESTERS as readonly string[]).includes(opts.semester) &&
    omit !== "semester"
  )
    add("e.semester = ?", opts.semester);
  if (opts.type && (EXAM_TYPES as readonly string[]).includes(opts.type) && omit !== "type")
    add("e.exam_type = ?", opts.type);
  if (
    opts.language &&
    (EXAM_LANGUAGES as readonly string[]).includes(opts.language) &&
    omit !== "language"
  )
    add("e.language = ?", opts.language);
  if (opts.access === "free" || opts.access === "premium") add("e.access_tier = ?", opts.access);
  if (opts.answers) where.push(HAS_ANSWERS);
  if (opts.format === "pdf") where.push("fl.kind = 'pdf'");
  if (opts.format === "photos") where.push("fl.kind = 'image'");
  if (opts.format === "text")
    where.push("e.file_id is null and nullif(btrim(e.paper_text), '') is not null");
  if (opts.q?.trim()) {
    for (const t of searchTokens(opts.q)) add(`${HAYSTACK} like ?`, `%${escapeLike(t)}%`);
  }
  return { where: where.join(" and "), params };
}

const ORDER: Record<NonNullable<ExamListOpts["sort"]>, string> = {
  newest: "e.year_start desc, e.published_at desc nulls last, e.title",
  oldest: "e.year_start asc, e.published_at asc nulls last, e.title",
  popular:
    "(e.download_count * 3 + e.bookmark_count * 3 + e.view_count) desc, e.year_start desc, e.title",
  title: "lower(e.course_name) asc, e.year_start desc",
};

export async function listExams(opts: ExamListOpts = {}): Promise<Paged<ExamCardDto>> {
  const page = Math.max(1, Math.floor(Number(opts.page) || 1));
  const pageSize = Math.min(48, Math.max(3, Math.floor(Number(opts.pageSize) || 12)));
  const { where, params } = buildWhere(opts);
  const order = ORDER[opts.sort ?? "newest"] ?? ORDER.newest;
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n ${EXAM_FROM} where ${where}`,
    params,
  ))!.n;
  const rows = await q<Row>(
    `select ${EXAM_COLS} ${EXAM_FROM} where ${where} order by ${order} limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return {
    items: rows.map(mapExamCard),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

const TYPE_ORDER = new Map(EXAM_TYPES.map((t, i) => [t, i]));
const SEM_ORDER = new Map(SEMESTERS.map((t, i) => [t, i]));

/**
 * Facet counts for the filter sidebar. Each facet is counted with every OTHER filter applied
 * (but not itself), so picking a university narrows the years/types on offer and never shows a
 * choice that would lead to "no results".
 */
export async function getExamFacets(sel: ExamListOpts = {}): Promise<ExamFacetsDto> {
  const filtered = !!(
    sel.q?.trim() ||
    sel.university ||
    sel.faculty ||
    sel.department ||
    sel.course ||
    sel.year ||
    sel.semester ||
    sel.type ||
    sel.language ||
    sel.access ||
    sel.answers ||
    sel.format
  );
  const compute = async (): Promise<ExamFacetsDto> => {
    const w = (omit?: FacetKey) => buildWhere(sel, omit);
    const all = w();
    const wUni = w("university");
    const wFac = w("faculty");
    const wDept = w("department");
    const wCourse = w("course");
    const wYear = w("year");
    const wSem = w("semester");
    const wType = w("type");
    const wLang = w("language");
    const [
      totals,
      universities,
      faculties,
      departments,
      courses,
      years,
      types,
      semesters,
      languages,
    ] = await Promise.all([
      q1<{ total: number; answers: number }>(
        `select count(*)::int as total, (count(*) filter (where ${HAS_ANSWERS}))::int as answers ${EXAM_FROM} where ${all.where}`,
        all.params,
      ),
      q<Row>(
        `select u.slug, u.name, u.name_am, u.short_name, count(*)::int as count ${EXAM_FROM}
          where ${wUni.where} and u.id is not null group by u.id order by count desc, u.name`,
        wUni.params,
      ),
      q<Row>(
        `select fa.slug, fa.name, fa.name_am, count(*)::int as count ${EXAM_FROM}
          where ${wFac.where} and fa.id is not null group by fa.id order by count desc, fa.name`,
        wFac.params,
      ),
      q<Row>(
        `select d.slug, d.name, d.name_am, fa.slug as faculty_slug, count(*)::int as count ${EXAM_FROM}
          where ${wDept.where} and d.id is not null group by d.id, fa.slug order by count desc, d.name`,
        wDept.params,
      ),
      q<Row>(
        `select c.slug, c.name, c.name_am, c.code, (select dd.slug from departments dd where dd.id = c.department_id) as department_slug, count(*)::int as count ${EXAM_FROM}
          where ${wCourse.where} and c.id is not null group by c.id order by count desc, c.name limit 300`,
        wCourse.params,
      ),
      q<Row>(
        `select e.year_start as year, count(*)::int as count ${EXAM_FROM} where ${wYear.where} group by e.year_start order by e.year_start desc`,
        wYear.params,
      ),
      q<Row>(
        `select e.exam_type as type, count(*)::int as count ${EXAM_FROM} where ${wType.where} group by e.exam_type`,
        wType.params,
      ),
      q<Row>(
        `select e.semester, count(*)::int as count ${EXAM_FROM} where ${wSem.where} group by e.semester`,
        wSem.params,
      ),
      q<Row>(
        `select e.language, count(*)::int as count ${EXAM_FROM} where ${wLang.where} group by e.language`,
        wLang.params,
      ),
    ]);
    return {
      total: totals?.total ?? 0,
      withAnswers: totals?.answers ?? 0,
      universities: universities.map((r) => ({
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
        shortName: r.short_name,
        count: r.count,
      })),
      faculties: faculties.map((r) => ({
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
        count: r.count,
      })),
      departments: departments.map((r) => ({
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
        facultySlug: r.faculty_slug,
        count: r.count,
      })),
      courses: courses.map((r) => ({
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
        code: r.code,
        departmentSlug: r.department_slug,
        count: r.count,
      })),
      years: years.map((r) => ({ year: r.year, count: r.count })),
      types: types
        .map((r) => ({ type: r.type as ExamType, count: r.count }))
        .sort((a, b) => (TYPE_ORDER.get(a.type) ?? 99) - (TYPE_ORDER.get(b.type) ?? 99)),
      semesters: semesters
        .map((r) => ({ semester: r.semester as Semester, count: r.count }))
        .sort((a, b) => (SEM_ORDER.get(a.semester) ?? 99) - (SEM_ORDER.get(b.semester) ?? 99)),
      languages: languages.map((r) => ({ language: r.language as ExamLanguage, count: r.count })),
    };
  };
  return filtered ? compute() : cached("exams:facets", 60_000, compute);
}

/** Everything the submit/edit forms offer — including universities/courses with no papers yet. */
export async function getExamTaxonomy(): Promise<ExamTaxonomyDto> {
  return cached("exams:taxonomy", 300_000, async () => {
    const [universities, faculties, departments, courses] = await Promise.all([
      q<Row>(
        `select id, slug, name, name_am, short_name, city from universities where is_active order by sort_order, name`,
      ),
      q<Row>(
        `select id, slug, name, name_am from faculties where is_active order by sort_order, name`,
      ),
      q<Row>(
        `select id, slug, name, name_am, faculty_id from departments where is_active order by name`,
      ),
      q<Row>(
        `select id, slug, name, name_am, code, department_id, level from courses where is_active order by name`,
      ),
    ]);
    return {
      universities: universities.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
        shortName: r.short_name,
        city: r.city,
      })),
      faculties: faculties.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
      })),
      departments: departments.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
        facultyId: r.faculty_id,
      })),
      courses: courses.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        nameAm: r.name_am,
        code: r.code,
        departmentId: r.department_id,
        level: r.level,
      })),
      yearMin: MIN_EXAM_YEAR_GC,
      yearMax: maxExamYearGc(),
    };
  });
}

// ── One paper ───────────────────────────────────────────────────────────────

export type ExamLookup = { exam: ExamDetailDto } | { redirect: string } | null;

const canReview = (u: SessionUser | null | undefined) =>
  !!u && (roleCan(u.role, "exam.manage") || roleCan(u.role, "submissions.review"));

/** Is this visitor locked out of the PDF by the premium tier? (Reviewers and the uploader never are.) */
export async function isLockedFor(
  user: SessionUser | null,
  access: AccessTier,
  ownerId: string | null,
): Promise<boolean> {
  if (access !== "premium") return false;
  if (!(await getSetting("features")).premiumEnabled) return false;
  if (user && (canReview(user) || user.premium || (ownerId && user.id === ownerId))) return false;
  return true;
}

function autoDescription(card: ExamCardDto): string {
  const where = card.university ? ` at ${card.university.name}` : "";
  const code = card.courseCode ? ` (${card.courseCode})` : "";
  const sem = card.semester !== "unspecified" ? `, ${SEMESTER_LABELS[card.semester].en}` : "";
  const pages = card.pageCount ? `${card.pageCount}-page ` : "";
  const fmt =
    card.mediaKind === "photos" ? "photo exam" : card.mediaKind === "text" ? "text paper" : "PDF";
  return truncate(
    `${EXAM_TYPE_LABELS[card.examType].en} for ${card.courseName}${code}${where}, ${formatAcademicYear(card.yearStart)}${sem}. ${pages}${fmt}${card.hasAnswers ? " with answers" : ""} — read online or download on Study2Earn.`,
    170,
  );
}

export async function getExam(ctx: Ctx, slug: string): Promise<ExamLookup> {
  const clean = String(slug ?? "")
    .toLowerCase()
    .slice(0, 160);
  const row = await q1<Row>(
    `select ${EXAM_COLS}, e.description, e.file_id, e.extra_file_ids, e.answer_file_id, e.answer_extra_file_ids, e.related_exam_id, e.reject_reason, e.verified_at, e.submitted_by,
            e.paper_text, e.answer_text,
            e.course_id, e.university_id, e.department_id, e.seo_title, e.seo_description, e.deleted_at, e.report_count,
            afl.kind as answer_kind, afl.page_count as answer_pages,
            coalesce(afl.size_bytes + coalesce((select sum(axf.size_bytes)::int from files axf where axf.id = any(e.answer_extra_file_ids)), 0), octet_length(e.answer_text)) as answer_size
       ${EXAM_FROM} left join files afl on afl.id = e.answer_file_id
      where e.slug = $1`,
    [clean],
  );
  if (!row || row.deleted_at) {
    const red = await q1<{ id: string; to_path: string }>(
      `select id, to_path from redirects where from_path = $1 and is_active`,
      [`/past-exams/${clean}`],
    );
    if (red) {
      void run(`update redirects set hits = hits + 1, last_hit_at = now() where id = $1`, [
        red.id,
      ]).catch(() => {});
      return { redirect: red.to_path };
    }
    return null;
  }
  const user = ctx.user;
  const isLive = row.verification_status === "verified";
  const isOwner = !!user && row.submitted_by === user.id;
  const reviewer = canReview(user);
  if (!isLive && !isOwner && !reviewer) return null;

  const card = mapExamCard(row);
  const locked = await isLockedFor(user, row.access_tier, row.submitted_by);

  const code = row.course_code ? String(row.course_code).toLowerCase() : null;
  const sameCourse = (
    await q<Row>(
      `select ${EXAM_COLS} ${EXAM_FROM}
        where ${PUBLIC_EXAM} and e.id <> $1
          and (($2::uuid is not null and e.course_id = $2) or ($3::text is not null and lower(e.course_code) = $3) or lower(e.course_name) = $4)
        order by (e.university_id is not distinct from $5) desc, e.year_start desc, e.published_at desc nulls last limit 8`,
      [
        row.id,
        row.course_id ?? null,
        code,
        String(row.course_name).toLowerCase(),
        row.university_id ?? null,
      ],
    )
  ).map(mapExamCard);
  const sameIds = new Set(sameCourse.map((c) => c.id));

  const relatedRows = await q<Row>(
    `select ${EXAM_COLS} ${EXAM_FROM}
      where ${PUBLIC_EXAM} and e.id <> $1
        and (($2::uuid is not null and e.department_id = $2) or ($3::uuid is not null and e.university_id = $3))
      order by ((case when $2::uuid is not null and e.department_id = $2 then 2 else 0 end) + (case when $3::uuid is not null and e.university_id = $3 then 1 else 0 end)) desc,
               (e.download_count * 3 + e.view_count) desc, e.year_start desc limit 12`,
    [row.id, row.department_id ?? null, row.university_id ?? null],
  );
  const related = relatedRows
    .map(mapExamCard)
    .filter((c) => !sameIds.has(c.id))
    .slice(0, 4);

  // The solution entry that belongs to this paper (or the paper this entry solves).
  const answerRow = await q1<Row>(
    `select ${EXAM_COLS} ${EXAM_FROM}
      where ${PUBLIC_EXAM} and e.related_exam_id = $1 and e.exam_type in ('solution','answer_sheet') order by e.year_start desc, e.published_at desc nulls last limit 1`,
    [row.id],
  );
  const paperRow = row.related_exam_id
    ? await q1<Row>(`select ${EXAM_COLS} ${EXAM_FROM} where ${PUBLIC_EXAM} and e.id = $1`, [
        row.related_exam_id,
      ])
    : null;

  let viewer: ExamDetailDto["viewer"] = null;
  if (user) {
    const [bm, rep] = await Promise.all([
      q1(
        `select 1 as x from bookmarks where user_id = $1 and entity_type = 'exam' and entity_id = $2`,
        [user.id, row.id],
      ),
      q1(
        `select 1 as x from reports where reporter_id = $1 and entity_type = 'exam' and entity_id = $2`,
        [user.id, row.id],
      ),
    ]);
    viewer = { bookmarked: !!bm, reported: !!rep, isOwner };
  }

  const paperExtraIds = Array.isArray(row.extra_file_ids) ? (row.extra_file_ids as string[]) : [];
  const allPaperIds = row.file_id ? [row.file_id as string, ...paperExtraIds] : [];
  const photoUrls =
    !locked && row.file_kind === "image" ? allPaperIds.map((fid) => `/api/files/${fid}`) : [];
  const answerExtraIds = Array.isArray(row.answer_extra_file_ids)
    ? (row.answer_extra_file_ids as string[])
    : [];
  const allAnswerIds = row.answer_file_id ? [row.answer_file_id as string, ...answerExtraIds] : [];
  const answerPhotoUrls =
    !locked && row.answer_kind === "image" ? allAnswerIds.map((fid) => `/api/files/${fid}`) : [];
  const answerPages = row.answer_file_id
    ? row.answer_kind === "image"
      ? allAnswerIds.length
      : (row.answer_pages ?? null)
    : row.answer_text
      ? Math.max(1, Math.ceil(String(row.answer_text).trim().split(/\s+/).length / 260))
      : null;

  return {
    exam: {
      ...card,
      coverPhotoUrl:
        !locked && row.file_kind === "image" && row.file_id
          ? `/api/files/${row.file_id}?w=640`
          : card.coverPhotoUrl,
      description: row.description,
      fileKind: row.file_kind === "image" ? "image" : row.file_id ? "pdf" : "text",
      fileUrl: !locked && row.file_id ? `/api/files/${row.file_id}` : null,
      photoUrls,
      paperText: !locked ? (row.paper_text ?? null) : null,
      answerFileUrl: !locked && row.answer_file_id ? `/api/files/${row.answer_file_id}` : null,
      answerFileKind: row.answer_file_id ? (row.answer_kind === "image" ? "image" : "pdf") : null,
      answerFileSize: row.answer_file_id || row.answer_text ? (row.answer_size ?? null) : null,
      answerPhotoUrls,
      answerPages,
      answerText: !locked ? (row.answer_text ?? null) : null,
      answerExam: answerRow ? mapExamCard(answerRow) : null,
      paperOf: paperRow ? mapExamCard(paperRow) : null,
      locked,
      sameCourse,
      related,
      seo: {
        title: row.seo_title || row.title,
        description: String(row.seo_description || autoDescription(card)).slice(0, 170),
        noindex: !isLive,
      },
      viewer,
      verifiedAt: iso(row.verified_at),
      rejectReason: isOwner || reviewer ? row.reject_reason : null,
    },
  };
}

// ── Counting views & downloads ──────────────────────────────────────────────

/** Count a view of a verified paper (once per visitor per 30 minutes; crawlers ignored). */
export async function recordExamView(
  ctx: Ctx,
  examId: string,
  input: { visitor?: string | null; referrer?: string | null; lang?: string | null } = {},
): Promise<{ counted: boolean }> {
  if (isBot(ctx.userAgent)) return { counted: false };
  const e = await q1<{ slug: string }>(
    `select e.slug from exams e where e.id = $1 and ${PUBLIC_EXAM}`,
    [examId],
  );
  if (!e) return { counted: false };
  const counted = await recordPageView(ctx, {
    entityType: "exam",
    entityId: examId,
    path: `/past-exams/${e.slug}`,
    ...input,
  });
  if (counted) await run(`update exams set view_count = view_count + 1 where id = $1`, [examId]);
  if (ctx.user) {
    // "Recently viewed" should move to the top on EVERY visit, even when the view itself was deduped.
    await run(
      `insert into reading_history (user_id, entity_type, entity_id) values ($1, 'exam', $2)
       on conflict (user_id, entity_type, entity_id) do update set view_count = reading_history.view_count + 1, last_viewed_at = now()`,
      [ctx.user.id, examId],
    );
  }
  return { counted };
}

/**
 * Log a download. The same person re-downloading the same file within 10 minutes (double click,
 * flaky connection) is served but not counted twice. Returns whether it was counted.
 */
export async function logDownload(
  ctx: Ctx,
  exam: { id: string; verified: boolean },
  kind: "paper" | "answer",
  fileId: string | null,
): Promise<boolean> {
  if (isBot(ctx.userAgent) || !exam.verified) return false;
  const dupe = ctx.user
    ? await q1(
        `select 1 as x from downloads where exam_id = $1 and kind = $2 and user_id = $3 and created_at > now() - interval '10 minutes'`,
        [exam.id, kind, ctx.user.id],
      )
    : await q1(
        `select 1 as x from downloads where exam_id = $1 and kind = $2 and user_id is null and ip_hash = $3 and created_at > now() - interval '10 minutes'`,
        [exam.id, kind, ctx.ipHash],
      );
  if (dupe) return false;
  await run(
    `insert into downloads (exam_id, file_id, user_id, kind, ip_hash) values ($1, $2, $3, $4, $5)`,
    [exam.id, fileId, ctx.user?.id ?? null, kind, ctx.ipHash],
  );
  await run(`update exams set download_count = download_count + 1 where id = $1`, [exam.id]);
  return true;
}

// ── Landing pages (university / department / course) ────────────────────────

const LANDING_MIN_EXAMS = 2; // thinner pages stay out of the index and the sitemap

export async function getExamLanding(
  kind: ExamLandingDto["kind"],
  slug: string,
  opts: { page?: number; sort?: ExamListOpts["sort"]; year?: number; type?: string } = {},
): Promise<ExamLandingDto | null> {
  const clean = String(slug ?? "")
    .toLowerCase()
    .slice(0, 120);
  let entity: Row | null = null;
  const context: ExamLandingDto["context"] = [];
  const filter: ExamListOpts = {
    sort: opts.sort ?? "newest",
    page: opts.page,
    pageSize: 12,
    year: opts.year,
    type: opts.type,
  };

  if (kind === "university") {
    entity = await q1<Row>(
      `select id, slug, name, name_am, short_name, null::text as code from universities where slug = $1 and is_active`,
      [clean],
    );
    filter.university = clean;
  } else if (kind === "department") {
    entity = await q1<Row>(
      `select d.id, d.slug, d.name, d.name_am, null::text as short_name, null::text as code, f.slug as fac_slug, f.name as fac_name
         from departments d left join faculties f on f.id = d.faculty_id where d.slug = $1 and d.is_active`,
      [clean],
    );
    if (entity?.fac_slug)
      context.push({ kind: "faculty", slug: entity.fac_slug, name: entity.fac_name });
    filter.department = clean;
  } else {
    entity = await q1<Row>(
      `select c.id, c.slug, c.name, c.name_am, null::text as short_name, c.code, d.slug as dept_slug, d.name as dept_name
         from courses c left join departments d on d.id = c.department_id where c.slug = $1 and c.is_active`,
      [clean],
    );
    if (entity?.dept_slug)
      context.push({ kind: "department", slug: entity.dept_slug, name: entity.dept_name });
    filter.course = clean;
  }
  if (!entity) return null;

  const base = buildWhere({ ...filter, year: undefined, type: undefined });
  const [exams, factsRow, typeRows, childRows] = await Promise.all([
    listExams(filter),
    q1<Row>(
      `select count(*)::int as total, (count(*) filter (where ${HAS_ANSWERS}))::int as answers, min(e.year_start) as ymin, max(e.year_start) as ymax ${EXAM_FROM} where ${base.where}`,
      base.params,
    ),
    q<Row>(
      `select e.exam_type as type, count(*)::int as count ${EXAM_FROM} where ${base.where} group by e.exam_type`,
      base.params,
    ),
    kind === "university"
      ? q<Row>(
          `select 'department' as kind, d.slug, d.name, null::text as code, count(*)::int as count ${EXAM_FROM}
            where ${base.where} and d.id is not null group by d.id order by count desc, d.name limit 60`,
          base.params,
        )
      : kind === "department"
        ? q<Row>(
            `select 'course' as kind, c.slug, c.name, c.code, count(*)::int as count ${EXAM_FROM}
              where ${base.where} and c.id is not null group by c.id order by count desc, c.name limit 60`,
            base.params,
          )
        : Promise.resolve([] as Row[]),
  ]);
  const facts = {
    exams: factsRow?.total ?? 0,
    withAnswers: factsRow?.answers ?? 0,
    yearMin: factsRow?.ymin ?? null,
    yearMax: factsRow?.ymax ?? null,
    types: typeRows
      .map((r) => ({ type: r.type as ExamType, count: r.count }))
      .sort((a, b) => (TYPE_ORDER.get(a.type) ?? 99) - (TYPE_ORDER.get(b.type) ?? 99)),
  };

  const label =
    entity.short_name && kind === "university"
      ? `${entity.name} (${entity.short_name})`
      : entity.code
        ? `${entity.name} (${entity.code})`
        : entity.name;
  const span =
    facts.yearMin && facts.yearMax
      ? facts.yearMin === facts.yearMax
        ? ` from ${facts.yearMin}`
        : ` from ${facts.yearMin} to ${facts.yearMax}`
      : "";
  const kinds = facts.types
    .map((t) => EXAM_TYPE_LABELS[t.type].en.toLowerCase())
    .slice(0, 3)
    .join(", ");
  const description = truncate(
    `${facts.exams} past exam paper${facts.exams === 1 ? "" : "s"} for ${label}${span}${kinds ? ` — ${kinds}` : ""}${facts.withAnswers ? `, ${facts.withAnswers} with answers` : ""}. Preview and download PDFs on Study2Earn.`,
    170,
  );
  return {
    kind,
    slug: entity.slug,
    name: entity.name,
    nameAm: entity.name_am,
    shortName: entity.short_name,
    code: entity.code,
    context,
    facts,
    children: childRows.map((r) => ({
      kind: r.kind,
      slug: r.slug,
      name: r.name,
      code: r.code,
      count: r.count,
    })),
    exams,
    seo: {
      title: kind === "course" ? `${label} past exams` : `${label} past exam papers`,
      description,
      noindex: facts.exams < LANDING_MIN_EXAMS || !!opts.year || !!opts.type,
    },
  };
}

/** Landing pages worth indexing (≥2 verified papers): used by the sitemap. */
export async function listLandingTargets(): Promise<
  Array<{ kind: ExamLandingDto["kind"]; slug: string; count: number; lastmod: string | null }>
> {
  const rows = await q<Row>(
    `select 'university' as kind, u.slug, count(*)::int as count, max(e.updated_at) as lastmod from exams e join universities u on u.id = e.university_id where ${PUBLIC_EXAM} group by u.slug having count(*) >= ${LANDING_MIN_EXAMS}
     union all
     select 'department', d.slug, count(*)::int, max(e.updated_at) from exams e join departments d on d.id = e.department_id where ${PUBLIC_EXAM} group by d.slug having count(*) >= ${LANDING_MIN_EXAMS}
     union all
     select 'course', c.slug, count(*)::int, max(e.updated_at) from exams e join courses c on c.id = e.course_id where ${PUBLIC_EXAM} group by c.slug having count(*) >= ${LANDING_MIN_EXAMS}`,
  );
  return rows.map((r) => ({ kind: r.kind, slug: r.slug, count: r.count, lastmod: iso(r.lastmod) }));
}

// ── A student's own corner ──────────────────────────────────────────────────

export async function listBookmarkedExams(
  user: SessionUser,
  opts: { page?: number; pageSize?: number } = {},
): Promise<Paged<{ exam: ExamCardDto; savedAt: string }>> {
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(48, Math.max(3, Math.floor(opts.pageSize ?? 12)));
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from bookmarks b join exams e on e.id = b.entity_id where b.user_id = $1 and b.entity_type = 'exam' and ${PUBLIC_EXAM}`,
    [user.id],
  ))!.n;
  const rows = await q<Row>(
    `select ${EXAM_COLS}, b.created_at as saved_at ${EXAM_FROM} join bookmarks b on b.entity_id = e.id and b.entity_type = 'exam' and b.user_id = $1
      where ${PUBLIC_EXAM} order by b.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    [user.id],
  );
  return {
    items: rows.map((r) => ({ exam: mapExamCard(r), savedAt: iso(r.saved_at)! })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listRecentExams(user: SessionUser, limit = 12): Promise<ExamHistoryRow[]> {
  const rows = await q<Row>(
    `select ${EXAM_COLS}, h.last_viewed_at as at ${EXAM_FROM} join reading_history h on h.entity_id = e.id and h.entity_type = 'exam' and h.user_id = $1
      where ${PUBLIC_EXAM} order by h.last_viewed_at desc limit ${Math.min(50, Math.max(1, Math.floor(limit)))}`,
    [user.id],
  );
  return rows.map((r) => ({ exam: mapExamCard(r), at: iso(r.at)! }));
}

export async function clearRecentExams(user: SessionUser): Promise<void> {
  await run(`delete from reading_history where user_id = $1 and entity_type = 'exam'`, [user.id]);
}

export async function listDownloadHistory(
  user: SessionUser,
  opts: { page?: number; pageSize?: number } = {},
): Promise<Paged<ExamHistoryRow>> {
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(48, Math.max(3, Math.floor(opts.pageSize ?? 12)));
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from downloads d join exams e on e.id = d.exam_id where d.user_id = $1 and ${PUBLIC_EXAM}`,
    [user.id],
  ))!.n;
  const rows = await q<Row>(
    `select ${EXAM_COLS}, dl.created_at as at, dl.kind as dl_kind ${EXAM_FROM} join downloads dl on dl.exam_id = e.id and dl.user_id = $1
      where ${PUBLIC_EXAM} order by dl.id desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    [user.id],
  );
  return {
    items: rows.map((r) => ({ exam: mapExamCard(r), at: iso(r.at)!, kind: r.dl_kind })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listMyExams(user: SessionUser): Promise<MyExamRow[]> {
  const rows = await q<Row>(
    `select id, slug, title, verification_status, reject_reason, created_at, verified_at, view_count, download_count
       from exams where submitted_by = $1 and deleted_at is null order by created_at desc limit 200`,
    [user.id],
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    status: r.verification_status,
    rejectReason: r.reject_reason,
    createdAt: iso(r.created_at)!,
    verifiedAt: iso(r.verified_at),
    views: r.view_count,
    downloads: r.download_count,
  }));
}

/** Throws unless the viewer may see this exam's files through the download route. */
export function assertExamVisible(
  exam: { verified: boolean; ownerId: string | null },
  user: SessionUser | null,
) {
  if (exam.verified) return;
  if (user && (canReview(user) || user.id === exam.ownerId)) return;
  throw new ApiError(404, "not_found", "Paper not found.");
}
