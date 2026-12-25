/**
 * Role-based admin access (RBAC) & user role-request workflow tests.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q, q1 } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const R = await import("@/server/services/role-requests.server");
const D = await import("@/server/services/dashboard.server");
const A = await import("@/lib/platform/admin-access");

const mkCtx = (user = null) => ({
  user,
  ipHash: "test-ip",
  userAgent: "node-test",
  secure: false,
  origin: "http://localhost:3002",
});

const mkUser = async (name, email, role = "student") => {
  const reg = await users.register(mkCtx(), { name, email, password: "password123!" });
  if (role !== "student") {
    await q(`update users set role = $2 where id = $1`, [reg.user.id, role]);
  }
  return { ...reg.user, role };
};

const student = await mkUser("Student Role", "rr-student@example.com", "student");
const author = await mkUser("Author Role", "rr-author@example.com", "author");
const editor = await mkUser("Editor Role", "rr-editor@example.com", "editor");
const admin = await mkUser("Admin Role", "rr-admin@example.com", "admin");
const superadmin = await mkUser("Super Role", "rr-super@example.com", "superadmin");

await check("RBAC matrix strictly scopes /admin sections per role", () => {
  assert(!A.isConsoleRole("student") && !A.isConsoleRole("contributor"), "student/contributor blocked");
  assert(A.isConsoleRole("author") && A.isConsoleRole("editor") && A.isConsoleRole("admin"), "staff allowed");

  assert(A.canAccessAdminSection("author", "overview"), "author sees overview");
  assert(A.canAccessAdminSection("author", "blog"), "author sees blog");
  assert(!A.canAccessAdminSection("author", "ads"), "author cannot open ads");
  assert(!A.canAccessAdminSection("author", "roles"), "author cannot open roles");
  assert(!A.canAccessAdminSection("author", "students"), "author cannot open students");

  assert(A.canAccessAdminSection("editor", "ads"), "editor sees ads");
  assert(A.canAccessAdminSection("editor", "inquiries"), "editor sees inquiries");
  assert(A.canAccessAdminSection("editor", "pastExams"), "editor sees pastExams");
  assert(!A.canAccessAdminSection("editor", "roles"), "editor cannot manage roles");
  assert(!A.canAccessAdminSection("editor", "students"), "editor cannot manage users");
  assert(!A.canAccessAdminSection("editor", "settings"), "editor cannot edit settings");
  assert(!A.canAccessAdminSection("editor", "withdrawals"), "editor cannot approve payouts");

  assert(A.canAccessAdminSection("admin", "roles"), "admin sees roles");
  assert(A.canAccessAdminSection("admin", "settings"), "admin sees settings");
  assert(A.canAccessAdminSection("admin", "withdrawals"), "admin sees withdrawals");
});

let reqId = "";
let adminReqId = "";

await check("student can submit a role request and duplicate pending is blocked", async () => {
  const created = await R.submitRoleRequest(mkCtx(student), student, {
    requestedRole: "editor",
    organization: "Debre Berhan University",
    experience: "https://t.me/example_channel",
    reason: "I lead the DBU Freshman tutoring club and want to review past exams and guides.",
  });
  assert(created.refCode.startsWith("REQ-"), `expected REQ- prefix, got ${created.refCode}`);
  eq(created.status, "pending");
  eq(created.currentRole, "student");
  eq(created.requestedRole, "editor");
  reqId = created.id;

  await rejects(
    () =>
      R.submitRoleRequest(mkCtx(student), student, {
        requestedRole: "author",
        reason: "Trying to submit a second simultaneous pending request while one is open.",
      }),
    "duplicate_pending",
  );
});

await check("users cannot request equal/lower roles or javascript: links", async () => {
  await rejects(
    () =>
      R.submitRoleRequest(mkCtx(editor), editor, {
        requestedRole: "author",
        reason: "Requesting a lower role that I already exceed must be rejected cleanly.",
      }),
    "already_has_role",
  );
  await rejects(
    () =>
      R.submitRoleRequest(mkCtx(admin), admin, {
        requestedRole: "admin",
        reason: "Already admin user requesting admin must be blocked cleanly.",
      }),
    "already_highest",
  );
  await rejects(
    () =>
      R.submitRoleRequest(mkCtx(author), author, {
        requestedRole: "editor",
        experience: "javascript:alert(1)",
        reason: "Trying a bad javascript link in the experience field must be rejected.",
      }),
    "bad_url",
  );
});

await check("student, author, and editor are ALL forbidden from admin role management", async () => {
  for (const u of [student, author, editor]) {
    await rejects(() => R.listRoleRequests(u), "forbidden");
    await rejects(
      () => R.reviewRoleRequest(mkCtx(u), u, { id: reqId, decision: "approved" }),
      "forbidden",
    );
  }
  const editorBadges = await D.getCmsBadges(editor);
  eq(editorBadges.pendingRoleRequests, 0);
});

await check("admin sees pending badge, approves editor request, and upgrades user role", async () => {
  const adminBadges = await D.getCmsBadges(admin);
  assert((adminBadges.pendingRoleRequests ?? 0) >= 1, "admin sees pendingRoleRequests badge");

  const approved = await R.reviewRoleRequest(mkCtx(admin), admin, {
    id: reqId,
    decision: "approved",
    reviewNote: "Welcome to the editorial team!",
  });
  eq(approved.status, "approved");

  const upgradedRow = await q1(`select role from users where id = $1`, [student.id]);
  eq(upgradedRow.role, "editor");

  const auditRow = await q1(
    `select * from audit_logs where action = 'role_request.approved' and entity_id = $1`,
    [reqId],
  );
  assert(Boolean(auditRow), "audit recorded for approval");

  // Re-reviewing an already approved request is rejected.
  await rejects(
    () => R.reviewRoleRequest(mkCtx(admin), admin, { id: reqId, decision: "rejected" }),
    "already_reviewed",
  );
});

await check("superadmin declines an admin request without changing the user's role (admin blocked)", async () => {
  const created = await R.submitRoleRequest(mkCtx(author), author, {
    requestedRole: "admin",
    reason: "Requesting administrator access to help manage the entire Study2Earn platform.",
  });
  adminReqId = created.id;

  // Regular admin is forbidden from approving or declining admin role requests.
  await rejects(
    () => R.reviewRoleRequest(mkCtx(admin), admin, { id: adminReqId, decision: "rejected" }),
    "forbidden",
  );

  const declined = await R.reviewRoleRequest(mkCtx(superadmin), superadmin, {
    id: adminReqId,
    decision: "rejected",
    reviewNote: "Start with Editor access first before full admin.",
  });
  eq(declined.status, "rejected");

  const row = await q1(`select role from users where id = $1`, [author.id]);
  eq(row.role, "author");

  const mine = await R.getMyRoleRequests(author);
  eq(mine[0].reviewNote, "Start with Editor access first before full admin.");
});

await check("owner can cancel own pending request and another user cannot", async () => {
  const created = await R.submitRoleRequest(mkCtx(author), author, {
    requestedRole: "editor",
    reason: "Submitting an editor request that I will cancel right after testing.",
  });
  await rejects(() => R.cancelMyRoleRequest(mkCtx(editor), editor, created.id), "not_found");
  await R.cancelMyRoleRequest(mkCtx(author), author, created.id);
  const row = await q1(`select status from role_requests where id = $1`, [created.id]);
  eq(row.status, "cancelled");
});

await check("RLS is enabled on role_requests", async () => {
  const rls = await q1(`select relrowsecurity from pg_class where relname = 'role_requests'`);
  assert(Boolean(rls?.relrowsecurity), "RLS must be enabled on role_requests");
});

finish();
