/**
 * Running a study set's generation again ("Retry with AI", resume) from a browser that does not hold
 * the job: its text and results have to come back from the server copy first.
 */
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = { dispatchEvent: () => true, addEventListener() {}, removeEventListener() {} };

const jobs = await import("../src/lib/aplus/jobs.ts");
const { aiReplacedSomething, sectionStandIn, withoutOfflineParts } =
  await import("../src/lib/aplus/concurrency.ts");

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    store.clear();
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ✗ ${name}\n    ${String(err.message).split("\n").join("\n    ")}`);
  }
}

const TEXT = "--- [Page 1 of 1] ---\nA cell is the basic unit of life.";
const RESULTS = { c1: { engine: "offline", offline: ["notes"], notes: "## Cells\n- A cell." } };
const serverCopy = (id, extra = {}) => ({
  id,
  fingerprint: `fp-${id}`,
  fileName: "cells.pdf",
  fileSize: 10,
  extractedText: TEXT,
  results: RESULTS,
  ...extra,
});
/** A server that records what it was asked for. */
function server(copy) {
  const asked = [];
  return {
    asked,
    fetch: async (id) => {
      asked.push(id);
      return copy;
    },
  };
}

console.log("\n[1] Getting a job back for another run");

await test("a job this browser holds is used as it is, without asking the server", async () => {
  jobs.createJob({ id: "here", fingerprint: "f", fileName: "a.pdf", fileSize: 1, text: "local" });
  const srv = server(serverCopy("here"));
  const { job, text } = await jobs.jobForRerun("here", srv.fetch);
  assert.equal(job.id, "here");
  assert.equal(text, "local");
  assert.deepEqual(srv.asked, []);
});

await test("a job listed from the account but without its text gets text and results back", async () => {
  const listed = { status: "done", stage: "save", setId: "set-1", createdAt: 1, updatedAt: 2 };
  jobs.hydrateJobsFromServer([serverCopy("listed", listed)]);
  assert.equal(jobs.loadText(jobs.getJob("listed")), null);
  const srv = server(serverCopy("listed"));
  const { job, text } = await jobs.jobForRerun("listed", srv.fetch);
  assert.equal(text, TEXT);
  assert.deepEqual(jobs.loadResults(job), RESULTS);
  assert.equal(job.setId, "set-1", "still tied to its study set");
  assert.deepEqual(srv.asked, ["listed"]);
});

await test("a job this browser never had is recreated under the same id", async () => {
  const onAccount = {
    status: "done",
    stage: "save",
    setId: "set-9",
    message: "Generation complete",
    tasks: { notes: "done", flashcards: "done", exam: "done" },
    logs: [{ t: 1, msg: "Finished" }],
  };
  const srv = server(serverCopy("away", { ...onAccount, info: { unitKind: "page", units: 1 } }));
  const { job, text } = await jobs.jobForRerun("away", srv.fetch);
  assert.equal(job.id, "away");
  assert.equal(job.fileName, "cells.pdf");
  assert.equal(text, TEXT);
  assert.deepEqual(jobs.loadResults(job), RESULTS);
  assert.equal(jobs.getJob("away")?.id, "away", "kept for next time");
  assert.equal(job.status, "done", "a finished job must not come back as an interrupted one");
  assert.equal(job.setId, "set-9");
  // the job is saved back to the account: what it already records must not be blanked
  assert.equal(job.message, "Generation complete");
  assert.deepEqual(job.tasks, onAccount.tasks);
  assert.deepEqual(job.logs, onAccount.logs);
});

await test("an unreachable server or a missing document leaves the gap for the caller to report", async () => {
  const offline = await jobs.jobForRerun("gone", async () => {
    throw new TypeError("Failed to fetch");
  });
  assert.equal(offline.job, undefined);
  assert.equal(offline.text, null);

  const noText = await jobs.jobForRerun(
    "bare",
    server(serverCopy("bare", { extractedText: "" })).fetch,
  );
  assert.equal(noText.job, undefined);
  assert.equal(noText.text, null);
});

console.log("\n[2] What a retry with AI redoes");

await test("only the parts the offline engine wrote are cleared", () => {
  const redo = withoutOfflineParts({
    ...RESULTS,
    c2: { engine: "ai", notes: "## Genes\n- A gene." },
  });
  assert.equal(redo.cleared, 1);
  assert.equal(redo.results.c1?.notes, undefined);
  assert.equal(redo.results.c2.notes, "## Genes\n- A gene.");
});

await test("no stored results is reported as unknown, not as 'already written by AI'", () => {
  assert.equal(withoutOfflineParts({}), null);
});

await test("during a retry, a part the AI does not answer keeps the old offline text", () => {
  const rebuilt = () => ({ notes: "rebuilt" });
  const kept = sectionStandIn("notes", RESULTS.c1, rebuilt, true);
  assert.deepEqual(kept, { value: RESULTS.c1.notes, usedOffline: true });
  // a regeneration (the user asked for a new version) still rebuilds offline text
  assert.deepEqual(sectionStandIn("notes", RESULTS.c1, rebuilt), {
    value: "rebuilt",
    usedOffline: true,
  });
});

await test("a retry counts only when the AI replaced an offline part", () => {
  const ai = { engine: "ai", notes: "## Cells\n- Written by AI." };
  assert.equal(aiReplacedSomething(RESULTS, { c1: ai }), true);
  assert.equal(aiReplacedSomething(RESULTS, { c1: RESULTS.c1 }), false);
  assert.equal(aiReplacedSomething(RESULTS, {}), false);
  assert.equal(aiReplacedSomething({ c2: ai }, { c2: ai }), false);
});

console.log(`\n${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
