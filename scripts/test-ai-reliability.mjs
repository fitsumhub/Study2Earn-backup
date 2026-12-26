/**
 * AI reliability: timeouts, retries only for temporary trouble, a specific safe reason on failure,
 * the model that really answered, usage saved in Postgres, and quota refunds. Everything talks to
 * a fake OpenAI-compatible provider started here, on an in-memory database: no real key or quota.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.AI_STUDY_DAILY_CALL_LIMIT = "20";

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "s2e-rel-"));
process.env.ADMIN_API_CONFIG_PATH = path.join(scratch, "config.json");
process.env.AI_USAGE_LOG_PATH = path.join(scratch, "usage.json");
for (const name of Object.keys(process.env))
  if (
    /^(GEMINI|GROQ|OPENROUTER|OPENAI|ANTHROPIC|DEEPSEEK|CUSTOM_AI)_|^AI_PROVIDER_ORDER$/.test(name)
  )
    delete process.env[name];

/* ── A fake provider; the model name picks its behaviour ── */

const hits = [];
const counts = new Map();

const PACK = {
  subject: "physics",
  questions: [
    {
      question: "What is inertia?",
      options: ["a", "b", "c", "d"],
      correctIndex: 1,
      explanation: "x",
    },
  ],
  notes: {
    keyConcepts: ["Inertia"],
    definitions: [{ term: "Inertia", definition: "Resistance to a change in motion." }],
    summary: "Newton's laws.",
    studyTips: ["Practise."],
  },
};
const CARDS = {
  flashcards: [1, 2, 3].map((n) => ({ front: `Front ${n}?`, back: `Back ${n}.`, topic: "OSI" })),
};

const answer = (res, content, finish = "stop") => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(
    JSON.stringify({
      id: "x",
      object: "chat.completion",
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: finish }],
      usage: { prompt_tokens: 40, completion_tokens: 9 },
    }),
  );
};
const fail = (res, status, message, extra = {}) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify([{ error: { code: status, message, ...extra } }]));
};
const blocked = (res) => answer(res, "", "content_filter: RECITATION");

const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (d) => (raw += d));
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    const model = body.model;
    hits.push({ model, temperature: body.temperature, at: Date.now() });
    const n = (counts.get(model) ?? 0) + 1;
    counts.set(model, n);
    const asksForCards = /flashcards/i.test(body.messages?.at(-1)?.content ?? "");
    const good = () => answer(res, JSON.stringify(asksForCards ? CARDS : PACK));
    switch (model) {
      case "recite":
        return blocked(res);
      case "recite-once":
        return n === 1 ? blocked(res) : good();
      case "busy":
        return fail(res, 503, "This model is currently experiencing high demand.");
      case "busy-once":
        return n === 1
          ? fail(res, 503, "This model is currently experiencing high demand.")
          : good();
      case "stall":
        return; // never answers
      case "prose":
        return answer(res, "Sure! Here are some questions for you.");
      case "econ":
        return answer(res, JSON.stringify({ ...PACK, subject: "economics" }));
      case "three-options":
        return answer(
          res,
          JSON.stringify({
            ...PACK,
            questions: [{ ...PACK.questions[0], options: ["a", "b", "c"] }],
          }),
        );
      case "gone":
        return fail(res, 404, "models/gone is not found for API version v1main");
      case "badkey":
        return fail(res, 401, "API key not valid. Please pass a valid API key.");
      case "spent":
        return fail(res, 429, "You exceeded your current quota.", {
          details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProject-FreeTier" }] }],
        });
      default:
        return good();
    }
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const URL_BASE = `http://127.0.0.1:${server.address().port}/v1`;

const router = await import("../src/lib/ai-router.server.ts");
const gen = await import("../src/lib/ai-study-generation.server.ts");
const ai = await import("../src/lib/ai-generate.server.ts");
const usage = await import("../src/lib/ai-usage.server.ts");
const params = await import("../src/lib/ai-call-params.server.ts");
const { getDb, q } = await import("../src/server/db/client.server.ts");
const svc = await import("../src/server/services/ai-study.server.ts");

const KEY = "test-key-000000";
const route = (model, over = {}) => ({
  provider: "custom",
  apiKey: KEY,
  baseUrl: URL_BASE,
  model,
  source: "env",
  rpm: 0,
  ...over,
});
/** Short waits, so the tests do not sit through production timeouts. */
const fast = { attemptTimeoutMs: 1500, budgetMs: 6000, backoffMs: 20 };
const pack = (model, tuning = fast, over = {}) =>
  gen.runStudyPackGeneration(
    [route(model, over)],
    { text: "Newton's laws of motion.", questionCount: 3 },
    { tuning },
  );

let passed = 0;
async function test(name, fn) {
  router.resetRouterState();
  hits.length = 0;
  counts.clear();
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("\n[1] Retries, timeouts and reasons (study pack)");

await test("an answer the content filter blocked is retried, and the good one is used", async () => {
  const res = await pack("recite-once");
  assert.equal(res.ok, true, res.message);
  assert.equal(res.model, "recite-once");
  assert.equal(hits.length, 2);
});
await test("a retry after a blocked answer samples a little more freely", async () => {
  await pack("recite-once");
  assert.ok(hits[1].temperature > hits[0].temperature);
});
await test("blocked every time: three tries, then a specific, safe reason", async () => {
  const res = await pack("recite");
  assert.equal(res.ok, false);
  assert.equal(res.problem, "blocked");
  assert.match(res.message, /content filter/i);
  assert.match(res.message, /RECITATION/);
  assert.match(res.message, /3 attempts/);
  assert.ok(!res.message.includes(KEY));
  assert.equal(hits.length, 3);
});
await test("an overloaded provider (503) is tried again after a pause", async () => {
  const res = await pack("busy-once", { ...fast, backoffMs: 120 });
  assert.equal(res.ok, true, res.message);
  assert.equal(hits.length, 2);
  assert.ok(hits[1].at - hits[0].at >= 100, "it waited before asking again");
});
await test("a provider that never answers is cut off, inside the total time budget", async () => {
  const started = Date.now();
  const res = await pack("stall", { attemptTimeoutMs: 400, budgetMs: 1200, backoffMs: 20 });
  assert.equal(res.ok, false);
  assert.equal(res.problem, "timeout");
  assert.match(res.message, /did not answer/i);
  assert.ok(Date.now() - started < 2500, `took ${Date.now() - started} ms`);
});
await test("an answer that is not JSON is retried and reported as such", async () => {
  const res = await pack("prose");
  assert.equal(res.problem, "invalid_json");
  assert.match(res.message, /not valid JSON/i);
  assert.equal(hits.length, 3);
});
await test("a wrong-shaped answer names the field", async () => {
  const res = await pack("three-options");
  assert.equal(res.problem, "wrong_shape");
  assert.match(res.message, /questions\.0\.options/);
});
await test("a subject label outside the list does not throw the questions away", async () => {
  const res = await pack("econ");
  assert.equal(res.ok, true, res.message);
  assert.equal(res.data.subject, "general");
  assert.equal(hits.length, 1);
});
await test("a rejected key, a missing model and a used-up quota are not retried", async () => {
  for (const [model, problem, words] of [
    ["badkey", "auth", /rejected the API key/i],
    ["gone", "model", /"gone" was not found/i],
    ["spent", "quota", /quota/i],
  ]) {
    router.resetRouterState();
    hits.length = 0;
    const res = await pack(model);
    assert.equal(res.problem, problem, model);
    assert.match(res.message, words);
    assert.equal(hits.length, 1, `${model} was asked once`);
  }
});

console.log("\n[2] The model that answers (items 7)");

const gemini = (model) => route(model, { provider: "gemini" });

await test("a Gemini retry may move to another model name", async () => {
  const res = await gen.runStudyPackGeneration(
    [gemini("recite")],
    { text: "x".repeat(20), questionCount: 1 },
    { tuning: fast },
  );
  assert.equal(res.ok, true, res.message);
  assert.equal(res.model, "gemini-flash-lite-latest");
});
await test("a model the admin asked for exactly is never swapped for another", async () => {
  const res = await gen.runStudyPackGeneration(
    [gemini("recite")],
    { text: "x".repeat(20), questionCount: 1 },
    { tuning: fast, pinModel: true },
  );
  assert.equal(res.ok, false);
  assert.deepEqual([...new Set(hits.map((h) => h.model))], ["recite"]);
});
await test("the other generators report the model that answered, and pin it when asked", async () => {
  const free = await ai.withAiOutcome({}, () =>
    gen.runMoreFlashcardsGeneration({
      topic: "OSI",
      provider: "gemini",
      apiKey: KEY,
      baseUrl: URL_BASE,
      model: "gone",
    }),
  );
  assert.equal(free.outcome.model, "gemini-flash-lite-latest");
  router.resetRouterState();
  hits.length = 0;
  const pinned = await ai.withAiOutcome({ pinModel: true }, () =>
    gen.runMoreFlashcardsGeneration({
      topic: "OSI",
      provider: "gemini",
      apiKey: KEY,
      baseUrl: URL_BASE,
      model: "gone",
    }),
  );
  assert.equal(pinned.result.source, "curriculum_engine");
  assert.match(pinned.outcome.reason, /"gone" was not found/);
  assert.deepEqual([...new Set(hits.map((h) => h.model))], ["gone"]);
});
await test("AI cards are never padded with templated filler", async () => {
  const res = await gen.runMoreFlashcardsGeneration({
    topic: "OSI",
    count: 10,
    provider: "custom",
    apiKey: KEY,
    baseUrl: URL_BASE,
    model: "good",
  });
  assert.equal(res.source, "ai");
  assert.deepEqual(
    res.data.map((c) => c.front),
    ["Front 1?", "Front 2?", "Front 3?"],
  );
});
await test("a model override is honoured, refused or explained — never silently relabelled", () => {
  const choose = params.chooseModel;
  assert.deepEqual(choose({ configured: "a" }), { model: "a", pinned: false });
  assert.deepEqual(choose({ requested: "b", configured: "a", exact: true }), {
    model: "b",
    pinned: true,
  });
  const student = choose({ requested: "b", configured: "a" });
  assert.equal(student.model, "a");
  assert.match(student.note, /"b".*"a"/);
  assert.equal(choose({ requested: "a", configured: "a" }).note, undefined);
});

console.log("\n[3] Usage saved in Postgres (item 9)");

await getDb();

await test("every attempt is saved, failed ones as failures, without the key", async () => {
  await q("delete from ai_usage_events");
  await pack("recite-once");
  await pack("badkey");
  const rows = await q("select model, ok, kind, attempt, task from ai_usage_events order by id");
  assert.deepEqual(
    rows.map((r) => [r.model, r.ok, r.attempt]),
    [
      ["recite-once", false, 1],
      ["recite-once", true, 2],
      ["badkey", false, 1],
    ],
  );
  assert.equal(rows[0].kind, "blocked");
  assert.equal(rows[2].kind, "auth");
  const all = JSON.stringify(await q("select * from ai_usage_events"));
  assert.ok(!all.includes(KEY));
});
await test("the totals shown to admins come from the database, not from this process's memory", async () => {
  await q("delete from ai_usage_events");
  await q(
    `insert into ai_usage_events (provider, model, task, ok, ms, in_tokens, out_tokens)
     values ('gemini', 'm', 'mcq', true, 10, 5, 7), ('gemini', 'm', 'mcq', false, 20, null, null)`,
  );
  const summary = await usage.readAiUsageSummary();
  assert.equal(summary.today.gemini.requests, 2);
  assert.equal(summary.today.gemini.failed, 1);
  assert.equal(summary.total.gemini.inTokens, 5);
  assert.equal(summary.recentErrors.length, 1);
});

console.log("\n[4] Quota (item 10)");

const [student] = await q("select id from users where role = 'student' limit 1");
const calls = async () => (await svc.getUserQuota(student.id)).callsToday;

await test("a successful call is charged", async () => {
  const before = await calls();
  await svc.chargedAiCall(student.id, 10, async () => ({ ok: true }));
  assert.equal(await calls(), before + 1);
});
await test("a call that failed at the provider is given back, whether it returned or threw", async () => {
  const before = await calls();
  await svc.chargedAiCall(
    student.id,
    10,
    async () => ({ ok: false }),
    (r) => !r.ok,
  );
  await assert.rejects(
    svc.chargedAiCall(student.id, 10, async () => {
      throw new Error("AI_UNAVAILABLE(quota): used up.");
    }),
  );
  assert.equal(await calls(), before);
});
await test("only provider and server trouble is refunded", () => {
  assert.equal(ai.isRefundable("busy", false), true);
  assert.equal(ai.isRefundable("blocked", false), true);
  assert.equal(ai.isRefundable("auth", false), true);
  assert.equal(ai.isRefundable("auth", true), false);
  assert.equal(ai.isRefundable("model", true), false);
});
await test("parallel requests cannot get past the daily limit, refunds included", async () => {
  await q("delete from ai_study_usage_quotas where user_id = $1", [student.id]);
  let ran = 0;
  const results = await Promise.allSettled(
    Array.from({ length: 30 }, () =>
      svc.chargedAiCall(student.id, 1, async () => {
        ran++;
        await new Promise((r) => setTimeout(r, 30));
        return { ok: true };
      }),
    ),
  );
  assert.equal(ran, 20);
  assert.equal(results.filter((r) => r.status === "rejected").length, 10);
  assert.equal(await calls(), 20);
});

server.closeAllConnections();
server.close();
console.log(`\nAll ${passed} AI reliability tests passed.`);
process.exit(0);
