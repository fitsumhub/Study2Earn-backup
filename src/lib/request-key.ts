/**
 * A fresh id for one intended action (a withdrawal, a purchase), so the server can tell a retry
 * from a second request. `randomUUID` needs https or localhost, hence the fallback.
 */
export function newRequestKey(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`
  );
}
