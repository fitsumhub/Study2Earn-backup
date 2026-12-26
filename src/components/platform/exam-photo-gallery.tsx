import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  GalleryVerticalEnd,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useLang } from "@/hooks/use-lang";
import { photosToPdfFile } from "@/lib/platform/photos-to-pdf";
import { cn } from "@/lib/utils";
import { formatBytes } from "./ui";

type GalleryProps = {
  photos: string[];
  title: string;
  sizeBytes?: number | null;
  downloadHref?: string | null;
  downloadFilename?: string;
  /** Default reading layout: "scroll" reads all photos freely straight down the page. */
  defaultMode?: "scroll" | "slide";
};

function PhotoPageFrame({
  src,
  alt,
  pageNumber,
  total,
  rotation,
  zoom,
  onClickFullscreen,
}: {
  src: string;
  alt: string;
  pageNumber: number;
  total: number;
  rotation: number;
  zoom: number;
  onClickFullscreen?: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  const orientedSrc = src.includes("?") ? src : `${src}?w=1600`;

  return (
    <figure className="w-full space-y-2">
      {total > 1 && (
        <figcaption className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium">
            Page {pageNumber} of {total}
          </span>
          <a
            href={src.includes("?") ? src : `${src}?download=1`}
            download={`page-${pageNumber}.webp`}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 opacity-80 hover:opacity-100 hover:underline dark:text-sky-400"
          >
            <Download className="size-3" /> Save photo
          </a>
        </figcaption>
      )}
      <div className={cn("relative w-full", zoom > 1 && "overflow-x-auto")}>
        {!loaded && !errored && (
          <div className="flex min-h-[220px] items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="size-4 animate-spin text-sky-600" />
            <span>Loading exam photo {pageNumber}…</span>
          </div>
        )}
        {errored ? (
          <div className="py-10 text-center text-sm text-rose-600 dark:text-rose-400">
            Couldn&apos;t load photo page {pageNumber}. Try downloading instead.
          </div>
        ) : (
          <img
            ref={imgRef}
            src={orientedSrc}
            alt={alt}
            loading={pageNumber <= 2 ? "eager" : "lazy"}
            onLoad={() => setLoaded(true)}
            onError={() => setErrored(true)}
            onDoubleClick={onClickFullscreen}
            style={{
              ...(rotation ? { transform: `rotate(${rotation}deg)` } : {}),
              ...(zoom < 1
                ? { width: `${Math.round(zoom * 100)}%`, marginInline: "auto" }
                : zoom > 1
                  ? { width: `${Math.round(zoom * 100)}%`, maxWidth: "none" }
                  : {}),
            }}
            className={cn(
              "block h-auto w-full rounded-lg transition-transform duration-200 select-none",
              !loaded && "pointer-events-none invisible absolute inset-0",
              onClickFullscreen && "cursor-zoom-in",
            )}
          />
        )}
      </div>
    </figure>
  );
}

/**
 * Clean, distraction-free reader for photo-based exam sheets.
 * Photos flow freely straight down the page like editorial images in a blog post, without heavy
 * nested card boxes or double scrollbars.
 */
export function ExamPhotoGallery({
  photos,
  title,
  sizeBytes,
  downloadHref,
  downloadFilename,
  defaultMode = "scroll",
}: GalleryProps) {
  const { t } = useLang();
  const rootRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"scroll" | "slide">(defaultMode);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [bundlingPdf, setBundlingPdf] = useState(false);

  const total = photos.length;
  const photoKey = photos.join("|");

  useEffect(() => {
    setPage(1);
    setRotation(0);
  }, [photoKey]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    if (mode !== "slide" || total <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") setPage((p) => Math.max(1, p - 1));
      if (e.key === "ArrowRight") setPage((p) => Math.min(total, p + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, total]);

  const toggleFs = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) void document.exitFullscreen();
    else void el.requestFullscreen().catch(() => {});
  };

  const downloadCombinedPdf = async () => {
    if (!photos.length || bundlingPdf) return;
    setBundlingPdf(true);
    try {
      const files = await Promise.all(
        photos.map(async (src, i) => {
          const res = await fetch(src, { credentials: "same-origin" });
          if (!res.ok) throw new Error(`Could not fetch photo ${i + 1}`);
          const blob = await res.blob();
          return new File([blob], `page-${i + 1}.webp`, { type: blob.type || "image/webp" });
        }),
      );
      const pdf = await photosToPdfFile(
        files.map((file) => ({ file })),
        { name: downloadFilename ? downloadFilename.replace(/\.pdf$/i, "") : title },
      );
      const url = URL.createObjectURL(pdf);
      const a = document.createElement("a");
      a.href = url;
      a.download = pdf.name;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.success(t("viewer.pdfReady", { n: photos.length }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not package photos as PDF.");
    } finally {
      setBundlingPdf(false);
    }
  };

  if (!total) return null;

  const tool =
    "inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-brand-navy disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200";

  return (
    <div
      ref={rootRef}
      className={cn(
        "space-y-5",
        fullscreen && "h-screen overflow-auto bg-white p-4 sm:p-8 dark:bg-slate-950",
      )}
    >
      {/* Minimal distraction-free reading bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800/70">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Camera className="size-3.5 text-amber-600 dark:text-amber-400" />
            {total === 1 ? t("exams.photoOne") : t("exams.photoPages", { n: total })}
            {sizeBytes ? ` · ${formatBytes(sizeBytes)}` : ""}
          </span>

          {total > 1 && (
            <div className="inline-flex rounded-full bg-slate-100 p-0.5 text-xs dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setMode("scroll")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition",
                  mode === "scroll"
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400",
                )}
              >
                <GalleryVerticalEnd className="size-3.5" />
                {t("viewer.blogScroll")}
              </button>
              <button
                type="button"
                onClick={() => setMode("slide")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition",
                  mode === "slide"
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400",
                )}
              >
                <LayoutGrid className="size-3.5" />
                {t("viewer.slideView")}
              </button>
            </div>
          )}

          {mode === "slide" && total > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className={tool}
                aria-label="Previous photo"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="min-w-[3.5rem] text-center text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {page} / {total}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(total, p + 1))}
                disabled={page >= total}
                className={tool}
                aria-label="Next photo"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className={tool}
            aria-label={t("viewer.rotate")}
            title={t("viewer.rotate")}
          >
            <RotateCw className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, Math.round((z - 0.15) * 100) / 100))}
            disabled={zoom <= 0.7}
            className={tool}
            aria-label="Zoom out"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-lg px-2 py-1 text-xs font-medium tabular-nums text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100))}
            disabled={zoom >= 1.6}
            className={tool}
            aria-label="Zoom in"
          >
            <ZoomIn className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleFs}
            className={tool}
            aria-label={fullscreen ? "Exit full screen" : "Full screen"}
          >
            {fullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
          {total > 1 ? (
            <button
              type="button"
              onClick={downloadCombinedPdf}
              disabled={bundlingPdf}
              className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-600 dark:hover:bg-sky-700"
              title={t("viewer.savePdfBundle")}
            >
              {bundlingPdf ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <FileDown className="size-3.5" />
              )}
              <span className="hidden sm:inline">{t("viewer.savePdfBundle")}</span>
            </button>
          ) : (
            downloadHref && (
              <a
                href={downloadHref}
                download={downloadFilename}
                className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-700"
              >
                <Download className="size-3.5" />
                <span className="hidden sm:inline">{t("common.download")}</span>
              </a>
            )
          )}
        </div>
      </div>

      {/* Free-flowing photo stream */}
      {mode === "scroll" ? (
        <div className="space-y-8">
          {photos.map((src, i) => (
            <PhotoPageFrame
              key={`${src}-${i}`}
              src={src}
              alt={`${title} — photo page ${i + 1}`}
              pageNumber={i + 1}
              total={total}
              rotation={rotation}
              zoom={zoom}
              onClickFullscreen={toggleFs}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <PhotoPageFrame
            src={photos[Math.min(page - 1, total - 1)]}
            alt={`${title} — photo page ${page}`}
            pageNumber={page}
            total={total}
            rotation={rotation}
            zoom={zoom}
            onClickFullscreen={toggleFs}
          />
          {total > 1 && (
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {photos.map((src, i) => (
                <button
                  key={`${src}-thumb-${i}`}
                  type="button"
                  onClick={() => setPage(i + 1)}
                  className={cn(
                    "group relative h-16 w-12 overflow-hidden rounded-lg border-2 bg-white transition",
                    page === i + 1
                      ? "border-brand-navy ring-2 ring-brand-navy/25 dark:border-sky-400"
                      : "border-slate-200 opacity-75 hover:opacity-100 dark:border-slate-700",
                  )}
                  aria-label={`View photo ${i + 1}`}
                >
                  <img src={`${src}?w=160`} alt="" className="size-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-slate-900/75 text-[10px] font-bold text-white">
                    {i + 1}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
