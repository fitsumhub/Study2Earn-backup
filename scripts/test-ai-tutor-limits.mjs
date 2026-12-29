/**
 * Regression test: the AI Tutor must never send a message the server rejects as too big.
 * Before the fix the browser sent up to 12,000 characters of study material to a server
 * that accepts 8,000, so every long set failed with a raw "Too big" validation error.
 */

import { strict as assert } from "node:assert";

const {
  AI_TUTOR_MESSAGE_MAX_CHARS,
  buildTutorContextMessage,
  isTutorTooLongError,
} = await import("../src/lib/ai-study-limits.ts");

// The server schema rejects anything longer than the shared limit.
const serverAccepts = (text) => text.length <= AI_TUTOR_MESSAGE_MAX_CHARS;

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
};

console.log("AI Tutor message limits");

check("the old 12,000-character material never reaches the server", () => {
  const big = "x".repeat(12000);
  const message = buildTutorContextMessage(big, "What is BI?");
  assert.ok(message !== null);
  assert.ok(serverAccepts(message), `message is ${message.length} chars`);
});

check("material is trimmed, not the question", () => {
  const message = buildTutorContextMessage("a".repeat(20000), "Explain KPIs");
  assert.ok(message.endsWith("\n\nStudent Question: Explain KPIs"));
  assert.ok(message.startsWith("Loaded Study Material:\n"));
});

check("short material is sent whole", () => {
  const message = buildTutorContextMessage("Short notes.", "Q?");
  assert.equal(message, "Loaded Study Material:\nShort notes.\n\nStudent Question: Q?");
});

check("a question that cannot fit returns null so the UI can ask for a shorter one", () => {
  assert.equal(buildTutorContextMessage("notes", "q".repeat(AI_TUTOR_MESSAGE_MAX_CHARS)), null);
});

check("the server's 'too big' validation message is recognised", () => {
  const zodMessage =
    '[ { "origin": "string", "code": "too_big", "maximum": 8000, "inclusive": true, ' +
    '"path": [ "messages", 0, "content" ], "message": "Too big: expected string to have <=8000 characters" } ]';
  assert.equal(isTutorTooLongError(zodMessage), true);
  assert.equal(isTutorTooLongError("Request timed out."), false);
});

console.log(`\n${passed} tutor limit checks passed`);
