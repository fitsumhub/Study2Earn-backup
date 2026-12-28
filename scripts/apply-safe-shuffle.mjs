/**
 * Deterministically shuffles options (keeping correctIndex linked to the exact answer text)
 * for all curated exam bank chapters flagged with repeating answer-key cycles or skew >= 50%.
 *
 * Usage:
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/apply-safe-shuffle.mjs          # dry run
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/apply-safe-shuffle.mjs --apply  # write files
 *
 * Safety invariants enforced before writing any file:
 * - Same chapters and question counts.
 * - Identical stems, explanations, and correct option text for every question.
 * - Skips all position-dependent options and explanations referencing option letters.
 * - Post-shuffle bank has ZERO detected cycles and top letter ratio < 50%.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { examCourses } from "../src/lib/exam-data.ts";
import {
  ANSWER_SKEW_WARN_RATIO,
  detectAnswerKeyCycle,
  getAnswerDistribution,
  shuffleQuestionOptions,
} from "../src/lib/exam-quality.ts";

const APPLY = process.argv.includes("--apply");

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function serializeBankFile(header, bankObj, footer) {
  return `${header}const bank: CourseQuestionBank = ${JSON.stringify(bankObj, null, 2)};\n\n${footer.trimStart()}`;
}

let filesModified = 0;
let chaptersShuffled = 0;
let questionsShuffled = 0;
let questionsSkipped = 0;

for (const course of examCourses) {
  const filePath = resolve("src/lib/exam-banks", `${course.id}.ts`);
  const src = readFileSync(filePath, "utf8");
  const marker = "const bank: CourseQuestionBank =";
  const markerIdx = src.indexOf(marker);
  const exportIdx = src.lastIndexOf("export default bank;");
  if (markerIdx === -1 || exportIdx === -1) {
    throw new Error(`Unexpected format in ${filePath}`);
  }
  const header = src.slice(0, markerIdx);
  const footer = src.slice(exportIdx);

  const mod = await import(`../src/lib/exam-banks/${course.id}.ts`);
  const origBank = mod.default;
  const nextBank = {};
  let courseDirty = false;

  for (const [chapterId, tuples] of Object.entries(origBank)) {
    const qs = tuples.map(([question, options, correctIndex, explanation], i) => ({
      id: `${course.id}-${chapterId}-q${i + 1}`,
      question,
      options: [...options],
      correctIndex,
      explanation,
    }));

    const cyc = detectAnswerKeyCycle(qs);
    const dist = getAnswerDistribution(qs);
    const needsShuffle = Boolean(cyc) || dist.topRatio >= ANSWER_SKEW_WARN_RATIO;

    if (!needsShuffle) {
      nextBank[chapterId] = tuples;
      continue;
    }

    // Retry deterministic seed only if a rare shuffle happened to retain skew >= 50% or a cycle.
    let result = null;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const candidate = shuffleQuestionOptions(
        qs,
        makeRng(hashSeed(`${course.id}:${chapterId}:v1:${attempt}`)),
      );
      const postCyc = detectAnswerKeyCycle(candidate.questions);
      const postDist = getAnswerDistribution(candidate.questions);
      if (!postCyc && postDist.topRatio < ANSWER_SKEW_WARN_RATIO) {
        result = candidate;
        break;
      }
    }
    if (!result) {
      throw new Error(`Could not find balanced non-cyclic shuffle for ${course.id}:${chapterId}`);
    }

    // Verify invariants strictly.
    if (result.questions.length !== qs.length) {
      throw new Error(`Length mismatch in ${course.id}:${chapterId}`);
    }
    const skippedIds = new Set(result.skipped.map((s) => s.id));
    for (let i = 0; i < qs.length; i += 1) {
      const before = qs[i];
      const after = result.questions[i];
      if (before.question !== after.question || before.explanation !== after.explanation) {
        throw new Error(`Text mismatch in ${course.id}:${chapterId} q${i + 1}`);
      }
      if (before.options[before.correctIndex] !== after.options[after.correctIndex]) {
        throw new Error(`Correct option text moved in ${course.id}:${chapterId} q${i + 1}`);
      }
      const bSorted = [...before.options].sort().join("\0");
      const aSorted = [...after.options].sort().join("\0");
      if (bSorted !== aSorted) {
        throw new Error(`Options set changed in ${course.id}:${chapterId} q${i + 1}`);
      }
      if (skippedIds.has(before.id) && before.correctIndex !== after.correctIndex) {
        throw new Error(`Skipped question changed in ${course.id}:${chapterId} q${i + 1}`);
      }
    }

    nextBank[chapterId] = result.questions.map((q) => [
      q.question,
      q.options,
      q.correctIndex,
      q.explanation,
    ]);
    courseDirty = true;
    chaptersShuffled += 1;
    questionsShuffled += result.shuffledCount;
    questionsSkipped += result.skipped.length;
  }

  if (courseDirty) {
    filesModified += 1;
    if (APPLY) {
      writeFileSync(filePath, serializeBankFile(header, nextBank, footer), "utf8");
    }
  }
}

console.log(
  JSON.stringify(
    {
      mode: APPLY ? "APPLIED" : "DRY_RUN",
      filesModified,
      chaptersShuffled,
      questionsShuffled,
      questionsSkipped,
    },
    null,
    2,
  ),
);
