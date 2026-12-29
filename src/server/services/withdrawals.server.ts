/**
 * Cash-outs. Creating one reserves the XP in the same transaction, so two requests can never spend
 * it twice; rejecting one gives it back exactly once.
 */
import { ethiopianBanks, getBankById } from "../../lib/ethiopian-banks";
import { ApiError } from "../../lib/platform/constants";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { q, tx, type Row } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { enforceRate } from "../security/ratelimit.server";
import { audit } from "./audit.server";
import { assertCanSpend, credit, lockUser } from "./ledger.server";
import { integrityRules, payoutRules } from "./money-settings.server";
import { getSetting } from "./settings.server";

async function assertPaymentConsoleEnabled(ctx: Ctx) {
  const actor = requirePerm(ctx, "payments.manage");
  if (actor.role === "payment_manager") {
    const policy = await getSetting("rbac.policy");
    if (policy.consoleAccess?.payment_manager === false) {
      throw new ApiError(
        403,
        "role_console_disabled",
        "Payment Manager console access is currently paused by a Superadmin.",
      );
    }
  }
  return actor;
}

export type WithdrawalStatus = "pending" | "approved" | "paid" | "rejected";

export type Withdrawal = {
  id: string;
  userId: string;
  userName: string;
  university: string;
  method: "bank" | "usdt";
  bankId?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  binanceUid?: string;
  amountUsdt?: number;
  amountEtb: number;
  xpDeducted: number;
  status: WithdrawalStatus;
  adminNote?: string;
  transactionReference?: string;
  requestedAt: string;
  approvedAt?: string;
  paidAt?: string;
  rejectedAt?: string;
};

const iso = (value: unknown) => (value ? new Date(value as string).toISOString() : undefined);

function toWithdrawal(row: Row): Withdrawal {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    university: row.university ?? "",
    method: row.method,
    bankId: row.bank_id ?? undefined,
    bankName: row.bank_name ?? undefined,
    accountNumber: row.account_number ?? undefined,
    accountName: row.account_name ?? undefined,
    binanceUid: row.binance_uid ?? undefined,
    amountUsdt: row.amount_usdt == null ? undefined : Number(row.amount_usdt),
    amountEtb: row.amount_etb,
    xpDeducted: row.xp_deducted,
    status: row.status,
    adminNote: row.admin_note ?? undefined,
    transactionReference: row.transaction_reference ?? undefined,
    requestedAt: iso(row.requested_at)!,
    approvedAt: iso(row.approved_at),
    paidAt: iso(row.paid_at),
    rejectedAt: iso(row.rejected_at),
  };
}

const SELECT = `select w.*, u.name as user_name, u.university
                  from withdrawals w join users u on u.id = w.user_id`;

export type WithdrawalInput = {
  method: "bank" | "usdt";
  bankId?: string;
  accountNumber?: string;
  accountName?: string;
  amountEtb?: number;
  binanceUid?: string;
  amountUsdt?: number;
  idempotencyKey: string;
};

const PHONE = /^(09|07|\+2519|\+2517)\d{8}$/;
const bad = (code: string, message: string) => new ApiError(400, code, message);

/** Check the request and price it with the server's rate. Nothing the browser computed is used. */
async function priced(input: WithdrawalInput) {
  const rules = await payoutRules();
  if (input.method === "bank") {
    if (!rules.bankEnabled)
      throw new ApiError(409, "paused", "Bank and Telebirr withdrawals are paused right now.");
    const bank = getBankById(String(input.bankId));
    if (!bank || !ethiopianBanks.includes(bank))
      throw bad("bad_bank", "Choose a bank from the list.");
    if (rules.enabledBanks && !rules.enabledBanks.includes(bank.id))
      throw new ApiError(409, "paused", `${bank.short} payouts are turned off right now.`);
    const account = String(input.accountNumber ?? "").replace(/[\s-]/g, "");
    const valid = bank.id === "telebirr" ? PHONE.test(account) : /^\d{8,20}$/.test(account);
    if (!valid)
      throw bad(
        "bad_account",
        bank.id === "telebirr"
          ? "Enter a Telebirr number like 09XXXXXXXX."
          : "Enter the account number (8 to 20 digits).",
      );
    const name = plainText(input.accountName ?? "", 80);
    if (name.length < 2) throw bad("bad_account", "Enter the account holder's name.");
    const etb = Number(input.amountEtb);
    if (!Number.isInteger(etb) || etb < rules.minEtb || etb > rules.maxEtb)
      throw bad("bad_amount", `Enter a whole amount from ${rules.minEtb} to ${rules.maxEtb} ETB.`);
    return {
      method: "bank" as const,
      bankId: bank.id,
      bankName: bank.name,
      accountNumber: account,
      accountName: name,
      binanceUid: null,
      amountUsdt: null,
      amountEtb: etb,
      xp: Math.round(etb * rules.xpPerEtb),
      monthlyBudgetEtb: rules.monthlyBudgetEtb,
    };
  }
  if (input.method !== "usdt") throw bad("bad_method", "Choose how you want to be paid.");
  if (!rules.usdtEnabled)
    throw new ApiError(409, "paused", "USDT withdrawals are paused right now.");
  const uid = String(input.binanceUid ?? "").trim();
  if (!/^\d{6,12}$/.test(uid)) throw bad("bad_account", "Enter a Binance UID (6 to 12 digits).");
  const usdt = Math.round(Number(input.amountUsdt) * 100) / 100;
  if (!Number.isFinite(usdt) || usdt < rules.minUsdt || usdt > rules.maxUsdt)
    throw bad("bad_amount", `Enter an amount from ${rules.minUsdt} to ${rules.maxUsdt} USDT.`);
  return {
    method: "usdt" as const,
    bankId: null,
    bankName: null,
    accountNumber: null,
    accountName: null,
    binanceUid: uid,
    amountUsdt: usdt,
    amountEtb: Math.round(usdt * rules.etbPerUsdt),
    xp: Math.round(usdt * rules.etbPerUsdt * rules.xpPerEtb),
    monthlyBudgetEtb: rules.monthlyBudgetEtb,
  };
}

export async function createWithdrawal(ctx: Ctx, input: WithdrawalInput): Promise<Withdrawal> {
  const user = requireUser(ctx);
  enforceRate(`withdraw:${user.id}`, 10, 3_600_000, "withdrawal requests");
  const key = String(input.idempotencyKey ?? "");
  if (key.length < 8 || key.length > 80) throw bad("bad_key", "Reload the page and try again.");
  const v = await priced(input);
  const shields = await integrityRules();

  let syndicateBlockedInfo: { otherAccounts: number } | null = null;
  const id = await tx(async (db) => {
    await lockUser(db, user.id);
    await db.query(`select pg_advisory_xact_lock(727299)`);
    const existing = await db.query<{ id: string }>(
      `select id from withdrawals where user_id = $1 and idempotency_key = $2`,
      [user.id, key],
    );
    if (existing.rows[0]) return existing.rows[0].id;

    // ── Live Account Freeze & Fraud Shields ──
    const acctState = await db.query<{ withdrawal_frozen_until: Date | string | null }>(
      `select withdrawal_frozen_until from users where id = $1`,
      [user.id],
    );
    const frozenUntil = acctState.rows[0]?.withdrawal_frozen_until;
    if (frozenUntil && new Date(frozenUntil).getTime() > Date.now()) {
      throw new ApiError(
        403,
        "withdrawals_frozen",
        `Your withdrawals are frozen by moderation until ${new Date(frozenUntil).toISOString().slice(0, 10)}. Contact support if you believe this is an error.`,
      );
    }
    if (shields.minWithdrawalReadingHours > 0) {
      const readRow = await db.query<{ s: number }>(
        `select coalesce(sum(seconds), 0)::int as s from reading_days where user_id = $1`,
        [user.id],
      );
      const hours = (readRow.rows[0]?.s ?? 0) / 3600;
      if (hours < shields.minWithdrawalReadingHours) {
        throw new ApiError(
          403,
          "reading_required",
          `Study-Before-Withdrawal Shield: at least ${shields.minWithdrawalReadingHours} hour(s) of verified reading required before withdrawing (you have ${hours.toFixed(1)}h).`,
        );
      }
    }
    if (shields.withdrawalCooldownHours > 0) {
      const last = await db.query<{ ago_hours: number }>(
        `select extract(epoch from (now() - requested_at))::float8 / 3600 as ago_hours
           from withdrawals
          where user_id = $1 and status <> 'rejected'
          order by requested_at desc limit 1`,
        [user.id],
      );
      const ago = last.rows[0]?.ago_hours;
      if (ago !== undefined && ago < shields.withdrawalCooldownHours) {
        const waitH = Math.max(1, Math.ceil(shields.withdrawalCooldownHours - ago));
        throw new ApiError(
          429,
          "withdrawal_cooldown",
          `Payout Cooldown Shield: please wait ${waitH} more hour(s) before requesting another withdrawal.`,
        );
      }
    }
    if (Number.isFinite(shields.dailyPayoutCapEtb)) {
      const daySum = await db.query<{ n: number }>(
        `select coalesce(sum(amount_etb), 0)::int as n
           from withdrawals
          where user_id = $1 and status <> 'rejected'
            and requested_at >= now() - interval '24 hours'`,
        [user.id],
      );
      if ((daySum.rows[0]?.n ?? 0) + v.amountEtb > shields.dailyPayoutCapEtb) {
        throw new ApiError(
          429,
          "daily_payout_cap",
          `Daily Payout Cap Shield: maximum ${shields.dailyPayoutCapEtb.toLocaleString("en-US")} ETB per 24 hours per student.`,
        );
      }
    }
    if (Number.isFinite(shields.bankSyndicateMaxAccounts)) {
      const otherUsers =
        v.method === "bank" && v.accountNumber
          ? await db.query<{ n: number }>(
              `select count(distinct user_id)::int as n
                 from withdrawals
                where method = 'bank' and user_id <> $1
                  and regexp_replace(btrim(account_number), '\\s+', '', 'g') = $2`,
              [user.id, v.accountNumber.replace(/\s+/g, "")],
            )
          : v.method === "usdt" && v.binanceUid
            ? await db.query<{ n: number }>(
                `select count(distinct user_id)::int as n
                   from withdrawals
                  where method = 'usdt' and user_id <> $1
                    and btrim(binance_uid) = $2`,
                [user.id, v.binanceUid.trim()],
              )
            : { rows: [{ n: 0 }] };
      if ((otherUsers.rows[0]?.n ?? 0) + 1 > shields.bankSyndicateMaxAccounts) {
        syndicateBlockedInfo = { otherAccounts: otherUsers.rows[0]?.n ?? 0 };
        return null;
      }
    }

    await assertCanSpend(db, user.id, v.xp, { withdrawableOnly: true });
    const monthSpend = await db.query<{ n: number }>(
      `select coalesce(sum(amount_etb), 0)::int as n from withdrawals
        where status in ('pending', 'approved', 'paid')
          and requested_at >= date_trunc('month', now())`,
    );
    if ((monthSpend.rows[0]?.n ?? 0) + v.amountEtb > v.monthlyBudgetEtb) {
      throw new ApiError(
        409,
        "monthly_budget_exceeded",
        `This month's payout budget (${v.monthlyBudgetEtb.toLocaleString("en-US")} ETB) has been reached. Try again next month.`,
      );
    }
    const inserted = await db.query<{ id: string }>(
      `insert into withdrawals
         (user_id, method, bank_id, bank_name, account_number, account_name, binance_uid,
          amount_etb, amount_usdt, xp_deducted, idempotency_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
      [
        user.id,
        v.method,
        v.bankId,
        v.bankName,
        v.accountNumber,
        v.accountName,
        v.binanceUid,
        v.amountEtb,
        v.amountUsdt,
        v.xp,
        key,
      ],
    );
    const withdrawalId = inserted.rows[0].id;
    await credit(db, user.id, -v.xp, "withdrawal", withdrawalId, `Withdrawal ${withdrawalId}`);
    return withdrawalId;
  });
  if (syndicateBlockedInfo || !id) {
    const blocked = (syndicateBlockedInfo ?? { otherAccounts: 0 }) as { otherAccounts: number };
    await audit(
      ctx,
      "moderation.shield.bank_syndicate",
      { type: "user", id: user.id },
      `Blocked shared ${v.method} payout destination (used by ${blocked.otherAccounts} other account(s), max ${shields.bankSyndicateMaxAccounts})`,
      { method: v.method, otherAccounts: blocked.otherAccounts },
    );
    throw new ApiError(
      409,
      "syndicate_blocked",
      "Syndicate Lock Shield: this payout destination is linked to too many accounts. Contact support for manual verification.",
    );
  }
  const [row] = await q(`${SELECT} where w.id = $1`, [id]);
  return toWithdrawal(row);
}

export async function myWithdrawals(ctx: Ctx): Promise<Withdrawal[]> {
  const user = requireUser(ctx);
  const rows = await q(`${SELECT} where w.user_id = $1 order by w.requested_at desc limit 200`, [
    user.id,
  ]);
  return rows.map(toWithdrawal);
}

export async function adminListWithdrawals(ctx: Ctx): Promise<Withdrawal[]> {
  await assertPaymentConsoleEnabled(ctx);
  const rows = await q(`${SELECT} order by w.requested_at desc limit 1000`);
  return rows.map(toWithdrawal);
}

/** Which statuses may move to the requested one. Paid and rejected are final. */
const FROM: Record<string, WithdrawalStatus[]> = {
  approved: ["pending"],
  paid: ["pending", "approved"],
  rejected: ["pending", "approved"],
};

export async function adminSetWithdrawalStatus(
  ctx: Ctx,
  input: {
    ids: string[];
    status: "approved" | "paid" | "rejected";
    note?: string | null;
    transactionReference?: string | null;
  },
): Promise<{ updated: string[]; skipped: string[] }> {
  const actor = await assertPaymentConsoleEnabled(ctx);
  const from = FROM[input.status];
  if (!from) throw bad("bad_status", "Unknown status.");
  const ids = Array.isArray(input.ids) ? input.ids.slice(0, 200).map(String) : [];
  const note = plainText(input.note ?? "", 500) || null;
  const reference = plainText(input.transactionReference ?? "", 120) || null;
  const rules = await payoutRules();
  const updated: string[] = [];
  const skipped: string[] = [];
  for (const id of ids) {
    const changed = await tx(async (db) => {
      if (input.status === "approved" || input.status === "paid") {
        await db.query(`select pg_advisory_xact_lock(727299)`);
        const cur = await db.query<{ amount_etb: number; status: string }>(
          `select amount_etb, status from withdrawals where id = $1`,
          [id],
        );
        const targetRow = cur.rows[0];
        if (targetRow && from.includes(targetRow.status as WithdrawalStatus)) {
          const monthSpend = await db.query<{ n: number }>(
            `select coalesce(sum(amount_etb), 0)::int as n from withdrawals
              where id <> $1
                and status in ('approved', 'paid')
                and coalesce(paid_at, approved_at, requested_at) >= date_trunc('month', now())`,
            [id],
          );
          if ((monthSpend.rows[0]?.n ?? 0) + targetRow.amount_etb > rules.monthlyBudgetEtb) {
            throw new ApiError(
              409,
              "monthly_budget_exceeded",
              `Approving or paying ${id} exceeds this month's payout budget (${rules.monthlyBudgetEtb.toLocaleString("en-US")} ETB).`,
            );
          }
        }
      }
      // Only one caller can move the row out of its old status, so a refund happens once.
      const { rows } = await db.query<{ user_id: string; xp_deducted: number }>(
        `update withdrawals
            set status = $2,
                admin_note = coalesce($3, admin_note),
                transaction_reference = coalesce($4, transaction_reference),
                approved_at = case when $2 = 'approved' then now() else approved_at end,
                paid_at = case when $2 = 'paid' then now() else paid_at end,
                rejected_at = case when $2 = 'rejected' then now() else rejected_at end,
                processed_by = $5
          where id = $1 and status = any($6::text[]) and user_id <> $5
          returning user_id, xp_deducted`,
        [id, input.status, note, reference, actor.id, from],
      );
      const row = rows[0];
      if (row && input.status === "rejected")
        await credit(db, row.user_id, row.xp_deducted, "withdrawal_refund", id, `Refund ${id}`);
      return !!row;
    });
    (changed ? updated : skipped).push(id);
  }
  if (updated.length)
    await audit(
      { user: actor, ipHash: ctx.ipHash },
      `withdrawal.${input.status}`,
      { type: "withdrawal", id: updated[0] },
      updated.join(", "),
    );
  return { updated, skipped };
}

/** The last payouts really marked paid, with nothing that identifies who received them. */
export async function recentPayouts() {
  const rows = await q<{
    method: string;
    bank_id: string | null;
    amount_etb: number;
    amount_usdt: string | null;
    paid_at: Date | string;
  }>(
    `select method, bank_id, amount_etb, amount_usdt, paid_at from withdrawals
      where status = 'paid' order by paid_at desc limit 5`,
  );
  return rows.map((r) => ({
    channel: r.method === "usdt" ? "Binance USDT" : (getBankById(r.bank_id ?? "")?.short ?? "Bank"),
    amount: r.method === "usdt" ? `${Number(r.amount_usdt)} USDT` : `${r.amount_etb} ETB`,
    paidOn: new Date(r.paid_at).toISOString().slice(0, 10),
  }));
}
