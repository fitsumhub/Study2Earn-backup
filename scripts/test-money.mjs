/**
 * Phase 1: everything that creates, spends or pays out XP happens on the server.
 * These run the real services against a throw-away database; time is moved by editing rows.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-money-"));
const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();

const users = await import("@/server/services/users.server");
const { q, q1, run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const { resolveSession } = await import("@/server/auth/session.server");
const published = await import("@/server/services/published.server");
const wallet = await import("@/server/services/wallet.server");
const exams = await import("@/server/services/mock-exams.server");
const reading = await import("@/server/services/reading.server");
const payouts = await import("@/server/services/withdrawals.server");
const shop = await import("@/server/services/redemptions.server");
const certs = await import("@/server/services/certificates.server");
const referrals = await import("@/server/services/referrals.server");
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

let n = 0;
async function newStudent(extra = {}) {
  n += 1;
  const res = await users.register(ctx(null), {
    name: `Student ${n}`,
    email: `student${n}@test.et`,
    password: "correct-horse-battery",
    ...extra,
  });
  return { user: res.user, token: res.token };
}
async function newAdmin() {
  const a = await newStudent();
  await run(`update users set role = 'admin' where id = $1`, [a.user.id]);
  return { user: { ...a.user, role: "admin" } };
}
const balance = async (who) => (await wallet.getWallet(ctx(who))).balance;
const admin = await newAdmin();
let keys = 0;
const key = () => `test-key-${++keys}-000000`;
const grant = (who, delta) =>
  wallet.adminAdjustXp(ctx(admin), {
    userId: who.user.id,
    delta,
    reason: "Test grant",
    key: key(),
  });
const grantEarned = (who, delta) =>
  run(
    `insert into xp_ledger (user_id, amount, reason, reference_id, note, is_withdrawable)
     values ($1, $2, 'exam_pass', $3, 'Earned exam XP', true)`,
    [who.user.id, delta, key()],
  );

/** Correct answers, read straight from the database (the browser never gets them before submitting). */
async function correctAnswers(attemptId) {
  const row = await q1(`select paper from mock_exam_attempts where id = $1`, [attemptId]);
  return Object.fromEntries(row.paper.map((question) => [question.id, question.correctIndex]));
}
async function wrongAnswers(attemptId) {
  const row = await q1(`select paper from mock_exam_attempts where id = $1`, [attemptId]);
  return Object.fromEntries(
    row.paper.map((question) => [
      question.id,
      (question.correctIndex + 1) % question.options.length,
    ]),
  );
}
/** Pretend the attempt started `seconds` ago. */
const age = (attemptId, seconds) =>
  run(
    `update mock_exam_attempts set started_at = started_at - ($2 || ' seconds')::interval where id = $1`,
    [attemptId, String(seconds)],
  );
const startPhysics = (who, chapterId = "ch-1") =>
  exams.startAttempt(ctx(who), { courseId: "general-physics", chapterId });

await check("sign-up gives the welcome XP once", async () => {
  const s = await newStudent();
  eq(await balance(s), 50);
  const rows = await q(`select reason from xp_ledger where user_id = $1`, [s.user.id]);
  eq(rows.length, 1);
});

await check("a paper reaches the browser without any answer in it", async () => {
  const s = await newStudent();
  const attempt = await startPhysics(s);
  assert(attempt.questions.length >= 5, "a paper has questions");
  assert(attempt.questions.every((question) => question.options.length >= 2));
  const sent = JSON.stringify(attempt);
  assert(!sent.includes("correctIndex"), "correct answers were sent");
  assert(!sent.includes("explanation"), "explanations were sent");
});

await check("a pass is graded on the server and paid once", async () => {
  const s = await newStudent();
  const attempt = await startPhysics(s);
  await age(attempt.attemptId, 120);
  const answers = await correctAnswers(attempt.attemptId);
  const first = await exams.submitAttempt(ctx(s), { attemptId: attempt.attemptId, answers });
  eq(first.score, 100);
  eq(first.xpAwarded, 75);
  assert(first.questions.every((question) => Number.isInteger(question.correctIndex)));
  const again = await exams.submitAttempt(ctx(s), { attemptId: attempt.attemptId, answers });
  eq(again.xpAwarded, 75, "a repeat returns the first result");
  eq(await balance(s), 125);
});

await check("two submissions at the same moment credit XP once", async () => {
  const s = await newStudent();
  const attempt = await startPhysics(s);
  await age(attempt.attemptId, 120);
  const answers = await correctAnswers(attempt.attemptId);
  const c = ctx(s);
  await Promise.all([
    exams.submitAttempt(c, { attemptId: attempt.attemptId, answers }),
    exams.submitAttempt(c, { attemptId: attempt.attemptId, answers }),
  ]);
  eq(await balance(s), 125);
});

await check("a retake of a passed chapter pays nothing", async () => {
  const s = await newStudent();
  for (const expected of [75, 0]) {
    const attempt = await startPhysics(s);
    await age(attempt.attemptId, 120);
    const answers = await correctAnswers(attempt.attemptId);
    const result = await exams.submitAttempt(ctx(s), { attemptId: attempt.attemptId, answers });
    eq(result.xpAwarded, expected);
    if (!expected) eq(result.xpReason, "already_paid");
  }
  eq(await balance(s), 125);
});

await check("a failed attempt pays nothing and the chapter can still pay", async () => {
  const s = await newStudent();
  const failed = await startPhysics(s);
  await age(failed.attemptId, 120);
  const no = await exams.submitAttempt(ctx(s), {
    attemptId: failed.attemptId,
    answers: await wrongAnswers(failed.attemptId),
  });
  eq(no.passed, false);
  eq(no.xpAwarded, 0);
  eq(no.xpReason, "not_passed");
  const passed = await startPhysics(s);
  await age(passed.attemptId, 120);
  const yes = await exams.submitAttempt(ctx(s), {
    attemptId: passed.attemptId,
    answers: await correctAnswers(passed.attemptId),
  });
  eq(yes.xpAwarded, 75);
});

await check("a rushed pass pays nothing, says why, and keeps the first-pass bonus", async () => {
  const s = await newStudent();
  const rushed = await startPhysics(s);
  const fast = await exams.submitAttempt(ctx(s), {
    attemptId: rushed.attemptId,
    answers: await correctAnswers(rushed.attemptId),
  });
  eq(fast.passed, true);
  eq(fast.xpAwarded, 0);
  eq(fast.xpReason, "too_fast");
  const next = await startPhysics(s);
  await age(next.attemptId, 120);
  const ok = await exams.submitAttempt(ctx(s), {
    attemptId: next.attemptId,
    answers: await correctAnswers(next.attemptId),
  });
  eq(ok.xpAwarded, 75);
});

await check("too many tab switches withholds XP without using up the chapter", async () => {
  const s = await newStudent();
  const a = await startPhysics(s);
  await age(a.attemptId, 120);
  const r = await exams.submitAttempt(ctx(s), {
    attemptId: a.attemptId,
    answers: await correctAnswers(a.attemptId),
    tabSwitches: 3,
  });
  eq(r.xpAwarded, 0);
  eq(r.xpReason, "tab_switches");
  eq(await balance(s), 50);
});

await check("the admin sees who broke an exam rule, and the XP kept back", async () => {
  const { withheldExams } = await import("@/server/services/admin-stats.server");
  const s = await newStudent();
  const fast = await startPhysics(s);
  await exams.submitAttempt(ctx(s), {
    attemptId: fast.attemptId,
    answers: await correctAnswers(fast.attemptId),
  });
  const honest = await startPhysics(s);
  await age(honest.attemptId, 120);
  await exams.submitAttempt(ctx(s), {
    attemptId: honest.attemptId,
    answers: await correctAnswers(honest.attemptId),
  });
  const mine = (await withheldExams(ctx(admin))).filter((e) => e.student === s.user.name);
  eq(mine.length, 1, "only the rushed attempt is listed");
  eq(mine[0].reason, "too_fast");
  eq(mine[0].xpWithheld, 75, "nothing had been paid for the chapter at that moment");
  await rejects(() => withheldExams(ctx(s)), "forbidden", 403);
});

await check("after the time limit only answers saved in time count", async () => {
  const s = await newStudent();
  const a = await startPhysics(s);
  const all = await correctAnswers(a.attemptId);
  const [firstId] = Object.keys(all);
  await exams.saveAnswers(ctx(s), { attemptId: a.attemptId, answers: { [firstId]: all[firstId] } });
  await age(a.attemptId, 7200);
  await run(`update mock_exam_attempts set deadline_at = now() - interval '1 hour' where id = $1`, [
    a.attemptId,
  ]);
  eq((await exams.saveAnswers(ctx(s), { attemptId: a.attemptId, answers: all })).saved, false);
  const r = await exams.submitAttempt(ctx(s), { attemptId: a.attemptId, answers: all });
  eq(r.correct, 1);
  eq(r.passed, false);
  eq(r.xpAwarded, 0);
});

await check("an open attempt resumes with the same questions and saved answers", async () => {
  const s = await newStudent();
  const a = await startPhysics(s);
  const all = await correctAnswers(a.attemptId);
  const [firstId] = Object.keys(all);
  await exams.saveAnswers(ctx(s), { attemptId: a.attemptId, answers: { [firstId]: 0 } });
  const open = await exams.openAttempt(ctx(s), { courseId: "general-physics", chapterId: "ch-1" });
  eq(open.attemptId, a.attemptId);
  eq(open.answers[firstId], 0);
  eq(open.questions.length, a.questions.length);
  assert(!JSON.stringify(open).includes("correctIndex"));
});

await check("nobody else can read or submit my attempt", async () => {
  const s = await newStudent();
  const other = await newStudent();
  const a = await startPhysics(s);
  await rejects(
    () => exams.submitAttempt(ctx(other), { attemptId: a.attemptId, answers: {} }),
    "not_found",
    404,
  );
  await rejects(
    () => exams.submitAttempt(ctx(null), { attemptId: a.attemptId, answers: {} }),
    "unauthenticated",
    401,
  );
});

await check(
  "the intro numbers say what this chapter already paid, and no question text",
  async () => {
    const ref = ["general-physics", "ch-1"];
    eq((await exams.examInfo(ctx(null), ...ref)).xpPaid, null, "signed out");
    const s = await newStudent();
    const before = await exams.examInfo(ctx(s), ...ref);
    eq(before.xpPaid, 0);
    eq(before.minSeconds, 60);
    eq(before.maxXp, 75);
    assert(before.poolSize > 0 && before.lengths.length > 0);
    const a = await startPhysics(s);
    await age(a.attemptId, 120);
    await exams.submitAttempt(ctx(s), {
      attemptId: a.attemptId,
      answers: await correctAnswers(a.attemptId),
    });
    const after = await exams.examInfo(ctx(s), ...ref);
    eq(after.xpPaid, 75);
    assert(!JSON.stringify(after).includes("correctIndex"));
  },
);

await check("a discarded attempt is closed and can never pay", async () => {
  const s = await newStudent();
  const a = await startPhysics(s);
  await age(a.attemptId, 120);
  eq((await exams.discardAttempt(ctx(s), { attemptId: a.attemptId })).discarded, true);
  const ref = { courseId: "general-physics", chapterId: "ch-1" };
  eq(await exams.openAttempt(ctx(s), ref), null);
  const late = await exams.submitAttempt(ctx(s), {
    attemptId: a.attemptId,
    answers: await correctAnswers(a.attemptId),
  });
  eq(late.xpAwarded, 0);
  eq(late.xpReason, "abandoned");
  eq(await balance(s), 50);
  const other = await newStudent();
  const b = await startPhysics(s);
  await rejects(
    () => exams.discardAttempt(ctx(other), { attemptId: b.attemptId }),
    "not_found",
    404,
  );
});

await check("a stale saved attempt id still finds the open attempt", async () => {
  const s = await newStudent();
  const first = await startPhysics(s);
  await exams.discardAttempt(ctx(s), { attemptId: first.attemptId });
  const second = await startPhysics(s);
  const open = await exams.openAttempt(ctx(s), {
    courseId: "general-physics",
    chapterId: "ch-1",
    attemptId: first.attemptId,
  });
  eq(open?.attemptId, second.attemptId);
});

await check("submitting after the session ended asks to sign in, and grades nothing", async () => {
  const s = await newStudent();
  const a = await startPhysics(s);
  await rejects(
    () => exams.submitAttempt(ctx(null), { attemptId: a.attemptId, answers: {} }),
    "unauthenticated",
    401,
  );
  const row = await q1(`select submitted_at from mock_exam_attempts where id = $1`, [a.attemptId]);
  eq(row.submitted_at, null);
});

await check("a practice run (theme preview) never pays, even when signed in", async () => {
  const s = await newStudent();
  const a = await exams.startAttempt(ctx(s), {
    courseId: "general-physics",
    chapterId: "ch-1",
    practice: true,
  });
  await age(a.attemptId, 120);
  const r = await exams.submitAttempt(ctx(s), {
    attemptId: a.attemptId,
    answers: await correctAnswers(a.attemptId),
  });
  eq(r.xpAwarded, 0);
  eq(await balance(s), 50);
});

await check("the pages' list of courses with a question bank matches the loader", async () => {
  const curated = await import("@/lib/exam-banks/curated");
  const loader = await import("@/lib/exam-banks/loader");
  const { examCourses } = await import("@/lib/exam-data");
  for (const course of examCourses)
    eq(curated.hasCuratedBank(course.id), loader.hasCuratedBank(course.id), course.id);
});

await check("server exam catalog matches 142 chapters and published gate blocks unpublished exams when enabled", async () => {
  const prevFlag = process.env.ENFORCE_MOCK_EXAM_PUBLISHED;
  const rev = (await published.getPublished())["admin.exams"]?.revision ?? 0;
  try {
    await published.publish(ctx(admin), [
      {
        id: "admin.exams",
        value: JSON.stringify([
          { courseId: "general-physics", chapterId: "ch-1", published: true },
          { courseId: "general-physics", chapterId: "ch-2", published: false },
        ]),
        baseRevision: rev,
      },
    ]);
    const catalog = await exams.listServerExamCatalog();
    eq(catalog.length, 142, "all 142 chapters listed from server pools");
    assert(catalog.every((r) => !("correctIndex" in r)), "no answer keys exposed in catalog");
    const map = await exams.publishedExamMap();
    eq(map.get("general-physics:ch-1"), true, "ch-1 is live");
    eq(map.get("general-physics:ch-2") === true, false, "ch-2 is a draft");
    process.env.ENFORCE_MOCK_EXAM_PUBLISHED = "true";
    await rejects(
      () => exams.startAttempt(ctx(null), { courseId: "general-physics", chapterId: "ch-2" }),
      "unpublished_exam",
      404,
    );
  } finally {
    if (prevFlag === undefined) delete process.env.ENFORCE_MOCK_EXAM_PUBLISHED;
    else process.env.ENFORCE_MOCK_EXAM_PUBLISHED = prevFlag;
    await run(`delete from published_state where key = 'admin.exams'`);
    invalidateCache("published:");
  }
});

await check("a visitor can practise, but earns nothing", async () => {
  await rejects(() => startPhysics(null), "unauthenticated", 401);
  const a = await exams.startAttempt(ctx(null), {
    courseId: "general-physics",
    chapterId: "ch-1",
    practice: true,
  });
  await age(a.attemptId, 120);
  const r = await exams.submitAttempt(ctx(null), {
    attemptId: a.attemptId,
    answers: await correctAnswers(a.attemptId),
  });
  eq(r.score, 100);
  eq(r.xpAwarded, 0);
  eq(r.xpReason, "signed_out");
});

await check("XP-paying exam lifecycle: start requires session, pass adds XP once, retake adds 0", async () => {
  await rejects(
    () => exams.startAttempt(ctx(null), { courseId: "general-physics", chapterId: "ch-1" }),
    "unauthenticated",
    401,
  );
  const s = await newStudent();
  const startBal = await balance(s);
  const first = await startPhysics(s);
  await age(first.attemptId, 120);
  const passed1 = await exams.submitAttempt(ctx(s), {
    attemptId: first.attemptId,
    answers: await correctAnswers(first.attemptId),
  });
  eq(passed1.passed, true);
  assert(passed1.xpAwarded > 0, "first passing attempt pays XP");
  eq(await balance(s), startBal + passed1.xpAwarded);

  const second = await startPhysics(s);
  await age(second.attemptId, 120);
  const passed2 = await exams.submitAttempt(ctx(s), {
    attemptId: second.attemptId,
    answers: await correctAnswers(second.attemptId),
  });
  eq(passed2.passed, true);
  eq(passed2.xpAwarded, 0);
  eq(passed2.xpReason, "already_paid");
  eq(await balance(s), startBal + passed1.xpAwarded);
});

/** Send `count` reading heartbeats, `gap` seconds of server time apart. */
async function read(who, count, gap = 30) {
  await reading.heartbeat(ctx(who), { start: true });
  let last;
  for (let i = 0; i < count; i++) {
    await run(
      `update reading_state set last_beat_at = last_beat_at - ($2 || ' seconds')::interval where user_id = $1`,
      [who.user.id, String(gap)],
    );
    last = await reading.heartbeat(ctx(who), {});
  }
  return last;
}

await check("reading pays 50 XP per 30 minutes of server-counted time, and no faster", async () => {
  const s = await newStudent();
  const before = await read(s, 59);
  assert(before.totalSeconds >= 1750 && before.totalSeconds < 1800, `got ${before.totalSeconds}`);
  eq(await balance(s), 50);
  await read(s, 2);
  eq(await balance(s), 100);
  const hammered = await reading.heartbeat(ctx(s), {});
  const same = await reading.heartbeat(ctx(s), {});
  assert(same.totalSeconds - hammered.totalSeconds <= 2, "rapid beats add no time");
});

await check("a long silence between beats earns nothing", async () => {
  const s = await newStudent();
  const r = await read(s, 3, 3600);
  eq(r.totalSeconds, 0);
});

await check("reading stops counting at the daily cap", async () => {
  const s = await newStudent();
  await reading.heartbeat(ctx(s), { start: true });
  await run(
    `insert into reading_days (user_id, day, seconds) values ($1, (now() at time zone 'utc')::date, $2)
     on conflict (user_id, day) do update set seconds = excluded.seconds`,
    [s.user.id, 5 * 3600],
  );
  const r = await read(s, 4);
  eq(r.todaySeconds, 5 * 3600);
});

const bank = {
  method: "bank",
  bankId: "cbe",
  accountNumber: "1000123456789",
  accountName: "Test Student",
  amountEtb: 50,
};
const request = (who, extra = {}) =>
  payouts.createWithdrawal(ctx(who), { ...bank, idempotencyKey: key(), ...extra });

await check("a withdrawal reserves XP and the admin sees it", async () => {
  const s = await newStudent();
  await grantEarned(s, 950);
  const w = await request(s);
  eq(w.status, "pending");
  eq(w.xpDeducted, 500);
  eq(await balance(s), 500);
  const seen = await payouts.adminListWithdrawals(ctx(admin));
  assert(seen.some((row) => row.id === w.id && row.userName === s.user.name));
  eq((await payouts.myWithdrawals(ctx(s))).length, 1);
  await rejects(() => payouts.adminListWithdrawals(ctx(s)), "forbidden", 403);
});

await check("two withdrawals at once cannot overspend the balance", async () => {
  const s = await newStudent();
  await grantEarned(s, 450);
  const c = ctx(s);
  const results = await Promise.allSettled([
    payouts.createWithdrawal(c, { ...bank, idempotencyKey: key() }),
    payouts.createWithdrawal(c, { ...bank, idempotencyKey: key() }),
  ]);
  eq(results.filter((r) => r.status === "fulfilled").length, 1);
  eq(await balance(s), 0);
});

await check("sending the same request twice makes one withdrawal", async () => {
  const s = await newStudent();
  await grantEarned(s, 950);
  const k = key();
  const c = ctx(s);
  const a = await payouts.createWithdrawal(c, { ...bank, idempotencyKey: k });
  const b = await payouts.createWithdrawal(c, { ...bank, idempotencyKey: k });
  eq(a.id, b.id);
  eq(await balance(s), 500);
});

await check("bad amounts and details are refused", async () => {
  const s = await newStudent();
  await grantEarned(s, 950);
  await rejects(() => request(s, { amountEtb: 40 }), "bad_amount", 400);
  await rejects(() => request(s, { amountEtb: 101 }), "insufficient_withdrawable_xp", 400);
  await rejects(() => request(s, { amountEtb: 50.5 }), "bad_amount", 400);
  await rejects(() => request(s, { bankId: "nope" }), "bad_bank", 400);
  await rejects(() => request(s, { accountNumber: "12" }), "bad_account", 400);
  await rejects(() => request(null), "unauthenticated", 401);
  eq(await balance(s), 1000);
});

await check("rejecting refunds exactly once, even when done twice at the same time", async () => {
  const s = await newStudent();
  await grantEarned(s, 950);
  const w = await request(s);
  const c = ctx(admin);
  const [a, b] = await Promise.all([
    payouts.adminSetWithdrawalStatus(c, { ids: [w.id], status: "rejected", note: "no" }),
    payouts.adminSetWithdrawalStatus(c, { ids: [w.id], status: "rejected", note: "no" }),
  ]);
  eq(a.updated.length + b.updated.length, 1);
  await payouts.adminSetWithdrawalStatus(ctx(admin), { ids: [w.id], status: "rejected" });
  await payouts.adminSetWithdrawalStatus(ctx(admin), { ids: [w.id], status: "paid" });
  eq(await balance(s), 1000);
  eq((await payouts.myWithdrawals(ctx(s)))[0].status, "rejected");
});

await check("approve then pay; students cannot; nobody processes their own", async () => {
  const s = await newStudent();
  await grantEarned(s, 950);
  const w = await request(s);
  await rejects(
    () => payouts.adminSetWithdrawalStatus(ctx(s), { ids: [w.id], status: "approved" }),
    "forbidden",
    403,
  );
  eq(
    (await payouts.adminSetWithdrawalStatus(ctx(admin), { ids: [w.id], status: "approved" }))
      .updated.length,
    1,
  );
  eq(
    (
      await payouts.adminSetWithdrawalStatus(ctx(admin), {
        ids: [w.id],
        status: "paid",
        transactionReference: "TX-1",
      })
    ).updated.length,
    1,
  );
  const [mine] = await payouts.myWithdrawals(ctx(s));
  eq(mine.status, "paid");
  eq(mine.transactionReference, "TX-1");
  const shown = await payouts.recentPayouts();
  eq(shown.length, 1);
  assert(!JSON.stringify(shown).includes(s.user.name), "payouts are anonymous");
  assert(!JSON.stringify(shown).includes(bank.accountNumber), "no account numbers");

  await grantEarned(admin, 1000);
  const own = await request(admin);
  const r = await payouts.adminSetWithdrawalStatus(ctx(admin), {
    ids: [own.id],
    status: "approved",
  });
  eq(r.updated.length, 0);
});

await check("redeeming uses the server's price, and one-time items only once", async () => {
  const s = await newStudent();
  await grant(s, 950);
  const adFree = await shop.redeem(ctx(s), {
    kind: "reward",
    itemId: "1-Month Ad-Free Experience",
    key: key(),
  });
  eq(adFree.xp, 350);
  eq(await balance(s), 650);
  await shop.redeem(ctx(s), { kind: "reward", itemId: "Silver Profile Glow", key: key() });
  await rejects(
    () => shop.redeem(ctx(s), { kind: "reward", itemId: "Silver Profile Glow", key: key() }),
    "already_redeemed",
    409,
  );
  await rejects(
    () => shop.redeem(ctx(s), { kind: "reward", itemId: "Gold Profile Glow", key: key() }),
    "insufficient_xp",
    400,
  );
  await rejects(
    () => shop.redeem(ctx(s), { kind: "reward", itemId: "50 ETB Cash Payout", key: key() }),
    "not_redeemable",
    400,
  );
  await rejects(
    () => shop.redeem(ctx(s), { kind: "frame", itemId: "no-such-frame", key: key() }),
    "not_found",
    404,
  );
  eq(await balance(s), 150);
});

await check("an admin sees every student's redemptions; a student cannot list them", async () => {
  const s = await newStudent();
  await grant(s, 950);
  await shop.redeem(ctx(s), { kind: "reward", itemId: "Silver Profile Glow", key: key() });
  const mine = (await shop.adminListRedemptions(ctx(admin))).filter((r) => r.userId === s.user.id);
  eq(mine.length, 1);
  eq(mine[0].title, "Silver Profile Glow");
  eq(mine[0].userName, s.user.name);
  await rejects(() => shop.adminListRedemptions(ctx(s)), "forbidden", 403);
});

await check("a certificate bonus needs server-recorded study, and pays once", async () => {
  const s = await newStudent();
  await rejects(
    () => certs.claimCertificate(ctx(s), { certificateId: "cert-study-diligence" }),
    "not_eligible",
    409,
  );
  await run(
    `insert into reading_days (user_id, day, seconds) values
       ($1, (now() at time zone 'utc')::date, 10800), ($1, (now() at time zone 'utc')::date - 1, 10800)`,
    [s.user.id],
  );
  await grant(s, 100);
  const metrics = await certs.myStudyMetrics(ctx(s));
  eq(metrics.totalStudySeconds, 21600);
  eq(metrics.walletBalance, 150);
  await rejects(() => certs.myStudyMetrics(ctx(null)), "unauthenticated", 401);
  const first = await certs.claimCertificate(ctx(s), { certificateId: "cert-study-diligence" });
  eq(first.granted, true);
  eq(first.xp, 150);
  const again = await certs.claimCertificate(ctx(s), { certificateId: "cert-study-diligence" });
  eq(again.granted, false);
  eq(await balance(s), 300);
});

await check("a referral pays both accounts once", async () => {
  const a = await newStudent();
  const { code } = await referrals.myReferrals(ctx(a));
  assert(/^S2E-[A-Z0-9]{6,}$/.test(code), code);
  const b = await newStudent({ referralCode: code.toLowerCase() });
  eq(await balance(a), 150);
  eq(await balance(b), 100);
  const mine = await referrals.myReferrals(ctx(a));
  eq(mine.referrals.length, 1);
  eq(mine.referrals[0].xpEarned, 100);
  const c = await newStudent({ referralCode: "S2E-NOTREAL" });
  eq(await balance(c), 50);
});

await check("the server ranks referrers and decides who may refer", async () => {
  const a = await newStudent();
  const mine = await referrals.myReferrals(ctx(a));
  eq(mine.canRefer, true);
  await newStudent({ referralCode: mine.code });
  await newStudent({ referralCode: mine.code });
  const board = await referrals.referralBoard(ctx(a), { period: "all" });
  const row = board.find((r) => r.mine);
  eq(row.count, 2);
  eq(row.rank, 1);
  await rejects(
    () => referrals.referralBoard(ctx(null), { period: "all" }),
    "unauthenticated",
    401,
  );
  await run(
    `insert into published_state (key, value, updated_at) values ('referral-control', $1, now())
     on conflict (key) do update set value = excluded.value`,
    [JSON.stringify({ json: JSON.stringify({ blockedUserIds: [a.user.id] }) })],
  );
  invalidateCache("published:");
  eq((await referrals.myReferrals(ctx(a))).canRefer, false);
  await run(`delete from published_state where key = 'referral-control'`);
  invalidateCache("published:");
});

await check("referral admin notes persist in Postgres, expose invite code, and enforce RBAC", async () => {
  const a = await newStudent();
  const mine = await referrals.myReferrals(ctx(a));
  eq(mine.enabled, true);
  eq(mine.leaderboardVisible, true);
  assert(Array.isArray(mine.tiers) && mine.tiers.length > 0, "tiers should be returned");
  const b = await newStudent({ referralCode: mine.code });
  const list = await referrals.adminListReferrals(ctx(admin));
  const row = list.find((r) => r.referredId === b.user.id);
  assert(row, "referral row should exist");
  eq(row.referrerCode, mine.code);
  await rejects(
    () => referrals.adminSetReferralNote(ctx(null), { id: row.id, note: "nope" }),
    "unauthenticated",
    401,
  );
  await rejects(
    () => referrals.adminSetReferralNote(ctx(a), { id: row.id, note: "nope" }),
    "forbidden",
    403,
  );
  await rejects(
    () =>
      referrals.adminSetReferralNote(ctx(admin), {
        id: "00000000-0000-0000-0000-000000000000",
        note: "missing",
      }),
    "not_found",
    404,
  );
  const saved = await referrals.adminSetReferralNote(ctx(admin), {
    id: row.id,
    note: "  Verified by phone  ",
  });
  eq(saved.note, "Verified by phone");
  const reloaded = (await referrals.adminListReferrals(ctx(admin))).find((r) => r.id === row.id);
  eq(reloaded.note, "Verified by phone");
  const cleared = await referrals.adminSetReferralNote(ctx(admin), { id: row.id, note: "   " });
  eq(cleared.note, null);
});

await check("referralBoard hides rows from students when leaderboardVisible is false", async () => {
  const a = await newStudent();
  const mine = await referrals.myReferrals(ctx(a));
  await newStudent({ referralCode: mine.code });
  await run(
    `insert into published_state (key, value, updated_at) values ('referral-control', $1, now())
     on conflict (key) do update set value = excluded.value`,
    [JSON.stringify({ json: JSON.stringify({ leaderboardVisible: false }) })],
  );
  invalidateCache("published:");
  try {
    eq((await referrals.myReferrals(ctx(a))).leaderboardVisible, false);
    eq((await referrals.referralBoard(ctx(a), { period: "all" })).length, 0);
    assert(
      (await referrals.referralBoard(ctx(admin), { period: "all" })).length >= 1,
      "staff can still inspect referral board",
    );
  } finally {
    await run(`delete from published_state where key = 'referral-control'`);
    invalidateCache("published:");
  }
});

await check("referral campaign dates evaluate using Addis Ababa (UTC+3) boundaries", async () => {
  const { DEFAULT_REFERRAL_CONTROL, evaluateReferralCounting } =
    await import("@/lib/referral-control-store");
  const control = {
    ...DEFAULT_REFERRAL_CONTROL,
    campaignStart: "2026-12-01",
    campaignEnd: "2026-12-31",
  };
  // 2026-11-30T20:59:59Z == 2026-11-30 23:59:59 EAT (before start)
  eq(
    evaluateReferralCounting(
      "ref-1",
      "f1@example.com",
      "u-1",
      control,
      [],
      Date.parse("2026-11-30T20:59:59Z"),
    ).counted,
    false,
  );
  // 2026-11-30T21:00:01Z == 2026-12-01 00:00:01 EAT (inside campaign)
  eq(
    evaluateReferralCounting(
      "ref-1",
      "f1@example.com",
      "u-1",
      control,
      [],
      Date.parse("2026-11-30T21:00:01Z"),
    ).counted,
    true,
  );
  // 2026-12-31T21:00:01Z == 2027-01-01 00:00:01 EAT (after end)
  eq(
    evaluateReferralCounting(
      "ref-1",
      "f1@example.com",
      "u-1",
      control,
      [],
      Date.parse("2026-12-31T21:00:01Z"),
    ).counted,
    false,
  );
});

await check("manual XP grants are listed for admins, with the account's name", async () => {
  const s = await newStudent();
  await wallet.adminAdjustXp(ctx(admin), {
    userId: s.user.id,
    delta: 25,
    reason: "Rank reward",
    key: key(),
  });
  const grants = await wallet.adminListXpAdjustments(ctx(admin));
  const mine = grants.filter((g) => g.userId === s.user.id);
  eq(mine.length, 1);
  eq(mine[0].reason, "Rank reward");
  eq(mine[0].userName, s.user.name);
  await rejects(() => wallet.adminListXpAdjustments(ctx(s)), "forbidden", 403);
  const account = (await wallet.adminListBalances(ctx(admin))).find((x) => x.id === s.user.id);
  eq(account.name, s.user.name);
  eq(account.balance, 75);
});

await check("admin adjustments need permission and cannot go below zero", async () => {
  const s = await newStudent();
  await rejects(
    () =>
      wallet.adminAdjustXp(ctx(s), {
        userId: s.user.id,
        delta: 100000,
        reason: "Self grant attempt",
        key: key(),
      }),
    "forbidden",
    403,
  );
  await rejects(() => grant(s, -51), "insufficient_xp", 400);
  await rejects(
    () =>
      wallet.adminAdjustXp(ctx(admin), {
        userId: s.user.id,
        delta: 100000,
        reason: "Huge grant",
        key: key(),
      }),
    "bad_amount",
    400,
  );
  await rejects(
    () =>
      wallet.adminAdjustXp(ctx(admin), {
        userId: s.user.id,
        delta: 10,
        reason: "  ",
        key: key(),
      }),
    "bad_reason",
    400,
  );
  const k = key();
  await wallet.adminAdjustXp(ctx(admin), {
    userId: s.user.id,
    delta: 10,
    reason: "Manual fix",
    key: k,
  });
  await wallet.adminAdjustXp(ctx(admin), {
    userId: s.user.id,
    delta: 10,
    reason: "Manual fix",
    key: k,
  });
  eq(await balance(s), 60);
});

await check("admin-granted XP is non-withdrawable by default", async () => {
  const s = await newStudent();
  await grant(s, 1000);
  const w = await wallet.getWallet(ctx(s));
  eq(w.balance, 1050);
  eq(w.withdrawableBalance, 50);
  await rejects(() => request(s, { amountEtb: 50 }), "insufficient_withdrawable_xp", 400);
});

await check("monthly payout budget blocks over-budget requests and approvals; transaction ref stays optional", async () => {
  const s = await newStudent();
  await grantEarned(s, 5000);
  const spentRow = await q1(
    `select coalesce(sum(amount_etb), 0)::int as n from withdrawals
      where status in ('pending', 'approved', 'paid')
        and requested_at >= date_trunc('month', now())`,
  );
  const budget = (spentRow?.n ?? 0) + 60;
  await published.publish(ctx(admin), [
    {
      id: "rewards-control",
      value: JSON.stringify({ xpPerEtb: 10, monthlyBudgetEtb: budget }),
      baseRevision: (await published.getPublished())["rewards-control"]?.revision ?? 0,
    },
  ]);
  const w1 = await request(s, { amountEtb: 60 });
  eq(w1.status, "pending");
  await rejects(() => request(s, { amountEtb: 50 }), "monthly_budget_exceeded", 409);
  const paid = await payouts.adminSetWithdrawalStatus(ctx(admin), {
    ids: [w1.id],
    status: "paid",
  });
  // Transaction reference stays optional on Mark Paid.
  eq(paid.updated.length, 1);
  await published.publish(ctx(admin), [
    {
      id: "rewards-control",
      value: JSON.stringify({ xpPerEtb: 10 }),
      baseRevision: (await published.getPublished())["rewards-control"]?.revision ?? 0,
    },
  ]);
});

await check("leaderboard excludes test accounts, staff roles, and admin_adjust XP", async () => {
  const lb = await import("@/server/services/leaderboard.server");
  const student = await newStudent();
  await grantEarned(student, 200);
  const tester = await newStudent();
  await run(`update users set is_test = true where id = $1`, [tester.user.id]);
  await grantEarned(tester, 5000);
  const mgr = await newStudent();
  await run(`update users set role = 'payment_manager' where id = $1`, [mgr.user.id]);
  await grantEarned(mgr, 5000);
  const boosted = await newStudent();
  await grant(boosted, 4000);
  const board = await lb.leaderboard(ctx(student), { period: "yearly", limit: 100 });
  const ids = board.students.map((r) => r.id);
  assert(ids.includes(student.user.id), "real student appears");
  assert(!ids.includes(tester.user.id), "test account excluded");
  assert(!ids.includes(mgr.user.id), "staff role excluded");
  const boostedRow = board.students.find((r) => r.id === boosted.user.id);
  eq(boostedRow?.xp, 50, "admin_adjust XP must not inflate leaderboard rank");
});

await check("withdrawals use the rate the admin published", async () => {
  await published.publish(ctx(admin), [
    {
      id: "rewards-control",
      value: JSON.stringify({ xpPerEtb: 20 }),
      baseRevision: (await published.getPublished())["rewards-control"]?.revision ?? 0,
    },
  ]);
  const s = await newStudent();
  await grantEarned(s, 950);
  eq((await request(s)).xpDeducted, 1000);
});

await check("an expired session is no session", async () => {
  const s = await newStudent();
  assert(await resolveSession(s.token));
  await run(`update sessions set expires_at = now() - interval '1 minute' where user_id = $1`, [
    s.user.id,
  ]);
  eq(await resolveSession(s.token), null);
});

finish(t0);
