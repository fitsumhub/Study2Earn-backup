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

const { formatStudyTime } = await import("@/lib/leaderboard-store");

await check("formatStudyTime rounds sub-minute non-zero times to <1m", () => {
  eq(formatStudyTime(0), "0m");
  eq(formatStudyTime(30), "<1m");
  eq(formatStudyTime(59), "<1m");
  eq(formatStudyTime(60), "1m");
  eq(formatStudyTime(3660), "1h 1m");
});

await check("students cannot call admin leaderboard controls or analytics", async () => {
  await rejects(() => board.adminLeaderboardOverview(ctx(abebe), { period: "weekly" }), "forbidden");
  await rejects(() => board.adminSaveLeaderboardConfig(ctx(abebe), { enabled: false }), "forbidden");
  await rejects(
    () => board.adminToggleLeaderboardUser(ctx(abebe), { userId: hana.user.id, action: "exclude" }),
    "forbidden",
  );
  await rejects(() => board.adminLeaderboardOverview(ctx(null), { period: "weekly" }), "unauthenticated");
});

await check("admin overview computes KPIs, zero-filled trends, reason breakdown, movers, and standings", async () => {
  // Reload staff row as admin session
  const adminCtx = ctx({ user: { ...staff.user, role: "admin" }, token: staff.token });
  const ov = await board.adminLeaderboardOverview(adminCtx, { period: "weekly", rangeDays: 7 });
  eq(ov.dailyTrends.length, 7);
  eq(ov.kpis.activeRanked, 3);
  eq(ov.kpis.universitiesCount, 2);
  eq(ov.kpis.avgXp, 300);
  eq(ov.kpis.medianXp, 300);
  assert(ov.reasonBreakdown.some((r) => r.reason === "exam_pass" && r.counted));
  assert(ov.reasonBreakdown.some((r) => r.reason === "withdrawal" && !r.counted));
  assert(ov.topMovers.length >= 2 && ov.topMovers[0].name === "Hana");
  assert(ov.xpHistogram.length === 5);
  eq(ov.xpHistogram.reduce((sum, b) => sum + b.count, 0), 3);
});

await check("admin controls persist in Postgres: exclude/restore user, mark test, min XP, counted reasons, prizes, and pause", async () => {
  const adminCtx = ctx({ user: { ...staff.user, role: "admin" }, token: staff.token });

  // Hide Hana from rankings
  await board.adminToggleLeaderboardUser(adminCtx, { userId: hana.user.id, action: "exclude" });
  const afterHide = await board.leaderboard(ctx(abebe), { period: "weekly" });
  same(afterHide.students.map((s) => s.name), ["Abebe", "Dawit"]);
  assert(afterHide.allUniversities.includes("Jimma University"));
  // Public config never exposes excludedUserIds
  eq("excludedUserIds" in afterHide.config, false);

  // Restore Hana, mark Dawit as test account
  await board.adminToggleLeaderboardUser(adminCtx, { userId: hana.user.id, action: "include" });
  await board.adminToggleLeaderboardUser(adminCtx, { userId: dawit.user.id, action: "mark_test" });
  const afterTest = await board.leaderboard(ctx(abebe), { period: "weekly" });
  same(afterTest.students.map((s) => s.name), ["Hana", "Abebe"]);

  // Unmark Dawit and apply minXpToRank + countedReasons + custom prizes
  await board.adminToggleLeaderboardUser(adminCtx, { userId: dawit.user.id, action: "unmark_test" });
  const saved = await board.adminSaveLeaderboardConfig(adminCtx, {
    minXpToRank: 200,
    countedReasons: ["exam_pass"],
    announcementBanner: "Finals sprint live!",
    prizes: {
      tagline: "Top Scholars Win",
      description: "Postgres-backed season rewards.",
      prizes: [
        { id: "p1", rankLabel: "#1", title: "MacBook Air", icon: "laptop", tint: "blue" },
      ],
    },
  });
  eq(saved.minXpToRank, 200);
  const filtered = await board.leaderboard(ctx(abebe), { period: "weekly" });
  same(filtered.students.map((s) => [s.name, s.xp]), [["Hana", 500], ["Abebe", 300]]);
  eq(filtered.config.announcementBanner, "Finals sprint live!");
  eq(filtered.config.prizes.prizes[0].title, "MacBook Air");

  // Public config read works signed out
  const pubCfg = await board.getPublicLeaderboardConfig();
  eq(pubCfg.prizes.tagline, "Top Scholars Win");

  // Pause leaderboard for students while admins still see preview
  await board.adminSaveLeaderboardConfig(adminCtx, {
    enabled: false,
    maintenanceMessage: "Recalculating scores.",
  });
  const pausedForStudent = await board.leaderboard(ctx(abebe), { period: "weekly" });
  eq(pausedForStudent.enabled, false);
  eq(pausedForStudent.students.length, 0);
  eq(pausedForStudent.config.maintenanceMessage, "Recalculating scores.");

  const previewForAdmin = await board.leaderboard(adminCtx, { period: "weekly" });
  eq(previewForAdmin.enabled, false);
  assert(previewForAdmin.students.length > 0, "admin preview still sees standings");

  // Re-enable for remaining tests
  await board.adminSaveLeaderboardConfig(adminCtx, {
    enabled: true,
    minXpToRank: 0,
    minUniversityStudents: 1,
    countedReasons: ["welcome", "exam_pass", "reading", "certificate", "referral", "referral_welcome", "referral_tier", "referral_revoke", "referral_restore"],
  });
});

await check("aroundMe, minUniversityStudents, and scheduled announcement banner work", async () => {
  const adminCtx = ctx({ user: { ...staff.user, role: "admin" }, token: staff.token });
  const below = await board.leaderboard(ctx(dawit), { period: "weekly", limit: 1 });
  eq(below.students.length, 1);
  assert(below.aroundMe.some((s) => s.name === "Dawit" && s.isYou), "aroundMe includes user below limit");

  await board.adminSaveLeaderboardConfig(adminCtx, { minUniversityStudents: 2 });
  const filteredUnis = await board.leaderboard(ctx(abebe), { period: "weekly" });
  same(filteredUnis.universities.map((u) => u.name), ["Jimma University"]);
  await board.adminSaveLeaderboardConfig(adminCtx, { minUniversityStudents: 1 });

  const { isAnnouncementActive, matchDepartmentTrack, DEFAULT_LEADERBOARD_TRACKS, parseAddisTimestamp } = await import("@/lib/leaderboard-config");
  const now = new Date("2026-12-29T12:00:00Z");
  eq(isAnnouncementActive({ announcementBanner: "Hi", announcementStartsAt: "", announcementEndsAt: "" }, now), true);
  eq(isAnnouncementActive({ announcementBanner: "Hi", announcementStartsAt: "2027-01-01T00:00:00Z", announcementEndsAt: "" }, now), false);
  eq(isAnnouncementActive({ announcementBanner: "Hi", announcementStartsAt: "", announcementEndsAt: "2026-12-01T00:00:00Z" }, now), false);
  // Naive timestamp interpreted as Africa/Addis_Ababa (UTC+3): 15:00 EAT === 12:00 UTC
  eq(parseAddisTimestamp("2026-12-29T15:00"), Date.parse("2026-12-29T12:00:00Z"));
  eq(isAnnouncementActive({ announcementBanner: "EAT", announcementStartsAt: "2026-12-29T14:59", announcementEndsAt: "2026-12-29T15:01" }, now), true);
  eq(isAnnouncementActive({ announcementBanner: "EAT", announcementStartsAt: "2026-12-29T15:05", announcementEndsAt: "2026-12-29T16:00" }, now), false);
  // Configurable track mapping
  eq(matchDepartmentTrack("Software Engineering", "tech", DEFAULT_LEADERBOARD_TRACKS), true);
  eq(matchDepartmentTrack("Law", "tech", DEFAULT_LEADERBOARD_TRACKS), false);
  eq(matchDepartmentTrack("Law", "law", [{ id: "law", label: "Law", keywords: ["law", "legal"] }]), true);
});

await check("standings pagination, bulk moderation, CSV export, student detail, dry-run preview, and reasonBreakdown filter", async () => {
  const adminCtx = ctx({ user: { ...staff.user, role: "admin" }, token: staff.token });
  // Ensure suspended/excluded users stay out of reasonBreakdown
  await board.adminToggleLeaderboardUser(adminCtx, { userId: hana.user.id, action: "exclude" });
  const ovHidden = await board.adminLeaderboardOverview(adminCtx, { period: "weekly", rangeDays: 7 });
  const examReason = ovHidden.reasonBreakdown.find((r) => r.reason === "exam_pass");
  eq(examReason?.netXp, 300, "excluded Hana's 500 XP must not skew reasonBreakdown");
  await board.adminToggleLeaderboardUser(adminCtx, { userId: hana.user.id, action: "include" });

  // Server-side standings pagination & search
  const page1 = await board.adminLeaderboardStandings(adminCtx, { period: "weekly", page: 1, pageSize: 5, search: "Abebe" });
  eq(page1.total, 1);
  eq(page1.items[0].name, "Abebe");

  // Bulk hide/restore
  const bulkHide = await board.adminBulkLeaderboardUsers(adminCtx, { userIds: [hana.user.id, dawit.user.id], action: "exclude" });
  eq(bulkHide.updated, 2);
  same((await board.leaderboard(ctx(abebe), { period: "weekly" })).students.map((s) => s.name), ["Abebe"]);
  await board.adminBulkLeaderboardUsers(adminCtx, { userIds: [hana.user.id, dawit.user.id], action: "include" });

  // CSV export includes all matching rows
  const csvRes = await board.adminExportLeaderboardCsv(adminCtx, { period: "weekly", status: "eligible" });
  eq(csvRes.rowCount, 3);
  assert(csvRes.csv.includes("Abebe") && csvRes.csv.includes("Hana"));

  // Dry-run rules preview
  const prev = await board.adminPreviewLeaderboardRules(adminCtx, { period: "weekly", patch: { minXpToRank: 400 } });
  eq(prev.currentCount, 3);
  eq(prev.projectedCount, 1);
  eq(prev.droppedCount, 2);
  eq(prev.projectedTop3[0].name, "Hana");
  eq(prev.currentTop10.length, 3);
  eq(prev.projectedTop10.length, 1);
  eq(prev.projectedTop10[0].prevRank, 1);

  // Student investigation detail
  const detail = await board.adminLeaderboardStudentDetail(adminCtx, { userId: abebe.user.id, period: "weekly" });
  eq(detail.user.name, "Abebe");
  eq(detail.periodXp, 300);
  assert(detail.reasons.some((r) => r.reason === "exam_pass"));
});

await check("season snapshots, prize fulfillment, restore config, Hall of Fame, and audit log", async () => {
  const adminCtx = ctx({ user: { ...staff.user, role: "admin" }, token: staff.token });
  const snap = await board.adminCreateLeaderboardSnapshot(adminCtx, {
    period: "weekly",
    label: "Test Finals Sprint",
    topN: 5,
  });
  eq(snap.totalRanked, 3);
  assert(snap.awards.length >= 1, "awards auto-created from configured prize tiers");

  const updatedAward = await board.adminUpdatePrizeAward(adminCtx, {
    awardId: snap.awards[0].id,
    status: "fulfilled",
    reference: "TX-12345",
    notes: "Delivered",
  });
  eq(updatedAward.status, "fulfilled");
  eq(updatedAward.reference, "TX-12345");

  // Duplicate snapshot guard
  await rejects(
    () => board.adminCreateLeaderboardSnapshot(adminCtx, { period: "weekly", label: "test finals sprint" }),
    "duplicate_snapshot",
  );

  // Idempotent bonus XP grant (calling twice credits only once!)
  const bonus1 = await board.adminAwardSnapshotBonus(adminCtx, { awardId: snap.awards[0].id, amount: 250 });
  eq(bonus1.alreadyGranted, false);
  eq(bonus1.xpBonus, 250);
  const bonus2 = await board.adminAwardSnapshotBonus(adminCtx, { awardId: snap.awards[0].id, amount: 250 });
  eq(bonus2.alreadyGranted, true);
  eq(bonus2.balance, bonus1.balance);

  // Audit action filter
  const prizeAudit = await board.adminLeaderboardAudit(adminCtx, { page: 1, pageSize: 20, action: "prize" });
  assert(prizeAudit.items.length >= 2 && prizeAudit.items.every((i) => i.action.startsWith("leaderboard.prize.")));

  // Top scholars targeted broadcast via existing sendBroadcast service
  const bcast = await import("@/server/services/broadcasts.server");
  const sent = await bcast.sendBroadcast(adminCtx, adminCtx.user, {
    title: "Congrats Top Scholars",
    body: "You finished on top of the weekly Study2Earn leaderboard!",
    category: "reward",
    audience: "user_ids",
    targetUserIds: [hana.user.id, abebe.user.id],
  });
  eq(sent.recipientCount, 2);

  // Suspended user excluded from analytics KPIs / reasonBreakdown
  await run(`update users set status = 'suspended' where id = $1`, [dawit.user.id]);
  const ovSuspended = await board.adminLeaderboardOverview(adminCtx, { period: "weekly", rangeDays: 7 });
  eq(ovSuspended.kpis.activeRanked, 2);
  await run(`update users set status = 'active' where id = $1`, [dawit.user.id]);

  const snaps = await board.adminListLeaderboardSnapshots(adminCtx);
  assert(snaps.some((s) => s.id === snap.id));

  const hof = await board.leaderboardHallOfFame();
  assert(hof.some((s) => s.label === "Test Finals Sprint"));
  eq("email" in hof[0].topStudents[0], false, "Hall of Fame never leaks email");

  const restored = await board.adminRestoreSnapshotConfig(adminCtx, { snapshotId: snap.id });
  eq(restored.enabled, true);

  const auditPage = await board.adminLeaderboardAudit(adminCtx, { page: 1, pageSize: 20 });
  assert(auditPage.total >= 5, "audit trail records leaderboard changes");

  const del = await board.adminDeleteLeaderboardSnapshot(adminCtx, { snapshotId: snap.id });
  eq(del.deleted, true);
});

finish(t0);
