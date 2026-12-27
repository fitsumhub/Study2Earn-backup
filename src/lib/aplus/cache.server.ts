/**
 * Per-user AI chunk cache keyed strictly by:
 *   userId + task + contentHash + promptVersion + model
 *
 * Private user uploads are NEVER shared across different user IDs.
 * Uses PostgreSQL (`ai_study_chunk_cache`) when open, backed by a bounded in-memory LRU map.
 * All DB errors are non-fatal so slow/unreachable DB checks never block generation.
 */
import { createHash } from "node:crypto";

import { isDbOpen, q1, run } from "../../server/db/client.server";

export interface ChunkCacheKeyInput {
  userId: string;
  task: "notes" | "cards" | "exam" | "cards+exam";
  contentHash: string;
  promptVersion: number;
  model: string;
}

export interface CachedChunkEntry<T = unknown> {
  payload: T;
  provider: string;
  model: string;
  promptVersion: number;
  contentHash: string;
}

const MEM_MAX = 300;
const g = globalThis as { __s2eChunkCache?: Map<string, CachedChunkEntry> };
const memCache = () => (g.__s2eChunkCache ??= new Map());

/** Deterministic per-user cache key combining contentHash + promptVersion + model + task. */
export function buildChunkCacheKey(input: ChunkCacheKeyInput): string {
  const normalizedModel = input.model.trim().toLowerCase() || "default";
  const digest = createHash("sha256")
    .update(
      `${input.task}|${input.contentHash}|v${Math.max(0, Math.round(input.promptVersion))}|${normalizedModel}`,
    )
    .digest("hex")
    .slice(0, 40);
  return digest;
}

function memKey(userId: string, cacheKey: string): string {
  return `${userId}::${cacheKey}`;
}

export function clearMemoryChunkCache(userId?: string): void {
  if (!userId) {
    memCache().clear();
    return;
  }
  const prefix = `${userId}::`;
  for (const k of [...memCache().keys()]) {
    if (k.startsWith(prefix)) memCache().delete(k);
  }
}

export async function readChunkCache<T>(
  input: ChunkCacheKeyInput,
  opts: { timeoutMs?: number } = {},
): Promise<CachedChunkEntry<T> | null> {
  const uid = input.userId?.trim();
  if (!uid || !input.contentHash) return null;
  const cacheKey = buildChunkCacheKey(input);
  const mk = memKey(uid, cacheKey);
  const mem = memCache().get(mk);
  if (mem) {
    // Bump LRU order
    memCache().delete(mk);
    memCache().set(mk, mem);
    return mem as CachedChunkEntry<T>;
  }
  if (!isDbOpen()) return null;

  const timeoutMs = opts.timeoutMs ?? 800;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const row = await Promise.race([
      q1<{
        payload_json: unknown;
        provider: string;
        model: string;
        prompt_version: number;
        content_hash: string;
      }>(
        `select payload_json, provider, model, prompt_version, content_hash
         from ai_study_chunk_cache
         where user_id = $1 and cache_key = $2`,
        [uid, cacheKey],
      ),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
        timer.unref?.();
      }),
    ]);
    if (!row || !row.payload_json) return null;
    const entry: CachedChunkEntry<T> = {
      payload: row.payload_json as T,
      provider: String(row.provider || ""),
      model: String(row.model || input.model),
      promptVersion: Number(row.prompt_version ?? input.promptVersion),
      contentHash: String(row.content_hash || input.contentHash),
    };
    if (memCache().size >= MEM_MAX) {
      const oldest = memCache().keys().next().value;
      if (oldest) memCache().delete(oldest);
    }
    memCache().set(mk, entry);
    return entry;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function writeChunkCache<T>(
  input: ChunkCacheKeyInput & { provider: string; payload: T },
): Promise<void> {
  const uid = input.userId?.trim();
  if (!uid || !input.contentHash) return;
  const cacheKey = buildChunkCacheKey(input);
  const mk = memKey(uid, cacheKey);
  const entry: CachedChunkEntry<T> = {
    payload: input.payload,
    provider: input.provider,
    model: input.model,
    promptVersion: input.promptVersion,
    contentHash: input.contentHash,
  };
  if (memCache().size >= MEM_MAX) {
    const oldest = memCache().keys().next().value;
    if (oldest) memCache().delete(oldest);
  }
  memCache().set(mk, entry);
  if (!isDbOpen()) return;
  try {
    await run(
      `insert into ai_study_chunk_cache (
         user_id, cache_key, task, content_hash, prompt_version, model, provider, payload_json, created_at, updated_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, now(), now())
       on conflict (user_id, cache_key) do update set
         payload_json = excluded.payload_json,
         provider = excluded.provider,
         updated_at = now()`,
      [
        uid,
        cacheKey,
        input.task,
        input.contentHash,
        Math.max(0, Math.round(input.promptVersion)),
        input.model.slice(0, 120),
        input.provider.slice(0, 80),
        JSON.stringify(input.payload),
      ],
    );
  } catch {
    // Cache writes are strictly best-effort and must never fail generation.
  }
}
