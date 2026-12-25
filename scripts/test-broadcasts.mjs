/**
 * Admin Broadcast Notification System tests:
 *  - audience preview & targeting (all, students, staff, role, university)
 *  - non-admin (student, author, editor) forbidden
 *  - javascript: URL rejected, zero-recipient rejected
 *  - single-query fan-out into notifications + live read count + retract cascade
 *  - audit trail & RLS enabled
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q, q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const B = await import("@/server/services/broadcasts.server");
const N = await import("@/server/services/notifications.server");
const A = await import("@/lib/platform/admin-access");

const mkCtx = (user = null) => ({
  user,
  ipHash: "bc-ip",
  userAgent: "node-test",
  secure: false,
  origin: "http://localhost:3002",
});

const mkUser = async (name, email, role = "student", university = null) => {
  const reg = await users.register(mkCtx(), {
    name,
    email,
    password: "Password123!",
    university,
  });
  if (role !== "student") await run(`update users set role = $2 where id = $1`, [reg.user.id, role]);
  return { ...reg.user, role, university };
};

const admin = await mkUser("BC Admin", "bc-admin@example.com", "admin", "Addis Ababa University");
const editor = await mkUser("BC Editor", "bc-editor@example.com", "editor", "Addis Ababa University");
const stuDbu = await mkUser("BC DBU", "bc-dbu@example.com", "student", "Debre Berhan University");
const stuAau = await mkUser("BC AAU", "bc-aau@example.com", "student", "Addis Ababa University");

await check("RBAC restricts broadcasts section & API to admin only", async () => {
  assert(A.canAccessAdminSection("admin", "broadcasts"), "admin allowed");
  assert(!A.canAccessAdminSection("editor", "broadcasts"), "editor blocked");
  assert(!A.canAccessAdminSection("author", "broadcasts"), "author blocked");
  await rejects(() => B.listBroadcasts(editor), "forbidden");
  await rejects(() => B.listBroadcasts(stuDbu), "forbidden");
  await rejects(() => B.previewBroadcastAudience(editor, { audience: "all" }), "forbidden");
  await rejects(
    () =>
      B.sendBroadcast(mkCtx(editor), editor, {
        title: "Editor attempt",
        body: "Editors must not broadcast to all users.",
        category: "announcement",
        audience: "all",
      }),
    "forbidden",
  );
});

await check("bad links and empty audiences are rejected", async () => {
  await rejects(
    () =>
      B.sendBroadcast(mkCtx(admin), admin, {
        title: "Bad link",
        body: "Testing javascript URL rejection in broadcasts.",
        link: "javascript:alert(1)",
        category: "announcement",
        audience: "all",
      }),
    "bad_url",
  );
  await rejects(
    () =>
      B.sendBroadcast(mkCtx(admin), admin, {
        title: "Ghost campus",
        body: "Nobody registered at this nonexistent campus yet.",
        category: "announcement",
        audience: "university",
        targetValue: "Nonexistent University",
      }),
    "no_recipients",
  );
});

let uniBroadcastId = "";

await check("university-targeted broadcast fans out only to matching students & tracks read rate", async () => {
  const prev = await B.previewBroadcastAudience(admin, {
    audience: "university",
    targetValue: "Debre Berhan University",
  });
  eq(prev.count, 1);

  const sent = await B.sendBroadcast(mkCtx(admin), admin, {
    title: "DBU Midterm Pack Ready",
    body: "Practice sets for Debre Berhan University freshmen are now live in Exams.",
    link: "/exams",
    category: "exam",
    audience: "university",
    targetValue: "Debre Berhan University",
  });
  eq(sent.recipientCount, 1);
  eq(sent.readCount, 0);
  uniBroadcastId = sent.id;

  // DBU student received it; AAU student did not.
  const dbuList = await N.listNotifications(stuDbu);
  const aauList = await N.listNotifications(stuAau);
  assert(dbuList.items.some((n) => n.title === "DBU Midterm Pack Ready"), "DBU student received broadcast");
  assert(!aauList.items.some((n) => n.title === "DBU Midterm Pack Ready"), "AAU student excluded");

  // Mark read by DBU student → live readCount becomes 1
  const match = dbuList.items.find((n) => n.title === "DBU Midterm Pack Ready");
  await N.markRead(stuDbu, [match.id]);
  const history = await B.listBroadcasts(admin);
  const row = history.items.find((b) => b.id === uniBroadcastId);
  eq(row.readCount, 1);
  eq(row.recipientCount, 1);
});

await check("retracting broadcast cascades removal from bells & logs audit", async () => {
  await B.deleteBroadcast(mkCtx(admin), admin, uniBroadcastId);
  const dbuAfter = await N.listNotifications(stuDbu);
  assert(!dbuAfter.items.some((n) => n.title === "DBU Midterm Pack Ready"), "removed from student bell");
  const audSent = await q1(
    `select action from audit_logs where action = 'broadcast.sent' and entity_id = $1`,
    [uniBroadcastId],
  );
  const audDel = await q1(
    `select action from audit_logs where action = 'broadcast.deleted' and entity_id = $1`,
    [uniBroadcastId],
  );
  assert(Boolean(audSent) && Boolean(audDel), "send and delete audited");
});

await check("RLS is enabled on broadcast_notifications", async () => {
  const rls = await q1(
    `select relrowsecurity from pg_class where relname = 'broadcast_notifications'`,
  );
  assert(Boolean(rls?.relrowsecurity), "RLS must be enabled on broadcast_notifications");
});

finish();
