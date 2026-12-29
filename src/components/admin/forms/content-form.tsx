import {
  BookOpen,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { CategoryDialog } from "@/components/admin/category-dialog";
import { FormField } from "@/components/admin/forms/field";
import { DocumentUploadField, ImageUploadField } from "@/components/admin/forms/media-upload";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useCategories } from "@/hooks/use-categories";
import type { AdminContent } from "@/lib/admin-types";
import { lengthLabel, unitOf } from "@/lib/library-upload";
import { getDocumentFormat, saveLocalFileDurable } from "@/lib/media-store";
import { formatPdfBytes, getPdfAssetByUrl, PDF_ASSETS } from "@/lib/pdf-catalog";
import { generateThumbnailFromFile, renderAcademicCoverCanvas } from "@/lib/thumbnail-generator";
import { cn } from "@/lib/utils";

export type ContentFormData = {
  name: string;
  short: string;
  students: string;
  pages: string;
  category: string;
  description: string;
  pdfUrl: string;
  coverUrl: string;
  synced: boolean;
  published: boolean;
};

const emptyContent: ContentFormData = {
  name: "",
  short: "",
  students: "0",
  pages: "180",
  category: "Common",
  description: "",
  pdfUrl: "/pdfs/sample-textbook.pdf",
  coverUrl: "",
  synced: true,
  published: true,
};

type ActiveTab = "details" | "media" | "status";

export function ContentForm({
  bookId,
  initial,
  onSubmit,
  onCancel,
  submitLabel = "Save",
}: {
  bookId?: string;
  initial?: Partial<ContentFormData>;
  onSubmit: (data: ContentFormData) => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const { categoryNames, addCategory } = useCategories();
  const [form, setForm] = useState<ContentFormData>(() => ({ ...emptyContent, ...initial }));

  const [activeTab, setActiveTab] = useState<ActiveTab>("details");
  const [addingCategory, setAddingCategory] = useState(false);

  const categories =
    form.category && !categoryNames.includes(form.category)
      ? [form.category, ...categoryNames]
      : categoryNames;

  useEffect(() => {
    if (initial) {
      setForm({ ...emptyContent, ...initial });
    }
  }, [initial]);

  const set = (key: keyof ContentFormData, value: unknown) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!form.name.trim()) {
            setActiveTab("details");
            toast.error("Book title is required");
            requestAnimationFrame(() => document.getElementById("content-name")?.focus());
            return;
          }
          const pagesNum = Number(form.pages);
          if (!Number.isFinite(pagesNum) || !Number.isInteger(pagesNum) || pagesNum < 1) {
            setActiveTab("details");
            toast.error("Enter a positive whole number for length");
            requestAnimationFrame(() => document.getElementById("content-pages")?.focus());
            return;
          }
          onSubmit(form);
        }}
        className="space-y-5"
      >
        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50/50 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors",
              activeTab === "details"
                ? "bg-white text-brand-navy shadow-xs"
                : "text-slate-500 hover:text-slate-900",
            )}
          >
            <BookOpen className="size-3.5" />
            Details
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("media")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors",
              activeTab === "media"
                ? "bg-white text-brand-navy shadow-xs"
                : "text-slate-500 hover:text-slate-900",
            )}
          >
            <ImageIcon className="size-3.5" />
            Materials & Cover
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("status")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors",
              activeTab === "status"
                ? "bg-white text-brand-navy shadow-xs"
                : "text-slate-500 hover:text-slate-900",
            )}
          >
            <SlidersHorizontal className="size-3.5" />
            Visibility
          </button>
        </div>

        {/* TAB 1: BOOK DETAILS */}
        {activeTab === "details" && (
          <div className="grid gap-4 animate-in fade-in-50 duration-200">
            <FormField
              label="Book title"
              id="content-name"
              value={form.name}
              onChange={(v) => set("name", v)}
              placeholder="e.g. General Physics (Phys 1011)"
              required
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                label="Short code / display label"
                id="content-short"
                value={form.short}
                onChange={(v) => set("short", v)}
                placeholder="e.g. Physics"
              />
              <div className="grid gap-1.5">
                <Label htmlFor="content-category">Curriculum category</Label>
                <div className="flex gap-1.5">
                  <Select
                    value={form.category}
                    onValueChange={(v) => {
                      if (v) set("category", v);
                    }}
                  >
                    <SelectTrigger id="content-category" className="min-w-0 flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="shrink-0"
                    title="Add a new category"
                    onClick={() => setAddingCategory(true)}
                  >
                    <FolderPlus className="size-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="content-description">Description & course overview</Label>
              <Textarea
                id="content-description"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Key concepts covered, learning goals, MoE exit exam syllabus topics…"
                rows={3}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                label={
                  unitOf(getDocumentFormat(form.pdfUrl)) === "minutes"
                    ? "Length (minutes)"
                    : `Total ${unitOf(getDocumentFormat(form.pdfUrl))}`
                }
                id="content-pages"
                type="number"
                value={form.pages}
                onChange={(v) => set("pages", v)}
              />
              <FormField
                label="Active students"
                id="content-students"
                value={form.students}
                onChange={(v) => set("students", v)}
                placeholder="e.g. 2.4k"
              />
            </div>
          </div>
        )}

        {/* TAB 2: MEDIA & PDF */}
        {activeTab === "media" && (
          <div className="grid gap-4 animate-in fade-in-50 duration-200">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              <div className="md:col-span-2 space-y-4">
                <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <Label className="flex items-center gap-1.5 text-xs font-semibold text-brand-navy">
                    <FileText className="size-3.5 text-brand-gold" />
                    Quick Select Bundled PDF (`/public/pdfs`)
                  </Label>
                  <Select
                    value={(() => {
                      const matched = getPdfAssetByUrl(form.pdfUrl);
                      return matched ? matched.pdfUrl : "custom";
                    })()}
                    onValueChange={(val) => {
                      if (val === "custom") return;
                      const asset = getPdfAssetByUrl(val);
                      set("pdfUrl", val);
                      if (asset) {
                        set("pages", String(asset.pages));
                        toast.success(`Attached "${asset.filename}" (${asset.pages} pages)`);
                      }
                    }}
                  >
                    <SelectTrigger className="bg-white text-xs">
                      <SelectValue placeholder="Choose a bundled course PDF or upload below…" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      <SelectItem value="custom" className="text-xs text-slate-500">
                        Custom URL / uploaded file ({form.pdfUrl || "none"})
                      </SelectItem>
                      {PDF_ASSETS.filter((asset) => !asset.withheld).map((asset) => (
                        <SelectItem key={asset.bookId} value={asset.pdfUrl} className="text-xs">
                          {asset.filename} · {asset.pages} pp ({formatPdfBytes(asset.bytes)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {form.pdfUrl === "/pdfs/sample-textbook.pdf" && (
                    <p className="rounded-md border border-amber-300/70 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                      Placeholder file — students will see “Coming soon” until you choose a bundled
                      PDF or upload a real file below.
                    </p>
                  )}
                </div>

                <DocumentUploadField
                  label="Course Study Material (document, sheet, image, audio or video)"
                  value={form.pdfUrl}
                  onChange={(v) => set("pdfUrl", v)}
                  onFileProcessed={async (file, _pointer, meta) => {
                    // Use the real length read from the file instead of the 180-page default.
                    if (meta.pages != null) {
                      set("pages", String(meta.pages));
                      toast.info(
                        `${meta.pagesEstimated ? "About " : ""}${meta.pages} ${meta.pages === 1 ? meta.pagesKind.replace(/s$/, "") : meta.pagesKind} detected in the file`,
                        meta.detail ? { description: meta.detail } : undefined,
                      );
                    }
                    if (!form.coverUrl) {
                      try {
                        const thumb = await generateThumbnailFromFile(file, {
                          title: form.name || file.name,
                          category: form.category,
                        });
                        const saved = await saveLocalFileDurable("img", thumb);
                        if (saved.ok) {
                          setForm((prev) =>
                            prev.coverUrl ? prev : { ...prev, coverUrl: saved.pointer },
                          );
                          toast.success("Thumbnail automatically generated from file!");
                        } else {
                          toast.error(saved.error);
                        }
                      } catch (err) {
                        console.warn("Auto-thumbnail generation error:", err);
                      }
                    }
                  }}
                />
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Book / Course Cover Thumbnail</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-xs text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 gap-1 px-2 font-medium"
                      onClick={async () => {
                        try {
                          const generated = renderAcademicCoverCanvas(
                            form.name || "Higher Education Courseware",
                            form.category || "Common",
                            getDocumentFormat(form.pdfUrl),
                          );
                          const saved = await saveLocalFileDurable("img", generated);
                          if (saved.ok) {
                            setForm((prev) => ({ ...prev, coverUrl: saved.pointer }));
                            toast.success("Academic cover thumbnail generated!");
                          } else {
                            toast.error(saved.error);
                          }
                        } catch {
                          toast.error("Could not synthesize cover thumbnail");
                        }
                      }}
                    >
                      <Sparkles className="size-3 text-amber-500" />
                      Auto-generate from title
                    </Button>
                  </div>
                  <ImageUploadField
                    label=""
                    value={form.coverUrl}
                    onChange={(v) => set("coverUrl", v)}
                    maxDim={600}
                    hint="Upload a custom cover image, or auto-generate from file above."
                    previewClassName="aspect-[2/3] h-20 w-auto"
                  />
                </div>
              </div>

              {/* Live Preview */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center">
                <p className="text-[11px] font-semibold text-slate-600 mb-2">
                  Student Library Preview
                </p>
                <div className="mx-auto w-24">
                  <BookCover
                    id={bookId}
                    short={form.short || "Book"}
                    name={form.name || "Untitled Textbook"}
                    category={form.category}
                    coverUrl={form.coverUrl}
                    size="md"
                  />
                </div>
                <p className="mt-2 text-xs font-semibold text-brand-navy truncate">
                  {form.name || "Book Title"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {lengthLabel(getDocumentFormat(form.pdfUrl), Number(form.pages) || 0)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: STATUS & VISIBILITY */}
        {activeTab === "status" && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div className="rounded-lg border p-3.5 space-y-3 bg-white">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="content-published" className="font-semibold text-brand-navy">
                    Published in Student Library
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    When active, university students can access this material and earn XP.
                  </p>
                </div>
                <Switch
                  id="content-published"
                  checked={form.published}
                  onCheckedChange={(v) => set("published", v)}
                />
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <p className="text-[11px] text-slate-400">
            {lengthLabel(getDocumentFormat(form.pdfUrl), Number(form.pages) || 0)}
          </p>
          <div className="flex gap-2">
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button type="submit">{submitLabel}</Button>
          </div>
        </div>
      </form>

      <CategoryDialog
        state={addingCategory ? { mode: "create" } : null}
        onClose={() => setAddingCategory(false)}
        onCreate={(data) => {
          const res = addCategory(data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          set("category", data.name);
          toast.success(`Category "${data.name}" added`);
          return true;
        }}
      />
    </>
  );
}

export function contentToForm(item: AdminContent): ContentFormData {
  return {
    name: item.name,
    short: item.short ?? "",
    students: item.students,
    pages: String(item.pages ?? 180),
    category: item.category ?? "Common",
    description: item.description ?? "",
    pdfUrl: item.pdfUrl ?? "/pdfs/sample-textbook.pdf",
    coverUrl: item.coverUrl ?? "",
    synced: item.synced ?? true,
    published: item.published ?? true,
  };
}

export function formToContent(
  data: ContentFormData,
  id?: string,
): Omit<AdminContent, "id"> & { id?: string } {
  const name = data.name.trim();
  const short = data.short.trim() || name.split(" ")[0];
  const pagesCount = Math.max(1, parseInt(data.pages, 10) || 1);

  return {
    id,
    name,
    short,
    students: data.students,
    pages: pagesCount,
    category: data.category,
    description: data.description,
    pdfUrl: data.pdfUrl,
    coverUrl: data.coverUrl.trim() || undefined,
    synced: data.synced ?? true,
    published: data.published,
  };
}
