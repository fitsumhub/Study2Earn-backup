/** The first page of an uploaded PDF, drawn as a card cover. Shows `fallback` until it is ready. */
import { useEffect, useRef, useState, type ReactNode } from "react";

type PdfModule = typeof import("react-pdf");

export function ExamPdfCover({ url, fallback }: { url: string; fallback: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [mod, setMod] = useState<PdfModule | null>(null);
  const [width, setWidth] = useState(0);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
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
      .catch(() => {});
    setWidth(box.current?.clientWidth ?? 0);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => setDrawn(false), [url]);

  return (
    <div ref={box} className="relative size-full overflow-hidden bg-white">
      {!drawn && <div className="absolute inset-0">{fallback}</div>}
      {mod && width > 0 && (
        <mod.Document file={url} loading={null} error={null} noData={null}>
          <mod.Page
            pageNumber={1}
            width={width}
            loading={null}
            renderTextLayer={false}
            renderAnnotationLayer={false}
            onRenderSuccess={() => setDrawn(true)}
          />
        </mod.Document>
      )}
    </div>
  );
}
