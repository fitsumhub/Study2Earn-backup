/**
 * Who can change what. Calls EVERY server function as people who must not be able to change staff
 * data, and watches the database: a new function without a permission check fails here.
 */
import { register } from "node:module";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-lock-"));
register(pathToFileURL(join(process.cwd(), "scripts/lib/stub-start-loader.mjs")).href);

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, finish } = makeHarness();
const t0 = Date.now();
const quiet = { log: console.log, warn: console.warn, error: console.error };
const hush = () => (console.log = console.warn = console.error = () => {});
const unhush = () => Object.assign(console, quiet);

const { q, q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const S = await import("@/server/services/settings.server");
const { createSession, resolveSupabaseUser } = await import("@/server/auth/session.server");

const mk = async (name, role, status) => {
  const email = `${name}@example.com`;
  const { user } = await users.register(
    { user: null, ip: name, ipHash: name, userAgent: "t", origin: "http://x", secure: false },
    { name, email, password: "LockdownPass123!x" },
  );
  await run(`update users set role = $2 where id = $1`, [user.id, role]);
  const { token } = await createSession(user.id);
  if (status) await run(`update users set status = $2 where id = $1`, [user.id, status]);
  return { id: user.id, token };
};

const victim = await mk("victim", "student");
const PAUSABLE = ["admin", "editor", "content_manager", "payment_manager", "author"];
const paused = {};
for (const role of PAUSABLE) paused[`paused ${role}`] = await mk(`paused-${role}`, role);
const outsiders = {
  "signed-out visitor": null,
  student: await mk("pupil", "student"),
  "suspended admin": await mk("gone", "admin", "suspended"),
};
await S.setSetting(
  "rbac.policy",
  { consoleAccess: Object.fromEntries(PAUSABLE.map((r) => [r, false])) },
  null,
);

/** Tables anyone may change through their own use of the site. */
const OWN = new Set([
  "ai_generation_metrics",
  "ai_study_folders",
  "ai_study_sets",
  "ai_study_usage_quotas",
  "ai_usage_events",
  "rate_limits",
  "sessions",
]);
/** The caller's own referral code and reading progress. */
const OWN_BY_FN = { myReferralsFn: "users", readingBeatFn: "reading_state" };
/** Well-formed enough to reach the permission check, aimed at someone else's things. */
const attack = () => ({
  id: victim.id,
  ids: [victim.id],
  userId: victim.id,
  key: "home.hero",
  role: "admin",
  status: "suspended",
  patch: { role: "admin", status: "suspended" },
  value: "[]",
  changes: [
    { id: "categories", value: "[]", baseRevision: 0 },
    { role: "student", permission: "settings.manage", allowed: true },
  ],
  rate: 999,
  expected: 135,
  delta: 1000,
  reason: "not allowed",
  message: "not allowed",
  slug: "x",
  name: "x",
  title: "x",
  enabled: true,
});

const tables = (await q(`select tablename from pg_tables where schemaname = 'public'`)).map(
  (r) => r.tablename,
);
const snapshot = async () => {
  const out = {};
  for (const t of tables) {
    out[t] = (
      await q1(
        `select coalesce(md5(string_agg(x::text, ',' order by x::text)), '') as h from "${t}" x`,
      )
    ).h;
  }
  return out;
};

const functions = [];
for (const file of readdirSync("src/lib/api").filter((f) => f.endsWith(".functions.ts"))) {
  const mod = await import(`@/lib/api/${file.replace(/\.ts$/, "")}`);
  for (const [name, fn] of Object.entries(mod)) {
    if (name.endsWith("Fn") && typeof fn === "function") functions.push([name, fn]);
  }
}

async function damage(who) {
  globalThis.__testRequest = new Request("http://localhost/_serverFn/x", {
    headers: who ? { cookie: `s2e_session=${who.token}` } : {},
  });
  const found = [];
  let before = await snapshot();
  for (const [name, fn] of functions) {
    // Signing out ends the caller's own session and would leave the rest of the run signed out.
    if (name === "logoutFn") continue;
    await fn({ data: attack() }).catch(() => {});
    const after = await snapshot();
    const hit = tables.filter(
      (t) => before[t] !== after[t] && !OWN.has(t) && OWN_BY_FN[name] !== t,
    );
    if (hit.length) found.push(`${name} changed ${hit.join(", ")}`);
    before = after;
  }
  return found;
}

assert(functions.length > 200, `expected every server function, found ${functions.length}`);
for (const [label, who] of Object.entries({ ...outsiders, ...paused })) {
  await check(`${label} cannot change staff or other people's data`, async () => {
    hush();
    const found = await damage(who).finally(unhush);
    eq(found.join("; "), "");
  });
}

await check("a paused staff member is refused staff screens and actions", async () => {
  const { ctxFromRequest, requirePerm } = await import("@/server/auth/ctx.server");
  for (const [label, who] of Object.entries(paused)) {
    const ctx = await ctxFromRequest(
      new Request("http://localhost/", { headers: { cookie: `s2e_session=${who.token}` } }),
    );
    for (const perm of ["payments.manage", "users.manage", "article.manage", "article.write"]) {
      let allowed = true;
      try {
        requirePerm(ctx, perm);
      } catch {
        allowed = false;
      }
      assert(!allowed, `${label} still holds ${perm}`);
    }
  }
});

// ── Supabase sign-ins ──────────────────────────────────────────────────────
const unlinked = async (email) =>
  run(
    `insert into users (email, name, role, email_verified) values ($1, 'Staff', 'admin', false)`,
    [email],
  );
const linkOf = async (email) =>
  (await q1(`select supabase_uid from users where email = $1`, [email])).supabase_uid;

await check("a login cannot claim an account by saying its own email is verified", async () => {
  await unlinked("claimed@example.com");
  const got = await resolveSupabaseUser(
    {
      sub: "66666666-6666-4666-8666-666666666666",
      email: "claimed@example.com",
      // Anyone can write this about themselves when signing up.
      user_metadata: { email_verified: true },
    },
    async () => false,
  );
  eq(got, null);
  eq(await linkOf("claimed@example.com"), null);
});

await check("an email Supabase really confirmed still links the old account", async () => {
  await unlinked("real@example.com");
  const got = await resolveSupabaseUser(
    { sub: "77777777-7777-4777-8777-777777777777", email: "real@example.com" },
    async () => true,
  );
  eq(got?.role, "admin");
});

await check(
  "a password sign-in on an unconfirmed address cannot take a staff account",
  async () => {
    await unlinked("open@example.com");
    const supabase = {
      auth: {
        signOut: async () => ({ error: null }),
        signInWithPassword: async () => ({
          data: {
            user: { id: "88888888-8888-4888-8888-888888888888", email_confirmed_at: null },
            session: { access_token: "t", expires_at: 2_000_000_000 },
          },
          error: null,
        }),
      },
    };
    const ctx = { user: null, ip: "x", ipHash: "open", userAgent: "t", supabase };
    let code = "signed in";
    try {
      await users.login(ctx, { email: "open@example.com", password: "LockdownPass123!x" });
    } catch (e) {
      code = e.code;
    }
    eq(code, "email_not_verified");
    eq(await linkOf("open@example.com"), null);
  },
);

await check("an email-link sign-in cannot claim a staff account that way either", async () => {
  const { SignJWT } = await import("jose");
  const { handleSupabaseCallback } = await import("@/server/auth/supabase-callback.server");
  const url = "https://lockdown.supabase.co";
  const secret = "lockdown-test-secret-at-least-32-characters";
  Object.assign(process.env, {
    SUPABASE_URL: url,
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_JWT_SECRET: secret,
  });
  await unlinked("mailed@example.com");
  const sub = "99999999-9999-4999-8999-999999999999";
  const token = await new SignJWT({
    email: "mailed@example.com",
    user_metadata: { email_verified: true },
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuer(`${url}/auth/v1`)
    .setAudience("authenticated")
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({
      access_token: token,
      refresh_token: "r",
      token_type: "bearer",
      expires_in: 3600,
      user: { id: sub, email: "mailed@example.com", email_confirmed_at: null },
    });
  hush();
  try {
    const res = await handleSupabaseCallback(
      new Request("http://localhost/auth/callback?token_hash=x&type=signup"),
    );
    unhush();
    eq(res.headers.get("location"), "/login?error=email_not_verified");
    eq(await linkOf("mailed@example.com"), null);
  } finally {
    unhush();
    globalThis.fetch = realFetch;
  }
});

finish(t0);
