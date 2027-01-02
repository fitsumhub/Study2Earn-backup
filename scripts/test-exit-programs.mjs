/** DB-backed Exit Exam programs (`exit_exam_programs`) against an in-memory database. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-exit-programs-"));
const { check, eq, rejects, finish } = makeHarness();

const users = await import("@/server/services/users.server");
const { q1, run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const exitPrograms = await import("@/server/services/exit-programs.server");

const ctx = (user = null) => {
  resetRateLimits();
  return {
    user,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    token: null,
    origin: "http://x",
    secure: false,
  };
};

let seq = 0;
async function account(role = "student") {
  seq += 1;
  const { user } = await users.register(ctx(), {
    name: `User ${seq}`,
    email: `ep${seq}@test.et`,
    password: "correct-horse-battery",
  });
  await run(`update users set role = $2 where id = $1`, [user.id, role]);
  return { ...user, role };
}

const admin = await account("admin");
const check_ = (cond, msg) => { if (!cond) throw new Error(msg); };
const student = await account("student");
let createdId = "";

await check("exit_exam_programs table exists with RLS enabled", async () => {
  const row = await q1(
    `select relrowsecurity as rls from pg_class where relname = 'exit_exam_programs'`,
  );
  assert.ok(row, "table should exist");
  eq(row.rls, true, "RLS must be enabled");
});

await check("student cannot list or create exit exam programs", async () => {
  await rejects(() => exitPrograms.listAdminExitPrograms(ctx(student)));
  await rejects(() =>
    exitPrograms.createExitProgram(ctx(student), {
      code: "IT-EXIT",
      degree: "BSc",
      name: "Information Technology",
      category: "Computing",
      track: "Natural Science",
    }),
  );
});

await check("create forces draft status and 45 min / 20 Q defaults", async () => {
  const created = await exitPrograms.createExitProgram(ctx(admin), {
    code: "it-exit",
    degree: "BSc",
    name: "Information Technology",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Networking", "Networking", "Databases"],
  });
  createdId = created.id;
  eq(created.status, "draft");
  eq(created.code, "IT-EXIT");
  eq(created.durationMinutes, 45);
  eq(created.questionsPerExam, 20);
  eq(created.coreAreas.length, 2, "duplicates deduplicated");
});

await check("rejects duplicate codes (built-in and existing DB row)", async () => {
  await rejects(() =>
    exitPrograms.createExitProgram(ctx(admin), {
      code: "CS-EXIT",
      degree: "BSc",
      name: "Duplicate CS",
      category: "Computing",
      track: "Natural Science",
    }),
  );
  await rejects(() =>
    exitPrograms.createExitProgram(ctx(admin), {
      code: "IT-EXIT",
      degree: "BSc",
      name: "Duplicate IT",
      category: "Computing",
      track: "Natural Science",
    }),
  );
});

await check("rejects browser-local and javascript cover URLs", async () => {
  await rejects(() =>
    exitPrograms.createExitProgram(ctx(admin), {
      code: "DS-EXIT",
      degree: "BSc",
      name: "Data Science",
      category: "Computing",
      track: "Natural Science",
      coverUrl: "local:img-123",
    }),
  );
  await rejects(() =>
    exitPrograms.createExitProgram(ctx(admin), {
      code: "CYB-EXIT",
      degree: "BSc",
      name: "Cyber Security",
      category: "Computing",
      track: "Natural Science",
      coverUrl: "javascript:alert(1)",
    }),
  );
});

await check("update edits metadata while preserving omitted fields and draft status", async () => {
  const updated = await exitPrograms.updateExitProgram(ctx(admin), {
    id: createdId,
    name: "Information Technology (Updated)",
    coverUrl: "/covers/exams/exit-cs.webp",
  });
  eq(updated.name, "Information Technology (Updated)");
  eq(updated.coverUrl, "/covers/exams/exit-cs.webp");
  eq(updated.status, "draft");
  eq(updated.coreAreas.length, 2, "partial update must preserve coreAreas");
  eq(updated.degree, "BSc", "partial update must preserve degree");
  eq(updated.track, "Natural Science", "partial update must preserve track");
});

await check("partial update preserves non-default degree and track", async () => {
  const custom = await exitPrograms.createExitProgram(ctx(admin), {
    code: "SW-EXIT",
    degree: "BSW",
    name: "Social Work",
    category: "Social Sciences",
    track: "Social Science",
    durationMinutes: 60,
    questionsPerExam: 30,
    coreAreas: ["Community Practice", "Case Work"],
    coverUrl: "/covers/exams/exit-law.webp",
  });
  const renamed = await exitPrograms.updateExitProgram(ctx(admin), {
    id: custom.id,
    name: "Social Work & Welfare",
  });
  eq(renamed.degree, "BSW", "non-default degree must not reset to BSc");
  eq(renamed.track, "Social Science", "non-default track must not reset to Natural Science");
  eq(renamed.durationMinutes, 60, "durationMinutes must be preserved");
  eq(renamed.questionsPerExam, 30, "questionsPerExam must be preserved");
  eq(renamed.coreAreas.length, 2, "coreAreas must not reset to empty");
  eq(renamed.coverUrl, "/covers/exams/exit-law.webp", "undefined coverUrl must preserve cover");

  const clearedEmpty = await exitPrograms.updateExitProgram(ctx(admin), {
    id: custom.id,
    coverUrl: "",
  });
  eq(clearedEmpty.coverUrl, undefined, "empty string coverUrl must clear cover_url");

  const restoredCover = await exitPrograms.updateExitProgram(ctx(admin), {
    id: custom.id,
    coverUrl: "/covers/exams/exit-law.webp",
  });
  eq(restoredCover.coverUrl, "/covers/exams/exit-law.webp");

  const clearedNull = await exitPrograms.updateExitProgram(ctx(admin), {
    id: custom.id,
    coverUrl: null,
  });
  eq(clearedNull.coverUrl, undefined, "null coverUrl must clear cover_url");

  await exitPrograms.deleteDraftExitProgram(ctx(admin), custom.id);
});

await check("archive blocks hard delete; restore allows delete", async () => {
  const archived = await exitPrograms.setExitProgramStatus(ctx(admin), createdId, "archived");
  eq(archived.status, "archived");
  await rejects(() => exitPrograms.deleteDraftExitProgram(ctx(admin), createdId));

  const restored = await exitPrograms.setExitProgramStatus(ctx(admin), createdId, "draft");
  eq(restored.status, "draft");
  const del = await exitPrograms.deleteDraftExitProgram(ctx(admin), createdId);
  eq(del.deleted, true);
});

await check("bulk import creates drafts, drops local covers, and skips duplicates", async () => {
  const res = await exitPrograms.importLocalExitPrograms(ctx(admin), [
    {
      code: "PHARM-EXIT",
      degree: "BPharm",
      name: "Pharmacy",
      category: "Health",
      track: "Natural Science",
      coverUrl: "local:img-should-drop",
    },
    {
      code: "CS-EXIT",
      degree: "BSc",
      name: "Computer Science",
      category: "Computing",
      track: "Natural Science",
    },
  ]);
  eq(res.imported.length, 1);
  eq(res.imported[0].status, "draft");
  eq(res.imported[0].coverUrl, undefined);
  eq(res.skipped.length, 1);
  eq(res.skipped[0].code, "CS-EXIT");
});

await check("editor role (exam.manage + media.manage) can edit exit programs", async () => {
  const editor = await account("editor");
  const ddm = await exitPrograms.createExitProgram(ctx(editor), {
    code: "DDM-EXIT",
    degree: "DDM",
    name: "Dental Medicine",
    category: "Health",
    track: "Natural Science",
    durationMinutes: 45,
    questionsPerExam: 20,
    coreAreas: ["Oral Surgery"],
  });
  eq(ddm.degree, "DDM");
  const updated = await exitPrograms.updateExitProgram(ctx(editor), {
    id: ddm.id,
    code: "DENT-EXIT",
    name: "Dentistry & Oral Health",
    coreAreas: ["Oral Surgery", "Orthodontics"],
  });
  eq(updated.code, "DENT-EXIT");
  eq(updated.coreAreas.length, 2);
});

await check("students see only published programs, without staff identities", async () => {
  const draft = await exitPrograms.createExitProgram(ctx(admin), {
    code: "PUB-DRAFT",
    degree: "BSc",
    name: "Draft Only Program",
    category: "Law",
    track: "Social Science",
  });
  const publicBefore = await exitPrograms.listPublishedExitPrograms();
  check_(!publicBefore.some((p) => p.id === draft.id), "a draft must not be public");

  await exitPrograms.setExitProgramStatus(ctx(admin), draft.id, "published");
  const publicAfter = await exitPrograms.listPublishedExitPrograms();
  const shown = publicAfter.find((p) => p.id === draft.id);
  check_(shown, "a published program must be public");
  eq(shown.name, "Draft Only Program");
  check_(!("createdBy" in shown) && !("updatedBy" in shown) && !("status" in shown), "no staff fields");

  await exitPrograms.setExitProgramStatus(ctx(admin), draft.id, "archived");
  const publicArchived = await exitPrograms.listPublishedExitPrograms();
  check_(!publicArchived.some((p) => p.id === draft.id), "an archived program must leave the public list");
});

await finish();
