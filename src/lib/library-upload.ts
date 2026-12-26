/**
 * Validation and inspection for files an admin adds to the student Library.
 *
 * The studio used to accept ANY file (an `.exe` was published as a "160-page PDF") and guessed the
 * page count. This checks the file by its content, not just its name, and reads the real number of
 * pages / slides / sheets / minutes. It does not depend on the media store so both can import it.
 *
 * "Any type of file" means any type of STUDY material: the allow-list below covers documents,
 * spreadsheets, text, images, audio and video. Programs, scripts, web pages and SVG (which can carry
 * script) are refused by name with a specific reason — they are never stored or served.
 */
import { unzipSync } from "fflate";

import { detectDelimiter, listXlsxSheets, parseDelimited } from "./library-sheet";

const MB = 1024 * 1024;

export type LibraryFormat =
  | "pdf"
  | "ppt"
  | "doc"
  | "epub"
  | "sheet"
  | "text"
  | "image"
  | "audio"
  | "video";

/** What `LibraryBook.pages` counts for a format. */
export type LengthUnit = "pages" | "slides" | "sheets" | "images" | "minutes";

export interface FormatSpec {
  format: LibraryFormat;
  /** Badge text on catalog cards. */
  label: string;
  /** Tailwind classes for the badge. */
  badgeClass: string;
  /** `local:<prefix>-…` pointer prefix in the media store (never `img`, which is for covers). */
  prefix: "pdf" | "ppt" | "doc" | "epub" | "xls" | "txt" | "pic" | "aud" | "vid";
  exts: readonly string[];
  maxBytes: number;
  unit: LengthUnit;
  /** What a student does with it; drives the button wording. */
  verb: "read" | "play" | "view";
}

export const FORMATS: readonly FormatSpec[] = [
  {
    format: "pdf",
    label: "PDF Textbook",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
    prefix: "pdf",
    exts: ["pdf"],
    maxBytes: 50 * MB,
    unit: "pages",
    verb: "read",
  },
  {
    format: "ppt",
    label: "PPT Slides",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    prefix: "ppt",
    exts: ["ppt", "pptx"],
    maxBytes: 50 * MB,
    unit: "slides",
    verb: "read",
  },
  {
    format: "doc",
    label: "Word DOC",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    prefix: "doc",
    exts: ["doc", "docx"],
    maxBytes: 50 * MB,
    unit: "pages",
    verb: "read",
  },
  {
    format: "epub",
    label: "EPUB",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
    prefix: "epub",
    exts: ["epub"],
    maxBytes: 50 * MB,
    unit: "pages",
    verb: "read",
  },
  {
    format: "sheet",
    label: "Spreadsheet",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    prefix: "xls",
    exts: ["xlsx", "xls", "csv", "tsv"],
    maxBytes: 25 * MB,
    unit: "sheets",
    verb: "view",
  },
  {
    format: "text",
    label: "Text Notes",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    prefix: "txt",
    exts: ["txt", "md"],
    maxBytes: 5 * MB,
    unit: "pages",
    verb: "read",
  },
  {
    format: "image",
    label: "Image",
    badgeClass: "bg-pink-50 text-pink-800 border-pink-200",
    prefix: "pic",
    exts: ["png", "jpg", "jpeg", "gif", "webp"],
    maxBytes: 15 * MB,
    unit: "images",
    verb: "view",
  },
  {
    format: "audio",
    label: "Audio",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    prefix: "aud",
    exts: ["mp3", "m4a", "wav", "ogg", "flac"],
    maxBytes: 50 * MB,
    unit: "minutes",
    verb: "play",
  },
  {
    format: "video",
    label: "Video",
    badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-200",
    prefix: "vid",
    exts: ["mp4", "m4v", "webm", "mov"],
    maxBytes: 50 * MB,
    unit: "minutes",
    verb: "play",
  },
];

const SPEC_BY_FORMAT = new Map(FORMATS.map((f) => [f.format, f]));
const FORMAT_BY_EXT = new Map(FORMATS.flatMap((f) => f.exts.map((e) => [e, f.format] as const)));

export const LIBRARY_EXTENSIONS: readonly string[] = FORMATS.flatMap((f) => f.exts);
/** Largest single file any format allows. */
export const LIBRARY_MAX_BYTES = Math.max(...FORMATS.map((f) => f.maxBytes));
/** Comma separated list for `<input accept>`. */
export const LIBRARY_ACCEPT = LIBRARY_EXTENSIONS.map((e) => `.${e}`).join(",");

export const SUPPORTED_SUMMARY =
  "PDF, PowerPoint (PPT/PPTX), Word (DOC/DOCX), EPUB, spreadsheets (XLSX, XLS, CSV, TSV), text (TXT, MD), images (PNG, JPG, GIF, WebP), audio (MP3, M4A, WAV, OGG, FLAC) and video (MP4, M4V, WebM, MOV)";

export function specOf(format: LibraryFormat | "other"): FormatSpec | undefined {
  return format === "other" ? undefined : SPEC_BY_FORMAT.get(format);
}

/** Extensions that can run code in a browser or on the student's machine — refused with a reason. */
const BLOCKED_REASON = new Map<string, string>();
for (const e of [
  "exe",
  "dll",
  "msi",
  "bat",
  "cmd",
  "com",
  "scr",
  "sh",
  "ps1",
  "vbs",
  "js",
  "mjs",
  "jar",
  "apk",
  "dmg",
  "app",
  "lnk",
  "reg",
  "hta",
  "php",
]) {
  BLOCKED_REASON.set(e, "programs and scripts are never accepted");
}
for (const e of ["html", "htm", "xhtml", "svg"]) {
  BLOCKED_REASON.set(e, "web pages and SVG images can contain scripts");
}
for (const e of ["xlsm", "docm", "pptm", "xlsb"]) {
  BLOCKED_REASON.set(
    e,
    "macro-enabled Office files can run code — save a copy as .xlsx / .docx / .pptx first",
  );
}

export type LibraryUploadCode =
  | "unsupported"
  | "empty"
  | "too-large"
  | "mismatch"
  | "corrupt"
  | "password"
  | "engine";

export class LibraryUploadError extends Error {
  code: LibraryUploadCode;
  constructor(code: LibraryUploadCode, message: string) {
    super(message);
    this.code = code;
    this.name = "LibraryUploadError";
  }
}

export interface LibraryFileInfo {
  ext: string;
  format: LibraryFormat;
  size: number;
  /** Real count when the file lets us read one; null for legacy .ppt/.doc/.xls and EPUB. */
  pages: number | null;
  pagesKind: LengthUnit;
  /** True when the number is derived (Word and text have no fixed page count). */
  estimated: boolean;
  /** Extra facts worth showing the admin, e.g. "1,204 rows × 6 columns" or "3:42 long". */
  detail?: string;
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

export function formatOfExt(ext: string): LibraryFormat | null {
  return FORMAT_BY_EXT.get(ext) ?? null;
}

const UNIT_WORDS: Record<LengthUnit, [string, string]> = {
  pages: ["page", "pages"],
  slides: ["slide", "slides"],
  sheets: ["sheet", "sheets"],
  images: ["image", "images"],
  minutes: ["min", "min"],
};

export function unitOf(format: LibraryFormat | "other"): LengthUnit {
  return specOf(format)?.unit ?? "pages";
}

/** "12 slides", "1 sheet", "8 min": what a catalog entry's number counts. */
export function lengthLabel(format: LibraryFormat | "other", n: number): string {
  const [one, many] = UNIT_WORDS[unitOf(format)];
  return `${n} ${n === 1 ? one : many}`;
}

/** Sensible starting value when a format does not expose its own length. */
export function defaultLength(unit: LengthUnit): number {
  switch (unit) {
    case "slides":
      return 36;
    case "sheets":
    case "images":
      return 1;
    case "minutes":
      return 10;
    default:
      return 160;
  }
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  epub: "application/epub+zip",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  txt: "text/plain",
  md: "text/markdown",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

export function mimeOfExt(ext: string): string | undefined {
  return MIME_BY_EXT[ext];
}

const startsWith = (bytes: Uint8Array, sig: number[]) => sig.every((b, i) => bytes[i] === b);
const asciiAt = (bytes: Uint8Array, at: number, s: string) =>
  [...s].every((c, i) => bytes[at + i] === c.charCodeAt(0));

function hasPdfHeader(head: Uint8Array): boolean {
  // The spec allows a little junk before the header; pdf.js accepts it within the first KB.
  const limit = Math.min(head.length - 4, 1024);
  for (let i = 0; i <= limit; i++) {
    if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46) {
      return true;
    }
  }
  return false;
}

/** Valid UTF-8 with no NUL bytes. A cut-off multi-byte character at the end of `head` is fine. */
function looksLikeUtf8Text(head: Uint8Array): boolean {
  if (head.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(head, { stream: true });
    return true;
  } catch {
    return false;
  }
}

function matchesImage(ext: string, h: Uint8Array): boolean {
  if (ext === "png") return startsWith(h, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (ext === "jpg" || ext === "jpeg") return startsWith(h, [0xff, 0xd8, 0xff]);
  if (ext === "gif") return asciiAt(h, 0, "GIF87a") || asciiAt(h, 0, "GIF89a");
  if (ext === "webp") return asciiAt(h, 0, "RIFF") && asciiAt(h, 8, "WEBP");
  return false;
}

function matchesAudio(ext: string, h: Uint8Array): boolean {
  if (ext === "mp3") return asciiAt(h, 0, "ID3") || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0);
  if (ext === "m4a") return asciiAt(h, 4, "ftyp");
  if (ext === "wav") return asciiAt(h, 0, "RIFF") && asciiAt(h, 8, "WAVE");
  if (ext === "ogg") return asciiAt(h, 0, "OggS");
  if (ext === "flac") return asciiAt(h, 0, "fLaC");
  return false;
}

function matchesVideo(ext: string, h: Uint8Array): boolean {
  if (ext === "webm") return startsWith(h, [0x1a, 0x45, 0xdf, 0xa3]);
  if (ext === "mov") {
    return (
      asciiAt(h, 4, "ftyp") ||
      ["moov", "mdat", "wide", "free", "skip"].some((a) => asciiAt(h, 4, a))
    );
  }
  return asciiAt(h, 4, "ftyp"); // mp4, m4v
}

const mismatch = (name: string, ext: string) =>
  new LibraryUploadError(
    "mismatch",
    `"${name}" is not a valid ${ext.toUpperCase()} file — its contents do not match the extension.`,
  );

/**
 * Cheap synchronous checks: extension allow-list, empty / oversize, and whether the first bytes
 * match what the extension claims. `head` is the first ~1 KB of the file.
 */
export function checkLibraryFileHead(name: string, size: number, head: Uint8Array): LibraryFormat {
  const ext = extOf(name);
  const blocked = BLOCKED_REASON.get(ext);
  if (blocked) {
    throw new LibraryUploadError(
      "unsupported",
      `"${name}" cannot be uploaded: ${blocked}. The Library accepts ${SUPPORTED_SUMMARY}.`,
    );
  }
  const format = formatOfExt(ext);
  if (!format) {
    throw new LibraryUploadError(
      "unsupported",
      `"${name}" is not a supported file type. The Library accepts ${SUPPORTED_SUMMARY}.`,
    );
  }
  const spec = specOf(format)!;
  if (size === 0) throw new LibraryUploadError("empty", `"${name}" is empty (0 bytes).`);
  if (size > spec.maxBytes) {
    throw new LibraryUploadError(
      "too-large",
      `"${name}" is ${(size / MB).toFixed(1)} MB; the limit for ${spec.label.toLowerCase()} files is ${spec.maxBytes / MB} MB.`,
    );
  }
  const isZip = startsWith(head, [0x50, 0x4b, 0x03, 0x04]);
  const isOle = startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

  if (ext === "pdf" && !hasPdfHeader(head)) {
    throw new LibraryUploadError(
      "mismatch",
      `"${name}" is not a real PDF — its contents do not match the .pdf extension.`,
    );
  }
  if ((ext === "pptx" || ext === "docx" || ext === "epub" || ext === "xlsx") && !isZip) {
    if (isOle) {
      throw new LibraryUploadError(
        "password",
        `"${name}" looks password-protected or encrypted. Remove the password and upload it again.`,
      );
    }
    throw mismatch(name, ext);
  }
  if ((ext === "ppt" || ext === "doc" || ext === "xls") && !isOle) throw mismatch(name, ext);

  if (format === "text" || ext === "csv" || ext === "tsv") {
    if (!looksLikeUtf8Text(head)) {
      throw new LibraryUploadError(
        "mismatch",
        `"${name}" is not plain UTF-8 text (it looks binary or uses another encoding). Save it as UTF-8 and upload it again.`,
      );
    }
  }
  if (format === "image" && !matchesImage(ext, head)) throw mismatch(name, ext);
  if (format === "audio" && !matchesAudio(ext, head)) throw mismatch(name, ext);
  if (format === "video" && !matchesVideo(ext, head)) throw mismatch(name, ext);
  return format;
}

const slideNumber = (name: string) => Number(name.match(/(\d+)\.xml$/)?.[1] ?? 0);

/** Slides in a .pptx, from the archive itself. */
export function countPptxSlides(bytes: Uint8Array): number {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.name) });
  } catch {
    throw new LibraryUploadError(
      "corrupt",
      "This PowerPoint file is damaged and cannot be opened.",
    );
  }
  const slides = Object.keys(files).sort((a, b) => slideNumber(a) - slideNumber(b));
  if (slides.length === 0) {
    throw new LibraryUploadError("corrupt", "No slides were found in this presentation.");
  }
  return slides.length;
}

/** Word has no fixed pages; estimate from the word count (about 450 words per page). */
export function estimateDocxPages(bytes: Uint8Array): number {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (e) => e.name === "word/document.xml" });
  } catch {
    throw new LibraryUploadError("corrupt", "This Word file is damaged and cannot be opened.");
  }
  const xml = files["word/document.xml"];
  if (!xml) {
    throw new LibraryUploadError("corrupt", "This Word file has no readable document body.");
  }
  const text = new TextDecoder().decode(xml);
  const words = [...text.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)]
    .map((m) => m[1].trim())
    .filter(Boolean)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 450));
}

function checkEpub(bytes: Uint8Array) {
  try {
    const files = unzipSync(bytes, { filter: (e) => e.name === "META-INF/container.xml" });
    if (!files["META-INF/container.xml"]) throw new Error("no container");
  } catch {
    throw new LibraryUploadError("corrupt", "This EPUB is damaged or not a valid EPUB book.");
  }
}

/** Real page count from the PDF's own page tree. Detects damaged and password-protected PDFs. */
export async function countPdfPages(bytes: Uint8Array): Promise<number> {
  // pdf.js asks Node to use its "legacy" build; the browser uses the normal one.
  const legacyPath = "pdfjs-dist/legacy/build/pdf.mjs";
  const pdfjs: typeof import("pdfjs-dist") =
    typeof document === "undefined"
      ? await import(/* @vite-ignore */ legacyPath)
      : await import("pdfjs-dist");
  if (typeof document !== "undefined") {
    // Always (re)assign: importing react-pdf elsewhere resets the shared workerSrc to the bare
    // string "pdf.worker.mjs", which cannot be loaded, so "only if empty" breaks later checks.
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
  }
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]> | undefined;
  try {
    doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
    const pages = doc.numPages;
    if (!pages || pages < 1) {
      throw new LibraryUploadError("corrupt", "This PDF has no pages.");
    }
    return pages;
  } catch (err) {
    if (err instanceof LibraryUploadError) throw err;
    const e = err as { name?: string; message?: string };
    if (e?.name === "PasswordException" || /password/i.test(e?.message ?? "")) {
      throw new LibraryUploadError(
        "password",
        "This PDF is password-protected. Remove the password and upload it again.",
      );
    }
    // Only call the FILE damaged when pdf.js says so. A worker/engine failure says nothing about
    // the file, so it must not be reported as corruption.
    const looksDamaged =
      /^(InvalidPDFException|FormatError|XRefParseException|MissingPDFException)$/.test(
        e?.name ?? "",
      ) || /invalid pdf|xref|format error|missing pdf|bad (?:end|start)/i.test(e?.message ?? "");
    if (!looksDamaged) {
      console.warn("[library-upload] PDF engine failed:", e?.name, e?.message);
      throw new LibraryUploadError(
        "engine",
        "The PDF checker could not start, so this file was not verified. Reload the page and try again.",
      );
    }
    throw new LibraryUploadError(
      "corrupt",
      "This PDF is damaged or incomplete and cannot be opened.",
    );
  } finally {
    void doc?.destroy();
  }
}

const MAX_IMAGE_PIXELS = 40_000_000;

/** Decode the image for real (browser only): catches truncated / fake images and absurd sizes. */
async function inspectImage(file: File): Promise<string | undefined> {
  if (typeof createImageBitmap !== "function") return undefined;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new LibraryUploadError("corrupt", "This image is damaged and cannot be opened.");
  }
  const { width, height } = bitmap;
  bitmap.close();
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new LibraryUploadError(
      "too-large",
      `This image is ${width} × ${height} px — too large to display. Resize it and upload it again.`,
    );
  }
  return `${width} × ${height} px`;
}

/** Duration in seconds from the media's own header (browser only). null when it is not known. */
function readMediaDuration(file: File, kind: "audio" | "video"): Promise<number | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(kind);
    let done = false;
    const finish = (settle: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      settle();
    };
    const timer = setTimeout(() => finish(() => resolve(null)), 8000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      // Read it BEFORE finish(): releasing the element resets its duration to NaN.
      const seconds = el.duration;
      finish(() => resolve(Number.isFinite(seconds) && seconds > 0 ? seconds : null));
    };
    el.onerror = () =>
      finish(() =>
        reject(
          new LibraryUploadError(
            "corrupt",
            `This ${kind} file could not be read — it may be damaged, or use a codec browsers cannot play (so students could not play it either).`,
          ),
        ),
      );
    el.src = url;
  });
}

function clock(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

const fmtInt = (n: number) => n.toLocaleString("en-US");

function decodeUtf8(bytes: Uint8Array, name: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new LibraryUploadError(
      "mismatch",
      `"${name}" is not valid UTF-8 text. Save it as UTF-8 and upload it again.`,
    );
  }
}

/** Full validation of a file chosen in the studio. Throws LibraryUploadError with a clear message. */
export async function inspectLibraryFile(file: File): Promise<LibraryFileInfo> {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const format = checkLibraryFileHead(file.name, file.size, head);
  const ext = extOf(file.name);
  const spec = specOf(format)!;
  const base = { ext, format, size: file.size, pagesKind: spec.unit, estimated: false } as const;

  // Formats read by the browser itself — no need to load the bytes into JS.
  if (format === "image") {
    const detail = await inspectImage(file);
    return { ...base, pages: 1, detail };
  }
  if (format === "audio" || format === "video") {
    const seconds = await readMediaDuration(file, format);
    return {
      ...base,
      pages: seconds === null ? null : Math.max(1, Math.ceil(seconds / 60)),
      detail: seconds === null ? undefined : `${clock(seconds)} long`,
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());

  if (format === "pdf") return { ...base, pages: await countPdfPages(bytes) };
  if (ext === "pptx") return { ...base, pages: countPptxSlides(bytes) };
  if (ext === "docx") return { ...base, pages: estimateDocxPages(bytes), estimated: true };
  if (ext === "epub") checkEpub(bytes);

  if (ext === "xlsx") {
    let names: string[];
    try {
      names = listXlsxSheets(bytes);
    } catch (err) {
      throw new LibraryUploadError(
        "corrupt",
        err instanceof Error ? err.message : "This spreadsheet is damaged and cannot be opened.",
      );
    }
    const shown = names.slice(0, 4).join(", ") + (names.length > 4 ? ", …" : "");
    return { ...base, pages: names.length, detail: shown };
  }
  if (ext === "csv" || ext === "tsv") {
    const text = decodeUtf8(bytes, file.name);
    const table = parseDelimited(text, ext === "tsv" ? "\t" : detectDelimiter(text));
    if (table.totalRows === 0) {
      throw new LibraryUploadError("corrupt", `"${file.name}" has no rows of data.`);
    }
    return {
      ...base,
      pages: 1,
      detail: `${fmtInt(table.totalRows)} rows × ${fmtInt(table.totalCols)} columns`,
    };
  }
  if (format === "text") {
    const text = decodeUtf8(bytes, file.name);
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words === 0) {
      throw new LibraryUploadError("corrupt", `"${file.name}" has no readable text.`);
    }
    return {
      ...base,
      pages: Math.max(1, Math.ceil(words / 450)),
      estimated: true,
      detail: `${fmtInt(words)} words`,
    };
  }

  // Legacy binary .ppt / .doc / .xls and EPUB: no cheap way to read a count — the admin enters it.
  return { ...base, pages: null };
}

/** "csv", "text/csv", "report.csv" → "csv". */
function hintExt(hint: string): string {
  const h = hint.toLowerCase().split(";")[0].trim();
  for (const [ext, mime] of Object.entries(MIME_BY_EXT)) if (mime === h) return ext;
  const path = h.split(/[?#]/)[0];
  return path.includes(".") ? extOf(path) : path.includes("/") ? "" : path;
}

/**
 * File extension for a stored file, from its real bytes: a `local:ppt-…` pointer can hold a modern
 * .pptx (zip) or a legacy .ppt (OLE), and the download must be saved with the right one. Text-based
 * formats (csv/tsv, txt/md) have no signature, so `hint` (a MIME type, filename or extension) breaks
 * the tie. Needs about 16 bytes of `head` for the media formats.
 */
export function sniffExtension(
  format: LibraryFormat | "other",
  head: Uint8Array,
  hint = "",
): string {
  const isZip = startsWith(head, [0x50, 0x4b, 0x03, 0x04]);
  const isOle = startsWith(head, [0xd0, 0xcf, 0x11, 0xe0]);
  const h = hintExt(hint);
  switch (format) {
    case "ppt":
      return isOle ? "ppt" : "pptx";
    case "doc":
      return isOle ? "doc" : "docx";
    case "epub":
      return "epub";
    case "sheet":
      if (isZip) return "xlsx";
      if (isOle) return "xls";
      return h === "tsv" ? "tsv" : "csv";
    case "text":
      return h === "md" ? "md" : "txt";
    case "image":
      if (startsWith(head, [0x89, 0x50, 0x4e, 0x47])) return "png";
      if (startsWith(head, [0xff, 0xd8, 0xff])) return "jpg";
      if (asciiAt(head, 0, "GIF8")) return "gif";
      if (asciiAt(head, 0, "RIFF") && asciiAt(head, 8, "WEBP")) return "webp";
      return "png";
    case "audio":
      if (asciiAt(head, 0, "ID3") || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return "mp3";
      if (asciiAt(head, 0, "RIFF")) return "wav";
      if (asciiAt(head, 0, "OggS")) return "ogg";
      if (asciiAt(head, 0, "fLaC")) return "flac";
      if (asciiAt(head, 4, "ftyp")) return "m4a";
      return "mp3";
    case "video":
      if (startsWith(head, [0x1a, 0x45, 0xdf, 0xa3])) return "webm";
      if (asciiAt(head, 8, "qt")) return "mov";
      return h === "m4v" ? "m4v" : "mp4";
    default:
      if (isZip) return "zip";
      return "pdf";
  }
}
