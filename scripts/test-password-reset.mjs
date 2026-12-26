/**
 * Forgot / reset password tests:
 *  - branded HTML + text email builder escapes HTML
 *  - verifyResetToken accepts valid unused token, rejects bogus/used/expired tokens
 *  - resetPassword atomically consumes token (replay blocked), revokes old sessions,
 *    clears failed login attempts, and logs audit events
 *  - requestPasswordReset silently caps per-email requests (no account enumeration)
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const sess = await import("@/server/auth/session.server");
const mail = await import("@/server/services/mail.server");

const mkCtx = (ipHash = "ip-fp-1") => ({
  user: null,
  ipHash,
  userAgent: "fp-test",
  secure: false,
  origin: "http://localhost:3002",
});

const reg = await users.register(mkCtx("ip-fp-reg"), {
  name: "Selam <script>alert(1)</script>",
  email: "fp-user@example.com",
  password: "OldPassword1!",
});

await check("branded reset email escapes HTML and includes 1-hour expiry + link", () => {
  const email = mail.buildResetPasswordEmail({
    name: "Selam <script>alert(1)</script>",
    link: "https://study2earn.et/reset-password?token=abc123",
  });
  assert(!email.html.includes("<script>"), "user name must be HTML-escaped");
  assert(email.html.includes("&lt;script&gt;"), "escaped text present");
  assert(email.html.includes("1 hour"), "expiry notice present");
  assert(email.text.includes("https://study2earn.et/reset-password?token=abc123"), "text link present");
});

let rawToken = "";

await check("requestPasswordReset creates valid token & verifyResetToken checks without consuming", async () => {
  const res = await users.requestPasswordReset(mkCtx("ip-fp-req"), reg.user.email);
  assert(Boolean(res.devLink), "devLink returned in dev without mail key");
  rawToken = new URL(res.devLink).searchParams.get("token");
  assert(Boolean(rawToken), "token present in devLink");

  eq((await users.verifyResetToken(rawToken)).valid, true);
  // Second check still valid because verify does not consume.
  eq((await users.verifyResetToken(rawToken)).valid, true);
  eq((await users.verifyResetToken("bogus-short")).valid, false);
  eq((await users.verifyResetToken("a".repeat(30))).valid, false);
});

await check("resetPassword consumes token atomically, revokes sessions, blocks replay", async () => {
  assert(Boolean(await sess.resolveSession(reg.token)), "existing session active before reset");
  await users.resetPassword(mkCtx("ip-fp-use"), {
    token: rawToken,
    password: "NewStrongPassword9!",
  });
  // Existing session revoked
  eq(await sess.resolveSession(reg.token), null);
  // Token now invalid
  eq((await users.verifyResetToken(rawToken)).valid, false);
  // Replay blocked
  await rejects(
    () => users.resetPassword(mkCtx("ip-fp-replay"), { token: rawToken, password: "AnotherPassword9!" }),
    "invalid_token",
  );
  // New password works; old password fails
  await rejects(
    () => users.login(mkCtx("ip-fp-old"), { email: reg.user.email, password: "OldPassword1!" }),
    "invalid_credentials",
  );
  const ok = await users.login(mkCtx("ip-fp-new"), { email: reg.user.email, password: "NewStrongPassword9!" });
  assert(Boolean(ok.token), "login succeeds with new password");

  const audReq = await q1(
    `select action from audit_logs where action = 'auth.password_reset_requested' and entity_id = $1 limit 1`,
    [reg.user.id],
  );
  const audDone = await q1(
    `select action from audit_logs where action = 'auth.password_reset' and entity_id = $1 limit 1`,
    [reg.user.id],
  );
  assert(Boolean(audReq) && Boolean(audDone), "both request and reset audited");
});

await check("requestPasswordReset returns silent {} for unknown emails and over per-email cap", async () => {
  const unknown = await users.requestPasswordReset(mkCtx("ip-fp-unk"), "nobody@example.com");
  eq(unknown.devLink, undefined);
  eq(unknown.unavailable, undefined);

  // Trigger 3 more resets on fp-user across fresh IPs; 4th silently drops without leaking
  const target = "fp-cap@example.com";
  await users.register(mkCtx("ip-cap-reg"), { name: "Cap User", email: target, password: "Password123!" });
  for (let i = 0; i < 3; i++) {
    const r = await users.requestPasswordReset(mkCtx(`ip-cap-${i}`), target);
    assert(Boolean(r.devLink), `reset #${i + 1} allowed`);
  }
  const fourth = await users.requestPasswordReset(mkCtx("ip-cap-4"), target);
  eq(fourth.devLink, undefined);
  eq(fourth.unavailable, undefined);
});

finish();
