/** Invite codes and their XP, recorded when the invited person creates a server account. */
import { randomInt } from "node:crypto";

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
import { q, q1, run, tx } from "../db/client.server";
import { audit } from "./audit.server";
import { credit, lockUser } from "./ledger.server";
import { integrityRules, publishedJson } from "./money-settings.server";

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

/** Called once, right after an account is created with an invite code. */
export async function creditSignup(
  friend: { id: string; email: string },
  rawCode: string,
): Promise<void> {
  const code = String(rawCode ?? "")
    .trim()
    .toUpperCase();
  if (!code) return;
  const referrer = await q1<{ id: string; legacy_id: string | null }>(
    `select id, legacy_id from users where referral_code = $1 and status = 'active'`,
    [code],
  );
  if (!referrer || referrer.id === friend.id) return;
  const rules = await control();
  const who = { id: referrer.id, legacyId: referrer.legacy_id };
  if (!mayRefer(who, rules)) return;
  const listed = listedIn(who);

  const history = await q<{ referrer_id: string; referred_id: string; counted: boolean }>(
    `select referrer_id, referred_id, counted from referrals where referrer_id = $1`,
    [referrer.id],
  );
  const verdict = evaluateReferralCounting(
    referrer.id,
    undefined,
    friend.id,
    {
      ...rules,
      stoppedCountUserIds: listed(rules.stoppedCountUserIds) ? [referrer.id] : [],
    },
    history.map((h) => ({
      referrerId: h.referrer_id,
      referredId: h.referred_id,
      counted: h.counted,
    })) as Parameters<typeof evaluateReferralCounting>[4],
  );
  const tiers = await publishedJson<ReferralTierConfig[]>("referral-tiers", DEFAULT_REFERRAL_TIERS);
  const shields = await integrityRules();

  await tx(async (db) => {
    await lockUser(db, referrer.id);
    let farmBlocked = false;
    if (verdict.counted && Number.isFinite(shields.referralFarmMaxPerDay)) {
      const recent = await db.query<{ n: number }>(
        `select count(*)::int as n from referrals
          where referrer_id = $1 and counted and created_at >= now() - interval '24 hours'`,
        [referrer.id],
      );
      if ((recent.rows[0]?.n ?? 0) >= shields.referralFarmMaxPerDay) {
        farmBlocked = true;
      }
    }
    const finalCounted = verdict.counted && !farmBlocked;
    const finalReason = farmBlocked ? "daily_farm_shield" : (verdict.reason ?? null);
    const added = await db.query<{ id: string }>(
      `insert into referrals (referrer_id, referred_id, counted, xp, reason)
       values ($1, $2, $3, $4, $5) on conflict (referred_id) do nothing returning id`,
      [referrer.id, friend.id, finalCounted, finalCounted ? rules.referrerXp : 0, finalReason],
    );
    if (!added.rows.length || !finalCounted) return;
    await credit(db, referrer.id, rules.referrerXp, "referral", friend.id, "Invited a student");
    await credit(
      db,
      friend.id,
      rules.friendBonusXp,
      "referral_welcome",
      referrer.id,
      "Joined with an invite code",
    );
    const counted = await db.query<{ n: number }>(
      `select count(*)::int as n from referrals where referrer_id = $1 and counted`,
      [referrer.id],
    );
    for (const tier of tiers) {
      if (counted.rows[0].n >= tier.count && tier.xpBonus > 0)
        await credit(db, referrer.id, tier.xpBonus, "referral_tier", tier.id, tier.reward);
    }
  });
}

export async function myReferrals(ctx: Ctx) {
  const user = requireUser(ctx);
  const code = await ensureCode(user.id);
  const rows = await q<{
    id: string;
    name: string;
    university: string | null;
    counted: boolean;
    xp: number;
    created_at: Date | string;
  }>(
    `select r.id, u.name, u.university, r.counted, r.xp, r.created_at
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
    const before = await db.query<{ referrer_id: string; xp: number; counted: boolean }>(
      `select referrer_id, xp, counted from referrals where id = $1 for update`,
      [input.id],
    );
    const row = before.rows[0];
    if (!row || row.counted === counted) return false;
    const xp = counted ? rules.referrerXp : 0;
    await db.query(`update referrals set counted = $2, xp = $3, reason = $4 where id = $1`, [
      input.id,
      counted,
      xp,
      counted ? null : "Counting stopped by admin",
    ]);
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
