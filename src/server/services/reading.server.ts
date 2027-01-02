/**
 * Reading time, counted with the server's clock. The browser only says "still reading"; the time
 * between two such messages is what counts, capped, so sending more of them gains nothing.
 *
 * Honest limit: the server cannot see whether a person is really looking at the page.
 */
import { requireUser, type Ctx } from "../auth/ctx.server";
import { q, q1, tx } from "../db/client.server";
import { enforceRate } from "../security/ratelimit.server";
import { credit, lockUser } from "./ledger.server";
import { earningRules, integrityRules } from "./money-settings.server";

/** Browsers beat every 30 seconds. A longer silence means the student stopped. */
const MAX_GAP_SECONDS = 90;
const MAX_PER_BEAT = 45;
const TODAY = `(now() at time zone 'utc')::date`;

export type ReadingState = {
  totalSeconds: number;
  todaySeconds: number;
  secondsToNextXp: number;
  /** XP this very message earned. */
  xpEarned: number;
  /** Live reading reward rules enforced by the server for this heartbeat. */
  xpPerBlock: number;
  blockMinutes: number;
};

export async function heartbeat(ctx: Ctx, input: { start?: boolean }): Promise<ReadingState> {
  const user = requireUser(ctx);
  enforceRate(`reading:${user.id}`, 12, 60_000, "reading updates");
  const [rules, earning] = await Promise.all([integrityRules(), earningRules()]);
  const blockSeconds = Math.max(60, earning.readingBlockMinutes * 60);
  const xpPerBlock = earning.readingXpPerBlock;
  const dayCap =
    Number.isFinite(rules.dailyReadingXpCap) && xpPerBlock > 0
      ? Math.floor(rules.dailyReadingXpCap / xpPerBlock) * blockSeconds
      : Number.MAX_SAFE_INTEGER;

  return tx(async (db) => {
    await lockUser(db, user.id);
    const previous = await db.query<{ gap: number }>(
      `select extract(epoch from (now() - last_beat_at))::float8 as gap
         from reading_state where user_id = $1`,
      [user.id],
    );
    await db.query(
      `insert into reading_state (user_id, last_beat_at) values ($1, now())
       on conflict (user_id) do update set last_beat_at = now()`,
      [user.id],
    );
    const today = await db.query<{ seconds: number }>(
      `select seconds from reading_days where user_id = $1 and day = ${TODAY}`,
      [user.id],
    );
    const todayBefore = today.rows[0]?.seconds ?? 0;

    const gap = previous.rows[0]?.gap;
    let add =
      !input.start && gap !== undefined && gap <= MAX_GAP_SECONDS
        ? Math.max(0, Math.min(MAX_PER_BEAT, Math.floor(gap)))
        : 0;
    add = Math.min(add, Math.max(0, dayCap - todayBefore));
    if (add > 0) {
      await db.query(
        `insert into reading_days (user_id, day, seconds) values ($1, ${TODAY}, $2)
         on conflict (user_id, day) do update set seconds = reading_days.seconds + excluded.seconds`,
        [user.id, add],
      );
    }

    const sum = await db.query<{ n: number }>(
      `select coalesce(sum(seconds), 0)::int as n from reading_days where user_id = $1`,
      [user.id],
    );
    const total = sum.rows[0].n;
    let xpEarned = 0;
    if (xpPerBlock > 0) {
      for (
        let block = Math.floor((total - add) / blockSeconds) + 1;
        block * blockSeconds <= total;
        block++
      ) {
        const paid = await credit(
          db,
          user.id,
          xpPerBlock,
          "reading",
          `block:${block}`,
          `${earning.readingBlockMinutes} minutes of reading`,
        );
        if (paid) xpEarned += xpPerBlock;
      }
    }
    return {
      totalSeconds: total,
      todaySeconds: todayBefore + add,
      secondsToNextXp: blockSeconds - (total % blockSeconds),
      xpEarned,
      xpPerBlock,
      blockMinutes: earning.readingBlockMinutes,
    };
  });
}

/** Totals and per-day seconds (newest first). */
export async function readingDays(userId: string) {
  return q<{ day: string; seconds: number }>(
    `select day::text as day, seconds from reading_days where user_id = $1
      order by day desc limit 400`,
    [userId],
  );
}

export async function readingSummary(ctx: Ctx) {
  const user = requireUser(ctx);
  const [days, total, earning] = await Promise.all([
    readingDays(user.id),
    q1<{ n: number }>(
      `select coalesce(sum(seconds), 0)::int as n from reading_days where user_id = $1`,
      [user.id],
    ),
    earningRules(),
  ]);
  const blockSeconds = Math.max(60, earning.readingBlockMinutes * 60);
  const totalSeconds = total?.n ?? 0;
  return {
    totalSeconds,
    secondsToNextXp: blockSeconds - (totalSeconds % blockSeconds),
    xpPerBlock: earning.readingXpPerBlock,
    blockMinutes: earning.readingBlockMinutes,
    days,
  };
}
