/**
 * Server-side sessions. The browser holds an opaque random token in an HttpOnly cookie; the
 * database holds only its SHA-256, so a leaked database dump cannot be replayed as a login.
 */
import { createHash, randomBytes } from "node:crypto";

import type { Lang, Role, SessionUser } from "../../lib/platform/constants";
import { q, q1, run } from "../db/client.server";
import type { VerifiedSupabaseClaims } from "./supabase.server";

export const SESSION_COOKIE = "s2e_session";
export const SESSION_DAYS = 30;
const ADMIN_SESSION_MS = 24 * 3_600_000; // 24 hours max for administrators & payment managers
const STAFF_SESSION_MS = 7 * 86_400_000; // 7 days for editors / authors
const STUDENT_SESSION_MS = SESSION_DAYS * 86_400_000;
export const ADMIN_IDLE_TIMEOUT_MS = 12 * 3_600_000; // 12h inactivity timeout for privileged roles
const MAX_ADMIN_SESSIONS = 5;

const isPrivilegedSessionRole = (role: Role) =>
  role === "superadmin" ||
  role === "admin" ||
  role === "payment_manager" ||
  role === "content_manager";

export function sessionTtlMsForRole(role: Role): number {
  if (isPrivilegedSessionRole(role)) return ADMIN_SESSION_MS;
  if (role === "editor" || role === "author") return STAFF_SESSION_MS;
  return STUDENT_SESSION_MS;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export type UserRow = {
  id: string;
  legacy_id: string | null;
  email: string;
  name: string;
  role: Role;
  status: string;
  university: string | null;
  department: string | null;
  bio: string | null;
  avatar_url: string | null;
  locale: Lang;
  email_verified: boolean;
  premium_until: Date | string | null;
  has_password?: boolean;
  has_google?: boolean;
};

export function toSessionUser(u: UserRow): SessionUser {
  const premiumUntil = u.premium_until ? new Date(u.premium_until).getTime() : 0;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    university: u.university,
    department: u.department,
    avatarUrl: u.avatar_url,
    locale: u.locale,
    premium:
      premiumUntil > Date.now() ||
      u.role === "superadmin" ||
      u.role === "admin" ||
      u.role === "editor",
    legacyId: u.legacy_id,
    emailVerified: u.email_verified,
    hasPassword: u.has_password,
    hasGoogle: u.has_google,
  };
}

export async function createSession(
  userId: string,
  meta: { ipHash?: string | null; userAgent?: string | null; role?: Role } = {},
): Promise<{ token: string; expiresAt: Date }> {
  let role = meta.role;
  if (!role) {
    const r = await q1<{ role: Role }>(`select role from users where id = $1`, [userId]);
    role = r?.role ?? "student";
  }
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionTtlMsForRole(role));
  await run(
    `insert into sessions (id, user_id, expires_at, ip_hash, user_agent) values ($1, $2, $3, $4, $5)`,
    [
      sha256(token),
      userId,
      expiresAt.toISOString(),
      meta.ipHash ?? null,
      (meta.userAgent ?? "").slice(0, 300) || null,
    ],
  );
  if (isPrivilegedSessionRole(role)) {
    await run(
      `delete from sessions where user_id = $1 and id not in (
         select id from sessions where user_id = $1 and expires_at > now()
          order by created_at desc limit $2
       )`,
      [userId, MAX_ADMIN_SESSIONS],
    );
  }
  await run(`update users set last_login_at = now() where id = $1`, [userId]);
  // ~2% of logins also sweep expired sessions.
  if (Math.random() < 0.02) await run(`delete from sessions where expires_at < now()`);
  return { token, expiresAt };
}

export async function resolveSession(
  token: string | undefined | null,
): Promise<SessionUser | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const id = sha256(token);
  const row = await q1<UserRow & { s_last_seen: Date | string }>(
    `select u.id, u.legacy_id, u.email, u.name, u.role, u.status, u.university, u.department, u.bio,
            u.avatar_url, u.locale, u.email_verified, u.premium_until,
            (u.password_hash is not null) as has_password,
            (u.google_sub is not null) as has_google,
            s.last_seen_at as s_last_seen
       from sessions s join users u on u.id = s.user_id
      where s.id = $1 and s.expires_at > now() and u.status = 'active'`,
    [id],
  );
  if (!row) return null;
  const idleMs = Date.now() - new Date(row.s_last_seen).getTime();
  if (isPrivilegedSessionRole(row.role) && idleMs > ADMIN_IDLE_TIMEOUT_MS) {
    await run(`delete from sessions where id = $1`, [id]);
    return null;
  }
  // Sliding expiry scoped to the account's real role, written at most once per hour.
  if (idleMs > 3_600_000) {
    await run(`update sessions set last_seen_at = now(), expires_at = $2 where id = $1`, [
      id,
      new Date(Date.now() + sessionTtlMsForRole(row.role)).toISOString(),
    ]);
  }
  return toSessionUser(row);
}

/**
 * Resolve a verified Supabase JWT to the application's `public.users` row.
 * Links an existing unlinked account with the same verified email rather than creating duplicates.
 */
export async function resolveSupabaseUser(
  claims: VerifiedSupabaseClaims,
  /** Server-side proof that Supabase confirmed this address. Without it, nothing is linked. */
  emailConfirmed: () => Promise<boolean> = async () => false,
): Promise<SessionUser | null> {
  const cols = `id, legacy_id, email, name, role, status, university, department, bio, avatar_url, locale, email_verified, premium_until`;
  let row = await q1<UserRow & { supabase_uid?: string | null }>(
    `select ${cols}, supabase_uid from users where supabase_uid = $1`,
    [claims.sub],
  );

  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  // Never claims.user_metadata: whoever signs up chooses what it says.
  let verified = claims.email_verified === true;

  if (!row && email) {
    const byEmail = await q1<UserRow & { supabase_uid?: string | null }>(
      `select ${cols}, supabase_uid from users where lower(email) = $1`,
      [email],
    );
    if (byEmail && !byEmail.supabase_uid && byEmail.status === "active") {
      verified ||= await emailConfirmed();
    }
    if (byEmail && !byEmail.supabase_uid && byEmail.status === "active" && verified) {
      await run(
        `update users set supabase_uid = $2, email_verified = true, updated_at = now() where id = $1 and supabase_uid is null`,
        [byEmail.id, claims.sub],
      );
      row = { ...byEmail, email_verified: true, supabase_uid: claims.sub };
    }
  }

  if (!row || row.status !== "active") return null;

  if (verified && !row.email_verified) {
    await run(`update users set email_verified = true, updated_at = now() where id = $1`, [row.id]);
    row = { ...row, email_verified: true };
    const { settleReferralQuietly } = await import("../services/referrals.server");
    await settleReferralQuietly(row.id);
  }

  return toSessionUser(row);
}

export async function destroySession(token: string | undefined | null) {
  if (!token) return;
  await run(`delete from sessions where id = $1`, [sha256(token)]);
}

/** Sign a user out everywhere (password change, suspension). Optionally keep one session. */
export async function destroyUserSessions(userId: string, keepToken?: string | null) {
  if (keepToken) {
    await run(`delete from sessions where user_id = $1 and id <> $2`, [userId, sha256(keepToken)]);
  } else {
    await run(`delete from sessions where user_id = $1`, [userId]);
  }
}

export function listSessionCount(userId: string) {
  return q<{ n: number }>(
    `select count(*)::int as n from sessions where user_id = $1 and expires_at > now()`,
    [userId],
  );
}

export function buildSessionCookie(token: string, expires: Date, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expires.toUTCString()}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function buildClearCookie(secure: boolean): string {
  return [
    `${SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    "Max-Age=0",
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}
