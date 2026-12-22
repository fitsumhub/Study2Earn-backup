import assert from "node:assert/strict";
import { QUESTION_COUNT_OPTIONS } from "../src/components/ai-study/demo-content.ts";
import { runMoreQuizGeneration } from "../src/lib/ai-study-generation.server.ts";

console.log("\n=====================================================");
console.log("   AI Study Quiz Question Count (5, 10, 20, 25) Test ");
console.log("=====================================================\n");

// 1. Check user-facing question options constants
console.log("[TEST 1] QUESTION_COUNT_OPTIONS constant");
assert.deepEqual(
  Array.from(QUESTION_COUNT_OPTIONS),
  [5, 10, 20, 25],
  "QUESTION_COUNT_OPTIONS must be [5, 10, 20, 25]",
);
console.log("  ✓ QUESTION_COUNT_OPTIONS is strictly [5, 10, 20, 25].\n");

// 2. Test generation for each count: 5, 10, 20, 25
const testCounts = [5, 10, 20, 25];

for (const targetCount of testCounts) {
  console.log(`[TEST 2.${targetCount}] Generating ${targetCount} Quiz Questions`);
  const res = await runMoreQuizGeneration({
    topic: "Computer Science: Database Normalization & ACID Transactions",
    count: targetCount,
    difficulty: "medium",
  });

  assert.ok(res.ok, `Generation for ${targetCount} questions must succeed`);
  assert.equal(
    res.data.length,
    targetCount,
    `Result must contain exactly ${targetCount} questions, got ${res.data.length}`,
  );

  res.data.forEach((q, idx) => {
    assert.ok(q.question && q.question.length > 10, `Question ${idx} must have non-empty prompt`);
    assert.ok(
      Array.isArray(q.options) && q.options.length === 4,
      `Question ${idx} must have 4 options`,
    );
    assert.ok(
      q.correctIndex >= 0 && q.correctIndex <= 3,
      `Question ${idx} correctIndex must be 0-3`,
    );
    assert.ok(q.explanation && q.explanation.length > 5, `Question ${idx} must have explanation`);
    assert.ok(q.topic, `Question ${idx} must have topic`);
  });

  console.log(`  ✓ Successfully generated and verified ${res.data.length} questions.`);
}

console.log("\n=====================================================");
console.log("  All Quiz Question Count (5, 10, 20, 25) Tests PASSED! 🎉");
console.log("=====================================================\n");
