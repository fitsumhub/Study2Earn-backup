/**
 * Mock-exam rules: paper lengths and timing, drawing and resuming papers, scoring, XP and the
 * attempt history, and the independent answer checker, over the real chapter pools of all 16
 * freshman courses.
 *
 * Usage:
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-exam-paper.mjs
 */

import { strict as assert } from "node:assert";

// Browser storage stand-in, installed before the progress module is loaded.
const storage = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};
globalThis.dispatchEvent = () => true;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};

const { examCourses } = await import("@/lib/exam-data");
const {
  drawPaper,
  examMinutesFor,
  EXTENDED_PAPER,
  isValidPaper,
  LONGEST_PAPER,
  paperLengths,
  poolFingerprint,
  restorePaper,
  scorePaper,
} = await import("@/lib/exam-paper");
const {
  combineQuestionPool,
  isIndependentlyChecked,
  loadGeneratedChapter,
  QUESTIONS_PER_CHAPTER,
  verifyQuestion,
} = await import("@/lib/question-gen");
const { getCachedChapterQuestions, loadCourseExamBank } = await import("@/lib/exam-banks/loader");
const {
  calculateExamXp,
  readExamAttempts,
  readExamTotals,
  recordExamAttempt,
  resetExamProgressForTests,
} = await import("@/hooks/use-exam-progress");

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push([true, name]);
    console.log(`  ✓ ${name}`);
  } catch (error) {
    results.push([false, name]);
    console.log(
      `  ✗ ${name}\n      ${String(error?.message ?? error)
        .split("\n")
        .join("\n      ")}`,
    );
  }
}

const freshman = examCourses.filter((c) => !c.id.startsWith("exit-"));

/** The pool a student is served for a chapter: hand-written first, then generated, ≤ 1,000. */
async function chapterPool(courseId, chapterId) {
  await loadCourseExamBank(courseId);
  const handWritten = getCachedChapterQuestions(courseId, chapterId) ?? [];
  const generated = (await loadGeneratedChapter(courseId, chapterId)) ?? [];
  return { handWritten, generated, pool: combineQuestionPool(handWritten, generated) };
}

const correctText = (q) => q.options[q.correctIndex];

console.log("\nPaper lengths and timing");

await test("16 freshman courses are offered", () => {
  assert.equal(freshman.length, 16);
});

await test("lengths: the course's standard paper, 25 and 50 for a full pool", () => {
  for (const course of freshman) {
    assert.deepEqual(paperLengths(course, 1000), [course.questionsPerExam, 25, 50]);
  }
});

await test("lengths never exceed the pool", () => {
  const course = { questionsPerExam: 10, durationMinutes: 30 };
  assert.deepEqual(paperLengths(course, 30), [10, 25, 30]);
  assert.deepEqual(paperLengths(course, 12), [10, 12]);
  assert.deepEqual(paperLengths(course, 8), [8]);
  assert.deepEqual(paperLengths(course, 0), []);
  assert.equal(LONGEST_PAPER, 50);
  assert.equal(EXTENDED_PAPER, 25);
});

await test("timing: the standard paper keeps its set time, longer papers keep the same pace", () => {
  for (const course of freshman) {
    const pace = course.durationMinutes / course.questionsPerExam;
    assert.equal(examMinutesFor(course, course.questionsPerExam), course.durationMinutes);
    assert.equal(examMinutesFor(course, 25), Math.ceil(25 * pace));
    assert.equal(examMinutesFor(course, 50), Math.ceil(50 * pace));
    assert.ok(examMinutesFor(course, 50) >= examMinutesFor(course, 25));
  }
  const anthropology = freshman.find((c) => c.id === "anthropology");
  assert.equal(examMinutesFor(anthropology, 8), 20);
  assert.equal(examMinutesFor(anthropology, 25), 63);
  assert.equal(examMinutesFor(anthropology, 50), 125);
});

console.log("\nChapter pools (every chapter of all 16 freshman courses)");

const pools = [];
const positions = [0, 0, 0, 0];
let papersDrawn = 0;

await test("every chapter has a pool of 1 to 1,000 questions, hand-written first", async () => {
  for (const course of freshman) {
    for (const chapter of course.chapters) {
      const { handWritten, generated, pool } = await chapterPool(course.id, chapter.id);
      const label = `${course.id}/${chapter.id}`;
      assert.ok(pool.length > 0, `${label}: empty pool`);
      assert.ok(pool.length <= QUESTIONS_PER_CHAPTER, `${label}: ${pool.length} questions`);
      assert.ok(handWritten.length > 0, `${label}: no hand-written questions`);
      pool.slice(0, handWritten.length).forEach((q, i) => assert.equal(q.id, handWritten[i].id));
      pools.push({
        course,
        chapter,
        pool,
        handWritten: handWritten.length,
        generated: generated.length,
      });
    }
  }
  assert.equal(pools.length, 102);
});

await test("no pool repeats a question: ids, stem + answer, and stem + options are all unique", () => {
  let sharedStems = 0;
  for (const { course, chapter, pool } of pools) {
    const where = `${course.id}/${chapter.id}`;
    const ids = new Set(pool.map((q) => q.id));
    assert.equal(ids.size, pool.length, `${where}: repeated id`);
    // Case is kept: "a TT plant" and "a Tt plant" are different questions.
    const stem = (q) => q.question.trim().replace(/\s+/g, " ");
    const withAnswer = new Set(pool.map((q) => `${stem(q)}||${correctText(q).trim()}`));
    assert.equal(withAnswer.size, pool.length, `${where}: same stem and answer twice`);
    const withOptions = new Set(
      pool.map(
        (q) =>
          `${stem(q)}||${[...q.options]
            .map((o) => o.trim())
            .sort()
            .join("|")}`,
      ),
    );
    assert.equal(withOptions.size, pool.length, `${where}: same stem and options twice`);
    // A shared stem ("Which of these is a pull factor?") is allowed only with a different answer.
    sharedStems += pool.length - new Set(pool.map(stem)).size;
  }
  console.log(
    `      ${sharedStems} questions share a stem with another (each has a different answer)`,
  );
});

await test("every question has 4 distinct options, one valid answer and an explanation", () => {
  for (const { course, chapter, pool } of pools) {
    for (const q of pool) {
      const where = `${course.id}/${chapter.id} ${q.id}`;
      assert.equal(q.options.length, 4, `${where}: ${q.options.length} options`);
      assert.equal(
        // Case matters: "TT" and "tt" are different genotypes.
        new Set(q.options.map((o) => o.trim())).size,
        4,
        `${where}: repeated option`,
      );
      assert.ok(
        q.correctIndex >= 0 && q.correctIndex < 4,
        `${where}: answer index ${q.correctIndex}`,
      );
      assert.ok(q.explanation?.trim().length > 0, `${where}: no explanation`);
    }
  }
});

await test("papers of every offered length: right size, no repeats, answers kept, options shuffled", () => {
  for (const { course, chapter, pool } of pools) {
    const byId = new Map(pool.map((q) => [q.id, q]));
    for (const length of paperLengths(course, pool.length)) {
      for (let s = 1; s <= 6; s += 1) {
        const seed = 1000 * s + length;
        const paper = drawPaper(pool, length, seed);
        papersDrawn += 1;
        const where = `${course.id}/${chapter.id} length ${length} seed ${seed}`;
        assert.equal(paper.length, Math.min(length, pool.length), where);
        assert.equal(
          new Set(paper.map((q) => q.id)).size,
          paper.length,
          `${where}: repeated question`,
        );
        assert.ok(isValidPaper(paper), `${where}: invalid paper`);
        for (const q of paper) {
          const original = byId.get(q.id);
          assert.ok(original, `${where}: ${q.id} is not in the pool`);
          assert.equal(
            correctText(q),
            correctText(original),
            `${where}: answer changed for ${q.id}`,
          );
          assert.deepEqual(
            [...q.options].sort(),
            [...original.options].sort(),
            `${where}: options changed`,
          );
          positions[q.correctIndex] += 1;
        }
      }
    }
  }
});

await test("answers are spread evenly over A, B, C and D on served papers (each 22–28%)", () => {
  const total = positions.reduce((a, b) => a + b, 0);
  const shares = positions.map((n) => (100 * n) / total);
  console.log(
    `      ${papersDrawn} papers, ${total} questions: ${shares.map((s, i) => `${"ABCD"[i]} ${s.toFixed(1)}%`).join(", ")}`,
  );
  for (const share of shares) assert.ok(share > 22 && share < 28, `share ${share.toFixed(1)}%`);
});

await test("the same seed draws the same paper; different seeds draw different papers", () => {
  const { pool } = pools.find((p) => p.course.id === "general-physics" && p.chapter.id === "ch-1");
  const a = drawPaper(pool, 25, 4242);
  const b = drawPaper(pool, 25, 4242);
  const c = drawPaper(pool, 25, 4243);
  assert.deepEqual(a, b);
  assert.notDeepEqual(
    a.map((q) => q.id),
    c.map((q) => q.id),
  );
});

await test("hand-written questions are marked as such; only generated calculations can be marked checked", () => {
  for (const { pool } of pools.slice(0, 20)) {
    const paper = drawPaper(pool, 50, 77, isIndependentlyChecked);
    for (const q of paper) {
      const original = pool.find((p) => p.id === q.id);
      assert.equal(q.origin, "source" in original ? "generated" : "hand-written");
      if (q.checked) assert.equal(original.source, "calc");
    }
  }
});

console.log("\nResuming a saved attempt");

const sample = pools.find((p) => p.course.id === "anthropology" && p.chapter.id === "ch-3");

await test("an attempt saved with its paper gets exactly that paper back", () => {
  const paper = drawPaper(sample.pool, 25, 99);
  const restored = restorePaper(
    { attemptSeed: 99, questionCount: 25, answers: {}, paper, poolVersion: "anything" },
    [],
    8,
  );
  assert.equal(restored.ok, true);
  assert.equal(restored.from, "snapshot");
  assert.deepEqual(restored.paper, paper);
});

await test("an attempt saved with the pool's fingerprint is rebuilt from its seed", () => {
  const paper = drawPaper(sample.pool, 25, 1234);
  const restored = restorePaper(
    {
      attemptSeed: 1234,
      questionCount: 25,
      answers: { [paper[0].id]: 1 },
      poolVersion: poolFingerprint(sample.pool),
    },
    sample.pool,
    8,
  );
  assert.equal(restored.ok, true);
  assert.equal(restored.from, "seed");
  assert.deepEqual(restored.paper, paper);
});

await test("a changed question bank is reported instead of giving the attempt new questions", () => {
  const changedPool = [...sample.pool];
  changedPool[3] = { ...changedPool[3], question: `${changedPool[3].question} (edited)` };
  assert.notEqual(poolFingerprint(changedPool), poolFingerprint(sample.pool));
  const restored = restorePaper(
    { attemptSeed: 5, questionCount: 25, answers: {}, poolVersion: poolFingerprint(sample.pool) },
    changedPool,
    8,
  );
  assert.deepEqual(restored, { ok: false, reason: "changed" });
});

await test("older attempts without a fingerprint: kept only when every answered question is still on the paper", () => {
  const paper = drawPaper(sample.pool, 8, 55);
  const kept = restorePaper(
    { attemptSeed: 55, answers: { [paper[0].id]: 0, [paper[1].id]: 2 } },
    sample.pool,
    8,
  );
  assert.equal(kept.ok, true);
  assert.deepEqual(kept.paper, paper);
  const lost = restorePaper({ attemptSeed: 55, answers: { "not-on-paper": 1 } }, sample.pool, 8);
  assert.deepEqual(lost, { ok: false, reason: "changed" });
  assert.deepEqual(restorePaper({ attemptSeed: 1, answers: {} }, [], 8), {
    ok: false,
    reason: "empty",
  });
});

await test("broken saved papers are rejected", () => {
  const paper = drawPaper(sample.pool, 8, 3);
  assert.equal(isValidPaper([]), false);
  assert.equal(isValidPaper(null), false);
  assert.equal(isValidPaper([paper[0], paper[0]]), false);
  assert.equal(isValidPaper([{ ...paper[0], correctIndex: 9 }]), false);
  assert.equal(isValidPaper([{ ...paper[0], options: [1, 2, 3, 4] }]), false);
  assert.equal(isValidPaper(paper), true);
});

console.log("\nScoring");

await test("only answers equal to the correct option count; unanswered questions count as wrong", () => {
  const paper = drawPaper(sample.pool, 8, 8);
  const allRight = Object.fromEntries(paper.map((q) => [q.id, q.correctIndex]));
  assert.deepEqual(scorePaper(paper, allRight), { correct: 8, total: 8, percent: 100 });
  const allWrong = Object.fromEntries(paper.map((q) => [q.id, (q.correctIndex + 1) % 4]));
  assert.deepEqual(scorePaper(paper, allWrong), { correct: 0, total: 8, percent: 0 });
  const three = Object.fromEntries(paper.slice(0, 3).map((q) => [q.id, q.correctIndex]));
  assert.deepEqual(scorePaper(paper, three), { correct: 3, total: 8, percent: 38 });
  assert.deepEqual(scorePaper([], {}), { correct: 0, total: 0, percent: 0 });
  const twoOfThree = paper.slice(0, 3);
  const two = Object.fromEntries(twoOfThree.slice(0, 2).map((q) => [q.id, q.correctIndex]));
  assert.equal(scorePaper(twoOfThree, two).percent, 67);
});

console.log("\nXP and the attempt history");

await test("XP rule: a chapter's first pass pays 5 XP per 10% + 25; fails and retakes pay 0", () => {
  assert.equal(calculateExamXp(100, true), 75);
  assert.equal(calculateExamXp(100, false), 0);
  assert.equal(calculateExamXp(60, true), 55);
  assert.equal(calculateExamXp(50, true), 0);
  assert.equal(calculateExamXp(0, false), 0);
});

// The server pays the XP (scripts/test-money.mjs); this device's history only records it.
await test("the history keeps the XP the server paid; a retake it paid 0 for stays 0", () => {
  storage.clear();
  assert.deepEqual(recordExamAttempt("anthropology", "ch-1", 80, true, "a-1", 65), {
    duplicate: false,
  });
  assert.deepEqual(recordExamAttempt("anthropology", "ch-1", 90, true, "a-2", 0), {
    duplicate: false,
  });
  assert.deepEqual(readExamTotals(), { xp: 65, attempts: 2 });
});

await test("the same attempt shown twice (e.g. two tabs) is recorded once", () => {
  storage.clear();
  resetExamProgressForTests();
  assert.equal(recordExamAttempt("anthropology", "ch-2", 70, true, "same", 60).duplicate, false);
  assert.equal(recordExamAttempt("anthropology", "ch-2", 70, true, "same", 60).duplicate, true);
  assert.equal(readExamAttempts().length, 1);
  assert.deepEqual(readExamTotals(), { xp: 60, attempts: 1 });
});

await test("an attempt the server paid nothing for is recorded with 0 XP", () => {
  storage.clear();
  recordExamAttempt("anthropology", "ch-3", 100, false, "withheld", 0);
  assert.equal(readExamAttempts()[0].xp, 0);
});

await test("attempts beyond the 50 kept in the history still count in the XP total", () => {
  storage.clear();
  resetExamProgressForTests();
  let earned = 0;
  for (let i = 0; i < 55; i += 1) {
    const chapter = `ch-${(i % 6) + 1}`;
    const xp = i % 3 === 0 ? 0 : 40 + (i % 7) * 5;
    recordExamAttempt("anthropology", chapter, 40 + (i % 7) * 10, i % 2 === 0, `s${i}`, xp);
    earned += xp;
  }
  assert.equal(readExamAttempts().length, 50);
  assert.deepEqual(readExamTotals(), { xp: earned, attempts: 55 });
});

await test("browser-edited storage is ignored: totals come only from the server-backed history", () => {
  storage.clear();
  resetExamProgressForTests();
  localStorage.setItem(
    "study2earn-exam-attempts",
    JSON.stringify([
      { id: "x", courseId: "anthropology", chapterId: "ch-1", score: 100, xp: 999999, passed: true },
    ]),
  );
  localStorage.setItem(
    "study2earn-exam-attempts-archive",
    JSON.stringify({ attempts: 1, xp: 99999 }),
  );
  assert.deepEqual(readExamTotals(), { xp: 0, attempts: 0 });
  assert.equal(readExamAttempts().length, 0);
});

await test("one recorded attempt can never pay more XP than the per-attempt maximum", () => {
  storage.clear();
  resetExamProgressForTests();
  recordExamAttempt("anthropology", "ch-1", 100, true, "cap-1", 999999);
  assert.equal(readExamTotals().xp, calculateExamXp(100, true));
});

console.log("\nIndependent answer checker");

const calc = (question, options, correctIndex, explanation) => ({
  id: "test-ch-1-g1",
  question,
  options,
  correctIndex,
  explanation,
  source: "calc",
  group: "test",
});

await test("a correct calculation is re-done from its working and passes", () => {
  const v = verifyQuestion(
    calc(
      "A shop sells 12 pens at 15 birr each. How much does it take in?",
      ["180 birr", "170 birr", "27 birr", "195 birr"],
      0,
      "12 × 15 = 180 birr.",
    ),
  );
  assert.equal(v.level, "arithmetic", JSON.stringify(v));
  assert.deepEqual(v.problems, []);
});

await test("working that reaches a different answer than the marked one fails", () => {
  const v = verifyQuestion(
    calc(
      "A shop sells 12 pens at 15 birr each. How much does it take in?",
      ["170 birr", "180 birr", "27 birr", "195 birr"],
      0,
      "12 × 15 = 180 birr.",
    ),
  );
  assert.equal(v.level, "failed", JSON.stringify(v));
});

await test("wrong arithmetic in the working fails", () => {
  const v = verifyQuestion(calc("What is 7 × 8?", ["54", "56", "48", "64"], 0, "7 × 8 = 54."));
  assert.equal(v.level, "failed", JSON.stringify(v));
});

await test("repeated or equal-valued options fail", () => {
  const same = verifyQuestion(calc("What is 2 + 2?", ["4", "4", "5", "6"], 0, "2 + 2 = 4."));
  assert.equal(same.level, "failed");
  const equalValue = verifyQuestion(
    calc("What is 1 ÷ 2?", ["0.5", "1/2", "2", "0.25"], 0, "1 ÷ 2 = 0.5."),
  );
  assert.equal(equalValue.level, "failed");
});

await test("hand-written and fact questions are never marked as independently checked", () => {
  const handWritten = {
    id: "h1",
    question: "What is 7 × 8?",
    options: ["56", "54", "48", "64"],
    correctIndex: 0,
    explanation: "7 × 8 = 56.",
  };
  assert.equal(isIndependentlyChecked(handWritten), false);
  assert.equal(isIndependentlyChecked({ ...handWritten, source: "fact" }), false);
});

const failed = results.filter(([ok]) => !ok).length;
console.log(
  `\n${failed === 0 ? "PASS" : "FAIL"} — ${results.length - failed}/${results.length} tests passed`,
);
process.exit(failed === 0 ? 0 : 1);
