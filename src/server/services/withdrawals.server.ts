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
import { auditMoney } from "./audit.server";
import { assertCanSpend, credit, lockUser } from "./ledger.server";
import { payoutRules } from "./money-settings.server";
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

  const id = await tx(async (db) => {
    await lockUser(db, user.id);
    await db.query(`select pg_advisory_xact_lock(727299)`);
    const existing = await db.query<{ id: string }>(
      `select id from withdrawals where user_id = $1 and idempotency_key = $2`,
      [user.id, key],
    );
    if (existing.rows[0]) return existing.rows[0].id;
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
    await auditMoney(
      db,
      { user, ipHash: ctx.ipHash },
      "withdrawal.requested",
      { type: "withdrawal", id: withdrawalId },
      `${withdrawalId}: ${v.amountEtb} ETB`,
      { method: v.method, amountEtb: v.amountEtb, amountUsdt: v.amountUsdt, xp: v.xp },
    );
    return withdrawalId;
  });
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

/** The bank or Binance reference that proves a payout was sent. */
export function validPayoutReference(value: string | null | undefined): string | null {
  const ref = plainText(value ?? "", 120).trim();
  // Real references carry digits; "test", "-----" or random letters do not.
  return ref.length >= 4 && /\d/.test(ref) && new Set(ref.toLowerCase()).size >= 3 ? ref : null;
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
  if (input.status === "paid") {
    if (ids.length > 1)
      throw bad(
        "one_at_a_time",
        "Mark payouts as paid one at a time, each with its own reference.",
      );
    if (!validPayoutReference(input.transactionReference))
      throw bad(
        "reference_required",
        "Enter the transaction reference from the bank, Telebirr or Binance (at least 4 characters, with a number).",
      );
  }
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
      const { rows } = await db.query<{
        user_id: string;
        xp_deducted: number;
        amount_etb: number;
        amount_usdt: string | null;
        method: string;
      }>(
        `update withdrawals
            set status = $2,
                admin_note = coalesce($3, admin_note),
                transaction_reference = coalesce($4, transaction_reference),
                approved_at = case when $2 = 'approved' then now() else approved_at end,
                paid_at = case when $2 = 'paid' then now() else paid_at end,
                rejected_at = case when $2 = 'rejected' then now() else rejected_at end,
                processed_by = $5
          where id = $1 and status = any($6::text[]) and user_id <> $5
          returning user_id, xp_deducted, amount_etb, amount_usdt, method`,
        [id, input.status, note, reference, actor.id, from],
      );
      const row = rows[0];
      if (row && input.status === "rejected") {
        // Give back exactly the kinds of XP the request took.
        const spent = await db.query<{ earned: number }>(
          `select withdrawable_amount as earned from xp_ledger
            where user_id = $1 and reason = 'withdrawal' and reference_id = $2`,
          [row.user_id, id],
        );
        await credit(db, row.user_id, row.xp_deducted, "withdrawal_refund", id, `Refund ${id}`, {
          withdrawableAmount: spent.rows[0] ? -spent.rows[0].earned : row.xp_deducted,
        });
      }
      if (row)
        await auditMoney(
          db,
          { user: actor, ipHash: ctx.ipHash },
          `withdrawal.${input.status}`,
          { type: "withdrawal", id },
          `${id}: ${row.amount_etb} ETB ${input.status}`,
          {
            method: row.method,
            amountEtb: row.amount_etb,
            amountUsdt: row.amount_usdt == null ? null : Number(row.amount_usdt),
            xp: row.xp_deducted,
            reference,
          },
        );
      return !!row;
    });
    (changed ? updated : skipped).push(id);
  }
  return { updated, skipped };
}

/**
 * The last payouts shown to everyone, with nothing that identifies who received them. Only real
 * ones: paid to a student's account that is not a test account, with a usable transaction
 * reference, and covered entirely by XP that student earned. Others stay in the staff records.
 */
export async function recentPayouts() {
  const rows = await q<{
    method: string;
    bank_id: string | null;
    amount_etb: number;
    amount_usdt: string | null;
    paid_at: Date | string;
    transaction_reference: string | null;
  }>(
    `select w.method, w.bank_id, w.amount_etb, w.amount_usdt, w.paid_at, w.transaction_reference
       from withdrawals w
       join users u on u.id = w.user_id
       join xp_ledger l on l.user_id = w.user_id and l.reason = 'withdrawal' and l.reference_id = w.id
      where w.status = 'paid' and u.role = 'student' and not u.is_test
        and w.transaction_reference is not null and l.withdrawable_amount = l.amount
        and exists (select 1 from xp_ledger e
                     where e.user_id = w.user_id and e.reason in ('exam_pass', 'reading')
                       and e.created_at <= w.requested_at)
      order by w.paid_at desc limit 20`,
  );
  const real = rows.filter((r) => validPayoutReference(r.transaction_reference)).slice(0, 5);
  return real.map((r) => ({
    channel: r.method === "usdt" ? "Binance USDT" : (getBankById(r.bank_id ?? "")?.short ?? "Bank"),
    amount: r.method === "usdt" ? `${Number(r.amount_usdt)} USDT` : `${r.amount_etb} ETB`,
    paidOn: new Date(r.paid_at).toISOString().slice(0, 10),
  }));
}
