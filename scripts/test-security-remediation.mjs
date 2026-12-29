/**
 * The December 2026 audit findings, each checked against the real services and a throw-away
 * database: referral fraud, exam answers, the XP ledger, payouts, certificates, preview isolation,
 * two-step sign-in and AI retries.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.STAFF_2FA = "required";
process.env.APP_SECRET = "test-only-secret-for-the-security-suite-0000";

import { deepStrictEqual } from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { paidExam, publishPaidExams } from "./lib/private-bank.mjs";
import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-security-"));
const t0 = Date.now();
const { check, assert, rejects, finish } = makeHarness();
const eq = (got, want, why) => deepStrictEqual(got, want, why);

const users = await import("@/server/services/users.server");
const { q, q1, run, getDb } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const { invalidateCache } = await import("@/server/services/cache.server");
const ledger = await import("@/server/services/ledger.server");
const exams = await import("@/server/services/mock-exams.server");
const payouts = await import("@/server/services/withdrawals.server");
const referrals = await import("@/server/services/referrals.server");
const published = await import("@/server/services/published.server");
const rate = await import("@/server/services/usdt-rate.server");
const mfa = await import("@/server/auth/staff-mfa.server");
const { ctxFromRequest, requirePerm } = await import("@/server/auth/ctx.server");
const { createSession } = await import("@/server/auth/session.server");
const queue = await import("@/server/services/ai-study-queue.server");
const environment = await import("@/server/env.server");
const { RULES } = await import("@/lib/business-rules");
const { MIGRATIONS } = await import("@/server/db/migrations/index");
const { claimsOutsideAuthority, neutralCertificate } = await import("@/lib/certificate-claims");
const { CERTIFICATE_TEMPLATES } = await import("@/lib/certificate-data");

const ctx = (who, over = {}) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: over.ipHash ?? "h",
    userAgent: "t",
    token: null,
    origin: "http://x",
    secure: false,
    ...over,
  };
};
let n = 0;
async function student(extra = {}, over = {}) {
  n += 1;
  const res = await users.register(ctx(null, { ipHash: `ip-${n}`, ...over }), {
    name: `Student ${n}`,
    email: `sec${n}@test.et`,
    password: "correct-horse-battery",
    ...extra,
  });
  return { user: res.user };
}
async function staff(role) {
  const s = await student();
  await run(`update users set role = $2, email_verified = true where id = $1`, [s.user.id, role]);
  return { user: { ...s.user, role } };
}
const verify = (...who) =>
  run(`update users set email_verified = true where id = any($1::uuid[])`, [
    who.map((w) => w.user.id),
  ]);
const read = (who, minutes) =>
  run(
    `insert into reading_days (user_id, day, seconds) values ($1, (now() at time zone 'utc')::date, $2)
     on conflict (user_id, day) do update set seconds = excluded.seconds`,
    [who.user.id, minutes * 60],
  );
const balances = async (who) => ledger.balancesOf(await getDb(), who.user.id);
const total = async (who) => (await balances(who)).total;
const codeOf = async (who) => (await referrals.myReferrals(ctx(who))).code;
let ref = 0;
const give = async (who, amount, reason) =>
  ledger.credit(await getDb(), who.user.id, amount, reason, `t-${++ref}`);
const audits = (action) => q(`select * from audit_logs where action = $1 order by id`, [action]);

// ── Referrals ───────────────────────────────────────────────────────────────

await check(
  "referral: sign-up alone, or study without a confirmed email, pays nothing",
  async () => {
    const a = await student();
    await verify(a);
    const b = await student({ referralCode: await codeOf(a) });
    await referrals.settleReferral(b.user.id);
    eq(await total(a), 50);
    await read(b, 60);
    await referrals.settleReferral(b.user.id);
    eq(await total(a), 50, "unverified friend");
    await verify(b);
    await read(b, 29);
    await referrals.settleReferral(b.user.id);
    eq(await total(a), 50, "29 minutes is not enough");
    await read(b, 30);
    await referrals.settleReferral(b.user.id);
    eq(await total(a), 150);
    eq(await total(b), 100);
  },
);

await check(
  "referral: racing and repeated settlements pay once and leave one audit entry",
  async () => {
    const a = await student();
    const b = await student({ referralCode: await codeOf(a) });
    await verify(a, b);
    await read(b, 30);
    const before = (await audits("referral.reward")).length;
    await Promise.all(Array.from({ length: 8 }, () => referrals.settleReferral(b.user.id)));
    await referrals.settleReferral(b.user.id);
    eq(await total(a), 150);
    eq(await total(b), 100);
    eq((await audits("referral.reward")).length, before + 1);
  },
);

await check("referral: a second mailbox of the same person is rejected", async () => {
  const a = await student({ email: "real.person@gmail.com" });
  const b = await student({
    email: "realperson+2@googlemail.com",
    referralCode: await codeOf(a),
  });
  await verify(a, b);
  await read(b, 60);
  await referrals.settleReferral(b.user.id);
  eq(await total(a), 50);
  eq(
    (await q1(`select status from referrals where referred_id = $1`, [b.user.id])).status,
    "rejected",
  );
});

await check("referral: many invites from one address wait for staff", async () => {
  const a = await student();
  await verify(a);
  const code = await codeOf(a);
  const made = [];
  for (let i = 0; i < RULES.referralSameAddressLimit + 1; i++) {
    const b = await student({ referralCode: code }, { ipHash: "one-laptop" });
    await verify(b);
    await read(b, 30);
    made.push(b);
  }
  await referrals.settleReferral(made[0].user.id);
  eq(await total(a), 50);
  eq(
    (await q1(`select status from referrals where referred_id = $1`, [made[0].user.id])).status,
    "held",
  );
});

await check("referral: the cap stops rewards", async () => {
  const a = await student();
  await verify(a);
  const code = await codeOf(a);
  for (let i = 0; i < RULES.referralMaxPerUser; i++)
    await run(
      `insert into referrals (referrer_id, referred_id, counted, xp, status)
       values ($1, $2, true, 100, 'rewarded')`,
      [a.user.id, (await student()).user.id],
    );
  const b = await student({ referralCode: code });
  await verify(b);
  await read(b, 30);
  await referrals.settleReferral(b.user.id);
  eq(await total(a), 50);
});

// ── Exam answers ────────────────────────────────────────────────────────────

const COURSE = "general-physics";
await publishPaidExams(run, [
  paidExam(COURSE, "ch-1"),
  { ...paidExam(COURSE, "ch-2"), questionBank: [] },
]);
invalidateCache("published:");
const privateText = (value) => JSON.stringify(value).includes("private-");
const paperOf = async (id) =>
  (await q1(`select paper from mock_exam_attempts where id = $1`, [id])).paper;
const age = (id) =>
  run(
    `update mock_exam_attempts set started_at = started_at - interval '120 seconds' where id = $1`,
    [id],
  );
const start = (who, chapterId, extra = {}) =>
  exams.startAttempt(ctx(who), { courseId: COURSE, chapterId, ...extra });
const submit = (who, attemptId, answers) => exams.submitAttempt(ctx(who), { attemptId, answers });

await check("exams: the public payload and an open paper carry no answers", async () => {
  const dump = await published.getPublished();
  assert(!/correctIndex|explanation|questionBank|private-/.test(dump["admin.exams"].value));
  const s = await student();
  const a = await start(s, "ch-1");
  assert(privateText(a.questions), "a paid paper uses private questions");
  assert(!/correctIndex|explanation/.test(JSON.stringify(a)));
  assert(!/correctIndex/.test(JSON.stringify(await exams.examInfo(ctx(s), COURSE, "ch-1"))));
});

await check("exams: practice never draws from, or reveals, the paid questions", async () => {
  for (let i = 0; i < 4; i++) {
    const a = await start(null, "ch-1", { practice: true });
    assert(!privateText(await paperOf(a.attemptId)));
  }
});

await check(
  "exams: a failed paid paper hides the answers it missed; a pass shows them",
  async () => {
    const s = await student();
    const a = await start(s, "ch-1");
    const paper = await paperOf(a.attemptId);
    await age(a.attemptId);
    const failed = await submit(s, a.attemptId, { [paper[0].id]: paper[0].correctIndex });
    eq(failed.xpReason, "not_passed");
    eq(failed.answersHidden, true);
    eq(failed.questions.find((x) => x.id === paper[0].id).correctIndex, paper[0].correctIndex);
    for (const x of failed.questions.filter((x) => x.id !== paper[0].id)) {
      eq(x.correctIndex, -1);
      assert(!x.explanation.includes("defined by the test"));
    }
    const b = await start(s, "ch-1");
    const second = await paperOf(b.attemptId);
    await age(b.attemptId);
    const passed = await submit(
      s,
      b.attemptId,
      Object.fromEntries(second.map((x) => [x.id, x.correctIndex])),
    );
    assert(passed.xpAwarded > 0);
    eq(passed.answersHidden, false);
  },
);

await check(
  "exams: after the daily tries, papers become unpaid practice on open questions",
  async () => {
    const s = await student();
    for (let i = 0; i < RULES.paidExamTriesPerDay; i++) {
      const a = await start(s, "ch-1");
      await submit(s, a.attemptId, {});
    }
    const extra = await start(s, "ch-1");
    const paper = await paperOf(extra.attemptId);
    assert(!privateText(paper));
    await age(extra.attemptId);
    const r = await submit(
      s,
      extra.attemptId,
      Object.fromEntries(paper.map((x) => [x.id, x.correctIndex])),
    );
    eq(r.xpAwarded, 0);
  },
);

await check("exams: a live chapter whose questions are public pays nothing", async () => {
  const s = await student();
  const a = await start(s, "ch-2");
  const paper = await paperOf(a.attemptId);
  await age(a.attemptId);
  const r = await submit(
    s,
    a.attemptId,
    Object.fromEntries(paper.map((x) => [x.id, x.correctIndex])),
  );
  eq(r.passed, true);
  eq(r.xpAwarded, 0);
  eq(r.xpReason, "practice");
});

await check("exams: the server grades; a score or key sent by the browser is ignored", async () => {
  const s = await student();
  const a = await start(s, "ch-1");
  await age(a.attemptId);
  const r = await exams.submitAttempt(ctx(s), {
    attemptId: a.attemptId,
    answers: { bogus: 1 },
    score: 100,
    passed: true,
    xpAwarded: 9999,
  });
  eq(r.score, 0);
  eq(r.xpAwarded, 0);
});

// ── Ledger ──────────────────────────────────────────────────────────────────

await check(
  "ledger: promotional XP is spent first and spending it never touches earnings",
  async () => {
    const s = await student();
    await give(s, 1000, "admin_adjust");
    await give(s, 200, "exam_pass");
    eq(await balances(s), { total: 1250, earned: 250, promotional: 1000 });
    await give(s, -900, "redemption");
    eq(await balances(s), { total: 350, earned: 250, promotional: 100 });
    await give(s, -150, "redemption");
    eq(await balances(s), { total: 200, earned: 200, promotional: 0 });
  },
);

await check("ledger: a row cannot claim more earned XP than its amount", async () => {
  const s = await student();
  let refused = false;
  await run(
    `insert into xp_ledger (user_id, amount, reason, reference_id, withdrawable_amount)
     values ($1, 10, 'exam_pass', 'bad', 11)`,
    [s.user.id],
  ).catch(() => (refused = true));
  assert(refused);
});

/** Migration 035 on a database that stopped at 034, holding the given old rows. */
async function upgrade(rows) {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const db = await PGlite.create({ extensions: { pg_trgm } });
  for (const m of MIGRATIONS.filter((x) => x.version < 35)) await db.exec(m.sql);
  const ids = new Map();
  for (const [who] of rows) {
    if (ids.has(who)) continue;
    const r = await db.query(`insert into users (email, name) values ($1, $1) returning id`, [
      `u${who}@x.et`,
    ]);
    ids.set(who, r.rows[0].id);
  }
  for (const [who, amount, reason, withdrawable, reference, ts] of rows)
    await db.query(
      `insert into xp_ledger (user_id, amount, reason, reference_id, is_withdrawable, created_at)
       values ($1, $2, $3, $4, $5, to_timestamp($6))`,
      [ids.get(who), amount, reason, reference, withdrawable, ts],
    );
  const sums = async () =>
    (
      await db.query(
        `select user_id, sum(amount)::int as total, count(*)::int as rows from xp_ledger group by 1 order by 1`,
      )
    ).rows;
  const before = await sums();
  const m35 = MIGRATIONS.find((x) => x.version === 35);
  await db.exec(m35.sql);
  const after = await sums();
  const split = Object.fromEntries(
    (
      await db.query(
        `select user_id, sum(withdrawable_amount)::int as earned from xp_ledger group by 1`,
      )
    ).rows.map((r) => [[...ids].find(([, id]) => id === r.user_id)[0], r.earned]),
  );
  return { before, after, split, db, ids };
}

await check(
  "migration 035: totals and history stay the same for a ledger that paid out promotional XP",
  async () => {
    // Invented amounts: a large staff grant, purchases, then payouts beyond what was earned.
    const W = "welcome";
    const { before, after, split, db } = await upgrade([
      [4, 50, W, true, "signup", 1],
      [1, 50, W, true, "signup", 2],
      [5, 50, W, true, "signup", 3],
      [7, 50, W, true, "signup", 4],
      [3, 50, W, true, "signup", 5],
      [5, 20000, "admin_adjust", false, "g", 6],
      [5, -9000, "redemption", true, "r1", 7],
      [5, -700, "redemption", true, "r2", 8],
      [5, -500, "withdrawal", true, "w1", 9],
      [5, -1000, "withdrawal", true, "w2", 10],
      [5, -2000, "withdrawal", true, "w3", 11],
      [2, 50, W, true, "signup", 12],
      [6, 50, W, true, "signup", 13],
    ]);
    eq(after, before);
    eq(split, { 1: 50, 2: 50, 3: 50, 4: 50, 5: 0, 6: 50, 7: 50 });
    await db.close();
  },
);

await check(
  "migration 035: bonus spending no longer blocks earnings; refunds mirror the payout",
  async () => {
    const { before, after, split, db, ids } = await upgrade([
      ["a", 1000, "admin_adjust", false, "g", 1],
      ["a", 600, "exam_pass", true, "e", 2],
      ["a", -900, "redemption", true, "r", 3],
      ["a", -500, "withdrawal", true, "w", 4],
      ["a", 500, "withdrawal_refund", true, "w", 5],
    ]);
    eq(after, before);
    eq(split, { a: 600 });
    // A row written by the previous release after a rollback still gets a value.
    await db.query(
      `insert into xp_ledger (user_id, amount, reason, reference_id, is_withdrawable) values ($1, 40, 'reading', 'old', true)`,
      [ids.get("a")],
    );
    const r = await db.query(
      `select withdrawable_amount from xp_ledger where reference_id = 'old'`,
    );
    eq(r.rows[0].withdrawable_amount, 40);
    await db.close();
  },
);

// ── Withdrawals ─────────────────────────────────────────────────────────────

const bank = (xp) => ({
  method: "bank",
  bankId: "cbe",
  accountNumber: "1000123456789",
  accountName: "Test Student",
  amountEtb: xp / RULES.xpPerEtb,
  idempotencyKey: `w-${++ref}-0000000000`,
});

await check(
  "withdrawals: only earned XP can leave, once, and a refund restores the same kind",
  async () => {
    const admin = await staff("admin");
    const s = await student();
    await give(s, 5000, "admin_adjust");
    await rejects(() => payouts.createWithdrawal(ctx(s), bank(500)));
    await give(s, 550, "exam_pass");
    const both = await Promise.allSettled([
      payouts.createWithdrawal(ctx(s), bank(500)),
      payouts.createWithdrawal(ctx(s), bank(500)),
    ]);
    eq(both.filter((r) => r.status === "fulfilled").length, 1, "a double request pays once");
    eq((await balances(s)).earned, 100);
    const { value: w } = both.find((r) => r.status === "fulfilled");
    await payouts.adminSetWithdrawalStatus(ctx(admin), {
      ids: [w.id],
      status: "rejected",
      note: "test",
    });
    eq(await balances(s), { total: 5600, earned: 600, promotional: 5000 });
  },
);

await check("withdrawals: paid needs a real reference, one at a time, and is audited", async () => {
  const admin = await staff("admin");
  const s = await student();
  await give(s, 1100, "exam_pass");
  const a = await payouts.createWithdrawal(ctx(s), bank(500));
  const b = await payouts.createWithdrawal(ctx(s), bank(500));
  await payouts.adminSetWithdrawalStatus(ctx(admin), { ids: [a.id, b.id], status: "approved" });
  const pay = (ids, transactionReference) =>
    payouts.adminSetWithdrawalStatus(ctx(admin), { ids, status: "paid", transactionReference });
  for (const bad of [undefined, "", "x", "test", "0000", "paid"])
    await rejects(() => pay([a.id], bad), "reference_required");
  await rejects(() => pay([a.id, b.id], "FT26363ABC1"), "one_at_a_time");
  eq((await pay([a.id], "FT26363ABC1")).updated.length, 1);
  const log = await audits("withdrawal.paid");
  assert(
    log.some((l) => l.entity_id === a.id),
    "the payment is in the audit log",
  );
});

await check("withdrawals: students and other roles cannot decide them", async () => {
  const s = await student();
  for (const who of [s, await staff("editor"), await staff("content_manager")])
    await rejects(
      () => payouts.adminSetWithdrawalStatus(ctx(who), { ids: ["x"], status: "approved" }),
      "forbidden",
      403,
    );
});

await check("withdrawals: 25 USDT is the ceiling even when a setting says 40", async () => {
  eq(RULES.maxWithdrawalUsdt, 25);
  const { payoutRules } = await import("@/server/services/money-settings.server");
  await run(
    `insert into published_state (key, value) values ('rewards-control', $1::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [JSON.stringify({ json: JSON.stringify({ maxWithdrawalUsdt: 40, etbPerUsdt: 200 }) })],
  );
  invalidateCache("published:");
  const settings = await payoutRules();
  eq(settings.maxUsdt, 25);
  const s = await student();
  await give(s, 100000, "exam_pass");
  const usdt = (amountUsdt) =>
    payouts.createWithdrawal(ctx(s), {
      method: "usdt",
      binanceUid: "123456789",
      amountUsdt,
      idempotencyKey: `u-${++ref}-00000000`,
    });
  await rejects(() => usdt(26));
  await rejects(() => usdt(40));
  const w = await usdt(25);
  eq([w.amountEtb, w.amountUsdt], [5000, 25], "priced by the server at 200 ETB");
});

await check("rate: a change over 50% needs its own confirmation, on the server", async () => {
  const admin = await staff("admin");
  const set = (input) => rate.setUsdtRate(ctx(admin), input);
  await rejects(() => set({ rate: 2000, expected: 200 }), "large_rate_change", 409);
  await rejects(() => set({ rate: 50, expected: 200 }), "large_rate_change", 409);
  await rejects(() => set({ rate: 0, expected: 200 }), "bad_rate");
  eq((await set({ rate: 210, expected: 200 })).rate, 210);
  eq((await set({ rate: 500, expected: 210, confirmLarge: true })).rate, 500);
});

await check(
  "public payouts: only verified student payouts are shown, with no private data",
  async () => {
    const admin = await staff("admin");
    const pay = async (who, reference) => {
      const w = await payouts.createWithdrawal(ctx(who), bank(500));
      await payouts.adminSetWithdrawalStatus(ctx(admin), { ids: [w.id], status: "approved" });
      await payouts.adminSetWithdrawalStatus(ctx(admin), {
        ids: [w.id],
        status: "paid",
        transactionReference: reference,
      });
    };
    await run(`update withdrawals set status = 'rejected'`); // only this check's payouts count
    const real = await student();
    await give(real, 600, "exam_pass");
    const tester = await student();
    await give(tester, 600, "exam_pass");
    await run(`update users set is_test = true where id = $1`, [tester.user.id]);
    const neverStudied = await student();
    await give(neverStudied, 600, "certificate");
    await pay(real, "FT900812XYZ");
    await pay(tester, "FT900813XYZ");
    await pay(neverStudied, "FT900814XYZ");
    const rows = await payouts.recentPayouts();
    eq(rows.length, 1);
    eq(Object.keys(rows[0]).sort(), ["amount", "channel", "paidOn"]);
    eq((await q(`select id from withdrawals where status = 'paid'`)).length, 3, "history is kept");
  },
);

// ── Certificates ────────────────────────────────────────────────────────────

const OLD_CERT = {
  ...CERTIFICATE_TEMPLATES.find((c) => c.id === "cert-entrance-excellence"),
  title: "National Entrance Exam Scholar of Excellence",
  sealText: "ETHIOPIAN MOE RECOGNITION · EXCELLENCE",
  citation: "Conferred for mastery of the Ethiopian Ministry of Education guidelines.",
  categoryLabel: "National MoE Distinction",
  signatory1: {
    name: "Hon. Minister Tesfaye G.",
    title: "National Curriculum & Assessment Bureau",
  },
  signatory2: { name: "Dean K. Tilahun", title: "Academic Registrar, Study2Earn" },
};

await check("certificates: the built-in ones name nobody but Study2Earn", () => {
  for (const c of CERTIFICATE_TEMPLATES) {
    const text = [
      c.title,
      c.subtitle,
      c.citation,
      c.sealText,
      c.tier,
      c.categoryLabel,
      ...(c.skills ?? []),
    ];
    for (const t of text) assert(!claimsOutsideAuthority(t), t);
    eq(c.signatory1.name, "Study2Earn");
    eq(c.signatory2.name, "Study2Earn");
  }
});

await check(
  "certificates: a saved copy with a minister and seal is neutral when read and when saved",
  async () => {
    const bad = /Minister|MOE|MoE|Ministry|Dean |AAU|Bureau/;
    assert(!bad.test(JSON.stringify(neutralCertificate(OLD_CERT))));
    await run(
      `insert into published_state (key, value) values ('certificates', $1::jsonb)
     on conflict (key) do update set value = excluded.value`,
      [JSON.stringify({ json: JSON.stringify([OLD_CERT]) })],
    );
    invalidateCache("published:");
    const shown = (await published.getPublished()).certificates;
    assert(!bad.test(shown.value), shown.value);
    await published.publish(ctx(await staff("admin")), [
      { id: "certificates", value: JSON.stringify([OLD_CERT]), baseRevision: shown.revision },
    ]);
    const row = await q1(`select value from published_state where key = 'certificates'`);
    assert(!bad.test(row.value.json));
  },
);

// ── Preview isolation ───────────────────────────────────────────────────────

await check("preview: refuses to open without its own database, and never the live one", () => {
  const LIVE =
    "postgresql://postgres.abcdefghijklmnopqrst:pw@aws-0-eu.pooler.supabase.com:6543/postgres";
  const names = [
    "VERCEL",
    "VERCEL_ENV",
    "S2E_DB",
    "DATABASE_URL",
    "POSTGRES_URL",
    "PREVIEW_DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
  ];
  const saved = Object.fromEntries(names.map((k) => [k, process.env[k]]));
  const set = (o) => {
    for (const k of names) delete process.env[k];
    Object.assign(process.env, o);
  };
  const refused = (o) => {
    set(o);
    try {
      environment.databaseUrl();
      return null;
    } catch (e) {
      return e;
    }
  };
  try {
    const preview = { VERCEL: "1", VERCEL_ENV: "preview", POSTGRES_URL: LIVE };
    const e = refused(preview);
    eq(e?.code, "preview_db_not_isolated");
    assert(!String(e.message).includes("pw@"), "no credentials in the message");
    // The same project by its direct host, another port and user.
    eq(
      refused({
        ...preview,
        PREVIEW_DATABASE_URL:
          "postgresql://postgres:other@db.abcdefghijklmnopqrst.supabase.co:5432/postgres",
      })?.code,
      "preview_db_not_isolated",
    );
    const own = "postgresql://postgres:x@db.zzzzzzzzzzzzzzzzzzzz.supabase.co:5432/postgres";
    eq(refused({ ...preview, PREVIEW_DATABASE_URL: own }), null);
    eq(environment.databaseUrl(), own);
    set({ VERCEL: "1", VERCEL_ENV: "production", DATABASE_URL: LIVE });
    eq(environment.databaseUrl(), LIVE, "production is unchanged");
  } finally {
    for (const [k, v] of Object.entries(saved))
      v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
});

// ── Two-step sign-in ────────────────────────────────────────────────────────

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const unbase32 = (s) => {
  const bits = [...s].map((c) => B32.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
};
const request = async (token, cookie) => {
  const c = await ctxFromRequest(
    new Request("http://x/admin", {
      headers: { cookie: `s2e_session=${token}${cookie ? `; ${mfa.MFA_COOKIE}=${cookie}` : ""}` },
    }),
  );
  return c;
};

await check("2FA: codes match the RFC 6238 test values", () => {
  const secret = Buffer.from("12345678901234567890");
  eq(mfa.totp(secret, Math.floor(59 / 30)), "287082");
  eq(mfa.totp(secret, Math.floor(1111111109 / 30)), "081804");
  eq(mfa.totp(secret, Math.floor(20000000000 / 30)), "353130");
});

await check(
  "2FA: a password alone gives staff no staff rights; setup, replay, lockout and reset",
  async () => {
    const boss = await staff("superadmin");
    const { token } = await createSession(boss.user.id, { role: "superadmin" });
    let c = await request(token);
    eq(c.user.role, "student");
    eq(c.user.staffMfa, { role: "superadmin", enrolled: false });
    await rejects(async () => requirePerm(c, "payments.manage"), "mfa_required", 403);
    await rejects(() => payouts.adminListWithdrawals(c));
    await rejects(() => mfa.resetStaffMfa(c, boss.user.id), "forbidden");

    const { secret } = await mfa.startStaffMfa(c);
    const stored = await q1(`select * from user_mfa where user_id = $1`, [boss.user.id]);
    assert(!stored.secret_cipher.includes(secret), "the secret is not stored in the clear");
    const code = (offset = 0) => mfa.totp(unbase32(secret), mfa.currentStep() + offset);
    await rejects(() => mfa.confirmStaffMfa(c, "000000"), "bad_code");
    const done = await mfa.confirmStaffMfa(c, code());
    eq(done.recoveryCodes.length, 8);
    assert(
      !JSON.stringify(
        await q1(`select recovery_hashes from user_mfa where user_id = $1`, [boss.user.id]),
      ).includes(done.recoveryCodes[0]),
    );
    c = await request(token, done.cookie);
    eq(c.user.role, "superadmin");
    requirePerm(c, "payments.manage");

    // The pass belongs to that sign-in only.
    const second = await createSession(boss.user.id, { role: "superadmin" });
    const other = await request(second.token, done.cookie);
    eq(other.user.role, "student");
    eq(other.user.staffMfa.enrolled, true);
    await rejects(() => mfa.startStaffMfa(other), "mfa_enabled");
    await rejects(() => mfa.verifyStaffMfa(other, code()), "bad_code"); // already used
    await mfa.verifyStaffMfa(other, done.recoveryCodes[0].toLowerCase());
    await rejects(() => mfa.verifyStaffMfa(other, done.recoveryCodes[0]), "bad_code"); // used once
    for (let i = 0; i < 3; i++)
      await rejects(() => mfa.verifyStaffMfa(other, "000000"), "bad_code");
    await rejects(() => mfa.verifyStaffMfa(other, "000000"), "locked", 429);
    await rejects(() => mfa.verifyStaffMfa(other, done.recoveryCodes[1]), "locked", 429);

    await mfa.resetStaffMfa(c, boss.user.id);
    const { token: fresh } = await createSession(boss.user.id, { role: "superadmin" });
    eq((await request(fresh, done.cookie)).user.staffMfa, { role: "superadmin", enrolled: false });
    for (const action of [
      "auth.2fa_enabled",
      "auth.2fa_failed",
      "auth.2fa_locked",
      "auth.2fa_reset",
    ])
      assert((await audits(action)).length > 0, action);
  },
);

await check("2FA: students are not asked", async () => {
  const s = await student();
  const { token } = await createSession(s.user.id);
  const c = await request(token);
  eq(c.user.role, "student");
  eq(c.user.staffMfa, undefined);
});

// ── AI retries ──────────────────────────────────────────────────────────────

const job = async (over = {}) => {
  const s = await student();
  const id = `job-${++ref}`;
  const j = { status: "queued", retry: 0, next: null, locked: null, by: null, ...over };
  await run(
    `insert into ai_study_jobs (id, user_id, fingerprint, file_name, file_size, status, stage, retry_count, next_retry_at, locked_at, locked_by)
     values ($1, $2, $1, 'a.pdf', 1, $3, 'queued', $4, now() + $5::interval, now() + $6::interval, $7)`,
    [id, s.user.id, j.status, j.retry, j.next, j.locked, j.by],
  );
  return id;
};

await check("AI queue: one worker gets a job, waits are respected, and retries end", async () => {
  await run(`delete from ai_study_jobs`);
  const due = await job();
  await job({ next: "10 minutes" });
  await job({ retry: queue.MAX_JOB_RETRIES });
  const got = (await Promise.all([1, 2, 3, 4].map(() => queue.claimNextQueuedJob()))).filter(
    Boolean,
  );
  eq(
    got.map((g) => g.id),
    [due],
  );
  const dead = await job({ status: "running", locked: "-20 minutes", by: "gone" });
  eq((await queue.claimNextQueuedJob()).id, dead, "a killed run is picked up again");
  eq(await queue.claimNextQueuedJob(), null);
  eq([...queue.RETRY_BACKOFF_MINUTES], [2, 5, 15, 30, 60]);
});

await check(
  "AI queue: the health report counts overdue work and says if the schedule can run",
  async () => {
    await run(`delete from ai_study_jobs`);
    await job({ next: "-2 hours" });
    delete process.env.CRON_SECRET;
    const off = await queue.aiQueueHealth();
    eq([off.retryReady, off.waiting, off.overdue], [false, 1, 1]);
    process.env.CRON_SECRET = "0123456789abcdef0123";
    const on = await queue.aiQueueHealth();
    eq(on.retryReady, true);
    assert(!JSON.stringify(on).includes("0123456789"));
    delete process.env.CRON_SECRET;
  },
);

finish(t0);
