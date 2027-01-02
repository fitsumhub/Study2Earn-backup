/** A certificate's XP bonus is paid once, and only for study the server itself recorded. */
import {
  calcStudyStreakAndDays,
  evaluateCertificate,
  type CertificateMetricsInput,
} from "../../lib/certificate-evaluation";
import { CERTIFICATE_TEMPLATES, type CertificateTemplate } from "../../lib/certificate-data";
import { getChapter, getCourseById } from "../../lib/exam-data";
import { ApiError } from "../../lib/platform/constants";
import { requireUser, type Ctx } from "../auth/ctx.server";
import { getDb, q, q1, tx } from "../db/client.server";
import { enforceRate } from "../security/ratelimit.server";
import { savedCustomCourses } from "./exam-access.server";
import { balanceOf, credit } from "./ledger.server";
import { publishedJson } from "./money-settings.server";
import { countedAttempts } from "./mock-exams.server";
import { readingDays } from "./reading.server";

async function serverMetrics(userId: string): Promise<CertificateMetricsInput> {
  const [rows, customCourses] = await Promise.all([
    countedAttempts(userId),
    savedCustomCourses({ publishedOnly: false }),
  ]);
  const attempts = rows.map((a) => ({
    id: a.id,
    courseId: a.course_id,
    chapterId: a.chapter_id,
    courseName: getCourseById(a.course_id, customCourses)?.name ?? a.course_id,
    chapterTitle: getChapter(a.course_id, a.chapter_id, customCourses)?.title ?? a.chapter_id,
    score: a.score,
    xp: a.xp_awarded,
    passed: a.passed,
    date: new Date(a.submitted_at).toISOString(),
  }));
  const passed = new Set(
    attempts.filter((a) => a.passed).map((a) => `${a.courseId}:${a.chapterId}`),
  );
  const completedByCourse: Record<string, number> = {};
  for (const key of passed) {
    const courseId = key.slice(0, key.indexOf(":"));
    completedByCourse[courseId] = (completedByCourse[courseId] ?? 0) + 1;
  }
  const days = await readingDays(userId);
  const seconds = await q1<{ n: number }>(
    `select coalesce(sum(seconds), 0)::int as n from reading_days where user_id = $1`,
    [userId],
  );
  const streak = calcStudyStreakAndDays([
    ...days.map((d) => d.day),
    ...attempts.map((a) => a.date),
  ]);
  const earned = await q1<{ n: number }>(
    `select coalesce(sum(amount) filter (where amount > 0 and reason <> 'withdrawal_refund'), 0)::int as n
       from xp_ledger where user_id = $1`,
    [userId],
  );
  return {
    totalStudySeconds: seconds?.n ?? 0,
    attempts,
    completedChapters: passed.size,
    completedByCourse,
    activeStudyDays: streak.activeDays,
    currentStreak: streak.currentStreak,
    lifetimeXp: earned?.n ?? 0,
    walletBalance: await balanceOf(await getDb(), userId),
  };
}

/** The numbers certificates are judged on, so the screen shows what a claim will be checked against. */
export async function myStudyMetrics(ctx: Ctx) {
  return serverMetrics(requireUser(ctx).id);
}

/** Certificates this account has already claimed. */
export async function myCertificates(ctx: Ctx) {
  const user = requireUser(ctx);
  const rows = await q<{ reference_id: string; created_at: Date | string }>(
    `select reference_id, created_at from xp_ledger where user_id = $1 and reason = 'certificate'`,
    [user.id],
  );
  return rows.map((r) => ({
    certificateId: r.reference_id,
    claimedAt: new Date(r.created_at).toISOString(),
  }));
}

export async function claimCertificate(
  ctx: Ctx,
  input: { certificateId: string },
): Promise<{ granted: boolean; xp: number; balance: number }> {
  const user = requireUser(ctx);
  enforceRate(`certificate:${user.id}`, 20, 600_000, "certificate claims");
  const enabled = await publishedJson<boolean>("certificates-on", true);
  const catalog = await publishedJson<(CertificateTemplate & { active?: boolean })[]>(
    "certificates",
    CERTIFICATE_TEMPLATES,
  );
  const template = enabled
    ? catalog.find((c) => c.id === input.certificateId && c.active !== false)
    : undefined;
  if (!template) throw new ApiError(404, "not_found", "That certificate is not available.");
  const result = evaluateCertificate(template, await serverMetrics(user.id), false);
  if (!result.unlocked) {
    const missing = result.criteria.filter((c) => !c.met).map((c) => c.label);
    throw new ApiError(
      409,
      "not_eligible",
      `Not yet: ${missing.join("; ")}. Only study recorded on the server counts.`,
    );
  }
  const xp = Math.min(1000, Math.max(0, Math.round(template.rewardXp || 150)));
  const { granted, balance } = await tx(async (db) => ({
    granted: !!(await credit(db, user.id, xp, "certificate", template.id, template.title)),
    balance: await balanceOf(db, user.id),
  }));
  return { granted, xp: granted ? xp : 0, balance };
}
