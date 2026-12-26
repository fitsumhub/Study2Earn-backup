import { resolveMediaUrl } from "@/lib/media-store";
import { ALL_PUBLIC_PDF_FILENAMES, getPdfAssetByBookId, getPdfAssetByUrl } from "@/lib/pdf-catalog";
import type { LibraryBook } from "@/lib/mock-data";

/** Local sample textbook PDF fallback served from /public/pdfs */
export const DEFAULT_BOOK_PDF = "/pdfs/sample-textbook.pdf";

const KNOWN_PDF_FILENAMES = new Set(ALL_PUBLIC_PDF_FILENAMES);

/**
 * Safely percent-encodes a local `/pdfs/<filename>` path without double-encoding
 * already-encoded URLs, while accurately preserving literal `%` characters in
 * exact filenames on disk (such as `%28Final%29`).
 */
export function encodePdfPath(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/pdfs/")) return trimmed;

  const filename = trimmed.slice("/pdfs/".length);
  if (KNOWN_PDF_FILENAMES.has(filename)) {
    return `/pdfs/${encodeURIComponent(filename)}`;
  }

  // If caller already percent-encoded the URL, leave it intact; otherwise encode.
  if (/%[0-9A-Fa-f]{2}/.test(filename)) return trimmed;
  return `/pdfs/${filename.split("/").map(encodeURIComponent).join("/")}`;
}

export function getBookPdfUrl(book: Pick<LibraryBook, "id" | "pdfUrl">): string {
  const raw = book.pdfUrl?.trim();
  if (!raw) return DEFAULT_BOOK_PDF;
  // Admin-uploaded PDFs are stored in the local media store behind a
  // `local:<id>` pointer; resolve it to the stored data URL.
  const resolved = resolveMediaUrl(raw);
  if (!resolved) return DEFAULT_BOOK_PDF;
  return encodePdfPath(resolved);
}

/** True when a book points to a real dedicated PDF (not the generic sample fallback). */
export function hasDedicatedPdf(book: Pick<LibraryBook, "id" | "pdfUrl">): boolean {
  const raw = book.pdfUrl?.trim();
  if (!raw || raw === DEFAULT_BOOK_PDF) return false;
  // A bundled file that is left off the site is no file at all. An admin's own upload of the same
  // book (another address) still counts.
  if (getPdfAssetByUrl(raw)?.withheld) return false;
  return Boolean(
    getPdfAssetByUrl(raw) ||
    getPdfAssetByBookId(book.id) ||
    raw.startsWith("local:") ||
    raw.startsWith("/api/shared/") ||
    raw.startsWith("/pdfs/") ||
    raw.startsWith("/library-samples/") ||
    raw.startsWith("http"),
  );
}

export function openBookPdfInBrowser(book: Pick<LibraryBook, "id" | "name" | "pdfUrl">) {
  if (typeof window === "undefined") return;
  const url = getBookPdfUrl(book);
  if (url.startsWith("data:")) {
    // Browsers block top-level navigation to data: URLs — open via a blob URL.
    void fetch(url)
      .then((res) => res.blob())
      .then((blob) => {
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, "_blank", "noopener,noreferrer");
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
