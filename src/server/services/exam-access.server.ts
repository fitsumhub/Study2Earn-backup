/**
 * The publish gate for mock exams, on the server. Every start and every info request goes through
 * here. Drafts are refused only when ENFORCE_MOCK_EXAM_PUBLISHED is "true" (on for local and
 * staging; off in production until the admin turns it on). While it is off a draft can be practised
 * but never pays XP, which is decided when the attempt starts (see mock-exams.server.ts).
 *
 * The publish list is read on every start, never from a cache, so an unpublish applies at once.
 */
import { ApiError } from "../../lib/platform/constants";
import {
  accessPayloadFrom,
  examAccess,
  examKey,
  examStart,
  publishStateFromRow,
  type ExamAccess,
  type ExamAccessPayload,
  type PublishState,
} from "../../lib/exam-access";
import { buildCustomCourses, registerCustomCourses } from "../../lib/custom-courses";
import type { ExamCourse, MCQuestion } from "../../lib/exam-data";
import {
  getQuestionQualityIssues,
  isTemplateQuestion,
  validateExamSettings,
  type QualityQuestionInput,
} from "../../lib/exam-quality";
import { MODEL_COURSE_ID } from "../../lib/model-exams";
import { q, q1 } from "../db/client.server";
import { cached } from "./cache.server";

/**
 * True when drafts are refused on start and submit. Fail-closed by default so unpublished exams
 * stay locked in production unless ENFORCE_MOCK_EXAM_PUBLISHED is explicitly set to "false".
 * Read at call time so tests can switch it.
 */
export function draftsBlocked(): boolean {
  return process.env.ENFORCE_MOCK_EXAM_PUBLISHED !== "false";
}

/** The current publish state. Any failure to read it is "unavailable", and is logged. */
export async function examPublishState(): Promise<PublishState> {
  try {
    const row = await q1<{ value: { json?: unknown } | null }>(
      `select value from published_state where key = 'admin.exams'`,
    );
    const state = publishStateFromRow(row ? (row.value ?? {}) : null);
    if (state.status === "unavailable") {
      console.error(
        `[exams] publish list is ${state.reason}: no mock exam can start or pay until it loads.`,
      );
    }
    return state;
  } catch (err) {
    console.error("[exams] publish list failed to load: no mock exam can start or pay.", err);
    return { status: "unavailable", reason: "load_failed" };
  }
}

/** The access of one chapter right now: live, draft, or unavailable. */
export async function chapterAccess(courseId: string, chapterId: string): Promise<ExamAccess> {
  return examAccess(await examPublishState(), examKey(courseId, chapterId));
}

/**
 * Refuses a start that the publish state does not allow, and returns the chapter's access. An
 * unknown publish state is always refused. A draft is refused only while drafts are blocked.
 */
export async function assertStartable(courseId: string, chapterId: string): Promise<ExamAccess> {
  const access = await chapterAccess(courseId, chapterId);
  const start = examStart(access, draftsBlocked());
  if (start === "unavailable")
    throw new ApiError(
      503,
      "temporarily_unavailable",
      "Exams are temporarily unavailable. Please try again in a few minutes.",
    );
  if (start === "blocked")
    throw new ApiError(404, "unpublished_exam", "This mock exam is not published yet.");
  return access;
}

/** What an admin published for one live chapter. A field is absent when the built-in value applies. */
export type LiveExamEdit = {
  /** The hand-written questions as edited in the admin console. Broken questions are left out. */
  questions?: MCQuestion[];
  questionsPerExam?: number;
  durationMinutes?: number;
  /** Changes with every publish, so a pool built from older questions is never reused. */
  version: string;
};

/** The admin's own questions, or undefined while the exam still holds the placeholder bank. */
function editedQuestions(bank: unknown): MCQuestion[] | undefined {
  if (!Array.isArray(bank) || bank.length === 0) return undefined;
  const list = bank.filter(
    (q): q is QualityQuestionInput => Boolean(q) && typeof q === "object" && !Array.isArray(q),
  );
  if (list.length === 0 || list.every((q) => isTemplateQuestion(q))) return undefined;
  const seen = new Set<string>();
  const out: MCQuestion[] = [];
  for (const q of list) {
    if (typeof q.id !== "string" || !q.id || seen.has(q.id)) continue;
    if (getQuestionQualityIssues(q).some((issue) => issue.severity === "blocking")) continue;
    seen.add(q.id);
    out.push({
      id: q.id,
      question: q.question,
      options: [...q.options],
      correctIndex: q.correctIndex,
      explanation: q.explanation ?? "",
    });
  }
  return out.length > 0 ? out : undefined;
}

let liveEdits: {
  version: string;
  byKey: Map<string, LiveExamEdit>;
  customAll: ExamCourse[];
  customPublished: ExamCourse[];
} | null = null;

async function ensureExamStateCache() {
  let head: { version: string } | null;
  try {
    head = await q1<{ version: string }>(
      `select revision::text || ':' || updated_at::text as version
         from published_state where key = 'admin.exams'`,
    );
  } catch (err) {
    console.error("[exams] failed to read published_state revision:", err);
    liveEdits = null;
    registerCustomCourses([]);
    return null;
  }
  if (!head) {
    liveEdits = null;
    registerCustomCourses([]);
    return null;
  }
  if (liveEdits?.version !== head.version) {
    let row: { value: { json?: unknown } | null } | null;
    try {
      row = await q1<{ value: { json?: unknown } | null }>(
        `select value from published_state where key = 'admin.exams'`,
      );
    } catch (err) {
      console.error("[exams] failed to read published_state payload:", err);
      liveEdits = null;
      registerCustomCourses([]);
      return null;
    }
    const byKey = new Map<string, LiveExamEdit>();
    let list: unknown = null;
    try {
      list = JSON.parse(String(row?.value?.json ?? "null"));
    } catch {
      list = null; // An unreadable list is reported by examPublishState, which refuses the start.
    }
    const items = Array.isArray(list) ? list : [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const e = item as Record<string, unknown>;
      if (typeof e.courseId !== "string" || typeof e.chapterId !== "string") continue;
      if (e.published !== true || e.archived === true) continue;
      const rules = validateExamSettings({
        questions: e.questions,
        duration: e.duration,
        passScore: e.passScore ?? 60,
      });
      byKey.set(examKey(e.courseId, e.chapterId), {
        questions: editedQuestions(e.questionBank),
        questionsPerExam: rules.errors.questions ? undefined : Number(e.questions),
        durationMinutes: rules.errors.duration ? undefined : Number(e.duration),
        version: head.version,
      });
    }
    const customAll = buildCustomCourses(items as never[], {
      publishedOnly: false,
      includeArchived: true,
    });
    const customPublished = buildCustomCourses(items as never[], {
      publishedOnly: true,
      includeArchived: false,
    });
    liveEdits = { version: head.version, byKey, customAll, customPublished };
    // Register ONLY published custom courses globally so SSR <head> never leaks draft chapters.
    registerCustomCourses(customPublished);
  }
  return liveEdits;
}

/**
 * Custom courses derived from saved `admin.exams` in Postgres, refreshed automatically on each
 * revision change. Used by examInfo, startAttempt, adminCuratedChapterQuestions, history, stats,
 * and certificates.
 */
export async function savedCustomCourses(opts?: {
  publishedOnly?: boolean;
}): Promise<ExamCourse[]> {
  const state = await ensureExamStateCache();
  if (!state) return [];
  return opts?.publishedOnly ? state.customPublished : state.customAll;
}

/**
 * What the admin published for a live chapter, or null when it has no live entry. The publish row is
 * parsed once per revision; a cheap version check on every call means a new save applies at once.
 */
export async function liveExamEdit(
  courseId: string,
  chapterId: string,
): Promise<LiveExamEdit | null> {
  const state = await ensureExamStateCache();
  if (!state) return null;
  return state.byKey.get(examKey(courseId, chapterId)) ?? null;
}

/** What the browser needs to show each chapter as live, practice or unavailable. No answers. */
export async function examAccessStatus(): Promise<ExamAccessPayload> {
  return accessPayloadFrom(await examPublishState(), draftsBlocked());
}

/** Fewest different students who must have graded an exam before its pass rate is shown. */
export const MIN_RATED_STUDENTS = 20;

export type PassStat = { students: number; passRate: number | null };
export type PassStats = {
  minStudents: number;
  courses: Record<string, PassStat>;
  chapters: Record<string, PassStat>;
};

/**
 * Pass rates from real attempts. Each student counts once per chapter, by their first graded
 * attempt. Graded means submitted and scored by a signed-in student, and not withheld for an
 * integrity rule, not abandoned, and not a draft practice run. A rate is null until at least
 * MIN_RATED_STUDENTS different students have graded that chapter (or course). Aggregates only.
 */
export async function examPassStats(): Promise<PassStats> {
  return cached("exam-pass-stats", 5 * 60_000, async () => {
    const firstAttempts = `
      with first_attempts as (
        select distinct on (user_id, course_id, chapter_id) user_id, course_id, chapter_id, passed
          from mock_exam_attempts
         where user_id is not null and submitted_at is not null and score is not null
           and course_id <> $1 and xp_eligible is not false
           and coalesce(xp_reason, '') not in ('too_fast', 'tab_switches', 'abandoned', 'draft')
         order by user_id, course_id, chapter_id, submitted_at
      )`;
    const chapterRows = await q<{
      course_id: string;
      chapter_id: string;
      students: number;
      passed: number;
    }>(
      `${firstAttempts}
       select course_id, chapter_id, count(*)::int as students,
              count(*) filter (where passed)::int as passed
         from first_attempts group by course_id, chapter_id`,
      [MODEL_COURSE_ID],
    );
    const courseRows = await q<{
      course_id: string;
      students: number;
      graded: number;
      passed: number;
    }>(
      `${firstAttempts}
       select course_id, count(distinct user_id)::int as students, count(*)::int as graded,
              count(*) filter (where passed)::int as passed
         from first_attempts group by course_id`,
      [MODEL_COURSE_ID],
    );
    const rate = (students: number, passed: number, graded: number): number | null =>
      students >= MIN_RATED_STUDENTS && graded > 0 ? Math.round((passed / graded) * 100) : null;
    const chapters: Record<string, PassStat> = {};
    for (const r of chapterRows) {
      chapters[examKey(r.course_id, r.chapter_id)] = {
        students: r.students,
        passRate: rate(r.students, r.passed, r.students),
      };
    }
    const courses: Record<string, PassStat> = {};
    for (const r of courseRows) {
      courses[r.course_id] = {
        students: r.students,
        passRate: rate(r.students, r.passed, r.graded),
      };
    }
    return { minStudents: MIN_RATED_STUDENTS, courses, chapters };
  });
}
