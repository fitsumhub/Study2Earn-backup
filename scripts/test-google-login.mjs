/**
 * Sign in with Google: the redirect to Google, the callback, and which account it signs into.
 * Google's token endpoint is replaced by a fake; nothing leaves this computer.
 *
 *   npm run test:google-login
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.SITE_URL = "http://localhost:8788";
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.GOOGLE_CLIENT_SECRET;

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL ${name}\n         ${e?.message ?? e}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg || "assertion failed");
};
const eq = (got, want, msg) =>
  assert(got === want, `${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const { q, q1, run } = await import("@/server/db/client.server");
const { resolveSession } = await import("@/server/auth/session.server");
const users = await import("@/server/services/users.server");
const { ctxFromRequest } = await import("@/server/auth/ctx.server");
const { beginGoogle, completeGoogle, googleEnabled } = await import("@/server/auth/google.server");

const ORIGIN = "http://localhost:8788";
const get = (path, headers = {}) => new Request(ORIGIN + path, { headers });
const sessionToken = (res) => /s2e_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
const flowCookie = (res) => /s2e_google=([^;]*)/.exec(res.headers.get("set-cookie") ?? "")?.[1];

/** Run the whole flow as Google would answer it. `claims` overrides what Google says. */
async function signIn(claims = {}, { query = "", tamper, idToken } = {}) {
  const start = await beginGoogle(get(`/api/auth/google${query}`));
  const to = new URL(start.headers.get("location"));
  const profile = {
    iss: "https://accounts.google.com",
    aud: "test-client",
    exp: Math.floor(Date.now() / 1000) + 600,
    nonce: to.searchParams.get("nonce"),
    sub: "google-sub-1",
    email: "abebe@example.com",
    email_verified: true,
    name: "Abebe Kebede",
    ...claims,
  };
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), body: new URLSearchParams(init.body) });
    const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    return new Response(
      JSON.stringify({ id_token: idToken ?? `${part({})}.${part(profile)}.sig` }),
      { headers: { "content-type": "application/json" } },
    );
  };
  let path = `/api/auth/google/callback?code=abc&state=${to.searchParams.get("state")}`;
  let cookie = `s2e_google=${flowCookie(start)}`;
  if (tamper) ({ path, cookie } = tamper({ path, cookie }));
  const res = await completeGoogle(get(path, { cookie }), { fetch: fetcher });
  return { res, to, calls, location: res.headers.get("location"), token: sessionToken(res) };
}

const userByEmail = (email) =>
  q1("select * from users where lower(email) = $1", [email.toLowerCase()]);

await check("without credentials Google sign-in is off", async () => {
  eq(googleEnabled(), false, "enabled");
  const res = await beginGoogle(get("/api/auth/google"));
  eq(res.headers.get("location"), "/login?google=unavailable", "location");
});

process.env.GOOGLE_CLIENT_ID = "test-client";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";

await check("the button sends the person to Google with state, nonce and PKCE", async () => {
  const res = await beginGoogle(get("/api/auth/google"));
  eq(res.status, 302, "status");
  const to = new URL(res.headers.get("location"));
  eq(to.origin + to.pathname, "https://accounts.google.com/o/oauth2/v2/auth", "endpoint");
  eq(to.searchParams.get("client_id"), "test-client", "client id");
  eq(to.searchParams.get("redirect_uri"), `${ORIGIN}/api/auth/google/callback`, "redirect uri");
  eq(to.searchParams.get("code_challenge_method"), "S256", "PKCE");
  assert(to.searchParams.get("state") && to.searchParams.get("nonce"), "state and nonce");
  assert(!res.headers.get("location").includes("test-secret"), "secret must not be in the URL");
  const cookie = res.headers.get("set-cookie");
  assert(/HttpOnly/.test(cookie) && /SameSite=Lax/.test(cookie), "flow cookie flags");
});

await check("a first sign-in creates a student with welcome XP and a session", async () => {
  const { res, calls, location, token } = await signIn();
  eq(res.status, 302, "status");
  eq(location, "/dashboard", "destination");
  eq(calls[0].url, "https://oauth2.googleapis.com/token", "token endpoint");
  eq(calls[0].body.get("client_secret"), "test-secret", "secret sent server to server");
  assert(calls[0].body.get("code_verifier"), "PKCE verifier sent");
  const user = await resolveSession(token);
  eq(user?.email, "abebe@example.com", "signed in as");
  eq(user.role, "student", "role");
  const xp = await q1(
    "select coalesce(sum(amount), 0)::int as n from xp_ledger where user_id = $1",
    [user.id],
  );
  assert(xp.n > 0, "welcome XP");
});

await check("signing in again uses the same account, even after an email change", async () => {
  const before = await userByEmail("abebe@example.com");
  const { token } = await signIn({ email: "abebe.new@example.com" });
  eq((await resolveSession(token))?.id, before.id, "same account");
  eq(
    (await q("select 1 from users where role = 'student' and google_sub = $1", ["google-sub-1"]))
      .length,
    1,
    "one account",
  );
});

await check("it returns to the page the person asked for, never to another site", async () => {
  eq((await signIn({}, { query: "?redirect=/rewards" })).location, "/rewards", "own page");
  eq(
    (await signIn({}, { query: "?redirect=//evil.example" })).location,
    "/dashboard",
    "other site",
  );
});

const rejected = async (claims, options) => {
  const before = (await q("select 1 from users")).length;
  const { location, token } = await signIn(claims, options);
  eq(location?.startsWith("/login?google=failed"), true, "destination");
  eq(token, undefined, "no session");
  eq((await q("select 1 from users")).length, before, "no new account");
};
const fresh = { sub: "google-sub-x", email: "x@example.com" };

await check("a forged or replayed state is refused", () =>
  rejected(fresh, {
    tamper: ({ path, cookie }) => ({ path: path.replace(/state=[^&]+/, "state=forged"), cookie }),
  }),
);
await check("a callback without the browser's flow cookie is refused", () =>
  rejected(fresh, { tamper: ({ path }) => ({ path, cookie: "" }) }),
);
await check("a token issued for another app is refused", () =>
  rejected({ ...fresh, aud: "someone-else" }),
);
await check("an expired token is refused", () => rejected({ ...fresh, exp: 1 }));
await check("a token missing exp is refused", () => rejected({ ...fresh, exp: undefined }));
await check("a malformed id_token is refused", () => rejected(fresh, { idToken: "not-a-jwt" }));
await check("a token with the wrong nonce is refused", () => rejected({ ...fresh, nonce: "n" }));
await check("an unverified Google email is refused", () =>
  rejected({ ...fresh, email_verified: false }),
);

await check("cancelling at Google reports cancelled and keeps redirect/ref", async () => {
  const { location, token } = await signIn(fresh, {
    query: "?redirect=/rewards&ref=ABC123",
    tamper: ({ cookie }) => ({
      path: "/api/auth/google/callback?error=access_denied",
      cookie,
    }),
  });
  eq(location, "/login?google=cancelled&redirect=%2Frewards&ref=ABC123", "destination");
  eq(token, undefined, "no session");
});

await check("someone who registered your email first loses access to it", async () => {
  const squatter = await users.register(await ctxFromRequest(get("/")), {
    name: "Not Sara",
    email: "sara@example.com",
    password: "squatter-password",
  });
  const { token } = await signIn({ sub: "google-sub-2", email: "sara@example.com" });
  eq((await resolveSession(token))?.id, squatter.user.id, "linked to the existing account");
  eq(await resolveSession(squatter.token), null, "old session ended");
  eq((await userByEmail("sara@example.com")).password_hash, null, "old password removed");
});

await check("a suspended unverified account is not mutated when Google tries to link", async () => {
  const reg = await users.register(await ctxFromRequest(get("/")), {
    name: "Mina",
    email: "mina@example.com",
    password: "mina-password-1",
  });
  await run("update users set status = 'suspended', email_verified = false where id = $1", [
    reg.user.id,
  ]);
  const before = await userByEmail("mina@example.com");
  const { location, token } = await signIn({ sub: "google-sub-mina", email: "mina@example.com" });
  eq(location, "/login?google=suspended", "destination");
  eq(token, undefined, "no session");
  const after = await userByEmail("mina@example.com");
  eq(after.google_sub, null, "google_sub untouched");
  eq(after.password_hash, before.password_hash, "password untouched");
});

await check("a verified account keeps its password when Google is linked", async () => {
  await users.register(await ctxFromRequest(get("/")), {
    name: "Hana",
    email: "hana@example.com",
    password: "hana-password-1",
  });
  await run("update users set email_verified = true where email = 'hana@example.com'");
  await signIn({ sub: "google-sub-3", email: "hana@example.com" });
  assert((await userByEmail("hana@example.com")).password_hash, "password kept");
});

await check("a suspended account cannot get in with Google", async () => {
  await run("update users set status = 'suspended' where email = 'hana@example.com'");
  const { location, token } = await signIn({ sub: "google-sub-3", email: "hana@example.com" });
  eq(location, "/login?google=suspended", "destination");
  eq(token, undefined, "no session");
});

await check("a Google-only account can set its first password without current, then change requires it", async () => {
  const { token } = await signIn({
    sub: "google-sub-pw",
    email: "pwtest@example.com",
    picture: "https://lh3.googleusercontent.com/a/photo-123=s96-c",
  });
  const googleUser = await resolveSession(token);
  eq(googleUser?.hasGoogle, true, "hasGoogle true");
  eq(googleUser?.hasPassword, false, "hasPassword false");
  eq(
    googleUser?.avatarUrl,
    "https://lh3.googleusercontent.com/a/photo-123=s96-c",
    "Google avatar saved",
  );
  const { unlinkGoogle } = await import("@/server/services/google-accounts.server");
  const ctx = await ctxFromRequest(get("/", { cookie: `s2e_session=${token}` }));
  let blockedUnlink = false;
  try {
    await unlinkGoogle(ctx, googleUser);
  } catch (e) {
    blockedUnlink = e?.code === "password_required";
  }
  eq(blockedUnlink, true, "cannot disconnect Google without a password");
  await users.changePassword(ctx, googleUser, { next: "new-password-123" });
  const afterSet = await resolveSession(token);
  eq(afterSet?.hasPassword, true, "hasPassword true after set");
  let threwMissing = false;
  try {
    await users.changePassword(ctx, afterSet, { next: "another-password-456" });
  } catch (e) {
    threwMissing = e?.code === "wrong_password";
  }
  eq(threwMissing, true, "missing current rejected once password exists");
  await users.changePassword(ctx, afterSet, {
    current: "new-password-123",
    next: "another-password-456",
  });
  await unlinkGoogle(ctx, afterSet);
  const afterUnlink = await resolveSession(token);
  eq(afterUnlink?.hasGoogle, false, "Google disconnected once password exists");
  const loginRes = await users.login(await ctxFromRequest(get("/")), {
    email: "pwtest@example.com",
    password: "another-password-456",
  });
  eq(loginRes.user.id, googleUser.id, "login with new password works");
});

await check("untrusted Google avatar URLs are ignored and existing custom avatars are preserved", async () => {
  const { safeGoogleAvatarUrl } = await import("@/server/auth/google.server");
  eq(safeGoogleAvatarUrl("https://lh3.googleusercontent.com/a/ok"), "https://lh3.googleusercontent.com/a/ok", "google host allowed");
  eq(safeGoogleAvatarUrl("http://lh3.googleusercontent.com/a/http"), null, "http rejected");
  eq(safeGoogleAvatarUrl("https://evil.example/a/bad.png"), null, "non-google host rejected");
  const { token } = await signIn({
    sub: "google-sub-avatar",
    email: "avatar@example.com",
    picture: "https://evil.example/track.png",
  });
  const user = await resolveSession(token);
  eq(user?.avatarUrl, null, "untrusted avatar not saved");
  await run("update users set avatar_url = '/api/files/custom-1' where id = $1", [user.id]);
  await signIn({
    sub: "google-sub-avatar",
    email: "avatar@example.com",
    picture: "https://lh3.googleusercontent.com/a/new-pic",
  });
  eq((await resolveSession(token))?.avatarUrl, "/api/files/custom-1", "custom avatar preserved");
});

await check("closed registration still lets existing people in", async () => {
  const { setSetting } = await import("@/server/services/settings.server");
  await setSetting("features", { registrationOpen: false }, null);
  eq(
    (await signIn({ sub: "google-sub-9", email: "new@example.com" })).location,
    "/login?google=closed",
    "new person",
  );
  eq((await signIn()).location, "/dashboard", "existing person");
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
