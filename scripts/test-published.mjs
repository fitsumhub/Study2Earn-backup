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

await check(
  "public published strips unpublished exams, answers, and integrity rules; admin endpoint stays protected",
  async () => {
    const revExams = (await P.getAdminPublished(ctx(admin)))["admin.exams"]?.revision ?? 0;
    const revRules = (await P.getAdminPublished(ctx(admin)))["integrity-rules"]?.revision ?? 0;
    const validBank = [
      {
        id: "q1",
        question: "What is the SI unit of force?",
        options: ["Watt", "Joule", "Newton", "Pascal"],
        correctIndex: 2,
        explanation: "Force is measured in newtons.",
      },
      {
        id: "q2",
        question: "Which quantity is a vector?",
        options: ["Speed", "Velocity", "Mass", "Time"],
        correctIndex: 1,
        explanation: "Velocity has both magnitude and direction.",
      },
    ];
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
            questions: 2,
            questionBank: validBank,
          },
          {
            id: "EX-UNPUB",
            title: "Hidden Unpublished Mock",
            published: false,
            courseId: "general-physics",
            chapterId: "ch-2",
            questions: 2,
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

    // Archived exam marked published:true must STILL be excluded from the public student payload
    await P.publish(ctx(admin), [
      {
        id: "admin.exams",
        baseRevision: (await P.getAdminPublished(ctx(admin)))["admin.exams"].revision,
        value: JSON.stringify([
          {
            id: "EX-PUB",
            title: "Published Mock",
            published: true,
            courseId: "general-physics",
            chapterId: "ch-1",
            questions: 2,
            questionBank: validBank,
          },
          {
            id: "EX-ARCH",
            title: "Archived Mock",
            published: true,
            archived: true,
            courseId: "general-physics",
            chapterId: "ch-3",
            questions: 2,
            questionBank: validBank,
          },
        ]),
      },
    ]);
    const pubAfterArchive = JSON.parse((await P.getPublished())["admin.exams"].value);
    eq(pubAfterArchive.length, 1, "archived exam must never be exposed to students");
    eq(pubAfterArchive[0].id, "EX-PUB");

    await rejects(() => P.getAdminPublished(ctx(null)), undefined, 401);
    await rejects(() => P.getAdminPublished(ctx(student)), "forbidden", 403);
    const full = await P.getAdminPublished(ctx(admin));
    assert(full["integrity-rules"], "staff can read integrity rules");
    eq(JSON.parse(full["admin.exams"].value).length, 2, "staff can read full exam list");
  },
);

await check(
  "server exam publish gate blocks only newly-published invalid exams and keeps live ones editable",
  async () => {
    const current = await P.getAdminPublished(ctx(admin));
    const rev = current["admin.exams"]?.revision ?? 0;

    // Attempt to flip EX-UNPUB to published with an invalid bank -> 400 exam_quality_blocked
    let err = null;
    try {
      await P.publish(ctx(admin), [
        {
          id: "admin.exams",
          baseRevision: rev,
          value: JSON.stringify([
            {
              id: "EX-PUB",
              title: "Already Live Legacy Exam",
              published: true,
              courseId: "general-physics",
              chapterId: "ch-1",
              questions: 5,
              questionBank: [], // broken, but ALREADY LIVE -> must NOT block!
            },
            {
              id: "EX-UNPUB",
              title: "Broken Draft Becoming Live",
              published: true,
              courseId: "general-physics",
              chapterId: "ch-2",
              questions: 2,
              questionBank: [
                {
                  id: "q1",
                  question: "Incomplete?",
                  options: ["Only one", ""],
                  correctIndex: 0,
                  explanation: "",
                },
              ],
            },
          ]),
        },
      ]);
    } catch (e) {
      err = e;
    }
    assert(err, "expected publish to be blocked");
    eq(err.code, "exam_quality_blocked");
    eq(err.status, 400);
    const blocked = JSON.parse(err.data?.blockedExamsJson ?? "[]");
    eq(blocked.length, 1);
    eq(blocked[0].id, "EX-UNPUB");
    eq(blocked[0].title, "Broken Draft Becoming Live");
    assert(blocked[0].reasons.length > 0);

    // Editing an already-live exam that still has issues succeeds (does not force unpublish)
    const savedRev = await P.publish(ctx(admin), [
      {
        id: "admin.exams",
        baseRevision: rev,
        value: JSON.stringify([
          {
            id: "EX-PUB",
            title: "Already Live Legacy Exam (Renamed)",
            published: true,
            courseId: "general-physics",
            chapterId: "ch-1",
            questions: 5,
            questionBank: [],
          },
          {
            id: "EX-UNPUB",
            title: "Broken Draft Kept Draft",
            published: false,
            courseId: "general-physics",
            chapterId: "ch-2",
            questions: 2,
            questionBank: [],
          },
        ]),
      },
    ]);
    assert(savedRev["admin.exams"] > rev);
  },
);

await check(
  "server gate uses default seed baseline when admin.exams is missing/empty",
  async () => {
    const { run } = await import("@/server/db/client.server");
    const { invalidateCache } = await import("@/server/services/cache.server");
    await run(`delete from published_state where key = 'admin.exams'`);
    invalidateCache("published:");

    // EX-1000 is live in default seed baseline -> allowed even with empty bank
    // EX-1050 is draft in default seed baseline -> blocked when flipped to published with empty bank
    let err = null;
    try {
      await P.publish(ctx(admin), [
        {
          id: "admin.exams",
          baseRevision: 0,
          value: JSON.stringify([
            {
              id: "EX-1000",
              title: "Seed Live Default",
              published: true,
              questions: 8,
              questionBank: [],
            },
            {
              id: "EX-1050",
              title: "Seed Draft Flipped Live",
              published: true,
              questions: 8,
              questionBank: [],
            },
          ]),
        },
      ]);
    } catch (e) {
      err = e;
    }
    assert(
      err && err.code === "exam_quality_blocked",
      "expected default draft EX-1050 to be blocked",
    );
    const blocked = JSON.parse(err.data?.blockedExamsJson ?? "[]");
    eq(blocked.length, 1);
    eq(blocked[0].id, "EX-1050");
  },
);

await check(
  "server gate validates placeholder-only exit exam sittings against real curated server banks",
  async () => {
    const { run } = await import("@/server/db/client.server");
    const { invalidateCache } = await import("@/server/services/cache.server");
    await run(`delete from published_state where key = 'admin.exams'`);
    invalidateCache("published:");

    const rev = await P.publish(ctx(admin), [
      {
        id: "admin.exams",
        baseRevision: 0,
        value: JSON.stringify([
          {
            id: "EX-1111",
            title: "SE Exit — 2018 E.C. Practice Set",
            courseId: "exit-se",
            chapterId: "ch-2",
            published: true,
            questions: 20,
            questionBank: [], // placeholder/empty locally, backed by 50 real curated questions on server
          },
        ]),
      },
    ]);
    assert(rev["admin.exams"] >= 1, "curated server-backed exit exam sitting should publish");

    // Staff-only bank report returns counts/report WITHOUT leaking answers or stems
    const M = await import("@/server/services/mock-exams.server");
    await rejects(() => M.adminExamBankReports(ctx(student)), "forbidden", 403);
    await rejects(
      () => M.adminCuratedChapterQuestions(ctx(student), "exit-se", "ch-2"),
      "forbidden",
      403,
    );
    const reports = await M.adminExamBankReports(ctx(admin));
    eq(reports["exit-se:ch-2"].count, 50);
    eq(reports["exit-se:ch-2"].report.canPublish, true);
    assert(
      !JSON.stringify(reports).includes("correctIndex"),
      "reports must not leak answer indices",
    );
    const loaded = await M.adminCuratedChapterQuestions(ctx(admin), "exit-se", "ch-2");
    eq(loaded.length, 50);
  },
);

await check(
  "all 142 default exams (incl. 12 live) and placeholder drafts validate against real server banks (Bug 2)",
  async () => {
    const { run } = await import("@/server/db/client.server");
    const { invalidateCache } = await import("@/server/services/cache.server");
    const { buildDefaultAdminExams } = await import("@/lib/admin-exam-data");

    const all = buildDefaultAdminExams();
    eq(all.filter((e) => e.published).length, 12, "expected 12 default live exams");

    // 1. From empty published_state: saving all 142 default exams succeeds
    await run(`delete from published_state where key = 'admin.exams'`);
    invalidateCache("published:");
    const rev1 = await P.publish(ctx(admin), [
      { id: "admin.exams", baseRevision: 0, value: JSON.stringify(all) },
    ]);
    assert(rev1["admin.exams"] >= 1);

    // 2. Flip freshman draft EX-1012 and exit draft EX-1111 (placeholder banks) to published
    const withDraftsLive = all.map((e) =>
      e.id === "EX-1012" || e.id === "EX-1111" ? { ...e, published: true } : e,
    );
    const rev2 = await P.publish(ctx(admin), [
      {
        id: "admin.exams",
        baseRevision: rev1["admin.exams"],
        value: JSON.stringify(withDraftsLive),
      },
    ]);
    assert(rev2["admin.exams"] > rev1["admin.exams"]);

    // 3. Even from a partial baseline missing EX-1000..EX-1011, all 12 live exams pass via real server banks
    const partialBaseline = [all.find((e) => e.id === "EX-1111")].filter(Boolean);
    const rev3 = await P.publish(ctx(admin), [
      {
        id: "admin.exams",
        baseRevision: rev2["admin.exams"],
        value: JSON.stringify(partialBaseline),
      },
    ]);
    const rev4 = await P.publish(ctx(admin), [
      { id: "admin.exams", baseRevision: rev3["admin.exams"], value: JSON.stringify(all) },
    ]);
    const saved = JSON.parse((await P.getAdminPublished(ctx(admin)))["admin.exams"].value);
    eq(
      saved.filter((e) => e.published).length,
      12,
      "all 12 default live exams must stay published",
    );

    // 4. Custom non-template broken bank on a newly-published draft is STILL blocked
    const brokenCustom = all.map((e) =>
      e.id === "EX-1012"
        ? {
            ...e,
            published: true,
            questionBank: [
              {
                id: "custom-1",
                question: "Custom broken question?",
                options: ["Only option", ""],
                correctIndex: 0,
                explanation: "",
              },
            ],
          }
        : e,
    );
    await rejects(
      () =>
        P.publish(ctx(admin), [
          {
            id: "admin.exams",
            baseRevision: rev4["admin.exams"],
            value: JSON.stringify(brokenCustom),
          },
        ]),
      "exam_quality_blocked",
      400,
    );
  },
);

finish(t0);
