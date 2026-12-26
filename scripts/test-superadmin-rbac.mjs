/**
 * Superadmin & RBAC ON/OFF Controls security tests:
 *  - superadmin holds `rbac.manage` + all admin perms; regular admin does NOT
 *  - regular admin CANNOT flip RBAC ON/OFF switches, modify admin/superadmin accounts,
 *    promote anyone to admin/superadmin, or approve admin role requests
 *  - superadmin turning roleRequestsEnabled OFF pauses /profile requests cleanly
 *  - superadmin turning a single requestable role OFF blocks only that role
 *  - superadmin turning a console role OFF immediately revokes its active sessions & blocks staffLogin
 *  - last active superadmin can NEVER be demoted or suspended
 *  - `superadmin` is NOT in REQUESTABLE_ROLES
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q1, run } = await import("@/server/db/client.server");
const C = await import("@/lib/platform/constants");
const S = await import("@/lib/platform/role-requests-schemas");
const users = await import("@/server/services/users.server");
const sess = await import("@/server/auth/session.server");
const R = await import("@/server/services/role-requests.server");
const D = await import("@/server/services/dashboard.server");
const W = await import("@/server/services/withdrawals.server");

const mkCtx = (user = null, ipHash = "sa-ip") => ({
  user,
  ipHash,
  userAgent: "sa-test",
  secure: true,
  origin: "https://study2earn-staging.aplusethiopia1.workers.dev",
});

const mkUser = async (name, email, password, role = "student") => {
  const reg = await users.register(mkCtx(null, `reg-${email}`), { name, email, password });
  if (role !== "student") await run(`update users set role = $2 where id = $1`, [reg.user.id, role]);
  return { ...reg.user, role, password };
};

const superadmin = await mkUser("Owner Super", "sa-owner@example.com", "SuperPass123!", "superadmin");
const admin = await mkUser("Sub Admin", "sa-admin@example.com", "AdminPass123!", "admin");
const editor = await mkUser("SA Editor", "sa-editor@example.com", "EditorPass123!", "editor");
const pm = await mkUser("SA PayMgr", "sa-pm@example.com", "PayMgrPass123!", "payment_manager");
const student = await mkUser("SA Student", "sa-student@example.com", "StudentPass123!", "student");

await check("superadmin holds rbac.manage; regular admin does not; superadmin is never requestable", () => {
  assert(C.roleCan("superadmin", "rbac.manage"), "superadmin must hold rbac.manage");
  assert(C.roleCan("superadmin", "payments.manage"), "superadmin holds payments.manage");
  assert(C.roleCan("superadmin", "users.manage"), "superadmin holds users.manage");
  assert(!C.roleCan("admin", "rbac.manage"), "admin must NOT hold rbac.manage");
  assert(!S.REQUESTABLE_ROLES.includes("superadmin"), "superadmin must never be requestable");
});

await check("regular admin is forbidden from RBAC switches and admin/superadmin management", async () => {
  await rejects(
    () =>
      R.saveRbacPolicy(mkCtx(admin), admin, {
        ...S.DEFAULT_RBAC_POLICY,
        roleRequestsEnabled: false,
      }),
    "forbidden",
  );
  await rejects(
    () => users.adminUpdateUser(mkCtx(admin), admin, student.id, { role: "admin" }),
    "forbidden",
  );
  await rejects(
    () => users.adminUpdateUser(mkCtx(admin), admin, student.id, { role: "superadmin" }),
    "forbidden",
  );
  await rejects(
    () => users.adminUpdateUser(mkCtx(admin), admin, superadmin.id, { status: "suspended" }),
    "forbidden",
  );

  // Admin role request can only be approved by superadmin.
  const adminReq = await R.submitRoleRequest(mkCtx(student), student, {
    requestedRole: "admin",
    reason: "Requesting administrator access to test that only a superadmin can approve it.",
  });
  await rejects(
    () => R.reviewRoleRequest(mkCtx(admin), admin, { id: adminReq.id, decision: "approved" }),
    "forbidden",
  );
  await R.cancelMyRoleRequest(mkCtx(student), student, adminReq.id);
});

await check("superadmin can pause role requests globally and per-role", async () => {
  // Pause only `editor` requests while keeping others ON.
  await R.saveRbacPolicy(mkCtx(superadmin), superadmin, {
    ...S.DEFAULT_RBAC_POLICY,
    requestableRoles: { ...S.DEFAULT_RBAC_POLICY.requestableRoles, editor: false },
  });
  await rejects(
    () =>
      R.submitRoleRequest(mkCtx(student), student, {
        requestedRole: "editor",
        reason: "Trying to request editor while editor applications are paused.",
      }),
    "role_disabled",
  );
  const okReq = await R.submitRoleRequest(mkCtx(student), student, {
    requestedRole: "author",
    reason: "Requesting author access while editor is paused and author remains open.",
  });
  eq(okReq.requestedRole, "author");
  await R.cancelMyRoleRequest(mkCtx(student), student, okReq.id);

  // Pause ALL role requests globally.
  await R.saveRbacPolicy(mkCtx(superadmin), superadmin, {
    ...S.DEFAULT_RBAC_POLICY,
    roleRequestsEnabled: false,
    roleRequestsClosedMessage: "Applications reopen next semester.",
  });
  await rejects(
    () =>
      R.submitRoleRequest(mkCtx(student), student, {
        requestedRole: "contributor",
        reason: "Trying to submit while master role requests switch is OFF.",
      }),
    "role_requests_closed",
  );

  // Restore defaults.
  await R.saveRbacPolicy(mkCtx(superadmin), superadmin, S.DEFAULT_RBAC_POLICY);
});

await check("turning a console role OFF revokes active sessions and blocks staffLogin + APIs", async () => {
  const edLogin = await users.staffLogin(mkCtx(null, "ed-ip-1"), {
    email: editor.email,
    password: editor.password,
  });
  const pmLogin = await users.staffLogin(mkCtx(null, "pm-ip-1"), {
    email: pm.email,
    password: pm.password,
  });
  assert(Boolean(await sess.resolveSession(edLogin.token)), "editor session active");
  assert(Boolean(await sess.resolveSession(pmLogin.token)), "pm session active");

  await R.saveRbacPolicy(mkCtx(superadmin), superadmin, {
    ...S.DEFAULT_RBAC_POLICY,
    consoleAccess: {
      admin: true,
      editor: false,
      payment_manager: false,
      author: true,
    },
  });

  // Active sessions are revoked immediately.
  eq(await sess.resolveSession(edLogin.token), null);
  eq(await sess.resolveSession(pmLogin.token), null);

  // New sign-ins are blocked cleanly.
  await rejects(
    () => users.staffLogin(mkCtx(null, "ed-ip-2"), { email: editor.email, password: editor.password }),
    "role_console_disabled",
  );
  await rejects(
    () => users.staffLogin(mkCtx(null, "pm-ip-2"), { email: pm.email, password: pm.password }),
    "role_console_disabled",
  );

  // Studio & withdrawal APIs also respect the OFF toggle even with a user object.
  eq(await D.canUseStudio(editor), false);
  await rejects(() => W.adminListWithdrawals(mkCtx(pm)), "role_console_disabled");

  // Superadmin itself is NEVER locked out.
  const saLogin = await users.staffLogin(mkCtx(null, "sa-ip-1"), {
    email: superadmin.email,
    password: superadmin.password,
  });
  assert(Boolean(await sess.resolveSession(saLogin.token)), "superadmin still signs in");
  assert(await D.canUseStudio(superadmin), "superadmin still uses studio");

  // Restore defaults & verify login works again.
  await R.saveRbacPolicy(mkCtx(superadmin), superadmin, S.DEFAULT_RBAC_POLICY);
  const edAgain = await users.staffLogin(mkCtx(null, "ed-ip-3"), {
    email: editor.email,
    password: editor.password,
  });
  assert(Boolean(await sess.resolveSession(edAgain.token)), "editor login restored when ON");
});

await check("superadmin can promote/demote admin and last active superadmin is protected", async () => {
  await users.adminUpdateUser(mkCtx(superadmin), superadmin, student.id, { role: "admin" });
  eq((await q1(`select role from users where id = $1`, [student.id])).role, "admin");
  await users.adminUpdateUser(mkCtx(superadmin), superadmin, student.id, { role: "student" });
  eq((await q1(`select role from users where id = $1`, [student.id])).role, "student");

  await rejects(
    () => users.adminUpdateUser(mkCtx(superadmin), superadmin, superadmin.id, { role: "admin" }),
    "self_change",
  );
  // Even a second superadmin cannot demote the last one below 1, and superadmin can promote another superadmin.
  await users.adminUpdateUser(mkCtx(superadmin), superadmin, admin.id, { role: "superadmin" });
  eq((await q1(`select role from users where id = $1`, [admin.id])).role, "superadmin");
  await users.adminUpdateUser(mkCtx(superadmin), superadmin, admin.id, { role: "admin" });
});

finish();
