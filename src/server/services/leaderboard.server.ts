/**
 * The leaderboard: real students, ranked by the XP they earned in a period (spending never lowers a
 * rank), with the reading time the server counted. All controls, exclusions, thresholds, counted
 * XP reasons, scheduled banners, grand prizes, season snapshots, and prize fulfillment records are
 * stored exclusively in Supabase Postgres.
 */
import { csvRow } from "../../lib/csv";
import {
  ALL_XP_REASONS,
  matchPrizeForRank,
  normalizeLeaderboardConfig,
  toPublicLeaderboardConfig,
  xpReasonLabel,
  type LeaderboardAdminOverview,
  type LeaderboardAdminStanding,
  type LeaderboardAnomaly,
  type LeaderboardAuditEntry,
  type LeaderboardConfig,
  type LeaderboardHistogramBucket,
  type LeaderboardMover,
  type LeaderboardPrizeAward,
  type LeaderboardRangeDays,
  type LeaderboardReasonBreakdown,
  type LeaderboardRulesPreview,
  type LeaderboardSnapshot,
  type LeaderboardSnapshotStudent,
  type LeaderboardSnapshotUniversity,
  type LeaderboardStandingsPage,
  type LeaderboardStudentDetail,
  type LeaderboardTrendPoint,
  type LeaderboardUniversityStat,
  type PrizeAwardStatus,
  type PublicHallOfFameSnapshot,
  type PublicLeaderboardConfig,
  type StandingsStatusFilter,
} from "../../lib/leaderboard-config";
import { addisDate, periodBounds, type LeaderboardCadence } from "../../lib/leaderboard-period";
import { formatStudyTime } from "../../lib/leaderboard-store";
import { ApiError, roleCan } from "../../lib/platform/constants";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { getDb, q, q1, run, tx } from "../db/client.server";
import { enforceRate } from "../security/ratelimit.server";
import { audit, listAudit } from "./audit.server";
import { balanceOf, credit, lockUser, withdrawableBalanceOf } from "./ledger.server";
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
         coalesce(x.xp, 0) <> 0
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

function buildAdminStandings(
  rows: RawRankRow[],
  cfg: LeaderboardConfig,
): LeaderboardAdminStanding[] {
  const excludedSet = new Set(cfg.excludedUserIds);
  let nextRank = 1;
  return rows.map((row) => {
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
      department: (row.department ?? "").trim(),
      xp: Number(row.xp),
      seconds: Number(row.seconds),
      isTest: Boolean(row.is_test),
      isExcluded: excludedSet.has(row.id),
      eligible,
      ineligibleReason,
    };
  });
}

function filterAdminStandings(
  standings: LeaderboardAdminStanding[],
  search: string,
  status: StandingsStatusFilter,
): LeaderboardAdminStanding[] {
  const needle = search.trim().toLowerCase();
  return standings.filter((s) => {
    if (status === "eligible" && !s.eligible) return false;
    if (status === "excluded" && !s.isExcluded) return false;
    if (status === "test" && !s.isTest) return false;
    if (status === "ineligible" && s.eligible) return false;
    if (status === "missing_uni" && s.university.length > 0) return false;
    if (status === "missing_dept" && s.department.length > 0) return false;
    if (!needle) return true;
    return (
      s.name.toLowerCase().includes(needle) ||
      s.email.toLowerCase().includes(needle) ||
      s.university.toLowerCase().includes(needle) ||
      s.department.toLowerCase().includes(needle)
    );
  });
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
  aroundMe: BoardStudent[];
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
      aroundMe: [],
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
    .filter(([, members]) => members.length >= cfg.minUniversityStudents)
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
  const meIndex = all.findIndex((s) => s.isYou);
  const me = meIndex >= 0 ? all[meIndex] : null;
  const aroundMe =
    meIndex >= effectiveLimit
      ? all.slice(Math.max(0, meIndex - 3), Math.min(all.length, meIndex + 4))
      : [];

  return {
    enabled: cfg.enabled,
    students: all.slice(0, effectiveLimit),
    me,
    aroundMe,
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

function buildXpHistogram(xpList: number[]): LeaderboardHistogramBucket[] {
  const buckets: [string, number, number][] = [
    ["1–99", 1, 99],
    ["100–499", 100, 499],
    ["500–999", 500, 999],
    ["1k–2.4k", 1000, 2499],
    ["2.5k+", 2500, Number.MAX_SAFE_INTEGER],
  ];
  return buckets.map(([label, min, max]) => ({
    label,
    count: xpList.filter((xp) => xp >= min && xp <= max).length,
  }));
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
  const reasons = cfg.countedReasons;
  const bounds = addisDayBounds(rangeDays, now);

  const candidateRows = await fetchCandidateRows(period, cfg, true);
  const standings = buildAdminStandings(candidateRows, cfg);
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

  // University stats from eligible students.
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

  // Consistent eligibility filters across every analytics query (matches public rankings).
  const filterTestSql = cfg.excludeTestAccounts ? `and coalesce(u.is_test, false) = false` : ``;
  const filterStaffSql = cfg.excludeStaff ? `and u.role = 'student'` : ``;
  const activeUserSql = `and u.status = 'active' and not (u.id::text = any($4::text[])) ${filterTestSql} ${filterStaffSql}`;

  const dailyXpRows = await q<{
    day: string;
    xp_earned: number;
    active_earners: number;
    exam_pass_xp: number;
    reading_xp: number;
    referral_xp: number;
    other_xp: number;
    debited_xp: number;
  }>(
    `select to_char(((l.created_at + interval '3 hours') at time zone 'UTC')::date, 'YYYY-MM-DD') as day,
            coalesce(sum(l.amount), 0)::int as xp_earned,
            count(distinct l.user_id)::int as active_earners,
            coalesce(sum(l.amount) filter (where l.reason = 'exam_pass' and l.amount > 0), 0)::int as exam_pass_xp,
            coalesce(sum(l.amount) filter (where l.reason = 'reading' and l.amount > 0), 0)::int as reading_xp,
            coalesce(sum(l.amount) filter (where l.reason like 'referral%' and l.amount > 0), 0)::int as referral_xp,
            coalesce(sum(l.amount) filter (
              where l.reason <> 'exam_pass'
                and l.reason <> 'reading'
                and l.reason not like 'referral%'
                and l.amount > 0
            ), 0)::int as other_xp,
            coalesce(sum(abs(l.amount)) filter (where l.amount < 0), 0)::int as debited_xp
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.created_at < $2
        and l.reason = any($3::text[])
        ${activeUserSql}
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
        and u.status = 'active'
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
      examPassXp: Math.max(0, Number(x?.exam_pass_xp ?? 0)),
      readingXp: Math.max(0, Number(x?.reading_xp ?? 0)),
      referralXp: Math.max(0, Number(x?.referral_xp ?? 0)),
      otherXp: Math.max(0, Number(x?.other_xp ?? 0)),
      debitedXp: Math.max(0, Number(x?.debited_xp ?? 0)),
    };
  });

  // Period-over-period KPI totals (current `rangeDays` vs previous `rangeDays`).
  const currAgg = await q1<{ xp: number; earners: number }>(
    `select coalesce(sum(l.amount), 0)::int as xp,
            count(distinct l.user_id)::int as earners
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.created_at < $2
        and l.reason = any($3::text[])
        ${activeUserSql}`,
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
        ${activeUserSql}`,
    [bounds.prevStart.toISOString(), bounds.start.toISOString(), reasons, cfg.excludedUserIds],
  );
  const currRead = await q1<{ seconds: number }>(
    `select coalesce(sum(r.seconds), 0)::int as seconds
       from reading_days r
       join users u on u.id = r.user_id
      where r.day >= $1::date
        and r.day <= $2::date
        and u.status = 'active'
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
        and u.status = 'active'
        and not (u.id::text = any($3::text[]))
        ${filterTestSql}
        ${filterStaffSql}`,
    [bounds.prevStartDay, bounds.startDay, cfg.excludedUserIds],
  );

  // XP reason breakdown (now consistently filters active, non-excluded, non-test, non-staff users!).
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
        and u.status = 'active'
        and not (u.id::text = any($3::text[]))
        ${filterTestSql}
        ${filterStaffSql}
      group by l.reason
      order by total_abs desc`,
    [bounds.start.toISOString(), bounds.end.toISOString(), cfg.excludedUserIds],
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

  // Top gainers respect `rangeDays` (current `rangeDays` vs previous `rangeDays`).
  const moverRows = await q<{
    id: string;
    name: string;
    university: string | null;
    curr_xp: number;
    prev_xp: number;
  }>(
    `select u.id, u.name, u.university,
            coalesce(sum(l.amount) filter (where l.created_at >= $2 and l.created_at < $3), 0)::int as curr_xp,
            coalesce(sum(l.amount) filter (where l.created_at >= $1 and l.created_at < $2), 0)::int as prev_xp
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.created_at < $3
        and l.reason = any($4::text[])
        and u.status = 'active'
        and not (u.id::text = any($5::text[]))
        ${filterTestSql}
        ${filterStaffSql}
      group by u.id, u.name, u.university
     having coalesce(sum(l.amount) filter (where l.created_at >= $2 and l.created_at < $3), 0) > 0
      order by (coalesce(sum(l.amount) filter (where l.created_at >= $2 and l.created_at < $3), 0)
              - coalesce(sum(l.amount) filter (where l.created_at >= $1 and l.created_at < $2), 0)) desc,
               curr_xp desc
      limit 10`,
    [
      bounds.prevStart.toISOString(),
      bounds.start.toISOString(),
      bounds.end.toISOString(),
      reasons,
      cfg.excludedUserIds,
    ],
  );
  const periodXpByUser = new Map(standings.map((s) => [s.id, s.xp]));
  const topMovers: LeaderboardMover[] = moverRows.map((m) => ({
    id: m.id,
    name: m.name,
    university: (m.university ?? "").trim(),
    currentXp: Number(m.curr_xp),
    prevXp: Number(m.prev_xp),
    deltaXp: Number(m.curr_xp) - Number(m.prev_xp),
    totalPeriodXp: periodXpByUser.get(m.id) ?? 0,
  }));

  // Anomaly & duplicate-account detection.
  const anomalies: LeaderboardAnomaly[] = [];
  const nameGroups = new Map<string, LeaderboardAdminStanding[]>();
  for (const s of eligibleStandings) {
    const key = s.name.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key) continue;
    const list = nameGroups.get(key);
    if (list) list.push(s);
    else nameGroups.set(key, [s]);
  }
  for (const [, group] of nameGroups) {
    if (group.length >= 2) {
      for (const s of group) {
        anomalies.push({
          kind: "duplicate_name",
          severity: "high",
          userId: s.id,
          userName: s.name,
          university: s.university,
          detail: `${group.length} ranked accounts share the name "${s.name}"`,
          value: group.length,
        });
      }
    }
  }
  const spikeThreshold = Math.max(500, medianXp * 3);
  const spikeRows = await q<{
    id: string;
    name: string;
    university: string | null;
    day_xp: number;
    day: string;
  }>(
    `select u.id, u.name, u.university,
            to_char(((l.created_at + interval '3 hours') at time zone 'UTC')::date, 'YYYY-MM-DD') as day,
            coalesce(sum(l.amount), 0)::int as day_xp
       from xp_ledger l
       join users u on u.id = l.user_id
      where l.created_at >= $1
        and l.amount > 0
        and l.reason = any($2::text[])
        and u.status = 'active'
        and not (u.id::text = any($3::text[]))
        ${filterTestSql}
        ${filterStaffSql}
      group by u.id, u.name, u.university, day
     having coalesce(sum(l.amount), 0) >= $4
      order by day_xp desc
      limit 15`,
    [
      new Date(now.getTime() - 7 * DAY_MS).toISOString(),
      reasons,
      cfg.excludedUserIds,
      spikeThreshold,
    ],
  );
  for (const sp of spikeRows) {
    anomalies.push({
      kind: "xp_spike",
      severity: sp.day_xp >= spikeThreshold * 2 ? "high" : "medium",
      userId: sp.id,
      userName: sp.name,
      university: (sp.university ?? "").trim(),
      detail: `Earned +${Number(sp.day_xp).toLocaleString()} XP on ${sp.day}`,
      value: Number(sp.day_xp),
    });
  }
  for (const s of eligibleStandings.slice(0, 20)) {
    if (!s.university) {
      anomalies.push({
        kind: "missing_university",
        severity: "low",
        userId: s.id,
        userName: s.name,
        university: "",
        detail: `Ranked #${s.rank} without a university set`,
        value: s.xp,
      });
    }
  }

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
      anomaliesCount: anomalies.length,
    },
    dailyTrends,
    xpHistogram: buildXpHistogram(xpValues),
    reasonBreakdown,
    universities,
    topMovers,
    anomalies,
    availableReasons: [...ALL_XP_REASONS],
  };
}

/** Server-side search, filter, sort, and pagination with NO 500-row cap. */
export async function adminLeaderboardStandings(
  ctx: Ctx,
  input: {
    period?: LeaderboardCadence;
    search?: string;
    status?: StandingsStatusFilter;
    page?: number;
    pageSize?: number;
    sortBy?: "rank" | "xp" | "seconds" | "name";
    sortDir?: "asc" | "desc";
  } = {},
): Promise<LeaderboardStandingsPage> {
  requirePerm(ctx, "settings.manage");
  const period: LeaderboardCadence = input.period ?? "weekly";
  const cfg = await getLeaderboardConfig();
  const rows = await fetchCandidateRows(period, cfg, true);
  const all = buildAdminStandings(rows, cfg);
  const filtered = filterAdminStandings(all, input.search ?? "", input.status ?? "all");

  const sortBy = input.sortBy ?? "rank";
  const dir = input.sortDir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    if (sortBy === "name") return a.name.localeCompare(b.name) * dir;
    if (sortBy === "xp") return (a.xp - b.xp) * dir;
    if (sortBy === "seconds") return (a.seconds - b.seconds) * dir;
    const ar = a.rank ?? Number.MAX_SAFE_INTEGER;
    const br = b.rank ?? Number.MAX_SAFE_INTEGER;
    if (ar !== br) return (ar - br) * (input.sortDir === "desc" ? -1 : 1);
    return b.xp - a.xp;
  });

  const pageSize = Math.max(5, Math.min(100, input.pageSize ?? 25));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.max(1, Math.min(pageCount, input.page ?? 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total: filtered.length,
    page,
    pageSize,
    pageCount,
  };
}

export async function adminExportLeaderboardCsv(
  ctx: Ctx,
  input: { period?: LeaderboardCadence; search?: string; status?: StandingsStatusFilter } = {},
): Promise<{ filename: string; csv: string; rowCount: number }> {
  requirePerm(ctx, "settings.manage");
  const period: LeaderboardCadence = input.period ?? "weekly";
  const cfg = await getLeaderboardConfig();
  const rows = await fetchCandidateRows(period, cfg, true);
  const filtered = filterAdminStandings(
    buildAdminStandings(rows, cfg),
    input.search ?? "",
    input.status ?? "all",
  );
  const header = csvRow([
    "Rank",
    "Name",
    "Email",
    "University",
    "Department",
    "Role",
    "Status",
    "XP",
    "Reading Seconds",
    "Reading Time",
    "Test Account",
    "Hidden By Admin",
    "Eligible",
    "Note",
  ]);
  const lines = filtered.map((s) =>
    csvRow([
      s.rank ?? "",
      s.name,
      s.email,
      s.university,
      s.department,
      s.role,
      s.status,
      s.xp,
      s.seconds,
      formatStudyTime(s.seconds),
      s.isTest ? "yes" : "no",
      s.isExcluded ? "yes" : "no",
      s.eligible ? "yes" : "no",
      s.ineligibleReason ?? "",
    ]),
  );
  return {
    filename: `study2earn-leaderboard-${period}-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: [header, ...lines].join("\n"),
    rowCount: filtered.length,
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
    tracks: patch.tracks ?? current.tracks,
    countedReasons: patch.countedReasons ?? current.countedReasons,
    excludedUserIds: patch.excludedUserIds ?? current.excludedUserIds,
  });

  await setSetting("leaderboard.config", merged, actor.id);
  await audit(
    ctx,
    "leaderboard.config.update",
    { type: "setting", id: "leaderboard.config" },
    `Updated leaderboard settings (enabled=${merged.enabled}, maxRows=${merged.maxRows}, minXp=${merged.minXpToRank}, minUni=${merged.minUniversityStudents}, prizes=${merged.prizes.prizes.length})`,
    {
      enabled: merged.enabled,
      maxRows: merged.maxRows,
      minXpToRank: merged.minXpToRank,
      minReadingSecondsToRank: merged.minReadingSecondsToRank,
      minUniversityStudents: merged.minUniversityStudents,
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

export async function adminBulkLeaderboardUsers(
  ctx: Ctx,
  input: { userIds: string[]; action: "exclude" | "include" | "mark_test" | "unmark_test" },
): Promise<{ updated: number; config: LeaderboardConfig }> {
  const actor = requirePerm(ctx, "settings.manage");
  const ids = [...new Set(input.userIds)];
  const current = await getLeaderboardConfig();
  let nextCfg = current;
  let updated = 0;

  if (input.action === "exclude" || input.action === "include") {
    const excludedSet = new Set(current.excludedUserIds);
    for (const id of ids) {
      if (input.action === "exclude") excludedSet.add(id);
      else excludedSet.delete(id);
      updated++;
    }
    nextCfg = normalizeLeaderboardConfig({ ...current, excludedUserIds: [...excludedSet] });
    await tx(async (db) => {
      await db.query(
        `insert into site_settings (key, value, updated_by, updated_at)
         values ('leaderboard.config', $1::jsonb, $2, now())
         on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
        [JSON.stringify(nextCfg), actor.id],
      );
      await audit(
        ctx,
        `leaderboard.bulk.${input.action}`,
        { type: "setting", id: "leaderboard.config" },
        `Bulk ${input.action} on ${updated} account(s)`,
        { action: input.action, count: updated, userIds: ids.slice(0, 50) },
        db,
      );
    });
    const { dropCachedSetting } = await import("./settings.server");
    dropCachedSetting("leaderboard.config");
  } else {
    const flag = input.action === "mark_test";
    await tx(async (db) => {
      const res = await db.query<{ id: string }>(
        `update users set is_test = $1 where id::text = any($2::text[]) returning id`,
        [flag, ids],
      );
      updated = res.rows.length;
      await audit(
        ctx,
        `leaderboard.bulk.${input.action}`,
        { type: "setting", id: "leaderboard.config" },
        `Bulk ${input.action} on ${updated} account(s)`,
        { action: input.action, count: updated, userIds: ids.slice(0, 50) },
        db,
      );
    });
  }

  return { updated, config: nextCfg };
}

export async function adminLeaderboardStudentDetail(
  ctx: Ctx,
  input: { userId: string; period?: LeaderboardCadence },
): Promise<LeaderboardStudentDetail> {
  requirePerm(ctx, "settings.manage");
  const period: LeaderboardCadence = input.period ?? "weekly";
  const cfg = await getLeaderboardConfig();
  const excludedSet = new Set(cfg.excludedUserIds);
  const countedSet = new Set(cfg.countedReasons);

  const u = await q1<{
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
    university: string | null;
    department: string | null;
    created_at: Date | string;
    is_test: boolean;
  }>(
    `select id, name, email, role, status, university, department, created_at,
            coalesce(is_test, false) as is_test
       from users where id = $1`,
    [input.userId],
  );
  if (!u) throw new ApiError(404, "not_found", "Student not found.");

  const db = await getDb();
  const [
    balance,
    withdrawableBalance,
    standingsRows,
    reasonRows,
    withheldRows,
    dupRows,
    dailyRows,
  ] = await Promise.all([
    balanceOf(db, u.id),
    withdrawableBalanceOf(db, u.id),
    fetchCandidateRows(period, cfg, true),
    q<{ reason: string; net_xp: number; events: number }>(
      `select reason, coalesce(sum(amount), 0)::int as net_xp, count(*)::int as events
           from xp_ledger where user_id = $1 group by reason order by abs(sum(amount)) desc`,
      [u.id],
    ),
    q<{
      id: string;
      course_id: string;
      chapter_id: string;
      score: number;
      xp_reason: string;
      submitted_at: Date | string;
    }>(
      `select id, course_id, chapter_id, coalesce(score, 0)::int as score,
                coalesce(xp_reason, '') as xp_reason, submitted_at
           from mock_exam_attempts
          where user_id = $1 and xp_reason in ('too_fast', 'tab_switches')
          order by submitted_at desc limit 20`,
      [u.id],
    ),
    q<{ id: string; name: string; email: string; university: string | null; status: string }>(
      `select id, name, email, university, status from users
          where id <> $1 and lower(trim(name)) = lower(trim($2))
          order by created_at desc limit 10`,
      [u.id, u.name],
    ),
    q<{ day: string; xp: number }>(
      `select to_char(((created_at + interval '3 hours') at time zone 'UTC')::date, 'YYYY-MM-DD') as day,
                coalesce(sum(amount), 0)::int as xp
           from xp_ledger
          where user_id = $1 and created_at >= now() - interval '30 days' and amount > 0
          group by 1 order by 1`,
      [u.id],
    ),
  ]);

  const standing = buildAdminStandings(standingsRows, cfg).find((s) => s.id === u.id);

  return {
    user: {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.status,
      university: (u.university ?? "").trim(),
      department: (u.department ?? "").trim(),
      createdAt: new Date(u.created_at).toISOString(),
      isTest: Boolean(u.is_test),
      isExcluded: excludedSet.has(u.id),
    },
    balance,
    withdrawableBalance,
    periodXp: standing?.xp ?? 0,
    periodSeconds: standing?.seconds ?? 0,
    rank: standing?.rank ?? null,
    reasons: reasonRows.map((r) => ({
      reason: r.reason,
      label: xpReasonLabel(r.reason),
      netXp: Number(r.net_xp),
      events: Number(r.events),
      counted: countedSet.has(r.reason),
    })),
    withheldExams: withheldRows.map((w) => ({
      id: w.id,
      courseId: w.course_id,
      chapterId: w.chapter_id,
      score: Number(w.score),
      reason: w.xp_reason,
      at: new Date(w.submitted_at).toISOString(),
    })),
    duplicateAccounts: dupRows.map((d) => ({
      id: d.id,
      name: d.name,
      email: d.email,
      university: (d.university ?? "").trim(),
      status: d.status,
    })),
    recentDailyXp: dailyRows.map((d) => ({
      day: d.day,
      label: shortDayLabel(d.day),
      xp: Number(d.xp),
    })),
  };
}

export async function adminPreviewLeaderboardRules(
  ctx: Ctx,
  input: { period?: LeaderboardCadence; patch: Partial<LeaderboardConfig> },
): Promise<LeaderboardRulesPreview> {
  requirePerm(ctx, "settings.manage");
  const period: LeaderboardCadence = input.period ?? "weekly";
  const currentCfg = await getLeaderboardConfig();
  const projectedCfg = normalizeLeaderboardConfig({
    ...currentCfg,
    ...input.patch,
    visiblePeriods: input.patch.visiblePeriods
      ? { ...currentCfg.visiblePeriods, ...input.patch.visiblePeriods }
      : currentCfg.visiblePeriods,
    countedReasons: input.patch.countedReasons ?? currentCfg.countedReasons,
    excludedUserIds: input.patch.excludedUserIds ?? currentCfg.excludedUserIds,
  });

  const [currRows, projRows] = await Promise.all([
    fetchCandidateRows(period, currentCfg, false),
    fetchCandidateRows(period, projectedCfg, false),
  ]);
  const currExcluded = new Set(currentCfg.excludedUserIds);
  const projExcluded = new Set(projectedCfg.excludedUserIds);

  const currEligible = currRows.filter(
    (r) => evaluateEligibility(r, currentCfg, currExcluded) === null,
  );
  const projEligible = projRows.filter(
    (r) => evaluateEligibility(r, projectedCfg, projExcluded) === null,
  );

  const currIds = new Set(currEligible.map((r) => r.id));
  const projIds = new Set(projEligible.map((r) => r.id));
  let enteredCount = 0;
  let droppedCount = 0;
  for (const id of projIds) if (!currIds.has(id)) enteredCount++;
  for (const id of currIds) if (!projIds.has(id)) droppedCount++;

  const countUnis = (list: RawRankRow[], minStudents: number) => {
    const m = new Map<string, number>();
    for (const r of list) {
      const uni = (r.university ?? "").trim().toLowerCase();
      if (!uni) continue;
      m.set(uni, (m.get(uni) ?? 0) + 1);
    }
    return [...m.values()].filter((c) => c >= minStudents).length;
  };

  const currRankMap = new Map(currEligible.map((r, i) => [r.id, i + 1]));

  return {
    currentCount: currEligible.length,
    projectedCount: projEligible.length,
    enteredCount,
    droppedCount,
    currentTop3: currEligible
      .slice(0, 3)
      .map((r) => ({ id: r.id, name: r.name, xp: Number(r.xp) })),
    projectedTop3: projEligible
      .slice(0, 3)
      .map((r) => ({ id: r.id, name: r.name, xp: Number(r.xp) })),
    currentTop10: currEligible
      .slice(0, 10)
      .map((r, i) => ({ id: r.id, rank: i + 1, name: r.name, xp: Number(r.xp) })),
    projectedTop10: projEligible.slice(0, 10).map((r, i) => ({
      id: r.id,
      rank: i + 1,
      prevRank: currRankMap.get(r.id) ?? null,
      name: r.name,
      xp: Number(r.xp),
    })),
    currentUniversitiesCount: countUnis(currEligible, currentCfg.minUniversityStudents),
    projectedUniversitiesCount: countUnis(projEligible, projectedCfg.minUniversityStudents),
  };
}

export async function adminLeaderboardAudit(
  ctx: Ctx,
  input: {
    page?: number;
    pageSize?: number;
    action?: "all" | "config" | "user" | "bulk" | "snapshot" | "prize";
  } = {},
): Promise<{
  items: LeaderboardAuditEntry[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}> {
  requirePerm(ctx, "settings.manage");
  const prefix =
    input.action && input.action !== "all" ? `leaderboard.${input.action}.` : "leaderboard.";
  const res = await listAudit({
    action: prefix,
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

export async function adminListLeaderboardSnapshots(ctx: Ctx): Promise<LeaderboardSnapshot[]> {
  requirePerm(ctx, "settings.manage");
  const [snapRows, awardRows] = await Promise.all([
    q<{
      id: string;
      period: LeaderboardCadence;
      label: string;
      period_start: Date | string;
      period_end: Date | string;
      top_students: LeaderboardSnapshotStudent[];
      top_universities: LeaderboardSnapshotUniversity[];
      total_ranked: number;
      created_at: Date | string;
    }>(
      `select id, period, label, period_start, period_end, top_students, top_universities, total_ranked, created_at
         from leaderboard_snapshots order by created_at desc limit 40`,
    ),
    q<{
      id: string;
      snapshot_id: string;
      user_id: string | null;
      rank: number;
      user_name: string;
      university: string;
      xp: number;
      prize_label: string;
      prize_title: string;
      status: PrizeAwardStatus;
      xp_bonus: number;
      xp_bonus_granted_at: Date | string | null;
      reference: string;
      notes: string;
      updated_at: Date | string;
    }>(
      `select id, snapshot_id, user_id, rank, user_name, university, xp, prize_label, prize_title, status,
              coalesce(xp_bonus, 0)::int as xp_bonus, xp_bonus_granted_at, reference, notes, updated_at
         from leaderboard_prize_awards order by rank asc`,
    ),
  ]);

  const awardsBySnap = new Map<string, LeaderboardPrizeAward[]>();
  for (const a of awardRows) {
    const mapped: LeaderboardPrizeAward = {
      id: a.id,
      snapshotId: a.snapshot_id,
      userId: a.user_id,
      rank: Number(a.rank),
      userName: a.user_name,
      university: a.university,
      xp: Number(a.xp),
      prizeLabel: a.prize_label,
      prizeTitle: a.prize_title,
      status: a.status,
      xpBonus: Number(a.xp_bonus ?? 0),
      xpBonusGrantedAt: a.xp_bonus_granted_at
        ? new Date(a.xp_bonus_granted_at).toISOString()
        : null,
      reference: a.reference,
      notes: a.notes,
      updatedAt: new Date(a.updated_at).toISOString(),
    };
    const list = awardsBySnap.get(a.snapshot_id);
    if (list) list.push(mapped);
    else awardsBySnap.set(a.snapshot_id, [mapped]);
  }

  return snapRows.map((s) => ({
    id: s.id,
    period: s.period,
    label: s.label,
    periodStart: new Date(s.period_start).toISOString(),
    periodEnd: new Date(s.period_end).toISOString(),
    totalRanked: Number(s.total_ranked),
    topStudents: Array.isArray(s.top_students) ? s.top_students : [],
    topUniversities: Array.isArray(s.top_universities) ? s.top_universities : [],
    awards: awardsBySnap.get(s.id) ?? [],
    createdAt: new Date(s.created_at).toISOString(),
  }));
}

export async function adminCreateLeaderboardSnapshot(
  ctx: Ctx,
  input: { period: LeaderboardCadence; label: string; topN?: number },
): Promise<LeaderboardSnapshot> {
  const actor = requirePerm(ctx, "settings.manage");
  const cfg = await getLeaderboardConfig();
  const { start, end } = periodBounds(input.period);
  const topN = Math.max(3, Math.min(50, input.topN ?? 10));

  const rows = await fetchCandidateRows(input.period, cfg, false);
  const excludedSet = new Set(cfg.excludedUserIds);
  const eligible = rows.filter((r) => evaluateEligibility(r, cfg, excludedSet) === null);

  const topStudents: LeaderboardSnapshotStudent[] = eligible.slice(0, topN).map((r, i) => ({
    id: r.id,
    rank: i + 1,
    name: r.name,
    university: (r.university ?? "").trim(),
    department: (r.department ?? "").trim(),
    xp: Number(r.xp),
    seconds: Number(r.seconds),
  }));

  const uniRows = await q<{ name: string; city: string | null }>(
    `select name, city from universities`,
  );
  const cities = new Map(uniRows.map((u) => [u.name.toLowerCase(), u.city ?? ""]));
  const byUni = new Map<string, typeof eligible>();
  for (const r of eligible) {
    const u = (r.university ?? "").trim();
    if (!u) continue;
    const key = u.toLowerCase();
    const list = byUni.get(key);
    if (list) list.push(r);
    else byUni.set(key, [r]);
  }
  const topUniversities: LeaderboardSnapshotUniversity[] = [...byUni.entries()]
    .filter(([, members]) => members.length >= cfg.minUniversityStudents)
    .map(([key, members]) => {
      const totalXp = members.reduce((sum, m) => sum + Number(m.xp), 0);
      return {
        name: (members[0].university ?? "").trim(),
        city: cities.get(key) ?? "",
        students: members.length,
        totalXp,
        avgXp: Math.round(totalXp / members.length),
        topStudent: members[0].name,
      };
    })
    .sort((a, b) => b.totalXp - a.totalXp || a.name.localeCompare(b.name))
    .slice(0, 20)
    .map((u, i) => ({ rank: i + 1, ...u }));

  let inserted: { id: string; created_at: Date | string } | null = null;
  try {
    inserted = await q1<{ id: string; created_at: Date | string }>(
      `insert into leaderboard_snapshots
         (period, label, period_start, period_end, config_snapshot, top_students, top_universities, total_ranked, created_by)
       values ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8, $9)
       returning id, created_at`,
      [
        input.period,
        input.label,
        start.toISOString(),
        end.toISOString(),
        JSON.stringify(cfg),
        JSON.stringify(topStudents),
        JSON.stringify(topUniversities),
        eligible.length,
        actor.id,
      ],
    );
  } catch (err) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      throw new ApiError(
        409,
        "duplicate_snapshot",
        `A ${input.period} snapshot named "${input.label}" already exists.`,
      );
    }
    throw err;
  }
  if (!inserted) throw new ApiError(500, "db_error", "Could not create season snapshot.");

  const awards: LeaderboardPrizeAward[] = [];
  for (const s of topStudents) {
    const matchedPrize = matchPrizeForRank(cfg.prizes.prizes, s.rank);
    if (!matchedPrize) continue;
    const awardRow = await q1<{ id: string; updated_at: Date | string }>(
      `insert into leaderboard_prize_awards
         (snapshot_id, user_id, rank, user_name, university, xp, prize_label, prize_title, status, updated_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9)
       on conflict (snapshot_id, rank) do nothing
       returning id, updated_at`,
      [
        inserted.id,
        s.id,
        s.rank,
        s.name,
        s.university,
        s.xp,
        matchedPrize.rankLabel,
        matchedPrize.title,
        actor.id,
      ],
    );
    if (awardRow) {
      awards.push({
        id: awardRow.id,
        snapshotId: inserted.id,
        userId: s.id,
        rank: s.rank,
        userName: s.name,
        university: s.university,
        xp: s.xp,
        prizeLabel: matchedPrize.rankLabel,
        prizeTitle: matchedPrize.title,
        status: "pending",
        xpBonus: 0,
        xpBonusGrantedAt: null,
        reference: "",
        notes: "",
        updatedAt: new Date(awardRow.updated_at).toISOString(),
      });
    }
  }

  await audit(
    ctx,
    "leaderboard.snapshot.create",
    { type: "leaderboard_snapshot", id: inserted.id },
    `Frozen ${input.period} snapshot "${input.label}" (${eligible.length} ranked, ${awards.length} prize awards)`,
    {
      period: input.period,
      label: input.label,
      totalRanked: eligible.length,
      awards: awards.length,
    },
  );

  return {
    id: inserted.id,
    period: input.period,
    label: input.label,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    totalRanked: eligible.length,
    topStudents,
    topUniversities,
    awards,
    createdAt: new Date(inserted.created_at).toISOString(),
  };
}

export async function adminUpdatePrizeAward(
  ctx: Ctx,
  input: { awardId: string; status: PrizeAwardStatus; reference?: string; notes?: string },
): Promise<LeaderboardPrizeAward> {
  const actor = requirePerm(ctx, "settings.manage");
  const updated = await q1<{
    id: string;
    snapshot_id: string;
    user_id: string | null;
    rank: number;
    user_name: string;
    university: string;
    xp: number;
    prize_label: string;
    prize_title: string;
    status: PrizeAwardStatus;
    xp_bonus: number;
    xp_bonus_granted_at: Date | string | null;
    reference: string;
    notes: string;
    updated_at: Date | string;
  }>(
    `update leaderboard_prize_awards
        set status = $2,
            reference = coalesce($3, reference),
            notes = coalesce($4, notes),
            updated_by = $5,
            updated_at = now()
      where id = $1
      returning id, snapshot_id, user_id, rank, user_name, university, xp, prize_label, prize_title, status,
                coalesce(xp_bonus, 0)::int as xp_bonus, xp_bonus_granted_at, reference, notes, updated_at`,
    [
      input.awardId,
      input.status,
      input.reference !== undefined ? input.reference : null,
      input.notes !== undefined ? input.notes : null,
      actor.id,
    ],
  );
  if (!updated) throw new ApiError(404, "not_found", "Prize award record not found.");

  await audit(
    ctx,
    "leaderboard.prize.update",
    { type: "leaderboard_prize_award", id: updated.id },
    `Updated #${updated.rank} ${updated.user_name} prize (${updated.prize_title}) → ${updated.status}`,
    { status: updated.status, reference: updated.reference },
  );

  return {
    id: updated.id,
    snapshotId: updated.snapshot_id,
    userId: updated.user_id,
    rank: Number(updated.rank),
    userName: updated.user_name,
    university: updated.university,
    xp: Number(updated.xp),
    prizeLabel: updated.prize_label,
    prizeTitle: updated.prize_title,
    status: updated.status,
    xpBonus: Number(updated.xp_bonus ?? 0),
    xpBonusGrantedAt: updated.xp_bonus_granted_at
      ? new Date(updated.xp_bonus_granted_at).toISOString()
      : null,
    reference: updated.reference,
    notes: updated.notes,
    updatedAt: new Date(updated.updated_at).toISOString(),
  };
}

/**
 * Idempotently grant non-withdrawable bonus XP for a frozen season prize award.
 * Uses `lb-award:<awardId>` as the `xp_ledger` reference ID inside a transaction so duplicate
 * clicks can never double-credit.
 */
export async function adminAwardSnapshotBonus(
  ctx: Ctx,
  input: { awardId: string; amount: number },
): Promise<{ alreadyGranted: boolean; balance: number; xpBonus: number }> {
  requirePerm(ctx, "settings.manage");
  const actor = requirePerm(ctx, "users.manage");
  const amount = Math.round(Number(input.amount));
  if (!Number.isInteger(amount) || amount < 1) {
    throw new ApiError(400, "bad_amount", "Bonus XP must be a positive whole number.");
  }

  const refKey = `lb-award:${input.awardId}`;
  const result = await tx(async (db) => {
    const awardRes = await db.query<{
      id: string;
      user_id: string | null;
      rank: number;
      user_name: string;
      prize_title: string;
      xp_bonus: number;
      xp_bonus_granted_at: Date | string | null;
    }>(
      `select id, user_id, rank, user_name, prize_title, coalesce(xp_bonus, 0)::int as xp_bonus, xp_bonus_granted_at
         from leaderboard_prize_awards where id = $1 for update`,
      [input.awardId],
    );
    const award = awardRes.rows[0];
    if (!award) throw new ApiError(404, "not_found", "Prize award record not found.");
    if (!award.user_id) {
      throw new ApiError(400, "no_user", "This winner account no longer exists.");
    }

    await lockUser(db, award.user_id);
    if (award.xp_bonus_granted_at) {
      return {
        alreadyGranted: true,
        balance: await balanceOf(db, award.user_id),
        xpBonus: Number(award.xp_bonus),
        userId: award.user_id,
        userName: award.user_name,
        rank: Number(award.rank),
        prizeTitle: award.prize_title,
      };
    }

    const row = await credit(
      db,
      award.user_id,
      amount,
      "admin_adjust",
      refKey,
      `Season prize bonus (#${award.rank}: ${award.prize_title})`,
      { withdrawable: false },
    );
    await db.query(
      `update leaderboard_prize_awards
          set xp_bonus = $2, xp_bonus_granted_at = coalesce(xp_bonus_granted_at, now()),
              updated_by = $3, updated_at = now()
        where id = $1`,
      [award.id, amount, actor.id],
    );
    return {
      alreadyGranted: row === null,
      balance: await balanceOf(db, award.user_id),
      xpBonus: amount,
      userId: award.user_id,
      userName: award.user_name,
      rank: Number(award.rank),
      prizeTitle: award.prize_title,
    };
  });

  if (!result.alreadyGranted) {
    await audit(
      ctx,
      "leaderboard.prize.bonus_xp",
      { type: "leaderboard_prize_award", id: input.awardId },
      `Granted +${result.xpBonus} non-withdrawable bonus XP to #${result.rank} ${result.userName}`,
      { userId: result.userId, amount: result.xpBonus, refKey },
    );
  }
  return {
    alreadyGranted: result.alreadyGranted,
    balance: result.balance,
    xpBonus: result.xpBonus,
  };
}

export async function adminRestoreSnapshotConfig(
  ctx: Ctx,
  input: { snapshotId: string },
): Promise<LeaderboardConfig> {
  const actor = requirePerm(ctx, "settings.manage");
  const snap = await q1<{ id: string; label: string; config_snapshot: unknown }>(
    `select id, label, config_snapshot from leaderboard_snapshots where id = $1`,
    [input.snapshotId],
  );
  if (!snap) throw new ApiError(404, "not_found", "Snapshot not found.");
  const restored = normalizeLeaderboardConfig(snap.config_snapshot);
  await setSetting("leaderboard.config", restored, actor.id);
  await audit(
    ctx,
    "leaderboard.config.restore",
    { type: "leaderboard_snapshot", id: snap.id },
    `Restored leaderboard config from snapshot "${snap.label}"`,
    { snapshotId: snap.id, label: snap.label },
  );
  return restored;
}

export async function adminDeleteLeaderboardSnapshot(
  ctx: Ctx,
  input: { snapshotId: string },
): Promise<{ deleted: true }> {
  requirePerm(ctx, "settings.manage");
  const snap = await q1<{ id: string; label: string }>(
    `delete from leaderboard_snapshots where id = $1 returning id, label`,
    [input.snapshotId],
  );
  if (!snap) throw new ApiError(404, "not_found", "Snapshot not found.");
  await audit(
    ctx,
    "leaderboard.snapshot.delete",
    { type: "leaderboard_snapshot", id: snap.id },
    `Deleted season snapshot "${snap.label}"`,
  );
  return { deleted: true };
}

/** Public Hall of Fame (no emails or internal config/notes). */
export async function leaderboardHallOfFame(): Promise<PublicHallOfFameSnapshot[]> {
  const cfg = await getLeaderboardConfig();
  if (!cfg.hallOfFameEnabled) return [];
  const [snapRows, awardRows] = await Promise.all([
    q<{
      id: string;
      period: LeaderboardCadence;
      label: string;
      period_start: Date | string;
      period_end: Date | string;
      top_students: LeaderboardSnapshotStudent[];
      top_universities: LeaderboardSnapshotUniversity[];
      total_ranked: number;
      created_at: Date | string;
    }>(
      `select id, period, label, period_start, period_end, top_students, top_universities, total_ranked, created_at
         from leaderboard_snapshots order by created_at desc limit 12`,
    ),
    q<{ snapshot_id: string; rank: number; prize_title: string }>(
      `select snapshot_id, rank, prize_title from leaderboard_prize_awards`,
    ),
  ]);
  const prizeMap = new Map<string, string>();
  for (const a of awardRows) {
    prizeMap.set(`${a.snapshot_id}:${a.rank}`, a.prize_title);
  }
  return snapRows.map((s) => ({
    id: s.id,
    period: s.period,
    label: s.label,
    periodStart: new Date(s.period_start).toISOString(),
    periodEnd: new Date(s.period_end).toISOString(),
    totalRanked: Number(s.total_ranked),
    topStudents: (Array.isArray(s.top_students) ? s.top_students : []).slice(0, 10).map((st) => ({
      rank: st.rank,
      name: st.name,
      university: st.university,
      xp: st.xp,
      seconds: st.seconds,
      prizeTitle: prizeMap.get(`${s.id}:${st.rank}`) ?? null,
    })),
    topUniversities: (Array.isArray(s.top_universities) ? s.top_universities : [])
      .slice(0, 5)
      .map((u) => ({
        rank: u.rank,
        name: u.name,
        students: u.students,
        totalXp: u.totalXp,
      })),
    createdAt: new Date(s.created_at).toISOString(),
  }));
}
