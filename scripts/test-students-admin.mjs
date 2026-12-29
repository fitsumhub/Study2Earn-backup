/**
 * Students Directory & Category Management tests.
 * Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-students-admin.mjs
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-stu-"));
const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();

const users = await import("@/server/services/users.server");
const { run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const stu = await import("@/server/services/students-admin.server");
const mod = await import("@/server/services/moderation.server");

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "test-agent",
    token: who?.token ?? null,
    origin: "http://x",
    secure: false,
  };
};

let seq = 0;
async function mk(name, opts = {}) {
  seq += 1;
  const res = await users.register(ctx(null), {
    name,
    email: `stu${seq}@test.et`,
    password: "correct-horse-battery",
    university: opts.university ?? "",
    department: opts.department ?? "",
  });
  if (opts.role) {
    await run(`update users set role = $2 where id = $1`, [res.user.id, opts.role]);
    res.user.role = opts.role;
  }
  return { user: res.user, token: res.token };
}

const admin = await mk("Dir Admin", { role: "admin", university: "AAU", department: "CS" });
const editor = await mk("Dir Editor", { role: "editor" });
const top = await mk("=Top Scholar", { university: "Hawassa Test Uni", department: "Medicine" });
const zero = await mk("Zero Learner", { university: "Jimma Test Uni", department: "Law" });
const sus = await mk("Suspended User", { university: "Hawassa Test Uni", department: "CS" });

// Age welcome bonuses / timestamps so categories are deterministic
await run(`delete from xp_ledger where user_id = $1`, [zero.user.id]);
await run(`update users set created_at = now() - interval '20 days' where id = $1`, [zero.user.id]);
await run(
  `insert into xp_ledger (user_id, amount, reason, reference_id, is_withdrawable)
   values ($1, 1200, 'exam_pass', 'stu:1', true)`,
  [top.user.id],
);
await run(
  `insert into reading_days (user_id, day, seconds) values ($1, (now() at time zone 'utc')::date, 5400)`,
  [top.user.id],
);
await run(
  `insert into mock_exam_attempts (user_id, course_id, chapter_id, paper, deadline_at, score, passed, xp_reason, submitted_at)
   values ($1, 'general-physics', 'ch-1', '[]'::jsonb, now() + interval '1 hour', 88, true, null, now())`,
  [top.user.id],
);
await run(
  `update users set email_verified = true, premium_until = now() + interval '30 days' where id = $1`,
  [top.user.id],
);
await run(`update users set status = 'suspended', is_test = true where id = $1`, [sus.user.id]);
await mod.issueModerationAction(ctx(admin), {
  userId: sus.user.id,
  kind: "freeze_withdrawals",
  durationHours: 24,
  reason: "Review hold",
});
await mod.issueModerationAction(ctx(admin), {
  userId: sus.user.id,
  kind: "hide_leaderboard",
  reason: "Excluded from rankings",
});
await mod.issueModerationAction(ctx(admin), {
  userId: sus.user.id,
  kind: "strike",
  reason: "Test strike",
});

await check("RBAC: signed-out, student, and editor cannot read student directory", async () => {
  await rejects(() => stu.listStudentsDirectory(ctx(null)), "unauthenticated");
  await rejects(() => stu.listStudentsDirectory(ctx(top)), "forbidden");
  await rejects(() => stu.listStudentsDirectory(ctx(editor)), "forbidden");
  await rejects(() => stu.exportStudentsDirectoryCsv(ctx(top)), "forbidden");
});

await check("category counts and filtering match real Postgres records", async () => {
  const all = await stu.listStudentsDirectory(ctx(admin), { category: "all" });
  assert(all.total >= 5, "includes all created users plus seeded dev users");
  assert(all.counts.top_earners >= 1, "top_earners counted");
  assert(all.counts.cashout_ready >= 1, "cashout_ready counted");
  assert(all.counts.exam_takers >= 1, "exam_takers counted");
  assert(all.counts.readers >= 1, "readers counted");
  assert(all.counts.zero_xp >= 1, "zero_xp counted");
  assert(all.counts.premium >= 1, "premium counted");
  assert(all.counts.verified >= 1, "verified counted");
  assert(all.counts.suspended === 1, "suspended counted");
  assert(all.counts.test_accounts === 1, "test_accounts counted");
  assert(all.counts.restricted === 1, "restricted counted");
  assert(all.counts.flagged >= 1, "flagged counted");
  assert(all.counts.leaderboard_hidden === 1, "leaderboard_hidden counted");
  assert(all.counts.staff >= 2, "staff counted");
  assert(all.counts.missing_profile >= 1, "missing_profile counted");

  const cashOut = await stu.listStudentsDirectory(ctx(admin), { category: "cashout_ready" });
  assert(cashOut.items.some((r) => r.id === top.user.id));

  const hidden = await stu.listStudentsDirectory(ctx(admin), { category: "leaderboard_hidden" });
  eq(hidden.total, 1);
  eq(hidden.items[0].id, sus.user.id);
});

await check("university, missing profile, XP tier, sort, and pagination work accurately", async () => {
  const haw = await stu.listStudentsDirectory(ctx(admin), {
    university: "Hawassa Test Uni",
    sort: "xp_desc",
  });
  eq(haw.total, 2);
  eq(haw.items[0].id, top.user.id);

  const missingUni = await stu.listStudentsDirectory(ctx(admin), { university: "__missing__" });
  assert(missingUni.items.some((r) => r.id === editor.user.id));

  const midXp = await stu.listStudentsDirectory(ctx(admin), { xpTier: "mid" });
  assert(midXp.items.some((r) => r.id === top.user.id));

  const paged = await stu.listStudentsDirectory(ctx(admin), {
    page: 1,
    pageSize: 5,
    sort: "xp_desc",
  });
  eq(paged.items.length, 5);
  assert(paged.pageCount >= 2);
  assert(paged.topUniversities.some((u) => u.name === "Hawassa Test Uni" && u.students === 2));
});

await check("CSV export supports full filter export, selectedIds, and formula safety", async () => {
  const full = await stu.exportStudentsDirectoryCsv(ctx(admin), { category: "all" });
  assert(full.rowCount >= 5);
  assert(
    full.csv.includes("'=Top Scholar") || full.csv.includes("\"'=Top Scholar\""),
    "CSV neutralizes leading '=' formula injection",
  );
  const picked = await stu.exportStudentsDirectoryCsv(ctx(admin), {
    selectedIds: [top.user.id],
  });
  eq(picked.rowCount, 1);
});

finish(t0);
