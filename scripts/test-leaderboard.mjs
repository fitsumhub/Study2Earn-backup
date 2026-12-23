/**
 * The leaderboard shows real students, ranked from the server's XP ledger and reading records.
 * Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-leaderboard.mjs
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-board-"));
const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();
const same = (a, b) => eq(JSON.stringify(a), JSON.stringify(b));

const { periodBounds } = await import("@/lib/leaderboard-period");
const users = await import("@/server/services/users.server");
const { run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const board = await import("@/server/services/leaderboard.server");

const at = (text) => new Date(text);

await check("periods follow Addis Ababa time: Monday week, calendar month, July 8 year", () => {
  const wed = at("2026-12-23T10:00:00Z");
  eq(periodBounds("weekly", wed).start.toISOString(), "2026-12-20T21:00:00.000Z");
  eq(periodBounds("weekly", wed).end.toISOString(), "2026-12-27T21:00:00.000Z");
  eq(periodBounds("monthly", wed).start.toISOString(), "2026-11-30T21:00:00.000Z");
  eq(periodBounds("monthly", wed).end.toISOString(), "2026-12-31T21:00:00.000Z");
  eq(periodBounds("yearly", wed).start.toISOString(), "2026-07-07T21:00:00.000Z");
  eq(periodBounds("yearly", wed).end.toISOString(), "2027-07-07T21:00:00.000Z");
});

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    token: who?.token ?? null,
    origin: "http://x",
    secure: false,
  };
};
let n = 0;
async function student(name, university) {
  n += 1;
  const res = await users.register(ctx(null), {
    name,
    email: `board${n}@test.et`,
    password: "correct-horse-battery",
    university,
  });
  return { user: res.user, token: res.token };
}
const give = (who, amount, reason, ref, daysAgo = 0) =>
  run(
    `insert into xp_ledger (user_id, amount, reason, reference_id, created_at)
     values ($1, $2, $3, $4, now() - ($5 || ' days')::interval)`,
    [who.user.id, amount, reason, ref, String(daysAgo)],
  );
const read = (who, seconds) =>
  run(`insert into reading_days (user_id, day, seconds) values ($1, current_date, $2)`, [
    who.user.id,
    seconds,
  ]);

const abebe = await student("Abebe", "Jimma University");
const hana = await student("Hana", "Addis Ababa University");
const dawit = await student("Dawit", "Jimma University");
const nobody = await student("Quiet", "");
const staff = await student("Staff", "Jimma University");
await run(`update users set role = 'admin' where id = $1`, [staff.user.id]);
// The welcome bonus is older than every period here, so each total is only what's set below.
await run(`update xp_ledger set created_at = now() - interval '500 days'`);

await give(abebe, 300, "exam_pass", "c:1");
await give(abebe, -250, "withdrawal", "w1"); // spending never lowers a rank
await give(hana, 500, "exam_pass", "c:1");
await give(hana, 900, "exam_pass", "c:old", 400);
await give(dawit, 100, "reading", "r1");
await give(staff, 5000, "admin_adjust", "a1");
await read(abebe, 3600);
await read(dawit, 600);

await check("real students are ranked by XP earned in the period", async () => {
  const { students } = await board.leaderboard(ctx(abebe), { period: "weekly" });
  same(
    students.map((s) => [s.rank, s.name, s.xp]),
    [
      [1, "Hana", 500],
      [2, "Abebe", 300],
      [3, "Dawit", 100],
    ],
  );
  eq(students[1].seconds, 3600);
  eq(students[1].isYou, true);
  assert(!students.some((s) => s.name === "Staff"), "staff must not be ranked");
  assert(!students.some((s) => s.name === "Quiet"), "no activity, no rank");
});

await check("your own row is returned with its rank even below the list", async () => {
  const result = await board.leaderboard(ctx(dawit), { period: "weekly", limit: 1 });
  eq(result.students.length, 1);
  same([result.me.rank, result.me.name], [3, "Dawit"]);
  const quiet = await board.leaderboard(ctx(nobody), { period: "weekly" });
  eq(quiet.me, null);
});

await check("universities are summed from the same real students", async () => {
  const { universities } = await board.leaderboard(ctx(abebe), { period: "weekly" });
  same(
    universities.map((u) => [u.rank, u.name, u.students, u.totalXp, u.avgXp, u.topStudent]),
    [
      [1, "Addis Ababa University", 1, 500, 500, "Hana"],
      [2, "Jimma University", 2, 400, 200, "Abebe"],
    ],
  );
  eq(universities[1].isMyUni, true);
});

await check("one university's students, ranked among themselves", async () => {
  const rows = await board.universityStudents(ctx(abebe), {
    period: "weekly",
    university: "Jimma University",
  });
  same(
    rows.map((s) => [s.rank, s.name]),
    [
      [1, "Abebe"],
      [2, "Dawit"],
    ],
  );
});

await check("a signed-out visitor is refused", async () => {
  await rejects(() => board.leaderboard(ctx(null), { period: "weekly" }), "unauthenticated");
});

finish(t0);
