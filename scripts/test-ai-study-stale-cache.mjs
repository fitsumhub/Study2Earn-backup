/**
 * Regression tests for two ways a browser could damage a study set saved on the server:
 *  1. saving back a copy whose fill-in-the-blank answers the server had hidden;
 *  2. keeping (and later uploading) cached notes after the set was rebuilt on the server.
 * Uses in-memory PGlite and a fake localStorage.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
import assert from "node:assert/strict";

const { getDb, q, q1 } = await import("@/server/db/client.server");
const svc = await import("@/server/services/ai-study.server");
let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

console.log("\n=== AI Study: stale browser copies ===");
await getDb();
const user = await q1(`select id, email, name, role from users order by created_at asc limit 1`);
const SET = "set-stale-test";
const blank = {
  id: "b1",
  topic: "Loops",
  sentenceWithBlank: "A for loop is a [counting] loop.",
  blankAnswer: "counting",
  acceptedAlternatives: ["count"],
  explanation: "It repeats a known number of times.",
};
const examBlank = {
  id: "e1",
  type: "fill-blank",
  question: "The [break] statement ends a loop.",
  answer: "break",
  acceptable: ["break;"],
  explanation: "It exits at once.",
};
const stored = async () =>
  q1(`select data_json, aplus_notes_json, aplus_exam_json from ai_study_sets where id = $1`, [SET]);

await svc.saveStudySet(user, {
  id: SET,
  title: "Loops",
  data: { fillBlanks: [blank], flashcards: [] },
  aplusNotes: { chapters: [{ chapterId: "ch-1", title: "New", markdown: "new" }] },
  aplusExam: { questions: [examBlank] },
});

await check(
  "The server hides the answers, and saving that copy back keeps them stored",
  async () => {
    const detail = await svc.getStudySetDetail(user, SET);
    assert.equal(detail.data.fillBlanks[0].redacted, true);
    assert.equal(detail.data.fillBlanks[0].blankAnswer, undefined);
    await svc.saveStudySet(user, {
      id: SET,
      title: "Loops renamed",
      data: detail.data,
      aplusExam: detail.aplusExam,
    });
    const row = await stored();
    assert.deepEqual(row.data_json.fillBlanks[0], blank);
    assert.deepEqual(row.aplus_exam_json.questions[0], examBlank);
    assert.equal(
      (await q1(`select title from ai_study_sets where id = $1`, [SET])).title,
      "Loops renamed",
    );
  },
);

await check("A student's own answer is kept when the hidden fields are restored", async () => {
  const detail = await svc.getStudySetDetail(user, SET);
  detail.data.fillBlanks[0].userAnswer = "counting";
  await svc.saveStudySet(user, { id: SET, title: "Loops", data: detail.data });
  const item = (await stored()).data_json.fillBlanks[0];
  assert.equal(item.userAnswer, "counting");
  assert.equal(item.blankAnswer, "counting");
});

await check("Real edits still save, and removed or new questions are respected", async () => {
  const edited = { ...blank, blankAnswer: "count-controlled" };
  const added = { ...blank, id: "b2" };
  await svc.saveStudySet(user, { id: SET, title: "Loops", data: { fillBlanks: [edited, added] } });
  assert.deepEqual((await stored()).data_json.fillBlanks, [edited, added]);
  await svc.saveStudySet(user, { id: SET, title: "Loops", data: { fillBlanks: [added] } });
  assert.deepEqual((await stored()).data_json.fillBlanks, [added]);
});
await q(`delete from ai_study_sets where id = $1`, [SET]);

// ── Browser side ──
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => void mem.set(k, String(v)),
  removeItem: (k) => void mem.delete(k),
  key: (i) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size;
  },
};
globalThis.window = Object.assign(new EventTarget(), { localStorage: globalThis.localStorage });
const store = await import("@/lib/study-set-store");
const { putBlob, getBlob } = await import("@/lib/aplus/blob");

const localSet = (id, generatedAt) => {
  const notesRef = putBlob({ chapters: [{ title: "Old" }] });
  const examRef = putBlob({ questions: [{ id: "old" }] });
  store.saveStudySet({
    id,
    title: id,
    subject: "General",
    courseCode: "GEN 1000",
    description: "",
    sources: [],
    flashcards: [],
    quizzes: [],
    writtenTests: [],
    fillBlanks: [],
    aplus: { version: 1, jobId: "j", notesRef, examRef, chapters: [], generatedAt },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  });
  return { notesRef, examRef };
};
const serverRow = (id, generatedAt, refs, updatedAt) => ({
  id,
  title: id,
  subject: "General",
  courseCode: "GEN 1000",
  description: "",
  isFavorite: false,
  isArchived: false,
  data: {
    flashcards: [],
    quizzes: [],
    aplus: { version: 1, jobId: "j", chapters: [], ...refs, generatedAt },
  },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt,
  lastStudiedAt: updatedAt,
});
const FUTURE = "2099-01-01T00:00:00.000Z";
const T1 = "2026-01-01T00:00:00.000Z";
const T2 = "2026-02-01T00:00:00.000Z";

await check("Notes and exam cached before a server rebuild are dropped", async () => {
  const refs = localSet("rebuilt", T1);
  assert.ok(getBlob(refs.notesRef));
  store.hydrateStudySetsFromServer({ sets: [serverRow("rebuilt", T2, refs, FUTURE)] });
  assert.equal(getBlob(refs.notesRef), null);
  assert.equal(getBlob(refs.examRef), null);
});

await check("An unchanged set keeps its cache", async () => {
  const refs = localSet("same", T1);
  store.hydrateStudySetsFromServer({ sets: [serverRow("same", T1, refs, FUTURE)] });
  assert.ok(getBlob(refs.notesRef));
  assert.ok(getBlob(refs.examRef));
});

await check("Newer work in this browser is not dropped", async () => {
  const refs = localSet("newer", T2);
  store.hydrateStudySetsFromServer({
    sets: [serverRow("newer", T1, refs, "2020-01-01T00:00:00.000Z")],
  });
  assert.ok(getBlob(refs.notesRef));
});

console.log(`\n${passed} checks passed.\n`);
process.exit(0);
