// Per-chapter question report. Read-only: it loads the same banks the server loads, builds each
// chapter pool the way mock-exams.server.ts poolFor() does, and writes a report. It changes nothing.
//
//   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/exam-question-report.mjs <outDir>
//
// "hand-written" = questions from the curated bank files. "generated" = questions from the generator.
// Duplicates are counted by normalised question stem, inside each source.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { examCourses } from "../src/lib/exam-data.ts";
import { isDefaultLive } from "../src/lib/exam-access.ts";
import {
  combineQuestionPool,
  hasGeneratedCourse,
  loadGeneratedChapter,
  QUESTIONS_PER_CHAPTER,
} from "../src/lib/question-gen/index.ts";
import { getCachedChapterQuestions, loadCourseExamBank } from "../src/lib/exam-banks/loader.ts";

const outDir = process.argv[2];
if (!outDir) throw new Error("usage: exam-question-report.mjs <outDir>");
mkdirSync(outDir, { recursive: true });

const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
/** Extra copies: 3 copies of one stem count as 2 duplicates. */
function extraCopies(stems) {
  const counts = new Map();
  for (const s of stems) counts.set(s, (counts.get(s) ?? 0) + 1);
  let extra = 0;
  for (const n of counts.values()) if (n > 1) extra += n - 1;
  return extra;
}

const rows = [];
for (const course of examCourses) {
  await loadCourseExamBank(course.id);
  const generatedOn = hasGeneratedCourse(course.id);
  for (const ch of course.chapters) {
    const hand = getCachedChapterQuestions(course.id, ch.id) ?? [];
    const gen = generatedOn ? ((await loadGeneratedChapter(course.id, ch.id)) ?? []) : [];
    // Same rule as poolFor(): hand-written first, then generated; a single source is used as is.
    const pool = gen.length ? combineQuestionPool(hand, gen) : hand;
    const handInPool = Math.min(hand.length, QUESTIONS_PER_CHAPTER);
    const handStems = hand.map((q) => norm(q.question));
    const genStems = gen.map((q) => norm(q.question));
    const handSet = new Set(handStems);
    rows.push({
      course: course.id,
      courseName: course.name,
      level: course.level,
      chapter: ch.id,
      title: ch.title,
      defaultLive: isDefaultLive(course.id, ch.id),
      handWritten: hand.length,
      generated: gen.length,
      servedPool: pool.length,
      handWrittenServed: handInPool,
      generatedServed: pool.length - handInPool,
      generatedNotServed: gen.length - (pool.length - handInPool),
      duplicateHandWritten: extraCopies(handStems),
      duplicateGenerated: extraCopies(genStems),
      duplicateServed: extraCopies(pool.map((q) => norm(q.question))),
      generatedSameStemAsHand: genStems.filter((s) => handSet.has(s)).length,
    });
  }
}

const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
const totals = {
  chapters: rows.length,
  chaptersWithHandWritten: rows.filter((r) => r.handWritten > 0).length,
  chaptersWithGenerated: rows.filter((r) => r.generated > 0).length,
  handWritten: sum("handWritten"),
  generated: sum("generated"),
  servedPool: sum("servedPool"),
  duplicateHandWritten: sum("duplicateHandWritten"),
  duplicateGenerated: sum("duplicateGenerated"),
  duplicateServed: sum("duplicateServed"),
  generatedSameStemAsHand: sum("generatedSameStemAsHand"),
  questionsPerChapterCap: QUESTIONS_PER_CHAPTER,
};

writeFileSync(join(outDir, "question-report.json"), JSON.stringify({ totals, rows }, null, 2));
const head =
  "| course | chapter | title | default live | hand-written | generated | served pool | duplicates (hand / gen) | gen same stem as hand |\n|---|---|---|---|---:|---:|---:|---:|---:|";
const body = rows.map(
  (r) =>
    `| ${r.course} | ${r.chapter} | ${r.title} | ${r.defaultLive ? "yes" : "no"} | ${r.handWritten} | ${r.generated} | ${r.servedPool} | ${r.duplicateHandWritten} / ${r.duplicateGenerated} | ${r.generatedSameStemAsHand} |`,
);
const byCourse = new Map();
for (const r of rows) {
  const c = byCourse.get(r.course) ?? { n: 0, hand: 0, gen: 0, served: 0, withGen: 0 };
  c.n += 1;
  c.hand += r.handWritten;
  c.gen += r.generated;
  c.served += r.servedPool;
  if (r.generated > 0) c.withGen += 1;
  byCourse.set(r.course, c);
}
const courseRows = [...byCourse].map(
  ([id, c]) => `| ${id} | ${c.n} | ${c.hand} | ${c.gen} | ${c.served} | ${c.withGen} |`,
);
const md = [
  "# Exam question report (read-only)",
  "",
  `Chapters: ${totals.chapters}. Hand-written: ${totals.handWritten}. Generated: ${totals.generated}. Served pools: ${totals.servedPool} (cap ${QUESTIONS_PER_CHAPTER} per chapter).`,
  `Duplicates: ${totals.duplicateHandWritten} within hand-written, ${totals.duplicateGenerated} within the generated bank (raw), ${totals.duplicateServed} within the served pools; ${totals.generatedSameStemAsHand} generated questions repeat a hand-written stem.`,
  "",
  "## Per course",
  "",
  "| course | chapters | hand-written | generated | served pool | chapters with generated |\n|---|---:|---:|---:|---:|---:|",
  ...courseRows,
  "",
  "## Per chapter",
  "",
  head,
  ...body,
  "",
].join("\n");
writeFileSync(join(outDir, "question-report.md"), md);
console.log(JSON.stringify(totals, null, 2));
console.log(`wrote ${join(outDir, "question-report.md")} (${rows.length} rows)`);
