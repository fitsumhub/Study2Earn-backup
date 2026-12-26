import {
  Camera,
  ChevronLeft,
  ChevronRight,
  FileText,
  ImagePlus,
  Loader2,
  RotateCw,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useLang } from "@/hooks/use-lang";
import { ApiError, errorMessage } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/upload-client";
import { LIMITS } from "@/lib/platform/constants";
import {
  isPdfFile,
  isPhotoFile,
  photosToPdfFile,
  preparePhotoForUpload,
  type RotationDeg,
} from "@/lib/platform/photos-to-pdf";
import { cn } from "@/lib/utils";
import { formatBytes } from "./ui";

export type ExamExtraSlotFile = {
  id: string;
  url?: string;
  name: string;
  size: number;
};

export type ExamSlotFile = {
  id: string;
  url?: string;
  kind?: "pdf" | "image";
  name: string;
  size: number;
  pageCount: number | null;
  extraFiles?: ExamExtraSlotFile[];
};

type DraftPhoto = {
  key: string;
  file: File;
  previewUrl: string;
  rotation: RotationDeg;
};

const MAX_PHOTO_PAGES = 30;
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
const ALL_ACCEPT = `application/pdf,.pdf,${PHOTO_ACCEPT}`;

function SlotLabel({
  label,
  htmlFor,
  error,
  required,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
        {required && (
          <span className="ml-0.5 text-red-500" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Unified upload slot for past exam papers & answer keys.
 * Accepts either a PDF document OR one/multiple exam photos (uploaded natively as a readable photo
 * page series, or optionally combined into PDF if preferred).
 */
export function ExamFileSlot({
  label,
  required,
  value,
  onChange,
  error,
  suggestedName,
  allowRemove = true,
  compact = false,
  enableClipboardPaste = false,
}: {
  label: string;
  required?: boolean;
  value: ExamSlotFile | null;
  onChange: (file: ExamSlotFile | null) => void;
  error?: string;
  suggestedName?: string;
  allowRemove?: boolean;
  compact?: boolean;
  enableClipboardPaste?: boolean;
}) {
  const { t } = useLang();
  const id = useId();
  const mixedInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const draftsRef = useRef<DraftPhoto[]>([]);

  const [drafts, setDrafts] = useState<DraftPhoto[]>([]);
  const [stageText, setStageText] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  draftsRef.current = drafts;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const d of draftsRef.current) URL.revokeObjectURL(d.previewUrl);
    };
  }, []);

  const clearDrafts = () => {
    for (const d of draftsRef.current) URL.revokeObjectURL(d.previewUrl);
    setDrafts([]);
  };

  const resetInputs = () => {
    if (mixedInputRef.current) mixedInputRef.current.value = "";
    if (photoInputRef.current) photoInputRef.current.value = "";
  };

  const uploadPdf = async (file: File) => {
    setProblem(null);
    if (file.size > LIMITS.pdfMaxBytes) {
      setProblem(
        `That PDF is ${formatBytes(file.size)} — the limit is ${formatBytes(LIMITS.pdfMaxBytes)}.`,
      );
      return;
    }
    const ctl = new AbortController();
    abortRef.current = ctl;
    setProgress(0);
    setStageText(null);
    try {
      const up = await uploadFile(file, "exam-pdf", {
        onProgress: setProgress,
        signal: ctl.signal,
      });
      clearDrafts();
      onChange({
        id: up.id,
        url: up.url,
        kind: "pdf",
        name: up.name,
        size: up.size,
        pageCount: up.pageCount,
        extraFiles: [],
      });
    } catch (e) {
      if (!(e instanceof ApiError && e.code === "aborted")) {
        setProblem(errorMessage(e));
      }
    } finally {
      setProgress(null);
      setStageText(null);
      abortRef.current = null;
      resetInputs();
    }
  };

  const appendPhotos = (files: File[]) => {
    const existing = draftsRef.current.length;
    const room = Math.max(0, MAX_PHOTO_PAGES - existing);
    if (room === 0) {
      setProblem(`Maximum ${MAX_PHOTO_PAGES} photos per upload.`);
      return;
    }
    const chosen = files.slice(0, room);
    const added: DraftPhoto[] = chosen.map((file, idx) => ({
      key: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      rotation: 0,
    }));
    if (files.length > room) {
      setProblem(`Kept the first ${MAX_PHOTO_PAGES} photos.`);
    }
    setDrafts((prev) => [...prev, ...added]);
  };

  const handleFiles = (fileList: FileList | File[] | null | undefined) => {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;
    setProblem(null);

    const pdfs = files.filter(isPdfFile);
    const photos = files.filter(isPhotoFile);
    const unsupported = files.filter((f) => !isPdfFile(f) && !isPhotoFile(f));

    if (unsupported.length > 0 && pdfs.length === 0 && photos.length === 0) {
      setProblem("Choose a PDF file or exam photos (JPG, PNG, WebP).");
      return;
    }

    if (pdfs.length > 0 && photos.length === 0 && draftsRef.current.length === 0) {
      if (pdfs.length > 1) {
        setProblem("Select 1 PDF file, or choose multiple photos.");
        return;
      }
      void uploadPdf(pdfs[0]);
      return;
    }

    if (pdfs.length > 0 && photos.length > 0) {
      setProblem("Pick either a PDF or photos — not both at the same time.");
      return;
    }

    if (photos.length > 0) {
      if (value) onChange(null);
      appendPhotos(photos);
    }

    resetInputs();
  };

  const rotatePhoto = (idx: number) => {
    setDrafts((prev) =>
      prev.map((d, i) =>
        i === idx ? { ...d, rotation: ((d.rotation + 90) % 360) as RotationDeg } : d,
      ),
    );
  };

  const movePhoto = (idx: number, delta: -1 | 1) => {
    setDrafts((prev) => {
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const removePhoto = (idx: number) => {
    setDrafts((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  /** Default: upload photos directly as native `exam-photo` pages so students can read them directly as a photo stream. */
  const uploadPhotosNative = async () => {
    if (!drafts.length) return;
    setProblem(null);
    const ctl = new AbortController();
    abortRef.current = ctl;
    setProgress(0);
    try {
      const uploaded: ExamExtraSlotFile[] = [];
      for (let i = 0; i < drafts.length; i++) {
        if (ctl.signal.aborted) throw new DOMException("Upload cancelled.", "AbortError");
        setStageText(t("submit.convertingPhotos", { done: i + 1, total: drafts.length }));
        const ready = await preparePhotoForUpload(drafts[i].file, drafts[i].rotation);
        const up = await uploadFile(ready, "exam-photo", {
          signal: ctl.signal,
          onProgress: (pct) => {
            const overall = Math.round(((i + pct / 100) / drafts.length) * 100);
            setProgress(overall);
          },
        });
        uploaded.push({ id: up.id, url: up.url, name: up.name, size: up.size });
      }
      const totalSize = uploaded.reduce((sum, x) => sum + x.size, 0);
      const first = uploaded[0];
      clearDrafts();
      onChange({
        id: first.id,
        url: first.url,
        kind: "image",
        name: uploaded.length > 1 ? `${uploaded.length} exam photos` : first.name,
        size: totalSize,
        pageCount: uploaded.length,
        extraFiles: uploaded.slice(1),
      });
    } catch (e) {
      if (
        !(e instanceof ApiError && e.code === "aborted") &&
        !(e instanceof DOMException && e.name === "AbortError")
      ) {
        setProblem(errorMessage(e));
      }
    } finally {
      setProgress(null);
      setStageText(null);
      abortRef.current = null;
      resetInputs();
    }
  };

  /** Optional: convert staged photos into a single bundled PDF before uploading. */
  const bundleAndUpload = async () => {
    if (!drafts.length) return;
    setProblem(null);
    const ctl = new AbortController();
    abortRef.current = ctl;
    setProgress(0);
    setStageText(t("submit.convertingPhotos", { done: 0, total: drafts.length }));
    try {
      const pdfFile = await photosToPdfFile(
        drafts.map((d) => ({ file: d.file, rotation: d.rotation })),
        {
          name: suggestedName,
          signal: ctl.signal,
          onProgress: (done, total) => {
            setStageText(t("submit.convertingPhotos", { done, total }));
          },
        },
      );
      setStageText(null);
      const up = await uploadFile(pdfFile, "exam-pdf", {
        onProgress: setProgress,
        signal: ctl.signal,
      });
      clearDrafts();
      onChange({
        id: up.id,
        url: up.url,
        kind: "pdf",
        name: up.name,
        size: up.size,
        pageCount: up.pageCount,
        extraFiles: [],
      });
    } catch (e) {
      if (
        !(e instanceof ApiError && e.code === "aborted") &&
        !(e instanceof DOMException && e.name === "AbortError")
      ) {
        setProblem(errorMessage(e));
      }
    } finally {
      setProgress(null);
      setStageText(null);
      abortRef.current = null;
      resetInputs();
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleFilesRef = useRef<(files: FileList | File[] | null | undefined) => void>(() => {});
  handleFilesRef.current = handleFiles;

  useEffect(() => {
    if (!enableClipboardPaste) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const files = Array.from(e.clipboardData?.files ?? []).filter(
        (f) => isPhotoFile(f) || isPdfFile(f),
      );
      if (!files.length) return;
      e.preventDefault();
      handleFilesRef.current(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enableClipboardPaste]);

  const busy = progress !== null;
  const uploadedIsPhoto = value?.kind === "image" || (value?.extraFiles?.length ?? 0) > 0;
  const uploadedPhotoList =
    value && uploadedIsPhoto
      ? [
          { id: value.id, url: value.url ?? `/api/files/${value.id}` },
          ...(value.extraFiles ?? []).map((x) => ({
            id: x.id,
            url: x.url ?? `/api/files/${x.id}`,
          })),
        ]
      : [];

  return (
    <SlotLabel label={label} htmlFor={id} required={required} error={error ?? problem ?? undefined}>
      <input
        id={id}
        ref={mixedInputRef}
        type="file"
        multiple
        accept={ALL_ACCEPT}
        className="sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <input
        ref={photoInputRef}
        type="file"
        multiple
        accept={PHOTO_ACCEPT}
        className="sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {busy ? (
        <div
          className="rounded-xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950/30"
          role="status"
        >
          <div className="mb-2 flex items-center justify-between text-sm font-medium">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin text-sky-600" />
              {stageText ?? t("submit.uploading", { n: progress })}
            </span>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="text-xs font-semibold text-slate-500 hover:text-red-600"
            >
              {t("common.cancel")}
            </button>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-sky-100 dark:bg-sky-900/50"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-sky-600 transition-all"
              style={{ width: `${Math.max(8, progress ?? 0)}%` }}
            />
          </div>
        </div>
      ) : drafts.length > 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          className={cn(
            "space-y-3 rounded-xl border-2 p-3.5 transition sm:p-4",
            drag
              ? "border-sky-500 bg-sky-50/70 dark:bg-sky-950/30"
              : "border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/50",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t("submit.photoPagesReadyNative", { n: drafts.length })}
              </p>
              <p className="text-xs text-slate-500">{t("submit.photoComposerHint")}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={() => photoInputRef.current?.click()}
              >
                <ImagePlus className="size-3.5" /> {t("submit.addMorePhotos")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-slate-500 hover:text-red-600"
                onClick={clearDrafts}
              >
                {t("submit.clearPhotos")}
              </Button>
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {drafts.map((d, i) => (
              <li
                key={d.key}
                className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-950">
                  <img
                    src={d.previewUrl}
                    alt={`Page ${i + 1}`}
                    className="max-h-full max-w-full object-contain transition-transform duration-200"
                    style={d.rotation ? { transform: `rotate(${d.rotation}deg)` } : undefined}
                  />
                  <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {i + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePhoto(i)}
                    aria-label={t("submit.removeFile")}
                    className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-md bg-slate-950/70 text-white transition hover:bg-red-600"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-1 border-t border-slate-100 px-1.5 py-1 dark:border-slate-800">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => movePhoto(i, -1)}
                      aria-label="Move page earlier"
                      className="grid size-6 place-items-center rounded hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={i === drafts.length - 1}
                      onClick={() => movePhoto(i, 1)}
                      aria-label="Move page later"
                      className="grid size-6 place-items-center rounded hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                    >
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => rotatePhoto(i)}
                    aria-label="Rotate page 90 degrees"
                    className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RotateCw className="size-3" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void bundleAndUpload()}
              className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400"
            >
              <FileText className="mr-1.5 size-3.5" />
              {t("submit.convertToPdfOptional")}
            </Button>
            <Button
              type="button"
              onClick={() => void uploadPhotosNative()}
              className="gap-2 bg-sky-600 text-white hover:bg-sky-700"
            >
              <Camera className="size-4" />
              {drafts.length === 1
                ? t("submit.uploadOnePhotoNative")
                : t("submit.uploadPhotosNative", { n: drafts.length })}
            </Button>
          </div>
        </div>
      ) : value ? (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              {uploadedIsPhoto ? <Camera className="size-5" /> : <FileText className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{value.name}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {uploadedIsPhoto && value.pageCount
                  ? t("submit.photosUploadedSummary", {
                      n: value.pageCount,
                      size: formatBytes(value.size),
                    })
                  : `${t("submit.uploaded")} · ${formatBytes(value.size)}${value.pageCount ? ` · ${t("common.pages", { n: value.pageCount })}` : ""}`}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => mixedInputRef.current?.click()}
              >
                {t("submit.replaceFile")}
              </Button>
              {allowRemove && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600"
                  onClick={() => onChange(null)}
                  aria-label={t("submit.removeFile")}
                >
                  <X className="size-4" />
                </Button>
              )}
            </div>
          </div>
          {uploadedPhotoList.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pt-1">
              {uploadedPhotoList.map((p, idx) => (
                <div
                  key={p.id}
                  className="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg border border-emerald-200 bg-white dark:border-emerald-900"
                >
                  <img
                    src={`${p.url}?w=160`}
                    alt={`Uploaded page ${idx + 1}`}
                    className="size-full object-cover"
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-slate-900/75 text-center text-[10px] font-bold text-white">
                    {idx + 1}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          className={cn(
            "flex flex-col items-center gap-2.5 rounded-xl border-2 border-dashed px-4 text-center transition",
            compact ? "py-5" : "py-7",
            drag
              ? "border-sky-500 bg-sky-50 dark:bg-sky-950/30"
              : "border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40",
            (error || problem) && "border-red-300",
          )}
        >
          <UploadCloud className="size-8 text-sky-600" />
          <Button
            type="button"
            variant="outline"
            size={compact ? "sm" : "default"}
            onClick={() => mixedInputRef.current?.click()}
            className="gap-2 bg-white dark:bg-slate-900"
          >
            <Camera className="size-4 text-amber-600" />
            <FileText className="size-4 text-sky-600" />
            <span>{t("submit.choosePdf")}</span>
          </Button>
          <p className="text-xs text-slate-500">
            {t("submit.dropHere")} · 1 PDF or up to 30 photos (JPG, PNG, WebP) · ≤{" "}
            {formatBytes(LIMITS.pdfMaxBytes)}
          </p>
          {enableClipboardPaste && (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200/80 dark:bg-slate-800/80 dark:text-slate-400 dark:ring-slate-700">
              {t("submit.pasteShortcut")}
            </p>
          )}
        </div>
      )}
    </SlotLabel>
  );
}
