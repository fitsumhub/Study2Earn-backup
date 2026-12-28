/**
 * Shared request pacing (src/lib/ai-pacing.server.ts): every request takes its provider's next free
 * slot in Postgres, spaced 60 s / rpm apart, and is refused without a send when that slot is too far
 * off. Uses in-memory PGlite (S2E_DB="memory"), so it is safe to run next to the dev server.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import assert from "node:assert/strict";

const { getDb, q1, run } = await import("@/server/db/client.server");
const pacing = await import("@/lib/ai-pacing.server");
const { AiCallError, callModel, streamModel } = await import("@/lib/ai-call.server");
const { completeJson } = await import("@/lib/aplus/aplus.server");
const { retryAfterMs, unavailableReason } = await import("@/lib/aplus/concurrency");

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("\n=== Shared request pacing ===");

await getDb();

await check("migration 034 creates the pacing table, empty at first", async () => {
  const ver = await q1(`select max(version)::int as v from schema_migrations`);
  assert.ok(ver.v >= 34, `expected migration 34 applied, got ${ver.v}`);
  const row = await q1(`select count(*)::int as n from ai_provider_pacing`);
  assert.equal(row.n, 0);
});

await check("interval is 60 s / rpm, rounded up", () => {
  assert.equal(pacing.requestIntervalMs(15), 4000);
  assert.equal(pacing.requestIntervalMs(20), 3000);
  assert.equal(pacing.requestIntervalMs(30), 2000);
  assert.equal(pacing.requestIntervalMs(7), 8572);
});

await check("pure rule: an idle slot starts now, a busy one waits, and a wait over the cap is refused", () => {
  assert.deepEqual(pacing.slotFor(0, 1_000_000, 5000), { startMs: 1_000_000, waitMs: 0, ok: true });
  assert.deepEqual(pacing.slotFor(1_003_000, 1_000_000, 5000), {
    startMs: 1_003_000,
    waitMs: 3000,
    ok: true,
  });
  assert.equal(pacing.slotFor(1_009_000, 1_000_000, 5000).ok, false);
});

await check("a burst of 200 at one instant never puts more than rpm in any 60 s window", () => {
  const interval = pacing.requestIntervalMs(15);
  let next = 0;
  const starts = [];
  for (let i = 0; i < 200; i++) {
    const slot = pacing.slotFor(next, 0, Infinity);
    starts.push(slot.startMs);
    next = slot.startMs + interval;
  }
  for (const t of starts) {
    const inWindow = starts.filter((s) => s >= t && s < t + 60_000).length;
    assert.ok(inWindow <= 15, `window from ${t} holds ${inWindow} starts`);
  }
});

await check("database slot follows the same rule, and a refusal leaves the schedule alone", async () => {
  const route = { provider: "pace-a", rpm: 60 }; // one slot a second
  const first = await pacing.reserveProviderSlot(route, { maxWaitMs: 1500 });
  assert.deepEqual(first, { ok: true, waitMs: 0 });

  // Takes the next slot, one second off, and sleeps until it.
  const second = pacing.reserveProviderSlot(route, { maxWaitMs: 1500 });
  await new Promise((r) => setTimeout(r, 20)); // let that statement reach the database first

  // Now the schedule is two seconds out: over the 1.5 s cap, so refused without sleeping.
  const began = Date.now();
  const third = await pacing.reserveProviderSlot(route, { maxWaitMs: 1500 });
  assert.equal(third.ok, false);
  assert.ok(third.waitMs > 1500, `refused wait was ${third.waitMs} ms`);
  assert.ok(Date.now() - began < 500, "a refusal must not sleep");

  const secondDone = await second;
  assert.equal(secondDone.ok, true);
  assert.ok(
    secondDone.waitMs >= 900 && secondDone.waitMs <= 1100,
    `second waited ${secondDone.waitMs} ms`,
  );

  // The refusal did not book a slot, so a request now waits only for the one already booked.
  const fourth = await pacing.reserveProviderSlot(route, { maxWaitMs: 1500 });
  assert.equal(fourth.ok, true, "a refused request must not have moved the schedule");
  assert.ok(fourth.waitMs <= 1100, `fourth waited ${fourth.waitMs} ms`);
});

await check("30 requests at once come out spaced by the interval, never closer", async () => {
  const route = { provider: "pace-b", rpm: 1200 }; // 50 ms apart
  const times = await Promise.all(
    Array.from({ length: 30 }, () =>
      pacing.reserveProviderSlot(route, { maxWaitMs: 10_000 }).then((r) => {
        assert.equal(r.ok, true);
        return Date.now();
      }),
    ),
  );
  times.sort((a, b) => a - b);
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1];
    assert.ok(gap >= 30, `gap ${i} was ${gap} ms, expected about 50`);
  }
});

await check("a provider with no rpm limit never touches the table", async () => {
  const r = await pacing.reserveProviderSlot({ provider: "custom", rpm: 0 }, { maxWaitMs: 0 });
  assert.deepEqual(r, { ok: true, waitMs: 0 });
  const row = await q1(`select count(*)::int as n from ai_provider_pacing where provider = 'custom'`);
  assert.equal(row.n, 0);
});

// Sends through the real callModel/streamModel: fetch is stubbed so any request that gets past the
// pacer is counted, and no network call is made.
const gemini = {
  provider: "gemini",
  apiKey: "test-key-0000000000",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
  model: "gemini-3.5-flash-lite",
  source: "env",
  rpm: 15,
};
let sends = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async () => {
  sends++;
  throw new Error("test: no request may leave this process");
};
const setGeminiNextFree = (ms) =>
  run(
    `insert into ai_provider_pacing (provider, next_free_ms) values ('gemini', $1)
     on conflict (provider) do update set next_free_ms = excluded.next_free_ms`,
    [ms],
  );

try {
  await check("callModel refuses a saturated provider as busy and sends nothing", async () => {
    await setGeminiNextFree(Date.now() + 60_000);
    sends = 0;
    await assert.rejects(
      () => callModel(gemini, gemini.model, "hello", { timeoutMs: 1000, task: "pacing-test" }),
      (err) =>
        err instanceof AiCallError &&
        err.failure.kind === "busy" &&
        /request limit/.test(err.failure.message),
    );
    assert.equal(sends, 0);
  });

  await check("streamModel refuses the same way, before any request is made", async () => {
    await setGeminiNextFree(Date.now() + 60_000);
    sends = 0;
    const gen = streamModel(gemini, gemini.model, {
      messages: [{ role: "user", content: "hi" }],
      firstTokenMs: 1000,
      task: "pacing-test",
    });
    await assert.rejects(
      async () => {
        for await (const _chunk of gen) {
          // consume
        }
      },
      (err) => err instanceof AiCallError && err.failure.kind === "busy",
    );
    assert.equal(sends, 0);
  });

  await check("completeJson reports a refused slot as AI_BUSY with the wait, which the engine retries", async () => {
    await setGeminiNextFree(Date.now() + 60_000);
    sends = 0;
    let message = "";
    try {
      await completeJson([gemini], "pacing-test", "hello", {}, {});
    } catch (err) {
      message = String(err?.message ?? err);
    }
    assert.match(message, /^AI_BUSY: a provider is at its request limit/, message);
    assert.equal(retryAfterMs(message), 60_000);
    assert.equal(unavailableReason(message), null, "AI_UNAVAILABLE would stop the engine's retries");
    assert.equal(sends, 0);
  });

  await check("an idle provider lets the request through to the network", async () => {
    await setGeminiNextFree(0);
    sends = 0;
    await assert.rejects(() =>
      callModel(gemini, gemini.model, "hello", { timeoutMs: 1000, task: "pacing-test" }),
    );
    assert.equal(sends, 1);
  });

  await check("with the database unreachable, the request goes ahead unpaced", async () => {
    await run(`alter table ai_provider_pacing rename to ai_provider_pacing_away`);
    try {
      const r = await pacing.reserveProviderSlot({ provider: "pace-c", rpm: 1 }, { maxWaitMs: 1 });
      assert.deepEqual(r, { ok: true, waitMs: 0 });
    } finally {
      await run(`alter table ai_provider_pacing_away rename to ai_provider_pacing`);
    }
  });
} finally {
  globalThis.fetch = realFetch;
}

console.log(`\n${passed} checks passed`);
process.exit(0);
