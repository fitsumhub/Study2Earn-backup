/**
 * Server-backed Moderation, Anti-Cheating & Proctoring Control Center.
 * All rules, review decisions, strikes, suspensions, syndicate fraud scans, and audit logs live
 * exclusively in Supabase Postgres (zero localStorage).
 */
import { examPassXp } from "../../lib/business-rules";
import { csvRow } from "../../lib/csv";
import { getChapter, getCourseById } from "../../lib/exam-data";
import {
  DEFAULT_RULES,
  INTEGRITY_RULE_META,
  isLockedDown,
  type IntegrityRuleId,
  type IntegrityRules,
} from "../../lib/integrity-store";
import { addisDate } from "../../lib/leaderboard-period";
import { getModelCategory, MODEL_COURSE_ID, parseModelPaperId } from "../../lib/model-exams";
import type {
  AttemptReviewStatus,
  ModerationActionKind,
  ModerationAttemptsPage,
  ModerationAuditItem,
  ModerationOffender,
  ModerationOverview,
  ModerationRangeDays,
  ModerationStrikeRecord,
  ModerationStudentLookup,
  ModerationTopExam,
  ModerationTrendPoint,
  SyndicateAlert,
} from "../../lib/moderation-types";
import { normalizeLeaderboardConfig } from "../../lib/leaderboard-config";
import { ApiError } from "../../lib/platform/constants";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q, q1, tx } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { audit, listAudit } from "./audit.server";
import { invalidateCache } from "./cache.server";
import {
  assertCanSpend,
  balanceOf,
  credit,
  lockUser,
  withdrawableBalanceOf,
} from "./ledger.server";
import { integrityRules, publishedJson } from "./money-settings.server";
import { notifyUser } from "./notifications.server";
import { getSetting, setSetting } from "./settings.server";

const DAY_MS = 86_400_000;
const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const LOCKDOWN_RULES: Partial<
  Record<IntegrityRuleId, { enabled: boolean; threshold: number; penalty: number }>
> = {
  tabSwitchProctor: { enabled: true, threshold: 1, penalty: 100 },
  copyPasteBlock: { enabled: true, threshold: 1, penalty: 50 },
  examRush: { enabled: true, threshold: 120, penalty: 0 },
  devtoolsBlock: { enabled: true, threshold: 1, penalty: 200 },
};

const RULE_IDS = INTEGRITY_RULE_META.map((m) => m.id);

function shortDayLabel(isoDay: string): string {
  const m = Number(isoDay.slice(5, 7));
  const d = Number(isoDay.slice(8, 10));
  return `${SHORT_MONTHS[m - 1] ?? ""} ${d}`;
}

function examLabel(courseId: string, chapterId: string): string {
  if (courseId === MODEL_COURSE_ID) {
    const paper = parseModelPaperId(chapterId);
    const category = paper ? getModelCategory(paper.categoryId) : undefined;
    return [
      "Model exams",
      paper
        ? [category?.name, paper.year, `Model ${paper.index}`].filter(Boolean).join(" · ")
        : chapterId,
    ].join(" · ");
  }
  const course = getCourseById(courseId)?.name ?? courseId;
  const chapter = getChapter(courseId, chapterId)?.title ?? chapterId;
  return `${course} · ${chapter}`;
}

function mergeRules(raw: unknown): IntegrityRules {
  const src = raw && typeof raw === "object" ? (raw as Partial<IntegrityRules>) : {};
  const out: IntegrityRules = { ...DEFAULT_RULES };
  for (const id of RULE_IDS) {
    const item = src[id];
    const def = DEFAULT_RULES[id];
    if (item && typeof item === "object") {
      out[id] = {
        enabled: item.enabled !== false,
        threshold: Number.isFinite(Number(item.threshold))
          ? Math.max(0, Math.round(Number(item.threshold)))
          : def.threshold,
        penalty: Number.isFinite(Number(item.penalty))
          ? Math.max(0, Math.round(Number(item.penalty)))
          : def.penalty,
      };
    } else {
      out[id] = { ...def };
    }
  }
  return out;
}

async function readServerRules(): Promise<IntegrityRules> {
  const raw = await publishedJson<unknown>("integrity-rules", {});
  return mergeRules(raw);
}

async function writeServerRules(actorId: string, next: IntegrityRules): Promise<void> {
  const jsonStr = JSON.stringify(next);
  await tx(async (db) => {
    await db.query(
      `insert into published_state (key, value, revision, updated_by, updated_at)
       values ('integrity-rules', jsonb_build_object('json', $1::text), 1, $2, now())
       on conflict (key) do update
         set value = jsonb_build_object('json', $1::text),
             revision = published_state.revision + 1,
             updated_by = excluded.updated_by,
             updated_at = now()`,
      [jsonStr, actorId],
    );
  });
  invalidateCache("published:json:integrity-rules");
  invalidateCache("published:all");
}

function addisDayBounds(rangeDays: number, now: Date) {
  const todayStr = addisDate(now);
  const [y, m, d] = todayStr.split("-").map(Number);
  const todayStart = new Date(Date.UTC(y, m - 1, d) - ADDIS_OFFSET_MS);
  const end = new Date(todayStart.getTime() + DAY_MS);
  const start = new Date(end.getTime() - rangeDays * DAY_MS);
  const days: string[] = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    days.push(addisDate(new Date(todayStart.getTime() - i * DAY_MS)));
  }
  return { start, end, days };
}

export async function moderationOverview(
  ctx: Ctx,
  input: { rangeDays?: ModerationRangeDays } = {},
): Promise<ModerationOverview> {
  requirePerm(ctx, "report.manage");
  const rangeDays: ModerationRangeDays = input.rangeDays ?? 30;
  const now = new Date();
  const bounds = addisDayBounds(rangeDays, now);

  const [
    rules,
    effective,
    openWithheldRow,
    reportRow,
    commentRow,
    strikeRow,
    suspendedRow,
    bankSynRow,
    usdtSynRow,
    attemptRows,
  ] = await Promise.all([
    readServerRules(),
    integrityRules(),
    q1<{ n: number }>(
      `select count(*)::int as n
           from mock_exam_attempts a
           left join moderation_attempt_reviews r on r.attempt_id = a.id
          where a.xp_reason in ('too_fast', 'tab_switches')
            and r.attempt_id is null`,
    ),
    q1<{ n: number }>(`select count(*)::int as n from reports where status = 'open'`),
    q1<{ n: number }>(
      `select count(*)::int as n from comments where status in ('pending', 'spam')`,
    ),
    q1<{ n: number }>(
      `select count(*)::int as n from moderation_strikes where resolved_at is null`,
    ),
    q1<{ n: number }>(`select count(*)::int as n from users where status = 'suspended'`),
    q1<{ n: number }>(
      `select count(*)::int as n from (
           select regexp_replace(btrim(account_number), '\\s+', '', 'g') as dest
             from withdrawals
            where method = 'bank' and account_number is not null and btrim(account_number) <> ''
            group by dest
           having count(distinct user_id) >= 2
         ) t`,
    ),
    q1<{ n: number }>(
      `select count(*)::int as n from (
           select btrim(binance_uid) as dest
             from withdrawals
            where method = 'usdt' and binance_uid is not null and btrim(binance_uid) <> ''
            group by dest
           having count(distinct user_id) >= 2
         ) t`,
    ),
    q<{
      day: string;
      course_id: string;
      chapter_id: string;
      score: number;
      reason: "too_fast" | "tab_switches";
      paid_before: boolean;
    }>(
      `select to_char(((a.submitted_at + interval '3 hours') at time zone 'UTC')::date, 'YYYY-MM-DD') as day,
                a.course_id, a.chapter_id, coalesce(a.score, 0)::int as score,
                a.xp_reason as reason,
                exists(
                  select 1 from xp_ledger l
                   where l.user_id = a.user_id and l.reason = 'exam_pass'
                     and l.reference_id = a.course_id || ':' || a.chapter_id
                     and l.created_at < a.submitted_at
                ) as paid_before
           from mock_exam_attempts a
          where a.xp_reason in ('too_fast', 'tab_switches')
            and a.submitted_at >= $1
            and a.submitted_at < $2`,
      [bounds.start.toISOString(), bounds.end.toISOString()],
    ),
  ]);

  const byDay = new Map<string, { tooFast: number; tabSwitches: number; xpWithheld: number }>();
  const byExam = new Map<string, ModerationTopExam>();
  let tooFastInRange = 0;
  let tabSwitchesInRange = 0;
  let xpWithheldInRange = 0;

  for (const row of attemptRows) {
    const withheld = row.paid_before ? 0 : examPassXp(Number(row.score));
    xpWithheldInRange += withheld;
    if (row.reason === "too_fast") tooFastInRange++;
    else tabSwitchesInRange++;

    const d = byDay.get(row.day) ?? { tooFast: 0, tabSwitches: 0, xpWithheld: 0 };
    if (row.reason === "too_fast") d.tooFast++;
    else d.tabSwitches++;
    d.xpWithheld += withheld;
    byDay.set(row.day, d);

    const exKey = `${row.course_id}:${row.chapter_id}`;
    const ex = byExam.get(exKey) ?? {
      courseId: row.course_id,
      chapterId: row.chapter_id,
      exam: examLabel(row.course_id, row.chapter_id),
      attempts: 0,
      tooFast: 0,
      tabSwitches: 0,
      xpWithheld: 0,
    };
    ex.attempts++;
    if (row.reason === "too_fast") ex.tooFast++;
    else ex.tabSwitches++;
    ex.xpWithheld += withheld;
    byExam.set(exKey, ex);
  }

  const dailyTrends: ModerationTrendPoint[] = bounds.days.map((day) => {
    const d = byDay.get(day);
    return {
      day,
      label: shortDayLabel(day),
      tooFast: d?.tooFast ?? 0,
      tabSwitches: d?.tabSwitches ?? 0,
      xpWithheld: d?.xpWithheld ?? 0,
    };
  });

  const topExams = [...byExam.values()]
    .sort((a, b) => b.attempts - a.attempts || b.xpWithheld - a.xpWithheld)
    .slice(0, 10);

  return {
    rangeDays,
    updatedAt: now.toISOString(),
    kpis: {
      openWithheld: Number(openWithheldRow?.n ?? 0),
      totalWithheldInRange: attemptRows.length,
      tooFastInRange,
      tabSwitchesInRange,
      xpWithheldInRange,
      openReports: Number(reportRow?.n ?? 0),
      pendingComments: Number(commentRow?.n ?? 0),
      syndicateAlerts: Number(bankSynRow?.n ?? 0) + Number(usdtSynRow?.n ?? 0),
      activeStrikes: Number(strikeRow?.n ?? 0),
      suspendedUsers: Number(suspendedRow?.n ?? 0),
      lockdownActive: isLockedDown(rules),
      enforcedRulesCount: INTEGRITY_RULE_META.filter((m) => m.live && rules[m.id]?.enabled).length,
    },
    dailyTrends,
    topExams,
    rules,
    effectiveRules: {
      minExamSeconds: effective.minExamSeconds,
      maxTabSwitches: Number.isFinite(effective.maxTabSwitches) ? effective.maxTabSwitches : null,
      dailyReadingXpCap: Number.isFinite(effective.dailyReadingXpCap)
        ? effective.dailyReadingXpCap
        : null,
      examCooldownSeconds: effective.examCooldownSeconds,
      minWithdrawalReadingHours: effective.minWithdrawalReadingHours,
      bankSyndicateMaxAccounts: Number.isFinite(effective.bankSyndicateMaxAccounts)
        ? effective.bankSyndicateMaxAccounts
        : null,
      withdrawalCooldownHours: effective.withdrawalCooldownHours,
      dailyPayoutCapEtb: Number.isFinite(effective.dailyPayoutCapEtb)
        ? effective.dailyPayoutCapEtb
        : null,
      referralFarmMaxPerDay: Number.isFinite(effective.referralFarmMaxPerDay)
        ? effective.referralFarmMaxPerDay
        : null,
      aiRateLimitPerMinute: Number.isFinite(effective.aiRateLimitPerMinute)
        ? effective.aiRateLimitPerMinute
        : null,
      commentSpamMaxLinks: effective.commentSpam.maxLinks,
      commentSpamCooldownSeconds: effective.commentSpam.minSeconds,
      reportAutoHideThreshold: Number.isFinite(effective.reportAutoHideThreshold)
        ? effective.reportAutoHideThreshold
        : null,
      newAccountCommentDelayMinutes: effective.newAccountCommentDelayMinutes,
      copyPasteBlock: effective.copyPasteBlock.enabled,
      devtoolsBlock: effective.devtoolsBlock.enabled,
      fullscreenGuard: effective.fullscreenGuard.enabled,
      watermarkShield: effective.watermarkShield.enabled,
    },
  };
}

export async function saveServerIntegrityRules(
  ctx: Ctx,
  input: {
    rules: Partial<
      Record<IntegrityRuleId, { enabled?: boolean; threshold?: number; penalty?: number }>
    >;
  },
): Promise<IntegrityRules> {
  const actor = requirePerm(ctx, "settings.manage");
  const current = await readServerRules();
  const next = { ...current };
  for (const id of RULE_IDS) {
    const patch = input.rules[id];
    if (!patch) continue;
    next[id] = {
      enabled: typeof patch.enabled === "boolean" ? patch.enabled : current[id].enabled,
      threshold:
        patch.threshold !== undefined && Number.isFinite(patch.threshold)
          ? Math.max(0, Math.round(patch.threshold))
          : current[id].threshold,
      penalty:
        patch.penalty !== undefined && Number.isFinite(patch.penalty)
          ? Math.max(0, Math.round(patch.penalty))
          : current[id].penalty,
    };
  }
  await writeServerRules(actor.id, next);
  await audit(
    ctx,
    "moderation.rules.update",
    { type: "setting", id: "integrity-rules" },
    `Updated server anti-cheat rules (examRush=${next.examRush.threshold}s, tabSwitches=${next.tabSwitchProctor.threshold}, dailyCap=${next.dailyCap.threshold} XP)`,
    {
      examRush: next.examRush,
      tabSwitchProctor: next.tabSwitchProctor,
      dailyCap: next.dailyCap,
    },
  );
  return next;
}

export async function toggleServerLockdown(
  ctx: Ctx,
  input: { engage: boolean },
): Promise<{ lockdownActive: boolean; rules: IntegrityRules }> {
  const actor = requirePerm(ctx, "settings.manage");
  const current = await readServerRules();

  let next: IntegrityRules;
  if (input.engage) {
    if (!isLockedDown(current)) {
      await setSetting("integrity.pre_lockdown", { rulesJson: JSON.stringify(current) }, actor.id);
    }
    next = { ...current };
    for (const [id, patch] of Object.entries(LOCKDOWN_RULES)) {
      next[id as IntegrityRuleId] = { ...patch! };
    }
  } else {
    const saved = await getSetting("integrity.pre_lockdown");
    let restored = DEFAULT_RULES;
    if (saved.rulesJson) {
      try {
        restored = mergeRules(JSON.parse(saved.rulesJson));
      } catch {
        restored = DEFAULT_RULES;
      }
    }
    next = restored;
    await setSetting("integrity.pre_lockdown", { rulesJson: "" }, actor.id);
  }

  await writeServerRules(actor.id, next);
  await audit(
    ctx,
    input.engage ? "moderation.lockdown.engage" : "moderation.lockdown.lift",
    { type: "setting", id: "integrity-rules" },
    input.engage
      ? "Engaged emergency exam lockdown (1 tab switch, 120s min exam)"
      : "Lifted emergency exam lockdown and restored prior thresholds",
  );
  return { lockdownActive: isLockedDown(next), rules: next };
}

export async function listModerationAttempts(
  ctx: Ctx,
  input: {
    reason?: "all" | "too_fast" | "tab_switches";
    reviewStatus?: "all" | AttemptReviewStatus;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<ModerationAttemptsPage> {
  requirePerm(ctx, "users.manage");
  const where: string[] = [`a.xp_reason in ('too_fast', 'tab_switches')`];
  const params: unknown[] = [];

  if (input.reason && input.reason !== "all") {
    params.push(input.reason);
    where.push(`a.xp_reason = $${params.length}`);
  }
  if (input.reviewStatus === "auto") {
    where.push(`r.attempt_id is null`);
  } else if (input.reviewStatus === "reviewed" || input.reviewStatus === "dismissed") {
    params.push(input.reviewStatus);
    where.push(`r.status = $${params.length}`);
  }
  if (input.search?.trim()) {
    params.push(`%${input.search.trim().toLowerCase()}%`);
    where.push(
      `(lower(u.name) like $${params.length} or lower(u.email) like $${params.length} or lower(a.course_id) like $${params.length} or lower(a.chapter_id) like $${params.length})`,
    );
  }

  const wSql = `where ${where.join(" and ")}`;
  const countRow = await q1<{ n: number }>(
    `select count(*)::int as n
       from mock_exam_attempts a
       join users u on u.id = a.user_id
       left join moderation_attempt_reviews r on r.attempt_id = a.id
      ${wSql}`,
    params,
  );
  const total = Number(countRow?.n ?? 0);
  const pageSize = Math.max(5, Math.min(100, input.pageSize ?? 25));
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(pageCount, input.page ?? 1));
  const offset = (page - 1) * pageSize;

  const rows = await q<{
    id: string;
    user_id: string;
    student_name: string;
    student_email: string;
    student_status: string;
    university: string | null;
    course_id: string;
    chapter_id: string;
    score: number;
    reason: "too_fast" | "tab_switches";
    submitted_at: Date | string;
    paid_before: boolean;
    review_status: AttemptReviewStatus | null;
    review_note: string | null;
    reviewed_at: Date | string | null;
    strike_count: number;
  }>(
    `select a.id, a.user_id, u.name as student_name, u.email as student_email,
            u.status as student_status, u.university,
            a.course_id, a.chapter_id, coalesce(a.score, 0)::int as score,
            a.xp_reason as reason, a.submitted_at,
            exists(
              select 1 from xp_ledger l
               where l.user_id = a.user_id and l.reason = 'exam_pass'
                 and l.reference_id = a.course_id || ':' || a.chapter_id
                 and l.created_at < a.submitted_at
            ) as paid_before,
            r.status as review_status, r.note as review_note, r.reviewed_at,
            (select count(*)::int from moderation_strikes s where s.user_id = a.user_id and s.resolved_at is null) as strike_count
       from mock_exam_attempts a
       join users u on u.id = a.user_id
       left join moderation_attempt_reviews r on r.attempt_id = a.id
      ${wSql}
      order by (r.attempt_id is null) desc, a.submitted_at desc
      limit ${pageSize} offset ${offset}`,
    params,
  );

  return {
    total,
    page,
    pageSize,
    pageCount,
    items: rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      studentName: row.student_name,
      studentEmail: row.student_email,
      studentStatus: row.student_status,
      university: (row.university ?? "").trim(),
      courseId: row.course_id,
      chapterId: row.chapter_id,
      exam: examLabel(row.course_id, row.chapter_id),
      score: Number(row.score),
      reason: row.reason,
      xpWithheld: row.paid_before ? 0 : examPassXp(Number(row.score)),
      submittedAt: new Date(row.submitted_at).toISOString(),
      reviewStatus: row.review_status ?? "auto",
      reviewNote: row.review_note ?? "",
      reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
      strikeCount: Number(row.strike_count ?? 0),
    })),
  };
}

export async function reviewModerationAttempts(
  ctx: Ctx,
  input: { attemptIds: string[]; status: "reviewed" | "dismissed"; note?: string },
): Promise<{ updated: number }> {
  const actor = requirePerm(ctx, "users.manage");
  const ids = [...new Set(input.attemptIds)];
  const note = plainText(input.note ?? "", 300).trim();

  let updated = 0;
  await tx(async (db) => {
    for (const attemptId of ids) {
      const res = await db.query<{ attempt_id: string }>(
        `insert into moderation_attempt_reviews (attempt_id, status, note, reviewed_by, reviewed_at)
         select id, $2, $3, $4, now() from mock_exam_attempts where id = $1
         on conflict (attempt_id) do update
           set status = excluded.status,
               note = excluded.note,
               reviewed_by = excluded.reviewed_by,
               reviewed_at = now()
         returning attempt_id`,
        [attemptId, input.status, note, actor.id],
      );
      if (res.rows.length > 0) updated++;
    }
    await audit(
      ctx,
      `moderation.attempt.${input.status}`,
      { type: "mock_exam_attempt", id: ids[0] ?? null },
      `Marked ${updated} withheld exam attempt(s) as ${input.status}${note ? `: ${note}` : ""}`,
      { status: input.status, count: updated, attemptIds: ids.slice(0, 50) },
      db,
    );
  });

  return { updated };
}

export async function listModerationOffenders(
  ctx: Ctx,
  input: { search?: string; minIncidents?: number } = {},
): Promise<ModerationOffender[]> {
  requirePerm(ctx, "users.manage");
  const minInc = Math.max(1, input.minIncidents ?? 1);
  const params: unknown[] = [];
  let searchSql = "";
  if (input.search?.trim()) {
    params.push(`%${input.search.trim().toLowerCase()}%`);
    searchSql = `and (lower(u.name) like $${params.length} or lower(u.email) like $${params.length} or lower(coalesce(u.university, '')) like $${params.length})`;
  }

  const rows = await q<{
    user_id: string;
    name: string;
    email: string;
    university: string | null;
    status: string;
    is_test: boolean;
    total_violations: number;
    too_fast_count: number;
    tab_switch_count: number;
    last_violation_at: Date | string | null;
    active_strikes: number;
    warning_count: number;
    xp_withheld_sum: number;
  }>(
    `select u.id as user_id, u.name, u.email, u.university, u.status,
            coalesce(u.is_test, false) as is_test,
            count(a.id)::int as total_violations,
            count(a.id) filter (where a.xp_reason = 'too_fast')::int as too_fast_count,
            count(a.id) filter (where a.xp_reason = 'tab_switches')::int as tab_switch_count,
            max(a.submitted_at) as last_violation_at,
            (select count(*)::int from moderation_strikes s where s.user_id = u.id and s.resolved_at is null and s.severity in ('strike', 'suspension')) as active_strikes,
            (select count(*)::int from moderation_strikes s where s.user_id = u.id and s.resolved_at is null and s.severity = 'warning') as warning_count,
            0::int as xp_withheld_sum
       from users u
       left join mock_exam_attempts a
         on a.user_id = u.id and a.xp_reason in ('too_fast', 'tab_switches')
      where true ${searchSql}
      group by u.id, u.name, u.email, u.university, u.status, u.is_test
     having count(a.id) >= ${minInc}
         or exists(select 1 from moderation_strikes s where s.user_id = u.id and s.resolved_at is null)
         or u.status = 'suspended'
      order by (count(a.id) * 2 + (select count(*) from moderation_strikes s where s.user_id = u.id and s.resolved_at is null) * 4) desc,
               max(a.submitted_at) desc nulls last
      limit 100`,
    params,
  );

  // Batch calculate withheld XP for returned offenders without N+1 queries.
  const userIds = rows.map((r) => r.user_id);
  const withheldByUser = new Map<string, number>();
  if (userIds.length > 0) {
    const attemptScores = await q<{
      user_id: string;
      score: number;
      paid_before: boolean;
    }>(
      `select a.user_id, coalesce(a.score, 0)::int as score,
              exists(
                select 1 from xp_ledger l
                 where l.user_id = a.user_id and l.reason = 'exam_pass'
                   and l.reference_id = a.course_id || ':' || a.chapter_id
                   and l.created_at < a.submitted_at
              ) as paid_before
         from mock_exam_attempts a
        where a.user_id::text = any($1::text[])
          and a.xp_reason in ('too_fast', 'tab_switches')`,
      [userIds],
    );
    for (const r of attemptScores) {
      if (r.paid_before) continue;
      withheldByUser.set(
        r.user_id,
        (withheldByUser.get(r.user_id) ?? 0) + examPassXp(Number(r.score)),
      );
    }
  }

  return rows.map((r) => {
    const totalViolations = Number(r.total_violations);
    const activeStrikes = Number(r.active_strikes);
    const warningCount = Number(r.warning_count);
    const tooFastCount = Number(r.too_fast_count);
    const tabSwitchCount = Number(r.tab_switch_count);
    const riskScore =
      tooFastCount * 3 +
      tabSwitchCount * 2 +
      activeStrikes * 5 +
      warningCount * 2 +
      (r.status === "suspended" ? 10 : 0);
    return {
      userId: r.user_id,
      name: r.name,
      email: r.email,
      university: (r.university ?? "").trim(),
      status: r.status,
      isTest: Boolean(r.is_test),
      totalViolations,
      tooFastCount,
      tabSwitchCount,
      xpWithheld: withheldByUser.get(r.user_id) ?? 0,
      activeStrikes,
      warningCount,
      riskScore,
      lastViolationAt: r.last_violation_at ? new Date(r.last_violation_at).toISOString() : null,
    };
  });
}

export async function listUserStrikes(
  ctx: Ctx,
  input: { userId?: string; onlyOpen?: boolean } = {},
): Promise<ModerationStrikeRecord[]> {
  requirePerm(ctx, "users.manage");
  const where: string[] = [];
  const params: unknown[] = [];
  if (input.userId) {
    params.push(input.userId);
    where.push(`s.user_id = $${params.length}`);
  }
  if (input.onlyOpen) where.push(`s.resolved_at is null`);
  const wSql = where.length ? `where ${where.join(" and ")}` : "";
  const rows = await q<{
    id: string;
    user_id: string;
    user_name: string;
    user_email: string;
    severity: "warning" | "strike" | "suspension";
    reason: string;
    source_attempt_id: string | null;
    xp_clawback: number;
    resolved_at: Date | string | null;
    created_at: Date | string;
  }>(
    `select s.id, s.user_id, u.name as user_name, u.email as user_email,
            s.severity, s.reason, s.source_attempt_id, coalesce(s.xp_clawback, 0)::int as xp_clawback,
            s.resolved_at, s.created_at
       from moderation_strikes s
       join users u on u.id = s.user_id
      ${wSql}
      order by s.created_at desc
      limit 100`,
    params,
  );
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    userName: r.user_name,
    userEmail: r.user_email,
    severity: r.severity,
    reason: r.reason,
    sourceAttemptId: r.source_attempt_id,
    xpClawback: Number(r.xp_clawback),
    resolvedAt: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

const PERMANENT_HOURS = 24 * 3650;

function futureTimestamp(durationHours?: number | null): string {
  const hrs =
    durationHours && Number.isFinite(durationHours) && durationHours > 0
      ? Math.min(PERMANENT_HOURS, Math.round(durationHours))
      : PERMANENT_HOURS;
  return new Date(Date.now() + hrs * 3_600_000).toISOString();
}

export async function issueModerationAction(
  ctx: Ctx,
  input: {
    userId: string;
    kind: ModerationActionKind;
    reason: string;
    clawbackXp?: number;
    amountXp?: number;
    clampToZero?: boolean;
    withdrawable?: boolean;
    durationHours?: number | null;
    attemptId?: string | null;
  },
): Promise<{
  ok: true;
  status: string;
  activeStrikes: number;
  balance: number;
  xpApplied: number;
}> {
  const actor = requirePerm(ctx, "users.manage");
  if (
    input.userId === actor.id &&
    (input.kind === "suspend" || input.kind === "ban_exams" || input.kind === "freeze_withdrawals")
  ) {
    throw new ApiError(
      400,
      "self_action",
      "You cannot apply this restriction to your own account.",
    );
  }
  const reason = plainText(input.reason, 300).trim();
  if (reason.length < 3) {
    throw new ApiError(400, "bad_reason", "Provide a reason (at least 3 characters).");
  }

  const target = await q1<{
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
  }>(`select id, name, email, role, status from users where id = $1`, [input.userId]);
  if (!target) throw new ApiError(404, "not_found", "User account not found.");
  if (
    input.kind === "suspend" &&
    (target.role === "superadmin" || (target.role === "admin" && actor.role !== "superadmin"))
  ) {
    throw new ApiError(403, "forbidden", "Only a superadmin may suspend an administrator.");
  }

  const MAX_BONUS_XP = 5_000_000;
  const MAX_WITHDRAWABLE_GRANT_XP = 50_000;
  const rawClawback = Math.round(input.clawbackXp ?? 0);
  const rawRequested = Math.round(input.amountXp ?? rawClawback);
  if (rawClawback < 0 || rawRequested < 0) {
    throw new ApiError(400, "bad_amount", "XP amount must be non-negative.");
  }
  if (rawClawback > MAX_BONUS_XP || rawRequested > MAX_BONUS_XP) {
    throw new ApiError(
      400,
      "bad_amount",
      `Maximum single adjustment is ${MAX_BONUS_XP.toLocaleString()} XP.`,
    );
  }
  const clawback = rawClawback;
  const requestedXp = rawRequested;
  if ((input.kind === "deduct_xp" || input.kind === "grant_xp") && requestedXp <= 0) {
    throw new ApiError(400, "bad_amount", "Enter a positive whole number of XP.");
  }
  if (
    input.kind === "grant_xp" &&
    input.withdrawable === true &&
    requestedXp > MAX_WITHDRAWABLE_GRANT_XP
  ) {
    throw new ApiError(
      400,
      "withdrawable_cap",
      `Withdrawable cash-out grants are capped at ${MAX_WITHDRAWABLE_GRANT_XP.toLocaleString()} XP per action. Uncheck "Count toward cash withdrawals" to grant up to ${MAX_BONUS_XP.toLocaleString()} bonus XP.`,
    );
  }

  let nextStatus = target.status;
  let xpApplied = 0;
  let finalBalance = 0;
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (input.kind === "hide_leaderboard" || input.kind === "show_leaderboard") {
    const raw = await getSetting("leaderboard.config");
    const cfg = normalizeLeaderboardConfig(raw);
    const set = new Set(cfg.excludedUserIds);
    if (input.kind === "hide_leaderboard") set.add(target.id);
    else set.delete(target.id);
    await setSetting("leaderboard.config", { ...cfg, excludedUserIds: [...set] }, actor.id);
    invalidateCache("leaderboard:");
    await audit(
      ctx,
      `moderation.action.${input.kind}`,
      { type: "user", id: target.id },
      `${input.kind === "hide_leaderboard" ? "Hid" : "Restored"} ${target.name} <${target.email}> on leaderboard: ${reason}`,
      { kind: input.kind },
    );
    finalBalance = await tx((db) => balanceOf(db, target.id));
  } else {
    await tx(async (db) => {
      await lockUser(db, target.id);
      if (input.kind === "deduct_xp") {
        const cur = await balanceOf(db, target.id);
        const take = input.clampToZero ? Math.min(Math.max(0, cur), requestedXp) : requestedXp;
        if (!input.clampToZero) await assertCanSpend(db, target.id, take);
        if (take > 0) {
          await credit(
            db,
            target.id,
            -take,
            "admin_adjust",
            `mod-minus:${target.id}:${nonce}`,
            `Minus points: ${reason}`,
            { withdrawable: false },
          );
          xpApplied = -take;
        }
      } else if (input.kind === "grant_xp") {
        await credit(
          db,
          target.id,
          requestedXp,
          "admin_adjust",
          `mod-grant:${target.id}:${nonce}`,
          `Moderation XP grant: ${reason}`,
          { withdrawable: input.withdrawable === true },
        );
        xpApplied = requestedXp;
      } else if (input.kind === "warning" || input.kind === "strike") {
        if (input.kind === "strike" && clawback > 0) {
          const cur = await balanceOf(db, target.id);
          const take = input.clampToZero ? Math.min(Math.max(0, cur), clawback) : clawback;
          if (!input.clampToZero) await assertCanSpend(db, target.id, take);
          if (take > 0) {
            await credit(
              db,
              target.id,
              -take,
              "admin_adjust",
              `mod-strike:${target.id}:${nonce}`,
              `Moderation clawback: ${reason}`,
              { withdrawable: false },
            );
            xpApplied = -take;
          }
        }
        await db.query(
          `insert into moderation_strikes (user_id, severity, reason, source_attempt_id, xp_clawback, issued_by)
           values ($1, $2, $3, $4, $5, $6)`,
          [
            target.id,
            input.kind,
            reason,
            input.attemptId ?? null,
            input.kind === "strike" ? Math.abs(xpApplied) : 0,
            actor.id,
          ],
        );
      } else if (input.kind === "suspend") {
        const until =
          input.durationHours && input.durationHours > 0
            ? futureTimestamp(input.durationHours)
            : null;
        await db.query(
          `update users set status = 'suspended', suspended_until = $2 where id = $1`,
          [target.id, until],
        );
        nextStatus = "suspended";
        await db.query(
          `insert into moderation_strikes (user_id, severity, reason, source_attempt_id, xp_clawback, issued_by)
           values ($1, 'suspension', $2, $3, 0, $4)`,
          [target.id, reason, input.attemptId ?? null, actor.id],
        );
      } else if (input.kind === "unsuspend") {
        await db.query(`update users set status = 'active', suspended_until = null where id = $1`, [
          target.id,
        ]);
        nextStatus = "active";
        await db.query(
          `update moderation_strikes
              set resolved_at = now(), resolved_by = $2
            where user_id = $1 and severity = 'suspension' and resolved_at is null`,
          [target.id, actor.id],
        );
      } else if (input.kind === "resolve_strikes") {
        await db.query(
          `update moderation_strikes
              set resolved_at = now(), resolved_by = $2
            where user_id = $1 and resolved_at is null`,
          [target.id, actor.id],
        );
      } else if (input.kind === "freeze_withdrawals") {
        await db.query(`update users set withdrawal_frozen_until = $2 where id = $1`, [
          target.id,
          futureTimestamp(input.durationHours),
        ]);
      } else if (input.kind === "unfreeze_withdrawals") {
        await db.query(`update users set withdrawal_frozen_until = null where id = $1`, [
          target.id,
        ]);
      } else if (input.kind === "mute_comments") {
        await db.query(`update users set comment_muted_until = $2 where id = $1`, [
          target.id,
          futureTimestamp(input.durationHours),
        ]);
      } else if (input.kind === "unmute_comments") {
        await db.query(`update users set comment_muted_until = null where id = $1`, [target.id]);
      } else if (input.kind === "ban_exams") {
        await db.query(`update users set exam_banned_until = $2 where id = $1`, [
          target.id,
          futureTimestamp(input.durationHours),
        ]);
      } else if (input.kind === "unban_exams") {
        await db.query(`update users set exam_banned_until = null where id = $1`, [target.id]);
      }

      finalBalance = await balanceOf(db, target.id);
      await audit(
        ctx,
        `moderation.action.${input.kind}`,
        { type: "user", id: target.id },
        `${input.kind} on ${target.name} <${target.email}>: ${reason}${xpApplied !== 0 ? ` (${xpApplied > 0 ? "+" : ""}${xpApplied} XP)` : ""}`,
        {
          kind: input.kind,
          xpApplied,
          clawbackXp: clawback,
          durationHours: input.durationHours ?? null,
          attemptId: input.attemptId ?? null,
        },
        db,
      );
    });
  }

  const notifTitleMap: Partial<Record<ModerationActionKind, string>> = {
    warning: "Academic Integrity Warning",
    strike: "Academic Integrity Strike Issued",
    deduct_xp: "XP Penalty Applied",
    grant_xp: "Bonus / Refund XP Added",
    suspend: "Account Suspended",
    unsuspend: "Account Reinstated",
    freeze_withdrawals: "Withdrawals Temporarily Frozen",
    unfreeze_withdrawals: "Withdrawals Re-enabled",
    mute_comments: "Commenting Temporarily Paused",
    unmute_comments: "Commenting Restored",
    ban_exams: "Paid Exams Temporarily Restricted",
    unban_exams: "Paid Exams Restored",
  };
  const title = notifTitleMap[input.kind];
  if (title) {
    await notifyUser(target.id, {
      kind: `moderation.${input.kind}`,
      title,
      body: xpApplied !== 0 ? `${reason} (${xpApplied > 0 ? "+" : ""}${xpApplied} XP)` : reason,
    });
  }

  const openRow = await q1<{ n: number }>(
    `select count(*)::int as n from moderation_strikes where user_id = $1 and resolved_at is null`,
    [target.id],
  );
  return {
    ok: true,
    status: nextStatus,
    activeStrikes: Number(openRow?.n ?? 0),
    balance: finalBalance,
    xpApplied,
  };
}

export async function bulkModerationAction(
  ctx: Ctx,
  input: {
    userIds: string[];
    kind: ModerationActionKind;
    reason: string;
    amountXp?: number;
    clampToZero?: boolean;
    durationHours?: number | null;
  },
): Promise<{ ok: true; applied: number; skipped: number; totalXpDelta: number }> {
  const actor = requirePerm(ctx, "users.manage");
  const ids = [...new Set(input.userIds)].slice(0, 100);
  if (ids.length === 0) throw new ApiError(400, "empty", "Select at least one student.");
  let applied = 0;
  let skipped = 0;
  let totalXpDelta = 0;
  for (const userId of ids) {
    try {
      const res = await issueModerationAction(ctx, {
        userId,
        kind: input.kind,
        reason: input.reason,
        amountXp: input.amountXp,
        clawbackXp: input.kind === "strike" ? input.amountXp : undefined,
        clampToZero: input.clampToZero ?? true,
        durationHours: input.durationHours,
      });
      applied++;
      totalXpDelta += res.xpApplied;
    } catch {
      skipped++;
    }
  }
  await audit(
    ctx,
    `moderation.bulk.${input.kind}`,
    { type: "users", id: actor.id },
    `Bulk ${input.kind} applied to ${applied} student(s) (${skipped} skipped): ${plainText(input.reason, 200)}`,
    { count: applied, skipped, totalXpDelta, userIds: ids.slice(0, 50) },
  );
  return { ok: true, applied, skipped, totalXpDelta };
}

export async function searchModerationStudents(
  ctx: Ctx,
  input: { search?: string; limit?: number } = {},
): Promise<ModerationStudentLookup[]> {
  requirePerm(ctx, "users.manage");
  const limit = Math.max(5, Math.min(50, input.limit ?? 20));
  const rawSearch = (input.search ?? "").trim().toLowerCase();
  const params: unknown[] = [];
  let whereSql = "";
  if (rawSearch) {
    params.push(`%${rawSearch}%`);
    whereSql = `where lower(u.name) like $1 or lower(u.email) like $1 or lower(coalesce(u.university, '')) like $1`;
  }
  const rows = await q<{
    id: string;
    name: string;
    email: string;
    university: string | null;
    role: string;
    status: string;
    withdrawal_frozen_until: Date | string | null;
    exam_banned_until: Date | string | null;
    comment_muted_until: Date | string | null;
    suspended_until: Date | string | null;
    active_strikes: number;
    warning_count: number;
  }>(
    `select u.id, u.name, u.email, u.university, u.role, u.status,
            u.withdrawal_frozen_until, u.exam_banned_until, u.comment_muted_until, u.suspended_until,
            (select count(*)::int from moderation_strikes s where s.user_id = u.id and s.resolved_at is null and s.severity in ('strike', 'suspension')) as active_strikes,
            (select count(*)::int from moderation_strikes s where s.user_id = u.id and s.resolved_at is null and s.severity = 'warning') as warning_count
       from users u
      ${whereSql}
      order by u.created_at desc
      limit ${limit}`,
    params,
  );
  const cfg = normalizeLeaderboardConfig(await getSetting("leaderboard.config"));
  const excludedSet = new Set(cfg.excludedUserIds);
  const out: ModerationStudentLookup[] = [];
  await tx(async (db) => {
    for (const r of rows) {
      const xpBalance = await balanceOf(db, r.id);
      const withdrawableXp = await withdrawableBalanceOf(db, r.id);
      out.push({
        userId: r.id,
        name: r.name,
        email: r.email,
        university: (r.university ?? "").trim(),
        role: r.role,
        status: r.status,
        xpBalance,
        withdrawableXp,
        activeStrikes: Number(r.active_strikes ?? 0),
        warningCount: Number(r.warning_count ?? 0),
        withdrawalFrozenUntil: r.withdrawal_frozen_until
          ? new Date(r.withdrawal_frozen_until).toISOString()
          : null,
        examBannedUntil: r.exam_banned_until ? new Date(r.exam_banned_until).toISOString() : null,
        commentMutedUntil: r.comment_muted_until
          ? new Date(r.comment_muted_until).toISOString()
          : null,
        suspendedUntil: r.suspended_until ? new Date(r.suspended_until).toISOString() : null,
        leaderboardExcluded: excludedSet.has(r.id),
      });
    }
  });
  return out;
}

export async function reopenOrRefundAttempt(
  ctx: Ctx,
  input: { attemptId: string; mode: "reopen" | "refund_xp"; note?: string },
): Promise<{ ok: true; refundedXp: number }> {
  const actor = requirePerm(ctx, "users.manage");
  const note = plainText(input.note ?? "", 300).trim();
  const attempt = await q1<{
    id: string;
    user_id: string | null;
    course_id: string;
    chapter_id: string;
    score: number;
    xp_reason: string | null;
    submitted_at: Date | string | null;
  }>(
    `select id, user_id, course_id, chapter_id, coalesce(score, 0)::int as score, xp_reason, submitted_at
       from mock_exam_attempts where id = $1`,
    [input.attemptId],
  );
  if (!attempt || !attempt.user_id) {
    throw new ApiError(404, "not_found", "Exam attempt not found.");
  }

  let refundedXp = 0;
  await tx(async (db) => {
    if (input.mode === "reopen") {
      await db.query(`delete from moderation_attempt_reviews where attempt_id = $1`, [attempt.id]);
      await audit(
        ctx,
        "moderation.attempt.reopen",
        { type: "mock_exam_attempt", id: attempt.id },
        `Reopened attempt ${attempt.id} for review${note ? `: ${note}` : ""}`,
        { attemptId: attempt.id },
        db,
      );
      return;
    }

    // Idempotent refund: refuse if already paid before or refunded once via mod-refund:<id>
    await lockUser(db, attempt.user_id!);
    const alreadyPaid = await db.query(
      `select 1 from xp_ledger
        where user_id = $1
          and ((reason = 'exam_pass' and reference_id = $2) or (reason = 'admin_adjust' and reference_id = $3))`,
      [attempt.user_id, `${attempt.course_id}:${attempt.chapter_id}`, `mod-refund:${attempt.id}`],
    );
    const amount = examPassXp(Number(attempt.score));
    if (!alreadyPaid.rows.length && amount > 0) {
      await credit(
        db,
        attempt.user_id!,
        amount,
        "admin_adjust",
        `mod-refund:${attempt.id}`,
        note || `Refunded withheld exam XP (${attempt.course_id}:${attempt.chapter_id})`,
        { withdrawable: true },
      );
      refundedXp = amount;
    }
    await db.query(
      `insert into moderation_attempt_reviews (attempt_id, status, note, reviewed_by, reviewed_at)
       values ($1, 'dismissed', $2, $3, now())
       on conflict (attempt_id) do update
         set status = 'dismissed', note = excluded.note, reviewed_by = excluded.reviewed_by, reviewed_at = now()`,
      [
        attempt.id,
        note || (refundedXp > 0 ? `Pardoned & refunded +${refundedXp} XP` : "Pardoned"),
        actor.id,
      ],
    );
    await audit(
      ctx,
      "moderation.attempt.refund_xp",
      { type: "mock_exam_attempt", id: attempt.id },
      `Pardoned attempt ${attempt.id} and refunded +${refundedXp} XP`,
      { attemptId: attempt.id, refundedXp },
      db,
    );
  });

  if (refundedXp > 0) {
    await notifyUser(attempt.user_id, {
      kind: "moderation.refund_xp",
      title: "Withheld Exam XP Refunded",
      body: `After review, +${refundedXp} XP was credited to your account.`,
    });
  }
  return { ok: true, refundedXp };
}

export async function listSyndicateAlerts(
  ctx: Ctx,
  input: { minAccounts?: number } = {},
): Promise<SyndicateAlert[]> {
  requirePerm(ctx, "users.manage");
  const minAccounts = Math.max(2, Math.min(20, input.minAccounts ?? 2));

  const [bankGroups, usdtGroups] = await Promise.all([
    q<{
      dest: string;
      provider: string;
      acct_count: number;
      total_etb: number;
      payout_count: number;
    }>(
      `select regexp_replace(btrim(account_number), '\\s+', '', 'g') as dest,
              max(coalesce(bank_name, 'Bank')) as provider,
              count(distinct user_id)::int as acct_count,
              coalesce(sum(amount_etb), 0)::int as total_etb,
              count(*)::int as payout_count
         from withdrawals
        where method = 'bank' and account_number is not null and btrim(account_number) <> ''
        group by dest
       having count(distinct user_id) >= $1
        order by acct_count desc, total_etb desc
        limit 50`,
      [minAccounts],
    ),
    q<{
      dest: string;
      acct_count: number;
      total_etb: number;
      payout_count: number;
    }>(
      `select btrim(binance_uid) as dest,
              count(distinct user_id)::int as acct_count,
              coalesce(sum(amount_etb), 0)::int as total_etb,
              count(*)::int as payout_count
         from withdrawals
        where method = 'usdt' and binance_uid is not null and btrim(binance_uid) <> ''
        group by dest
       having count(distinct user_id) >= $1
        order by acct_count desc, total_etb desc
        limit 50`,
      [minAccounts],
    ),
  ]);

  const alerts: SyndicateAlert[] = [];
  const bankDests = bankGroups.map((g) => g.dest);
  if (bankDests.length > 0) {
    const members = await q<{
      dest: string;
      user_id: string;
      name: string;
      email: string;
      status: string;
      university: string | null;
      total_etb: number;
      payouts: number;
    }>(
      `select regexp_replace(btrim(w.account_number), '\\s+', '', 'g') as dest,
              u.id as user_id, u.name, u.email, u.status, u.university,
              coalesce(sum(w.amount_etb), 0)::int as total_etb,
              count(*)::int as payouts
         from withdrawals w
         join users u on u.id = w.user_id
        where w.method = 'bank'
          and regexp_replace(btrim(w.account_number), '\\s+', '', 'g') = any($1::text[])
        group by dest, u.id, u.name, u.email, u.status, u.university`,
      [bankDests],
    );
    const byDest = new Map<string, SyndicateAlert["accounts"]>();
    for (const m of members) {
      const list = byDest.get(m.dest) ?? [];
      list.push({
        userId: m.user_id,
        name: m.name,
        email: m.email,
        status: m.status,
        university: (m.university ?? "").trim(),
        totalEtb: Number(m.total_etb),
        payouts: Number(m.payouts),
      });
      byDest.set(m.dest, list);
    }
    for (const g of bankGroups) {
      alerts.push({
        kind: "bank",
        destination: g.dest,
        provider: g.provider,
        accountCount: Number(g.acct_count),
        totalEtb: Number(g.total_etb),
        payoutCount: Number(g.payout_count),
        accounts: byDest.get(g.dest) ?? [],
      });
    }
  }

  const usdtDests = usdtGroups.map((g) => g.dest);
  if (usdtDests.length > 0) {
    const members = await q<{
      dest: string;
      user_id: string;
      name: string;
      email: string;
      status: string;
      university: string | null;
      total_etb: number;
      payouts: number;
    }>(
      `select btrim(w.binance_uid) as dest,
              u.id as user_id, u.name, u.email, u.status, u.university,
              coalesce(sum(w.amount_etb), 0)::int as total_etb,
              count(*)::int as payouts
         from withdrawals w
         join users u on u.id = w.user_id
        where w.method = 'usdt' and btrim(w.binance_uid) = any($1::text[])
        group by dest, u.id, u.name, u.email, u.status, u.university`,
      [usdtDests],
    );
    const byDest = new Map<string, SyndicateAlert["accounts"]>();
    for (const m of members) {
      const list = byDest.get(m.dest) ?? [];
      list.push({
        userId: m.user_id,
        name: m.name,
        email: m.email,
        status: m.status,
        university: (m.university ?? "").trim(),
        totalEtb: Number(m.total_etb),
        payouts: Number(m.payouts),
      });
      byDest.set(m.dest, list);
    }
    for (const g of usdtGroups) {
      alerts.push({
        kind: "usdt",
        destination: g.dest,
        provider: "Binance USDT",
        accountCount: Number(g.acct_count),
        totalEtb: Number(g.total_etb),
        payoutCount: Number(g.payout_count),
        accounts: byDest.get(g.dest) ?? [],
      });
    }
  }

  return alerts;
}

export async function exportModerationCsv(
  ctx: Ctx,
  input: {
    reason?: "all" | "too_fast" | "tab_switches";
    reviewStatus?: "all" | AttemptReviewStatus;
    search?: string;
  } = {},
): Promise<{ filename: string; csv: string; rowCount: number }> {
  const page = await listModerationAttempts(ctx, {
    ...input,
    page: 1,
    pageSize: 100,
  });
  const header = csvRow([
    "Attempt ID",
    "User ID",
    "Student",
    "Email",
    "University",
    "Exam",
    "Score %",
    "Reason",
    "XP Withheld",
    "Review Status",
    "Review Note",
    "Submitted At",
  ]);
  const allRows = [...page.items];
  for (let p = 2; p <= Math.min(page.pageCount, 50); p++) {
    const next = await listModerationAttempts(ctx, { ...input, page: p, pageSize: 100 });
    allRows.push(...next.items);
  }
  const lines = allRows.map((r) =>
    csvRow([
      r.id,
      r.userId,
      r.studentName,
      r.studentEmail,
      r.university,
      r.exam,
      r.score,
      r.reason,
      r.xpWithheld,
      r.reviewStatus,
      r.reviewNote,
      r.submittedAt,
    ]),
  );
  return {
    filename: `study2earn-moderation-audit-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: [header, ...lines].join("\n"),
    rowCount: allRows.length,
  };
}

export async function listModerationAudit(
  ctx: Ctx,
  input: {
    action?: "all" | "moderation" | "report" | "comment" | "xp";
    page?: number;
    pageSize?: number;
  } = {},
): Promise<{
  items: ModerationAuditItem[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}> {
  requirePerm(ctx, "audit.view");
  const action = input.action && input.action !== "all" ? `${input.action}.` : "moderation.";
  const res = await listAudit({
    action,
    page: input.page ?? 1,
    pageSize: input.pageSize ?? 25,
  });
  return {
    total: res.total,
    page: res.page,
    pageSize: res.pageSize,
    pageCount: res.pageCount,
    items: res.items.map((r) => ({
      id: Number(r.id),
      actorLabel: r.actor_label ?? "system",
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      summary: r.summary ?? "",
      metadataJson: JSON.stringify(r.metadata ?? {}),
      createdAt: new Date(r.created_at).toISOString(),
    })),
  };
}
