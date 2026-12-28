/**
 * Read-only audit & dry-run safe shuffle verification for all 142 built-in exams.
 *
 * Usage:
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/audit-and-shuffle-exams.mjs
 *
 * Hard safety rule: NEVER modifies question banks or the database.
 */
import { examCourses } from "../src/lib/exam-data.ts";
import { getCachedChapterQuestions, loadCourseExamBank } from "../src/lib/exam-banks/loader.ts";
import { drawPaper } from "../src/lib/exam-paper.ts";
import {
  detectAnswerKeyCycle,
  evaluateExamQuality,
  explanationMentionsOptionLetter,
  getAnswerDistribution,
  positionDependentOptionReason,
  shuffleQuestionOptions,
} from "../src/lib/exam-quality.ts";

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let index = 0;
let cyclicCount = 0;
let skewWarnCount = 0;
let skewBlockCount = 0;
let cleanCount = 0;
let totalExpRefs = 0;
let totalPosOpts = 0;
let shuffleVerified = 0;
let shufflePostIssues = 0;
const rows = [];
const skippedDetails = [];

for (const course of examCourses) {
  await loadCourseExamBank(course.id);
  for (const chapter of course.chapters) {
    const id = `EX-${1000 + index}`;
    index += 1;
    const qs = getCachedChapterQuestions(course.id, chapter.id) ?? [];
    const report = evaluateExamQuality({
      id,
      questions: course.questionsPerExam,
      questionBank: qs,
    });
    const dist = report.distribution;
    const cyc = report.cycle;
    const expRefs = qs.filter((q) => explanationMentionsOptionLetter(q.explanation));
    const posOpts = qs.filter((q) => Boolean(positionDependentOptionReason(q)));
    totalExpRefs += expRefs.length;
    totalPosOpts += posOpts.length;

    const hasSkewWarn = report.warnings.some((w) => w.code === "answer_skew_warn");
    const hasSkewBlock = report.blocking.some((b) => b.code === "answer_skew_block");
    if (cyc) cyclicCount += 1;
    if (hasSkewWarn) skewWarnCount += 1;
    if (hasSkewBlock) skewBlockCount += 1;

    const resultParts = [];
    if (cyc) {
      resultParts.push(
        cyc.exact
          ? `BLOCK: cycle ${cyc.pattern}`
          : `BLOCK: near-cycle ${cyc.pattern} (${Math.round(cyc.ratio * 100)}%)`,
      );
    }
    if (hasSkewBlock) resultParts.push(`BLOCK: skew ${Math.round(dist.topRatio * 100)}%`);
    else if (hasSkewWarn) resultParts.push(`WARN: skew ${Math.round(dist.topRatio * 100)}%`);
    const otherBlocking = report.blocking.filter(
      (b) => b.code !== "answer_cycle_block" && b.code !== "answer_skew_block",
    );
    if (otherBlocking.length > 0) resultParts.push(`BLOCK: ${otherBlocking.length} other`);
    if (resultParts.length === 0) cleanCount += 1;

    // Dry-run safe shuffle on every flagged exam (in memory only)
    let dryRunNote = "-";
    if (cyc || hasSkewWarn || hasSkewBlock) {
      const sh = shuffleQuestionOptions(qs, makeRng(1000 + index));
      let preserved = true;
      for (let i = 0; i < qs.length; i += 1) {
        const beforeText = qs[i].options[qs[i].correctIndex];
        const afterText = sh.questions[i].options[sh.questions[i].correctIndex];
        if (beforeText !== afterText) preserved = false;
      }
      const postDist = getAnswerDistribution(sh.questions);
      const postCycle = detectAnswerKeyCycle(sh.questions);
      if (preserved && !postCycle && postDist.topRatio < 0.5) shuffleVerified += 1;
      else shufflePostIssues += 1;
      dryRunNote = `shuffled=${sh.shuffledCount}, skipped=${sh.skipped.length}, postTop=${postDist.topLetter}:${Math.round(postDist.topRatio * 100)}%, postCycle=${postCycle ? postCycle.pattern : "none"}, preserved=${preserved}`;
      if (sh.skipped.length > 0) {
        for (const sk of sh.skipped) {
          skippedDetails.push({ id, qNo: sk.questionNumber, qId: sk.id, reason: sk.reason });
        }
      }
    }

    const seqPreview = qs
      .slice(0, 12)
      .map((q) => String.fromCharCode(65 + q.correctIndex))
      .join("");
    const split = dist.letters
      .slice(0, 4)
      .map((l, i) => `${l}:${dist.counts[i] ?? 0}`)
      .join(" ");
    rows.push({
      id,
      section: course.level === "exit" ? "Exit" : "Mock",
      label: `${course.short} — ${chapter.title}`,
      pattern: cyc
        ? `${cyc.pattern} (${(cyc.total / cyc.period).toFixed(1)}×${cyc.exact ? "" : ` ${Math.round(cyc.ratio * 100)}%`})`
        : `none (${seqPreview}…)`,
      split,
      result: resultParts.length ? resultParts.join("; ") : "OK",
      expRefs: expRefs.length,
      posOpts: posOpts.length,
      dryRunNote,
    });
  }
}

// Verify runtime student attempt shuffling using drawPaper (two different seeds)
await loadCourseExamBank("general-biology");
const bioQs = getCachedChapterQuestions("general-biology", "ch-1") ?? [];
const p1 = drawPaper(bioQs, 10, 11111);
const p2 = drawPaper(bioQs, 10, 99999);
const orderDiffers = p1.map((q) => q.id).join(",") !== p2.map((q) => q.id).join(",");
let optOrderDiffers = false;
let attemptCorrectTextPreserved = true;
for (const q1 of p1) {
  const orig = bioQs.find((o) => o.id === q1.id);
  if (!orig || orig.options[orig.correctIndex] !== q1.options[q1.correctIndex]) {
    attemptCorrectTextPreserved = false;
  }
  const q2 = p2.find((x) => x.id === q1.id);
  if (q2 && q2.options.join("|") !== q1.options.join("|")) optOrderDiffers = true;
}

console.log("=== SUMMARY (DRY RUN — NO FILES OR DB MODIFIED) ===");
console.log(
  JSON.stringify(
    {
      totalExams: index,
      cleanCount,
      cyclicCount,
      skewWarnCount,
      skewBlockCount,
      totalExpRefs,
      totalPosOpts,
      flaggedDryRunShuffledOk: shuffleVerified,
      flaggedDryRunIssues: shufflePostIssues,
      studentAttemptShuffleCheck: {
        orderDiffers,
        optionOrderDiffersAcrossSeeds: optOrderDiffers,
        correctTextPreserved: attemptCorrectTextPreserved,
      },
    },
    null,
    2,
  ),
);

console.log("\n=== FULL 142-EXAM AUDIT TABLE ===");
console.log(
  "| Exam ID | Section | Course / Sitting | Key Pattern | Letter Split | Exp Refs | Pos Opts | Result |",
);
console.log("| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |");
for (const r of rows) {
  console.log(
    `| ${r.id} | ${r.section} | ${r.label} | \`${r.pattern}\` | ${r.split} | ${r.expRefs} | ${r.posOpts} | ${r.result} |`,
  );
}

console.log("\n=== SKIPPED QUESTIONS IN DRY-RUN SHUFFLE (FLAGGED EXAMS) ===");
console.log(JSON.stringify(skippedDetails, null, 2));

console.log("\n=== DRY-RUN SHUFFLE CHECKS (FLAGGED EXAMS WITH NON-OK POST STATE) ===");
for (const r of rows.filter(
  (x) => x.dryRunNote !== "-" && !x.dryRunNote.includes("postCycle=none, preserved=true"),
)) {
  console.log(`${r.id}: ${r.dryRunNote}`);
}
