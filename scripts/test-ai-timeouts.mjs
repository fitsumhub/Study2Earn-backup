/**
 * AI-2 regression: a request must stop at its deadline, even when the server keeps the
 * connection open and streams nothing. Uses the installed OpenAI SDK against a local stall server.
 */
import http from "node:http";
import { strict as assert } from "node:assert";
import OpenAI from "openai";
import { classifyAiFailure } from "../src/lib/ai-router.server.ts";

const server = http.createServer((_req, res) => {
  // Start the reply, then stall: the SDK's own timeout only covers the wait for the first byte.
  res.writeHead(200, { "content-type": "application/json" });
  res.write("{");
  setTimeout(() => res.end("}"), 8000);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();

let passed = 0;
const check = (name, fn) => fn().then(() => {
  passed += 1;
  console.log(`  ok  ${name}`);
});

console.log("AI request timeouts");

await check("an OpenAI-compatible request aborts at its signal deadline", async () => {
  const client = new OpenAI({ apiKey: "test", baseURL: `http://127.0.0.1:${port}/v1`, maxRetries: 0 });
  const started = Date.now();
  await assert.rejects(
    client.chat.completions.create(
      { model: "x", messages: [{ role: "user", content: "hi" }] },
      { signal: AbortSignal.timeout(400) },
    ),
  );
  const took = Date.now() - started;
  assert.ok(took < 3000, `request ran for ${took} ms; the 400 ms deadline was not enforced`);
});

await check("both production AI calls in ai-call.server.ts carry the request deadline", async () => {
  const source = (await import("node:fs")).readFileSync(
    new URL("../src/lib/ai-call.server.ts", import.meta.url),
    "utf8",
  );
  // Accept either form: a fixed deadline per call, or one budget shared across retries.
  const deadlines =
    source.match(/\{ signal: (?:AbortSignal\.timeout\(effectiveTimeoutMs\)|nextSignal\(\)) \}/g) ?? [];
  assert.equal(deadlines.length, 2, `expected 2 request deadlines, found ${deadlines.length}`);
});

await check("a deadline abort is classified as a timeout, not a generic failure", async () => {
  const signal = AbortSignal.timeout(5);
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(signal.aborted);
  const failure = classifyAiFailure({ message: String(signal.reason?.message ?? "") });
  assert.equal(failure.kind, "network");
  assert.match(failure.message, /timeout/i);
});

server.close();
console.log(`\n${passed} timeout checks passed`);
