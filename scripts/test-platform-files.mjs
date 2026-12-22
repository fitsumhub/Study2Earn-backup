/**
 * Platform file tests: content sniffing, signed upload slots, the start→upload→finalize flow for
 * PDFs and images (local disk AND an S3-compatible bucket via a mock server), rejection of
 * dangerous / mislabelled files, access rules, HTTP semantics (Range, ETag, download), premium
 * gating and publishing.
 *
 *   npm run test:platform-files
 */
import http from "node:http";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
const dataDir = mkdtempSync(join(tmpdir(), "s2e-files-"));
process.env.S2E_DATA_DIR = dataDir;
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

const { sniff, safeFileName } = await import("@/server/storage/sniff.server");
const { signToken, verifyToken } = await import("@/server/security/tokens.server");
const adapter = await import("@/server/storage/adapter.server");
const files = await import("@/server/services/files.server");
const { serveFile, parseRange } = await import("@/server/http/files-route.server");
const users = await import("@/server/services/users.server");
const { q1, run } = await import("@/server/db/client.server");
const { setSetting } = await import("@/server/services/settings.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const sharp = (await import("sharp")).default;

let n = 0;
const ctx = (over = {}) => ({
  user: null,
  ip: "10.0.0.1",
  ipHash: `iphash-${++n}`,
  userAgent: "t",
  token: null,
  secure: false,
  origin: "http://localhost:3002",
  ...over,
});
const loginAs = (email, password) => users.login(ctx(), { email, password });

// ── fixtures ────────────────────────────────────────────────────────────────

const scannedPdf = new Uint8Array(
  readFileSync(new URL("../public/pdfs/CivicMidExam–WolaitaSodoUniversity.pdf", import.meta.url)),
);

/** A tiny but valid text PDF (offsets computed, so pdf.js reads it without repair). */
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
const textPdf = makeTextPdf(
  [
    "Addis Ababa University - College of Natural and Computational Sciences",
    "Final Examination for Introduction to Computer Science, 2016 E.C.",
    "Instructions: answer all questions. Time allowed: two hours.",
  ],
  3,
);
const jpeg = async (w, h, opts = {}) =>
  new Uint8Array(
    await sharp({ create: { width: w, height: h, channels: 3, background: "#3b82f6" } })
      .jpeg()
      .withMetadata(opts)
      .toBuffer(),
  );
const png = async (w, h) =>
  new Uint8Array(
    await sharp({ create: { width: w, height: h, channels: 3, background: "#10b981" } })
      .png()
      .toBuffer(),
  );

const student = await loginAs("selamawit@aau.edu.et", "student123");
const other = await loginAs("yonas@ju.edu.et", "student123");
const editor = await loginAs("editor@study2earn.et", "editor123");
const contributor = await loginAs("contributor@study2earn.et", "contributor123");
const admin = await loginAs("admin@study2earn.et", "admin123");

async function slotFor(who, purpose, filename, bytes, claimed) {
  resetRateLimits(); // the limiter has its own test; don't let fixtures trip it
  const c = ctx({ user: who.user, token: who.token });
  const slot = await files.startUpload(c, who.user, {
    purpose,
    filename,
    size: claimed ?? bytes.length,
  });
  return { c, slot, who, bytes };
}
async function uploadLocal(who, purpose, filename, bytes, opts = {}) {
  const s = await slotFor(who, purpose, filename, bytes, opts.claimed);
  await files.receiveLocalUpload(s.c, s.slot.token, new Response(bytes).body);
  return files.finalizeUpload(s.c, who.user, { token: s.slot.token, alt: opts.alt });
}
const get = (path, who, headers = {}) =>
  serveFile(
    new Request(`http://localhost:3002${path}`, {
      headers: { ...(who ? { cookie: `s2e_session=${who.token}` } : {}), ...headers },
    }),
    path.split("/")[3].split("?")[0],
  );

const t0 = Date.now();

// ── pure helpers ────────────────────────────────────────────────────────────

await check(
  "sniff: identifies real PDFs/images by bytes, refuses SVG, HTML, scripts, executables",
  async () => {
    assert(sniff(scannedPdf)?.kind === "pdf" && sniff(textPdf)?.kind === "pdf", "pdfs");
    eq(sniff(await jpeg(40, 40))?.mime, "image/jpeg");
    eq(sniff(await png(40, 40))?.mime, "image/png");
    eq(
      sniff(
        new Uint8Array(
          await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } })
            .webp()
            .toBuffer(),
        ),
      )?.mime,
      "image/webp",
    );
    eq(
      sniff(
        new Uint8Array(
          Buffer.from("GIF89a" + "\u0001\u0000\u0001\u0000\u0000\u0000\u0000;", "latin1"),
        ),
      )?.mime,
      "image/gif",
    );
    const junkThenPdf = new Uint8Array(Buffer.from("x".repeat(500) + "%PDF-1.4\n%%EOF"));
    eq(sniff(junkThenPdf)?.kind, "pdf", "pdf header may follow up to 1 KiB of junk");
    for (const bad of [
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>',
      "<!doctype html><html><script>alert(1)</script></html>",
      "MZ\u0090\u0000\u0003\u0000\u0000\u0000\u0004\u0000\u0000\u0000ÿÿ",
      "#!/bin/sh\nrm -rf / --no-preserve-root\n",
      "x".repeat(2000) + "%PDF-1.4", // header too deep to be a real PDF
    ]) {
      eq(sniff(new Uint8Array(Buffer.from(bad, "latin1"))), null, `refused: ${bad.slice(0, 24)}`);
    }
    eq(sniff(new Uint8Array(4)), null, "too short");
  },
);

await check("safeFileName: strips paths, control chars and quotes", async () => {
  eq(safeFileName("../../etc/passwd"), ".._.._etc_passwd");
  eq(safeFileName('a"b<c>d|e?.pdf'), "abcde.pdf");
  eq(safeFileName("  Midterm  2016   Final.pdf "), "Midterm 2016 Final.pdf");
  eq(safeFileName("", "fallback.pdf"), "fallback.pdf");
  eq(safeFileName("..", "x"), "x");
  eq(safeFileName("የ2016 ፈተና.pdf"), "የ2016 ፈተና.pdf", "Amharic names survive");
  eq(safeFileName("a".repeat(300)).length, 120);
});

await check(
  "tokens: valid ok; tampered, expired, wrong-purpose and garbage all rejected",
  async () => {
    const t = signToken("upload", { id: "abc", uid: "u1" }, 60);
    eq(verifyToken("upload", t)?.id, "abc");
    eq(verifyToken("other", t), null, "purpose-bound");
    const [body, sig] = t.split(".");
    const forged = Buffer.from(
      JSON.stringify({ id: "abc", uid: "admin", exp: 9999999999 }),
    ).toString("base64url");
    eq(verifyToken("upload", `${forged}.${sig}`), null, "payload swap");
    eq(verifyToken("upload", `${body}.${sig.slice(0, -2)}xx`), null, "signature tamper");
    eq(verifyToken("upload", signToken("upload", { id: "x" }, -5)), null, "expired");
    eq(verifyToken("upload", "garbage"), null);
    eq(verifyToken("upload", ""), null);
  },
);

await check("range parser: normal, open-ended, suffix, and invalid ranges", async () => {
  eq(JSON.stringify(parseRange("bytes=0-99", 1000)), JSON.stringify({ start: 0, end: 99 }));
  eq(JSON.stringify(parseRange("bytes=900-", 1000)), JSON.stringify({ start: 900, end: 999 }));
  eq(JSON.stringify(parseRange("bytes=-100", 1000)), JSON.stringify({ start: 900, end: 999 }));
  eq(
    JSON.stringify(parseRange("bytes=0-5000", 1000)),
    JSON.stringify({ start: 0, end: 999 }),
    "end clamped",
  );
  eq(parseRange("bytes=2000-3000", 1000), "invalid");
  eq(parseRange("bytes=9-3", 1000), "invalid");
  eq(parseRange("items=0-1", 1000), "invalid");
  eq(parseRange(null, 1000), null);
});

// ── local adapter ───────────────────────────────────────────────────────────

await check("local storage: put/get/range/head/delete and path-traversal refusal", async () => {
  const s = new adapter.LocalStorage();
  const data = new Uint8Array(Array.from({ length: 200 }, (_, i) => i));
  await s.put("2026/01/test.bin", data, "application/octet-stream");
  eq((await s.head("2026/01/test.bin")).size, 200);
  eq((await s.getBytes("2026/01/test.bin", 1000)).byteLength, 200);
  eq(await s.getBytes("2026/01/test.bin", 100), null, "over the cap → null");
  const part = await s.stream("2026/01/test.bin", { start: 10, end: 19 });
  eq(part.length, 10);
  eq(part.partial, true);
  const got = new Uint8Array(await new Response(part.body).arrayBuffer());
  eq(got[0], 10);
  eq(got[9], 19);
  await s.delete("2026/01/test.bin");
  eq(await s.head("2026/01/test.bin"), null);
  eq(await s.stream("nope/none.bin"), null);
  for (const bad of ["../escape.bin", "a/../../b", "/abs/path", "a//b", "A/UPPER.bin", "x"]) {
    await rejects(() => s.put(bad, data, "x"), "bad_key");
  }
});

await check("local storage: sweeping removes only stale raw uploads", async () => {
  const s = new adapter.LocalStorage();
  await s.put("incoming/old-one", new Uint8Array(20), "x");
  await s.put("incoming/new-one", new Uint8Array(20), "x");
  const old = join(dataDir, "uploads", "incoming", "old-one");
  utimesSync(old, new Date(Date.now() - 3 * 86_400_000), new Date(Date.now() - 3 * 86_400_000));
  eq(await s.sweepIncoming(86_400_000), 1);
  assert(existsSync(join(dataDir, "uploads", "incoming", "new-one")), "fresh upload kept");
  await s.delete("incoming/new-one");
});

await check("storage: production without a bucket refuses to use ephemeral disk", async () => {
  adapter.resetStorageForTests();
  process.env.NODE_ENV = "production";
  try {
    eq(adapter.storageInfo().driver, "none");
    await rejects(async () => adapter.getStorage(), "storage_not_configured", 503);
    process.env.S2E_STORAGE = "local";
    eq(adapter.storageInfo().driver, "local", "explicit opt-in for persistent-disk hosts");
  } finally {
    process.env.NODE_ENV = "development";
    delete process.env.S2E_STORAGE;
    adapter.resetStorageForTests();
  }
});

// ── upload flow: validation ─────────────────────────────────────────────────

await check("start: who may upload what, plus extension and size limits", async () => {
  const c = (w) => ctx({ user: w.user, token: w.token });
  await files.startUpload(c(student), student.user, {
    purpose: "exam-pdf",
    filename: "paper.pdf",
    size: 1000,
  });
  await files.startUpload(c(student), student.user, {
    purpose: "exam-photo",
    filename: "page-1.jpg",
    size: 1000,
  });
  await files.startUpload(c(student), student.user, {
    purpose: "avatar",
    filename: "me.png",
    size: 1000,
  });
  await files.startUpload(c(contributor), contributor.user, {
    purpose: "article-image",
    filename: "cover.jpg",
    size: 1000,
  });
  // Students submit articles, so they may add pictures — but not to the site's media library.
  await files.startUpload(c(student), student.user, {
    purpose: "article-image",
    filename: "x.jpg",
    size: 10,
  });
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "media-image",
        filename: "x.jpg",
        size: 10,
      }),
    "forbidden",
    403,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "media-image",
        filename: "x.jpg",
        size: 10,
      }),
    "forbidden",
    403,
  );
  await rejects(
    () =>
      files.startUpload(c(contributor), contributor.user, {
        purpose: "media-pdf",
        filename: "x.pdf",
        size: 10,
      }),
    "forbidden",
    403,
  );
  await files.startUpload(c(editor), editor.user, {
    purpose: "media-image",
    filename: "banner.png",
    size: 10,
  });
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "exam-pdf",
        filename: "paper.exe",
        size: 10,
      }),
    "bad_extension",
    400,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "exam-pdf",
        filename: "paper.jpg",
        size: 10,
      }),
    "bad_extension",
    400,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "exam-photo",
        filename: "paper.pdf",
        size: 10,
      }),
    "bad_extension",
    400,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "avatar",
        filename: "evil.svg",
        size: 10,
      }),
    "bad_extension",
    400,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "exam-pdf",
        filename: "big.pdf",
        size: 26 * 1024 * 1024,
      }),
    "too_large",
    413,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "avatar",
        filename: "big.png",
        size: 7 * 1024 * 1024,
      }),
    "too_large",
    413,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "exam-pdf",
        filename: "empty.pdf",
        size: 0,
      }),
    "empty_file",
    400,
  );
  await rejects(
    () =>
      files.startUpload(c(student), student.user, {
        purpose: "bogus",
        filename: "x.pdf",
        size: 10,
      }),
    "invalid_purpose",
    400,
  );
});

await check("start: upload rate limit stops runaway scripts", async () => {
  const spam = { ...student.user, id: "00000000-0000-4000-8000-0000000000aa", role: "student" };
  const c = () => ctx({ user: spam });
  for (let i = 0; i < 25; i++)
    await files.startUpload(c(), spam, { purpose: "avatar", filename: "a.png", size: 10 });
  await rejects(
    () => files.startUpload(c(), spam, { purpose: "avatar", filename: "a.png", size: 10 }),
    "rate_limited",
    429,
  );
});

await check(
  "finalize rejects files that are not what they claim — and deletes the raw upload",
  async () => {
    const cases = [
      [
        "exam-pdf",
        "paper.pdf",
        Buffer.from("<html><script>alert(1)</script></html>" + " ".repeat(40)),
        "bad_type",
      ],
      [
        "avatar",
        "me.png",
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>1</script></svg>',
        ),
        "bad_type",
      ],
      ["exam-pdf", "paper.pdf", await png(50, 50), "wrong_type"],
      ["avatar", "me.png", scannedPdf, "wrong_type"],
      [
        "exam-pdf",
        "broken.pdf",
        Buffer.from("%PDF-1.4\nthis is not really a pdf, just text pretending to be one\n"),
        "bad_pdf",
      ],
      [
        "avatar",
        "me.png",
        Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]),
        "bad_image",
      ],
    ];
    for (const [purpose, name, bytes, code] of cases) {
      const s = await slotFor(student, purpose, name, new Uint8Array(bytes));
      await files.receiveLocalUpload(s.c, s.slot.token, new Response(new Uint8Array(bytes)).body);
      await rejects(
        () => files.finalizeUpload(s.c, student.user, { token: s.slot.token }),
        code,
        400,
      );
    }
    const leftovers = existsSync(join(dataDir, "uploads", "incoming"))
      ? readdirSync(join(dataDir, "uploads", "incoming"))
      : [];
    eq(leftovers.length, 0, `raw uploads cleaned after rejection, found: ${leftovers.join(",")}`);
    eq((await q1("select count(*)::int n from files")).n, 0, "nothing registered");
  },
);

await check(
  "finalize: tokens are bound to the user, and a missing upload is an error",
  async () => {
    const s = await slotFor(student, "avatar", "a.png", await png(30, 30));
    await files.receiveLocalUpload(s.c, s.slot.token, new Response(await png(30, 30)).body);
    await rejects(
      () => files.finalizeUpload(ctx({ user: other.user }), other.user, { token: s.slot.token }),
      "bad_token",
      403,
    );
    await rejects(
      () =>
        files.receiveLocalUpload(
          ctx({ user: other.user }),
          s.slot.token,
          new Response(new Uint8Array(10)).body,
        ),
      "bad_token",
      403,
    );
    await rejects(
      () => files.finalizeUpload(s.c, student.user, { token: s.slot.token.slice(0, -3) + "abc" }),
      "bad_token",
      403,
    );
    const expired = signToken(
      "upload",
      {
        id: "11111111-1111-4111-8111-111111111111",
        key: "incoming/x1",
        kind: "image",
        purpose: "avatar",
        uid: student.user.id,
        name: "a.png",
        size: 5,
      },
      -1,
    );
    await rejects(
      () => files.finalizeUpload(s.c, student.user, { token: expired }),
      "bad_token",
      403,
    );
    const never = await slotFor(student, "avatar", "never.png", await png(30, 30));
    await rejects(
      () => files.finalizeUpload(never.c, student.user, { token: never.slot.token }),
      "upload_missing",
      400,
    );
    await files.finalizeUpload(s.c, student.user, { token: s.slot.token }); // the good one still works
  },
);

await check(
  "receive: oversize bodies are cut off mid-stream and leave nothing behind",
  async () => {
    const s = await slotFor(student, "avatar", "huge.png", await png(30, 30)); // claims small, sends > 6 MB
    const big = new Uint8Array(6 * 1024 * 1024 + 4096).fill(7);
    await rejects(
      () => files.receiveLocalUpload(s.c, s.slot.token, new Response(big).body),
      "too_large",
      413,
    );
    const left = existsSync(join(dataDir, "uploads", "incoming"))
      ? readdirSync(join(dataDir, "uploads", "incoming"))
      : [];
    eq(left.length, 0, "incoming is empty");
  },
);

// ── upload flow: success ────────────────────────────────────────────────────

let scannedFile;
let textFile;
await check(
  "PDF upload: page count, private by default, scanned papers get no junk excerpt",
  async () => {
    scannedFile = await uploadLocal(
      student,
      "exam-pdf",
      "Civic Mid Exam – Wolaita Sodo University.pdf",
      scannedPdf,
    );
    eq(scannedFile.kind, "pdf");
    eq(scannedFile.pageCount, 4);
    eq(scannedFile.mime, "application/pdf");
    eq(scannedFile.size, scannedPdf.byteLength);
    assert(scannedFile.url.startsWith("/api/files/"), "served through our route");
    const row = await q1(
      "select visibility, text_excerpt, uploaded_by, storage_key from files where id = $1",
      [scannedFile.id],
    );
    eq(row.visibility, "private");
    eq(row.text_excerpt, null, "scanner watermark is not content");
    eq(row.uploaded_by, student.user.id);
    assert(
      /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.pdf$/.test(row.storage_key),
      `key shape ${row.storage_key}`,
    );
    assert(existsSync(join(dataDir, "uploads", row.storage_key)), "stored on disk");
  },
);

await check("PDF upload: real text is extracted for search", async () => {
  textFile = await uploadLocal(student, "exam-pdf", "cs-final.pdf", textPdf);
  eq(textFile.pageCount, 3);
  const row = await q1("select text_excerpt from files where id = $1", [textFile.id]);
  assert(
    row.text_excerpt && row.text_excerpt.includes("Introduction to Computer Science"),
    `excerpt: ${row.text_excerpt}`,
  );
});

await check(
  "PDF upload: identical content is stored once — but never shared across people's private uploads",
  async () => {
    const again = await uploadLocal(
      student,
      "exam-pdf",
      "same-paper-different-name.pdf",
      scannedPdf,
    );
    eq(again.id, scannedFile.id, "same uploader: same file row reused");
    const theirs = await uploadLocal(other, "exam-pdf", "my-copy.pdf", scannedPdf);
    assert(
      theirs.id !== scannedFile.id,
      "a different person's copy is separate while the original is private",
    );
    eq(
      (await get(`/api/files/${theirs.id}`, other)).status,
      200,
      "so the second uploader can open their own file",
    );
    eq(
      (await get(`/api/files/${scannedFile.id}`, other)).status,
      404,
      "…but not the first person's",
    );
    await files.deleteFile(ctx({ user: admin.user }), theirs.id);
  },
);

await check(
  "image upload: re-encoded to WebP ≤2000px, EXIF stripped and rotation applied",
  async () => {
    const big = await jpeg(3000, 2000);
    const f = await uploadLocal(contributor, "article-image", "Cover Photo.JPG", big, {
      alt: "A lecture hall",
    });
    eq(f.mime, "image/webp");
    eq(f.width, 2000);
    eq(f.height, Math.round(2000 * (2000 / 3000)));
    eq(f.alt, "A lecture hall");
    assert(f.name.endsWith(".webp"), `renamed: ${f.name}`);
    const row = await q1("select storage_key, visibility from files where id = $1", [f.id]);
    eq(row.visibility, "private", "contributor images wait for publication");
    const stored = readFileSync(join(dataDir, "uploads", row.storage_key));
    const meta = await sharp(stored).metadata();
    eq(meta.format, "webp");
    eq(meta.exif, undefined, "no EXIF left");
    const rotated = await jpeg(300, 100, { orientation: 6 }); // camera says "rotate 90°"
    const r = await uploadLocal(contributor, "article-image", "phone.jpg", rotated);
    eq(r.width, 100, "orientation applied: width/height swapped");
    eq(r.height, 300);
    const av = await uploadLocal(student, "avatar", "me.png", await png(64, 64));
    eq(
      (await q1("select visibility from files where id = $1", [av.id])).visibility,
      "public",
      "avatars are public",
    );
    const small = await uploadLocal(contributor, "article-image", "tiny.png", await png(120, 80));
    eq(small.width, 120, "never enlarged");
  },
);

// ── serving ─────────────────────────────────────────────────────────────────

await check("serve: private files visible only to the uploader and reviewers", async () => {
  eq((await get(`/api/files/${scannedFile.id}`, null)).status, 404, "anonymous");
  eq((await get(`/api/files/${scannedFile.id}`, other)).status, 404, "another student");
  eq((await get(`/api/files/${scannedFile.id}`, contributor)).status, 404, "contributor");
  const own = await get(`/api/files/${scannedFile.id}`, student);
  eq(own.status, 200);
  eq(own.headers.get("content-type"), "application/pdf");
  eq(Number(own.headers.get("content-length")), scannedPdf.byteLength);
  eq(own.headers.get("cache-control"), "private, no-store");
  eq(own.headers.get("x-content-type-options"), "nosniff");
  eq((await get(`/api/files/${scannedFile.id}`, editor)).status, 200, "reviewer (editor)");
  eq((await get(`/api/files/${scannedFile.id}`, admin)).status, 200, "admin");
  eq((await get(`/api/files/not-a-uuid`, null)).status, 404);
  eq((await get(`/api/files/00000000-0000-4000-8000-000000000000`, null)).status, 404);
  const bytes = new Uint8Array(await own.arrayBuffer());
  eq(bytes.byteLength, scannedPdf.byteLength);
  eq(
    Buffer.compare(Buffer.from(bytes), Buffer.from(scannedPdf)),
    0,
    "bytes are identical to what was uploaded",
  );
});

await check(
  "serve: publishing makes a file public with long-lived caching and ETag/304",
  async () => {
    await files.publishFiles([scannedFile.id, null, undefined]);
    const res = await get(`/api/files/${scannedFile.id}`, null);
    eq(res.status, 200);
    assert(
      /public, max-age=86400/.test(res.headers.get("cache-control")),
      res.headers.get("cache-control"),
    );
    const etag = res.headers.get("etag");
    assert(etag && etag.length > 10, "etag");
    const cond = await get(`/api/files/${scannedFile.id}`, null, { "if-none-match": etag });
    eq(cond.status, 304, "conditional request");
    eq((await cond.text()).length, 0);
    await files.unpublishFiles([scannedFile.id]);
    eq((await get(`/api/files/${scannedFile.id}`, null)).status, 404, "taken back down");
    await files.publishFiles([scannedFile.id]);
  },
);

await check("serve: Range requests (what pdf.js uses), HEAD, 416 and downloads", async () => {
  const part = await get(`/api/files/${scannedFile.id}`, null, { range: "bytes=10-109" });
  eq(part.status, 206);
  eq(part.headers.get("content-range"), `bytes 10-109/${scannedPdf.byteLength}`);
  eq(part.headers.get("accept-ranges"), "bytes");
  const body = new Uint8Array(await part.arrayBuffer());
  eq(body.byteLength, 100);
  eq(
    Buffer.compare(Buffer.from(body), Buffer.from(scannedPdf.subarray(10, 110))),
    0,
    "exact slice",
  );
  const tail = await get(`/api/files/${scannedFile.id}`, null, { range: "bytes=-50" });
  eq(tail.status, 206);
  eq((await tail.arrayBuffer()).byteLength, 50);
  const bad = await get(`/api/files/${scannedFile.id}`, null, {
    range: `bytes=${scannedPdf.byteLength + 10}-`,
  });
  eq(bad.status, 416);
  eq(bad.headers.get("content-range"), `bytes */${scannedPdf.byteLength}`);
  const head = await serveFile(
    new Request(`http://localhost:3002/api/files/${scannedFile.id}`, { method: "HEAD" }),
    scannedFile.id,
  );
  eq(head.status, 200);
  eq(Number(head.headers.get("content-length")), scannedPdf.byteLength);
  eq((await head.arrayBuffer()).byteLength, 0, "no body on HEAD");
  const post = await serveFile(
    new Request(`http://localhost:3002/api/files/${scannedFile.id}`, { method: "POST" }),
    scannedFile.id,
  );
  eq(post.status, 405);
  const dl = await get(`/api/files/${scannedFile.id}?download=1`, null);
  const cd = dl.headers.get("content-disposition");
  assert(
    cd.startsWith("attachment;") &&
      cd.includes(
        "filename*=UTF-8''Civic%20Mid%20Exam%20%E2%80%93%20Wolaita%20Sodo%20University.pdf",
      ),
    cd,
  );
  assert(
    /^inline;/.test(
      (await get(`/api/files/${scannedFile.id}`, null)).headers.get("content-disposition"),
    ),
    "inline by default",
  );
});

await check(
  "serve: images can be requested at approved widths and are cached forever",
  async () => {
    const big = await uploadLocal(editor, "media-image", "banner.jpg", await jpeg(2400, 1200));
    eq((await q1("select visibility from files where id = $1", [big.id])).visibility, "public");
    const full = await get(`/api/files/${big.id}`, null);
    eq(full.headers.get("content-type"), "image/webp");
    eq(full.headers.get("cache-control"), "public, max-age=31536000, immutable");
    const w = await get(`/api/files/${big.id}?w=700`, null); // snaps up to 800
    const meta = await sharp(Buffer.from(await w.arrayBuffer())).metadata();
    eq(meta.width, 800);
    const huge = await get(`/api/files/${big.id}?w=99999`, null); // clamps to 1600
    eq((await sharp(Buffer.from(await huge.arrayBuffer())).metadata()).width, 1600);
    assert(w.headers.get("etag") !== full.headers.get("etag"), "variants have their own etag");
    const small = await uploadLocal(editor, "media-image", "small.png", await png(500, 300));
    const notEnlarged = await get(`/api/files/${small.id}?w=1024`, null); // bigger than the original → the original
    eq(
      (await sharp(Buffer.from(await notEnlarged.arrayBuffer())).metadata()).width,
      500,
      "never up-scaled",
    );
  },
);

await check(
  "premium gating: locked only when premium is switched on, never for staff or members",
  async () => {
    const ex = await q1(
      `insert into exams (slug, title, course_name, year_start, exam_type, file_id, access_tier, verification_status)
     values ('gate-test','Gate test','Gate',2023,'final',$1,'premium','verified') returning id`,
      [textFile.id],
    );
    await files.publishFiles([textFile.id]);
    eq(
      (await get(`/api/files/${textFile.id}`, null)).status,
      200,
      "premium feature off → everything is free",
    );
    await setSetting("features", { premiumEnabled: true }, null);
    const anon = await get(`/api/files/${textFile.id}`, null);
    eq(anon.status, 403);
    eq((await anon.json()).code, "premium_required");
    eq((await get(`/api/files/${textFile.id}`, other)).status, 403, "free member");
    eq((await get(`/api/files/${textFile.id}`, editor)).status, 200, "staff");
    await users.adminUpdateUser(ctx(), admin.user, other.user.id, { premiumDays: 30 });
    const member = await loginAs("yonas@ju.edu.et", "student123");
    const ok = await get(`/api/files/${textFile.id}`, member);
    eq(ok.status, 200, "premium member");
    eq(ok.headers.get("cache-control"), "private, no-store", "never stored in a shared cache");
    await setSetting("features", { premiumEnabled: false }, null);
    await run("delete from exams where id = $1", [ex.id]);
  },
);

await check(
  "html helpers and delete guard: file ids found in article HTML; in-use files can't be deleted",
  async () => {
    const id = "0a1b2c3d-1111-4222-8333-444455556666";
    const ids = files.fileIdsInHtml(
      `<p>x</p><img src="/api/files/${id}?w=640"><img src="/api/files/${id.toUpperCase()}"><img src="https://evil/api/files/zzz">`,
    );
    eq(ids.length, 1);
    eq(ids[0], id);
    const ex = await q1(
      `insert into exams (slug, title, course_name, year_start, exam_type, file_id) values ('in-use','In use','X',2023,'final',$1) returning id`,
      [scannedFile.id],
    );
    await rejects(() => files.deleteFile(ctx({ user: admin.user }), scannedFile.id), "in_use", 409);
    await run("delete from exams where id = $1", [ex.id]);
    const spare = await uploadLocal(editor, "media-image", "spare.png", await png(20, 20));
    const row = await q1("select storage_key from files where id = $1", [spare.id]);
    await files.deleteFile(ctx({ user: admin.user }), spare.id);
    eq(await q1("select 1 as x from files where id = $1", [spare.id]), null, "row gone");
    assert(!existsSync(join(dataDir, "uploads", row.storage_key)), "object gone");
    await rejects(() => files.deleteFile(ctx({ user: admin.user }), spare.id), "not_found", 404);
  },
);

// ── S3-compatible bucket (mock server) ──────────────────────────────────────

function startMockS3() {
  const store = new Map();
  const calls = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const u = new URL(req.url, "http://127.0.0.1");
      const m = /^\/test-bucket\/(.+)$/.exec(u.pathname);
      const key = m ? decodeURIComponent(m[1]) : null;
      calls.push({
        method: req.method,
        key,
        auth: req.headers.authorization ?? null,
        signedQuery: u.searchParams.has("X-Amz-Signature"),
        expires: u.searchParams.get("X-Amz-Expires"),
        cred: u.searchParams.get("X-Amz-Credential"),
        ctype: req.headers["content-type"] ?? null,
      });
      if (!key) {
        res.statusCode = 403;
        return res.end();
      }
      if (req.method === "PUT") {
        store.set(key, body);
        res.statusCode = 200;
        return res.end();
      }
      if (req.method === "DELETE") {
        store.delete(key);
        res.statusCode = 204;
        return res.end();
      }
      const obj = store.get(key);
      if (!obj) {
        res.statusCode = 404;
        return res.end("<Error><Code>NoSuchKey</Code></Error>");
      }
      if (req.method === "HEAD") {
        res.setHeader("content-length", obj.length);
        return res.end();
      }
      const r = req.headers.range && /bytes=(\d+)-(\d*)/.exec(req.headers.range);
      if (r) {
        const s = Number(r[1]);
        const e = r[2] ? Math.min(Number(r[2]), obj.length - 1) : obj.length - 1;
        const part = obj.subarray(s, e + 1);
        res.statusCode = 206;
        res.setHeader("content-range", `bytes ${s}-${e}/${obj.length}`);
        res.setHeader("content-length", part.length);
        return res.end(part);
      }
      res.setHeader("content-length", obj.length);
      res.end(obj);
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({ server, store, calls, port: server.address().port }),
    ),
  );
}

const mock = await startMockS3();
await check(
  "S3 driver: presigned PUT → finalize → signed reads and range streaming (mock bucket)",
  async () => {
    process.env.S3_ENDPOINT = `http://127.0.0.1:${mock.port}`;
    process.env.S3_BUCKET = "test-bucket";
    process.env.S3_ACCESS_KEY_ID = "AKIATESTKEY";
    process.env.S3_SECRET_ACCESS_KEY = "secret/test+key";
    process.env.S3_REGION = "us-east-1";
    adapter.resetStorageForTests();
    eq(adapter.storageInfo().driver, "s3");

    const s3Pdf = makeTextPdf(
      [
        "Jimma University - Faculty of Medical Sciences",
        "Pharmacology midterm paper, bucket round-trip fixture, 2015 E.C.",
        "Answer every question on the sheet provided.",
      ],
      2,
    );
    const s = await slotFor(student, "exam-pdf", "s3-final.pdf", s3Pdf);
    eq(s.slot.driver, "s3");
    const u = new URL(s.slot.uploadUrl);
    eq(u.origin, `http://127.0.0.1:${mock.port}`);
    assert(u.pathname.startsWith("/test-bucket/incoming/"), u.pathname);
    assert(u.searchParams.get("X-Amz-Signature")?.length === 64, "signature present");
    eq(u.searchParams.get("X-Amz-Expires"), "900");
    assert(u.searchParams.get("X-Amz-Credential").startsWith("AKIATESTKEY/"), "credential scope");
    assert(!s.slot.uploadUrl.includes("secret"), "secret never in the URL");
    await rejects(
      () => files.receiveLocalUpload(s.c, s.slot.token, new Response(s3Pdf).body),
      "not_local",
      400,
    );

    const put = await fetch(s.slot.uploadUrl, { method: "PUT", body: s3Pdf }); // what the browser does
    eq(put.status, 200);
    const f = await files.finalizeUpload(s.c, student.user, { token: s.slot.token });
    eq(f.pageCount, 2);
    const row = await q1("select storage_key from files where id = $1", [f.id]);
    assert(mock.store.has(row.storage_key), "final object is in the bucket");
    assert(
      ![...mock.store.keys()].some((k) => k.startsWith("incoming/")),
      "raw upload removed from the bucket",
    );
    const signedGet = mock.calls.find((c) => c.method === "GET" && c.auth);
    assert(
      signedGet &&
        /^AWS4-HMAC-SHA256 Credential=AKIATESTKEY\/\d{8}\/us-east-1\/s3\/aws4_request/.test(
          signedGet.auth,
        ),
      `auth header: ${signedGet?.auth}`,
    );
    const finalPut = mock.calls.find((c) => c.method === "PUT" && c.key === row.storage_key);
    eq(finalPut.ctype, "application/pdf");

    await files.publishFiles([f.id]);
    const full = await get(`/api/files/${f.id}`, null);
    eq(full.status, 200);
    eq(Number(full.headers.get("content-length")), s3Pdf.byteLength);
    eq(
      Buffer.compare(Buffer.from(await full.arrayBuffer()), Buffer.from(s3Pdf)),
      0,
      "round-trips byte for byte",
    );
    const part = await get(`/api/files/${f.id}`, null, { range: "bytes=5-24" });
    eq(part.status, 206);
    eq(part.headers.get("content-range"), `bytes 5-24/${s3Pdf.byteLength}`);
    eq(
      Buffer.compare(Buffer.from(await part.arrayBuffer()), Buffer.from(s3Pdf.subarray(5, 25))),
      0,
    );
    eq(
      (await get(`/api/files/${f.id}`, null, { range: `bytes=${s3Pdf.byteLength + 5}-` })).status,
      416,
    );

    await files.deleteFile(ctx({ user: admin.user }), f.id);
    assert(!mock.store.has(row.storage_key), "deleted from the bucket");
  },
);

await check("S3 driver: images are processed before they reach the bucket", async () => {
  const f = await uploadLocalViaS3(editor, "media-image", "photo.jpg", await jpeg(2600, 1500));
  eq(f.width, 2000);
  const row = await q1("select storage_key from files where id = $1", [f.id]);
  const stored = mock.store.get(row.storage_key);
  eq((await sharp(stored).metadata()).format, "webp");
  const w = await get(`/api/files/${f.id}?w=320`, null);
  eq(
    (await sharp(Buffer.from(await w.arrayBuffer())).metadata()).width,
    320,
    "resized from the bucket copy",
  );
});
async function uploadLocalViaS3(who, purpose, filename, bytes) {
  const s = await slotFor(who, purpose, filename, bytes);
  const put = await fetch(s.slot.uploadUrl, { method: "PUT", body: bytes });
  eq(put.status, 200);
  return files.finalizeUpload(s.c, who.user, { token: s.slot.token });
}

await check("S3 driver: a bucket outage surfaces as a clean 502, not a crash", async () => {
  const f = await uploadLocalViaS3(editor, "media-image", "p2.png", await png(50, 50));
  const row = await q1("select storage_key from files where id = $1", [f.id]);
  mock.server.closeAllConnections?.();
  await new Promise((r) => mock.server.close(r));
  const res = await get(`/api/files/${f.id}`, null);
  eq(res.status, 502);
  eq(row.storage_key.length > 5, true);
});

for (const k of [
  "S3_BUCKET",
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_REGION",
])
  delete process.env[k];
adapter.resetStorageForTests();

console.log(results.join("\n"));
const total = results.length;
console.log(`\n${total - failed}/${total} passed in ${Date.now() - t0}ms`);
try {
  rmSync(dataDir, { recursive: true, force: true });
} catch {
  /* temp dir cleanup is best-effort */
}
process.exit(failed ? 1 : 0);
