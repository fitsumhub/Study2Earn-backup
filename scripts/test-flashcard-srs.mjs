import assert from "node:assert/strict";
import { formatWait, nextSrs, previewWaits } from "../src/lib/study-coach-store.ts";

const DAY = 86_400_000;
const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 15, 9, 0, 0);

console.log("\n=== Flashcard spaced-repetition scheduling ===\n");

// 1. A card never seen before
console.log("[TEST 1] First rating of a new card");
const again = nextSrs(undefined, "unfamiliar", NOW);
assert.equal(again.due - NOW, 10 * MIN, "Again: back in 10 minutes");
assert.equal(again.reps, 0);
assert.ok(again.ease < 2.5, "Again lowers the ease");

const hard = nextSrs(undefined, "learning", NOW);
assert.equal(hard.interval, 1, "Hard: 1 day");

const good = nextSrs(undefined, "familiar", NOW);
assert.equal(good.interval, 1, "Good on a new card: 1 day");
assert.equal(good.reps, 1);

const easy = nextSrs(undefined, "mastered", NOW);
assert.equal(easy.interval, 3, "Easy on a new card: 3 days");
assert.ok(easy.ease > 2.5, "Easy raises the ease");
console.log("  ✓ Again 10 min · Hard 1 day · Good 1 day · Easy 3 days\n");

// 2. The four answers are ordered from soonest to latest, for any history
console.log("[TEST 2] Ratings are ordered Again < Hard ≤ Good < Easy");
const histories = [
  undefined,
  { due: NOW, interval: 1, ease: 2.5, reps: 1 },
  { due: NOW, interval: 6, ease: 2.5, reps: 3 },
  { due: NOW, interval: 30, ease: 2.1, reps: 6 },
];
for (const prev of histories) {
  const d = (m) => nextSrs(prev, m, NOW).due;
  assert.ok(d("unfamiliar") < d("learning"), `Again before Hard (${JSON.stringify(prev)})`);
  assert.ok(d("learning") <= d("familiar"), `Hard not after Good (${JSON.stringify(prev)})`);
  assert.ok(d("familiar") < d("mastered"), `Good before Easy (${JSON.stringify(prev)})`);
}
console.log("  ✓ holds for new, young and mature cards\n");

// 3. Bounds on the ease factor
console.log("[TEST 3] Ease stays within 1.3 – 3.0");
let e = { due: NOW, interval: 5, ease: 2.5, reps: 4 };
for (let i = 0; i < 30; i++) e = nextSrs(e, "unfamiliar", NOW);
assert.equal(e.ease, 1.3, "repeated Again bottoms out at 1.3");
for (let i = 0; i < 30; i++) e = nextSrs(e, "mastered", NOW);
assert.equal(e.ease, 3, "repeated Easy tops out at 3");
console.log("  ✓ ease clamps at both ends\n");

// 4. Purity: the previous entry is never modified
console.log("[TEST 4] nextSrs does not mutate its input");
const frozen = Object.freeze({ due: NOW, interval: 4, ease: 2.5, reps: 2 });
nextSrs(frozen, "mastered", NOW);
assert.deepEqual(frozen, { due: NOW, interval: 4, ease: 2.5, reps: 2 });
console.log("  ✓ input unchanged\n");

// 5. Button labels
console.log("[TEST 5] formatWait");
assert.equal(formatWait(10 * MIN), "10 min");
assert.equal(formatWait(0), "1 min", "never shows 0");
assert.equal(formatWait(90 * MIN), "2 hr");
assert.equal(formatWait(1 * DAY), "1 day");
assert.equal(formatWait(3 * DAY), "3 days");
assert.equal(formatWait(13 * DAY), "13 days");
assert.equal(formatWait(14 * DAY), "2 weeks");
assert.equal(formatWait(35 * DAY), "5 weeks");
assert.equal(formatWait(90 * DAY), "3 months");
assert.equal(formatWait(400 * DAY), "1 yr");
console.log("  ✓ minutes, hours, days, weeks, months, years\n");

// 6. previewWaits matches the real schedule
console.log("[TEST 6] previewWaits agrees with nextSrs");
const srs = { c1: { due: NOW - DAY, interval: 6, ease: 2.5, reps: 3 } };
const waits = previewWaits("c1", NOW, srs);
for (const m of ["unfamiliar", "learning", "familiar", "mastered"]) {
  assert.equal(waits[m], formatWait(nextSrs(srs.c1, m, NOW).due - NOW), m);
}
const fresh = previewWaits("never-seen", NOW, srs);
assert.equal(fresh.unfamiliar, "10 min");
assert.equal(fresh.mastered, "3 days");
console.log("  ✓ buttons show exactly what rating the card would do\n");

console.log("All flashcard scheduling tests passed.\n");
