/**
 * Staff/admin login security tests:
 *  - non-staff rejected server-side with ZERO session created & audited
 *  - role-scoped session lifetimes (24h admin, 7d editor/author, 30d student)
 *  - admin idle timeout (12h) & max 5 concurrent admin sessions
 *  - stricter 5-attempt lockout on staffLogin
 *  - role change revokes existing sessions immediately
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q, q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const sess = await import("@/server/auth/session.server");

const mkCtx = (ipHash = "ip-sec-1") => ({
  user: null,
  ipHash,
  userAgent: "sec-test",
  secure: true,
  origin: "https://study2earn-staging.aplusethiopia1.workers.dev",
});

const mkAccount = async (name, email, password, role) => {
  const r = await users.register(mkCtx("ip-reg-" + email), { name, email, password });
  if (role !== "student") await run(`update users set role = $2 where id = $1`, [r.user.id, role]);
  return { ...r.user, role, password };
};

const student = await mkAccount("Sec Student", "sec-student@example.com", "StudentPass123!", "student");
const editor = await mkAccount("Sec Editor", "sec-editor@example.com", "EditorPass123!", "editor");
const admin = await mkAccount("Sec Admin", "sec-admin@example.com", "AdminPass123!", "admin");

await check("staffLogin rejects student BEFORE minting session & logs auth.staff_login_denied", async () => {
  const before = (await q1(`select count(*)::int as n from sessions where user_id = $1`, [student.id])).n;
  await rejects(
    () => users.staffLogin(mkCtx("ip-deny"), { email: student.email, password: student.password }),
    "not_staff",
  );
  const after = (await q1(`select count(*)::int as n from sessions where user_id = $1`, [student.id])).n;
  eq(after, before);
  const aud = await q1(
    `select action from audit_logs where action = 'auth.staff_login_denied' and entity_id = $1 limit 1`,
    [student.id],
  );
  assert(Boolean(aud), "expected auth.staff_login_denied audit entry");
});

await check("session TTLs are strictly scoped by role (24h admin, 7d editor, 30d student)", async () => {
  const now = Date.now();
  const sAdmin = await users.staffLogin(mkCtx("ip-adm"), { email: admin.email, password: admin.password });
  const sEd = await users.staffLogin(mkCtx("ip-ed"), { email: editor.email, password: editor.password });
  const sStu = await users.login(mkCtx("ip-stu"), { email: student.email, password: student.password });

  const adminHrs = (sAdmin.expiresAt.getTime() - now) / 3_600_000;
  const edDays = (sEd.expiresAt.getTime() - now) / 86_400_000;
  const stuDays = (sStu.expiresAt.getTime() - now) / 86_400_000;

  assert(adminHrs > 23 && adminHrs < 25, `admin TTL expected ~24h, got ${adminHrs}`);
  assert(edDays > 6.9 && edDays < 7.1, `editor TTL expected ~7d, got ${edDays}`);
  assert(stuDays > 29.9 && stuDays < 30.1, `student TTL expected ~30d, got ${stuDays}`);
});

await check("admin sessions enforce 12h idle timeout and cap concurrent sessions at 5", async () => {
  await run(`delete from sessions where user_id = $1`, [admin.id]);
  const tokens = [];
  for (let i = 0; i < 7; i++) {
    const s = await sess.createSession(admin.id, { role: "admin", ipHash: `cap-${i}` });
    tokens.push(s.token);
  }
  const count = (await q1(`select count(*)::int as n from sessions where user_id = $1`, [admin.id])).n;
  assert(count === 5, `expected max 5 admin sessions, got ${count}`);

  // Simulate 13 hours of inactivity on the newest valid session.
  const active = tokens[tokens.length - 1];
  await run(`update sessions set last_seen_at = now() - interval '13 hours' where user_id = $1`, [admin.id]);
  const resolved = await sess.resolveSession(active);
  eq(resolved, null);
});

await check("staffLogin locks out after 5 failed attempts", async () => {
  const victim = await mkAccount("Sec Victim", "sec-victim@example.com", "StrongPass123!", "editor");
  for (let i = 0; i < 5; i++) {
    await rejects(
      () => users.staffLogin(mkCtx(`ip-brute-${i}`), { email: victim.email, password: "wrong-password" }),
      "invalid_credentials",
    );
  }
  await rejects(
    () => users.staffLogin(mkCtx("ip-brute-final"), { email: victim.email, password: victim.password }),
    "locked",
  );
  const aud = await q1(`select action from audit_logs where action = 'auth.staff_login_failed' limit 1`);
  assert(Boolean(aud), "expected auth.staff_login_failed audit entry");
});

await check("adminUpdateUser role change immediately revokes existing sessions", async () => {
  const target = await mkAccount("Sec Demote", "sec-demote@example.com", "DemotePass123!", "editor");
  const s = await users.staffLogin(mkCtx("ip-dem"), { email: target.email, password: target.password });
  assert(Boolean(await sess.resolveSession(s.token)), "session valid before role change");

  await users.adminUpdateUser(mkCtx("ip-adm-act"), admin, target.id, { role: "student" });
  eq(await sess.resolveSession(s.token), null);
});

finish();
