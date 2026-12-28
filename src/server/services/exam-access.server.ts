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
