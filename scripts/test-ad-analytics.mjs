/** Server-side Sponsor Ad analytics: bot filtering, aggregation, RBAC, reset, and RLS. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { makeHarness } from "./lib/test-kit.mjs";

const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();

const { getDb, q1 } = await import("@/server/db/client.server");
const A = await import("@/server/services/ad-analytics.server");
const users = await import("@/server/services/users.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

await getDb();

const ctx = (who, ua = "Mozilla/5.0 Chrome/130", ipHash = "visitor-1") => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash,
    userAgent: ua,
    origin: "http://x",
    secure: false,
  };
};
const login = async (email, password) => ({
  user: (await users.login(ctx(null), { email, password })).user,
});
const admin = await login("admin@study2earn.et", "admin123");
const student = await login("selamawit@aau.edu.et", "student123");

await check("bots are ignored and invalid ad IDs are rejected", async () => {
  eq((await A.recordSponsorAdEvent(ctx(null, "Googlebot/2.1"), { adId: "ad-draft-bank", event: "impression" })).recorded, false);
  await rejects(() => A.recordSponsorAdEvent(ctx(null), { adId: "../bad!", event: "impression" }), "bad_ad_id", 400);
});

await check("impressions and clicks aggregate atomically across visitors", async () => {
  eq((await A.recordSponsorAdEvent(ctx(null, "Mozilla/5.0", "v1"), { adId: "ad-test-one", event: "impression" })).recorded, true);
  eq((await A.recordSponsorAdEvent(ctx(null, "Mozilla/5.0", "v2"), { adId: "ad-test-one", event: "impression" })).recorded, true);
  eq((await A.recordSponsorAdEvent(ctx(null, "Mozilla/5.0", "v2"), { adId: "ad-test-one", event: "click" })).recorded, true);
  eq((await A.recordSponsorAdEvent(ctx(null, "Mozilla/5.0", "v3"), { adId: "ad-test-two", event: "impression" })).recorded, true);

  const stats = await A.getSponsorAdStats(ctx(admin), 14);
  eq(stats.byAd["ad-test-one"].impressions, 2);
  eq(stats.byAd["ad-test-one"].clicks, 1);
  eq(stats.byAd["ad-test-two"].impressions, 1);
  eq(Object.keys(stats.byAd["ad-test-one"].daily).length, 1);
});

await check("RBAC restricts stats reading and reset to settings.manage (admin)", async () => {
  await rejects(() => A.getSponsorAdStats(ctx(null)), undefined, 401);
  await rejects(() => A.getSponsorAdStats(ctx(student)), "forbidden", 403);
  await rejects(() => A.resetSponsorAdStats(ctx(student)), "forbidden", 403);
});

await check("reset clears one ad or all ads cleanly", async () => {
  await A.resetSponsorAdStats(ctx(admin), "ad-test-one");
  let stats = await A.getSponsorAdStats(ctx(admin), 14);
  eq(stats.byAd["ad-test-one"], undefined);
  eq(stats.byAd["ad-test-two"].impressions, 1);

  await A.resetSponsorAdStats(ctx(admin), null);
  stats = await A.getSponsorAdStats(ctx(admin), 14);
  eq(Object.keys(stats.byAd).length, 0);
});

await check("RLS is enabled on sponsor_ad_daily_stats", async () => {
  const row = await q1(
    `select relrowsecurity as rls from pg_class where relname = 'sponsor_ad_daily_stats'`,
  );
  assert(row?.rls === true, "row-level security must be enabled");
});

finish(t0);
