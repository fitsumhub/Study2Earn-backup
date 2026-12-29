/**
 * The leaderboard: real students, ranked by the XP they earned in a period (spending never lowers a
 * rank), with the reading time the server counted. All controls, exclusions, thresholds, counted
 * XP reasons, and grand prizes are stored in Postgres (`site_settings` key `leaderboard.config`).
 */
import {
  ALL_XP_REASONS,
  normalizeLeaderboardConfig,
  toPublicLeaderboardConfig,
  xpReasonLabel,
  type LeaderboardAdminOverview,
  type LeaderboardAdminStanding,
  type LeaderboardConfig,
  type LeaderboardMover,
  type LeaderboardRangeDays,
  type LeaderboardReasonBreakdown,
  type LeaderboardTrendPoint,
  type LeaderboardUniversityStat,
  type PublicLeaderboardConfig,
} from "../../lib/leaderboard-config";
import { addisDate, periodBounds, type LeaderboardCadence } from "../../lib/leaderboard-period";
import { ApiError, roleCan } from "../../lib/platform/constants";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { q, q1, run } from "../db/client.server";
import { enforceRate } from "../security/ratelimit.server";
import { audit } from "./audit.server";
import { getSetting, setSetting } from "./settings.server";

export type BoardStudent = {
  id: string;
  rank: number;
  name: string;
  university: string;
  department: string;
  avatarUrl: string | null;
  xp: number;
  seconds: number;
  isYou: boolean;
};

export type BoardUniversity = {
  rank: number;
  name: string;
  city: string;
  students: number;
  totalXp: number;
  avgXp: number;
  topStudent: string;
  isMyUni: boolean;
};

type RawRankRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  university: string | null;
  department: string | null;
  avatar_url: string | null;
  is_test: boolean;
  xp: number;
  seconds: number;
};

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

function shortDayLabel(isoDay: string): string {
  const m = Number(isoDay.slice(5, 7));
  const d = Number(isoDay.slice(8, 10));
  return `${SHORT_MONTHS[m - 1] ?? ""} ${d}`;
}

function addisDayBounds(rangeDays: number, now: Date) {
  const todayStr = addisDate(now);
  const [y, m, d] = todayStr.split("-").map(Number);
  const todayStart = new Date(Date.UTC(y, m - 1, d) - ADDIS_OFFSET_MS);
  const end = new Date(todayStart.getTime() + DAY_MS);
  const start = new Date(end.getTime() - rangeDays * DAY_MS);
  const prevStart = new Date(start.getTime() - rangeDays * DAY_MS);
  const days: string[] = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    days.push(addisDate(new Date(todayStart.getTime() - i * DAY_MS)));
  }
  return {
    start,
    end,
    prevStart,
    days,
    startDay: addisDate(start),
    prevStartDay: addisDate(prevStart),
    todayStr,
  };
}

function pctDelta(curr: number, prev: number): number | null {
  if (prev <= 0) return curr <= 0 ? 0 : null;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

export async function getLeaderboardConfig(): Promise<LeaderboardConfig> {
  const raw = await getSetting("leaderboard.config");
  return normalizeLeaderboardConfig(raw);
}

export async function getPublicLeaderboardConfig(): Promise<PublicLeaderboardConfig> {
  return toPublicLeaderboardConfig(await getLeaderboardConfig());
}

function evaluateEligibility(
  row: RawRankRow,
  cfg: LeaderboardConfig,
  excludedSet: Set<string>,
): string | null {
  if (row.status !== "active") return `Account ${row.status}`;
  if (excludedSet.has(row.id)) return "Hidden by admin";
  if (cfg.excludeTestAccounts && row.is_test) return "Test account";
  if (cfg.excludeStaff && row.role !== "student") return "Staff account";
  const xp = Number(row.xp);
  const seconds = Number(row.seconds);
  if (cfg.minXpToRank > 0 && xp < cfg.minXpToRank) return `Below min XP (${cfg.minXpToRank})`;
  if (cfg.minReadingSecondsToRank > 0 && seconds < cfg.minReadingSecondsToRank)
    return `Below min reading time (${Math.round(cfg.minReadingSecondsToRank / 60)}m)`;
  if (cfg.minXpToRank === 0 && cfg.minReadingSecondsToRank === 0 && xp <= 0 && seconds <= 0)
    return "No activity";
  return null;
}

async function fetchCandidateRows(
  period: LeaderboardCadence,
  cfg: LeaderboardConfig,
  includeAllSpecial: boolean,
): Promise<RawRankRow[]> {
  const { start } = periodBounds(period);
  const excludedIds = cfg.excludedUserIds;
  const reasons = cfg.countedReasons;
  const includeClause = includeAllSpecial
    ? `and (
         coalesce(x.xp, 0) > 0
         or coalesce(r.seconds, 0) > 0
         or coalesce(u.is_test, false) = true
         or u.id::text = any($4::text[])
       )`
    : `and u.status = 'active'
       and (coalesce(x.xp, 0) > 0 or coalesce(r.seconds, 0) > 0)
       and not (u.id::text = any($4::text[]))`;

  return q<RawRankRow>(
    `select u.id, u.name, u.email, u.role, u.status, u.university, u.department, u.avatar_url,
            coalesce(u.is_test, false) as is_test,
            coalesce(x.xp, 0)::int as xp,
            coalesce(r.seconds, 0)::int as seconds
       from users u
       left join (
         select user_id, sum(amount) as xp
           from xp_ledger
          where created_at >= $1
            and reason = any($3::text[])
          group by user_id
       ) x on x.user_id = u.id
       left join (
         select user_id, sum(seconds) as seconds
           from reading_days
          where day >= $2::date
          group by user_id
       ) r on r.user_id = u.id
      where true
      ${includeClause}
      order by xp desc, seconds desc, u.created_at, u.id`,
    [start.toISOString(), addisDate(start), reasons, excludedIds],
  );
}

async function ranked(
  ctx: Ctx,
  period: LeaderboardCadence,
  cfg: LeaderboardConfig,
): Promise<BoardStudent[]> {
  const user = requireUser(ctx);
  enforceRate(`board:${user.id}`, 120, 60_000, "leaderboard requests");
  const excludedSet = new Set(cfg.excludedUserIds);
  const rows = await fetchCandidateRows(period, cfg, false);
  const eligible = rows.filter((row) => evaluateEligibility(row, cfg, excludedSet) === null);
  return eligible.map((row, i) => ({
    id: row.id,
    rank: i + 1,
    name: row.name,
    university: (row.university ?? "").trim(),
    department: row.department ?? "",
    avatarUrl: row.avatar_url,
    xp: Number(row.xp),
    seconds: Number(row.seconds),
    isYou: row.id === user.id,
  }));
}

export async function leaderboard(
  ctx: Ctx,
  input: { period: LeaderboardCadence; limit?: number },
): Promise<{
  enabled: boolean;
  students: BoardStudent[];
  me: BoardStudent | null;
  universities: BoardUniversity[];
  allUniversities: string[];
  config: PublicLeaderboardConfig;
  updatedAt: string;
}> {
  const user = requireUser(ctx);
  const cfg = await getLeaderboardConfig();
  const publicCfg = toPublicLeaderboardConfig(cfg);
  const updatedAt = new Date().toISOString();

  if (!cfg.enabled && !roleCan(user.role, "settings.manage")) {
    return {
      enabled: false,
      students: [],
      me: null,
      universities: [],
      allUniversities: [],
      config: publicCfg,
      updatedAt,
    };
  }

  const all = await ranked(ctx, input.period, cfg);
  const myUniversity = (ctx.user?.university ?? "").trim().toLowerCase();

  const byUniversity = new Map<string, BoardStudent[]>();
  for (const s of all) {
    if (!s.university) continue;
    const key = s.university.toLowerCase();
    const list = byUniversity.get(key);
    if (list) list.push(s);
    else byUniversity.set(key, [s]);
  }
  const uniRows = await q<{ name: string; city: string | null }>(
    `select name, city from universities`,
  );
  const cities = new Map(uniRows.map((u) => [u.name.toLowerCase(), u.city ?? ""]));

  const allUniNames = new Set<string>();
  for (const u of uniRows) {
    if (u.name.trim()) allUniNames.add(u.name.trim());
  }
  for (const s of all) {
    if (s.university) allUniNames.add(s.university);
  }

  const universities: BoardUniversity[] = [...byUniversity.entries()]
    .map(([key, members]) => {
      const totalXp = members.reduce((sum, s) => sum + s.xp, 0);
      return {
        name: members[0].university,
        city: cities.get(key) ?? "",
        students: members.length,
        totalXp,
        avgXp: Math.round(totalXp / members.length),
        topStudent: members[0].name,
        isMyUni: key === myUniversity,
      };
    })
    .sort((a, b) => b.totalXp - a.totalXp || a.name.localeCompare(b.name))
    .map((u, i) => ({ rank: i + 1, ...u }));

  const effectiveLimit = Math.min(input.limit ?? cfg.maxRows, cfg.maxRows);

  return {
    enabled: cfg.enabled,
    students: all.slice(0, effectiveLimit),
    me: all.find((s) => s.isYou) ?? null,
    universities,
    allUniversities: [...allUniNames].sort((a, b) => a.localeCompare(b)),
    config: publicCfg,
    updatedAt,
  };
}

export async function universityStudents(
  ctx: Ctx,
  input: { period: LeaderboardCadence; university: string },
): Promise<BoardStudent[]> {
  const user = requireUser(ctx);
  const cfg = await getLeaderboardConfig();
  if (!cfg.enabled && !roleCan(user.role, "settings.manage")) return [];
  const wanted = input.university.trim().toLowerCase();
  return (await ranked(ctx, input.period, cfg))
    .filter((s) => s.university.toLowerCase() === wanted)
    .slice(0, cfg.maxRows)
    .map((s, i) => ({ ...s, rank: i + 1 }));
}

export async function adminLeaderboardOverview(
  ctx: Ctx,
  input: { period?: LeaderboardCadence; rangeDays?: LeaderboardRangeDays } = {},
): Promise<LeaderboardAdminOverview> {
  requirePerm(ctx, "settings.manage");
  const period: LeaderboardCadence = input.period ?? "weekly";
  const rangeDays: LeaderboardRangeDays = input.rangeDays ?? 30;
  const now = new Date();
  const cfg = await getLeaderboardConfig();
  const excludedSet = new Set(cfg.excludedUserIds);
  const reasons = cfg.countedReasons;
  const bounds = addisDayBounds(rangeDays, now);

  // 1) Full standings (includes test / excluded / staff / ineligible accounts for 1-click control).
  const candidateRows = await fetchCandidateRows(period, cfg, true);
  let nextRank = 1;
  const standings: LeaderboardAdminStanding[] = candidateRows.map((row) => {
    const ineligibleReason = evaluateEligibility(row, cfg, excludedSet);
    const eligible = ineligibleReason === null;
    const rank = eligible ? nextRank++ : null;
    return {
      id: row.id,
      rank,
      name: row.name,
      email: row.email,
      role: row.role,
      status: row.status,
      university: (row.university ?? "").trim(),
      department: row.department ?? "",
      xp: Number(row.xp),
      seconds: Number(row.seconds),
      isTest: Boolean(row.is_test),
      isExcluded: excludedSet.has(row.id),
      eligible,
      ineligibleReason,
    };
  });

  const eligibleStandings = standings.filter((s) => s.eligible);
  const xpValues = eligibleStandings.map((s) => s.xp).sort((a, b) => a - b);
  const avgXp =
    eligibleStandings.length > 0
      ? Math.round(xpValues.reduce((sum, x) => sum + x, 0) / eligibleStandings.length)
      : 0;
  const medianXp =
    xpValues.length === 0
      ? 0
      : xpValues.length % 2 === 1
        ? xpValues[Math.floor(xpValues.length / 2)]
        : Math.round((xpValues[xpValues.length / 2 - 1] + xpValues[xpValues.length / 2]) / 2);

  // 2) University stats from eligible students.
  const uniRows = await q<{ name: string; city: string | null }>(
    `select name, city from universities`,
  );
  const cities = new Map(uniRows.map((u) => [u.name.toLowerCase(), u.city ?? ""]));
  const byUni = new Map<string, LeaderboardAdminStanding[]>();
  for (const s of eligibleStandings) {
    if (!s.university) continue;
    const key = s.university.toLowerCase();
    const list = byUni.get(key);
    if (list) list.push(s);
    else byUni.set(key, [s]);
  }
  const universities: LeaderboardUniversityStat[] = [...byUni.entries()]
    .map(([key, members]) => {
      const totalXp = members.reduce((sum, s) => sum + s.xp, 0);
      const totalSeconds = members.reduce((sum, s) => sum + s.seconds, 0);
      return {
        name: members[0].university,
        city: cities.get(key) ?? "",
        students: members.length,
        totalXp,
        avgXp: Math.round(totalXp / members.length),
        readingMinutes: Math.round(totalSeconds / 60),
        topStudent: members[0].name,
      };
    })
    .sort((a, b) => b.totalXp - a.totalXp || a.name.localeCompare(b.name))
    .map((u, i) => ({ rank: i + 1, ...u }));

  // 3) Daily XP trends (Addis Ababa date) for `rangeDays`.
  const filterTestSql = cfg.excludeTestAccounts ? `and coalesce(u.is_test, false) = false` : ``;
  const filterStaffSql = cfg.excludeStaff ? `and u.role = 'student'` : ``;

  const dailyXpRows = await q<{
    day: string;
    xp_earned: number;
    active_earners: number;
    exam_pass_xp: number;
    reading_xp: number;
    referral_xp: number;
    other_xp: number;
  }>(
    `select to_char(((l.created_at + interval '3 hours') at time zone 'UTC')::date, 'YYYY-MM-DD') as day,
            coalesce(sum(l.amount), 0)::int as xp_earned,
            count(distinct l.user_id)::int as active_earners,
            coalesce(sum(l.amount) filter (where l.reason = 'exam_pass'), 0)::int as exam_pass_xp,
            coalesce(sum(l.amount) filter (where l.reason = 'reading'), 0)::int as reading_xp,
            coalesce(sum(l.amount) filter (where l.reason like 'referral%'), 0)::int as referral_xp,
            coalesce(sum(l.amount) filter (
              where l.reason <> 'exam_pass'
                and l.reason <> 'reading'
                and l.reason not like 'referral%'
            ), 0)::int as other_xp
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.created_at < $2
        and l.reason = any($3::text[])
        and not (u.id::text = any($4::text[]))
        ${filterTestSql}
        ${filterStaffSql}
      group by 1
      order by 1`,
    [bounds.start.toISOString(), bounds.end.toISOString(), reasons, cfg.excludedUserIds],
  );

  const dailyReadRows = await q<{ day: string; seconds: number }>(
    `select to_char(r.day, 'YYYY-MM-DD') as day,
            coalesce(sum(r.seconds), 0)::int as seconds
       from reading_days r
       join users u on u.id = r.user_id
      where r.day >= $1::date
        and r.day <= $2::date
        and not (u.id::text = any($3::text[]))
        ${filterTestSql}
        ${filterStaffSql}
      group by 1
      order by 1`,
    [bounds.startDay, bounds.todayStr, cfg.excludedUserIds],
  );

  const xpByDay = new Map(dailyXpRows.map((r) => [r.day, r]));
  const readByDay = new Map(dailyReadRows.map((r) => [r.day, Number(r.seconds)]));

  const dailyTrends: LeaderboardTrendPoint[] = bounds.days.map((day) => {
    const x = xpByDay.get(day);
    return {
      day,
      label: shortDayLabel(day),
      xpEarned: Number(x?.xp_earned ?? 0),
      activeEarners: Number(x?.active_earners ?? 0),
      readingMinutes: Math.round((readByDay.get(day) ?? 0) / 60),
      examPassXp: Number(x?.exam_pass_xp ?? 0),
      readingXp: Number(x?.reading_xp ?? 0),
      referralXp: Number(x?.referral_xp ?? 0),
      otherXp: Number(x?.other_xp ?? 0),
    };
  });

  // 4) Period-over-period KPI totals (current `rangeDays` vs previous `rangeDays`).
  const currAgg = await q1<{ xp: number; earners: number }>(
    `select coalesce(sum(l.amount), 0)::int as xp,
            count(distinct l.user_id)::int as earners
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.created_at < $2
        and l.reason = any($3::text[])
        and not (u.id::text = any($4::text[]))
        ${filterTestSql}
        ${filterStaffSql}`,
    [bounds.start.toISOString(), bounds.end.toISOString(), reasons, cfg.excludedUserIds],
  );
  const prevAgg = await q1<{ xp: number; earners: number }>(
    `select coalesce(sum(l.amount), 0)::int as xp,
            count(distinct l.user_id)::int as earners
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.created_at < $2
        and l.reason = any($3::text[])
        and not (u.id::text = any($4::text[]))
        ${filterTestSql}
        ${filterStaffSql}`,
    [bounds.prevStart.toISOString(), bounds.start.toISOString(), reasons, cfg.excludedUserIds],
  );
  const currRead = await q1<{ seconds: number }>(
    `select coalesce(sum(r.seconds), 0)::int as seconds
       from reading_days r
       join users u on u.id = r.user_id
      where r.day >= $1::date
        and r.day <= $2::date
        and not (u.id::text = any($3::text[]))
        ${filterTestSql}
        ${filterStaffSql}`,
    [bounds.startDay, bounds.todayStr, cfg.excludedUserIds],
  );
  const prevRead = await q1<{ seconds: number }>(
    `select coalesce(sum(r.seconds), 0)::int as seconds
       from reading_days r
       join users u on u.id = r.user_id
      where r.day >= $1::date
        and r.day < $2::date
        and not (u.id::text = any($3::text[]))
        ${filterTestSql}
        ${filterStaffSql}`,
    [bounds.prevStartDay, bounds.startDay, cfg.excludedUserIds],
  );

  // 5) XP reason breakdown over `rangeDays` (shows all reasons so admin can inspect counted vs excluded).
  const countedSet = new Set(reasons);
  const reasonRows = await q<{
    reason: string;
    total_abs: number;
    net_xp: number;
    events: number;
  }>(
    `select l.reason,
            coalesce(sum(abs(l.amount)), 0)::int as total_abs,
            coalesce(sum(l.amount), 0)::int as net_xp,
            count(*)::int as events
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.created_at < $2
        ${filterTestSql}
        ${filterStaffSql}
      group by l.reason
      order by total_abs desc`,
    [bounds.start.toISOString(), bounds.end.toISOString()],
  );
  const sumPositiveCounted = reasonRows
    .filter((r) => countedSet.has(r.reason) && Number(r.net_xp) > 0)
    .reduce((sum, r) => sum + Number(r.net_xp), 0);
  const reasonBreakdown: LeaderboardReasonBreakdown[] = reasonRows.map((r) => {
    const netXp = Number(r.net_xp);
    const counted = countedSet.has(r.reason);
    const sharePct =
      counted && netXp > 0 && sumPositiveCounted > 0
        ? Math.round((netXp / sumPositiveCounted) * 1000) / 10
        : 0;
    return {
      reason: r.reason,
      label: xpReasonLabel(r.reason),
      totalXp: Number(r.total_abs),
      netXp,
      events: Number(r.events),
      sharePct,
      counted,
    };
  });

  // 6) Top gainers (last 7d counted XP vs previous 7d counted XP).
  const last7Start = new Date(now.getTime() - 7 * DAY_MS);
  const prev7Start = new Date(now.getTime() - 14 * DAY_MS);
  const moverRows = await q<{
    id: string;
    name: string;
    university: string | null;
    last7: number;
    prev7: number;
  }>(
    `select u.id, u.name, u.university,
            coalesce(sum(l.amount) filter (where l.created_at >= $2), 0)::int as last7,
            coalesce(sum(l.amount) filter (where l.created_at >= $1 and l.created_at < $2), 0)::int as prev7
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.reason = any($3::text[])
        and not (u.id::text = any($4::text[]))
        and u.status = 'active'
        ${filterTestSql}
        ${filterStaffSql}
      group by u.id, u.name, u.university
     having coalesce(sum(l.amount) filter (where l.created_at >= $2), 0) > 0
      order by (coalesce(sum(l.amount) filter (where l.created_at >= $2), 0)
              - coalesce(sum(l.amount) filter (where l.created_at >= $1 and l.created_at < $2), 0)) desc,
               last7 desc
      limit 10`,
    [prev7Start.toISOString(), last7Start.toISOString(), reasons, cfg.excludedUserIds],
  );
  const periodXpByUser = new Map(standings.map((s) => [s.id, s.xp]));
  const topMovers: LeaderboardMover[] = moverRows.map((m) => ({
    id: m.id,
    name: m.name,
    university: (m.university ?? "").trim(),
    last7dXp: Number(m.last7),
    prev7dXp: Number(m.prev7),
    deltaXp: Number(m.last7) - Number(m.prev7),
    totalPeriodXp: periodXpByUser.get(m.id) ?? 0,
  }));

  const testRow = await q1<{ n: number }>(
    `select count(*)::int as n from users where coalesce(is_test, false) = true`,
  );

  const totalXpInRange = Number(currAgg?.xp ?? 0);
  const prevTotalXpInRange = Number(prevAgg?.xp ?? 0);
  const activeEarnersInRange = Number(currAgg?.earners ?? 0);
  const prevActiveEarnersInRange = Number(prevAgg?.earners ?? 0);
  const readingHoursInRange = Math.round((Number(currRead?.seconds ?? 0) / 3600) * 10) / 10;
  const prevReadingHoursInRange = Math.round((Number(prevRead?.seconds ?? 0) / 3600) * 10) / 10;

  return {
    period,
    rangeDays,
    updatedAt: now.toISOString(),
    config: cfg,
    kpis: {
      activeRanked: eligibleStandings.length,
      totalXpInRange,
      prevTotalXpInRange,
      xpDeltaPct: pctDelta(totalXpInRange, prevTotalXpInRange),
      activeEarnersInRange,
      prevActiveEarnersInRange,
      earnersDeltaPct: pctDelta(activeEarnersInRange, prevActiveEarnersInRange),
      readingHoursInRange,
      prevReadingHoursInRange,
      readingDeltaPct: pctDelta(readingHoursInRange, prevReadingHoursInRange),
      universitiesCount: universities.length,
      avgXp,
      medianXp,
      excludedCount: cfg.excludedUserIds.length,
      testAccountsCount: Number(testRow?.n ?? 0),
      totalAccountsWithActivity: standings.filter((s) => s.xp > 0 || s.seconds > 0).length,
    },
    dailyTrends,
    reasonBreakdown,
    universities,
    topMovers,
    standings: standings.slice(0, 500),
    availableReasons: [...ALL_XP_REASONS],
  };
}

export async function adminSaveLeaderboardConfig(
  ctx: Ctx,
  patch: Partial<LeaderboardConfig>,
): Promise<LeaderboardConfig> {
  const actor = requirePerm(ctx, "settings.manage");
  const current = await getLeaderboardConfig();
  const merged = normalizeLeaderboardConfig({
    ...current,
    ...patch,
    visiblePeriods: patch.visiblePeriods
      ? { ...current.visiblePeriods, ...patch.visiblePeriods }
      : current.visiblePeriods,
    prizes: patch.prizes ?? current.prizes,
    countedReasons: patch.countedReasons ?? current.countedReasons,
    excludedUserIds: patch.excludedUserIds ?? current.excludedUserIds,
  });

  await setSetting("leaderboard.config", merged, actor.id);
  await audit(
    ctx,
    "leaderboard.config.update",
    { type: "setting", id: "leaderboard.config" },
    `Updated leaderboard settings (enabled=${merged.enabled}, maxRows=${merged.maxRows}, minXp=${merged.minXpToRank}, prizes=${merged.prizes.prizes.length})`,
    {
      enabled: merged.enabled,
      maxRows: merged.maxRows,
      minXpToRank: merged.minXpToRank,
      minReadingSecondsToRank: merged.minReadingSecondsToRank,
      countedReasonsCount: merged.countedReasons.length,
      excludedUsersCount: merged.excludedUserIds.length,
      prizesCount: merged.prizes.prizes.length,
    },
  );
  return merged;
}

export async function adminToggleLeaderboardUser(
  ctx: Ctx,
  input: { userId: string; action: "exclude" | "include" | "mark_test" | "unmark_test" },
): Promise<{ userId: string; isExcluded: boolean; isTest: boolean; config: LeaderboardConfig }> {
  const actor = requirePerm(ctx, "settings.manage");
  const target = await q1<{ id: string; name: string; email: string; is_test: boolean }>(
    `select id, name, email, coalesce(is_test, false) as is_test from users where id = $1`,
    [input.userId],
  );
  if (!target) throw new ApiError(404, "not_found", "User account not found.");

  const current = await getLeaderboardConfig();
  const excludedSet = new Set(current.excludedUserIds);
  let nextIsTest = Boolean(target.is_test);

  if (input.action === "exclude") {
    excludedSet.add(target.id);
  } else if (input.action === "include") {
    excludedSet.delete(target.id);
  } else if (input.action === "mark_test") {
    await run(`update users set is_test = true where id = $1`, [target.id]);
    nextIsTest = true;
  } else {
    await run(`update users set is_test = false where id = $1`, [target.id]);
    nextIsTest = false;
  }

  let nextCfg = current;
  if (input.action === "exclude" || input.action === "include") {
    nextCfg = normalizeLeaderboardConfig({
      ...current,
      excludedUserIds: [...excludedSet],
    });
    await setSetting("leaderboard.config", nextCfg, actor.id);
  }

  await audit(
    ctx,
    `leaderboard.user.${input.action}`,
    { type: "user", id: target.id },
    `${input.action} on ${target.name} <${target.email}>`,
    { action: input.action },
  );

  return {
    userId: target.id,
    isExcluded: excludedSet.has(target.id),
    isTest: nextIsTest,
    config: nextCfg,
  };
}
