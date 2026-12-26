/**
 * Browser-local records are kept per account, so one student never sees another's on a shared
 * browser. The account comes from the stored sign-in itself: every page agrees on it from its first
 * render, with nothing to set up.
 */
import { readAuth, readRegisteredUsers } from "@/lib/auth-store";

export function getActiveStorageUserId(): string | null {
  return readAuth().user?.id?.trim() || null;
}

export function scopedKey(baseKey: string, userId = getActiveStorageUserId()): string {
  return userId ? `${baseKey}:u:${userId}` : baseKey;
}

/**
 * The key for study history (mistakes, exam progress). A signed-out visitor has a bucket of their
 * own, so nothing an account did shows after sign-out.
 */
export function historyKey(baseKey: string): string {
  adoptSharedRecord(baseKey);
  const userId = getActiveStorageUserId();
  return userId ? scopedKey(baseKey, userId) : `${baseKey}:guest`;
}

/**
 * History used to sit under one shared key. It moves to the only account this browser has seen, or
 * to the guest if there has been none. With several accounts its owner is unknown: it stays where
 * it is, unread.
 */
function adoptSharedRecord(baseKey: string) {
  const shared = localStorage.getItem(baseKey);
  if (shared === null) return;
  const accounts = readRegisteredUsers();
  if (accounts.length > 1) return;
  const key = accounts[0] ? scopedKey(baseKey, accounts[0].id) : `${baseKey}:guest`;
  if (localStorage.getItem(key) !== null) return;
  try {
    localStorage.setItem(key, shared);
    localStorage.removeItem(baseKey);
  } catch {
    /* storage full: the record stays where it is */
  }
}

/**
 * A `useSyncExternalStore` snapshot of one history record: parsed again only when the account or
 * the stored text changes, so it stays the same object between renders.
 */
export function historySnapshot<T>(baseKey: string, read: () => T): () => T {
  let seen: string | undefined;
  let value: T;
  return () => {
    const key = historyKey(baseKey);
    const next = `${key}\n${localStorage.getItem(key) ?? ""}`;
    if (next !== seen) {
      seen = next;
      value = read();
    }
    return value;
  };
}
