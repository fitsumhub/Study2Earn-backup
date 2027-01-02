/** The published copy of admin-managed sections, and the files that go with it. */
import { randomUUID } from "node:crypto";

import { ethiopianBanks } from "../../lib/ethiopian-banks";
import { getCachedChapterQuestions, loadCourseExamBank } from "../../lib/exam-banks/loader";
import { sanitizeCustomCourseMeta, sanitizeExamListForPublic } from "../../lib/custom-courses";
import { isDefaultLive } from "../../lib/exam-access";
import { examCourses, isBuiltInChapter } from "../../lib/exam-data";
import {
  isSafeCourseCoverUrl,
  sanitizeMockCourseConfig,
  validateMockCourseInput,
  type MockCourseConfig,
} from "../../lib/mock-courses";
import {
  findNewlyPublishedBlockedExams,
  isTemplateQuestion,
  validateExamSettings,
  type QualityExamInput,
} from "../../lib/exam-quality";
import { LIBRARY_EXTENSIONS, LIBRARY_MAX_BYTES, mimeOfExt } from "../../lib/library-upload";
import { ApiError, roleCan } from "../../lib/platform/constants";
import { SHARED_FILE_PREFIX, SLICE_IDS } from "../../lib/publish-keys";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { q, q1, run, tx, type Db } from "../db/client.server";
import { signToken, verifyToken } from "../security/tokens.server";
import { getStorage } from "../storage/adapter.server";
import { audit } from "./audit.server";
import { cached, invalidateCache } from "./cache.server";
import { assertConsoleOpen } from "./console-access.server";

export type Published = Record<string, { value: string; revision: number }>;

const MAX_SLICE_CHARS = 6_000_000;
/** Types a browser could run as a page are never stored, whatever the registry says. */
const ACTIVE = new Set(["svg", "html", "htm", "xhtml", "xml", "js", "mjs"]);

const KNOWN_BANK_IDS = new Set(ethiopianBanks.map((b) => b.id));
const PAYMENT_SLICE_IDS = new Set(["admin.settings", "rewards-control"]);
/** What `academics.manage` may publish without full settings access. */
const ACADEMIC_SLICE_IDS = new Set([
  "library",
  "library-deleted",
  "categories",
  "admin.content",
  "admin.exams",
  "model-exams",
  "mock-courses",
]);
const PAYMENT_SETTINGS_KEYS = new Set([
  "withdrawalsEnabled",
  "usdtWithdrawalsEnabled",
  "enabledBanks",
]);
const PAYMENT_RATE_KEYS = new Set([
  "xpPerEtb",
  "etbPerUsdt",
  "minWithdrawalEtb",
  "maxWithdrawalEtb",
  "minWithdrawalUsdt",
  "maxWithdrawalUsdt",
  "monthlyBudgetEtb",
]);

function parsePlainObj(raw: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "bad_section", `Invalid JSON for ${label}.`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "bad_section", `Expected an object for ${label}.`);
  }
  return parsed as Record<string, unknown>;
}

/**
 * Restrict `payment_manager` updates strictly to payout channel toggles and withdrawal rates/limits.
 * Rejects edits to any existing non-payment field, drops any new non-payment key, and validates types.
 */
function scopePaymentSlice(
  sliceId: string,
  prev: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const allowedKeys = sliceId === "admin.settings" ? PAYMENT_SETTINGS_KEYS : PAYMENT_RATE_KEYS;
  for (const key of Object.keys(prev)) {
    if (!allowedKeys.has(key) && key in incoming) {
      if (JSON.stringify(prev[key]) !== JSON.stringify(incoming[key])) {
        throw new ApiError(
          403,
          "forbidden",
          `Payment managers cannot change non-payment setting "${key}".`,
        );
      }
    }
  }
  const merged: Record<string, unknown> = { ...prev };
  if (sliceId === "admin.settings") {
    if ("withdrawalsEnabled" in incoming) {
      if (typeof incoming.withdrawalsEnabled !== "boolean") {
        throw new ApiError(400, "bad_setting", "withdrawalsEnabled must be true or false.");
      }
      merged.withdrawalsEnabled = incoming.withdrawalsEnabled;
    }
    if ("usdtWithdrawalsEnabled" in incoming) {
      if (typeof incoming.usdtWithdrawalsEnabled !== "boolean") {
        throw new ApiError(400, "bad_setting", "usdtWithdrawalsEnabled must be true or false.");
      }
      merged.usdtWithdrawalsEnabled = incoming.usdtWithdrawalsEnabled;
    }
    if ("enabledBanks" in incoming) {
      if (
        !Array.isArray(incoming.enabledBanks) ||
        incoming.enabledBanks.some((b) => typeof b !== "string" || !KNOWN_BANK_IDS.has(b))
      ) {
        throw new ApiError(400, "bad_setting", "enabledBanks contains an unknown bank id.");
      }
      merged.enabledBanks = [...new Set(incoming.enabledBanks)];
    }
  } else {
    for (const key of PAYMENT_RATE_KEYS) {
      if (!(key in incoming)) continue;
      const n = Number(incoming[key]);
      if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) {
        throw new ApiError(400, "bad_setting", `${key} must be a positive number.`);
      }
      merged[key] = n;
    }
    const minEtb = Number(merged.minWithdrawalEtb);
    const maxEtb = Number(merged.maxWithdrawalEtb);
    if (Number.isFinite(minEtb) && Number.isFinite(maxEtb) && maxEtb < minEtb) {
      throw new ApiError(400, "bad_setting", "maxWithdrawalEtb must be >= minWithdrawalEtb.");
    }
    const minUsdt = Number(merged.minWithdrawalUsdt);
    const maxUsdt = Number(merged.maxWithdrawalUsdt);
    if (Number.isFinite(minUsdt) && Number.isFinite(maxUsdt) && maxUsdt < minUsdt) {
      throw new ApiError(400, "bad_setting", "maxWithdrawalUsdt must be >= minWithdrawalUsdt.");
    }
  }
  return merged;
}

/**
 * Default baseline matching `buildDefaultAdminExams()` (the built-in live chapters, by course and
 * chapter). Used only when `published_state['admin.exams']` is missing or empty so existing live
 * default exams are not flagged as newly published on an admin's first save.
 */
function defaultPublishedExamBaseline(): Map<string, { published: boolean }> {
  const map = new Map<string, { published: boolean }>();
  let index = 0;
  for (const course of examCourses) {
    for (const chapter of course.chapters) {
      map.set(`EX-${1000 + index}`, { published: isDefaultLive(course.id, chapter.id) });
      index += 1;
    }
  }
  return map;
}

/**
 * Validate newly-published exams against shared quality rules before writing `admin.exams`.
 * Compares by stable exam `id`. Already-live exams are never blocked or unpublished.
 */
async function assertNewPublishedExamsValid(db: Db, rawIncoming: string): Promise<void> {
  let incoming: unknown;
  try {
    incoming = JSON.parse(rawIncoming);
  } catch {
    throw new ApiError(400, "bad_section", "Invalid JSON for admin.exams.");
  }
  if (!Array.isArray(incoming)) {
    throw new ApiError(400, "bad_section", "Expected an array for admin.exams.");
  }

  const cur = await db.query<{ value: { json: string } }>(
    `select value from published_state where key = 'admin.exams'`,
  );

  let baselineById: Map<string, { published?: boolean }>;
  const prevRaw = cur.rows[0]?.value?.json;
  let prevList: unknown = null;
  if (typeof prevRaw === "string" && prevRaw.trim().length > 0) {
    try {
      prevList = JSON.parse(prevRaw);
    } catch {
      prevList = null;
    }
  }

  if (Array.isArray(prevList) && prevList.length > 0) {
    baselineById = new Map();
    for (const item of prevList) {
      if (item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string") {
        baselineById.set((item as { id: string }).id, {
          published: (item as { published?: unknown }).published === true,
        });
      }
    }
  } else {
    baselineById = defaultPublishedExamBaseline();
  }

  // When an exam still holds an empty or placeholder-only seed bank AND its course/chapter has a
  // real curated server bank (what students actually take), validate against that real bank.
  const effectiveIncoming: QualityExamInput[] = [];
  for (const raw of incoming as (QualityExamInput & { courseId?: string; chapterId?: string })[]) {
    if (!raw || typeof raw !== "object") continue;
    const prev = typeof raw.id === "string" ? baselineById.get(raw.id) : undefined;
    const isNewPublish = raw.published === true && prev?.published !== true;
    const bank = Array.isArray(raw.questionBank) ? raw.questionBank : [];
    const placeholderOnly = bank.length === 0 || bank.every((q) => isTemplateQuestion(q));
    if (
      isNewPublish &&
      placeholderOnly &&
      raw.courseId &&
      raw.chapterId &&
      isBuiltInChapter(raw.courseId, raw.chapterId)
    ) {
      await loadCourseExamBank(raw.courseId);
      const curated = getCachedChapterQuestions(raw.courseId, raw.chapterId);
      if (curated && curated.length > 0) {
        effectiveIncoming.push({ ...raw, questionBank: curated });
        continue;
      }
    }
    effectiveIncoming.push(raw);
  }

  // Validate numeric rules (`questions`, `duration`, `passScore`) for newly-published exams.
  const settingsBlocked: { id: string; title: string; reasons: string[] }[] = [];
  for (const raw of effectiveIncoming as (QualityExamInput & {
    duration?: unknown;
    passScore?: unknown;
  })[]) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || raw.published !== true) {
      continue;
    }
    const prev = baselineById.get(raw.id);
    if (prev?.published === true) continue;
    // No bank size here: a bank that is too small is a quality issue, reported below with the rest.
    const check = validateExamSettings({
      questions: raw.questions,
      duration: raw.duration ?? 45,
      passScore: raw.passScore ?? 60,
    });
    if (!check.ok) {
      settingsBlocked.push({
        id: raw.id,
        title: String(raw.chapterTitle || raw.title || raw.id).trim(),
        reasons: check.summary,
      });
    }
  }
  if (settingsBlocked.length > 0) {
    const first = settingsBlocked[0];
    throw new ApiError(
      400,
      "invalid_exam_settings",
      settingsBlocked.length === 1
        ? `Cannot publish "${first.title}" (${first.id}): ${first.reasons.join(" ")}`
        : `Cannot publish ${settingsBlocked.length} exams with invalid settings.`,
      {
        count: settingsBlocked.length,
        blockedExamsJson: JSON.stringify(settingsBlocked),
      },
    );
  }

  const blocked = findNewlyPublishedBlockedExams(effectiveIncoming, baselineById);
  if (blocked.length > 0) {
    const first = blocked[0];
    const summary =
      blocked.length === 1
        ? `Cannot publish "${first.title}" (${first.id}): ${first.reasons.join(" ")}`
        : `Cannot publish ${blocked.length} exams until quality issues are fixed.`;
    throw new ApiError(400, "exam_quality_blocked", summary, {
      count: blocked.length,
      blockedExamsJson: JSON.stringify(blocked),
    });
  }
}

/**
 * Validate admin-authored mock course overrides and custom courses before publishing.
 * Rejects invalid IDs, exit-program collisions, unsafe cover URLs, and duplicate course/chapter IDs.
 */
function assertValidMockCourses(rawIncoming: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawIncoming);
  } catch {
    throw new ApiError(400, "bad_section", "Invalid JSON for mock-courses.");
  }
  if (!Array.isArray(parsed)) {
    throw new ApiError(400, "bad_section", "Expected an array for mock-courses.");
  }
  const seen = new Set<string>();
  const clean: MockCourseConfig[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new ApiError(400, "bad_course", "Each mock course entry must be an object.");
    }
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.coverUrl === "string" &&
      rec.coverUrl.trim() &&
      !isSafeCourseCoverUrl(rec.coverUrl, { allowDataUrl: false })
    ) {
      throw new ApiError(
        400,
        "bad_course_cover",
        "Course cover image must be an uploaded shared path (/) or https:// URL.",
      );
    }
    const normalized = sanitizeMockCourseConfig(rec, { allowDataUrl: false });
    if (!normalized) {
      throw new ApiError(
        400,
        "bad_course",
        `Invalid mock course definition "${String(rec.name ?? rec.id ?? "unknown")}".`,
      );
    }
    const err = validateMockCourseInput(normalized, seen, normalized.id);
    if (err) throw new ApiError(400, "bad_course", err);
    if (seen.has(normalized.id)) {
      throw new ApiError(400, "duplicate_course", `Duplicate mock course ID "${normalized.id}".`);
    }
    seen.add(normalized.id);
    clean.push(normalized);
  }
  return JSON.stringify(clean);
}

/**
 * The USDT rate is changed only by its own service (usdt-rate.server.ts), so "Save changes" from
 * a browser holding an older copy cannot put an old rate back.
 */
async function keepUsdtRate(db: Db, value: string): Promise<string> {
  const cur = await db.query<{ value: { json: string } }>(
    `select value from published_state where key = 'rewards-control'`,
  );
  const next = parsePlainObj(value, "rewards-control");
  const prev = cur.rows[0] ? parsePlainObj(cur.rows[0].value.json, "rewards-control") : {};
  if ("etbPerUsdt" in prev) next.etbPerUsdt = prev.etbPerUsdt;
  else delete next.etbPerUsdt;
  return JSON.stringify(next);
}

export const PUBLIC_EXAM_KEYS = [
  "id",
  "title",
  "subject",
  "difficulty",
  "duration",
  "questions",
  "published",
  "courseId",
  "chapterId",
  "chapterTitle",
  "description",
  "passScore",
  "xpReward",
  "etbReward",
  "badge",
  "customCourse",
] as const;

/** Public exam list: published titles/metadata only — never unpublished exams or answer keys. */
function sanitizePublicExams(rawJson: string): string {
  try {
    const parsed = JSON.parse(rawJson);
    const safe = sanitizeExamListForPublic(parsed, PUBLIC_EXAM_KEYS);
    for (const item of safe) {
      if ("customCourse" in item) {
        const meta = sanitizeCustomCourseMeta((item as Record<string, unknown>).customCourse);
        if (meta) (item as Record<string, unknown>).customCourse = meta;
        else delete (item as Record<string, unknown>).customCourse;
      }
    }
    return JSON.stringify(safe);
  } catch {
    return "[]";
  }
}

function sanitizePublicPublished(raw: Published): Published {
  const out: Published = {};
  for (const [key, entry] of Object.entries(raw)) {
    // Internal anti-cheating thresholds are never part of the public dump.
    if (key === "integrity-rules") continue;
    if (key === "admin.exams") {
      out[key] = { value: sanitizePublicExams(entry.value), revision: entry.revision };
      continue;
    }
    out[key] = entry;
  }
  return out;
}

async function getRawPublished(): Promise<Published> {
  return cached("published:all", 60_000, async () => {
    const rows = await q<{ key: string; value: { json: string }; revision: number }>(
      `select key, value, revision from published_state`,
    );
    return Object.fromEntries(
      rows.map((r) => [r.key, { value: r.value.json, revision: r.revision }]),
    );
  });
}

/** Public visitor payload: only published titles and non-sensitive settings, never answers. */
export async function getPublished(): Promise<Published> {
  return sanitizePublicPublished(await getRawPublished());
}

/** Full unsanitized published slices for staff editors only. */
export async function getAdminPublished(ctx: Ctx): Promise<Published> {
  const user = requireUser(ctx);
  const allowed =
    roleCan(user.role, "settings.manage") ||
    roleCan(user.role, "academics.manage") ||
    roleCan(user.role, "payments.manage");
  if (!allowed) throw new ApiError(403, "forbidden", "Staff access is required.");
  return getRawPublished();
}

export type Change = { id: string; value: string; baseRevision: number };

export async function publish(ctx: Ctx, changes: Change[]): Promise<Record<string, number>> {
  const user = requireUser(ctx);
  const fullSettings = roleCan(user.role, "settings.manage");
  const academic = roleCan(user.role, "academics.manage");
  const payments = roleCan(user.role, "payments.manage");
  if (!fullSettings && !academic && !payments) {
    throw new ApiError(403, "forbidden", "You don't have permission to publish settings.");
  }
  await assertConsoleOpen(user);
  if (!Array.isArray(changes) || !changes.length) return {};
  for (const c of changes) {
    if (!SLICE_IDS.includes(c.id)) throw new ApiError(400, "bad_section", "Unknown section.");
    if (
      !fullSettings &&
      !(academic && ACADEMIC_SLICE_IDS.has(c.id)) &&
      !(payments && PAYMENT_SLICE_IDS.has(c.id))
    ) {
      throw new ApiError(403, "forbidden", "You don't have permission to publish that section.");
    }
    if (typeof c.value !== "string" || c.value.length > MAX_SLICE_CHARS)
      throw new ApiError(413, "too_large", "That section is too large to publish.");
  }
  const revisions = await tx(async (db) => {
    const out: Record<string, number> = {};
    for (const c of changes) {
      let valueToSave = c.value;
      if (!fullSettings && !(academic && ACADEMIC_SLICE_IDS.has(c.id))) {
        const cur = await db.query<{ value: { json: string } }>(
          `select value from published_state where key = $1`,
          [c.id],
        );
        const prev = cur.rows[0] ? parsePlainObj(cur.rows[0].value.json, c.id) : {};
        const incoming = parsePlainObj(c.value, c.id);
        valueToSave = JSON.stringify(scopePaymentSlice(c.id, prev, incoming));
      }
      if (c.id === "rewards-control") valueToSave = await keepUsdtRate(db, valueToSave);
      if (c.id === "mock-courses") valueToSave = assertValidMockCourses(valueToSave);
      if (c.id === "admin.exams") await assertNewPublishedExamsValid(db, valueToSave);
      // Refused when someone else published since this editor last loaded it.
      const saved = await db.query<{ revision: number }>(
        `insert into published_state (key, value, updated_by)
         select $1, $2::jsonb, $3 where $4::int = 0
            or exists (select 1 from published_state where key = $1)
         on conflict (key) do update
           set value = excluded.value, updated_by = excluded.updated_by, updated_at = now(),
               revision = published_state.revision + 1
           where published_state.revision = $4::int
         returning revision`,
        [c.id, JSON.stringify({ json: valueToSave }), user.id, Number(c.baseRevision) || 0],
      );
      if (!saved.rows[0])
        throw new ApiError(
          409,
          "stale_content",
          "Someone else saved while you were editing. Press Save changes again to replace theirs, or Discard.",
        );
      out[c.id] = saved.rows[0].revision;
    }
    return out;
  });
  invalidateCache("published:");
  await audit(
    ctx,
    fullSettings || academic ? "content.publish" : "payment.settings_updated",
    { type: "setting", id: "published_state" },
    changes.map((c) => c.id).join(", "),
  );
  return revisions;
}

const SLOT_TTL_SEC = 15 * 60;

type SharedSlot = {
  id: string;
  key: string;
  ext: string;
  uid: string;
  purpose: "shared";
  maxBytes: number;
};

/**
 * A slot for one file. The browser PUTs the bytes straight to it (the bucket in production, our
 * own route in development), so a large video never passes through a server function: Vercel
 * refuses request bodies over 4.5 MB.
 */
export async function startSharedUpload(ctx: Ctx, input: { ext: string; size: number }) {
  const user = requirePerm(ctx, "academics.manage");
  const ext = String(input.ext || "").toLowerCase();
  if (!mimeOfExt(ext) || ACTIVE.has(ext) || !LIBRARY_EXTENSIONS.includes(ext))
    throw new ApiError(400, "bad_type", `“.${ext}” files can't be published.`);
  if (!Number.isFinite(input.size) || input.size <= 0)
    throw new ApiError(400, "empty", "That file is empty.");
  if (input.size > LIBRARY_MAX_BYTES)
    throw new ApiError(413, "too_large", "That file is too large to publish.");
  const id = randomUUID();
  const slot: SharedSlot = {
    id,
    key: `incoming/${id}`,
    ext,
    uid: user.id,
    purpose: "shared",
    maxBytes: input.size,
  };
  const token = signToken("upload", slot, SLOT_TTL_SEC);
  const target = await getStorage().uploadTarget(slot.key, {
    expiresSec: SLOT_TTL_SEC,
    origin: ctx.origin,
    token,
  });
  return { token, uploadUrl: target.url };
}

/** Register what arrived in the slot and give it its public address. */
export async function finishSharedUpload(
  ctx: Ctx,
  input: { token: string },
): Promise<{ url: string }> {
  const user = requirePerm(ctx, "academics.manage");
  const slot = verifyToken<SharedSlot>("upload", input.token);
  if (!slot || slot.purpose !== "shared" || slot.uid !== user.id)
    throw new ApiError(403, "bad_token", "This upload link is invalid or has expired.");
  const storage = getStorage();
  // Only the size is needed: the store copies the file itself, so a large video never passes
  // through the server.
  const found = await storage.peek(slot.key, 1);
  if (!found || found.size > LIBRARY_MAX_BYTES) {
    await storage.delete(slot.key).catch(() => {});
    throw new ApiError(400, "upload_missing", "The file didn't arrive. Please try again.");
  }
  const mime = mimeOfExt(slot.ext)!;
  const key = `shared/${slot.id}.${slot.ext}`;
  await storage.copy(slot.key, key, mime, found.etag || undefined);
  await run(
    `insert into shared_files (id, storage_key, ext, mime, size_bytes, uploaded_by)
     values ($1, $2, $3, $4, $5, $6)`,
    [slot.id, key, slot.ext, mime, found.size, user.id],
  );
  await storage.delete(slot.key).catch(() => {});
  return { url: `${SHARED_FILE_PREFIX}${slot.id}.${slot.ext}` };
}

export async function serveSharedFile(request: Request, name: string): Promise<Response> {
  const id = /^([0-9a-f-]{36})\.[a-z0-9]{1,5}$/i.exec(name)?.[1];
  const file = id
    ? await q1<{ storage_key: string; mime: string; ext: string }>(
        `select storage_key, mime, ext from shared_files where id = $1`,
        [id],
      )
    : null;
  if (!file) return new Response("Not found", { status: 404 });
  const wanted = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  let storage;
  try {
    storage = getStorage();
  } catch (e) {
    console.error("[shared] storage isn't set up:", (e as Error).message);
    return new Response("Files aren't available on this server yet.", { status: 503 });
  }
  const object = await storage.stream(
    file.storage_key,
    wanted
      ? { start: Number(wanted[1]), end: wanted[2] ? Number(wanted[2]) : undefined }
      : undefined,
  );
  if (!object) return new Response("Not found", { status: 404 });
  const viewable = /^(application\/pdf|image\/|audio\/|video\/|text\/plain)/.test(file.mime);
  const headers = new Headers({
    "Content-Type": file.mime,
    "Content-Length": String(object.length),
    "Content-Disposition": `${viewable ? "inline" : "attachment"}; filename="study2earn.${file.ext}"`,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  if (object.partial)
    headers.set("Content-Range", `bytes ${object.start}-${object.end}/${object.total}`);
  return new Response(request.method === "HEAD" ? null : object.body, {
    status: object.partial ? 206 : 200,
    headers,
  });
}
