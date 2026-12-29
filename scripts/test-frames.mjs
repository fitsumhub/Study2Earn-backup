/**
 * Profile Frames Studio tests:
 *  - Default 16-frame catalog integrity (all 10 legacy IDs preserved, all 6 rarities, all 16 themes)
 *  - Pure metadata enrichment & color helpers (legacy DB compatibility)
 *  - Zod validation (`framesCatalogSchema`) accept/reject matrix
 *  - Server-side `publish()` RBAC (401/403/400/409/200) & PostgreSQL persistence via PGlite
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.TZ = "Africa/Addis_Ababa";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-frames-"));
const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();

const F = await import("@/lib/frame-data");
const S = await import("@/lib/platform/schemas");
const P = await import("@/server/services/published.server");
const M = await import("@/server/services/money-settings.server");
const users = await import("@/server/services/users.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    token: null,
    origin: "http://x",
    secure: false,
  };
};
const login = async (email, password) => ({
  user: (await users.login(ctx(null), { email, password })).user,
});

const admin = await login("admin@study2earn.et", "admin123");
const student = await login("selamawit@aau.edu.et", "student123");

await check("default catalog has 16 unique frames preserving all 10 legacy IDs", () => {
  const frames = F.DEFAULT_PROFILE_FRAMES;
  eq(frames.length, 16, "frame count");
  const ids = new Set(frames.map((f) => f.id));
  eq(ids.size, 16, "unique IDs");
  for (const legacyId of F.LEGACY_FRAME_IDS) {
    assert(ids.has(legacyId), `missing legacy frame ID: ${legacyId}`);
  }
});

await check("all 6 rarities, all 16 insignia themes, and valid collections are covered", () => {
  const frames = F.DEFAULT_PROFILE_FRAMES;
  const rarities = new Set(frames.map((f) => f.rarity));
  for (const r of F.RARITY_ORDER) assert(rarities.has(r), `missing rarity ${r}`);
  const themes = new Set(frames.map((f) => f.theme));
  eq(themes.size, 16, "all 16 EducationTheme icons used");
  for (const t of F.THEME_OPTIONS) assert(themes.has(t.id), `unused theme ${t.id}`);
  const cols = new Set(F.FRAME_COLLECTION_IDS);
  for (const f of frames) {
    assert(cols.has(f.collection), `invalid collection on ${f.id}`);
    assert(!!f.accentHex && /^#[0-9a-f]{6}$/i.test(f.accentHex), `invalid hex on ${f.id}`);
  }
});

await check("enrichFrameMetadata preserves admin edits while filling missing fields", () => {
  const legacy = {
    id: "xp-legend",
    name: "Custom Phoenix",
    rarity: "SSR",
    description: "Edited lore",
    type: "xp",
    theme: "phoenix-sun",
    themeLabel: "Phoenix",
    price: 900_000,
    active: true,
    featured: false,
  };
  const enriched = F.enrichFrameMetadata(legacy);
  eq(enriched.name, "Custom Phoenix");
  eq(enriched.price, 900_000);
  eq(enriched.featured, false, "explicit featured=false must not be overwritten");
  eq(enriched.collection, "apex");
  assert(!!enriched.tagline && !!enriched.accentHex, "fills tagline and accentHex");
});

await check("getMissingDefaultFrames returns the 6 new exclusives for a legacy 10-frame DB", () => {
  const legacyOnly = F.DEFAULT_PROFILE_FRAMES.filter((f) => F.LEGACY_FRAME_IDS.includes(f.id));
  eq(legacyOnly.length, 10);
  const missing = F.getMissingDefaultFrames(legacyOnly);
  eq(missing.length, 6);
  const missingIds = new Set(missing.map((f) => f.id));
  for (const id of [
    "aegis-guardian",
    "scholars-blade",
    "neural-savant",
    "national-laureate",
    "sovereign-laurel",
    "apex-chancellor",
  ]) {
    assert(missingIds.has(id), `expected missing default ${id}`);
  }
});

await check("color helpers normalize short hex and safely fall back", () => {
  eq(F.resolveAccentHex("#F80", "#000000"), "#ff8800");
  eq(F.resolveAccentHex("bad", "#123456"), "#123456");
  eq(F.withHexAlpha("#ea580c", 0.5, "rgba(0,0,0,1)"), "rgba(234, 88, 12, 0.5)");
  eq(F.withHexAlpha("invalid", 0.5, "rgba(1,2,3,0.4)"), "rgba(1,2,3,0.4)");
});

await check("framesCatalogSchema accepts full default catalog and rejects invalid payloads", () => {
  const ok = S.framesCatalogSchema.safeParse(F.DEFAULT_PROFILE_FRAMES);
  assert(ok.success, ok.success ? "" : ok.error.message);

  // Empty array
  eq(S.framesCatalogSchema.safeParse([]).success, false, "empty rejected");

  // Duplicate ID
  eq(
    S.framesCatalogSchema.safeParse([F.DEFAULT_PROFILE_FRAMES[0], F.DEFAULT_PROFILE_FRAMES[0]])
      .success,
    false,
    "duplicate ID rejected",
  );

  // Bad rarity
  eq(
    S.framesCatalogSchema.safeParse([{ ...F.DEFAULT_PROFILE_FRAMES[0], rarity: "DIVINE" }]).success,
    false,
    "bad rarity rejected",
  );

  // XP price too low
  eq(
    S.framesCatalogSchema.safeParse([{ ...F.DEFAULT_PROFILE_FRAMES[0], price: 50 }]).success,
    false,
    "price < 100 rejected",
  );

  // XP frame missing price
  const noPrice = { ...F.DEFAULT_PROFILE_FRAMES[0] };
  delete noPrice.price;
  eq(S.framesCatalogSchema.safeParse([noPrice]).success, false, "missing XP price rejected");

  // Achievement frame missing requirement
  const achFrame = F.DEFAULT_PROFILE_FRAMES.find((f) => f.type === "achievement");
  const noReq = { ...achFrame };
  delete noReq.requirement;
  eq(S.framesCatalogSchema.safeParse([noReq]).success, false, "missing requirement rejected");

  // Bad accentHex
  eq(
    S.framesCatalogSchema.safeParse([{ ...F.DEFAULT_PROFILE_FRAMES[0], accentHex: "orange" }])
      .success,
    false,
    "invalid hex rejected",
  );

  // Invalid slug characters
  eq(
    S.framesCatalogSchema.safeParse([{ ...F.DEFAULT_PROFILE_FRAMES[0], id: "Bad Slug!" }]).success,
    false,
    "invalid slug rejected",
  );
});

await check("publish() enforces auth (401) and RBAC (403) on frames slice", async () => {
  const payload = [
    { id: "frames", baseRevision: 0, value: JSON.stringify(F.DEFAULT_PROFILE_FRAMES) },
  ];
  await rejects(() => P.publish(ctx(null), payload), "unauthenticated", 401);
  await rejects(() => P.publish(ctx(student), payload), "forbidden", 403);
});

await check("publish() validates frames JSON & schema server-side (400 bad_frames)", async () => {
  await rejects(
    () => P.publish(ctx(admin), [{ id: "frames", baseRevision: 0, value: "{not-json" }]),
    "bad_frames",
    400,
  );
  await rejects(
    () =>
      P.publish(ctx(admin), [
        {
          id: "frames",
          baseRevision: 0,
          value: JSON.stringify([F.DEFAULT_PROFILE_FRAMES[0], F.DEFAULT_PROFILE_FRAMES[0]]),
        },
      ]),
    "bad_frames",
    400,
  );
  await rejects(
    () =>
      P.publish(ctx(admin), [
        {
          id: "frames",
          baseRevision: 0,
          value: JSON.stringify([{ ...F.DEFAULT_PROFILE_FRAMES[0], price: 10 }]),
        },
      ]),
    "bad_frames",
    400,
  );
});

await check(
  "publish() persists valid frames catalog to Postgres & rejects stale revision",
  async () => {
    const custom = F.DEFAULT_PROFILE_FRAMES.map((f) =>
      f.id === "new-learner" ? { ...f, price: 750, featured: true } : f,
    );
    const rev1 = await P.publish(ctx(admin), [
      { id: "frames", baseRevision: 0, value: JSON.stringify(custom) },
    ]);
    eq(rev1.frames, 1, "first revision is 1");

    const stored = await M.frameCatalog();
    eq(stored.length, 16);
    const starter = stored.find((f) => f.id === "new-learner");
    eq(starter.price, 750);
    eq(starter.featured, true);

    const pub = await P.getPublished();
    assert(!!pub.frames && pub.frames.revision === 1, "exposed via getPublished()");

    await rejects(
      () =>
        P.publish(ctx(admin), [
          { id: "frames", baseRevision: 0, value: JSON.stringify(F.DEFAULT_PROFILE_FRAMES) },
        ]),
      "stale_content",
      409,
    );
  },
);

finish(t0);
