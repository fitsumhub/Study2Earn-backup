/** Permissions Matrix: who may edit which cell, and that the server obeys the result. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { run } = await import("@/server/db/client.server");
const C = await import("@/lib/platform/constants");
const A = await import("@/lib/platform/admin-access");
const users = await import("@/server/services/users.server");
const M = await import("@/server/services/role-permissions.server");
const P = await import("@/server/services/published.server");
const ctxMod = await import("@/server/auth/ctx.server");

const mkCtx = (user = null, ipHash = "mx-ip") => ({
  user,
  ipHash,
  userAgent: "mx-test",
  secure: true,
  origin: "http://localhost:3002",
});
const mkUser = async (name, email, role) => {
  const reg = await users.register(mkCtx(null, `reg-${email}`), {
    name,
    email,
    password: "TestPass123!x",
  });
  await run(`update users set role = $2 where id = $1`, [reg.user.id, role]);
  return { ...reg.user, role };
};
const sup = await mkUser("MX Super", "mx-super@example.com", "superadmin");
const admin = await mkUser("MX Admin", "mx-admin@example.com", "admin");
const editor = await mkUser("MX Editor", "mx-editor@example.com", "editor");
const set = (actor, role, permission, allowed) =>
  M.savePermissionMatrix(mkCtx(actor), actor, { changes: [{ role, permission, allowed }] });

await check("an administrator grants and removes, and the server obeys at once", async () => {
  await rejects(() => Promise.resolve(ctxMod.requirePerm(mkCtx(editor), "academics.manage")), "forbidden");
  await set(admin, "editor", "academics.manage", true);
  ctxMod.requirePerm(mkCtx(editor), "academics.manage");
  assert(A.canAccessAdminSection("editor", "aiStudy"), "menu follows");
  await P.publish(mkCtx(editor), [{ id: "categories", baseRevision: 0, value: "[]" }]);
  await rejects(
    () => P.publish(mkCtx(editor), [{ id: "admin.settings", baseRevision: 0, value: "{}" }]),
    "forbidden",
  );
  await set(admin, "editor", "exam.manage", false);
  assert(!C.roleCan("editor", "exam.manage"), "removed");
});

await check("only the differences are stored, and survive a fresh read", async () => {
  const { overrides } = await (await import("@/server/services/settings.server")).getSetting("rbac.permissions");
  eq(Object.keys(overrides).join(), "editor");
  eq(overrides.editor["academics.manage"], true);
  eq(overrides.editor["exam.manage"], false);
  C.setPermissionOverrides({});
  await M.loadPermissionOverrides();
  assert(C.roleCan("editor", "academics.manage"), "reloaded");
});

await check("locked cells are refused", async () => {
  await rejects(() => set(admin, "admin", "audit.view", false), "forbidden");
  await rejects(() => set(admin, "editor", "rbac.manage", true), "forbidden");
  await rejects(() => set(admin, "superadmin", "audit.view", false), "forbidden");
  await rejects(() => set(sup, "admin", "rbac.manage", true), "forbidden");
  await rejects(() => set(sup, "superadmin", "audit.view", false), "forbidden");
  await rejects(() => set(editor, "author", "exam.manage", true), "forbidden");
});

await check("an administrator can't hand out what they don't hold", async () => {
  await set(sup, "admin", "theme.manage", false);
  await rejects(() => set(admin, "editor", "theme.manage", true), "forbidden");
  await set(sup, "admin", "theme.manage", true);
});

await check("one refused cell refuses the whole save", async () => {
  await rejects(
    () =>
      M.savePermissionMatrix(mkCtx(admin), admin, {
        changes: [
          { role: "author", permission: "analytics.view", allowed: true },
          { role: "admin", permission: "audit.view", allowed: false },
        ],
      }),
    "forbidden",
  );
  assert(!C.roleCan("author", "analytics.view"), "nothing applied");
});

await check("reset returns editable cells to default and leaves the Administrator column", async () => {
  await set(sup, "admin", "audit.view", false);
  await M.savePermissionMatrix(mkCtx(admin), admin, { reset: true });
  assert(!C.roleCan("editor", "academics.manage") && C.roleCan("editor", "exam.manage"), "editor default");
  assert(!C.roleCan("admin", "audit.view"), "admin column untouched");
  await M.savePermissionMatrix(mkCtx(sup), sup, { reset: true });
  assert(C.roleCan("admin", "audit.view"), "superadmin reset restores it");
});

finish();
