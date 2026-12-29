/**
 * Tests scripts/upload-seed-files.mjs against an in-memory PGlite DB + scripts/lib/fake-s3.mjs:
 *  1. Dry run writes 0 objects and 0 DB rows.
 *  2. First --apply run uploads to fake S3 and creates private files + pending draft exams.
 *  3. Second --apply run skips everything by SHA-256 (0 new uploads, 0 new DB rows).
 *  4. Simulated DB failure deletes ONLY the file it just uploaded, keeping earlier objects intact.
 *  5. Commercial textbook filenames are flagged and skipped.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.APP_SECRET = "test-secret-for-upload-seed-files-only";

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { startFakeS3 } from "./lib/fake-s3.mjs";
import { makeHarness, makeTextPdf } from "./lib/test-kit.mjs";

const t0 = Date.now();
const s3 = await startFakeS3({ bucket: "study2earn-files" });
process.env.S3_ENDPOINT = s3.url;
process.env.S3_BUCKET = "study2earn-files";
process.env.S3_REGION = "auto";
process.env.S3_ACCESS_KEY_ID = "test-access-key";
process.env.S3_SECRET_ACCESS_KEY = "test-secret-key";
process.env.S3_PATH_STYLE = "true";

const tmpDir = mkdtempSync(join(tmpdir(), "s2e-seed-upload-test-"));
const { check, eq, finish } = makeHarness();

// Create a minimal valid 1x1 PNG and a tiny valid 1-page PDF (no external fixtures committed).
const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const tinyPdf = Buffer.from(
  makeTextPdf(["AAU Sample Midterm Exam", "Question 1: State Newton's laws."], 1),
);

writeFileSync(join(tmpDir, "aau-sample-exam.pdf"), tinyPdf);
writeFileSync(join(tmpDir, "aau-sample-page.png"), tinyPng);
writeFileSync(
  join(tmpDir, "missing-metadata.pdf"),
  Buffer.from(makeTextPdf(["Unlabelled past paper"], 1)),
);
writeFileSync(join(tmpDir, "Serway_BookZZ_org_Solutions.pdf"), tinyPdf);

const { getDb, q, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const { runSeedUpload } = await import("./upload-seed-files.mjs");

try {
  await getDb();
  const reg = await users.register(
    {
      user: null,
      ip: "127.0.0.1",
      ipHash: "h",
      userAgent: "t",
      token: null,
      origin: "http://127.0.0.1",
      secure: false,
    },
    {
      name: "Upload Admin",
      email: "upload-admin@test.et",
      password: "correct-horse-battery",
    },
  );
  await run(`update users set role = 'admin' where id = $1`, [reg.user.id]);

  const manifest = {
    "aau-sample-exam.pdf": {
      title: "AAU Sample Midterm 2017",
      universitySlug: "addis-ababa-university",
      departmentSlug: "computer-science",
      courseSlug: "general-physics",
      yearStart: 2024,
      semester: "1",
      examType: "midterm",
      language: "en",
    },
    "aau-sample-page.png": {
      title: "AAU Sample Page 1",
      universitySlug: "addis-ababa-university",
      departmentSlug: "computer-science",
      courseSlug: "general-physics",
      yearStart: 2024,
      semester: "1",
      examType: "midterm",
      language: "en",
    },
  };

  await check("dry run writes nothing to fake S3 or DB and flags commercial textbook", async () => {
    const rows = await runSeedUpload({ dir: tmpDir, manifest, apply: false });
    eq(rows.find((r) => r.file === "aau-sample-exam.pdf")?.status, "new");
    eq(rows.find((r) => r.file === "aau-sample-page.png")?.status, "new");
    eq(rows.find((r) => r.file === "missing-metadata.pdf")?.status, "needs-info");
    eq(rows.find((r) => r.file === "Serway_BookZZ_org_Solutions.pdf")?.status, "flagged");
    eq(s3.store.size, 0);
    eq((await q(`select id from files`)).length, 0);
    eq((await q(`select id from exams`)).length, 0);
    // Print the verified dry-run table so output can be inspected.
    console.log("\n--- Sample local dry-run table ---");
    for (const r of rows) {
      console.log(`| ${r.file} | ${r.destination} | ${r.dbRecord} | ${r.status} | ${r.reason} |`);
    }
    console.log("---\n");
  });

  await check(
    "first apply uploads to fake S3 and creates private files + pending draft exams",
    async () => {
      const rows = await runSeedUpload({ dir: tmpDir, manifest, apply: true });
      eq(rows.find((r) => r.file === "aau-sample-exam.pdf")?.status, "new");
      eq(rows.find((r) => r.file === "aau-sample-page.png")?.status, "new");
      eq(rows.find((r) => r.file === "missing-metadata.pdf")?.status, "skipped");
      eq(rows.find((r) => r.file === "Serway_BookZZ_org_Solutions.pdf")?.status, "flagged");

      const fileRows = await q(`select id, visibility, storage_key from files`);
      const examRows = await q(`select id, verification_status, published_at from exams`);
      eq(fileRows.length, 2);
      eq(examRows.length, 2);
      assert(
        fileRows.every((f) => f.visibility === "private"),
        "files must start private",
      );
      assert(
        examRows.every((e) => e.verification_status === "pending" && e.published_at === null),
        "exams must start as unpublished pending drafts",
      );
      eq(s3.store.size, 2);
    },
  );

  await check("second apply adds nothing (SHA-256 dedupe)", async () => {
    const storeBefore = [...s3.store.keys()].sort().join(",");
    const rows = await runSeedUpload({ dir: tmpDir, manifest, apply: true });
    eq(rows.find((r) => r.file === "aau-sample-exam.pdf")?.status, "skipped");
    eq(rows.find((r) => r.file === "aau-sample-page.png")?.status, "skipped");
    eq(s3.store.size, 2);
    eq([...s3.store.keys()].sort().join(","), storeBefore);
    eq((await q(`select id from files`)).length, 2);
    eq((await q(`select id from exams`)).length, 2);
  });

  await check("DB failure after upload deletes only the newly uploaded file", async () => {
    const beforeKeys = new Set(s3.store.keys());
    const failDir = mkdtempSync(join(tmpdir(), "s2e-seed-upload-fail-"));
    try {
      const uniquePdf = Buffer.from(
        makeTextPdf(["Unique Rollback Test PDF", "Should vanish on DB error"], 1),
      );
      writeFileSync(join(failDir, "rollback-test.pdf"), uniquePdf);
      const rows = await runSeedUpload({
        dir: failDir,
        manifest: {
          "rollback-test.pdf": {
            title: "Rollback Test Exam",
            courseName: "Test Course",
            yearStart: 2025,
          },
        },
        apply: true,
        simulateDbFailure: true,
      });
      eq(rows[0].status, "failed");
      const afterKeys = new Set(s3.store.keys());
      eq(afterKeys.size, beforeKeys.size);
      for (const k of beforeKeys) {
        assert(afterKeys.has(k), `pre-existing key ${k} must remain untouched`);
      }
      eq((await q(`select id from files`)).length, 2);
      eq((await q(`select id from exams`)).length, 2);
    } finally {
      rmSync(failDir, { recursive: true, force: true });
    }
  });
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
  await s3.close();
}

finish(t0);
