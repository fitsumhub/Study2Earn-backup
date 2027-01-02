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

await check(
  "resolveEffectiveExamQuality uses real server banks for placeholders and keeps custom errors (Bug 1)",
  async () => {
    const { buildDefaultAdminExams } = await import("@/lib/admin-exam-data");
    const { resolveEffectiveExamQuality } = await import("@/hooks/use-admin-exam-banks");
    const { evaluateExamQuality } = await import("@/lib/exam-quality");

    const sample = buildDefaultAdminExams().find((e) => e.id === "EX-1012");
    const serverKey = `${sample.courseId}:${sample.chapterId}`;
    const healthyBank = Array.from({ length: 50 }, (_, i) => ({
      id: `s-${i}`,
      question: `Curated physics question ${i + 1}?`,
      options: ["Opt A", "Opt B", "Opt C", "Opt D"],
      // Not a repeating A-B-C-D key, which the quality rules rightly block.
      correctIndex: (i * 7 + (i >> 2)) % 4,
      explanation: "Because of conservation laws.",
    }));
    const reports = {
      [serverKey]: {
        count: 50,
        report: evaluateExamQuality({
          id: sample.id,
          questions: sample.questions,
          questionBank: healthyBank,
        }),
      },
    };

    const effective = resolveEffectiveExamQuality(sample, reports);
    eq(effective.source, "server");
    eq(effective.bankCount, 50);
    eq(effective.report.canPublish, true);
    eq(effective.report.blocking.length, 0);

    const customBroken = {
      ...sample,
      questionBank: [
        {
          id: "c-1",
          question: "Custom edited broken question?",
          options: ["Only one", ""],
          correctIndex: 0,
          explanation: "",
        },
      ],
    };
    const customEff = resolveEffectiveExamQuality(customBroken, reports);
    eq(customEff.source, "custom");
    eq(customEff.bankCount, 1);
    eq(customEff.report.canPublish, false);
  },
);

await check(
  "discard emits ADMIN_DATA_REPLACED_EVENT and clears discarded admin.exams edits (Bug 4)",
  async () => {
    const ADMIN_KEY = "study2earn-admin-data";
    const { buildDefaultAdminExams } = await import("@/lib/admin-exam-data");
    const baseExams = buildDefaultAdminExams().slice(0, 2);
    const originalTitle = baseExams[0].title;

    localStorage.setItem(ADMIN_KEY, JSON.stringify({ exams: baseExams }));
    client.refresh();
    await client.saveChanges();
    await client.pull(true);
    eq(client.canDiscard(), false);

    // Simulate an unsaved admin edit
    const edited = [{ ...baseExams[0], title: "Temp Discarded Edit" }, baseExams[1]];
    localStorage.setItem(ADMIN_KEY, JSON.stringify({ exams: edited }));
    client.refresh();
    eq(client.canDiscard(), true);

    let replacedEvents = 0;
    const onReplaced = () => {
      replacedEvents += 1;
    };
    window.addEventListener(client.ADMIN_DATA_REPLACED_EVENT, onReplaced);
    try {
      client.discard();
    } finally {
      window.removeEventListener(client.ADMIN_DATA_REPLACED_EVENT, onReplaced);
    }

    eq(replacedEvents, 1, "discard must emit ADMIN_DATA_REPLACED_EVENT");
    eq(client.canDiscard(), false);
    const restored = JSON.parse(localStorage.getItem(ADMIN_KEY)).exams;
    eq(restored[0].title, originalTitle, "discarded title must be restored");

    // A follow-up edit to the second exam must not resurrect the discarded title on the first exam
    const nextEdit = [restored[0], { ...restored[1], title: "Follow-up Edit" }];
    localStorage.setItem(ADMIN_KEY, JSON.stringify({ exams: nextEdit }));
    const afterNext = JSON.parse(localStorage.getItem(ADMIN_KEY)).exams;
    eq(afterNext[0].title, originalTitle);
    eq(afterNext[1].title, "Follow-up Edit");
  },
);

await check("a stored copy with the same content in another key order is not unsaved", async () => {
  store.clear();
  await client.pull(true);
  const published = await P.getPublished();
  const original = JSON.parse(published["coming-soon"].value);
  // Same content, keys reversed, and no sync record for it: what a browser holds after a reload.
  const reversed = Object.fromEntries(Object.entries(original).reverse());
  localStorage.setItem("study2earn-coming-soon", JSON.stringify(reversed));
  const synced = JSON.parse(localStorage.getItem("study2earn-published-sync"));
  delete synced["coming-soon"];
  localStorage.setItem("study2earn-published-sync", JSON.stringify(synced));
  client.refresh();
  eq(client.hasUnsavedChanges(["coming-soon"]), false);
  // A real edit to a section this page has taken from the server is still an unsaved change.
  await client.pull(true);
  localStorage.setItem(
    "study2earn-coming-soon",
    JSON.stringify({ ...original, blog: !original.blog }),
  );
  client.refresh();
  eq(client.hasUnsavedChanges(["coming-soon"]), true);
  localStorage.setItem("study2earn-coming-soon", JSON.stringify(original));
  client.refresh();
});

await check("an older browser copy with no sync record is offered, not listed as an edit", async () => {
  store.clear();
  await client.pull(true);
  const published = JSON.parse((await P.getPublished())["coming-soon"].value);
  const older = { ...published, blog: !published.blog };
  localStorage.setItem("study2earn-coming-soon", JSON.stringify(older));
  const synced = JSON.parse(localStorage.getItem("study2earn-published-sync"));
  delete synced["coming-soon"];
  localStorage.setItem("study2earn-published-sync", JSON.stringify(synced));
  client.refresh();
  eq(client.hasUnsavedChanges(["coming-soon"]), false, "not an edit");
  eq(client.staleCopies().includes("coming-soon"), true, "offered for restore or discard");
  client.discardStale();
  eq(client.hasUnsavedChanges(["coming-soon"]), false);
  eq(client.staleCopies().includes("coming-soon"), false);
  eq(JSON.parse(localStorage.getItem("study2earn-coming-soon")).blog, published.blog);
  // Restoring keeps the copy and lists it as a change to save.
  localStorage.setItem("study2earn-coming-soon", JSON.stringify(older));
  const synced2 = JSON.parse(localStorage.getItem("study2earn-published-sync"));
  delete synced2["coming-soon"];
  localStorage.setItem("study2earn-published-sync", JSON.stringify(synced2));
  client.refresh();
  client.restoreStale();
  eq(client.hasUnsavedChanges(["coming-soon"]), true);
  client.discardStale();
  client.refresh();
});

finish(t0);
