/**
 * Tracks the currently signed-in user ID in client memory so browser-local caches
 * (`study-set-store`, `aplus/jobs`, `study-coach-store`, workspace sessions) stay
 * isolated between accounts and never leak User A's private data to User B on the same browser.
 */

let currentUserId: string | null = null;
const LISTENERS = new Set<() => void>();

export function getActiveStorageUserId(): string | null {
  return currentUserId;
}

export function setActiveStorageUserId(userId: string | null): void {
  const normalized = userId?.trim() || null;
  if (normalized === currentUserId) return;
  currentUserId = normalized;
  for (const fn of LISTENERS) {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  }
}

export function subscribeActiveStorageUser(cb: () => void): () => void {
  LISTENERS.add(cb);
  return () => {
    LISTENERS.delete(cb);
  };
}

export function scopedKey(baseKey: string, userId = currentUserId): string {
  return userId ? `${baseKey}:u:${userId}` : baseKey;
}
