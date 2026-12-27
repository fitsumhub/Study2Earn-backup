/**
 * The leaderboard: real students, ranked by the XP they earned in a period (spending never lowers a
 * rank), with the reading time the server counted. Staff accounts are not ranked.
 */
import { addisDate, periodBounds, type LeaderboardCadence } from "../../lib/leaderboard-period";
import { requireUser, type Ctx } from "../auth/ctx.server";
import { q } from "../db/client.server";
import { enforceRate } from "../security/ratelimit.server";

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

type Row = {
  id: string;
  name: string;
  university: string | null;
  department: string | null;
  avatar_url: string | null;
  xp: number;
  seconds: number;
};

async function ranked(ctx: Ctx, period: LeaderboardCadence): Promise<BoardStudent[]> {
  const user = requireUser(ctx);
  enforceRate(`board:${user.id}`, 120, 60_000, "leaderboard requests");
  const { start } = periodBounds(period);
  const rows = await q<Row>(
    `select u.id, u.name, u.university, u.department, u.avatar_url,
            coalesce(x.xp, 0)::int as xp, coalesce(r.seconds, 0)::int as seconds
       from users u
       left join (select user_id, sum(amount) as xp from xp_ledger
                   where created_at >= $1
                     and reason not in ('withdrawal', 'withdrawal_refund', 'redemption', 'admin_adjust')
                   group by user_id) x on x.user_id = u.id
       left join (select user_id, sum(seconds) as seconds from reading_days
                   where day >= $2::date group by user_id) r on r.user_id = u.id
      where u.status = 'active'
        and coalesce(u.is_test, false) = false
        and u.role = 'student'
        and (coalesce(x.xp, 0) > 0 or coalesce(r.seconds, 0) > 0)
      order by xp desc, seconds desc, u.created_at, u.id`,
    [start.toISOString(), addisDate(start)],
  );
  return rows.map((row, i) => ({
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
  students: BoardStudent[];
  me: BoardStudent | null;
  universities: BoardUniversity[];
}> {
  const all = await ranked(ctx, input.period);
  const myUniversity = (ctx.user?.university ?? "").trim().toLowerCase();

  const byUniversity = new Map<string, BoardStudent[]>();
  for (const s of all) {
    if (!s.university) continue;
    const key = s.university.toLowerCase();
    byUniversity.set(key, [...(byUniversity.get(key) ?? []), s]);
  }
  const cities = new Map(
    (await q<{ name: string; city: string | null }>(`select name, city from universities`)).map(
      (u) => [u.name.toLowerCase(), u.city ?? ""],
    ),
  );
  const universities = [...byUniversity.entries()]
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

  return {
    students: all.slice(0, input.limit ?? 100),
    me: all.find((s) => s.isYou) ?? null,
    universities,
  };
}

export async function universityStudents(
  ctx: Ctx,
  input: { period: LeaderboardCadence; university: string },
): Promise<BoardStudent[]> {
  const wanted = input.university.trim().toLowerCase();
  return (await ranked(ctx, input.period))
    .filter((s) => s.university.toLowerCase() === wanted)
    .slice(0, 100)
    .map((s, i) => ({ ...s, rank: i + 1 }));
}
