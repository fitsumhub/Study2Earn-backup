/**
 * Accounts: register, login (with DB-backed lockout), profile, password change/reset, and the
 * admin-side user management. The role of a new account is ALWAYS 'student' — nothing the browser
 * sends can ever grant a role.
 */
import { createHash, randomBytes } from "node:crypto";

import { RULES } from "../../lib/business-rules";
import { isConsoleRole } from "../../lib/platform/admin-access";
import {
  ApiError,
  LIMITS,
  ROLES,
  ROLE_LABELS,
  roleCan,
  type Lang,
  type Role,
  type SessionUser,
} from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "../auth/password.server";
import {
  createSession,
  destroySession,
  destroyUserSessions,
  toSessionUser,
  type UserRow,
} from "../auth/session.server";
import { createSupabaseAdminClient } from "../auth/supabase.server";
import { getDb, q, q1, run } from "../db/client.server";
import { env, hashValue, isProd, siteUrl } from "../env.server";
import { plainText } from "../html/sanitize.server";
import { enforceRate, enforceSharedRate } from "../security/ratelimit.server";
import { audit } from "./audit.server";
import { credit } from "./ledger.server";
import { earningRules } from "./money-settings.server";
import { buildResetPasswordEmail, mailConfigured, sendMail } from "./mail.server";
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

export type AuthResult = {
  user: SessionUser;
  token: string;
  tokenType: "session" | "supabase";
  expiresAt: Date;
  needsEmailVerification?: boolean;
};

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
  return { user: toSessionUser(row!), token, tokenType: "session", expiresAt };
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

  const uni = plainText(input.university ?? "", 120) || null;
  const dept = plainText(input.department ?? "", 120) || null;
  const locale: Lang = input.locale === "am" ? "am" : "en";

  if (ctx.supabase) {
    const redirectTo = `${isProd() ? siteUrl() : ctx.origin}/auth/callback`;
    const { data, error } = await ctx.supabase.auth.signUp({
      email,
      password: input.password,
      options: {
        emailRedirectTo: redirectTo,
        data: { name, university: uni, department: dept, locale },
      },
    });
    if (error || !data.user) {
      const msg = error?.message ?? "Could not create account.";
      if (/already registered|already exists/i.test(msg)) {
        throw new ApiError(
          409,
          "email_taken",
          "An account with this email already exists. Try signing in instead.",
        );
      }
      throw new ApiError(400, "register_failed", msg);
    }

    const emailVerified = Boolean(data.user.email_confirmed_at);
    const row = await q1<UserRow>(
      `insert into users (legacy_id, email, name, role, university, department, locale, supabase_uid, email_verified)
       values ($1, $2, $3, 'student', $4, $5, $6, $7, $8)
       returning ${USER_COLS}`,
      [legacyId, email, name, uni, dept, locale, data.user.id, emailVerified],
    );
    const { welcomeXp } = await earningRules();
    if (welcomeXp > 0) {
      await credit(await getDb(), row!.id, welcomeXp, "welcome", "signup", "Welcome bonus");
    }
    if (input.referralCode) await creditSignup({ id: row!.id, email }, input.referralCode);
    const sessionUser = toSessionUser(row!);
    await ctxAudit(
      ctx.ipHash,
      sessionUser,
      "auth.register",
      { type: "user", id: row!.id },
      `New account ${email} (Supabase)`,
    );
    return {
      user: sessionUser,
      token: data.session?.access_token ?? "",
      tokenType: "supabase",
      expiresAt: data.session?.expires_at ? new Date(data.session.expires_at * 1000) : new Date(0),
      needsEmailVerification: !data.session,
    };
  }

  const row = await q1<{ id: string }>(
    `insert into users (legacy_id, email, name, password_hash, role, university, department, locale)
     values ($1, $2, $3, $4, 'student', $5, $6, $7) returning id`,
    [legacyId, email, name, await hashPassword(input.password), uni, dept, locale],
  );
  const { welcomeXp } = await earningRules();
  if (welcomeXp > 0) {
    await credit(await getDb(), row!.id, welcomeXp, "welcome", "signup", "Welcome bonus");
  }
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

  if (ctx.supabase) {
    let { data, error } = await ctx.supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });

    // Lazy migration: if this account exists in public.users with a legacy password_hash and no
    // supabase_uid yet, verify the legacy hash and provision them in Supabase Auth seamlessly.
    if (error && /invalid login credentials/i.test(error.message)) {
      const legacy = await q1<
        UserRow & { password_hash: string | null; supabase_uid: string | null }
      >(`select ${USER_COLS}, password_hash, supabase_uid from users where lower(email) = $1`, [
        email,
      ]);
      if (
        legacy &&
        !legacy.supabase_uid &&
        legacy.password_hash &&
        legacy.status === "active" &&
        (await verifyPassword(input.password, legacy.password_hash))
      ) {
        const admin = createSupabaseAdminClient();
        if (admin) {
          const created = await admin.auth.admin.createUser({
            email,
            password: input.password,
            email_confirm: legacy.email_verified,
            user_metadata: { name: legacy.name },
          });
          if (created.data.user) {
            await run(
              `update users set supabase_uid = $2, updated_at = now() where id = $1 and supabase_uid is null`,
              [legacy.id, created.data.user.id],
            );
            const retry = await ctx.supabase.auth.signInWithPassword({
              email,
              password: input.password,
            });
            data = retry.data;
            error = retry.error;
          }
        }
      }
    }

    const ok = !error && Boolean(data.user && data.session);
    await run(`insert into login_attempts (email_hash, ip_hash, ok) values ($1, $2, $3)`, [
      emailHash,
      ctx.ipHash,
      ok,
    ]);
    if (Math.random() < 0.02)
      await run(`delete from login_attempts where created_at < now() - interval '2 days'`);

    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        throw new ApiError(
          403,
          "email_not_verified",
          "Please verify your email address before signing in.",
        );
      }
      throw new ApiError(401, "invalid_credentials", "Incorrect email or password.");
    }
    if (!data.user || !data.session) {
      throw new ApiError(401, "invalid_credentials", "Incorrect email or password.");
    }

    let user = await q1<UserRow & { supabase_uid: string | null }>(
      `select ${USER_COLS}, supabase_uid from users where supabase_uid = $1 or lower(email) = $2`,
      [data.user.id, email],
    );
    // Matching on the address alone needs Supabase to have confirmed who owns it.
    if (user && user.supabase_uid !== data.user.id && !data.user.email_confirmed_at) {
      await ctx.supabase.auth.signOut();
      throw new ApiError(
        403,
        "email_not_verified",
        "Please verify your email address before signing in.",
      );
    }
    if (!user) {
      const name = plainText(
        (data.user.user_metadata?.name as string | undefined) ?? email.split("@")[0],
        80,
      );
      user = await q1<UserRow & { supabase_uid: string | null }>(
        `insert into users (email, name, role, supabase_uid, email_verified)
         values ($1, $2, 'student', $3, $4)
         returning ${USER_COLS}, supabase_uid`,
        [email, name, data.user.id, Boolean(data.user.email_confirmed_at)],
      );
      const { welcomeXp } = await earningRules();
      if (welcomeXp > 0) {
        await credit(await getDb(), user!.id, welcomeXp, "welcome", "signup", "Welcome bonus");
      }
    } else if (!user.supabase_uid) {
      await run(
        `update users set supabase_uid = $2, email_verified = true, updated_at = now() where id = $1`,
        [user.id, data.user.id],
      );
    }

    if (user!.status !== "active") {
      await ctx.supabase.auth.signOut();
      throw new ApiError(403, "suspended", "This account has been suspended. Contact support.");
    }

    await run(`delete from login_attempts where email_hash = $1 and ok = false`, [emailHash]);
    await run(`update users set last_login_at = now() where id = $1`, [user!.id]);
    const sessionUser = toSessionUser({
      ...user!,
      email_verified: user!.email_verified || Boolean(data.user.email_confirmed_at),
    });
    await ctxAudit(
      ctx.ipHash,
      sessionUser,
      "auth.login",
      { type: "user", id: user!.id },
      "Signed in",
    );
    return {
      user: sessionUser,
      token: data.session.access_token,
      tokenType: "supabase",
      expiresAt: new Date((data.session.expires_at ?? 0) * 1000),
    };
  }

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

export async function staffLogin(
  ctx: Ctx,
  input: { email: string; password: string },
): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  if (!email || !input.password) {
    throw new ApiError(400, "invalid_credentials", "Enter your email and password.");
  }
  const STAFF_WINDOW_MIN = 15;
  await enforceSharedRate(
    `staff-login:${ctx.ipHash}`,
    10,
    STAFF_WINDOW_MIN * 60_000,
    "staff sign-in attempts",
  );
  const emailHash = hashValue(email);
  const byEmail = await q1<{ n: number }>(
    `select count(*)::int as n from login_attempts
      where email_hash = $1 and ok = false and created_at > now() - ($2 || ' minutes')::interval`,
    [emailHash, String(STAFF_WINDOW_MIN)],
  );
  const byIp = await q1<{ n: number }>(
    `select count(*)::int as n from login_attempts
      where ip_hash = $1 and ok = false and created_at > now() - ($2 || ' minutes')::interval`,
    [ctx.ipHash, String(STAFF_WINDOW_MIN)],
  );
  if ((byEmail?.n ?? 0) >= 5 || (byIp?.n ?? 0) >= 15) {
    throw new ApiError(
      429,
      "locked",
      `Too many failed staff sign-in attempts. Try again in ${STAFF_WINDOW_MIN} minutes.`,
    );
  }

  const user = await q1<UserRow & { password_hash: string | null; supabase_uid: string | null }>(
    `select ${USER_COLS}, password_hash, supabase_uid from users where lower(email) = $1`,
    [email],
  );
  let ok = false;
  let supabaseSession: { access_token: string; expires_at?: number } | null = null;
  let unverifiedSupabase = false;
  if (user?.password_hash) {
    // Local password exists: verify it strictly; never fall back to Supabase if it is wrong.
    ok = await verifyPassword(input.password, user.password_hash);
  } else if (user && !user.password_hash && ctx.supabase && user.supabase_uid) {
    // Only when password_hash is unset and the staff row is linked by supabase_uid.
    const { data, error } = await ctx.supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
    if (!error && data.session && data.user) {
      if (data.user.id === user.supabase_uid && Boolean(data.user.email_confirmed_at)) {
        ok = true;
        supabaseSession = data.session;
      } else {
        if (data.user.id === user.supabase_uid && !data.user.email_confirmed_at) {
          unverifiedSupabase = true;
        }
        await ctx.supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
    }
  } else {
    await verifyAgainstDummy(input.password);
  }
  await run(`insert into login_attempts (email_hash, ip_hash, ok) values ($1, $2, $3)`, [
    emailHash,
    ctx.ipHash,
    Boolean(user && ok && isConsoleRole(user.role) && user.status === "active"),
  ]);
  if (Math.random() < 0.02)
    await run(`delete from login_attempts where created_at < now() - interval '2 days'`);

  if (unverifiedSupabase) {
    throw new ApiError(
      403,
      "email_not_verified",
      "Please verify your email address before signing in.",
    );
  }
  if (!user || !ok) {
    if (supabaseSession) await ctx.supabase?.auth.signOut({ scope: "local" }).catch(() => {});
    await audit(
      { user: null, ipHash: ctx.ipHash },
      "auth.staff_login_failed",
      user ? { type: "user", id: user.id } : null,
      "Failed staff portal sign-in attempt",
    );
    throw new ApiError(401, "invalid_credentials", "Incorrect email or password.");
  }
  if (user.status !== "active") {
    if (supabaseSession) await ctx.supabase?.auth.signOut({ scope: "local" }).catch(() => {});
    throw new ApiError(403, "suspended", "This account has been suspended. Contact support.");
  }
  if (!isConsoleRole(user.role)) {
    if (supabaseSession) await ctx.supabase?.auth.signOut({ scope: "local" }).catch(() => {});
    await audit(
      { user: toSessionUser(user), ipHash: ctx.ipHash },
      "auth.staff_login_denied",
      { type: "user", id: user.id },
      `Non-staff role (${user.role}) blocked at staff login portal`,
    );
    throw new ApiError(
      403,
      "not_staff",
      "This account does not have staff or administrator permissions. Request access from your Profile page.",
    );
  }
  if (user.role !== "superadmin") {
    const policy = await getSetting("rbac.policy");
    const roleKey = user.role as keyof typeof policy.consoleAccess;
    if (policy.consoleAccess && policy.consoleAccess[roleKey] === false) {
      await audit(
        { user: toSessionUser(user), ipHash: ctx.ipHash },
        "auth.staff_login_denied",
        { type: "user", id: user.id },
        `${user.role} console access is currently paused by Superadmin`,
      );
      throw new ApiError(
        403,
        "role_console_disabled",
        `${ROLE_LABELS[user.role].en} console access is currently paused by a Superadmin.`,
      );
    }
  }
  await run(`delete from login_attempts where email_hash = $1 and ok = false`, [emailHash]);
  const res: AuthResult = supabaseSession
    ? {
        user: toSessionUser(user),
        token: supabaseSession.access_token,
        tokenType: "supabase",
        expiresAt: new Date((supabaseSession.expires_at ?? 0) * 1000),
      }
    : await startSession(ctx, user.id);
  await ctxAudit(
    ctx.ipHash,
    res.user,
    "auth.staff_login",
    { type: "user", id: user.id },
    `Staff portal sign-in (${user.role})`,
  );
  return res;
}

export async function logout(ctx: Ctx, clearLocalCookies?: () => void): Promise<{ ok: true }> {
  if (ctx.supabase) {
    try {
      const { error } = await ctx.supabase.auth.signOut({ scope: "local" });
      if (error) {
        console.error("[auth.logout] supabase signOut failed:", error.message);
      }
    } catch (err) {
      console.error("[auth.logout] supabase signOut threw:", err);
    }
  }
  try {
    await destroySession(ctx.token);
  } finally {
    clearLocalCookies?.();
  }
  return { ok: true };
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
  input: { current?: string; next: string },
): Promise<void> {
  enforceRate(`pwchange:${user.id}`, 8, 3_600_000, "password change attempts");
  validatePassword(input.next);

  const row = await q1<{ password_hash: string | null; supabase_uid: string | null }>(
    `select password_hash, supabase_uid from users where id = $1`,
    [user.id],
  );
  const settingFirst = !row?.password_hash;

  // A linked account signs in with its Supabase password, with or without a local hash beside it.
  if (ctx.supabase && row?.supabase_uid) {
    const wrong = new ApiError(
      400,
      "wrong_password",
      "Your current password is incorrect. If you never set one or have forgotten it, use “Forgot password” on the sign-in page.",
    );
    if (!input.current) throw wrong;
    const check = await ctx.supabase.auth.signInWithPassword({
      email: user.email,
      password: input.current,
    });
    if (check.error || check.data.user?.id !== row.supabase_uid) throw wrong;
    const updated = await ctx.supabase.auth.updateUser({ password: input.next });
    if (updated.error) {
      throw new ApiError(400, "weak_password", updated.error.message);
    }
    // The staff portal reads the local hash when there is one, so it has to move with the password.
    if (!settingFirst) {
      await run(`update users set password_hash = $2, updated_at = now() where id = $1`, [
        user.id,
        await hashPassword(input.next),
      ]);
    }
    await destroyUserSessions(user.id, ctx.token);
    await ctxAudit(
      ctx.ipHash,
      user,
      "auth.password_changed",
      { type: "user", id: user.id },
      "Password changed",
    );
    return;
  }

  if (!settingFirst) {
    if (!input.current || !(await verifyPassword(input.current, row.password_hash))) {
      throw new ApiError(400, "wrong_password", "Your current password is incorrect.");
    }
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

export async function resendVerification(ctx: Ctx, emailRaw: string): Promise<void> {
  enforceRate(`resend:${ctx.ipHash}`, 5, 3_600_000, "verification emails");
  const email = normalizeEmail(emailRaw);
  if (!EMAIL_RE.test(email) || !ctx.supabase) return;
  await ctx.supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${isProd() ? siteUrl() : ctx.origin}/auth/callback` },
  });
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Always resolves the same way, so it can't be used to discover which emails have accounts. */
export async function requestPasswordReset(
  ctx: Ctx,
  emailRaw: string,
): Promise<{ devLink?: string; unavailable?: boolean }> {
  await enforceSharedRate(`reset:${ctx.ipHash}`, 5, 3_600_000, "reset requests");
  const email = normalizeEmail(emailRaw);
  if (!EMAIL_RE.test(email)) return {};
  if (isProd() && !mailConfigured() && !ctx.supabase) return { unavailable: true };
  try {
    await enforceSharedRate(`reset-email:${hashValue(email)}`, 3, 3_600_000, "reset requests");
  } catch {
    return {};
  }

  const user = await q1<{ id: string; name: string; supabase_uid: string | null }>(
    `select id, name, supabase_uid from users where lower(email) = $1 and status = 'active'`,
    [email],
  );
  if (!user) return {};

  const baseUrl = isProd() ? siteUrl() : ctx.origin;

  // Use Supabase recovery email only when Supabase Auth is active, no Resend key is configured,
  // and the user already has a Supabase Auth record; otherwise issue a 1-hour single-use token
  // (which also lets Google-only accounts set a password while keeping Google sign-in working).
  if (ctx.supabase && !mailConfigured() && user.supabase_uid) {
    const { error } = await ctx.supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${baseUrl}/auth/callback?next=/reset-password`,
    });
    if (error) {
      console.error(
        "[auth/reset] supabase resetPasswordForEmail failed:",
        error.code ?? "unknown",
        error.message,
      );
    }
    return {};
  }

  const token = randomBytes(32).toString("base64url");
  await run(`delete from password_resets where user_id = $1`, [user.id]);
  await run(
    `insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')`,
    [sha256(token), user.id],
  );
  const link = `${baseUrl}/reset-password?token=${token}`;
  const mailPayload = buildResetPasswordEmail({ name: user.name, link });
  const mail = await sendMail({ to: email, ...mailPayload });
  await ctxAudit(
    ctx.ipHash,
    null,
    "auth.password_reset_requested",
    { type: "user", id: user.id },
    "Password reset link requested",
  );
  return !mail.delivered ? (isProd() ? { unavailable: true } : { devLink: link }) : {};
}

/** Read-only check on /reset-password load; never consumes the token. */
export async function verifyResetToken(token: string): Promise<{ valid: boolean }> {
  const clean = String(token ?? "").trim();
  if (clean.length < 10 || clean.length > 200) return { valid: false };
  const row = await q1<{ user_id: string }>(
    `select user_id from password_resets where token_hash = $1 and used_at is null and expires_at > now()`,
    [sha256(clean)],
  );
  return { valid: Boolean(row) };
}

export async function resetPassword(
  ctx: Ctx,
  input: { token?: string; password: string },
): Promise<void> {
  enforceRate(`resetuse:${ctx.ipHash}`, 10, 3_600_000, "reset attempts");
  validatePassword(input.password);
  if (ctx.supabase && !input.token && ctx.user) {
    const { error } = await ctx.supabase.auth.updateUser({ password: input.password });
    if (error) throw new ApiError(400, "invalid_token", error.message);
    await run(`update users set password_hash = $2, updated_at = now() where id = $1`, [
      ctx.user.id,
      await hashPassword(input.password),
    ]);
    await destroyUserSessions(ctx.user.id);
    await ctx.supabase.auth.signOut();
    await ctxAudit(
      ctx.ipHash,
      ctx.user,
      "auth.password_reset",
      { type: "user", id: ctx.user.id },
      "Password reset via Supabase recovery",
    );
    return;
  }
  const row = await q1<{ user_id: string }>(
    `select user_id from password_resets where token_hash = $1 and used_at is null and expires_at > now()`,
    [sha256(String(input.token ?? ""))],
  );
  if (!row) throw new ApiError(400, "invalid_token", "This link is invalid or has expired.");

  const supaRow = await q1<{ supabase_uid: string | null; email: string; name: string }>(
    `select supabase_uid, email, name from users where id = $1`,
    [row.user_id],
  );
  const admin = createSupabaseAdminClient();
  // A linked account signs in with its Supabase password, so change that first. If Supabase refuses,
  // nothing else may change (the old password would keep working) and the link must stay usable.
  if (supaRow?.supabase_uid && (ctx.supabase || admin)) {
    const updated = await admin?.auth.admin.updateUserById(supaRow.supabase_uid, {
      password: input.password,
    });
    if (!updated || updated.error) {
      throw updated?.error?.status === 422
        ? new ApiError(400, "weak_password", updated.error.message)
        : new ApiError(
            502,
            "reset_failed",
            "We couldn't reset your password just now. Please try the link again in a few minutes.",
          );
    }
  }

  const pwHash = await hashPassword(input.password);
  await run(`update users set password_hash = $2, updated_at = now() where id = $1`, [
    row.user_id,
    pwHash,
  ]);
  await run(`update password_resets set used_at = now() where token_hash = $1`, [
    sha256(input.token!),
  ]);
  await destroyUserSessions(row.user_id);

  // An account Supabase has never seen gets one, so the new password also works on the main sign-in.
  if (admin && supaRow && !supaRow.supabase_uid) {
    const created = await admin.auth.admin.createUser({
      email: supaRow.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { name: supaRow.name },
    });
    if (created.data.user) {
      await run(
        `update users set supabase_uid = $2, email_verified = true, updated_at = now() where id = $1 and supabase_uid is null`,
        [row.user_id, created.data.user.id],
      );
    }
  }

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
  department: string | null;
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
    `select u.id, u.email, u.name, u.role, u.status, u.university, u.department, u.email_verified, u.premium_until,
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
  const actorIsSuper = roleCan(actor.role, "rbac.manage");
  if (
    !actorIsSuper &&
    (target.role === "superadmin" ||
      target.role === "admin" ||
      patch.role === "superadmin" ||
      patch.role === "admin")
  ) {
    throw new ApiError(
      403,
      "forbidden",
      "Only a Superadmin can promote, demote, or modify Administrator or Superadmin accounts.",
    );
  }
  if (patch.role) {
    if (!(ROLES as readonly string[]).includes(patch.role))
      throw new ApiError(400, "invalid_role", "Unknown role.");
    if (target.role === "superadmin" && patch.role !== "superadmin") {
      const supers = await q1<{ n: number }>(
        `select count(*)::int as n from users where role = 'superadmin' and status = 'active'`,
      );
      if ((supers?.n ?? 0) <= 1)
        throw new ApiError(400, "last_superadmin", "At least one active Superadmin is required.");
    }
    if (target.role === "admin" && patch.role !== "admin" && patch.role !== "superadmin") {
      const admins = await q1<{ n: number }>(
        `select count(*)::int as n from users where role in ('admin','superadmin') and status = 'active'`,
      );
      if ((admins?.n ?? 0) <= 1)
        throw new ApiError(400, "last_admin", "At least one active administrator is required.");
    }
    await run(`update users set role = $2, updated_at = now() where id = $1`, [userId, patch.role]);
    if (patch.role !== target.role) await destroyUserSessions(userId);
    await ctxAudit(
      ctx.ipHash,
      actor,
      "user.role_changed",
      { type: "user", id: userId },
      `${target.email}: ${target.role} → ${patch.role}`,
    );
  }
  if (patch.status) {
    if (target.role === "superadmin" && patch.status === "suspended") {
      const supers = await q1<{ n: number }>(
        `select count(*)::int as n from users where role = 'superadmin' and status = 'active'`,
      );
      if ((supers?.n ?? 0) <= 1)
        throw new ApiError(400, "last_superadmin", "At least one active Superadmin is required.");
    }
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
