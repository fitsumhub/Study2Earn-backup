/**
 * Checks the chapter question pools students are served: hand-written questions first, then
 * generated ones (src/lib/question-gen), up to 1,000 per chapter.
 *
 * Usage:
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/check-question-gen.mjs \
 *     [courseId ...] [--strict-count] [--report=path.json] [--samples=N] [--per-gen=N] [--out=path]
 *
 * Fails (exit 1) on:
 *   - integrity: repeated ids, the same stem with the same answer or the same options twice, not
 *     four distinct non-empty options, a bad answer index, no explanation, broken text ("NaN",
 *     "undefined"), a wrong "a"/"an" in generated text, a fact's name given away in its own stem;
 *   - the independent checker (verify.ts) marking a generated question "failed";
 *   - a paper of an offered length (8/10, 25, 50) with a repeated question or a changed answer.
 * Reported, and a failure only with --strict-count: chapters whose pool is below 1,000.
 * Reported for review: the checker's review flags, the share of the answer at A/B/C/D on served
 * papers, and how much of a chapter its largest generator fills.
 */

import { writeFileSync } from "node:fs";

import { examCourses } from "@/lib/exam-data";
import { getCachedChapterQuestions, loadCourseExamBank } from "@/lib/exam-banks/loader";
import { drawPaper, paperLengths } from "@/lib/exam-paper";
import {
  combineQuestionPool,
  hasGeneratedCourse,
  loadCourseSpec,
  QUESTIONS_PER_CHAPTER,
  verifyQuestion,
} from "@/lib/question-gen";
import { buildChapterQuestions, normText } from "@/lib/question-gen/build";
import { articleFor } from "@/lib/question-gen/format";

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const strictCount = args.includes("--strict-count");
const reportPath = flag("report");
const samples = Number(flag("samples") ?? 0);
const perGen = Number(flag("per-gen") ?? 0);
const outPath = flag("out");

const courses = examCourses.filter((c) => only.length === 0 || only.includes(c.id));
const started = Date.now();
const report = { generatedAt: new Date().toISOString(), courses: [] };
const totals = {
  chapters: 0,
  handWritten: 0,
  generated: 0,
  pool: 0,
  full: 0,
  levels: { recomputed: 0, arithmetic: 0, unverified: 0, failed: 0 },
  review: {},
};
const positions = [0, 0, 0, 0];
const shortfall = [];
const sampleLines = [];
let failures = 0;

/** Case-sensitive stem key: "a TT plant" and "a Tt plant" are different questions. */
const stemKey = (q) => q.question.trim().replace(/\s+/g, " ");

function articleProblems(q) {
  const out = [];
  const fields = [
    ["question", q.question],
    // The English articles drill offers wrong articles as options on purpose.
    ["options", q.group === "articles" ? "" : q.options.join(" | ")],
    ["explanation", q.explanation],
  ];
  for (const [field, text] of fields) {
    for (const m of text.matchAll(/(?<![\p{L}\p{N}_'’])(a|an|A|An) (\S+)/gu)) {
      const [, art, next] = m;
      const before = text.slice(0, m.index);
      // A capital "A" inside a sentence is a label ("Country A", "Plan A").
      if (art[0] === "A" && !/(?:^|[.?!:|]\s+|[“"(‘])$/.test(before)) continue;
      // The algebra letter a: "x → a", "f(x) = a", "a and b".
      if (/[→=<>≤≥±×÷+−]\s*$/.test(before)) continue;
      if (
        /^(?:and|or|is|are|if|in|of|on|at|as|to|the|by|was|has)$/i.test(
          next.replace(/[^\p{L}]/gu, ""),
        )
      )
        continue;
      const want = articleFor(next);
      if (want && want !== art.toLowerCase()) out.push(`“${art} ${next}” in the ${field}`);
    }
  }
  return out;
}

for (const course of courses) {
  await loadCourseExamBank(course.id);
  const generatedCourse = hasGeneratedCourse(course.id);
  const spec = generatedCourse ? await loadCourseSpec(course.id) : null;
  if (generatedCourse && !spec) {
    console.log(`✗ ${course.id}: generator file missing or broken`);
    failures += 1;
    continue;
  }
  const courseReport = {
    id: course.id,
    name: course.name,
    generated: generatedCourse,
    chapters: [],
  };
  report.courses.push(courseReport);

  for (const chapter of course.chapters) {
    const label = `${course.id}/${chapter.id}`;
    const handWritten = getCachedChapterQuestions(course.id, chapter.id) ?? [];
    const stats = { attempts: 0, sources: {} };
    const t0 = Date.now();
    const generated =
      spec && spec[chapter.id]
        ? buildChapterQuestions(course.id, chapter.id, spec[chapter.id], { stats })
        : [];
    const ms = Date.now() - t0;
    const pool = combineQuestionPool(handWritten, generated);
    const served = pool.slice(handWritten.length);
    const problems = [];

    // Integrity of the whole served pool.
    const ids = new Set();
    const withAnswer = new Set();
    const withOptions = new Set();
    const stems = new Set();
    for (const q of pool) {
      const generatedQ = "source" in q;
      if (ids.has(q.id)) problems.push(`repeated id ${q.id}`);
      ids.add(q.id);
      const answer = q.options[q.correctIndex] ?? "";
      const a = `${stemKey(q)}||${answer.trim()}`;
      if (withAnswer.has(a)) problems.push(`${q.id}: same stem and answer as another question`);
      withAnswer.add(a);
      const o = `${stemKey(q)}||${q.options
        .map((x) => x.trim())
        .sort()
        .join("|")}`;
      if (withOptions.has(o)) problems.push(`${q.id}: same stem and options as another question`);
      withOptions.add(o);
      stems.add(stemKey(q));
      if (q.options.length !== 4) problems.push(`${q.id}: ${q.options.length} options`);
      if (new Set(q.options.map((x) => x.trim())).size !== q.options.length)
        problems.push(`${q.id}: repeated option`);
      if (q.options.some((x) => !x.trim())) problems.push(`${q.id}: empty option`);
      if (!(q.correctIndex >= 0 && q.correctIndex < q.options.length))
        problems.push(`${q.id}: bad answer index`);
      if (!q.explanation?.trim()) problems.push(`${q.id}: no explanation`);
      if (!generatedQ) continue;
      // Template leaks; hand-written maths and computing questions use "undefined" and "NaN" on purpose.
      if (/NaN|undefined|Infinity|\[object/.test(q.question + q.options.join(" ") + q.explanation))
        problems.push(`${q.id}: broken text`);

      for (const p of articleProblems(q)) problems.push(`${q.id}: ${p}`);
      if (
        q.source === "fact" &&
        answer.length > 3 &&
        !answer.includes(" — ") &&
        normText(q.question).includes(normText(answer))
      )
        problems.push(`${q.id}: the answer appears in its own stem`);
    }

    // The independent checker, on the generated questions students are served.
    const levels = { recomputed: 0, arithmetic: 0, unverified: 0, failed: 0 };
    let reviewCount = 0;
    for (const q of served) {
      const v = verifyQuestion(q, course.id);
      levels[v.level] += 1;
      totals.levels[v.level] += 1;
      if (v.level === "failed") problems.push(`${q.id}: checker: ${v.problems.join("; ")}`);
      for (const r of v.review) {
        reviewCount += 1;
        const kind = r.replace(/"[^"]*"/g, "…");
        totals.review[kind] = (totals.review[kind] ?? 0) + 1;
      }
    }

    // Papers of every offered length: no repeats, the answer kept, positions counted.
    const byId = new Map(pool.map((q) => [q.id, q]));
    for (const length of paperLengths(course, pool.length)) {
      for (const seed of [11, 22, 33]) {
        const paper = drawPaper(pool, length, seed * 1000 + length);
        if (new Set(paper.map((q) => q.id)).size !== paper.length)
          problems.push(`paper of ${length}: repeated question`);
        for (const q of paper) {
          const original = byId.get(q.id);
          if (!original || q.options[q.correctIndex] !== original.options[original.correctIndex])
            problems.push(`paper of ${length}: answer changed for ${q.id}`);
          positions[q.correctIndex] += 1;
        }
      }
    }

    // Spread across generators (one generator should not fill the chapter).
    const groupCounts = {};
    for (const q of served) groupCounts[q.group] = (groupCounts[q.group] ?? 0) + 1;
    const [largestGroup, largestCount] = Object.entries(groupCounts).sort(
      (x, y) => y[1] - x[1],
    )[0] ?? ["", 0];
    const largestShare = served.length ? largestCount / served.length : 0;

    const unique = [...new Set(problems)];
    if (unique.length) failures += 1;
    if (pool.length < QUESTIONS_PER_CHAPTER) shortfall.push([label, pool.length]);
    totals.chapters += 1;
    totals.handWritten += handWritten.length;
    totals.generated += served.length;
    totals.pool += pool.length;
    if (pool.length >= QUESTIONS_PER_CHAPTER) totals.full += 1;

    console.log(
      `${unique.length ? "✗" : "✓"} ${label} ${chapter.title} — pool ${pool.length} (${handWritten.length} hand-written + ${served.length} generated), ${stems.size} distinct stems, ${Object.keys(groupCounts).length} generator types, largest ${(largestShare * 100).toFixed(0)}%${generatedCourse ? `, ${ms} ms` : ""}`,
    );
    for (const p of unique.slice(0, 8)) console.log(`    - ${p}`);
    if (unique.length > 8) console.log(`    … and ${unique.length - 8} more`);

    courseReport.chapters.push({
      id: chapter.id,
      title: chapter.title,
      handWritten: handWritten.length,
      generated: served.length,
      pool: pool.length,
      distinctStems: stems.size,
      generatorTypes: Object.keys(groupCounts).length,
      largestGenerator: largestGroup,
      largestGeneratorShare: Number(largestShare.toFixed(3)),
      checker: levels,
      reviewFlags: reviewCount,
      problems: unique,
    });

    if (samples > 0 || perGen > 0) sampleLines.push(`\n## ${label} ${chapter.title}\n`);
    const writeSample = (q) => {
      sampleLines.push(
        `${q.id} [${q.source ?? "hand-written"}/${q.group ?? ""}]\nQ: ${q.question}`,
      );
      q.options.forEach((o, j) =>
        sampleLines.push(`   ${j === q.correctIndex ? "✔" : " "} ${"ABCD"[j]}. ${o}`),
      );
      sampleLines.push(`   Why: ${q.explanation}\n`);
    };
    if (samples > 0) {
      const step = Math.max(1, Math.floor(pool.length / samples));
      for (let i = 0; i < pool.length && i / step < samples; i += step) writeSample(pool[i]);
    }
    if (perGen > 0) {
      const byGroup = new Map();
      for (const q of served) {
        if (q.source !== "calc") continue;
        const list = byGroup.get(q.group) ?? [];
        if (list.length < perGen) list.push(q);
        byGroup.set(q.group, list);
      }
      for (const [group, list] of byGroup) {
        sampleLines.push(`### ${group} (${stats.sources[group]?.made ?? 0} made)\n`);
        list.forEach(writeSample);
      }
    }
  }
}

const placed = positions.reduce((a, b) => a + b, 0) || 1;
const answerShares = Object.fromEntries(
  positions.map((n, i) => ["ABCD"[i], Number(((100 * n) / placed).toFixed(1))]),
);
report.totals = { ...totals, answerPositionsOnPapers: answerShares, belowTarget: shortfall.length };
report.belowTarget = shortfall.map(([chapter, pool]) => ({ chapter, pool }));

console.log(
  `\nChapters: ${totals.chapters}, at ${QUESTIONS_PER_CHAPTER}: ${totals.full}, below: ${shortfall.length}`,
);
console.log(
  `Questions served: ${totals.pool.toLocaleString()} (${totals.handWritten.toLocaleString()} hand-written + ${totals.generated.toLocaleString()} generated)`,
);
console.log(
  `Checker on generated questions: ${Object.entries(totals.levels)
    .map(([k, v]) => `${k} ${v.toLocaleString()}`)
    .join(", ")}`,
);
const reviewEntries = Object.entries(totals.review);
console.log(
  `Review flags: ${reviewEntries.length ? reviewEntries.map(([k, v]) => `${v} × ${k}`).join("; ") : "none"}`,
);
console.log(
  `Correct answer position on served papers: ${Object.entries(answerShares)
    .map(([k, v]) => `${k} ${v}%`)
    .join(", ")}`,
);
if (shortfall.length) {
  const lowest = [...shortfall].sort((a, b) => a[1] - b[1]).slice(0, 10);
  console.log(`Lowest pools: ${lowest.map(([c, n]) => `${c} ${n}`).join(", ")}`);
}

if (reportPath) writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");
if (outPath && sampleLines.length) writeFileSync(outPath, sampleLines.join("\n"), "utf8");

const countFails = strictCount && shortfall.length > 0;
console.log(
  `\n${failures === 0 && !countFails ? "PASS" : "FAIL"} — integrity problems in ${failures} chapter(s)${strictCount ? `, ${shortfall.length} chapter(s) below ${QUESTIONS_PER_CHAPTER}` : ""} (${Date.now() - started} ms)`,
);
process.exit(failures === 0 && !countFails ? 0 : 1);
