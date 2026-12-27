/** The USDT rate card: who may change the rate, what is recorded, and that nothing else can undo it. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();
const t0 = Date.now();

const { run, q } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const P = await import("@/server/services/published.server");
const R = await import("@/server/services/usdt-rate.server");
const S = await import("@/server/services/settings.server");
const { payoutRules } = await import("@/server/services/money-settings.server");

const mkCtx = (user = null, ipHash = "rate-ip") => ({
  user,
  ipHash,
  userAgent: "rate-test",
  secure: true,
  origin: "http://localhost",
});
const mkUser = async (name, role) => {
  const email = `${name}@example.com`;
  const reg = await users.register(mkCtx(null, `reg-${name}`), {
    name,
    email,
    password: "RateTestPass123!",
  });
  if (role !== "student")
    await run(`update users set role = $2 where id = $1`, [reg.user.id, role]);
  return { ...reg.user, role };
};

const student = await mkUser("Stu", "student");
const editor = await mkUser("Edi", "editor");
const manager = await mkUser("Pay", "payment_manager");
const admin = await mkUser("Ada", "admin");

const published = async () => (await P.getPublished())["rewards-control"];
const save = (value, revision) =>
  P.publish(mkCtx(admin), [
    { id: "rewards-control", value: JSON.stringify(value), baseRevision: revision },
  ]);

await check("with nothing saved, the rate is the built-in 135 and has no history", async () => {
  const info = await R.getUsdtRate(mkCtx(manager));
  eq(info.rate, 135);
  eq(info.history.length, 0);
});

await check("students, editors and signed-out visitors cannot read or change it", async () => {
  for (const user of [student, editor]) {
    await rejects(() => R.getUsdtRate(mkCtx(user)), "forbidden", 403);
    await rejects(() => R.setUsdtRate(mkCtx(user), { rate: 200, expected: 135 }), "forbidden", 403);
  }
  await rejects(() => R.setUsdtRate(mkCtx(), { rate: 200, expected: 135 }), "unauthenticated", 401);
  eq((await payoutRules()).etbPerUsdt, 135);
});

await check("a payment manager's new rate is what payouts use at once", async () => {
  const out = await R.setUsdtRate(mkCtx(manager), { rate: 140.5, expected: 135 });
  eq(out.rate, 140.5);
  eq((await payoutRules()).etbPerUsdt, 140.5);
});

await check("each change is recorded with the old rate, the new rate and who did it", async () => {
  await R.setUsdtRate(mkCtx(admin), { rate: 142, expected: 140.5 });
  const { history } = await R.getUsdtRate(mkCtx(admin));
  eq(
    JSON.stringify(history.map((h) => [h.from, h.to, h.by])),
    '[[140.5,142,"Ada"],[135,140.5,"Pay"]]',
  );
});

await check("a change made against an out-of-date rate is refused", async () => {
  await rejects(
    () => R.setUsdtRate(mkCtx(manager), { rate: 150, expected: 140.5 }),
    "stale_rate",
    409,
  );
  eq((await payoutRules()).etbPerUsdt, 142);
});

await check("unusable rates are refused", async () => {
  for (const rate of [0, -5, NaN, Infinity, 100_001, 140.555]) {
    await rejects(() => R.setUsdtRate(mkCtx(admin), { rate, expected: 142 }), "bad_rate", 400);
  }
  eq((await payoutRules()).etbPerUsdt, 142);
});

await check("saving other payout settings keeps the other saved settings", async () => {
  const row = await published();
  await save({ ...JSON.parse(row.value), xpPerEtb: 12 }, row.revision);
  const rules = await payoutRules();
  eq(rules.xpPerEtb, 12);
  eq(rules.etbPerUsdt, 142);
});

await check("Save changes cannot put an old rate back", async () => {
  const row = await published();
  await save({ ...JSON.parse(row.value), etbPerUsdt: 90, minWithdrawalUsdt: 2 }, row.revision);
  const rules = await payoutRules();
  eq(rules.etbPerUsdt, 142);
  eq(rules.minUsdt, 2);
});

await check("the first ever Save changes cannot set a rate either", async () => {
  await run(`delete from published_state where key = 'rewards-control'`);
  await save({ etbPerUsdt: 90, xpPerEtb: 10 }, 0);
  eq((await payoutRules()).etbPerUsdt, 135);
});

await check("a paused payment manager console cannot change the rate", async () => {
  await S.setSetting("rbac.policy", { consoleAccess: { payment_manager: false } }, null);
  await rejects(
    () => R.setUsdtRate(mkCtx(manager), { rate: 150, expected: 135 }),
    "role_console_disabled",
    403,
  );
  assert(
    (await q(`select 1 from audit_logs where action = 'payment.usdt_rate_changed'`)).length === 2,
  );
});

finish(t0);
