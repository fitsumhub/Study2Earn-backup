/**
 * The XP ledger. A balance is the sum of a user's rows; nothing else is trusted.
 *
 * Every function takes the database handle it must use, so callers can run several of them in one
 * transaction. Inside a transaction always pass the transaction handle: the embedded dev database
 * has a single connection and would wait on itself forever.
 */
import { ApiError } from "../../lib/platform/constants";
import type { Db } from "../db/client.server";

export type XpReason =
  | "welcome"
  | "exam_pass"
  | "reading"
  | "withdrawal"
  | "withdrawal_refund"
  | "redemption"
  | "certificate"
  | "referral"
  | "referral_welcome"
  | "referral_tier"
  | "referral_revoke"
  | "referral_restore"
  | "admin_adjust";

export type LedgerRow = { id: string; created_at: Date | string };

/** Reasons that take XP back from where it was paid, rather than spend it. */
const CLAWBACK: ReadonlySet<XpReason> = new Set(["referral_revoke"]);

/**
 * Record XP once. Returns null when this (user, reason, reference) is already recorded.
 *
 * Every row says how much of it is earned XP (`withdrawable_amount`); the rest is promotional.
 * Promotional XP is spent first, so a purchase never eats into earnings while a bonus is left.
 * A cash payout only ever takes earned XP. Spending must hold the user's lock (`lockUser`).
 */
export async function credit(
  db: Db,
  userId: string,
  amount: number,
  reason: XpReason,
  referenceId: string,
  note?: string,
  opts?: { withdrawable?: boolean; withdrawableAmount?: number },
): Promise<LedgerRow | null> {
  if (!Number.isInteger(amount) || amount === 0) return null;
  const earnedCredit = opts?.withdrawable ?? reason !== "admin_adjust";
  let part: number;
  if (opts?.withdrawableAmount !== undefined) part = opts.withdrawableAmount;
  else if (amount > 0) part = earnedCredit ? amount : 0;
  else if (reason === "withdrawal" || CLAWBACK.has(reason)) part = amount;
  else {
    const { promotional } = await balancesOf(db, userId);
    part = -Math.max(0, -amount - Math.max(0, promotional));
  }
  part = part === 0 ? 0 : part; // never -0
  const { rows } = await db.query<LedgerRow>(
    `insert into xp_ledger
       (user_id, amount, reason, reference_id, note, is_withdrawable, withdrawable_amount)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (user_id, reason, reference_id) do nothing
     returning id, created_at`,
    [userId, amount, reason, referenceId, note ?? null, part !== 0, part],
  );
  return rows[0] ?? null;
}

export async function balanceOf(db: Db, userId: string): Promise<number> {
  return (await balancesOf(db, userId)).total;
}

/** The balance, split into earned XP (can be paid out) and promotional XP (cannot). */
export async function balancesOf(
  db: Db,
  userId: string,
): Promise<{ total: number; earned: number; promotional: number }> {
  const { rows } = await db.query<{ total: number; earned: number }>(
    `select coalesce(sum(amount), 0)::int as total,
            coalesce(sum(withdrawable_amount), 0)::int as earned
       from xp_ledger where user_id = $1`,
    [userId],
  );
  const total = rows[0]?.total ?? 0;
  const earned = rows[0]?.earned ?? 0;
  return { total, earned, promotional: total - earned };
}

/** Balance eligible for cash payouts (excludes promotional XP). */
export async function withdrawableBalanceOf(db: Db, userId: string): Promise<number> {
  const { total, earned } = await balancesOf(db, userId);
  return Math.max(0, Math.min(total, earned));
}

/** Make other spends by this user wait until the current transaction ends. */
export async function lockUser(db: Db, userId: string): Promise<void> {
  await db.query(`select id from users where id = $1 for update`, [userId]);
}

/** Refuse unless the balance covers `amount`. Call with the user already locked. */
export async function assertCanSpend(
  db: Db,
  userId: string,
  amount: number,
  opts?: { withdrawableOnly?: boolean },
): Promise<void> {
  if (opts?.withdrawableOnly) {
    const withdrawable = await withdrawableBalanceOf(db, userId);
    if (amount > withdrawable) {
      throw new ApiError(
        400,
        "insufficient_withdrawable_xp",
        `This payout needs ${amount.toLocaleString("en-US")} withdrawable XP and your withdrawable balance is ${withdrawable.toLocaleString("en-US")} XP (admin-granted bonus XP is non-withdrawable).`,
      );
    }
    return;
  }
  const balance = await balanceOf(db, userId);
  if (amount > balance) {
    throw new ApiError(
      400,
      "insufficient_xp",
      `This needs ${amount.toLocaleString("en-US")} XP and your balance is ${Math.max(0, balance).toLocaleString("en-US")} XP.`,
    );
  }
}
