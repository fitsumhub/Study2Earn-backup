/**
 * Object storage behind one small interface.
 *
 *  - local : files under `.data/uploads` (development, or a server with a persistent disk)
 *  - s3    : any S3-compatible bucket (AWS S3, Cloudflare R2, Backblaze B2, Neon/Supabase storage…)
 *            via SigV4 (aws4fetch). Large uploads go browser → bucket with a presigned PUT, which
 *            is the only way to exceed the ~4.5 MB request-body limit of serverless platforms.
 *
 * In production the local adapter is refused unless S2E_STORAGE=local is set explicitly, because a
 * serverless filesystem is ephemeral and files would silently vanish.
 */
import { createHash } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  mkdirSync,
  promises as fsp,
  existsSync,
  statSync,
} from "node:fs";
import { dirname, join, normalize, sep } from "node:path";
import { Readable } from "node:stream";

import { ApiError } from "../../lib/platform/constants";
import { dataDir, env, isProd } from "../env.server";

export type ByteRange = { start: number; end?: number };

export type StoredObject = {
  body: ReadableStream<Uint8Array>;
  /** Bytes in `body`. */
  length: number;
  /** Size of the whole object. */
  total: number;
  start: number;
  end: number;
  partial: boolean;
};

export type Peek = {
  /** The object's first bytes (all of it when it is no longer than asked for). */
  bytes: Uint8Array;
  size: number;
  /** The store's tag for this version of the object; "" if it gives none. */
  etag: string;
};

const changed = () =>
  new ApiError(
    409,
    "upload_changed",
    "The file changed while it was being checked. Please upload it again.",
  );

export interface StorageAdapter {
  readonly kind: "local" | "s3";
  put(key: string, data: Uint8Array, mime: string): Promise<void>;
  /** The first `length` bytes, the size and the tag, in one request. null if missing or empty. */
  peek(key: string, length: number): Promise<Peek | null>;
  /**
   * Copy inside the store, so the bytes never pass through the server (a Cloudflare Worker has
   * neither the CPU nor the memory for a large one). With `ifEtag`, refused if the source changed.
   */
  copy(from: string, to: string, mime: string, ifEtag?: string): Promise<void>;
  /** Whole object in memory (used while validating/processing uploads); null if missing or over `maxBytes`. */
  getBytes(key: string, maxBytes: number): Promise<Uint8Array | null>;
  stream(key: string, range?: ByteRange): Promise<StoredObject | null>;
  head(key: string): Promise<{ size: number } | null>;
  delete(key: string): Promise<void>;
  /** Where the browser should PUT the raw upload. */
  uploadTarget(
    key: string,
    opts: { expiresSec: number; origin: string; token: string },
  ): Promise<{ url: string }>;
  /**
   * Local driver only: stream a request body to disk, refusing to exceed `maxBytes`. With an S3
   * bucket the browser uploads straight to storage, so this is absent. Callers check for it
   * (duck typing) instead of using `instanceof`: a dev-server module reload leaves an instance of
   * the previous class cached on `globalThis`, and `instanceof` then wrongly fails.
   */
  putStream?(key: string, body: ReadableStream<Uint8Array>, maxBytes: number): Promise<number>;
  /** Remove raw uploads under `incoming/` that were never finalised. Returns how many were removed. */
  sweepIncoming(olderThanMs: number): Promise<number>;
}

const KEY_RE = /^[a-z0-9][a-z0-9/_.-]{2,200}$/;
export function assertKey(key: string) {
  if (!KEY_RE.test(key) || key.includes("..") || key.includes("//")) {
    throw new ApiError(400, "bad_key", "Invalid storage key.");
  }
}

// ── Local filesystem ────────────────────────────────────────────────────────

class LocalStorage implements StorageAdapter {
  readonly kind = "local" as const;
  private root = join(dataDir(), "uploads");

  private path(key: string) {
    assertKey(key);
    const full = normalize(join(this.root, key));
    if (!full.startsWith(this.root + sep))
      throw new ApiError(400, "bad_key", "Invalid storage key.");
    return full;
  }

  async put(key: string, data: Uint8Array) {
    const p = this.path(key);
    mkdirSync(dirname(p), { recursive: true });
    await fsp.writeFile(p, data);
  }

  /** Streams a request body straight to disk, refusing to exceed `maxBytes`. */
  async putStream(
    key: string,
    body: ReadableStream<Uint8Array>,
    maxBytes: number,
  ): Promise<number> {
    const p = this.path(key);
    mkdirSync(dirname(p), { recursive: true });
    const out = createWriteStream(p);
    let size = 0;
    const reader = body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) throw new ApiError(413, "too_large", "That file is too large.");
        if (!out.write(value)) await new Promise<void>((r) => out.once("drain", () => r()));
      }
      await new Promise<void>((res, rej) => out.end((e?: Error | null) => (e ? rej(e) : res())));
      return size;
    } catch (e) {
      // The file is opened asynchronously: removing it before the stream has closed would let
      // a late open create it again and leave it behind.
      const closed = out.closed ? null : new Promise<void>((r) => out.once("close", () => r()));
      out.destroy();
      await closed;
      await fsp.rm(p, { force: true });
      throw e;
    }
  }

  async getBytes(key: string, maxBytes: number) {
    const p = this.path(key);
    if (!existsSync(p)) return null;
    if (statSync(p).size > maxBytes) return null;
    return new Uint8Array(await fsp.readFile(p));
  }

  async head(key: string) {
    const p = this.path(key);
    return existsSync(p) ? { size: statSync(p).size } : null;
  }

  private async tag(p: string) {
    return createHash("md5")
      .update(await fsp.readFile(p))
      .digest("hex");
  }

  async peek(key: string, length: number): Promise<Peek | null> {
    const p = this.path(key);
    if (!existsSync(p) || !statSync(p).size) return null;
    const data = new Uint8Array(await fsp.readFile(p));
    return { bytes: data.subarray(0, length), size: data.byteLength, etag: await this.tag(p) };
  }

  async copy(from: string, to: string, _mime: string, ifEtag?: string) {
    const source = this.path(from);
    const target = this.path(to);
    if (ifEtag && (await this.tag(source)) !== ifEtag) throw changed();
    mkdirSync(dirname(target), { recursive: true });
    await fsp.copyFile(source, target);
  }

  async stream(key: string, range?: ByteRange): Promise<StoredObject | null> {
    const p = this.path(key);
    if (!existsSync(p)) return null;
    const total = statSync(p).size;
    const start = Math.min(range?.start ?? 0, Math.max(0, total - 1));
    const end = Math.min(range?.end ?? total - 1, total - 1);
    const body = Readable.toWeb(
      createReadStream(p, { start, end }),
    ) as unknown as ReadableStream<Uint8Array>;
    return { body, length: end - start + 1, total, start, end, partial: !!range };
  }

  async delete(key: string) {
    await fsp.rm(this.path(key), { force: true });
  }

  async uploadTarget(_key: string, o: { origin: string; token: string }) {
    return { url: `${o.origin}/api/upload/${o.token}` };
  }

  async sweepIncoming(olderThanMs: number) {
    const dir = join(this.root, "incoming");
    if (!existsSync(dir)) return 0;
    let n = 0;
    for (const f of await fsp.readdir(dir)) {
      const full = join(dir, f);
      try {
        if (Date.now() - statSync(full).mtimeMs > olderThanMs) {
          await fsp.rm(full, { force: true });
          n++;
        }
      } catch {
        /* raced with another sweep */
      }
    }
    return n;
  }
}

// ── S3-compatible ───────────────────────────────────────────────────────────

type S3Config = {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  pathStyle: boolean;
};

export function s3ConfigFromEnv(): S3Config | null {
  const bucket = env("S3_BUCKET");
  const accessKeyId = env("S3_ACCESS_KEY_ID");
  const secretAccessKey = env("S3_SECRET_ACCESS_KEY");
  if (!bucket || !accessKeyId || !secretAccessKey) return null;
  const region = env("S3_REGION") ?? "auto";
  const endpoint = (env("S3_ENDPOINT") ?? `https://s3.${region}.amazonaws.com`).replace(/\/+$/, "");
  const pathStyle = (env("S3_PATH_STYLE") ?? "true") !== "false";
  return { endpoint, bucket, region, accessKeyId, secretAccessKey, pathStyle };
}

class S3Storage implements StorageAdapter {
  readonly kind = "s3" as const;
  private aws!: import("aws4fetch").AwsClient;
  private ready: Promise<void>;
  private cfg: S3Config;

  constructor(cfg: S3Config) {
    this.cfg = cfg; // (no parameter properties: Node's strip-only TypeScript mode rejects them)
    this.ready = import("aws4fetch").then(({ AwsClient }) => {
      this.aws = new AwsClient({
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
        region: cfg.region,
        service: "s3",
      });
    });
  }

  private url(key: string) {
    assertKey(key);
    const enc = key.split("/").map(encodeURIComponent).join("/");
    if (this.cfg.pathStyle) return `${this.cfg.endpoint}/${this.cfg.bucket}/${enc}`;
    const u = new URL(this.cfg.endpoint);
    return `${u.protocol}//${this.cfg.bucket}.${u.host}/${enc}`;
  }

  private async fetch(url: string, init: RequestInit = {}) {
    await this.ready;
    return this.aws.fetch(url, init);
  }

  async put(key: string, data: Uint8Array, mime: string) {
    const res = await this.fetch(this.url(key), {
      method: "PUT",
      body: data as BodyInit,
      headers: { "content-type": mime },
    });
    if (!res.ok) throw new Error(`S3 PUT ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }

  async getBytes(key: string, maxBytes: number) {
    const res = await this.fetch(this.url(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`S3 GET ${res.status}`);
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > maxBytes) {
      await res.body?.cancel();
      return null;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.byteLength > maxBytes ? null : buf;
  }

  async head(key: string) {
    const res = await this.fetch(this.url(key), { method: "HEAD" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`S3 HEAD ${res.status}`);
    return { size: Number(res.headers.get("content-length") ?? 0) };
  }

  async peek(key: string, length: number): Promise<Peek | null> {
    const res = await this.fetch(this.url(key), { headers: { range: `bytes=0-${length - 1}` } });
    // 416: there is nothing in it to give.
    if (res.status === 404 || res.status === 416) {
      await res.body?.cancel();
      return null;
    }
    if (!res.ok) throw new Error(`S3 GET ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const total = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "");
    const size = total ? Number(total[1]) : bytes.byteLength;
    if (!size) return null;
    return { bytes: bytes.subarray(0, length), size, etag: res.headers.get("etag") ?? "" };
  }

  async copy(from: string, to: string, mime: string, ifEtag?: string) {
    assertKey(from);
    const source = from.split("/").map(encodeURIComponent).join("/");
    const headers: Record<string, string> = {
      "x-amz-copy-source": `/${this.cfg.bucket}/${source}`,
      "x-amz-metadata-directive": "REPLACE",
      "content-type": mime,
    };
    if (ifEtag) headers["x-amz-copy-source-if-match"] = ifEtag;
    const res = await this.fetch(this.url(to), { method: "PUT", headers });
    const body = await res.text();
    if (res.status === 412) throw changed();
    // S3 can report a failed copy inside a 200 answer.
    if (!res.ok || body.includes("<Error>"))
      throw new Error(`S3 COPY ${res.status}: ${body.slice(0, 200)}`);
  }

  async stream(key: string, range?: ByteRange): Promise<StoredObject | null> {
    const headers: Record<string, string> = {};
    if (range) headers.range = `bytes=${range.start}-${range.end ?? ""}`;
    const res = await this.fetch(this.url(key), { headers });
    if (res.status === 404) return null;
    if (!res.ok && res.status !== 206) throw new Error(`S3 GET ${res.status}`);
    const length = Number(res.headers.get("content-length") ?? 0);
    let total = length;
    let start = 0;
    const cr = res.headers.get("content-range"); // bytes 0-99/1234
    const m = cr && /bytes (\d+)-(\d+)\/(\d+)/.exec(cr);
    if (m) {
      start = Number(m[1]);
      total = Number(m[3]);
    }
    return {
      body: res.body as ReadableStream<Uint8Array>,
      length,
      total,
      start,
      end: start + length - 1,
      partial: res.status === 206,
    };
  }

  async delete(key: string) {
    const res = await this.fetch(this.url(key), { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error(`S3 DELETE ${res.status}`);
  }

  async uploadTarget(key: string, o: { expiresSec: number }) {
    await this.ready;
    const signed = await this.aws.sign(`${this.url(key)}?X-Amz-Expires=${o.expiresSec}`, {
      method: "PUT",
      aws: { signQuery: true },
    });
    return { url: signed.url };
  }

  async sweepIncoming() {
    // Needs ListObjects; rely on a bucket lifecycle rule for `incoming/` (documented in docs/PLATFORM.md).
    return 0;
  }
}

// ── Selection ───────────────────────────────────────────────────────────────

type G = typeof globalThis & { __s2eStorage?: StorageAdapter };

function isLoopbackEndpoint(url: string): boolean {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

function activeS3Config(): S3Config | null {
  const s3 = s3ConfigFromEnv();
  if (!s3) return null;
  if (isProd()) return s3;
  const mode = env("S2E_STORAGE");
  if (mode === "local") return null;
  if (mode === "s3") return s3;
  // In local dev and tests, never hit a real remote bucket unless S2E_STORAGE=s3 is set explicitly.
  return isLoopbackEndpoint(s3.endpoint) ? s3 : null;
}

export function storageInfo(): { driver: "local" | "s3" | "none"; detail: string } {
  const s3 = activeS3Config();
  if (s3) return { driver: "s3", detail: `${s3.endpoint} / ${s3.bucket}` };
  if (isProd() && env("S2E_STORAGE") !== "local")
    return { driver: "none", detail: "No S3_* variables set" };
  return { driver: "local", detail: join(dataDir(), "uploads") };
}

export function getStorage(): StorageAdapter {
  const g = globalThis as G;
  if (g.__s2eStorage) return g.__s2eStorage;
  const info = storageInfo();
  if (info.driver === "none") {
    throw new ApiError(
      503,
      "storage_not_configured",
      "File storage isn't configured on this server (set S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY).",
    );
  }
  const s3 = activeS3Config();
  g.__s2eStorage = s3 ? new S3Storage(s3) : new LocalStorage();
  return g.__s2eStorage;
}

export function resetStorageForTests() {
  (globalThis as G).__s2eStorage = undefined;
}

export { LocalStorage, S3Storage };
