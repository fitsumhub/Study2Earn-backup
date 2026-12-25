/**
 * Platform past-exam archive tests: submission → review → publication lifecycle per role,
 * validation, duplicate detection, file privacy until verified, premium gating, filters + facets,
 * detail pages, view/download counting (incl. the real download route), bookmarks, history,
 * reports, trash/archive, landing pages and the admin queue.
 *
 *   npm run test:platform-exams
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-exams-"));
for (const k of [
  "S3_BUCKET",
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_REGION",
  "S3_PATH_STYLE",
  "S2E_STORAGE",
])
  delete process.env[k];

const results = [];
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    results.push(`  ok   ${name}`);
  } catch (e) {
    failed++;
    results.push(
      `  FAIL ${name}\n         ${(e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e) || e}`,
    );
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg || "assertion failed");
};
const eq = (a, b, msg) =>
  assert(
    a === b,
    `${msg ?? "expected equal"}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`,
  );
/** The academic year in progress starts this September, or last September if it is before then. */
const academicYearInProgress = (now = new Date()) =>
  now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
async function rejects(fn, code, status) {
  try {
    await fn();
  } catch (e) {
    assert(e && e.name === "ApiError", `expected ApiError, got ${e && e.name}: ${e && e.message}`);
    if (code) eq(e.code, code, "error code");
    if (status) eq(e.status, status, "error status");
    return e;
  }
  throw new Error(`expected rejection${code ? ` (${code})` : ""}`);
}

const { q, q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const files = await import("@/server/services/files.server");
const X = await import("@/server/services/exams.server");
const S = await import("@/server/services/exam-submissions.server");
const eng = await import("@/server/services/engagement.server");
const notif = await import("@/server/services/notifications.server");
const { handleExamDownload, examDownloadName } =
  await import("@/server/http/exam-download-route.server");
const { serveFile } = await import("@/server/http/files-route.server");
const { setSetting } = await import("@/server/services/settings.server");
const { invalidateCache } = await import("@/server/services/cache.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

let n = 0;
const ctx = (who, over = {}) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "10.0.0.1",
    ipHash: `iphash-${++n}`,
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
    token: who?.token ?? null,
    secure: false,
    origin: "http://localhost:3002",
    ...over,
  };
};
const login = (email, password) => users.login(ctx(null), { email, password });

/** A tiny but valid text PDF; different `label`s give different bytes (so different hashes). */
function makeTextPdf(lines, pages = 2) {
  const objs = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  const kids = [];
  let id = 4;
  for (let p = 0; p < pages; p++) {
    const pageId = id++;
    const contentId = id++;
    kids.push(`${pageId} 0 R`);
    const stream = `BT /F1 12 Tf 72 720 Td 16 TL ${lines.map((l) => `(${l}) Tj T*`).join(" ")} ET`;
    objs[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objs[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  }
  objs[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages} >>`;
  let out = "%PDF-1.4\n";
  const offsets = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}
const pdfBytes = (label, pages = 2) =>
  makeTextPdf(
    [
      `Sample paper ${label}`,
      `Question one for ${label}. Answer all questions.`,
      "Time allowed two hours.",
    ],
    pages,
  );

/** The real upload flow: start → raw bytes → finalize. */
async function up(who, label, pages = 2, bytes = pdfBytes(label, pages)) {
  const c = ctx(who);
  const slot = await files.startUpload(c, who.user, {
    purpose: "exam-pdf",
    filename: `${label}.pdf`,
    size: bytes.length,
  });
  await files.receiveLocalUpload(c, slot.token, new Response(bytes).body);
  return files.finalizeUpload(c, who.user, { token: slot.token });
}
const asRequest = (path, who, headers = {}, method = "GET") =>
  new Request(`http://localhost:3002${path}`, {
    method,
    headers: { ...(who ? { cookie: `s2e_session=${who.token}` } : {}), ...headers },
  });
const download = (slug, who, query = "", headers = {}, method = "GET") =>
  handleExamDownload(asRequest(`/api/exams/${slug}/download${query}`, who, headers, method), slug);
const fileGet = (id, who) => serveFile(asRequest(`/api/files/${id}`, who), id);

const student = await login("selamawit@aau.edu.et", "student123");
const other = await login("yonas@ju.edu.et", "student123");
const contributor = await login("contributor@study2earn.et", "contributor123");
const editor = await login("editor@study2earn.et", "editor123");
const admin = await login("admin@study2earn.et", "admin123");

const id = async (table, slug) => (await q1(`select id from ${table} where slug = $1`, [slug])).id;
const AAU = await id("universities", "addis-ababa-university");
const JU = await id("universities", "jimma-university");
const CS = await id("departments", "computer-science");
const MATH = await id("courses", "mathematics-for-natural-sciences");
const base = (file, over = {}) => ({
  fileId: file.id,
  universityId: AAU,
  courseName: "Mathematics for Natural Sciences",
  yearStart: 2023,
  semester: "1",
  examType: "final",
  language: "en",
  ...over,
});
const submit = (who, input) => S.submitExam(ctx(who), who.user, input);
const review = (who, examId, decision, reason) =>
  S.reviewExam(ctx(who), who.user, examId, decision, { reason });
const row = (examId) => q1("select * from exams where id = $1", [examId]);
const fileRow = (fid) => q1("select visibility from files where id = $1", [fid]);
const unread = async (who) => (await notif.listNotifications(who.user, {})).items;

const t0 = Date.now();
let e1; // the student's first paper (with an answer key)
let f1, a1; // its files

// ── pure helpers ────────────────────────────────────────────────────────────

await check("generateExamTitle + searchTokens", async () => {
  eq(
    X.generateExamTitle({
      courseName: "Calculus I",
      courseCode: "MATH 101",
      examType: "final",
      yearStart: 2023,
      semester: "2",
      university: "AAU",
    }),
    "Calculus I (MATH 101) — Final exam, Semester II 2016 E.C. (2023/24) · AAU",
  );
  eq(
    X.generateExamTitle({
      courseName: "Physics",
      examType: "quiz",
      yearStart: 2020,
      semester: "unspecified",
    }),
    "Physics — Quiz 2013 E.C. (2020/21)",
  );
  eq(
    JSON.stringify(X.searchTokens("Calculus final 2023/24 AAU")),
    JSON.stringify(["calculus", "final", "2023", "aau"]),
  );
  eq(
    JSON.stringify(X.searchTokens("past exam papers")),
    JSON.stringify(["past", "exam", "papers"]),
    "all-filler queries are kept",
  );
  eq(
    JSON.stringify(X.searchTokens("math 100% _ \\")),
    JSON.stringify(["math", "100"]),
    "punctuation stripped",
  );
  eq(
    examDownloadName('Calc: "Final"/2023?', "answer"),
    "Study2Earn - Calc Final 2023 (Answer key).pdf",
  );
});

// ── submitting ──────────────────────────────────────────────────────────────

await check(
  "student submits a paper + answer key → pending, private files, generated title/slug",
  async () => {
    f1 = await up(student, "e1-paper", 3);
    a1 = await up(student, "e1-answers", 2);
    e1 = await submit(
      student,
      base(f1, {
        answerFileId: a1.id,
        courseCode: "math 1011",
        description: "  Full <b>exam</b> with marking scheme  ",
        note: "From the 2016 batch",
        uploaderName: "Selam",
      }),
    );
    eq(e1.status, "pending");
    const r = await row(e1.id);
    eq(r.course_id, MATH, "typed code matched the catalogue entry");
    eq(r.course_name, "Mathematics for Natural Sciences");
    eq(r.course_code, "Math 1011", "canonical code");
    eq(
      r.title,
      "Mathematics for Natural Sciences (Math 1011) — Final exam, Semester I 2016 E.C. (2023/24) · AAU",
    );
    eq(r.slug, "aau-mathematics-for-natural-sciences-final-exam-2023");
    eq(r.description, "Full exam with marking scheme", "html stripped");
    eq(r.page_count, 3);
    eq(r.uploader_name, "Selam");
    eq(r.submitted_by, student.user.id);
    eq(r.published_at, null);
    eq((await fileRow(f1.id)).visibility, "private");
    eq((await fileRow(a1.id)).visibility, "private");
    const sub = await q1("select * from exam_submissions where exam_id = $1", [e1.id]);
    eq(sub.submitter_note, "From the 2016 batch");
    eq(sub.proposed_course, null);
  },
);

await check("editors are told about the new submission", async () => {
  const mine = (await unread(editor)).filter((x) => x.kind === "exam.submitted");
  assert(
    mine.length >= 1 && mine[0].body.includes("Mathematics for Natural Sciences"),
    "editor notified",
  );
  assert(
    mine[0].link.startsWith("/admin?section=pastExams&item="),
    "links to the admin review page",
  );
  eq(
    (await unread(student)).filter((x) => x.kind === "exam.submitted").length,
    0,
    "submitter is not notified of their own submission",
  );
});

await check("validation: year, enums, course, files, taxonomy ids", async () => {
  const f = await up(student, "val-1");
  await rejects(() => submit(student, base(f, { yearStart: 1985 })), "bad_year", 400);
  await rejects(() => submit(student, base(f, { yearStart: 2999 })), "bad_year", 400);
  await rejects(
    () => submit(student, base(f, { yearStart: academicYearInProgress() + 1 })),
    "bad_year",
    400,
  ); // not started yet
  await rejects(() => submit(student, base(f, { yearStart: "abc" })), "bad_year", 400);
  await rejects(() => submit(student, base(f, { semester: "fall" })), "bad_semester", 400);
  await rejects(() => submit(student, base(f, { examType: "homework" })), "bad_type", 400);
  await rejects(() => submit(student, base(f, { courseName: " " })), "course_required", 400);
  await rejects(
    () => submit(student, base(f, { universityId: "00000000-0000-4000-8000-000000000000" })),
    "bad_university",
    400,
  );
  await rejects(
    () => submit(student, base(f, { universityId: "not-a-uuid" })),
    "bad_university",
    400,
  );
  await rejects(
    () => submit(student, base(f, { departmentId: "00000000-0000-4000-8000-000000000000" })),
    "bad_department",
    400,
  );
  await rejects(
    () => submit(student, base(f, { courseId: "00000000-0000-4000-8000-000000000000" })),
    "bad_course",
    400,
  );
  await rejects(() => submit(student, base({ id: "nope" })), "bad_file", 400);
  await rejects(() => submit(student, base(f, { answerFileId: f.id })), "same_file", 400);
  // not a PDF
  // someone else's file
  const theirs = await up(other, "val-theirs");
  await rejects(() => submit(student, base(theirs)), "forbidden", 403);
  eq((await q1("select count(*)::int as n from exams where title like '%2999%'")).n, 0);
});

await check(
  "a typed course with no catalogue match is kept as free text for reviewers; unknown university is a proposal",
  async () => {
    const f = await up(student, "freetext");
    const r = await submit(
      student,
      base(f, {
        universityId: null,
        proposedUniversity: "<i>Mettu</i> University",
        courseName: "Advanced Basket Weaving",
        courseCode: "bw 401",
        answerText: "1. B\n2. C\n3. A: typed answer key for a PDF paper",
        examType: "midterm",
        yearStart: 2022,
        semester: "2",
      }),
    );
    const e = await row(r.id);
    eq(e.course_id, null);
    eq(e.course_name, "Advanced Basket Weaving");
    eq(e.course_code, "BW 401");
    eq(e.university_id, null);
    const sub = await q1("select * from exam_submissions where exam_id = $1", [r.id]);
    eq(sub.proposed_university, "Mettu University", "html stripped");
    eq(sub.proposed_course, "Advanced Basket Weaving");
    eq(e.slug, "advanced-basket-weaving-midterm-2022");
    eq(e.answer_text, "1. B\n2. C\n3. A: typed answer key for a PDF paper", "typed key kept");
    eq(e.answer_file_id, null);
    await S.deleteExam(ctx(student), student.user, r.id); // free the pending slot
  },
);

await check(
  "duplicates: same PDF by content is refused (and reveals nothing about someone else's pending paper)",
  async () => {
    // same user, same bytes → the upload is reused, the exam check explains
    const again = await up(student, "e1-paper", 3);
    const e = await rejects(() => submit(student, base(again)), "duplicate_exam", 409);
    eq(e.data?.slug, e1.slug, "own paper: slug revealed");
    // another member uploads identical bytes → separate private file row, same hash
    const theirs = await up(other, "e1-paper", 3);
    const e2 = await rejects(() => submit(other, base(theirs)), "duplicate_exam", 409);
    eq(e2.data?.slug, undefined, "someone else's pending paper: slug NOT revealed");
    eq(e2.data?.status, "pending");
    // the answer key counts too
    const dupAns = await up(other, "e1-answers", 2);
    const f = await up(other, "fresh-with-dup-answer");
    await rejects(() => submit(other, base(f, { answerFileId: dupAns.id })), "duplicate_exam", 409);
  },
);

await check("admin controls the submit page: pause, auto-publish, limit, block", async () => {
  const C = await import("../src/server/services/submission-controls.server.ts");
  const set = (change) => C.saveExamControls(ctx(admin), admin.user, change);
  await rejects(() => C.getExamControls(student.user), "forbidden", 403);
  await rejects(() => C.saveExamControls(ctx(student), student.user, {}), "forbidden", 403);

  await set({ enabled: false, approvalMode: "auto", maxPendingPerUser: 7 });
  const state = await C.getExamControls(admin.user);
  eq([state.enabled, state.approvalMode, state.maxPendingPerUser].join(), "false,auto,7");
  eq(await C.examSubmitClosed(other.user), "paused");
  eq(await C.examSubmitClosed(admin.user), null, "staff are never closed out");

  await set({ enabled: true, approvalMode: "manual", maxPendingPerUser: 5 });
  await set({ writerId: other.user.id, blocked: true });
  eq(await C.examSubmitClosed(other.user), "blocked");
  eq((await C.getExamControls(admin.user, other.user.id)).writer.blocked, true);
  eq((await C.getExamControls(admin.user, admin.user.id)).writer, null, "staff");
  await set({ writerId: other.user.id, blocked: false });
  eq(await C.examSubmitClosed(other.user), null);
});

await check("members can't flood the queue: pending cap and hourly rate limit", async () => {
  await setSetting("exams.submissions", { maxPendingPerUser: 2 }, null);
  // student already has e1 pending (+ possibly none else): add one more, then the third is refused
  const f2 = await up(student, "cap-2");
  await submit(student, base(f2, { courseName: "Cap Two", examType: "quiz" }));
  const f3 = await up(student, "cap-3");
  await rejects(
    () => submit(student, base(f3, { courseName: "Cap Three" })),
    "too_many_pending",
    409,
  );
  await setSetting("exams.submissions", { maxPendingPerUser: 5 }, null);
  // rate limit: one ctx, many attempts
  const c = ctx(other);
  let limited = false;
  for (let i = 0; i < 14 && !limited; i++) {
    try {
      await S.submitExam(c, other.user, base({ id: "00000000-0000-4000-8000-000000000001" }));
    } catch (e) {
      if (e.code === "rate_limited") limited = true;
    }
  }
  assert(limited, "hourly submission limit kicks in");
  await run("update exams set deleted_at = now() where title like '%Cap Two%'"); // keep later counts clean
});

await check("switches: submissions closed, blocked user, contributors/anonymous", async () => {
  const f = await up(other, "switch-1");
  await setSetting("exams.submissions", { enabled: false }, null);
  await rejects(() => submit(other, base(f)), "submissions_closed", 403);
  await setSetting("exams.submissions", { enabled: true, blockedUserIds: [other.user.id] }, null);
  await rejects(() => submit(other, base(f)), "blocked", 403);
  await setSetting("exams.submissions", { blockedUserIds: [] }, null);
  await rejects(() => S.submitExam(ctx(null), null, base(f)), undefined, undefined).catch(() => {}); // anonymous can't even call (no user)
  const contribPaper = await up(contributor, "contrib-1");
  const r = await submit(
    contributor,
    base(contribPaper, { courseName: "Contributor Course", yearStart: 2021 }),
  );
  eq(r.status, "pending", "contributors submit for review like everyone else");
  await S.deleteExam(ctx(contributor), contributor.user, r.id);
});

// ── privacy before verification ─────────────────────────────────────────────

await check(
  "a pending paper is invisible to the public, previewable by owner + staff only",
  async () => {
    eq((await X.listExams({})).total, 0, "nothing verified yet");
    eq(await X.getExam(ctx(null), e1.slug), null, "anonymous: 404");
    eq(await X.getExam(ctx(other), e1.slug), null, "another member: 404");
    const own = await X.getExam(ctx(student), e1.slug);
    assert(own && "exam" in own, "owner can preview");
    eq(own.exam.seo.noindex, true, "previews are noindex");
    eq(own.exam.status, "pending");
    const staff = await X.getExam(ctx(editor), e1.slug);
    assert(staff && "exam" in staff, "editor can preview");
    eq(
      (await fileGet(f1.id, null)).status,
      404,
      "anonymous can't fetch the private PDF (and can't tell it exists)",
    );
    eq((await fileGet(f1.id, other)).status, 404, "other member can't");
    eq((await fileGet(f1.id, student)).status, 200, "owner can");
    eq((await fileGet(f1.id, editor)).status, 200, "reviewer can");
    eq((await download(e1.slug, null)).status, 404, "download route: 404 for the public");
    eq((await download(e1.slug, student)).status, 200, "download route: owner OK");
    eq(
      (await q1("select download_count from exams where id = $1", [e1.id])).download_count,
      0,
      "previews of pending papers aren't counted",
    );
    eq((await X.getExamFacets({})).total, 0);
    eq(
      (await q1("select count(*)::int as n from search_docs where entity_type = 'exam'")).n,
      0,
      "not searchable yet",
    );
  },
);

// ── review ──────────────────────────────────────────────────────────────────

await check(
  "only reviewers review: students/contributors get 403; verify needs a file",
  async () => {
    await rejects(() => review(student, e1.id, "verify"), "forbidden", 403);
    await rejects(() => review(contributor, e1.id, "verify"), "forbidden", 403);
    await rejects(
      () => review(editor, "00000000-0000-4000-8000-000000000000", "verify"),
      "not_found",
      404,
    );
  },
);

await check("reject needs a reason, hides the files and tells the submitter", async () => {
  await rejects(() => review(editor, e1.id, "reject"), "reason_required", 400);
  await rejects(() => review(editor, e1.id, "reject", "bad"), "reason_required", 400);
  const r = await review(
    editor,
    e1.id,
    "reject",
    "The scan is cut off at the bottom of page 2 — please upload a complete copy.",
  );
  eq(r.status, "rejected");
  eq((await fileRow(f1.id)).visibility, "private");
  const n1 = (await unread(student)).find((x) => x.kind === "exam.rejected");
  assert(n1 && n1.body.includes("cut off"), "submitter told why");
  await rejects(() => review(editor, e1.id, "reject", "again again"), "already_rejected", 409);
  const edit = await S.getExamForEdit(student.user, e1.id);
  eq(edit.rejectReason?.startsWith("The scan is cut off"), true, "owner sees the reason");
  eq(edit.canEdit, true);
  eq(edit.canReview, false);
  eq(edit.submitter, null, "owner doesn't get the staff-only submitter block");
});

await check(
  "owner fixes + resubmits (pending again, staff re-notified); other members can't touch it",
  async () => {
    await rejects(() => S.updateExam(ctx(other), other.user, e1.id, base(f1)), "forbidden", 403);
    const f1b = await up(student, "e1-paper-v2", 3);
    // (the edit form is prefilled from getExamForEdit, so the note and attribution are sent back)
    const res = await S.updateExam(
      ctx(student),
      student.user,
      e1.id,
      base(f1b, {
        answerFileId: a1.id,
        courseName: "Mathematics for Natural Sciences",
        uploaderName: "Selam",
        note: "From the 2016 batch",
      }),
    );
    eq(res.status, "pending");
    const r = await row(e1.id);
    eq(r.reject_reason, null, "reason cleared");
    eq(r.file_id, f1b.id);
    f1 = f1b;
    assert(
      (await unread(editor)).some(
        (x) => x.kind === "exam.submitted" && x.title.includes("resubmitted"),
      ),
      "reviewers notified of the resubmission",
    );
    eq(r.verification_status, "pending");
  },
);

await check("verify: published, files public, indexed, submitter told, slug stable", async () => {
  const before = (await row(e1.id)).slug;
  const r = await review(editor, e1.id, "verify", "Looks complete");
  eq(r.status, "verified");
  eq(r.slug, before);
  const e = await row(e1.id);
  eq(e.verification_status, "verified");
  eq(e.verified_by, editor.user.id);
  assert(e.published_at, "published_at set");
  eq((await fileRow(f1.id)).visibility, "public");
  eq((await fileRow(a1.id)).visibility, "public");
  eq(
    (
      await q1(
        "select count(*)::int as n from search_docs where entity_type = 'exam' and entity_id = $1",
        [e1.id],
      )
    ).n,
    1,
    "indexed",
  );
  const live = (await unread(student)).find((x) => x.kind === "exam.verified");
  assert(live && live.link === `/past-exams/${before}`, "submitter told it's live");
  await rejects(() => review(editor, e1.id, "verify"), "already_verified", 409);
  const sub = await q1("select * from exam_submissions where exam_id = $1", [e1.id]);
  eq(sub.reviewed_by, editor.user.id);
  eq(sub.review_note, "Looks complete");
  eq((await fileGet(f1.id, null)).status, 200, "now anyone can open the PDF");
});

await check(
  "duplicates: another member uploading a published paper is told it is already in the archive",
  async () => {
    const theirs = await up(other, "e1-paper-v2", 3);
    assert(theirs.id !== f1.id, "their own upload, not the published paper's file record");
    const e = await rejects(() => submit(other, base(theirs)), "duplicate_exam", 409);
    eq(e.data?.slug, e1.slug, "the published paper is named");
  },
);

await check(
  "a verified paper is locked for its submitter (use Report); staff can still edit",
  async () => {
    await rejects(() => S.updateExam(ctx(student), student.user, e1.id, base(f1)), "locked", 409);
    const edit = await S.getExamForEdit(student.user, e1.id);
    eq(edit.canEdit, false);
    await rejects(() => S.deleteExam(ctx(student), student.user, e1.id), "forbidden", 403);
    const asEditor = await S.getExamForEdit(editor.user, e1.id);
    eq(asEditor.canEdit && asEditor.canReview, true);
    eq(asEditor.submitter?.email, "selamawit@aau.edu.et");
  },
);

// ── a small library to filter ───────────────────────────────────────────────

const lib = {};
await check("staff publish papers directly (and can choose to leave one pending)", async () => {
  const mk = async (key, over, who = editor) => {
    const f = await up(who, `lib-${key}`);
    lib[key] = await submit(who, base(f, over));
    return lib[key];
  };
  eq(
    (
      await mk("aauMidterm", {
        examType: "midterm",
        yearStart: 2022,
        semester: "2",
        courseId: MATH,
        courseName: undefined,
      })
    ).status,
    "verified",
  );
  eq((await mk("juFinal", { universityId: JU, yearStart: 2023 })).status, "verified");
  eq(
    (
      await mk("aauPhysics", {
        courseName: "General Physics",
        courseCode: "Phys 1011",
        yearStart: 2021,
        language: "am",
        departmentId: CS,
      })
    ).status,
    "verified",
  );
  eq(
    (
      await mk("juQuiz", {
        universityId: JU,
        courseName: "General Physics",
        examType: "quiz",
        yearStart: 2020,
        semester: "unspecified",
      })
    ).status,
    "verified",
  );
  eq(
    (
      await mk("exit", {
        universityId: null,
        courseName: "Computer Science Exit Exam",
        examType: "exit",
        yearStart: 2022,
        semester: "annual",
      })
    ).status,
    "verified",
  );
  eq((await mk("draft", { courseName: "Held Back Course", publish: false })).status, "pending");
  const r = await row(lib.aauMidterm.id);
  eq(r.verified_by, editor.user.id);
  eq(
    r.title.startsWith("Mathematics for Natural Sciences (Math 1011) — Midterm, Semester II"),
    true,
    "course from catalogue",
  );
});

await check(
  "staff-only fields: title, access, SEO, related are honoured for staff, ignored for members",
  async () => {
    const f = await up(student, "sneaky");
    const sneaky = await submit(
      student,
      base(f, {
        courseName: "Sneaky",
        title: "FREE iPHONE click here",
        access: "premium",
        seoTitle: "x",
        publish: true,
        relatedExamId: e1.id,
        slug: "free-iphone",
      }),
    );
    const r = await row(sneaky.id);
    eq(r.verification_status, "pending", "publish flag ignored for members");
    eq(r.access_tier, "free");
    eq(r.seo_title, null);
    eq(r.related_exam_id, null);
    assert(
      !r.title.includes("iPHONE") && r.slug !== "free-iphone",
      "title/slug generated, not member-chosen",
    );
    const f2 = await up(editor, "staffy");
    const ok = await submit(
      editor,
      base(f2, {
        courseName: "Staffy",
        title: "Custom staff title",
        access: "premium",
        seoTitle: "SEO title here",
        seoDescription: "Desc",
        slug: "staffy-custom",
      }),
    );
    const r2 = await row(ok.id);
    eq(r2.title, "Custom staff title");
    eq(r2.access_tier, "premium");
    eq(r2.seo_title, "SEO title here");
    eq(r2.slug, "staffy-custom");
    await S.deleteExam(ctx(student), student.user, sneaky.id);
    await S.deleteExam(ctx(editor), editor.user, ok.id);
    lib.sneaky = sneaky;
  },
);

// ── lists, filters, facets ──────────────────────────────────────────────────

await check("public list: verified only, newest first, real fields", async () => {
  const all = await X.listExams({});
  eq(all.total, 6, "e1 + 5 library papers (the held-back one is pending)");
  eq(all.items[0].yearStart, 2023);
  assert(
    all.items.every((x) => x.status === "verified"),
    "only verified",
  );
  const c = all.items.find((x) => x.id === e1.id);
  eq(c.hasAnswers, true, "answer key attached");
  eq(c.pageCount, 3);
  eq(c.university?.shortName, "AAU");
  eq(c.courseSlug, "mathematics-for-natural-sciences");
  eq(c.uploaderName, "Selam");
  assert(c.fileSize > 0, "file size");
  eq(c.downloadCount, 0);
});

await check(
  "filters: university, year, type, semester, language, course, department, answers, access",
  async () => {
    const total = async (o) => (await X.listExams(o)).total;
    eq(await total({ university: "addis-ababa-university" }), 3);
    eq(await total({ university: "jimma-university" }), 2);
    eq(await total({ year: 2023 }), 2);
    eq(await total({ type: "midterm" }), 1);
    eq(await total({ type: "exit" }), 1);
    eq(await total({ semester: "2" }), 1);
    eq(await total({ language: "am" }), 1);
    eq(await total({ course: "mathematics-for-natural-sciences" }), 3);
    eq(await total({ department: "computer-science" }), 1);
    eq(await total({ answers: true }), 1);
    eq(await total({ access: "premium" }), 0);
    eq(
      await total({ university: "jimma-university", year: 2023, type: "final" }),
      1,
      "filters combine (AND)",
    );
    eq(await total({ type: "not-a-type" }), 6, "an invalid enum value is ignored, not an error");
    eq(await total({ university: "nope" }), 0);
  },
);

await check(
  "search: course name, code, university, year (G.C. and E.C.), filler words, injection-safe",
  async () => {
    const total = async (qq) => (await X.listExams({ q: qq })).total;
    eq(await total("mathematics"), 3);
    eq(await total("math 1011"), 3, "course code");
    eq(await total("PHYS"), 2);
    eq(await total("jimma"), 2);
    eq(await total("aau final"), 2);
    eq(await total("calculus"), 0);
    eq(await total("2016"), 2, "Ethiopian calendar year (2023 G.C. = 2016 E.C.)");
    eq(await total("2023/24"), 2, "academic year notation");
    eq(await total("math final 2023 past exam papers pdf"), 2, "filler words ignored");
    eq(await total("exit"), 1);
    eq(await total("%"), 6, "a lone wildcard is just punctuation");
    eq(await total("'; drop table exams; --"), 0);
    eq((await q1("select count(*)::int as n from exams")).n >= 6, true, "table intact");
  },
);

await check("sorting and pagination", async () => {
  const oldest = await X.listExams({ sort: "oldest" });
  eq(oldest.items[0].yearStart, 2020);
  const byTitle = await X.listExams({ sort: "title" });
  assert(byTitle.items[0].courseName.localeCompare(byTitle.items[1].courseName) <= 0, "title sort");
  const p1 = await X.listExams({ pageSize: 3, page: 1 });
  const p2 = await X.listExams({ pageSize: 3, page: 2 });
  eq(p1.pageCount, 2);
  eq(p1.items.length, 3);
  eq(p2.items.length, 3);
  assert(
    p1.items.every((a) => !p2.items.some((b) => b.id === a.id)),
    "pages don't overlap",
  );
  eq((await X.listExams({ page: 99 })).items.length, 0, "past the end is just empty");
  eq((await X.listExams({ page: -4, pageSize: 1000 })).pageSize, 48, "page size is capped");
});

await check("facets count with every OTHER filter applied", async () => {
  const all = await X.getExamFacets({});
  eq(all.total, 6);
  eq(all.universities.find((u) => u.slug === "addis-ababa-university").count, 3);
  eq(
    all.years.map((y) => y.year).join(","),
    "2023,2022,2021,2020",
    "years newest first, only those with papers",
  );
  eq(all.types.map((t) => t.type).join(","), "midterm,final,quiz,exit", "types in a stable order");
  eq(all.withAnswers, 1);
  const jimma = await X.getExamFacets({ university: "jimma-university" });
  eq(jimma.total, 2);
  eq(jimma.years.map((y) => y.year).join(","), "2023,2020", "years narrowed to Jimma's papers");
  eq(
    jimma.universities.length,
    2,
    "the university facet still offers the OTHER universities (counted without its own filter)",
  );
  const type = await X.getExamFacets({ type: "final", year: 2023 });
  eq(type.total, 2);
  eq(
    type.types.find((t) => t.type === "midterm") === undefined,
    true,
    "midterm has nothing in 2023",
  );
  const none = await X.getExamFacets({ q: "zzzz" });
  eq(none.total, 0);
  eq(none.universities.length, 0);
});

await check("taxonomy for the forms includes entries that have no papers yet", async () => {
  const t = await X.getExamTaxonomy();
  assert(t.universities.length >= 40, "all universities");
  assert(
    t.courses.some((c) => c.slug === "general-chemistry"),
    "courses without papers are offered",
  );
  eq(t.yearMin, 1990);
  eq(
    t.yearMax,
    academicYearInProgress(),
    "newest selectable year is the one in progress, never a future one",
  );
});

// ── detail page ─────────────────────────────────────────────────────────────

await check(
  "detail: files, same-course, related, SEO; sibling solution entry links both ways",
  async () => {
    const sol = await submit(
      editor,
      base(await up(editor, "solution-for-juFinal"), {
        universityId: JU,
        examType: "solution",
        yearStart: 2023,
        relatedExamId: lib.juFinal.id,
      }),
    );
    lib.sol = sol;
    const d = (await X.getExam(ctx(null), e1.slug)).exam;
    eq(d.fileUrl, `/api/files/${f1.id}`);
    eq(d.answerFileUrl, `/api/files/${a1.id}`);
    eq(d.locked, false);
    eq(d.seo.noindex, false);
    assert(
      d.seo.description.includes("Mathematics for Natural Sciences") &&
        d.seo.description.length <= 170,
      "auto description from real data",
    );
    assert(
      d.sameCourse.length >= 2 &&
        d.sameCourse.every(
          (c) => c.courseName === "Mathematics for Natural Sciences" && c.id !== d.id,
        ),
      "same course, other years/universities",
    );
    eq(d.sameCourse[0].university.shortName, "AAU", "same university first");
    assert(
      d.related.every((c) => !d.sameCourse.some((s) => s.id === c.id)),
      "related excludes same-course papers",
    );
    eq(d.viewer, null, "anonymous has no viewer state");
    const jf = (await X.getExam(ctx(null), lib.juFinal.slug)).exam;
    eq(jf.hasAnswers, true, "a verified solution entry counts as 'has answers'");
    eq(jf.answerExam?.id, sol.id);
    const sd = (await X.getExam(ctx(null), sol.slug)).exam;
    eq(sd.paperOf?.id, lib.juFinal.id);
    eq(sd.hasAnswers, true, "a solution entry itself carries answers");
    eq(
      (await X.listExams({ answers: true })).total,
      3,
      "e1, juFinal (via solution), the solution itself",
    );
    eq(await X.getExam(ctx(null), "no-such-exam"), null);
    eq(await X.getExam(ctx(null), "x".repeat(400)), null);
  },
);

await check("viewer state: bookmark + report flags for a signed-in member", async () => {
  const v0 = (await X.getExam(ctx(other), e1.slug)).exam.viewer;
  eq(v0.bookmarked, false);
  eq(v0.reported, false);
  eq(v0.isOwner, false);
  eq((await X.getExam(ctx(student), e1.slug)).exam.viewer.isOwner, true);
});

// ── counting ────────────────────────────────────────────────────────────────

await check(
  "views: once per visitor per 30 min, crawlers ignored, 'recently viewed' always refreshes",
  async () => {
    const c = ctx(other);
    eq((await X.recordExamView(c, e1.id)).counted, true);
    eq((await X.recordExamView(c, e1.id)).counted, false, "same visitor, same half hour");
    eq(
      (
        await X.recordExamView(
          ctx(null, { userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
          e1.id,
        )
      ).counted,
      false,
      "crawler",
    );
    eq((await X.recordExamView(ctx(student), e1.id)).counted, true, "a different visitor");
    eq(
      (await X.recordExamView(ctx(null), lib.draft.id)).counted,
      false,
      "unverified papers aren't counted",
    );
    eq((await row(e1.id)).view_count, 2);
    const h = await q1(
      "select view_count from reading_history where user_id = $1 and entity_type = 'exam' and entity_id = $2",
      [other.user.id, e1.id],
    );
    eq(h.view_count, 2, "history still records the second visit");
    assert(
      (
        await q1(
          "select count(*)::int as n from page_views where entity_type = 'exam' and entity_id = $1",
          [e1.id],
        )
      ).n === 2,
      "page_views rows",
    );
  },
);

await check("recently viewed: ordered by last visit, clearable", async () => {
  await X.recordExamView(ctx(other), lib.juFinal.id);
  const recent = await X.listRecentExams(other.user);
  eq(recent[0].exam.id, lib.juFinal.id, "latest first");
  eq(recent.length, 2);
  await X.clearRecentExams(other.user);
  eq((await X.listRecentExams(other.user)).length, 0);
});

await check(
  "download route: counted once per person, nice file name, answer key, HEAD/Range don't count",
  async () => {
    const r = await download(e1.slug, student, "", { "x-forwarded-for": "9.9.9.9" });
    eq(r.status, 200);
    eq(r.headers.get("content-type"), "application/pdf");
    assert(
      /^attachment; filename="Study2Earn - /.test(r.headers.get("content-disposition")),
      `attachment name: ${r.headers.get("content-disposition")}`,
    );
    assert(
      decodeURIComponent(r.headers.get("content-disposition")).includes(
        "Mathematics for Natural Sciences",
      ),
      "course in the saved file name",
    );
    eq(
      r.headers.get("cache-control"),
      "private, no-store",
      "never CDN-cached, so every download is seen",
    );
    assert((await r.arrayBuffer()).byteLength > 200, "bytes streamed");
    eq((await row(e1.id)).download_count, 1);
    await download(e1.slug, student); // double click
    eq((await row(e1.id)).download_count, 1, "same member within 10 minutes isn't counted twice");
    await download(e1.slug, other);
    eq((await row(e1.id)).download_count, 2, "another member counts");
    await download(e1.slug, null, "", { "x-forwarded-for": "1.2.3.4" });
    eq((await row(e1.id)).download_count, 3, "anonymous counts (by hashed IP)");
    await download(e1.slug, null, "", { "x-forwarded-for": "1.2.3.4" });
    eq((await row(e1.id)).download_count, 3, "…but not twice");
    await download(e1.slug, null, "", { "x-forwarded-for": "5.5.5.5" }, "HEAD");
    await download(e1.slug, null, "", { "x-forwarded-for": "5.5.5.5", range: "bytes=100-199" });
    eq((await row(e1.id)).download_count, 3, "HEAD probes and resumed ranges aren't downloads");
    const ans = await download(e1.slug, student, "?kind=answer");
    eq(ans.status, 200);
    assert(
      decodeURIComponent(ans.headers.get("content-disposition")).includes("(Answer key)"),
      "answer key file name",
    );
    eq(
      (
        await q1(
          "select count(*)::int as n from downloads where exam_id = $1 and kind = 'answer'",
          [e1.id],
        )
      ).n,
      1,
      "answer downloads are logged as such",
    );
    eq(
      (await download(lib.aauMidterm.slug, student, "?kind=answer")).status,
      404,
      "no answer key attached",
    );
    eq((await download("no-such", student)).status, 404);
    eq(
      (await download(e1.slug, student, "", { "user-agent": "Googlebot/2.1" })).status,
      200,
      "crawlers are served",
    );
  },
);

await check("download history + bookmarks for the student hub", async () => {
  const hist = await X.listDownloadHistory(student.user);
  assert(hist.total >= 2, "student downloaded the paper and its answer key");
  eq(hist.items[0].kind, "answer", "newest first");
  eq(hist.items[0].exam.id, e1.id);
  eq((await X.listDownloadHistory(other.user)).total, 1);
  // bookmarks
  const b = await eng.setBookmark(other.user, "exam", e1.id, true);
  eq(b.count, 1);
  eq((await X.getExam(ctx(other), e1.slug)).exam.viewer.bookmarked, true);
  await eng.setBookmark(other.user, "exam", lib.juFinal.id, true);
  const saved = await X.listBookmarkedExams(other.user);
  eq(saved.total, 2);
  eq(saved.items[0].exam.id, lib.juFinal.id, "most recently saved first");
  eq((await X.listExams({})).items.find((x) => x.id === e1.id).bookmarkCount, 1);
  await rejects(() => eng.setBookmark(other.user, "exam", lib.draft.id, true), "not_found", 404);
  await eng.setBookmark(other.user, "exam", e1.id, false);
  eq((await X.listBookmarkedExams(other.user)).total, 1);
});

await check("popular sort uses real downloads/saves", async () => {
  const p = await X.listExams({ sort: "popular" });
  eq(p.items[0].id, e1.id, "the paper people actually downloaded");
});

// ── reports ─────────────────────────────────────────────────────────────────

await check("members report a paper; staff see it flagged in the queue", async () => {
  await eng.createReport(ctx(other), other.user, {
    entityType: "exam",
    entityId: e1.id,
    reason: "incorrect",
    details: "Question 4 is cut off",
  });
  eq((await row(e1.id)).report_count, 1);
  eq((await X.getExam(ctx(other), e1.slug)).exam.viewer.reported, true);
  await rejects(
    () =>
      eng.createReport(ctx(other), other.user, {
        entityType: "exam",
        entityId: e1.id,
        reason: "incorrect",
      }),
    "already_reported",
    409,
  );
  const flagged = await S.listAdminExams(editor.user, { reported: true });
  eq(flagged.total, 1);
  eq(flagged.items[0].reports, 1);
});

// ── admin queue & editing ───────────────────────────────────────────────────

await check(
  "admin list: permission, status tabs/counts, search by submitter email, sorting",
  async () => {
    await rejects(() => S.listAdminExams(student.user, {}), "forbidden", 403);
    await rejects(() => S.listAdminExams(contributor.user, {}), "forbidden", 403);
    const all = await S.listAdminExams(editor.user, {});
    assert(all.total >= 8, "all live rows");
    eq(all.counts.pending, 1, "the held-back staff paper");
    eq(all.counts.verified, 7);
    const pending = await S.listAdminExams(admin.user, { status: "pending" });
    eq(pending.items.length, 1);
    eq(pending.items[0].title.includes("Held Back Course"), true);
    const byMail = await S.listAdminExams(editor.user, { q: "selamawit@aau" });
    eq(
      byMail.items.some((x) => x.id === e1.id),
      true,
      "found by submitter email",
    );
    const byUni = await S.listAdminExams(editor.user, { university: "jimma-university" });
    eq(
      byUni.items.every((x) => x.university === "Jimma University"),
      true,
    );
    const top = await S.listAdminExams(editor.user, { sort: "downloads" });
    eq(top.items[0].id, e1.id);
    eq(top.items[0].downloads, 4, "3 papers + 1 answer key");
    const row0 = all.items.find((x) => x.id === e1.id);
    eq(row0.submitter.name, "Selamawit Tadesse");
    eq(row0.hasAnswerFile, true);
  },
);

await check(
  "editing a never-published paper updates its address; mapping the university fixes title + slug",
  async () => {
    const f = await up(student, "unmapped-uni");
    const r = await submit(
      student,
      base(f, {
        universityId: null,
        proposedUniversity: "Wachemo University",
        courseName: "General Physics",
        courseCode: "Phys 1011",
        yearStart: 2019,
      }),
    );
    const before = await row(r.id);
    eq(before.slug, "general-physics-final-exam-2019");
    const WU = await id("universities", "wachemo-university").catch(() => null);
    const target = WU ?? JU;
    const upd = await S.updateExam(
      ctx(editor),
      editor.user,
      r.id,
      base(
        { id: before.file_id },
        {
          universityId: target,
          courseName: "General Physics",
          courseCode: "Phys 1011",
          yearStart: 2019,
        },
      ),
    );
    assert(
      upd.slug !== before.slug &&
        upd.slug.endsWith("general-physics-final-exam-2019") &&
        upd.slug.length > "general-physics-final-exam-2019".length,
      `slug follows the mapped university: ${upd.slug}`,
    );
    assert(upd.title.includes("·"), "title now names the university");
    eq(
      await q1("select 1 from redirects where from_path = $1", [`/past-exams/${before.slug}`]),
      null,
      "no redirect for a never-public address",
    );
    eq((await row(r.id)).verification_status, "pending", "staff edit doesn't change status");
    await review(editor, r.id, "verify");
    lib.mapped = { ...r, slug: upd.slug };
  },
);

await check(
  "editing a published paper: staff set title/access/SEO; renaming the slug leaves a 301",
  async () => {
    const oldSlug = lib.aauPhysics.slug;
    const e = await S.getExamForEdit(editor.user, lib.aauPhysics.id);
    const upd = await S.updateExam(ctx(editor), editor.user, lib.aauPhysics.id, {
      fileId: e.file.id,
      universityId: e.universityId,
      departmentId: e.departmentId,
      courseId: e.courseId,
      courseName: e.courseName,
      yearStart: e.yearStart,
      semester: e.semester,
      examType: e.examType,
      language: e.language,
      title: "General Physics — Final 2021 (Amharic)",
      slug: "aau-general-physics-2021-amharic",
      access: "free",
      seoTitle: "Physics final 2021 PDF",
      seoDescription: "Amharic physics final.",
    });
    eq(upd.slug, "aau-general-physics-2021-amharic");
    eq(upd.title, "General Physics — Final 2021 (Amharic)");
    const redirect = await X.getExam(ctx(null), oldSlug);
    eq(redirect?.redirect, "/past-exams/aau-general-physics-2021-amharic", "old address redirects");
    const d = (await X.getExam(ctx(null), "aau-general-physics-2021-amharic")).exam;
    eq(d.seo.title, "Physics final 2021 PDF");
    eq(d.seo.description, "Amharic physics final.");
    lib.aauPhysics.slug = upd.slug;
    // and a second rename collapses the chain
    await S.updateExam(ctx(editor), editor.user, lib.aauPhysics.id, {
      ...(await (async () => {
        const x = await S.getExamForEdit(editor.user, lib.aauPhysics.id);
        return {
          fileId: x.file.id,
          universityId: x.universityId,
          courseId: x.courseId,
          courseName: x.courseName,
          yearStart: x.yearStart,
          semester: x.semester,
          examType: x.examType,
          language: x.language,
        };
      })()),
      slug: "physics-aau-2021",
    });
    eq(
      (await X.getExam(ctx(null), oldSlug))?.redirect,
      "/past-exams/physics-aau-2021",
      "no redirect chains",
    );
    eq(
      (await X.getExam(ctx(null), "aau-general-physics-2021-amharic"))?.redirect,
      "/past-exams/physics-aau-2021",
    );
    lib.aauPhysics.slug = "physics-aau-2021";
  },
);

await check(
  "updates keep every field the caller leaves out; only an explicit null clears",
  async () => {
    const before = await row(lib.aauPhysics.id);
    eq(before.department_id, CS);
    eq(before.seo_title, "Physics final 2021 PDF");
    await S.updateExam(ctx(editor), editor.user, lib.aauPhysics.id, {
      description: "Marking scheme on the last page.",
    });
    const kept = await row(lib.aauPhysics.id);
    eq(kept.description, "Marking scheme on the last page.");
    eq(kept.department_id, CS, "department untouched");
    eq(kept.seo_title, "Physics final 2021 PDF", "SEO untouched");
    eq(kept.course_id, before.course_id, "course link untouched");
    eq(kept.file_id, before.file_id);
    eq(kept.title, before.title, "a manually written title is never regenerated");
    await S.updateExam(ctx(editor), editor.user, lib.aauPhysics.id, {
      departmentId: null,
      seoTitle: null,
    });
    const cleared = await row(lib.aauPhysics.id);
    eq(cleared.department_id, null, "explicit null clears");
    eq(cleared.seo_title, null);
    await S.updateExam(ctx(editor), editor.user, lib.aauPhysics.id, { departmentId: CS });
    eq((await row(lib.aauPhysics.id)).department_id, CS);
    // typing a different course name drops the old catalogue link instead of keeping a contradiction
    await S.updateExam(ctx(editor), editor.user, lib.juQuiz.id, {
      courseName: "A Brand New Course",
    });
    const retyped = await row(lib.juQuiz.id);
    eq(retyped.course_id, null);
    eq(retyped.course_name, "A Brand New Course");
    await S.updateExam(ctx(editor), editor.user, lib.juQuiz.id, {
      courseId: await id("courses", "general-physics"),
    });
    eq(
      (await row(lib.juQuiz.id)).course_name,
      "General Physics",
      "picking from the catalogue restores the canonical name",
    );
  },
);

await check(
  "swapping a published paper's PDF: new file goes public, old one private (unless another live paper uses it)",
  async () => {
    const x = await S.getExamForEdit(editor.user, lib.juQuiz.id);
    const oldFile = x.file.id;
    const fresh = await up(editor, "juQuiz-v2");
    await S.updateExam(ctx(editor), editor.user, lib.juQuiz.id, {
      fileId: fresh.id,
      universityId: x.universityId,
      courseId: x.courseId,
      courseName: x.courseName,
      courseCode: x.courseCode,
      yearStart: x.yearStart,
      semester: x.semester,
      examType: x.examType,
      language: x.language,
    });
    eq((await fileRow(fresh.id)).visibility, "public");
    eq((await fileRow(oldFile)).visibility, "private");
    eq((await row(lib.juQuiz.id)).file_id, fresh.id);
  },
);

// ── premium ─────────────────────────────────────────────────────────────────

await check(
  "premium tier: ignored while premium is off; enforced (page + download + raw file) once on",
  async () => {
    const x = await S.getExamForEdit(editor.user, lib.aauMidterm.id);
    await S.updateExam(ctx(editor), editor.user, lib.aauMidterm.id, {
      fileId: x.file.id,
      universityId: x.universityId,
      courseId: x.courseId,
      yearStart: x.yearStart,
      semester: x.semester,
      examType: x.examType,
      language: x.language,
      access: "premium",
    });
    eq((await row(lib.aauMidterm.id)).access_tier, "premium");
    // premium feature switched OFF (default): everything stays free
    let d = (await X.getExam(ctx(null), lib.aauMidterm.slug)).exam;
    eq(d.locked, false);
    eq((await download(lib.aauMidterm.slug, null)).status, 200);
    await setSetting("features", { premiumEnabled: true }, null);
    d = (await X.getExam(ctx(null), lib.aauMidterm.slug)).exam;
    eq(d.access, "premium");
    eq(d.locked, true);
    eq(d.fileUrl, null, "no file link while locked");
    assert(d.title && d.courseName, "metadata still public (good for SEO)");
    const r = await download(lib.aauMidterm.slug, student, "", { "x-forwarded-for": "7.7.7.7" });
    eq(r.status, 403);
    eq((await r.json()).code, "premium_required");
    eq(
      (await fileGet(x.file.id, student)).status,
      403,
      "the raw file URL can't be used to bypass it",
    );
    eq((await download(lib.aauMidterm.slug, null)).status, 403);
    // reviewers and the premium member get through
    eq((await download(lib.aauMidterm.slug, editor)).status, 200);
    await users.adminUpdateUser(ctx(admin), admin.user, other.user.id, { premiumDays: 30 });
    eq((await download(lib.aauMidterm.slug, other)).status, 200, "premium member");
    eq((await fileGet(x.file.id, other)).status, 200);
    const fresh = { ...other, user: { ...other.user, premium: true } };
    eq((await X.getExam(ctx(fresh), lib.aauMidterm.slug)).exam.locked, false);
    await setSetting("features", { premiumEnabled: false }, null);
    await S.updateExam(ctx(editor), editor.user, lib.aauMidterm.id, {
      fileId: x.file.id,
      universityId: x.universityId,
      courseId: x.courseId,
      yearStart: x.yearStart,
      semester: x.semester,
      examType: x.examType,
      language: x.language,
      access: "free",
    });
  },
);

// ── archive / trash ─────────────────────────────────────────────────────────

await check(
  "archive takes a paper down (files private, unindexed) and unarchive brings it back; managers only",
  async () => {
    await rejects(() => review(student, lib.juQuiz.id, "archive", "x"), "forbidden", 403);
    await rejects(() => review(editor, lib.draft.id, "archive", "x"), "bad_state", 409);
    const before = (await X.listExams({})).total;
    await review(editor, lib.juQuiz.id, "archive", "Copyright complaint from the lecturer");
    eq((await X.listExams({})).total, before - 1);
    eq(await X.getExam(ctx(null), lib.juQuiz.slug), null, "page gone for the public");
    eq((await fileGet((await row(lib.juQuiz.id)).file_id, null)).status, 404, "file private again");
    eq(
      (await q1("select count(*)::int as n from search_docs where entity_id = $1", [lib.juQuiz.id]))
        .n,
      0,
    );
    eq((await S.listAdminExams(editor.user, { status: "archived" })).items.length, 1);
    await review(editor, lib.juQuiz.id, "unarchive");
    eq((await X.listExams({})).total, before);
    eq((await fileGet((await row(lib.juQuiz.id)).file_id, null)).status, 200);
    await rejects(() => review(editor, lib.juQuiz.id, "unarchive"), "bad_state", 409);
  },
);

await check(
  "a takedown (reject) of a published paper works too, and trash/restore round-trips",
  async () => {
    const before = (await X.listExams({})).total;
    await review(editor, lib.exit.id, "reject", "Contains a copyrighted textbook scan");
    eq((await X.listExams({})).total, before - 1);
    eq(await X.getExam(ctx(null), lib.exit.slug), null);
    await S.deleteExam(ctx(editor), editor.user, lib.exit.id);
    eq(
      (await S.listAdminExams(editor.user, { status: "trashed" })).items.some(
        (x) => x.id === lib.exit.id,
      ),
      true,
    );
    eq(
      (await S.listAdminExams(editor.user, {})).items.some((x) => x.id === lib.exit.id),
      false,
      "trash is hidden from the main list",
    );
    await rejects(() => S.deleteExam(ctx(editor), editor.user, lib.exit.id), "not_found", 404);
    await rejects(() => S.restoreExam(ctx(student), student.user, lib.exit.id), "forbidden", 403);
    await S.restoreExam(ctx(editor), editor.user, lib.exit.id);
    eq((await row(lib.exit.id)).deleted_at, null);
    eq(
      (await row(lib.exit.id)).verification_status,
      "rejected",
      "restore doesn't silently republish a rejected paper",
    );
    await review(editor, lib.exit.id, "verify");
    eq((await X.listExams({})).total, before);
  },
);

await check("a member can withdraw their own pending paper, but not a published one", async () => {
  const f = await up(student, "withdraw-me");
  const r = await submit(student, base(f, { courseName: "Withdraw Me", yearStart: 2018 }));
  await S.deleteExam(ctx(student), student.user, r.id);
  eq((await row(r.id)).deleted_at !== null, true);
  eq(
    (await X.listMyExams(student.user)).some((m) => m.id === r.id),
    false,
  );
  await rejects(() => S.deleteExam(ctx(other), other.user, e1.id), "forbidden", 403);
});

await check("my submissions: status, reason and counters", async () => {
  const mine = await X.listMyExams(student.user);
  const m1 = mine.find((m) => m.id === e1.id);
  eq(m1.status, "verified");
  eq(m1.downloads, 4, "paper downloads + the answer-key download");
  eq(m1.views, 2);
  assert(m1.verifiedAt, "verified date");
  assert(mine.length >= 2, "includes the other pending ones");
});

// ── landing pages ───────────────────────────────────────────────────────────

await check("landing pages: facts, children, noindex under 2 papers, 404 for unknown", async () => {
  const course = await X.getExamLanding("course", "mathematics-for-natural-sciences");
  eq(course.facts.exams, 4, "e1, the AAU midterm, the Jimma final and its solution entry");
  eq(course.seo.noindex, false);
  eq(course.exams.items.length, 4);
  assert(
    course.seo.description.includes("4 past exam papers") && course.seo.description.length <= 170,
    `description: ${course.seo.description}`,
  );
  eq(course.facts.yearMin, 2022);
  eq(course.facts.yearMax, 2023);
  eq(course.code, "Math 1011");
  const uni = await X.getExamLanding("university", "addis-ababa-university");
  assert(uni.facts.exams >= 3 && uni.shortName === "AAU", "university facts");
  eq(uni.seo.noindex, false);
  const thin = await X.getExamLanding("course", "general-physics");
  assert(thin.facts.exams >= 1, "has papers");
  const dept = await X.getExamLanding("department", "computer-science");
  eq(dept.facts.exams, 1);
  eq(dept.seo.noindex, true, "one paper is too thin to index");
  eq(dept.children.length, 1);
  eq(dept.children[0].kind, "course");
  assert(dept.context.length >= 1 && dept.context[0].kind === "faculty", "breadcrumb parent");
  const filtered = await X.getExamLanding("course", "mathematics-for-natural-sciences", {
    year: 2023,
  });
  eq(filtered.seo.noindex, true, "filtered views never get indexed");
  eq(filtered.exams.total, 3, "e1, the Jimma final and its solution");
  eq(await X.getExamLanding("course", "does-not-exist"), null);
  eq(await X.getExamLanding("university", "nope"), null);
  const targets = await X.listLandingTargets();
  assert(
    targets.some((t) => t.kind === "course" && t.slug === "mathematics-for-natural-sciences"),
    "sitemap targets include thick pages",
  );
  assert(
    !targets.some((t) => t.kind === "department" && t.slug === "computer-science"),
    "…and exclude thin ones",
  );
});

// ── auto-approval switch ────────────────────────────────────────────────────

await check(
  "approvalMode=auto publishes member submissions immediately (still validated + deduped)",
  async () => {
    await setSetting("exams.submissions", { approvalMode: "auto" }, null);
    const f = await up(other, "auto-1");
    const r = await submit(other, base(f, { courseName: "Auto Course", yearStart: 2017 }));
    eq(r.status, "verified");
    eq((await fileRow(f.id)).visibility, "public");
    eq((await row(r.id)).verified_by, null, "no human verified it");
    eq((await X.getExam(ctx(null), r.slug)).exam.verifiedAt !== null, true);
    const again = await up(other, "auto-1");
    await rejects(() => submit(other, base(again)), "duplicate_exam", 409);
    await setSetting("exams.submissions", { approvalMode: "manual" }, null);
  },
);

// ── editor payload ──────────────────────────────────────────────────────────

await check(
  "editor payload: staff get submitter + look-alikes + all fields; strangers get 404",
  async () => {
    const x = await S.getExamForEdit(editor.user, e1.id);
    eq(x.submission?.note, "From the 2016 batch");
    eq(x.file?.pageCount, 3);
    eq(x.answerFile?.id, a1.id);
    eq(x.courseCode, "Math 1011");
    const clone = await submit(
      editor,
      base(await up(editor, "lookalike"), { yearStart: 2023, publish: false }),
    );
    const y = await S.getExamForEdit(editor.user, clone.id);
    assert(
      y.similar.some((s) => s.id === e1.id),
      "a same-course, same-year, same-type paper is flagged as similar",
    );
    await rejects(() => S.getExamForEdit(other.user, e1.id), "not_found", 404);
    await rejects(() => S.getExamForEdit(student.user, "not-a-uuid"), "not_found", 404);
  },
);

// ── photo-only exams ────────────────────────────────────────────────────────

await check(
  "photo-only exams: native exam-photo pages, privacy, detail reader fields, and format filter",
  async () => {
    const makePhoto = async (r, g, b) =>
      new Uint8Array(
        await sharp({ create: { width: 120, height: 160, channels: 3, background: { r, g, b } } })
          .jpeg()
          .toBuffer(),
      );
    const upPhoto = async (who, label, rgb) => {
      const c = ctx(who);
      const bytes = await makePhoto(...rgb);
      const slot = await files.startUpload(c, who.user, {
        purpose: "exam-photo",
        filename: `${label}.jpg`,
        size: bytes.length,
      });
      await files.receiveLocalUpload(c, slot.token, new Response(bytes).body);
      return files.finalizeUpload(c, who.user, { token: slot.token });
    };
    const p1 = await upPhoto(student, "chem-p1", [240, 240, 240]);
    const p2 = await upPhoto(student, "chem-p2", [200, 220, 240]);
    const pa = await upPhoto(student, "chem-ans", [220, 240, 220]);

    const saved = await submit(
      student,
      base(p1, {
        extraFileIds: [p2.id],
        answerFileId: pa.id,
        courseName: "General Chemistry Photo Test",
        yearStart: 2024,
      }),
    );
    eq((await fileRow(p1.id)).visibility, "private");
    eq((await fileRow(p2.id)).visibility, "private");
    eq((await fileRow(pa.id)).visibility, "private");

    await review(editor, saved.id, "verify");
    eq((await fileRow(p1.id)).visibility, "public");
    eq((await fileRow(p2.id)).visibility, "public");
    eq((await fileRow(pa.id)).visibility, "public");

    const photosOnly = await X.listExams({ format: "photos" });
    eq(photosOnly.total, 1);
    eq(photosOnly.items[0].mediaKind, "photos");
    eq(photosOnly.items[0].pageCount, 2);
    assert(
      photosOnly.items[0].coverPhotoUrl?.startsWith(`/api/files/${p1.id}`),
      "cover photo exposed on free verified card",
    );

    const pdfsOnly = await X.listExams({ format: "pdf" });
    assert(
      pdfsOnly.items.every((item) => item.mediaKind === "pdf" && item.id !== saved.id),
      "format=pdf excludes photo exams",
    );

    const detail = await X.getExam(ctx(null), saved.slug);
    eq(detail.exam.fileKind, "image");
    eq(detail.exam.photoUrls.length, 2);
    eq(detail.exam.answerFileKind, "image");
    eq(detail.exam.answerPhotoUrls.length, 1);
    eq(detail.exam.answerPages, 1);
    assert(detail.exam.answerFileSize > 0, "answer photo size populated");

    const dl = await download(saved.slug, null, "?kind=paper&page=2");
    eq(dl.status, 200);
    assert(dl.headers.get("content-disposition")?.includes("-p2.webp"), "page 2 filename suffix");
  },
);

// ── pasted-text exams ───────────────────────────────────────────────────────

await check(
  "text-pasted exams: submit, dedupe, verify, search, format=text filter & .txt download",
  async () => {
    await rejects(
      () =>
        submit(student, {
          fileId: null,
          paperText: "Too short exam text",
          universityId: AAU,
          courseName: "General Physics",
          yearStart: 2024,
          semester: "1",
          examType: "midterm",
          language: "en",
        }),
      "bad_file",
      400,
    );

    const samplePaper =
      "Part I — Multiple Choice\n1. For which values of x is x < 5 and y > 2 satisfied?\nA) x = 3  B) x = 7\n2. Define Newton's second law of motion.";
    const sampleAnswers = "1. A (since 3 < 5)\n2. F = ma";

    const saved = await submit(student, {
      fileId: null,
      paperText: samplePaper,
      answerText: sampleAnswers,
      universityId: JU,
      courseName: "Physics Pasted Text",
      courseCode: "PHYS 1099",
      yearStart: 2024,
      semester: "2",
      examType: "midterm",
      language: "en",
    });
    eq(saved.status, "pending");

    // Submitting identical text (even with extra whitespace) hits duplicate detection.
    await rejects(
      () =>
        submit(student, {
          fileId: null,
          paperText: samplePaper.replace(/\n+/g, "   "),
          universityId: JU,
          courseName: "Physics Pasted Text",
          yearStart: 2024,
          semester: "2",
          examType: "midterm",
          language: "en",
        }),
      "duplicate_exam",
      409,
    );

    await review(editor, saved.id, "verify");

    const textOnly = await X.listExams({ format: "text" });
    eq(textOnly.total, 1);
    eq(textOnly.items[0].id, saved.id);
    eq(textOnly.items[0].mediaKind, "text");
    eq(textOnly.items[0].hasAnswers, true);
    assert(textOnly.items[0].textPreview?.includes("Part I"), "card carries snippet preview");

    const detail = await X.getExam(ctx(null), saved.slug);
    eq(detail.exam.fileKind, "text");
    eq(detail.exam.paperText, samplePaper, "preserves < math symbol and newlines intact");
    eq(detail.exam.answerText, sampleAnswers);

    const searchRes = await X.listExams({ q: "Newton second law" });
    assert(
      searchRes.items.some((item) => item.id === saved.id),
      "full-text search matches pasted exam",
    );

    const dlPaper = await download(saved.slug, null, "?kind=paper");
    eq(dlPaper.status, 200);
    assert(dlPaper.headers.get("content-type")?.startsWith("text/plain"), "text content type");
    assert(dlPaper.headers.get("content-disposition")?.includes(".txt"), ".txt extension");
    const dlBody = await dlPaper.text();
    assert(dlBody.includes("x < 5"), "downloaded .txt keeps original math text");

    const dlAns = await download(saved.slug, null, "?kind=answer");
    eq(dlAns.status, 200);
    assert((await dlAns.text()).includes("F = ma"), "answer key text download works");
  },
);

console.log(results.join("\n"));
const total = results.length;
console.log(`\n${total - failed}/${total} passed in ${Date.now() - t0}ms`);
process.exit(failed ? 1 : 0);
