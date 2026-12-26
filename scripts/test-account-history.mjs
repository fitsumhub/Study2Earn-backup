/**
 * Study history kept in the browser belongs to one account: it must not show after sign-out or to
 * the next account, and every page must read the signed-in account's study sets.
 */
import assert from "node:assert/strict";

// Browser storage stand-in, installed before the stores are loaded.
const storage = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};
globalThis.dispatchEvent = () => true;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};

const { saveRegisteredUser, signIn, signOut } = await import("@/lib/auth-store");
const { readMistakes, writeMistakes } = await import("@/lib/mistake-store");
const { readExamAttempts, recordExamAttempt } = await import("@/hooks/use-exam-progress");
const { readExamSession, writeExamSession } = await import("@/lib/exam-session-store");
const { getStudySets } = await import("@/lib/study-set-store");

const account = (id) => ({ id, name: id, email: `${id}@example.invalid`, role: "student" });
const signInAs = (id) => {
  saveRegisteredUser(account(id));
  signIn(account(id));
};
const mistake = (questionId) => ({ questionId, resolved: false });
const session = { courseId: "anthropology", chapterId: "ch-1", attemptId: "a1", endsAt: 1 };

let passed = 0;
let failed = 0;
const test = (name, fn) => {
  storage.clear();
  try {
    fn();
    passed += 1;
    console.log(`  ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name}\n        ${error.message.split("\n")[0]}`);
  }
};
const history = () => [readMistakes().length, readExamAttempts().length, !!readExamSession()];

test("history is gone after sign-out and hidden from the next account", () => {
  signInAs("STU-A");
  writeMistakes([mistake("q1")]);
  recordExamAttempt("anthropology", "ch-1", 40, false, "s1", 0);
  writeExamSession(session);
  assert.deepEqual(history(), [1, 1, true]);
  signOut();
  assert.deepEqual(history(), [0, 0, false], "signed out");
  signInAs("STU-B");
  assert.deepEqual(history(), [0, 0, false], "second account");
  signInAs("STU-A");
  assert.deepEqual(history(), [1, 1, true], "first account again");
});

test("history saved by the old shared keys moves to the browser's only account", () => {
  saveRegisteredUser(account("STU-A"));
  localStorage.setItem("study2earn-mistakes", JSON.stringify([mistake("old")]));
  assert.equal(readMistakes().length, 0, "not shown signed out");
  signInAs("STU-A");
  assert.equal(readMistakes()[0]?.questionId, "old");
});

test("old history with no clear owner is shown to nobody and kept", () => {
  saveRegisteredUser(account("STU-A"));
  saveRegisteredUser(account("STU-B"));
  localStorage.setItem("study2earn-mistakes", JSON.stringify([mistake("old")]));
  signInAs("STU-A");
  assert.equal(readMistakes().length, 0);
  assert.ok(localStorage.getItem("study2earn-mistakes"), "record still stored");
});

test("a guest keeps their own history, which an account does not inherit", () => {
  writeMistakes([mistake("guest")]);
  assert.equal(readMistakes().length, 1);
  signInAs("STU-A");
  assert.equal(readMistakes().length, 0);
});

test("any page reads the signed-in account's study sets, without opening AI Study", () => {
  signInAs("STU-A");
  const own = { ...getStudySets()[0], id: "set-own", title: "Own notes" };
  localStorage.setItem(
    "study2earn-ai-study-sets-v3:u:STU-A",
    JSON.stringify([own, ...getStudySets().filter((s) => s.id !== "set-own")]),
  );
  assert.ok(getStudySets().some((s) => s.id === "set-own"));
  signOut();
  assert.ok(!getStudySets().some((s) => s.id === "set-own"), "not shown signed out");
});

console.log(`\n${passed} passed, ${failed} failed.`);
if (failed) process.exit(1);
