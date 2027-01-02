/**
 * Regression checks for the admin exam reward panel's maths: XP totals, over-limit lists
 * and clamping of typed values. Pure functions only, no UI.
 */
import { strict as assert } from "node:assert";

const { clampExamXp, summarizeExamXp } = await import("../src/lib/exam-rewards.ts");

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
};

const exam = (id, over) => ({ id, xpReward: 10, published: false, archived: false, ...over });

console.log("Exam reward panel");

check("clamps typed values into 0..max and rounds them", () => {
  assert.equal(clampExamXp(120, 75), 75);
  assert.equal(clampExamXp(-5, 75), 0);
  assert.equal(clampExamXp(40.6, 75), 41);
  assert.equal(clampExamXp(Number.NaN, 75), 0);
});

check("sums live and draft XP separately and ignores archived exams", () => {
  const s = summarizeExamXp(
    [
      exam("a", { published: true, xpReward: 50 }),
      exam("b", { xpReward: 30 }),
      exam("c", { xpReward: 20 }),
      exam("d", { archived: true, xpReward: 999 }),
    ],
    75,
  );
  assert.equal(s.liveCount, 1);
  assert.equal(s.liveXp, 50);
  assert.equal(s.draftCount, 2);
  assert.equal(s.draftXp, 50);
  assert.deepEqual(s.draftIds, ["b", "c"]);
});

check("lists over-limit exams, and over-limit drafts on their own", () => {
  const s = summarizeExamXp(
    [
      exam("live-over", { published: true, xpReward: 100 }),
      exam("draft-over", { xpReward: 80 }),
      exam("draft-ok", { xpReward: 75 }),
    ],
    75,
  );
  assert.deepEqual(s.overIds, ["live-over", "draft-over"]);
  assert.deepEqual(s.overDraftIds, ["draft-over"]);
});

check("an empty list gives zeroes", () => {
  const s = summarizeExamXp([], 75);
  assert.equal(s.liveXp + s.draftXp, 0);
  assert.equal(s.overIds.length, 0);
});

check("totals count at most the cap; the stored XP is not changed", () => {
  // 102 exams stored at 100 XP with a 75 cap: 100 stored each, 75 counted.
  const many = Array.from({ length: 4 }, (_, i) => exam(`d${i}`, { xpReward: 100 }));
  const live = [exam("l1", { xpReward: 100, published: true })];
  const s = summarizeExamXp([...many, ...live], 75);
  assert.equal(s.draftXp, 4 * 75);
  assert.equal(s.liveXp, 75);
  assert.equal(s.overIds.length, 5, "every stored value above the cap is still listed");
  assert.equal(s.overDraftIds.length, 4);
  assert.equal(many[0].xpReward, 100, "the stored value is untouched");
});

console.log(`\n${passed} exam reward checks passed`);
