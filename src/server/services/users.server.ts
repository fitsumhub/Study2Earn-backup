/**
 * Accounts: register, login (with DB-backed lockout), profile, password change/reset, and the
 * admin-side user management. The role of a new account is ALWAYS 'student' — nothing the browser
 * sends can ever grant a role.
 */
import { createHash, randomBytes } from "node:crypto";

import { RULES } from "../../lib/business-rules";
import {
  ApiError,
  LIMITS,
  ROLES,
  type Lang,
  type Role,
  type SessionUser,
} from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "../auth/password.server";
import {
  createSession,
  destroyUserSessions,
  toSessionUser,
  type UserRow,
} from "../auth/session.server";
import { getDb, q, q1, run } from "../db/client.server";
import { hashValue, isProd, siteUrl } from "../env.server";
import { plainText } from "../html/sanitize.server";
import { enforceRate } from "../security/ratelimit.server";
import { audit } from "./audit.server";
import { credit } from "./ledger.server";
import { sendMail } from "./mail.server";
import { creditSignup } from "./referrals.server";
import { getSetting } from "./settings.server";

/** Shorthand: audit with the request's ip hash and an explicit actor (may be null for anonymous). */
const ctxAudit = (
  ipHash: string,
  user: SessionUser | null,
  action: string,
  entity: { type: string; id: string },
  summary: string,
) => audit({ user, ipHash }, action, entity, summary);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USER_COLS = `id, legacy_id, email, name, role, status, university, department, bio, avatar_url, locale, email_verified, premium_until`;

export type AuthResult = { user: SessionUser; token: string; expiresAt: Date };

export function normalizeEmail(email: string): string {
  return String(email ?? "")
    .trim()
    .toLowerCase();
}

function validatePassword(pw: string, min: number = LIMITS.passwordMin) {
  if (typeof pw !== "string" || pw.length < min) {
    throw new ApiError(400, "weak_password", `Password must be at least ${min} characters.`);
  }
  if (pw.length > 200) throw new ApiError(400, "weak_password", "Password is too long.");
}

async function startSession(ctx: Ctx, userId: string): Promise<AuthResult> {
  const { token, expiresAt } = await createSession(userId, {
    ipHash: ctx.ipHash,
    userAgent: ctx.userAgent,
  });
  const row = await q1<UserRow>(`select ${USER_COLS} from users where id = $1`, [userId]);
  return { user: toSessionUser(row!), token, expiresAt };
}

export async function register(
  ctx: Ctx,
  input: {
    name: string;
    email: string;
    password: string;
    university?: string | null;
    department?: string | null;
    locale?: Lang;
    legacyId?: string | null;
    referralCode?: string | null;
  },
): Promise<AuthResult> {
  enforceRate(`register:${ctx.ipHash}`, 8, 3_600_000, "sign-up attempts");
  if (!(await getSetting("features")).registrationOpen) {
    throw new ApiError(403, "registration_closed", "New registrations are closed right now.");
  }
  const email = normalizeEmail(input.email);
  if (!EMAIL_RE.test(email) || email.length > 254)
    throw new ApiError(400, "invalid_email", "Enter a valid email address.");
  const name = plainText(input.name, 80);
  if (name.length < 2) throw new ApiError(400, "invalid_name", "Enter your name.");
  validatePassword(input.password);

  const taken = await q1(`select 1 as x from users where lower(email) = $1`, [email]);
  if (taken) {
    throw new ApiError(
      409,
      "email_taken",
      "An account with this email already exists. Try signing in instead.",
    );
  }
  // legacy ids are informational only; a clash is simply ignored.
  let legacyId: string | null = plainText(input.legacyId ?? "", 40) || null;
  if (legacyId && (await q1(`select 1 as x from users where legacy_id = $1`, [legacyId])))
    legacyId = null;

  const row = await q1<{ id: string }>(
    `insert into users (legacy_id, email, name, password_hash, role, university, department, locale)
     values ($1, $2, $3, $4, 'student', $5, $6, $7) returning id`,
    [
      legacyId,
      email,
      name,
      await hashPassword(input.password),
      plainText(input.university ?? "", 120) || null,
      plainText(input.department ?? "", 120) || null,
      input.locale === "am" ? "am" : "en",
    ],
  );
  await credit(await getDb(), row!.id, RULES.welcomeXp, "welcome", "signup", "Welcome bonus");
  if (input.referralCode) await creditSignup({ id: row!.id, email }, input.referralCode);
  const res = await startSession(ctx, row!.id);
  await ctxAudit(
    ctx.ipHash,
    res.user,
    "auth.register",
    { type: "user", id: row!.id },
    `New account ${email}`,
  );
  return res;
}

const WINDOW_MIN = 15;

async function assertNotLocked(emailHash: string, ipHash: string) {
  const byEmail = await q1<{ n: number }>(
    `select count(*)::int as n from login_attempts
      where email_hash = $1 and ok = false and created_at > now() - ($2 || ' minutes')::interval`,
    [emailHash, String(WINDOW_MIN)],
  );
  const byIp = await q1<{ n: number }>(
    `select count(*)::int as n from login_attempts
      where ip_hash = $1 and ok = false and created_at > now() - ($2 || ' minutes')::interval`,
    [ipHash, String(WINDOW_MIN)],
  );
  if ((byEmail?.n ?? 0) >= 8 || (byIp?.n ?? 0) >= 40) {
    throw new ApiError(
      429,
      "locked",
      `Too many failed sign-in attempts. Try again in ${WINDOW_MIN} minutes.`,
    );
  }
}

export async function login(
  ctx: Ctx,
  input: { email: string; password: string },
): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  if (!email || !input.password)
    throw new ApiError(400, "invalid_credentials", "Enter your email and password.");
  enforceRate(`login:${ctx.ipHash}`, 30, 600_000, "sign-in attempts");
  const emailHash = hashValue(email);
  await assertNotLocked(emailHash, ctx.ipHash);

  const user = await q1<UserRow & { password_hash: string | null }>(
    `select ${USER_COLS}, password_hash from users where lower(email) = $1`,
    [email],
  );
  const ok = user
    ? await verifyPassword(input.password, user.password_hash)
    : await verifyAgainstDummy(input.password);
  await run(`insert into login_attempts (email_hash, ip_hash, ok) values ($1, $2, $3)`, [
    emailHash,
    ctx.ipHash,
    ok,
  ]);
  if (Math.random() < 0.02)
    await run(`delete from login_attempts where created_at < now() - interval '2 days'`);

  if (!user || !ok) throw new ApiError(401, "invalid_credentials", "Incorrect email or password.");
  if (user.status !== "active")
    throw new ApiError(403, "suspended", "This account has been suspended. Contact support.");
  await run(`delete from login_attempts where email_hash = $1 and ok = false`, [emailHash]);
  const res = await startSession(ctx, user.id);
  await ctxAudit(ctx.ipHash, res.user, "auth.login", { type: "user", id: user.id }, "Signed in");
  return res;
}

export async function updateProfile(
  ctx: Ctx,
  user: SessionUser,
  patch: {
    name?: string;
    university?: string | null;
    department?: string | null;
    bio?: string | null;
    locale?: Lang;
    avatarFileId?: string | null;
  },
): Promise<SessionUser> {
  const sets: string[] = [];
  const params: unknown[] = [user.id];
  const add = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };
  if (patch.name !== undefined) {
    const name = plainText(patch.name, 80);
    if (name.length < 2) throw new ApiError(400, "invalid_name", "Enter your name.");
    add("name", name);
  }
  if (patch.university !== undefined)
    add("university", plainText(patch.university ?? "", 120) || null);
  if (patch.department !== undefined)
    add("department", plainText(patch.department ?? "", 120) || null);
  if (patch.bio !== undefined) add("bio", plainText(patch.bio ?? "", 500) || null);
  if (patch.locale !== undefined) add("locale", patch.locale === "am" ? "am" : "en");
  if (patch.avatarFileId !== undefined) {
    if (patch.avatarFileId === null) {
      add("avatar_url", null);
    } else {
      // Only a picture that was uploaded as an avatar (public image) can become the profile photo.
      const f = await q1<{ id: string }>(
        `select id from files where id = $1 and kind = 'image' and visibility = 'public'`,
        [patch.avatarFileId],
      );
      if (!f) throw new ApiError(400, "bad_file", "Upload a picture first, then save.");
      add("avatar_url", `/api/files/${f.id}`);
    }
  }
  if (sets.length) {
    await run(`update users set ${sets.join(", ")}, updated_at = now() where id = $1`, params);
  }
  const row = await q1<UserRow>(`select ${USER_COLS} from users where id = $1`, [user.id]);
  return toSessionUser(row!);
}

export async function changePassword(
  ctx: Ctx,
  user: SessionUser,
  input: { current: string; next: string },
): Promise<void> {
  enforceRate(`pwchange:${user.id}`, 8, 3_600_000, "password change attempts");
  validatePassword(input.next);
  const row = await q1<{ password_hash: string | null }>(
    `select password_hash from users where id = $1`,
    [user.id],
  );
  if (!(await verifyPassword(input.current, row?.password_hash ?? null))) {
    throw new ApiError(400, "wrong_password", "Your current password is incorrect.");
  }
  await run(`update users set password_hash = $2, updated_at = now() where id = $1`, [
    user.id,
    await hashPassword(input.next),
  ]);
  await destroyUserSessions(user.id, ctx.token); // sign out every OTHER device
  await ctxAudit(
    ctx.ipHash,
    user,
    "auth.password_changed",
    { type: "user", id: user.id },
    "Password changed",
  );
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Always resolves the same way, so it can't be used to discover which emails have accounts. */
export async function requestPasswordReset(
  ctx: Ctx,
  emailRaw: string,
): Promise<{ devLink?: string }> {
  enforceRate(`reset:${ctx.ipHash}`, 5, 3_600_000, "reset requests");
  const email = normalizeEmail(emailRaw);
  if (!EMAIL_RE.test(email)) return {};
  const user = await q1<{ id: string; name: string }>(
    `select id, name from users where lower(email) = $1 and status = 'active'`,
    [email],
  );
  if (!user) return {};
  const token = randomBytes(32).toString("base64url");
  await run(`delete from password_resets where user_id = $1`, [user.id]);
  await run(
    `insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')`,
    [sha256(token), user.id],
  );
  // ctx.origin comes from request headers, which a caller can forge to point the emailed link
  // at their own site, so production uses the configured address.
  const link = `${isProd() ? siteUrl() : ctx.origin}/reset-password?token=${token}`;
  const mail = await sendMail({
    to: email,
    subject: "Reset your Study2Earn password",
    text: `Hi ${user.name},\n\nUse this link within one hour to choose a new password:\n${link}\n\nIf you didn't ask for this, you can ignore this email — your password stays the same.`,
  });
  // In development with no mail provider, hand the link back so the flow can be exercised.
  return !mail.delivered && process.env.NODE_ENV !== "production" ? { devLink: link } : {};
}

export async function resetPassword(
  ctx: Ctx,
  input: { token: string; password: string },
): Promise<void> {
  enforceRate(`resetuse:${ctx.ipHash}`, 10, 3_600_000, "reset attempts");
  validatePassword(input.password);
  const row = await q1<{ user_id: string }>(
    `select user_id from password_resets where token_hash = $1 and used_at is null and expires_at > now()`,
    [sha256(String(input.token ?? ""))],
  );
  if (!row) throw new ApiError(400, "invalid_token", "This reset link is invalid or has expired.");
  await run(`update users set password_hash = $2, updated_at = now() where id = $1`, [
    row.user_id,
    await hashPassword(input.password),
  ]);
  await run(`update password_resets set used_at = now() where token_hash = $1`, [
    sha256(input.token),
  ]);
  await destroyUserSessions(row.user_id);
  await ctxAudit(
    ctx.ipHash,
    null,
    "auth.password_reset",
    { type: "user", id: row.user_id },
    "Password reset via email link",
  );
}

// ── Admin: user management ──────────────────────────────────────────────────

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: string;
  university: string | null;
  email_verified: boolean;
  premium_until: string | null;
  created_at: string;
  last_login_at: string | null;
  articles: number;
  exams: number;
};

export async function listUsers(opts: {
  query?: string;
  role?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 25));
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.query?.trim()) {
    params.push(`%${opts.query.trim().toLowerCase()}%`);
    where.push(`(lower(u.email) like $${params.length} or lower(u.name) like $${params.length})`);
  }
  if (opts.role && (ROLES as readonly string[]).includes(opts.role)) {
    params.push(opts.role);
    where.push(`u.role = $${params.length}`);
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const total = (await q1<{ n: number }>(`select count(*)::int as n from users u ${w}`, params))!.n;
  const items = await q<AdminUserRow>(
    `select u.id, u.email, u.name, u.role, u.status, u.university, u.email_verified, u.premium_until,
            u.created_at, u.last_login_at,
            (select count(*)::int from articles a where a.created_by = u.id and a.deleted_at is null) as articles,
            (select count(*)::int from exams e where e.submitted_by = u.id and e.deleted_at is null) as exams
       from users u ${w} order by u.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function adminUpdateUser(
  ctx: Ctx,
  actor: SessionUser,
  userId: string,
  patch: { role?: Role; status?: "active" | "suspended"; premiumDays?: number | null },
) {
  const target = await q1<{ id: string; role: Role; email: string }>(
    `select id, role, email from users where id = $1`,
    [userId],
  );
  if (!target) throw new ApiError(404, "not_found", "User not found.");
  if (target.id === actor.id && (patch.role || patch.status === "suspended")) {
    throw new ApiError(400, "self_change", "You can't change your own role or suspend yourself.");
  }
  if (patch.role) {
    if (!(ROLES as readonly string[]).includes(patch.role))
      throw new ApiError(400, "invalid_role", "Unknown role.");
    // Never allow the last administrator to be demoted.
    if (target.role === "admin" && patch.role !== "admin") {
      const admins = await q1<{ n: number }>(
        `select count(*)::int as n from users where role = 'admin' and status = 'active'`,
      );
      if ((admins?.n ?? 0) <= 1)
        throw new ApiError(400, "last_admin", "At least one active administrator is required.");
    }
    await run(`update users set role = $2, updated_at = now() where id = $1`, [userId, patch.role]);
    await ctxAudit(
      ctx.ipHash,
      actor,
      "user.role_changed",
      { type: "user", id: userId },
      `${target.email}: ${target.role} → ${patch.role}`,
    );
  }
  if (patch.status) {
    await run(`update users set status = $2, updated_at = now() where id = $1`, [
      userId,
      patch.status,
    ]);
    if (patch.status === "suspended") await destroyUserSessions(userId);
    await ctxAudit(
      ctx.ipHash,
      actor,
      `user.${patch.status === "suspended" ? "suspended" : "reactivated"}`,
      { type: "user", id: userId },
      target.email,
    );
  }
  if (patch.premiumDays !== undefined) {
    await run(
      `update users set premium_until = case when $2::int is null then null else now() + ($2::int || ' days')::interval end where id = $1`,
      [userId, patch.premiumDays],
    );
    await ctxAudit(
      ctx.ipHash,
      actor,
      "user.premium",
      { type: "user", id: userId },
      `${target.email}: ${patch.premiumDays ?? "revoked"} days`,
    );
  }
}
