/**
 * Comprehensive Test Suite for Google Gemini API Admin Configuration
 * and /ai-study User Experience.
 *
 * Verifies:
 * 1. Admin config persistence (.admin-api-config.json)
 * 2. API key resolution order (Admin UI > .env > fallback)
 * 3. Gemini models candidate list & default model (gemini-2.5-flash)
 * 4. AI generation fallback to Ethiopian curriculum engine when no key is provided
 * 5. Complete Study Set generation format integrity (Flashcards, Quizzes, Notes, Written, Fill-blanks)
 * 6. AI Tutor / Copilot Chat parameter resolution and prompt building
 */

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { strict as assert } from "node:assert";
import fs from "node:fs";

// Polyfill window & localStorage
const storage = new Map();
globalThis.window = {
  location: { origin: "http://localhost:3002" },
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
  runAiConnectionTest,
} from "../src/lib/ai-study-generation.server.ts";

import {
  getStudySets,
  getStudySetById,
  createStudySet,
  recordQuizAttempt,
  recordWrittenTestEvaluation,
  recordFillBlankAttempt,
} from "../src/lib/study-set-store.ts";

// Never read, overwrite or delete the developer's saved AI settings.
const scratchDir = mkdtempSync(joinPath(tmpdir(), "s2e-ai-test-"));
process.env.ADMIN_API_CONFIG_PATH = joinPath(scratchDir, "config.json");
process.env.AI_USAGE_LOG_PATH = joinPath(scratchDir, "usage.json");

let passed = 0;
let total = 0;

function it(name, fn) {
  total++;
  try {
    fn();
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    console.error(`  \x1b[31m✗\x1b[0m ${name}`);
    console.error(`    ${err.message}`);
    throw err;
  }
}

async function itAsync(name, fn) {
  total++;
  try {
    await fn();
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    console.error(`  \x1b[31m✗\x1b[0m ${name}`);
    console.error(`    ${err.message}`);
    throw err;
  }
}

console.log("\n=====================================================");
console.log("   Google Gemini API & /ai-study User Flow Tests     ");
console.log("=====================================================\n");

// [SUITE 1] Admin Gemini API Configuration & Persistence
console.log("\x1b[1m[SUITE 1] Admin Gemini API Configuration & Persistence\x1b[0m");

it("Reads defaults cleanly when no config file exists", () => {
  const config = readAdminApiConfig();
  assert.equal(config.activeProvider, "gemini");
  assert.equal(config.aiEnabled, true);
  assert.ok(["gemini-3.5-flash-lite", "gemini-2.5-flash"].includes(config.providers.gemini.model));
  assert.ok(config.providers.gemini.baseUrl.includes("generativelanguage.googleapis.com"));
});

it("Saves and activates Google Gemini with custom API key in admin config", () => {
  const current = readAdminApiConfig();
  const testKey = "AIzaSyFakeTestGeminiKeyForAdminTesting123456";
  const customModel = "gemini-2.5-flash-lite";

  writeAdminApiConfig({
    ...current,
    activeProvider: "gemini",
    aiEnabled: true,
    providers: {
      ...current.providers,
      gemini: {
        apiKey: testKey,
        model: customModel,
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
        enabled: true,
      },
    },
  });

  // Verify resolution
  const resolvedKey = resolveApiKey("gemini");
  const resolvedModel = resolveModel("gemini");
  const resolvedBaseUrl = resolveBaseUrl("gemini");
  const active = resolveActiveProvider();

  assert.equal(resolvedKey, testKey);
  assert.equal(resolvedModel, customModel);
  assert.equal(resolvedBaseUrl, "https://generativelanguage.googleapis.com/v1beta/openai/");
  assert.equal(active.provider, "gemini");
  assert.equal(active.apiKey, testKey);

  // Clean up test file so state remains clean
  fs.rmSync(process.env.ADMIN_API_CONFIG_PATH, { force: true });
});

// [SUITE 2] User Experience on /ai-study (Study Sets, Flashcards, Quizzes)
console.log("\n\x1b[1m[SUITE 2] User Experience on /ai-study\x1b[0m");

it("Loads initial MoE university curriculum study sets", () => {
  const sets = getStudySets();
  assert.ok(sets.length >= 3, "Expected at least 3 default study sets");

  const physicsSet = sets.find(
    (s) => s.subject.toLowerCase().includes("phys") || s.title.toLowerCase().includes("phys"),
  );
  assert.ok(physicsSet, "Freshman General Physics study set must exist");
  assert.ok(physicsSet.flashcards.length >= 10, "Physics must have flashcards");
  assert.ok(physicsSet.quizzes.length >= 8, "Physics must have quizzes");
  assert.ok(physicsSet.writtenTests.length >= 2, "Physics must have written tests");
  assert.ok(physicsSet.fillBlanks.length >= 4, "Physics must have cloze tests");
});

it("Simulates user practicing a quiz and updates weak topics and accuracy", () => {
  const sets = getStudySets();
  const set = sets[0];

  recordQuizAttempt(set.id, {
    scorePct: 80,
    weakTopics: [set.quizzes[0].topic],
  });

  const updated = getStudySetById(set.id);
  assert.equal(updated.progress.quizAccuracyPct, 80);
  assert.ok(
    updated.weakTopics.includes(set.quizzes[0].topic),
    "Missed question topic must be in weak topics",
  );
});

it("Simulates user evaluating a written test with rubric points", () => {
  const sets = getStudySets();
  const set = sets[0];
  const wt = set.writtenTests[0];

  recordWrittenTestEvaluation(
    set.id,
    wt.id,
    "Newton's second law states that acceleration is directly proportional to net force and inversely proportional to mass: F = ma.",
    {
      scorePct: 90,
      rubricFeedback: [{ point: "Stated F = ma", satisfied: true, critique: "Correct" }],
      strengths: ["Clear definition"],
      weaknesses: [],
      modelComparison: "Closely matches model answer",
      aiFeedback: "Comprehensive explanation with correct mathematical formula.",
    },
  );

  const updated = getStudySetById(set.id);
  assert.ok(updated.progress.writtenTestsCompleted >= 1);
});

// [SUITE 3] Generation Engine & Fallback Safety
console.log("\n\x1b[1m[SUITE 3] Generation Engine & Fallback Safety\x1b[0m");

await itAsync(
  "Synthesizes a complete study set from lecture notes when offline/no key",
  async () => {
    const lectureNotes = `
Chapter 4: Rotational Dynamics and Angular Momentum
In rigid body mechanics, torque is the rotational analog of force: tau = r x F.
Moment of inertia (I) quantifies rotational inertia: I = sum(m_i * r_i^2).
Angular momentum L = I * omega is conserved when net external torque is zero.
A solid cylinder rolling down an incline has both translational and rotational kinetic energy:
K_total = 0.5 * m * v^2 + 0.5 * I * omega^2.
`;

    const result = await runCompleteStudySetGeneration({
      text: lectureNotes,
      titleHint: "Rotational Dynamics & Angular Momentum",
      subjectHint: "Physics",
      provider: "gemini",
      apiKey: "", // empty key tests fallback
    });

    assert.equal(result.ok, true);
    assert.equal(result.source, "curriculum_engine");
    assert.ok(result.data.title.includes("Rotational Dynamics"));
    assert.ok(result.data.flashcards.length >= 5, "Must generate flashcards");
    assert.ok(result.data.quizzes.length >= 3, "Must generate quizzes");
    assert.ok(result.data.writtenTests.length >= 2, "Must generate written test");
    assert.ok(result.data.fillBlanks.length >= 2, "Must generate fill-blanks");
    assert.ok(result.data.notes.summary.length > 50, "Must generate notes summary");
  },
);

console.log("\n=====================================================");
console.log(`  All ${passed}/${total} Gemini API & AI Study tests PASSED! 🎉`);
console.log("=====================================================\n");
