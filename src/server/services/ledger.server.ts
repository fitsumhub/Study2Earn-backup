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

/** Record XP once. Returns null when this (user, reason, reference) is already recorded. */
export async function credit(
  db: Db,
  userId: string,
  amount: number,
  reason: XpReason,
  referenceId: string,
  note?: string,
  opts?: { withdrawable?: boolean },
): Promise<LedgerRow | null> {
  if (!Number.isInteger(amount) || amount === 0) return null;
  const withdrawable = opts?.withdrawable ?? reason !== "admin_adjust";
  const { rows } = await db.query<LedgerRow>(
    `insert into xp_ledger (user_id, amount, reason, reference_id, note, is_withdrawable)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (user_id, reason, reference_id) do nothing
     returning id, created_at`,
    [userId, amount, reason, referenceId, note ?? null, withdrawable],
  );
  return rows[0] ?? null;
}

export async function balanceOf(db: Db, userId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `select coalesce(sum(amount), 0)::int as n from xp_ledger where user_id = $1`,
    [userId],
  );
  return rows[0]?.n ?? 0;
}

/** Balance eligible for cash payouts (excludes non-withdrawable admin grants). */
export async function withdrawableBalanceOf(db: Db, userId: string): Promise<number> {
  const { rows } = await db.query<{ total: number; withdrawable: number }>(
    `select coalesce(sum(amount), 0)::int as total,
            coalesce(sum(amount) filter (where is_withdrawable = true), 0)::int as withdrawable
       from xp_ledger where user_id = $1`,
    [userId],
  );
  const total = rows[0]?.total ?? 0;
  const withdrawable = rows[0]?.withdrawable ?? 0;
  return Math.max(0, Math.min(total, withdrawable));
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
