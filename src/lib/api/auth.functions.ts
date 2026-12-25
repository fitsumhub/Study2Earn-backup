/**
 * Accounts & sessions as server functions. All of them return an `ApiResult` envelope; wrap calls
 * in `unwrap()` from ./client. Server modules are imported dynamically inside handlers so they
 * never reach the browser bundle.
 */
import { createServerFn } from "@tanstack/react-start";

import type { Lang, Role, SessionUser } from "../platform/constants";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  users: await import("../../server/services/users.server"),
  schemas: await import("../platform/schemas"),
});

/** Who is signed in right now (null when nobody). Cheap; called on every page load. */
export const getSessionFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  return apiRun(async (ctx) => ({ user: ctx.user as SessionUser | null }));
});

/** Which outside sign-in services are configured. */
export const authProvidersFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { googleEnabled } = await import("../../server/auth/google.server");
  const { supabaseAuthEnabled } = await import("../../server/env.server");
  return apiRun(async () => ({
    google: googleEnabled(),
    supabase: supabaseAuthEnabled(),
  }));
});

export const registerFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      name: string;
      email: string;
      password: string;
      university?: string | null;
      department?: string | null;
      locale?: Lang;
      legacyId?: string | null;
      referralCode?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, setSessionCookie, users, schemas } = await mods();
    return apiRun(async (ctx) => {
      const res = await users.register(ctx, parse(schemas.registerSchema, data));
      if (!ctx.supabase && res.token) {
        setSessionCookie(ctx, res.token, res.expiresAt);
      }
      return {
        user: res.user,
        needsEmailVerification: Boolean(res.needsEmailVerification),
      };
    });
  });

export const resendVerificationFn = createServerFn({ method: "POST" })
  .validator(input<{ email: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, users, schemas } = await mods();
    return apiRun(async (ctx) => {
      const { email } = parse(schemas.forgotPasswordSchema, data);
      await users.resendVerification(ctx, email);
      return { ok: true as const };
    });
  });

export const loginFn = createServerFn({ method: "POST" })
  .validator(input<{ email: string; password: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, setSessionCookie, users, schemas } = await mods();
    return apiRun(async (ctx) => {
      const res = await users.login(ctx, parse(schemas.loginSchema, data));
      if (!ctx.supabase && res.token) {
        setSessionCookie(ctx, res.token, res.expiresAt);
      }
      return { user: res.user };
    });
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, clearSessionCookie } = await mods();
  const { destroySession } = await import("../../server/auth/session.server");
  return apiRun(async (ctx) => {
    if (ctx.supabase) {
      await ctx.supabase.auth.signOut();
    }
    await destroySession(ctx.token);
    clearSessionCookie(ctx);
    return { ok: true as const };
  });
});

export const updateProfileFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      name?: string;
      university?: string | null;
      department?: string | null;
      bio?: string | null;
      locale?: Lang;
      avatarFileId?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, users, schemas } = await mods();
    const { requireUser } = await import("../../server/auth/ctx.server");
    return apiRun(async (ctx) => {
      const user = requireUser(ctx);
      return { user: await users.updateProfile(ctx, user, parse(schemas.profileSchema, data)) };
    });
  });

export const changePasswordFn = createServerFn({ method: "POST" })
  .validator(input<{ current: string; next: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, users, schemas } = await mods();
    const { requireUser } = await import("../../server/auth/ctx.server");
    return apiRun(async (ctx) => {
      const user = requireUser(ctx);
      await users.changePassword(ctx, user, parse(schemas.changePasswordSchema, data));
      return { ok: true as const };
    });
  });

/** Always succeeds from the caller's point of view (doesn't reveal whether the email exists). */
export const forgotPasswordFn = createServerFn({ method: "POST" })
  .validator(input<{ email: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, users, schemas } = await mods();
    return apiRun(async (ctx) => {
      const { email } = parse(schemas.forgotPasswordSchema, data);
      return users.requestPasswordReset(ctx, email);
    });
  });

export const verifyResetTokenFn = createServerFn({ method: "GET" })
  .validator(input<{ token: string }>())
  .handler(async ({ data }) => {
    const { apiRun, users } = await mods();
    return apiRun(async () => users.verifyResetToken(data.token));
  });

export const resetPasswordFn = createServerFn({ method: "POST" })
  .validator(input<{ token?: string; password: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, users, schemas } = await mods();
    return apiRun(async (ctx) => {
      await users.resetPassword(ctx, parse(schemas.resetPasswordSchema, data));
      return { ok: true as const };
    });
  });

// ── Administration (staff only; every call is permission-checked on the server) ───────────────

export const adminListUsersFn = createServerFn({ method: "POST" })
  .validator(input<{ query?: string; role?: Role; page?: number; pageSize?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, users, schemas } = await mods();
    const { requirePerm } = await import("../../server/auth/ctx.server");
    return apiRun(async (ctx) => {
      requirePerm(ctx, "users.manage");
      return users.listUsers(parse(schemas.adminUserListSchema, data));
    });
  });

export const adminUpdateUserFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      userId: string;
      role?: Role;
      status?: "active" | "suspended";
      premiumDays?: number | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, users, schemas } = await mods();
    const { requirePerm } = await import("../../server/auth/ctx.server");
    return apiRun(async (ctx) => {
      const actor = requirePerm(ctx, "users.manage");
      const v = parse(schemas.adminUserUpdateSchema, data);
      await users.adminUpdateUser(ctx, actor, v.userId, {
        role: v.role,
        status: v.status,
        premiumDays: v.premiumDays,
      });
      return { ok: true as const };
    });
  });
