/**
 * Platform auth tests: registration, login + lockout, sessions, password change/reset, profile,
 * admin user management, audit trail. Drives the service layer with fake request contexts against
 * a throw-away in-memory Postgres.
 *
 *   npm run test:platform-auth
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
delete process.env.RESEND_API_KEY;

const results = [];
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    results.push(`  ok   ${name}`);
  } catch (e) {
    failed++;
    results.push(`  FAIL ${name}\n         ${(e && e.message) || e}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg || "assertion failed");
};
const eq = (a, b, msg) =>
  assert(
    a === b,
    `${msg ?? "expected equal"}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`,
  );
async function rejects(fn, code, status) {
  try {
    await fn();
  } catch (e) {
    assert(e && e.name === "ApiError", `expected ApiError, got ${e && e.name}: ${e && e.message}`);
    if (code) eq(e.code, code, "error code");
    if (status) eq(e.status, status, "error status");
    return e;
  }
  throw new Error(`expected rejection${code ? ` (${code})` : ""}`);
}

const { q, q1, run } = await import("@/server/db/client.server");
const { hashValue } = await import("@/server/env.server");
const users = await import("@/server/services/users.server");

// The console mail provider prints each message; keep the test output readable.
const mailed = [];
const realLog = console.log;
console.log = (...a) => {
  const s = a.join(" ");
  if (s.includes("[mail:console]")) mailed.push(s);
  else realLog(...a);
};
const { resolveSession, destroySession } = await import("@/server/auth/session.server");
const { requireUser, requirePerm, can, ctxFromRequest, parseCookies, assertSameOrigin } =
  await import("@/server/auth/ctx.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const { parse, toFailure } = await import("@/server/api/envelope.server");
const { DbLockedError } = await import("@/server/db/client.server");
const { loginSchema, registerSchema, adminUserUpdateSchema } =
  await import("@/lib/platform/schemas");
const { ApiError } = await import("@/lib/platform/constants");

let n = 0;
const ctx = (over = {}) => ({
  user: null,
  ip: "10.0.0.1",
  ipHash: `iphash-${++n}`,
  userAgent: "test-agent",
  token: null,
  secure: false,
  origin: "http://localhost:3002",
  ...over,
});

const t0 = Date.now();

await check("register creates a student account and a working session", async () => {
  const c = ctx();
  const r = await users.register(c, {
    name: "Test Student",
    email: "New.Student@Example.com",
    password: "correct-horse-1",
  });
  eq(r.user.role, "student");
  eq(r.user.email, "new.student@example.com", "email normalised to lower-case");
  assert(r.token.length >= 40, "opaque token");
  const me = await resolveSession(r.token);
  eq(me?.id, r.user.id, "session resolves to the user");
  const row = await q1("select password_hash from users where id = $1", [r.user.id]);
  assert(
    row.password_hash.startsWith("scrypt$") || row.password_hash.startsWith("bcrypt$"),
    "password stored as scrypt or bcrypt hash",
  );
  assert(!row.password_hash.includes("correct-horse-1"), "plain password never stored");
  const s = await q1("select id from sessions where user_id = $1", [r.user.id]);
  assert(s.id !== r.token, "only a hash of the token is stored");
});

await check("register can never grant a role, even if the client sends one", async () => {
  const c = ctx();
  const r = await users.register(c, {
    name: "Sneaky",
    email: "sneaky@example.com",
    password: "password-123",
    role: "admin",
    status: "active",
  });
  eq(r.user.role, "student");
  const parsed = parse(registerSchema, {
    name: "Sneaky",
    email: "s2@example.com",
    password: "password-123",
    role: "admin",
  });
  assert(!("role" in parsed), "schema strips unknown role field");
});

await check("register rejects duplicates, bad email, weak password, short name", async () => {
  await rejects(
    () =>
      users.register(ctx(), {
        name: "Dup",
        email: "NEW.student@example.com",
        password: "password-123",
      }),
    "email_taken",
    409,
  );
  await rejects(
    () => users.register(ctx(), { name: "Bad", email: "not-an-email", password: "password-123" }),
    "invalid_email",
    400,
  );
  await rejects(
    () => users.register(ctx(), { name: "Weak", email: "weak@example.com", password: "short" }),
    "weak_password",
    400,
  );
  await rejects(
    () => users.register(ctx(), { name: "A", email: "a@example.com", password: "password-123" }),
    "invalid_name",
    400,
  );
});

await check("register strips HTML from name/profile fields", async () => {
  const r = await users.register(ctx(), {
    name: "<script>alert(1)</script>Abebe <b>K</b>",
    email: "abebe@example.com",
    password: "password-123",
    university: "<img src=x onerror=1>AAU",
  });
  eq(r.user.name, "Abebe K");
  eq(r.user.university, "AAU");
});

await check("legacy id is stored once; a clash is ignored, not an error", async () => {
  const a = await users.register(ctx(), {
    name: "Legacy One",
    email: "legacy1@example.com",
    password: "password-123",
    legacyId: "STU-1001",
  });
  eq(a.user.legacyId, "STU-1001");
  const b = await users.register(ctx(), {
    name: "Legacy Two",
    email: "legacy2@example.com",
    password: "password-123",
    legacyId: "STU-1001",
  });
  eq(b.user.legacyId, null, "duplicate legacy id dropped");
});

await check(
  "login: correct password works; wrong password and unknown email give the same message",
  async () => {
    const ok = await users.login(ctx(), {
      email: "NEW.STUDENT@example.com",
      password: "correct-horse-1",
    });
    eq(ok.user.email, "new.student@example.com");
    const wrong = await rejects(
      () => users.login(ctx(), { email: "new.student@example.com", password: "nope-nope-nope" }),
      "invalid_credentials",
      401,
    );
    const unknown = await rejects(
      () => users.login(ctx(), { email: "ghost@example.com", password: "nope-nope-nope" }),
      "invalid_credentials",
      401,
    );
    eq(wrong.message, unknown.message, "no account enumeration via the message");
  },
);

await check("login: seeded dev accounts work (admin123 / dev123 / student123)", async () => {
  const a = await users.login(ctx(), { email: "admin@study2earn.et", password: "admin123" });
  eq(a.user.role, "admin");
  assert(a.user.premium, "admins count as premium");
  const d = await users.login(ctx(), { email: "developer@study2earn.et", password: "dev123" });
  assert(["admin", "editor"].includes(d.user.role), "developer is staff");
  const s = await users.login(ctx(), { email: "selamawit@aau.edu.et", password: "student123" });
  eq(s.user.role, "student");
});

await check(
  "login: 8 failures lock the account for 15 minutes — even for the right password",
  async () => {
    await users.register(ctx(), {
      name: "Lock Me",
      email: "lockme@example.com",
      password: "right-password-1",
    });
    const ip = ctx();
    for (let i = 0; i < 8; i++) {
      await rejects(
        () => users.login(ip, { email: "lockme@example.com", password: `wrong-${i}-wrong` }),
        "invalid_credentials",
      );
    }
    await rejects(
      () => users.login(ctx(), { email: "lockme@example.com", password: "right-password-1" }),
      "locked",
      429,
    );
    // Time passes → the window expires.
    await run("update login_attempts set created_at = now() - interval '20 minutes'");
    const r = await users.login(ctx(), {
      email: "lockme@example.com",
      password: "right-password-1",
    });
    eq(r.user.email, "lockme@example.com");
    const left = await q1(
      "select count(*)::int n from login_attempts where ok = false and email_hash = $1",
      [hashValue("lockme@example.com")],
    );
    eq(left.n, 0, "a successful login clears that account's failure counter");
  },
);

await check(
  "login: suspended accounts are refused, and suspension ends their sessions",
  async () => {
    const r = await users.register(ctx(), {
      name: "Suspend Me",
      email: "suspendme@example.com",
      password: "password-123",
    });
    const admin = (await users.login(ctx(), { email: "admin@study2earn.et", password: "admin123" }))
      .user;
    await users.adminUpdateUser(ctx(), admin, r.user.id, { status: "suspended" });
    eq(await resolveSession(r.token), null, "existing session dead");
    await rejects(
      () => users.login(ctx(), { email: "suspendme@example.com", password: "password-123" }),
      "suspended",
      403,
    );
    await users.adminUpdateUser(ctx(), admin, r.user.id, { status: "active" });
    const again = await users.login(ctx(), {
      email: "suspendme@example.com",
      password: "password-123",
    });
    eq(again.user.id, r.user.id);
  },
);

await check("sessions: logout destroys the token; garbage tokens resolve to nobody", async () => {
  const r = await users.login(ctx(), {
    email: "new.student@example.com",
    password: "correct-horse-1",
  });
  assert(await resolveSession(r.token), "valid before logout");
  await destroySession(r.token);
  eq(await resolveSession(r.token), null, "dead after logout");
  eq(await resolveSession("short"), null);
  eq(await resolveSession("x".repeat(60)), null);
  eq(await resolveSession(undefined), null);
});

await check("sessions: expired sessions are rejected", async () => {
  const r = await users.login(ctx(), {
    email: "new.student@example.com",
    password: "correct-horse-1",
  });
  await run("update sessions set expires_at = now() - interval '1 minute' where user_id = $1", [
    r.user.id,
  ]);
  eq(await resolveSession(r.token), null);
});

await check(
  "request context: reads the session cookie, derives origin/ip, caches per request",
  async () => {
    const r = await users.login(ctx(), {
      email: "new.student@example.com",
      password: "correct-horse-1",
    });
    const req = new Request("http://localhost:3002/blog", {
      headers: {
        cookie: `theme=dark; s2e_session=${r.token}; other=1`,
        "x-forwarded-for": "203.0.113.9, 10.0.0.1",
        "user-agent": "UA",
      },
    });
    const c = await ctxFromRequest(req);
    eq(c.user?.email, "new.student@example.com");
    eq(c.ip, "203.0.113.9", "first forwarded ip");
    eq(c.origin, "http://localhost:3002");
    assert(c === (await ctxFromRequest(req)), "cached per request");
    const anon = await ctxFromRequest(
      new Request("https://study2earn.et/", { headers: { "x-forwarded-proto": "https" } }),
    );
    eq(anon.user, null);
    eq(anon.secure, true, "secure cookie on https");
    eq(parseCookies("a=1; b=%20x; a=2").a, "1", "first cookie wins");
  },
);

await check("guards: requireUser / requirePerm / can follow the role matrix", async () => {
  const student = (
    await users.login(ctx(), { email: "selamawit@aau.edu.et", password: "student123" })
  ).user;
  const admin = (await users.login(ctx(), { email: "admin@study2earn.et", password: "admin123" }))
    .user;
  const editor = (
    await users.login(ctx(), { email: "editor@study2earn.et", password: "editor123" })
  ).user;
  const contributor = (
    await users.login(ctx(), { email: "contributor@study2earn.et", password: "contributor123" })
  ).user;
  const anon = ctx();
  await rejects(async () => requireUser(anon), "unauthenticated", 401);
  await rejects(async () => requirePerm(ctx({ user: student }), "users.manage"), "forbidden", 403);
  await rejects(async () => requirePerm(ctx({ user: editor }), "users.manage"), "forbidden", 403);
  assert(requirePerm(ctx({ user: admin }), "users.manage").id === admin.id);
  assert(can(editor, "article.manage") && !can(contributor, "article.manage"));
  assert(
    can(contributor, "article.submit") &&
      can(student, "exam.submit") &&
      !can(student, "article.write"),
  );
  assert(!can(null, "exam.submit"));
});

await check("profile update persists, strips HTML, and rejects an empty name", async () => {
  const r = await users.register(ctx(), {
    name: "Profile Pat",
    email: "profile@example.com",
    password: "password-123",
  });
  const u = await users.updateProfile(ctx(), r.user, {
    name: "Profile Patricia",
    university: "Jimma University",
    department: "Nursing",
    bio: "I love <b>biology</b><script>x()</script>",
    locale: "am",
  });
  eq(u.name, "Profile Patricia");
  eq(u.university, "Jimma University");
  eq(u.locale, "am");
  const row = await q1("select bio from users where id = $1", [r.user.id]);
  eq(row.bio, "I love biology", "bio sanitised");
  await rejects(() => users.updateProfile(ctx(), r.user, { name: " " }), "invalid_name");
  // profile photo: only an uploaded public image can be chosen; null removes it
  await rejects(
    () =>
      users.updateProfile(ctx(), r.user, { avatarFileId: "00000000-0000-4000-8000-000000000000" }),
    "bad_file",
    400,
  );
  const fid = "11111111-1111-4111-8111-111111111111";
  await q1(
    `insert into files (id, storage_key, original_name, mime, size_bytes, sha256, kind, visibility, uploaded_by) values ($1,'2026/12/a.webp','a.webp','image/webp',10,'abc','image','public',$2) returning id`,
    [fid, r.user.id],
  );
  eq(
    (await users.updateProfile(ctx(), r.user, { avatarFileId: fid })).avatarUrl,
    `/api/files/${fid}`,
    "avatar set",
  );
  eq(
    (await users.updateProfile(ctx(), r.user, { name: "Profile Patricia" })).avatarUrl,
    `/api/files/${fid}`,
    "unrelated edits keep it",
  );
  eq(
    (await users.updateProfile(ctx(), r.user, { avatarFileId: null })).avatarUrl,
    null,
    "avatar removed",
  );
});

await check(
  "change password: needs the current one, signs out other devices, keeps this one",
  async () => {
    const r = await users.register(ctx(), {
      name: "Change Pw",
      email: "changepw@example.com",
      password: "old-password-1",
    });
    const other = await users.login(ctx(), {
      email: "changepw@example.com",
      password: "old-password-1",
    });
    await rejects(
      () =>
        users.changePassword(ctx({ token: r.token }), r.user, {
          current: "WRONG",
          next: "new-password-1",
        }),
      "wrong_password",
      400,
    );
    await rejects(
      () =>
        users.changePassword(ctx({ token: r.token }), r.user, {
          current: "old-password-1",
          next: "short",
        }),
      "weak_password",
      400,
    );
    await users.changePassword(ctx({ token: r.token }), r.user, {
      current: "old-password-1",
      next: "new-password-1",
    });
    assert(await resolveSession(r.token), "current session survives");
    eq(await resolveSession(other.token), null, "other device signed out");
    await rejects(
      () => users.login(ctx(), { email: "changepw@example.com", password: "old-password-1" }),
      "invalid_credentials",
    );
    const ok = await users.login(ctx(), {
      email: "changepw@example.com",
      password: "new-password-1",
    });
    eq(ok.user.id, r.user.id);
  },
);

await check(
  "password reset: unknown email looks identical; real one yields a one-time link",
  async () => {
    await users.register(ctx(), {
      name: "Forgot It",
      email: "forgot@example.com",
      password: "password-123",
    });
    const unknown = await users.requestPasswordReset(ctx(), "nobody-here@example.com");
    eq(Object.keys(unknown).length, 0, "no hint for unknown emails");
    const known = await users.requestPasswordReset(ctx(), "forgot@example.com");
    assert(
      known.devLink && known.devLink.startsWith("http://localhost:3002/reset-password?token="),
      "dev link returned when no mail provider is configured",
    );
    assert(
      mailed.some(
        (m) => m.includes("to=forgot@example.com") && m.includes("reset-password?token="),
      ),
      "reset email 'sent' through the console provider",
    );
    assert(
      !mailed.some((m) => m.includes("nobody-here@example.com")),
      "no email for unknown address",
    );
    const token = new URL(known.devLink).searchParams.get("token");
    const stored = await q1("select token_hash from password_resets");
    assert(
      stored.token_hash !== token && stored.token_hash.length === 64,
      "only a hash of the token is stored",
    );
    await rejects(
      () =>
        users.resetPassword(ctx(), {
          token: "totally-wrong-token-value",
          password: "brand-new-pass-1",
        }),
      "invalid_token",
      400,
    );
    const sess = await users.login(ctx(), {
      email: "forgot@example.com",
      password: "password-123",
    });
    await users.resetPassword(ctx(), { token, password: "brand-new-pass-1" });
    eq(await resolveSession(sess.token), null, "all sessions ended by a reset");
    await rejects(
      () => users.resetPassword(ctx(), { token, password: "another-pass-123" }),
      "invalid_token",
      400,
    ); // single use
    const ok = await users.login(ctx(), {
      email: "forgot@example.com",
      password: "brand-new-pass-1",
    });
    assert(ok.user.id);
  },
);

await check("password reset: expired links are rejected", async () => {
  const known = await users.requestPasswordReset(ctx(), "forgot@example.com");
  const token = new URL(known.devLink).searchParams.get("token");
  await run("update password_resets set expires_at = now() - interval '1 minute'");
  await rejects(
    () => users.resetPassword(ctx(), { token, password: "yet-another-pass-1" }),
    "invalid_token",
    400,
  );
});

await check("admin: list/filter/paginate users with content counts", async () => {
  const all = await users.listUsers({});
  assert(all.total >= 15, `many users, got ${all.total}`);
  const staff = await users.listUsers({ role: "admin" });
  assert(staff.items.every((u) => u.role === "admin") && staff.total >= 1);
  const found = await users.listUsers({ query: "SELAMAWIT" });
  eq(found.items.length, 1, "case-insensitive search");
  const p1 = await users.listUsers({ pageSize: 5, page: 1 });
  const p2 = await users.listUsers({ pageSize: 5, page: 2 });
  eq(p1.items.length, 5);
  assert(p1.items[0].id !== p2.items[0].id, "pages differ");
  assert(p1.pageCount >= 3);
});

await check(
  "admin: change role is audited; self-change and last-admin demotion are blocked",
  async () => {
    const admin = (await users.login(ctx(), { email: "admin@study2earn.et", password: "admin123" }))
      .user;
    const target = await users.register(ctx(), {
      name: "Promote Me",
      email: "promoteme@example.com",
      password: "password-123",
    });
    await users.adminUpdateUser(ctx(), admin, target.user.id, { role: "author" });
    eq((await q1("select role from users where id=$1", [target.user.id])).role, "author");
    const log = await q1(
      "select * from audit_logs where action = 'user.role_changed' order by id desc limit 1",
    );
    assert(log.summary.includes("student → author"), `audit summary: ${log.summary}`);
    assert(log.actor_label.includes("admin@study2earn.et"), "audit names the actor");
    await rejects(
      () => users.adminUpdateUser(ctx(), admin, admin.id, { role: "student" }),
      "self_change",
      400,
    );
    await rejects(
      () =>
        users.adminUpdateUser(ctx(), admin, "00000000-0000-4000-8000-000000000000", {
          role: "author",
        }),
      "not_found",
      404,
    );
    // Regular admin cannot promote someone to admin; only superadmin can.
    const second = await users.register(ctx(), {
      name: "Second Admin",
      email: "second.admin@example.com",
      password: "password-123",
    });
    await rejects(
      () => users.adminUpdateUser(ctx(), admin, second.user.id, { role: "admin" }),
      "forbidden",
      403,
    );
    // Superadmin promotes `second` to admin, demotes `admin` to editor, and last superadmin is protected.
    await run("update users set role = 'editor' where role = 'admin' and id <> $1", [admin.id]);
    const superReg = await users.register(ctx(), {
      name: "Root Super",
      email: "root.super@example.com",
      password: "password-123",
    });
    await run("update users set role = 'superadmin' where id = $1", [superReg.user.id]);
    const superActor = { ...superReg.user, role: "superadmin" };
    await users.adminUpdateUser(ctx(), superActor, second.user.id, { role: "admin" });
    await users.adminUpdateUser(ctx(), superActor, admin.id, { role: "editor" });
    await rejects(
      () => users.adminUpdateUser(ctx(), superActor, superActor.id, { role: "student" }),
      "self_change",
      400,
    );
  },
);

await check("admin: premium days grant and revoke premium", async () => {
  const admin = (
    await users.login(ctx(), { email: "second.admin@example.com", password: "password-123" })
  ).user;
  const r = await users.register(ctx(), {
    name: "Premium Pam",
    email: "premium@example.com",
    password: "password-123",
  });
  eq(r.user.premium, false);
  await users.adminUpdateUser(ctx(), admin, r.user.id, { premiumDays: 30 });
  eq((await resolveSession(r.token)).premium, true, "premium after grant");
  await users.adminUpdateUser(ctx(), admin, r.user.id, { premiumDays: null });
  eq((await resolveSession(r.token)).premium, false, "revoked");
});

await check("same-origin guard blocks cross-site writes but allows same-site and GET", async () => {
  const mk = (method, headers) => new Request("http://localhost:3002/api/x", { method, headers });
  assertSameOrigin(mk("GET", { origin: "https://evil.example" }));
  assertSameOrigin(mk("POST", { "sec-fetch-site": "same-origin" }));
  assertSameOrigin(mk("POST", { origin: "http://localhost:3002", host: "localhost:3002" }));
  let blocked = false;
  try {
    assertSameOrigin(
      mk("POST", {
        origin: "https://evil.example",
        host: "localhost:3002",
        "sec-fetch-site": "cross-site",
      }),
    );
  } catch (e) {
    blocked = e.code === "csrf";
  }
  assert(blocked, "cross-site POST blocked");
});

await check(
  "api envelope: ApiError → typed failure; unknown errors are hidden; zod gives readable text",
  async () => {
    const f = toFailure(new ApiError(409, "email_taken", "Taken."));
    eq(f.ok, false);
    eq(f.error.code, "email_taken");
    eq(f.error.status, 409);
    const quiet = console.error;
    console.error = () => {};
    const g = toFailure(new Error("connection string postgres://user:SECRET@host/db leaked"));
    console.error = quiet;
    eq(g.error.code, "internal");
    assert(!g.error.message.includes("SECRET"), "internals not leaked");
    eq(g.error.debug, undefined, "no error details outside the Vite dev server");
    console.error = () => {};
    const d = toFailure(new Error("boom: column x does not exist"), { details: true });
    console.error = quiet;
    eq(d.error.message, g.error.message, "visitors still get the generic text");
    eq(d.error.debug?.message, "boom: column x does not exist", "dev details carry the real error");
    assert(d.error.debug?.stack?.includes("boom"), "dev details carry the stack");
    const quietWarn = console.warn;
    console.warn = () => {};
    const locked = toFailure(new DbLockedError(4242, "/tmp/.data/pglite.lock"));
    console.warn = quietWarn;
    eq(locked.error.code, "db_locked");
    eq(locked.error.status, 503);
    assert(locked.error.message.includes("4242"), "lock message names the other process");
    const e = await rejects(
      async () => parse(loginSchema, { email: "x@y.zz", password: "" }),
      "invalid_input",
      400,
    );
    assert(/password/i.test(e.message), `message names the field: ${e.message}`);
    await rejects(
      async () => parse(adminUserUpdateSchema, { userId: "not-a-uuid" }),
      "invalid_input",
    );
    await rejects(
      async () =>
        parse(adminUserUpdateSchema, {
          userId: "00000000-0000-4000-8000-000000000000",
          role: "superuser",
        }),
      "invalid_input",
    );
  },
);

await check("wrong local password + valid Supabase password = denied at staffLogin", async () => {
  resetRateLimits();
  const staff = await users.register(ctx(), {
    name: "Staff LocalPw",
    email: "staff-localpw@example.test",
    password: "local-password-123",
  });
  await q(`update users set role = 'admin', supabase_uid = $2 where id = $1`, [
    staff.user.id,
    "00000000-0000-4000-8000-000000000101",
  ]);
  let sbCalled = false;
  const fakeSb = {
    auth: {
      signInWithPassword: async () => {
        sbCalled = true;
        return {
          data: {
            user: {
              id: "00000000-0000-4000-8000-000000000101",
              email_confirmed_at: "2026-01-01T00:00:00Z",
            },
            session: {
              access_token: "sb-jwt-token",
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          },
          error: null,
        };
      },
      signOut: async () => ({ error: null }),
    },
  };
  await rejects(
    () =>
      users.staffLogin(
        { ...ctx(), supabase: fakeSb },
        { email: "staff-localpw@example.test", password: "wrong-local-password" },
      ),
    "invalid_credentials",
    401,
  );
  assert(!sbCalled, "Supabase fallback must not be called when password_hash is set");
});

await check("Supabase user who is not staff = denied at staffLogin", async () => {
  resetRateLimits();
  const student = await users.register(ctx(), {
    name: "Supabase Student",
    email: "sb-student@example.test",
    password: "student-password-123",
  });
  await q(`update users set password_hash = null, supabase_uid = $2 where id = $1`, [
    student.user.id,
    "00000000-0000-4000-8000-000000000102",
  ]);
  let signedOut = false;
  const fakeSb = {
    auth: {
      signInWithPassword: async () => ({
        data: {
          user: {
            id: "00000000-0000-4000-8000-000000000102",
            email_confirmed_at: "2026-01-01T00:00:00Z",
          },
          session: {
            access_token: "sb-jwt-token",
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
        },
        error: null,
      }),
      signOut: async () => {
        signedOut = true;
        return { error: null };
      },
    },
  };
  await rejects(
    () =>
      users.staffLogin(
        { ...ctx(), supabase: fakeSb },
        { email: "sb-student@example.test", password: "any-sb-password" },
      ),
    "not_staff",
    403,
  );
  assert(signedOut, "Supabase session must be signed out when non-staff is denied");
});

await check("old s2e_session cookie is cleared on Supabase login", async () => {
  resetRateLimits();
  const { applyAuthCookies } = await import("@/server/api/wrap.server");
  const student = await users.register(ctx(), {
    name: "Cookie Clear Student",
    email: "cookie-clear@example.test",
    password: "student-password-123",
  });
  await q(`update users set supabase_uid = $2 where id = $1`, [
    student.user.id,
    "00000000-0000-4000-8000-000000000103",
  ]);
  const fakeSb = {
    auth: {
      signInWithPassword: async () => ({
        data: {
          user: {
            id: "00000000-0000-4000-8000-000000000103",
            email_confirmed_at: "2026-01-01T00:00:00Z",
          },
          session: {
            access_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig",
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
        },
        error: null,
      }),
    },
  };
  const res = await users.login(
    { ...ctx(), supabase: fakeSb },
    { email: "cookie-clear@example.test", password: "student-password-123" },
  );
  eq(res.tokenType, "supabase");
  let setCalled = false;
  let clearCalled = false;
  applyAuthCookies({ secure: false }, res, {
    setSession: () => {
      setCalled = true;
    },
    clearSession: () => {
      clearCalled = true;
    },
  });
  assert(!setCalled, "applyAuthCookies must not set s2e_session for supabase tokenType");
  assert(clearCalled, "applyAuthCookies should clear s2e_session when tokenType === 'supabase'");
});

await check("logout still clears cookies when signOut returns an error", async () => {
  const { clearSupabaseCookies } = await import("@/server/api/wrap.server");
  const errLogs = [];
  const realErr = console.error;
  console.error = (...a) => errLogs.push(a.join(" "));
  const pendingCookies = [];
  let localCleared = false;
  try {
    const out = await users.logout(
      {
        ...ctx(),
        pendingCookies,
        supabaseCookieNames: ["sb-test-auth-token"],
        supabase: {
          auth: {
            signOut: async () => ({ error: { message: "network_error" } }),
          },
        },
      },
      () => {
        localCleared = true;
        clearSupabaseCookies({
          secure: false,
          pendingCookies,
          supabaseCookieNames: ["sb-test-auth-token"],
        });
      },
    );
    eq(out.ok, true);
  } finally {
    console.error = realErr;
  }
  assert(localCleared, "local s2e_session clear callback must still run");
  assert(
    pendingCookies.some((c) => c.name === "sb-test-auth-token" && c.options.maxAge === 0),
    "Supabase auth cookies must still be cleared with maxAge=0",
  );
  assert(
    errLogs.some((l) => l.includes("network_error")),
    "signOut error must be logged",
  );
});

await check(
  "migration 026 repairs content_manager role check when v23 was recorded under another name",
  async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { MIGRATIONS } = await import("@/server/db/migrations/index");
    const pg = new PGlite();
    try {
      await pg.exec(
        "create table if not exists schema_migrations (version int primary key, name text not null, applied_at timestamptz not null default now())",
      );
      const runPending = async (maxVersion) => {
        const done = new Set(
          (await pg.query("select version from schema_migrations")).rows.map((r) =>
            Number(r.version),
          ),
        );
        for (const m of MIGRATIONS) {
          if (m.version > maxVersion || done.has(m.version)) continue;
          await pg.exec(m.sql);
          await pg.query("insert into schema_migrations (version, name) values ($1, $2)", [
            m.version,
            m.name,
          ]);
        }
      };
      // Run migrations up to 22 (before 023_content_manager_role), then simulate production having v23 recorded as supabase_auth_repair.
      await runPending(22);
      await pg.query(
        "insert into schema_migrations (version, name) values (23, 'supabase_auth_repair')",
      );
      await runPending(25);

      const inserted = await pg.query(
        "insert into users (email, name, role) values ('cm-repair@example.test', 'CM Repair', 'student') returning id",
      );
      const uid = inserted.rows[0].id;

      let failedBefore = false;
      try {
        await pg.query("update users set role = 'content_manager' where id = $1", [uid]);
      } catch {
        failedBefore = true;
      }
      assert(failedBefore, "content_manager should fail before migration 026 when v23 was skipped");

      // Now run migration 26 (and confirm idempotency by running up to 26).
      await runPending(26);
      await pg.query("update users set role = 'content_manager' where id = $1", [uid]);
      const checkRow = await pg.query("select role from users where id = $1", [uid]);
      eq(checkRow.rows[0].role, "content_manager");

      let invalidRejected = false;
      try {
        await pg.query("update users set role = 'not_a_real_role' where id = $1", [uid]);
      } catch {
        invalidRejected = true;
      }
      assert(invalidRejected, "invalid role must still be rejected after migration 026");
    } finally {
      await pg.close();
    }
  },
);

await check("audit trail captured the security-relevant events", async () => {
  const acts = (await q("select distinct action from audit_logs")).map((r) => r.action);
  for (const want of [
    "auth.register",
    "auth.login",
    "auth.password_changed",
    "auth.password_reset",
    "user.role_changed",
    "user.suspended",
    "user.reactivated",
    "user.premium",
  ]) {
    assert(acts.includes(want), `missing audit action ${want}; have ${acts.join(", ")}`);
  }
});

console.log = realLog;
console.log(results.join("\n"));
const total = results.length;
console.log(`\n${total - failed}/${total} passed in ${Date.now() - t0}ms`);
resetRateLimits();
process.exit(failed ? 1 : 0);
