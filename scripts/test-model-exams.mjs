import assert from "node:assert/strict";

const m = await import("../src/lib/model-exams.ts");
const loader = await import("../src/lib/exam-banks/loader.ts");

// Every category has courses, and its default paper can be filled with no repeated question.
const defaults = m.modelExamsConfig(undefined);
for (const category of m.MODEL_CATEGORIES) {
  const courses = m.coursesInModelCategory(category);
  assert.ok(courses.length, `${category.id} has no courses`);
  const pools = [];
  for (const course of courses) {
    await loader.loadCourseExamBank(course.id);
    pools.push(
      course.chapters.flatMap((ch) => loader.getCachedChapterQuestions(course.id, ch.id) ?? []),
    );
  }
  const want = defaults.categories[category.id].questions;
  const paper = m.drawModelPaper(pools, want, 42);
  assert.equal(paper.length, want, `${category.id}: paper is short`);
  assert.equal(new Set(paper.map((q) => q.id)).size, want, `${category.id}: repeated id`);
  assert.deepEqual(paper, m.drawModelPaper(pools, want, 42), "same seed, same paper");
  const used = pools.map((p) => p.filter((q) => paper.some((x) => x.id === q.id)).length);
  assert.ok(Math.max(...used) - Math.min(...used) <= 1, `${category.id}: uneven ${used}`);
  console.log(
    `ok ${category.id}: ${want} of ${pools.flat().length} from ${courses.length} courses`,
  );
}

// Saved settings are clamped, and junk falls back to the defaults.
const c = m.modelExamsConfig({
  enabled: false,
  categories: { law: { enabled: false, questions: 9999, minutes: "x" } },
});
assert.equal(c.enabled, false);
assert.deepEqual(c.categories.law, { enabled: false, questions: 200, minutes: 120 });
assert.equal(c.categories.common.questions, 50);
// A small pool gives a shorter paper rather than repeats.
const q = (id) => ({ id, question: id, options: ["a", "b"], correctIndex: 0, explanation: "" });
assert.equal(m.drawModelPaper([[q("1")], [q("2"), q("3")]], 10, 1).length, 3);
console.log("model exam rules: all passed");
