/**
 * Which provider/model serves a request, and which ones are unusable right now.
 *
 * Without this memory a used-up daily quota or a rejected key is retried dozens of times per
 * lecture. Server-only; state is per server process.
 */
import { createHash } from "node:crypto";

import { RETIRED_AI_MODELS, type AiProviderId } from "./ai-providers";

export type AiFailureKind =
  | "quota" // daily or billing quota used up — hours
  | "rate-limit" // per-minute throttling — seconds
  | "auth" // key rejected
  | "model" // model or endpoint not found
  | "busy" // provider overloaded (5xx)
  | "network" // timeout or connection
  | "other";

export interface AiFailure {
  kind: AiFailureKind;
  status?: number;
  message: string;
  retryAfterMs?: number;
}

export interface AiRoute {
  provider: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  source: "caller" | "saved" | "env";
  /** Requests per minute this server allows itself; 0 = no limit. */
  rpm: number;
}

/** Never let a key reach a log, a job record or an error message. */
export function redact(text: string, apiKey?: string): string {
  let out = apiKey && apiKey.length >= 6 ? text.split(apiKey).join("[key]") : text;
  out = out.replace(/\b(sk-|gsk_|AIza|AQ\.)[A-Za-z0-9_\-*.]{4,}/g, "[key]");
  return out;
}

const UNIT_MS: Record<string, number> = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };

export function parseRetryDelay(text: string, header?: string | null): number | undefined {
  if (header) {
    const secs = Number(header);
    if (Number.isFinite(secs)) return Math.round(secs * 1000);
    const when = Date.parse(header);
    if (Number.isFinite(when)) return Math.max(0, when - Date.now());
  }
  const google = text.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  if (google) return Math.round(Number(google[1]) * 1000);
  const spoken = text.match(/(?:retry|try again) in ((?:\d+(?:\.\d+)?(?:ms|h|m|s))+)/i);
  if (!spoken) return undefined;
  let total = 0;
  for (const m of spoken[1].matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g))
    total += Number(m[1]) * UNIT_MS[m[2]];
  return Math.round(total);
}

/** Gemini answers with `[{error}]`, others with `{error}`: take whichever message is there. */
function messageFrom(body: string | undefined, fallback: string): string {
  if (body) {
    try {
      const json = JSON.parse(body);
      const err = (Array.isArray(json) ? json[0] : json)?.error;
      const msg = typeof err === "string" ? err : err?.message;
      if (msg) return String(msg);
    } catch {
      return body;
    }
  }
  return fallback;
}

export function classifyAiFailure(input: {
  status?: number;
  body?: string;
  message?: string;
  retryAfter?: string | null;
  apiKey?: string;
}): AiFailure {
  const { status } = input;
  const text = `${input.body ?? ""} ${input.message ?? ""}`;
  const retryAfterMs = parseRetryDelay(text, input.retryAfter);
  const short = redact(messageFrom(input.body, input.message ?? "request failed"), input.apiKey)
    .replace(/\s+/g, " ")
    .slice(0, 200);
  const failure = (kind: AiFailureKind): AiFailure => ({
    kind,
    status,
    message: status ? `HTTP ${status} ${short.replace(new RegExp(`^${status}\\s*`), "")}` : short,
    retryAfterMs,
  });

  if (status === 401 || status === 403) return failure("auth");
  if (
    /api[_ ]key[_ ](not valid|invalid)|API_KEY_INVALID|invalid api key|incorrect api key/i.test(
      text,
    )
  )
    return failure("auth");
  if (status === 402) return failure("quota");
  if (status === 429) {
    // Gemini words both limits the same ("exceeded your current quota"): only the quota id tells.
    if (/PerDay|insufficient_quota|per day|\bRPD\b|\bTPD\b|insufficient balance/i.test(text))
      return failure("quota");
    if (/PerMinute|per minute|\bRPM\b|\bTPM\b/i.test(text)) return failure("rate-limit");
    return failure((retryAfterMs ?? 0) > 10 * 60_000 ? "quota" : "rate-limit");
  }
  if (
    status === 404 ||
    (status === 400 &&
      /model.{0,80}(not found|does not exist|not supported|decommissioned)/i.test(text))
  )
    return failure("model");
  if (status && status >= 500) return failure("busy");
  if (
    !status &&
    /timeout|timed out|abort|ECONN|ENOTFOUND|fetch failed|connection|network/i.test(text)
  )
    return failure("network");
  return failure("other");
}

/* ── Health ────────────────────────────────────────────────── */

interface Block {
  kind: AiFailureKind;
  until: number;
  message: string;
}

const blocks = new Map<string, Block>();
/** route → timestamps of the requests made in the last minute. */
const recent = new Map<string, number[]>();
/** Last time quota blocks were synced from Postgres (per serverless process). */
let lastDbQuotaSyncAt = 0;
const DB_QUOTA_WINDOW_MS = 3_600_000;
const DB_QUOTA_SYNC_TTL_MS = 60_000;
const DB_QUOTA_TIMEOUT_MS = 800;
/** After a used-up daily quota the provider's other models are left alone for this long. */
const PROVIDER_REST_MS = 60_000;

/** Changes when the key or address changes, so a corrected key is tried at once. */
export function routeId(route: AiRoute): string {
  return createHash("sha256")
    .update(`${route.provider}|${route.baseUrl}|${route.apiKey}`)
    .digest("hex")
    .slice(0, 16);
}

const GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
const OPENROUTER_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
];

export function modelCandidates(route: AiRoute): string[] {
  const retired = RETIRED_AI_MODELS[route.provider as AiProviderId] ?? [];
  const clean = (list: string[]) =>
    [...new Set(list)].filter((m) => Boolean(m) && !retired.includes(m));
  if (route.provider === "groq") {
    // Groq shut its Llama 3.x models down on 2026-08-16; saved settings may still name one.
    if (!route.model || retired.includes(route.model)) return [...GROQ_MODELS];
    if (GROQ_MODELS.includes(route.model)) return clean([route.model, ...GROQ_MODELS]);
    return [route.model];
  }
  if (route.provider === "openrouter") {
    // Replace retired openrouter/free (returns empty finish_reason=length after 38-49s) with named free models.
    if (!route.model || retired.includes(route.model)) return [...OPENROUTER_MODELS];
    if (OPENROUTER_MODELS.includes(route.model)) return clean([route.model, ...OPENROUTER_MODELS]);
    return clean([route.model]);
  }
  if (route.provider !== "gemini") return clean([route.model]);
  // Prioritize gemini-3.5-flash-lite ahead of gemini-3.8-flash and legacy aliases.
  const primary =
    route.model && (route.source === "caller" || route.model !== "gemini-3.8-flash")
      ? route.model
      : "gemini-3.5-flash-lite";
  const ordered =
    route.model === "gemini-3.8-flash" && route.source !== "caller"
      ? ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"]
      : [primary, "gemini-flash-lite-latest", "gemini-flash-latest"];
  // Pinned Gemini versions get retired; the "-latest" aliases keep working.
  return clean(ordered);
}

export type QuotaCooldownRow = {
  provider: string;
  model: string;
  at: number;
  message: string;
  kind?: "quota" | "auth";
};

/**
 * Hydrate in-memory quota blocks from Postgres (`ai_usage_events`) so cold serverless instances
 * skip exhausted daily quotas. If the DB check fails or is slow, silently continues without it.
 */
export async function syncQuotaBlocksFromDb(
  routes: AiRoute[],
  opts: {
    now?: number;
    ttlMs?: number;
    timeoutMs?: number;
    windowMs?: number;
    force?: boolean;
    loader?: (windowMs: number, now: number) => Promise<QuotaCooldownRow[]>;
  } = {},
): Promise<boolean> {
  if (!routes.length) return false;
  const now = opts.now ?? Date.now();
  const ttlMs = opts.ttlMs ?? DB_QUOTA_SYNC_TTL_MS;
  if (!opts.force && lastDbQuotaSyncAt && now - lastDbQuotaSyncAt < ttlMs) return false;
  const windowMs = opts.windowMs ?? DB_QUOTA_WINDOW_MS;
  const timeoutMs = opts.timeoutMs ?? DB_QUOTA_TIMEOUT_MS;
  lastDbQuotaSyncAt = now;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const load =
      opts.loader ??
      (async (w: number, n: number) => {
        const { readRecentQuotaCooldowns } = await import("./ai-usage.server");
        return readRecentQuotaCooldowns(w, n);
      });
    const rows = await Promise.race<QuotaCooldownRow[]>([
      load(windowMs, now),
      new Promise<QuotaCooldownRow[]>((_, reject) => {
        timer = setTimeout(() => reject(new Error("quota_sync_timeout")), timeoutMs);
        timer.unref?.();
      }),
    ]);
    for (const row of rows) {
      const isAuth = row.kind === "auth";
      const until = row.at + (isAuth ? 10 * 60_000 : windowMs);
      if (until <= now) continue;
      for (const route of routes) {
        if (route.provider !== row.provider) continue;
        // An auth rejection condemns the whole provider route on cold start too.
        const key = `${routeId(route)}|${isAuth ? "*" : row.model}`;
        const existing = blocks.get(key);
        if (!existing || existing.until < until) {
          blocks.set(key, { kind: isAuth ? "auth" : "quota", until, message: row.message });
        }
      }
    }
    return true;
  } catch {
    // Database check is best-effort only: continue without blocking generation.
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** The block that keeps this model out longest: the provider's own, or one for this model. */
export function blockFor(route: AiRoute, model: string, now = Date.now()): Block | undefined {
  const id = routeId(route);
  let found: Block | undefined;
  for (const key of [`${id}|*`, `${id}|${model}`]) {
    const block = blocks.get(key);
    if (block && block.until > now && (!found || block.until > found.until)) found = block;
  }
  return found;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function recordFailure(
  route: AiRoute,
  model: string,
  failure: AiFailure,
  now = Date.now(),
): void {
  const windowMs =
    failure.kind === "quota"
      ? clamp(failure.retryAfterMs ?? 3_600_000, 60_000, 3_600_000) // look again within the hour
      : failure.kind === "rate-limit"
        ? clamp(failure.retryAfterMs ?? 30_000, 2000, 120_000)
        : failure.kind === "auth" || failure.kind === "model"
          ? 10 * 60_000
          : 0; // one-off trouble: the caller's retry is enough
  if (!windowMs) return;
  const id = routeId(route);
  const block = { kind: failure.kind, until: now + windowMs, message: failure.message };
  // A rejected key condemns every model of the route.
  blocks.set(`${id}|${failure.kind === "auth" ? "*" : model}`, block);
  // A 429 rests the whole provider: asking its other models at once only spends more of the quota.
  if (failure.kind !== "rate-limit" && failure.kind !== "quota") return;
  const until = now + (failure.kind === "rate-limit" ? windowMs : PROVIDER_REST_MS);
  const rest = blocks.get(`${id}|*`);
  if (!rest || rest.until < until)
    blocks.set(`${id}|*`, { kind: "rate-limit", until, message: failure.message });
}

/** A success shows the key and model work. A cooldown still runs out by itself: with requests in
 * parallel, an older one succeeding says nothing about the 429 that came after it was sent. */
export function recordSuccess(route: AiRoute, model: string): void {
  for (const key of [`${routeId(route)}|*`, `${routeId(route)}|${model}`])
    if (blocks.get(key)?.kind !== "rate-limit") blocks.delete(key);
}

export function clearRouteHealth(route: AiRoute): void {
  const id = routeId(route);
  for (const key of [...blocks.keys()]) if (key.startsWith(`${id}|`)) blocks.delete(key);
}

export function resetRouterState(): void {
  blocks.clear();
  recent.clear();
  lastDbQuotaSyncAt = 0;
}

const lastMinute = (route: AiRoute, now: number) =>
  (recent.get(routeId(route)) ?? []).filter((t) => now - t < 60_000);

export function requestsLastMinute(route: AiRoute, now = Date.now()): number {
  return lastMinute(route, now).length;
}

/** Milliseconds until this route may send again (0 = now). */
export function slotWaitMs(route: AiRoute, now = Date.now()): number {
  if (!route.rpm) return 0;
  const times = lastMinute(route, now);
  return times.length < route.rpm ? 0 : times[times.length - route.rpm] + 60_000 - now;
}

export function takeSlot(route: AiRoute, now = Date.now()): void {
  recent.set(routeId(route), [...lastMinute(route, now), now]);
}

/** Everything that could be tried right now, best first. */
export function openAttempts(
  routes: AiRoute[],
  now = Date.now(),
): Array<{ route: AiRoute; model: string }> {
  return routes.flatMap((route) =>
    slotWaitMs(route, now) > 0
      ? []
      : modelCandidates(route)
          .filter((model) => !blockFor(route, model, now))
          .map((model) => ({ route, model })),
  );
}

export type RouteState =
  | { state: "ready" }
  | { state: "cooling" | "down"; kind: AiFailureKind; until: number; message: string };

/** "down" needs an admin or hours; "cooling" clears by itself in seconds. */
export function routeState(route: AiRoute, now = Date.now()): RouteState {
  const found = modelCandidates(route).map((m) => blockFor(route, m, now));
  if (found.length === 0) {
    return {
      state: "down",
      kind: "model",
      until: now + 10 * 60_000,
      message: "No active model configured for this provider",
    };
  }
  if (found.every(Boolean)) {
    const all = found as Block[];
    const soonest = all.reduce((a, b) => (b.until < a.until ? b : a));
    const long = all.every((b) => b.kind !== "rate-limit");
    return {
      state: long ? "down" : "cooling",
      kind: all[0].kind,
      until: soonest.until,
      message: all[0].message,
    };
  }
  const wait = slotWaitMs(route, now);
  return wait > 0
    ? {
        state: "cooling",
        kind: "rate-limit",
        until: now + wait,
        message: "Per-minute request limit reached",
      }
    : { state: "ready" };
}

/** Milliseconds until something can be tried again, or null when nothing will recover soon. */
export function msUntilOpen(routes: AiRoute[], now = Date.now()): number | null {
  const waits = routes.flatMap((route) => {
    const state = routeState(route, now);
    return state.state === "down" ? [] : [state.state === "cooling" ? state.until - now : 0];
  });
  return waits.length ? Math.max(0, Math.min(...waits)) : null;
}

const WHY: Record<AiFailureKind, string> = {
  quota: "its daily or billing quota is used up",
  "rate-limit": "it is rate limited",
  auth: "its API key was rejected",
  model: "its model or address was not found",
  busy: "it is overloaded",
  network: "it cannot be reached",
  other: "it is failing",
};

/**
 * The error to report when no route can be tried. The client reads the prefix: `AI_UNAVAILABLE`
 * means stop asking, `AI_BUSY` means wait the stated time and try again.
 */
export function unavailableError(
  routes: AiRoute[],
  labels: (provider: string) => string = (p) => p,
  now = Date.now(),
): Error | null {
  if (openAttempts(routes, now).length) return null;
  const states = routes.map((route) => ({ route, state: routeState(route, now) }));
  if (states.every((s) => s.state.state === "down")) {
    const kind = (states[0].state as { kind: AiFailureKind }).kind;
    const why = states
      .map((s) => `${labels(s.route.provider)}: ${WHY[(s.state as { kind: AiFailureKind }).kind]}`)
      .join("; ");
    return new Error(`AI_UNAVAILABLE(${kind}): ${why}.`);
  }
  const seconds = Math.max(1, Math.ceil((msUntilOpen(routes, now) ?? 30_000) / 1000));
  return new Error(`AI_BUSY: 429 rate limit on every provider — retry-after=${seconds}s`);
}
