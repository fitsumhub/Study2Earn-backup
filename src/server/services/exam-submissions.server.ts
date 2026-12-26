/**
 * Authoring side of the past-exam archive.
 *
 *   anyone signed in (exam.submit)  upload a paper (+ optional answer key) → "pending"
 *   the submitter                   fix / resubmit their own pending or rejected paper
 *   reviewers (submissions.review)  verify / reject; only VERIFIED papers become public
 *   managers (exam.manage)          edit anything, archive, trash, restore, set access tier / SEO
 *
 * Who-may-do-what lives here, never in the UI. Files stay private (visible only to the uploader
 * and reviewers) until the paper is verified.
 */
import { createHash } from "node:crypto";
import {
  ACCESS_TIERS,
  ApiError,
  EXAM_LANGUAGES,
  EXAM_TYPES,
  EXAM_TYPE_LABELS,
  LIMITS,
  RESERVED_EXAM_SLUGS,
  SEMESTERS,
  roleCan,
  type AccessTier,
  type ExamLanguage,
  type ExamStatus,
  type ExamType,
  type Permission,
  type Semester,
  type SessionUser,
} from "../../lib/platform/constants";
import {
  MIN_EXAM_YEAR_GC,
  countWords,
  maxExamYearGc,
  randomSuffix,
  slugify,
} from "../../lib/platform/text";
import type {
  AdminExamList,
  AdminExamRow,
  ExamEditorDto,
  ExamFileDto,
  ExamInputDto,
} from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, tx, getDb, type Db, type Row } from "../db/client.server";
import { plainMultiline, plainText } from "../html/sanitize.server";
import { enforceSharedRate } from "../security/ratelimit.server";
import { audit } from "./audit.server";
import { invalidateCache } from "./cache.server";
import { EXAM_COLS, EXAM_FROM, generateExamTitle, mapExamCard } from "./exams.server";
import { publishFiles, unpublishFiles } from "./files.server";
import { notifyStaff, notifyUser } from "./notifications.server";
import { indexExam, reindexTaxonomy, removeExamDoc } from "./search-index.server";
import { getSetting } from "./settings.server";

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);
const can = (u: SessionUser | null | undefined, p: Permission) => !!u && roleCan(u.role, p);
const isUuid = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export type ExamSaveResult = { id: string; slug: string; title: string; status: ExamStatus };

// ── Validation ──────────────────────────────────────────────────────────────

type Resolved = {
  fileId: string | null;
  extraFileIds: string[];
  answerFileId: string | null;
  answerExtraFileIds: string[];
  paperText: string | null;
  answerText: string | null;
  textHash: string | null;
  universityId: string | null;
  facultyId: string | null;
  departmentId: string | null;
  courseId: string | null;
  courseName: string;
  courseCode: string | null;
  universityLabel: string | null;
  yearStart: number;
  semester: Semester;
  examType: ExamType;
  language: ExamLanguage;
  description: string | null;
  note: string | null;
  uploaderName: string | null;
  pageCount: number | null;
  proposed: { university: string | null; department: string | null; course: string | null };
  shas: string[];
  // staff only
  title: string | null;
  slug: string | null;
  access: AccessTier | null;
  relatedExamId: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

const txt = (v: unknown, max: number): string | null => {
  if (v == null) return null;
  const s = plainText(String(v), max);
  return s ? s : null;
};

/** Preserve line breaks, math symbols (<, >), code & Ethiopic text while stripping unsafe control chars. */
function examPlainText(v: unknown, max: number): string | null {
  if (v == null) return null;
  const clean = String(v)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
  return clean ? clean : null;
}

function hashExamText(text: string): string {
  return createHash("sha256").update(text.replace(/\s+/g, " ").toLowerCase()).digest("hex");
}

async function examMediaFile(
  db: Db,
  user: SessionUser,
  id: unknown,
  label: string,
  manager: boolean,
) {
  if (!isUuid(id))
    throw new ApiError(400, "bad_file", `${label}: upload the paper first (PDF or photo).`);
  const f = (
    await db.query<Row>(
      `select id, kind, sha256, uploaded_by, page_count from files where id = $1`,
      [id],
    )
  ).rows[0];
  if (!f || (f.kind !== "pdf" && f.kind !== "image"))
    throw new ApiError(400, "bad_file", `${label} must be an uploaded PDF or photo.`);
  if (!manager && f.uploaded_by !== user.id)
    throw new ApiError(403, "forbidden", "You can only attach files you uploaded yourself.");
  return f;
}

async function extraPhotoFiles(
  db: Db,
  user: SessionUser,
  rawIds: unknown,
  primary: Row,
  label: string,
  manager: boolean,
): Promise<Row[]> {
  if (!Array.isArray(rawIds) || !rawIds.length) return [];
  const seen = new Set<string>([primary.id]);
  const clean: string[] = [];
  for (const x of rawIds) {
    if (!isUuid(x))
      throw new ApiError(400, "bad_file", `${label}: one of the extra page photos isn't valid.`);
    if (!seen.has(x)) {
      seen.add(x);
      clean.push(x);
    }
  }
  if (!clean.length) return [];
  if (primary.kind !== "image") {
    throw new ApiError(
      400,
      "bad_file",
      `${label}: extra photos can only be added to a photo upload, not a PDF.`,
    );
  }
  if (clean.length > 29) {
    throw new ApiError(400, "too_many_pages", `${label}: you can attach up to 30 photos per exam.`);
  }
  const rows = (
    await db.query<Row>(
      `select id, kind, sha256, uploaded_by, page_count from files where id = any($1::uuid[])`,
      [clean],
    )
  ).rows;
  const byId = new Map(rows.map((r) => [r.id as string, r]));
  const ordered: Row[] = [];
  for (const id of clean) {
    const f = byId.get(id);
    if (!f || f.kind !== "image")
      throw new ApiError(400, "bad_file", `${label}: extra pages must be uploaded photos.`);
    if (!manager && f.uploaded_by !== user.id)
      throw new ApiError(403, "forbidden", "You can only attach files you uploaded yourself.");
    ordered.push(f);
  }
  return ordered;
}

async function resolveInput(
  db: Db,
  user: SessionUser,
  input: ExamInputDto,
  manager: boolean,
  selfId: string | null,
): Promise<Resolved> {
  const yearStart = Number(input.yearStart);
  const maxYear = maxExamYearGc();
  if (!Number.isInteger(yearStart) || yearStart < MIN_EXAM_YEAR_GC || yearStart > maxYear) {
    throw new ApiError(
      400,
      "bad_year",
      `Pick the academic year this paper is from (${MIN_EXAM_YEAR_GC}–${maxYear}).`,
    );
  }
  if (!(SEMESTERS as readonly string[]).includes(input.semester))
    throw new ApiError(400, "bad_semester", "Pick a semester.");
  if (!(EXAM_TYPES as readonly string[]).includes(input.examType))
    throw new ApiError(400, "bad_type", "Pick what kind of paper this is.");
  const language: ExamLanguage = (EXAM_LANGUAGES as readonly string[]).includes(input.language)
    ? input.language
    : "en";

  const hasFileInput = input.fileId !== undefined && input.fileId !== null && input.fileId !== "";
  const paperText = hasFileInput ? null : examPlainText(input.paperText, 120_000);
  if (!hasFileInput && (!paperText || paperText.length < 40)) {
    throw new ApiError(
      400,
      "bad_file",
      input.paperText != null && paperText && paperText.length > 0
        ? "Please paste at least 40 characters of the exam text."
        : "Upload a PDF/photo or paste the exam text first.",
    );
  }
  const file = hasFileInput
    ? await examMediaFile(db, user, input.fileId, "The paper", manager)
    : null;
  const extraFiles = file
    ? await extraPhotoFiles(db, user, input.extraFileIds, file, "The paper", manager)
    : [];
  const answer = input.answerFileId
    ? await examMediaFile(db, user, input.answerFileId, "The answer key", manager)
    : null;
  const answerExtraFiles = answer
    ? await extraPhotoFiles(db, user, input.answerExtraFileIds, answer, "The answer key", manager)
    : [];
  const answerText = answer ? null : examPlainText(input.answerText, 60_000);
  const paperFileSet = new Set([...(file ? [file.id] : []), ...extraFiles.map((x) => x.id)]);
  if (
    answer &&
    (paperFileSet.has(answer.id) || answerExtraFiles.some((x) => paperFileSet.has(x.id)))
  ) {
    throw new ApiError(400, "same_file", "The answer key must be separate files from the paper.");
  }
  if (
    answer &&
    file &&
    answer.sha256 === file.sha256 &&
    extraFiles.length === 0 &&
    answerExtraFiles.length === 0
  ) {
    throw new ApiError(400, "same_file", "The answer key is the same file as the paper.");
  }
  if (paperText && answerText && hashExamText(paperText) === hashExamText(answerText)) {
    throw new ApiError(400, "same_file", "The answer key text cannot be identical to the paper.");
  }
  const textHash = paperText ? hashExamText(paperText) : null;

  // ── where it comes from
  let university: Row | null = null;
  if (input.universityId) {
    university = isUuid(input.universityId)
      ? ((
          await db.query<Row>(
            `select id, name, short_name from universities where id = $1 and is_active`,
            [input.universityId],
          )
        ).rows[0] ?? null)
      : null;
    if (!university)
      throw new ApiError(400, "bad_university", "That university isn't in the list.");
  }
  let department: Row | null = null;
  if (input.departmentId) {
    department = isUuid(input.departmentId)
      ? ((
          await db.query<Row>(
            `select id, faculty_id from departments where id = $1 and is_active`,
            [input.departmentId],
          )
        ).rows[0] ?? null)
      : null;
    if (!department)
      throw new ApiError(400, "bad_department", "That department isn't in the list.");
  }
  let facultyId: string | null = department?.faculty_id ?? null;
  if (input.facultyId) {
    const f = isUuid(input.facultyId)
      ? (
          await db.query<Row>(`select id from faculties where id = $1 and is_active`, [
            input.facultyId,
          ])
        ).rows[0]
      : null;
    if (!f) throw new ApiError(400, "bad_faculty", "That faculty isn't in the list.");
    facultyId = department?.faculty_id ?? f.id;
  }

  // ── which course
  let course: Row | null = null;
  let courseName = "";
  let courseCode: string | null = null;
  if (input.courseId) {
    course = isUuid(input.courseId)
      ? ((
          await db.query<Row>(
            `select id, name, code, department_id from courses where id = $1 and is_active`,
            [input.courseId],
          )
        ).rows[0] ?? null)
      : null;
    if (!course) throw new ApiError(400, "bad_course", "That course isn't in the list.");
  } else {
    courseName = plainText(String(input.courseName ?? ""), 120);
    if (courseName.length < 2)
      throw new ApiError(400, "course_required", "Tell us which course this paper is for.");
    courseCode = txt(input.courseCode, 24)?.toUpperCase() ?? null;
    // Reuse the catalogue entry when the typed course obviously is one (same code, else same name).
    course =
      (courseCode
        ? (
            await db.query<Row>(
              `select id, name, code, department_id from courses where lower(code) = lower($1) and is_active order by (department_id is not distinct from $2::uuid) desc limit 1`,
              [courseCode, department?.id ?? null],
            )
          ).rows[0]
        : (
            await db.query<Row>(
              `select id, name, code, department_id from courses where lower(name) = lower($1) and is_active order by (department_id is not distinct from $2::uuid) desc limit 1`,
              [courseName, department?.id ?? null],
            )
          ).rows[0]) ?? null;
  }
  const proposedCourse = course ? null : courseName;
  if (course) {
    courseName = course.name;
    courseCode = course.code ?? courseCode;
    if (!department && course.department_id) {
      department =
        (
          await db.query<Row>(`select id, faculty_id from departments where id = $1`, [
            course.department_id,
          ])
        ).rows[0] ?? null;
      facultyId = department?.faculty_id ?? facultyId;
    }
  }

  const uploaderDefault = (user.name || "").trim().split(/\s+/)[0] || null;
  const out: Resolved = {
    fileId: file?.id ?? null,
    extraFileIds: extraFiles.map((x) => x.id),
    answerFileId: answer?.id ?? null,
    answerExtraFileIds: answerExtraFiles.map((x) => x.id),
    paperText,
    answerText,
    textHash,
    universityId: university?.id ?? null,
    facultyId,
    departmentId: department?.id ?? null,
    courseId: course?.id ?? null,
    courseName,
    courseCode,
    universityLabel: university ? university.short_name || university.name : null,
    yearStart,
    semester: input.semester,
    examType: input.examType,
    language,
    description: input.description ? plainMultiline(String(input.description), 800) || null : null,
    note: input.note ? plainMultiline(String(input.note), 600) || null : null,
    uploaderName: txt(input.uploaderName, 60) ?? uploaderDefault,
    pageCount: file
      ? file.kind === "image"
        ? 1 + extraFiles.length
        : (file.page_count ?? null)
      : paperText
        ? Math.max(1, Math.min(200, Math.ceil(countWords(paperText) / 260)))
        : null,
    proposed: {
      university: university ? null : txt(input.proposedUniversity, 120),
      department: department ? null : txt(input.proposedDepartment, 120),
      course: proposedCourse,
    },
    shas: [
      ...(file ? [file.sha256] : []),
      ...extraFiles.map((x) => x.sha256),
      ...(answer ? [answer.sha256] : []),
      ...answerExtraFiles.map((x) => x.sha256),
    ],
    title: null,
    slug: null,
    access: null,
    relatedExamId: null,
    seoTitle: null,
    seoDescription: null,
  };

  if (manager) {
    out.title = txt(input.title, LIMITS.titleMax);
    out.slug = input.slug ? slugify(String(input.slug), 80) || null : null;
    out.access =
      input.access && (ACCESS_TIERS as readonly string[]).includes(input.access)
        ? input.access
        : null;
    out.seoTitle = txt(input.seoTitle, 90);
    out.seoDescription = txt(input.seoDescription, 200);
    if (input.relatedExamId) {
      if (!isUuid(input.relatedExamId) || input.relatedExamId === selfId)
        throw new ApiError(400, "bad_related", "Pick a different paper to link to.");
      const rel = await db.query(`select 1 from exams where id = $1 and deleted_at is null`, [
        input.relatedExamId,
      ]);
      if (!rel.rows.length)
        throw new ApiError(400, "bad_related", "The paper you're linking to doesn't exist.");
      out.relatedExamId = input.relatedExamId;
    }
  }
  return out;
}

/** The same file (by content) already in the archive? Rejected papers don't count — people may fix and resubmit. */
async function assertNoDuplicate(db: Db, user: SessionUser, r: Resolved, selfId: string | null) {
  const ids = [
    ...(r.fileId ? [r.fileId] : []),
    ...r.extraFileIds,
    ...(r.answerFileId ? [r.answerFileId] : []),
    ...r.answerExtraFileIds,
  ];
  const params: unknown[] = [selfId];
  const clauses: string[] = [];
  if (ids.length > 0) {
    params.push(ids);
    const p = `$${params.length}::uuid[]`;
    clauses.push(
      `e.file_id = any(${p}) or e.answer_file_id = any(${p}) or e.extra_file_ids && ${p} or e.answer_extra_file_ids && ${p}`,
    );
  }
  if (r.shas.length > 0) {
    params.push(r.shas);
    const p = `$${params.length}::text[]`;
    clauses.push(
      `exists (select 1 from files f where f.sha256 = any(${p}) and (f.id in (e.file_id, e.answer_file_id) or f.id = any(e.extra_file_ids) or f.id = any(e.answer_extra_file_ids)))`,
    );
  }
  if (r.textHash) {
    params.push(r.textHash);
    clauses.push(`e.text_hash = $${params.length}`);
  }
  if (!clauses.length) return;
  const dupe = (
    await db.query<Row>(
      `select e.id, e.slug, e.title, e.verification_status as status, e.submitted_by
         from exams e
        where e.deleted_at is null and e.verification_status <> 'rejected' and ($1::uuid is null or e.id <> $1)
          and (${clauses.join(" or ")})
        order by (e.verification_status = 'verified') desc limit 1`,
      params,
    )
  ).rows[0];
  if (!dupe) return;
  const visible = dupe.status === "verified" || dupe.submitted_by === user.id;
  throw new ApiError(
    409,
    "duplicate_exam",
    visible
      ? dupe.status === "verified"
        ? `This file is already in the archive: “${dupe.title}”.`
        : `You've already submitted this file: “${dupe.title}”.`
      : "This file has already been submitted and is waiting for review. Thank you!",
    visible ? { slug: dupe.slug, title: dupe.title, status: dupe.status } : { status: dupe.status },
  );
}

const slugBaseOf = (m: {
  universityLabel: string | null;
  courseName: string;
  examType: ExamType;
  yearStart: number;
}) =>
  slugify(
    `${m.universityLabel ?? ""} ${m.courseName} ${EXAM_TYPE_LABELS[m.examType].en} ${m.yearStart}`,
    80,
  );
const slugBase = (r: Resolved) => slugBaseOf(r);

async function uniqueExamSlug(db: Db, base: string, excludeId?: string | null): Promise<string> {
  const root = (base || "exam").slice(0, 76);
  let slug = base || `exam-${randomSuffix(6)}`;
  for (let i = 0; i < 8; i++) {
    const reserved = (RESERVED_EXAM_SLUGS as readonly string[]).includes(slug);
    const taken = await db.query(
      `select 1 from exams where slug = $1 and ($2::uuid is null or id <> $2)
       union all select 1 from redirects where from_path = '/past-exams/' || $1 and is_active`,
      [slug, excludeId ?? null],
    );
    if (!reserved && !taken.rows.length) return slug;
    slug = `${root}-${randomSuffix(4)}`;
  }
  return `${root.slice(0, 66)}-${randomSuffix(8)}`;
}

async function addRedirect(db: Db, from: string, to: string, userId: string | null) {
  if (from === to) return;
  await db.query(`delete from redirects where from_path = $1`, [to]);
  await db.query(
    `insert into redirects (from_path, to_path, status_code, created_by) values ($1, $2, 301, $3)
     on conflict (from_path) do update set to_path = excluded.to_path, is_active = true`,
    [from, to, userId],
  );
  await db.query(`update redirects set to_path = $2 where to_path = $1`, [from, to]);
}

const allExamFileIds = (e: Row): string[] =>
  [
    e.file_id,
    ...(Array.isArray(e.extra_file_ids) ? e.extra_file_ids : []),
    e.answer_file_id,
    ...(Array.isArray(e.answer_extra_file_ids) ? e.answer_extra_file_ids : []),
  ].filter((x): x is string => !!x);

/** Make files private again, but never a file another LIVE paper still uses. */
async function unpublishUnused(ids: Array<string | null | undefined>, exceptExamId: string) {
  const real = ids.filter((x): x is string => !!x);
  if (!real.length) return;
  const stillUsed = await q<{ id: string }>(
    `select f.id from files f where f.id = any($1::uuid[]) and exists (
       select 1 from exams e where (e.file_id = f.id or e.answer_file_id = f.id or f.id = any(e.extra_file_ids) or f.id = any(e.answer_extra_file_ids))
         and e.id <> $2 and e.verification_status = 'verified' and e.deleted_at is null)`,
    [real, exceptExamId],
  );
  const keep = new Set(stillUsed.map((r) => r.id));
  await unpublishFiles(real.filter((id) => !keep.has(id)));
}

const afterChange = async (db: Db, examId: string) => {
  await indexExam(db, examId);
  await reindexTaxonomy(db);
  invalidateCache("exams:");
};

// ── Submit ──────────────────────────────────────────────────────────────────

export async function submitExam(
  ctx: Ctx,
  user: SessionUser,
  input: ExamInputDto,
): Promise<ExamSaveResult> {
  if (!can(user, "exam.submit"))
    throw new ApiError(403, "forbidden", "You can't submit papers with this account.");
  const manager = can(user, "exam.manage");
  const settings = await getSetting("exams.submissions");
  if (!manager) {
    if (!settings.enabled)
      throw new ApiError(
        403,
        "submissions_closed",
        "Paper submissions are paused right now. Please try again later.",
      );
    if (settings.blockedUserIds.includes(user.id))
      throw new ApiError(
        403,
        "blocked",
        "Your account can't submit papers. Contact the team if you think this is a mistake.",
      );
    const pending = (await q1<{ n: number }>(
      `select count(*)::int as n from exams where submitted_by = $1 and verification_status = 'pending' and deleted_at is null`,
      [user.id],
    ))!.n;
    if (pending >= settings.maxPendingPerUser) {
      throw new ApiError(
        409,
        "too_many_pending",
        `You already have ${pending} papers waiting for review. We'll notify you as soon as they're checked — then you can add more.`,
      );
    }
  }
  await enforceSharedRate(`exam-submit:${user.id}`, manager ? 120 : 10, 3_600_000, "submissions");

  const db = await getDb();
  const r = await resolveInput(db, user, input, manager, null);
  await assertNoDuplicate(db, user, r, null);

  const goLive = manager ? input.publish !== false : settings.approvalMode === "auto";
  const status: ExamStatus = goLive ? "verified" : "pending";
  const title = r.title ?? generateExamTitle({ ...r, university: r.universityLabel });

  const created = await tx(async (t) => {
    const slug = await uniqueExamSlug(t, r.slug && manager ? r.slug : slugBase(r));
    const ins = await t.query<{ id: string }>(
      `insert into exams (slug, title, university_id, faculty_id, department_id, course_id, course_name, course_code, year_start, semester,
                          exam_type, language, description, file_id, extra_file_ids, answer_file_id, answer_extra_file_ids,
                          paper_text, answer_text, text_hash, related_exam_id, page_count, access_tier,
                          verification_status, verified_by, verified_at, published_at, submitted_by, uploader_name, seo_title, seo_description)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25, ${goLive ? "now()" : "null"}, ${goLive ? "now()" : "null"}, $26,$27,$28,$29)
       returning id`,
      [
        slug,
        title,
        r.universityId,
        r.facultyId,
        r.departmentId,
        r.courseId,
        r.courseName,
        r.courseCode,
        r.yearStart,
        r.semester,
        r.examType,
        r.language,
        r.description,
        r.fileId,
        r.extraFileIds,
        r.answerFileId,
        r.answerExtraFileIds,
        r.paperText,
        r.answerText,
        r.textHash,
        r.relatedExamId,
        r.pageCount,
        r.access ?? "free",
        status,
        goLive && manager ? user.id : null,
        user.id,
        r.uploaderName,
        r.seoTitle,
        r.seoDescription,
      ],
    );
    const id = ins.rows[0].id;
    if (!manager || r.note || r.proposed.university || r.proposed.department || r.proposed.course) {
      await t.query(
        `insert into exam_submissions (exam_id, proposed_university, proposed_department, proposed_course, submitter_note, ip_hash) values ($1,$2,$3,$4,$5,$6)`,
        [id, r.proposed.university, r.proposed.department, r.proposed.course, r.note, ctx.ipHash],
      );
    }
    return { id, slug };
  });

  if (goLive) {
    await publishFiles([r.fileId, ...r.extraFileIds, r.answerFileId, ...r.answerExtraFileIds]);
    await afterChange(db, created.id);
    await audit(
      ctx,
      manager ? "exam.create" : "exam.auto_publish",
      { type: "exam", id: created.id },
      title,
    );
  } else {
    await notifyStaff(
      "submissions.review",
      {
        kind: "exam.submitted",
        title: "Past exam awaiting review",
        body: title,
        link: `/admin?section=pastExams&item=${created.id}`,
      },
      user.id,
    );
    await audit(ctx, "exam.submit", { type: "exam", id: created.id }, title);
  }
  return { id: created.id, slug: created.slug, title, status };
}

// ── Update (staff, or the submitter fixing their own pending/rejected paper) ─

/**
 * An update keeps every field the caller leaves out (`undefined`) and clears only on an explicit
 * `null`, so a partial payload can never silently wipe a department or an SEO description.
 */
function mergeInput(existing: Row, sub: Row | null, input: ExamInputDto): ExamInputDto {
  const sent = (k: keyof ExamInputDto) => input[k] !== undefined;
  const merged: ExamInputDto = {
    fileId: existing.file_id,
    extraFileIds: Array.isArray(existing.extra_file_ids) ? existing.extra_file_ids : [],
    answerFileId: existing.answer_file_id,
    answerExtraFileIds: Array.isArray(existing.answer_extra_file_ids)
      ? existing.answer_extra_file_ids
      : [],
    paperText: existing.paper_text ?? null,
    answerText: existing.answer_text ?? null,
    universityId: existing.university_id,
    facultyId: existing.faculty_id,
    departmentId: existing.department_id,
    courseId: existing.course_id,
    courseName: existing.course_name,
    courseCode: existing.course_code,
    proposedUniversity: sub?.proposed_university ?? null,
    proposedDepartment: sub?.proposed_department ?? null,
    yearStart: existing.year_start,
    semester: existing.semester,
    examType: existing.exam_type,
    language: existing.language,
    description: existing.description,
    note: sub?.submitter_note ?? null,
    uploaderName: existing.uploader_name,
    access: existing.access_tier,
    relatedExamId: existing.related_exam_id,
    seoTitle: existing.seo_title,
    seoDescription: existing.seo_description,
  };
  for (const [k, v] of Object.entries(input))
    if (v !== undefined) (merged as Record<string, unknown>)[k] = v;
  if (sent("fileId") && input.fileId !== existing.file_id && !sent("extraFileIds"))
    merged.extraFileIds = [];
  if (sent("paperText") && input.paperText && !sent("fileId")) {
    merged.fileId = null;
    merged.extraFileIds = [];
  }
  if (sent("fileId") && input.fileId && !sent("paperText")) {
    merged.paperText = null;
  }
  if (
    sent("answerFileId") &&
    input.answerFileId !== existing.answer_file_id &&
    !sent("answerExtraFileIds")
  )
    merged.answerExtraFileIds = [];
  if (sent("answerText") && input.answerText && !sent("answerFileId")) {
    merged.answerFileId = null;
    merged.answerExtraFileIds = [];
  }
  if (sent("answerFileId") && input.answerFileId && !sent("answerText")) {
    merged.answerText = null;
  }
  // Typing a different course (or picking another department) must not keep the old catalogue link.
  if ((sent("courseName") || sent("courseCode")) && !sent("courseId")) merged.courseId = null;
  // A new course name without a code must not inherit the OLD course's code (it would re-match the old course).
  if (sent("courseName") && !sent("courseCode") && !sent("courseId")) merged.courseCode = null;
  if (sent("departmentId") && !sent("facultyId")) merged.facultyId = null;
  return { ...merged, title: input.title, slug: input.slug, publish: input.publish };
}

export async function updateExam(
  ctx: Ctx,
  user: SessionUser,
  id: string,
  input: ExamInputDto,
): Promise<ExamSaveResult> {
  const existing = await q1<Row>(`select * from exams where id = $1 and deleted_at is null`, [id]);
  if (!existing) throw new ApiError(404, "not_found", "Paper not found.");
  const manager = can(user, "exam.manage");
  const owner = existing.submitted_by === user.id;
  if (!manager) {
    if (!owner || !can(user, "exam.submit"))
      throw new ApiError(403, "forbidden", "You can't edit this paper.");
    if (existing.verification_status !== "pending" && existing.verification_status !== "rejected") {
      throw new ApiError(
        409,
        "locked",
        "This paper has already been published. Use “Report” to ask the team for a correction.",
      );
    }
    await enforceSharedRate(`exam-submit:${user.id}`, 20, 3_600_000, "edits");
  }

  const db = await getDb();
  const prevSub = await q1<Row>(`select * from exam_submissions where exam_id = $1`, [id]);
  const r = await resolveInput(db, user, mergeInput(existing, prevSub, input), manager, id);
  await assertNoDuplicate(db, user, r, id);

  // Title: staff can write their own; otherwise keep it in step with the metadata it was generated from.
  const oldUni = existing.university_id
    ? await q1<Row>(`select name, short_name from universities where id = $1`, [
        existing.university_id,
      ])
    : null;
  const oldAuto = generateExamTitle({
    courseName: existing.course_name,
    courseCode: existing.course_code,
    examType: existing.exam_type,
    yearStart: existing.year_start,
    semester: existing.semester,
    university: oldUni ? oldUni.short_name || oldUni.name : null,
  });
  const newAuto = generateExamTitle({ ...r, university: r.universityLabel });
  const wasAuto = existing.title === oldAuto;
  const title =
    manager && r.title && r.title !== existing.title
      ? r.title
      : wasAuto || !manager
        ? newAuto
        : existing.title;

  const nextStatus: ExamStatus = manager ? existing.verification_status : "pending";
  const requeued = !manager && existing.verification_status === "rejected";

  const oldBase = slugBaseOf({
    universityLabel: oldUni ? oldUni.short_name || oldUni.name : null,
    courseName: existing.course_name,
    examType: existing.exam_type,
    yearStart: existing.year_start,
  });
  const saved = await tx(async (t) => {
    let slug = existing.slug as string;
    let renamedFrom: string | null = null;
    const wantsSlug = manager && r.slug && r.slug !== existing.slug ? r.slug : null;
    if (!existing.published_at) {
      // Never been public, so there's no link to protect: the address may follow corrected details.
      if (wantsSlug) slug = await uniqueExamSlug(t, wantsSlug, id);
      else if (slugBase(r) !== oldBase) slug = await uniqueExamSlug(t, slugBase(r), id);
    } else if (wantsSlug) {
      slug = await uniqueExamSlug(t, wantsSlug, id);
      if (slug !== existing.slug) renamedFrom = existing.slug;
    }
    await t.query(
      `update exams set slug = $2, title = $3, university_id = $4, faculty_id = $5, department_id = $6, course_id = $7, course_name = $8, course_code = $9,
              year_start = $10, semester = $11, exam_type = $12, language = $13, description = $14, file_id = $15, extra_file_ids = $16,
              answer_file_id = $17, answer_extra_file_ids = $18,
              paper_text = $19, answer_text = $20, text_hash = $21,
              page_count = $22, uploader_name = $23, verification_status = $24,
              reject_reason = case when $24 = 'pending' then null else reject_reason end,
              access_tier = coalesce($25, access_tier),
              related_exam_id = case when $26::boolean then $27::uuid else related_exam_id end,
              seo_title = case when $26::boolean then $28 else seo_title end,
              seo_description = case when $26::boolean then $29 else seo_description end,
              updated_at = now()
        where id = $1`,
      [
        id,
        slug,
        title,
        r.universityId,
        r.facultyId,
        r.departmentId,
        r.courseId,
        r.courseName,
        r.courseCode,
        r.yearStart,
        r.semester,
        r.examType,
        r.language,
        r.description,
        r.fileId,
        r.extraFileIds,
        r.answerFileId,
        r.answerExtraFileIds,
        r.paperText,
        r.answerText,
        r.textHash,
        r.pageCount,
        r.uploaderName,
        nextStatus,
        r.access,
        manager,
        r.relatedExamId,
        r.seoTitle,
        r.seoDescription,
      ],
    );
    if (owner && !manager) {
      await t.query(
        `insert into exam_submissions (exam_id, proposed_university, proposed_department, proposed_course, submitter_note, ip_hash)
         values ($1,$2,$3,$4,$5,$6)
         on conflict (exam_id) do update set proposed_university = excluded.proposed_university, proposed_department = excluded.proposed_department,
           proposed_course = excluded.proposed_course, submitter_note = excluded.submitter_note`,
        [id, r.proposed.university, r.proposed.department, r.proposed.course, r.note, ctx.ipHash],
      );
    }
    if (renamedFrom)
      await addRedirect(t, `/past-exams/${renamedFrom}`, `/past-exams/${slug}`, user.id);
    return { slug, renamedFrom };
  });

  // Files: a swapped PDF/photo set replaces the old one; a verified paper's new files go public, the old ones go private.
  const live = existing.verification_status === "verified";
  const nextIds = [
    ...(r.fileId ? [r.fileId] : []),
    ...r.extraFileIds,
    ...(r.answerFileId ? [r.answerFileId] : []),
    ...r.answerExtraFileIds,
  ];
  const nextSet = new Set(nextIds);
  const oldFiles = allExamFileIds(existing).filter((x) => !nextSet.has(x));
  if (live) await publishFiles(nextIds);
  if (oldFiles.length) await unpublishUnused(oldFiles, id);

  await afterChange(db, id);
  if (requeued) {
    await notifyStaff(
      "submissions.review",
      {
        kind: "exam.submitted",
        title: "Past exam resubmitted",
        body: title,
        link: `/admin?section=pastExams&item=${id}`,
      },
      user.id,
    );
  }
  await audit(
    ctx,
    owner && !manager ? "exam.resubmit" : "exam.update",
    { type: "exam", id },
    title,
  );
  if (saved.renamedFrom)
    await audit(
      ctx,
      "exam.slug_changed",
      { type: "exam", id },
      `/past-exams/${saved.renamedFrom} → /past-exams/${saved.slug}`,
    );
  return { id, slug: saved.slug, title, status: nextStatus };
}

// ── Review ──────────────────────────────────────────────────────────────────

export type ExamDecision = "verify" | "reject" | "archive" | "unarchive";

export async function reviewExam(
  ctx: Ctx,
  user: SessionUser,
  id: string,
  decision: ExamDecision,
  opts: { reason?: string | null } = {},
): Promise<{ status: ExamStatus; slug: string }> {
  const needed: Permission =
    decision === "archive" || decision === "unarchive" ? "exam.manage" : "submissions.review";
  if (!can(user, needed)) throw new ApiError(403, "forbidden", "You can't review papers.");
  const e = await q1<Row>(`select * from exams where id = $1 and deleted_at is null`, [id]);
  if (!e) throw new ApiError(404, "not_found", "Paper not found.");
  const from = e.verification_status as ExamStatus;
  const db = await getDb();
  const note = opts.reason ? plainText(opts.reason, 500) : "";
  const stamp = async (status: ExamStatus, reviewNote: string | null) => {
    await run(
      `insert into exam_submissions (exam_id, reviewed_by, reviewed_at, review_note) values ($1, $2, now(), $3)
       on conflict (exam_id) do update set reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at, review_note = excluded.review_note`,
      [id, user.id, reviewNote],
    );
    return status;
  };

  if (decision === "verify") {
    if (from === "verified")
      throw new ApiError(409, "already_verified", "This paper is already published.");
    if (!e.file_id && !e.paper_text)
      throw new ApiError(400, "no_file", "This paper has no file or text attached.");
    await run(
      `update exams set verification_status = 'verified', verified_by = $2, verified_at = now(), published_at = coalesce(published_at, now()), reject_reason = null, updated_at = now() where id = $1`,
      [id, user.id],
    );
    await stamp("verified", note || null);
    await publishFiles(allExamFileIds(e));
    await afterChange(db, id);
    if (e.submitted_by && e.submitted_by !== user.id) {
      await notifyUser(e.submitted_by, {
        kind: "exam.verified",
        title: "Your past exam is live 🎉",
        body: e.title,
        link: `/past-exams/${e.slug}`,
      });
    }
    await audit(ctx, "exam.verify", { type: "exam", id }, e.title);
    return { status: "verified", slug: e.slug };
  }

  if (decision === "reject") {
    if (from === "rejected")
      throw new ApiError(409, "already_rejected", "This paper was already rejected.");
    if (from === "archived")
      throw new ApiError(409, "bad_state", "Restore the paper first, or delete it.");
    if (note.length < 5)
      throw new ApiError(
        400,
        "reason_required",
        "Tell the submitter what's wrong (at least a few words) so they can fix it.",
      );
    await run(
      `update exams set verification_status = 'rejected', reject_reason = $2, updated_at = now() where id = $1`,
      [id, note],
    );
    await stamp("rejected", note);
    await unpublishUnused(allExamFileIds(e), id);
    await afterChange(db, id);
    if (e.submitted_by) {
      await notifyUser(e.submitted_by, {
        kind: "exam.rejected",
        title: "Your past exam needs changes",
        body: note,
        link: `/past-exams/mine`,
      });
    }
    await audit(ctx, "exam.reject", { type: "exam", id }, `${e.title}: ${note}`);
    return { status: "rejected", slug: e.slug };
  }

  if (decision === "archive") {
    if (from !== "verified")
      throw new ApiError(409, "bad_state", "Only published papers can be archived.");
    await run(
      `update exams set verification_status = 'archived', updated_at = now() where id = $1`,
      [id],
    );
    await stamp("archived", note || null);
    await unpublishUnused(allExamFileIds(e), id);
    await afterChange(db, id);
    await audit(ctx, "exam.archive", { type: "exam", id }, note ? `${e.title}: ${note}` : e.title);
    return { status: "archived", slug: e.slug };
  }

  // unarchive
  if (from !== "archived") throw new ApiError(409, "bad_state", "That paper isn't archived.");
  await run(`update exams set verification_status = 'verified', updated_at = now() where id = $1`, [
    id,
  ]);
  await publishFiles(allExamFileIds(e));
  await afterChange(db, id);
  await audit(ctx, "exam.unarchive", { type: "exam", id }, e.title);
  return { status: "verified", slug: e.slug };
}

// ── Trash ───────────────────────────────────────────────────────────────────

/** Staff trash any paper; a submitter may withdraw their own pending/rejected one. */
export async function deleteExam(ctx: Ctx, user: SessionUser, id: string) {
  const e = await q1<Row>(`select * from exams where id = $1 and deleted_at is null`, [id]);
  if (!e) throw new ApiError(404, "not_found", "Paper not found.");
  const manager = can(user, "exam.manage");
  const ownWithdraw =
    e.submitted_by === user.id &&
    (e.verification_status === "pending" || e.verification_status === "rejected");
  if (!manager && !ownWithdraw)
    throw new ApiError(403, "forbidden", "You can't delete this paper.");
  await run(`update exams set deleted_at = now(), updated_at = now() where id = $1`, [id]);
  await unpublishUnused(allExamFileIds(e), id);
  await afterChange(await getDb(), id);
  await audit(ctx, manager ? "exam.delete" : "exam.withdraw", { type: "exam", id }, e.title);
}

export async function restoreExam(ctx: Ctx, user: SessionUser, id: string) {
  if (!can(user, "exam.manage")) throw new ApiError(403, "forbidden", "You can't restore papers.");
  const e = await q1<Row>(`select * from exams where id = $1 and deleted_at is not null`, [id]);
  if (!e) throw new ApiError(404, "not_found", "That paper isn't in the trash.");
  await run(`update exams set deleted_at = null, updated_at = now() where id = $1`, [id]);
  if (e.verification_status === "verified") await publishFiles(allExamFileIds(e));
  await afterChange(await getDb(), id);
  await audit(ctx, "exam.restore", { type: "exam", id }, e.title);
}

// ── Review queue & editor ───────────────────────────────────────────────────

export type AdminExamQuery = {
  status?: ExamStatus | "trashed" | "all";
  q?: string;
  university?: string;
  type?: string;
  year?: number;
  access?: string;
  reported?: boolean;
  sort?: "newest" | "oldest" | "downloads" | "views" | "reports";
  page?: number;
  pageSize?: number;
};

export async function listAdminExams(
  user: SessionUser,
  opts: AdminExamQuery = {},
): Promise<AdminExamList> {
  if (!can(user, "exam.manage") && !can(user, "submissions.review"))
    throw new ApiError(403, "forbidden", "You can't manage papers.");
  const page = Math.max(1, Math.floor(Number(opts.page) || 1));
  const pageSize = Math.min(100, Math.max(5, Math.floor(Number(opts.pageSize) || 20)));
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replaceAll("?", `$${params.length}`));
  };
  const status = opts.status ?? "all";
  if (status === "trashed") where.push("e.deleted_at is not null");
  else {
    where.push("e.deleted_at is null");
    if (status !== "all") add("e.verification_status = ?", status);
  }
  if (opts.university) add("u.slug = ?", String(opts.university));
  if (opts.type) add("e.exam_type = ?", String(opts.type));
  if (Number.isInteger(Number(opts.year)) && Number(opts.year) > 0)
    add("e.year_start = ?", Number(opts.year));
  if (opts.access === "free" || opts.access === "premium") add("e.access_tier = ?", opts.access);
  if (opts.reported) where.push("e.report_count > 0");
  if (opts.q?.trim()) {
    for (const t of opts.q.trim().toLowerCase().split(/\s+/).slice(0, 5)) {
      add(
        `lower(concat_ws(' ', e.title, e.course_name, e.course_code, e.uploader_name, su.name, su.email, u.name, u.short_name)) like ?`,
        `%${t.replace(/[\\%_]/g, "\\$&")}%`,
      );
    }
  }
  const w = where.join(" and ");
  const order =
    opts.sort === "oldest" || (!opts.sort && status === "pending")
      ? "e.created_at asc"
      : opts.sort === "downloads"
        ? "e.download_count desc, e.created_at desc"
        : opts.sort === "views"
          ? "e.view_count desc, e.created_at desc"
          : opts.sort === "reports"
            ? "e.report_count desc, e.created_at desc"
            : "e.created_at desc";
  const from = `from exams e
    left join universities u on u.id = e.university_id
    left join departments d on d.id = e.department_id
    left join users su on su.id = e.submitted_by`;
  const [total, rows, counts] = await Promise.all([
    q1<{ n: number }>(`select count(*)::int as n ${from} where ${w}`, params),
    q<Row>(
      `select e.id, e.slug, e.title, e.verification_status, e.exam_type, e.year_start, e.semester, e.course_name, e.course_code,
              u.name as uni_name, d.name as dept_name, e.submitted_by, su.name as submitter_name, e.uploader_name, e.created_at, e.verified_at,
              e.reject_reason, e.view_count, e.download_count, e.bookmark_count, e.report_count, e.page_count, e.access_tier,
              (e.answer_file_id is not null or nullif(btrim(e.answer_text), '') is not null) as has_answer_file, (e.deleted_at is not null) as deleted
         ${from} where ${w} order by ${order} limit ${pageSize} offset ${(page - 1) * pageSize}`,
      params,
    ),
    q1<Row>(
      `select (count(*) filter (where deleted_at is null and verification_status = 'pending'))::int as pending,
              (count(*) filter (where deleted_at is null and verification_status = 'verified'))::int as verified,
              (count(*) filter (where deleted_at is null and verification_status = 'rejected'))::int as rejected,
              (count(*) filter (where deleted_at is null and verification_status = 'archived'))::int as archived,
              (count(*) filter (where deleted_at is not null))::int as trashed
         from exams`,
    ),
  ]);
  const n = total?.n ?? 0;
  const items: AdminExamRow[] = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    status: r.verification_status,
    examType: r.exam_type,
    yearStart: r.year_start,
    semester: r.semester,
    courseName: r.course_name,
    courseCode: r.course_code,
    university: r.uni_name,
    department: r.dept_name,
    submitter: r.submitted_by ? { id: r.submitted_by, name: r.submitter_name ?? "Member" } : null,
    uploaderName: r.uploader_name,
    createdAt: iso(r.created_at)!,
    verifiedAt: iso(r.verified_at),
    rejectReason: r.reject_reason,
    views: r.view_count,
    downloads: r.download_count,
    bookmarks: r.bookmark_count,
    reports: r.report_count,
    pageCount: r.page_count,
    access: r.access_tier,
    hasAnswerFile: !!r.has_answer_file,
    deleted: !!r.deleted,
  }));
  return {
    items,
    total: n,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(n / pageSize)),
    counts: {
      pending: counts?.pending ?? 0,
      verified: counts?.verified ?? 0,
      rejected: counts?.rejected ?? 0,
      archived: counts?.archived ?? 0,
      trashed: counts?.trashed ?? 0,
    },
  };
}

const fileDto = (f: Row | null): ExamFileDto | null =>
  f
    ? {
        id: f.id,
        url: `/api/files/${f.id}`,
        kind: f.kind === "image" ? "image" : "pdf",
        name: f.original_name,
        size: f.size_bytes,
        pageCount: f.page_count,
      }
    : null;

async function orderedFiles(ids: unknown): Promise<ExamFileDto[]> {
  const list = Array.isArray(ids) ? ids.filter((x): x is string => isUuid(x)) : [];
  if (!list.length) return [];
  const rows = await q<Row>(`select * from files where id = any($1::uuid[])`, [list]);
  const byId = new Map(rows.map((r) => [r.id as string, fileDto(r)!]));
  return list.map((id) => byId.get(id)).filter((x): x is ExamFileDto => !!x);
}

/** Everything the edit form (and the reviewer's side-by-side view) needs for one paper. */
export async function getExamForEdit(user: SessionUser, id: string): Promise<ExamEditorDto> {
  if (!isUuid(id)) throw new ApiError(404, "not_found", "Paper not found.");
  const e = await q1<Row>(`select * from exams where id = $1`, [id]);
  if (!e) throw new ApiError(404, "not_found", "Paper not found.");
  const manager = can(user, "exam.manage");
  const reviewer = manager || can(user, "submissions.review");
  const owner = e.submitted_by === user.id;
  if (!reviewer && !owner) throw new ApiError(404, "not_found", "Paper not found.");
  if (e.deleted_at && !manager) throw new ApiError(404, "not_found", "Paper not found.");

  const [file, extraFiles, answerFile, answerExtraFiles, sub, submitter] = await Promise.all([
    e.file_id ? q1<Row>(`select * from files where id = $1`, [e.file_id]) : null,
    orderedFiles(e.extra_file_ids),
    e.answer_file_id ? q1<Row>(`select * from files where id = $1`, [e.answer_file_id]) : null,
    orderedFiles(e.answer_extra_file_ids),
    q1<Row>(`select * from exam_submissions where exam_id = $1`, [id]),
    reviewer && e.submitted_by
      ? q1<Row>(`select id, name, email from users where id = $1`, [e.submitted_by])
      : null,
  ]);
  const similar = reviewer
    ? (
        await q<Row>(
          `select ${EXAM_COLS} ${EXAM_FROM}
            where e.deleted_at is null and e.id <> $1 and e.verification_status <> 'rejected' and e.year_start = $2 and e.exam_type = $3
              and (lower(e.course_name) = $4 or ($5::text is not null and lower(e.course_code) = $5))
            order by e.created_at desc limit 5`,
          [
            id,
            e.year_start,
            e.exam_type,
            String(e.course_name).toLowerCase(),
            e.course_code ? String(e.course_code).toLowerCase() : null,
          ],
        )
      ).map(mapExamCard)
    : [];
  const editable =
    !e.deleted_at &&
    (manager ||
      (owner && (e.verification_status === "pending" || e.verification_status === "rejected")));
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    status: e.verification_status,
    rejectReason: e.reject_reason,
    deleted: !!e.deleted_at,
    access: e.access_tier,
    relatedExamId: manager ? e.related_exam_id : null,
    seoTitle: manager ? e.seo_title : null,
    seoDescription: manager ? e.seo_description : null,
    universityId: e.university_id,
    facultyId: e.faculty_id,
    departmentId: e.department_id,
    courseId: e.course_id,
    courseName: e.course_name,
    courseCode: e.course_code,
    yearStart: e.year_start,
    semester: e.semester,
    examType: e.exam_type,
    language: e.language,
    description: e.description,
    uploaderName: e.uploader_name,
    file: fileDto(file),
    extraFiles,
    answerFile: fileDto(answerFile),
    answerExtraFiles,
    paperText: e.paper_text ?? null,
    answerText: e.answer_text ?? null,
    submission: sub
      ? {
          proposedUniversity: sub.proposed_university,
          proposedFaculty: sub.proposed_faculty,
          proposedDepartment: sub.proposed_department,
          proposedCourse: sub.proposed_course,
          note: sub.submitter_note,
          reviewNote: reviewer || owner ? sub.review_note : null,
          submittedAt: iso(sub.created_at)!,
        }
      : null,
    submitter: submitter
      ? { id: submitter.id, name: submitter.name, email: submitter.email }
      : null,
    similar,
    canEdit: editable,
    canReview: reviewer && !e.deleted_at,
    createdAt: iso(e.created_at)!,
    verifiedAt: iso(e.verified_at),
  };
}
