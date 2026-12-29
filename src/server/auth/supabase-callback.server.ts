/**
 * Server-side handler for `/auth/callback` (Supabase email verification, OAuth, password recovery).
 * Exchanges the PKCE `code` or `token_hash` on the server, verifies the resulting JWT, links or
 * provisions the `public.users` row without creating duplicates, and sets HttpOnly session cookies.
 */
import type { EmailOtpType } from "@supabase/supabase-js";

import { RULES } from "../../lib/business-rules";
import { safeRedirect } from "../../lib/platform/session-expiry";
import { getDb, q1, run } from "../db/client.server";
import { isProd } from "../env.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "../services/audit.server";
import { credit } from "../services/ledger.server";
import { creditSignup, settleReferralQuietly } from "../services/referrals.server";
import { getSetting } from "../services/settings.server";
import { ctxFromRequest } from "./ctx.server";
import { safeGoogleAvatarUrl } from "./google.server";
import {
  createSupabaseServerClient,
  serializeCookie,
  verifySupabaseJwt,
  type PendingCookie,
} from "./supabase.server";

function redirectWithCookies(
  location: string,
  cookies: PendingCookie[],
  secure: boolean,
): Response {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const c of cookies) {
    headers.append("set-cookie", serializeCookie(c.name, c.value, c.options, secure));
  }
  return new Response(null, { status: 302, headers });
}

export async function handleSupabaseCallback(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const secure = proto === "https" || isProd();

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const oauthError = url.searchParams.get("error");
  const next = safeRedirect(url.searchParams.get("next") ?? undefined);
  const ref = url.searchParams.get("ref")?.slice(0, 40) || undefined;

  const pendingCookies: PendingCookie[] = [];
  if (oauthError) {
    console.error("[auth/callback] provider returned error:", oauthError);
    const q = new URLSearchParams({
      google: oauthError === "access_denied" ? "cancelled" : "failed",
    });
    if (next) q.set("redirect", next);
    if (ref) q.set("ref", ref);
    return redirectWithCookies(`/login?${q}`, pendingCookies, secure);
  }

  const supabase = createSupabaseServerClient(request, pendingCookies);
  if (!supabase) {
    console.error("[auth/callback] Supabase Auth is not configured.");
    return redirectWithCookies("/login?error=auth_unavailable", pendingCookies, secure);
  }

  let sessionAccessToken: string | null = null;
  let emailConfirmed = false;
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.session) {
      console.error(
        "[auth/callback] exchangeCodeForSession failed:",
        error?.code ?? "unknown",
        error?.message ?? "no session returned",
      );
      return redirectWithCookies("/login?error=exchange_failed", pendingCookies, secure);
    }
    sessionAccessToken = data.session.access_token;
    emailConfirmed = Boolean(data.user?.email_confirmed_at);
  } else if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error || !data.session) {
      console.error(
        "[auth/callback] verifyOtp failed:",
        error?.code ?? "unknown",
        error?.message ?? "no session returned",
      );
      return redirectWithCookies("/login?error=exchange_failed", pendingCookies, secure);
    }
    sessionAccessToken = data.session.access_token;
    emailConfirmed = Boolean(data.user?.email_confirmed_at);
  } else {
    console.warn("[auth/callback] missing code and token_hash");
    return redirectWithCookies("/login?error=missing_code", pendingCookies, secure);
  }

  // Strictly verify JWT signature, issuer, audience, and expiration before trusting claims.
  let claims;
  try {
    claims = await verifySupabaseJwt(sessionAccessToken);
  } catch (err) {
    const e = err as { code?: string; name?: string; message?: string };
    console.error(
      "[auth/callback] session JWT verification failed:",
      e.code ?? e.name ?? "unknown",
      e.message ?? "",
    );
    await supabase.auth.signOut();
    return redirectWithCookies("/login?error=session_verification_failed", pendingCookies, secure);
  }

  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  if (!email) {
    await supabase.auth.signOut();
    return redirectWithCookies("/login?error=missing_email", pendingCookies, secure);
  }

  const ctx = await ctxFromRequest(request);
  const avatar = safeGoogleAvatarUrl(
    claims.user_metadata?.avatar_url ?? claims.user_metadata?.picture,
  );

  let account = await q1<{ id: string; status: string; supabase_uid: string | null }>(
    `select id, status, supabase_uid from users where supabase_uid = $1`,
    [claims.sub],
  );
  // Never claims.user_metadata: whoever signs up chooses what it says.
  const isEmailVerified = emailConfirmed || claims.email_verified === true;
  if (!account && isEmailVerified) {
    account = await q1<{ id: string; status: string; supabase_uid: string | null }>(
      `select id, status, supabase_uid from users where lower(email) = $1 and supabase_uid is null`,
      [email],
    );
  }

  // Everything below links or creates an account by its address, marked as verified.
  if (!account && !isEmailVerified) {
    await supabase.auth.signOut();
    return redirectWithCookies("/login?error=email_not_verified", pendingCookies, secure);
  }

  if (!account) {
    if (!(await getSetting("features")).registrationOpen) {
      await supabase.auth.signOut();
      return redirectWithCookies("/login?google=closed", pendingCookies, secure);
    }
    const name =
      plainText(String(claims.user_metadata?.full_name ?? claims.user_metadata?.name ?? ""), 80) ||
      email.split("@")[0];
    account = (await q1<{ id: string; status: string; supabase_uid: string | null }>(
      `insert into users (email, name, role, supabase_uid, email_verified, avatar_url)
       values ($1, $2, 'student', $3, true, $4)
       returning id, status, supabase_uid`,
      [email, name, claims.sub, avatar],
    ))!;
    await credit(await getDb(), account.id, RULES.welcomeXp, "welcome", "signup", "Welcome bonus");
    if (ref) await creditSignup({ id: account.id, email }, ref, ctx.ipHash);
    await audit(
      { user: null, ipHash: ctx.ipHash },
      "auth.register",
      { type: "user", id: account.id },
      `New account ${email} (Supabase callback)`,
    );
  } else {
    if (account.status !== "active") {
      await supabase.auth.signOut();
      return redirectWithCookies("/login?google=suspended", pendingCookies, secure);
    }
    await run(
      `update users
          set supabase_uid = coalesce(supabase_uid, $2),
              email_verified = email_verified or $4,
              avatar_url = coalesce(avatar_url, $3),
              last_login_at = now(),
              updated_at = now()
        where id = $1`,
      [account.id, claims.sub, avatar, isEmailVerified],
    );
    if (isEmailVerified) await settleReferralQuietly(account.id);
  }

  const destination =
    type === "recovery" || next === "/reset-password"
      ? "/reset-password?recovery=1"
      : (next ?? "/dashboard");

  return redirectWithCookies(destination, pendingCookies, secure);
}
