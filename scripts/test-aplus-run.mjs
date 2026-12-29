/**
 * Runs a whole A+ generation in Node, with the server functions replaced by stand-ins.
 * The other suites test the parts; this one catches a pipeline that cannot run at all.
 * No network, no keys, no database.
 */
import assert from "node:assert/strict";
import { register } from "node:module";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = {
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
  localStorage: globalThis.localStorage,
};
// The first notes part is asked for over a streaming route; refuse it so the normal call is used.
globalThis.fetch = async () => new Response("no stream here", { status: 503 });

/* ── Stand-ins for the server ───────────────────────────────── */
const WORDS =
  "membrane enzyme ribosome nucleus lipid protein vitamin glucose osmosis diffusion mitosis meiosis".split(
    " ",
  );
const pagesIn = (text) => [...text.matchAll(/^\[Page (\d+)\]/gm)].map((m) => Number(m[1]));
const itemsFor = (chunk) => ({
  cards: pagesIn(chunk.text).map((p) => ({
    front: `What does page ${p} say about the ${WORDS[p % WORDS.length]} number ${p}?`,
    back: `It explains how ${WORDS[p % WORDS.length]} ${p} changes with time in the cell.`,
    kind: "concept",
    sourceRef: `Page ${p}`,
  })),
  questions: pagesIn(chunk.text).map((p) => ({
    type: "mcq",
    difficulty: ["easy", "medium", "hard"][p % 3],
    question: `Which statement about ${WORDS[p % WORDS.length]} ${p} matches what page ${p} reports?`,
    options: [
      `Right answer for item ${p}`,
      `It never changes ${p}`,
      `It stops at once ${p}`,
      `It is not measured ${p}`,
    ],
    correctIndex: 0,
    answer: `Right answer for item ${p}`,
    explanation: `Page ${p} states that the measured process changes with time.`,
    sourceRef: `Page ${p}`,
  })),
});
const calls = [];
const meta = { via: "stand-in", model: "stand-in", contentHash: "" };
globalThis.__fake = {
  aplusStatusFn: async () => ({
    authenticated: true,
    aiAvailable: true,
    provider: "stand-in",
    maxAttempts: 2,
  }),
  aplusNotesFn: async ({ data }) => {
    calls.push(`notes ${data.chunk.range}`);
    const lines = pagesIn(data.chunk.text).map(
      (p) => `- The ${WORDS[p % WORDS.length]} of item ${p} changes with time [Page ${p}].`,
    );
    return {
      ...meta,
      promptVersion: 1,
      markdown: `## ${data.chunk.chapterTitle}\n${lines.join("\n")}\n`.padEnd(260, " "),
    };
  },
  aplusStudyItemsFn: async ({ data }) => {
    calls.push(`items ${data.chunk.range}`);
    return { ...meta, promptVersions: { flashcards: 1, exam: 1 }, ...itemsFor(data.chunk) };
  },
  aplusCardsFn: async ({ data }) => ({
    ...meta,
    promptVersion: 1,
    cards: itemsFor(data.chunk).cards,
  }),
  aplusExamFn: async ({ data }) => ({
    ...meta,
    promptVersion: 1,
    questions: itemsFor(data.chunk).questions,
  }),
  aplusVerifyFn: async ({ data }) => ({
    results: data.items.map((i) => ({
      id: i.id,
      answerIndex: i.options.findIndex((o) => o.startsWith("Right")),
      supported: true,
      ambiguous: false,
    })),
  }),
  aplusRegenerateItemsFn: async () => ({ cards: [], questions: [] }),
  aplusLogTimingFn: async () => ({ ok: true }),
  checkDuplicateDocumentFn: async () => ({ ok: true, data: null }),
  saveAiStudyDocumentFn: async () => ({ ok: true, data: { id: "doc-1" } }),
  upsertAiStudyJobFn: async () => ({ ok: true, data: null }),
  saveAiStudySetFn: async () => ({ ok: true, data: null }),
  getAiStudyJobDetailFn: async () => ({ ok: false }),
  getAiStudySetDetailFn: async () => ({ ok: false }),
};

const forward = (names) =>
  names.map((n) => `export const ${n} = (...a) => globalThis.__fake.${n}(...a);`).join("\n");
const STUBS = {
  "@/lib/api/aplus.functions": forward(
    Object.keys(globalThis.__fake).filter((n) => n.startsWith("aplus")),
  ),
  "@/lib/api/ai-study-db.functions": forward(
    Object.keys(globalThis.__fake).filter((n) => !n.startsWith("aplus")),
  ),
  "@/components/ai-study/text-extraction": "export const extractFileText = async (f) => f.text();",
  "@/lib/notification-store": "export const sendBrowserNotification = () => {};",
};
register(
  "data:text/javascript," +
    encodeURIComponent(`const stubs = ${JSON.stringify(STUBS)};
export async function resolve(specifier, context, next) {
  return stubs[specifier]
    ? { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true }
    : next(specifier, context);
}`),
  import.meta.url,
);

const { runAplus, verifyStudySetAnswers } = await import("@/lib/aplus/engine");
const { getStudySetById, getStudySets } = await import("@/lib/study-set-store");
// The app lists the student's sets before any upload. Doing the same matters: the store's very
// first read hands out its built-in sample list itself, and a set created then is reset later.
getStudySets();
const { getBlob } = await import("@/lib/aplus/blob");

const flushAsync = (ms = 60) => new Promise((r) => setTimeout(r, ms));

/* ── The test ───────────────────────────────────────────────── */
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(
      `  ✗ ${name}\n    ${err instanceof Error ? err.stack.split("\n").slice(0, 4).join("\n    ") : err}`,
    );
  }
}

const book = Array.from({ length: 30 }, (_, i) => {
  const head = i % 10 === 0 ? `Chapter ${i / 10 + 1}\n` : "";
  const body = Array.from(
    { length: 12 },
    (_, l) =>
      `Sentence ${l} of page ${i + 1} describes how the ${WORDS[(i + l) % WORDS.length]} process changes with time.`,
  );
  return `--- [Page ${i + 1} of 30] ---\n${head}${body.join("\n")}`;
}).join("\n\n");

console.log("\nA whole generation");
await test("a new 30-page upload finishes with notes, cards and questions for every page", async () => {
  let latestReport = null;
  const stuck = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("generation never finished")), 20_000),
  );
  const result = await Promise.race([
    runAplus({
      file: new File([book], "book.txt", { type: "text/plain" }),
      creds: {},
      onVerificationUpdate: (_setId, report) => {
        latestReport = report;
      },
    }),
    stuck,
  ]);
  assert.ok(result.ok, `generation failed: ${result.error ?? JSON.stringify(result)}`);
  assert.ok(
    !result.report.warnings.some((w) => /could not be independently verified/i.test(w)),
    `unexpected premature unverified warning: ${JSON.stringify(result.report.warnings)}`,
  );
  const setBefore = getStudySetById(result.setId);
  const beforeQuestions = getBlob(setBefore.aplus.examRef).questions;
  const beforeOrder = new Map(beforeQuestions.map((q) => [q.id, q.options]));
  const notes = getBlob(setBefore.aplus.notesRef)
    .chapters.map((c) => c.markdown)
    .join("\n");
  const missing = Array.from({ length: 30 }, (_, i) => i + 1).filter(
    (p) => !notes.includes(`[Page ${p}]`),
  );
  assert.deepEqual(missing, [], "pages with no notes");
  assert.ok(setBefore.flashcards.length >= 20, `${setBefore.flashcards.length} flashcards`);
  assert.ok(beforeQuestions.length >= 20, "exam questions");

  for (let i = 0; i < 40 && !latestReport; i++) await flushAsync(50);
  assert.ok(latestReport, "background verification callback should fire");
  assert.equal(latestReport.verified.unverified, 0, "all questions should now be verified");
  assert.ok(latestReport.verified.confirmed >= 20, "confirmed count updated");
  assert.ok(
    !latestReport.warnings.some((w) => /could not be independently verified/i.test(w)),
    `stale warning persisted after verification: ${JSON.stringify(latestReport.warnings)}`,
  );
  const setAfter = getStudySetById(result.setId);
  const afterQuestions = getBlob(setAfter.aplus.examRef).questions;
  for (const q of afterQuestions) {
    assert.deepEqual(
      q.options,
      beforeOrder.get(q.id),
      "background verification must preserve shuffled option order",
    );
  }
});

await test("background verification flags bad questions and removes them from quizzes", async () => {
  const origVerify = globalThis.__fake.aplusVerifyFn;
  let flaggedOne = false;
  globalThis.__fake.aplusVerifyFn = async ({ data }) => ({
    results: data.items.map((item, idx) => {
      const rightIdx = item.options.findIndex((o) => o.startsWith("Right"));
      if (!flaggedOne && idx === 0) {
        flaggedOne = true;
        return { id: item.id, answerIndex: (rightIdx + 1) % item.options.length, supported: true, ambiguous: false };
      }
      return { id: item.id, answerIndex: rightIdx, supported: true, ambiguous: false };
    }),
  });
  let latestReport = null;
  try {
    const res = await runAplus({
      file: new File([book], "book-flag.txt", { type: "text/plain" }),
      allowDuplicate: true,
      skipCache: true,
      creds: {},
      onVerificationUpdate: (_id, report) => {
        latestReport = report;
      },
    });
    assert.ok(res.ok);
    for (let i = 0; i < 40 && !latestReport; i++) await flushAsync(50);
    assert.ok(latestReport);
    assert.equal(latestReport.verified.flagged, 1);
    const set = getStudySetById(res.setId);
    const flaggedIds = getBlob(set.aplus.examRef)
      .questions.filter((q) => q.verification === "review")
      .map((q) => q.id);
    assert.equal(flaggedIds.length, 1);
    assert.ok(
      !set.quizzes.some((qz) => flaggedIds.includes(qz.id)),
      "flagged question must be removed from set.quizzes",
    );
  } finally {
    globalThis.__fake.aplusVerifyFn = origVerify;
  }
});

await test("persistent verification failure records accurate warning and verifyStudySetAnswers clears it later", async () => {
  const origVerify = globalThis.__fake.aplusVerifyFn;
  globalThis.__fake.aplusVerifyFn = async () => {
    throw new Error("provider overloaded");
  };
  let latestReport = null;
  try {
    const res = await runAplus({
      file: new File([book], "book-fail-verify.txt", { type: "text/plain" }),
      allowDuplicate: true,
      skipCache: true,
      creds: {},
      onVerificationUpdate: (_id, report) => {
        latestReport = report;
      },
    });
    assert.ok(res.ok);
    for (let i = 0; i < 600 && !latestReport; i++) await flushAsync(50);
    assert.ok(latestReport, "verification failure report should persist");
    assert.ok(latestReport.verified.unverified > 0);
    assert.ok(
      latestReport.warnings.some((w) => /could not be independently verified/i.test(w)),
      "persistent failure must warn user",
    );

    // Provider recovers; student clicks Verify answers on the existing set
    globalThis.__fake.aplusVerifyFn = origVerify;
    const manual = await verifyStudySetAnswers({ setId: res.setId, creds: {} });
    assert.ok(manual.ok, manual.error);
    assert.equal(manual.remainingUnverified, 0);
    assert.ok(
      !manual.report.warnings.some((w) => /could not be independently verified/i.test(w)),
      "manual verification must clear stale warning",
    );
  } finally {
    globalThis.__fake.aplusVerifyFn = origVerify;
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
