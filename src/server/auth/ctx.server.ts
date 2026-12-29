/**
 * Request context: who is calling, from where. Built from a plain `Request` so it works in both
 * server functions and raw server routes (and is trivial to fake in tests).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  ApiError,
  isRolePaused,
  roleCan,
  type Permission,
  type SessionUser,
} from "../../lib/platform/constants";
import { env, hashValue, isProd, supabaseAuthEnabled } from "../env.server";
import { SESSION_COOKIE, resolveSession, resolveSupabaseUser } from "./session.server";
import { MFA_COOKIE, gateStaff } from "./staff-mfa.server";
import {
  createSupabaseServerClient,
  extractSupabaseAccessToken,
  parseCookieList,
  verifySupabaseJwt,
  type PendingCookie,
} from "./supabase.server";

export type Ctx = {
  user: SessionUser | null;
  ip: string;
  ipHash: string;
  userAgent: string | null;
  /** The raw session token from the cookie (needed to keep THIS session on password change). */
  token: string | null;
  /** Names this sign-in, so a two-step pass cannot be moved to another session. */
  sessionKey?: string;
  secure: boolean;
  origin: string;
  supabase?: SupabaseClient | null;
  pendingCookies?: PendingCookie[];
  supabaseCookieNames?: string[];
};

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && !(k in out)) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function clientIp(headers: Headers): string {
  // Vercel/Cloudflare/most proxies put the real client first in x-forwarded-for.
  const fwd = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  // Vercel overwrites its own headers but passes cf-connecting-ip through from anyone, so
  // trusting it there would let a caller pick a new address for every request.
  if (env("VERCEL")) return headers.get("x-real-ip") || fwd || "local";
  return (
    headers.get("cf-connecting-ip") ||
    headers.get("x-real-ip") ||
    fwd ||
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

const cache = new WeakMap<Request, Promise<Ctx>>();

export function ctxFromRequest(request: Request): Promise<Ctx> {
  let p = cache.get(request);
  if (!p) {
    p = (async () => {
      const cookieHeader = request.headers.get("cookie");
      const cookies = parseCookies(cookieHeader);
      const token = cookies[SESSION_COOKIE] ?? null;
      const ip = clientIp(request.headers);
      const url = new URL(request.url);
      const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
      const pendingCookies: PendingCookie[] = [];
      const supabaseCookieNames = parseCookieList(cookieHeader)
        .filter((c) => /^sb-[a-z0-9-]+-auth-token/i.test(c.name))
        .map((c) => c.name);
      const supabase = supabaseAuthEnabled()
        ? createSupabaseServerClient(request, pendingCookies)
        : null;

      let user: SessionUser | null = null;
      let sessionKey = "";
      try {
        if (supabase) {
          const hasSbCookie = supabaseCookieNames.length > 0;
          if (hasSbCookie) {
            const rawAccess = extractSupabaseAccessToken(cookieHeader);
            let access = rawAccess;
            let claims = access ? await verifySupabaseJwt(access).catch(() => null) : null;
            if (!claims) {
              // Access token expired or missing; refresh via @supabase/ssr and re-verify JWT.
              const { data } = await supabase.auth.refreshSession();
              access = data.session?.access_token ?? null;
              if (access) {
                claims = await verifySupabaseJwt(access).catch(() => null);
              }
            }
            if (claims) {
              const { sub } = claims;
              user = await resolveSupabaseUser(claims, async () => {
                // Ask Supabase itself: the token's user_metadata is writable by the account.
                const { data } = await supabase.auth.getUser(access ?? undefined);
                return data.user?.id === sub && Boolean(data.user.email_confirmed_at);
              });
              if (user && typeof claims.session_id === "string")
                sessionKey = hashValue(`supabase:${claims.session_id}`, 32);
            }
          }
        }
        // Dual-session transition: fall back to legacy s2e_session cookie if not yet migrated.
        if (!user && token) {
          user = await resolveSession(token);
          sessionKey = hashValue(`session:${token}`, 32);
        }
        if (user) {
          user = await gateStaff(user, cookies[MFA_COOKIE], sessionKey);
          const matrix = await import("../services/role-permissions.server");
          await matrix.loadPermissionOverrides();
        }
      } catch (e) {
        // A DB outage must not turn every public page into a 500 — anonymous reads can still work
        // elsewhere. Authenticated actions will fail with their own clear error.
        console.error("[auth] session lookup failed:", (e as Error).message);
        user = null;
      }
      return {
        user,
        ip,
        ipHash: hashValue(ip, 16),
        userAgent: request.headers.get("user-agent"),
        token,
        sessionKey,
        secure: proto === "https" || isProd(),
        origin: `${proto}://${request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host}`,
        supabase,
        pendingCookies,
        supabaseCookieNames,
      };
    })();
    cache.set(request, p);
  }
  return p;
}

// ── Guards ──────────────────────────────────────────────────────────────────

export function requireUser(ctx: Ctx): SessionUser {
  if (!ctx.user) throw new ApiError(401, "unauthenticated", "Please sign in to continue.");
  return ctx.user;
}

export function can(user: SessionUser | null | undefined, perm: Permission): boolean {
  return !!user && roleCan(user.role, perm);
}

export function requirePerm(ctx: Ctx, perm: Permission): SessionUser {
  const user = requireUser(ctx);
  if (!roleCan(user.role, perm)) {
    if (user.staffMfa && roleCan(user.staffMfa.role, perm)) {
      throw new ApiError(
        403,
        "mfa_required",
        "Finish two-step sign-in on the admin page before doing this.",
      );
    }
    if (isRolePaused(user.role)) {
      throw new ApiError(
        403,
        "role_console_disabled",
        "A Superadmin has paused console access for your role.",
      );
    }
    throw new ApiError(403, "forbidden", "You don't have permission to do that.");
  }
  return user;
}

/**
 * CSRF defence for cookie-authenticated, state-changing requests that are NOT TanStack server
 * functions (those already run through the framework's CSRF middleware): the Origin (or
 * Referer) must be our own host. SameSite=Lax cookies are the second layer.
 */
export function assertSameOrigin(request: Request) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return;
  const origin = request.headers.get("origin") ?? request.headers.get("referer");
  if (origin) {
    try {
      const o = new URL(origin).host;
      const h = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
      if (o === h) return;
    } catch {
      /* fall through */
    }
  }
  throw new ApiError(403, "csrf", "Cross-site request blocked.");
}
