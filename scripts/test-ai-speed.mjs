/**
 * Tests for the faster generation pipeline: model order and cooldowns, topic-aware parts, strict
 * schemas, truncation splitting, two-attempt limit, and the shared/private result cache.
 * No network and no real keys: providers are stand-ins and the database is the in-memory one.
 */
import assert from "node:assert/strict";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const router = await import("@/lib/ai-router.server");

let passed = 0;
let failed = 0;
async function test(name, fn) {
  router.resetRouterState();
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}\n    ${err instanceof Error ? err.stack : err}`);
  }
}

const route = (provider, model, extra = {}) => ({
  provider,
  apiKey: `test-key-${provider}-0001`,
  baseUrl: "https://provider.test/v1",
  model,
  source: "env",
  rpm: 0,
  ...extra,
});
const gemini = () => route("gemini", "gemini-3.5-flash-lite");
const groq = () => route("groq", "openai/gpt-oss-120b");
const open = (routes, now) =>
  router.openAttempts(routes, now).map((a) => `${a.route.provider}/${a.model}`);

console.log("\n[1] Model order and provider cooldowns");

await test("notes and exam questions start on flash-lite, never on 3.8-flash", () => {
  for (const task of ["notes", "smart_notes", "exam", "exam_mcq", "quiz", "cards+exam"]) {
    const list = router.modelCandidates(gemini(), task);
    assert.equal(list[0], "gemini-3.5-flash-lite", `${task}: ${list.join(", ")}`);
    assert.ok(!list.includes("gemini-3.8-flash"), `${task} still offers 3.8-flash`);
  }
});

await test("a 429 skips every model of that provider until its cooldown ends", () => {
  const now = 1_000_000;
  const [a, b] = [gemini(), groq()];
  router.recordFailure(
    a,
    "gemini-3.5-flash-lite",
    { kind: "rate-limit", status: 429, message: "HTTP 429", retryAfterMs: 20_000 },
    now,
  );
  assert.deepEqual(
    open([a, b], now + 1000).filter((x) => x.startsWith("gemini/")),
    [],
  );
  assert.ok(open([a, b], now + 1000).some((x) => x.startsWith("groq/")));
  assert.ok(open([a, b], now + 21_000).includes("gemini/gemini-3.5-flash-lite"));
});

await test("a used-up daily quota rests the provider briefly and that model for an hour", () => {
  const now = 1_000_000;
  const a = gemini();
  router.recordFailure(
    a,
    "gemini-3.5-flash-lite",
    { kind: "quota", status: 429, message: "HTTP 429 per day" },
    now,
  );
  assert.deepEqual(open([a], now + 1000), []);
  const later = open([a], now + 90_000);
  assert.ok(!later.includes("gemini/gemini-3.5-flash-lite"), "the spent model must stay blocked");
  assert.ok(later.length > 0, "another Gemini model has its own daily quota");
});

await test("a 401 keeps the whole provider out", () => {
  const a = gemini();
  router.recordFailure(a, "gemini-3.5-flash-lite", { kind: "auth", status: 401, message: "no" }, 0);
  assert.deepEqual(open([a], 60_000), []);
});

console.log("\n[2] Topic-aware parts of about 4-5 pages");

const { analyzeDocument, splitChunk, unitsInChunks } = await import("@/lib/aplus/analyze");

/** ~1,200 characters of prose, different on every page. */
const prose = (n) =>
  Array.from(
    { length: 14 },
    (_, i) => `Sentence ${i} of page ${n} describes how the measured process changes with time.`,
  ).join("\n");
const marked = (pages, kind = "Page") =>
  pages.map((body, i) => `--- [${kind} ${i + 1} of ${pages.length}] ---\n${body}`).join("\n\n");
const TOPIC_PAGES = {
  3: "1.2. Origin of life",
  5: "1.3. Scientific methods",
  10: "2.2. Lipids",
  12: "2.3. Proteins",
  15: "2.4. Nucleic acids",
  17: "2.5. Vitamins",
  22: "3.2. Cell organelles",
  26: "3.3. Transport",
};
const CHAPTER_PAGES = {
  1: "Chapter One\n1. Introduction",
  7: "Chapter Two\n2. Biological Molecules",
  20: "Chapter Three\n3. The cellular basis of life",
};
const book = () =>
  marked(
    Array.from({ length: 30 }, (_, i) => {
      const head = CHAPTER_PAGES[i + 1] ?? TOPIC_PAGES[i + 1];
      return head ? `${head}\n${prose(i + 1)}` : prose(i + 1);
    }),
  );
const pagesOf = (chunk) => [...unitsInChunks([chunk])].sort((a, b) => a - b);

await test("a 30-page book becomes 6-8 parts that cover every page and stay inside a chapter", () => {
  const a = analyzeDocument(book(), { plan: 2 });
  assert.equal(unitsInChunks(a.chunks).size, 30);
  assert.ok(a.chunks.length >= 6 && a.chunks.length <= 8, `${a.chunks.length} parts`);
  for (const c of a.chunks) {
    const pages = pagesOf(c);
    assert.ok(pages.length <= 6, `${c.range} is too long`);
    for (const start of [7, 20])
      assert.ok(!(pages[0] < start && pages.at(-1) >= start), `${c.range} crosses a chapter`);
  }
  assert.deepEqual(
    a.chapters.map((c) => c.title.split(/[:—]/)[0].trim()),
    ["Chapter One", "Chapter Two", "Chapter Three"],
  );
});

await test("every part starts where a topic starts", () => {
  const a = analyzeDocument(book(), { plan: 2 });
  const topicStarts = [...Object.keys(CHAPTER_PAGES), ...Object.keys(TOPIC_PAGES)].map(Number);
  for (const c of a.chunks)
    assert.ok(topicStarts.includes(pagesOf(c)[0]), `${c.range} starts in the middle of a topic`);
});

await test("a heading in the middle of a page can start the next part", () => {
  const pages = Array.from({ length: 10 }, (_, i) => prose(i + 1));
  pages[4] = `${prose(5).slice(0, 500)}\n2.1 Membrane transport\n${prose(5).slice(500)}`;
  const a = analyzeDocument(marked(pages), { plan: 2 });
  assert.equal(a.chunks.length, 2);
  assert.ok(
    a.chunks[1].text.startsWith("[Page 5]\n2.1 Membrane transport"),
    a.chunks[1].text.slice(0, 80),
  );
  assert.ok(!a.chunks[0].text.includes("2.1 Membrane transport"));
});

await test("short slides are grouped by how much they say, not by their number", () => {
  const slides = Array.from(
    { length: 40 },
    (_, i) => `Slide title ${i + 1}\nTwo short bullet points about item ${i + 1} only.`,
  );
  const a = analyzeDocument(marked(slides, "Slide"), { plan: 2 });
  assert.ok(a.chunks.length <= 2, `${a.chunks.length} parts for 40 short slides`);
  assert.equal(unitsInChunks(a.chunks).size, 40);
});

await test("saved sets keep their part keys: the default plan is unchanged", () => {
  const page = (n, total, head) =>
    `--- [Page ${n} of ${total}] ---\n${head ? head + "\n" : ""}` +
    Array.from(
      { length: 12 },
      (_, i) =>
        `Line ${i} of page ${n} explains the measured quantity and how it changes with time.`,
    ).join("\n");
  const text = Array.from({ length: 14 }, (_, i) =>
    page(i + 1, 14, i === 0 ? "Cell biology basics" : ""),
  ).join("\n\n");
  assert.deepEqual(
    analyzeDocument(text).chunks.map((c) => [c.key, c.range]),
    [
      ["1r7iyyx8ho", "Page 1"],
      ["lqgrinrmxp", "Pages 2–6"],
      ["bjvmgfvvnq", "Page 7"],
      ["5qsaq65sic", "Pages 8–12"],
      ["wsd7h8vs22", "Pages 13–14"],
    ],
  );
});

await test("a truncated part splits into two halves that together hold all of it", () => {
  const [part] = analyzeDocument(marked([1, 2, 3, 4].map(prose)), { plan: 2 }).chunks;
  const [a, b] = splitChunk(part);
  assert.deepEqual(
    [pagesOf(a), pagesOf(b)],
    [
      [1, 2],
      [3, 4],
    ],
  );
  assert.equal(`${a.text}\n\n${b.text}`, part.text);
  assert.equal(new Set([part.key, a.key, b.key]).size, 3);
  assert.equal(a.chapterTitle, part.chapterTitle);
});

await test("a single long page splits between lines and both halves keep its page number", () => {
  const [part] = analyzeDocument(marked([prose(1)]), { plan: 2 }).chunks;
  const [a, b] = splitChunk(part);
  assert.deepEqual([pagesOf(a), pagesOf(b)], [[1], [1]]);
  assert.equal(`${a.text}\n${b.text.replace(/^\[Page 1\]\n/, "")}`, part.text);
  assert.ok(a.text.endsWith("time."), "cut between sentences");
  assert.equal(splitChunk({ ...part, text: "[Page 1]\nToo short to split." }), null);
});

console.log("\n[3] 15s timeouts, max 2 attempts, strict JSON schemas & minimal thinking");

const { CALL_TIMEOUT_MS, createLimit, adaptivePool, sleep, withRetry } =
  await import("@/lib/aplus/concurrency");
const {
  completeJson,
  parseModelJson,
  NOTES_JSON_SCHEMA,
  PER_MODEL_TIMEOUT_MS,
  STUDY_ITEMS_JSON_SCHEMA,
} = await import("@/lib/aplus/aplus.server");
const { buildChunkCacheKey, clearMemoryChunkCache, readChunkCache, writeChunkCache } =
  await import("@/lib/aplus/cache.server");
const { hashText } = await import("@/lib/aplus/analyze");

await test("pipeline timeout is 15s and retry default is 2 attempts", async () => {
  assert.equal(CALL_TIMEOUT_MS, 15_000);
  assert.equal(PER_MODEL_TIMEOUT_MS, 15_000);
  let calls = 0;
  await assert.rejects(
    () =>
      withRetry(
        () => {
          calls++;
          return Promise.reject(new Error("boom"));
        },
        { baseDelayMs: 1 },
      ),
    /boom/,
  );
  assert.equal(calls, 2, "withRetry must default to maximum 2 attempts");
});

await test("completeJson enforces 15s per-attempt timeout, strict schema, minimal thinking and max 2 single-provider tries", async () => {
  const seen = [];
  const res = await completeJson(
    [gemini()],
    "notes",
    "Write notes",
    { textKey: "markdown", schema: NOTES_JSON_SCHEMA },
    {
      skipQuotaSync: true,
      recordMetricImpl: async () => {},
      callImpl: async (_route, model, _prompt, callOpts) => {
        seen.push({ model, callOpts });
        if (seen.length === 1) {
          throw new (await import("@/lib/ai-call.server")).AiCallError({
            kind: "busy",
            status: 503,
            message: "HTTP 503 busy",
          });
        }
        const reply = {
          text: JSON.stringify({ markdown: "## Notes\n" + "Detailed explanation ".repeat(20) }),
          inTokens: 100,
          outTokens: 150,
        };
        callOpts.check?.(reply);
        return reply;
      },
    },
  );
  assert.equal(seen.length, 2);
  assert.equal(seen[0].model, "gemini-3.5-flash-lite");
  assert.ok(seen[0].callOpts.timeoutMs <= 15_000);
  assert.equal(seen[0].callOpts.minimalThinking, true);
  assert.deepEqual(seen[0].callOpts.jsonSchema, NOTES_JSON_SCHEMA);
  assert.ok(res.data.markdown.includes("## Notes"));
  assert.ok(STUDY_ITEMS_JSON_SCHEMA.strict);

  const mdWithCodeBlock =
    "## UNIT 1: Study Skills\n\n```mermaid\nflowchart TD\n  A-->B\n```\n\n" +
    "Detailed study notes body text. ".repeat(12);
  const parsedWithFence = parseModelJson(JSON.stringify({ markdown: mdWithCodeBlock }), {
    textKey: "markdown",
  });
  assert.ok(
    parsedWithFence && parsedWithFence.markdown && parsedWithFence.markdown.includes("## UNIT 1"),
    "inner markdown code fences inside JSON string must not break parseModelJson",
  );
});

console.log("\n[4] Concurrency limit 4 with 429 backoff");

await test("adaptive pool caps at concurrency 4 and halves cleanly on 429", async () => {
  const limit = createLimit(4, 1, 4);
  assert.equal(limit.value, 4);
  let active = 0;
  let peak = 0;
  await adaptivePool(
    Array.from({ length: 8 }, (_, i) => i),
    limit,
    async (i) => {
      active++;
      peak = Math.max(peak, active);
      if (i === 1) limit.throttled();
      await sleep(5);
      active--;
    },
  );
  assert.ok(peak <= 4, `peak concurrency ${peak} exceeded limit 4`);
  assert.equal(limit.value, 2, "429 must reduce concurrency from 4 to 2");
});

console.log("\n[5] Private per-user chunk cache (contentHash + promptVersion + model)");

await test("cache hits on matching user+hash+version+model, misses on changes, never shares across users", async () => {
  clearMemoryChunkCache();
  const contentHash = hashText("Lesson 1 content about enzymes");
  const k1 = buildChunkCacheKey({
    userId: "user-alice",
    task: "notes",
    contentHash,
    promptVersion: 2,
    model: "gemini-3.5-flash-lite",
  });
  const k2 = buildChunkCacheKey({
    userId: "user-alice",
    task: "notes",
    contentHash,
    promptVersion: 3,
    model: "gemini-3.5-flash-lite",
  });
  const k3 = buildChunkCacheKey({
    userId: "user-alice",
    task: "notes",
    contentHash,
    promptVersion: 2,
    model: "openai/gpt-oss-120b",
  });
  assert.notEqual(k1, k2, "prompt version change must change cache key");
  assert.notEqual(k1, k3, "model change must change cache key");

  await writeChunkCache({
    userId: "user-alice",
    task: "notes",
    contentHash,
    promptVersion: 2,
    model: "gemini-3.5-flash-lite",
    provider: "gemini",
    payload: { markdown: "## Alice's private notes" },
  });

  const aliceHit = await readChunkCache({
    userId: "user-alice",
    task: "notes",
    contentHash,
    promptVersion: 2,
    model: "gemini-3.5-flash-lite",
  });
  assert.equal(aliceHit?.payload?.markdown, "## Alice's private notes");

  const bobMiss = await readChunkCache({
    userId: "user-bob",
    task: "notes",
    contentHash,
    promptVersion: 2,
    model: "gemini-3.5-flash-lite",
  });
  assert.equal(bobMiss, null, "private uploads must NEVER be shared with another user");

  const versionMiss = await readChunkCache({
    userId: "user-alice",
    task: "notes",
    contentHash,
    promptVersion: 3,
    model: "gemini-3.5-flash-lite",
  });
  assert.equal(versionMiss, null, "bumping promptVersion must invalidate cache");

  const modelMiss = await readChunkCache({
    userId: "user-alice",
    task: "notes",
    contentHash,
    promptVersion: 2,
    model: "openai/gpt-oss-120b",
  });
  assert.equal(modelMiss, null, "changing model must invalidate cache");
});

console.log("\n[6] Async verification & zero XP for unverified answers");

await test("unverified quiz attempts award 0 activity/XP while verified-only attempts record cleanly", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  globalThis.window = { dispatchEvent: () => {}, Event: class {} };
  globalThis.Event = globalThis.window.Event;

  const { createStudySet, recordQuizAttempt } = await import("@/lib/study-set-store");
  const { getStreak } = await import("@/lib/study-coach-store");
  const set = createStudySet({
    title: "Enzymes",
    subject: "Biology",
    courseCode: "BIO 101",
    description: "Test",
    sources: [],
    flashcards: [],
    quizzes: [],
    writtenTests: [],
    fillBlanks: [],
    notes: {
      summary: "",
      learningObjectives: [],
      keyConcepts: [],
      definitions: [],
      formulasAndRules: [],
      studyTips: [],
    },
    podcast: { title: "Enzymes", hosts: ["A", "B"], durationEstimate: "1m", dialogue: [] },
  });

  const beforeStreak = getStreak().today;
  recordQuizAttempt(set.id, { scorePct: 90, weakTopics: [], verifiedOnly: false });
  assert.equal(getStreak().today, beforeStreak, "unverified attempt must not award activity XP");

  recordQuizAttempt(set.id, { scorePct: 90, weakTopics: [], verifiedOnly: true });
  assert.ok(getStreak().today > beforeStreak, "verified-only attempt updates progress cleanly");
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
