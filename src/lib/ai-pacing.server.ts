/**
 * Request pacing shared by every server instance.
 *
 * A provider key has a per-minute allowance (`rpm`; Gemini's free tier allows 15). The in-process
 * counter in ai-router.server.ts sees only the requests of one serverless instance, so several
 * instances, or several jobs at once, can together send more than the allowance and draw 429s.
 * Here each request takes the provider's next free slot in one statement on `ai_provider_pacing`,
 * with slots spaced 60 s / rpm apart. A request whose slot is further off than its caller allows is
 * refused without reaching the provider. If the database cannot be reached the request goes ahead:
 * pacing must never stop generation. Server-only.
 */

/** The longest a generation call waits for its slot; a longer wait is refused at once. */
export const GENERATION_MAX_WAIT_MS = 12_000;
/** The longest a chat reply waits for its slot before another provider is tried. */
export const CHAT_MAX_WAIT_MS = 8_000;
/** The database check is best-effort: past this, the request goes ahead unpaced. */
export const PACING_DB_TIMEOUT_MS = 800;

/** Milliseconds between two requests that keeps a key inside `rpm` requests a minute. */
export function requestIntervalMs(rpm: number): number {
  return Math.ceil(60_000 / rpm);
}

/**
 * When a request arriving at `nowMs` may start, given the next free slot. `TAKE_SLOT_SQL` applies
 * the same rule; the tests check that the two agree.
 */
export function slotFor(
  nextFreeMs: number,
  nowMs: number,
  maxWaitMs: number,
): { startMs: number; waitMs: number; ok: boolean } {
  const startMs = Math.max(nowMs, nextFreeMs);
  const waitMs = startMs - nowMs;
  return { startMs, waitMs, ok: waitMs <= maxWaitMs };
}

/**
 * One statement, so concurrent instances queue on the provider's row. `clock` is read once and used
 * for both the new row and the comparison. The row changes only when the slot is within the caller's
 * wait, so a refused request leaves the schedule as it was.
 */
const TAKE_SLOT_SQL = `
with clock as (
  select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as now_ms
), taken as (
  insert into ai_provider_pacing as p (provider, next_free_ms)
  select $1::text, clock.now_ms + $2::float8 from clock
  on conflict (provider) do update
    set next_free_ms = greatest(excluded.next_free_ms - $2::float8, p.next_free_ms) + $2::float8
    where greatest(excluded.next_free_ms - $2::float8, p.next_free_ms)
          - (excluded.next_free_ms - $2::float8) <= $3::float8
  returning p.next_free_ms
)
select
  (select now_ms from clock) as now_ms,
  (select max(next_free_ms) from taken) as taken_next_ms,
  (select next_free_ms from ai_provider_pacing where provider = $1::text) as prev_next_ms
`;

interface SlotRow {
  now_ms: number | string;
  taken_next_ms: number | string | null;
  prev_next_ms: number | string | null;
}

async function takeSlot(
  provider: string,
  intervalMs: number,
  maxWaitMs: number,
): Promise<{ ok: boolean; waitMs: number }> {
  const { getDb } = await import("../server/db/client.server");
  const db = await getDb();
  const { rows } = await db.query<SlotRow>(TAKE_SLOT_SQL, [provider, intervalMs, maxWaitMs]);
  const row = rows[0];
  const nowMs = Number(row.now_ms);
  if (row.taken_next_ms != null) {
    // Taken: the slot starts one interval before the stored next-free time.
    const startMs = Number(row.taken_next_ms) - intervalMs;
    return { ok: true, waitMs: Math.max(0, startMs - nowMs) };
  }
  const prev = row.prev_next_ms == null ? 0 : Number(row.prev_next_ms);
  return { ok: false, waitMs: slotFor(prev, nowMs, maxWaitMs).waitMs };
}

let warnedOnce = false;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("pacing_timeout")), ms);
    timer.unref?.();
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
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

/**
 * Takes the provider's next free slot, sleeping until it starts. Returns `ok: false` without
 * sleeping when that slot is further off than `maxWaitMs`: the request must then not be sent.
 * Providers without an `rpm` limit, and any database failure, return `ok: true` at once.
 */
export async function reserveProviderSlot(
  route: { provider: string; rpm: number },
  opts: { maxWaitMs: number; signal?: AbortSignal },
): Promise<{ ok: boolean; waitMs: number }> {
  // Test-only switch: the chat-stream tests replay many calls within milliseconds and assert
  // failover timing, so pacing would make them wait. Never set in production.
  if (process.env.S2E_DISABLE_AI_PACING === "1") return { ok: true, waitMs: 0 };
  if (!(route.rpm > 0)) return { ok: true, waitMs: 0 };
  let slot: { ok: boolean; waitMs: number };
  try {
    slot = await withTimeout(
      takeSlot(route.provider, requestIntervalMs(route.rpm), opts.maxWaitMs),
      PACING_DB_TIMEOUT_MS,
    );
  } catch (err) {
    if (!warnedOnce) {
      warnedOnce = true;
      console.warn("[ai] request pacing skipped:", err instanceof Error ? err.message : String(err));
    }
    return { ok: true, waitMs: 0 };
  }
  if (!slot.ok) return slot;
  if (slot.waitMs > 0) await sleep(slot.waitMs, opts.signal);
  return slot;
}
