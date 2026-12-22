import assert from "node:assert/strict";

// Mock localStorage for node environment
const storage = {};
globalThis.localStorage = {
  getItem: (key) => storage[key] ?? null,
  setItem: (key, val) => {
    storage[key] = String(val);
  },
  removeItem: (key) => {
    delete storage[key];
  },
  clear: () => {
    for (const k of Object.keys(storage)) delete storage[k];
  },
};
globalThis.window = {
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
};

import {
  INTEGRITY_RULE_META,
  DEFAULT_RULES,
  readIntegrityRules,
  updateIntegrityRule,
  resetIntegrityRules,
  readIntegrityEvents,
  recordIntegrityEvent,
  setIntegrityEventStatus,
  resolveAllIntegrityEvents,
  dismissAllIntegrityEvents,
  clearIntegrityEvents,
} from "../src/lib/integrity-store.ts";

console.log("\n============================================================");
console.log("   STUDY2EARN ADMIN ANTI-CHEATING CONTROL SUITE VERIFICATION");
console.log("============================================================\n");

// [SUITE 1] Rule Definitions & Metadata Coverage
console.log("[SUITE 1] 12 Enterprise Anti-Cheat Shields & Metadata");
assert.equal(
  INTEGRITY_RULE_META.length,
  12,
  "Must contain exactly 12 configured anti-cheat shields",
);

const ruleIds = INTEGRITY_RULE_META.map((m) => m.id);
const requiredRules = [
  "tabSwitchProctor",
  "copyPasteBlock",
  "devtoolsBlock",
  "examRush",
  "aiPlagiarism",
  "idleReading",
  "speedReading",
  "dailyCap",
  "multiDevice",
  "withdrawalHold",
  "bankSyndicate",
  "inactivityDecay",
];

for (const rule of requiredRules) {
  assert.ok(ruleIds.includes(rule), `Shield "${rule}" must be registered in metadata`);
}
console.log("  ✓ All 12 required anti-cheat shields are registered with full metadata");

// Verify categories
const categories = new Set(INTEGRITY_RULE_META.map((m) => m.category));
assert.ok(categories.has("exam"), "Must have exam proctoring category");
assert.ok(categories.has("reading"), "Must have reading timer category");
assert.ok(categories.has("fraud"), "Must have financial fraud category");
assert.ok(categories.has("account"), "Must have account security category");
console.log("  ✓ Shields span all 4 security vectors (exam, reading, fraud, account)");

// [SUITE 2] Default Rules & Updates
console.log("\n[SUITE 2] Rule Reading, Updating & Persistence");
const initialRules = readIntegrityRules();
assert.equal(
  initialRules.tabSwitchProctor.enabled,
  true,
  "tabSwitchProctor must be enabled by default",
);
assert.equal(
  initialRules.tabSwitchProctor.threshold,
  3,
  "tabSwitchProctor threshold defaults to 3",
);
assert.equal(
  initialRules.copyPasteBlock.enabled,
  true,
  "copyPasteBlock must be enabled by default",
);
assert.equal(initialRules.devtoolsBlock.enabled, true, "devtoolsBlock must be enabled by default");
assert.equal(initialRules.bankSyndicate.enabled, true, "bankSyndicate must be enabled by default");
console.log("  ✓ Default rule configuration contains all live shields armed");

// Update a rule threshold & penalty
updateIntegrityRule("tabSwitchProctor", { threshold: 1, penalty: 100 });
const updated = readIntegrityRules();
assert.equal(updated.tabSwitchProctor.threshold, 1, "Threshold must update in storage");
assert.equal(updated.tabSwitchProctor.penalty, 100, "Penalty must update in storage");
console.log("  ✓ Live threshold and penalty updates persist in store");

// Reset rules
resetIntegrityRules();
const reset = readIntegrityRules();
assert.equal(reset.tabSwitchProctor.threshold, 3, "Threshold resets to default");
console.log("  ✓ Reset to safe defaults restores calibrated values");

// [SUITE 3] Incident Recording & Violation Feed
console.log("\n[SUITE 3] Incident Audit Log & Proctoring Violation Feed");
clearIntegrityEvents();
assert.equal(readIntegrityEvents().length, 0, "Log should be empty after clear");

// Record a tab-switching violation
recordIntegrityEvent({
  rule: "tabSwitchProctor",
  student: "Test Student A",
  detail: "Switched browser tabs 4 times during Physics mock exam",
  penalty: 50,
  severity: "high",
});

// Record an exam rush violation
recordIntegrityEvent({
  rule: "examRush",
  student: "Test Student B",
  detail: "Submitted 40 questions in 15 seconds",
  penalty: 120,
  severity: "high",
});

// Record a ghost reader violation
recordIntegrityEvent({
  rule: "idleReading",
  student: "Test Student A",
  detail: "Idle 20m on textbook PDF without interaction",
  penalty: 5,
  severity: "medium",
});

const loggedEvents = readIntegrityEvents();
assert.equal(loggedEvents.length, 3, "Should have recorded 3 events");
assert.equal(loggedEvents[0].student, "Test Student A", "Latest event is prepended");
assert.equal(loggedEvents[0].rule, "idleReading");
assert.equal(loggedEvents[0].status, "auto");
console.log("  ✓ Multiple violation vectors recorded with auto status and penalties");

// [SUITE 4] Administrative Actions: Confirm, Pardon, Batch Resolve
console.log("\n[SUITE 4] Administrative Review & Batch Actions");
const eventId = loggedEvents[0].id;
setIntegrityEventStatus(eventId, "reviewed");
const afterReview = readIntegrityEvents();
assert.equal(
  afterReview.find((e) => e.id === eventId)?.status,
  "reviewed",
  "Status updated to reviewed",
);
console.log("  ✓ Individual flag confirmed/reviewed successfully");

// Batch resolve all remaining auto events
resolveAllIntegrityEvents();
const afterBatch = readIntegrityEvents();
const openEvents = afterBatch.filter((e) => e.status === "auto");
assert.equal(openEvents.length, 0, "No open events remaining after batch resolution");
assert.equal(
  afterBatch.filter((e) => e.status === "reviewed").length,
  3,
  "All 3 events are now reviewed",
);
console.log("  ✓ 1-Click resolve all auto-flags successfully marks pending incidents reviewed");

// Batch dismiss
dismissAllIntegrityEvents(); // None currently auto
recordIntegrityEvent({
  rule: "copyPasteBlock",
  student: "False Positive Student",
  detail: "Accidental copy attempt",
  penalty: 10,
  severity: "low",
});
dismissAllIntegrityEvents();
const afterDismiss = readIntegrityEvents();
assert.equal(afterDismiss[0].status, "dismissed", "Auto event was dismissed");
console.log("  ✓ 1-Click dismiss marks false-positive incidents dismissed");

console.log("\n============================================================");
console.log("  🎉 ALL 4/4 ANTI-CHEATING CONTROL TEST SUITES PASSED!");
console.log("============================================================\n");
