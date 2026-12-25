/** The published copy of admin-managed sections, and the files that go with it. */
import { randomUUID } from "node:crypto";

import { LIBRARY_EXTENSIONS, LIBRARY_MAX_BYTES, mimeOfExt } from "../../lib/library-upload";
import { ApiError } from "../../lib/platform/constants";
import { SHARED_FILE_PREFIX, SLICE_IDS } from "../../lib/publish-keys";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q, q1, run, tx } from "../db/client.server";
import { signToken, verifyToken } from "../security/tokens.server";
import { getStorage } from "../storage/adapter.server";
import { audit } from "./audit.server";

export type Published = Record<string, { value: string; revision: number }>;

const MAX_SLICE_CHARS = 6_000_000;
/** Types a browser could run as a page are never stored, whatever the registry says. */
const ACTIVE = new Set(["svg", "html", "htm", "xhtml", "xml", "js", "mjs"]);

export async function getPublished(): Promise<Published> {
  const rows = await q<{ key: string; value: { json: string }; revision: number }>(
    `select key, value, revision from published_state`,
  );
  return Object.fromEntries(
    rows.map((r) => [r.key, { value: r.value.json, revision: r.revision }]),
  );
}

export type Change = { id: string; value: string; baseRevision: number };

export async function publish(ctx: Ctx, changes: Change[]): Promise<Record<string, number>> {
  const user = requirePerm(ctx, "settings.manage");
  if (!Array.isArray(changes) || !changes.length) return {};
  for (const c of changes) {
    if (!SLICE_IDS.includes(c.id)) throw new ApiError(400, "bad_section", "Unknown section.");
    if (typeof c.value !== "string" || c.value.length > MAX_SLICE_CHARS)
      throw new ApiError(413, "too_large", "That section is too large to publish.");
  }
  const revisions = await tx(async (db) => {
    const out: Record<string, number> = {};
    for (const c of changes) {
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
        [c.id, JSON.stringify({ json: c.value }), user.id, Number(c.baseRevision) || 0],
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
  await audit(
    ctx,
    "content.publish",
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
  const user = requirePerm(ctx, "settings.manage");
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
  const user = requirePerm(ctx, "settings.manage");
  const slot = verifyToken<SharedSlot>("upload", input.token);
  if (!slot || slot.purpose !== "shared" || slot.uid !== user.id)
    throw new ApiError(403, "bad_token", "This upload link is invalid or has expired.");
  const storage = getStorage();
  const bytes = await storage.getBytes(slot.key, LIBRARY_MAX_BYTES);
  if (!bytes?.length) {
    await storage.delete(slot.key).catch(() => {});
    throw new ApiError(400, "upload_missing", "The file didn't arrive. Please try again.");
  }
  const mime = mimeOfExt(slot.ext)!;
  const key = `shared/${slot.id}.${slot.ext}`;
  await storage.put(key, bytes, mime);
  await run(
    `insert into shared_files (id, storage_key, ext, mime, size_bytes, uploaded_by)
     values ($1, $2, $3, $4, $5, $6)`,
    [slot.id, key, slot.ext, mime, bytes.length, user.id],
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
