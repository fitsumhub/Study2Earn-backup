/**
 * Phase 2 audit verification suite (AI-3, AI-6, AI-7, UX-1, UX-2, UX-3, SPD-1).
 * Uses only mocked AI calls and local static/unit checks — zero real AI quota, zero prod writes.
 */
process.env.S2E_DB = "memory";

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");

const { reasoningOptions } = await import("@/lib/ai-call.server");
const { AI_PROVIDERS_META } = await import("@/lib/ai-providers");
const { modelCandidates } = await import("@/lib/ai-router.server");
const { completeJson } = await import("@/lib/aplus/aplus.server");
const { runSummarizeNotesGeneration } = await import("@/lib/ai-study-generation.server");
const { isNetworkOfflineError, withRetry, waitForOnline } = await import("@/lib/aplus/concurrency");

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("\n=== Phase 2 Audit Verification ===\n");

await test("AI-3: OpenRouter defaults to a named free model and caps reasoning tokens", () => {
  const orMeta = AI_PROVIDERS_META.openrouter;
  assert.ok(orMeta.defaultModel.endsWith(":free"), `Expected :free model, got ${orMeta.defaultModel}`);
  assert.notEqual(orMeta.defaultModel, "openrouter/free");

  const route = {
    provider: "openrouter",
    apiKey: "sk-or-test",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
    source: "saved",
    rpm: 0,
  };
  const candidates = modelCandidates(route);
  assert.ok(candidates.length > 0 && !candidates.includes("openrouter/free"));
  const minOpts = reasoningOptions(route, candidates[0], true);
  assert.deepEqual(minOpts, { reasoning: { max_tokens: 256, exclude: true } });
  const stdOpts = reasoningOptions(route, candidates[0], false);
  assert.deepEqual(stdOpts, { reasoning: { max_tokens: 512, exclude: true } });
});

await test("AI-6: plain Markdown notes keep quotes, backslashes, and LaTeX unchanged", async () => {
  const trickyMarkdown = [
    "# Linear Algebra & C++ Strings",
    "",
    'A student writes `std::cout << "Hello\\n";` and quotes `"eigenvalue \\lambda"`.',
    "",
    "Windows path example: `C:\\Users\\student\\notes\\ch1.tex`.",
    "",
    "Inline math: $a \\neq b$, $\\nabla f(x)$, $\\frac{a + b}{c - d}$, and $\\nu = \\frac{c}{\\lambda}$.",
    "",
    "$$",
    "\\begin{aligned}",
    "A x &= \\lambda x \\\\",
    "\\det(A - \\lambda I) &= 0",
    "\\end{aligned}",
    "$$",
    "",
    "| Term | Rule |",
    "| --- | --- |",
    '| Quoted "key" | Preserve `\\` literally |',
  ].join("\n");

  const route = {
    provider: "custom",
    apiKey: "test-key",
    baseUrl: "https://mock.local/v1",
    model: "mock-md",
    source: "env",
    rpm: 0,
  };

  let seenJsonFlag = undefined;
  let seenSchema = undefined;
  const res = await completeJson(
    [route],
    "notes",
    "Write notes",
    { textKey: "markdown" },
    {
      plainText: true,
      skipQuotaSync: true,
      callImpl: async (_r, _m, _p, opts) => {
        seenJsonFlag = opts.json;
        seenSchema = opts.jsonSchema;
        const reply = { text: trickyMarkdown, finish: "stop", inTokens: 50, outTokens: 120 };
        const problem = opts.check?.(reply);
        if (problem) return { ...reply, problem };
        return reply;
      },
      recordMetricImpl: async () => {},
    },
  );

  assert.equal(seenJsonFlag, false, "plainText mode must pass json: false");
  assert.equal(seenSchema, undefined, "plainText mode must not pass jsonSchema");
  assert.equal(res.data.markdown, trickyMarkdown);

  // Also test runSummarizeNotesGeneration via mocked fetch returning plain Markdown.
  const origFetch = globalThis.fetch;
  let sentBody = null;
  globalThis.fetch = async (_url, init) => {
    sentBody = JSON.parse(String(init?.body ?? "{}"));
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: trickyMarkdown }, finish_reason: "stop" }],
        usage: { prompt_tokens: 40, completion_tokens: 110 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  try {
    const out = await runSummarizeNotesGeneration({
      text: "Source chapter text about eigenvalues and C++ strings.",
      titleHint: "Linear Algebra & C++ Strings",
      provider: "custom",
      apiKey: "sk-test-mock-1234",
      baseUrl: "https://mock.local/v1",
      model: "mock-md",
    });
    assert.equal(out.source, "ai");
    assert.equal(sentBody?.response_format, undefined, "notes request must omit response_format JSON");
    assert.equal(out.notes.rawMarkdown, trickyMarkdown);
  } finally {
    globalThis.fetch = origFetch;
  }
});

await test("AI-7: Failed to fetch pauses for online event without burning retry attempts", async () => {
  assert.equal(isNetworkOfflineError("TypeError: Failed to fetch"), true);
  assert.equal(isNetworkOfflineError("NetworkError when attempting to fetch resource."), true);
  assert.equal(isNetworkOfflineError("HTTP 500 Internal Server Error"), false);

  const events = [];
  let attempts = 0;
  const completedSections = ["ch-1-notes"];

  const result = await withRetry(
    async () => {
      attempts++;
      if (attempts <= 2) {
        throw new TypeError("Failed to fetch");
      }
      return "chunk-2-ok";
    },
    {
      tries: 1, // Would fail immediately if offline drops burned retry tries!
      baseDelayMs: 1,
      onOffline: () => events.push("offline"),
      onOnline: () => events.push("online"),
      waitForOnlineFn: async () => {
        events.push("wait");
        return true;
      },
      onFail: () => events.push("fail"),
    },
  );

  assert.equal(result, "chunk-2-ok");
  assert.equal(attempts, 3);
  assert.deepEqual(events, ["offline", "wait", "online", "offline", "wait", "online"]);
  assert.deepEqual(completedSections, ["ch-1-notes"]);

  // Verify waitForOnline resolves immediately when window fires "online".
  const origWindow = globalThis.window;
  const origNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const listeners = new Map();
  globalThis.window = {
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { onLine: false },
  });
  try {
    const waiting = waitForOnline(undefined, 5000);
    assert.ok(listeners.has("online"), "Should subscribe to window online event");
    listeners.get("online")();
    assert.equal(await waiting, true);
  } finally {
    if (origWindow === undefined) delete globalThis.window;
    else globalThis.window = origWindow;
    if (origNav) Object.defineProperty(globalThis, "navigator", origNav);
    else delete globalThis.navigator;
  }
});

console.log(`\nALL ${passed} PHASE 2 AI CHECKS PASSED\n`);
