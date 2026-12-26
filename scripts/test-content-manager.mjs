/** Academics & Content Manager: opens the academic sections only, enforced on the server too. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q1, run } = await import("@/server/db/client.server");
const A = await import("@/lib/platform/admin-access");
const users = await import("@/server/services/users.server");
const sess = await import("@/server/auth/session.server");
const P = await import("@/server/services/published.server");
const R = await import("@/server/services/role-requests.server");
const S = await import("@/server/services/submission-controls.server");
const W = await import("@/server/services/withdrawals.server");
const Prompts = await import("@/server/services/ai-prompts.server");
const Site = await import("@/server/services/site-content.server");

const mkCtx = (user = null, ipHash = "cm-ip") => ({
  user,
  ipHash,
  userAgent: "cm-test",
  secure: true,
  origin: "http://localhost:3002",
});
const mkUser = async (name, email, role = "student") => {
  const reg = await users.register(mkCtx(null, `reg-${email}`), {
    name,
    email,
    password: "TestPass123!x",
  });
  if (role !== "student") await run(`update users set role = $2 where id = $1`, [reg.user.id, role]);
  return { ...reg.user, role };
};

const admin = await mkUser("CM Admin", "cm-admin@example.com", "admin");
const cm = await mkUser("CM Manager", "cm-mgr@example.com", "content_manager");

await check("section scope is the Academics & Content group only", () => {
  eq(
    JSON.stringify(A.allowedAdminSections("content_manager").sort()),
    JSON.stringify([...A.ACADEMIC_SECTIONS].sort()),
  );
  eq(A.firstAllowedAdminSection("content_manager"), "content");
  for (const s of ["overview", "students", "withdrawals", "rewards", "integrations", "roles", "settings"])
    assert(!A.canAccessAdminSection("content_manager", s), `cannot open ${s}`);
  for (const s of A.ACADEMIC_SECTIONS)
    assert(A.canAccessAdminSection("admin", s), `admin still opens ${s}`);
  assert(!A.canAccessAdminSection("editor", "aiStudy"), "editor still has no AI Study");
});

await check("session is as short-lived as an administrator's", () => {
  eq(sess.sessionTtlMsForRole("content_manager"), sess.sessionTtlMsForRole("admin"));
});

await check("publishes academic sections and nothing else", async () => {
  const rev = await P.publish(mkCtx(cm), [
    { id: "categories", baseRevision: 0, value: "[]" },
    { id: "admin.content", baseRevision: 0, value: "[]" },
  ]);
  eq(rev.categories, 1);
  for (const id of ["admin.settings", "rewards-control", "admin.rewards", "ads"])
    await rejects(() => P.publish(mkCtx(cm), [{ id, baseRevision: 0, value: "{}" }]), "forbidden");
});

await check("AI prompts, site content and submission switches are allowed on the server", async () => {
  await Prompts.listPrompts(mkCtx(cm));
  const cur = await Site.getSiteContent();
  await Site.saveSiteContent(mkCtx(cm), cur.content, cur.revision);
  await S.getSubmissionControls(cm);
  await S.saveExamControls(mkCtx(cm), cm, { enabled: true });
});

await check("homepage hero settings are readable, so Site Content can edit them", async () => {
  const Seo = await import("@/server/services/seo-admin.server");
  const got = await Seo.getSettingsForStudio(cm);
  assert(got["home.hero"], "hero card settings");
});

await check("money and broadcasts stay closed", async () => {
  await rejects(() => W.adminListWithdrawals(mkCtx(cm)), "forbidden");
});

await check("can be requested, approved by an admin, and counted", async () => {
  const applicant = await mkUser("CM Applicant", "cm-app@example.com");
  const req = await R.submitRoleRequest(mkCtx(applicant), applicant, {
    requestedRole: "content_manager",
    reason: "I coordinate course material and exams for my department.",
  });
  await rejects(() => R.reviewRoleRequest(mkCtx(cm), cm, { id: req.id, decision: "approved" }), "forbidden");
  await R.reviewRoleRequest(mkCtx(admin), admin, { id: req.id, decision: "approved" });
  const row = await q1(`select role from users where id = $1`, [applicant.id]);
  eq(row.role, "content_manager");
  assert((await R.getRoleCounts(admin)).contentManagers >= 2, "counted");
});

finish();
