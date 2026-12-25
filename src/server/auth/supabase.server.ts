/**
 * Supabase Auth integration:
 *  - Server-side SSR client (@supabase/ssr) with cookie persistence & automatic token refresh
 *  - Strict JWT verification (signature, iss, aud, exp) via jose (JWKS or HS256 secret)
 *  - Server-only service-role admin client (never exposed to the browser)
 */
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

import { isProd, supabaseConfig } from "../env.server";

export type PendingCookie = { name: string; value: string; options: CookieOptions };

export type VerifiedSupabaseClaims = JWTPayload & {
  sub: string;
  email?: string;
  email_verified?: boolean;
  role?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
};

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getJwks(url: string) {
  let jwks = jwksCache.get(url);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`));
    jwksCache.set(url, jwks);
  }
  return jwks;
}

/**
 * Verify a Supabase access token (JWT): signature, issuer (`<url>/auth/v1`), audience
 * (`authenticated`), and expiration (`exp`). Supports asymmetric JWKS (ES256/RS256) and
 * symmetric HS256 (`SUPABASE_JWT_SECRET`).
 */
export async function verifySupabaseJwt(
  token: string,
  overrides?: { url?: string; jwtSecret?: string; jwks?: ReturnType<typeof createRemoteJWKSet> },
): Promise<VerifiedSupabaseClaims> {
  const cfg = supabaseConfig();
  const url = (overrides?.url ?? cfg?.url ?? "").replace(/\/+$/, "");
  if (!url) throw new Error("Supabase URL is not configured.");

  const issuer = `${url}/auth/v1`;
  const secret = overrides?.jwtSecret ?? cfg?.jwtSecret;
  const verifyOpts = { issuer, audience: "authenticated" };

  let payload: JWTPayload;
  if (secret && !overrides?.jwks) {
    // Try HS256 with SUPABASE_JWT_SECRET first; fall back to JWKS if the token uses asymmetric alg.
    try {
      const res = await jwtVerify(token, new TextEncoder().encode(secret), verifyOpts);
      payload = res.payload;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "ERR_JWS_SIGNATURE_VERIFICATION_FAILED" || code === "ERR_JOSE_NOT_SUPPORTED") {
        const res = await jwtVerify(token, overrides?.jwks ?? getJwks(url), verifyOpts);
        payload = res.payload;
      } else {
        throw err;
      }
    }
  } else {
    const res = await jwtVerify(token, overrides?.jwks ?? getJwks(url), verifyOpts);
    payload = res.payload;
  }

  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Supabase JWT missing sub claim.");
  }
  return payload as VerifiedSupabaseClaims;
}

/** Parse cookie header into the `{ name, value }[]` shape `@supabase/ssr` expects. */
export function parseCookieList(header: string | null | undefined): { name: string; value: string }[] {
  if (!header) return [];
  const out: { name: string; value: string }[] = [];
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    const raw = part.slice(i + 1).trim();
    if (!name) continue;
    try {
      out.push({ name, value: decodeURIComponent(raw) });
    } catch {
      out.push({ name, value: raw });
    }
  }
  return out;
}

/** Format a cookie for a raw `Set-Cookie` HTTP header. */
export function serializeCookie(name: string, value: string, options: CookieOptions, secure: boolean): string {
  const parts = [
    `${encodeURIComponent(name)}=${encodeURIComponent(value)}`,
    `Path=${options.path ?? "/"}`,
    `SameSite=${options.sameSite === true ? "Strict" : options.sameSite || "Lax"}`,
  ];
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  if (options.expires) parts.push(`Expires=${new Date(options.expires).toUTCString()}`);
  if (options.domain) parts.push(`Domain=${options.domain}`);
  if (options.secure ?? secure) parts.push("Secure");
  return parts.join("; ");
}

/**
 * Create a per-request Supabase SSR client backed by the incoming `Request` cookies and an
 * outbox of `Set-Cookie` changes to flush on the response.
 */
export function createSupabaseServerClient(
  request: Request,
  pendingCookies: PendingCookie[],
): SupabaseClient | null {
  const cfg = supabaseConfig();
  if (!cfg) return null;

  const proto =
    request.headers.get("x-forwarded-proto") ??
    new URL(request.url).protocol.replace(":", "");
  const secure = proto === "https" || isProd();

  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return parseCookieList(request.headers.get("cookie"));
      },
      setAll(cookiesToSet) {
        for (const c of cookiesToSet) {
          pendingCookies.push({
            name: c.name,
            value: c.value,
            options: {
              ...c.options,
              httpOnly: true,
              sameSite: "lax",
              secure: c.options?.secure ?? secure,
              path: c.options?.path ?? "/",
            },
          });
        }
      },
    },
  });
}

/**
 * Strictly server-only admin client using `SUPABASE_SERVICE_ROLE_KEY`.
 * Never import or call this from client code.
 */
export function createSupabaseAdminClient(): SupabaseClient | null {
  const cfg = supabaseConfig();
  if (!cfg?.serviceRoleKey) return null;
  return createClient(cfg.url, cfg.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Extract the raw Supabase access token from `@supabase/ssr` cookies (`sb-<ref>-auth-token` or
 * chunked `sb-<ref>-auth-token.0`, `.1`, ...).
 */
export function extractSupabaseAccessToken(cookieHeader: string | null | undefined): string | null {
  const list = parseCookieList(cookieHeader);
  const base = list.find((c) => /^sb-[a-z0-9-]+-auth-token$/i.test(c.name));
  let raw = base?.value ?? "";
  if (!raw) {
    const chunks = list
      .filter((c) => /^sb-[a-z0-9-]+-auth-token\.\d+$/i.test(c.name))
      .sort((a, b) => Number(a.name.split(".").pop()) - Number(b.name.split(".").pop()));
    if (chunks.length) raw = chunks.map((c) => c.value).join("");
  }
  if (!raw) return null;
  try {
    const decoded = raw.startsWith("base64-")
      ? Buffer.from(raw.slice("base64-".length), "base64url").toString("utf8")
      : raw;
    const parsed = JSON.parse(decoded) as { access_token?: unknown };
    return typeof parsed?.access_token === "string" ? parsed.access_token : null;
  } catch {
    return null;
  }
}
