import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCw,
} from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { useLang } from "@/hooks/use-lang";
import { cn } from "@/lib/utils";
import { formatBytes } from "./ui";

type PdfModule = typeof import("react-pdf");
type PdfDoc = Parameters<NonNullable<ComponentProps<PdfModule["Document"]>["onLoadSuccess"]>>[0];

const ZOOMS = [0.6, 0.8, 1, 1.25, 1.5, 2, 2.5] as const;
const DEFAULT_ZOOM = 2; // index of 1×
const GAP = 12;

/** Don't pull megabytes on a data-saver or 2G connection until the student asks for it. */
function shouldAutoLoad(): boolean {
  const c = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (!c) return true;
  if (c.saveData) return false;
  return !/(^|-)2g$/.test(c.effectiveType ?? "");
}

/**
 * An in-page viewer for a paper's PDF. It renders with pdf.js (so it works the same on phones,
 * where browsers won't show PDFs in an iframe), draws pages only when they scroll near the screen,
 * and loads nothing at all until it is needed.
 *
 * Full screen is a portal into <body>: the site's page-fade animation leaves a transform on
 * <main>, which would otherwise make a "fixed" overlay position itself against <main>. The PDF is
 * loaded once and handed to the pages, so expanding / collapsing never downloads it again.
 */
export function ExamPdfPreview({
  url,
  title,
  sizeBytes,
  pageCount,
  downloadHref,
  className,
}: {
  url: string;
  title: string;
  sizeBytes?: number | null;
  pageCount?: number | null;
  /** Counted download (attachment). Falls back to the preview URL. */
  downloadHref?: string;
  className?: string;
}) {
  const { t } = useLang();
  // "pending" until we have looked at the connection (so SSR and the first paint agree).
  const [mode, setMode] = useState<"pending" | "manual" | "go">("pending");
  const started = mode === "go";
  const [mod, setMod] = useState<PdfModule | null>(null);
  const [pdf, setPdf] = useState<PdfDoc | null>(null);
  const [ratio, setRatio] = useState(1.414); // A4 until the first page tells us
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [zoomIdx, setZoomIdx] = useState(DEFAULT_ZOOM);
  const [current, setCurrent] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  // The measured width belongs to ONE scroll box; a freshly mounted box (after expanding) reads 0 until measured.
  const [box, setBox] = useState<{ el: HTMLDivElement | null; w: number }>({ el: null, w: 0 });
  const boxWidth = box.el === scroller ? box.w : 0;
  const restoreTo = useRef<number | null>(null);
  const numPages = pdf?.numPages ?? 0;

  // Start on its own when the connection allows it.
  useEffect(() => {
    setMode(shouldAutoLoad() ? "go" : "manual");
  }, []);

  // pdf.js only after the student can actually see the viewer.
  useEffect(() => {
    if (!started || mod) return;
    let cancelled = false;
    void import("react-pdf")
      .then((m) => {
        if (cancelled) return;
        m.pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        setMod(m);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [started, mod]);

  // Page width follows the box it lives in.
  useEffect(() => {
    if (!scroller) return;
    const measure = () => setBox({ el: scroller, w: scroller.clientWidth });
    const ro = new ResizeObserver(measure);
    ro.observe(scroller);
    measure();
    return () => ro.disconnect();
  }, [scroller]);

  // Full-screen: lock the page behind it and let Escape close it.
  useEffect(() => {
    if (!expanded) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [expanded]);

  const zoom = ZOOMS[zoomIdx];
  const fit = Math.max(240, Math.min(boxWidth - GAP * 2, 940));
  const pageWidth = Math.round(fit * zoom);
  const pageHeight = Math.round(pageWidth * ratio);

  // "Current page" = the page crossing the upper third of the viewer.
  useEffect(() => {
    if (!scroller || !numPages) return;
    let raf = 0;
    const calc = () => {
      raf = 0;
      const y = scroller.scrollTop + scroller.clientHeight / 3 - GAP;
      setCurrent(Math.min(numPages, Math.max(1, Math.floor(y / (pageHeight + GAP)) + 1)));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(calc);
    };
    scroller.addEventListener("scroll", on, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [scroller, numPages, pageHeight]);

  const scrollToPage = useCallback(
    (n: number, behavior: ScrollBehavior) => {
      if (!scroller) return;
      const p = Math.min(numPages || n, Math.max(1, n));
      scroller.scrollTo({ top: GAP + (p - 1) * (pageHeight + GAP) - 4, behavior });
    },
    [scroller, numPages, pageHeight],
  );

  // After expanding / collapsing the pages are drawn afresh: put the reader back where they were.
  useEffect(() => {
    // Wait until the box has been measured, or the page height (and so the target) would be a guess.
    if (!scroller || restoreTo.current === null || !numPages || !boxWidth) return;
    const p = restoreTo.current;
    restoreTo.current = null;
    scrollToPage(p, "auto");
    setCurrent(p);
  }, [scroller, numPages, boxWidth, scrollToPage]);

  const toggleExpanded = () => {
    restoreTo.current = current;
    setExpanded((v) => !v);
  };

  const retry = () => {
    setError(false);
    setPdf(null);
    setAttempt((a) => a + 1);
  };

  const fileDocument = useMemo(() => ({ url, withCredentials: true }), [url, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const sizeText = formatBytes(sizeBytes);
  const btn =
    "grid size-8 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-200 disabled:opacity-40 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800";

  if (mode === "pending") {
    return (
      <div
        className={cn(
          "grid h-[420px] place-items-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900",
          className,
        )}
        aria-busy="true"
      >
        <Loader2 className="size-5 animate-spin text-sky-600" aria-label={t("common.loading")} />
      </div>
    );
  }

  // ── Not started yet (data saver / slow connection) ──
  if (!started) {
    return (
      <div
        className={cn(
          "grid place-items-center rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900",
          className,
        )}
      >
        <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
          <FileText className="size-7" />
        </div>
        <p className="font-serif text-lg font-bold">{t("exams.previewReady")}</p>
        <p className="mt-1 max-w-sm text-sm text-slate-500">
          {pageCount ? t("common.pages", { n: pageCount }) : ""}
          {pageCount && sizeText ? " · " : ""}
          {sizeText}
          {sizeText || pageCount ? " — " : ""}
          {t("exams.previewSaveData")}
        </p>
        <Button className="mt-4 gap-2" onClick={() => setMode("go")}>
          <Eye className="size-4" /> {t("exams.loadPreview")}
        </Button>
      </div>
    );
  }

  const Doc = mod?.Document;
  const PageC = mod?.Page;

  const frame = (
    <section
      aria-label={`${t("exams.preview")}: ${title}`}
      {...(expanded ? { role: "dialog", "aria-modal": true } : {})}
      className={cn(
        "flex flex-col overflow-hidden border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950",
        expanded ? "fixed inset-0 z-[1000] rounded-none" : "rounded-2xl",
        !expanded && className,
      )}
    >
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        {expanded && (
          <p className="mr-auto min-w-0 flex-1 truncate pl-1 font-serif text-sm font-bold">
            {title}
          </p>
        )}
        <div className="flex items-center gap-0.5" role="group">
          <button
            type="button"
            className={btn}
            onClick={() => scrollToPage(current - 1, "smooth")}
            disabled={current <= 1}
            aria-label={t("common.previous")}
          >
            <ChevronLeft className="size-4" />
          </button>
          <span
            className="min-w-[5.5rem] text-center text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300"
            aria-live="polite"
          >
            {numPages
              ? t("common.page", { n: current, total: numPages })
              : pageCount
                ? t("common.pages", { n: pageCount })
                : "…"}
          </span>
          <button
            type="button"
            className={btn}
            onClick={() => scrollToPage(current + 1, "smooth")}
            disabled={!numPages || current >= numPages}
            aria-label={t("common.next")}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            className={btn}
            onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
            disabled={zoomIdx === 0}
            aria-label={t("exams.zoomOut")}
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomIdx(DEFAULT_ZOOM)}
            className="min-w-[3rem] rounded-lg px-1 text-center text-xs font-medium tabular-nums text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={t("exams.fitWidth")}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => setZoomIdx((i) => Math.min(ZOOMS.length - 1, i + 1))}
            disabled={zoomIdx === ZOOMS.length - 1}
            aria-label={t("exams.zoomIn")}
          >
            <Plus className="size-4" />
          </button>
        </div>
        <div className="ml-auto flex items-center gap-0.5">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(btn, "hidden sm:grid")}
            aria-label={t("exams.openNewTab")}
            title={t("exams.openNewTab")}
          >
            <ExternalLink className="size-4" />
          </a>
          <a
            href={downloadHref ?? url}
            download
            className={btn}
            aria-label={t("common.download")}
            title={t("common.download")}
          >
            <Download className="size-4" />
          </a>
          <button
            type="button"
            className={btn}
            onClick={toggleExpanded}
            aria-label={expanded ? t("exams.exitFullscreen") : t("exams.fullscreen")}
            title={expanded ? t("exams.exitFullscreen") : t("exams.fullscreen")}
          >
            {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        </div>
      </div>

      {/* pages */}
      <div
        ref={setScroller}
        tabIndex={0}
        className={cn(
          "relative overflow-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
          expanded ? "min-h-0 flex-1" : "h-[68vh] min-h-[420px] max-h-[860px]",
        )}
      >
        {error ? (
          <div
            role="alert"
            className="grid h-full min-h-[300px] place-items-center p-6 text-center"
          >
            <div>
              <p className="font-serif text-lg font-bold">{t("exams.previewFailed")}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                {t("exams.previewFailedHint")}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" className="gap-2" onClick={retry}>
                  <RotateCw className="size-3.5" /> {t("common.retry")}
                </Button>
                <Button asChild size="sm" className="gap-2">
                  <a href={downloadHref ?? url} download>
                    <Download className="size-3.5" /> {t("common.download")}
                  </a>
                </Button>
              </div>
            </div>
          </div>
        ) : !pdf || !PageC ? (
          <PreviewSpinner label={t("common.loading")} />
        ) : (
          <div
            className="flex w-max min-w-full flex-col items-center"
            style={{ gap: GAP, padding: GAP }}
          >
            {Array.from({ length: numPages }, (_, i) => (
              <LazyPage
                key={i + 1}
                Page={PageC}
                pdf={pdf}
                pageNumber={i + 1}
                width={pageWidth}
                height={pageHeight}
                root={scroller}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );

  return (
    <>
      {/* The document is loaded once, here, and handed to the pages. It draws nothing itself. */}
      {Doc && !error && (
        <Doc
          key={attempt}
          file={fileDocument}
          loading={null}
          error={null}
          noData={null}
          className="hidden"
          onLoadSuccess={async (doc) => {
            setPdf(doc);
            try {
              const first = await doc.getPage(1);
              const vp = first.getViewport({ scale: 1 });
              if (vp.width > 0) setRatio(vp.height / vp.width);
            } catch {
              /* keep A4 */
            }
          }}
          onLoadError={() => setError(true)}
          onSourceError={() => setError(true)}
        />
      )}
      {expanded && typeof document !== "undefined" ? (
        <>
          <div
            className={cn(
              "grid h-[68vh] min-h-[420px] place-items-center rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700",
              className,
            )}
          >
            {t("exams.fullscreen")}…
          </div>
          {createPortal(frame, document.body)}
        </>
      ) : (
        frame
      )}
    </>
  );
}

function PreviewSpinner({ label }: { label: string }) {
  return (
    <div
      className="grid h-full min-h-[300px] place-items-center text-sm text-slate-500"
      role="status"
    >
      <span className="inline-flex items-center gap-2">
        <Loader2 className="size-4 animate-spin text-sky-600" /> {label}
      </span>
    </div>
  );
}

/** Draws a page only once it is close to the screen; before and after, a blank sheet of the same size. */
const LazyPage = memo(function LazyPage({
  Page,
  pdf,
  pageNumber,
  width,
  height,
  root,
}: {
  Page: PdfModule["Page"];
  pdf: PdfDoc;
  pageNumber: number;
  width: number;
  height: number;
  root: HTMLElement | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(pageNumber <= 2);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !root || near) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { root, rootMargin: "900px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [root, near]);

  return (
    <div
      ref={ref}
      data-page={pageNumber}
      className="relative shrink-0 overflow-hidden bg-white shadow-sm ring-1 ring-slate-200 dark:ring-slate-700"
      style={{ width, height: drawn ? undefined : height, minHeight: drawn ? undefined : height }}
    >
      {near ? (
        <Page
          pdf={pdf}
          pageNumber={pageNumber}
          width={width}
          renderTextLayer={false}
          renderAnnotationLayer={false}
          devicePixelRatio={Math.min(
            2,
            typeof window === "undefined" ? 1 : window.devicePixelRatio || 1,
          )}
          loading={
            <div
              className="grid place-items-center bg-slate-50/70 text-xs font-medium text-slate-500"
              style={{ width, height }}
            >
              Loading page {pageNumber}…
            </div>
          }
          error={
            <div
              className="grid place-items-center p-4 text-center text-xs text-slate-500"
              style={{ width, height }}
            >
              Page {pageNumber} couldn't be drawn.
            </div>
          }
          onRenderSuccess={() => setDrawn(true)}
        />
      ) : (
        <div aria-hidden="true" className="grid h-full place-items-center text-xs text-slate-300">
          {pageNumber}
        </div>
      )}
    </div>
  );
});
