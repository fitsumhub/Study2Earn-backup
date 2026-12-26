/**
 * What happens when the server says a session is gone: the browser forgets its copy of the account,
 * sends the person to sign in, and brings them back afterwards.
 */

export const SESSION_EXPIRED_EVENT = "study2earn:session-expired";

/** True for a server answer that means "your session ended", not a wrong password or a refusal. */
export function isSessionExpired(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const answer = value as { ok?: unknown; error?: { status?: unknown; code?: unknown } };
  return (
    answer.ok === false && answer.error?.status === 401 && answer.error?.code === "unauthenticated"
  );
}

/** Tell the app a server call found no session. Does nothing on the server. */
export function reportSessionExpired() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

const SIGN_IN_PAGES = ["/login", "/register", "/admin/login"];

/** A path on this site that is safe to return to after signing in, or null. */
export function safeRedirect(target: unknown): string | null {
  if (typeof target !== "string" || !target.startsWith("/")) return null;
  // Browsers read "//host" and "/\host" as another site.
  if (target.startsWith("//") || target.includes("\\")) return null;
  const path = target.split(/[?#]/)[0];
  return SIGN_IN_PAGES.includes(path) ? null : target;
}

/** Where to send someone whose session ended while on `pathname`. Null: leave them where they are. */
export function expiredLoginTarget(
  pathname: string,
  href: string,
): { to: "/login" | "/admin/login"; redirect: string | undefined } | null {
  if (SIGN_IN_PAGES.includes(pathname)) return null;
  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  return { to: admin ? "/admin/login" : "/login", redirect: safeRedirect(href) ?? undefined };
}
