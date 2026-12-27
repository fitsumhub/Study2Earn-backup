/** The browser side of "Save changes", run against the real server functions and a fresh database. */
import { register } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-pubc-"));
register(pathToFileURL(join(process.cwd(), "scripts/lib/stub-start-loader.mjs")).href);

const t0 = Date.now();
const { check, eq, rejects, finish } = makeHarness();

const users = await import("@/server/services/users.server");
const { createSession } = await import("@/server/auth/session.server");
const P = await import("@/server/services/published.server");

const { user } = await users.login(
  { user: null, ip: "1", ipHash: "h", userAgent: "t", origin: "http://x", secure: false },
  { email: "admin@study2earn.et", password: "admin123" },
);
const { token } = await createSession(user.id);
globalThis.__testRequest = new Request("http://localhost/_serverFn/x", {
  headers: { cookie: `s2e_session=${token}` },
});

// The parts of a browser the publish client touches. Set up only now: the embedded database has
// started, and would otherwise take `window` to mean it is running in a browser.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = new EventTarget();
const client = await import("@/lib/publish-client");

/** The browser saved this section against a database that has since been replaced. */
const remember = (id, key, value) => {
  localStorage.setItem(key, value);
  const synced = JSON.parse(localStorage.getItem("study2earn-published-sync") ?? "{}");
  synced[id] = { hash: "old", revision: 3 };
  localStorage.setItem("study2earn-published-sync", JSON.stringify(synced));
};

await check("after a page load, a new database accepts the draft", async () => {
  remember("ads", "study2earn-ads", JSON.stringify([{ id: "a1", sponsor: "Test" }]));
  await client.pull(true);
  await client.saveChanges();
  eq(JSON.parse((await P.getPublished()).ads.value)[0].sponsor, "Test");
});

await check("a database replaced under an open page only refuses the first save", async () => {
  remember("coming-soon", "study2earn-coming-soon", '{"blog":true}');
  client.refresh();
  await rejects(() => client.saveChanges(), "stale_content", 409);
  await client.saveChanges();
  eq((await P.getPublished())["coming-soon"].value, '{"blog":true}');
});

const R = await import("@/server/services/usdt-rate.server");
const KEY = "study2earn-rewards-control";
const draft = () => JSON.parse(localStorage.getItem(KEY));
const edit = (patch) => {
  localStorage.setItem(KEY, JSON.stringify({ ...draft(), ...patch }));
  client.refresh();
};
const serverCopy = async () => JSON.parse((await P.getPublished())["rewards-control"].value);
const ctx = { user, ipHash: "h" };

await check("a saved USDT rate shows at once and is not an unsaved change", async () => {
  store.clear();
  localStorage.setItem(KEY, JSON.stringify({ xpPerEtb: 10, etbPerUsdt: 135 }));
  client.refresh();
  await client.saveChanges();
  await client.pull(true);
  client.adoptUsdtRate(await R.setUsdtRate(ctx, { rate: 140, expected: 135 }));
  eq(draft().etbPerUsdt, 140);
  eq(client.canDiscard(), false);
});

await check("other unsaved edits survive a rate change and still save first time", async () => {
  edit({ xpPerEtb: 12 });
  client.adoptUsdtRate(await R.setUsdtRate(ctx, { rate: 141, expected: 140 }));
  eq(draft().xpPerEtb, 12);
  eq(draft().etbPerUsdt, 141);
  eq(client.canDiscard(), true);
  await client.saveChanges();
  eq((await serverCopy()).xpPerEtb, 12);
  eq((await serverCopy()).etbPerUsdt, 141);
});

await check("a browser holding an old rate shows the real one after saving", async () => {
  edit({ etbPerUsdt: 90, xpPerEtb: 11 });
  await client.saveChanges();
  eq(draft().etbPerUsdt, 141);
  eq(client.canDiscard(), false);
});

finish(t0);
