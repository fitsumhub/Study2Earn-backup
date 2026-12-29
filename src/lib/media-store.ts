/**
 * Local media store — persists admin-uploaded files (book PDFs, PPTs, DOCs, images)
 * in an in-memory cache backed by IndexedDB and localStorage, referenced by a stable
 * `local:<id>` pointer so large files are stored efficiently and can be retrieved instantly.
 */

import {
  FORMATS,
  extOf,
  inspectLibraryFile,
  mimeOfExt,
  sniffExtension,
  specOf,
  type LengthUnit,
  type LibraryFormat,
} from "@/lib/library-upload";

const FILES_KEY = "study2earn-files";
const IDB_NAME = "study2earn_media_db";
const IDB_STORE = "media_files";
export const LOCAL_FILE_PREFIX = "local:";
export const MEDIA_CHANGE_EVENT = "study2earn-media-change";

function emitMediaChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(MEDIA_CHANGE_EVENT));
  }
}

export function subscribeMedia(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(MEDIA_CHANGE_EVENT, cb);
  return () => window.removeEventListener(MEDIA_CHANGE_EVENT, cb);
}

/** Max size for an uploaded PDF (up to 50 MB for rich textbooks). */
export const MAX_PDF_BYTES = 50 * 1024 * 1024;
/** Max size for general document files (DOC, PPT, EPUB, etc. up to 50 MB). */
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;
/** Max size for a raw image file we accept before downscaling (15 MB). */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

type FileMap = Record<string, string>;

// Synchronous in-memory cache for instant access
const memoryCache: FileMap = {};
let idbInitialized = false;

// Initialize IndexedDB in browser environment
function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

let markReady: () => void = () => {};
/**
 * Resolves once what IndexedDB holds is readable through `resolveMediaUrl`. Code that reads right
 * after a page load (resuming an interrupted job) must wait for it.
 */
export const mediaReady = new Promise<void>((resolve) => {
  markReady = resolve;
});

// Pre-load from IndexedDB into memoryCache on boot
if (typeof window === "undefined") markReady();
else {
  void (async () => {
    try {
      // First populate from localStorage for instant synchronous availability
      const raw = localStorage.getItem(FILES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          Object.assign(memoryCache, parsed);
        }
      }

      // Then supplement from IndexedDB
      const db = await openIdb();
      if (!db) {
        emitMediaChange();
        return markReady();
      }
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.openCursor();
      req.onsuccess = (e) => {
        const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          memoryCache[String(cursor.key)] = String(cursor.value);
          cursor.continue();
        } else {
          idbInitialized = true;
          emitMediaChange();
          markReady();
        }
      };
      req.onerror = () => {
        emitMediaChange();
        markReady();
      };
    } catch {
      // Fallback silently to memoryCache
      emitMediaChange();
      markReady();
    }
  })();
}

function persistToIdb(id: string, dataUrl: string) {
  if (typeof window === "undefined") return;
  void openIdb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(dataUrl, id);
    } catch {
      // Ignore idb write errors
    }
  });
}

function deleteFromIdb(id: string) {
  if (typeof window === "undefined") return;
  void openIdb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
    } catch {
      // Ignore
    }
  });
}

function readFiles(): FileMap {
  if (typeof window === "undefined") return {};
  if (Object.keys(memoryCache).length > 0) return memoryCache;
  try {
    const raw = localStorage.getItem(FILES_KEY);
    if (!raw) return memoryCache;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      Object.assign(memoryCache, parsed);
    }
    return memoryCache;
  } catch {
    return memoryCache;
  }
}

function writeFiles(files: FileMap): { ok: true } | { ok: false; error: string } {
  if (typeof window === "undefined") return { ok: false, error: "Not available on the server" };
  Object.assign(memoryCache, files);
  try {
    // Attempt localStorage persistence for smaller files. Generation job data ("job-…") is rewritten
    // after every section, so it lives in IndexedDB only.
    const small =
      "indexedDB" in window
        ? Object.fromEntries(Object.entries(files).filter(([id]) => !id.startsWith("job-")))
        : files;
    localStorage.setItem(FILES_KEY, JSON.stringify(small));
    return { ok: true };
  } catch {
    // If localStorage quota is reached, IndexedDB and memoryCache still retain the file!
    return { ok: true };
  }
}

export function isLocalFileUrl(url: string | undefined | null): boolean {
  return !!url && url.startsWith(LOCAL_FILE_PREFIX);
}

/**
 * What a stored file is, as the prefix of its `local:<kind>-<id>` pointer. `img` is for covers and
 * other site images; `pic` is an image the Library serves as a document.
 */
export type MediaKind =
  | "pdf"
  | "img"
  | "ppt"
  | "doc"
  | "epub"
  | "xls"
  | "txt"
  | "pic"
  | "aud"
  | "vid"
  | "file";

/** Store a data URL and return its `local:<id>` pointer. */
export function saveLocalFile(
  kind: MediaKind | "job",
  dataUrl: string,
): { ok: true; pointer: string } | { ok: false; error: string } {
  const id = `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const files = readFiles();
  files[id] = dataUrl;
  memoryCache[id] = dataUrl;
  persistToIdb(id, dataUrl);
  if (kind !== "job" || !("indexedDB" in window)) writeFiles(files);
  emitMediaChange();
  return { ok: true, pointer: `${LOCAL_FILE_PREFIX}${id}` };
}

/** Resolves true only once IndexedDB has really committed the write. */
function putIdb(id: string, dataUrl: string): Promise<boolean> {
  return openIdb().then(
    (db) =>
      new Promise<boolean>((resolve) => {
        if (!db) return resolve(false);
        try {
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).put(dataUrl, id);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      }),
  );
}

/**
 * Like saveLocalFile, but only reports success after the file is really persisted (IndexedDB, or
 * localStorage as a fallback). saveLocalFile always says "ok" even when the browser dropped the
 * write, which published library entries whose file was gone after a reload.
 */
export async function saveLocalFileDurable(
  kind: MediaKind,
  dataUrl: string,
): Promise<{ ok: true; pointer: string } | { ok: false; error: string }> {
  if (typeof window === "undefined") return { ok: false, error: "Not available on the server" };
  const id = `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const idbOk = await putIdb(id, dataUrl);
  let lsOk = false;
  if (!idbOk) {
    try {
      localStorage.setItem(FILES_KEY, JSON.stringify({ ...readFiles(), [id]: dataUrl }));
      lsOk = true;
    } catch {
      lsOk = false;
    }
  }
  if (!idbOk && !lsOk) {
    return {
      ok: false,
      error:
        "This browser could not store the file (storage is full or blocked). Free some space and try again.",
    };
  }
  memoryCache[id] = dataUrl;
  if (idbOk) writeFiles({ ...readFiles(), [id]: dataUrl });
  emitMediaChange();
  return { ok: true, pointer: `${LOCAL_FILE_PREFIX}${id}` };
}

/** Duplicate a stored local file under a new id so the copies are independent. */
export function cloneLocalFile(
  pointer: string | undefined | null,
): { ok: true; pointer: string } | { ok: false; error: string } | null {
  if (!isLocalFileUrl(pointer)) return null;
  const dataUrl = resolveMediaUrl(pointer);
  if (!dataUrl) return null;
  const prefix = pointer!.match(/^local:([a-z]+)-/)?.[1];
  const known: MediaKind[] = ["img", "ppt", "doc", "epub", "xls", "txt", "pic", "aud", "vid"];
  const kind: MediaKind = known.find((k) => k === prefix) ?? "pdf";
  return saveLocalFile(kind, dataUrl);
}

export function deleteLocalFile(pointer: string | undefined | null) {
  if (!isLocalFileUrl(pointer)) return;
  const id = pointer!.slice(LOCAL_FILE_PREFIX.length);
  const files = readFiles();
  if (id in files) {
    delete files[id];
    delete memoryCache[id];
    deleteFromIdb(id);
    if (!id.startsWith("job-")) writeFiles(files);
    emitMediaChange();
  }
}

/** Resolve a URL that may be a `local:<id>` pointer into a usable src. */
export function resolveMediaUrl(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  if (!isLocalFileUrl(url)) return url;
  const id = url.slice(LOCAL_FILE_PREFIX.length);
  return memoryCache[id] || readFiles()[id];
}

/** Approximate stored size of a local file, for display. */
export function localFileSize(pointer: string | undefined | null): number {
  const dataUrl = isLocalFileUrl(pointer) ? resolveMediaUrl(pointer) : undefined;
  if (!dataUrl) return 0;
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Math.round((base64.length * 3) / 4);
}

export function fileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** Read a File as a data URL. */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Read an image file and downscale it on a canvas so stored covers/creatives
 * stay small. PNGs that fit under `keepOriginalUnder` are kept as-is to
 * preserve transparency (logos).
 */
export async function processImageFile(
  file: File,
  { maxDim = 1000, quality = 0.82, keepOriginalUnder = 150 * 1024 } = {},
): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > MAX_IMAGE_BYTES)
    throw new Error(`Image is too large (max ${fileSizeLabel(MAX_IMAGE_BYTES)})`);

  const dataUrl = await readAsDataUrl(file);
  const keepsAlpha = file.type === "image/png" || file.type === "image/svg+xml";
  if (keepsAlpha && file.size <= keepOriginalUnder) return dataUrl;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode the image"));
    el.src = dataUrl;
  });

  const MAX_PIXELS = 40_000_000;
  if (img.width * img.height > MAX_PIXELS) {
    throw new Error("Image dimensions are too large to process");
  }

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

/** Validate + read a PDF file, enforcing the storage size cap. */
export async function processPdfFile(file: File): Promise<string> {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) throw new Error("Please choose a PDF file");
  if (file.size > MAX_PDF_BYTES)
    throw new Error(`PDF is too large (max ${fileSizeLabel(MAX_PDF_BYTES)}).`);
  return readAsDataUrl(file);
}

export type DocumentFormat = LibraryFormat | "other";

export function getDocumentFormat(filenameOrUrl: string = ""): DocumentFormat {
  const lower = filenameOrUrl.toLowerCase();
  if (lower.endsWith(".pdf") || lower.includes("application/pdf") || lower.includes("local:pdf-"))
    return "pdf";
  if (
    lower.endsWith(".ppt") ||
    lower.endsWith(".pptx") ||
    lower.includes("presentation") ||
    lower.includes("local:ppt-")
  )
    return "ppt";
  if (
    lower.endsWith(".doc") ||
    lower.endsWith(".docx") ||
    lower.includes("wordprocessing") ||
    lower.includes("local:doc-")
  )
    return "doc";
  if (lower.endsWith(".epub") || lower.includes("local:epub-")) return "epub";

  // Newer formats: a `local:<prefix>-` pointer, else the extension (ignoring ?query / #hash).
  const prefix = lower.match(/^local:([a-z]+)-/)?.[1];
  const byPrefix = prefix ? FORMATS.find((f) => f.prefix === prefix) : undefined;
  if (byPrefix) return byPrefix.format;
  const ext = extOf(lower.split(/[?#]/)[0]);
  return FORMATS.find((f) => f.exts.includes(ext))?.format ?? "other";
}

/** The pointer kind (`local:<kind>-…`) a library file of this format is stored under. */
export function mediaKindOf(format: DocumentFormat): MediaKind {
  return specOf(format)?.prefix ?? "pdf";
}

/** Validate + read any study material file the Library accepts (documents, sheets, media, …). */
export async function processDocumentFile(file: File): Promise<{
  dataUrl: string;
  format: LibraryFormat;
  /** Pointer kind to store it under. */
  kind: MediaKind;
  ext: string;
  size: number;
  /** Real page / slide / sheet / minute count when the file lets us read one. */
  pages: number | null;
  pagesKind: LengthUnit;
  /** True when the count is derived rather than stored in the file (Word, text). */
  pagesEstimated: boolean;
  /** Extra facts, e.g. "1,204 rows × 6 columns". */
  detail?: string;
}> {
  // Throws LibraryUploadError (a plain Error) with a message the admin can act on: unsupported
  // type, empty, too large, content that does not match the extension, damaged, password-protected.
  const info = await inspectLibraryFile(file);
  let dataUrl = await readAsDataUrl(file);
  // Browsers guess a MIME type from the OS (often empty for .md/.csv). Store the one that matches
  // the validated extension so previews and downloads of the newer formats are typed correctly.
  const mime = mimeOfExt(info.ext);
  if (mime && !["pdf", "ppt", "doc", "epub"].includes(info.format)) {
    dataUrl = dataUrl.replace(/^data:[^,]*,/, `data:${mime};base64,`);
  }
  return {
    dataUrl,
    format: info.format,
    kind: mediaKindOf(info.format),
    ext: info.ext,
    size: file.size,
    pages: info.pages,
    pagesKind: info.pagesKind,
    pagesEstimated: info.estimated,
    detail: info.detail,
  };
}

const KNOWN_EXT_AT_END = new RegExp(
  `\\.(${[...FORMATS.flatMap((f) => f.exts), "bin"].join("|")})$`,
  "i",
);

/** "Intro notes.pdf" + "docx" → "Intro notes.docx" (only known file extensions are replaced). */
function withExtension(name: string, ext: string): string {
  return `${name.replace(KNOWN_EXT_AT_END, "")}.${ext}`;
}

/**
 * Universal download helper that handles local pointer, data URL, blob, or remote file. The saved
 * file's extension comes from the file itself (its bytes / MIME type / URL), not from the caller,
 * so a spreadsheet is never saved as ".pdf".
 */
export function downloadMediaFile(urlOrPointer: string, defaultName: string = "document") {
  if (typeof window === "undefined") return;
  const resolved = resolveMediaUrl(urlOrPointer) ?? urlOrPointer;
  if (!resolved) return;
  const format = getDocumentFormat(urlOrPointer);
  // PDFs (and unrecognised files, which the app treats as PDFs) keep the name they were given.
  const plain = format === "pdf" || format === "other";
  const named = (ext: string) =>
    plain
      ? KNOWN_EXT_AT_END.test(defaultName)
        ? defaultName
        : `${defaultName}.pdf`
      : withExtension(defaultName, ext);

  if (resolved.startsWith("data:")) {
    void fetch(resolved)
      .then((res) => res.blob())
      .then(async (blob) => {
        const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
        const name = named(plain ? "pdf" : sniffExtension(format, head, blob.type));
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
      });
  } else {
    const a = document.createElement("a");
    a.href = resolved;
    a.download = named(extOf(resolved.toLowerCase().split(/[?#]/)[0]) || "bin");
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
