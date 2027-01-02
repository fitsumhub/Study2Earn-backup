/** Spending XP on rewards and frames. The price always comes from the server's catalogue. */
import { ApiError } from "../../lib/platform/constants";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { q, tx } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { enforceRate } from "../security/ratelimit.server";
import { assertCanSpend, balanceOf, credit, lockUser } from "./ledger.server";
import { frameCatalog, rewardCatalog, rewardsHubRules } from "./money-settings.server";

export type Redeemed = {
  id: string;
  title: string;
  tag: string;
  xp: number;
  balance: number;
  redeemedAt: string;
};

async function findItem(input: { kind: string; itemId: string; label?: string }) {
  const wanted = String(input.itemId ?? "");
  if (input.kind === "frame") {
    const frame = (await frameCatalog()).find((f) => f.id === wanted && f.active !== false);
    if (!frame || frame.type !== "xp" || !frame.price) return null;
    return { title: frame.name, tag: "frame", xp: Math.round(frame.price) };
  }
  const reward = (await rewardCatalog()).find((r) => r.id === wanted || r.title === wanted);
  if (!reward) return null;
  // The VIP item lets the student pick which theme they get.
  const label = plainText(input.label ?? "", 60);
  const custom = reward.tag.toLowerCase() === "theme" && /vip|custom/i.test(reward.title);
  return {
    title: custom && label ? label : reward.title,
    tag: reward.tag,
    xp: Math.round(reward.xp),
  };
}

export async function redeem(
  ctx: Ctx,
  input: { kind: "reward" | "frame"; itemId: string; label?: string; key: string },
): Promise<Redeemed> {
  const user = requireUser(ctx);
  enforceRate(`redeem:${user.id}`, 20, 600_000, "redemptions");
  const key = String(input.key ?? "");
  if (key.length < 8 || key.length > 80)
    throw new ApiError(400, "bad_key", "Reload the page and try again.");
  const hub = await rewardsHubRules();
  if (!hub.hubEnabled) {
    throw new ApiError(409, "rewards_paused", "The Rewards Hub is paused for maintenance.");
  }
  if (input.kind === "frame" && !hub.framesEnabled) {
    throw new ApiError(409, "section_paused", "The Frames marketplace is paused right now.");
  }
  if (input.kind !== "frame" && !hub.catalogEnabled) {
    throw new ApiError(409, "section_paused", "The Reward Catalog is paused right now.");
  }
  const item = await findItem(input);
  if (!item) throw new ApiError(404, "not_found", "That reward is not available.");
  const tag = item.tag.toLowerCase();
  if (tag === "etb" || tag === "usdt")
    throw new ApiError(400, "not_redeemable", "Cash payouts are requested from the Withdraw tab.");
  if (!(item.xp > 0)) throw new ApiError(400, "not_redeemable", "That reward has no price.");
  // Frames and themes are owned for good; perks such as ad-free days can be bought again.
  const permanent = tag === "frame" || tag === "theme";
  const reference = permanent ? `item:${item.title.toLowerCase()}` : `once:${key}`;

  return tx(async (db) => {
    await lockUser(db, user.id);
    const owned = await db.query<{ id: string; created_at: Date; amount: number }>(
      `select id, created_at, amount from xp_ledger
        where user_id = $1 and reason = 'redemption' and reference_id = $2`,
      [user.id, reference],
    );
    let row = owned.rows[0] ?? null;
    if (row && permanent) throw new ApiError(409, "already_redeemed", "You already own this.");
    if (!row) {
      await assertCanSpend(db, user.id, item.xp);
      const paid = await credit(
        db,
        user.id,
        -item.xp,
        "redemption",
        reference,
        `${item.title}|${item.tag}`,
      );
      row = { ...paid!, amount: -item.xp, created_at: new Date(paid!.created_at) };
    }
    return {
      id: row.id,
      title: item.title,
      tag: item.tag,
      xp: -row.amount,
      balance: await balanceOf(db, user.id),
      redeemedAt: new Date(row.created_at).toISOString(),
    };
  });
}

type LedgerRow = { id: string; amount: number; note: string | null; created_at: Date };

function toRecord(r: LedgerRow) {
  const [title, tag] = (r.note ?? "Reward|Reward").split("|");
  return {
    id: r.id,
    title,
    tag: tag || "Reward",
    xp: -r.amount,
    redeemedAt: new Date(r.created_at).toISOString(),
  };
}

export async function myRedemptions(ctx: Ctx) {
  const user = requireUser(ctx);
  const rows = await q<LedgerRow>(
    `select id, amount, note, created_at from xp_ledger
      where user_id = $1 and reason = 'redemption' order by created_at desc limit 200`,
    [user.id],
  );
  return rows.map(toRecord);
}

/** Every account's redemptions, for the admin screens. */
export async function adminListRedemptions(ctx: Ctx) {
  requirePerm(ctx, "users.manage");
  const rows = await q<LedgerRow & { user_id: string; name: string }>(
    `select l.id, l.amount, l.note, l.created_at, l.user_id, u.name
       from xp_ledger l join users u on u.id = l.user_id
      where l.reason = 'redemption' order by l.created_at desc limit 500`,
  );
  return rows.map((r) => ({ ...toRecord(r), userId: r.user_id, userName: r.name }));
}
