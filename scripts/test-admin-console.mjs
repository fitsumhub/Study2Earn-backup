/**
 * What an admin does in the console must be what happens: published exam edits reach students,
 * archived exams stay archived, exports are safe, and a bank file never pays the wrong request.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.TZ = "Africa/Addis_Ababa";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-console-"));
const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();

const P = await import("@/server/services/published.server");
const exams = await import("@/server/services/mock-exams.server");
const users = await import("@/server/services/users.server");
const { q1, run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const { buildDefaultAdminExams, isBuiltInExam, mergeExamWithCourseDefaults } =
  await import("@/lib/admin-exam-data");

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    token: null,
    origin: "http://x",
    secure: false,
  };
};
const login = async (email, password) => ({
  user: (await users.login(ctx(null), { email, password })).user,
});
const admin = await login("admin@study2earn.et", "admin123");
const student = await login("selamawit@aau.edu.et", "student123");

const defaults = buildDefaultAdminExams();
const live = defaults.find((e) => e.courseId === "general-physics" && e.chapterId === "ch-1");
const own = (n, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({
    id: `own-${i + 1}`,
    question: `Admin's own physics question number ${i + 1}?`,
    options: [`Right ${i}`, `Wrong ${i} a`, `Wrong ${i} b`, `Wrong ${i} c`],
    correctIndex: 0,
    explanation: "Because the admin wrote it.",
    ...extra,
  }));
/** Publish the default list with this chapter's entry changed, the way "Save changes" does. */
const publishPhysics = async (patch) => {
  const rev = (await P.getAdminPublished(ctx(admin)))["admin.exams"]?.revision ?? 0;
  const list = defaults.map((e) => (e.id === live.id ? { ...e, ...patch } : e));
  await P.publish(ctx(admin), [
    { id: "admin.exams", baseRevision: rev, value: JSON.stringify(list) },
  ]);
};
const start = (extra = {}) =>
  exams.startAttempt(ctx(student), {
    courseId: "general-physics",
    chapterId: "ch-1",
    restart: true,
    ...extra,
  });
const info = () => exams.examInfo(ctx(student), "general-physics", "ch-1");

await check("an untouched exam keeps the built-in bank, length and time", async () => {
  await publishPhysics({});
  const i = await info();
  eq(i.handWritten, 50);
  eq(i.standard.questionsPerExam, live.questions);
  eq(i.standard.durationMinutes, live.duration);
});

await check("published question edits replace the hand-written bank for students", async () => {
  await publishPhysics({ questionBank: own(30) });
  const i = await info();
  eq(i.handWritten, 30);
  const a = await start({ questionCount: 50 });
  const builtIn = a.questions.filter((q) => q.origin === "hand-written");
  assert(builtIn.length > 0, "the paper draws from the hand-written bank");
  assert(
    builtIn.every((q) => q.question.startsWith("Admin's own physics question")),
    "every hand-written question on the paper is the admin's",
  );
  assert(!JSON.stringify(a).includes("correctIndex"), "answers stay on the server");
});

await check("a later edit applies to the next paper at once", async () => {
  await publishPhysics({ questionBank: own(30, { explanation: "Edited." }).slice(5) });
  eq((await info()).handWritten, 25);
  const a = await start({ questionCount: 50 });
  assert(!a.questions.some((q) => /number [1-5]\?$/.test(q.question)), "removed ones are gone");
});

await check("a broken question on a live exam is never served", async () => {
  await publishPhysics({
    questionBank: [
      ...own(20),
      { id: "bad", question: "No options?", options: ["Only one", ""], correctIndex: 0 },
    ],
  });
  eq((await info()).handWritten, 20);
});

await check("the published question count and time are the ones students get", async () => {
  await publishPhysics({ questions: 20, duration: 45 });
  const i = await info();
  eq(i.standard.questionsPerExam, 20);
  eq(i.standard.durationMinutes, 45);
  assert(i.lengths.includes(20));
  const a = await start();
  eq(a.questions.length, 20);
  eq(a.durationSeconds, 45 * 60);
});

await check("out-of-range numbers fall back to the course's own", async () => {
  await run(
    `update published_state set value = jsonb_set(value, '{json}', to_jsonb($1::text)),
            revision = revision + 1, updated_at = now() where key = 'admin.exams'`,
    [
      JSON.stringify(
        defaults.map((e) => (e.id === live.id ? { ...e, questions: 0, duration: 9999 } : e)),
      ),
    ],
  );
  const i = await info();
  eq(i.standard.questionsPerExam, 10);
  eq(i.standard.durationMinutes, 25);
});

await check("an archived exam is closed to students", async () => {
  await publishPhysics({ published: false, archived: true });
  await rejects(() => start(), "unpublished_exam", 404);
});

await check("a visitor's practice says it earns nothing because nobody was signed in", async () => {
  await publishPhysics({});
  const a = await exams.startAttempt(ctx(null), {
    courseId: "general-physics",
    chapterId: "ch-1",
    practice: true,
  });
  const r = await exams.submitAttempt(ctx(null), { attemptId: a.attemptId, answers: {} });
  eq(r.xpReason, "signed_out");
  eq(
    Number((await q1(`select count(*)::int as n from xp_ledger where reason = 'exam_pass'`)).n),
    0,
  );
});

await check("archiving and the edit time survive the browser's own storage", async () => {
  const at = "2026-12-28T10:00:00.000Z";
  const kept = mergeExamWithCourseDefaults({
    ...live,
    published: false,
    archived: true,
    archivedAt: at,
    updatedAt: at,
  });
  eq(kept.archived, true);
  eq(kept.archivedAt, at);
  eq(kept.updatedAt, at);
  assert(!("archived" in mergeExamWithCourseDefaults(live)), "not added to other exams");
});

await check("a damaged backup file can't break the console", async () => {
  const { adminDataFromBackup } = await import("@/lib/admin-store");
  eq(adminDataFromBackup(null), null);
  eq(adminDataFromBackup({ hello: 1 }), null);
  const d = adminDataFromBackup({
    exams: [null, { id: "X1" }, { ...live, title: "From backup" }],
    rewards: "nope",
    content: [null, { id: "b" }],
  });
  eq(d.exams.length, defaults.length, "broken entries dropped, built-in chapters kept");
  assert(d.exams.some((e) => e.title === "From backup"));
  assert(Array.isArray(d.rewards) && d.rewards.length > 0, "a list the file lacks is unchanged");
  assert(d.content.every((c) => c.id && c.name));
});

await check("only the last exam of a built-in chapter is protected from deletion", async () => {
  eq(isBuiltInExam(live, defaults), true);
  const copy = { ...live, id: "EX-9000" };
  eq(isBuiltInExam(copy, [...defaults, copy]), false);
  eq(isBuiltInExam({ id: "EX-1", courseId: "own", chapterId: "x" }, defaults), false);
});

await check("the bank batch file holds approved, unpaid bank transfers only", async () => {
  const { bankBatchRequests } = await import("@/lib/withdrawal-export");
  const w = (id, status, method = "bank") => ({ id, status, method, bankName: "CBE" });
  const ids = bankBatchRequests([
    w("pending", "pending"),
    w("approved", "approved"),
    w("paid", "paid"),
    w("rejected", "rejected"),
    w("usdt", "approved", "usdt"),
  ]).map((r) => r.id);
  eq(ids.join(","), "approved");
});

await check("a student's name can never run as a spreadsheet formula", async () => {
  const { csvCell, csvRow } = await import("@/lib/csv");
  eq(csvCell('=HYPERLINK("http://evil","x")'), `"'=HYPERLINK(""http://evil"",""x"")"`);
  eq(csvCell("@SUM(A1)"), `"'@SUM(A1)"`);
  eq(csvCell(-12.5), `"-12.5"`);
  eq(csvCell("+251911223344"), `"+251911223344"`);
  eq(csvRow(["a,b", null, 3]), `"a,b","","3"`);
});

await check("today's reading shows under today in Ethiopian time", async () => {
  const { computeAnalytics } = await import("@/lib/admin-analytics");
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const reading = {
    u1: { totalSeconds: 3600, activeDays: [today], dailySeconds: { [today]: 3600 } },
  };
  const { rows, avgStreak } = computeAnalytics("7d", [], [], reading);
  eq(rows[6].hours, 1);
  eq(rows[6].active, 1);
  eq(avgStreak, 1);
});

finish(t0);
