/**
 * Sliding-window rate limiter held in process memory.
 *
 * Honest limits: on serverless each instance keeps its own window, so this blunts abuse (spam,
 * brute force, scraping) but is not a global guarantee — put the platform's firewall / WAF in
 * front for hard limits. Login lockout is additionally DB-backed (see users.server.ts).
 */
import { ApiError } from "../../lib/platform/constants";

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

/** Throws a 429 ApiError when the caller is over the limit. */
export function enforceRate(key: string, limit: number, windowMs: number, what = "requests") {
  const r = rateLimit(key, limit, windowMs);
  if (!r.ok) {
    throw new ApiError(
      429,
      "rate_limited",
      `Too many ${what}. Please wait ${r.retryAfterSec}s and try again.`,
    );
  }
}

export function resetRateLimits() {
  g.__s2eRate?.clear();
}
