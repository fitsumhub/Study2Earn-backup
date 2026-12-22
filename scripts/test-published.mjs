/** "Save changes": only admins publish, stale saves are refused, shared files are checked. */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-pub-"));
const t0 = Date.now();
const { check, assert, eq, rejects, finish } = makeHarness();

const P = await import("@/server/services/published.server");
const users = await import("@/server/services/users.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    origin: "http://x",
    secure: false,
  };
};
const login = async (email, password) => ({
  user: (await users.login(ctx(null), { email, password })).user,
});
const admin = await login("admin@study2earn.et", "admin123");
const student = await login("selamawit@aau.edu.et", "student123");
const change = (value, baseRevision = 0, id = "categories") => ({ id, value, baseRevision });

await check("only an admin can publish, and only known sections", async () => {
  await rejects(() => P.publish(ctx(student), [change("[]")]), "forbidden", 403);
  await rejects(() => P.publish(ctx(null), [change("[]")]), undefined, 401);
  await rejects(() => P.publish(ctx(admin), [change("[]", 0, "users")]), "bad_section", 400);
  eq(Object.keys(await P.getPublished()).length, 0);
});

await check("publish, read back, and refuse a stale save", async () => {
  eq((await P.publish(ctx(admin), [change('["a"]')])).categories, 1);
  eq((await P.getPublished()).categories.value, '["a"]');
  eq((await P.publish(ctx(admin), [change('["b"]', 1)])).categories, 2);
  await rejects(() => P.publish(ctx(admin), [change('["old"]', 1)]), "stale_content", 409);
  eq((await P.getPublished()).categories.value, '["b"]');
});

await check("one stale section cancels the whole save", async () => {
  await rejects(
    () => P.publish(ctx(admin), [change("[]", 0, "ads"), change('["x"]', 1)]),
    "stale_content",
    409,
  );
  eq((await P.getPublished()).ads, undefined);
});

await check("shared files: admin only, safe types only, served with ranges", async () => {
  const base64 = Buffer.from("%PDF-1.4 hello world").toString("base64");
  await rejects(() => P.saveSharedFile(ctx(student), { ext: "pdf", base64 }), "forbidden", 403);
  for (const ext of ["svg", "html", "exe", ""])
    await rejects(() => P.saveSharedFile(ctx(admin), { ext, base64 }), "bad_type", 400);
  const { url } = await P.saveSharedFile(ctx(admin), { ext: "pdf", base64 });
  const name = url.split("/").pop();
  const full = await P.serveSharedFile(new Request("http://x" + url), name);
  eq(full.status, 200);
  eq(full.headers.get("content-type"), "application/pdf");
  eq(full.headers.get("x-content-type-options"), "nosniff");
  eq(await full.text(), "%PDF-1.4 hello world");
  const part = await P.serveSharedFile(
    new Request("http://x" + url, { headers: { range: "bytes=0-3" } }),
    name,
  );
  eq(part.status, 206);
  eq(await part.text(), "%PDF");
  eq((await P.serveSharedFile(new Request("http://x"), "../../etc")).status, 404);
  assert(url.startsWith("/api/shared/"));
});

finish(t0);
