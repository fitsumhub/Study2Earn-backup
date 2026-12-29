/**
 * Server-backed Student Directory & Category Management.
 * Aggregates users, XP, reading time, exam performance, moderation restrictions, payouts,
 * and referrals in a single CTE query (zero N+1 queries).
 */
import { csvRow } from "../../lib/csv";
import { normalizeLeaderboardConfig } from "../../lib/leaderboard-config";
import type {
  StudentCategory,
  StudentCategoryCounts,
  StudentDirectoryRow,
  StudentsDirectoryPage,
  StudentsDirectoryQuery,
  StudentUniversityStat,
} from "../../lib/students-directory-types";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q } from "../db/client.server";
import { getSetting } from "./settings.server";

const DAY_MS = 86_400_000;
const CASHOUT_MIN_XP = 500;

type AggRow = {
  id: string;
  name: string;
  email: string;
  university: string | null;
  department: string | null;
  role: string;
  status: string;
  is_test: boolean;
  email_verified: boolean;
  premium_until: Date | string | null;
  created_at: Date | string;
  last_login_at: Date | string | null;
  withdrawal_frozen_until: Date | string | null;
  exam_banned_until: Date | string | null;
  comment_muted_until: Date | string | null;
  suspended_until: Date | string | null;
  xp_balance: number;
  withdrawable_xp: number;
  reading_seconds: number;
  exam_count: number;
  passed_exam_count: number;
  withheld_exam_count: number;
  active_strikes: number;
  warning_count: number;
  payout_total_etb: number;
  referral_count: number;
};

async function loadAllAggregatedStudents(): Promise<{
  rows: StudentDirectoryRow[];
  universities: string[];
  programs: string[];
  topUniversities: StudentUniversityStat[];
}> {
  const [rawRows, lbRaw] = await Promise.all([
    q<AggRow>(
      `with xp as (
         select user_id,
                coalesce(sum(amount), 0)::int as xp_balance,
                greatest(0, least(
                  coalesce(sum(amount), 0),
                  coalesce(sum(amount) filter (where is_withdrawable = true), 0)
                ))::int as withdrawable_xp
           from xp_ledger
          group by user_id
       ),
       rd as (
         select user_id, coalesce(sum(seconds), 0)::int as reading_seconds
           from reading_days
          group by user_id
       ),
       ex as (
         select user_id,
                count(*) filter (where submitted_at is not null and coalesce(xp_reason, '') <> 'abandoned')::int as exam_count,
                count(*) filter (where passed = true)::int as passed_exam_count,
                count(*) filter (where xp_reason in ('too_fast', 'tab_switches'))::int as withheld_exam_count
           from mock_exam_attempts
          where user_id is not null
          group by user_id
       ),
       st as (
         select user_id,
                count(*) filter (where resolved_at is null and severity in ('strike', 'suspension'))::int as active_strikes,
                count(*) filter (where resolved_at is null and severity = 'warning')::int as warning_count
           from moderation_strikes
          group by user_id
       ),
       wd as (
         select user_id, coalesce(sum(amount_etb) filter (where status in ('approved', 'paid')), 0)::int as payout_total_etb
           from withdrawals
          group by user_id
       ),
       rf as (
         select referrer_id as user_id, count(*) filter (where counted = true)::int as referral_count
           from referrals
          group by referrer_id
       )
       select u.id, u.name, u.email, u.university, u.department, u.role, u.status,
              coalesce(u.is_test, false) as is_test,
              coalesce(u.email_verified, false) as email_verified,
              u.premium_until, u.created_at, u.last_login_at,
              u.withdrawal_frozen_until, u.exam_banned_until, u.comment_muted_until, u.suspended_until,
              coalesce(xp.xp_balance, 0)::int as xp_balance,
              coalesce(xp.withdrawable_xp, 0)::int as withdrawable_xp,
              coalesce(rd.reading_seconds, 0)::int as reading_seconds,
              coalesce(ex.exam_count, 0)::int as exam_count,
              coalesce(ex.passed_exam_count, 0)::int as passed_exam_count,
              coalesce(ex.withheld_exam_count, 0)::int as withheld_exam_count,
              coalesce(st.active_strikes, 0)::int as active_strikes,
              coalesce(st.warning_count, 0)::int as warning_count,
              coalesce(wd.payout_total_etb, 0)::int as payout_total_etb,
              coalesce(rf.referral_count, 0)::int as referral_count
         from users u
         left join xp on xp.user_id = u.id
         left join rd on rd.user_id = u.id
         left join ex on ex.user_id = u.id
         left join st on st.user_id = u.id
         left join wd on wd.user_id = u.id
         left join rf on rf.user_id = u.id
        order by u.created_at desc
        limit 5000`,
    ),
    getSetting("leaderboard.config"),
  ]);

  const lbCfg = normalizeLeaderboardConfig(lbRaw);
  const excludedSet = new Set(lbCfg.excludedUserIds);

  const uniSet = new Set<string>();
  const progSet = new Set<string>();
  const uniStats = new Map<string, { name: string; students: number; totalXp: number }>();

  const rows: StudentDirectoryRow[] = rawRows.map((r) => {
    const uni = (r.university ?? "").trim();
    const prog = (r.department ?? "").trim();
    if (uni) uniSet.add(uni);
    if (prog) progSet.add(prog);
    const uniKey = uni ? uni.toLowerCase() : "__missing__";
    const bucket = uniStats.get(uniKey) ?? {
      name: uni || "University not set",
      students: 0,
      totalXp: 0,
    };
    bucket.students += 1;
    bucket.totalXp += Number(r.xp_balance ?? 0);
    uniStats.set(uniKey, bucket);

    return {
      id: r.id,
      name: r.name,
      email: r.email,
      university: uni,
      program: prog,
      role: r.role,
      status: r.status === "suspended" ? "suspended" : "active",
      isTest: Boolean(r.is_test),
      emailVerified: Boolean(r.email_verified),
      premiumUntil: r.premium_until ? new Date(r.premium_until).toISOString() : null,
      createdAt: new Date(r.created_at).toISOString(),
      lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
      xpBalance: Number(r.xp_balance ?? 0),
      withdrawableXp: Number(r.withdrawable_xp ?? 0),
      readingSeconds: Number(r.reading_seconds ?? 0),
      examCount: Number(r.exam_count ?? 0),
      passedExamCount: Number(r.passed_exam_count ?? 0),
      withheldExamCount: Number(r.withheld_exam_count ?? 0),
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
      payoutTotalEtb: Number(r.payout_total_etb ?? 0),
      referralCount: Number(r.referral_count ?? 0),
    };
  });

  const topUniversities: StudentUniversityStat[] = [...uniStats.values()]
    .map((u) => ({
      name: u.name,
      students: u.students,
      totalXp: u.totalXp,
      avgXp: u.students > 0 ? Math.round(u.totalXp / u.students) : 0,
    }))
    .sort((a, b) => b.students - a.students || b.totalXp - a.totalXp)
    .slice(0, 12);

  return {
    rows,
    universities: [...uniSet].sort((a, b) => a.localeCompare(b)),
    programs: [...progSet].sort((a, b) => a.localeCompare(b)),
    topUniversities,
  };
}

function isFuture(iso: string | null, nowMs: number): boolean {
  return Boolean(iso && new Date(iso).getTime() > nowMs);
}

function matchesCategory(r: StudentDirectoryRow, cat: StudentCategory, nowMs: number): boolean {
  switch (cat) {
    case "all":
      return true;
    case "active":
      return r.status === "active";
    case "suspended":
      return r.status === "suspended";
    case "new_7d":
      return nowMs - new Date(r.createdAt).getTime() <= 7 * DAY_MS;
    case "top_earners":
      return r.xpBalance >= 500;
    case "cashout_ready":
      return r.withdrawableXp >= CASHOUT_MIN_XP;
    case "exam_takers":
      return r.examCount > 0;
    case "readers":
      return r.readingSeconds > 0;
    case "zero_xp":
      return r.xpBalance <= 0;
    case "verified":
      return r.emailVerified;
    case "unverified":
      return !r.emailVerified;
    case "premium":
      return isFuture(r.premiumUntil, nowMs);
    case "staff":
      return r.role !== "student";
    case "restricted":
      return (
        isFuture(r.withdrawalFrozenUntil, nowMs) ||
        isFuture(r.examBannedUntil, nowMs) ||
        isFuture(r.commentMutedUntil, nowMs)
      );
    case "flagged":
      return r.activeStrikes > 0 || r.warningCount > 0 || r.withheldExamCount > 0;
    case "leaderboard_hidden":
      return r.leaderboardExcluded;
    case "test_accounts":
      return r.isTest;
    case "missing_profile":
      return !r.university || !r.program;
  }
}

function filterStudents(
  rows: StudentDirectoryRow[],
  input: StudentsDirectoryQuery,
  nowMs: number,
  skipCategory = false,
): StudentDirectoryRow[] {
  const search = (input.search ?? "").trim().toLowerCase();
  const uniFilter = (input.university ?? "all").trim();
  const progFilter = (input.program ?? "all").trim();
  const roleFilter = (input.role ?? "all").trim();
  const xpTier = input.xpTier ?? "all";
  const category = input.category ?? "all";

  return rows.filter((r) => {
    if (!skipCategory && !matchesCategory(r, category, nowMs)) return false;
    if (search) {
      const hay = `${r.name} ${r.email} ${r.university} ${r.program} ${r.id}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (uniFilter && uniFilter !== "all") {
      if (
        uniFilter === "__missing__"
          ? r.university !== ""
          : r.university.toLowerCase() !== uniFilter.toLowerCase()
      ) {
        return false;
      }
    }
    if (progFilter && progFilter !== "all") {
      if (
        progFilter === "__missing__"
          ? r.program !== ""
          : r.program.toLowerCase() !== progFilter.toLowerCase()
      ) {
        return false;
      }
    }
    if (roleFilter && roleFilter !== "all" && r.role !== roleFilter) return false;
    if (xpTier === "zero" && r.xpBalance > 0) return false;
    if (xpTier === "low" && (r.xpBalance < 1 || r.xpBalance > 499)) return false;
    if (xpTier === "mid" && (r.xpBalance < 500 || r.xpBalance > 1999)) return false;
    if (xpTier === "high" && r.xpBalance < 2000) return false;
    return true;
  });
}

function sortStudents(rows: StudentDirectoryRow[], sort: StudentsDirectoryQuery["sort"]) {
  const copy = [...rows];
  copy.sort((a, b) => {
    switch (sort ?? "newest") {
      case "oldest":
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      case "xp_desc":
        return b.xpBalance - a.xpBalance || a.name.localeCompare(b.name);
      case "xp_asc":
        return a.xpBalance - b.xpBalance || a.name.localeCompare(b.name);
      case "reading_desc":
        return b.readingSeconds - a.readingSeconds || b.xpBalance - a.xpBalance;
      case "exams_desc":
        return b.examCount - a.examCount || b.passedExamCount - a.passedExamCount;
      case "name_asc":
        return a.name.localeCompare(b.name);
      case "last_login_desc":
        return (
          (b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0) -
          (a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0)
        );
      case "newest":
      default:
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });
  return copy;
}

const ALL_CATEGORIES: StudentCategory[] = [
  "all",
  "active",
  "suspended",
  "new_7d",
  "top_earners",
  "cashout_ready",
  "exam_takers",
  "readers",
  "zero_xp",
  "verified",
  "unverified",
  "premium",
  "staff",
  "restricted",
  "flagged",
  "leaderboard_hidden",
  "test_accounts",
  "missing_profile",
];

export async function listStudentsDirectory(
  ctx: Ctx,
  input: StudentsDirectoryQuery = {},
): Promise<StudentsDirectoryPage> {
  requirePerm(ctx, "users.manage");
  const nowMs = Date.now();
  const { rows, universities, programs, topUniversities } = await loadAllAggregatedStudents();

  // Category counts respect cross-filters (search/uni/program/role/xpTier) so every pill is honest.
  const baseRows = filterStudents(rows, input, nowMs, true);
  const counts = {} as StudentCategoryCounts;
  for (const cat of ALL_CATEGORIES) {
    counts[cat] = baseRows.filter((r) => matchesCategory(r, cat, nowMs)).length;
  }

  const matched = sortStudents(filterStudents(rows, input, nowMs, false), input.sort);
  const total = matched.length;
  const pageSize = Math.max(5, Math.min(100, input.pageSize ?? 25));
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(pageCount, input.page ?? 1));
  const items = matched.slice((page - 1) * pageSize, page * pageSize);

  return {
    total,
    page,
    pageSize,
    pageCount,
    items,
    counts,
    universities,
    programs,
    topUniversities,
  };
}

export async function exportStudentsDirectoryCsv(
  ctx: Ctx,
  input: StudentsDirectoryQuery & { selectedIds?: string[] } = {},
): Promise<{ filename: string; csv: string; rowCount: number }> {
  requirePerm(ctx, "users.manage");
  const nowMs = Date.now();
  const { rows } = await loadAllAggregatedStudents();
  let matched = sortStudents(filterStudents(rows, input, nowMs, false), input.sort);
  if (input.selectedIds?.length) {
    const pick = new Set(input.selectedIds);
    matched = matched.filter((r) => pick.has(r.id));
  }
  const header = csvRow([
    "User ID",
    "Name",
    "Email",
    "University",
    "Program",
    "Role",
    "Status",
    "Verified",
    "Premium",
    "Test Account",
    "XP Balance",
    "Withdrawable XP",
    "Reading Minutes",
    "Exams Taken",
    "Exams Passed",
    "Withheld Exams",
    "Active Strikes",
    "Warnings",
    "Payout Total (ETB)",
    "Referrals",
    "LB Hidden",
    "Joined At",
    "Last Login",
  ]);
  const lines = matched.map((r) =>
    csvRow([
      r.id,
      r.name,
      r.email,
      r.university,
      r.program,
      r.role,
      r.status,
      r.emailVerified ? "yes" : "no",
      isFuture(r.premiumUntil, nowMs) ? "yes" : "no",
      r.isTest ? "yes" : "no",
      r.xpBalance,
      r.withdrawableXp,
      Math.round(r.readingSeconds / 60),
      r.examCount,
      r.passedExamCount,
      r.withheldExamCount,
      r.activeStrikes,
      r.warningCount,
      r.payoutTotalEtb,
      r.referralCount,
      r.leaderboardExcluded ? "yes" : "no",
      r.createdAt,
      r.lastLoginAt ?? "",
    ]),
  );
  return {
    filename: `study2earn-students-${input.category ?? "all"}-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: [header, ...lines].join("\n"),
    rowCount: matched.length,
  };
}
