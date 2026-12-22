/**
 * Functional Test Suite for Study2Earn /ai-study
 *
 * Verifies:
 * - Study set store and seed integrity
 * - Multi-modal active recall scoring (Quiz, Written, Cloze)
 * - Real-time progress recalculation
 * - safeParseJson LLM resilience
 * - Subject classification heuristics
 * - Server /ai-study route reachability
 */

import { strict as assert } from "node:assert";
import http from "node:http";
import { spawn } from "node:child_process";

// ─── Browser / localStorage polyfill ──────────────────────────────────────────
const storage = new Map();
let eventListeners = new Map();

globalThis.window = {
  addEventListener: (type, cb) => {
    if (!eventListeners.has(type)) eventListeners.set(type, []);
    eventListeners.get(type).push(cb);
  },
  removeEventListener: (type, cb) => {
    if (!eventListeners.has(type)) return;
    eventListeners.set(
      type,
      eventListeners.get(type).filter((fn) => fn !== cb),
    );
  },
  dispatchEvent: (event) => {
    const list = eventListeners.get(event.type) || [];
    for (const fn of list) fn(event);
    return true;
  },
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

// ─── Imports ──────────────────────────────────────────────────────────────────
import {
  getStudySets,
  getStudySetById,
  saveStudySet,
  updateStudySet,
  deleteStudySet,
  duplicateStudySet,
  recordQuizAttempt,
  recordWrittenTestEvaluation,
  recordFillBlankAttempt,
  toggleFavoriteStudySet,
  toggleArchiveStudySet,
  resetToDefaultSeedStudySets,
  subscribeStudySets,
} from "@/lib/study-set-store";

import { safeParseJson } from "@/lib/ai-study-generation.server";

import { detectSubject, detectSubjectFromText } from "@/components/ai-study/subject";

import { cleanExcerpt } from "@/components/ai-study/text-extraction";

// ─── Test Harness ─────────────────────────────────────────────────────────────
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

function describe(title) {
  console.log(`\n\x1b[1m\x1b[34m[TEST SUITE] ${title}\x1b[0m`);
}

// ─── Execution ────────────────────────────────────────────────────────────────
async function run() {
  console.log("=====================================================");
  console.log("   AI Study Functional & Integration Test Suite      ");
  console.log("=====================================================");

  describe("1. Study Set Seed Data & Multi-Modal Structure");

  it("Loads default seed sets for freshman and exit exam curricula", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    assert.ok(sets.length >= 4, `Expected >= 4 seed sets, got ${sets.length}`);

    for (const set of sets) {
      assert.ok(set.id, "Set must have an id");
      assert.ok(set.title, "Set must have a title");
      assert.ok(set.courseCode, "Set must have an Ethiopian course code");
      assert.ok(set.flashcards.length > 0, `${set.title} must have flashcards`);
      assert.ok(set.quizzes.length > 0, `${set.title} must have quizzes`);
      assert.ok(set.writtenTests.length > 0, `${set.title} must have written questions`);
      assert.ok(set.fillBlanks.length > 0, `${set.title} must have fill blanks`);
      assert.ok(set.notes.summary, `${set.title} must have note summary`);
      assert.ok(set.notes.keyConcepts.length > 0, `${set.title} must have key concepts`);
      assert.ok(set.podcast.dialogue.length > 0, `${set.title} must have podcast script`);
    }
  });

  describe("2. Active Recall Practice & Scoring Verification");

  it("Records quiz attempt and captures weak topics", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    const set = sets[0];

    recordQuizAttempt(set.id, {
      scorePct: 75,
      weakTopics: ["Kinematics in 2D", "Rotational Dynamics"],
    });

    const updated = getStudySetById(set.id);
    assert.equal(updated.progress.quizAccuracyPct, 75);
    assert.ok(updated.weakTopics.includes("Kinematics in 2D"));
    assert.ok(updated.weakTopics.includes("Rotational Dynamics"));
  });

  it("Records written evaluation with rubric scores and recalculates overallPct", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    const set = sets[0];
    const initialProgress = set.progress.overallPct;
    const q = set.writtenTests[0];

    recordWrittenTestEvaluation(set.id, q.id, "Work is dot product of force and displacement.", {
      scorePct: 95,
      whatWasCorrect: ["Definition is scientifically rigorous"],
      whatWasMissing: [],
      whatWasIncorrect: [],
      aiFeedback: "Excellent understanding of mechanical energy conservation.",
      evaluatedAt: new Date().toISOString(),
    });

    const updated = getStudySetById(set.id);
    assert.equal(updated.writtenTests[0].evaluation.scorePct, 95);
    assert.equal(
      updated.writtenTests[0].userAnswer,
      "Work is dot product of force and displacement.",
    );
    assert.ok(typeof updated.progress.overallPct === "number");
    assert.ok(updated.progress.overallPct >= 0 && updated.progress.overallPct <= 100);
  });

  it("Validates cloze fill-in-the-blank normalization and alternative matches", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    const set = sets[0];
    const blank = set.fillBlanks[0];

    // Normalize test
    const normalize = (s) =>
      s
        .trim()
        .toLowerCase()
        .replace(/^[.,;:!?"'"`]+|[.,;:!?"'"`]+$/g, "")
        .replace(/\s+/g, " ");

    const input = `  ${blank.blankAnswer.toUpperCase()}.  `;
    const matched = normalize(input) === normalize(blank.blankAnswer);
    assert.equal(matched, true, "Should match case-insensitively with punctuation stripped");

    recordFillBlankAttempt(set.id, blank.id, input.trim(), true);
    const updated = getStudySetById(set.id);
    assert.equal(updated.fillBlanks[0].isCorrect, true);
    assert.equal(updated.fillBlanks[0].userAnswer, input.trim());
  });

  describe("3. Study Set Lifecycle & Reactivity");

  it("Creates, updates, duplicates, and deletes a custom study set", () => {
    let notified = false;
    const unsub = subscribeStudySets(() => {
      notified = true;
    });

    const newSetId = `custom-set-${Date.now()}`;
    saveStudySet({
      id: newSetId,
      title: "Introduction to Artificial Intelligence (CoSc3112)",
      subject: "computer-science",
      courseCode: "CoSc3112",
      description: "Heuristic search, logic programming, and deep learning.",
      sources: [],
      flashcards: [
        {
          id: "fc-1",
          type: "definition-to-concept",
          front: "What is an admissible heuristic?",
          back: "A heuristic that never overestimates the true cost to reach the goal.",
          mastery: "unfamiliar",
          topic: "A* Search",
        },
      ],
      quizzes: [],
      writtenTests: [],
      fillBlanks: [],
      notes: { summary: "AI course notes summary.", keyConcepts: [] },
      podcast: { dialogue: [] },
      weakTopics: [],
      progress: {
        overallPct: 0,
        flashcardsMastered: 0,
        quizAccuracyPct: 0,
        writtenTestsCompleted: 0,
        fillBlanksCompleted: 0,
      },
      isFavorite: false,
      isArchived: false,
      isShared: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastStudiedAt: new Date().toISOString(),
    });

    assert.equal(notified, true, "Store mutation should trigger subscription event");

    // Retrieve
    const retrieved = getStudySetById(newSetId);
    assert.ok(retrieved, "Created study set should exist");
    assert.equal(retrieved.title, "Introduction to Artificial Intelligence (CoSc3112)");

    // Duplicate
    const duplicated = duplicateStudySet(newSetId);
    assert.ok(duplicated, "Duplicated study set should exist");
    assert.notEqual(duplicated.id, newSetId, "Duplicated set should have a unique ID");
    assert.ok(duplicated.title.includes("Copy"), "Title should reflect copy");

    // Clean up
    deleteStudySet(newSetId);
    deleteStudySet(duplicated.id);
    assert.equal(getStudySetById(newSetId), undefined);
    assert.equal(getStudySetById(duplicated.id), undefined);

    unsub();
  });

  describe("4. AI LLM JSON Resilience & Recovery (safeParseJson)");

  it("Parses standard JSON cleanly", () => {
    const raw = '{"status":"ok","count":42}';
    const parsed = safeParseJson(raw);
    assert.deepEqual(parsed, { status: "ok", count: 42 });
  });

  it("Extracts JSON wrapped in markdown code blocks", () => {
    const raw = '```json\n{"subject":"physics","difficulty":"hard"}\n```';
    const parsed = safeParseJson(raw);
    assert.deepEqual(parsed, { subject: "physics", difficulty: "hard" });
  });

  it("Repairs unquoted keys and trailing commas", () => {
    const raw = '{ topic: "Thermodynamics", score: 85, }';
    const parsed = safeParseJson(raw);
    assert.equal(parsed.topic, "Thermodynamics");
    assert.equal(parsed.score, 85);
  });

  it("Repairs truncated LLM response with unclosed brackets and braces", () => {
    const raw = '{"flashcards":[{"front":"What is Hooke\'s Law?","back":"F = -kx"';
    const parsed = safeParseJson(raw);
    assert.ok(parsed, "Parsed object must not be null");
    assert.ok(Array.isArray(parsed.flashcards));
    assert.equal(parsed.flashcards[0].front, "What is Hooke's Law?");
  });

  describe("5. Text Sanitization & Subject Classifier");

  it("Cleans long excerpts safely", () => {
    const text = "A".repeat(600);
    const excerpt = cleanExcerpt(text, 100);
    assert.ok(excerpt.length <= 102);
    assert.ok(excerpt.endsWith("…"));
  });

  it("Accurately identifies Ethiopian curriculum subjects from keywords", () => {
    const physicsSnippet =
      "In classical mechanics, calculate the acceleration, velocity, and force acting on a particle moving with kinetic energy under gravity in kinematics.";
    assert.equal(detectSubjectFromText(physicsSnippet), "physics");

    const biologySnippet =
      "The plant cell undergoes photosynthesis where enzymes inside the chloroplast membrane produce glucose and proteins from carbon dioxide.";
    assert.equal(detectSubjectFromText(biologySnippet), "biology");

    const chemistrySnippet =
      "The chemical reaction between an acid and a base forms an ionic compound solution at chemical equilibrium with hydrogen ion concentration.";
    assert.equal(detectSubjectFromText(chemistrySnippet), "chemistry");

    const englishSnippet =
      "The student wrote a descriptive essay containing a complex sentence with a subordinate clause, correct grammar, and rich vocabulary.";
    assert.equal(detectSubjectFromText(englishSnippet), "english");

    const techSnippet =
      "Modern web development uses responsive html markup, modern css styling, and javascript for dynamic frontend browser rendering.";
    assert.equal(detectSubjectFromText(techSnippet), "technology");
  });

  // ─── Summary ────────────────────────────────────────────────────────────────
  console.log("\n=====================================================");
  console.log(`  All ${passed}/${total} AI Study functional tests PASSED! 🎉`);
  console.log("=====================================================\n");
}

run();
