/** What a user's XP is, where it came from, and the one way staff can correct it. */
import { RULES } from "../../lib/business-rules";
import { ApiError } from "../../lib/platform/constants";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { q, q1, tx } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "./audit.server";
import { assertCanSpend, balanceOf, credit, lockUser } from "./ledger.server";

export type Wallet = {
  balance: number;
  withdrawableBalance: number;
  /** Bonus XP: spent first on rewards, never paid out as cash. */
  promotionalBalance: number;
  lifetimeEarned: number;
  examXp: number;
  readingXp: number;
  referralXp: number;
  /** Welcome, certificate and staff bonuses. */
  bonusXp: number;
  redeemedXp: number;
  redemptionCount: number;
  /** Reserved by withdrawals that are not paid or rejected yet (already taken off the balance). */
  pendingXp: number;
  entries: { id: string; amount: number; reason: string; note: string | null; at: string }[];
};

export async function getWallet(ctx: Ctx): Promise<Wallet> {
  const user = requireUser(ctx);
  const totals = await q<{
    reason: string;
    net: number;
    withdrawable_net: number;
    earned: number;
    n: number;
  }>(
    `select reason, sum(amount)::int as net,
            coalesce(sum(withdrawable_amount), 0)::int as withdrawable_net,
            coalesce(sum(amount) filter (where amount > 0), 0)::int as earned,
            count(*)::int as n
       from xp_ledger where user_id = $1 group by reason`,
    [user.id],
  );
  const net = (...reasons: string[]) =>
    totals.filter((t) => reasons.includes(t.reason)).reduce((sum, t) => sum + t.net, 0);
  const pending = await q1<{ n: number }>(
    `select coalesce(sum(xp_deducted), 0)::int as n from withdrawals
      where user_id = $1 and status in ('pending', 'approved')`,
    [user.id],
  );
  const entries = await q<{
    id: string;
    amount: number;
    reason: string;
    note: string | null;
    created_at: Date | string;
  }>(
    `select id, amount, reason, note, created_at from xp_ledger
      where user_id = $1 order by created_at desc limit 100`,
    [user.id],
  );
  const totalBalance = totals.reduce((sum, t) => sum + t.net, 0);
  const rawWithdrawable = totals.reduce((sum, t) => sum + t.withdrawable_net, 0);
  return {
    balance: totalBalance,
    withdrawableBalance: Math.max(0, Math.min(totalBalance, rawWithdrawable)),
    promotionalBalance: Math.max(0, totalBalance - rawWithdrawable),
    // Money given back by a rejected withdrawal is not new earnings.
    lifetimeEarned: totals
      .filter((t) => t.reason !== "withdrawal_refund")
      .reduce((sum, t) => sum + t.earned, 0),
    examXp: net("exam_pass"),
    readingXp: net("reading"),
    referralXp: net(
      "referral",
      "referral_welcome",
      "referral_tier",
      "referral_revoke",
      "referral_restore",
    ),
    bonusXp: net("welcome", "certificate", "admin_adjust"),
    redeemedXp: -net("redemption"),
    redemptionCount: totals.find((t) => t.reason === "redemption")?.n ?? 0,
    pendingXp: pending?.n ?? 0,
    entries: entries.map((e) => ({
      id: e.id,
      amount: e.amount,
      reason: e.reason,
      note: e.note,
      at: new Date(e.created_at).toISOString(),
    })),
  };
}

/** Every server account with its balance, for the staff screens. */
export async function adminListBalances(ctx: Ctx) {
  requirePerm(ctx, "users.manage");
  return q<{
    id: string;
    legacyId: string | null;
    email: string;
    name: string;
    university: string | null;
    role: string;
    balance: number;
  }>(
    `select u.id, u.legacy_id as "legacyId", u.email, u.name, u.university, u.role,
            coalesce(sum(l.amount), 0)::int as balance
       from users u left join xp_ledger l on l.user_id = u.id
      group by u.id order by u.created_at desc limit 5000`,
  );
}

/** XP that staff added or removed by hand, newest first. */
export async function adminListXpAdjustments(ctx: Ctx) {
  requirePerm(ctx, "users.manage");
  const rows = await q<{
    id: string;
    user_id: string;
    name: string;
    amount: number;
    note: string | null;
    created_at: Date | string;
  }>(
    `select l.id, l.user_id, u.name, l.amount, l.note, l.created_at
       from xp_ledger l join users u on u.id = l.user_id
      where l.reason = 'admin_adjust' order by l.created_at desc limit 200`,
  );
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    userName: r.name,
    xp: r.amount,
    reason: r.note ?? "",
    ts: new Date(r.created_at).getTime(),
  }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Add or remove a student's XP. `key` makes a repeated click harmless. */
export async function adminAdjustXp(
  ctx: Ctx,
  input: { userId: string; delta: number; reason: string; key: string; withdrawable?: boolean },
): Promise<{ balance: number }> {
  const actor = requirePerm(ctx, "users.manage");
  const delta = Number(input.delta);
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > RULES.maxAdminAdjustXp)
    throw new ApiError(
      400,
      "bad_amount",
      `Enter a whole number of XP between -${RULES.maxAdminAdjustXp.toLocaleString("en-US")} and ${RULES.maxAdminAdjustXp.toLocaleString("en-US")}.`,
    );
  const key = String(input.key ?? "");
  if (key.length < 8 || key.length > 80)
    throw new ApiError(400, "bad_key", "Reload the page and try again.");
  const note = plainText(input.reason ?? "", 200).trim();
  if (note.length < 3)
    throw new ApiError(400, "bad_reason", "A reason (at least 3 characters) is required.");
  const id = String(input.userId ?? "");
  const target = UUID.test(id)
    ? await q1<{ id: string }>(`select id from users where id = $1`, [id])
    : await q1<{ id: string }>(`select id from users where legacy_id = $1`, [id]);
  if (!target)
    throw new ApiError(
      404,
      "no_account",
      "This student has no account on the server, so there is no balance to change.",
    );
  const balance = await tx(async (db) => {
    await lockUser(db, target.id);
    const done = await db.query(
      `select 1 from xp_ledger where user_id = $1 and reason = 'admin_adjust' and reference_id = $2`,
      [target.id, key],
    );
    if (!done.rows.length) {
      if (delta < 0) await assertCanSpend(db, target.id, -delta);
      // Admin-granted XP is non-withdrawable by default to prevent abuse of cash payouts.
      await credit(db, target.id, delta, "admin_adjust", key, note, {
        withdrawable: input.withdrawable === true,
      });
    }
    return balanceOf(db, target.id);
  });
  await audit(
    { user: actor, ipHash: ctx.ipHash },
    "xp.adjust",
    { type: "user", id: target.id },
    `${delta > 0 ? "+" : ""}${delta} XP: ${note}`,
  );
  return { balance };
}
