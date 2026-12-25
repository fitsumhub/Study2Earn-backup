/**
 * Rate limits.
 *
 * `enforceRate` / `rateLimit` keep a sliding window in process memory. A Worker (like any
 * serverless host) runs many short-lived copies, each with its own memory, so those only blunt a
 * burst. `enforceSharedRate` also counts in the database, for the actions where a real limit
 * matters (accounts, passwords, uploads, submissions, comments). Login lockout is separate and
 * also in the database (users.server.ts). Read limits stay in memory: they cost no query.
 */
import { ApiError } from "../../lib/platform/constants";
import { isWorkers } from "../../lib/platform/runtime";
import { q1, run } from "../db/client.server";
import { isProd } from "../env.server";

type G = typeof globalThis & { __s2eRate?: Map<string, number[]>; __s2eRateCalls?: number };
const g = globalThis as G;

export type RateResult = { ok: boolean; remaining: number; retryAfterSec: number };

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): RateResult {
  const store = (g.__s2eRate ??= new Map<string, number[]>());
  const cutoff = now - windowMs;
  const hits = (store.get(key) ?? []).filter((t) => t > cutoff);
  if (hits.length >= limit) {
    store.set(key, hits);
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000)),
    };
  }
  hits.push(now);
  store.set(key, hits);

  // Cheap periodic sweep so the map can't grow without bound.
  g.__s2eRateCalls = (g.__s2eRateCalls ?? 0) + 1;
  if (g.__s2eRateCalls % 500 === 0) {
    for (const [k, v] of store) {
      if (!v.length || v[v.length - 1] <= now - 3_600_000) store.delete(k);
    }
  }
  return { ok: true, remaining: limit - hits.length, retryAfterSec: 0 };
}

const tooMany = (what: string, seconds: number) =>
  new ApiError(429, "rate_limited", `Too many ${what}. Please wait ${seconds}s and try again.`);

/** Throws a 429 ApiError when the caller is over the limit. */
export function enforceRate(key: string, limit: number, windowMs: number, what = "requests") {
  const r = rateLimit(key, limit, windowMs);
  if (!r.ok) throw tooMany(what, r.retryAfterSec);
}

/** The same, counted in the database too, so the limit holds whichever copy answers. */
export async function enforceSharedRate(
  key: string,
  limit: number,
  windowMs: number,
  what = "requests",
) {
  enforceRate(key, limit, windowMs, what); // a burst at one copy is stopped without a query
  // Development and the test suites are one process, where memory is the whole truth.
  if (!isProd() && !isWorkers()) return;
  let row: { hits: number; wait: number } | null;
  try {
    row = await q1<{ hits: number; wait: number }>(
      `insert into rate_limits (key, hits, resets_at) values ($1, 1, now() + make_interval(secs => $2))
       on conflict (key) do update set
         hits = case when rate_limits.resets_at <= now() then 1 else rate_limits.hits + 1 end,
         resets_at = case when rate_limits.resets_at <= now() then excluded.resets_at
                          else rate_limits.resets_at end
       returning hits, ceil(extract(epoch from resets_at - now()))::int as wait`,
      [key, windowMs / 1000],
    );
    if (Math.random() < 0.01)
      await run(`delete from rate_limits where resets_at < now() - interval '1 day'`);
  } catch (e) {
    // Better to let a request through than to lock everyone out; memory still limits this copy.
    console.error("[rate-limit] shared count failed:", (e as Error).message);
    return;
  }
  if (row && row.hits > limit) throw tooMany(what, Math.max(1, row.wait));
}

export function resetRateLimits() {
  g.__s2eRate?.clear();
}
