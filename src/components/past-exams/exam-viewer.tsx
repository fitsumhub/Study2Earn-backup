import { ChevronLeft, ChevronRight, Download, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { downloadMediaFile, resolveMediaUrl } from "@/lib/media-store";
import type { PastExam } from "@/lib/past-exam-store";
import { cn } from "@/lib/utils";

/** Full-screen page-by-page viewer for an exam paper made of photos. */
export function ExamViewer({
  exam,
  open,
  onOpenChange,
}: {
  exam: PastExam | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const total = exam?.pages.length ?? 0;

  useEffect(() => {
    setIndex(0);
    setZoom(false);
  }, [exam?.id, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setIndex((i) => Math.min(total - 1, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, total]);

  if (!exam) return null;
  const src = resolveMediaUrl(exam.pages[index]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92vh] max-w-5xl flex-col gap-3 p-4 sm:p-5">
        <div className="pr-8">
          <DialogTitle className="font-serif text-lg">{exam.title}</DialogTitle>
          <DialogDescription>
            {exam.university} · {exam.examType} {exam.year} · Page {index + 1} of {total}
          </DialogDescription>
        </div>

        <div className="relative min-h-0 flex-1 overflow-auto rounded-lg bg-slate-100 dark:bg-slate-900">
          {src ? (
            <img
              src={src}
              alt={`${exam.title} — page ${index + 1}`}
              onClick={() => setZoom((z) => !z)}
              className={cn(
                "mx-auto select-none",
                zoom
                  ? "max-w-none cursor-zoom-out"
                  : "max-h-full max-w-full cursor-zoom-in object-contain",
              )}
              style={zoom ? { width: "180%" } : undefined}
            />
          ) : (
            <p className="p-10 text-center text-sm text-slate-500">
              This page isn&apos;t available on this device.
            </p>
          )}
          {total > 1 && (
            <>
              <Button
                size="icon"
                variant="secondary"
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full shadow"
                aria-label="Previous page"
                disabled={index === 0}
                onClick={() => setIndex(index - 1)}
              >
                <ChevronLeft className="size-5" />
              </Button>
              <Button
                size="icon"
                variant="secondary"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full shadow"
                aria-label="Next page"
                disabled={index === total - 1}
                onClick={() => setIndex(index + 1)}
              >
                <ChevronRight className="size-5" />
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
            {exam.pages.map((p, i) => (
              <button
                key={p}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Go to page ${i + 1}`}
                className={cn(
                  "relative h-14 w-11 shrink-0 overflow-hidden rounded border-2 bg-slate-200",
                  i === index
                    ? "border-sky-500"
                    : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <img src={resolveMediaUrl(p)} alt="" className="size-full object-cover" />
                <span className="absolute bottom-0 right-0 rounded-tl bg-black/60 px-1 text-[9px] text-white">
                  {i + 1}
                </span>
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Toggle zoom"
            onClick={() => setZoom((z) => !z)}
          >
            {zoom ? <ZoomOut className="size-4" /> : <ZoomIn className="size-4" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() =>
              downloadMediaFile(exam.pages[index], `${exam.course}-${exam.year}-p${index + 1}.jpg`)
            }
          >
            <Download className="size-4" /> Page
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
