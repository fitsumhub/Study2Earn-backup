/** Dynamic Reward Management rules: earning rates, empty catalog, hub/section pause, budget & RBAC. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-dyn-rewards-"));
const { check, assert, eq, rejects, finish } = makeHarness();

const users = await import("@/server/services/users.server");
const { q1, run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const published = await import("@/server/services/published.server");
const wallet = await import("@/server/services/wallet.server");
const reading = await import("@/server/services/reading.server");
const exams = await import("@/server/services/mock-exams.server");
const shop = await import("@/server/services/redemptions.server");
const payouts = await import("@/server/services/withdrawals.server");
const settings = await import("@/server/services/money-settings.server");
const { invalidateCache } = await import("@/server/services/cache.server");

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    token: who?.token ?? null,
    origin: "http://x",
    secure: false,
  };
};

let seq = 0;
async function account(role = "student") {
  seq += 1;
  const { user, token } = await users.register(ctx(null), {
    name: `Dyn User ${seq}`,
    email: `dyn${seq}@test.et`,
    password: "correct-horse-battery",
  });
  if (role !== "student") await run(`update users set role = $2 where id = $1`, [user.id, role]);
  return { user: { ...user, role }, token };
}

async function publishSlice(actor, id, obj) {
  const row = await q1(`select revision from published_state where key = $1`, [id]);
  const baseRevision = row?.revision ?? 0;
  await published.publish(ctx(actor), [{ id, value: JSON.stringify(obj), baseRevision }]);
  invalidateCache("published:");
}

const admin = await account("admin");
const payMgr = await account("payment_manager");

await check("dynamic welcomeXp applies to new signups (including 0)", async () => {
  await publishSlice(admin, "rewards-control", { welcomeXp: 120 });
  const s1 = await account("student");
  eq((await wallet.getWallet(ctx(s1))).balance, 120);

  await publishSlice(admin, "rewards-control", { welcomeXp: 0 });
  const s2 = await account("student");
  eq((await wallet.getWallet(ctx(s2))).balance, 0);
});

await check("dynamic readingXpPerBlock & readingBlockMinutes apply in summary", async () => {
  await publishSlice(admin, "rewards-control", {
    readingXpPerBlock: 90,
    readingBlockMinutes: 15,
  });
  const s = await account("student");
  const summary = await reading.readingSummary(ctx(s));
  eq(summary.xpPerBlock, 90);
  eq(summary.blockMinutes, 15);
  eq(summary.secondsToNextXp, 900);
});

await check("dynamic exam pass %, XP per 10%, and first-pass bonus apply", async () => {
  await publishSlice(admin, "rewards-control", {
    examPassPercent: 80,
    examXpPerTenPercent: 10,
    firstPassBonusXp: 50,
    welcomeXp: 0,
  });
  const s = await account("student");
  const att = await exams.startAttempt(ctx(s), { courseId: "general-physics", chapterId: "ch-1" });
  await run(
    `update mock_exam_attempts set started_at = started_at - interval '120 seconds' where id = $1`,
    [att.attemptId],
  );
  const row = await q1(`select paper from mock_exam_attempts where id = $1`, [att.attemptId]);
  const answers = Object.fromEntries(row.paper.map((q) => [q.id, q.correctIndex]));
  const graded = await exams.submitAttempt(ctx(s), { attemptId: att.attemptId, answers });
  eq(graded.score, 100);
  eq(graded.passed, true);
  eq(graded.xpAwarded, 150, "10*10 + 50 first-pass bonus = 150 XP");
});

await check("all-paused / empty admin.rewards catalog stays empty (no mock fallback)", async () => {
  await publishSlice(admin, "admin.rewards", [
    { id: "RW-999", title: "Paused Theme", xp: 100, tag: "Theme", active: false },
  ]);
  const paused = await settings.rewardCatalog();
  eq(paused.length, 0);

  await publishSlice(admin, "admin.rewards", []);
  const empty = await settings.rewardCatalog();
  eq(empty.length, 0);
});

await check("hubEnabled=false and section toggles block redemptions and withdrawals", async () => {
  const s = await account("student");
  await run(
    `insert into xp_ledger (user_id, amount, reason, reference_id, note, is_withdrawable)
     values ($1, 5000, 'exam_pass', 'seed-dyn-1', 'Earned XP', true)`,
    [s.user.id],
  );
  await publishSlice(admin, "admin.rewards", [
    { id: "RW-1", title: "Ocean Glow Theme", xp: 100, tag: "Theme", active: true },
  ]);
  await publishSlice(admin, "rewards-control", {
    hubEnabled: true,
    sections: { catalog: false, frames: false, withdraw: false },
  });
  await rejects(() =>
    shop.redeem(ctx(s), { kind: "reward", itemId: "RW-1", key: "k-catalog-off-123" }),
  );
  await rejects(() =>
    payouts.createWithdrawal(ctx(s), {
      method: "bank",
      bankId: "cbe",
      accountNumber: "1000123456789",
      accountName: "Test Student",
      amountEtb: 50,
      idempotencyKey: "wd-sec-off-12345",
    }),
  );

  await publishSlice(admin, "rewards-control", {
    hubEnabled: false,
    sections: { catalog: true, frames: true, withdraw: true },
  });
  await rejects(() =>
    shop.redeem(ctx(s), { kind: "reward", itemId: "RW-1", key: "k-hub-off-123456" }),
  );
  await rejects(() =>
    payouts.createWithdrawal(ctx(s), {
      method: "bank",
      bankId: "cbe",
      accountNumber: "1000123456789",
      accountName: "Test Student",
      amountEtb: 50,
      idempotencyKey: "wd-hub-off-12345",
    }),
  );
});

await check(
  "payment_manager may update monthlyBudgetEtb but not welcomeXp/hubEnabled",
  async () => {
    await publishSlice(admin, "rewards-control", {
      hubEnabled: true,
      welcomeXp: 50,
      xpPerEtb: 10,
      monthlyBudgetEtb: 10000,
    });
    const row = await q1(
      `select revision, value from published_state where key = 'rewards-control'`,
    );
    const prevObj = JSON.parse(row.value.json);
    await published.publish(ctx(payMgr), [
      {
        id: "rewards-control",
        value: JSON.stringify({ ...prevObj, monthlyBudgetEtb: 25000 }),
        baseRevision: row.revision,
      },
    ]);
    invalidateCache("published:");
    eq((await settings.payoutRules()).monthlyBudgetEtb, 25000);

    const row2 = await q1(
      `select revision, value from published_state where key = 'rewards-control'`,
    );
    const prevObj2 = JSON.parse(row2.value.json);
    await rejects(() =>
      published.publish(ctx(payMgr), [
        {
          id: "rewards-control",
          value: JSON.stringify({ ...prevObj2, welcomeXp: 9999 }),
          baseRevision: row2.revision,
        },
      ]),
    );
    assert(true, "payment_manager rejected from editing welcomeXp");
  },
);

await finish();
