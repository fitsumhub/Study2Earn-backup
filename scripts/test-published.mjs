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
const files = await import("@/server/services/files.server");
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

/** What the browser does: get a slot, PUT the bytes to it, then ask the server to register them. */
const share = async (ext, bytes) => {
  const slot = await P.startSharedUpload(ctx(admin), { ext, size: bytes.length });
  await files.receiveLocalUpload(ctx(admin), slot.token, new Response(bytes).body);
  return P.finishSharedUpload(ctx(admin), { token: slot.token });
};

await check("shared files: admin only, safe types and sizes only", async () => {
  const start = (who, ext, size = 20) => P.startSharedUpload(ctx(who), { ext, size });
  await rejects(() => start(student, "pdf"), "forbidden", 403);
  await rejects(() => start(null, "pdf"), undefined, 401);
  for (const ext of ["svg", "html", "exe", ""])
    await rejects(() => start(admin, ext), "bad_type", 400);
  await rejects(() => start(admin, "pdf", 0), "empty", 400);
  await rejects(() => start(admin, "pdf", 51 * 1024 * 1024), "too_large", 413);
});

await check("only the admin's own uploaded slot can be registered", async () => {
  const slot = await P.startSharedUpload(ctx(admin), { ext: "pdf", size: 20 });
  await rejects(() => P.finishSharedUpload(ctx(admin), slot), "upload_missing", 400);
  await rejects(() => P.finishSharedUpload(ctx(student), slot), "forbidden", 403);
  await rejects(() => P.finishSharedUpload(ctx(admin), { token: "x.y" }), "bad_token", 403);
  await rejects(() => files.finalizeUpload(ctx(admin), admin.user, slot), "invalid_purpose", 400);
});

await check("a file over Vercel's 4.5 MB request limit is stored whole", async () => {
  const video = Buffer.alloc(6 * 1024 * 1024, 7);
  const { url } = await share("mp4", video);
  const res = await P.serveSharedFile(new Request("http://x" + url), url.split("/").pop());
  eq(res.headers.get("content-type"), "video/mp4");
  assert(Buffer.from(await res.arrayBuffer()).equals(video));
});

await check("a shared file is served with ranges", async () => {
  const { url } = await share("pdf", Buffer.from("%PDF-1.4 hello world"));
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

await check("public published strips unpublished exams, answers, and integrity rules; admin endpoint stays protected", async () => {
  const revExams = (await P.getAdminPublished(ctx(admin)))["admin.exams"]?.revision ?? 0;
  const revRules = (await P.getAdminPublished(ctx(admin)))["integrity-rules"]?.revision ?? 0;
  await P.publish(ctx(admin), [
    {
      id: "admin.exams",
      baseRevision: revExams,
      value: JSON.stringify([
        {
          id: "EX-PUB",
          title: "Published Mock",
          published: true,
          courseId: "general-physics",
          chapterId: "ch-1",
          questionBank: [{ id: "q1", prompt: "Secret?", correctIndex: 2, explanation: "Ans" }],
        },
        {
          id: "EX-UNPUB",
          title: "Hidden Unpublished Mock",
          published: false,
          courseId: "general-physics",
          chapterId: "ch-2",
          questionBank: [{ id: "q2", prompt: "Hidden?", correctIndex: 0, explanation: "No" }],
        },
      ]),
    },
    {
      id: "integrity-rules",
      baseRevision: revRules,
      value: JSON.stringify({ examRush: { enabled: true, threshold: 90 } }),
    },
  ]);

  const pub = await P.getPublished();
  eq(pub["integrity-rules"], undefined, "integrity rules must not be exposed publicly");
  const pubExams = JSON.parse(pub["admin.exams"].value);
  eq(pubExams.length, 1, "only published exams returned");
  eq(pubExams[0].title, "Published Mock");
  assert(!("questionBank" in pubExams[0]), "questionBank stripped from public payload");
  assert(!pub["admin.exams"].value.includes("correctIndex"), "correctIndex never leaked");
  assert(!pub["admin.exams"].value.includes("Hidden Unpublished Mock"), "unpublished hidden");

  await rejects(() => P.getAdminPublished(ctx(null)), undefined, 401);
  await rejects(() => P.getAdminPublished(ctx(student)), "forbidden", 403);
  const full = await P.getAdminPublished(ctx(admin));
  assert(full["integrity-rules"], "staff can read integrity rules");
  eq(JSON.parse(full["admin.exams"].value).length, 2, "staff can read full exam list");
});

finish(t0);
