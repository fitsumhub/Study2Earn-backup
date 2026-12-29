/**
 * Payment Manager RBAC security & workflow tests:
 *  - payment_manager sees ONLY the withdrawals section in /admin
 *  - payment_manager CAN list/approve/mark-paid/reject student withdrawals (cannot self-approve)
 *  - payment_manager CAN publish payment settings (`admin.settings` payment keys & `rewards-control` rate/limit keys)
 *  - payment_manager is BLOCKED (403) from non-payment slices, non-payment setting fields, unknown bank IDs,
 *    and all non-payment admin services (users, roles, broadcasts, inquiries, XP adjust, referral toggle)
 *  - editor, author, and student are ALL blocked (403) from withdrawals admin actions
 *  - payment_manager gets 24h session TTL + 12h idle timeout + max 5 concurrent sessions
 *  - student can request `payment_manager` role and only admin can approve it
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q1, run } = await import("@/server/db/client.server");
const A = await import("@/lib/platform/admin-access");
const users = await import("@/server/services/users.server");
const sess = await import("@/server/auth/session.server");
const W = await import("@/server/services/withdrawals.server");
const P = await import("@/server/services/published.server");
const R = await import("@/server/services/role-requests.server");
const B = await import("@/server/services/broadcasts.server");
const I = await import("@/server/services/inquiries.server");
const Wallet = await import("@/server/services/wallet.server");
const D = await import("@/server/services/dashboard.server");

const mkCtx = (user = null, ipHash = "pm-ip") => ({
  user,
  ipHash,
  userAgent: "pm-test",
  secure: true,
  origin: "https://study2earn-staging.aplusethiopia1.workers.dev",
});

const mkUser = async (name, email, password, role = "student") => {
  const reg = await users.register(mkCtx(null, `reg-${email}`), { name, email, password });
  if (role !== "student")
    await run(`update users set role = $2 where id = $1`, [reg.user.id, role]);
  return { ...reg.user, role, password };
};

const student = await mkUser("PM Student", "pm-student@example.com", "StudentPass123!", "student");
const author = await mkUser("PM Author", "pm-author@example.com", "AuthorPass123!", "author");
const editor = await mkUser("PM Editor", "pm-editor@example.com", "EditorPass123!", "editor");
const pm = await mkUser("PM Manager", "pm-mgr@example.com", "PayMgrPass123!", "payment_manager");
const admin = await mkUser("PM Admin", "pm-admin@example.com", "AdminPass123!", "admin");

// Seed XP for student and payment_manager so withdrawals can be tested.
// Earned XP, not an admin grant: only earned XP can be withdrawn.
const { credit } = await import("@/server/services/ledger.server");
const { tx } = await import("@/server/db/client.server");
await tx(async (db) => {
  await credit(db, student.id, 2500, "exam_pass", "pm-seed:ch-1", "Seed");
  await credit(db, pm.id, 2500, "exam_pass", "pm-seed:ch-1", "Seed");
});

await check("payment_manager section scope is strictly withdrawals only", () => {
  assert(A.isConsoleRole("payment_manager"), "payment_manager can enter /admin");
  eq(JSON.stringify(A.allowedAdminSections("payment_manager")), JSON.stringify(["withdrawals"]));
  eq(A.firstAllowedAdminSection("payment_manager"), "withdrawals");
  assert(!A.canAccessAdminSection("payment_manager", "overview"), "cannot see overview");
  assert(!A.canAccessAdminSection("payment_manager", "students"), "cannot see students");
  assert(!A.canAccessAdminSection("payment_manager", "roles"), "cannot see roles");
  assert(!A.canAccessAdminSection("payment_manager", "broadcasts"), "cannot see broadcasts");
  assert(!A.canAccessAdminSection("payment_manager", "settings"), "cannot see general settings");
  assert(!A.canAccessAdminSection("payment_manager", "rewards"), "cannot see rewards catalog");
  assert(!A.canAccessAdminSection("payment_manager", "ads"), "cannot see ads");
  assert(!A.canAccessAdminSection("payment_manager", "inquiries"), "cannot see inquiries");
  assert(A.canAccessAdminSection("admin", "withdrawals"), "admin still sees withdrawals");
  assert(!A.canAccessAdminSection("editor", "withdrawals"), "editor blocked from withdrawals");
  assert(!A.canAccessAdminSection("author", "withdrawals"), "author blocked from withdrawals");
});

await check(
  "payment_manager session security matches admin (24h TTL, 12h idle, max 5)",
  async () => {
    const now = Date.now();
    const s = await users.staffLogin(mkCtx(null, "pm-login-ip"), {
      email: pm.email,
      password: pm.password,
    });
    const ttlHours = (s.expiresAt.getTime() - now) / 3_600_000;
    assert(ttlHours > 23 && ttlHours < 25, `expected ~24h TTL, got ${ttlHours}`);

    await run(`delete from sessions where user_id = $1`, [pm.id]);
    let newest = "";
    for (let i = 0; i < 7; i++) {
      newest = (await sess.createSession(pm.id, { role: "payment_manager", ipHash: `pm-cap-${i}` }))
        .token;
    }
    const count = (await q1(`select count(*)::int as n from sessions where user_id = $1`, [pm.id]))
      .n;
    eq(count, 5);

    await run(`update sessions set last_seen_at = now() - interval '13 hours' where user_id = $1`, [
      pm.id,
    ]);
    eq(await sess.resolveSession(newest), null);
  },
);

let stuWd1 = "";
let stuWd2 = "";
let pmOwnWd = "";

await check(
  "payment_manager processes withdrawals and cannot self-approve own payout",
  async () => {
    const w1 = await W.createWithdrawal(mkCtx(student), {
      method: "bank",
      bankId: "cbe",
      accountNumber: "1000123456789",
      accountName: "PM Student",
      amountEtb: 100,
      idempotencyKey: "pm-test-wd-001",
    });
    const w2 = await W.createWithdrawal(mkCtx(student), {
      method: "bank",
      bankId: "telebirr",
      accountNumber: "0911223344",
      accountName: "PM Student",
      amountEtb: 80,
      idempotencyKey: "pm-test-wd-002",
    });
    const wOwn = await W.createWithdrawal(mkCtx(pm), {
      method: "bank",
      bankId: "cbe",
      accountNumber: "1000999888777",
      accountName: "PM Manager",
      amountEtb: 50,
      idempotencyKey: "pm-test-wd-own",
    });
    stuWd1 = w1.id;
    stuWd2 = w2.id;
    pmOwnWd = wOwn.id;

    // Non-payment roles MUST be rejected.
    for (const u of [student, author, editor]) {
      await rejects(() => W.adminListWithdrawals(mkCtx(u)), "forbidden");
      await rejects(
        () => W.adminSetWithdrawalStatus(mkCtx(u), { ids: [stuWd1], status: "approved" }),
        "forbidden",
      );
    }

    const listed = await W.adminListWithdrawals(mkCtx(pm));
    assert(listed.length >= 3, "payment_manager can list withdrawals");

    const approved = await W.adminSetWithdrawalStatus(mkCtx(pm), {
      ids: [stuWd1],
      status: "approved",
    });
    eq(approved.updated[0], stuWd1);

    const paid = await W.adminSetWithdrawalStatus(mkCtx(pm), {
      ids: [stuWd1],
      status: "paid",
      transactionReference: "FT-TEST-991",
    });
    eq(paid.updated[0], stuWd1);

    const rejected = await W.adminSetWithdrawalStatus(mkCtx(pm), {
      ids: [stuWd2],
      status: "rejected",
      note: "Account mismatch",
    });
    eq(rejected.updated[0], stuWd2);

    // Self-approval MUST be skipped.
    const selfTry = await W.adminSetWithdrawalStatus(mkCtx(pm), {
      ids: [pmOwnWd],
      status: "approved",
    });
    eq(selfTry.updated.length, 0);
    eq(selfTry.skipped[0], pmOwnWd);
  },
);

await check("payment_manager is strictly scoped in publish() to payment fields only", async () => {
  // Admin seeds full slices first with non-payment keys.
  await P.publish(mkCtx(admin), [
    {
      id: "admin.settings",
      baseRevision: 0,
      value: JSON.stringify({
        emailAlerts: true,
        autoApprove: false,
        withdrawalsEnabled: true,
        usdtWithdrawalsEnabled: true,
        enabledBanks: ["cbe", "telebirr"],
      }),
    },
    {
      id: "rewards-control",
      baseRevision: 0,
      value: JSON.stringify({
        hubEnabled: true,
        xpPerEtb: 10,
        etbPerUsdt: 135,
        minWithdrawalEtb: 50,
        maxWithdrawalEtb: 5000,
        minWithdrawalUsdt: 3,
        maxWithdrawalUsdt: 40,
      }),
    },
  ]);

  // Allowed payment-only updates succeed and preserve non-payment fields.
  const rev1 = await P.publish(mkCtx(pm), [
    {
      id: "admin.settings",
      baseRevision: 1,
      value: JSON.stringify({
        emailAlerts: true,
        autoApprove: false,
        withdrawalsEnabled: true,
        usdtWithdrawalsEnabled: false,
        enabledBanks: ["cbe"],
      }),
    },
    {
      id: "rewards-control",
      baseRevision: 1,
      value: JSON.stringify({
        hubEnabled: true,
        xpPerEtb: 12,
        etbPerUsdt: 140,
        minWithdrawalEtb: 100,
        maxWithdrawalEtb: 8000,
        minWithdrawalUsdt: 5,
        maxWithdrawalUsdt: 50,
      }),
    },
  ]);
  eq(rev1["admin.settings"], 2);
  eq(rev1["rewards-control"], 2);

  // Changing an existing non-payment field is rejected (403).
  await rejects(
    () =>
      P.publish(mkCtx(pm), [
        {
          id: "admin.settings",
          baseRevision: 2,
          value: JSON.stringify({
            emailAlerts: true,
            autoApprove: true,
            withdrawalsEnabled: true,
          }),
        },
      ]),
    "forbidden",
  );
  await rejects(
    () =>
      P.publish(mkCtx(pm), [
        {
          id: "rewards-control",
          baseRevision: 2,
          value: JSON.stringify({
            hubEnabled: false,
            xpPerEtb: 12,
          }),
        },
      ]),
    "forbidden",
  );

  // Non-payment slices are rejected (403).
  await rejects(
    () => P.publish(mkCtx(pm), [{ id: "ads", baseRevision: 0, value: "[]" }]),
    "forbidden",
  );
  await rejects(
    () => P.publish(mkCtx(pm), [{ id: "integrity-rules", baseRevision: 0, value: "{}" }]),
    "forbidden",
  );

  // Unknown bank id is rejected (400).
  await rejects(
    () =>
      P.publish(mkCtx(pm), [
        {
          id: "admin.settings",
          baseRevision: 2,
          value: JSON.stringify({ enabledBanks: ["cbe", "fake-bank"] }),
        },
      ]),
    "bad_setting",
  );
});

await check("payment_manager is forbidden from all non-payment admin modules", async () => {
  await rejects(() => R.listRoleRequests(pm), "forbidden");
  await rejects(() => B.listBroadcasts(pm), "forbidden");
  await rejects(
    () =>
      B.sendBroadcast(mkCtx(pm), pm, {
        title: "Unauthorized",
        body: "Payment managers must never send broadcasts.",
        category: "announcement",
        audience: "all",
      }),
    "forbidden",
  );
  await rejects(() => I.listInquiries(pm), "forbidden");
  await rejects(
    () =>
      Wallet.adminAdjustXp(mkCtx(pm), {
        userId: student.id,
        delta: 100,
        reason: "Nope",
        key: "pm-hack-xp-01",
      }),
    "forbidden",
  );
  await rejects(() => Wallet.adminListBalances(mkCtx(pm)), "forbidden");
  await rejects(() => D.listAuditEntries(pm, {}), "forbidden");
  const badges = await D.getCmsBadges(pm);
  eq(badges.newInquiries, 0);
  eq(badges.pendingRoleRequests, 0);
  eq(badges.pendingExams, 0);
  eq(badges.pendingArticles, 0);
});

await check("student can request payment_manager role and admin can approve it", async () => {
  const applicant = await mkUser("PM Applicant", "pm-app@example.com", "AppPass123!", "student");
  const req = await R.submitRoleRequest(mkCtx(applicant), applicant, {
    requestedRole: "payment_manager",
    organization: "Study2Earn Treasury",
    reason: "I handle Telebirr and CBE bank reconciliation and need payout-only access.",
  });
  eq(req.requestedRole, "payment_manager");

  await rejects(
    () => R.reviewRoleRequest(mkCtx(pm), pm, { id: req.id, decision: "approved" }),
    "forbidden",
  );

  const approved = await R.reviewRoleRequest(mkCtx(admin), admin, {
    id: req.id,
    decision: "approved",
  });
  eq(approved.status, "approved");
  const row = await q1(`select role from users where id = $1`, [applicant.id]);
  eq(row.role, "payment_manager");

  const counts = await R.getRoleCounts(admin);
  assert(
    counts.paymentManagers >= 2,
    `expected >= 2 payment managers, got ${counts.paymentManagers}`,
  );
});

finish();
