// Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-supabase-auth.mjs
//
// Verifies Supabase JWT validation (signature, iss, aud, exp), safe account linking without
// duplicates, email verification handling, password recovery, and suspension enforcement.
import assert from "node:assert/strict";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "test";
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;

const { verifySupabaseJwt } = await import("@/server/auth/supabase.server");
const { handleSupabaseCallback } = await import("@/server/auth/supabase-callback.server");
const { resolveSupabaseUser } = await import("@/server/auth/session.server");
const { getDb, q, q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");

await getDb();

const SUPA_URL = "https://example.supabase.co";
const JWT_SECRET = "test-super-secret-jwt-key-at-least-32-chars";
const secretBytes = new TextEncoder().encode(JWT_SECRET);

async function makeJwt(claims, secret = secretBytes) {
  return new SignJWT(claims).setProtectedHeader({ alg: "HS256", typ: "JWT" }).sign(secret);
}

let passes = 0;
let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    passes++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures++;
    console.error(`FAIL  ${name}\n      ${err?.stack || err}`);
  }
}

console.log("[1] Supabase JWT verification (signature, iss, aud, exp, sub)");
const nowSec = Math.floor(Date.now() / 1000);

await check("valid JWT passes signature, iss, aud, exp, sub checks", async () => {
  const token = await makeJwt({
    sub: "11111111-1111-4111-8111-111111111111",
    email: "student@example.com",
    email_verified: true,
    iss: `${SUPA_URL}/auth/v1`,
    aud: "authenticated",
    exp: nowSec + 300,
  });
  const claims = await verifySupabaseJwt(token, { url: SUPA_URL, jwtSecret: JWT_SECRET });
  assert.equal(claims.sub, "11111111-1111-4111-8111-111111111111");
  assert.equal(claims.email, "student@example.com");
});

await check(
  "ES256 JWT verifies via JWKS even when HS256 jwtSecret is also configured",
  async () => {
    const { publicKey, privateKey } = await generateKeyPair("ES256");
    const jwk = await exportJWK(publicKey);
    jwk.kid = "es256-test-key";
    jwk.alg = "ES256";
    const jwks = createLocalJWKSet({ keys: [jwk] });
    const token = await new SignJWT({
      sub: "11111111-1111-4111-8111-111111111112",
      email: "es256@example.com",
      iss: `${SUPA_URL}/auth/v1`,
      aud: "authenticated",
      exp: nowSec + 300,
    })
      .setProtectedHeader({ alg: "ES256", kid: "es256-test-key" })
      .sign(privateKey);
    const claims = await verifySupabaseJwt(token, {
      url: SUPA_URL,
      jwtSecret: JWT_SECRET,
      jwks,
    });
    assert.equal(claims.sub, "11111111-1111-4111-8111-111111111112");
  },
);

await check("tampered signature is rejected", async () => {
  const token = await makeJwt(
    {
      sub: "11111111-1111-4111-8111-111111111111",
      iss: `${SUPA_URL}/auth/v1`,
      aud: "authenticated",
      exp: nowSec + 300,
    },
    new TextEncoder().encode("wrong-secret-key-at-least-32-characters"),
  );
  await assert.rejects(() => verifySupabaseJwt(token, { url: SUPA_URL, jwtSecret: JWT_SECRET }));
});

await check("wrong issuer is rejected", async () => {
  const token = await makeJwt({
    sub: "11111111-1111-4111-8111-111111111111",
    iss: "https://evil.supabase.co/auth/v1",
    aud: "authenticated",
    exp: nowSec + 300,
  });
  await assert.rejects(() => verifySupabaseJwt(token, { url: SUPA_URL, jwtSecret: JWT_SECRET }));
});

await check("wrong audience is rejected", async () => {
  const token = await makeJwt({
    sub: "11111111-1111-4111-8111-111111111111",
    iss: `${SUPA_URL}/auth/v1`,
    aud: "anon",
    exp: nowSec + 300,
  });
  await assert.rejects(() => verifySupabaseJwt(token, { url: SUPA_URL, jwtSecret: JWT_SECRET }));
});

await check("expired token is rejected", async () => {
  const token = await makeJwt({
    sub: "11111111-1111-4111-8111-111111111111",
    iss: `${SUPA_URL}/auth/v1`,
    aud: "authenticated",
    exp: nowSec - 60,
  });
  await assert.rejects(() => verifySupabaseJwt(token, { url: SUPA_URL, jwtSecret: JWT_SECRET }));
});

console.log("[2] Safe account linking (preserves existing users, zero duplicates)");

await check("links existing unlinked user by verified email without duplicating", async () => {
  const legacyEmail = "legacy.existing@study2earn.et";
  const inserted = await q1(
    `insert into users (email, name, role, legacy_id, email_verified)
     values ($1, 'Legacy User', 'editor', 'STU-LEGACY-1', false) returning id`,
    [legacyEmail],
  );
  const supaUid = "22222222-2222-4222-8222-222222222222";
  const resolved = await resolveSupabaseUser({
    sub: supaUid,
    email: legacyEmail,
    email_verified: true,
  });
  assert.ok(resolved);
  assert.equal(resolved.id, inserted.id);
  assert.equal(resolved.role, "editor");
  assert.equal(resolved.legacyId, "STU-LEGACY-1");
  assert.equal(resolved.emailVerified, true);

  const count = await q1(`select count(*)::int as n from users where lower(email) = $1`, [
    legacyEmail,
  ]);
  assert.equal(count.n, 1);
});

await check("unverified Supabase email never links to an existing account", async () => {
  const email = "unverified.target@study2earn.et";
  await run(
    `insert into users (email, name, role, email_verified) values ($1, 'Target', 'student', false)`,
    [email],
  );
  const resolved = await resolveSupabaseUser({
    sub: "55555555-5555-4555-8555-555555555555",
    email,
    email_verified: false,
  });
  assert.equal(resolved, null);
});

await check("suspended user is rejected even with valid Supabase JWT", async () => {
  const email = "suspended.supa@study2earn.et";
  const supaUid = "33333333-3333-4333-8333-333333333333";
  await run(
    `insert into users (email, name, role, status, supabase_uid, email_verified)
     values ($1, 'Suspended', 'student', 'suspended', $2, true)`,
    [email, supaUid],
  );
  const resolved = await resolveSupabaseUser({ sub: supaUid, email, email_verified: true });
  assert.equal(resolved, null);
});

console.log("[3] Registration, email verification, login, and recovery via Supabase adapter");

let seq = 0;
function makeMockCtx(supabase) {
  return {
    user: null,
    ip: "127.0.0.1",
    ipHash: `supa-test-${++seq}`,
    userAgent: "test-agent",
    token: null,
    secure: false,
    origin: "http://localhost:3000",
    supabase,
    pendingCookies: [],
  };
}

await check(
  "register with unconfirmed email sets needsEmailVerification and creates 1 user",
  async () => {
    const email = "new.supa@study2earn.et";
    const uid = "44444444-4444-4444-8444-444444444444";
    const mockSb = {
      auth: {
        async signUp() {
          return {
            data: { user: { id: uid, email, email_confirmed_at: null }, session: null },
            error: null,
          };
        },
      },
    };
    const res = await users.register(makeMockCtx(mockSb), {
      name: "New Student",
      email,
      password: "StrongPassword123!",
    });
    assert.equal(res.needsEmailVerification, true);
    assert.equal(res.user.email, email);
    assert.equal(res.user.emailVerified, false);
    const rows = await q(`select supabase_uid from users where lower(email) = $1`, [email]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].supabase_uid, uid);
  },
);

await check("login refuses unconfirmed email with 403 email_not_verified", async () => {
  const mockSb = {
    auth: {
      async signInWithPassword() {
        return { data: { user: null, session: null }, error: { message: "Email not confirmed" } };
      },
    },
  };
  await assert.rejects(
    () =>
      users.login(makeMockCtx(mockSb), {
        email: "new.supa@study2earn.et",
        password: "StrongPassword123!",
      }),
    (err) => err.code === "email_not_verified" && err.status === 403,
  );
});

await check("login succeeds once email is verified and marks email_verified=true", async () => {
  const email = "new.supa@study2earn.et";
  const uid = "44444444-4444-4444-8444-444444444444";
  const mockSb = {
    auth: {
      async signInWithPassword() {
        return {
          data: {
            user: { id: uid, email, email_confirmed_at: new Date().toISOString() },
            session: { access_token: "tok", expires_at: Math.floor(Date.now() / 1000) + 3600 },
          },
          error: null,
        };
      },
    },
  };
  const res = await users.login(makeMockCtx(mockSb), {
    email,
    password: "StrongPassword123!",
  });
  assert.equal(res.user.email, email);
  assert.equal(res.user.emailVerified, true);
});

await check("password recovery updates password for authenticated recovery session", async () => {
  let updated = false;
  let signedOut = false;
  const mockSb = {
    auth: {
      async updateUser({ password }) {
        updated = password === "NewStrongPassword123!";
        return { data: { user: {} }, error: null };
      },
      async signOut() {
        signedOut = true;
        return { error: null };
      },
    },
  };
  const ctx = makeMockCtx(mockSb);
  ctx.user = {
    id: (await q1(`select id from users where lower(email) = 'new.supa@study2earn.et'`)).id,
    email: "new.supa@study2earn.et",
    name: "New Student",
    role: "student",
    university: null,
    department: null,
    avatarUrl: null,
    locale: "en",
    premium: false,
    legacyId: null,
    emailVerified: true,
  };
  await users.resetPassword(ctx, { password: "NewStrongPassword123!" });
  assert.equal(updated, true);
  assert.equal(signedOut, true);
});

console.log("[4] /auth/callback OAuth error handling");

await check("access_denied redirects to /login?google=cancelled", async () => {
  const res = await handleSupabaseCallback(
    new Request("http://localhost:3000/auth/callback?error=access_denied&next=%2Fexams"),
  );
  assert.equal(res.status, 302);
  const loc = res.headers.get("location");
  assert.equal(loc, "/login?google=cancelled&redirect=%2Fexams");
});

await check("provider error redirects to /login?google=failed", async () => {
  const res = await handleSupabaseCallback(
    new Request("http://localhost:3000/auth/callback?error=server_error"),
  );
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "/login?google=failed");
});

await check("missing code redirects to /login?error=auth_unavailable or missing_code", async () => {
  const res = await handleSupabaseCallback(new Request("http://localhost:3000/auth/callback"));
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "/login?error=auth_unavailable");
});

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
