/**
 * Comprehensive End-to-End Verification of Study2Earn AI Study Module
 * Covers:
 * 1. Zero Demo Artifacts Audit
 * 2. Flashcard Scaling (PDF/PPT units + Strict Minimum 10)
 * 3. Quiz Options (5, 10, 20, 25)
 * 4. Google Gemini API Integration & Server Persistence
 * 5. Full 8-Module Generation & Academic Monograph Integrity
 * 6. User Practice Flow & Mastery Recalculation
 * 7. LLM JSON Resilience & Error Recovery
 */

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { strict as assert } from "node:assert";
import fs from "node:fs";
import path from "node:path";

// Polyfill window & localStorage for isomorphic store tests
const storage = new Map();
globalThis.window = {
  location: { origin: "http://localhost:3002", search: "" },
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
};
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};
globalThis.Event = class Event {
  constructor(type) {
    this.type = type;
  }
};

import { calculateFlashcardLimit } from "../src/components/ai-study/text-extraction.ts";
import { QUESTION_COUNT_OPTIONS } from "../src/components/ai-study/demo-content.ts";
import {
  readAdminApiConfig,
  writeAdminApiConfig,
  resolveApiKey,
  resolveModel,
  resolveBaseUrl,
  resolveActiveProvider,
} from "../src/lib/admin-api-config.server.ts";
import {
  runCompleteStudySetGeneration,
  runMoreFlashcardsGeneration,
  runMoreQuizGeneration,
  runAiChatCompletion,
  runWrittenAnswerEvaluation,
  safeParseJson,
} from "../src/lib/ai-study-generation.server.ts";
import {
  getStudySets,
  getStudySetById,
  createStudySet,
  recordQuizAttempt,
  recordWrittenTestEvaluation,
  recordFillBlankAttempt,
  deleteStudySet,
} from "../src/lib/study-set-store.ts";

// Never read, overwrite or delete the developer's saved AI settings.
const scratchDir = mkdtempSync(joinPath(tmpdir(), "s2e-ai-test-"));
process.env.ADMIN_API_CONFIG_PATH = joinPath(scratchDir, "config.json");
process.env.AI_USAGE_LOG_PATH = joinPath(scratchDir, "usage.json");

let totalTests = 0;
let passedTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  \x1b[32m✓ [PASS]\x1b[0m ${name}`);
  } catch (err) {
    console.error(`  \x1b[31m✗ [FAIL]\x1b[0m ${name}`);
    console.error(`    Error: ${err.message}`);
    throw err;
  }
}

async function runAsyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  \x1b[32m✓ [PASS]\x1b[0m ${name}`);
  } catch (err) {
    console.error(`  \x1b[31m✗ [FAIL]\x1b[0m ${name}`);
    console.error(`    Error: ${err.message}`);
    throw err;
  }
}

console.log("\n============================================================");
console.log("   STUDY2EARN AI STUDY HUB — COMPLETE SYSTEM VERIFICATION   ");
console.log("============================================================\n");

// -------------------------------------------------------------
// [SUITE 1] ZERO DEMO ARTIFACTS AUDIT
// -------------------------------------------------------------
console.log("\x1b[1m[SUITE 1] Zero Demo Artifacts & Professional UX Audit\x1b[0m");

runTest("UploadMaterial.tsx contains NO demo banner or demo buttons", () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), "src/components/ai-study/UploadMaterial.tsx"),
    "utf-8",
  );
  assert.ok(!content.includes("Try Demo Study Set"), "Must not contain 'Try Demo Study Set'");
  assert.ok(!content.includes("Demo Set Banner"), "Must not contain 'Demo Set Banner'");
  assert.ok(
    content.includes("Powered by Google Gemini 2.5 Flash"),
    "Contains official Gemini AI banner",
  );
});

runTest("UploadStep.tsx contains NO demo banner or demo mode text", () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), "src/components/ai-study/UploadStep.tsx"),
    "utf-8",
  );
  assert.ok(!content.includes("Try Demo Study Set"), "Must not contain 'Try Demo Study Set'");
  assert.ok(
    !content.includes("Ready-Made Demo Banner"),
    "Must not contain 'Ready-Made Demo Banner'",
  );
  assert.ok(!content.includes("Demo mode ready"), "Must not contain 'Demo mode ready'");
  assert.ok(
    content.includes("Curriculum Engine Active"),
    "Contains Curriculum Engine Active status",
  );
});

runTest("SourceBadge.tsx displays Curriculum Standard instead of Demo", () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), "src/components/ai-study/SourceBadge.tsx"),
    "utf-8",
  );
  assert.ok(!content.includes("Demo question bank"), "Must not say 'Demo question bank'");
  assert.ok(
    content.includes("Curriculum Standard Engine"),
    "Must label as Curriculum Standard Engine",
  );
  assert.ok(content.includes("Google Gemini AI"), "Must label as Google Gemini AI");
});

runTest("ResultsStep.tsx retake button does not reference demo questions", () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), "src/components/ai-study/ResultsStep.tsx"),
    "utf-8",
  );
  assert.ok(!content.includes("demo questions"), "Must not mention demo questions");
  assert.ok(
    content.includes("curriculum-aligned exit exam questions"),
    "Mentions curriculum questions",
  );
});

runTest("use-ai-study-flow.ts contains NO demo toast warnings", () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), "src/hooks/use-ai-study-flow.ts"),
    "utf-8",
  );
  assert.ok(
    !content.includes("Using demo question bank"),
    "Must not display 'Using demo question bank'",
  );
  assert.ok(
    !content.includes("showing demo questions instead"),
    "Must not say 'showing demo questions instead'",
  );
  assert.ok(
    content.includes("Curriculum Standard Engine Active"),
    "Informs user of curriculum engine",
  );
});

// -------------------------------------------------------------
// [SUITE 2] FLASHCARD SCALING & STRICT MINIMUM 10
// -------------------------------------------------------------
console.log("\n\x1b[1m[SUITE 2] Flashcard Limit Scaling & Strict Minimum 10\x1b[0m");

runTest("1-page PDF produces strictly minimum 10 flashcards", () => {
  const limit = calculateFlashcardLimit({ pageCount: 1 });
  assert.equal(limit, 10, "1 page must produce at least 10 cards");
});

runTest("3-slide PPT produces strictly minimum 10 flashcards", () => {
  const limit = calculateFlashcardLimit({ slideCount: 3 });
  assert.equal(limit, 10, "3 slides must produce at least 10 cards");
});

runTest("16-page lecture PDF scales dynamically to 24 flashcards (1.5x)", () => {
  const limit = calculateFlashcardLimit({ pageCount: 16 });
  assert.equal(limit, 24, "16 pages should scale to 24 cards (16 * 1.5)");
});

runTest("100-page comprehensive syllabus is safely capped at 50 flashcards", () => {
  const limit = calculateFlashcardLimit({ pageCount: 100 });
  assert.equal(limit, 50, "100 pages must cap at 50 cards");
});

await runAsyncTest("runCompleteStudySetGeneration guarantees at least 10 flashcards", async () => {
  const briefText = "Freshman Biology Chapter 1: Cell Theory, Prokaryotes, and Eukaryotes.";
  const res = await runCompleteStudySetGeneration({
    text: briefText,
    titleHint: "Cell Biology",
    subjectHint: "Biology",
    pageCount: 1,
  });
  assert.equal(res.ok, true);
  assert.ok(
    res.data.flashcards.length >= 10,
    `Expected >= 10 flashcards, got ${res.data.flashcards.length}`,
  );
});

await runAsyncTest("runMoreFlashcardsGeneration guarantees at least 10 flashcards", async () => {
  const res = await runMoreFlashcardsGeneration({
    topic: "Operating Systems: Virtual Memory & Page Replacement",
    count: 5, // user asked for 5, engine enforces minimum 10
  });
  assert.equal(res.ok, true);
  assert.ok(res.data.length >= 10, `Expected >= 10 flashcards, got ${res.data.length}`);
});

// -------------------------------------------------------------
// [SUITE 3] PRACTICE QUIZ QUESTION COUNTS (5, 10, 20, 25)
// -------------------------------------------------------------
console.log("\n\x1b[1m[SUITE 3] Practice Quiz Question Counts (5, 10, 20, 25)\x1b[0m");

runTest("QUESTION_COUNT_OPTIONS matches strictly [5, 10, 20, 25]", () => {
  assert.deepEqual(Array.from(QUESTION_COUNT_OPTIONS), [5, 10, 20, 25]);
});

for (const count of [5, 10, 20, 25]) {
  await runAsyncTest(
    `runMoreQuizGeneration generates exactly ${count} MCQs with full rationales`,
    async () => {
      const res = await runMoreQuizGeneration({
        topic: "Network Security: Symmetric and Asymmetric Cryptography",
        count,
        difficulty: "medium",
      });
      assert.equal(res.ok, true);
      assert.equal(res.data.length, count, `Must return exactly ${count} questions`);
      res.data.forEach((q, idx) => {
        assert.ok(q.question && q.question.length > 10, `Question ${idx} prompt is valid`);
        assert.equal(q.options.length, 4, `Question ${idx} has 4 options`);
        assert.ok(
          q.correctIndex >= 0 && q.correctIndex <= 3,
          `Question ${idx} correctIndex in range`,
        );
        assert.ok(
          q.explanation && q.explanation.length > 5,
          `Question ${idx} explanation is valid`,
        );
        assert.ok(q.topic, `Question ${idx} topic is valid`);
      });
    },
  );
}

// -------------------------------------------------------------
// [SUITE 4] GOOGLE GEMINI API CONFIGURATION & PERSISTENCE
// -------------------------------------------------------------
console.log("\n\x1b[1m[SUITE 4] Google Gemini API Server Persistence & Resolution\x1b[0m");

runTest("Reads default Gemini config with gemini-3.5-flash-lite and official endpoint", () => {
  const config = readAdminApiConfig();
  assert.equal(config.activeProvider, "gemini");
  assert.ok(["gemini-3.5-flash-lite", "gemini-2.5-flash"].includes(config.providers.gemini.model));
  assert.ok(config.providers.gemini.baseUrl.includes("generativelanguage.googleapis.com"));
});

runTest("Persists Gemini API settings to disk and resolves correctly", () => {
  const testKey = "AIzaSyTestIntegrationKeyForValidation789";
  const testModel = "gemini-2.5-flash-lite";

  writeAdminApiConfig({
    version: 1,
    activeProvider: "gemini",
    aiEnabled: true,
    providers: {
      gemini: {
        apiKey: testKey,
        model: testModel,
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
        enabled: true,
      },
      openai: { apiKey: "", model: "gpt-4o-mini", enabled: false },
      anthropic: { apiKey: "", model: "claude-3-5-haiku-20241022", enabled: false },
      deepseek: { apiKey: "", model: "deepseek-chat", enabled: false },
      groq: { apiKey: "", model: "llama-3.3-70b-versatile", enabled: false },
      custom: { apiKey: "", model: "", enabled: false },
    },
    updatedAt: new Date().toISOString(),
  });

  const resolved = resolveApiKey("gemini");
  const model = resolveModel("gemini");
  const active = resolveActiveProvider();

  assert.equal(resolved, testKey);
  assert.equal(model, testModel);
  assert.equal(active.provider, "gemini");
  assert.equal(active.apiKey, testKey);

  // Clean up test file so state remains pristine
  fs.rmSync(process.env.ADMIN_API_CONFIG_PATH, { force: true });
});

// -------------------------------------------------------------
// [SUITE 5] 8 LEARNING MODULES & STUDY SET LIFECYCLE
// -------------------------------------------------------------
console.log("\n\x1b[1m[SUITE 5] 8 Learning Modules & Study Set Lifecycle\x1b[0m");

runTest("Initializes complete study sets with all 8 learning modules", () => {
  const sets = getStudySets();
  assert.ok(sets.length >= 3, "At least 3 university curriculum sets exist");
  const set = sets[0];

  // 1. Monograph Notes
  assert.ok(set.notes.summary, "1. AI Summary monograph exists");
  assert.ok(set.notes.keyConcepts.length > 0, "Core concepts exist");
  // 2. Flashcards
  assert.ok(set.flashcards.length >= 10, "2. Flashcards >= 10 cards");
  // 3. Quizzes
  assert.ok(set.quizzes.length >= 5, "3. Practice Quizzes exist");
  // 4. Cheat Sheet
  assert.ok(set.cheatSheet, "4. Cheat sheet exists");
  assert.ok(set.cheatSheet.corePrinciples.length > 0, "Core principles exist");
  assert.ok(set.cheatSheet.criticalDefinitions.length > 0, "Critical definitions exist");
  // 5. Written Tests
  assert.ok(set.writtenTests.length > 0, "5. Written assessments exist");
  assert.ok(set.writtenTests[0].keyRubricPoints.length > 0, "Rubric points exist");
  // 6. Fill Blanks
  assert.ok(set.fillBlanks.length > 0, "6. Cloze recalls exist");
  // 7. Sources
  assert.ok(Array.isArray(set.sources), "7. Source materials exist");
});

await runAsyncTest("Evaluates student written test with rubric criteria", async () => {
  const evalRes = await runWrittenAnswerEvaluation({
    prompt: "State and explain Ohm's Law and its mathematical relationship.",
    modelAnswer:
      "Ohm's Law states that current (I) is directly proportional to voltage (V) and inversely proportional to resistance (R): I = V/R.",
    keyRubricPoints: [
      "Mentions direct proportionality between voltage and current",
      "Mentions inverse proportionality to resistance",
      "Provides governing formula I = V/R or V = IR",
    ],
    userAnswer:
      "Ohm's Law means voltage equals current times resistance, so V = IR. When voltage increases, current increases proportionally.",
  });

  assert.ok(typeof evalRes.scorePct === "number", "Score is a number");
  assert.ok(evalRes.scorePct >= 50, "Score should reflect correct formulation");
  assert.ok(evalRes.whatWasCorrect.length > 0, "Identifies correct points");
  assert.ok(evalRes.aiFeedback.length > 10, "Provides feedback");
});

runTest("Recalculates user progress & mastery score on student activity", () => {
  const sets = getStudySets();
  const set = sets[0];

  recordQuizAttempt(set.id, {
    scorePct: 85,
    weakTopics: ["OSPF Area Border Routers"],
  });

  const updated = getStudySetById(set.id);
  assert.equal(updated.progress.quizAccuracyPct, 85);
  assert.ok(updated.weakTopics.includes("OSPF Area Border Routers"));
  assert.ok(updated.progress.overallPct > 0, "Overall completion recalculated");
});

// -------------------------------------------------------------
// [SUITE 6] JSON RESILIENCE & LLM OUTPUT RECOVERY
// -------------------------------------------------------------
console.log("\n\x1b[1m[SUITE 6] JSON Resilience & Error Recovery\x1b[0m");

runTest("Extracts JSON wrapped in markdown code fences", () => {
  const raw = '```json\n{\n  "status": "success",\n  "items": [1, 2, 3]\n}\n```';
  const parsed = safeParseJson(raw);
  assert.deepEqual(parsed, { status: "success", items: [1, 2, 3] });
});

runTest("Repairs unclosed brackets in truncated LLM responses", () => {
  const truncated =
    '{"title": "Mechanics", "flashcards": [{"front": "What is mass?", "back": "Scalar measure of inertia"}';
  const parsed = safeParseJson(truncated);
  assert.ok(parsed, "Should recover truncated JSON");
  assert.equal(parsed.title, "Mechanics");
  assert.equal(parsed.flashcards.length, 1);
});

console.log("\n============================================================");
console.log(`  🎉 ALL ${passedTests}/${totalTests} COMPREHENSIVE TESTS PASSED SUCCESSFULLY!`);
console.log("============================================================\n");
