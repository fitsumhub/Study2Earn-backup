import {
  ArrowDownAZ,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  FolderPlus,
  Layers,
  LayoutGrid,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Users,
  X,
  Zap,
  ImagePlus,
  Camera,
  RotateCcw,
} from "lucide-react";
import React, { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { CategoryDialog } from "@/components/admin/category-dialog";
import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useCategories } from "@/hooks/use-categories";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { contentToForm, type ContentFormData } from "@/components/admin/forms/content-form";
import type { AdminContent } from "@/lib/admin-types";
import { categoryBadgeClass } from "@/lib/category-store";
import { readLibraryCatalog, subscribeLibrary } from "@/lib/library-store";
import {
  downloadMediaFile,
  fileSizeLabel,
  getDocumentFormat,
  processDocumentFile,
  processImageFile,
  resolveMediaUrl,
  saveLocalFileDurable,
  type DocumentFormat,
} from "@/lib/media-store";
import { refresh as refreshPublishState } from "@/lib/publish-client";
import {
  defaultLength,
  extOf,
  inspectLibraryFile,
  LIBRARY_ACCEPT,
  lengthLabel,
  specOf,
  unitOf,
} from "@/lib/library-upload";
import { generateThumbnailFromFile, renderAcademicCoverCanvas } from "@/lib/thumbnail-generator";
import { cn } from "@/lib/utils";

type SortKey = "recent" | "name" | "students" | "pages";
type FormatFilter = "all" | "pdf" | "ppt" | "doc" | "data" | "media" | "published" | "draft";

/** "8.2k" / "1,240" / "0" → comparable number */
function parseStudentCount(raw: string): number {
  const s = raw.trim().toLowerCase().replace(/,/g, "");
  const m = /^([\d.]+)(k|m)?$/.exec(s);
  if (!m) return -1;
  const n = parseFloat(m[1]);
  if (Number.isNaN(n)) return -1;
  if (m[2] === "k") return n * 1_000;
  if (m[2] === "m") return n * 1_000_000;
  return n;
}

function formatTitleFromFilename(name: string): string {
  return name
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function guessCategory(title: string, categoryNames: string[]): string {
  const t = title.toLowerCase();
  if (
    t.includes("phys") ||
    t.includes("chem") ||
    t.includes("bio") ||
    t.includes("math") ||
    t.includes("calc")
  ) {
    const match = categoryNames.find(
      (c) => c.toLowerCase().includes("natural") || c.toLowerCase().includes("science"),
    );
    if (match) return match;
  }
  if (
    t.includes("psych") ||
    t.includes("econ") ||
    t.includes("geo") ||
    t.includes("logic") ||
    t.includes("hist")
  ) {
    const match = categoryNames.find((c) => c.toLowerCase().includes("social"));
    if (match) return match;
  }
  if (
    t.includes("comp") ||
    t.includes("code") ||
    t.includes("prog") ||
    t.includes("net") ||
    t.includes("data") ||
    t.includes("software")
  ) {
    const match = categoryNames.find(
      (c) => c.toLowerCase().includes("comp") || c.toLowerCase().includes("tech"),
    );
    if (match) return match;
  }
  if (t.includes("law") || t.includes("legal") || t.includes("civic")) {
    const match = categoryNames.find((c) => c.toLowerCase().includes("law"));
    if (match) return match;
  }
  if (t.includes("med") || t.includes("nurs") || t.includes("health") || t.includes("anat")) {
    const match = categoryNames.find(
      (c) => c.toLowerCase().includes("health") || c.toLowerCase().includes("med"),
    );
    if (match) return match;
  }
  return categoryNames[0] || "Common";
}

export function ContentSection({ admin }: { admin: AdminDashboardState }) {
  const {
    content,
    openQuickAction,
    openEdit,
    updateContent,
    deleteContent,
    duplicateContent,
    exportContentJson,
    importContentJson,
    toggleContentPublished,
    bulkDeleteContent,
    bulkSetContentPublished,
    bulkSetContentCategory,
    uploadContent,
  } = admin;

  const { categories: allCategories, categoryNames, addCategory } = useCategories();
  const categories = useMemo<string[]>(() => ["All", ...categoryNames], [categoryNames]);

  // Keep a live lookup of front-end /library catalog books so admin material previews
  // always mirror the exact book id, short label, and cover image shown to students.
  const [libraryRev, setLibraryRev] = useState(0);
  useEffect(() => subscribeLibrary(() => setLibraryRev((n) => n + 1)), []);
  const libraryBookMap = useMemo(() => {
    void libraryRev;
    return new Map(readLibraryCatalog().map((b) => [b.id, b]));
  }, [libraryRev]);

  const [search, setSearch] = useState("");
  const { debounced: debouncedSearch, pending: isSearchPending } = useDebouncedValue(search, 250, {
    immediateEmpty: true,
  });
  const [catFilter, setCatFilter] = useState<string>("All");
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (catFilter !== "All" && !categoryNames.includes(catFilter)) {
      setCatFilter("All");
    }
  }, [catFilter, categoryNames]);
  const [pendingDelete, setPendingDelete] = useState<AdminContent | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [sortBy, setSortBy] = useState<SortKey>("recent");
  const [addingCategory, setAddingCategory] = useState(false);

  // Direct Ingest Dropzone State
  const [isDragOver, setIsDragOver] = useState(false);
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedFormat, setStagedFormat] = useState<DocumentFormat>("pdf");
  const [stagedTitle, setStagedTitle] = useState("");
  const [stagedShort, setStagedShort] = useState("");
  const [stagedCategory, setStagedCategory] = useState("Common");
  const [stagedPages, setStagedPages] = useState("120");
  const [stagedPagesNote, setStagedPagesNote] = useState("");
  const [stagedDescription, setStagedDescription] = useState("");
  const [stagedPublish, setStagedPublish] = useState(true);
  const [stagedCoverUrl, setStagedCoverUrl] = useState<string>("");
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [coverSourceType, setCoverSourceType] = useState<"auto" | "custom">("auto");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgressPct, setUploadProgressPct] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const directFileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const quickCoverInputRef = useRef<HTMLInputElement>(null);
  const [quickCoverTargetId, setQuickCoverTargetId] = useState<string | null>(null);
  const [updatingCoverId, setUpdatingCoverId] = useState<string | null>(null);

  const openQuickCoverPicker = (itemId: string) => {
    setQuickCoverTargetId(itemId);
    if (quickCoverInputRef.current) {
      quickCoverInputRef.current.value = "";
      quickCoverInputRef.current.click();
    }
  };

  const handleQuickCoverUpdate = async (imgFile: File | undefined) => {
    const targetId = quickCoverTargetId;
    setQuickCoverTargetId(null);
    if (!imgFile || !targetId) return;
    const item = content.find((c) => c.id === targetId);
    if (!item) return;
    setUpdatingCoverId(targetId);
    try {
      const dataUrl = await processImageFile(imgFile, { maxDim: 800 });
      const saved = await saveLocalFileDurable("img", dataUrl);
      if (!saved.ok) {
        toast.error(saved.error);
        return;
      }
      updateContent(item.id, { ...contentToForm(item), coverUrl: saved.pointer });
      refreshPublishState();
      toast.success(`Cover updated for "${item.name}" — click Save changes to publish live`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update cover thumbnail");
    } finally {
      setUpdatingCoverId(null);
      if (quickCoverInputRef.current) quickCoverInputRef.current.value = "";
    }
  };

  const publishedCount = content.filter((c) => c.published).length;
  const draftCount = content.filter((c) => !c.published).length;
  const totalPagesCount = content.reduce((sum, c) => sum + (c.pages || 0), 0);

  const materialStats = useMemo(() => {
    let pdf = 0;
    let ppt = 0;
    let doc = 0;
    let data = 0; // spreadsheets and plain text
    let media = 0; // images, audio, video
    let total = 0;
    for (const c of content) {
      if (c.pdfUrl) {
        total++;
        const fmt = getDocumentFormat(c.pdfUrl);
        if (fmt === "pdf") pdf++;
        else if (fmt === "ppt") ppt++;
        else if (fmt === "doc") doc++;
        else if (fmt === "sheet" || fmt === "text") data++;
        else if (fmt === "image" || fmt === "audio" || fmt === "video") media++;
      }
    }
    return { pdf, ppt, doc, data, media, total };
  }, [content]);

  // Stage File Handler with Auto Thumbnail Extraction
  const handleStageFile = async (file: File) => {
    // Check the file itself before staging anything: type, size, empty, content vs extension,
    // damaged or password-protected. Also reads the real page / slide count.
    let info: Awaited<ReturnType<typeof inspectLibraryFile>>;
    try {
      info = await inspectLibraryFile(file);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That file could not be read.");
      if (directFileInputRef.current) directFileInputRef.current.value = "";
      return;
    }
    const fmt = getDocumentFormat(file.name);
    const title = formatTitleFromFilename(file.name);
    const guessed = guessCategory(title, categoryNames);
    const words = title.split(" ").slice(0, 2).join(" ");

    setStagedFile(file);
    setStagedFormat(fmt);
    setStagedTitle(title);
    setStagedShort(words || "Course");
    setStagedCategory(guessed);
    if (info.pages != null) {
      setStagedPages(String(info.pages));
      const length = lengthLabel(info.format, info.pages);
      setStagedPagesNote(
        info.estimated
          ? `Estimated from the word count — ${length}${info.detail ? ` (${info.detail})` : ""}; this format has no fixed page count.`
          : `Read from the file: ${length}${info.detail ? ` (${info.detail})` : ""}.`,
      );
    } else {
      setStagedPages(String(defaultLength(info.pagesKind)));
      setStagedPagesNote(
        `This format does not expose its length — enter the real number of ${info.pagesKind}.`,
      );
    }
    setStagedDescription(`Course material for ${title}.`);
    setStagedPublish(true);

    // Auto-generate thumbnail from file
    setIsGeneratingCover(true);
    try {
      const generated = await generateThumbnailFromFile(file, { title, category: guessed });
      setStagedCoverUrl(generated);
      setCoverSourceType("auto");
    } catch (err) {
      console.warn("Cover auto-generation warning:", err);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const handleCustomCoverUpload = async (imgFile: File) => {
    if (!imgFile) return;
    setIsGeneratingCover(true);
    try {
      const dataUrl = await processImageFile(imgFile, { maxDim: 800 });
      const saved = await saveLocalFileDurable("img", dataUrl);
      if (!saved.ok) {
        toast.error(saved.error);
        return;
      }
      setStagedCoverUrl(saved.pointer);
      setCoverSourceType("custom");
      toast.success("Custom thumbnail uploaded successfully!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to process image");
    } finally {
      setIsGeneratingCover(false);
      if (coverFileInputRef.current) coverFileInputRef.current.value = "";
    }
  };

  const handleRegenerateCover = async () => {
    setIsGeneratingCover(true);
    try {
      if (stagedFile) {
        const generated = await generateThumbnailFromFile(stagedFile, {
          title: stagedTitle,
          category: stagedCategory,
        });
        setStagedCoverUrl(generated);
      } else {
        const generated = renderAcademicCoverCanvas(
          stagedTitle || "Courseware",
          stagedCategory,
          stagedFormat,
        );
        setStagedCoverUrl(generated);
      }
      setCoverSourceType("auto");
      toast.success("Thumbnail regenerated from file & metadata");
    } catch (err) {
      toast.error("Failed to generate thumbnail");
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const handlePublishStaged = async () => {
    if (!stagedFile || !stagedTitle.trim()) {
      toast.error("Please provide a title for the courseware file.");
      return;
    }

    setIsUploading(true);
    setUploadProgressPct(30);

    try {
      setUploadProgressPct(60);
      const { dataUrl, kind, size, ext: fileExt } = await processDocumentFile(stagedFile);
      const saved = await saveLocalFileDurable(kind, dataUrl);

      if (!saved.ok) {
        toast.error(saved.error);
        setIsUploading(false);
        return;
      }

      setUploadProgressPct(80);

      // Persist thumbnail durably if it's a raw data URL
      let finalCoverUrl = stagedCoverUrl;
      if (stagedCoverUrl.startsWith("data:image/")) {
        const savedCover = await saveLocalFileDurable("img", stagedCoverUrl);
        if (!savedCover.ok) {
          toast.error(savedCover.error);
          setIsUploading(false);
          return;
        }
        finalCoverUrl = savedCover.pointer;
      }

      setUploadProgressPct(90);

      const pCount = Math.max(1, parseInt(stagedPages, 10) || 120);

      const newContentData: ContentFormData = {
        name: stagedTitle.trim(),
        short: stagedShort.trim() || stagedTitle.slice(0, 15),
        students: "0",
        pages: String(pCount),
        category: stagedCategory || "Common",
        description: stagedDescription.trim(),
        pdfUrl: saved.pointer,
        coverUrl: finalCoverUrl,
        synced: true,
        published: stagedPublish,
      };

      uploadContent(newContentData);
      refreshPublishState();
      setUploadProgressPct(100);

      toast.success(`"${stagedTitle}" published successfully to /library!`, {
        description: `${fileExt.toUpperCase()} · ${fileSizeLabel(size)} · ${lengthLabel(stagedFormat, pCount)}`,
        action: {
          label: "View in /library",
          onClick: () => window.open("/library", "_blank"),
        },
      });

      // Clear staged state
      setStagedFile(null);
      setStagedCoverUrl("");
      setCoverSourceType("auto");
      if (directFileInputRef.current) directFileInputRef.current.value = "";
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setIsUploading(false);
      setUploadProgressPct(0);
    }
  };

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const matches = content.filter((item) => {
      // Category filter
      const matchesCat = catFilter === "All" || item.category === catFilter;

      // Format & Status filter
      let matchesFormat = true;
      if (formatFilter === "pdf") {
        matchesFormat = getDocumentFormat(item.pdfUrl) === "pdf";
      } else if (formatFilter === "ppt") {
        matchesFormat = getDocumentFormat(item.pdfUrl) === "ppt";
      } else if (formatFilter === "doc") {
        matchesFormat = getDocumentFormat(item.pdfUrl) === "doc";
      } else if (formatFilter === "data") {
        const f = getDocumentFormat(item.pdfUrl);
        matchesFormat = f === "sheet" || f === "text";
      } else if (formatFilter === "media") {
        const f = getDocumentFormat(item.pdfUrl);
        matchesFormat = f === "image" || f === "audio" || f === "video";
      } else if (formatFilter === "published") {
        matchesFormat = !!item.published;
      } else if (formatFilter === "draft") {
        matchesFormat = !item.published;
      }

      // Multi-token debounced search filter
      const haystack =
        tokens.length > 0
          ? [
              item.name,
              item.short ?? "",
              item.description ?? "",
              item.category ?? "",
              getDocumentFormat(item.pdfUrl),
            ]
              .join(" ")
              .toLowerCase()
          : "";
      const matchesSearch = tokens.length === 0 || tokens.every((t) => haystack.includes(t));

      return matchesCat && matchesFormat && matchesSearch;
    });

    if (sortBy === "recent") return matches;
    const sorted = [...matches];
    if (sortBy === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === "students")
      sorted.sort((a, b) => parseStudentCount(b.students) - parseStudentCount(a.students));
    else if (sortBy === "pages") sorted.sort((a, b) => (b.pages || 0) - (a.pages || 0));
    return sorted;
  }, [content, debouncedSearch, catFilter, formatFilter, sortBy]);

  const allFilteredSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));
  const someFilteredSelected = filtered.some((c) => selected.has(c.id));

  function toggleOne(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAllFiltered(checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const item of filtered) {
        if (checked) next.add(item.id);
        else next.delete(item.id);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelected(new Set());
  }

  function copyMaterialUrl(url: string) {
    void navigator.clipboard.writeText(url);
    const fmt = getDocumentFormat(url).toUpperCase();
    toast.success(`${fmt} material link copied to clipboard`);
  }

  function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        importContentJson(parsed);
      } catch {
        toast.error("Failed to parse JSON file.");
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsText(file);
  }

  const selectedIds = Array.from(selected);

  return (
    <div className="space-y-6">
      {/* Hidden file input for catalog import */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={handleFileImport}
      />

      {/* Hidden file input for direct file upload */}
      <input
        ref={directFileInputRef}
        type="file"
        accept={LIBRARY_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleStageFile(f);
        }}
      />

      {/* ── Top Executive Navy Banner with Direct Library Links ── */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="Live Sync Active with /library"
        eyebrowIcon={BookOpen}
        title="Library CMS Studio & Courseware Engine"
        description="Publish university textbooks, lecture slide presentations, and academic notes directly to Ethiopian students. Every upload is immediately available in the reading environment."
        badges={
          <span className="text-xs text-slate-300">
            PDF, slides, Word, sheets, text, images, audio &amp; video
          </span>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.open("/library", "_blank")}
              className="h-9 rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold backdrop-blur transition cursor-pointer"
            >
              <ExternalLink className="size-3.5 mr-1.5 text-sky-300" />
              Visit Student Library (/library)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => openQuickAction("uploadContent")}
              className="h-9 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus className="size-4 mr-1" />
              New Book / Courseware
            </Button>
          </>
        }
      />

      {/* ── CMS Drag & Drop Ingestion Studio ── */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleStageFile(f);
        }}
        className={cn(
          "admin-3d-card relative rounded-2xl border-2 border-dashed p-6 transition-all duration-200 bg-card",
          isDragOver
            ? "border-sky-500 bg-sky-500/5 scale-[1.005]"
            : "border-border hover:border-sky-500/40",
        )}
      >
        {!stagedFile ? (
          <div className="flex flex-col items-center justify-center text-center py-3">
            <div className="flex items-center gap-2 mb-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                <FileText className="size-5" />
              </span>
              <span className="flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <Presentation className="size-5" />
              </span>
              <span className="flex size-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                <FileText className="size-5" />
              </span>
            </div>

            <h3 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Drag &amp; Drop a study file, or Select File to Upload
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">
              Drop courseware files directly into the CMS studio. Every file is checked by its real
              contents, its length (pages, slides, sheets or minutes) is read from the file, and it
              syncs with /library. Programs, scripts and web pages are never accepted.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                onClick={() => directFileInputRef.current?.click()}
                className="bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold text-xs h-9 rounded-xl shadow-sm cursor-pointer"
              >
                <FileUp className="size-4 mr-1.5" />
                Select File from Computer
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => openQuickAction("uploadContent")}
                className="text-xs h-9 rounded-xl font-semibold border-border bg-card cursor-pointer"
              >
                <SlidersHorizontal className="size-3.5 mr-1.5 text-sky-600 dark:text-sky-400" />
                Detailed Upload Form
              </Button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              <span>PDF · PPT/PPTX · DOC/DOCX · EPUB</span>
              <span>·</span>
              <span>XLSX · XLS · CSV · TXT · MD</span>
              <span>·</span>
              <span>PNG · JPG · GIF · WebP</span>
              <span>·</span>
              <span>MP3 · M4A · WAV · MP4 · WebM</span>
              <span>·</span>
              <span>up to 50 MB</span>
            </div>
          </div>
        ) : (
          /* Staged Upload Quick CMS Panel */
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl font-bold text-[10px] border shadow-2xs",
                    specOf(stagedFormat)?.badgeClass ??
                      "bg-slate-100 text-slate-700 border-slate-300",
                  )}
                >
                  {extOf(stagedFile.name).toUpperCase().slice(0, 4)}
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-md">
                    {stagedFile.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {fileSizeLabel(stagedFile.size)} · Ready to ingest into student library
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStagedFile(null)}
                className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer self-end sm:self-auto"
              >
                <X className="size-3.5" /> Cancel
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-12 items-start">
              {/* Left Column: Thumbnail Studio & Live Cover Preview */}
              <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 flex flex-col items-center text-center space-y-3">
                <div className="flex items-center justify-between w-full">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Cover Thumbnail
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] px-1.5 py-0 font-semibold tracking-wide",
                      coverSourceType === "auto"
                        ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400",
                    )}
                  >
                    {coverSourceType === "auto" ? "Auto From File" : "Custom Upload"}
                  </Badge>
                </div>

                {/* 3D Book Cover / Thumbnail Preview Card */}
                <div className="relative w-28 sm:w-32 shadow-lg rounded-lg overflow-hidden transition-all">
                  {isGeneratingCover ? (
                    <div className="aspect-[2/3] w-full bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center gap-2 p-3 text-center rounded-lg border border-slate-200 dark:border-slate-700">
                      <Loader2 className="size-5 animate-spin text-indigo-600" />
                      <span className="text-[10px] text-slate-500 font-medium">
                        Extracting cover…
                      </span>
                    </div>
                  ) : (
                    <BookCover
                      short={stagedShort || "Course"}
                      name={stagedTitle || "Course Material"}
                      category={stagedCategory}
                      coverUrl={stagedCoverUrl}
                      size="md"
                    />
                  )}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[220px]">
                  {coverSourceType === "auto"
                    ? stagedFormat === "pdf"
                      ? "Extracted automatically from PDF Page 1 or generated syllabus cover."
                      : stagedFormat === "image"
                        ? "Scaled down from the image itself."
                        : stagedFormat === "video"
                          ? "Taken from a frame of the video."
                          : `Themed academic cover synthesized for ${(specOf(stagedFormat)?.label ?? stagedFormat).toUpperCase()}.`
                    : "Custom uploaded thumbnail cover."}
                </p>

                {/* Controls: Upload Custom OR Auto-Generate */}
                <div className="w-full space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => coverFileInputRef.current?.click()}
                      disabled={isGeneratingCover || isUploading}
                      className="h-8 text-xs font-semibold cursor-pointer border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                      title="Upload a custom cover image file"
                    >
                      <Camera className="size-3.5 mr-1 text-slate-500" />
                      Upload
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRegenerateCover}
                      disabled={isGeneratingCover || isUploading}
                      className="h-8 text-xs font-semibold cursor-pointer border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                      title="Regenerate thumbnail automatically from file and current title"
                    >
                      <RotateCcw className="size-3 mr-1 text-slate-500" />
                      Auto-gen
                    </Button>
                  </div>

                  {stagedCoverUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setStagedCoverUrl("");
                        setCoverSourceType("auto");
                      }}
                      className="text-[10px] text-slate-400 hover:text-rose-500 transition py-0.5 cursor-pointer"
                    >
                      Reset to default vector style
                    </button>
                  )}

                  <input
                    ref={coverFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCustomCoverUpload(f);
                    }}
                  />
                </div>
              </div>

              {/* Right Column: Course Metadata Fields */}
              <div className="md:col-span-8 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-xs font-semibold">Book / Courseware Title</Label>
                    <Input
                      value={stagedTitle}
                      onChange={(e) => setStagedTitle(e.target.value)}
                      placeholder="e.g. General Physics (Phys 1011)"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Short Label</Label>
                    <Input
                      value={stagedShort}
                      onChange={(e) => setStagedShort(e.target.value)}
                      placeholder="e.g. Physics"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Curriculum Category</Label>
                    <Select value={stagedCategory} onValueChange={setStagedCategory}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {categoryNames.map((c) => (
                          <SelectItem key={c} value={c} className="text-xs">
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-xs font-semibold">
                      {unitOf(stagedFormat) === "minutes"
                        ? "Length (minutes)"
                        : unitOf(stagedFormat).replace(/^./, (c) => c.toUpperCase())}
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      value={stagedPages}
                      onChange={(e) => setStagedPages(e.target.value)}
                      className="h-9 text-xs"
                    />
                    {stagedPagesNote && (
                      <p className="text-[11px] text-muted-foreground">{stagedPagesNote}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-xs font-semibold">Syllabus Overview / Notes</Label>
                    <Textarea
                      value={stagedDescription}
                      onChange={(e) => setStagedDescription(e.target.value)}
                      placeholder="Short summary for university students..."
                      rows={2}
                      className="text-xs resize-none"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 bg-slate-50 dark:bg-slate-800/50">
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Publish immediately to /library
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Students will see this material in the library catalog right now.
                      </p>
                    </div>
                    <Switch checked={stagedPublish} onCheckedChange={setStagedPublish} />
                  </div>
                </div>
              </div>
            </div>

            {isUploading && (
              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-xs text-slate-500 font-mono">
                  <span>Ingesting into CMS storage…</span>
                  <span>{uploadProgressPct}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-indigo-600 h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${uploadProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStagedFile(null)}
                disabled={isUploading}
                className="h-8 text-xs rounded-lg cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handlePublishStaged}
                disabled={isUploading}
                className="h-8 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-sm"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Publishing…
                  </>
                ) : (
                  <>
                    <Check className="size-3.5 mr-1.5" />
                    Publish to Student Library
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── Stats Cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Total Materials"
          value={content.length}
          sub={`${totalPagesCount.toLocaleString()} pages total`}
          icon={BookOpen}
          accent="blue"
        />
        <AdminKpiCard
          label="Published Active"
          value={publishedCount}
          sub="Live in /library"
          icon={Check}
          accent="emerald"
        />
        <AdminKpiCard
          label="PPT Slide Decks"
          value={materialStats.ppt}
          sub="Presentation format"
          icon={Presentation}
          accent="amber"
        />
        <AdminKpiCard
          label="PDF & Word DOCs"
          value={materialStats.pdf + materialStats.doc}
          sub={`${materialStats.pdf} PDF · ${materialStats.doc} DOC · ${materialStats.data + materialStats.media} other`}
          icon={FileText}
          accent="violet"
        />
      </div>

      {/* ── Main Controls & Toolbar ── */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Search */}
        <div className="relative w-full sm:max-w-xs">
          {isSearchPending ? (
            <Loader2 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-sky-500" />
          ) : (
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          )}
          <Input
            type="search"
            aria-label="Search library items"
            aria-busy={isSearchPending}
            placeholder="Search title, code, format, category…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && search) {
                e.preventDefault();
                setSearch("");
              }
            }}
            className="pl-9 pr-8 bg-card border-border h-9 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Clear search"
              title="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Action buttons & View toggles */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Sort By */}
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
            <SelectTrigger
              className="w-[165px] bg-card border-border h-9 text-xs"
              aria-label="Sort books"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent" className="text-xs">
                <Clock className="size-3.5 inline mr-1" /> Recently added
              </SelectItem>
              <SelectItem value="name" className="text-xs">
                <ArrowDownAZ className="size-3.5 inline mr-1" /> Name (A–Z)
              </SelectItem>
              <SelectItem value="students" className="text-xs">
                <Users className="size-3.5 inline mr-1" /> Most students
              </SelectItem>
              <SelectItem value="pages" className="text-xs">
                <FileText className="size-3.5 inline mr-1" /> Most pages
              </SelectItem>
            </SelectContent>
          </Select>

          {/* View mode toggle */}
          <div className="flex rounded-xl border border-border bg-card h-9 p-0.5">
            <button
              type="button"
              title="Table view"
              onClick={() => setViewMode("table")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition cursor-pointer focus-visible:rounded-lg",
                viewMode === "table"
                  ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-muted",
              )}
            >
              <Table2 className="size-3.5" /> Table
            </button>
            <button
              type="button"
              title="Grid view"
              onClick={() => setViewMode("grid")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition cursor-pointer focus-visible:rounded-lg",
                viewMode === "grid"
                  ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-muted",
              )}
            >
              <LayoutGrid className="size-3.5" /> Grid
            </button>
          </div>

          {/* Catalog Data Transfer (Export / Import) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 border-border bg-card text-xs font-semibold cursor-pointer rounded-xl"
              >
                <Download className="size-3.5 text-sky-600 dark:text-sky-400" />
                Backup JSON
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={exportContentJson} className="text-xs">
                <Download className="mr-2 size-3.5" />
                Export catalog as JSON
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="text-xs">
                <Upload className="mr-2 size-3.5" />
                Import books from JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Primary Create Button */}
          <Button
            size="sm"
            className="h-9 gap-1.5 shadow-sm text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white rounded-xl cursor-pointer"
            onClick={() => openQuickAction("uploadContent")}
          >
            <Plus className="size-4" />
            Add Material
          </Button>
        </div>
      </div>

      {/* ── Format Tabs & Category Pills ── */}
      <div className="admin-3d-card flex flex-col gap-2.5 rounded-2xl bg-card p-3.5">
        {/* Format Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
            Format:
          </span>
          {[
            {
              id: "all",
              label: `All (${content.length})`,
              bg: "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs",
            },
            { id: "pdf", label: `PDF (${materialStats.pdf})`, bg: "bg-rose-600 text-white" },
            {
              id: "ppt",
              label: `PPT Slides (${materialStats.ppt})`,
              bg: "bg-amber-600 text-white",
            },
            { id: "doc", label: `Word DOC (${materialStats.doc})`, bg: "bg-blue-600 text-white" },
            {
              id: "data",
              label: `Sheets & Text (${materialStats.data})`,
              bg: "bg-emerald-600 text-white",
            },
            {
              id: "media",
              label: `Images, Audio & Video (${materialStats.media})`,
              bg: "bg-indigo-600 text-white",
            },
            {
              id: "published",
              label: `Published (${publishedCount})`,
              bg: "bg-emerald-600 text-white",
            },
            { id: "draft", label: `Drafts (${draftCount})`, bg: "bg-slate-700 text-white" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFormatFilter(tab.id as FormatFilter)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer focus-visible:rounded-lg",
                formatFilter === tab.id
                  ? tab.bg
                  : "text-slate-600 dark:text-slate-300 hover:bg-muted",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
            Category:
          </span>
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCatFilter(c)}
              className={cn(
                "rounded-lg px-2.5 py-0.5 text-xs font-medium transition cursor-pointer focus-visible:rounded-lg",
                catFilter === c
                  ? "bg-[#0e1d38] dark:bg-sky-600 text-white shadow-xs font-semibold"
                  : "text-slate-600 dark:text-slate-300 hover:bg-muted",
              )}
            >
              {c}
            </button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 text-[11px] px-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            onClick={() => setAddingCategory(true)}
            title="Create a new course category"
          >
            <FolderPlus className="size-3 mr-1" /> New Category
          </Button>
        </div>
      </div>

      {/* ── Bulk Actions Floating Footer Toolbar ── */}
      {selected.size > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-sky-500/40 bg-card/95 backdrop-blur-md p-3.5 shadow-2xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-full bg-sky-600 text-[11px] font-bold text-white tabular-nums">
              {selected.size}
            </span>
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              materials selected
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearSelection}
              className="h-7 text-xs text-sky-700 hover:bg-sky-500/10 dark:text-sky-300 cursor-pointer"
            >
              Clear selection
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs font-semibold border-border bg-card cursor-pointer"
              onClick={() => bulkSetContentPublished(selectedIds, true)}
            >
              <Check className="size-3.5 mr-1 text-emerald-600" />
              Publish in Library
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs font-semibold border-border bg-card cursor-pointer"
              onClick={() => bulkSetContentPublished(selectedIds, false)}
            >
              Hide from Library
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-semibold border-border bg-card cursor-pointer"
                >
                  Set Category
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {categoryNames.map((cat) => (
                  <DropdownMenuItem
                    key={cat}
                    onClick={() => bulkSetContentCategory(selectedIds, cat)}
                    className="text-xs"
                  >
                    {cat}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="h-8 text-xs font-semibold cursor-pointer"
              onClick={() => setBulkDeleteOpen(true)}
            >
              <Trash2 className="size-3.5 mr-1" />
              Delete ({selected.size})
            </Button>
          </div>
        </div>
      )}

      {/* ── Content Presentation Canvas (Table or Grid) ── */}
      {filtered.length === 0 ? (
        <AdminEmptyState
          icon={BookOpen}
          title="No materials found"
          description={
            search || formatFilter !== "all" || catFilter !== "All"
              ? "Try adjusting your filters or search terms."
              : "Drag and drop a PDF, PPT, or DOC into the dropzone above to publish your first material."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  setSearch("");
                  setFormatFilter("all");
                  setCatFilter("All");
                }}
              >
                Reset filters
              </Button>
              <Button
                size="sm"
                className="bg-gradient-to-r from-sky-600 to-blue-600 text-white cursor-pointer"
                onClick={() => directFileInputRef.current?.click()}
              >
                Upload File
              </Button>
            </div>
          }
        />
      ) : viewMode === "grid" ? (
        /* GRID VIEW */
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((item) => {
            const libBook = libraryBookMap.get(item.id);
            const short =
              item.short ||
              libBook?.short ||
              item.name.split("(")[0].trim().split(" ").pop() ||
              item.name;
            const previewCoverUrl = item.coverUrl !== undefined ? item.coverUrl : libBook?.coverUrl;
            const fmt = getDocumentFormat(item.pdfUrl);

            return (
              <div
                key={item.id}
                className="admin-3d-card admin-3d-card-hover group relative flex flex-col justify-between rounded-2xl bg-card p-3"
              >
                <Checkbox
                  checked={selected.has(item.id)}
                  onCheckedChange={(v) => toggleOne(item.id, v === true)}
                  aria-label={`Select ${item.name}`}
                  className="absolute left-4 top-4 z-10 bg-card/95 shadow-xs"
                />

                <div className="absolute right-4 top-4 z-10">
                  <ContentRowActions
                    item={item}
                    onEdit={() => openEdit({ type: "content", item })}
                    onDuplicate={duplicateContent}
                    onCopyMaterialUrl={copyMaterialUrl}
                    onDelete={setPendingDelete}
                    trigger={
                      <Button
                        variant="secondary"
                        size="icon"
                        className="size-7 bg-card/90 shadow-xs backdrop-blur cursor-pointer"
                        aria-label={`Actions for ${item.name}`}
                      >
                        <MoreHorizontal className="size-3.5" />
                      </Button>
                    }
                  />
                </div>

                <div>
                  <div className="relative">
                    <button
                      type="button"
                      className="block w-full cursor-pointer"
                      onClick={() => openEdit({ type: "content", item })}
                    >
                      <BookCover
                        id={item.id}
                        short={short}
                        name={item.name}
                        size="md"
                        coverUrl={previewCoverUrl}
                        category={item.category}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openQuickCoverPicker(item.id);
                      }}
                      disabled={updatingCoverId === item.id}
                      aria-label={`Change cover for ${item.name}`}
                      title="Update book cover thumbnail"
                      className="absolute bottom-2 right-2 flex size-7 items-center justify-center rounded-full border border-white/25 bg-[#0b1f3f]/85 text-white shadow-md backdrop-blur-xs transition hover:bg-[#ea580c] cursor-pointer disabled:opacity-60"
                    >
                      {updatingCoverId === item.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Camera className="size-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    className="mt-2.5 line-clamp-2 text-left text-xs font-bold text-slate-900 dark:text-white hover:underline cursor-pointer"
                    onClick={() => openEdit({ type: "content", item })}
                  >
                    {item.name}
                  </button>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <CategoryBadge category={item.category} categories={allCategories} />
                    {item.pdfUrl && <MaterialFormatBadge url={item.pdfUrl} />}
                  </div>

                  <p className="mt-1 text-[10px] text-slate-400">
                    {item.pages != null ? lengthLabel(fmt, item.pages) : "—"} · {item.students}{" "}
                    students
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2">
                  <div className="flex items-center gap-1.5">
                    <Switch
                      checked={item.published}
                      onCheckedChange={() => toggleContentPublished(item.id)}
                      title={item.published ? "Live in /library" : "Hidden draft"}
                    />
                    <span className="text-[10px] font-semibold text-slate-500">
                      {item.published ? (
                        <span className="text-emerald-600 font-bold">Live</span>
                      ) : (
                        <span className="text-slate-400">Draft</span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {item.pdfUrl && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                        aria-label={`Download ${item.name}`}
                        title="Download file"
                        onClick={() => downloadMediaFile(item.pdfUrl, item.name)}
                      >
                        <Download className="size-3" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      aria-label={`Preview ${item.name}`}
                      title="Preview in Student Reader"
                      onClick={() => window.open(`/library/read/${item.id}`, "_blank")}
                    >
                      <ExternalLink className="size-3" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="admin-3d-card rounded-2xl bg-card overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50 text-xs">
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={
                      allFilteredSelected ? true : someFilteredSelected ? "indeterminate" : false
                    }
                    onCheckedChange={(v) => toggleAllFiltered(v === true)}
                    aria-label="Select all"
                  />
                </TableHead>
                <TableHead className="min-w-[280px]">Material Title & Format</TableHead>
                <TableHead className="w-32">Format</TableHead>
                <TableHead className="w-32">Category</TableHead>
                <TableHead className="w-28">Length</TableHead>
                <TableHead className="w-24">Students</TableHead>
                <TableHead className="w-28 text-center">Status (/library)</TableHead>
                <TableHead className="w-32 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {filtered.map((item) => {
                const libBook = libraryBookMap.get(item.id);
                const short =
                  item.short ||
                  libBook?.short ||
                  item.name.split("(")[0].trim().split(" ").pop() ||
                  item.name;
                const previewCoverUrl =
                  item.coverUrl !== undefined ? item.coverUrl : libBook?.coverUrl;
                const fmt = getDocumentFormat(item.pdfUrl);

                return (
                  <TableRow
                    key={item.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition group"
                  >
                    <TableCell>
                      <Checkbox
                        checked={selected.has(item.id)}
                        onCheckedChange={(v) => toggleOne(item.id, v === true)}
                        aria-label={`Select ${item.name}`}
                      />
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="w-9 shrink-0 cursor-pointer"
                          onClick={() => openEdit({ type: "content", item })}
                        >
                          <BookCover
                            id={item.id}
                            short={short}
                            name={item.name}
                            size="sm"
                            coverUrl={previewCoverUrl}
                            category={item.category}
                          />
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            className="font-bold text-slate-900 dark:text-white hover:underline text-left truncate block max-w-sm cursor-pointer"
                            onClick={() => openEdit({ type: "content", item })}
                          >
                            {item.name}
                          </button>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                            <span className="font-mono">{item.short || item.id}</span>
                            <span>·</span>
                            <span>{item.pages != null ? lengthLabel(fmt, item.pages) : "—"}</span>
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      <MaterialFormatBadge url={item.pdfUrl} />
                    </TableCell>

                    <TableCell>
                      <CategoryBadge category={item.category} categories={allCategories} />
                    </TableCell>

                    <TableCell>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {item.pages != null ? lengthLabel(fmt, item.pages) : "—"}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {unitOf(fmt) === "minutes"
                          ? "runtime"
                          : `~${Math.round((item.pages || 60) * 1.5)} min read`}
                      </div>
                    </TableCell>

                    <TableCell>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {item.students}
                      </span>
                    </TableCell>

                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Switch
                          checked={item.published}
                          onCheckedChange={() => toggleContentPublished(item.id)}
                          title={item.published ? "Active in /library" : "Hidden draft"}
                        />
                        <span className="text-[11px] font-semibold">
                          {item.published ? (
                            <span className="text-emerald-600 font-bold">Published</span>
                          ) : (
                            <span className="text-slate-400">Draft</span>
                          )}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-slate-400 hover:text-[#ea580c] dark:hover:text-orange-400 cursor-pointer"
                          aria-label={`Change cover for ${item.name}`}
                          title="Update cover thumbnail"
                          disabled={updatingCoverId === item.id}
                          onClick={() => openQuickCoverPicker(item.id)}
                        >
                          {updatingCoverId === item.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Camera className="size-3.5" />
                          )}
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                          aria-label={`Preview ${item.name}`}
                          title="Preview in Student Reader (/library)"
                          onClick={() => window.open(`/library/read/${item.id}`, "_blank")}
                        >
                          <Eye className="size-3.5" />
                        </Button>

                        {item.pdfUrl && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                            aria-label={`Download ${item.name}`}
                            title="Download file"
                            onClick={() => downloadMediaFile(item.pdfUrl, item.name)}
                          >
                            <Download className="size-3.5" />
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          aria-label={`Edit ${item.name}`}
                          title="Edit material details"
                          onClick={() => openEdit({ type: "content", item })}
                        >
                          <Pencil className="size-3.5" />
                        </Button>

                        <ContentRowActions
                          item={item}
                          onEdit={() => openEdit({ type: "content", item })}
                          onDuplicate={duplicateContent}
                          onCopyMaterialUrl={copyMaterialUrl}
                          onDelete={setPendingDelete}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Hidden quick-cover image picker shared by grid cards & table rows */}
      <input
        ref={quickCoverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleQuickCoverUpdate(e.target.files?.[0])}
      />

      {/* ── Single Delete Confirmation Dialog ── */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this courseware material?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <strong className="text-slate-900 dark:text-white">{pendingDelete?.name}</strong>?
              This material will be permanently removed from the student library catalog and reader.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  deleteContent(pendingDelete.id);
                  setSelected((prev) => {
                    if (!prev.has(pendingDelete.id)) return prev;
                    const next = new Set(prev);
                    next.delete(pendingDelete.id);
                    return next;
                  });
                  setPendingDelete(null);
                }
              }}
            >
              Delete Material
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Bulk Delete Confirmation Dialog ── */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selected.size} selected materials?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all {selected.size} selected books from the student
              library. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={() => {
                bulkDeleteContent(selectedIds);
                clearSelection();
                setBulkDeleteOpen(false);
              }}
            >
              Delete Selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Add Category Dialog ── */}
      <CategoryDialog
        state={addingCategory ? { mode: "create" } : null}
        onClose={() => setAddingCategory(false)}
        onCreate={(data) => {
          const res = addCategory(data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Category "${data.name}" added`);
          return true;
        }}
      />
    </div>
  );
}

function ContentRowActions({
  item,
  onEdit,
  onDuplicate,
  onCopyMaterialUrl,
  onDelete,
  trigger,
}: {
  item: AdminContent;
  onEdit: () => void;
  onDuplicate: (id: string) => void;
  onCopyMaterialUrl: (url: string) => void;
  onDelete: (item: AdminContent) => void;
  trigger?: ReactNode;
}) {
  const formatLabel = item.pdfUrl ? getDocumentFormat(item.pdfUrl).toUpperCase() : "";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ?? (
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0 cursor-pointer"
            aria-label={`More actions for ${item.name}`}
          >
            <MoreHorizontal className="size-3.5" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 text-xs">
        <DropdownMenuItem onClick={onEdit} className="text-xs cursor-pointer">
          <Pencil className="mr-2 size-3.5" />
          Edit details & media
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onDuplicate(item.id)} className="text-xs cursor-pointer">
          <Copy className="mr-2 size-3.5" />
          Duplicate material
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => window.open(`/library/read/${item.id}`, "_blank")}
          className="text-xs text-emerald-600 font-semibold cursor-pointer"
        >
          <Eye className="mr-2 size-3.5" />
          Read in Library
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {item.pdfUrl && (
          <>
            <DropdownMenuItem
              onClick={() => downloadMediaFile(item.pdfUrl, item.name)}
              className="text-xs cursor-pointer"
            >
              <Download className="mr-2 size-3.5 text-indigo-600" />
              Download file ({formatLabel})
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onCopyMaterialUrl(item.pdfUrl)}
              className="text-xs cursor-pointer"
            >
              <Copy className="mr-2 size-3.5 text-slate-400" />
              Copy material link
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive text-xs cursor-pointer"
          onClick={() => onDelete(item)}
        >
          <Trash2 className="mr-2 size-3.5" />
          Delete material
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MaterialFormatBadge({ url }: { url: string }) {
  const fmt = getDocumentFormat(url);
  switch (fmt) {
    case "pdf":
      return (
        <Badge
          variant="outline"
          className="border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10px] font-bold gap-1 px-1.5 py-0"
        >
          <FileText className="size-2.5" /> PDF
        </Badge>
      );
    case "ppt":
      return (
        <Badge
          variant="outline"
          className="border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-bold gap-1 px-1.5 py-0"
        >
          <Presentation className="size-2.5" /> PPT Slides
        </Badge>
      );
    case "doc":
      return (
        <Badge
          variant="outline"
          className="border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[10px] font-bold gap-1 px-1.5 py-0"
        >
          <FileText className="size-2.5" /> Word DOC
        </Badge>
      );
    case "epub":
      return (
        <Badge
          variant="outline"
          className="border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold gap-1 px-1.5 py-0"
        >
          <FileText className="size-2.5" /> EPUB
        </Badge>
      );
    case "sheet":
    case "text":
    case "image":
    case "audio":
    case "video": {
      const spec = specOf(fmt)!;
      return (
        <Badge
          variant="outline"
          className={cn("text-[10px] font-bold gap-1 px-1.5 py-0", spec.badgeClass)}
        >
          <FileText className="size-2.5" /> {spec.label}
        </Badge>
      );
    }
    default:
      return (
        <Badge
          variant="outline"
          className="border-border bg-muted text-slate-700 dark:text-slate-300 text-[10px] font-bold gap-1 px-1.5 py-0"
        >
          <FileText className="size-2.5" /> Doc
        </Badge>
      );
  }
}

function CategoryBadge({
  category,
  categories,
}: {
  category: string;
  categories: Parameters<typeof categoryBadgeClass>[1];
}) {
  return (
    <Badge
      variant="secondary"
      className={cn("whitespace-nowrap text-[10px]", categoryBadgeClass(category, categories))}
    >
      {category}
    </Badge>
  );
}
