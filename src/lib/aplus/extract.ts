/**
 * Full-document extraction for the A+ engine (browser). Unlike the generic
 * extractor, it has NO page/slide caps, keeps structure (titles, headings,
 * tables, speaker notes, image alt text) and OCRs scanned PDF pages.
 */
import { strFromU8, unzipSync } from "fflate";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  decodeTextBytes,
  extractDelimited,
  extractDjvu,
  extractEpub,
  extractFb2,
  extractJsonText,
  extractLatex,
  extractMhtml,
  extractMobi,
  extractOdp,
  extractOds,
  extractOdt,
  extractRtf,
  extractXlsx,
  extractXps,
  htmlToStructuredText,
  sectionizeText,
} from "./book-formats";
import { extractLegacyPpt } from "./ole-ppt";

export type ExtractCode =
  | "password"
  | "corrupt"
  | "unsupported"
  | "empty"
  | "mismatch"
  | "too-large";

export class ExtractError extends Error {
  code: ExtractCode;
  constructor(code: ExtractCode, message: string) {
    super(message);
    this.code = code;
    this.name = "ExtractError";
  }
}

export const APLUS_EXTENSIONS = [
  "pdf",
  "epub",
  "mobi",
  "azw",
  "azw3",
  "prc",
  "fb2",
  "djvu",
  "djv",
  "xps",
  "oxps",
  "ppt",
  "pptx",
  "pps",
  "ppsx",
  "pot",
  "potx",
  "doc",
  "docx",
  "docm",
  "dotx",
  "odt",
  "odp",
  "ods",
  "rtf",
  "html",
  "htm",
  "xhtml",
  "mhtml",
  "mht",
  "xml",
  "txt",
  "md",
  "markdown",
  "rst",
  "tex",
  "csv",
  "tsv",
  "xlsx",
  "xlsm",
  "json",
  "log",
] as const;
export const APLUS_ACCEPT = APLUS_EXTENSIONS.map((e) => `.${e}`).join(",");
export const APLUS_MAX_BYTES = 100 * 1024 * 1024;
const HARD_PAGE_LIMIT = 1500;
const OCR_PAGE_LIMIT = 80;

const ZIP_OOXML_EXTS = new Set(["docx", "docm", "dotx", "pptx", "ppsx", "potx", "xlsx", "xlsm"]);
const ZIP_BOOK_EXTS = new Set(["epub", "odt", "odp", "ods", "xps", "oxps"]);
const LEGACY_OFFICE_EXTS = new Set(["doc", "ppt", "pps", "pot"]);
const PLAIN_TEXT_EXTS = new Set([
  "txt",
  "md",
  "markdown",
  "rst",
  "log",
  "tex",
  "csv",
  "tsv",
  "json",
]);

export interface ExtractResult {
  text: string;
  unitCount: number;
  unitKind: "page" | "slide" | "section";
  warnings: string[];
  ocrPages: number;
  legacy: boolean;
}

export type ExtractProgress = (message: string, fraction: number) => void;

export function extOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

function startsWith(bytes: Uint8Array, sig: number[]): boolean {
  return sig.every((b, i) => bytes[i] === b);
}

/** Validate the file by content, not just extension (security + corruption). */
export function validateUpload(name: string, size: number, head: Uint8Array): void {
  const ext = extOf(name);
  if (!(APLUS_EXTENSIONS as readonly string[]).includes(ext))
    throw new ExtractError(
      "unsupported",
      `"${name}" is not supported. Upload a PDF, EPUB, MOBI/AZW3, PowerPoint, Word, OpenDocument, RTF, HTML, Markdown, TXT, or spreadsheet book file.`,
    );
  if (size === 0) throw new ExtractError("empty", `"${name}" is empty.`);
  if (size > APLUS_MAX_BYTES)
    throw new ExtractError(
      "too-large",
      `"${name}" is over the ${APLUS_MAX_BYTES / 1024 / 1024} MB limit.`,
    );
  const isPdf = startsWith(head, [0x25, 0x50, 0x44, 0x46]); // %PDF
  const isZip = startsWith(head, [0x50, 0x4b]); // PK
  const isOle = startsWith(head, [0xd0, 0xcf, 0x11, 0xe0]);
  const isUtf16Bom = startsWith(head, [0xff, 0xfe]) || startsWith(head, [0xfe, 0xff]);
  if (PLAIN_TEXT_EXTS.has(ext) && (isPdf || isZip || isOle || (!isUtf16Bom && head.includes(0))))
    throw new ExtractError(
      "mismatch",
      `"${name}" is binary data rather than a plain-text (.${ext}) file.`,
    );
  if (ext === "pdf" && !isPdf)
    throw new ExtractError(
      "mismatch",
      `"${name}" is not a valid PDF (its contents do not match the extension).`,
    );
  if (ZIP_OOXML_EXTS.has(ext) && !isZip) {
    if (isOle)
      throw new ExtractError(
        "password",
        `"${name}" looks password-protected or encrypted. Remove the password and upload it again.`,
      );
    throw new ExtractError("mismatch", `"${name}" is not a valid ${ext.toUpperCase()} file.`);
  }
  if (ZIP_BOOK_EXTS.has(ext) && !isZip) {
    if (isOle)
      throw new ExtractError(
        "password",
        `"${name}" looks password-protected or encrypted. Remove the password and upload it again.`,
      );
    throw new ExtractError("mismatch", `"${name}" is not a valid ${ext.toUpperCase()} file.`);
  }
  if (LEGACY_OFFICE_EXTS.has(ext) && !isOle && !isZip)
    throw new ExtractError("mismatch", `"${name}" is not a valid ${ext.toUpperCase()} file.`);
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c)))
    .replace(/&#x([0-9a-f]+);/gi, (_, c) => String.fromCharCode(parseInt(c, 16)));

/* ── PPTX ─────────────────────────────────────────────────── */

function runsOf(xml: string): string {
  return decode([...xml.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(""));
}

function tableRows(xml: string, cell: RegExp, row: RegExp, text: (x: string) => string): string[] {
  return [...xml.matchAll(row)]
    .map((r) =>
      [...r[1].matchAll(cell)].map((c) => text(c[1]).replace(/\s+/g, " ").trim()).join(" | "),
    )
    .filter((l) => l.replace(/[|\s]/g, "").length > 0);
}

export function parseSlideXml(xml: string): string {
  const out: string[] = [];
  const shapes = [...xml.matchAll(/<p:(sp|graphicFrame|pic)>[\s\S]*?<\/p:\1>/g)];
  let title = "";
  const body: string[] = [];
  for (const s of shapes) {
    const block = s[0];
    if (s[1] === "pic") {
      const alt = block.match(/<p:cNvPr[^>]*\sdescr="([^"]+)"/)?.[1];
      body.push(`[Image${alt ? `: ${decode(alt)}` : " / diagram"}]`);
      continue;
    }
    if (s[1] === "graphicFrame") {
      if (/<a:tbl>/.test(block)) {
        const rows = tableRows(
          block,
          /<a:tc[^>]*>([\s\S]*?)<\/a:tc>/g,
          /<a:tr[^>]*>([\s\S]*?)<\/a:tr>/g,
          runsOf,
        );
        if (rows.length) body.push("[Table]", ...rows);
      } else if (/<c:chart|drawingml\/2006\/chart/.test(block)) {
        body.push("[Chart]");
      } else if (/<dgm:|diagram/.test(block)) {
        body.push("[Diagram]");
      }
      continue;
    }
    const isTitle = /<p:ph[^>]*type="(title|ctrTitle)"/.test(block);
    const paras = [...block.matchAll(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g)];
    for (const p of paras) {
      const t = runsOf(p[1]).trim();
      if (!t) continue;
      if (isTitle) title = title ? `${title} ${t}` : t;
      else {
        const lvl = Number(p[0].match(/lvl="(\d)"/)?.[1] ?? 0);
        body.push(`${"  ".repeat(lvl)}- ${t}`);
      }
    }
  }
  if (title) out.push(title);
  out.push(...body);
  return out.join("\n");
}

export function extractPptx(buffer: Uint8Array): ExtractResult {
  const files = unzipSync(buffer, {
    filter: (e) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(e.name) ||
      /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(e.name) ||
      /^ppt\/notesSlides\/_rels\/notesSlide\d+\.xml\.rels$/.test(e.name),
  });
  const slideNames = Object.keys(files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
  if (slideNames.length === 0)
    throw new ExtractError("corrupt", "No slides were found in this presentation.");

  // Map slide file → speaker notes via the notes slide's relationship file.
  const notesBySlide: Record<string, string> = {};
  for (const n of Object.keys(files).filter((x) => /notesSlides\/notesSlide\d+\.xml$/.test(x))) {
    const rel = files[n.replace("notesSlides/", "notesSlides/_rels/") + ".rels"];
    const target = rel
      ? strFromU8(rel).match(/Target="\.\.\/slides\/(slide\d+\.xml)"/)?.[1]
      : undefined;
    const text = [...strFromU8(files[n]).matchAll(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g)]
      .map((p) => runsOf(p[1]).trim())
      .filter((t) => t && !/^\d+$/.test(t))
      .join(" ");
    if (target && text) notesBySlide[target] = text;
  }

  const total = slideNames.length;
  const parts = slideNames.map((name, i) => {
    const body = parseSlideXml(strFromU8(files[name]));
    const note = notesBySlide[name.split("/").pop()!];
    return `--- [Slide ${i + 1} of ${total}] ---\n${body}${note ? `\nSpeaker notes: ${note}` : ""}`;
  });
  return {
    text: parts.join("\n\n"),
    unitCount: total,
    unitKind: "slide",
    warnings: [],
    ocrPages: 0,
    legacy: false,
  };
}

/* ── DOCX ─────────────────────────────────────────────────── */

export function parseDocxXml(xml: string): string {
  const lines: string[] = [];
  const body = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tbl) => {
    const rows = tableRows(
      tbl,
      /<w:tc>([\s\S]*?)<\/w:tc>/g,
      /<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g,
      (c) => decode([...c.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")),
    );
    return `<w:p><w:r><w:t>[Table]\n${rows.join("\n")}\n</w:t></w:r></w:p>`;
  });
  for (const p of body.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const inner = p[1];
    const text = decode(
      [...inner.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g)]
        .map((m) => (m[1] !== undefined ? m[1] : " "))
        .join(""),
    ).trim();
    const hasDrawing = /<w:drawing>|<w:pict>/.test(inner);
    if (hasDrawing) {
      const alt = inner.match(/<wp:docPr[^>]*\sdescr="([^"]+)"/)?.[1];
      lines.push(`[Image${alt ? `: ${decode(alt)}` : " / diagram"}]`);
    }
    if (!text) continue;
    const style = inner.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? "";
    const heading = style.match(/^Heading\s?(\d)$/i) ?? style.match(/^Title$/i);
    if (heading) {
      const level = heading[1] ? Number(heading[1]) : 1;
      lines.push("", `${"#".repeat(Math.min(level, 3))} ${text}`);
    } else if (/<w:numPr>/.test(inner)) lines.push(`- ${text}`);
    else lines.push(text);
  }
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractDocx(buffer: Uint8Array): ExtractResult {
  const files = unzipSync(buffer, { filter: (e) => e.name === "word/document.xml" });
  const xml = files["word/document.xml"];
  if (!xml) throw new ExtractError("corrupt", "This Word file has no readable document body.");
  const text = parseDocxXml(strFromU8(xml));
  return { text, unitCount: 0, unitKind: "section", warnings: [], ocrPages: 0, legacy: false };
}

/* ── PDF (+ OCR) ──────────────────────────────────────────── */

type PdfItem = { str: string; transform: number[]; width?: number };

/** Rebuild reading-order lines (and table-like rows) from positioned text. */
export function linesFromItems(items: PdfItem[]): string {
  const rows = new Map<number, PdfItem[]>();
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const y = Math.round(it.transform[5] / 3) * 3;
    (rows.get(y) ?? rows.set(y, []).get(y)!).push(it);
  }
  const ys = [...rows.keys()].sort((a, b) => b - a);
  const out: string[] = [];
  let prevY: number | null = null;
  for (const y of ys) {
    const row = rows.get(y)!.sort((a, b) => a.transform[4] - b.transform[4]);
    let line = "";
    let lastEnd: number | null = null;
    for (const it of row) {
      const x = it.transform[4];
      if (lastEnd !== null) line += x - lastEnd > 18 ? " | " : x - lastEnd > 1.5 ? " " : "";
      line += it.str;
      lastEnd = x + (it.width ?? it.str.length * 4);
    }
    if (prevY !== null && prevY - y > 22) out.push("");
    out.push(line.trim());
    prevY = y;
  }
  return out.join("\n");
}

type OcrWorker = Awaited<ReturnType<(typeof import("tesseract.js"))["createWorker"]>>;

const ocrWorkers = new Map<string, Promise<OcrWorker>>();
/** One worker per slot and language, kept for later documents. */
function getOcrWorker(slot: number, lang: string): Promise<OcrWorker> {
  const key = `${slot}:${lang}`;
  let worker = ocrWorkers.get(key);
  if (!worker) {
    worker = import("tesseract.js").then((m) => m.createWorker(lang));
    worker.catch(() => ocrWorkers.delete(key)); // a failed download can be tried again
    ocrWorkers.set(key, worker);
  }
  return worker;
}

/** Scanned pages are recognised side by side, leaving a core for the page itself. */
const ocrParallelism = () =>
  Math.max(1, Math.min(3, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));

const ETHIOPIC = /[\u1200-\u137F]/;

async function recognizePage(pdf: PDFDocumentProxy, n: number, slot: number, lang: string) {
  const page = await pdf.getPage(n);
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext("2d")!, viewport, canvas }).promise;
  const worker = await getOcrWorker(slot, lang);
  const res = await worker.recognize(canvas);
  canvas.width = canvas.height = 0; // give the pixels back before the next page
  return {
    text: String(res?.data?.text ?? "").trim(),
    confidence: Number(res?.data?.confidence ?? 0),
  };
}

async function extractPdf(
  buffer: ArrayBuffer,
  allowOcr: boolean,
  onProgress?: ExtractProgress,
): Promise<ExtractResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data: buffer.slice(0) }).promise;
  } catch (e) {
    const err = e as { name?: string; message?: string } | null;
    if (err?.name === "PasswordException" || /password/i.test(err?.message ?? ""))
      throw new ExtractError(
        "password",
        "This PDF is password-protected. Remove the password and upload it again.",
      );
    throw new ExtractError("corrupt", "This PDF could not be opened — it may be damaged.");
  }
  const total = pdf.numPages;
  const warnings: string[] = [];
  if (total > HARD_PAGE_LIMIT)
    warnings.push(`Only the first ${HARD_PAGE_LIMIT} of ${total} pages were read.`);
  const pages = Math.min(total, HARD_PAGE_LIMIT);

  const texts: string[] = Array.from({ length: pages }, () => "");
  const scanned: number[] = [];
  let readDone = 0;
  let nextPage = 1;
  const pageWorkers = Math.min(6, pages);
  await Promise.all(
    Array.from({ length: pageWorkers }, async () => {
      while (nextPage <= pages) {
        const i = nextPage++;
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const text = linesFromItems(content.items as PdfItem[]);
        texts[i - 1] = text;
        readDone++;
        onProgress?.(`Reading page ${readDone} of ${pages}`, (readDone / pages) * 0.3);
      }
    }),
  );
  if (allowOcr) {
    for (let i = 1; i <= pages; i++) {
      if (texts[i - 1].replace(/\s+/g, "").length < 40) scanned.push(i);
    }
  }

  let ocrPages = 0;
  let ocrSkipped = Math.max(0, scanned.length - OCR_PAGE_LIMIT);
  const queue = scanned.slice(0, OCR_PAGE_LIMIT);
  let done = 0;
  const keep = (n: number, ocr: string) => {
    if (ocr.length > texts[n - 1].length) {
      texts[n - 1] = ocr;
      ocrPages++;
    }
    done++;
    onProgress?.(
      `Recognising scanned pages — ${done} of ${Math.min(scanned.length, OCR_PAGE_LIMIT)} (OCR)`,
      0.3 + 0.7 * (done / Math.min(scanned.length, OCR_PAGE_LIMIT)),
    );
  };

  // Which language to recognise: Amharic when the document already shows Ethiopic, or when the
  // first scanned page reads badly as English and clearly better with Amharic.
  let lang = texts.some((t) => ETHIOPIC.test(t)) ? "amh+eng" : "eng";
  if (queue.length) {
    const first = queue.shift()!;
    onProgress?.(`Recognising text on page ${first} (OCR)`, 0.3);
    try {
      let best = await recognizePage(pdf, first, 0, lang);
      if (lang === "eng" && best.confidence < 50) {
        const amharic = await recognizePage(pdf, first, 0, "amh+eng").catch(() => null);
        if (amharic && amharic.confidence > best.confidence && ETHIOPIC.test(amharic.text)) {
          best = amharic;
          lang = "amh+eng";
        }
      }
      keep(first, best.text);
    } catch {
      ocrSkipped++;
      done++;
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(ocrParallelism(), queue.length) }, async (_, slot) => {
      while (queue.length) {
        const n = queue.shift()!;
        try {
          keep(n, (await recognizePage(pdf, n, slot, lang)).text);
        } catch {
          ocrSkipped++;
          done++;
        }
      }
    }),
  );
  const parts = texts.map((t, i) => `--- [Page ${i + 1} of ${total}] ---\n${t}`);
  if (ocrPages)
    warnings.push(`${ocrPages} scanned page(s) were read with OCR — check formulas and tables.`);
  if (ocrSkipped)
    warnings.push(
      `${ocrSkipped} page(s) had no readable text and could not be recognised (images or diagrams).`,
    );
  return {
    text: parts.join("\n\n"),
    unitCount: total,
    unitKind: "page",
    warnings,
    ocrPages,
    legacy: false,
  };
}

/* ── Text cleaning (shared by browser & server) ──────────── */

const UNIT_MARKER_LINE =
  /^(?:---\s*\[(?:Page|Slide)\s+\d+\s+of\s+\d+\]\s*---|\[(?:Page|Slide|Section)\s+\d+\]|===\s*\[Document:[^\]]+\]\s*===)$/i;
const STANDALONE_PAGE_NUM =
  /^(?:[-–—"'“”‘’•.\s]*\d{1,4}\s*(?:[-–—.)"'“”‘’]|\/\s*\d{1,4})*|(?:page|slide|p\.?|ገጽ)\s*\d{1,4}(?:\s*(?:of|\/|ከ)\s*\d{1,4})?\.?)$/iu;
const STRUCTURAL_LIST = /^(?:[•\-–—*▪◦●+]|\d{1,2}(?:\.\d{1,2})*[.)]|\(?[a-zA-Z]\)[.)]?)\s+/u;
const STRUCTURAL_HEADING =
  /^(?:#{1,6}\s+|(?:chapter|unit|module|part|lecture|section|week|topic|ምዕራፍ|ክፍል)\s+(?:\d+|[ivxlc]+|[፩-፼]+)\b|\d{1,2}(?:\.\d{1,2})+\s+[\p{Lu}\u1200-\u137F])/iu;
const MEDIA_MARKER = /^(?:\[(?:Table|Image|Chart|Diagram)\b|Speaker notes:)/i;
const FORMULA_LINE = /[=≈≤≥∝∑∫√±→←×÷Δσμλθπ]|(?:\b[a-zA-Z]\([a-zA-Z0-9,\s]+\)\s*=)/;
const SENTENCE_END = /[.!?።]["”')\]»]*$/u;
const HANGING_END =
  /(?:^|\s)(?:a|an|the|and|or|nor|but|of|to|in|on|at|for|with|by|from|as|that|which|who|whose|is|are|was|were|be|been|being|such|than|if|when|while|where|because|into|onto|upon|about|between|through|via|per|its|their|his|her|your|our|this|these|those|can|may|will|should|would|could|not|including|showing|called|means|represents)$|[,(\-–—&/:]$/iu;

function normHeaderKey(line: string): string {
  return line
    .trim()
    .replace(/\b(?:page|slide|p\.?|ገጽ)\s*\d+(?:\s*(?:of|\/|ከ)\s*\d+)?/giu, "")
    .replace(/\b\d+\s*\/\s*\d+\b/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[-–—|\s]+|[-–—|\s]+$/g, "")
    .toLowerCase();
}

function isProtectedLine(line: string): boolean {
  const t = line.trim();
  if (!t) return true;
  if (UNIT_MARKER_LINE.test(t) || MEDIA_MARKER.test(t)) return true;
  if (t.startsWith("```") || t.startsWith(">") || t.includes(" | ")) return true;
  if (STRUCTURAL_HEADING.test(t) || STRUCTURAL_LIST.test(t)) return true;
  if (FORMULA_LINE.test(t) && t.split(/\s+/).length <= 16) return true;
  // Short title-like ALL-CAPS or Title Case Latin lines without sentence-ending punctuation
  const words = t.split(/\s+/);
  const letters = t.match(/\p{L}/gu)?.length ?? 0;
  const hasLatin = /[A-Za-z]/.test(t);
  if (
    hasLatin &&
    words.length <= 10 &&
    t.length <= 75 &&
    letters >= 4 &&
    !SENTENCE_END.test(t) &&
    !HANGING_END.test(t) &&
    (t === t.toUpperCase() ||
      (t.replace(/[^A-Z]/g, "").length >= 2 &&
        words.every((w) => w.length <= 3 || /^[\p{Lu}\d]/u.test(w))))
  ) {
    return true;
  }
  return false;
}

function canJoinLines(prev: string, next: string): boolean {
  if (!prev || !next) return false;
  if (isProtectedLine(prev) || isProtectedLine(next)) return false;
  if (SENTENCE_END.test(prev) || prev.endsWith(":")) return false;
  // Indented continuation could be code
  if (/^\s{4,}\S/.test(next)) return false;
  const p = prev.trim();
  const n = next.trim();
  // Hyphenated word wrap ("introduc-" + "tion")
  if (/\p{L}-$/u.test(p) && /^\p{Ll}/u.test(n)) return true;
  // Lowercase / Ethiopic continuation or dangling end on previous line
  if (/^[\p{Ll}(]/u.test(n) || HANGING_END.test(p)) return true;
  // Ethiopic text has no case; join prose lines inside the same paragraph when prev lacks '።' / '.'
  if (/[\u1200-\u137F]/u.test(p) && /[\u1200-\u137F]/u.test(n) && !SENTENCE_END.test(p))
    return true;
  return false;
}

/**
 * Clean extracted PDF/PPTX/DOCX/TXT (English, Amharic, or mixed) text:
 * - Removes standalone page numbers and repeated running headers/footers.
 * - Joins broken wrapped lines and mends end-of-line hyphenation.
 * - Preserves headings, lists, tables, formulas, code blocks, media markers, and unit markers.
 */
export function cleanExtractedText(raw: string): string {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");

  // Detect repeated running headers/footers across pages/slides (ignore structural/marker lines).
  const unitMarkers = lines.filter((l) => UNIT_MARKER_LINE.test(l.trim())).length;
  const repeatedHeaders = new Set<string>();
  if (unitMarkers >= 4) {
    const unitHits = new Map<string, Set<number>>();
    let unitIdx = -1;
    for (const rawLine of lines) {
      const t = rawLine.trim();
      if (UNIT_MARKER_LINE.test(t)) {
        unitIdx++;
        continue;
      }
      if (!t || t.length > 100 || MEDIA_MARKER.test(t) || t.includes(" | ")) continue;
      const key = normHeaderKey(t);
      if (key.length < 4 || /^\d+$/.test(key)) continue;
      const set = unitHits.get(key) ?? new Set<number>();
      set.add(unitIdx);
      unitHits.set(key, set);
    }
    const minUnits = Math.max(3, Math.ceil(unitMarkers * 0.4));
    for (const [key, units] of unitHits.entries()) {
      if (units.size >= minUnits) repeatedHeaders.add(key);
    }
  }

  const out: string[] = [];
  let inCodeFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // Keep fenced code blocks verbatim
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      out.push(rawLine);
      continue;
    }
    if (inCodeFence) {
      out.push(rawLine);
      continue;
    }

    if (!trimmed) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }

    if (UNIT_MARKER_LINE.test(trimmed)) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      out.push(trimmed);
      continue;
    }

    // Remove standalone page numbers and OCR stray numeric punctuation ("“41 .")
    if (STANDALONE_PAGE_NUM.test(trimmed) && (trimmed.match(/\p{L}/gu)?.length ?? 0) <= 5) {
      continue;
    }

    // Remove repeated running headers/footers
    if (repeatedHeaders.size > 0 && repeatedHeaders.has(normHeaderKey(trimmed))) {
      continue;
    }

    // Keep indented code lines untouched
    if (/^(?:\t| {4,})\S/.test(rawLine)) {
      out.push(rawLine);
      continue;
    }

    const prev = out[out.length - 1];
    if (prev && prev !== "" && canJoinLines(prev, rawLine)) {
      const pTrim = prev.trimEnd();
      if (/\p{L}-$/u.test(pTrim) && /^\p{Ll}/u.test(trimmed)) {
        out[out.length - 1] = pTrim.slice(0, -1) + trimmed;
      } else {
        out[out.length - 1] = `${pTrim} ${trimmed}`;
      }
    } else {
      out.push(trimmed);
    }
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* ── Entry point ──────────────────────────────────────────── */

function extractTxt(buffer: Uint8Array): ExtractResult {
  const isUtf16Bom = startsWith(buffer, [0xff, 0xfe]) || startsWith(buffer, [0xfe, 0xff]);
  if (!isUtf16Bom && buffer.includes(0)) {
    throw new ExtractError(
      "corrupt",
      "This text file contains binary data and cannot be read as notes.",
    );
  }
  const raw = decodeTextBytes(buffer).replace(/\r\n?/g, "\n").trim();
  if (!raw) {
    throw new ExtractError("empty", "This text file is empty.");
  }
  const { text, sectionCount } = sectionizeText(raw);
  return {
    text,
    unitCount: sectionCount,
    unitKind: "section",
    warnings: [],
    ocrPages: 0,
    legacy: false,
  };
}

function toExtractResult(
  fileName: string,
  out: {
    text: string;
    unitCount: number;
    unitKind: "page" | "slide" | "section";
    warnings: string[];
    encrypted?: boolean;
    unsupportedReason?: string;
  },
): ExtractResult {
  if (out.encrypted) {
    throw new ExtractError(
      "password",
      `"${fileName}" is DRM-protected or encrypted. Remove the protection and upload it again.`,
    );
  }
  if (out.unsupportedReason) {
    throw new ExtractError("unsupported", out.unsupportedReason);
  }
  if (!out.text.trim()) {
    throw new ExtractError(
      "corrupt",
      `"${fileName}" contained no readable text (it may be empty, image-only, or damaged).`,
    );
  }
  return {
    text: out.text,
    unitCount: out.unitCount,
    unitKind: out.unitKind,
    warnings: out.warnings,
    ocrPages: 0,
    legacy: false,
  };
}

export async function extractForAplus(
  file: File,
  opts: {
    ocr?: boolean;
    onProgress?: ExtractProgress;
    legacyFallback: (f: File) => Promise<string>;
  },
): Promise<ExtractResult> {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  validateUpload(file.name, file.size, head);
  const ext = extOf(file.name);
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const isZip = startsWith(head, [0x50, 0x4b]);

  if (ext === "pdf") return extractPdf(buf, opts.ocr !== false, opts.onProgress);
  if (["txt", "md", "markdown", "rst", "log"].includes(ext)) {
    opts.onProgress?.("Reading text document", 0.5);
    return extractTxt(bytes);
  }
  try {
    if (
      ext === "pptx" ||
      ext === "ppsx" ||
      ext === "potx" ||
      ((ext === "ppt" || ext === "pps" || ext === "pot") && isZip)
    ) {
      return extractPptx(bytes);
    }
    if (ext === "docx" || ext === "docm" || ext === "dotx" || (ext === "doc" && isZip)) {
      return extractDocx(bytes);
    }
    if (ext === "epub") {
      opts.onProgress?.("Reading EPUB chapters", 0.5);
      return toExtractResult(file.name, extractEpub(bytes));
    }
    if (ext === "mobi" || ext === "azw" || ext === "azw3" || ext === "prc") {
      opts.onProgress?.("Reading ebook content", 0.5);
      return toExtractResult(file.name, extractMobi(bytes));
    }
    if (ext === "odt") return toExtractResult(file.name, extractOdt(bytes));
    if (ext === "odp") return toExtractResult(file.name, extractOdp(bytes));
    if (ext === "ods") return toExtractResult(file.name, extractOds(bytes));
    if (ext === "xlsx" || ext === "xlsm") return toExtractResult(file.name, extractXlsx(bytes));
    if (ext === "xps" || ext === "oxps") return toExtractResult(file.name, extractXps(bytes));
    if (ext === "rtf") return toExtractResult(file.name, extractRtf(bytes));
    if (ext === "fb2") return toExtractResult(file.name, extractFb2(bytes));
    if (ext === "tex") return toExtractResult(file.name, extractLatex(bytes));
    if (ext === "mhtml" || ext === "mht") return toExtractResult(file.name, extractMhtml(bytes));
    if (ext === "html" || ext === "htm" || ext === "xhtml" || ext === "xml") {
      const structured = htmlToStructuredText(decodeTextBytes(bytes));
      const { text, sectionCount } = sectionizeText(structured);
      return toExtractResult(file.name, {
        text,
        unitCount: sectionCount,
        unitKind: "section",
        warnings: [],
      });
    }
    if (ext === "csv") return toExtractResult(file.name, extractDelimited(bytes, ","));
    if (ext === "tsv") return toExtractResult(file.name, extractDelimited(bytes, "\t"));
    if (ext === "json") return toExtractResult(file.name, extractJsonText(bytes));
    if (ext === "djvu" || ext === "djv") return toExtractResult(file.name, extractDjvu(bytes));
  } catch (err) {
    if (err instanceof ExtractError) throw err;
    throw new ExtractError("corrupt", `"${file.name}" could not be opened — it may be damaged.`);
  }
  // Legacy binary PowerPoint 97–2003 (.ppt/.pps/.pot): parse OLE2 + MS-PPT records directly for full slide fidelity.
  if (ext === "ppt" || ext === "pps" || ext === "pot") {
    let parsed = null;
    try {
      parsed = extractLegacyPpt(bytes);
    } catch {
      parsed = null;
    }
    if (parsed?.encrypted) {
      throw new ExtractError(
        "password",
        `"${file.name}" is password-protected or encrypted. Remove the password and upload it again.`,
      );
    }
    if (parsed && parsed.text.trim().length > 0) {
      return {
        text: parsed.text,
        unitCount: parsed.slideCount,
        unitKind: "slide",
        warnings: parsed.warnings,
        ocrPages: 0,
        legacy: parsed.approximate,
      };
    }
  }
  // Legacy binary .doc (or unreadable .ppt/.pps/.pot): best-effort fallback, and we say so.
  const text = await opts.legacyFallback(file);
  return {
    text,
    unitCount: 0,
    unitKind: "section",
    warnings: [
      `${ext.toUpperCase()} is an old binary format; text is recovered approximately. For full fidelity, save it as ${ext === "doc" ? "DOCX" : "PPTX"} and upload again.`,
    ],
    ocrPages: 0,
    legacy: true,
  };
}
