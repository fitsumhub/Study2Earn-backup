/**
 * Library module logic tests (store rules + upload validation). No server needed.
 * Run: npm run test:library
 *
 * Covers the defects found while testing /library by hand:
 *  - drafts (published:false) were still shown to students
 *  - deleting a built-in book was undone on the next read
 *  - ~half the catalog has no file and silently opened an unrelated sample PDF
 *  - the admin studio accepted any file (an .exe was published as a "PDF") and guessed page counts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// ── browser-ish globals for the stores ───────────────────────────────────────
const storage = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};
globalThis.dispatchEvent = () => true;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};

const require = createRequire(import.meta.url);
const { zipSync, strToU8 } = require("fflate");

const store = await import("../src/lib/library-store.ts");
const upload = await import("../src/lib/library-upload.ts");
const { readAdminData } = await import("../src/lib/admin-store.ts");
const { libraryBooks } = await import("../src/lib/mock-data.ts");

let passed = 0;
let failed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    failures.push(name);
    console.log(`  ✗ ${name}\n      ${err.message.split("\n")[0]}`);
  }
}
const reset = () => storage.clear();

// ── helpers to build tiny real files ─────────────────────────────────────────
function makePdf(pages) {
  const objs = [];
  const add = (s) => objs.push(s) && objs.length;
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("PAGES");
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const ids = [];
  for (let i = 0; i < pages; i++) {
    const stream = `BT /F1 12 Tf 50 780 Td (Page ${i + 1}) Tj ET`;
    const c = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    ids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${c} 0 R >>`,
      ),
    );
  }
  objs[1] = `<< /Type /Pages /Kids [${ids.map((i) => `${i} 0 R`).join(" ")}] /Count ${pages} >>`;
  let out = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offs.forEach((o) => (out += String(o).padStart(10, "0") + " 00000 n \n"));
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
const makePptx = (n) =>
  Buffer.from(
    zipSync(
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [
          `ppt/slides/slide${i + 1}.xml`,
          strToU8(`<p:sld><a:t>Slide ${i + 1}</a:t></p:sld>`),
        ]),
      ),
    ),
  );
const makeDocx = (words) =>
  Buffer.from(
    zipSync({
      "word/document.xml": strToU8(
        `<w:document><w:body><w:p><w:r><w:t>${Array(words).fill("word").join(" ")}</w:t></w:r></w:p></w:body></w:document>`,
      ),
    }),
  );
const OLE = Buffer.concat([
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  Buffer.alloc(64),
]);
const file = (name, buf, type = "") => new File([buf], name, { type });

console.log("=== Library module tests ===\n");

console.log("Store — students vs admins");
await test("a draft (published:false) is hidden from students but kept for admins", () => {
  reset();
  const draft = { ...libraryBooks[0], id: "bk-draft-1", name: "Draft Book", published: false };
  store.writeLibraryCatalog([draft, ...store.readLibraryCatalog()]);
  assert.ok(
    !store.readLibraryBooks("stu-1").some((b) => b.id === "bk-draft-1"),
    "student sees draft",
  );
  assert.ok(!store.readLibraryBooks("").some((b) => b.id === "bk-draft-1"), "visitor sees draft");
  assert.ok(
    store.readLibraryCatalog().some((b) => b.id === "bk-draft-1"),
    "admin lost the draft",
  );
  assert.ok(!store.readPublishedLibraryCatalog().some((b) => b.id === "bk-draft-1"));
});
await test("publishing a draft makes it visible to students", () => {
  reset();
  const book = { ...libraryBooks[0], id: "bk-pub-1", published: false };
  store.writeLibraryCatalog([book, ...store.readLibraryCatalog()]);
  store.writeLibraryCatalog(
    store.readLibraryCatalog().map((b) => (b.id === "bk-pub-1" ? { ...b, published: true } : b)),
  );
  assert.ok(store.readLibraryBooks("stu-1").some((b) => b.id === "bk-pub-1"));
});
await test("progress stays per student", () => {
  reset();
  store.addBookReadingSeconds("stu-a", "bk-physics", 30);
  const a = store.readLibraryBooks("stu-a").find((b) => b.id === "bk-physics");
  const b = store.readLibraryBooks("stu-b").find((x) => x.id === "bk-physics");
  assert.equal(a.progress, 1);
  assert.equal(b.progress, 0);
});
await test("reading stores a real timestamp, not the text 'Just now'", () => {
  reset();
  store.addBookReadingSeconds("stu-a", "bk-physics", 30);
  const a = store.readLibraryBooks("stu-a").find((b) => b.id === "bk-physics");
  assert.ok(!Number.isNaN(Date.parse(a.lastRead)), `lastRead=${a.lastRead}`);
});

console.log("\nStore — deleting books");
await test("deleting a built-in book sticks (admin catalog + student view)", () => {
  reset();
  assert.ok(store.readLibraryCatalog().some((b) => b.id === "bk-physics"));
  store.markBooksDeleted(["bk-physics"]);
  store.writeLibraryCatalog(store.readLibraryCatalog().filter((b) => b.id !== "bk-physics"));
  assert.ok(!store.readLibraryCatalog().some((b) => b.id === "bk-physics"), "came back in catalog");
  assert.ok(
    !store.readLibraryBooks("stu-1").some((b) => b.id === "bk-physics"),
    "came back for students",
  );
});
await test("a deleted built-in book is not re-seeded into the admin content list", () => {
  reset();
  store.markBooksDeleted(["bk-chemistry"]);
  assert.ok(!readAdminData().content.some((c) => c.id === "bk-chemistry"));
  assert.ok(
    readAdminData().content.some((c) => c.id === "bk-physics"),
    "other books must remain",
  );
});
await test("deleting every book leaves an empty library instead of restoring them all", () => {
  reset();
  store.markBooksDeleted(libraryBooks.map((b) => b.id));
  store.writeLibraryCatalog([]);
  assert.equal(store.readLibraryCatalog().length, 0);
});
await test("deleting an admin-created book removes it", () => {
  reset();
  store.writeLibraryCatalog([
    { ...libraryBooks[0], id: "BK-9001", name: "Mine" },
    ...store.readLibraryCatalog(),
  ]);
  store.markBooksDeleted(["BK-9001"]);
  store.writeLibraryCatalog(store.readLibraryCatalog().filter((b) => b.id !== "BK-9001"));
  assert.ok(!store.readLibraryCatalog().some((b) => b.id === "BK-9001"));
});

console.log("\nStore — books with no file");
await test("seeded books without a file are not 'available'; real files and the sample are", () => {
  const by = (id) => libraryBooks.find((b) => b.id === id);
  assert.equal(store.isBookAvailable(by("bk-physics")), true);
  assert.equal(store.isBookAvailable(by("bk-demo")), true, "intentional sample");
  assert.equal(store.isBookAvailable(by("bk-fikir")), false);
  assert.equal(store.isBookAvailable(by("bk-forex")), false);
  assert.equal(store.isBookAvailable({ id: "x", pdfUrl: "local:ppt-abc" }), true);
  assert.equal(store.isBookAvailable({ id: "x", pdfUrl: "" }), false);
  assert.equal(store.isBookAvailable({ id: "x", pdfUrl: "/pdfs/sample-textbook.pdf" }), false);
});
await test("commercial textbooks left off the site show as not available", () => {
  const by = (id) => libraryBooks.find((b) => b.id === id);
  const withheld = [
    "bk-hurley-logic",
    "bk-hurley-answers",
    "bk-serway-student",
    "bk-serway-instructor",
  ];
  for (const id of withheld) assert.equal(store.isBookAvailable(by(id)), false, id);
  // An admin who holds the rights can attach an upload of their own.
  assert.equal(
    store.isBookAvailable({ ...by("bk-hurley-logic"), pdfUrl: "local:pdf-own-copy" }),
    true,
  );
});
await test("catalog split: exactly the books without a file are flagged", () => {
  const none = libraryBooks.filter((b) => !store.isBookAvailable(b));
  const have = libraryBooks.filter((b) => store.isBookAvailable(b));
  assert.equal(none.length + have.length, libraryBooks.length);
  assert.ok(have.length >= 14, `only ${have.length} readable books`);
});

console.log("\nStore — 'last read' text");
await test("formatLastRead renders timestamps relative to now and passes legacy text through", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  assert.equal(store.formatLastRead("2026-12-18T11:59:50Z", now), "Just now");
  assert.equal(store.formatLastRead("2026-12-18T11:30:00Z", now), "30 min ago");
  assert.equal(store.formatLastRead("2026-12-18T09:00:00Z", now), "3 hours ago");
  assert.equal(store.formatLastRead("2026-12-15T12:00:00Z", now), "3 days ago");
  assert.equal(store.formatLastRead("2 days ago", now), "2 days ago");
  assert.equal(store.formatLastRead(undefined, now), undefined);
});
await test("lastReadRank orders real timestamps above legacy text above never", () => {
  const r = store.lastReadRank;
  assert.ok(r("2026-12-18T10:00:00Z") > r("2026-12-18T09:00:00Z"));
  assert.ok(r("2026-12-18T09:00:00Z") > r("2 days ago"));
  assert.ok(r("2 days ago") > r("Never"));
  assert.equal(r(undefined), 0);
});

console.log("\nUpload — rejecting bad files");
const head = (buf) => new Uint8Array(buf.subarray(0, 1024));
const rejects = (name, size, buf, code) => {
  assert.throws(
    () => upload.checkLibraryFileHead(name, size, head(buf)),
    (e) => e instanceof upload.LibraryUploadError && e.code === code,
    `${name} should be rejected as ${code}`,
  );
};
await test("an .exe is rejected by type", () =>
  rejects("tool.exe", 402, Buffer.from("MZ"), "unsupported"));
await test("html, scripts, svg, macro files and archives are rejected by type", () => {
  for (const n of [
    "page.html",
    "run.js",
    "bundle.zip",
    "art.svg",
    "setup.bat",
    "macro.xlsm",
    "x.docm",
    "m.msi",
  ]) {
    rejects(n, 100, Buffer.from("x"), "unsupported");
  }
});
await test("a rejected type explains WHY (programs / scripts / macros)", () => {
  const msg = (n) => {
    try {
      upload.checkLibraryFileHead(n, 100, new Uint8Array([120]));
    } catch (e) {
      return e.message;
    }
    return "";
  };
  assert.match(msg("run.js"), /programs and scripts/);
  assert.match(msg("art.svg"), /can contain scripts/);
  assert.match(msg("macro.xlsm"), /macro/);
  assert.match(msg("bundle.zip"), /not a supported file type/);
});
await test("a file with no extension is rejected", () =>
  rejects("README", 10, Buffer.from("x"), "unsupported"));
await test("an empty file is rejected", () => rejects("book.pdf", 0, Buffer.alloc(0), "empty"));
await test("a file over 50 MB is rejected", () =>
  rejects("big.pdf", 51 * 1024 * 1024, makePdf(1), "too-large"));
await test("an .exe renamed .pdf is rejected (content does not match)", () =>
  rejects("disguised.pdf", 402, Buffer.concat([Buffer.from("MZ"), Buffer.alloc(400)]), "mismatch"));
await test("a text file renamed .pptx / .docx / .doc is rejected", () => {
  rejects("a.pptx", 20, Buffer.from("hello world, plain text"), "mismatch");
  rejects("a.docx", 20, Buffer.from("hello world, plain text"), "mismatch");
  rejects("a.doc", 20, Buffer.from("hello world, plain text"), "mismatch");
});
await test("an encrypted OOXML file (OLE container) is reported as password-protected", () =>
  rejects("locked.docx", 200, OLE, "password"));

console.log("\nUpload — accepting real files");
await test("PDF header passes", () =>
  assert.equal(upload.checkLibraryFileHead("a.pdf", 10, head(makePdf(1))), "pdf"));
await test("pptx/docx/ppt/doc/epub signatures pass", () => {
  assert.equal(upload.checkLibraryFileHead("a.pptx", 10, head(makePptx(1))), "ppt");
  assert.equal(upload.checkLibraryFileHead("a.docx", 10, head(makeDocx(5))), "doc");
  assert.equal(upload.checkLibraryFileHead("a.ppt", 10, head(OLE)), "ppt");
  assert.equal(upload.checkLibraryFileHead("a.doc", 10, head(OLE)), "doc");
  assert.equal(upload.checkLibraryFileHead("a.epub", 10, head(makePptx(1))), "epub");
});
await test("extensions are matched case-insensitively", () =>
  assert.equal(upload.checkLibraryFileHead("A.PDF", 10, head(makePdf(1))), "pdf"));

console.log("\nUpload — real page / slide counts");
await test("slide count comes from the pptx archive", () =>
  assert.equal(upload.countPptxSlides(makePptx(7)), 7));
await test("a pptx with no slides is rejected as corrupt", () =>
  assert.throws(
    () => upload.countPptxSlides(Buffer.from(zipSync({ "x.txt": strToU8("x") }))),
    /No slides/,
  ));
await test("a damaged zip is rejected as corrupt", () =>
  assert.throws(
    () => upload.countPptxSlides(Buffer.from("PK\x03\x04 broken")),
    (e) => e.code === "corrupt",
  ));
await test("Word page count is estimated from words (450 per page)", () => {
  assert.equal(upload.estimateDocxPages(makeDocx(100)), 1);
  assert.equal(upload.estimateDocxPages(makeDocx(900)), 2);
  assert.equal(upload.estimateDocxPages(makeDocx(901)), 3);
});
await test("a docx with no body is rejected as corrupt", () =>
  assert.throws(
    () => upload.estimateDocxPages(Buffer.from(zipSync({ "x.txt": strToU8("x") }))),
    (e) => e.code === "corrupt",
  ));

console.log("\nUpload — full inspection of File objects");
await test("pptx: format, slides and size", async () => {
  const info = await upload.inspectLibraryFile(file("deck.pptx", makePptx(4)));
  assert.deepEqual(
    [info.format, info.pages, info.pagesKind, info.estimated],
    ["ppt", 4, "slides", false],
  );
});
await test("docx: format and an estimated page count", async () => {
  const info = await upload.inspectLibraryFile(file("notes.docx", makeDocx(1000)));
  assert.deepEqual([info.format, info.pages, info.estimated], ["doc", 3, true]);
});
await test("legacy .ppt: accepted but length unknown (admin must enter it)", async () => {
  const info = await upload.inspectLibraryFile(file("old.ppt", OLE));
  assert.equal(info.pages, null);
});
await test("exe and empty and renamed files are rejected end to end", async () => {
  for (const f of [
    file("tool.exe", Buffer.from("MZ....")),
    file("empty.pdf", Buffer.alloc(0)),
    file("fake.pdf", Buffer.from("not a pdf")),
    file("corrupt.docx", Buffer.from("PK\x03\x04 broken")),
  ]) {
    await assert.rejects(
      upload.inspectLibraryFile(f),
      (e) => e instanceof upload.LibraryUploadError,
      f.name,
    );
  }
});
let pdfjsOk = true;
try {
  await import("pdfjs-dist/legacy/build/pdf.mjs");
} catch {
  pdfjsOk = false;
}
if (pdfjsOk) {
  await test("pdf: real page count read from the page tree", async () => {
    const info = await upload.inspectLibraryFile(file("book.pdf", makePdf(5)));
    assert.deepEqual([info.format, info.pages, info.pagesKind], ["pdf", 5, "pages"]);
  });
  await test("pdf with a valid header but a broken body is rejected as damaged", async () => {
    await assert.rejects(
      upload.inspectLibraryFile(
        file("broken.pdf", Buffer.from("%PDF-1.4\nthis is not really a pdf \u0000\u0001")),
      ),
      (e) => e.code === "corrupt",
    );
  });
} else {
  console.log(
    "  - pdf page-count tests skipped (pdfjs-dist cannot load in this Node); covered in the browser run",
  );
}

console.log("\nBundled sample books (PowerPoint and Word in the seeded catalog)");
{
  const fs = await import("node:fs");
  const { extractPptx, extractDocx } = await import("../src/lib/aplus/extract.ts");
  const { getDocumentFormat } = await import("../src/lib/media-store.ts");
  const samples = libraryBooks.filter((b) => String(b.pdfUrl).startsWith("/library-samples/"));
  await test("the catalog ships both PowerPoint and Word samples", () => {
    const fmts = samples.map((b) => getDocumentFormat(b.pdfUrl));
    assert.ok(fmts.includes("ppt") && fmts.includes("doc"), `got ${fmts.join(",")}`);
    assert.ok(samples.length >= 4);
  });
  for (const book of samples) {
    await test(`${book.id}: file exists, passes the same checks as an admin upload, page count matches`, async () => {
      const diskPath = new URL(`../public${book.pdfUrl}`, import.meta.url);
      const buf = fs.readFileSync(diskPath);
      const info = await upload.inspectLibraryFile(file(book.pdfUrl.split("/").pop(), buf));
      assert.equal(info.format, getDocumentFormat(book.pdfUrl));
      assert.equal(info.pages, book.pages, `catalog says ${book.pages}, file has ${info.pages}`);
      assert.equal(store.isBookAvailable(book), true);
      assert.equal(
        upload.sniffExtension(info.format, new Uint8Array(buf.subarray(0, 8))),
        book.pdfUrl.split(".").pop(),
      );
    });
    await test(`${book.id}: the reader can extract readable text`, () => {
      const buf = new Uint8Array(
        fs.readFileSync(new URL(`../public${book.pdfUrl}`, import.meta.url)),
      );
      const { text } = book.pdfUrl.endsWith(".pptx") ? extractPptx(buf) : extractDocx(buf);
      assert.ok(text.split(/\s+/).length > 150, "enough text to read");
      assert.ok(!/undefined|\[object/.test(text), "no template leftovers");
    });
  }
  await test("sample books are visible to students and counted as available", () => {
    reset();
    const visible = store
      .readLibraryBooks("STU-1")
      .filter((b) => String(b.pdfUrl).startsWith("/library-samples/"));
    assert.equal(visible.length, samples.length);
  });
}

// ── any type of STUDY file: sheets, text, images, audio, video ───────────────
console.log("\nAny study file type — spreadsheets, text, images, audio, video");
const sheetLib = await import("../src/lib/library-sheet.ts");
const bytesOf = (...parts) =>
  Buffer.concat(
    parts.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : Buffer.from(p))),
  );
const filler = Buffer.alloc(40, 1);
const PNG = bytesOf([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], filler);
const JPG = bytesOf([0xff, 0xd8, 0xff, 0xe0], filler);
const GIF = bytesOf("GIF89a", filler);
const WEBP = bytesOf("RIFF", [1, 0, 0, 0], "WEBP", filler);
const MP3_ID3 = bytesOf("ID3", [3, 0, 0], filler);
const MP3_FRAME = bytesOf([0xff, 0xfb, 0x90, 0x00], filler);
const WAV = bytesOf("RIFF", [1, 0, 0, 0], "WAVE", filler);
const OGG = bytesOf("OggS", filler);
const FLAC = bytesOf("fLaC", filler);
const MP4 = bytesOf([0, 0, 0, 0x18], "ftypisom", filler);
const MOV = bytesOf([0, 0, 0, 0x14], "ftypqt  ", filler);
const WEBM = bytesOf([0x1a, 0x45, 0xdf, 0xa3], filler);
const accepts = (name, buf, format) =>
  assert.equal(upload.checkLibraryFileHead(name, buf.length, head(buf)), format, name);

await test("images, audio and video are accepted when their bytes match the extension", () => {
  accepts("a.png", PNG, "image");
  accepts("a.JPG", JPG, "image");
  accepts("a.jpeg", JPG, "image");
  accepts("a.gif", GIF, "image");
  accepts("a.webp", WEBP, "image");
  accepts("a.mp3", MP3_ID3, "audio");
  accepts("a.mp3", MP3_FRAME, "audio");
  accepts("a.wav", WAV, "audio");
  accepts("a.ogg", OGG, "audio");
  accepts("a.flac", FLAC, "audio");
  accepts("a.m4a", MP4, "audio");
  accepts("a.mp4", MP4, "video");
  accepts("a.m4v", MP4, "video");
  accepts("a.mov", MOV, "video");
  accepts("a.webm", WEBM, "video");
});
await test("a media file with the wrong content is rejected as a mismatch", () => {
  rejects("fake.png", 50, Buffer.from("MZ this is a program"), "mismatch");
  rejects("fake.mp3", 50, Buffer.from("just some text here"), "mismatch");
  rejects("fake.mp4", 50, Buffer.from("just some text here"), "mismatch");
  rejects("swap.png", 50, JPG, "mismatch"); // a JPEG renamed .png
  rejects("swap.webm", 50, MP4, "mismatch");
  rejects("fake.webp", 50, WAV, "mismatch"); // RIFF but not WEBP
});
await test("text, markdown, csv and tsv are accepted — including Amharic (UTF-8)", () => {
  accepts("n.txt", Buffer.from("plain notes"), "text");
  accepts("n.md", Buffer.from("# Heading\n\n- item"), "text");
  accepts("n.txt", Buffer.from("ሰላም ዓለም — የትምህርት ማስታወሻ"), "text");
  accepts("grades.csv", Buffer.from("name,score\nAbebe,90"), "sheet");
  accepts("grades.tsv", Buffer.from("name\tscore\nAbebe\t90"), "sheet");
});
await test("binary data or UTF-16 renamed .txt / .csv is rejected", () => {
  rejects("a.txt", 50, PNG, "mismatch");
  rejects("a.txt", 50, Buffer.from("\xff\xfeh\x00i\x00", "latin1"), "mismatch"); // UTF-16 LE
  rejects("a.csv", 50, Buffer.from([0x4d, 0x5a, 0x00, 0x03, 0x00]), "mismatch");
  rejects("a.txt", 50, Buffer.from([0x61, 0xc3, 0x28, 0x62]), "mismatch"); // invalid UTF-8
});
await test("a multi-byte character cut off at the end of the 1 KB head is NOT treated as invalid", () => {
  const text = Buffer.from("ሰ".repeat(400), "utf8"); // 1200 bytes; head cuts mid-character
  accepts("amharic.txt", text, "text");
});
await test("xlsx / xls signatures: zip, OLE, and the password-protected case", () => {
  const xlsx = Buffer.from(zipSync({ "xl/workbook.xml": strToU8("<workbook/>") }));
  accepts("b.xlsx", xlsx, "sheet");
  accepts("b.xls", OLE, "sheet");
  rejects("b.xlsx", 50, Buffer.from("not a zip"), "mismatch");
  rejects("b.xls", 50, xlsx, "mismatch");
  rejects("locked.xlsx", 200, OLE, "password");
});
await test("size limits are per type (image 15 MB, text 5 MB, sheet 25 MB, audio/video 50 MB)", () => {
  const MB = 1024 * 1024;
  rejects("big.png", 16 * MB, PNG, "too-large");
  rejects("big.txt", 6 * MB, Buffer.from("x"), "too-large");
  rejects("big.xlsx", 26 * MB, Buffer.from(zipSync({ a: strToU8("x") })), "too-large");
  assert.equal(upload.checkLibraryFileHead("ok.mp4", 49 * MB, head(MP4)), "video");
  rejects("huge.mp4", 51 * MB, MP4, "too-large");
});
await test("the file picker lists every supported extension and no dangerous one", () => {
  for (const e of [
    "pdf",
    "pptx",
    "docx",
    "epub",
    "xlsx",
    "csv",
    "txt",
    "md",
    "png",
    "mp3",
    "mp4",
  ]) {
    assert.ok(upload.LIBRARY_ACCEPT.includes(`.${e}`), e);
  }
  for (const e of ["exe", "html", "svg", "js", "bat", "zip", "xlsm"]) {
    assert.ok(!upload.LIBRARY_ACCEPT.split(",").includes(`.${e}`), e);
  }
});
await test("pointer prefixes never collide with cover images (local:img-)", () => {
  const prefixes = upload.FORMATS.map((f) => f.prefix);
  assert.ok(!prefixes.includes("img"));
  assert.equal(new Set(prefixes).size, prefixes.length, "unique");
});

// Full inspection of the formats that need no browser engine
const xlsxFile = (sheets, extra = {}) => {
  const wbSheets = sheets
    .map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("");
  const rels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="x/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");
  const files = {
    "xl/workbook.xml": strToU8(`<workbook xmlns:r="r"><sheets>${wbSheets}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships>${rels}</Relationships>`),
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(s.xml)));
  if (extra.shared) files["xl/sharedStrings.xml"] = strToU8(extra.shared);
  if (extra.styles) files["xl/styles.xml"] = strToU8(extra.styles);
  return Buffer.from(zipSync(files));
};

await test("csv: rows and columns are counted, quoted commas / newlines survive", async () => {
  const csv = 'name,note\r\nAbebe,"likes, commas"\r\nSara,"two\nlines"\r\n\r\nTigist,ok\r\n';
  const info = await upload.inspectLibraryFile(file("g.csv", Buffer.from(csv)));
  assert.deepEqual([info.format, info.pages, info.pagesKind], ["sheet", 1, "sheets"]);
  assert.match(info.detail, /4 rows × 2 columns/);
  const t = sheetLib.parseDelimited(csv, ",");
  assert.equal(t.rows[1][1], "likes, commas");
  assert.equal(t.rows[2][1], "two\nlines");
  assert.equal(t.totalRows, 4);
});
await test("csv: BOM, semicolon delimiter and a trailing row without newline", () => {
  const raw = "﻿code;title\nCS101;Intro\nCS102;Data";
  const delim = sheetLib.detectDelimiter(raw);
  assert.equal(delim, ";");
  const t = sheetLib.parseDelimited(raw, delim);
  assert.deepEqual(t.rows[0], ["code", "title"]);
  assert.equal(t.totalRows, 3);
});
await test("csv: only the preview rows are kept but every row is counted", () => {
  const big = Array.from({ length: 1000 }, (_, i) => `r${i},${i}`).join("\n");
  const t = sheetLib.parseDelimited(big, ",", 50);
  assert.equal(t.rows.length, 50);
  assert.equal(t.totalRows, 1000);
  assert.equal(t.truncated, true);
});
await test("an empty / header-less csv is rejected as having no rows", async () => {
  await assert.rejects(
    upload.inspectLibraryFile(file("e.csv", Buffer.from("\n\n  \n".replace(/ /g, "")))),
    (e) => e.code === "corrupt",
  );
});
await test("text: a word-based page estimate and a word count", async () => {
  const info = await upload.inspectLibraryFile(file("n.txt", Buffer.from("word ".repeat(1000))));
  assert.deepEqual([info.format, info.pages, info.estimated], ["text", 3, true]);
  assert.match(info.detail, /1,000 words/);
});
await test("text: whitespace-only is rejected", async () => {
  await assert.rejects(
    upload.inspectLibraryFile(file("n.md", Buffer.from("   \n\t\n"))),
    (e) => e.code === "corrupt",
  );
});
await test("xlsx: sheet count and names come from the workbook", async () => {
  const buf = xlsxFile([
    {
      name: "Timetable",
      xml: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Day</t></is></c></row></sheetData></worksheet>',
    },
    { name: "Grades", xml: "<worksheet><sheetData/></worksheet>" },
  ]);
  const info = await upload.inspectLibraryFile(file("plan.xlsx", buf));
  assert.deepEqual([info.format, info.pages, info.pagesKind], ["sheet", 2, "sheets"]);
  assert.equal(info.detail, "Timetable, Grades");
});
await test("xlsx: a zip that is not a workbook is rejected as corrupt", async () => {
  await assert.rejects(
    upload.inspectLibraryFile(file("x.xlsx", Buffer.from(zipSync({ "hello.txt": strToU8("hi") })))),
    (e) => e.code === "corrupt",
  );
});
await test("xlsx: shared strings, numbers, booleans, dates, gaps and escaped text are read correctly", () => {
  const shared =
    '<sst><si><t>Course</t></si><si><r><t>Rich </t></r><r><t>text &amp; more</t></r></si><si><t xml:space="preserve">Mid  term</t></si></sst>';
  const styles =
    '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>';
  const sheet = `<worksheet><dimension ref="A1:E3"/><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>
    <row r="2"><c r="A2"><v>0.30000000000000004</v></c><c r="B2" s="1"><v>45292</v></c><c r="C2" s="2"><v>45292.5</v></c><c r="E2" t="b"><v>1</v></c></row>
    <row r="3"><c r="A3" t="str"><v>=A1</v></c><c r="B3" t="e"><v>#DIV/0!</v></c></row>
  </sheetData></worksheet>`;
  const { sheets } = sheetLib.parseXlsx(
    xlsxFile([{ name: "S &amp; T", xml: sheet }], { shared, styles }),
  );
  const s = sheets[0];
  assert.equal(s.name, "S & T");
  assert.deepEqual(s.rows[0].slice(0, 3), ["Course", "Rich text & more", "Mid  term"]);
  assert.equal(s.rows[1][0], "0.3", "float noise trimmed");
  assert.equal(s.rows[1][1], "2024-01-01", "built-in date format");
  assert.equal(s.rows[1][2], "2024-01-01 12:00", "custom date format with a time");
  assert.equal(s.rows[1][3], "", "gap column is empty, not shifted");
  assert.equal(s.rows[1][4], "TRUE");
  assert.equal(s.rows[2][1], "#DIV/0!");
  assert.equal(s.totalRows, 3);
  assert.equal(new Set(s.rows.map((r) => r.length)).size, 1, "all rows padded to one width");
});
await test("excel serial dates convert (and the 1900 leap-year quirk is respected)", () => {
  assert.equal(sheetLib.excelSerialToText(45292), "2024-01-01");
  assert.equal(sheetLib.excelSerialToText(61), "1900-03-01");
  assert.equal(sheetLib.excelSerialToText(0.75), "18:00");
});

console.log("\nDownload file names");
await test("extension comes from the real bytes for the newer formats too", () => {
  const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]);
  assert.equal(upload.sniffExtension("sheet", zip), "xlsx");
  assert.equal(upload.sniffExtension("sheet", ole), "xls");
  assert.equal(
    upload.sniffExtension("sheet", new Uint8Array([97, 44]), "text/tab-separated-values"),
    "tsv",
  );
  assert.equal(upload.sniffExtension("sheet", new Uint8Array([97, 44]), "text/csv"), "csv");
  assert.equal(upload.sniffExtension("sheet", new Uint8Array([97, 44])), "csv");
  assert.equal(upload.sniffExtension("text", new Uint8Array([97]), "text/markdown"), "md");
  assert.equal(
    upload.sniffExtension("text", new Uint8Array([97]), "/library-samples/notes.md"),
    "md",
  );
  assert.equal(upload.sniffExtension("text", new Uint8Array([97]), "text/plain"), "txt");
  for (const [fmt, buf, ext] of [
    ["image", PNG, "png"],
    ["image", JPG, "jpg"],
    ["image", GIF, "gif"],
    ["image", WEBP, "webp"],
    ["audio", MP3_ID3, "mp3"],
    ["audio", MP3_FRAME, "mp3"],
    ["audio", WAV, "wav"],
    ["audio", OGG, "ogg"],
    ["audio", FLAC, "flac"],
    ["audio", MP4, "m4a"],
    ["video", MP4, "mp4"],
    ["video", MOV, "mov"],
    ["video", WEBM, "webm"],
  ]) {
    assert.equal(
      upload.sniffExtension(fmt, new Uint8Array(buf.subarray(0, 16))),
      ext,
      `${fmt}/${ext}`,
    );
  }
});
await test("format detection from a pointer, filename or URL", async () => {
  const { getDocumentFormat } = await import("../src/lib/media-store.ts");
  const cases = {
    "local:xls-abc-1": "sheet",
    "local:txt-abc-1": "text",
    "local:pic-abc-1": "image",
    "local:aud-abc-1": "audio",
    "local:vid-abc-1": "video",
    "local:pdf-abc-1": "pdf",
    "local:ppt-abc-1": "ppt",
    "local:img-abc-1": "other", // a cover image is not a library document
    "/files/grades.CSV": "sheet",
    "https://cdn.example/lesson.mp4?token=1#t=5": "video",
    "https://cdn.example/photo.jpeg": "image",
    "/library-samples/x.pptx": "ppt",
    "": "other",
  };
  for (const [url, fmt] of Object.entries(cases)) assert.equal(getDocumentFormat(url), fmt, url);
});
await test("unit labels read naturally", () => {
  assert.equal(upload.lengthLabel("ppt", 12), "12 slides");
  assert.equal(upload.lengthLabel("sheet", 1), "1 sheet");
  assert.equal(upload.lengthLabel("video", 8), "8 min");
  assert.equal(upload.lengthLabel("image", 1), "1 image");
  assert.equal(upload.lengthLabel("pdf", 1), "1 page");
  assert.equal(upload.lengthLabel("other", 5), "5 pages");
});
await test("extension comes from the real bytes", () => {
  const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]);
  assert.equal(upload.sniffExtension("ppt", zip), "pptx");
  assert.equal(upload.sniffExtension("ppt", ole), "ppt");
  assert.equal(upload.sniffExtension("doc", zip), "docx");
  assert.equal(upload.sniffExtension("doc", ole), "doc");
  assert.equal(upload.sniffExtension("epub", zip), "epub");
  assert.equal(upload.sniffExtension("other", new Uint8Array([0x25, 0x50, 0x44, 0x46])), "pdf");
});

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed`);
if (failed) {
  console.log("FAILED:\n - " + failures.join("\n - "));
  process.exit(1);
}
console.log("All Library module tests PASSED");
