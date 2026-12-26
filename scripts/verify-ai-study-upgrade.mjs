import assert from "node:assert/strict";
import { offlineTutorNotice, runAiChatCompletion } from "../src/lib/ai-study-generation.server.ts";

console.log("=== Testing what the tutor says without an AI provider ===");

// 1. No made-up lesson: the same plain notice whatever was asked
const english = offlineTutorNotice("Explain projectile motion", "en");
assert.match(english, /isn't available/);
assert.ok(!english.includes("$"), "no formula");
console.log("✓ English notice");
const amharic = offlineTutorNotice("በአማርኛ አስረዳኝ", "am");
assert.match(amharic, /አይገኝም/);
console.log("✓ Amharic notice");

// 8. Test runAiChatCompletion wrapper
const chatRes = await runAiChatCompletion({
  provider: "openai",
  course: "General Physics (Phys 1011)",
  tool: "explain",
  messages: [{ role: "user", content: "What is velocity?" }],
});
assert.equal(chatRes.ok, true, "Chat completion succeeds");
assert.ok(chatRes.content.length > 50, "Content generated");
assert.equal(
  chatRes.source,
  "curriculum_engine",
  "Falls back to curriculum engine when no api key",
);
console.log("✓ Chat completion wrapper verified");

console.log("\nAll AI Study tests PASSED! 🎉");
