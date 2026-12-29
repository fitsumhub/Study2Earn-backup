/**
 * Client-side file validation and best-effort text extraction. Every
 * supported format is at least attempted in-browser — no upload to a server
 * just to read the file's text. PDF/DOCX/PPTX/PPT get structured parsing; legacy
 * .doc falls back to a noisy binary "strings" scan (see
 * scanPrintableAscii/Utf16 below), which is why detectSubjectFromText applies
 * a confidence threshold before trusting extracted text at all.
 */
import { strFromU8, unzipSync } from "fflate";
import { encodePdfPath } from "@/lib/book-pdfs";
import { APLUS_ACCEPT, APLUS_EXTENSIONS, extractForAplus } from "@/lib/aplus/extract";
import { extractLegacyPpt } from "@/lib/aplus/ole-ppt";

const MEDIA_EXTENSIONS = [
  "png",
  "jpg",
  "jpeg",
  "webp",
  "mp3",
  "wav",
  "m4a",
  "aac",
  "ogg",
  "mp4",
  "mov",
  "webm",
] as const;

export const ACCEPT_TYPES = `${APLUS_ACCEPT},${MEDIA_EXTENSIONS.map((e) => `.${e}`).join(",")}`;

export const FILE_TYPES = [
  { ext: "PDF", color: "bg-red-50 text-red-600 border-red-200", fullAnalysis: true },
  { ext: "PPT", color: "bg-orange-50 text-orange-600 border-orange-200", fullAnalysis: true },
  { ext: "PPTX", color: "bg-orange-50 text-orange-600 border-orange-200", fullAnalysis: true },
  { ext: "DOC", color: "bg-blue-50 text-blue-600 border-blue-200", fullAnalysis: false },
  { ext: "DOCX", color: "bg-blue-50 text-blue-600 border-blue-200", fullAnalysis: true },
  { ext: "TXT", color: "bg-slate-50 text-slate-600 border-slate-200", fullAnalysis: true },
  { ext: "IMG", color: "bg-emerald-50 text-emerald-600 border-emerald-200", fullAnalysis: true },
  { ext: "AUDIO", color: "bg-purple-50 text-purple-600 border-purple-200", fullAnalysis: true },
  { ext: "VIDEO", color: "bg-pink-50 text-pink-600 border-pink-200", fullAnalysis: true },
];

const MAX_AI_FILE_BYTES = 100 * 1024 * 1024;
const ALLOWED_EXTENSIONS: string[] = [...APLUS_EXTENSIONS, ...MEDIA_EXTENSIONS];

export function fileExtension(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

export function validateFile(file: File): string | null {
  const ext = fileExtension(file.name);
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `"${file.name}" isn't a supported file type. Upload any book or document (PDF, EPUB, MOBI/AZW3, DOCX, PPTX, ODT, ODP, RTF, HTML, Markdown, TXT, XLSX/CSV), image (PNG, JPG), audio (MP3, WAV), or video (MP4).`;
  }
  if (file.size === 0) {
    return `"${file.name}" appears to be empty.`;
  }
  if (file.size > MAX_AI_FILE_BYTES) {
    return `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB — over the 100 MB limit.`;
  }
  return null;
}

// pdfjs-dist references browser-only globals (DOMMatrix, etc.), so it must never load
// during SSR — dynamic import keeps it out of the module graph until actually invoked
// from a client-side event handler.
let pdfjsModulePromise: ReturnType<typeof loadPdfjs> | null = null;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfjs;
}

export interface ExtractedFileMetadata {
  text: string;
  pageCount?: number;
  slideCount?: number;
  wordCount: number;
  recommendedFlashcards: number;
  error?: string;
}

/**
 * Calculates optimal flashcard quantity based on document pages or presentation slides.
 * Always guarantees at least 10 cards ("AND ABOVE MINIMUM 10").
 * - Formula: ~1.5 to 2 high-yield active recall flashcards per page/slide.
 * - Minimum: 10 flashcards (strictly enforced even for 1-4 page documents).
 * - Maximum: Scaled up to 50 cards for large documents/decks.
 */
export function calculateFlashcardLimit(params: {
  pageCount?: number;
  slideCount?: number;
  wordCount?: number;
  text?: string;
}): number {
  let { pageCount, slideCount } = params;

  // Detect embedded page or slide markers in text if not explicitly provided
  if (!pageCount && !slideCount && params.text) {
    const pageMatches = params.text.match(/---\s*\[Page\s+(\d+)\s+of\s+(\d+)\]\s*---/gi);
    if (pageMatches && pageMatches.length > 0) {
      const maxP = Math.max(
        ...pageMatches.map((m) => {
          const match = m.match(/---\s*\[Page\s+(\d+)\s+of\s+(\d+)\]\s*---/i);
          return match ? parseInt(match[2], 10) : pageMatches.length;
        }),
      );
      pageCount = maxP > 0 ? maxP : pageMatches.length;
    }

    const slideMatches = params.text.match(/---\s*\[Slide\s+(\d+)\s+of\s+(\d+)\]\s*---/gi);
    if (slideMatches && slideMatches.length > 0) {
      const maxS = Math.max(
        ...slideMatches.map((m) => {
          const match = m.match(/---\s*\[Slide\s+(\d+)\s+of\s+(\d+)\]\s*---/i);
          return match ? parseInt(match[2], 10) : slideMatches.length;
        }),
      );
      slideCount = maxS > 0 ? maxS : slideMatches.length;
    }
  }

  let wordCount = params.wordCount;
  if (wordCount === undefined && params.text) {
    wordCount = params.text.split(/\s+/).filter(Boolean).length;
  }
  wordCount = wordCount || 0;

  let units = 1;
  if (pageCount && pageCount > 0) {
    units = pageCount;
  } else if (slideCount && slideCount > 0) {
    units = slideCount;
  } else if (wordCount > 0) {
    // Standard academic pages ~250 words per page
    units = Math.max(1, Math.ceil(wordCount / 250));
  }

  // Minimum 10 flashcards is strictly enforced ("AND ABOVE MINIMUM 10")
  // Scaled ~1.5 to 2 cards per page/slide up to 50 cards
  const calculated = Math.round(units * 1.5);
  return Math.max(10, Math.min(50, calculated));
}

async function extractPdfBufferText(
  buffer: ArrayBuffer,
  maxPages: number,
): Promise<{ text: string; pageCount: number } | null> {
  try {
    if (!pdfjsModulePromise) pdfjsModulePromise = loadPdfjs();
    const { getDocument } = await pdfjsModulePromise;

    const pdf = await getDocument({ data: buffer }).promise;
    const totalPages = pdf.numPages || 1;
    const pageCount = Math.min(totalPages, maxPages);
    const pageTexts: string[] = [];
    for (let i = 1; i <= pageCount; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
      if (pageText.trim()) {
        pageTexts.push(`--- [Page ${i} of ${totalPages}] ---\n${pageText.trim()}`);
      }
    }
    const combined = pageTexts.join("\n\n").trim();
    if (combined.length > 0) return { text: combined, pageCount: totalPages };
  } catch (err) {
    console.warn("pdfjs extraction failed:", err);
  }
  return null;
}

async function extractPdfTextWithPages(
  file: File,
  maxPages = 250,
): Promise<{ text: string; pageCount: number }> {
  const buffer = await file.arrayBuffer();
  const parsed = await extractPdfBufferText(buffer, maxPages);
  if (parsed) return parsed;

  // Fallback: binary printable string scanner across the PDF buffer, stripped of raw PDF syntax markers
  const rawFallback = await extractLegacyOfficeText(file, 2_500_000);
  const text = rawFallback
    .replace(/<<[\s\S]*?>>/g, " ")
    .replace(/\b(?:obj|endobj|stream|endstream|xref|trailer|startxref)\b/gi, " ")
    .replace(/\/([A-Z][a-zA-Z0-9_]*)/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return { text, pageCount: Math.max(1, Math.ceil(wordCount / 280)) };
}

async function extractPdfText(file: File, maxPages = 250): Promise<string> {
  const res = await extractPdfTextWithPages(file, maxPages);
  return res.text;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

/** DOCX is a zip of OOXML — pull the raw document body and strip markup. */
async function extractDocxText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const entries = unzipSync(new Uint8Array(buffer), {
    filter: (entry) => entry.name === "word/document.xml",
  });
  const xmlBytes = entries["word/document.xml"];
  if (!xmlBytes) return "";
  const xml = strFromU8(xmlBytes);
  const withBreaks = xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, " ");
  return decodeXmlEntities(withBreaks)
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

/** PPTX is a zip of one XML file per slide — pull visible text runs from slides and speaker notes. */
async function extractPptxTextWithSlides(
  file: File,
  maxSlides = 60,
): Promise<{ text: string; slideCount: number }> {
  const buffer = await file.arrayBuffer();
  const entries = unzipSync(new Uint8Array(buffer), {
    filter: (entry) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(entry.name) ||
      /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(entry.name),
  });
  const slideNames = Object.keys(entries)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return na - nb;
    });

  const totalSlides = slideNames.length || 1;

  const slideTexts = slideNames.slice(0, maxSlides).map((name, idx) => {
    const xml = strFromU8(entries[name]);
    const runs = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXmlEntities(m[1]));
    const content = runs.join(" ").trim();
    return `--- [Slide ${idx + 1} of ${totalSlides}] ---\n${content}`;
  });

  const notesNames = Object.keys(entries).filter((n) =>
    /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n),
  );
  const noteTexts = notesNames.slice(0, maxSlides).map((name) => {
    const xml = strFromU8(entries[name]);
    const runs = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXmlEntities(m[1]));
    return runs.join(" ");
  });

  const combined = [...slideTexts, ...noteTexts].join("\n\n").trim();
  const text = combined || (await extractLegacyOfficeText(file, 400_000));
  return { text, slideCount: totalSlides };
}

async function extractPptxText(file: File, maxSlides = 50): Promise<string> {
  const res = await extractPptxTextWithSlides(file, maxSlides);
  return res.text;
}

/**
 * Legacy .doc/.ppt are proprietary OLE binary formats — no practical in-browser parser.
 * Fall back to a "strings"-style scan for runs of printable text (ASCII or UTF-16LE,
 * whichever yields more), since these formats store their text streams that way. It's
 * noisy, so detectSubjectFromText's confidence threshold decides whether to trust it.
 */
function scanPrintableAscii(bytes: Uint8Array, minRun: number): string {
  const runs: string[] = [];
  let current = "";
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i];
    if (byte >= 0x20 && byte <= 0x7e) {
      current += String.fromCharCode(byte);
    } else {
      if (current.length >= minRun) runs.push(current);
      current = "";
    }
  }
  if (current.length >= minRun) runs.push(current);
  return runs.join(" ");
}

function scanPrintableUtf16(bytes: Uint8Array, minRun: number): string {
  const runs: string[] = [];
  let current = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const lo = bytes[i];
    const hi = bytes[i + 1];
    if (hi === 0 && lo >= 0x20 && lo <= 0x7e) {
      current += String.fromCharCode(lo);
    } else {
      if (current.length >= minRun) runs.push(current);
      current = "";
    }
  }
  if (current.length >= minRun) runs.push(current);
  return runs.join(" ");
}

async function extractLegacyOfficeText(file: File, maxBytesToScan = 400_000): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer).subarray(0, maxBytesToScan);
  const ascii = scanPrintableAscii(bytes, 4);
  const utf16 = scanPrintableUtf16(bytes, 4);
  return utf16.length > ascii.length ? utf16 : ascii;
}

/** Best-effort text and metadata extraction — never invents fake text when extraction yields nothing. */
export async function extractFileWithMetadata(file: File): Promise<ExtractedFileMetadata> {
  const ext = fileExtension(file.name);
  const validationErr = validateFile(file);
  if (validationErr) {
    return {
      text: "",
      wordCount: 0,
      recommendedFlashcards: 10,
      error: validationErr,
    };
  }
  try {
    if (ext === "txt" || ext === "md") {
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      if (head.includes(0)) {
        return {
          text: "",
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `"${file.name}" appears to contain binary data rather than plain text.`,
        };
      }
      const text = (await file.text()).replace(/^\uFEFF/, "").trim();
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      if (wordCount === 0) {
        return {
          text: "",
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `"${file.name}" is empty and contains no readable text.`,
        };
      }
      return {
        text,
        wordCount,
        recommendedFlashcards: calculateFlashcardLimit({ wordCount }),
      };
    }
    if (ext === "pdf") {
      const res = await extractPdfTextWithPages(file);
      const wordCount = res.text.split(/\s+/).filter(Boolean).length;
      if (wordCount === 0) {
        return {
          text: "",
          pageCount: res.pageCount,
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `No selectable text could be read from "${file.name}". Use the main Upload Document flow for OCR on scanned PDFs or ensure the file is not password-protected.`,
        };
      }
      return {
        text: res.text,
        pageCount: res.pageCount,
        wordCount,
        recommendedFlashcards: calculateFlashcardLimit({ pageCount: res.pageCount, wordCount }),
      };
    }
    if (ext === "pptx") {
      const res = await extractPptxTextWithSlides(file);
      const wordCount = res.text.split(/\s+/).filter(Boolean).length;
      if (wordCount === 0) {
        return {
          text: "",
          slideCount: res.slideCount,
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `"${file.name}" contained no readable slide text or speaker notes.`,
        };
      }
      return {
        text: res.text,
        slideCount: res.slideCount,
        wordCount,
        recommendedFlashcards: calculateFlashcardLimit({ slideCount: res.slideCount, wordCount }),
      };
    }
    if (ext === "docx") {
      const text = await extractDocxText(file);
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      if (wordCount === 0) {
        return {
          text: "",
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `"${file.name}" has no readable text paragraphs (it may be empty or corrupted).`,
        };
      }
      return {
        text,
        wordCount,
        recommendedFlashcards: calculateFlashcardLimit({ wordCount }),
      };
    }
    if (ext === "ppt") {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
      if (isZip) {
        const res = await extractPptxTextWithSlides(file);
        const wordCount = res.text.split(/\s+/).filter(Boolean).length;
        if (wordCount === 0) {
          return {
            text: "",
            slideCount: res.slideCount,
            wordCount: 0,
            recommendedFlashcards: 10,
            error: `"${file.name}" contained no readable slide text or speaker notes.`,
          };
        }
        return {
          text: res.text,
          slideCount: res.slideCount,
          wordCount,
          recommendedFlashcards: calculateFlashcardLimit({ slideCount: res.slideCount, wordCount }),
        };
      }
      let parsed = null;
      try {
        parsed = extractLegacyPpt(bytes);
      } catch {
        parsed = null;
      }
      if (parsed?.encrypted) {
        return {
          text: "",
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `"${file.name}" is password-protected or encrypted. Remove the password and try again.`,
        };
      }
      if (parsed && parsed.text.trim().length > 0) {
        const wordCount = parsed.text.split(/\s+/).filter(Boolean).length;
        return {
          text: parsed.text,
          slideCount: parsed.slideCount,
          wordCount,
          recommendedFlashcards: calculateFlashcardLimit({
            slideCount: parsed.slideCount,
            wordCount,
          }),
        };
      }
      const text = await extractLegacyOfficeText(file);
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      if (wordCount < 5) {
        return {
          text: "",
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `Could not recover readable text from "${file.name}". Save it as .pptx or .pdf and upload again.`,
        };
      }
      return {
        text,
        wordCount,
        recommendedFlashcards: calculateFlashcardLimit({ wordCount }),
      };
    }
    if (ext === "doc") {
      const text = await extractLegacyOfficeText(file);
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      if (wordCount < 5) {
        return {
          text: "",
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `Could not recover readable text from "${file.name}". Save it as .docx or .pdf and upload again.`,
        };
      }
      return {
        text,
        wordCount,
        recommendedFlashcards: calculateFlashcardLimit({ wordCount }),
      };
    }
    if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      try {
        const res = await worker.recognize(file);
        const text = String(res?.data?.text ?? "").trim();
        const wordCount = text.split(/\s+/).filter(Boolean).length;
        if (wordCount < 5) {
          return {
            text: "",
            pageCount: 1,
            wordCount: 0,
            recommendedFlashcards: 10,
            error: `OCR could not read enough text from "${file.name}". Upload a sharper photo or a text document.`,
          };
        }
        return {
          text,
          pageCount: 1,
          wordCount,
          recommendedFlashcards: calculateFlashcardLimit({ wordCount }),
        };
      } finally {
        await worker.terminate().catch(() => {});
      }
    }
    if (["mp3", "wav", "m4a", "aac", "ogg", "mp4", "mov", "webm"].includes(ext)) {
      return {
        text: "",
        wordCount: 0,
        recommendedFlashcards: 10,
        error: `Direct transcription for audio/video ("${file.name}") is unavailable here — paste or upload the lecture transcript (.txt/.docx/.pdf) instead.`,
      };
    }
    if ((APLUS_EXTENSIONS as readonly string[]).includes(ext)) {
      const res = await extractForAplus(file, {
        ocr: false,
        legacyFallback: (f) => extractLegacyOfficeText(f),
      });
      const wordCount = res.text.split(/\s+/).filter(Boolean).length;
      if (wordCount === 0) {
        return {
          text: "",
          wordCount: 0,
          recommendedFlashcards: 10,
          error: `"${file.name}" had no readable text.`,
        };
      }
      return {
        text: res.text,
        pageCount: res.unitKind === "page" ? res.unitCount : undefined,
        slideCount: res.unitKind === "slide" ? res.unitCount : undefined,
        wordCount,
        recommendedFlashcards: calculateFlashcardLimit({
          pageCount: res.unitKind === "page" ? res.unitCount : undefined,
          slideCount: res.unitKind === "slide" ? res.unitCount : undefined,
          wordCount,
        }),
      };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const passwordLike = /password|encrypt/i.test(msg);
    return {
      text: "",
      wordCount: 0,
      recommendedFlashcards: 10,
      error: passwordLike
        ? `"${file.name}" is password-protected or encrypted. Remove the password and try again.`
        : `"${file.name}" could not be read (${msg || "corrupted or unsupported file"}).`,
    };
  }
  return {
    text: "",
    wordCount: 0,
    recommendedFlashcards: 10,
    error: `"${file.name}" did not yield usable study text.`,
  };
}

/** Best-effort text extraction — every format is at least attempted client-side. */
export async function extractFileText(file: File): Promise<string> {
  const meta = await extractFileWithMetadata(file);
  return meta.text;
}

export const extractTextFromFile = extractFileText;

/** Trims extracted text down to a short, presentable excerpt for the "what we read" panel. */
export function cleanExcerpt(text: string, maxLength = 480): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, maxLength).trimEnd()}…`;
}

export interface PdfUrlExtractionResult {
  text: string;
  pageCount: number;
  wordCount: number;
  sizeBytes?: number;
}

/**
 * Fetches a hosted PDF URL (such as a bundled `/pdfs/...` asset) and extracts
 * up to `maxPages` of text for AI Study generation and curriculum chat grounding.
 */
export async function extractPdfFromUrl(
  pdfUrl: string,
  options?: { maxPages?: number },
): Promise<PdfUrlExtractionResult> {
  const maxPages = options?.maxPages ?? 25;
  try {
    const resolved = encodePdfPath(pdfUrl);
    const res = await fetch(resolved);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching PDF`);
    }
    const buffer = await res.arrayBuffer();
    const parsed = await extractPdfBufferText(buffer, maxPages);
    if (!parsed) {
      return { text: "", pageCount: 0, wordCount: 0, sizeBytes: buffer.byteLength };
    }
    const wordCount = parsed.text.split(/\s+/).filter(Boolean).length;
    return {
      text: parsed.text,
      pageCount: parsed.pageCount,
      wordCount,
      sizeBytes: buffer.byteLength,
    };
  } catch (err) {
    console.warn("extractPdfFromUrl failed:", err);
    return { text: "", pageCount: 0, wordCount: 0 };
  }
}
