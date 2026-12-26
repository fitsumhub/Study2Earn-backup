// Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-input-bounds.mjs
//
// Zod validates every element of an array even when it has `.max()`, so what a browser sends has
// to be size-checked before a schema walks it.
import assert from "node:assert/strict";

let failures = 0;
let passes = 0;
async function check(name, fn) {
  try {
    await fn();
    passes++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failures++;
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}

console.log("[1] Chat requests are limited by their real size, not by a header");
const { handleChatStreamRequest } = await import("@/lib/ai-chat-stream.server");
const chat = (body) =>
  handleChatStreamRequest(
    // A Request built from a string carries no content-length, like the one the route forwards.
    new Request("http://localhost/api/ai-chat", { method: "POST", body: JSON.stringify(body) }),
  );

await check("a 500 KB body is refused with 413", async () => {
  const res = await chat({ messages: [], padding: "x".repeat(500_000) });
  assert.equal(res.status, 413);
});
await check("a list of 100,000 junk messages is refused with 413", async () => {
  const res = await chat({ messages: new Array(100_000).fill(1) });
  assert.equal(res.status, 413);
});
await check("an ordinary invalid request is still a 400", async () => {
  const res = await chat({ messages: [] });
  assert.equal(res.status, 400);
});

console.log("[2] The size check used in front of every server function");
const bounds = await import("@/lib/input-bounds").catch(() => null);
await check("the module exists", () => assert.ok(bounds, "src/lib/input-bounds.ts is missing"));

if (bounds) {
  const { isOversizedInput, MAX_ITEMS_PER_LIST, MAX_ITEMS_TOTAL } = bounds;
  await check("a list at the limit passes, one more is refused", () => {
    assert.equal(isOversizedInput({ ids: new Array(MAX_ITEMS_PER_LIST).fill("a") }), false);
    assert.equal(isOversizedInput({ ids: new Array(MAX_ITEMS_PER_LIST + 1).fill("a") }), true);
  });
  await check("many medium lists that add up past the total are refused", () => {
    const each = Math.floor(MAX_ITEMS_PER_LIST / 2);
    const lists = Array.from({ length: Math.ceil(MAX_ITEMS_TOTAL / each) + 1 }, () =>
      new Array(each).fill(0),
    );
    assert.equal(isOversizedInput({ lists }), true);
  });
  await check("an object with too many keys is refused", () => {
    const wide = Object.fromEntries(
      Array.from({ length: MAX_ITEMS_PER_LIST + 1 }, (_, i) => [`k${i}`, i]),
    );
    assert.equal(isOversizedInput(wide), true);
  });
  await check("a Map, a Set and FormData are counted too", () => {
    const big = Array.from({ length: MAX_ITEMS_PER_LIST + 1 }, (_, i) => i);
    assert.equal(isOversizedInput(new Set(big)), true);
    assert.equal(isOversizedInput(new Map(big.map((i) => [i, i]))), true);
    const form = new FormData();
    for (const i of big) form.append("f", String(i));
    assert.equal(isOversizedInput(form), true);
  });
  await check("a self-referencing object ends and is refused", () => {
    const loop = { a: null };
    loop.a = loop;
    assert.equal(isOversizedInput(loop), true);
  });
  await check("an ordinary study set, long text and file bytes pass", () => {
    const studySet = {
      title: "Physics",
      text: "x".repeat(2_000_000),
      cards: Array.from({ length: 400 }, (_, i) => ({ id: `c${i}`, q: "q", a: "a", tags: ["t"] })),
      file: new Uint8Array(3_000_000),
      empty: null,
    };
    assert.equal(isOversizedInput(studySet), false);
    assert.equal(isOversizedInput(undefined), false);
    assert.equal(isOversizedInput("text"), false);
  });
}

console.log("[3] The check is wired in front of server functions");
const { startInstance } = await import("@/start");
const options = await startInstance.getOptions();
await check("a global function middleware refuses oversized data before validation", async () => {
  const guard = (options.functionMiddleware ?? []).find(
    (m) => typeof m?.options?.server === "function",
  );
  assert.ok(guard, "no global server function middleware is registered");
  let reached = false;
  const next = async () => {
    reached = true;
    return {};
  };
  await assert.rejects(
    async () => guard.options.server({ data: { ids: new Array(100_000).fill("a") }, next }),
    /too large/i,
  );
  assert.equal(reached, false);
  await guard.options.server({ data: { ids: ["a"] }, next });
  assert.equal(reached, true);
});

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
