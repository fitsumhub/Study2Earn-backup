/**
 * What the admin console's charts and activity feed are drawn from: exam attempts, study time and
 * events as the database recorded them. Nothing is estimated, so a new site shows nothing.
 */
import { examPassXp } from "../../lib/business-rules";
import { getChapter, getCourseById, type ExamCourse } from "../../lib/exam-data";
import { getModelCategory, MODEL_COURSE_ID, parseModelPaperId } from "../../lib/model-exams";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q } from "../db/client.server";
import { savedCustomCourses } from "./exam-access.server";

/** The names shown for an attempt. A model exam has no course, so it is named after its category. */
function examNames(
  courseId: string,
  chapterId: string,
  customCourses: readonly ExamCourse[],
): { course: string; chapter: string } {
  if (courseId === MODEL_COURSE_ID) {
    const paper = parseModelPaperId(chapterId);
    const category = paper ? getModelCategory(paper.categoryId) : undefined;
    return {
      course: "Model exams",
      chapter: paper
        ? [category?.name, paper.year, `Model ${paper.index}`].filter(Boolean).join(" · ")
        : chapterId,
    };
  }
  return {
    course: getCourseById(courseId, customCourses)?.name ?? courseId,
    chapter: getChapter(courseId, chapterId, customCourses)?.title ?? chapterId,
  };
}

export type AdminRecords = Awaited<ReturnType<typeof adminRecords>>;
export type WithheldExam = Awaited<ReturnType<typeof withheldExams>>[number];

/** Exam passes the server paid no XP for because an exam rule was broken, newest first. */
export async function withheldExams(ctx: Ctx) {
  requirePerm(ctx, "users.manage");
  const rows = await q<{
    id: string;
    student: string;
    courseId: string;
    chapterId: string;
    score: number;
    reason: "too_fast" | "tab_switches";
    at: Date | string;
    paidBefore: boolean;
  }>(
    `select a.id, coalesce(nullif(u.name, ''), u.email) as student, a.course_id as "courseId",
            a.chapter_id as "chapterId", a.score, a.xp_reason as reason, a.submitted_at as at,
            exists(select 1 from xp_ledger l where l.user_id = a.user_id and l.reason = 'exam_pass'
                     and l.reference_id = a.course_id || ':' || a.chapter_id
                     and l.created_at < a.submitted_at) as "paidBefore"
       from mock_exam_attempts a join users u on u.id = a.user_id
      where a.xp_reason in ('too_fast', 'tab_switches')
      order by a.submitted_at desc limit 200`,
  );
  const customCourses = await savedCustomCourses({ publishedOnly: false });
  return rows.map(({ paidBefore, courseId, chapterId, ...row }) => ({
    ...row,
    at: new Date(row.at).toISOString(),
    exam: Object.values(examNames(courseId, chapterId, customCourses)).join(" · "),
    // Nothing was at stake if the chapter had already paid.
    xpWithheld: paidBefore ? 0 : examPassXp(row.score),
  }));
}

export async function adminRecords(ctx: Ctx) {
  requirePerm(ctx, "users.manage");

  const attempts = await q<{
    id: string;
    courseId: string;
    chapterId: string;
    score: number | null;
    passed: boolean | null;
    xp: number;
    at: string;
  }>(
    `select id, course_id as "courseId", chapter_id as "chapterId", score, passed,
            coalesce(xp_awarded, 0)::int as xp, submitted_at as at
       from mock_exam_attempts
      where submitted_at > now() - interval '400 days' and score is not null
      order by submitted_at desc limit 5000`,
  );

  const days = await q<{ userId: string; day: string; seconds: number }>(
    `select user_id as "userId", to_char(day, 'YYYY-MM-DD') as day, seconds
       from reading_days
      where day > current_date - 400 and seconds > 0
      order by day desc limit 50000`,
  );
  const reading: Record<
    string,
    {
      totalSeconds: number;
      rewardClaimed: boolean;
      activeDays: string[];
      dailySeconds: Record<string, number>;
    }
  > = {};
  for (const d of days) {
    const r = (reading[d.userId] ??= {
      totalSeconds: 0,
      rewardClaimed: false,
      activeDays: [],
      dailySeconds: {},
    });
    r.totalSeconds += d.seconds;
    r.activeDays.push(d.day);
    r.dailySeconds[d.day] = d.seconds;
  }

  const events = await q<{
    id: string;
    action: string;
    summary: string | null;
    actor: string | null;
    at: string;
  }>(
    `select id::text as id, action, summary, actor_label as actor, created_at as at
       from audit_logs order by id desc limit 30`,
  );
  const joined = await q<{ id: string; name: string; university: string | null; at: string }>(
    `select id, name, university, created_at as at
       from users where role = 'student' order by created_at desc limit 10`,
  );

  const customCourses = await savedCustomCourses({ publishedOnly: false });
  const iso = (at: string) => new Date(at).toISOString();

  return {
    attempts: attempts.map(({ at, score, passed, ...a }) => ({
      ...a,
      courseName: examNames(a.courseId, a.chapterId, customCourses).course,
      chapterTitle: examNames(a.courseId, a.chapterId, customCourses).chapter,
      score: score ?? 0,
      passed: !!passed,
      date: iso(at),
    })),
    reading,
    events: events.map((e) => ({ ...e, at: iso(e.at) })),
    joined: joined.map((j) => ({ ...j, at: iso(j.at) })),
  };
}
