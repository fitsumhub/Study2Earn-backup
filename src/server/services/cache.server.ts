/**
 * Tiny in-process TTL cache with request coalescing (many simultaneous misses → one query).
 * Per server instance only: on serverless each instance has its own, which is fine for
 * short-lived, read-mostly data like the blog home page. Content edits call `invalidateCache`.
 */
type Entry = { p: Promise<unknown>; at: number };
type G = typeof globalThis & { __s2eCache?: Map<string, Entry> };

const store = () => ((globalThis as G).__s2eCache ??= new Map());

export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const s = store();
  const hit = s.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.p as Promise<T>;
  const p = fn();
  s.set(key, { p, at: Date.now() });
  p.catch(() => {
    if (s.get(key)?.p === p) s.delete(key); // never cache a failure
  });
  if (s.size > 500) {
    const oldest = [...s.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) s.delete(oldest[0]);
  }
  return p;
}

export function invalidateCache(prefix = "") {
  const s = store();
  for (const k of [...s.keys()]) if (k.startsWith(prefix)) s.delete(k);
}
