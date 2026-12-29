/**
 * The ETB price of 1 USDT. It lives in the published "rewards-control" section, which is what
 * payouts read, but only this service changes it, so every change is checked and recorded.
 */
import { RULES } from "../../lib/business-rules";
import { ApiError, roleCan } from "../../lib/platform/constants";
import { requireUser, type Ctx } from "../auth/ctx.server";
import { q, tx } from "../db/client.server";
import { audit } from "./audit.server";
import { invalidateCache } from "./cache.server";
import { assertConsoleOpen } from "./console-access.server";

const SLICE = "rewards-control";
const ACTION = "payment.usdt_rate_changed";
export const MIN_RATE = 1;
export const MAX_RATE = 100_000;
/** A bigger change than this is more often a typing mistake, so it needs its own confirmation. */
export const LARGE_CHANGE = 0.5;

export type RateChange = { from: number; to: number; by: string; at: string };

async function assertMayManage(ctx: Ctx) {
  const user = requireUser(ctx);
  if (!roleCan(user.role, "payments.manage") && !roleCan(user.role, "settings.manage")) {
    throw new ApiError(403, "forbidden", "You don't have permission to manage the USDT rate.");
  }
  await assertConsoleOpen(user);
  return user;
}

function parseSaved(json: string | undefined): Record<string, unknown> {
  try {
    const value: unknown = json ? JSON.parse(json) : null;
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const rateOf = (saved: Record<string, unknown>) => {
  const n = Number(saved.etbPerUsdt);
  return Number.isFinite(n) && n > 0 ? n : RULES.etbPerUsdt;
};

export async function getUsdtRate(ctx: Ctx): Promise<{ rate: number; history: RateChange[] }> {
  await assertMayManage(ctx);
  const [row] = await q<{ value: { json: string } }>(
    `select value from published_state where key = $1`,
    [SLICE],
  );
  const changes = await q<{
    actor_label: string | null;
    metadata: { from: number; to: number };
    created_at: Date | string;
  }>(
    `select actor_label, metadata, created_at from audit_logs
      where action = $1 order by id desc limit 5`,
    [ACTION],
  );
  return {
    rate: rateOf(parseSaved(row?.value.json)),
    history: changes.map((c) => ({
      from: c.metadata.from,
      to: c.metadata.to,
      // The log keeps "Name <email>"; the card only needs the name.
      by: (c.actor_label ?? "system").replace(/\s*<[^>]*>$/, ""),
      at: new Date(c.created_at).toISOString(),
    })),
  };
}

/** `expected` is the rate the admin was looking at; a different current rate refuses the change. */
export async function setUsdtRate(
  ctx: Ctx,
  input: { rate: number; expected: number; confirmLarge?: boolean },
) {
  await assertMayManage(ctx);
  const rate = Number(input?.rate);
  if (
    !Number.isFinite(rate) ||
    rate < MIN_RATE ||
    rate > MAX_RATE ||
    Math.abs(rate * 100 - Math.round(rate * 100)) > 1e-6
  ) {
    throw new ApiError(
      400,
      "bad_rate",
      `Enter a rate from ${MIN_RATE} to ${MAX_RATE.toLocaleString("en-US")} ETB, with at most 2 decimals.`,
    );
  }
  const stale = () =>
    new ApiError(409, "stale_rate", "The rate changed while you were editing. Check it again.");

  const result = await tx(async (db) => {
    const cur = await db.query<{ value: { json: string }; revision: number }>(
      `select value, revision from published_state where key = $1`,
      [SLICE],
    );
    const saved = parseSaved(cur.rows[0]?.value.json);
    const from = rateOf(saved);
    if (from !== Number(input.expected)) throw stale();
    const previousRevision = cur.rows[0]?.revision ?? 0;
    if (Math.abs(rate - from) / from > LARGE_CHANGE && input.confirmLarge !== true) {
      throw new ApiError(
        409,
        "large_rate_change",
        `That changes the rate by more than ${LARGE_CHANGE * 100}%. Check it, then confirm the large change.`,
        { from, to: rate },
      );
    }
    if (from === rate) return { rate, revision: previousRevision, previousRevision };

    const next = await db.query<{ revision: number }>(
      `insert into published_state (key, value, updated_by) values ($1, $2::jsonb, $3)
       on conflict (key) do update
         set value = excluded.value, updated_by = excluded.updated_by, updated_at = now(),
             revision = published_state.revision + 1
         where published_state.revision = $4::int
       returning revision`,
      [
        SLICE,
        JSON.stringify({ json: JSON.stringify({ ...saved, etbPerUsdt: rate }) }),
        ctx.user!.id,
        previousRevision,
      ],
    );
    if (!next.rows[0]) throw stale();
    await audit(
      ctx,
      ACTION,
      { type: "setting", id: SLICE },
      `1 USDT: ${from} ETB to ${rate} ETB`,
      { from, to: rate },
      db,
    );
    return { rate, revision: next.rows[0].revision, previousRevision };
  });
  // Payouts read a cached copy of the published settings: drop it so the new rate applies at once.
  invalidateCache("published:");
  return result;
}
