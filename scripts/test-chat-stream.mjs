/**
 * Tests for the streamed tutor chat: words arrive as they are generated, a failing provider is
 * skipped (and remembered), a stuck one is cut off, Stop reaches the provider, and the offline
 * engine only answers when nothing else can — and says so. Everything talks to a fake streaming
 * provider started here; the real config, keys and quota are never used.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

// Its own empty database: failures saved by other suites would block the fake providers here.
process.env.S2E_DB = "memory";
// The pacer would make these fast, back-to-back calls wait for provider slots; turn it off here.
process.env.S2E_DISABLE_AI_PACING = "1";
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "s2e-chat-"));
process.env.ADMIN_API_CONFIG_PATH = path.join(scratch, "config.json");
process.env.AI_USAGE_LOG_PATH = path.join(scratch, "usage.json");
for (const name of Object.keys(process.env))
  if (
    /^(GEMINI|GROQ|OPENROUTER|OPENAI|ANTHROPIC|DEEPSEEK|CUSTOM_AI)_|^AI_PROVIDER_ORDER$/.test(name)
  )
    delete process.env[name];

const router = await import("../src/lib/ai-router.server.ts");
const chat = await import("../src/lib/ai-chat-stream.server.ts");
const admin = await import("../src/lib/ai-providers-admin.server.ts");
const { getDb } = await import("../src/server/db/client.server.ts");
const { readAiUsage } = await import("../src/lib/ai-usage.server.ts");
const gen = await import("../src/lib/ai-study-generation.server.ts");
const { DEFAULT_AI_SYSTEM_PROMPT } = await import("../src/lib/integrations-store.ts");
const { buildPolicySystemInstruction, DEFAULT_AI_STUDY_POLICY } =
  await import("../src/server/services/ai-study.server.ts");

let passed = 0;
const db = await getDb();
async function test(name, fn) {
  // Failures and request slots are shared through the database, so each test starts without them.
  await db.query("delete from ai_usage_events");
  await db.query("delete from ai_provider_pacing");
  router.resetRouterState();
  chat.resetChatStreamState();
  hits.length = 0;
  received.length = 0;
  flakyCalls = 0;
  followed.length = 0;
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

/* ── A fake streaming provider; the model name picks its behaviour ── */

const hits = []; // model of every request that arrived
const received = []; // the messages of every request
const closedEarly = []; // models whose connection the client dropped
let flakyCalls = 0;
const followed = []; // requests that arrived at the address a redirect pointed to
const dailyQuota = {
  error: {
    code: 429,
    message: "You exceeded your current quota.",
    details: [
      { violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] },
      { retryDelay: "52612s" },
    ],
  },
};
const chunk = (content, finish = null) =>
  `data: ${JSON.stringify({
    id: "c",
    object: "chat.completion.chunk",
    choices: [{ index: 0, delta: content === null ? {} : { content }, finish_reason: finish }],
  })}\n\n`;

const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = raw ? JSON.parse(raw) : {};
    const model = body.model;
    hits.push(model);
    received.push(body.messages);
    if (req.url.startsWith("/elsewhere")) followed.push(model);
    else if (model === "moved") {
      res.writeHead(307, { Location: "/elsewhere/chat/completions" });
      return res.end();
    }
    const json = (status, payload) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    };
    if (model === "quota") return json(429, dailyQuota);
    if (model === "gone")
      return json(404, { error: { message: "The model `gone` does not exist" } });
    if (!body.stream) {
      // The one-shot "answer in JSON" requests (grading, generate cards, ...).
      if (model === "busy") return json(503, { error: { message: "The model is overloaded." } });
      const content =
        model === "badjson"
          ? "Sorry, I cannot grade that."
          : JSON.stringify({
              scorePct: 88,
              whatWasCorrect: ["a"],
              whatWasMissing: [],
              whatWasIncorrect: [],
              aiFeedback: `graded by ${model}`,
            });
      return json(200, {
        id: "r",
        object: "chat.completion",
        model,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      });
    }
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    res.on("close", () => {
      if (!res.writableFinished) closedEarly.push(model);
    });
    if (model === "hang") return; // headers sent, then silence
    if (model === "empty") {
      res.write(chunk(null, "stop"));
      return res.end("data: [DONE]\n\n");
    }
    const parts =
      model === "long"
        ? Array.from({ length: 60 }, (_, i) => `w${i} `)
        : ["Hel", "lo ", "there", "."];
    // An overloaded Gemini just stops: no finish reason, no [DONE].
    // "flaky" is overloaded on its first request only.
    if (model === "flaky") flakyCalls += 1;
    const stopAfter =
      model === "flaky" && flakyCalls === 1 ? 2 : { unfinished: 2, "unfinished-long": 3 }[model];
    let i = 0;
    const timer = setInterval(() => {
      if (stopAfter !== undefined && i === stopAfter) {
        clearInterval(timer);
        return res.end();
      }
      if (res.destroyed) return clearInterval(timer);
      if (model === "cut" && i === 2) {
        clearInterval(timer);
        return res.destroy();
      }
      if (i < parts.length) return void res.write(chunk(parts[i++]));
      clearInterval(timer);
      res.write(chunk(null, "stop"));
      res.end("data: [DONE]\n\n");
    }, 40);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const URL_BASE = `http://127.0.0.1:${server.address().port}/v1`;

/** Saved providers, in this order, each pointing at the fake with the given model. */
function setProviders(list) {
  for (const id of ["groq", "openrouter", "custom"]) {
    try {
      admin.removeAiProviderKey(id);
    } catch {
      // not saved yet
    }
  }
  for (const [id, model] of list) {
    admin.saveAiProvider({
      id,
      apiKey: `test-key-${id}-0001`,
      baseUrl: URL_BASE,
      model,
      enabled: true,
    });
  }
  admin.orderAiProviders(list.map(([id]) => id));
}

/** Short pause before the second pass, so tests need not sit through it. */
const QUICK = { secondPassPauseMs: 40 };

async function run(params = {}, signal, tuning) {
  const events = [];
  for await (const ev of chat.streamChatCompletion(
    { messages: [{ role: "user", content: "What is a router?" }], ...params },
    signal,
    tuning,
  ))
    events.push(ev);
  return events;
}
/** What the student is left looking at: a reset throws away what was shown before it. */
const text = (events) =>
  events.reduce(
    (shown, e) => (e.type === "reset" ? "" : e.type === "delta" ? shown + e.text : shown),
    "",
  );
const done = (events) => events.find((e) => e.type === "done");

console.log("\n[1] What is sent");

await test("only the last turns go out, older answers are cut short, and the first is the student's", () => {
  const long = "x".repeat(5000);
  const msgs = [
    { role: "assistant", content: "orphan answer" },
    { role: "user", content: "q1" },
    { role: "assistant", content: long },
    { role: "user", content: "q2" },
    { role: "assistant", content: "short" },
    { role: "user", content: "final question with loaded material ".repeat(100) },
  ];
  const out = chat.prepareChatMessages(msgs);
  assert.equal(out[0].role, "user");
  assert.equal(out[0].content, "q1");
  assert.ok(out[1].content.length <= 1201, "an old long answer is truncated");
  assert.equal(out.at(-1).content, msgs.at(-1).content, "the newest question is never touched");
  assert.equal(chat.prepareChatMessages(msgs, { keep: 3 }).length, 3);
  assert.equal(
    chat.prepareChatMessages(msgs, { keep: 2 }).length,
    1,
    "a window that starts on an answer drops it so the first turn is the student's",
  );
  assert.equal(chat.prepareChatMessages(msgs).filter((m) => m.role === "system").length, 0);
});

console.log("\n[2] Streaming");

await test("words arrive one by one, the first long before the last", async () => {
  setProviders([["groq", "steady"]]);
  const events = await run();
  assert.equal(events[0].type, "start");
  assert.equal(events[0].source, "ai");
  assert.equal(text(events), "Hello there.");
  assert.ok(events.filter((e) => e.type === "delta").length >= 3, "arrived in several pieces");
  const d = done(events);
  assert.equal(d.source, "ai");
  assert.equal(d.provider, "groq");
  assert.equal(d.finish, "stop");
  assert.ok(d.ttftMs < d.totalMs, `first word ${d.ttftMs}ms comes before the end ${d.totalMs}ms`);
});
await test("the system prompt leads and the loaded material reaches the model", async () => {
  setProviders([["groq", "steady"]]);
  await run({
    course: "Computer Networks",
    messages: [
      { role: "assistant", content: "orphan" },
      { role: "user", content: "Loaded Study Material:\nOSI layers\n\nStudent Question: hi" },
    ],
  });
  const sent = received[0];
  assert.equal(sent[0].role, "system");
  assert.match(sent[0].content, /Computer Networks/);
  assert.match(sent[0].content, /Lead with the direct answer/);
  assert.equal(sent[1].role, "user", "a leading assistant turn is dropped");
  assert.match(sent[1].content, /OSI layers/);
});
await test("the admin page's question-writing default prompt is not the tutor's instructions", () => {
  // The workspace sends the admin's saved prompt with every chat message. Its default tells the
  // model to "write multiple-choice study material", which made the tutor answer with quizzes.
  const tutor = gen.buildChatSystemInstruction({
    systemPrompt: DEFAULT_AI_SYSTEM_PROMPT,
    course: "DNS",
  });
  assert.match(tutor, /You are Studley AI/);
  assert.doesNotMatch(tutor, /You write exam-style multiple-choice/);
  assert.match(
    gen.buildChatSystemInstruction({ systemPrompt: "Answer in one line." }),
    /Answer in one line\./,
  );
  assert.match(gen.buildChatSystemInstruction({}), /You are Studley AI/);
});
await test("the tutor answers directly and treats material as extra context, whatever the admin wrote", () => {
  const out = gen.buildChatSystemInstruction({
    systemPrompt: "Ground every explanation strictly in the uploaded source material.",
    language: "en",
  });
  assert.match(out, /Answer general educational questions directly/);
  assert.match(out, /never ask (them|the student) to (upload|share|paste)/i);
  assert.ok(
    out.indexOf("Answer general educational questions directly") >
      out.indexOf("Ground every explanation strictly"),
    "the fixed rules come after the admin text so they win",
  );
});
await test("the tutor replies in the language the student selected", () => {
  assert.match(gen.buildChatSystemInstruction({ language: "en" }), /Reply in English/);
  assert.match(gen.buildChatSystemInstruction({ language: "am" }), /Reply in Amharic/);
  assert.match(
    gen.buildChatSystemInstruction({ language: "en", systemPrompt: "Be brief." }),
    /Reply in English/,
  );
});
await test("the admin policy never tells the tutor to refuse without uploads or to switch language", () => {
  const policy = buildPolicySystemInstruction(DEFAULT_AI_STUDY_POLICY, DEFAULT_AI_SYSTEM_PROMPT);
  assert.doesNotMatch(policy, /strictly/i);
  assert.doesNotMatch(policy, /multiple-choice study material/);
  assert.doesNotMatch(policy, /answer naturally in Amharic/);
});
await test("a finished reply is counted in the usage log, without the key", async () => {
  setProviders([["groq", "steady"]]);
  await run();
  const usage = JSON.stringify(readAiUsage());
  assert.match(usage, /tutor-chat|groq/);
  assert.ok(!usage.includes("test-key-groq"));
});

console.log("\n[3] When a provider fails");

await test("a used-up quota moves to the next provider and is not asked again", async () => {
  setProviders([
    ["groq", "quota"],
    ["openrouter", "steady"],
  ]);
  const first = await run();
  assert.equal(done(first).provider, "openrouter");
  assert.equal(text(first), "Hello there.");
  await run();
  assert.equal(hits.filter((m) => m === "quota").length, 1, "the dead route is remembered");
});
await test("a model that does not exist is skipped from then on", async () => {
  setProviders([
    ["groq", "gone"],
    ["openrouter", "steady"],
  ]);
  assert.equal(done(await run()).provider, "openrouter");
  await run();
  assert.equal(hits.filter((m) => m === "gone").length, 1);
});
await test("an empty reply counts as a failure and the next provider answers", async () => {
  setProviders([
    ["groq", "empty"],
    ["openrouter", "steady"],
  ]);
  const events = await run();
  assert.equal(done(events).provider, "openrouter");
  assert.equal(text(events), "Hello there.");
});
await test("a provider that sends nothing is cut off, the next one answers, and it is tried last next time", async () => {
  setProviders([
    ["groq", "hang"],
    ["openrouter", "steady"],
  ]);
  const t0 = Date.now();
  const events = await run({}, undefined, { firstWordMs: 250 });
  const took = Date.now() - t0;
  assert.equal(done(events).provider, "openrouter");
  assert.ok(took < 2500, `failed over in ${took}ms, not after the full wait`);
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(closedEarly.includes("hang"), "the stuck request was dropped, not left running");
  hits.length = 0;
  await run({}, undefined, { firstWordMs: 250 });
  assert.deepEqual(hits, ["steady"], "the slow route is not tried first again");
});
await test("a connection that drops mid-answer is restarted on the next provider, replacing the half answer", async () => {
  setProviders([
    ["groq", "cut"],
    ["openrouter", "steady"],
  ]);
  const events = await run();
  assert.ok(
    events.some((e) => e.type === "reset"),
    "the client is told to discard the half answer",
  );
  assert.equal(text(events), "Hello there.");
  assert.equal(done(events).provider, "openrouter");
  assert.deepEqual(hits, ["cut", "steady"]);
});
await test("with no route left to restart on, a dropped answer keeps what arrived and says so", async () => {
  setProviders([["groq", "cut"]]);
  const events = await run({}, undefined, QUICK);
  const err = events.find((e) => e.type === "error");
  assert.ok(err?.partial, "reported as cut off, not as the offline engine's answer");
  assert.equal(text(events), "Hello ");
  assert.equal(done(events), undefined);
  assert.equal(hits.length, 2, "one more short pass was tried before giving up");
});
await test("overloaded once, fine a moment later: the second pass gives a complete answer", async () => {
  setProviders([["groq", "flaky"]]);
  const events = await run({}, undefined, QUICK);
  assert.ok(events.some((e) => e.type === "reset"));
  assert.equal(text(events), "Hello there.");
  assert.equal(done(events).source, "ai");
  assert.deepEqual(hits, ["flaky", "flaky"]);
});
await test("a stream that just stops, with no finish marker (an overloaded Gemini), is a failure and restarts elsewhere", async () => {
  setProviders([
    ["groq", "unfinished"],
    ["openrouter", "steady"],
  ]);
  const events = await run();
  assert.ok(events.some((e) => e.type === "reset"));
  assert.equal(text(events), "Hello there.");
  assert.equal(done(events).provider, "openrouter");
  hits.length = 0;
  await run();
  assert.deepEqual(hits, ["steady"], "the route that ended early is tried last next time");
  const whole = await chat.collectChatCompletion({ messages: [{ role: "user", content: "hi" }] });
  assert.equal(
    whole.content,
    "Hello there.",
    "the finished-text callers never see the half answer",
  );
});
await test("when every route ends early the longest answer is kept, not the offline engine's", async () => {
  setProviders([
    ["groq", "unfinished-long"],
    ["openrouter", "unfinished"],
  ]);
  const events = await run({}, undefined, QUICK);
  assert.equal(text(events), "Hello there");
  assert.ok(events.find((e) => e.type === "error")?.partial);
  assert.equal(done(events), undefined);
  assert.ok(!events.some((e) => e.type === "start" && e.source === "curriculum_engine"));
});
await test("a self-hosted server that never sends a finish marker is still accepted", async () => {
  const events = await run({
    provider: "custom",
    apiKey: "my-own-key-000000",
    baseUrl: URL_BASE,
    model: "unfinished",
  });
  assert.equal(text(events), "Hello ");
  assert.equal(done(events).source, "ai");
});

console.log("\n[4] Stop");

await test("Stop reaches the provider, which stops generating", async () => {
  setProviders([["groq", "long"]]);
  const abort = new AbortController();
  const events = [];
  for await (const ev of chat.streamChatCompletion(
    { messages: [{ role: "user", content: "go on" }] },
    abort.signal,
  )) {
    events.push(ev);
    if (events.filter((e) => e.type === "delta").length === 2) abort.abort();
  }
  assert.ok(!done(events), "no completion is reported for a stopped answer");
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(closedEarly.includes("long"), "the upstream request was dropped");
  const usage = JSON.stringify(readAiUsage());
  assert.ok(
    !/"ok":false[^}]*groq[^}]*aborted/i.test(usage),
    "a Stop is not logged as a provider failure",
  );
});

console.log("\n[5] When nothing answers");

await test("every provider failing falls back to the offline engine — and says why", async () => {
  setProviders([
    ["groq", "quota"],
    ["openrouter", "gone"],
  ]);
  const events = await run();
  const d = done(events);
  assert.equal(d.source, "curriculum_engine");
  assert.equal(d.provider, "offline");
  assert.match(d.offlineReason, /HTTP (404|429)/);
  assert.ok(text(events).length > 100, "the offline engine still gives an answer");
});
await test("with no provider set up the offline engine answers and says none is set up", async () => {
  setProviders([]);
  const d = done(await run());
  assert.equal(d.source, "curriculum_engine");
  assert.match(d.offlineReason, /no AI provider/);
});
await test("the offline answer says the AI was not reached and invents nothing", async () => {
  setProviders([]);
  const english = text(
    await run({ messages: [{ role: "user", content: "Explain Newton's second law" }] }),
  );
  assert.match(english, /isn't available/i);
  assert.ok(!english.includes("$"), "no made-up formula");
  assert.ok(!/resistance|Deep Concept/i.test(english), "no canned lesson");
  const amharic = text(
    await run({ messages: [{ role: "user", content: "የኒውተን ሁለተኛ ሕግን አብራራ" }], language: "am" }),
  );
  assert.match(amharic, /አይገኝም/);
  assert.ok(!amharic.includes("$"));
});
await test("a study tool never labels the offline text as the AI's", async () => {
  for (const tool of ["explain", "tutor_qa"]) {
    const res = await gen.runDeepLearningTool({
      tool,
      query: "routing",
      provider: "custom",
      apiKey: "resolved-key-000000",
      baseUrl: URL_BASE,
      model: "quota",
    });
    assert.equal(res.source, "curriculum_engine", tool);
  }
});
await test("the endpoints hand over AI results only", async () => {
  const { requireAiResult, AI_UNAVAILABLE_MESSAGE } = await import("../src/lib/ai-result.ts");
  const fromAi = { source: "ai", data: [1] };
  assert.equal(requireAiResult(fromAi), fromAi);
  assert.throws(() => requireAiResult({ source: "curriculum_engine", data: [1] }), {
    message: AI_UNAVAILABLE_MESSAGE,
  });
});
await test("a caller's own key is used alone, with no failover to the server's", async () => {
  setProviders([["openrouter", "steady"]]);
  const events = await run({
    provider: "custom",
    apiKey: "my-own-key-000000",
    baseUrl: URL_BASE,
    model: "quota",
  });
  assert.equal(done(events).source, "curriculum_engine");
  assert.deepEqual(hits, ["quota"], "the server's openrouter route was not used");
});

console.log("\n[6] The finished-text shape and the HTTP side");

await test("collectChatCompletion returns the old request/response shape", async () => {
  setProviders([["groq", "steady"]]);
  const res = await chat.collectChatCompletion({
    messages: [{ role: "user", content: "hi" }],
  });
  assert.deepEqual(
    { ok: res.ok, content: res.content, source: res.source, modelUsed: res.modelUsed },
    { ok: true, content: "Hello there.", source: "ai", modelUsed: "steady" },
  );
  assert.equal(res.provider, "groq", "the reply names who answered");
});
await test("a pinned route (already resolved by the caller) is used as given", async () => {
  setProviders([["openrouter", "steady"]]);
  const res = await chat.collectChatCompletion({
    messages: [{ role: "user", content: "hi" }],
    provider: "custom",
    apiKey: "resolved-key-000000",
    baseUrl: URL_BASE,
    model: "steady",
    pinned: true,
  });
  assert.equal(res.content, "Hello there.");
  assert.equal(res.source, "ai");
});
await test("POST /api/ai-chat streams newline-delimited events, opening at once", async () => {
  setProviders([["groq", "steady"]]);
  const res = await chat.handleChatStreamRequest(
    new Request("http://localhost/api/ai-chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hi" }], course: "Networks" }),
    }),
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /ndjson/);
  const lines = (await res.text())
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  assert.equal(lines[0].type, "open");
  assert.equal(
    lines
      .filter((l) => l.type === "delta")
      .map((l) => l.text)
      .join(""),
    "Hello there.",
  );
  assert.equal(lines.at(-1).type, "done");
});
await test("bad requests are refused before any provider is asked", async () => {
  const post = (body) =>
    chat.handleChatStreamRequest(
      new Request("http://localhost/api/ai-chat", { method: "POST", body }),
    );
  assert.equal((await post("not json")).status, 400);
  assert.equal((await post(JSON.stringify({ nope: 1 }))).status, 400);
  assert.equal((await post(JSON.stringify({ messages: [] }))).status, 400);
  assert.equal(
    (await post(JSON.stringify({ messages: [{ role: "user", content: "x".repeat(17000) }] })))
      .status,
    400,
  );
  assert.equal(hits.length, 0);
});
await test("the old request/response path (runAiChatCompletion) now goes through the same pipeline", async () => {
  const res = await gen.runAiChatCompletion({
    provider: "custom",
    apiKey: "resolved-key-000000",
    baseUrl: URL_BASE,
    model: "steady",
    messages: [{ role: "user", content: "hi" }],
    course: "Networks",
  });
  assert.equal(res.ok, true);
  assert.equal(res.content, "Hello there.");
  const offline = await gen.runAiChatCompletion({
    provider: "gemini",
    messages: [{ role: "user", content: "explain routing" }],
  });
  assert.equal(offline.source, "curriculum_engine");
});

console.log("\n[7] One-shot JSON requests (grading, generate cards) use the same router");

const grade = (extra) =>
  gen.runWrittenAnswerEvaluation({
    prompt: "What is a router?",
    modelAnswer: "A router forwards packets between networks.",
    keyRubricPoints: ["forwards packets", "between networks"],
    userAnswer:
      "A router is a device that forwards packets between different networks using tables.",
    baseUrl: URL_BASE,
    apiKey: "resolved-key-000000",
    ...extra,
  });

await test("a working model grades the answer, with one request", async () => {
  hits.length = 0;
  const res = await grade({ provider: "custom", model: "steady-json" });
  assert.equal(res.scorePct, 88);
  assert.equal(res.aiFeedback, "graded by steady-json");
  assert.deepEqual(hits, ["steady-json"]);
});
await test("a retired Gemini name moves on to the next name, not through nine", async () => {
  hits.length = 0;
  const res = await grade({ provider: "gemini", model: "gone" });
  assert.equal(res.scorePct, 88);
  assert.deepEqual(hits, ["gone", "gemini-flash-lite-latest"]);
});
await test("a model that is out of quota is remembered, so the next request skips it", async () => {
  hits.length = 0;
  const first = await grade({ provider: "custom", model: "quota" });
  assert.notEqual(first.aiFeedback, "graded by quota");
  assert.deepEqual(hits, ["quota"], "one try, no hidden SDK retries");
  const second = await grade({ provider: "custom", model: "quota" });
  assert.ok(second.scorePct > 0, "the offline grader still answers");
  assert.deepEqual(hits, ["quota"], "the second request did not ask it again");
});
await test("a reply that is not JSON falls back to the offline grader instead of failing", async () => {
  hits.length = 0;
  const res = await grade({ provider: "custom", model: "badjson" });
  assert.equal(typeof res.scorePct, "number");
  assert.notEqual(res.aiFeedback, "graded by badjson");
  assert.deepEqual(hits, ["badjson"]);
});
await test("an overloaded model is tried once and the offline grader answers", async () => {
  hits.length = 0;
  const res = await grade({ provider: "custom", model: "busy" });
  assert.equal(typeof res.scorePct, "number");
  assert.equal(res.source, "curriculum_engine");
  assert.match(res.aiFeedback, /keyword check/i, "a keyword count is not passed off as AI grading");
  assert.deepEqual(hits, ["busy"], "one request, not the SDK's two or three");
});
await test("with no key the offline grader answers and nothing is requested", async () => {
  hits.length = 0;
  const res = await grade({ provider: "custom", model: "steady-json", apiKey: "" });
  assert.equal(typeof res.scorePct, "number");
  assert.deepEqual(hits, []);
});

console.log("\n[8] A provider address that redirects");

await test("no AI request follows a redirect, so a public address cannot hand on to a private one", async () => {
  const mine = {
    provider: "custom",
    apiKey: "my-own-key-000000",
    baseUrl: URL_BASE,
    model: "moved",
  };
  const callers = [
    ["tutor chat", () => run(mine)],
    ["written-answer grading", () => grade(mine)],
    [
      "study pack",
      () => gen.runOpenAiCompatibleGeneration(mine, { text: "OSI", questionCount: 1 }),
    ],
    ["connection test", () => gen.runAiConnectionTest(mine)],
    ["study set", () => gen.runCompleteStudySetGeneration({ ...mine, text: "The OSI layers." })],
  ];
  const followedBy = [];
  for (const [name, call] of callers) {
    router.resetRouterState();
    chat.resetChatStreamState();
    hits.length = 0;
    followed.length = 0;
    await call();
    assert.ok(hits.length > 0, `${name} reached the provider`);
    if (followed.length) followedBy.push(name);
  }
  assert.deepEqual(followedBy, []);
});

await test("while an admin has AI paused the server's providers are not asked", async () => {
  setProviders([["groq", "good"]]);
  const paused = await run({ noServerRoutes: true });
  assert.equal(hits.length, 0, "no provider was called");
  assert.equal(done(paused).source, "curriculum_engine");
  assert.match(done(paused).offlineReason, /paused by the administrator/);
  // A student's own key is theirs to use.
  const own = await run({
    noServerRoutes: true,
    provider: "custom",
    apiKey: "my-own-key-000000",
    baseUrl: URL_BASE,
    model: "good",
  });
  assert.equal(done(own).source, "ai");
});

await test("AI Tutor strips hallucinated page citations not present in [Page N of M] markers", async () => {
  const { extractAllowedPages, stripInvalidCitations } =
    await import("../src/lib/aplus/citations.ts");
  const src =
    "--- [Page 9 of 20] ---\nNewton's second law states F = ma.\n--- [Page 10 of 20] ---\n";
  const pages = extractAllowedPages(src);
  assert.deepEqual(pages, [9, 10]);
  assert.equal(
    stripInvalidCitations("Force equals mass times acceleration [Page 1] [Page 9].", pages),
    "Force equals mass times acceleration [Page 9].",
  );
  const prompt = gen.buildChatSystemInstruction({ course: "Physics", allowedPages: pages }, "law?");
  assert.match(prompt, /Allowed pages: 9, 10/);
});

server.close();
console.log(`\nAll ${passed} chat-stream tests passed.`);
process.exit(0);
