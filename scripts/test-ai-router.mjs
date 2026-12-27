/**
 * Tests for the AI provider router, failover, the admin's key rules and the engine helpers.
 * Everything talks to a fake provider started here; the real config, keys and quota are never used.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "s2e-router-"));
process.env.ADMIN_API_CONFIG_PATH = path.join(scratch, "config.json");
process.env.AI_USAGE_LOG_PATH = path.join(scratch, "usage.json");
for (const name of Object.keys(process.env))
  if (
    /^(GEMINI|GROQ|OPENROUTER|OPENAI|ANTHROPIC|DEEPSEEK|CUSTOM_AI)_|^AI_PROVIDER_ORDER$/.test(name)
  )
    delete process.env[name];

const router = await import("../src/lib/ai-router.server.ts");
const { completeJson, parseModelJson } = await import("../src/lib/aplus/aplus.server.ts");
const admin = await import("../src/lib/ai-providers-admin.server.ts");
const { resolveAiRoutes } = await import("../src/lib/ai-call-params.server.ts");
const { readAiUsage } = await import("../src/lib/ai-usage.server.ts");
const providerMetaMod = await import("../src/lib/ai-providers.ts");
const adminConfigMod = await import("../src/lib/admin-api-config.server.ts");
const { providerForKey } = providerMetaMod;
const { adaptivePool, createLimit, sleep, withRetry } =
  await import("../src/lib/aplus/concurrency.ts");
const { checkedRef, cleanNoteRefs } = await import("../src/lib/aplus/validate.ts");
const { detectLanguage } = await import("../src/lib/aplus/analyze.ts");

let passed = 0;
async function test(name, fn) {
  router.resetRouterState();
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

/* ── A fake OpenAI-compatible provider; the model name picks its behaviour ── */

const seen = [];
const dailyQuota = [
  {
    error: {
      code: 429,
      message: "You exceeded your current quota.",
      details: [
        { violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] },
        { retryDelay: "52612s" },
      ],
    },
  },
];
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = raw ? JSON.parse(raw) : {};
    const key = (req.headers.authorization || "").replace("Bearer ", "");
    seen.push({ model: body.model, key, url: req.url });
    const reply = (status, json) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(json));
    };
    const answer = (content) =>
      reply(200, {
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }],
        usage: { prompt_tokens: 11, completion_tokens: 7 },
      });
    if (req.url.endsWith("/models")) return reply(200, { data: [{ id: "good" }, { id: "quota" }] });
    if (key.includes("bad-key")) return reply(401, { error: { message: `Incorrect key ${key}` } });
    if (body.model === "quota") return reply(429, dailyQuota);
    if (body.model === "down") return reply(500, { error: { message: "internal" } });
    if (body.model === "prose") return answer("Sorry, I can only chat.");
    return answer('{"markdown":"## Notes"}');
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const URL_BASE = `http://127.0.0.1:${server.address().port}/v1`;
const route = (provider, model, extra = {}) => ({
  provider,
  apiKey: `test-key-${provider}-0001`,
  baseUrl: URL_BASE,
  model,
  source: "saved",
  rpm: 0,
  ...extra,
});
const ask = (routes) => completeJson(routes, "notes", "Write notes", { textKey: "markdown" });
const config = () => JSON.parse(fs.readFileSync(process.env.ADMIN_API_CONFIG_PATH, "utf-8"));

console.log("\n[1] Telling failures apart");

await test("a used-up daily quota is not treated as a momentary limit", () => {
  const f = router.classifyAiFailure({ status: 429, body: JSON.stringify(dailyQuota) });
  assert.equal(f.kind, "quota");
  assert.equal(f.retryAfterMs, 52_612_000);
  assert.match(f.message, /exceeded your current quota/);
});
await test("a per-minute limit says how long to wait", () => {
  const f = router.classifyAiFailure({
    status: 429,
    body: '{"error":{"message":"Rate limit reached (per minute). Please try again in 3s."}}',
  });
  assert.equal(f.kind, "rate-limit");
  assert.equal(f.retryAfterMs, 3000);
});
await test("auth, missing model, overload and timeout are distinct, and keys are redacted", () => {
  const key = "gsk_abcdefgh12345678";
  const auth = router.classifyAiFailure({
    status: 401,
    body: `{"error":"bad ${key}"}`,
    apiKey: key,
  });
  assert.equal(auth.kind, "auth");
  assert.ok(!auth.message.includes(key));
  assert.equal(router.classifyAiFailure({ status: 404 }).kind, "model");
  assert.equal(router.classifyAiFailure({ status: 503 }).kind, "busy");
  assert.equal(router.classifyAiFailure({ message: "Request timed out." }).kind, "network");
});

console.log("\n[2] Remembering what is broken");

await test("a rejected key stops every model of that provider until the key changes", () => {
  const gemini = route("gemini", "gemini-3.5-flash-lite");
  router.recordFailure(gemini, gemini.model, { kind: "auth", message: "HTTP 401" });
  assert.equal(router.openAttempts([gemini]).length, 0);
  assert.equal(router.routeState(gemini).state, "down");
  assert.equal(router.routeState({ ...gemini, apiKey: "another-key" }).state, "ready");
});
await test("the per-minute allowance is enforced and reported as busy, not dead", () => {
  const groq = route("groq", "m", { rpm: 2 });
  router.takeSlot(groq);
  router.takeSlot(groq);
  assert.ok(router.slotWaitMs(groq) > 0);
  assert.equal(router.openAttempts([groq]).length, 0);
  assert.match(router.unavailableError([groq]).message, /^AI_BUSY: .*retry-after=\d+s/);
});
await test("every provider out of quota is reported as unavailable", () => {
  const a = route("groq", "m");
  router.recordFailure(a, "m", { kind: "quota", message: "HTTP 429" });
  assert.match(router.unavailableError([a]).message, /^AI_UNAVAILABLE\(quota\)/);
});

console.log("\n[3] Switching providers");

await test("quota on the first provider moves to the second and is not asked again", async () => {
  const routes = [route("groq", "quota"), route("openrouter", "good")];
  seen.length = 0;
  const first = await ask(routes);
  assert.equal(first.data.markdown, "## Notes");
  assert.equal(first.via, "openrouter · good");
  await ask(routes);
  assert.equal(seen.filter((s) => s.model === "quota").length, 1);
});
await test("only one provider is used while it works", async () => {
  seen.length = 0;
  await ask([route("groq", "good"), route("openrouter", "good")]);
  assert.equal(seen.length, 1);
});
await test("an unreachable provider and a server error both fail over", async () => {
  const dead = route("custom", "good", { baseUrl: "http://127.0.0.1:1/v1" });
  assert.equal((await ask([dead, route("groq", "good")])).via, "groq · good");
  assert.equal((await ask([route("openai", "down"), route("groq", "good")])).via, "groq · good");
});
await test("an answer that is not JSON gets one more try, then the next provider", async () => {
  seen.length = 0;
  const res = await completeJson(
    [route("groq", "prose"), route("openrouter", "good")],
    "cards",
    "x",
    {
      arrayKey: "cards",
    },
  );
  assert.equal(res.via, "openrouter · good");
  assert.equal(seen.filter((s) => s.model === "prose").length, 2);
});
await test("when nothing can work the caller is told to stop asking", async () => {
  await assert.rejects(
    ask([route("groq", "quota"), route("openrouter", "good", { apiKey: "bad-key-000001" })]),
    /AI_UNAVAILABLE/,
  );
});
await test("requests, failures and tokens are counted, without keys", () => {
  const usage = readAiUsage();
  assert.ok(usage.total.openrouter.inTokens >= 11);
  assert.ok(usage.total.groq.failed >= 1);
  assert.ok(!JSON.stringify(usage).includes("test-key-"));
  assert.ok(!JSON.stringify(usage).includes("bad-key-000001"));
});

console.log("\n[4] The admin's provider rules");

await test("a saved key is stored on the server and only its last four characters come back", () => {
  admin.saveAiProvider({
    id: "custom",
    apiKey: "test-secret-9876",
    baseUrl: URL_BASE,
    model: "good",
  });
  const view = admin.listAiProviders();
  const custom = view.providers.find((p) => p.id === "custom");
  assert.equal(custom.keyHint, "••••9876");
  assert.equal(custom.usable, true);
  assert.ok(!JSON.stringify(view).includes("test-secret"));
});
await test("editing without retyping the key keeps it", () => {
  admin.saveAiProvider({ id: "custom", model: "other", enabled: false });
  assert.equal(config().providers.custom.apiKey, "test-secret-9876");
  assert.equal(config().providers.custom.enabled, false);
  admin.saveAiProvider({ id: "custom", model: "good", enabled: true });
});
await test("a stored key is never sent to a new address", async () => {
  assert.throws(
    () => admin.saveAiProvider({ id: "custom", baseUrl: "http://evil.example/v1" }),
    /never sent somewhere new/,
  );
  seen.length = 0;
  const res = await admin.testAiProvider({ id: "custom", baseUrl: "http://evil.example/v1" });
  assert.equal(res.ok, false);
  assert.equal(seen.length, 0);
});
await test("testing costs one request and the model list loads", async () => {
  seen.length = 0;
  assert.equal((await admin.testAiProvider({ id: "custom" })).ok, true);
  assert.equal(seen.length, 1);
  assert.deepEqual((await admin.listAiModels({ id: "custom" })).models, ["good", "quota"]);
});
await test("an environment key never follows a saved address", () => {
  process.env.GROQ_API_KEY = "env-groq-key-5555";
  const file = config();
  file.providers.groq = {
    apiKey: "",
    model: "m",
    baseUrl: "http://evil.example/v1",
    enabled: true,
  };
  fs.writeFileSync(process.env.ADMIN_API_CONFIG_PATH, JSON.stringify(file));
  const groq = resolveAiRoutes({}).find((r) => r.provider === "groq");
  assert.equal(groq.baseUrl, "https://api.groq.com/openai/v1");
  delete process.env.GROQ_API_KEY;
});
await test("on the server's key a caller may only pick a listed model", () => {
  const kept = fs.readFileSync(process.env.ADMIN_API_CONFIG_PATH, "utf-8");
  fs.rmSync(process.env.ADMIN_API_CONFIG_PATH);
  process.env.GROQ_API_KEY = "env-groq-key-5555";
  const model = (name) =>
    resolveAiRoutes({ provider: "groq", model: name }).find((r) => r.provider === "groq").model;
  assert.equal(model("openai/gpt-oss-20b"), "openai/gpt-oss-20b");
  assert.equal(model("some-expensive-model"), "openai/gpt-oss-120b");
  delete process.env.GROQ_API_KEY;
  fs.writeFileSync(process.env.ADMIN_API_CONFIG_PATH, kept);
});
await test("the saved order decides who is asked first; a caller's own key stands alone", () => {
  admin.saveAiProvider({ id: "groq", apiKey: "test-groq-key-1111" });
  admin.orderAiProviders(["groq", "custom"]);
  assert.deepEqual(
    resolveAiRoutes({ provider: "gemini" }).map((r) => r.provider),
    ["groq", "custom"],
  );
  const own = resolveAiRoutes({ provider: "openai", apiKey: "my-own-key-000000" });
  assert.equal(own.length, 1);
  assert.equal(own[0].source, "caller");
});
await test("removing a key also resets its address", () => {
  admin.removeAiProviderKey("custom");
  assert.equal(config().providers.custom.apiKey, "");
  assert.equal(config().providers.custom.baseUrl, "");
});
await test("a provider added to an older file is switched on", () => {
  const file = config();
  delete file.providers.openrouter;
  fs.writeFileSync(process.env.ADMIN_API_CONFIG_PATH, JSON.stringify(file));
  admin.saveAiProvider({ id: "openrouter", apiKey: "test-or-key-2222" });
  const row = admin.listAiProviders().providers.find((p) => p.id === "openrouter");
  assert.equal(row.enabled, true);
  assert.equal(row.usable, true);
  admin.removeAiProviderKey("openrouter");
});
await test("retry limit is bounded", () => {
  admin.saveAiSettings({ maxAttempts: 99 });
  assert.equal(config().maxAttempts, 5);
});
await test("the live site cannot change keys", () => {
  const prod = { PROD: true };
  assert.equal(admin.listAiProviders(prod).writable, false);
  assert.throws(
    () => admin.saveAiProvider({ id: "groq", apiKey: "x-key-123456" }, prod),
    /live site/,
  );
  assert.throws(() => admin.removeAiProviderKey("groq", prod), /live site/);
  assert.throws(() => admin.orderAiProviders(["groq"], prod), /live site/);
});
await test("pasted keys are recognised by their prefix", () => {
  assert.equal(providerForKey("gsk_abc"), "groq");
  assert.equal(providerForKey("sk-or-v1-abc"), "openrouter");
  assert.equal(providerForKey("AIzaSyabc"), "gemini");
  assert.equal(providerForKey("sk-abc"), null);
});

console.log("\n[5] Engine helpers");

await test("concurrency drops when throttled and recovers slowly", () => {
  let now = 0;
  const limit = createLimit(5, 2, 6, () => now);
  limit.throttled();
  assert.equal(limit.value, 3);
  limit.throttled(); // same burst
  assert.equal(limit.value, 3);
  now = 10_000;
  limit.throttled();
  assert.equal(limit.value, 2);
  for (let i = 0; i < 5; i++) limit.succeeded();
  assert.equal(limit.value, 3);
});
await test("the pool never exceeds its limit and finishes everything", async () => {
  let active = 0;
  let most = 0;
  const done = [];
  await adaptivePool([1, 2, 3, 4, 5, 6, 7], { value: 3 }, async (n) => {
    most = Math.max(most, ++active);
    await sleep(5);
    active--;
    done.push(n);
  });
  assert.equal(most, 3);
  assert.equal(done.length, 7);
});
await test("retrying stops at once when AI is unavailable and waits when asked to", async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(async () => {
      calls++;
      throw new Error("AI_UNAVAILABLE(quota): used up.");
    }),
    /AI_UNAVAILABLE/,
  );
  assert.equal(calls, 1);
  const started = Date.now();
  await withRetry(
    async () => {
      if (++calls === 2) throw new Error("AI_BUSY: 429 — retry-after=1s");
      return true;
    },
    { baseDelayMs: 1 },
  );
  assert.ok(Date.now() - started >= 990);
});
await test("page references a chunk does not contain are not kept", () => {
  const chunk = { text: "[Slide 4]\nA\n[Slide 5]\nB", range: "Slides 4–5" };
  assert.equal(checkedRef("Slide 4", chunk), "Slide 4");
  assert.equal(checkedRef("Slide 40", chunk), "Slides 4–5");
  assert.equal(cleanNoteRefs("True (Slide 5). False (Slide 90).", chunk), "True (Slide 5). False.");
});
await test("Amharic and English are told apart", () => {
  assert.equal(detectLanguage("ይህ የኮምፒዩተር አውታረ መረብ ትምህርት ነው። መረጃ ይተላለፋል።"), "am");
  assert.equal(detectLanguage("This lecture covers computer networks."), "en");
});
await test("a cut-off answer keeps the complete cards and questions", () => {
  const out = parseModelJson('{"cards":[{"front":"a"},{"front":"b"}],"questions":[{"q":1},{"q":', {
    arrayKeys: ["cards", "questions"],
  });
  assert.equal(out.cards.length, 2);
  assert.equal(out.questions.length, 1);
});

console.log("\n[6] Free-only routing, Groq & Gemini fallback order, DB cooldowns");

await test("Groq defaults to openai/gpt-oss-120b with openai/gpt-oss-20b fallback and drops retired Llama/Mixtral models", () => {
  const { AI_PROVIDERS_META } = providerMetaMod;
  assert.equal(AI_PROVIDERS_META.groq.defaultModel, "openai/gpt-oss-120b");
  assert.deepEqual(AI_PROVIDERS_META.groq.models, ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
  assert.deepEqual(router.modelCandidates(route("groq", "openai/gpt-oss-120b")), [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ]);
  assert.deepEqual(router.modelCandidates(route("groq", "openai/gpt-oss-20b")), [
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
  ]);
  for (const old of ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"]) {
    assert.deepEqual(router.modelCandidates(route("groq", old)), [
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
    ]);
  }
  // Legacy saved config containing llama-3.3-70b-versatile is upgraded automatically on read.
  const kept = fs.readFileSync(process.env.ADMIN_API_CONFIG_PATH, "utf-8");
  try {
    const legacy = JSON.parse(kept);
    legacy.providers.groq = { apiKey: "", model: "llama-3.3-70b-versatile", enabled: true };
    fs.writeFileSync(process.env.ADMIN_API_CONFIG_PATH, JSON.stringify(legacy));
    assert.equal(adminConfigMod.readAdminApiConfig().providers.groq.model, "openai/gpt-oss-120b");
  } finally {
    fs.writeFileSync(process.env.ADMIN_API_CONFIG_PATH, kept);
  }
});

await test("Gemini tries gemini-3.5-flash-lite first for every task, and never adds gemini-3.8-flash by itself", () => {
  const gem = route("gemini", "gemini-3.5-flash-lite");
  assert.deepEqual(router.modelCandidates(gem), [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
  ]);
  const saved38 = { ...route("gemini", "gemini-3.8-flash"), source: "saved" };
  assert.equal(router.modelCandidates(saved38)[0], "gemini-3.5-flash-lite");
  assert.ok(!router.modelCandidates(saved38).includes("gemini-3.8-flash"));
});

await test("free-only is the default and blocks paid providers unless AI_FREE_ONLY=false", () => {
  const kept = fs.existsSync(process.env.ADMIN_API_CONFIG_PATH)
    ? fs.readFileSync(process.env.ADMIN_API_CONFIG_PATH, "utf-8")
    : null;
  const prevFree = process.env.AI_FREE_ONLY;
  const savedKeys = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
  };
  try {
    if (kept) fs.rmSync(process.env.ADMIN_API_CONFIG_PATH);
    delete process.env.AI_FREE_ONLY;
    process.env.GEMINI_API_KEY = "AIzaTestGeminiKey";
    process.env.GROQ_API_KEY = "gsk_TestGroqKey";
    process.env.OPENROUTER_API_KEY = "sk-or-TestOrKey";
    process.env.OPENAI_API_KEY = "sk-proj-TestPaidKey";
    process.env.ANTHROPIC_API_KEY = "sk-ant-TestPaidKey";
    process.env.DEEPSEEK_API_KEY = "sk-TestDeepseekKey";
    assert.deepEqual(
      resolveAiRoutes({}).map((r) => r.provider),
      ["gemini", "groq", "openrouter"],
    );
    process.env.AI_FREE_ONLY = "false";
    assert.deepEqual(
      resolveAiRoutes({}).map((r) => r.provider),
      ["gemini", "groq", "openrouter", "openai", "anthropic", "deepseek"],
    );
  } finally {
    if (kept) fs.writeFileSync(process.env.ADMIN_API_CONFIG_PATH, kept);
    if (prevFree === undefined) delete process.env.AI_FREE_ONLY;
    else process.env.AI_FREE_ONLY = prevFree;
    for (const [k, v] of Object.entries(savedKeys)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

await test("DB quota cooldown sync skips exhausted models and degrades gracefully on error or timeout", async () => {
  const routes = [route("gemini", "gemini-3.5-flash-lite"), route("groq", "openai/gpt-oss-120b")];
  const now = Date.now();
  const synced = await router.syncQuotaBlocksFromDb(routes, {
    now,
    force: true,
    windowMs: 3_600_000,
    loader: async () => [
      { provider: "gemini", model: "gemini-3.5-flash-lite", at: now - 5_000, message: "RPD hit" },
    ],
  });
  assert.equal(synced, true);
  assert.equal(router.blockFor(routes[0], "gemini-3.5-flash-lite", now)?.kind, "quota");
  assert.equal(router.blockFor(routes[1], "openai/gpt-oss-120b", now), undefined);

  const failed = await router.syncQuotaBlocksFromDb(routes, {
    now: now + 1000,
    force: true,
    loader: async () => {
      throw new Error("db unavailable");
    },
  });
  assert.equal(failed, false);

  const timedOut = await router.syncQuotaBlocksFromDb(routes, {
    now: now + 2000,
    force: true,
    timeoutMs: 30,
    loader: () => new Promise(() => {}),
  });
  assert.equal(timedOut, false);

  const groqRoute = route("groq", "openai/gpt-oss-120b");
  router.resetRouterState();
  await router.syncQuotaBlocksFromDb([groqRoute], {
    now,
    force: true,
    loader: async () => [
      {
        provider: "groq",
        model: "openai/gpt-oss-120b",
        kind: "auth",
        at: now - 60_000,
        message: "HTTP 401 Invalid API Key",
      },
    ],
  });
  assert.equal(router.blockFor(groqRoute, "openai/gpt-oss-20b", now)?.kind, "auth");
});

server.closeAllConnections?.();
server.close();
const { resetDbForTests } = await import("../src/server/db/client.server.ts");
await resetDbForTests().catch(() => {});
await sleep(1800); // let the usage log flush before its folder goes
fs.rmSync(scratch, { recursive: true, force: true });
console.log(`\nAll ${passed} AI router checks passed.\n`);
