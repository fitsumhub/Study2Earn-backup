import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Eye,
  EyeOff,
  FolderTree,
  MoveDown,
  MoveUp,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { CategoryDialog, type CategoryDialogState } from "@/components/admin/category-dialog";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useCategories } from "@/hooks/use-categories";
import { CATEGORY_COLORS, type BookCategory } from "@/lib/category-store";
import { isBookAvailable } from "@/lib/library-store";
import { cn } from "@/lib/utils";

type EditState = CategoryDialogState;
type StatusFilter = "all" | "active" | "empty" | "hidden";

type CategoryStats = {
  total: number;
  published: number;
  readable: number;
  draft: number;
};

export function CategoriesSection({ admin }: { admin: AdminDashboardState }) {
  const {
    categories,
    visibleCategories,
    addCategory,
    updateCategory,
    deleteCategory,
    moveCategory,
    toggleCategoryVisible,
    resetToDefaults,
  } = useCategories();
  const [editState, setEditState] = useState<EditState>(null);
  const [pendingDelete, setPendingDelete] = useState<BookCategory | null>(null);
  const [reassignTarget, setReassignTarget] = useState<string>("__keep__");
  const [resetOpen, setResetOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const statsByName = useMemo(() => {
    const map: Record<string, CategoryStats> = {};
    for (const item of admin.content) {
      const bucket = map[item.category] ?? { total: 0, published: 0, readable: 0, draft: 0 };
      bucket.total += 1;
      if (item.published) {
        bucket.published += 1;
        if (isBookAvailable({ id: item.id, pdfUrl: item.pdfUrl })) {
          bucket.readable += 1;
        }
      } else {
        bucket.draft += 1;
      }
      map[item.category] = bucket;
    }
    return map;
  }, [admin.content]);

  const definedNames = useMemo(() => new Set(categories.map((c) => c.name)), [categories]);

  const orphanLabels = useMemo(() => {
    return Object.entries(statsByName)
      .filter(([name]) => name.trim() && !definedNames.has(name))
      .map(([name, st]) => ({ name, ...st }));
  }, [statsByName, definedNames]);

  const totals = useMemo(() => {
    let published = 0;
    let readable = 0;
    for (const item of admin.content) {
      if (item.published) {
        published += 1;
        if (isBookAvailable({ id: item.id, pdfUrl: item.pdfUrl })) readable += 1;
      }
    }
    return {
      published,
      readable,
      empty: categories.filter((c) => !(statsByName[c.name]?.total ?? 0)).length,
      hidden: categories.filter((c) => c.visible === false).length,
    };
  }, [admin.content, categories, statsByName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((cat) => {
      const st = statsByName[cat.name] ?? { total: 0, published: 0, readable: 0, draft: 0 };
      if (statusFilter === "active" && st.total === 0) return false;
      if (statusFilter === "empty" && st.total > 0) return false;
      if (statusFilter === "hidden" && cat.visible !== false) return false;
      if (!q) return true;
      return (
        cat.name.toLowerCase().includes(q) || (cat.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [categories, search, statusFilter, statsByName]);

  const deleteCount = pendingDelete ? (statsByName[pendingDelete.name]?.total ?? 0) : 0;
  const reassignOptions = pendingDelete ? categories.filter((c) => c.id !== pendingDelete.id) : [];

  function openDelete(cat: BookCategory) {
    setReassignTarget("__keep__");
    setPendingDelete(cat);
  }

  function handleDelete() {
    if (!pendingDelete) return;
    const ids = admin.content.filter((b) => b.category === pendingDelete.name).map((b) => b.id);
    if (ids.length > 0 && reassignTarget !== "__keep__") {
      admin.bulkSetContentCategory(ids, reassignTarget);
    }
    deleteCategory(pendingDelete.id);
    toast.success(
      ids.length > 0 && reassignTarget !== "__keep__"
        ? `Deleted "${pendingDelete.name}" and moved ${ids.length} book${ids.length !== 1 ? "s" : ""} to "${reassignTarget}"`
        : `Category "${pendingDelete.name}" deleted`,
    );
    setPendingDelete(null);
    setReassignTarget("__keep__");
  }

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Live Sync With /library"
        eyebrowIcon={FolderTree}
        title="Library Categories & Book Tracks"
        description="Manage the filter bar order, colors, visibility, and track names students use on /library. Renaming a track automatically moves all assigned books."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              asChild
            >
              <a href="/library" target="_blank" rel="noopener noreferrer" className="gap-2">
                <ArrowUpRight className="size-3.5" />
                View /library
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={() => setResetOpen(true)}
            >
              <RotateCcw className="size-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
              onClick={() => setEditState({ mode: "create" })}
            >
              <Plus className="size-4" />
              Add category
            </Button>
          </div>
        }
      />

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="Visible tracks"
          value={`${visibleCategories.length}/${categories.length}`}
          sub="Shown in /library filter bar"
          icon={FolderTree}
          accent="blue"
        />
        <AdminKpiCard
          label="Published books"
          value={totals.published}
          sub={`${totals.readable} readable with files`}
          icon={BookOpen}
          accent="emerald"
        />
        <AdminKpiCard
          label="Empty tracks"
          value={totals.empty}
          sub="Tracks awaiting uploads"
          icon={FolderTree}
          accent="amber"
        />
        <AdminKpiCard
          label="Hidden / Orphaned"
          value={`${totals.hidden} / ${orphanLabels.length}`}
          sub="Hidden pills · unmatched labels"
          icon={AlertTriangle}
          accent={orphanLabels.length > 0 ? "amber" : "violet"}
        />
      </div>

      {/* Live /library filter bar preview */}
      <Card className="admin-3d-card rounded-2xl bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-base text-slate-900 dark:text-white">
                Student Filter Bar Preview
              </CardTitle>
              <CardDescription>
                Exact order, color dots, and published counts students see on /library.
              </CardDescription>
            </div>
            <a
              href="/library"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
            >
              Open /library
              <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-brand-navy bg-brand-navy px-3.5 py-1.5 text-xs font-semibold text-white">
              <span>All</span>
              <span className="text-[11px] text-white/75 tabular-nums">{totals.published}</span>
            </span>
            {visibleCategories.map((cat) => {
              const count = statsByName[cat.name]?.published ?? 0;
              return (
                <a
                  key={cat.id}
                  href={`/library?category=${encodeURIComponent(cat.name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-brand-navy/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <span className={cn("size-2 rounded-full", CATEGORY_COLORS[cat.color].dot)} />
                  <span>{cat.name}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{count}</span>
                </a>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Orphaned category warning */}
      {orphanLabels.length > 0 && (
        <div className="rounded-2xl border border-amber-300/80 bg-amber-50/90 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                {orphanLabels.length} unmatched book label{orphanLabels.length !== 1 ? "s" : ""}{" "}
                found
              </p>
              <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                These labels appear on books but have no matching track pill on /library. Add them
                as tracks so students can filter them.
              </p>
              <div className="flex flex-wrap gap-2">
                {orphanLabels.map((o) => (
                  <Button
                    key={o.name}
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 border-amber-300 bg-white text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200"
                    onClick={() => {
                      const res = addCategory({ name: o.name, color: "slate" });
                      if (res.ok) toast.success(`Track "${o.name}" created`);
                      else toast.error(res.error);
                    }}
                  >
                    <Plus className="size-3" />
                    Add &ldquo;{o.name}&rdquo; ({o.total})
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search + filter toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search tracks or descriptions…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 bg-card pl-9 pr-8 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear category search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="overflow-x-auto pb-1">
          <AdminSegmentedControl
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { key: "all", label: "All", count: categories.length },
              { key: "active", label: "With books", count: categories.length - totals.empty },
              { key: "empty", label: "Empty", count: totals.empty },
              { key: "hidden", label: "Hidden", count: totals.hidden },
            ]}
          />
        </div>
      </div>

      {/* Category cards */}
      {filtered.length === 0 ? (
        <AdminEmptyState
          icon={FolderTree}
          title="No categories match"
          description="Try clearing your search or switching the status filter."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((cat) => {
            const color = CATEGORY_COLORS[cat.color];
            const st = statsByName[cat.name] ?? { total: 0, published: 0, readable: 0, draft: 0 };
            const realIndex = categories.findIndex((c) => c.id === cat.id);
            const isHidden = cat.visible === false;

            return (
              <Card
                key={cat.id}
                className={cn(
                  "admin-3d-card admin-3d-card-hover group rounded-2xl bg-card transition",
                  isHidden && "opacity-75 border-dashed",
                )}
              >
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={cn("size-9 shrink-0 rounded-xl", color.swatch)} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate font-bold text-slate-900 dark:text-white">
                              {cat.name}
                            </p>
                            {isHidden && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                Hidden
                              </Badge>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary" className={cn("text-[10px]", color.badge)}>
                              {st.published} live
                            </Badge>
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {st.readable} readable
                              {st.draft > 0 ? ` · ${st.draft} draft` : ""}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 cursor-pointer"
                          aria-label={`Edit ${cat.name}`}
                          onClick={() => setEditState({ mode: "edit", category: cat })}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-destructive cursor-pointer"
                          aria-label={`Delete ${cat.name}`}
                          onClick={() => openDelete(cat)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {cat.description && (
                      <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {cat.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 cursor-pointer"
                        disabled={realIndex <= 0}
                        aria-label={`Move ${cat.name} earlier`}
                        title="Move earlier on /library"
                        onClick={() => moveCategory(cat.id, "up")}
                      >
                        <MoveUp className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 cursor-pointer"
                        disabled={realIndex === -1 || realIndex >= categories.length - 1}
                        aria-label={`Move ${cat.name} later`}
                        title="Move later on /library"
                        onClick={() => moveCategory(cat.id, "down")}
                      >
                        <MoveDown className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-[11px] font-semibold cursor-pointer"
                        aria-label={isHidden ? `Show ${cat.name}` : `Hide ${cat.name}`}
                        onClick={() => {
                          toggleCategoryVisible(cat.id);
                          toast.success(
                            isHidden
                              ? `"${cat.name}" shown in /library filters`
                              : `"${cat.name}" hidden from /library filters`,
                          );
                        }}
                      >
                        {isHidden ? (
                          <>
                            <Eye className="size-3" /> Show
                          </>
                        ) : (
                          <>
                            <EyeOff className="size-3" /> Hide
                          </>
                        )}
                      </Button>
                    </div>

                    {!isHidden && (
                      <a
                        href={`/library?category=${encodeURIComponent(cat.name)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        Open
                        <ArrowUpRight className="size-3" />
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <CategoryDialog
        state={editState}
        onClose={() => setEditState(null)}
        onCreate={(data) => {
          const res = addCategory(data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Category "${data.name}" added`);
          return true;
        }}
        onUpdate={(id, data) => {
          const previous = categories.find((c) => c.id === id);
          const res = updateCategory(id, data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          const moved =
            previous && previous.name !== data.name.trim()
              ? admin.renameContentCategory(previous.name, data.name.trim())
              : 0;
          toast.success(
            moved > 0
              ? `Category "${data.name}" updated (${moved} book${moved !== 1 ? "s" : ""} moved)`
              : `Category "${data.name}" updated`,
          );
          return true;
        }}
      />

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset categories to defaults?</AlertDialogTitle>
            <AlertDialogDescription>
              Custom categories will be removed and default tracks will be restored. Books assigned
              to removed categories keep their label until reassigned.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                resetToDefaults();
                setResetOpen(false);
                toast.success("Categories reset to defaults");
              }}
            >
              Reset categories
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{pendingDelete?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteCount > 0 ? (
                <>
                  {deleteCount} book{deleteCount !== 1 ? "s" : ""} currently use
                  {deleteCount === 1 ? "s" : ""} this track. Move them to another track below so
                  students can still filter them on /library.
                </>
              ) : (
                "This category will be removed from the library filters. This can't be undone."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteCount > 0 && reassignOptions.length > 0 && (
            <div className="grid gap-1.5 py-2">
              <Label htmlFor="reassign-cat">Move {deleteCount} book(s) to</Label>
              <Select value={reassignTarget} onValueChange={setReassignTarget}>
                <SelectTrigger id="reassign-cat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__keep__">
                    Keep existing label &ldquo;{pendingDelete?.name}&rdquo;
                  </SelectItem>
                  {reassignOptions.map((opt) => (
                    <SelectItem key={opt.id} value={opt.name}>
                      {opt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
