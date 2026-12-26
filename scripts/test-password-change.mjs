/**
 * Password changes and resets on Supabase-linked accounts: the new password must work and the old
 * one must stop working, wherever it is checked. Throw-away in-memory database and a stand-in
 * Supabase on 127.0.0.1, so no real project is ever contacted.
 *
 *   npm run test:password-change
 */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import http from "node:http";

// What Supabase knows: email -> { id, password }.
const accounts = new Map();
let adminDown = false;

// The service-role API, which the reset link uses (no signed-in Supabase session there).
const admin = http.createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const id = /\/auth\/v1\/admin\/users\/([^/?]+)/.exec(req.url)?.[1];
  const account = [...accounts.values()].find((a) => a.id === id);
  const status = adminDown ? 500 : req.method === "PUT" && account ? 200 : 404;
  if (status === 200) account.password = JSON.parse(raw).password;
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(status === 200 ? { id } : { msg: "refused" }));
});
await new Promise((resolve) => admin.listen(0, "127.0.0.1", resolve));

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
for (const name of ["DATABASE_URL", "POSTGRES_URL", "RESEND_API_KEY", "NEXT_PUBLIC_SUPABASE_URL"])
  delete process.env[name];
process.env.SUPABASE_URL = `http://127.0.0.1:${admin.address().port}`;
process.env.SUPABASE_ANON_KEY = "test-anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service";

const { q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");

const OLD = "Old-Passphrase-2026!";
const NEW = "New-Passphrase-2027!";
let signedIn = null;
const userOf = (email) => ({
  id: accounts.get(email).id,
  email,
  email_confirmed_at: new Date().toISOString(),
});
const session = { access_token: "t", expires_at: 4102444800 };
// The per-request client: the calls users.server makes with the caller's own session.
const supabase = {
  auth: {
    signUp: async ({ email, password }) => {
      accounts.set(email, { id: randomUUID(), password });
      return { data: { user: userOf(email), session }, error: null };
    },
    signInWithPassword: async ({ email, password }) => {
      if (accounts.get(email)?.password !== password)
        return { data: { user: null, session: null }, error: { message: "Invalid login" } };
      signedIn = email;
      return { data: { user: userOf(email), session }, error: null };
    },
    updateUser: async ({ password }) => {
      accounts.get(signedIn).password = password;
      return { error: null };
    },
    signOut: async () => ({ error: null }),
  },
};

let requests = 0;
const ctx = (extra = {}) => ({
  ip: "127.0.0.1",
  ipHash: `password-change-${++requests}`,
  userAgent: "test",
  token: null,
  secure: false,
  origin: "http://localhost",
  user: null,
  supabase,
  ...extra,
});
const row = (email) =>
  q1(
    `select id, email, name, role, supabase_uid, password_hash from users where email = $1`,
    [email],
  );
const staffSignIn = (email, password) =>
  users.staffLogin(ctx(), { email, password }).then(
    () => true,
    (e) => {
      if (e.code !== "invalid_credentials") throw e;
      return false;
    },
  );
const asAdmin = (email) => run(`update users set role = 'admin' where email = $1`, [email]);

/** Created by Supabase sign-up: linked, with no local password. */
async function signedUp(email) {
  await users.register(ctx(), { name: "Test Person", email, password: OLD });
  await asAdmin(email);
  return row(email);
}
/** An older account with its own local password, never seen by Supabase. */
async function localOnly(email) {
  await users.register(ctx({ supabase: null }), { name: "Test Person", email, password: OLD });
  await asAdmin(email);
  return row(email);
}
/** An older account with a local password that has since been linked to Supabase. */
async function olderLinked(email) {
  await localOnly(email);
  accounts.set(email, { id: randomUUID(), password: OLD });
  await run(`update users set supabase_uid = $2 where email = $1`, [email, accounts.get(email).id]);
  return row(email);
}
async function resetLink(userId) {
  const token = `reset-${randomUUID()}`;
  await run(
    `insert into password_resets (token_hash, user_id, expires_at)
     values ($1, $2, now() + interval '1 hour')`,
    [createHash("sha256").update(token).digest("hex"), userId],
  );
  return token;
}

let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`  ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL ${name}\n         ${String(e?.message ?? e).split("\n")[0]}`);
  }
}

await check("sign-up account: a change reaches Supabase and the old password stops", async () => {
  const user = await signedUp("signup@example.test");
  await users.changePassword(ctx(), user, { current: OLD, next: NEW });
  assert.equal(accounts.get(user.email).password, NEW, "Supabase still has the old password");
  assert.equal(await staffSignIn(user.email, NEW), true, "new password refused");
  assert.equal(await staffSignIn(user.email, OLD), false, "old password still works");
});

await check("linked account: a wrong current password changes nothing", async () => {
  const user = await signedUp("wrong-current@example.test");
  await assert.rejects(
    users.changePassword(ctx(), user, { current: "not-the-password-1", next: NEW }),
    { code: "wrong_password" },
  );
  assert.equal(accounts.get(user.email).password, OLD);
  assert.equal((await row(user.email)).password_hash, null, "a local password was written");
});

await check("older linked account: the old password stops on the staff portal", async () => {
  const user = await olderLinked("older@example.test");
  await users.changePassword(ctx(), user, { current: OLD, next: NEW });
  assert.equal(accounts.get(user.email).password, NEW);
  assert.equal(await staffSignIn(user.email, OLD), false, "old password still works");
  assert.equal(await staffSignIn(user.email, NEW), true, "new password refused");
});

await check("account Supabase has never seen can still change its password", async () => {
  const user = await localOnly("local@example.test");
  await users.changePassword(ctx(), user, { current: OLD, next: NEW });
  assert.equal(await staffSignIn(user.email, NEW), true);
  assert.equal(await staffSignIn(user.email, OLD), false);
});

await check("reset link: a linked account's Supabase password changes too", async () => {
  const user = await olderLinked("reset@example.test");
  await users.resetPassword(ctx(), { token: await resetLink(user.id), password: NEW });
  assert.equal(accounts.get(user.email).password, NEW, "Supabase still has the old password");
  assert.equal(await staffSignIn(user.email, NEW), true);
  assert.equal(await staffSignIn(user.email, OLD), false);
});

await check("reset link: if Supabase refuses, nothing changes and the link survives", async () => {
  const user = await olderLinked("reset-down@example.test");
  const token = await resetLink(user.id);
  adminDown = true;
  await assert.rejects(users.resetPassword(ctx(), { token, password: NEW }), {
    code: "reset_failed",
  });
  adminDown = false;
  assert.equal(await staffSignIn(user.email, OLD), true, "local password was changed anyway");
  await users.resetPassword(ctx(), { token, password: NEW });
  assert.equal(accounts.get(user.email).password, NEW);
});

admin.close();
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
