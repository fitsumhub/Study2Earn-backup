/**
 * Uploads and file serving.
 *
 *   start    → the server checks who you are / what you may upload and hands back a signed slot
 *   (upload) → the browser PUTs the bytes to that slot (our server route in dev, a presigned
 *              bucket URL in production — so large PDFs never pass through a serverless function)
 *   finalize → the server reads what arrived, decides what it REALLY is from its bytes, inspects
 *              it (PDF: pages + text; image: re-encode to WebP and drop metadata) and only then
 *              registers it. Anything unexpected is deleted, never kept. A Cloudflare Worker reads
 *              only a PDF's first bytes and has the store copy the file into place.
 */
import { createHash, randomUUID } from "node:crypto";

import { ApiError, LIMITS, roleCan, type SessionUser } from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run } from "../db/client.server";
import { isWorkers } from "../../lib/platform/runtime";
import { enforceSharedRate } from "../security/ratelimit.server";
import { signToken, verifyToken } from "../security/tokens.server";
import { getStorage, type StorageAdapter } from "../storage/adapter.server";
import { imageSize } from "../storage/image-size.server";
import { safeFileName, sniff } from "../storage/sniff.server";
import { audit } from "./audit.server";
import { getSetting } from "./settings.server";

export type UploadPurpose =
  | "exam-pdf"
  | "exam-photo"
  | "article-image"
  | "avatar"
  | "media-image"
  | "media-pdf";

const PURPOSES: Record<
  UploadPurpose,
  { kind: "pdf" | "image"; visibility: "public" | "private"; allowed: (u: SessionUser) => boolean }
> = {
  "exam-pdf": {
    kind: "pdf",
    visibility: "private",
    allowed: (u) => roleCan(u.role, "exam.submit"),
  },
  "exam-photo": {
    kind: "image",
    visibility: "private",
    allowed: (u) => roleCan(u.role, "exam.submit"),
  },
  "article-image": {
    kind: "image",
    visibility: "private",
    allowed: (u) => roleCan(u.role, "article.write") || roleCan(u.role, "article.submit"),
  },
  avatar: { kind: "image", visibility: "public", allowed: () => true },
  "media-image": {
    kind: "image",
    visibility: "public",
    allowed: (u) => roleCan(u.role, "media.manage"),
  },
  "media-pdf": {
    kind: "pdf",
    visibility: "private",
    allowed: (u) => roleCan(u.role, "media.manage"),
  },
};

const EXT: Record<"pdf" | "image", RegExp> = {
  pdf: /\.pdf$/i,
  image: /\.(jpe?g|png|webp|gif)$/i,
};

const SLOT_TTL_SEC = 15 * 60;

export type FileInfo = {
  id: string;
  url: string;
  kind: "pdf" | "image";
  mime: string;
  name: string;
  size: number;
  width: number | null;
  height: number | null;
  pageCount: number | null;
  alt: string | null;
};

type FileRow = {
  id: string;
  storage_key: string;
  original_name: string;
  mime: string;
  size_bytes: number;
  sha256: string;
  kind: "pdf" | "image";
  visibility: "public" | "private";
  width: number | null;
  height: number | null;
  page_count: number | null;
  alt: string | null;
  uploaded_by: string | null;
};

export const fileUrl = (id: string) => `/api/files/${id}`;

function toInfo(f: FileRow): FileInfo {
  return {
    id: f.id,
    url: fileUrl(f.id),
    kind: f.kind,
    mime: f.mime,
    name: f.original_name,
    size: f.size_bytes,
    width: f.width,
    height: f.height,
    pageCount: f.page_count,
    alt: f.alt,
  };
}

type Slot = {
  id: string;
  key: string;
  kind: "pdf" | "image";
  purpose: UploadPurpose;
  uid: string;
  name: string;
  size: number;
  /** Set by uploads with their own limit (published admin files); otherwise the kind's limit. */
  maxBytes?: number;
};

// ── 1. start ────────────────────────────────────────────────────────────────

export async function startUpload(
  ctx: Ctx,
  user: SessionUser,
  input: { purpose: UploadPurpose; filename: string; size: number },
) {
  const rule = PURPOSES[input.purpose];
  if (!rule) throw new ApiError(400, "invalid_purpose", "Unknown upload type.");
  if (!rule.allowed(user))
    throw new ApiError(403, "forbidden", "You don't have permission to upload this.");
  const staff = roleCan(user.role, "media.manage");
  if (input.purpose === "exam-photo") {
    await enforceSharedRate(`upload-photo:${user.id}`, staff ? 300 : 120, 3_600_000, "uploads");
  } else {
    await enforceSharedRate(`upload:${user.id}`, staff ? 300 : 25, 3_600_000, "uploads");
  }

  const max = rule.kind === "pdf" ? LIMITS.pdfMaxBytes : LIMITS.imageMaxBytes;
  const name = safeFileName(input.filename, rule.kind === "pdf" ? "document.pdf" : "image");
  if (!EXT[rule.kind].test(name)) {
    throw new ApiError(
      400,
      "bad_extension",
      rule.kind === "pdf"
        ? "Choose a PDF file (.pdf)."
        : "Choose an image (JPG, PNG, WebP or GIF).",
    );
  }
  if (!Number.isFinite(input.size) || input.size <= 0)
    throw new ApiError(400, "empty_file", "That file is empty.");
  if (input.size > max) {
    throw new ApiError(
      413,
      "too_large",
      `That file is too large. The limit is ${Math.round(max / 1048576)} MB.`,
    );
  }

  const storage = getStorage();
  const id = randomUUID();
  const key = `incoming/${id}`;
  const slot: Slot = {
    id,
    key,
    kind: rule.kind,
    purpose: input.purpose,
    uid: user.id,
    name,
    size: input.size,
  };
  const token = signToken("upload", slot, SLOT_TTL_SEC);
  const target = await storage.uploadTarget(key, {
    expiresSec: SLOT_TTL_SEC,
    origin: ctx.origin,
    token,
  });
  return {
    token,
    uploadUrl: target.url,
    method: "PUT" as const,
    maxBytes: max,
    driver: storage.kind,
  };
}

// ── 2. receive (local driver only) ──────────────────────────────────────────

export async function receiveLocalUpload(
  ctx: Ctx,
  token: string,
  body: ReadableStream<Uint8Array> | null,
  declaredLength?: number | null,
) {
  const user = ctx.user;
  if (!user) throw new ApiError(401, "unauthenticated", "Please sign in to upload.");
  const slot = verifyToken<Slot>("upload", token);
  if (!slot || slot.uid !== user.id)
    throw new ApiError(403, "bad_token", "This upload link is invalid or has expired.");
  const storage = getStorage();
  // Duck-typed on purpose (see StorageAdapter.putStream).
  if (storage.kind !== "local" || typeof storage.putStream !== "function") {
    throw new ApiError(400, "not_local", "Uploads go directly to storage.");
  }
  if (!body) throw new ApiError(400, "empty_file", "No file was sent.");
  const max = slot.maxBytes ?? (slot.kind === "pdf" ? LIMITS.pdfMaxBytes : LIMITS.imageMaxBytes);
  if (declaredLength != null && Number.isFinite(declaredLength) && declaredLength > max) {
    throw new ApiError(
      413,
      "too_large",
      `That file is too large. The limit is ${Math.round(max / 1048576)} MB.`,
    );
  }
  const size = await storage.putStream(slot.key, body, max);
  return { size };
}

// ── 3. finalize ─────────────────────────────────────────────────────────────

async function readPdf(bytes: Uint8Array): Promise<{ pages: number; excerpt: string | null }> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as typeof import("pdfjs-dist");
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes), // pdf.js detaches the buffer it is given
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
  });
  const timer = setTimeout(() => void task.destroy(), 20_000);
  try {
    const doc = await task.promise;
    let text = "";
    for (let i = 1; i <= Math.min(2, doc.numPages); i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      text += tc.items.map((it) => ("str" in it ? it.str : "")).join(" ") + "\n";
    }
    const pages = doc.numPages;
    await doc.destroy();
    // Scanned papers usually carry only a scanner watermark; that is noise, not content.
    const cleaned = text.replace(/camscanner|scanned with|scanned by|adobe scan|\s+/gi, " ").trim();
    return { pages, excerpt: cleaned.length >= 80 ? cleaned.slice(0, 2000) : null };
  } finally {
    clearTimeout(timer);
  }
}

async function processImage(
  bytes: Uint8Array,
): Promise<{ data: Uint8Array; width: number; height: number; reencoded: boolean }> {
  if (isWorkers()) {
    // sharp can't run in a Worker. The browser has already resized and re-encoded the picture
    // (which drops its metadata); here only its size is read, from the header.
    const size = imageSize(bytes);
    if (!size || Math.max(size.width, size.height) > 4096) throw new Error("unreadable or too big");
    return { data: bytes, ...size, reencoded: false };
  }
  const sharp = (await import("sharp")).default;
  const out = await sharp(Buffer.from(bytes), { failOn: "error", limitInputPixels: 60_000_000 })
    .rotate() // honour EXIF orientation, then drop all metadata (GPS etc.)
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const data = new Uint8Array(out.data);
  return { data, width: out.info.width, height: out.info.height, reencoded: true };
}

/** What arrived in a slot, once checked, and how to put it in its final place. */
type Received = {
  size: number;
  /** sha256 of the stored bytes; for a file a Worker never reads in full, the store's own tag. */
  fingerprint: string;
  mime: string;
  ext: string;
  width: number | null;
  height: number | null;
  pageCount: number | null;
  excerpt: string | null;
  store(key: string): Promise<void>;
};

type Reject = (code: string, message: string) => Promise<never>;

const MISSING = "The file didn't arrive (or was too large). Please try again.";

function identify(slot: Slot, head: Uint8Array, reject: Reject) {
  const seen = sniff(head);
  if (!seen)
    return reject(
      "bad_type",
      "That file type isn't allowed. Upload a PDF, or a JPG, PNG, WebP or GIF image.",
    );
  if (seen.kind !== slot.kind) {
    return reject(
      "wrong_type",
      slot.kind === "pdf" ? "That isn't a PDF file." : "That isn't an image file.",
    );
  }
  return seen;
}

/** A PDF on Cloudflare: only its first bytes are read, and the store does the copying. */
async function receiveInPlace(
  storage: StorageAdapter,
  slot: Slot,
  pages: number | null,
  reject: Reject,
): Promise<Received> {
  const found = await storage.peek(slot.key, 1024);
  if (!found || found.size > LIMITS.pdfMaxBytes) return reject("upload_missing", MISSING);
  const seen = await identify(slot, found.bytes, reject);
  const tag = found.etag.replace(/^W\/|"/g, "");
  return {
    size: found.size,
    // Without a tag nothing may be taken for a copy of anything else.
    fingerprint: tag ? `etag:${tag}:${found.size}` : `upload:${slot.id}`,
    mime: seen.mime,
    ext: seen.ext,
    width: null,
    height: null,
    // pdf.js needs far more CPU than a Worker allows. The browser counted the pages (and refused
    // locked or damaged files) before uploading.
    pageCount: pages,
    excerpt: null,
    store: (key) => storage.copy(slot.key, key, seen.mime, found.etag || undefined),
  };
}

/** Read the whole file, so it can be opened (PDF) or measured and re-encoded (picture). */
async function receiveWhole(
  storage: StorageAdapter,
  slot: Slot,
  reject: Reject,
): Promise<Received> {
  const max = slot.kind === "pdf" ? LIMITS.pdfMaxBytes : LIMITS.imageMaxBytes;
  const raw = await storage.getBytes(slot.key, max);
  if (!raw) return reject("upload_missing", MISSING);
  const seen = await identify(slot, raw, reject);

  let data: Uint8Array = raw;
  let mime = seen.mime;
  let ext = seen.ext;
  let width: number | null = null;
  let height: number | null = null;
  let pageCount: number | null = null;
  let excerpt: string | null = null;

  if (slot.kind === "pdf") {
    try {
      const info = await readPdf(raw);
      pageCount = info.pages;
      excerpt = info.excerpt;
    } catch (e) {
      const why =
        (e as Error)?.name === "PasswordException"
          ? "It is password-protected."
          : "It looks damaged.";
      return reject("bad_pdf", `We couldn't read that PDF. ${why}`);
    }
    if (pageCount! < 1) return reject("bad_pdf", "That PDF has no pages.");
  } else {
    try {
      const img = await processImage(raw);
      data = img.data;
      width = img.width;
      height = img.height;
      if (img.reencoded) {
        mime = "image/webp";
        ext = "webp";
      }
    } catch {
      return reject("bad_image", "We couldn't read that image. Try saving it again as JPG or PNG.");
    }
  }

  return {
    size: data.byteLength,
    fingerprint: createHash("sha256").update(data).digest("hex"),
    mime,
    ext,
    width,
    height,
    pageCount,
    excerpt,
    store: (key) => storage.put(key, data, mime),
  };
}

export async function finalizeUpload(
  ctx: Ctx,
  user: SessionUser,
  input: { token: string; alt?: string | null; pages?: number | null },
): Promise<FileInfo> {
  const slot = verifyToken<Slot>("upload", input.token);
  if (!slot || slot.uid !== user.id)
    throw new ApiError(403, "bad_token", "This upload link is invalid or has expired.");
  const rule = PURPOSES[slot.purpose];
  if (!rule) throw new ApiError(400, "invalid_purpose", "Unknown upload type.");

  // Idempotent: a retried finalize returns the same file.
  const done = await q1<FileRow>(`select * from files where id = $1`, [slot.id]);
  if (done) return toInfo(done);

  const storage = getStorage();
  const reject: Reject = async (code, message) => {
    await storage.delete(slot.key).catch(() => {});
    throw new ApiError(400, code, message);
  };
  const file =
    slot.kind === "pdf" && isWorkers()
      ? await receiveInPlace(storage, slot, input.pages ?? null, reject)
      : await receiveWhole(storage, slot, reject);

  // This user already stored identical content → reuse it instead of storing a second copy. Never
  // someone else's file, even a public one: attaching an upload (a past paper) requires owning it,
  // so they would be refused their own upload instead of being told the paper already exists.
  const dupe = await q1<FileRow>(
    `select * from files where sha256 = $1 and kind = $2 and uploaded_by = $3
      order by (visibility = 'public') desc, created_at limit 1`,
    [file.fingerprint, slot.kind, user.id],
  );
  if (dupe) {
    await storage.delete(slot.key).catch(() => {});
    if (input.alt && !dupe.alt && slot.kind === "image")
      await run(`update files set alt = $2 where id = $1`, [dupe.id, input.alt.slice(0, 200)]);
    return toInfo(dupe);
  }

  const now = new Date();
  const finalKey = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${slot.id}.${file.ext}`;
  await file.store(finalKey);
  await storage.delete(slot.key).catch(() => {});

  const displayName =
    slot.kind === "image" ? `${slot.name.replace(/\.[^.]+$/, "")}.${file.ext}` : slot.name;
  const row = await q1<FileRow>(
    `insert into files (id, storage_key, original_name, mime, size_bytes, sha256, kind, visibility, width, height, page_count, text_excerpt, alt, uploaded_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning *`,
    [
      slot.id,
      finalKey,
      displayName,
      file.mime,
      file.size,
      file.fingerprint,
      slot.kind,
      rule.visibility,
      file.width,
      file.height,
      file.pageCount,
      file.excerpt,
      input.alt ? String(input.alt).slice(0, 200) : null,
      user.id,
    ],
  );
  if (roleCan(user.role, "media.manage")) {
    await audit(
      ctx,
      "file.upload",
      { type: "file", id: slot.id },
      `${slot.purpose}: ${displayName}`,
    );
  }
  return toInfo(row!);
}

// ── Serving ─────────────────────────────────────────────────────────────────

export async function getFile(id: string): Promise<FileRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return q1<FileRow>(`select * from files where id = $1`, [id]);
}

const REVIEWERS = ["media.manage", "submissions.review", "exam.manage", "article.manage"] as const;

export type FileAccess =
  | { allowed: true; shared: boolean }
  | { allowed: false; status: 404 | 403; code: string; message: string };

/**
 * Who may fetch this file?  Public files: anyone (premium-gated exam PDFs: premium members).
 * Private files (pending submissions, drafts): the uploader and staff who review them.
 * Everyone else gets a plain 404 so private uploads can't even be probed for.
 */
export async function checkFileAccess(user: SessionUser | null, f: FileRow): Promise<FileAccess> {
  const isOwner = !!user && f.uploaded_by === user.id;
  const isReviewer = !!user && REVIEWERS.some((p) => roleCan(user.role, p));
  if (f.visibility === "private" && !isOwner && !isReviewer) {
    return { allowed: false, status: 404, code: "not_found", message: "File not found." };
  }
  const gated = await isPremiumGated(f);
  if (gated && !isReviewer && (await getSetting("features")).premiumEnabled && !user?.premium) {
    return {
      allowed: false,
      status: 403,
      code: "premium_required",
      message: "This paper is part of Study2Earn Premium.",
    };
  }
  // Only anonymous-safe responses may sit in a shared (CDN) cache.
  return { allowed: true, shared: f.visibility === "public" && !gated };
}

async function isPremiumGated(f: FileRow) {
  return !!(await q1(
    `select 1 as x from exams
      where (file_id = $1 or answer_file_id = $1 or $1 = any(extra_file_ids) or $1 = any(answer_extra_file_ids))
        and access_tier = 'premium' and deleted_at is null limit 1`,
    [f.id],
  ));
}

/** Mark files public once the thing that uses them is published / verified. */
export async function publishFiles(ids: Array<string | null | undefined>) {
  const real = ids.filter((x): x is string => !!x);
  if (!real.length) return;
  await run(
    `update files set visibility = 'public' where id = any($1::uuid[]) and visibility <> 'public'`,
    [real],
  );
}

/** Take files back to private (exam rejected / archived). */
export async function unpublishFiles(ids: Array<string | null | undefined>) {
  const real = ids.filter((x): x is string => !!x);
  if (!real.length) return;
  await run(
    `update files set visibility = 'private' where id = any($1::uuid[]) and visibility <> 'private'`,
    [real],
  );
}

/** Ids of /api/files/<uuid> images referenced inside article HTML. */
export function fileIdsInHtml(html: string): string[] {
  const ids = new Set<string>();
  for (const m of html.matchAll(
    /\/api\/files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi,
  ))
    ids.add(m[1].toLowerCase());
  return [...ids];
}

export async function deleteFile(ctx: Ctx, id: string) {
  const f = await getFile(id);
  if (!f) throw new ApiError(404, "not_found", "File not found.");
  const used = await q1<{ n: number }>(
    `select (select count(*) from exams where (file_id = $1 or answer_file_id = $1 or $1 = any(extra_file_ids) or $1 = any(answer_extra_file_ids)) and deleted_at is null)
          + (select count(*) from articles where cover_file_id = $1 and deleted_at is null) as n`,
    [id],
  );
  if (Number(used?.n ?? 0) > 0) {
    throw new ApiError(
      409,
      "in_use",
      "This file is still used by an exam or an article. Remove it from there first.",
    );
  }
  await run(`delete from files where id = $1`, [id]);
  await getStorage()
    .delete(f.storage_key)
    .catch((e) => console.error("[files] storage delete failed:", (e as Error).message));
  await audit(ctx, "file.delete", { type: "file", id }, f.original_name);
}

export async function sweepIncoming() {
  return getStorage().sweepIncoming(24 * 3_600_000);
}
