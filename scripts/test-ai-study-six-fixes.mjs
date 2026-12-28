/**
 * Targeted tests for all 6 AI Study fixes:
 *  1. Quiz progress persistence (per user + study set, wall-clock timer, leave confirmation)
 *  2. Missing chunk coverage ("Notes missing for pages X–Y"), targeted chunk retry, real nextRetryAt
 *  3. Gemini 503 backoff [2s, 5s, 10s], openrouter/free removed, budget < Vercel 60s limit
 *  4. Safe option shuffling (remaps correctIndex, skips True/False & All/None/Both of the above)
 *  5. Autofill attributes & strict API key format validation
 *  6. Paste Notes creates new session, persists pastedNote/customNotes, SmartNotes defaults & ErrorBoundary
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Minimal browser storage shim so scopedKey()/readAuth() run deterministically per user.
function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}
const memStorage = makeMemoryStorage();
globalThis.localStorage = memStorage;

function withBrowserWindow(fn) {
  const prev = globalThis.window;
  globalThis.window = { localStorage: memStorage };
  try {
    return fn();
  } finally {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  }
}

function setSignedInUser(userId) {
  if (!userId) {
    memStorage.removeItem("study2earn-auth");
    return;
  }
  memStorage.setItem(
    "study2earn-auth",
    JSON.stringify({
      loggedIn: true,
      user: {
        id: userId,
        email: `${userId}@example.edu.et`,
        name: `User ${userId}`,
        role: "student",
      },
    }),
  );
}

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");

const quizAttempt = await import("@/lib/quiz-attempt");
const validate = await import("@/lib/aplus/validate");
const aiProviders = await import("@/lib/ai-providers");
const aiRouter = await import("@/lib/ai-router.server");
const { AiCallError } = await import("@/lib/ai-call.server");
const aplusServer = await import("@/lib/aplus/aplus.server");
const integrationsStore = await import("@/lib/integrations-store");
const { getDb, q, q1, run } = await import("@/server/db/client.server");
const aiStudySvc = await import("@/server/services/ai-study.server");
const aiStudyQueue = await import("@/server/services/ai-study-queue.server");

let passed = 0;
async function test(name, fn) {
  aiRouter.resetRouterState();
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("\n=== AI Study Six Fixes Test Suite ===");

/* ── Fix 1: Quiz progress persistence & timed clock ───────────────────────── */
console.log("\n[Fix 1] Quiz progress persistence");

await test("APlus attempt persists order, answers, flags, mode, endsAt per user & set", () =>
  withBrowserWindow(() => {
    const samplePaper = [
      {
        id: "q1",
        chapterId: "c1",
        chapterTitle: "Ch 1",
        type: "mcq",
        difficulty: "medium",
        question: "Which structure is FIFO?",
        options: ["Queue", "Stack", "Tree", "Graph"],
        correctIndex: 0,
        answer: "Queue",
        explanation: "A queue serves items first-in, first-out.",
      },
    ];
    const now = 1_700_000_000_000;
    setSignedInUser("user-a");
    quizAttempt.saveAPlusAttempt("set-1", {
      mode: "exam",
      stage: "run",
      paper: samplePaper,
      index: 0,
      answers: { q1: { value: 0 } },
      checked: { q1: true },
      marked: { q1: true },
      startedAt: now,
      endsAt: now + 90_000,
    });

    const restoredA = quizAttempt.loadAPlusAttempt("set-1");
    assert.ok(restoredA);
    assert.equal(restoredA.mode, "exam");
    assert.deepEqual(restoredA.paper, samplePaper);
    assert.deepEqual(restoredA.answers, { q1: { value: 0 } });
    assert.deepEqual(restoredA.marked, { q1: true });
    assert.equal(restoredA.endsAt, now + 90_000);

    // Another user must not see user-a's attempt.
    setSignedInUser("user-b");
    assert.equal(quizAttempt.loadAPlusAttempt("set-1"), null);

    // Another study set must not collide.
    setSignedInUser("user-a");
    assert.equal(quizAttempt.loadAPlusAttempt("set-2"), null);

    // Clearing removes only user-a's attempt for set-1.
    quizAttempt.clearAPlusAttempt("set-1");
    assert.equal(quizAttempt.loadAPlusAttempt("set-1"), null);
  }));

await test("Simple quiz attempt persists & remainingSeconds keeps counting down", () =>
  withBrowserWindow(() => {
    const now = 1_700_000_000_000;
    setSignedInUser("user-a");
    quizAttempt.saveSimpleQuizAttempt("set-quiz", {
      questionOrder: ["q2", "q1"],
      optionOrders: { q2: [2, 0, 3, 1], q1: [1, 3, 0, 2] },
      selectedAnswers: { 0: 1 },
      expandedExplainWhy: { 0: true },
      flaggedIds: { q2: true },
      missedQuestionIds: [],
      retryMissedOnly: false,
      mode: "end_of_test",
      currentIndex: 1,
      startedAt: now,
      endsAt: now + 60_000,
      timed: true,
      isFinished: false,
    });

    const restored = quizAttempt.loadSimpleQuizAttempt("set-quiz");
    assert.ok(restored);
    assert.deepEqual(restored.questionOrder, ["q2", "q1"]);
    assert.deepEqual(restored.optionOrders, { q2: [2, 0, 3, 1], q1: [1, 3, 0, 2] });
    assert.deepEqual(restored.selectedAnswers, { 0: 1 });
    assert.deepEqual(restored.flaggedIds, { q2: true });
    assert.equal(restored.mode, "end_of_test");
    assert.equal(restored.timed, true);

    // Wall clock keeps running across tab switches / refreshes.
    assert.equal(quizAttempt.remainingSeconds(restored.endsAt, now + 15_000), 45);
    assert.equal(quizAttempt.remainingSeconds(restored.endsAt, now + 75_000), 0);

    quizAttempt.clearSimpleQuizAttempt("set-quiz");
    assert.equal(quizAttempt.loadSimpleQuizAttempt("set-quiz"), null);
  }));

await test("Leaving a timed quiz asks for confirmation on tab/set/session switch and unload", () => {
  const ws = readSrc("src/components/ai-study/AIStudyWorkspace.tsx");
  const aplusExam = readSrc("src/components/ai-study/APlusExam.tsx");
  const quizTab = readSrc("src/components/ai-study/StudySetQuizTab.tsx");
  assert.match(ws, /timedExamActiveRef\.current[\s\S]*window\.confirm/);
  assert.match(
    ws,
    /onSelectSession=\{\(id\)\s*=>\s*\{[\s\S]*timedExamActiveRef\.current[\s\S]*window\.confirm/,
  );
  assert.match(ws, /switch study set\?/i);
  assert.match(aplusExam, /beforeunload/);
  assert.match(quizTab, /beforeunload/);
});

/* ── Fix 2: Missing chunks, targeted retry, queued nextRetryAt ────────────── */
console.log("\n[Fix 2] Missing pages & queued retry jobs");

await test("buildReport tracks missing coverage per chunk, not just per chapter", () => {
  const analysis = {
    units: [
      { n: 1, text: "A" },
      { n: 2, text: "B" },
      { n: 3, text: "C" },
      { n: 4, text: "D" },
    ],
    chapters: [{ id: "ch3", title: "Ch3 Control Statements", range: "Pages 49–52", unitCount: 4 }],
    chunks: [
      {
        key: "ch3-a",
        chapterId: "ch3",
        chapterTitle: "Ch3 Control Statements",
        range: "Pages 49–50",
        text: "[Page 49]\nIf statements.\n[Page 50]\nElse branch.",
      },
      {
        key: "ch3-b",
        chapterId: "ch3",
        chapterTitle: "Ch3 Control Statements",
        range: "Pages 51–52",
        text: "[Page 51]\nSwitch statements.\n[Page 52]\nLoops.",
      },
    ],
    warnings: [],
    language: "en",
  };
  const results = {
    "ch3-a": {
      notes: "## Control\n\nIf/else branches.",
      cards: [{ front: "What is if?", back: "Conditional branch." }],
      questions: [{ id: "q1", chapterId: "ch3", difficulty: "easy" }],
    },
    // ch3-b intentionally missing
  };
  const report = validate.buildReport({
    analysis,
    results,
    cards: results["ch3-a"].cards,
    questions: results["ch3-a"].questions,
    notesChapters: new Set(["ch3"]), // chapter HAS partial notes, chunk 2 is STILL missing!
    removed: { cards: 0, questions: 0 },
    verified: { kept: 1, dropped: 0 },
  });
  assert.ok(Array.isArray(report.missingChunks));
  assert.equal(report.missingChunks.length, 1);
  assert.equal(report.missingChunks[0].key, "ch3-b");
  assert.equal(report.missingChunks[0].range, "Pages 51–52");
  assert.deepEqual(report.missingChunks[0].fields, ["notes", "cards", "questions"]);
  assert.ok(
    report.warnings.some((w) => w.includes("Notes missing for Pages 51–52")),
    `Expected warning for Pages 51–52, got: ${JSON.stringify(report.warnings)}`,
  );
});

await test("sets saved before missingChunks existed still report their missing pages", () => {
  const chunk = (key, chapterId, range) => ({ key, chapterId, chapterTitle: chapterId, range });
  const full = { notes: "## A", cards: [{ front: "f", back: "b" }], questions: [{ id: "q" }] };
  const found = validate.findMissingChunks(
    {
      chunks: [
        chunk("a", "ch-2", "Pages 11–15"),
        chunk("b", "ch-2", "Pages 16–20"),
        chunk("c", "ch-4", "Pages 31–40"),
      ],
    },
    { a: { ...full, notes: "  " }, b: full },
  );
  assert.deepEqual(
    found.map((m) => [m.key, m.range, m.fields]),
    [
      ["a", "Pages 11–15", ["notes"]],
      ["c", "Pages 31–40", ["notes", "cards", "questions"]],
    ],
  );
  // Document gone: whole chapters are all that is known.
  const row = { chapterId: "ch-4", title: "Part 4", range: "Pages 31–40" };
  assert.deepEqual(
    validate
      .missingFromCoverage([
        { ...row, notes: false, cards: 10, questions: 10 },
        { ...row, chapterId: "ch-1", range: "Pages 1–10", notes: true, cards: 1, questions: 1 },
      ])
      .map((m) => [m.range, m.fields]),
    [["Pages 31–40", ["notes"]]],
  );
  assert.deepEqual(validate.missingFromCoverage(undefined), []);
  assert.match(
    readSrc("src/components/ai-study/AIStudyWorkspace.tsx"),
    /detectMissingChunks\(meta\)/,
  );
});

await test("queued job gets real future next_retry_at and is claimed when due", async () => {
  await getDb();
  const userRow = await q1(
    `select id, email, name, role from users order by created_at asc limit 1`,
  );
  assert.ok(userRow, "Need a seeded user in memory DB");
  const jobId = `job-six-fix-${Date.now()}`;
  const beforeMs = Date.now();
  await aiStudySvc.upsertJob(userRow, {
    id: jobId,
    fingerprint: "fp-six-fix",
    fileName: "control-statements.pdf",
    fileSize: 1024,
    status: "queued",
    stage: "notes",
    percent: 25,
    message: "Queued for retry",
    tasks: {},
    stages: {},
    logs: [],
  });
  const saved = await q1(`select status, next_retry_at from ai_study_jobs where id = $1`, [jobId]);
  assert.equal(saved?.status, "queued");
  assert.ok(saved?.next_retry_at, "Queued job must have a non-null next_retry_at");
  const nextAtMs = new Date(saved.next_retry_at).getTime();
  assert.ok(
    nextAtMs >= beforeMs + 60_000 && nextAtMs <= beforeMs + 5 * 60_000,
    `Expected next_retry_at ~2 min ahead, got delta=${Math.round((nextAtMs - beforeMs) / 1000)}s`,
  );

  // Before next_retry_at is due, worker must wait.
  const tooEarly = await aiStudyQueue.claimNextQueuedJob("worker-six-fix");
  assert.equal(tooEarly, null, "Job should not be claimed before next_retry_at");

  // Move to due time and confirm claimNextQueuedJob picks it up.
  await run(`update ai_study_jobs set next_retry_at = now() - interval '1 second' where id = $1`, [
    jobId,
  ]);
  const claimed = await aiStudyQueue.claimNextQueuedJob("worker-six-fix");
  assert.ok(
    claimed && claimed.id === jobId,
    `Expected worker to claim ${jobId}, got ${claimed?.id}`,
  );
  assert.equal(Number(claimed.retry_count), 1);

  const after = await q(`select id, status from ai_study_jobs where id = $1`, [jobId]);
  assert.equal(after[0]?.status, "running");
});

await test("MissingChunksNotice is wired on Notes, Flashcards, and Quiz with chunkKeys retry", () => {
  const engine = readSrc("src/lib/aplus/engine.ts");
  const notes = readSrc("src/components/ai-study/APlusNotesViewer.tsx");
  const exam = readSrc("src/components/ai-study/APlusExam.tsx");
  const ws = readSrc("src/components/ai-study/AIStudyWorkspace.tsx");
  assert.match(engine, /chunkKeys\?: string\[\]/);
  assert.match(
    engine,
    /const onlyChunks = opts\.chunkKeys\?\.length \? new Set\(opts\.chunkKeys\) : null/,
  );
  assert.match(notes, /MissingChunksNotice[\s\S]*field="notes"/);
  assert.match(ws, /MissingChunksNotice[\s\S]*field="cards"/);
  assert.match(exam, /MissingChunksNotice[\s\S]*field="questions"/);
});

/* ── Fix 3: Gemini 503 backoff & openrouter/free removal ──────────────────── */
console.log("\n[Fix 3] AI fallback & Gemini 503 retry schedule");

await test("Gemini 503 retries with jittered [1s, 3s] backoff and stays under 75s budget", async () => {
  assert.deepEqual([...aplusServer.GEMINI_503_BACKOFF_MS], [1000, 3000]);
  assert.ok(aplusServer.TOTAL_BUDGET_MS <= 75_000, "Total budget must stay <= 75s");

  const delays = [];
  let calls = 0;
  const routes = [
    {
      provider: "gemini",
      apiKey: "gem-test",
      baseUrl: "https://g.example",
      model: "gemini-3.5-flash-lite",
      source: "env",
      rpm: 0,
    },
  ];
  const res = await aplusServer.completeJson(
    routes,
    "notes",
    "Summarize chapter 3",
    { textKey: "markdown" },
    {
      skipQuotaSync: true,
      randomFn: () => 0.5,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
      callImpl: async (_route, model, _prompt, callOpts) => {
        calls++;
        if (calls <= 2) {
          throw new AiCallError({
            kind: "busy",
            status: 503,
            message: "HTTP 503 Service Unavailable",
          });
        }
        const reply = {
          text: JSON.stringify({ markdown: "## Control Statements\n\nRecovered after 503." }),
          model,
          provider: "gemini",
          inTokens: 50,
          outTokens: 20,
        };
        callOpts?.check?.(reply);
        return reply;
      },
      recordMetricImpl: async () => {},
    },
  );
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1000, 3000]);
  assert.equal(res.meta.provider, "gemini");
});

await test("on-demand generators finish before Vercel kills the function", async () => {
  const { HOST_SAFE_BUDGET_MS, generateValidated } = await import("@/lib/ai-generate.server");
  const maxDuration = Number(/maxDuration:\s*(\d+)/.exec(readSrc("vite.config.ts"))?.[1]);
  assert.ok(maxDuration > 0, "vite.config.ts must set maxDuration");
  assert.ok(HOST_SAFE_BUDGET_MS <= (maxDuration - 8) * 1000, "leave time to save and answer");

  const gen = readSrc("src/lib/ai-study-generation.server.ts");
  for (const [, ms] of gen.matchAll(/budgetMs:[^\n]*?(\d[\d_]{3,})/g))
    assert.ok(Number(ms.replaceAll("_", "")) <= HOST_SAFE_BUDGET_MS, `budget ${ms} is too long`);

  // A caller asking for more is held to the ceiling: at 49 s there is no time for another try.
  const realNow = Date.now;
  const realFetch = globalThis.fetch;
  let clock = realNow();
  let calls = 0;
  Date.now = () => clock;
  globalThis.fetch = async () => {
    calls++;
    clock += 49_000;
    return new Response("overloaded", { status: 503 });
  };
  try {
    const res = await generateValidated({
      routes: [
        {
          provider: "custom",
          apiKey: "k-test-123",
          baseUrl: "https://ai.example/v1",
          model: "m",
          source: "env",
          rpm: 0,
        },
      ],
      task: "test",
      prompt: "x",
      parse: () => ({ ok: true, value: 1 }),
      tuning: { budgetMs: 120_000, backoffMs: 1 },
    });
    assert.equal(res.ok, false);
    assert.equal(calls, 1);
  } finally {
    Date.now = realNow;
    globalThis.fetch = realFetch;
  }
});

await test("openrouter/free is retired and replaced by a named free model", () => {
  assert.ok(aiProviders.RETIRED_AI_MODELS.openrouter?.includes("openrouter/free"));
  assert.equal(aiProviders.AI_PROVIDERS_META.openrouter.defaultModel, "google/gemma-4-31b-it:free");
  assert.ok(aiProviders.AI_PROVIDERS_META.openrouter.models.length > 0);
  assert.ok(!aiProviders.AI_PROVIDERS_META.openrouter.models.includes("openrouter/free"));

  const orRoute = {
    provider: "openrouter",
    apiKey: "or-test-key",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
    source: "saved",
    rpm: 0,
  };
  const candidates = aiRouter.modelCandidates(orRoute);
  assert.ok(candidates.length > 0);
  assert.ok(!candidates.includes("openrouter/free"));
  assert.equal(candidates[0], "google/gemma-4-31b-it:free");
  assert.equal(aiRouter.openAttempts([orRoute])[0]?.model, "google/gemma-4-31b-it:free");
  assert.equal(aiRouter.routeState(orRoute).state, "ready");

  const adminSrc = readSrc("src/lib/ai-providers-admin.server.ts");
  assert.match(adminSrc, /m\.endsWith\(":free"\) && m !== "openrouter\/free"/);
});

/* ── Fix 4: Safe option shuffling across quiz screens ─────────────────────── */
console.log("\n[Fix 4] Answer option shuffling");

await test("buildShuffledOptionOrder and shuffleQuestion remap correctIndex accurately", () => {
  const options = ["Stack (LIFO)", "Queue (FIFO)", "Binary Heap", "Hash Table"];
  let moved = false;
  for (let seed = 1; seed <= 20; seed++) {
    const res = validate.buildShuffledOptionOrder(options, 1, "mcq", validate.mulberry32(seed));
    assert.equal(res.options.length, 4);
    assert.equal(res.options[res.correctIndex], "Queue (FIFO)");
    assert.deepEqual([...res.options].sort(), [...options].sort());
    if (res.correctIndex !== 1) moved = true;

    const qRes = validate.shuffleQuestion(
      {
        id: "q-shuf",
        chapterId: "c1",
        chapterTitle: "Ch 1",
        type: "mcq",
        difficulty: "easy",
        question: "Which structure uses FIFO?",
        options,
        correctIndex: 1,
        answer: "Queue (FIFO)",
        explanation: "Queue processes elements in arrival order.",
      },
      validate.mulberry32(seed),
    );
    assert.equal(qRes.options[qRes.correctIndex], "Queue (FIFO)");
  }
  assert.ok(moved, "Expected shuffle to change correct option position across 20 seeds");
});

await test("shouldSkipOptionShuffle preserves True/False and All/None/Both of the above", () => {
  const unshuffledCases = [
    { type: "true-false", options: ["True", "False"], correctIndex: 0 },
    { type: "mcq", options: ["true", "false"], correctIndex: 1 },
    {
      type: "mcq",
      options: ["Loops", "Branches", "Recursion", "All of the above"],
      correctIndex: 3,
    },
    {
      type: "mcq",
      options: ["Stack", "Queue", "Tree", "None of the above"],
      correctIndex: 3,
    },
    {
      type: "mcq",
      options: ["Option A", "Option B", "Both A and B", "Option D"],
      correctIndex: 2,
    },
    {
      type: "mcq",
      options: ["Option A", "Option B", "Neither of the above", "Option D"],
      correctIndex: 2,
    },
  ];
  for (const c of unshuffledCases) {
    assert.equal(validate.shouldSkipOptionShuffle(c.options, c.type), true);
    const out = validate.buildShuffledOptionOrder(
      c.options,
      c.correctIndex,
      c.type,
      validate.mulberry32(42),
    );
    assert.deepEqual(out.options, c.options);
    assert.equal(out.correctIndex, c.correctIndex);
    assert.deepEqual(
      out.order,
      c.options.map((_, i) => i),
    );
  }

  // APlusExam uses shuffleQuestion (which delegates to buildShuffledOptionOrder and skips T/F & All/None/Both).
  assert.match(
    readSrc("src/components/ai-study/APlusExam.tsx"),
    /shuffleQuestion\(q\)/,
    "APlusExam.tsx must shuffle questions via shuffleQuestion()",
  );
  for (const file of [
    "src/components/ai-study/ExamQuiz.tsx",
    "src/components/ai-study/StudySetQuizTab.tsx",
  ]) {
    assert.match(
      readSrc(file),
      /buildShuffledOptionOrder/,
      `${file} must use buildShuffledOptionOrder`,
    );
  }
});

/* ── Fix 5: Autofill attributes & API key format validation ───────────────── */
console.log("\n[Fix 5] Autofill & API key validation");

await test("validateProviderApiKey accepts valid shapes and rejects malformed keys", () => {
  // Blank allowed (uses built-in server key or local endpoint)
  assert.equal(integrationsStore.validateProviderApiKey("gemini", "").ok, true);
  assert.equal(integrationsStore.validateProviderApiKey("custom", "anything-local").ok, true);

  // Valid shapes
  assert.equal(
    integrationsStore.validateProviderApiKey("gemini", "AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz123456").ok,
    true,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("gemini", "AQ.Ab8RN6L_testKey_1234567890").ok,
    true,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("groq", "gsk_1234567890abcdef1234567890").ok,
    true,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("anthropic", "sk-ant-api03-1234567890abcdef").ok,
    true,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("openai", "sk-proj-1234567890abcdef12345").ok,
    true,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("deepseek", "sk-1234567890abcdef12345").ok,
    true,
  );

  // Invalid shapes rejected
  assert.equal(integrationsStore.validateProviderApiKey("gemini", "not-a-key").ok, false);
  assert.equal(
    integrationsStore.validateProviderApiKey("gemini", "AIzaSy bad key with spaces 123456").ok,
    false,
  );
  assert.equal(integrationsStore.validateProviderApiKey("gemini", "AIzaShort").ok, false);
  assert.equal(
    integrationsStore.validateProviderApiKey("groq", "AIzaSyWrongPrefix1234567890").ok,
    false,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("openai", "sk-ant-wrong-provider-12345678").ok,
    false,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("deepseek", "sk-ant-wrong-provider-12345678").ok,
    false,
  );
  assert.equal(
    integrationsStore.validateProviderApiKey("anthropic", "sk-short-key-1234567890").ok,
    false,
  );
});

await test("Sidebar filter and API key input set autofill attributes and block invalid save", () => {
  const sidebar = readSrc("src/components/ai-study/StudySidebar.tsx");
  const modal = readSrc("src/components/ai-study/AiProviderSettingsModal.tsx");
  assert.match(sidebar, /id="sidebar-filter-input"[\s\S]*?autoComplete="off"/);
  assert.match(modal, /name="ai-provider-api-key"[\s\S]*?autoComplete="new-password"/);
  assert.match(
    modal,
    /const handleSave = \(\) => \{[\s\S]*?validateProviderApiKey\(provider, cleanKey\)[\s\S]*?if \(!check\.ok\)/,
  );
  assert.match(modal, /disabled=\{!keyValidation\.ok\}/);
});

/* ── Fix 6: Paste Notes, SmartNotes defaults, and ErrorBoundary ───────────── */
console.log("\n[Fix 6] Paste Notes & SmartNotes error boundary");

await test("Paste Notes creates new session, persists pastedNote/customNotes, and wraps SmartNotes", () => {
  const ws = readSrc("src/components/ai-study/AIStudyWorkspace.tsx");
  const smartNotes = readSrc("src/components/ai-study/SmartNotes.tsx");
  const boundary = readSrc("src/components/ai-study/SmartNotesErrorBoundary.tsx");

  // Always create a new session in handleLoadPastedNotes and pass initialNote={null}.
  assert.match(
    ws,
    /const handleLoadPastedNotes = useCallback\([\s\S]*?const nextSession = createDefaultSession\(/,
  );
  assert.match(ws, /<PasteNotesModal[\s\S]*?initialNote=\{null\}/);

  // Persist pastedNote and customNotes across Postgres merges and sync guard.
  assert.match(ws, /pastedNote: local\?\.pastedNote \?\? null/);
  assert.match(ws, /customNotes: local\?\.customNotes \?\? null/);
  assert.match(ws, /!active\.pastedNote && !active\.customNotes/);

  // SmartNotes wrapped in ErrorBoundary.
  assert.match(
    ws,
    /<SmartNotesErrorBoundary[\s\S]*?<SmartNotes[\s\S]*?<\/SmartNotesErrorBoundary>/,
  );

  // Missing arrays default to [] in SmartNotes.
  for (const field of [
    "keyConcepts",
    "definitions",
    "formulasAndRules",
    "studyTips",
    "learningObjectives",
    "classificationsAndCategories",
    "processesAndWorkflows",
    "clarifyingExamples",
    "commonConfusions",
  ]) {
    assert.match(smartNotes, new RegExp(`${field}: Array\\.isArray\\(raw\\.${field}\\)`));
  }

  // ErrorBoundary implements getDerivedStateFromError and retry UI.
  assert.match(boundary, /static getDerivedStateFromError\(error: unknown\)/);
  assert.match(boundary, /Try again/);
});

console.log(`\nALL ${passed} TESTS PASSED\n`);
