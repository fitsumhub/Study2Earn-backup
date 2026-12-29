/**
 * Phase 1 audit verification tests (mocked AI providers; zero real AI quota spent):
 *  - SEC-1: Auth forms use method="post" and disable submit until hydration
 *  - AI-2: sendOnce() cuts off slow response bodies via AbortSignal.timeout and logs kind="timeout"
 *  - AI-4: completeJson() retries Gemini 503 after ~1s and ~3s (jittered), then tries gemini-flash-lite-latest even with backup providers configured
 *  - AI-5: vite.config.ts maxDuration=300, server AI budgets <=75s, client wait 90s
 *  - AI-1: cron endpoint enforces CRON_SECRET and repeated calls finish a multi-chunk queued job
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "s2e-phase1-"));
process.env.AI_USAGE_LOG_PATH = path.join(scratch, "usage.json");

const { callModel, problemOf, AiCallError } = await import("@/lib/ai-call.server");
const { readAiUsage } = await import("@/lib/ai-usage.server");
const { resetRouterState } = await import("@/lib/ai-router.server");
const { HOST_SAFE_BUDGET_MS } = await import("@/lib/ai-generate.server");
const { completeJson, GEMINI_503_BACKOFF_MS, TOTAL_BUDGET_MS, jitteredDelayMs } =
  await import("@/lib/aplus/aplus.server");
const { handleCronAiStudyJobs } = await import("@/routes/api.cron.ai-study-jobs");
const { getDb, q1, run } = await import("@/server/db/client.server");
const { drainQueuedJobs, RUN_LIMIT_MS, STALE_LOCK_MINUTES } =
  await import("@/server/services/ai-study-queue.server");

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");

let passed = 0;
async function test(name, fn) {
  resetRouterState();
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("\n=== Phase 1 Audit Verification Suite ===");

await test("SEC-1: every auth form uses method='post' and disables submit until hydrated", () => {
  const authShell = readSrc("src/components/auth-shell.tsx");
  const adminLogin = readSrc("src/routes/admin.login.tsx");
  const forgot = readSrc("src/routes/forgot-password.tsx");
  const reset = readSrc("src/routes/reset-password.tsx");
  const dialog = readSrc("src/components/platform/auth-dialog.tsx");
  const account = readSrc("src/components/platform/account-panels.tsx");

  assert.equal((authShell.match(/<form\b[^>]*method="post"/g) ?? []).length, 4);
  assert.match(authShell, /disabled=\{!mounted \|\| forgotBusy\}/);
  assert.match(authShell, /disabled=\{!mounted \|\| submitting \|\| authSuccess\}/);
  assert.match(authShell, /disabled=\{!mounted\}/);
  assert.match(authShell, /disabled=\{!mounted \|\| submitting \|\| createdSuccess\}/);

  assert.equal((adminLogin.match(/<form\b[^>]*method="post"/g) ?? []).length, 2);
  assert.match(adminLogin, /disabled=\{!mounted \|\| submitting\}/);
  assert.match(adminLogin, /disabled=\{!mounted \|\| submitting \|\| cooldownSec > 0\}/);

  assert.match(forgot, /<form\b[^>]*method="post"/);
  assert.match(forgot, /disabled=\{!mounted \|\| busy \|\| cooldown > 0\}/);

  assert.match(reset, /<form\b[^>]*method="post"/);
  assert.match(reset, /disabled=\{\s*!mounted \|\| busy/);

  assert.match(dialog, /<form\b[^>]*method="post"/);
  assert.match(account, /<form\b[^>]*method="post" onSubmit=\{savePassword\}/);
});

await test("AI-2: slow response body (headers now, body 8s later) is cut off at 2s and logged as timeout", async () => {
  let bodyTimer;
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.flushHeaders();
    bodyTimer = setTimeout(() => {
      try {
        res.end(
          JSON.stringify({
            choices: [
              {
                index: 0,
                finish_reason: "stop",
                message: { role: "assistant", content: "too late" },
              },
            ],
          }),
        );
      } catch {
        // client already aborted
      }
    }, 8_000);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const started = Date.now();
  try {
    let caught = null;
    try {
      await callModel(
        {
          provider: "openai",
          apiKey: "sk-test-timeout-0001",
          baseUrl: `http://127.0.0.1:${port}/v1`,
          model: "gpt-4o-mini",
          source: "env",
          rpm: 0,
        },
        "gpt-4o-mini",
        "Wait for body",
        { timeoutMs: 2_000, task: "ai2-slow-body" },
      );
    } catch (err) {
      caught = err;
    }
    const elapsed = Date.now() - started;
    assert.ok(caught instanceof AiCallError, `Expected AiCallError, got ${caught}`);
    assert.ok(elapsed >= 1_800 && elapsed < 3_800, `Expected ~2s cutoff, got ${elapsed}ms`);
    assert.equal(
      problemOf(caught.failure),
      "timeout",
      `Expected timeout, got ${JSON.stringify(caught.failure)}`,
    );
    const usage = readAiUsage();
    const row = usage.recentErrors.find((r) => r.task === "ai2-slow-body");
    assert.ok(row, "Usage log entry should exist for ai2-slow-body");
    assert.equal(row.kind, "timeout", `Expected logged kind='timeout', got ${row.kind}`);
  } finally {
    clearTimeout(bodyTimer);
    server.close();
  }
});

await test("AI-4: two Gemini 503s followed by 200 produce notes with jittered ~1s and ~3s backoff", async () => {
  assert.deepEqual([...GEMINI_503_BACKOFF_MS], [1_000, 3_000]);
  assert.ok(jitteredDelayMs(1_000, () => 0) === 800);
  assert.ok(jitteredDelayMs(1_000, () => 1) === 1_200);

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
  const res = await completeJson(
    routes,
    "notes",
    "Write notes",
    { textKey: "markdown" },
    {
      skipQuotaSync: true,
      randomFn: () => 0.75, // 1.1x jitter -> 1100, 3300
      sleepFn: async (ms) => delays.push(ms),
      callImpl: async (_route, model, _prompt, callOpts) => {
        calls++;
        if (calls <= 2) {
          throw new AiCallError({ kind: "busy", status: 503, message: "HTTP 503 overloaded" });
        }
        const reply = {
          text: JSON.stringify({ markdown: "## Notes\n\nRecovered after two 503s." }),
          model,
          provider: "gemini",
          inTokens: 10,
          outTokens: 10,
        };
        callOpts?.check?.(reply);
        return reply;
      },
      recordMetricImpl: async () => {},
    },
  );
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1100, 3300]);
  assert.equal(res.meta.provider, "gemini");
});

await test("AI-4: with backup provider configured, Gemini 503 tries flash-lite-latest before Groq", async () => {
  const seen = [];
  const routes = [
    {
      provider: "gemini",
      apiKey: "gem-test",
      baseUrl: "https://g.example",
      model: "gemini-3.5-flash-lite",
      source: "env",
      rpm: 0,
    },
    {
      provider: "groq",
      apiKey: "groq-test",
      baseUrl: "https://gr.example",
      model: "openai/gpt-oss-120b",
      source: "env",
      rpm: 0,
    },
  ];
  const res = await completeJson(
    routes,
    "notes",
    "Write notes",
    { textKey: "markdown" },
    {
      skipQuotaSync: true,
      randomFn: () => 0.5,
      sleepFn: async () => {},
      callImpl: async (route, model, _prompt, callOpts) => {
        seen.push(`${route.provider}:${model}`);
        if (route.provider === "gemini" && model === "gemini-3.5-flash-lite") {
          throw new AiCallError({ kind: "busy", status: 503, message: "HTTP 503 busy" });
        }
        const reply = {
          text: JSON.stringify({ markdown: "## Fallback\n\nServed by flash-lite-latest." }),
          model,
          provider: route.provider,
          inTokens: 10,
          outTokens: 10,
        };
        callOpts?.check?.(reply);
        return reply;
      },
      recordMetricImpl: async () => {},
    },
  );
  assert.deepEqual(seen, [
    "gemini:gemini-3.5-flash-lite",
    "gemini:gemini-3.5-flash-lite",
    "gemini:gemini-3.5-flash-lite",
    "gemini:gemini-flash-lite-latest",
  ]);
  assert.equal(res.meta.provider, "gemini");
  assert.equal(res.meta.model, "gemini-flash-lite-latest");
});

await test("AI-5: maxDuration=300, all server AI budgets <=75s, client wait=90s", () => {
  const vite = readSrc("vite.config.ts");
  const engine = readSrc("src/lib/aplus/engine.ts");
  const maxDuration = Number(/maxDuration:\s*(\d+)/.exec(vite)?.[1]);
  const clientTimeout = Number(
    /export const CLIENT_AI_TIMEOUT_MS = ([\d_]+);/.exec(engine)?.[1]?.replaceAll("_", ""),
  );
  assert.equal(maxDuration, 300);
  assert.equal(clientTimeout, 90_000);
  assert.ok(TOTAL_BUDGET_MS <= 75_000 && TOTAL_BUDGET_MS < clientTimeout);
  assert.ok(HOST_SAFE_BUDGET_MS <= 75_000 && HOST_SAFE_BUDGET_MS < clientTimeout);
  assert.ok(RUN_LIMIT_MS > 60_000 && RUN_LIMIT_MS < maxDuration * 1000);
  assert.ok(STALE_LOCK_MINUTES * 60_000 > RUN_LIMIT_MS);
  assert.match(engine, /timeoutMs:\s*CLIENT_AI_TIMEOUT_MS/);
});

await test("AI-1: cron endpoint checks secret, SQL uses Vault + pg_cron, and repeated runs finish a queued job", async () => {
  const sql = readSrc("supabase/sql/ai-study-jobs-cron.sql");
  for (const needle of [
    "pg_cron",
    "pg_net",
    "vault.decrypted_secrets",
    "cron_secret",
    "*/2 * * * *",
    "/api/cron/ai-study-jobs",
  ]) {
    assert.ok(sql.includes(needle), `Missing ${needle} in SQL`);
  }

  const secret = "test-cron-secret-0123456789";
  const unauth = await handleCronAiStudyJobs(
    new Request("http://localhost/api/cron/ai-study-jobs", { method: "POST" }),
    secret,
  );
  assert.equal(unauth.status, 401);

  await getDb();
  const authedEmpty = await handleCronAiStudyJobs(
    new Request("http://localhost/api/cron/ai-study-jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
    }),
    secret,
  );
  assert.equal(authedEmpty.status, 200);
  const body = await authedEmpty.json();
  assert.equal(body.ok, true);

  // Seed a 2-chunk queued job and confirm two drain calls (1 chunk/run) finish it cleanly.
  const user = await q1(`select id from users order by created_at asc limit 1`);
  const docId = `doc-p1-${Date.now()}`;
  const jobId = `job-p1-${Date.now()}`;
  const text = `[Page 1]\n# One\n${"Alpha concept detail. ".repeat(220)}\n[Page 2]\n# Two\n${"Beta concept detail. ".repeat(220)}`;
  await run(
    `insert into ai_study_documents (id, user_id, title, file_name, file_ext, sha256, extracted_text)
     values ($1, $2, 'Phase 1 Doc', 'p1.txt', 'txt', $3, $4)`,
    [docId, user.id, `sha-${Date.now()}`, text],
  );
  await run(
    `insert into ai_study_jobs (id, user_id, document_id, fingerprint, file_name, status, stage, retry_count, next_retry_at, results_json)
     values ($1, $2, $3, $4, 'p1.txt', 'queued', 'notes', 0, now() - interval '1 second', '{}'::jsonb)`,
    [jobId, user.id, docId, `fp-${Date.now()}`],
  );

  const mockDeps = {
    routes: [
      {
        provider: "gemini",
        apiKey: "gem",
        baseUrl: "https://g.example",
        model: "gemini-3.5-flash-lite",
        source: "env",
        rpm: 0,
      },
    ],
    genNotesFn: async (_r, chunk) => ({
      markdown: `## ${chunk.chapterTitle}\n\nClear note body for ${chunk.range}.`,
      via: "gemini · gemini-3.5-flash-lite",
      promptVersion: 1,
    }),
    genStudyItemsFn: async (_r, chunk) => ({
      cards: [
        {
          front: `Define key term in ${chunk.chapterTitle}`,
          back: "Accurate definition grounded directly in the lecture source text.",
          kind: "definition",
          sourceRef: chunk.range,
        },
      ],
      questions: [
        {
          type: "mcq",
          difficulty: "medium",
          question: `Which statement best matches ${chunk.chapterTitle}?`,
          options: ["First option A", "Second option B", "Third option C", "Fourth option D"],
          correctIndex: 0,
          explanation: "Directly grounded in the lecture excerpt.",
          sourceRef: chunk.range,
        },
      ],
      via: "gemini · gemini-3.5-flash-lite",
      promptVersions: { flashcards: 1, exam: 1 },
    }),
  };

  let runs = 0;
  let lastRes = null;
  let row = await q1(`select status, message, error from ai_study_jobs where id = $1`, [jobId]);
  while (row.status === "queued" && runs < 6) {
    runs++;
    await run(
      `update ai_study_jobs set next_retry_at = now() - interval '1 second' where id = $1`,
      [jobId],
    );
    lastRes = await drainQueuedJobs({
      maxJobs: 1,
      maxChunksPerRun: 1,
      workerId: `p1-w${runs}`,
      deps: mockDeps,
    });
    row = await q1(`select status, message, error, study_set_id from ai_study_jobs where id = $1`, [
      jobId,
    ]);
  }
  assert.ok(runs >= 2, `Expected multiple cron runs to finish multi-chunk doc, got runs=${runs}`);
  assert.equal(
    row.status,
    "done",
    `Expected job done after ${runs} runs; got status=${row.status}, msg=${row.message}, err=${row.error}, last=${JSON.stringify(lastRes)}`,
  );
  assert.ok(row.study_set_id);
});

console.log(`\nALL ${passed} PHASE 1 TESTS PASSED\n`);
