/**
 * Resilience helpers for the generation pipeline. Pure (no browser / server imports) so the failure
 * paths — a provider that never answers, throttling, cancellation — can be unit-tested.
 */
import type { ChunkField, ChunkResult } from "./types";

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A provider that never answers within 15s must not stall the pipeline. */
export const CALL_TIMEOUT_MS = 15_000;

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`The AI provider did not answer within ${Math.round(ms / 1000)}s`)),
      ms,
    );
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export const RATE_LIMITED = /429|rate.?limit|quota|resource.?exhausted|overloaded|503/i;

/** Network errors where pausing for the browser's `online` event beats burning AI retries. */
export const NETWORK_OFFLINE =
  /failed to fetch|networkerror|load failed|network request failed|err_internet_disconnected|internet disconnected/i;

export function isNetworkOfflineError(message: string): boolean {
  if (NETWORK_OFFLINE.test(message)) return true;
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Wait until the browser reports it is back online (or `signal` aborts / `maxWaitMs` elapses).
 * Returns `true` when it is safe to resume, `false` when cancelled or timed out.
 */
export function waitForOnline(signal?: AbortSignal, maxWaitMs = 5 * 60_000): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  const hasWindow = typeof window !== "undefined" && typeof window.addEventListener === "function";
  if (!hasWindow) return Promise.resolve(false);

  const alreadyOnline = typeof navigator === "undefined" || navigator.onLine !== false;
  return new Promise<boolean>((resolve) => {
    let done = false;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(capTimer);
      if (pollTimer) clearTimeout(pollTimer);
      window.removeEventListener("online", onOnline);
      signal?.removeEventListener("abort", onAbort);
      resolve(ok);
    };
    const onOnline = () => finish(true);
    const onAbort = () => finish(false);
    const capTimer = setTimeout(() => finish(false), maxWaitMs);

    window.addEventListener("online", onOnline, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });

    // Some browsers emit "Failed to fetch" while navigator.onLine still reads true.
    // Give a brief grace window for the offline/online events; if still online, retry promptly.
    if (alreadyOnline) {
      pollTimer = setTimeout(() => {
        if (typeof navigator === "undefined" || navigator.onLine !== false) finish(true);
      }, 2500);
    }
  });
}

/** The server's word that no provider can serve a request (used-up quota, rejected keys). */
const UNAVAILABLE = /AI_UNAVAILABLE(?:\([a-z-]+\))?:?\s*/;

/** Why AI can't be used, or null when the error is an ordinary, retryable one. */
export function unavailableReason(message: string): string | null {
  return UNAVAILABLE.test(message)
    ? message.replace(/^[\s\S]*?AI_UNAVAILABLE(?:\([a-z-]+\))?:?\s*/, "")
    : null;
}

/** The wait the server asked for ("retry-after=12s"), in milliseconds. */
export function retryAfterMs(message: string): number | null {
  const m = message.match(/retry-after=(\d+)s/);
  return m ? Number(m[1]) * 1000 : null;
}

export interface RetryOptions {
  signal?: AbortSignal;
  /** Total attempts (not retries). */
  tries?: number;
  /** Per-attempt wall-clock limit. */
  timeoutMs?: number;
  /** Called after every failed attempt. */
  onFail?: (attempt: number, message: string) => void;
  /** Called when a network drop pauses retries until connectivity returns. */
  onOffline?: (message: string) => void;
  /** Called when connectivity returns and the paused attempt resumes. */
  onOnline?: () => void;
  /** Test seam replacing `waitForOnline`. */
  waitForOnlineFn?: (signal?: AbortSignal) => Promise<boolean>;
  /** Max number of offline pauses per call without consuming `tries`. */
  maxOfflinePauses?: number;
  /** Backoff base; throttling errors wait longer (6× base per attempt). Tests shrink it. */
  baseDelayMs?: number;
  /** Optional predicate to abort retries early without converting the error to AI_UNAVAILABLE. */
  stopIf?: (message: string) => boolean;
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const {
    signal,
    tries = 2,
    timeoutMs = CALL_TIMEOUT_MS,
    onFail,
    onOffline,
    onOnline,
    waitForOnlineFn = waitForOnline,
    maxOfflinePauses = 3,
    baseDelayMs = 1200,
    stopIf,
  } = opts;
  let err: unknown;
  let offlinePauses = 0;
  for (let i = 0; i < tries; i++) {
    if (signal?.aborted) throw new Error("cancelled");
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (e) {
      err = e;
      const message = String((e as Error)?.message ?? e);
      if (/NO_AI_KEY/.test(message) || UNAVAILABLE.test(message) || stopIf?.(message)) throw e; // retrying can't help
      if (isNetworkOfflineError(message) && offlinePauses < maxOfflinePauses) {
        offlinePauses++;
        onOffline?.(message);
        const resumed = await waitForOnlineFn(signal);
        if (signal?.aborted) throw new Error("cancelled");
        if (resumed) {
          onOnline?.();
          i -= 1; // Do not waste a retry attempt on a dropped connection.
          continue;
        }
      }
      onFail?.(i + 1, message);
      if (i < tries - 1) {
        // Back off harder when the provider is throttling us; add jitter so parallel workers spread out.
        const base = RATE_LIMITED.test(message) ? baseDelayMs * 5 * (i + 1) : baseDelayMs * 2 ** i;
        const asked = Math.min(60_000, retryAfterMs(message) ?? 0);
        await sleep(Math.max(base, asked) + Math.random() * baseDelayMs * 0.6);
      }
    }
  }
  throw err instanceof Error ? err : new Error("request failed");
}

/** Run `worker` over `items` with at most `limit` in flight; stops taking new items once aborted. */
export async function pool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  let i = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      if (signal?.aborted) return;
      const item = items[i++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

/**
 * How many requests to keep in flight: halved when the provider throttles (once per burst), raised
 * again one step at a time while requests succeed.
 */
export function createLimit(start: number, min: number, max: number, now = Date.now) {
  let value = start;
  let streak = 0;
  let cutAt = -Infinity;
  return {
    get value() {
      return value;
    },
    throttled() {
      streak = 0;
      if (now() - cutAt < 5000) return; // the other requests of the same burst
      cutAt = now();
      value = Math.max(min, Math.ceil(value / 2));
    },
    succeeded() {
      if (++streak >= 5 && value < max) {
        value++;
        streak = 0;
      }
    },
  };
}

/** `pool` with a limit that may change while it runs. Items are started in order. */
export function adaptivePool<T>(
  items: T[],
  limit: { readonly value: number },
  worker: (item: T) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let next = 0;
    let active = 0;
    let failed = false;
    const pump = () => {
      if (failed) return;
      while (active < Math.max(1, limit.value) && next < items.length && !signal?.aborted) {
        active++;
        worker(items[next++]).then(
          () => {
            active--;
            pump();
          },
          (e) => {
            failed = true;
            reject(e);
          },
        );
      }
      if (active === 0 && (next >= items.length || signal?.aborted)) resolve();
    };
    pump();
  });
}

/** Like `sleep`, but ends early (without throwing) once `signal` aborts. */
export function sleepUnlessAborted(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal?.addEventListener("abort", finish, { once: true });
  });
}

export const CHUNK_FIELDS: readonly ChunkField[] = ["notes", "cards", "questions"];

/** The fields of a stored chunk result that the offline fallback (not the AI) wrote. */
export function offlineFieldsOf(r: ChunkResult | undefined): ChunkField[] {
  if (!r || r.engine === "ai") return [];
  const present = CHUNK_FIELDS.filter((f) => r[f] !== undefined);
  // Results saved before provenance was tracked have no list: everything in them counts as offline.
  return r.offline ? present.filter((f) => r.offline!.includes(f)) : present;
}

/**
 * What a section gets when the AI gave nothing for it. An earlier AI-written version stays: a
 * rebuild must never swap it for offline content. Otherwise the offline engine writes it.
 */
export function sectionStandIn(
  field: ChunkField,
  previous: ChunkResult | undefined,
  offline: () => ChunkResult,
  /** A retry with AI: what the AI does not answer stays as it was, also when it was offline-built. */
  keepOffline = false,
): { value: unknown; usedOffline: boolean } {
  const before = previous?.[field];
  const written = before !== undefined && !(Array.isArray(before) && before.length === 0);
  if (written) {
    const wasOffline = offlineFieldsOf(previous).includes(field);
    if (!wasOffline || keepOffline) return { value: before, usedOffline: wasOffline };
  }
  return { value: offline()[field], usedOffline: true };
}

/** Did a retry put AI-written content where the offline engine's had been? */
export function aiReplacedSomething(
  before: Record<string, ChunkResult>,
  after: Record<string, ChunkResult>,
) {
  return Object.entries(before).some(([key, value]) =>
    offlineFieldsOf(value).some(
      (f) => after[key]?.[f] !== undefined && !offlineFieldsOf(after[key]).includes(f),
    ),
  );
}

/** Rebuild `engine` / `offline` from the set of fields that are still offline-built. */
function withProvenance(r: ChunkResult, offline: Set<ChunkField>): ChunkResult {
  const next: ChunkResult = { ...r, engine: offline.size ? "offline" : "ai" };
  delete next.offline;
  if (offline.size) next.offline = CHUNK_FIELDS.filter((f) => offline.has(f));
  return next;
}

/**
 * Merge one finished task (notes | cards | questions) into a chunk's result. Always merge into the
 * *latest* stored result: the three tasks of a chunk run concurrently and finish in any order, so
 * merging into a copy taken when the task started would erase whichever result landed first.
 * Also used to replace an offline-built field with a later AI one: `usedOffline = false` clears it
 * from the offline list, and the chunk turns "ai" once nothing offline is left in it.
 */
export function mergeChunkResult(
  latest: ChunkResult | undefined,
  field: ChunkField,
  value: unknown,
  usedOffline: boolean,
  ai: boolean,
): ChunkResult {
  const base: ChunkResult = latest ?? { engine: ai ? "ai" : "offline" };
  const offline = new Set(offlineFieldsOf(base));
  if (usedOffline) offline.add(field);
  else offline.delete(field);
  return withProvenance({ ...base, [field]: value } as ChunkResult, offline);
}

/**
 * Remove the offline-built fields of a chunk result so only they get regenerated. What the AI
 * already wrote is kept. Returns `undefined` when nothing is left, and how many fields were removed.
 */
export function dropOfflineFields(r: ChunkResult): {
  result: ChunkResult | undefined;
  removed: number;
} {
  const off = offlineFieldsOf(r);
  if (!off.length) return { result: r, removed: 0 };
  const next: ChunkResult = { ...r };
  for (const f of off) delete next[f];
  const left = CHUNK_FIELDS.some((f) => next[f] !== undefined);
  return { result: left ? withProvenance(next, new Set()) : undefined, removed: off.length };
}

/**
 * What "Retry with AI" works from: the results with only the offline-written parts cleared, and how
 * many parts that was. `null` when nothing records how the set was built.
 */
export function withoutOfflineParts(results: Record<string, ChunkResult>) {
  if (!Object.keys(results).length) return null;
  const kept: Record<string, ChunkResult> = {};
  let cleared = 0;
  for (const [key, value] of Object.entries(results)) {
    const { result, removed } = dropOfflineFields(value);
    cleared += removed;
    if (result) kept[key] = result;
  }
  return { results: kept, cleared };
}
