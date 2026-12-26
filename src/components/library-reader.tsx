import { lazy, Suspense } from "react";

import { BookDocumentViewer, BookUnavailable } from "@/components/library-document-viewer";
import { PageLoader } from "@/components/page-loader";
import { isBookAvailable } from "@/lib/library-store";
import { getDocumentFormat } from "@/lib/media-store";
import type { LibraryBook } from "@/lib/mock-data";

const BookPdfViewer = lazy(() =>
  import("@/components/book-pdf-viewer")
    .then((m) => ({ default: m.BookPdfViewer }))
    .catch((err) => {
      // Stale hashed chunk after a redeploy: reload once so the browser fetches the new manifest.
      if (typeof window !== "undefined") {
        try {
          const last = Number(sessionStorage.getItem("s2e-chunk-reload") ?? "0");
          if (Date.now() - last >= 15_000) {
            sessionStorage.setItem("s2e-chunk-reload", String(Date.now()));
            window.location.reload();
            return new Promise<never>(() => {});
          }
        } catch {
          /* fall through and let the error boundary display reload UI */
        }
      }
      throw err;
    }),
);

/**
 * Opens a library book in the right reader: the PDF reader for PDFs, the document viewer (text
 * preview, table, image / audio / video player, or a download panel) for every other file type,
 * and a plain "coming soon" page for entries with no file.
 */
export function LibraryReader({ book, onClose }: { book: LibraryBook; onClose: () => void }) {
  if (!isBookAvailable(book)) return <BookUnavailable book={book} onClose={onClose} />;

  const format = getDocumentFormat(book.pdfUrl);
  // Everything except a PDF (and an unrecognised URL, which is treated as one) opens in the
  // document viewer: slides / Word / EPUB text, spreadsheet tables, text, image, audio and video.
  if (format !== "pdf" && format !== "other") {
    return <BookDocumentViewer book={book} onClose={onClose} />;
  }

  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-50 bg-[#f3f4f8] dark:bg-[#0B1120]">
          <PageLoader label="Preparing your reader…" fullScreen />
        </div>
      }
    >
      <BookPdfViewer book={book} onClose={onClose} />
    </Suspense>
  );
}
