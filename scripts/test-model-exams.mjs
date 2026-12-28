import assert from "node:assert/strict";

const m = await import("../src/lib/model-exams.ts");
const loader = await import("../src/lib/exam-banks/loader.ts");

const norm = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** Every hand-written question of a category, with the chapter (and its year) it sits in. */
async function sourcesOf(category) {
  const sources = [];
  for (const course of m.coursesInModelCategory(category)) {
    await loader.loadCourseExamBank(course.id);
    for (const ch of course.chapters) {
      const questions = loader.getCachedChapterQuestions(course.id, ch.id) ?? [];
      if (questions.length) {
        sources.push({ courseId: course.id, chapterId: ch.id, yearEc: ch.yearEc, questions });
      }
    }
  }
  return sources;
}

// Every category has courses, and its default paper can be filled with no repeated question.
const defaults = m.modelExamsConfig(undefined);
for (const category of m.MODEL_CATEGORIES) {
  const courses = m.coursesInModelCategory(category);
  assert.ok(courses.length, `${category.id} has no courses`);
  const sources = await sourcesOf(category);
  const pools = courses.map((course) =>
    sources.filter((s) => s.courseId === course.id).flatMap((s) => s.questions),
  );
  const want = defaults.categories[category.id].questions;
  const paper = m.drawModelPaper(pools, want, 42);
  assert.equal(paper.length, want, `${category.id}: paper is short`);
  assert.equal(new Set(paper.map((q) => q.id)).size, want, `${category.id}: repeated id`);
  assert.deepEqual(paper, m.drawModelPaper(pools, want, 42), "same seed, same paper");
  const used = pools.map((p) => p.filter((q) => paper.some((x) => x.id === q.id)).length);
  assert.ok(Math.max(...used) - Math.min(...used) <= 1, `${category.id}: uneven ${used}`);
}

// Papers: ids, years, labels, sizes and times, for every category.
const defaultsByCategory = m.modelExamsConfig(undefined).categories;
const summary = [];
for (const category of m.MODEL_CATEGORIES) {
  const settings = defaultsByCategory[category.id];
  const sources = await sourcesOf(category);
  const papers = m.buildModelPapers(category, sources, settings);
  assert.ok(papers.length > 0, `${category.id}: no papers`);

  const ids = new Set(papers.map((p) => p.id));
  assert.equal(ids.size, papers.length, `${category.id}: duplicate paper id`);
  for (const p of papers) {
    const parsed = m.parseModelPaperId(p.id);
    assert.ok(parsed, `${p.id}: does not parse`);
    assert.equal(parsed.categoryId, category.id);
    assert.equal(parsed.year, p.year, `${p.id}: year in id`);
    assert.equal(p.label, m.modelLabel(parsed.index), `${p.id}: label`);
    assert.equal(p.questionCount, p.questionIds.length, `${p.id}: count`);
    assert.ok(p.questionCount >= 1 && p.questionCount <= settings.questions, `${p.id}: size`);
    const expectedMinutes =
      p.questionCount >= settings.questions
        ? settings.minutes
        : Math.max(10, Math.ceil((p.questionCount * settings.minutes) / settings.questions));
    assert.equal(p.minutes, expectedMinutes, `${p.id}: minutes`);
  }

  if (category.level === "freshman") {
    // The banks carry no year: one fixed paper, labelled without a year.
    assert.deepEqual(
      papers.map((p) => [p.id, p.year, p.label]),
      [[`${category.id}-model-1`, null, "Model I"]],
      `${category.id}: freshman papers`,
    );
  } else {
    const years = papers.map((p) => p.year);
    assert.ok(
      years.every((y) => typeof y === "number"),
      `${category.id}: a paper has no year`,
    );
    assert.deepEqual(
      years,
      [...years].sort((a, b) => b - a),
      `${category.id}: not newest first`,
    );
  }

  // A question text is used once in a category. A paper only holds questions from its own year.
  const byId = new Map();
  for (const s of sources) {
    for (const q of s.questions) byId.set(q.id, { text: norm(q.question), year: s.yearEc });
  }
  const usedTexts = new Set();
  for (const p of papers) {
    for (const id of p.questionIds) {
      const q = byId.get(id);
      assert.ok(q, `${p.id}: unknown question ${id}`);
      assert.ok(!usedTexts.has(q.text), `${category.id}: a question text is used twice`);
      usedTexts.add(q.text);
      if (category.level === "exit")
        assert.equal(q.year, p.year, `${p.id}: question of another year`);
    }
  }
  const allTexts = new Set(sources.flatMap((s) => s.questions.map((q) => norm(q.question))));
  if (category.level === "exit") {
    // Every distinct question of an exit category is in some paper.
    assert.equal(usedTexts.size, allTexts.size, `${category.id}: questions left out`);
  }

  // Each paper's id and course grouping stays consistent when shown as a course.
  const course = m.modelCourseFor(category, papers, {
    questions: settings.questions,
    minutes: settings.minutes,
  });
  assert.deepEqual(
    course.chapters.map((ch) => ch.id),
    papers.map((p) => p.id),
    `${category.id}: chapters are the papers`,
  );
  assert.equal(course.courseCode, category.code);
  assert.equal(course.level, category.level);

  const entries = sources.reduce((n, s) => n + s.questions.length, 0);
  summary.push({
    id: category.id,
    papers: papers.length,
    questions: papers.reduce((n, p) => n + p.questionCount, 0),
    entries,
    distinct: allTexts.size,
    years: [...new Set(papers.map((p) => p.year ?? "none"))].join(", "),
  });
}
for (const row of summary) {
  console.log(
    `ok ${row.id}: ${row.papers} papers, ${row.questions} questions (${row.distinct} distinct texts of ${row.entries} entries); years ${row.years}`,
  );
}

// Titles, minutes, and ids.
assert.equal(m.modelPaperTitle({ year: 2019, label: "Model I" }), "2019 E.C. Model I");
assert.equal(m.modelPaperTitle({ year: null, label: "Model I" }), "Model I");
assert.equal(m.modelPaperMinutes(100, { questions: 100, minutes: 120 }), 120);
assert.equal(m.modelPaperMinutes(50, { questions: 100, minutes: 120 }), 60);
assert.equal(m.modelPaperMinutes(5, { questions: 100, minutes: 120 }), 10);
assert.equal(m.parseModelPaperId("computing"), null, "a category id is not a paper id");
assert.equal(m.parseModelPaperId("astrology-model-1"), null);
assert.deepEqual(m.parseModelPaperId("computing-2019-model-2"), {
  categoryId: "computing",
  year: 2019,
  index: 2,
});
assert.deepEqual(m.parseModelPaperId("law-model-1"), {
  categoryId: "law",
  year: null,
  index: 1,
});

// A pass rate is shown only from real attempts, and only from five submitted papers.
assert.equal(m.modelPassRate([]), undefined);
assert.equal(m.modelPassRate([{ community: { attempts: 4, passed: 4 } }]), undefined);
assert.equal(
  m.modelPassRate([
    { community: { attempts: 3, passed: 1 } },
    { community: { attempts: 2, passed: 2 } },
  ]),
  60,
);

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
