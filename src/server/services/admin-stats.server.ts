/**
 * What the admin console's charts and activity feed are drawn from: exam attempts, study time and
 * events as the database recorded them. Nothing is estimated, so a new site shows nothing.
 */
import { getChapter, getCourseById } from "../../lib/exam-data";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q } from "../db/client.server";

export type AdminRecords = Awaited<ReturnType<typeof adminRecords>>;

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

  const iso = (at: string) => new Date(at).toISOString();

  return {
    attempts: attempts.map(({ at, score, passed, ...a }) => ({
      ...a,
      courseName: getCourseById(a.courseId)?.name ?? a.courseId,
      chapterTitle: getChapter(a.courseId, a.chapterId)?.title ?? a.chapterId,
      score: score ?? 0,
      passed: !!passed,
      date: iso(at),
    })),
    reading,
    events: events.map((e) => ({ ...e, at: iso(e.at) })),
    joined: joined.map((j) => ({ ...j, at: iso(j.at) })),
  };
}
