import {
  ArrowLeft,
  BookX,
  Download,
  FileSpreadsheet,
  FileText,
  Film,
  ImageIcon,
  Loader2,
  Music,
  Presentation,
} from "lucide-react";
import { useEffect, useState } from "react";

import { extractDocx, extractPptx } from "@/lib/aplus/extract";
import { mimeOfExt, sniffExtension, type LibraryFormat } from "@/lib/library-upload";
import { detectDelimiter, parseDelimited, parseXlsx, type SheetTable } from "@/lib/library-sheet";
import {
  downloadMediaFile,
  getDocumentFormat,
  mediaReady,
  resolveMediaUrl,
} from "@/lib/media-store";
import type { LibraryBook } from "@/lib/mock-data";

/**
 * Reader for library files that are not PDFs — PowerPoint, Word, EPUB, spreadsheets, plain text,
 * images, audio and video — and the notice shown for catalog entries that have no file yet. The PDF
 * reader only understands PDFs: opening a .pptx there used to leave a blank page that kept "earning
 * XP". Everything shown here is rendered as text, a table, or an <img>/<audio>/<video> element:
 * uploaded content is never injected as HTML.
 */

type Section = { title: string; text: string };

type LoadState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "preview"; ext: string; sections: Section[]; truncated: boolean; banner: string }
  | { status: "table"; ext: string; sheets: SheetTable[]; sheetCount: number }
  | { status: "media"; ext: string; kind: "image" | "audio" | "video"; src: string }
  | { status: "download-only"; ext: string; reason: string };

const MAX_SECTIONS = 300;
const MAX_DOC_CHARS = 200_000;
const NOT_COUNTED = "Time spent here does not count toward the reading reward.";

function slidesOf(text: string): Section[] {
  const parts = text.split(/--- \[Slide (\d+) of \d+\] ---\n?/);
  const out: Section[] = [];
  // split() with a capture group yields: [before, n1, body1, n2, body2, ...]
  for (let i = 1; i < parts.length; i += 2) {
    const body = (parts[i + 1] ?? "").trim();
    const [first, ...rest] = body.split("\n");
    out.push({
      title: `Slide ${parts[i]}${first ? ` — ${first}` : ""}`,
      text: rest.join("\n").trim(),
    });
  }
  return out;
}

const downloadOnly = (ext: string, reason: string): LoadState => ({
  status: "download-only",
  ext,
  reason,
});

/** Read the stored file and decide how to show it. `makeUrl` registers blob URLs for cleanup. */
async function openDocument(
  source: string,
  format: LibraryFormat,
  makeUrl: (blob: Blob) => string,
): Promise<LoadState> {
  const res = await fetch(source);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  // Text formats have no signature, so the MIME type (or the URL's extension) breaks the tie.
  const hint =
    blob.type && blob.type !== "application/octet-stream"
      ? blob.type
      : source.startsWith("data:")
        ? ""
        : source;
  const ext = sniffExtension(format, head, hint);

  if (format === "image" || format === "audio" || format === "video") {
    const mime = mimeOfExt(ext);
    if (!mime)
      return downloadOnly(
        ext,
        "This format can’t be shown in the browser. Download it to open it in a suitable app.",
      );
    // Re-type the blob from its real bytes so the player does not depend on a stored MIME type.
    return { status: "media", ext, kind: format, src: makeUrl(new Blob([blob], { type: mime })) };
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  try {
    if (format === "sheet") {
      if (ext === "xlsx") {
        const { sheets, sheetCount } = parseXlsx(bytes);
        return { status: "table", ext, sheets, sheetCount };
      }
      if (ext === "xls") {
        return downloadOnly(
          ext,
          "Older .xls workbooks can’t be previewed in the browser. Download it to open it in Excel.",
        );
      }
      const text = new TextDecoder("utf-8").decode(bytes);
      const table = parseDelimited(text, ext === "tsv" ? "\t" : detectDelimiter(text));
      if (table.totalRows === 0) throw new Error("no rows");
      return { status: "table", ext, sheets: [table], sheetCount: 1 };
    }
    if (format === "text") {
      const text = new TextDecoder("utf-8").decode(bytes);
      if (!text.trim()) throw new Error("no text");
      return {
        status: "preview",
        ext,
        sections: [{ title: "", text: text.slice(0, MAX_DOC_CHARS) }],
        truncated: text.length > MAX_DOC_CHARS,
        banner: `Plain-text view of the .${ext} file${ext === "md" ? " (Markdown shown as written)" : ""}. ${NOT_COUNTED}`,
      };
    }
    if (ext === "pptx") {
      const slides = slidesOf(extractPptx(bytes).text);
      if (slides.length === 0) throw new Error("no slides");
      return {
        status: "preview",
        ext,
        sections: slides.slice(0, MAX_SECTIONS),
        truncated: slides.length > MAX_SECTIONS,
        banner: `Text preview of the .pptx file — images and layout are not shown. ${NOT_COUNTED} Download the file for the full document.`,
      };
    }
    if (ext === "docx") {
      // The extractor marks headings with markdown "#"; this preview shows plain text.
      const text = extractDocx(bytes).text.replace(/^#{1,6}[ \t]+/gm, "");
      if (!text.trim()) throw new Error("no text");
      return {
        status: "preview",
        ext,
        sections: [{ title: "Document text", text: text.slice(0, MAX_DOC_CHARS) }],
        truncated: text.length > MAX_DOC_CHARS,
        banner: `Text preview of the .docx file — images and layout are not shown. ${NOT_COUNTED} Download the file for the full document.`,
      };
    }
  } catch {
    return downloadOnly(ext, "This file could not be previewed, but you can still download it.");
  }
  return downloadOnly(
    ext,
    ext === "ppt" || ext === "doc"
      ? `Older .${ext} files can’t be previewed in the browser. Download it to open it in ${ext === "ppt" ? "PowerPoint" : "Word"}.`
      : "This format can’t be previewed in the browser. Download it to open it in a suitable app.",
  );
}

function Shell({
  book,
  onClose,
  children,
  right,
}: {
  book: LibraryBook;
  onClose: () => void;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#f3f4f8] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
          aria-label="Back to Library"
        >
          <ArrowLeft className="size-4" /> Library
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-brand-navy">{book.name}</p>
          <p className="truncate text-xs text-slate-500">{book.category}</p>
        </div>
        {right}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

/** A catalog entry that has no file attached yet. */
export function BookUnavailable({ book, onClose }: { book: LibraryBook; onClose: () => void }) {
  return (
    <Shell book={book} onClose={onClose}>
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
        <BookX className="size-12 text-slate-300" />
        <h2 className="mt-4 font-serif text-xl font-bold text-brand-navy">Coming soon</h2>
        <p className="mt-2 text-sm text-slate-600">
          “{book.name}” doesn’t have a readable file yet, so there is nothing to open or download.
          It will become available once the Library team uploads it.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy/90"
        >
          Back to the Library
        </button>
      </div>
    </Shell>
  );
}

function SheetView({
  sheets,
  sheetCount,
  ext,
}: {
  sheets: SheetTable[];
  sheetCount: number;
  ext: string;
}) {
  const [active, setActive] = useState(0);
  const sheet = sheets[Math.min(active, sheets.length - 1)];
  const header = sheet.rows[0] ?? [];
  const body = sheet.rows.slice(1);
  const hiddenSheets = sheetCount - sheets.length;

  return (
    <div className="mx-auto max-w-6xl space-y-3 px-4 py-6">
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        Table preview of the .{ext} file
        {ext === "xlsx"
          ? " — values are the results saved in the file; formulas are not recalculated"
          : ""}
        . {NOT_COUNTED}
      </p>

      {sheets.length > 1 && (
        <div role="tablist" aria-label="Sheets" className="flex flex-wrap gap-1.5">
          {sheets.map((s, i) => (
            <button
              key={`${s.name}-${i}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={
                i === active
                  ? "rounded-lg bg-brand-navy px-3 py-1.5 text-xs font-semibold text-white"
                  : "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              }
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {sheet.rows.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          This sheet is empty.
        </p>
      ) : (
        <div className="max-h-[calc(100vh-14rem)] overflow-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full border-collapse text-left text-xs sm:text-sm">
            <caption className="sr-only">{sheet.name}</caption>
            <thead className="sticky top-0 z-10 bg-slate-100">
              <tr>
                <th
                  scope="col"
                  className="w-10 border-b border-r border-slate-200 px-2 py-2 text-right font-mono text-[10px] font-medium text-slate-400"
                >
                  1
                </th>
                {header.map((h, c) => (
                  <th
                    key={c}
                    scope="col"
                    className="whitespace-nowrap border-b border-slate-200 px-3 py-2 font-semibold text-brand-navy"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, r) => (
                <tr key={r} className="odd:bg-white even:bg-slate-50/60">
                  <th
                    scope="row"
                    className="border-r border-slate-200 px-2 py-1.5 text-right font-mono text-[10px] font-medium text-slate-400"
                  >
                    {r + 2}
                  </th>
                  {row.map((cell, c) => (
                    <td
                      key={c}
                      className="max-w-xs break-words px-3 py-1.5 align-top text-slate-700"
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-slate-500">
        {sheet.totalRows.toLocaleString("en-US")} row{sheet.totalRows === 1 ? "" : "s"} ×{" "}
        {sheet.totalCols.toLocaleString("en-US")} column{sheet.totalCols === 1 ? "" : "s"}
        {sheet.truncated
          ? ` — showing the first ${sheet.rows.length} rows and up to 26 columns; download the file to see everything`
          : ""}
        {hiddenSheets > 0
          ? `. ${hiddenSheets} more sheet${hiddenSheets === 1 ? "" : "s"} not shown`
          : ""}
        .
      </p>
    </div>
  );
}

export function BookDocumentViewer({ book, onClose }: { book: LibraryBook; onClose: () => void }) {
  const format = getDocumentFormat(book.pdfUrl);
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    const makeUrl = (b: Blob) => {
      const u = URL.createObjectURL(b);
      urls.push(u);
      return u;
    };
    setState({ status: "loading" });
    void (async () => {
      await mediaReady;
      const url = resolveMediaUrl(book.pdfUrl);
      if (!url) return !cancelled && setState({ status: "missing" });
      try {
        const next = await openDocument(
          url,
          format === "other" || format === "pdf" ? "doc" : format,
          makeUrl,
        );
        if (cancelled) return;
        setState(next);
      } catch {
        if (!cancelled) setState({ status: "missing" });
      }
    })();
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [book.pdfUrl, format]);

  const ext = state.status === "loading" || state.status === "missing" ? null : state.ext;
  const Icon =
    format === "ppt"
      ? Presentation
      : format === "sheet"
        ? FileSpreadsheet
        : format === "image"
          ? ImageIcon
          : format === "audio"
            ? Music
            : format === "video"
              ? Film
              : FileText;
  const filename = `${
    book.short
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "document"
  }.${ext ?? "bin"}`;
  const cannotPlay = () =>
    setState({
      status: "download-only",
      ext: ext ?? "bin",
      reason: "Your browser can’t play this file. Download it to open it in a suitable app.",
    });

  const downloadBtn = ext ? (
    <button
      type="button"
      onClick={() => downloadMediaFile(book.pdfUrl ?? "", filename)}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy hover:bg-slate-50"
    >
      <Download className="size-3.5" /> Download .{ext}
    </button>
  ) : null;

  return (
    <Shell book={book} onClose={onClose} right={downloadBtn}>
      {state.status === "loading" && (
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" /> Opening file…
        </div>
      )}
      {state.status === "missing" && (
        <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
          <BookX className="size-12 text-slate-300" />
          <h2 className="mt-4 font-serif text-xl font-bold text-brand-navy">File not available</h2>
          <p className="mt-2 text-sm text-slate-600">
            The file for “{book.name}” can’t be found in this browser. It may have been removed, or
            uploaded on another device.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy/90"
          >
            Back to the Library
          </button>
        </div>
      )}
      {state.status === "download-only" && (
        <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
          <Icon className="size-12 text-slate-300" />
          <h2 className="mt-4 font-serif text-xl font-bold text-brand-navy">
            Preview not available
          </h2>
          <p className="mt-2 text-sm text-slate-600">{state.reason}</p>
          <button
            type="button"
            onClick={() => downloadMediaFile(book.pdfUrl ?? "", filename)}
            className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy/90"
          >
            <Download className="size-4" /> Download .{state.ext}
          </button>
        </div>
      )}
      {state.status === "table" && (
        <SheetView
          key={book.pdfUrl}
          sheets={state.sheets}
          sheetCount={state.sheetCount}
          ext={state.ext}
        />
      )}
      {state.status === "media" && state.kind === "image" && (
        <div className="flex items-center justify-center p-4">
          <img
            src={state.src}
            alt={book.name}
            onError={cannotPlay}
            className="max-h-[calc(100vh-7rem)] max-w-full rounded-lg bg-white object-contain shadow"
          />
        </div>
      )}
      {state.status === "media" && state.kind === "audio" && (
        <div className="mx-auto max-w-xl px-4 py-10">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Music className="size-8" />
            </span>
            <h2 className="mt-4 font-serif text-lg font-bold text-brand-navy">{book.name}</h2>
            <p className="mt-1 text-xs text-slate-500">{book.description}</p>
            <audio
              controls
              preload="metadata"
              src={state.src}
              onError={cannotPlay}
              className="mt-5 w-full"
            />
          </div>
        </div>
      )}
      {state.status === "media" && state.kind === "video" && (
        <div className="mx-auto max-w-4xl px-4 py-6">
          <video
            controls
            playsInline
            preload="metadata"
            src={state.src}
            onError={cannotPlay}
            className="max-h-[calc(100vh-9rem)] w-full rounded-xl bg-black shadow"
          />
          <p className="mt-3 text-xs text-slate-500">{book.description}</p>
        </div>
      )}
      {state.status === "preview" && (
        <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {state.banner}
          </p>
          {state.sections.map((s, i) => (
            <article key={i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              {s.title && (
                <h3 className="font-serif text-base font-bold text-brand-navy">{s.title}</h3>
              )}
              {s.text && (
                <pre
                  className={`${s.title ? "mt-3 " : ""}whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-700`}
                >
                  {s.text}
                </pre>
              )}
            </article>
          ))}
          {state.truncated && (
            <p className="text-center text-xs text-slate-500">
              Preview shortened — download the file to read all of it.
            </p>
          )}
        </div>
      )}
    </Shell>
  );
}
