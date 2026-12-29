/**
 * Moderation, Anti-Cheating & Fraud Control Center end-to-end tests.
 * Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-moderation.mjs
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-mod-"));
const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();

const users = await import("@/server/services/users.server");
const { q, q1, run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const mod = await import("@/server/services/moderation.server");
const { integrityRules } = await import("@/server/services/money-settings.server");

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "test-agent",
    token: who?.token ?? null,
    origin: "http://x",
    secure: false,
  };
};

let seq = 0;
async function mkUser(name, role = "student", university = "Addis Ababa University") {
  seq += 1;
  const res = await users.register(ctx(null), {
    name,
    email: `mod${seq}@test.et`,
    password: "correct-horse-battery",
    university,
  });
  if (role !== "student") {
    await run(`update users set role = $2 where id = $1`, [res.user.id, role]);
    res.user.role = role;
  }
  return { user: res.user, token: res.token };
}

const studentA = await mkUser("=Formula Student", "student", "Jimma University");
const studentB = await mkUser("Second Student", "student", "Jimma University");
const editor = await mkUser("Mod Editor", "editor");
const admin = await mkUser("Mod Admin", "admin");
const superadmin = await mkUser("Mod Super", "superadmin");

// Ensure studentA has enough XP for clawback test.
await run(
  `insert into xp_ledger (user_id, amount, reason, reference_id, is_withdrawable)
   values ($1, 500, 'exam_pass', 'seed:1', true)`,
  [studentA.user.id],
);

// Seed withheld exam attempts:
// 1) studentA too_fast (score 80, NOT previously paid → withheld XP > 0)
const a1 = await q1(
  `insert into mock_exam_attempts (user_id, course_id, chapter_id, paper, deadline_at, score, passed, xp_reason, submitted_at)
   values ($1, 'general-physics', 'ch-1', '[]'::jsonb, now() + interval '1 hour', 80, true, 'too_fast', now() - interval '1 hour')
   returning id`,
  [studentA.user.id],
);
// 2) studentA tab_switches on a chapter they ALREADY earned exam_pass for earlier → withheld XP must be 0!
await run(
  `insert into xp_ledger (user_id, amount, reason, reference_id, created_at)
   values ($1, 100, 'exam_pass', 'general-physics:ch-2', now() - interval '2 days')`,
  [studentA.user.id],
);
const a2 = await q1(
  `insert into mock_exam_attempts (user_id, course_id, chapter_id, paper, deadline_at, score, passed, xp_reason, submitted_at)
   values ($1, 'general-physics', 'ch-2', '[]'::jsonb, now() + interval '1 hour', 90, true, 'tab_switches', now() - interval '30 minutes')
   returning id`,
  [studentA.user.id],
);

// 3) Seed syndicate withdrawals sharing normalized bank account ("1000 1234" vs "10001234") and Binance UID.
await run(
  `insert into withdrawals (user_id, method, xp_deducted, amount_etb, bank_name, account_number, account_name, idempotency_key)
   values
     ($1, 'bank', 1000, 100, 'CBE', '1000 1234', 'Syndicate One', 'syn-b-1'),
     ($2, 'bank', 1500, 150, 'CBE', '10001234', 'Syndicate Two', 'syn-b-2'),
     ($1, 'usdt', 500, 50, null, null, null, 'syn-u-1')`,
  [studentA.user.id, studentB.user.id],
);
await run(`update withdrawals set binance_uid = '777888999' where idempotency_key = 'syn-u-1'`);
await run(
  `insert into withdrawals (user_id, method, xp_deducted, amount_etb, binance_uid, idempotency_key)
   values ($1, 'usdt', 700, 70, '777888999', 'syn-u-2')`,
  [studentB.user.id],
);

await check("RBAC: signed-out and student callers are blocked across moderation services", async () => {
  await rejects(() => mod.moderationOverview(ctx(null)), "unauthenticated");
  await rejects(() => mod.moderationOverview(ctx(studentA)), "forbidden");
  await rejects(() => mod.saveServerIntegrityRules(ctx(studentA), { rules: {} }), "forbidden");
  await rejects(() => mod.toggleServerLockdown(ctx(studentA), { engage: true }), "forbidden");
  await rejects(() => mod.listModerationAttempts(ctx(studentA)), "forbidden");
  await rejects(() => mod.listSyndicateAlerts(ctx(studentA)), "forbidden");
  await rejects(() => mod.listModerationAudit(ctx(studentA)), "forbidden");
});

await check("RBAC: editor has report overview access but cannot mutate rules, lockdown, or strikes", async () => {
  const ov = await mod.moderationOverview(ctx(editor), { rangeDays: 30 });
  assert(ov.kpis.openWithheld >= 2, "editor sees KPI counts");
  await rejects(() => mod.saveServerIntegrityRules(ctx(editor), { rules: {} }), "forbidden");
  await rejects(() => mod.toggleServerLockdown(ctx(editor), { engage: true }), "forbidden");
  await rejects(
    () =>
      mod.issueModerationAction(ctx(editor), {
        userId: studentA.user.id,
        kind: "warning",
        reason: "Unauthorized test",
      }),
    "forbidden",
  );
  await rejects(() => mod.listModerationAudit(ctx(editor)), "forbidden");
});

await check("server integrity rules save live and enforce via integrityRules()", async () => {
  const saved = await mod.saveServerIntegrityRules(ctx(admin), {
    rules: {
      examRush: { enabled: true, threshold: 95, penalty: 0 },
      tabSwitchProctor: { enabled: true, threshold: 2, penalty: 80 },
      dailyCap: { enabled: true, threshold: 350, penalty: 0 },
    },
  });
  eq(saved.examRush.threshold, 95);
  eq(saved.tabSwitchProctor.threshold, 2);
  eq(saved.dailyCap.threshold, 350);

  const effective = await integrityRules();
  eq(effective.minExamSeconds, 95);
  eq(effective.maxTabSwitches, 2);
  eq(effective.dailyReadingXpCap, 350);
});

await check("emergency lockdown backs up prior rules and restores them on lift", async () => {
  const on = await mod.toggleServerLockdown(ctx(admin), { engage: true });
  eq(on.lockdownActive, true);
  eq(on.rules.examRush.threshold, 120);
  eq(on.rules.tabSwitchProctor.threshold, 1);
  const effOn = await integrityRules();
  eq(effOn.minExamSeconds, 120);
  eq(effOn.maxTabSwitches, 1);

  const off = await mod.toggleServerLockdown(ctx(admin), { engage: false });
  eq(off.lockdownActive, false);
  eq(off.rules.examRush.threshold, 95, "prior examRush threshold restored");
  eq(off.rules.tabSwitchProctor.threshold, 2, "prior tabSwitchProctor restored");
  eq(off.rules.dailyCap.threshold, 350, "prior dailyCap restored");
});

await check("moderation attempts list, persistent bulk review, and formula-safe CSV export", async () => {
  const before = await mod.listModerationAttempts(ctx(admin), { page: 1, pageSize: 20 });
  eq(before.total, 2);
  const rowA1 = before.items.find((i) => i.id === a1.id);
  const rowA2 = before.items.find((i) => i.id === a2.id);
  assert(rowA1 && rowA1.xpWithheld > 0, "unpaid violation calculates withheld XP");
  eq(rowA2?.xpWithheld, 0, "already-paid retake must show 0 withheld XP");

  const rev = await mod.reviewModerationAttempts(ctx(admin), {
    attemptIds: [a1.id, a2.id],
    status: "reviewed",
    note: "Verified logs",
  });
  eq(rev.updated, 2);

  const after = await mod.listModerationAttempts(ctx(admin), { reviewStatus: "reviewed" });
  eq(after.total, 2);
  eq(after.items[0].reviewNote, "Verified logs");

  const csvOut = await mod.exportModerationCsv(ctx(admin), { reason: "all" });
  eq(csvOut.rowCount, 2);
  assert(
    csvOut.csv.includes("'=Formula Student") || csvOut.csv.includes("\"'=Formula Student\""),
    "CSV neutralizes leading formula character '='",
  );
});

await check("offenders radar calculates composite riskScore and exact withheld XP", async () => {
  const offenders = await mod.listModerationOffenders(ctx(admin), { minIncidents: 1 });
  const offA = offenders.find((o) => o.userId === studentA.user.id);
  assert(offA, "studentA appears in offenders");
  eq(offA.totalViolations, 2);
  eq(offA.tooFastCount, 1);
  eq(offA.tabSwitchCount, 1);
  assert(offA.xpWithheld > 0, "withheld XP reflects unpaid attempt only");
  eq(offA.riskScore, 5, "1*3 (too_fast) + 1*2 (tab_switches)");
});

await check("moderation actions: warning, strike + XP clawback, suspend, unsuspend, resolve, self/admin guards", async () => {
  await rejects(
    () =>
      mod.issueModerationAction(ctx(admin), {
        userId: admin.user.id,
        kind: "suspend",
        reason: "Self suspend attempt",
      }),
    "self_action",
  );
  await rejects(
    () =>
      mod.issueModerationAction(ctx(admin), {
        userId: superadmin.user.id,
        kind: "suspend",
        reason: "Cannot suspend superadmin",
      }),
    "forbidden",
  );

  const balBefore = await q1(`select coalesce(sum(amount),0)::int as n from xp_ledger where user_id = $1`, [
    studentA.user.id,
  ]);
  await mod.issueModerationAction(ctx(admin), {
    userId: studentA.user.id,
    kind: "warning",
    reason: "First tab-switch notice",
    attemptId: a1.id,
  });
  await mod.issueModerationAction(ctx(admin), {
    userId: studentA.user.id,
    kind: "strike",
    reason: "Repeated rushing violation",
    clawbackXp: 150,
    attemptId: a1.id,
  });
  const balAfter = await q1(`select coalesce(sum(amount),0)::int as n from xp_ledger where user_id = $1`, [
    studentA.user.id,
  ]);
  eq(balAfter.n, balBefore.n - 150, "strike clawback deducted from ledger");

  const sus = await mod.issueModerationAction(ctx(admin), {
    userId: studentA.user.id,
    kind: "suspend",
    reason: "Temporarily suspended pending appeal",
  });
  eq(sus.status, "suspended");

  const strikesOpen = await mod.listUserStrikes(ctx(admin), { userId: studentA.user.id, onlyOpen: true });
  eq(strikesOpen.length, 3, "warning + strike + suspension open");

  const uns = await mod.issueModerationAction(ctx(admin), {
    userId: studentA.user.id,
    kind: "unsuspend",
    reason: "Appeal accepted",
  });
  eq(uns.status, "active");

  const cleared = await mod.issueModerationAction(ctx(admin), {
    userId: studentA.user.id,
    kind: "resolve_strikes",
    reason: "Fresh semester reset",
  });
  eq(cleared.activeStrikes, 0);

  const notifs = await q(`select kind from notifications where user_id = $1`, [studentA.user.id]);
  assert(notifs.some((n) => n.kind === "moderation.strike"), "student notified of strike");
  assert(notifs.some((n) => n.kind === "moderation.suspend"), "student notified of suspension");
  assert(notifs.some((n) => n.kind === "moderation.unsuspend"), "student notified of reinstatement");
});

await check("syndicate radar detects normalized bank account and Binance UID reuse", async () => {
  const alerts = await mod.listSyndicateAlerts(ctx(admin), { minAccounts: 2 });
  const bank = alerts.find((a) => a.kind === "bank" && a.destination === "10001234");
  const usdt = alerts.find((a) => a.kind === "usdt" && a.destination === "777888999");
  assert(bank, "normalized bank account '1000 1234' == '10001234' detected");
  eq(bank.accountCount, 2);
  eq(bank.totalEtb, 250);
  eq(bank.accounts.length, 2);
  assert(usdt, "shared Binance UID detected");
  eq(usdt.accountCount, 2);
  eq(usdt.totalEtb, 120);
});

await check("moderation audit log records all actions and filters by prefix", async () => {
  const log = await mod.listModerationAudit(ctx(admin), { action: "all", page: 1, pageSize: 50 });
  const actions = new Set(log.items.map((i) => i.action));
  assert(actions.has("moderation.rules.update"), "rules update audited");
  assert(actions.has("moderation.lockdown.engage"), "lockdown engage audited");
  assert(actions.has("moderation.lockdown.lift"), "lockdown lift audited");
  assert(actions.has("moderation.attempt.reviewed"), "attempt review audited");
  assert(actions.has("moderation.action.strike"), "strike audited");
  assert(actions.has("moderation.action.suspend"), "suspend audited");
  assert(actions.has("moderation.action.unsuspend"), "unsuspend audited");
});

await check("multi-suite shield system: payout, syndicate, referral, comment spam, new account & report auto-hide shields", async () => {
  const { SHIELD_PRESETS, DEFAULT_RULES } = await import("@/lib/integrity-store");
  const withdrawals = await import("@/server/services/withdrawals.server");
  const referrals = await import("@/server/services/referrals.server");
  const engagement = await import("@/server/services/engagement.server");
  const mockExams = await import("@/server/services/mock-exams.server");

  // 1) Apply Anti-Fraud Payout Shield preset live
  const payoutPreset = SHIELD_PRESETS.find((p) => p.id === "payout_guard");
  assert(payoutPreset, "payout_guard preset exists");
  await mod.saveServerIntegrityRules(ctx(admin), { rules: payoutPreset.patch });
  const effPayout = await integrityRules();
  eq(effPayout.minWithdrawalReadingHours, 2);
  eq(effPayout.withdrawalCooldownHours, 12);
  eq(effPayout.dailyPayoutCapEtb, 500);
  eq(effPayout.referralFarmMaxPerDay, 5);

  const shieldUser = await mkUser("Shield Tester");
  await run(
    `insert into xp_ledger (user_id, amount, reason, reference_id, is_withdrawable)
     values ($1, 10000, 'exam_pass', 'shield-seed:1', true)`,
    [shieldUser.user.id],
  );

  // Study-before-withdrawal gate blocks with 0 reading hours
  await rejects(
    () =>
      withdrawals.createWithdrawal(ctx(shieldUser), {
        method: "bank",
        bankId: "cbe",
        accountNumber: "1000999888777",
        accountName: "Shield Tester",
        amountEtb: 100,
        idempotencyKey: "shield-wd-key-01",
      }),
    "reading_required",
  );

  // Grant 3 hours of verified reading
  await run(
    `insert into reading_days (user_id, day, seconds) values ($1, (now() at time zone 'utc')::date, 10800)`,
    [shieldUser.user.id],
  );

  // Syndicate lock blocks reusing normalized account '10001234' (already used by studentA + studentB above!)
  await rejects(
    () =>
      withdrawals.createWithdrawal(ctx(shieldUser), {
        method: "bank",
        bankId: "cbe",
        accountNumber: "1000 1234",
        accountName: "Shield Tester",
        amountEtb: 100,
        idempotencyKey: "shield-wd-key-02",
      }),
    "syndicate_blocked",
  );
  const synAudit = await q(
    `select action from audit_logs where action = 'moderation.shield.bank_syndicate' and entity_id = $1`,
    [shieldUser.user.id],
  );
  eq(synAudit.length, 1, "syndicate block persisted in audit_logs outside rolled-back tx");

  // Clean bank account works once, then cooldown blocks immediate second withdrawal
  await withdrawals.createWithdrawal(ctx(shieldUser), {
    method: "bank",
    bankId: "cbe",
    accountNumber: "1000999888777",
    accountName: "Shield Tester",
    amountEtb: 100,
    idempotencyKey: "shield-wd-key-03",
  });
  await rejects(
    () =>
      withdrawals.createWithdrawal(ctx(shieldUser), {
        method: "bank",
        bankId: "cbe",
        accountNumber: "1000999888777",
        accountName: "Shield Tester",
        amountEtb: 100,
        idempotencyKey: "shield-wd-key-04",
      }),
    "withdrawal_cooldown",
  );

  // Daily payout cap blocks large withdrawal once cooldown is disabled
  await mod.saveServerIntegrityRules(ctx(admin), {
    rules: { withdrawalCooldown: { enabled: false, threshold: 0, penalty: 0 } },
  });
  await rejects(
    () =>
      withdrawals.createWithdrawal(ctx(shieldUser), {
        method: "bank",
        bankId: "cbe",
        accountNumber: "1000999888777",
        accountName: "Shield Tester",
        amountEtb: 450,
        idempotencyKey: "shield-wd-key-05",
      }),
    "daily_payout_cap",
  );

  // 2) Referral farm shield caps counted invites per 24h
  await mod.saveServerIntegrityRules(ctx(admin), {
    rules: { referralFarmShield: { enabled: true, threshold: 1, penalty: 0 } },
  });
  const refCode = await referrals.ensureCode(shieldUser.user.id);
  const f1 = await mkUser("Invited One");
  const f2 = await mkUser("Invited Two");
  await referrals.creditSignup({ id: f1.user.id, email: f1.user.email }, refCode);
  await referrals.creditSignup({ id: f2.user.id, email: f2.user.email }, refCode);
  const refRows = await q(
    `select counted, reason from referrals where referrer_id = $1 order by created_at asc`,
    [shieldUser.user.id],
  );
  eq(refRows.length, 2);
  eq(refRows[0].counted, true);
  eq(refRows[1].counted, false);
  eq(refRows[1].reason, "daily_farm_shield");

  // 3) Exam cooldown shield surfaces server shields in examInfo and blocks rapid retake
  await mod.saveServerIntegrityRules(ctx(admin), {
    rules: { examCooldown: { enabled: true, threshold: 300, penalty: 0 } },
  });
  const info = await mockExams.examInfo(ctx(shieldUser), "general-physics", "ch-1");
  assert(info.shields && info.shields.watermarkShield.enabled, "examInfo returns live shields");
  await run(
    `insert into mock_exam_attempts (user_id, course_id, chapter_id, paper, deadline_at, score, passed, xp_reason, submitted_at)
     values ($1, 'general-physics', 'ch-1', '[]'::jsonb, now() + interval '1 hour', 50, false, 'not_passed', now() - interval '10 seconds')`,
    [shieldUser.user.id],
  );
  await rejects(
    () => mockExams.startAttempt(ctx(shieldUser), { courseId: "general-physics", chapterId: "ch-1" }),
    "exam_cooldown",
  );

  // 4) Community & Bot Defense: link-spam flag, new-account queue, and report auto-hide
  const botPreset = SHIELD_PRESETS.find((p) => p.id === "community_bot");
  assert(botPreset, "community_bot preset exists");
  await mod.saveServerIntegrityRules(ctx(admin), { rules: botPreset.patch });

  const art = await q1(
    `insert into articles (slug, title, content_html, status)
     values ('shield-test-art', 'Shield Test Article', '<p>ok</p>', 'published')
     returning id`,
  );
  const spamComment = await engagement.addComment(ctx(shieldUser), shieldUser.user, {
    articleId: art.id,
    body: "Check https://a.example and https://b.example right now!",
  });
  eq(spamComment.status, "spam", "excess links auto-flagged as spam");

  // Make shieldUser older for testing clean visible comment + report auto-hide, and age previous comment past policy cooldown
  await run(`update users set created_at = now() - interval '5 days' where id = $1`, [
    shieldUser.user.id,
  ]);
  await run(`update comments set created_at = now() - interval '5 minutes' where user_id = $1`, [
    shieldUser.user.id,
  ]);
  await mod.saveServerIntegrityRules(ctx(admin), {
    rules: { commentSpamShield: { enabled: true, threshold: 2, penalty: 0 } },
  });
  const okComment = await engagement.addComment(ctx(shieldUser), shieldUser.user, {
    articleId: art.id,
    body: "Very clear explanation of Newton's laws, thank you!",
  });
  eq(okComment.status, "visible");

  // Brand-new account gets queued as pending
  const newUser = await mkUser("Brand New");
  const heldComment = await engagement.addComment(ctx(newUser), newUser.user, {
    articleId: art.id,
    body: "Hello from a brand new account waiting in queue.",
  });
  eq(heldComment.status, "pending", "new-account comment held for review");

  // 2 distinct reports auto-hide okComment (preset reportAutoHide threshold = 2)
  await engagement.createReport(ctx(f1), f1.user, {
    entityType: "comment",
    entityId: okComment.id,
    reason: "spam",
    details: "Report one",
  });
  await engagement.createReport(ctx(f2), f2.user, {
    entityType: "comment",
    entityId: okComment.id,
    reason: "spam",
    details: "Report two",
  });
  const hiddenRow = await q1(`select status from comments where id = $1`, [okComment.id]);
  eq(hiddenRow.status, "hidden", "comment auto-hidden at report threshold");
  const autoHideAudit = await q(
    `select action from audit_logs where action = 'moderation.shield.report_autohide' and entity_id = $1`,
    [okComment.id],
  );
  eq(autoHideAudit.length, 1, "report auto-hide recorded in audit_logs");

  // Restore defaults cleanly
  await mod.saveServerIntegrityRules(ctx(admin), { rules: DEFAULT_RULES });
});

await check("expanded management methods: minus points, grant XP, freeze/mute/exam-ban live enforcement, bulk, lookup, reopen & refund", async () => {
  const withdrawals = await import("@/server/services/withdrawals.server");
  const engagement = await import("@/server/services/engagement.server");
  const mockExams = await import("@/server/services/mock-exams.server");

  const u1 = await mkUser("Penalty Target One");
  const u2 = await mkUser("Penalty Target Two");
  await run(
    `insert into xp_ledger (user_id, amount, reason, reference_id, is_withdrawable)
     values ($1, 120, 'exam_pass', 'mgt:1', true), ($2, 80, 'exam_pass', 'mgt:2', true)`,
    [u1.user.id, u2.user.id],
  );
  // 1) Minus points (deduct_xp) with clampToZero
  const minus = await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "deduct_xp",
    amountXp: 50,
    clampToZero: false,
    reason: "Manual penalty deduction",
  });
  eq(minus.xpApplied, -50);

  // Deduct more than balance WITH clampToZero caps cleanly at 0
  const minusClamp = await mod.issueModerationAction(ctx(admin), {
    userId: u2.user.id,
    kind: "deduct_xp",
    amountXp: 500,
    clampToZero: true,
    reason: "Penalty capped at zero",
  });
  assert(minusClamp.balance === 0, "balance clamped to 0");

  // 2) Grant bonus XP
  const grant = await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "grant_xp",
    amountXp: 100,
    reason: "Verified appeal credit",
    withdrawable: false,
  });
  eq(grant.xpApplied, 100);

  // 3) Freeze withdrawals enforced live
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "freeze_withdrawals",
    durationHours: 24,
    reason: "Fraud review hold",
  });
  await rejects(
    () =>
      withdrawals.createWithdrawal(ctx(u1), {
        method: "bank",
        bankId: "cbe",
        accountNumber: "1000555444333",
        accountName: "Penalty Target One",
        amountEtb: 50,
        idempotencyKey: "freeze-test-001",
      }),
    "withdrawals_frozen",
  );
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "unfreeze_withdrawals",
    reason: "Cleared review",
  });

  // 4) Comment mute enforced live
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "mute_comments",
    durationHours: 24,
    reason: "Repeated off-topic posts",
  });
  const art = await q1(`select id from articles where slug = 'shield-test-art'`);
  await rejects(
    () =>
      engagement.addComment(ctx(u1), u1.user, {
        articleId: art.id,
        body: "Trying to comment while muted.",
      }),
    "comment_muted",
  );
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "unmute_comments",
    reason: "Mute lifted",
  });

  // 5) Exam ban enforced live
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "ban_exams",
    durationHours: 48,
    reason: "Proctoring breach",
  });
  await rejects(
    () => mockExams.startAttempt(ctx(u1), { courseId: "general-physics", chapterId: "ch-1" }),
    "exam_banned",
  );
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "unban_exams",
    reason: "Appeal resolved",
  });

  // 6) Hide / show on leaderboard
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "hide_leaderboard",
    reason: "Under review",
  });
  const foundHidden = await mod.searchModerationStudents(ctx(admin), {
    search: "Penalty Target One",
  });
  eq(foundHidden[0]?.leaderboardExcluded, true);
  await mod.issueModerationAction(ctx(admin), {
    userId: u1.user.id,
    kind: "show_leaderboard",
    reason: "Review completed",
  });

  // 7) Bulk moderation action
  const bulk = await mod.bulkModerationAction(ctx(admin), {
    userIds: [u1.user.id, u2.user.id],
    kind: "warning",
    reason: "Bulk policy reminder",
  });
  eq(bulk.applied, 2);

  // 8) Reopen & idempotent refund of withheld exam XP
  const att = await q1(
    `insert into mock_exam_attempts (user_id, course_id, chapter_id, paper, deadline_at, score, passed, xp_reason, submitted_at)
     values ($1, 'general-physics', 'ch-3', '[]'::jsonb, now() + interval '1 hour', 85, true, 'too_fast', now() - interval '1 hour')
     returning id`,
    [u1.user.id],
  );
  const firstRefund = await mod.reopenOrRefundAttempt(ctx(admin), {
    attemptId: att.id,
    mode: "refund_xp",
    note: "Verified network lag",
  });
  assert(firstRefund.refundedXp > 0, "first refund pays withheld XP");
  const secondRefund = await mod.reopenOrRefundAttempt(ctx(admin), {
    attemptId: att.id,
    mode: "refund_xp",
    note: "Duplicate refund attempt",
  });
  eq(secondRefund.refundedXp, 0, "refund is idempotent");
  await mod.reopenOrRefundAttempt(ctx(admin), { attemptId: att.id, mode: "reopen" });
  const checkMark = await q1(`select status from moderation_attempt_reviews where attempt_id = $1`, [
    att.id,
  ]);
  eq(checkMark, null, "reopen clears review mark");
});

finish(t0);
