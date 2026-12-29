/**
 * Safe, reusable uploader for Study2Earn past-exam files (PDFs & images) into R2 (`study2earn-files`)
 * and Supabase Postgres (`files` + `exams` tables).
 *
 * Reuses the app's own upload/validation pipeline (`startUpload`, `finalizeUpload`, `getStorage()`).
 *
 * Safety defaults:
 * - Defaults to DRY RUN. Pass `--apply` only after reviewing the dry-run table.
 * - Skips files already present in `files` by comparing SHA-256 (even across runs).
 * - Creates new `files` rows as `visibility = 'private'` and new `exams` rows as unpublished drafts
 *   (`verification_status = 'pending'`, `published_at = null`). Never publishes automatically.
 * - Flags commercial/pirated textbooks or manuals and skips them unless explicitly approved in manifest.
 * - If any DB step fails after a file was stored, deletes ONLY the exact key it just uploaded.
 * - Never prints secrets and never runs the sample past-exams seed.
 *
 * Usage:
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/upload-seed-files.mjs [--dir <path>] [--manifest <file.json>] [--apply]
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";

import { slugify } from "../src/lib/platform/text.ts";
import { getDb, q1, run } from "../src/server/db/client.server.ts";
import { finalizeUpload, startUpload } from "../src/server/services/files.server.ts";
import { verifyToken } from "../src/server/security/tokens.server.ts";
import { getStorage } from "../src/server/storage/adapter.server.ts";
import { sniff } from "../src/server/storage/sniff.server.ts";

const ARGS = process.argv.slice(2);
const argVal = (flag) => {
  const i = ARGS.indexOf(flag);
  return i >= 0 ? ARGS[i + 1] : undefined;
};

export const COMMERCIAL_PATTERNS = [
  /bookzz/i,
  /z-?lib/i,
  /libgen/i,
  /pdfdrive/i,
  /instructor/i,
  /solution[_\s-]*manual/i,
  /student[_\s-]*solut/i,
  /\bhurley\b/i,
  /\bserway\b/i,
  /\bjewett\b/i,
  /\bpearson\b/i,
  /\bcengage\b/i,
  /\bmcgraw/i,
  /\bwiley\b/i,
  /sample-textbook/i,
];

export function flagCommercialFile(filename) {
  for (const re of COMMERCIAL_PATTERNS) {
    if (re.test(filename)) return `Matches commercial/restricted pattern (${re.source})`;
  }
  return null;
}

function listFilesRecursive(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRecursive(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort();
}

function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Match files.server.ts processImage() so duplicate images are detected before uploading again. */
async function candidateSha256s(bytes, kind) {
  const shas = [sha256Hex(bytes)];
  if (kind === "image") {
    try {
      const sharp = (await import("sharp")).default;
      const out = await sharp(Buffer.from(bytes), { failOn: "error", limitInputPixels: 60_000_000 })
        .rotate()
        .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const processedSha = sha256Hex(new Uint8Array(out));
      if (processedSha !== shas[0]) shas.push(processedSha);
    } catch {
      // Unreadable image will be rejected by finalizeUpload() validation.
    }
  }
  return shas;
}

function formatBytes(n) {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

async function resolveAdminUser(db) {
  const r = await db.query(
    `select id, email, name, role from users where role in ('superadmin','admin') order by created_at asc limit 1`,
  );
  if (r.rows[0]) return r.rows[0];
  throw new Error(
    "No admin user found in the database. Create or promote an admin before uploading.",
  );
}

/**
 * Core runner exported so automated tests can exercise dry-run, apply, idempotency, and rollback.
 */
export async function runSeedUpload({
  dir,
  manifest = {},
  apply = false,
  allowFlagged = false,
  simulateDbFailure = false,
} = {}) {
  const targetDir = resolve(dir ?? "C:\\Users\\ROG\\seed-files");
  if (!existsSync(targetDir)) {
    throw new Error(`Folder not found: ${targetDir}`);
  }
  const db = await getDb();
  const storage = getStorage();
  const admin = apply ? await resolveAdminUser(db) : null;
  const ctx = {
    user: admin,
    ip: "127.0.0.1",
    ipHash: "cli-upload",
    userAgent: "upload-seed-files-cli",
    token: null,
    origin: "http://127.0.0.1",
    secure: false,
  };

  const files = listFilesRecursive(targetDir);
  const results = [];
  const seenRunShas = new Set();

  for (const filePath of files) {
    const name = basename(filePath);
    const bytes = new Uint8Array(readFileSync(filePath));
    const size = statSync(filePath).size;
    const seen = sniff(bytes.subarray(0, 1024));
    const ext = extname(name).toLowerCase();
    const kind = seen?.kind ?? (ext === ".pdf" ? "pdf" : "unsupported");
    const shas =
      kind === "pdf" || kind === "image" ? await candidateSha256s(bytes, kind) : [sha256Hex(bytes)];
    const sha = shas[shas.length - 1];
    const entry = manifest[name] ?? null;
    const flaggedReason = flagCommercialFile(name);

    const baseRow = {
      file: name,
      kind,
      size: formatBytes(size),
      sha12: sha.slice(0, 12),
      destination:
        kind === "pdf" || kind === "image"
          ? `R2 (${storage.kind}): YYYY/MM/<uuid>.${seen?.ext ?? ext.replace(/^\./, "")}`
          : "none",
      dbRecord: entry ? `exams draft: ${entry.title}` : "files (draft; missing exam metadata)",
      status: "new",
      reason: "",
    };

    if (kind === "unsupported") {
      results.push({
        ...baseRow,
        status: "skipped",
        reason: "Unsupported file type (sniff failed)",
      });
      continue;
    }

    if (flaggedReason && !allowFlagged && !entry?.confirmedRights) {
      results.push({ ...baseRow, status: "flagged", reason: flaggedReason });
      continue;
    }

    // Check DB first by SHA-256 (raw + sharp-processed WebP for images) + in-run duplicate detection.
    const existing = await q1(
      `select id, storage_key, original_name from files where sha256 = any($1::text[]) and kind = $2 limit 1`,
      [shas, kind],
    );
    if (existing || shas.some((s) => seenRunShas.has(`${kind}:${s}`))) {
      results.push({
        ...baseRow,
        destination: existing ? existing.storage_key : "(duplicate in batch)",
        dbRecord: existing ? `existing file ${existing.id}` : "duplicate skipped",
        status: "skipped",
        reason: existing ? "SHA-256 already in files table" : "Duplicate SHA-256 in this folder",
      });
      continue;
    }

    // Never guess missing exam metadata: require manifest confirmation for exam record creation.
    if (!entry) {
      baseRow.reason = "Missing metadata (course, year, university, type) — ask before applying";
    }

    if (!apply) {
      for (const s of shas) seenRunShas.add(`${kind}:${s}`);
      results.push({ ...baseRow, status: entry ? "new" : "needs-info" });
      continue;
    }

    if (!entry) {
      results.push({ ...baseRow, status: "skipped", reason: "Missing required manifest metadata" });
      continue;
    }

    // Real upload using the app's own startUpload -> PUT -> finalizeUpload flow.
    const purpose = kind === "pdf" ? "exam-pdf" : "exam-photo";
    const slot = await startUpload(ctx, admin, { purpose, filename: name, size });
    const decodedSlot = verifyToken("upload", slot.token);
    if (!decodedSlot?.id || !decodedSlot?.key) {
      throw new Error("Could not resolve upload slot metadata from token");
    }
    const uploadedKeysThisFile = [];
    let fileInfo = null;
    let createdNewFile = false;
    const finalizeStart = new Date();
    try {
      // Write raw bytes to the signed incoming slot key using presigned PUT (S3/R2) or local adapter.
      if (storage.kind === "s3") {
        const putRes = await fetch(slot.uploadUrl, {
          method: "PUT",
          headers: { "content-type": seen?.mime ?? "application/octet-stream" },
          body: bytes,
        });
        if (!putRes.ok) throw new Error(`Bucket PUT failed (${putRes.status})`);
        uploadedKeysThisFile.push(decodedSlot.key);
      } else {
        await storage.put(decodedSlot.key, bytes, seen?.mime ?? "application/octet-stream");
        uploadedKeysThisFile.push(decodedSlot.key);
      }

      fileInfo = await finalizeUpload(ctx, admin, {
        token: slot.token,
        alt: entry.alt ?? null,
      });
      createdNewFile = fileInfo.id === decodedSlot.id;
      if (createdNewFile) {
        const storedRow = await q1(`select storage_key from files where id = $1`, [fileInfo.id]);
        if (storedRow?.storage_key) uploadedKeysThisFile.push(storedRow.storage_key);
      } else {
        // Defense-in-depth: finalizeUpload matched an already-existing file row for this admin.
        for (const s of shas) seenRunShas.add(`${kind}:${s}`);
        results.push({
          ...baseRow,
          dbRecord: `existing file ${fileInfo.id}`,
          status: "skipped",
          reason: "Matched existing file during finalizeUpload deduplication",
        });
        continue;
      }

      if (simulateDbFailure) {
        throw new Error("Simulated DB failure after file upload");
      }

      // Ensure draft exam row is inserted with verification_status = 'pending' and published_at = null.
      const slug =
        entry.slug ??
        `${slugify(entry.universitySlug || "uni", 16)}-${slugify(entry.courseSlug || entry.courseName || name, 40)}-${entry.yearStart || "nd"}-${randomUUID().slice(0, 6)}`;
      const uniRow = entry.universitySlug
        ? await q1(`select id from universities where slug = $1 limit 1`, [entry.universitySlug])
        : null;
      const deptRow = entry.departmentSlug
        ? await q1(`select id, faculty_id from departments where slug = $1 limit 1`, [
            entry.departmentSlug,
          ])
        : null;
      const courseRow = entry.courseSlug
        ? await q1(`select id, name, code from courses where slug = $1 limit 1`, [entry.courseSlug])
        : null;

      await run(
        `insert into exams (
           slug, title, university_id, faculty_id, department_id, course_id, course_name, course_code,
           year_start, semester, exam_type, language, description,
           file_id, page_count, access_tier, verification_status, published_at,
           submitted_by, uploader_name
         ) values (
           $1,$2,$3,$4,$5,$6,$7,$8,
           $9,$10,$11,$12,$13,
           $14,$15,'free','pending',null,
           $16,$17
         )`,
        [
          slug,
          entry.title,
          uniRow?.id ?? null,
          deptRow?.faculty_id ?? null,
          deptRow?.id ?? null,
          courseRow?.id ?? null,
          courseRow?.name ?? entry.courseName ?? name,
          courseRow?.code ?? entry.courseCode ?? null,
          Number(entry.yearStart) || 2025,
          entry.semester ?? "unspecified",
          entry.examType ?? "final",
          entry.language ?? "en",
          entry.description ?? null,
          fileInfo.id,
          fileInfo.pageCount ?? null,
          admin.id,
          admin.name,
        ],
      );

      for (const s of shas) seenRunShas.add(`${kind}:${s}`);
      const storedRow = await q1(`select storage_key from files where id = $1`, [fileInfo.id]);
      results.push({
        ...baseRow,
        destination: storedRow?.storage_key ?? baseRow.destination,
        dbRecord: `draft exam ${slug} (pending)`,
        status: "new",
        reason: "Uploaded as unpublished draft",
      });
    } catch (err) {
      // Roll back ONLY the row and key(s) created for this failing item — never touch pre-existing files.
      if (createdNewFile && fileInfo?.id) {
        await run(`delete from files where id = $1`, [fileInfo.id]).catch(() => {});
      }
      if (!fileInfo) {
        const y = finalizeStart.getUTCFullYear();
        const m = String(finalizeStart.getUTCMonth() + 1).padStart(2, "0");
        const exts = new Set([seen?.ext, kind === "image" ? "webp" : undefined].filter(Boolean));
        const rowCheck = await q1(`select id from files where id = $1`, [decodedSlot.id]).catch(
          () => null,
        );
        if (!rowCheck) {
          for (const e of exts) uploadedKeysThisFile.push(`${y}/${m}/${decodedSlot.id}.${e}`);
        }
      }
      for (const k of new Set(uploadedKeysThisFile)) {
        await storage.delete(k).catch(() => {});
      }
      results.push({
        ...baseRow,
        status: "failed",
        reason: `${err instanceof Error ? err.message : String(err)} (rolled back uploaded object)`,
      });
    }
  }

  return results;
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? "").replace(/\\/g, "/")}`) {
  const dir = argVal("--dir") ?? "C:\\Users\\ROG\\seed-files";
  const manifestPath = argVal("--manifest");
  const apply = ARGS.includes("--apply");
  const allowFlagged = ARGS.includes("--allow-flagged");
  const manifest = manifestPath ? JSON.parse(readFileSync(resolve(manifestPath), "utf8")) : {};

  console.log(`Mode: ${apply ? "APPLY (uploads + draft DB rows)" : "DRY RUN (no writes)"}`);
  const rows = await runSeedUpload({ dir, manifest, apply, allowFlagged });
  console.log("| File | Type | Size | SHA-256 | Destination | Database Record | Status | Note |");
  console.log("| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |");
  for (const r of rows) {
    console.log(
      `| ${r.file} | ${r.kind} | ${r.size} | \`${r.sha12}\` | ${r.destination} | ${r.dbRecord} | ${r.status} | ${r.reason} |`,
    );
  }
}
