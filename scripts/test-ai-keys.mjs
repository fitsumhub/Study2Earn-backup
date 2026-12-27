/**
 * AI keys kept in the database: encryption, who may change them, falling back to the environment
 * key, and keeping the old key when a new one fails its test. Runs the real server functions on an
 * in-memory database against a fake provider started here: no real key or quota is used.
 */
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import http from "node:http";

import { makeHarness } from "./lib/test-kit.mjs";

const SECRET = "test-secret-0123456789-abcdefghijklmnop";
const ENV_KEY = "env-gemini-key-EEEE";
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.AI_SETTINGS_STORE = "db";
process.env.AI_KEYS_SECRET = SECRET;
for (const name of Object.keys(process.env))
  if (
    /^(GEMINI|GROQ|OPENROUTER|OPENAI|ANTHROPIC|DEEPSEEK|CUSTOM_AI)_|^AI_PROVIDER_ORDER$/.test(name)
  )
    delete process.env[name];
process.env.GEMINI_API_KEY = ENV_KEY;

const root = process.cwd();
register(pathToFileURL(join(root, "scripts/lib/stub-start-loader.mjs")).href);
const load = (p) => import(pathToFileURL(join(root, p)).href);

/* ── Capture everything logged, to prove no key ever reaches a log ── */
const logged = [];
for (const level of ["log", "info", "warn", "error", "debug"]) {
  const real = console[level].bind(console);
  console[level] = (...args) => {
    logged.push(args.map((a) => (a instanceof Error ? a.stack : String(a))).join(" "));
    real(...args);
  };
}

/* ── A fake provider: keys starting "good-" work ── */
const seenKeys = [];
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (d) => (raw += d));
  req.on("end", () => {
    const key = String(req.headers.authorization ?? "").replace(/^Bearer /, "");
    seenKeys.push(key);
    const send = (status, body) => {
      // No keep-alive: an idle socket closed by this server would fail a later, unrelated request.
      res.writeHead(status, { "content-type": "application/json", connection: "close" });
      res.end(JSON.stringify(body));
    };
    if (!key.startsWith("good-"))
      return send(401, { error: { message: `Incorrect API key provided: ${key}` } });
    if (req.method === "GET")
      return send(200, { data: [{ id: "gemini-3.5-flash-lite" }, { id: "other-model" }] });
    const { model } = JSON.parse(raw || "{}");
    if (model === "gone-model") return send(404, { error: { message: "model not found" } });
    send(200, {
      id: "x",
      object: "chat.completion",
      choices: [{ index: 0, message: { role: "assistant", content: "OK" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const FAKE = `http://127.0.0.1:${server.address().port}/v1`;

const t0 = Date.now();
const h = makeHarness();

const crypt = await load("src/lib/ai-key-crypto.server.ts");
const store = await load("src/lib/ai-settings-store.server.ts");
const fns = await load("src/lib/api/admin-api-config.functions.ts");
const { resolveAiRoutes } = await load("src/lib/ai-call-params.server.ts");
const { q, run } = await load("src/server/db/client.server.ts");
const users = await load("src/server/services/users.server.ts");
const { createSession } = await load("src/server/auth/session.server.ts");
const { resetRateLimits } = await load("src/server/security/ratelimit.server.ts");

async function account(role) {
  const { user } = await users.register(
    {
      user: null,
      ipHash: "keys",
      userAgent: null,
      token: null,
      secure: false,
      origin: "http://x",
      ip: "1",
    },
    { name: `Keys ${role}`, email: `keys-${role}@example.test`, password: "keys-pass-12345" },
  );
  await run(`update users set role = $1 where id = $2`, [role, user.id]);
  return (await createSession(user.id)).token;
}
const tokens = {
  superadmin: await account("superadmin"),
  admin: await account("admin"),
  editor: await account("editor"),
  content_manager: await account("content_manager"),
  student: await account("student"),
};

/** Call a server function as someone; returns its value or throws what it threw. */
function as(who, fn, data) {
  globalThis.__testRequest = new Request(
    "http://localhost/_serverFn/x",
    who ? { headers: { cookie: `s2e_session=${tokens[who]}` } } : {},
  );
  return fn({ data });
}
const failure = async (promise) => {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error("expected a rejection");
};
const rows = () => q(`select * from ai_provider_settings order by provider`);
const rowFor = async (id) => (await rows()).find((r) => r.provider === id);
const geminiRoute = async () => {
  await store.loadAiSettings();
  return resolveAiRoutes({}).find((r) => r.provider === "gemini");
};
const check = async (name, fn) => {
  resetRateLimits();
  await h.check(name, fn);
};

const KEY_A = "good-first-key-AAAA";
const KEY_B = "good-second-key-BBBB";
const BAD = "bad-rejected-key-ZZZZ";

/* ── Encryption ── */
await check("a key survives encryption and is unreadable in the stored text", () => {
  const sealed = crypt.encryptKey(KEY_A, "gemini|https://a.example", SECRET);
  h.assert(!sealed.includes(KEY_A), "plain key in the sealed text");
  h.eq(crypt.decryptKey(sealed, "gemini|https://a.example", SECRET), KEY_A);
  h.assert(
    sealed !== crypt.encryptKey(KEY_A, "gemini|https://a.example", SECRET),
    "same text twice",
  );
});
await check("a wrong secret, a changed byte or another address cannot open a key", () => {
  const sealed = crypt.encryptKey(KEY_A, "gemini|https://a.example", SECRET);
  const bytes = Buffer.from(sealed.split(".")[3], "base64");
  bytes[0] ^= 1;
  const tampered = [...sealed.split(".").slice(0, 3), bytes.toString("base64")].join(".");
  for (const [text, context, secret] of [
    [sealed, "gemini|https://a.example", `${SECRET}x`],
    [tampered, "gemini|https://a.example", SECRET],
    [sealed, "gemini|https://evil.example", SECRET],
    [sealed, "groq|https://a.example", SECRET],
  ])
    h.eq(crypt.decryptKey(text, context, secret), null);
});

/* ── Env fallback, part 1 ── */
await check("with nothing saved the environment key is used", async () => {
  const route = await geminiRoute();
  h.eq(route.apiKey, ENV_KEY);
  h.eq(route.source, "env");
});

/* ── Permissions ── */
await check("non-admin roles cannot save a key, while admin & superadmin can", async () => {
  const input = { id: "gemini", apiKey: KEY_A, baseUrl: FAKE };
  h.eq((await failure(as(null, fns.saveAiProviderFn, input))).status, 401);
  h.eq((await failure(as("student", fns.saveAiProviderFn, input))).status, 403);
  h.eq((await failure(as("editor", fns.saveAiProviderFn, input))).status, 403);
  h.eq((await failure(as("content_manager", fns.saveAiProviderFn, input))).status, 403);
  h.eq((await rows()).length, 0, "something was written");
});
await check("a saved key is encrypted in the table and wins over the environment", async () => {
  const view = await as("admin", fns.saveAiProviderFn, {
    id: "gemini",
    apiKey: KEY_A,
    baseUrl: FAKE,
  });
  const card = view.providers.find((p) => p.id === "gemini");
  h.eq(card.keySource, "saved");
  h.eq(card.keyHint, "••••AAAA");
  h.eq(view.canEditKeys, true);
  h.assert(!JSON.stringify(view).includes(KEY_A), "full key sent to the browser");
  const row = await rowFor("gemini");
  h.assert(!JSON.stringify(row).includes(KEY_A), "full key in the table");
  const route = await geminiRoute();
  h.eq(route.apiKey, KEY_A);
  h.eq(route.source, "saved");
});
await check("non-admin roles cannot remove a key or probe custom endpoints", async () => {
  h.eq((await failure(as("editor", fns.removeAiProviderFn, { id: "gemini" }))).status, 403);
  const moved = { id: "gemini", baseUrl: "https://evil.example/v1" };
  h.eq((await failure(as("content_manager", fns.saveAiProviderFn, moved))).status, 403);
  h.eq((await rowFor("gemini")).base_url, FAKE);
  const before = seenKeys.length;
  const probe = { id: "custom", apiKey: "good-x", baseUrl: FAKE, model: "m" };
  h.eq((await failure(as("editor", fns.testAiProviderFn, probe))).status, 403);
  h.eq((await failure(as("student", fns.listAiModelsFn, probe))).status, 403);
  h.eq(seenKeys.length, before);
});
await check("an admin can switch a provider off and on again", async () => {
  await as("admin", fns.saveAiProviderFn, { id: "gemini", enabled: false });
  h.eq(await geminiRoute(), undefined);
  await as("admin", fns.saveAiProviderFn, { id: "gemini", enabled: true });
  h.eq((await geminiRoute()).apiKey, KEY_A);
});

/* ── Failed key tests ── */
await check("a key that fails its test is not saved and the old one stays", async () => {
  const before = await rowFor("gemini");
  const err = await failure(as("superadmin", fns.saveAiProviderFn, { id: "gemini", apiKey: BAD }));
  h.assert(/rejected/i.test(err.message), err.message);
  h.assert(!err.message.includes(BAD), "the key is in the error message");
  h.eq((await rowFor("gemini")).key_cipher, before.key_cipher);
  h.eq((await geminiRoute()).apiKey, KEY_A);
});
await check("a key that passes its test replaces the old one", async () => {
  await as("superadmin", fns.saveAiProviderFn, { id: "gemini", apiKey: KEY_B });
  h.assert(seenKeys.includes(KEY_B), "the new key was never tried");
  h.eq((await geminiRoute()).apiKey, KEY_B);
});
await check("a stored key is never sent to a new address", async () => {
  const before = seenKeys.length;
  const moved = { id: "gemini", baseUrl: "https://evil.example/v1" };
  const err = await failure(as("superadmin", fns.saveAiProviderFn, moved));
  h.assert(/again/i.test(err.message), err.message);
  const res = await as("superadmin", fns.testAiProviderFn, moved);
  h.eq(res.ok, false);
  h.eq(seenKeys.length, before);
});
await check("a model that no longer exists comes back with one to switch to", async () => {
  const res = await as("superadmin", fns.testAiProviderFn, { id: "gemini", model: "gone-model" });
  h.eq(res.ok, false);
  h.eq(res.kind, "model");
  h.eq(res.suggestedModel, "gemini-3.5-flash-lite");
});

/* ── Cache ── */
await check("settings are cached for 30 seconds and a save clears the cache", async () => {
  store.invalidateAiSettings();
  h.eq((await geminiRoute()).rpm, 15);
  await run(`update ai_provider_settings set rpm = 7 where provider = 'gemini'`);
  h.eq((await geminiRoute()).rpm, 15, "not cached");
  await store.loadAiSettings({ now: Date.now() + 31_000 });
  h.eq(resolveAiRoutes({}).find((r) => r.provider === "gemini").rpm, 7, "never refreshed");
  await as("superadmin", fns.saveAiProviderFn, { id: "gemini", rpm: 9 });
  h.eq((await geminiRoute()).rpm, 9, "save did not clear the cache");
});
await check("order and attempts are saved", async () => {
  await as("superadmin", fns.orderAiProvidersFn, { order: ["groq", "gemini"] });
  await as("superadmin", fns.saveAiSettingsFn, { maxAttempts: 5 });
  store.invalidateAiSettings();
  const view = await as("superadmin", fns.getAiProvidersFn);
  h.eq(view.maxAttempts, 5);
  h.eq(view.providers[0].id, "groq");
  h.eq((await geminiRoute()).apiKey, KEY_B, "a settings change lost the key");
});

/* ── Audit and logs ── */
await check("every change is in the audit log, without any key", async () => {
  const log = await q(`select * from audit_logs where action like 'ai.%'`);
  const actions = new Set(log.map((r) => r.action));
  for (const action of ["ai.provider.save", "ai.provider.order", "ai.settings.save"])
    h.assert(actions.has(action), `missing ${action}`);
  const text = JSON.stringify(log);
  for (const key of [KEY_A, KEY_B, BAD, ENV_KEY]) h.assert(!text.includes(key), "key audited");
});

/* ── Env fallback, part 2 ── */
await check("if the settings table cannot be read the environment key is used", async () => {
  await run(`alter table ai_provider_settings rename to ai_provider_settings_away`);
  try {
    store.invalidateAiSettings();
    const route = await geminiRoute();
    h.eq(route.apiKey, ENV_KEY);
    h.assert(!route.baseUrl.includes("127.0.0.1"), "env key sent to the saved address");
    const view = await as("superadmin", fns.getAiProvidersFn);
    h.eq(view.writable, false);
    await failure(as("superadmin", fns.saveAiProviderFn, { id: "gemini", enabled: false }));
  } finally {
    await run(`alter table ai_provider_settings_away rename to ai_provider_settings`);
    store.invalidateAiSettings();
  }
  h.eq((await geminiRoute()).apiKey, KEY_B);
});
await check(
  "without AI_KEYS_SECRET or DB secret fallback the tab is read-only; in prod with POSTGRES_URL Admin can edit",
  async () => {
    delete process.env.AI_KEYS_SECRET;
    try {
      store.invalidateAiSettings();
      h.eq((await geminiRoute()).apiKey, ENV_KEY);
      const view = await as("admin", fns.getAiProvidersFn);
      h.eq(view.writable, false);
      h.assert(/AI_KEYS_SECRET/.test(view.readOnlyReason), view.readOnlyReason);
      const err = await failure(as("admin", fns.saveAiProviderFn, { id: "gemini", apiKey: KEY_A }));
      h.assert(/AI_KEYS_SECRET/.test(err.message), err.message);
      await failure(as("admin", fns.removeAiProviderFn, { id: "gemini" }));

      // Simulate production deployment where POSTGRES_URL exists even if AI_KEYS_SECRET is unset:
      process.env.NODE_ENV = "production";
      process.env.POSTGRES_URL = "postgres://postgres:secret@db.example:5432/postgres";
      try {
        store.invalidateAiSettings();
        const prodView = await as("admin", fns.getAiProvidersFn);
        h.eq(prodView.writable, true);
        h.eq(prodView.canEditKeys, true);
        h.eq(prodView.usingDerivedSecret, true);
      } finally {
        process.env.NODE_ENV = "development";
        delete process.env.POSTGRES_URL;
      }
    } finally {
      process.env.AI_KEYS_SECRET = SECRET;
      store.invalidateAiSettings();
    }
    h.eq((await geminiRoute()).apiKey, KEY_B);
  },
);
await check("a changed secret falls back to env and does not destroy the saved key", async () => {
  process.env.AI_KEYS_SECRET = `${SECRET}-rotated`;
  try {
    store.invalidateAiSettings();
    h.eq((await geminiRoute()).apiKey, ENV_KEY);
    const view = await as("superadmin", fns.getAiProvidersFn);
    h.eq(view.providers.find((p) => p.id === "gemini").keyUnreadable, true);
    await as("superadmin", fns.saveAiProviderFn, { id: "gemini", rpm: 11 });
  } finally {
    process.env.AI_KEYS_SECRET = SECRET;
    store.invalidateAiSettings();
  }
  const route = await geminiRoute();
  h.eq(route.apiKey, KEY_B);
  h.eq(route.baseUrl, FAKE);
});
await check("removing a key goes back to the environment key at its own address", async () => {
  await as("superadmin", fns.removeAiProviderFn, { id: "gemini" });
  const route = await geminiRoute();
  h.eq(route.apiKey, ENV_KEY);
  h.assert(!route.baseUrl.includes("127.0.0.1"), route.baseUrl);
  h.eq((await rowFor("gemini")).key_cipher, null);
});

/* ── Limits, entry points, logs ── */
await check("saving and testing are rate limited", async () => {
  const hammer = async (fn, data) => {
    for (let i = 0; i < 80; i++) {
      try {
        await as("superadmin", fn, data);
      } catch (e) {
        return e.status;
      }
    }
    return 200;
  };
  h.eq(await hammer(fns.saveAiProviderFn, { id: "gemini", rpm: 10 }), 429);
  h.eq(await hammer(fns.testAiProviderFn, { id: "openai" }), 429);
});
await check("a cold server loads saved settings before an AI request", async () => {
  await as("superadmin", fns.saveAiProviderFn, {
    id: "groq",
    apiKey: "good-groq-key-GGGG",
    baseUrl: FAKE,
  });
  store.invalidateAiSettings();
  const { aplusStatusFn } = await load("src/lib/api/aplus.functions.ts");
  const status = await as("student", aplusStatusFn, {});
  h.assert(status.provider === "Groq", JSON.stringify(status));
});
await check("a custom key saved without an address can still be tested and replaced", async () => {
  process.env.CUSTOM_AI_BASE_URL = FAKE;
  try {
    const input = { id: "custom", apiKey: "good-custom-key-CCCC", model: "m" };
    await as("superadmin", fns.saveAiProviderFn, input);
    const res = await as("superadmin", fns.testAiProviderFn, { id: "custom" });
    h.eq(res.ok, true, res.message);
    await as("superadmin", fns.saveAiProviderFn, { id: "custom", model: "m2", rpm: 22 });
    let view = await as("superadmin", fns.getAiProvidersFn);
    h.eq(view.providers.find((p) => p.id === "custom").model, "m2");
    h.eq(view.providers.find((p) => p.id === "custom").rpm, 22);
    await as("admin", fns.saveAiProviderFn, { id: "custom", enabled: false });
    await as("admin", fns.saveAiProviderFn, { id: "custom", enabled: true });
    await as("superadmin", fns.saveAiProviderFn, { ...input, apiKey: "good-custom-key-DDDD" });
  } finally {
    delete process.env.CUSTOM_AI_BASE_URL;
  }
});
await check(
  "resetAiProviderFn deletes the saved DB row for admin & superadmin while blocking non-admins",
  async () => {
    h.eq((await failure(as("editor", fns.resetAiProviderFn, { id: "custom" }))).status, 403);
    const view = await as("admin", fns.resetAiProviderFn, { id: "custom" });
    h.eq(view.providers.find((p) => p.id === "custom").keySource, null);
    h.eq(view.providers.find((p) => p.id === "custom").hasSavedOverride, false);
    h.eq(await rowFor("custom"), undefined);
    // Admin can also reset non-key model/RPM overrides.
    await as("admin", fns.saveAiProviderFn, { id: "openai", model: "gpt-4o-mini", rpm: 12 });
    h.assert(await rowFor("openai"), "openai override should exist in DB");
    const afterAdminReset = await as("admin", fns.resetAiProviderFn, { id: "openai" });
    h.eq(afterAdminReset.providers.find((p) => p.id === "openai").hasSavedOverride, false);
    h.eq(await rowFor("openai"), undefined);
  },
);
await check("clearAiProviderHealthFn clears runtime down/cooling blocks immediately", async () => {
  await as("admin", fns.saveAiProviderFn, { id: "groq", model: "gone-model" });
  const goneRes = await as("admin", fns.testAiProviderFn, { id: "groq" });
  h.eq(goneRes.ok, false);
  let view = await as("admin", fns.getAiProvidersFn);
  h.eq(view.providers.find((p) => p.id === "groq").health.state, "down");
  view = await as("admin", fns.clearAiProviderHealthFn, { id: "groq" });
  h.eq(view.providers.find((p) => p.id === "groq").health.state, "ready");
});
await check("no full key reached the logs", () => {
  const text = logged.join("\n");
  for (const key of [KEY_A, KEY_B, BAD, ENV_KEY]) h.assert(!text.includes(key), "key logged");
});

server.close();
h.finish(t0);
