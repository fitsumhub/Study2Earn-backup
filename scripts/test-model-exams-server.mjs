/** Model exams against the real services and a throw-away database. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-model-"));
const { check, eq, rejects, finish } = makeHarness();
const assert = (await import("node:assert/strict")).default;

const users = await import("@/server/services/users.server");
const { q1, run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const published = await import("@/server/services/published.server");
const exams = await import("@/server/services/mock-exams.server");

const ctx = (user = null) => {
  resetRateLimits();
  return {
    user,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    token: null,
    origin: "http://x",
    secure: false,
  };
};
let n = 0;
async function account(role = "student") {
  n += 1;
  const { user } = await users.register(ctx(), {
    name: `User ${n}`,
    email: `user${n}@test.et`,
    password: "correct-horse-battery",
  });
  await run(`update users set role = $2 where id = $1`, [user.id, role]);
  return { ...user, role };
}
const admin = await account("admin");
const student = await account();
const model = (chapterId) => ({ courseId: "model", chapterId });
let revision = 0;
const publish = async (value) => {
  const out = await published.publish(ctx(admin), [
    { id: "model-exams", value: JSON.stringify(value), baseRevision: revision },
  ]);
  revision = out["model-exams"];
};

await check("a model exam uses the default size and time", async () => {
  const info = await exams.examInfo(ctx(student), "model", "computing");
  assert.deepEqual(info.lengths, [100]);
  eq(info.minutes, 120);
  eq(info.maxXp, 0);
  const attempt = await exams.startAttempt(ctx(student), model("computing"));
  eq(attempt.questions.length, 100);
  eq(attempt.durationSeconds, 7200);
  assert.ok(!("correctIndex" in attempt.questions[0]), "answers must stay on the server");
});

await check("a perfect score passes but pays no XP and counts toward nothing", async () => {
  const attempt = await exams.startAttempt(ctx(student), model("law"));
  const row = await q1(`select paper from mock_exam_attempts where id = $1`, [attempt.attemptId]);
  const answers = Object.fromEntries(row.paper.map((x) => [x.id, x.correctIndex]));
  await run(
    `update mock_exam_attempts set started_at = started_at - interval '600 seconds' where id = $1`,
    [attempt.attemptId],
  );
  const before = await q1(`select count(*)::int as n from xp_ledger where user_id = $1`, [
    student.id,
  ]);
  const graded = await exams.submitAttempt(ctx(student), { attemptId: attempt.attemptId, answers });
  assert.deepEqual(
    [graded.score, graded.passed, graded.xpAwarded, graded.xpReason],
    [100, true, 0, "practice"],
  );
  const after = await q1(`select count(*)::int as n from xp_ledger where user_id = $1`, [
    student.id,
  ]);
  eq(after.n, before.n);
  eq((await exams.countedAttempts(student.id)).length, 0);
});

await check("an admin sets the size and time", async () => {
  await publish({ categories: { common: { questions: 20, minutes: 15 } } });
  const attempt = await exams.startAttempt(ctx(student), model("common"));
  assert.deepEqual([attempt.questions.length, attempt.durationSeconds], [20, 900]);
});

await check("an admin can close one category, or all of them", async () => {
  await publish({ categories: { health: { enabled: false } } });
  assert.deepEqual((await exams.examInfo(ctx(student), "model", "health")).lengths, []);
  await rejects(() => exams.startAttempt(ctx(student), model("health")));
  await publish({ enabled: false });
  await rejects(() => exams.startAttempt(ctx(student), model("social-science")));
});

await check("a student cannot change the settings", async () => {
  await rejects(() =>
    published.publish(ctx(student), [{ id: "model-exams", value: "{}", baseRevision: revision }]),
  );
});

await check("signing in is required to start one", async () => {
  await publish({});
  await rejects(() => exams.startAttempt(ctx(), model("law")));
});

await check("an unknown category is refused", async () => {
  await rejects(() => exams.startAttempt(ctx(student), model("astrology")));
});

finish();
