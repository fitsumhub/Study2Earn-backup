import assert from "node:assert/strict";
import { calculateFlashcardLimit } from "../src/components/ai-study/text-extraction.ts";
import {
  runCompleteStudySetGeneration,
  runMoreFlashcardsGeneration,
} from "../src/lib/ai-study-generation.server.ts";

console.log("\n=====================================================");
console.log("   AI Study Flashcard Limit & Minimum 10 Test Suite  ");
console.log("=====================================================\n");

// 1. Formula & Edge Cases
console.log("[TEST 1] calculateFlashcardLimit Formula & Invariants");

// 1-page document should yield strictly minimum 10 cards
const limit1Page = calculateFlashcardLimit({ pageCount: 1 });
assert.equal(limit1Page, 10, "1 page must produce at least 10 cards");

// 3-slide PPT should yield strictly minimum 10 cards
const limit3Slides = calculateFlashcardLimit({ slideCount: 3 });
assert.equal(limit3Slides, 10, "3 slides must produce at least 10 cards");

// 8 pages: 8 * 1.5 = 12 cards
const limit8Pages = calculateFlashcardLimit({ pageCount: 8 });
assert.equal(limit8Pages, 12, "8 pages should produce 12 cards (1.5 per page)");

// 20 slides: 20 * 1.5 = 30 cards
const limit20Slides = calculateFlashcardLimit({ slideCount: 20 });
assert.equal(limit20Slides, 30, "20 slides should produce 30 cards");

// 100 pages: capped at 50 cards
const limit100Pages = calculateFlashcardLimit({ pageCount: 100 });
assert.equal(limit100Pages, 50, "100 pages must cap at 50 cards");

// Text with page markers: "--- [Page 1 of 14] ---"
const markerText = `--- [Page 1 of 14] ---\nSome notes here...\n--- [Page 14 of 14] ---\nFinal exam notes.`;
const limitFromText = calculateFlashcardLimit({ text: markerText });
assert.equal(limitFromText, 21, "Text with 14 pages should compute 21 cards (14 * 1.5)");

console.log("  ✓ All boundary calculations satisfy minimum 10 cards and scaling rules.\n");

// 2. Offline Synthesis Guaranteed Minimum 10 Flashcards
console.log("[TEST 2] Offline Study Set Generation & Flashcard Decks");
const smallSnippet =
  "Freshman Physics covers Newtonian mechanics, kinematics, and energy conservation.";
const res = await runCompleteStudySetGeneration({
  text: smallSnippet,
  titleHint: "Introductory Physics",
  subjectHint: "Physics",
  pageCount: 2,
});

assert.ok(res.ok, "Generation should succeed");
assert.ok(Array.isArray(res.data.flashcards), "Flashcards must be an array");
assert.ok(
  res.data.flashcards.length >= 10,
  `Flashcard deck length must be >= 10, got ${res.data.flashcards.length}`,
);
res.data.flashcards.forEach((card, idx) => {
  assert.ok(card.front && card.front.length > 5, `Card ${idx} front must not be empty`);
  assert.ok(card.back && card.back.length > 5, `Card ${idx} back must not be empty`);
});
console.log(
  `  ✓ Generated study set contains ${res.data.flashcards.length} cards (strictly >= 10).\n`,
);

// 3. Scaled Generation with Higher Page Count
console.log("[TEST 3] Scaled Study Set Generation with 16 Pages");
const res16Pages = await runCompleteStudySetGeneration({
  text: smallSnippet,
  titleHint: "Advanced Mechanics",
  subjectHint: "Physics",
  pageCount: 16,
  targetFlashcardCount: 24,
});

assert.ok(res16Pages.ok, "Generation should succeed");
assert.equal(
  res16Pages.data.flashcards.length,
  24,
  `16 pages with target 24 must produce exactly 24 cards, got ${res16Pages.data.flashcards.length}`,
);
console.log(
  `  ✓ Generated study set scaled to ${res16Pages.data.flashcards.length} cards based on 16 pages.\n`,
);

// 4. On-Demand Flashcard Generation (runMoreFlashcardsGeneration)
console.log("[TEST 4] On-Demand Flashcard Generation (runMoreFlashcardsGeneration)");
const moreRes = await runMoreFlashcardsGeneration({
  topic: "Relational Algebra in Database Systems",
  count: 5, // user asked for 5, but system strictly enforces minimum 10
});

assert.ok(moreRes.ok, "runMoreFlashcardsGeneration must succeed");
assert.ok(
  moreRes.data.length >= 10,
  `runMoreFlashcardsGeneration must enforce minimum 10 cards, got ${moreRes.data.length}`,
);
console.log(
  `  ✓ On-demand generation enforced minimum 10 cards (produced ${moreRes.data.length} cards).\n`,
);

console.log("=====================================================");
console.log("  All Flashcard Limit & Minimum 10 Tests PASSED! 🎉");
console.log("=====================================================\n");
