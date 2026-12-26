/**
 * `GET /api/files/:id` — streams stored PDFs and images.
 *   - access rules live in files.server.ts (private uploads, premium-gated papers)
 *   - HTTP Range (pdf.js loads big PDFs in pieces), ETag / 304, long-lived caching for public files
 *   - images: `?w=` picks a pre-approved width and is re-sized on demand (then CDN/browser-cached)
 *   - `?download=1` forces a save dialog with the original file name
 */
import { ctxFromRequest } from "../auth/ctx.server";
import { isWorkers } from "../../lib/platform/runtime";
import { checkFileAccess, getFile } from "../services/files.server";
import { getStorage, type ByteRange } from "../storage/adapter.server";

const IMAGE_WIDTHS = [160, 320, 480, 640, 800, 1024, 1280, 1600] as const;

const json = (
  status: number,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });

export function parseRange(header: string | null, total: number): ByteRange | "invalid" | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return "invalid";
  let start: number;
  let end: number;
  if (m[1] === "") {
    const suffix = Number(m[2]);
    if (!suffix) return "invalid";
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? total - 1 : Math.min(Number(m[2]), total - 1);
  }
  if (start >= total || start > end) return "invalid";
  return { start, end };
}

function contentDisposition(kind: "inline" | "attachment", name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

// Tiny in-process cache for resized images (the CDN does the heavy lifting in production).
const variants = new Map<string, Uint8Array>();
let variantBytes = 0;
const VARIANT_CAP = 24 * 1024 * 1024;

async function resized(
  key: string,
  source: () => Promise<Uint8Array | null>,
  width: number,
): Promise<Uint8Array | null> {
  const hit = variants.get(key);
  if (hit) return hit;
  const src = await source();
  if (!src) return null;
  const sharp = (await import("sharp")).default;
  const out = new Uint8Array(
    await sharp(Buffer.from(src))
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer(),
  );
  variants.set(key, out);
  variantBytes += out.byteLength;
  for (const k of variants.keys()) {
    if (variantBytes <= VARIANT_CAP) break;
    variantBytes -= variants.get(k)!.byteLength;
    variants.delete(k);
  }
  return out;
}

export type ServeOptions = {
  /** Always send as a download (same as `?download=1`). */
  forceDownload?: boolean;
  /** File name for the save dialog instead of the uploader's original name. */
  downloadName?: string;
  /** Keep shared caches (CDN) out of it — used where the request itself is being counted. */
  noStore?: boolean;
};

export async function serveFile(
  request: Request,
  id: string,
  opts: ServeOptions = {},
): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD")
    return json(405, { error: "Method not allowed" }, { allow: "GET, HEAD" });

  const ctx = await ctxFromRequest(request);
  const file = await getFile(id);
  if (!file) return json(404, { error: "File not found." });
  const access = await checkFileAccess(ctx.user, file);
  if (!access.allowed) return json(access.status, { error: access.message, code: access.code });

  const url = new URL(request.url);
  const download = opts.forceDownload || url.searchParams.get("download") === "1";
  const wanted = Number(url.searchParams.get("w"));
  const width =
    file.kind === "image" && wanted > 0 && !download
      ? (IMAGE_WIDTHS.find((w) => w >= wanted) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1])
      : null;
  // Workers have no sharp: there the stored picture (already at most 2000px) is served as it is.
  const useVariant = !isWorkers() && width !== null && (file.width ?? Infinity) > width;

  const etag = `"${file.sha256.slice(0, 32)}${useVariant ? `-w${width}` : ""}"`;
  const shareable = access.shared && !opts.noStore;
  const cache = !shareable
    ? "private, no-store"
    : file.kind === "image"
      ? "public, max-age=31536000, immutable"
      : "public, max-age=86400, stale-while-revalidate=604800";
  const base: Record<string, string> = {
    etag,
    "cache-control": cache,
    "x-content-type-options": "nosniff",
    "accept-ranges": file.kind === "pdf" ? "bytes" : "none",
    "content-disposition": contentDisposition(
      download ? "attachment" : "inline",
      opts.downloadName ?? file.original_name,
    ),
  };
  if (!shareable) base.vary = "Cookie";

  if (shareable && request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: base });
  }

  let storage;
  try {
    storage = getStorage();
  } catch (e) {
    console.error("[files] storage isn't set up:", (e as Error).message);
    return json(503, { error: "Files aren't available on this server yet." });
  }

  if (useVariant) {
    const bytes = await resized(
      `${file.id}:${width}`,
      () => storage.getBytes(file.storage_key, 8 * 1024 * 1024),
      width!,
    );
    if (!bytes) return json(404, { error: "File not found." });
    return new Response(method === "HEAD" ? null : (bytes as BodyInit), {
      status: 200,
      headers: {
        ...base,
        "content-type": "image/webp",
        "content-length": String(bytes.byteLength),
      },
    });
  }

  const range =
    file.kind === "pdf" ? parseRange(request.headers.get("range"), file.size_bytes) : null;
  if (range === "invalid") {
    return new Response(null, {
      status: 416,
      headers: { ...base, "content-range": `bytes */${file.size_bytes}` },
    });
  }
  let obj;
  try {
    obj = await storage.stream(file.storage_key, range ?? undefined);
  } catch (e) {
    console.error("[files] storage read failed:", (e as Error).message);
    return json(502, { error: "The file store is unavailable. Please try again." });
  }
  if (!obj) return json(404, { error: "File not found." });

  const headers: Record<string, string> = {
    ...base,
    "content-type": file.mime,
    "content-length": String(obj.length),
  };
  if (obj.partial) headers["content-range"] = `bytes ${obj.start}-${obj.end}/${obj.total}`;
  if (method === "HEAD") {
    await obj.body.cancel().catch(() => {});
    return new Response(null, { status: obj.partial ? 206 : 200, headers });
  }
  return new Response(obj.body, { status: obj.partial ? 206 : 200, headers });
}
