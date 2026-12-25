/**
 * A small S3-compatible store held in memory, for tests and local runs of `wrangler dev`: PUT, GET
 * (with Range), HEAD, DELETE and server-side copy, with MD5 version tags like R2's. It checks no
 * signatures and listens on 127.0.0.1 only.
 */
import { createHash } from "node:crypto";
import http from "node:http";

const tagOf = (body) => `"${createHash("md5").update(body).digest("hex")}"`;
const xmlError = (res, status, code) => {
  res.writeHead(status, { "content-type": "application/xml" });
  res.end(`<Error><Code>${code}</Code></Error>`);
};

export function startFakeS3({ port = 0, bucket = "test-bucket" } = {}) {
  const store = new Map(); // key → bytes
  const types = new Map(); // key → content-type
  const calls = [];
  const keyOf = (path) =>
    path.startsWith(`/${bucket}/`) ? decodeURIComponent(path.slice(bucket.length + 2)) : null;

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const u = new URL(req.url, "http://127.0.0.1");
      const key = keyOf(u.pathname);
      const source = req.headers["x-amz-copy-source"];
      calls.push({
        method: req.method,
        key,
        auth: req.headers.authorization ?? null,
        signedQuery: u.searchParams.has("X-Amz-Signature"),
        expires: u.searchParams.get("X-Amz-Expires"),
        cred: u.searchParams.get("X-Amz-Credential"),
        ctype: req.headers["content-type"] ?? null,
        range: req.headers.range ?? null,
        copySource: source ?? null,
      });
      // A browser uploads straight to the bucket, so it needs CORS.
      res.setHeader("access-control-allow-origin", "*");
      res.setHeader("access-control-allow-methods", "GET, PUT, HEAD");
      res.setHeader("access-control-allow-headers", "*");
      if (req.method === "OPTIONS") return res.writeHead(204).end();
      if (!key) return xmlError(res, 403, "AccessDenied");

      if (req.method === "PUT" && source) {
        const from = keyOf(source);
        const bytes = from && store.get(from);
        if (!bytes) return xmlError(res, 404, "NoSuchKey");
        const wanted = req.headers["x-amz-copy-source-if-match"];
        if (wanted && wanted !== tagOf(bytes)) return xmlError(res, 412, "PreconditionFailed");
        store.set(key, Buffer.from(bytes));
        types.set(key, req.headers["content-type"] ?? types.get(from) ?? null);
        res.writeHead(200, { "content-type": "application/xml" });
        return res.end(`<CopyObjectResult><ETag>${tagOf(bytes)}</ETag></CopyObjectResult>`);
      }
      if (req.method === "PUT") {
        store.set(key, body);
        types.set(key, req.headers["content-type"] ?? null);
        return res.writeHead(200, { etag: tagOf(body) }).end();
      }
      if (req.method === "DELETE") {
        store.delete(key);
        types.delete(key);
        return res.writeHead(204).end();
      }

      const obj = store.get(key);
      if (!obj) return xmlError(res, 404, "NoSuchKey");
      res.setHeader("etag", tagOf(obj));
      if (types.get(key)) res.setHeader("content-type", types.get(key));
      if (req.method === "HEAD") return res.writeHead(200, { "content-length": obj.length }).end();
      const r = req.headers.range && /bytes=(\d+)-(\d*)/.exec(req.headers.range);
      if (r) {
        const start = Number(r[1]);
        if (start >= obj.length) return xmlError(res, 416, "InvalidRange");
        const end = r[2] ? Math.min(Number(r[2]), obj.length - 1) : obj.length - 1;
        const part = obj.subarray(start, end + 1);
        res.writeHead(206, {
          "content-range": `bytes ${start}-${end}/${obj.length}`,
          "content-length": part.length,
        });
        return res.end(part);
      }
      res.writeHead(200, { "content-length": obj.length });
      res.end(obj);
    });
  });

  return new Promise((resolve) =>
    server.listen(port, "127.0.0.1", () =>
      resolve({
        server,
        store,
        calls,
        port: server.address().port,
        url: `http://127.0.0.1:${server.address().port}`,
        async close() {
          server.closeAllConnections?.();
          await new Promise((r) => server.close(r));
        },
      }),
    ),
  );
}
