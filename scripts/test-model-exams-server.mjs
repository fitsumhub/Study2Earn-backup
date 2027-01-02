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
const { examCourses } = await import("@/lib/exam-data");
const { examKey } = await import("@/lib/exam-access");
const { coursesInModelCategory, getModelCategory } = await import("@/lib/model-exams");

/** Every chapter of every course, as a live key. */
const allSittingKeys = () =>
  new Set(examCourses.flatMap((c) => c.chapters.map((ch) => examKey(c.id, ch.id))));
/** Publish exactly these sittings. Every other sitting is a draft, as the admin list says. */
async function setLiveSittings(keys) {
  const list = examCourses.flatMap((c) =>
    c.chapters.map((ch) => ({
      courseId: c.id,
      chapterId: ch.id,
      published: keys.has(examKey(c.id, ch.id)),
    })),
  );
  await run(
    `insert into published_state (key, value) values ('admin.exams', $1::jsonb)
     on conflict (key) do update
       set value = excluded.value, revision = published_state.revision + 1, updated_at = now()`,
    [JSON.stringify({ json: JSON.stringify(list) })],
  );
}
const sittingKeysOf = (categoryId) =>
  coursesInModelCategory(getModelCategory(categoryId)).flatMap((c) =>
    c.chapters.map((ch) => examKey(c.id, ch.id)),
  );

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
const student2 = await account();
const model = (paperId) => ({ courseId: "model", chapterId: paperId });
let revision = 0;
const publish = async (value) => {
  const out = await published.publish(ctx(admin), [
    { id: "model-exams", value: JSON.stringify(value), baseRevision: revision },
  ]);
  revision = out["model-exams"];
};

/** The catalog as a given user sees it, and one category's papers from it. */
const catalog = async (user = null) => exams.modelCatalog(ctx(user));
const papersOf = (cat, categoryId) => cat.categories.find((c) => c.id === categoryId).papers;
const paperAt = async (categoryId, index = 0, user = student) =>
  papersOf(await catalog(user), categoryId)[index];

// Every sitting published, as a live school would have. The checks at the end draft some of them.
await setLiveSittings(allSittingKeys());

await check("the catalog lists every category with its papers, and no answers", async () => {
  const cat = await catalog(student);
  assert.deepEqual(
    cat.categories.map((c) => c.id),
    ["natural-science", "social-science", "common", "computing", "business", "law", "health"],
  );
  // Freshman banks carry no year: one fixed paper, labelled without a year.
  const natural = papersOf(cat, "natural-science");
  assert.deepEqual(
    natural.map((p) => [p.id, p.year, p.label, p.questionCount, p.minutes]),
    [["natural-science-model-1", null, "Model I", 50, 60]],
  );
  // Exit banks carry years: papers newest first, and each paper has its year.
  const years = papersOf(cat, "computing").map((p) => p.year);
  assert.ok(years.length > 0 && years.every((y) => typeof y === "number"));
  assert.deepEqual(
    years,
    [...years].sort((a, b) => b - a),
  );
  assert.ok(!/correctIndex|explanation|questionIds/.test(JSON.stringify(cat)), "answers stay here");
  assert.equal(papersOf(cat, "computing")[0].you, null, "never tried: no result yet");
  // A category that is closed is still listed, with open false, so the page can say so.
  assert.equal(cat.categories.find((c) => c.id === "health").open, true);
});

await check("a paper starts with its own questions, length and time", async () => {
  const paper = await paperAt("law", 0);
  const attempt = await exams.startAttempt(ctx(student), model(paper.id));
  eq(attempt.questions.length, paper.questionCount);
  eq(attempt.durationSeconds, paper.minutes * 60);
  assert.ok(!("correctIndex" in attempt.questions[0]), "answers must stay on the server");
  const info = await exams.examInfo(ctx(student), "model", paper.id);
  assert.deepEqual(info.lengths, [paper.questionCount]);
  eq(info.minutes, paper.minutes);
  eq(info.maxXp, 0);
});

await check("every student gets the same questions in the same order", async () => {
  const paper = await paperAt("law", 0);
  const other = await exams.startAttempt(ctx(student2), model(paper.id));
  // `student` already has this paper open from the check above, so the same attempt comes back.
  const mine = await exams.startAttempt(ctx(student), model(paper.id));
  assert.deepEqual(
    other.questions.map((q) => q.id),
    mine.questions.map((q) => q.id),
  );
  assert.ok(
    other.questions.some(
      (q, i) => JSON.stringify(q.options) !== JSON.stringify(mine.questions[i].options),
    ),
    "the options are shuffled between attempts",
  );
});

await check("a perfect paper passes, pays no XP, and counts toward nothing", async () => {
  const paper = await paperAt("computing", 0);
  const attempt = await exams.startAttempt(ctx(student), model(paper.id));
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
  // The catalog now shows the student's own result on that paper, and only that.
  const mine = await paperAt("computing", 0);
  assert.deepEqual(mine.you, { attempts: 1, best: 100, passed: true });
  assert.ok(mine.community.attempts >= 1 && mine.community.passed >= 1);
});

await check("a failed paper is recorded as not passed", async () => {
  const paper = await paperAt("business", 0, student2);
  const attempt = await exams.startAttempt(ctx(student2), model(paper.id));
  const graded = await exams.submitAttempt(ctx(student2), {
    attemptId: attempt.attemptId,
    answers: {},
  });
  assert.deepEqual([graded.passed, graded.xpAwarded, graded.xpReason], [false, 0, "practice"]);
  const mine = await paperAt("business", 0, student2);
  assert.equal(mine.you.passed, false);
  eq(mine.you.attempts, 1);
});

await check("a passed paper can be taken again", async () => {
  const paper = await paperAt("computing", 0);
  const again = await exams.startAttempt(ctx(student), model(paper.id));
  assert.ok(again.attemptId);
  eq(again.questions.length, paper.questionCount);
});

await check("an admin sets the size and time of the freshman papers", async () => {
  await publish({ categories: { common: { questions: 20, minutes: 15 } } });
  const attempt = await exams.startAttempt(ctx(student2), model("common-model-1"));
  assert.deepEqual([attempt.questions.length, attempt.durationSeconds], [20, 900]);
  await publish({});
});

await check("an admin can close one category, or all of them", async () => {
  await publish({ categories: { health: { enabled: false } } });
  const cat = await catalog(student);
  assert.equal(cat.categories.find((c) => c.id === "health").open, false);
  const health = papersOf(cat, "health")[0];
  assert.deepEqual((await exams.examInfo(ctx(student), "model", health.id)).lengths, []);
  await rejects(() => exams.startAttempt(ctx(student), model(health.id)));
  await publish({ enabled: false });
  await rejects(() => exams.startAttempt(ctx(student), model("social-science-model-1")));
  await publish({});
});

await check("a student cannot change the settings", async () => {
  await rejects(() =>
    published.publish(ctx(student), [{ id: "model-exams", value: "{}", baseRevision: revision }]),
  );
});

await check("signing in is required to start a paper", async () => {
  await publish({});
  const paper = await paperAt("law", 0);
  await rejects(() => exams.startAttempt(ctx(), model(paper.id)));
});

await check("a paper is built only from published sittings: drafts never reach a student", async () => {
  const computingBefore = papersOf(await catalog(student), "computing")[0];
  assert.ok(computingBefore, "with every sitting live, computing has papers");
  // Draft every computing sitting, leaving the rest live.
  const drafts = new Set(sittingKeysOf("computing"));
  await setLiveSittings(new Set([...allSittingKeys()].filter((k) => !drafts.has(k))));
  const cat = await catalog(student);
  const computing = cat.categories.find((c) => c.id === "computing");
  assert.deepEqual(computing.papers, [], "no paper is built from draft sittings");
  assert.equal(computing.open, false);
  assert.equal(computing.publishedSittings, 0, "the admin sees that nothing is published");
  // A paper id that existed before must not start now, even though the student knows it.
  await rejects(() => exams.startAttempt(ctx(student), model(computingBefore.id)));
  await rejects(() => exams.examInfo(ctx(student), "model", computingBefore.id));
  await setLiveSittings(allSittingKeys());
});

await check("a category with only some sittings published builds papers from those only", async () => {
  const keys = sittingKeysOf("computing");
  const keep = keys[0];
  const [courseId, chapterId] = [keep.split(":")[0], keep.split(":").slice(1).join(":")];
  const chapterYear = examCourses
    .find((c) => c.id === courseId)
    .chapters.find((ch) => ch.id === chapterId).yearEc;
  const live = new Set([...allSittingKeys()].filter((k) => !keys.includes(k)));
  live.add(keep);
  await setLiveSittings(live);
  const computing = (await catalog(student)).categories.find((c) => c.id === "computing");
  assert.ok(computing.papers.length >= 1, "one published sitting still makes papers");
  assert.equal(computing.publishedSittings, 1);
  assert.ok(
    computing.papers.every((p) => p.year === chapterYear),
    "every paper comes from the one published year",
  );
  await setLiveSittings(allSittingKeys());
});

await check("a freshman category with no published sittings shows no paper", async () => {
  const live = new Set([...allSittingKeys()].filter((k) => !sittingKeysOf("natural-science").includes(k)));
  await setLiveSittings(live);
  const natural = (await catalog(student)).categories.find((c) => c.id === "natural-science");
  assert.deepEqual(natural.papers, []);
  assert.equal(natural.open, false);
  await setLiveSittings(allSittingKeys());
});

await check("an unknown paper, or an old category link, is refused", async () => {
  await rejects(() => exams.startAttempt(ctx(student), model("astrology-model-1")));
  await rejects(() => exams.startAttempt(ctx(student), model("computing-2099-model-1")));
  // Before papers, the exam was keyed by its category: that id is not a paper now.
  await rejects(() => exams.startAttempt(ctx(student), model("computing")));
});

finish();
