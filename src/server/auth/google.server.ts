/**
 * "Continue with Google": the OAuth authorization-code flow with PKCE, done entirely on the server.
 * Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET; without them the button is not offered.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { ApiError } from "../../lib/platform/constants";
import { safeRedirect } from "../../lib/platform/session-expiry";
import { env, siteUrl, supabaseAuthEnabled } from "../env.server";
import { enforceRate } from "../security/ratelimit.server";
import { signInWithGoogle, type GoogleProfile } from "../services/google-accounts.server";
import { ctxFromRequest, parseCookies } from "./ctx.server";
import { buildSessionCookie } from "./session.server";
import { createSupabaseServerClient, serializeCookie, type PendingCookie } from "./supabase.server";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FLOW_COOKIE = "s2e_google";
const FLOW_PATH = "/api/auth/google";

type Flow = { state: string; nonce: string; verifier: string; next?: string; ref?: string };

function config() {
  const clientId = env("GOOGLE_CLIENT_ID");
  const clientSecret = env("GOOGLE_CLIENT_SECRET");
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const googleEnabled = () =>
  supabaseAuthEnabled() ? env("SUPABASE_GOOGLE_ENABLED") === "true" : config() !== null;

const random = () => randomBytes(32).toString("base64url");
const redirectUri = (request: Request) => `${siteUrl(request)}${FLOW_PATH}/callback`;

function sameText(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Allow only HTTPS avatar URLs served from Google's own image CDN. */
export function safeGoogleAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 500) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (!parsed.hostname.endsWith(".googleusercontent.com")) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function flowCookie(value: string, request: Request): string {
  const secure = redirectUri(request).startsWith("https:") ? "; Secure" : "";
  const age = value ? 600 : 0;
  return `${FLOW_COOKIE}=${value}; Path=${FLOW_PATH}; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`;
}

function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

export async function beginGoogle(request: Request): Promise<Response> {
  if (!googleEnabled()) return redirect("/login?google=unavailable");

  if (supabaseAuthEnabled()) {
    const pendingCookies: PendingCookie[] = [];
    const supabase = createSupabaseServerClient(request, pendingCookies);
    if (supabase) {
      const params = new URL(request.url).searchParams;
      const next = safeRedirect(params.get("redirect") ?? undefined);
      const ref = params.get("ref")?.slice(0, 40);
      const cb = new URL(`${siteUrl(request)}/auth/callback`);
      if (next) cb.searchParams.set("next", next);
      if (ref) cb.searchParams.set("ref", ref);

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: cb.toString(),
          skipBrowserRedirect: true,
          queryParams: { prompt: "select_account" },
        },
      });
      if (!error && data.url) {
        const secure = cb.protocol === "https:";
        const cookies = pendingCookies.map((c) =>
          serializeCookie(c.name, c.value, c.options, secure),
        );
        return redirect(data.url, cookies);
      }
      return redirect("/login?google=unavailable");
    }
  }

  const google = config();
  if (!google) return redirect("/login?google=unavailable");
  const params = new URL(request.url).searchParams;
  const flow: Flow = {
    state: random(),
    nonce: random(),
    verifier: random(),
    next: safeRedirect(params.get("redirect") ?? undefined) ?? undefined,
    ref: params.get("ref")?.slice(0, 40) || undefined,
  };
  const to = new URL(AUTHORIZE_URL);
  to.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: redirectUri(request),
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  const value = Buffer.from(JSON.stringify(flow)).toString("base64url");
  return redirect(to.toString(), [flowCookie(value, request)]);
}

const decode = <T>(value: string) => JSON.parse(Buffer.from(value, "base64url").toString()) as T;

export async function completeGoogle(
  request: Request,
  deps?: { fetch: typeof fetch },
): Promise<Response> {
  const clear = flowCookie("", request);
  const fail = (reason = "failed", next?: string, ref?: string) => {
    const q = new URLSearchParams({ google: reason });
    if (next) q.set("redirect", next);
    if (ref) q.set("ref", ref);
    return redirect(`/login?${q}`, [clear]);
  };
  const google = config();
  if (!google) return fail("unavailable");
  let flow: Flow | null = null;
  try {
    const ctx = await ctxFromRequest(request);
    await enforceRate(`google:${ctx.ipHash}`, 30, 600_000, "sign-in attempts");

    const params = new URL(request.url).searchParams;
    const stored = parseCookies(request.headers.get("cookie"))[FLOW_COOKIE];
    flow = stored ? decode<Flow>(stored) : null;
    if (params.get("error")) {
      const reason = params.get("error") === "access_denied" ? "cancelled" : "failed";
      return fail(reason, flow?.next, flow?.ref);
    }
    const code = params.get("code");
    if (!flow || !code || !sameText(params.get("state"), flow.state)) {
      return fail("failed", flow?.next, flow?.ref);
    }

    const tokenInit: RequestInit = {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: redirectUri(request),
        grant_type: "authorization_code",
        code_verifier: flow.verifier,
      }).toString(),
    };
    // Call globalThis.fetch with its own receiver (Workers throws Illegal invocation if bound to deps).
    const res = await (deps?.fetch
      ? deps.fetch(TOKEN_URL, tokenInit)
      : globalThis.fetch(TOKEN_URL, tokenInit));
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as { error?: unknown } | null;
      const errCode =
        typeof errBody?.error === "string" && /^[a-z0-9_]{1,64}$/i.test(errBody.error)
          ? errBody.error
          : "unknown";
      console.error("[google] token exchange failed:", res.status, errCode);
      return fail("failed", flow.next, flow.ref);
    }
    // The token came straight from Google over TLS in answer to our secret, so its signature
    // needs no second check here (OpenID Connect Core 3.1.3.7); its claims still do.
    const { id_token } = (await res.json()) as { id_token?: string };
    const parts = typeof id_token === "string" ? id_token.split(".") : [];
    if (parts.length !== 3 || !parts[1]) return fail("failed", flow.next, flow.ref);
    const claims = decode<
      GoogleProfile & {
        iss?: string;
        aud?: string;
        exp?: number;
        nonce?: string;
        email_verified?: boolean | string;
        picture?: string;
      }
    >(parts[1]);
    if (
      typeof claims.iss !== "string" ||
      !["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) ||
      claims.aud !== google.clientId ||
      typeof claims.exp !== "number" ||
      !Number.isFinite(claims.exp) ||
      claims.exp * 1000 < Date.now() ||
      !sameText(claims.nonce, flow.nonce) ||
      String(claims.email_verified) !== "true" ||
      typeof claims.sub !== "string" ||
      !claims.sub ||
      typeof claims.email !== "string" ||
      !claims.email
    )
      return fail("failed", flow.next, flow.ref);

    const session = await signInWithGoogle(
      ctx,
      {
        sub: claims.sub,
        email: claims.email,
        name: claims.name,
        picture: safeGoogleAvatarUrl(claims.picture) ?? undefined,
      },
      flow.ref,
    );
    return redirect(flow.next ?? "/dashboard", [
      buildSessionCookie(session.token, session.expiresAt, ctx.secure),
      clear,
    ]);
  } catch (e) {
    if (e instanceof ApiError && ["suspended", "closed", "other_google"].includes(e.code))
      return fail(e.code, flow?.next, flow?.ref);
    console.error("[google]", (e as Error).message);
    return fail("failed", flow?.next, flow?.ref);
  }
}
