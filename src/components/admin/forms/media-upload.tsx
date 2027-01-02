import {
  FileSpreadsheet,
  FileText,
  Film,
  ImageIcon,
  ImagePlus,
  Loader2,
  Music,
  Presentation,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fileSizeLabel,
  getDocumentFormat,
  isLocalFileUrl,
  localFileSize,
  processDocumentFile,
  processImageFile,
  resolveMediaUrl,
  saveLocalFileDurable,
  subscribeMedia,
  type DocumentFormat,
} from "@/lib/media-store";
import { LIBRARY_ACCEPT, specOf, type LengthUnit } from "@/lib/library-upload";
import { cn } from "@/lib/utils";

/**
 * Image picker that accepts either a pasted URL or an uploaded file.
 */
export function ImageUploadField({
  label,
  value,
  onChange,
  hint,
  maxDim = 1000,
  previewClassName,
  accept = "image/*",
  name,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  maxDim?: number;
  previewClassName?: string;
  accept?: string;
  name?: string;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [, setMediaRev] = useState(0);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  useEffect(() => subscribeMedia(() => setMediaRev((n) => n + 1)), []);
  const resolved = resolveMediaUrl(value);
  const previewFailed = Boolean(resolved && resolved === failedSrc);
  const preview = resolved && !previewFailed ? resolved : undefined;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (
      accept !== "image/*" &&
      file.type &&
      !accept
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .includes(file.type.toLowerCase())
    ) {
      toast.error("Please choose a PNG, JPG, WebP, or GIF image.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await processImageFile(file, { maxDim });
      const saved = await saveLocalFileDurable("img", dataUrl);
      if (!saved.ok) {
        toast.error(saved.error);
        return;
      }
      setFailedSrc(null);
      // Do not delete the previous local file yet — the parent form may still be canceled.
      onChange(saved.pointer);
      toast.success("Thumbnail image ready — save to apply");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not process the image");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function clear() {
    onChange("");
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={cn(
            "group relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 transition hover:border-brand-navy/50 cursor-pointer",
            previewClassName,
          )}
          title="Upload image"
          aria-label="Upload cover image from device"
        >
          {busy ? (
            <Loader2 className="size-5 animate-spin text-slate-400" />
          ) : preview ? (
            <img
              src={preview}
              alt=""
              onError={() => setFailedSrc(preview)}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImagePlus className="size-5 text-slate-400 transition group-hover:text-brand-navy" />
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex gap-1.5">
            <Input
              id={id}
              name={name}
              value={isLocalFileUrl(value) ? "" : value}
              onChange={(e) => {
                onChange(e.target.value);
              }}
              placeholder={isLocalFileUrl(value) ? "Uploaded image" : "https://… or upload"}
              disabled={isLocalFileUrl(value)}
              className="text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0 cursor-pointer"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              title="Upload from your device"
              aria-label="Choose image file"
            >
              <Upload className="size-3.5" />
            </Button>
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-slate-400 hover:text-destructive cursor-pointer"
                onClick={clear}
                title="Remove image"
                aria-label="Remove image"
              >
                <X className="size-3.5" />
              </Button>
            )}
          </div>
          <p
            className={cn(
              "text-xs",
              previewFailed ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground",
            )}
          >
            {previewFailed
              ? "Preview could not be loaded — verify the URL or upload an image file."
              : isLocalFileUrl(value)
                ? `Uploaded · ${fileSizeLabel(localFileSize(value))} — will be uploaded on save`
                : (hint ?? "Paste an image URL or upload a file (auto-resized)")}
          </p>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
    </div>
  );
}

function formatBadgeMeta(fmt: DocumentFormat) {
  const spec = specOf(fmt);
  if (!spec) {
    return {
      label: "Document",
      bg: "bg-slate-100 text-slate-700 border-slate-200",
      icon: FileText,
    };
  }
  const icon =
    fmt === "ppt"
      ? Presentation
      : fmt === "sheet"
        ? FileSpreadsheet
        : fmt === "image"
          ? ImageIcon
          : fmt === "audio"
            ? Music
            : fmt === "video"
              ? Film
              : FileText;
  // PDF / DOC / PPT keep the short wording the studio has always used.
  const label =
    fmt === "pdf"
      ? "PDF"
      : fmt === "ppt"
        ? "PPT / Slides"
        : fmt === "doc"
          ? "DOC / Notes"
          : spec.label;
  return { label, bg: spec.badgeClass, icon };
}

/**
 * Universal study material picker: documents (PDF, PPT/PPTX, DOC/DOCX, EPUB, TXT/MD), spreadsheets
 * (XLSX, XLS, CSV, TSV), images, audio and video. Accepts a hosted URL or a direct file upload.
 */
export function DocumentUploadField({
  label = "Study Material File (documents, sheets, images, audio, video)",
  value,
  onChange,
  onFileProcessed,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  onFileProcessed?: (
    file: File,
    pointer: string,
    meta: {
      pages: number | null;
      pagesKind: LengthUnit;
      pagesEstimated: boolean;
      detail?: string;
    },
  ) => void;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const isLocal = isLocalFileUrl(value);
  const currentFormat = getDocumentFormat(value);
  const badge = formatBadgeMeta(currentFormat);
  const Icon = badge.icon;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const { dataUrl, kind, size, pages, pagesKind, pagesEstimated, detail } =
        await processDocumentFile(file);
      const saved = await saveLocalFileDurable(kind, dataUrl);
      if (!saved.ok) {
        toast.error(saved.error);
        return;
      }
      // Do not delete the previous local file before the parent form is saved.
      onChange(saved.pointer);
      onFileProcessed?.(file, saved.pointer, { pages, pagesKind, pagesEstimated, detail });
      toast.success(`"${file.name}" uploaded (${fileSizeLabel(size)})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload the file");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {value && (
          <Badge
            variant="outline"
            className={cn("text-xs px-1.5 py-0 h-4.5 font-semibold", badge.bg)}
          >
            {badge.label}
          </Badge>
        )}
      </div>

      {isLocal ? (
        <div className="flex items-center gap-3 rounded-lg border bg-slate-50 px-3 py-2.5">
          <div
            className={cn("grid size-9 shrink-0 place-items-center rounded-lg border", badge.bg)}
          >
            <Icon className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold text-slate-900">
                Uploaded {badge.label}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              {fileSizeLabel(localFileSize(value))} — stored locally in browser
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : "Replace"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-slate-400 hover:text-destructive"
            onClick={() => {
              onChange("");
            }}
            title="Remove document"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <Input
              id={id}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="/pdfs/book.pdf, /slides/lecture.pptx, or https://…"
              className="text-xs"
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0 gap-1.5 text-xs h-9"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              Upload
            </Button>
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-slate-400 hover:text-destructive"
                onClick={() => onChange("")}
                title="Clear input"
              >
                <X className="size-3.5" />
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Supports <strong>PDF</strong>, PowerPoint, Word, EPUB, spreadsheets (
            <strong>XLSX/CSV</strong>), text, images, audio and video. Programs, scripts and web
            pages are never accepted. Upload a file or paste a URL.
          </p>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept={LIBRARY_ACCEPT}
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
    </div>
  );
}

/** Backward compatible alias for existing imports */
export const PdfUploadField = DocumentUploadField;
