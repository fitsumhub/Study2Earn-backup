import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { examCourses } from "../src/lib/exam-data.ts";

const EXPECTED_PER_CHAPTER = 50;
const FORBIDDEN = [
  "[Curriculum Solution",
  "Exam Guidelines]:",
  "Case Variant #",
  "Parameter Scale:",
];

const targetCourses = process.argv.slice(2);
const courses =
  targetCourses.length > 0 ? examCourses.filter((c) => targetCourses.includes(c.id)) : examCourses;

let totalChapters = 0;
let totalQuestions = 0;
let failures = 0;

for (const course of courses) {
  const filePath = path.resolve("src/lib/exam-banks", `${course.id}.ts`);
  if (!fs.existsSync(filePath)) {
    console.log(`MISSING  ${course.id} (${course.chapters.length} chapters needed)`);
    failures++;
    continue;
  }

  const mod = await import(pathToFileURL(filePath).href);
  const bank = mod.default;
  if (!bank || typeof bank !== "object") {
    console.log(`INVALID  ${course.id}: missing default export object`);
    failures++;
    continue;
  }

  let courseOk = true;
  const courseDist = [0, 0, 0, 0];

  for (const ch of course.chapters) {
    totalChapters++;
    const items = bank[ch.id];
    if (!Array.isArray(items)) {
      console.log(`FAIL     ${course.id}/${ch.id} (${ch.title}): missing chapter array`);
      failures++;
      courseOk = false;
      continue;
    }

    if (items.length !== EXPECTED_PER_CHAPTER) {
      console.log(
        `FAIL     ${course.id}/${ch.id} (${ch.title}): got ${items.length}, want ${EXPECTED_PER_CHAPTER}`,
      );
      failures++;
      courseOk = false;
    }

    const stems = new Set();
    let chBad = 0;
    for (let i = 0; i < items.length; i++) {
      const q = items[i];
      if (!Array.isArray(q) || q.length !== 4) {
        console.log(`FAIL     ${course.id}/${ch.id}[${i}]: must be 4-tuple`);
        chBad++;
        continue;
      }
      const [stem, opts, correctIdx, explanation] = q;
      if (typeof stem !== "string" || stem.trim().length < 12) {
        console.log(`FAIL     ${course.id}/${ch.id}[${i}]: short/invalid stem`);
        chBad++;
      } else {
        const norm = stem.trim().toLowerCase().replace(/\s+/g, " ");
        if (stems.has(norm)) {
          console.log(`FAIL     ${course.id}/${ch.id}[${i}]: duplicate stem: ${stem.slice(0, 60)}`);
          chBad++;
        }
        stems.add(norm);
      }
      if (!Array.isArray(opts) || opts.length !== 4) {
        console.log(`FAIL     ${course.id}/${ch.id}[${i}]: options must have length 4`);
        chBad++;
      } else {
        const optNorms = new Set(
          opts.map((o) =>
            String(o ?? "")
              .trim()
              .toLowerCase(),
          ),
        );
        if (optNorms.size !== 4 || [...optNorms].some((o) => o.length === 0)) {
          console.log(`FAIL     ${course.id}/${ch.id}[${i}]: empty or duplicate options`);
          chBad++;
        }
      }
      if (![0, 1, 2, 3].includes(correctIdx)) {
        console.log(`FAIL     ${course.id}/${ch.id}[${i}]: invalid correctIndex ${correctIdx}`);
        chBad++;
      } else {
        courseDist[correctIdx]++;
      }
      if (typeof explanation !== "string" || explanation.trim().length < 18) {
        console.log(`FAIL     ${course.id}/${ch.id}[${i}]: short/invalid explanation`);
        chBad++;
      }
      const joined = `${stem} ${explanation}`;
      for (const bad of FORBIDDEN) {
        if (joined.includes(bad)) {
          console.log(`FAIL     ${course.id}/${ch.id}[${i}]: forbidden text "${bad}"`);
          chBad++;
        }
      }
    }
    totalQuestions += items.length;
    if (chBad > 0) {
      failures += chBad;
      courseOk = false;
    }
  }

  if (courseOk) {
    console.log(
      `OK       ${course.id}: ${course.chapters.length} chapters x ${EXPECTED_PER_CHAPTER} = ${course.chapters.length * EXPECTED_PER_CHAPTER} Qs | A/B/C/D=${courseDist.join("/")}`,
    );
  }
}

console.log(
  `\nSummary: ${totalQuestions} questions across ${totalChapters} chapters, ${failures} failures.`,
);
process.exit(failures > 0 ? 1 : 0);
