/** Invite codes and their XP, recorded when the invited person creates a server account. */
import { randomInt } from "node:crypto";

import { RULES } from "../../lib/business-rules";
import { ApiError } from "../../lib/platform/constants";
import {
  computeReferralLeaderboard,
  DEFAULT_REFERRAL_CONTROL,
  evaluateReferralCounting,
  type ReferralControl,
  type ReferralPeriod,
} from "../../lib/referral-control-store";
import { DEFAULT_REFERRAL_TIERS, type ReferralTierConfig } from "../../lib/referral-tiers-store";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { q, q1, run, tx, type Db } from "../db/client.server";
import { audit, auditMoney } from "./audit.server";
import { credit, lockUser } from "./ledger.server";
import { publishedJson } from "./money-settings.server";

async function control(): Promise<ReferralControl> {
  const saved = await publishedJson<Partial<ReferralControl>>("referral-control", {});
  const list = (value: unknown) => (Array.isArray(value) ? (value as string[]) : []);
  return {
    ...DEFAULT_REFERRAL_CONTROL,
    ...saved,
    allowedUserIds: list(saved.allowedUserIds),
    blockedUserIds: list(saved.blockedUserIds),
    stoppedCountUserIds: list(saved.stoppedCountUserIds),
  };
}

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Admins list students by the id they see, which may be the older browser one. */
const listedIn = (who: { id: string; legacyId?: string | null }) => (ids: string[]) =>
  ids.includes(who.id) || (!!who.legacyId && ids.includes(who.legacyId));

function mayRefer(who: { id: string; legacyId?: string | null }, rules: ReferralControl) {
  const listed = listedIn(who);
  if (!rules.enabled || listed(rules.blockedUserIds)) return false;
  return rules.mode !== "selected" || listed(rules.allowedUserIds);
}

export async function ensureCode(userId: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await q1<{ referral_code: string | null }>(
      `select referral_code from users where id = $1`,
      [userId],
    );
    if (row?.referral_code) return row.referral_code;
    const code = `S2E-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;
    try {
      await run(`update users set referral_code = $2 where id = $1 and referral_code is null`, [
        userId,
        code,
      ]);
    } catch {
      /* someone else has that code: try another */
    }
  }
  throw new ApiError(500, "code_failed", "Could not create your invite code. Try again.");
}

/** Gmail ignores dots and "+tags": every spelling is one mailbox. */
export function mailboxKey(email: string): string {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  const base = local.split("+")[0];
  const gmail = domain === "gmail.com" || domain === "googlemail.com";
  return `${gmail ? base.replace(/\./g, "") : base}@${gmail ? "gmail.com" : domain}`;
}

/**
 * Called once, right after an account is created with an invite code. It only remembers who invited
 * whom: nobody is paid until the new student is shown to be real (settleReferral).
 */
export async function creditSignup(
  friend: { id: string; email: string },
  rawCode: string,
  ipHash?: string | null,
): Promise<void> {
  const code = String(rawCode ?? "")
    .trim()
    .toUpperCase();
  if (!code) return;
  const referrer = await q1<{ id: string; legacy_id: string | null; email: string }>(
    `select id, legacy_id, email from users where referral_code = $1 and status = 'active'`,
    [code],
  );
  if (!referrer || referrer.id === friend.id) return;
  const rules = await control();
  if (!mayRefer({ id: referrer.id, legacyId: referrer.legacy_id }, rules)) return;

  // The same mailbox spelled another way is the same person: the referrer, or someone already here.
  const mailbox = mailboxKey(friend.email);
  const [local, domain] = mailbox.split("@");
  const others = await q<{ email: string }>(
    `select email from users
      where id <> $1 and lower(split_part(email, '@', 2)) = any($2::text[])
        and replace(split_part(split_part(lower(email), '@', 1), '+', 1), '.', '') = $3`,
    [
      friend.id,
      domain === "gmail.com" ? ["gmail.com", "googlemail.com"] : [domain],
      local.replace(/\./g, ""),
    ],
  );
  const duplicate = others.some((o) => mailboxKey(o.email) === mailbox);
  await run(
    `insert into referrals (referrer_id, referred_id, counted, xp, reason, status, signup_ip_hash)
     values ($1, $2, false, 0, $3, $4, $5) on conflict (referred_id) do nothing`,
    [
      referrer.id,
      friend.id,
      duplicate ? "Same mailbox as an existing account" : WAITING,
      duplicate ? "rejected" : "pending",
      ipHash ?? null,
    ],
  );
}

const WAITING = `Waiting for a confirmed email and ${RULES.referralReadingMinutes} minutes of reading or a passed exam`;

/** What shows the invited student is real, or null: an exam that paid, or enough counted reading. */
async function qualifyingActivity(db: Db, userId: string): Promise<string | null> {
  const { rows } = await db.query<{ exam: boolean; seconds: number }>(
    `select exists (select 1 from xp_ledger
                     where user_id = $1 and reason = 'exam_pass' and amount > 0) as exam,
            (select coalesce(sum(seconds), 0)::int from reading_days where user_id = $1) as seconds`,
    [userId],
  );
  if (rows[0]?.exam) return "exam";
  return (rows[0]?.seconds ?? 0) >= RULES.referralReadingMinutes * 60 ? "reading" : null;
}

/**
 * Pay for one invite, once, when the invited student has a confirmed email and has really studied.
 * Safe to call at any time and from several places at once: the referral row and the referrer are
 * locked, and the ledger refuses a second payment. Returns true when it paid.
 */
export async function settleReferral(friendId: string): Promise<boolean> {
  const pending = await q1<{ id: string }>(
    `select id from referrals where referred_id = $1 and status = 'pending'`,
    [friendId],
  );
  if (!pending) return false;
  const rules = await control();
  const tiers = await publishedJson<ReferralTierConfig[]>("referral-tiers", DEFAULT_REFERRAL_TIERS);

  return tx(async (db) => {
    const found = await db.query<{
      id: string;
      referrer_id: string;
      signup_ip_hash: string | null;
    }>(`select id, referrer_id, signup_ip_hash from referrals where id = $1`, [pending.id]);
    const referral = found.rows[0];
    if (!referral) return false;
    // Always the referrer first, so two invites of one student settle one after the other.
    await lockUser(db, referral.referrer_id);
    const state = await db.query<{ status: string }>(
      `select status from referrals where id = $1 for update`,
      [referral.id],
    );
    if (state.rows[0]?.status !== "pending") return false;

    const people = await db.query<{
      id: string;
      legacy_id: string | null;
      status: string;
      email_verified: boolean;
      email: string;
    }>(
      `select id, legacy_id, status, email_verified, email from users where id = any($1::uuid[])`,
      [[friendId, referral.referrer_id]],
    );
    const friend = people.rows.find((p) => p.id === friendId);
    const referrer = people.rows.find((p) => p.id === referral.referrer_id);
    if (!friend || !referrer) return false;
    if (friend.status !== "active" || !friend.email_verified) return false;
    if (referrer.status !== "active" || !referrer.email_verified) return false;
    const activity = await qualifyingActivity(db, friendId);
    if (!activity) return false;

    const close = async (status: "held" | "rejected", reason: string) => {
      await db.query(
        `update referrals set status = $2, reason = $3, qualified_at = now(), qualified_by = $4
          where id = $1`,
        [referral.id, status, reason, activity],
      );
      await auditMoney(
        db,
        { user: null },
        `referral.${status}`,
        { type: "referral", id: referral.id },
        reason,
        { referrerId: referrer.id, friendId },
      );
      return false;
    };

    const who = { id: referrer.id, legacyId: referrer.legacy_id };
    if (!mayRefer(who, rules)) return close("rejected", "This student may not refer");
    const counts = await db.query<{ rewarded: number; same_address: number }>(
      `select count(*) filter (where status = 'rewarded' and counted)::int as rewarded,
              count(*) filter (where signup_ip_hash = $2 and id <> $3)::int as same_address
         from referrals where referrer_id = $1`,
      [referrer.id, referral.signup_ip_hash, referral.id],
    );
    const { rewarded, same_address } = counts.rows[0];
    const verdict = evaluateReferralCounting(
      referrer.id,
      undefined,
      friendId,
      {
        ...rules,
        maxPerUser: 0, // checked below, from the locked rows
        stoppedCountUserIds: listedIn(who)(rules.stoppedCountUserIds) ? [referrer.id] : [],
      },
      [],
    );
    if (!verdict.counted) return close("held", verdict.reason ?? "Not counted");
    const cap = rules.maxPerUser > 0 ? rules.maxPerUser : RULES.referralMaxPerUser;
    if (rewarded >= cap) return close("rejected", `Referral cap reached (${cap})`);
    // A shared campus connection is normal, so this asks staff to look instead of refusing.
    if (referral.signup_ip_hash && same_address >= RULES.referralSameAddressLimit)
      return close("held", "Several invites from one address: needs a staff check");

    await db.query(
      `update referrals set status = 'rewarded', counted = true, xp = $2, reason = null,
              qualified_at = now(), qualified_by = $3 where id = $1`,
      [referral.id, rules.referrerXp, activity],
    );
    await credit(db, referrer.id, rules.referrerXp, "referral", friendId, "Invited a student");
    await credit(
      db,
      friendId,
      rules.friendBonusXp,
      "referral_welcome",
      referrer.id,
      "Joined with an invite code",
    );
    const paidTiers: string[] = [];
    for (const tier of tiers) {
      if (rewarded + 1 < tier.count || tier.xpBonus <= 0) continue;
      const paid = await credit(
        db,
        referrer.id,
        tier.xpBonus,
        "referral_tier",
        tier.id,
        tier.reward,
      );
      if (paid) paidTiers.push(tier.id);
    }
    await auditMoney(
      db,
      { user: null },
      "referral.reward",
      { type: "referral", id: referral.id },
      `Invite rewarded: ${rules.referrerXp} XP and ${rules.friendBonusXp} XP`,
      {
        referrerId: referrer.id,
        friendId,
        activity,
        referrerXp: rules.referrerXp,
        friendXp: rules.friendBonusXp,
        tiers: paidTiers,
      },
    );
    return true;
  });
}

/** After study or a confirmed email. A problem here must never undo what the student just did. */
export async function settleReferralQuietly(friendId: string): Promise<void> {
  try {
    await settleReferral(friendId);
  } catch (e) {
    // Still pending, so the next exam, reading block or sign-in tries again.
    console.error("[referrals] settling failed:", (e as Error).message);
  }
}

export async function myReferrals(ctx: Ctx) {
  const user = requireUser(ctx);
  const code = await ensureCode(user.id);
  const rows = await q<{
    id: string;
    name: string;
    university: string | null;
    counted: boolean;
    status: string;
    xp: number;
    created_at: Date | string;
  }>(
    `select r.id, u.name, u.university, r.counted, r.status, r.xp, r.created_at
       from referrals r join users u on u.id = r.referred_id
      where r.referrer_id = $1 order by r.created_at desc limit 500`,
    [user.id],
  );
  const tier = await q1<{ n: number }>(
    `select coalesce(sum(amount), 0)::int as n from xp_ledger
      where user_id = $1 and reason = 'referral_tier'`,
    [user.id],
  );
  const me = await q1<{ legacy_id: string | null }>(`select legacy_id from users where id = $1`, [
    user.id,
  ]);
  return {
    code,
    canRefer: mayRefer({ id: user.id, legacyId: me?.legacy_id }, await control()),
    tierXp: tier?.n ?? 0,
    referrals: rows.map((r) => ({
      id: r.id,
      name: r.name,
      university: r.university ?? "",
      status: r.counted ? ("completed" as const) : ("signed_up" as const),
      waitingFor: r.status === "pending" ? WAITING : undefined,
      xpEarned: r.counted ? r.xp : 0,
      date: new Date(r.created_at).toISOString(),
    })),
  };
}

/** Top referrers for a period. Only names and counts, plus which row is the caller's. */
export async function referralBoard(ctx: Ctx, input: { period: ReferralPeriod }) {
  const user = requireUser(ctx);
  const rows = await q<{
    referrer_id: string;
    name: string;
    xp: number;
    created_at: Date | string;
  }>(
    `select r.referrer_id, a.name, r.xp, r.created_at
       from referrals r join users a on a.id = r.referrer_id
      where r.counted and a.status = 'active'
      order by r.created_at desc limit 20000`,
  );
  return computeReferralLeaderboard(
    rows.map((r) => ({
      id: "",
      referrerId: r.referrer_id,
      referrerName: r.name,
      referredId: "",
      referredName: "",
      university: "",
      ts: new Date(r.created_at).getTime(),
      xp: r.xp,
      counted: true,
    })),
    input.period,
  )
    .slice(0, 100)
    .map((row) => ({ ...row, mine: row.userId === user.id }));
}

export async function adminListReferrals(ctx: Ctx) {
  requirePerm(ctx, "users.manage");
  const rows = await q<{
    id: string;
    referrer_id: string;
    referrer_name: string;
    referred_id: string;
    referred_name: string;
    referred_email: string;
    university: string | null;
    counted: boolean;
    xp: number;
    reason: string | null;
    created_at: Date | string;
  }>(
    `select r.id, r.referrer_id, a.name as referrer_name, r.referred_id, b.name as referred_name,
            b.email as referred_email, b.university, r.counted, r.xp, r.reason, r.created_at
       from referrals r
       join users a on a.id = r.referrer_id
       join users b on b.id = r.referred_id
      order by r.created_at desc limit 1000`,
  );
  return rows.map((r) => ({
    id: r.id,
    referrerId: r.referrer_id,
    referrerName: r.referrer_name,
    referredId: r.referred_id,
    referredName: r.referred_name,
    referredEmail: r.referred_email,
    university: r.university ?? "",
    counted: r.counted,
    xp: r.counted ? r.xp : 0,
    reason: r.reason ?? undefined,
    ts: new Date(r.created_at).getTime(),
  }));
}

/** Stop or resume counting one referral, taking back or returning the referrer's XP. */
export async function adminSetReferralCounted(
  ctx: Ctx,
  input: { id: string; counted: boolean },
): Promise<{ changed: boolean }> {
  const actor = requirePerm(ctx, "users.manage");
  const rules = await control();
  const counted = input.counted === true;
  const changed = await tx(async (db) => {
    const before = await db.query<{
      referrer_id: string;
      referred_id: string;
      xp: number;
      counted: boolean;
    }>(`select referrer_id, referred_id, xp, counted from referrals where id = $1 for update`, [
      input.id,
    ]);
    const row = before.rows[0];
    if (!row || row.counted === counted) return false;
    if (counted) {
      const friend = await db.query<{ email_verified: boolean }>(
        `select email_verified from users where id = $1`,
        [row.referred_id],
      );
      if (!friend.rows[0]?.email_verified || !(await qualifyingActivity(db, row.referred_id)))
        throw new ApiError(
          409,
          "not_qualified",
          "This invited student has not confirmed an email and studied yet, so the invite cannot be paid.",
        );
    }
    const xp = counted ? rules.referrerXp : 0;
    await db.query(
      `update referrals
          set counted = $2, xp = $3, reason = $4, qualified_at = coalesce(qualified_at, now()),
              status = case when $2 then 'rewarded' else 'rejected' end
        where id = $1`,
      [input.id, counted, xp, counted ? null : "Counting stopped by admin"],
    );
    await credit(
      db,
      row.referrer_id,
      counted ? xp : -row.xp,
      counted ? "referral_restore" : "referral_revoke",
      `${input.id}:${Date.now()}`,
      counted ? "Referral counted again" : "Referral removed by staff",
    );
    return true;
  });
  if (changed)
    await audit(
      { user: actor, ipHash: ctx.ipHash },
      counted ? "referral.restore" : "referral.revoke",
      { type: "referral", id: input.id },
    );
  return { changed };
}
