import { BookOpen, FolderTree, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { CategoryDialog, type CategoryDialogState } from "@/components/admin/category-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useCategories } from "@/hooks/use-categories";
import { CATEGORY_COLORS, type BookCategory } from "@/lib/category-store";
import { cn } from "@/lib/utils";

type EditState = CategoryDialogState;

export function CategoriesSection({ admin }: { admin: AdminDashboardState }) {
  const { categories, addCategory, updateCategory, deleteCategory, resetToDefaults } =
    useCategories();
  const [editState, setEditState] = useState<EditState>(null);
  const [pendingDelete, setPendingDelete] = useState<BookCategory | null>(null);

  const bookCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of admin.content) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [admin.content]);

  const totalBooks = admin.content.length;

  function handleDelete() {
    if (!pendingDelete) return;
    deleteCategory(pendingDelete.id);
    toast.success(`Category "${pendingDelete.name}" deleted`);
    setPendingDelete(null);
  }

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Library Taxonomy"
        eyebrowIcon={FolderTree}
        title="Library Categories & Book Tracks"
        description="Add, rename, recolor, or organize the academic filter tracks shown across /library."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={() => {
                resetToDefaults();
                toast.success("Categories reset to defaults");
              }}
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
      <div className="grid gap-4 sm:grid-cols-3">
        <AdminKpiCard
          label="Categories"
          value={categories.length}
          sub="Curriculum filter tracks"
          icon={FolderTree}
          accent="blue"
        />
        <AdminKpiCard
          label="Categorized books"
          value={totalBooks}
          sub="Assigned textbooks & slides"
          icon={BookOpen}
          accent="emerald"
        />
        <AdminKpiCard
          label="Empty categories"
          value={categories.filter((c) => !bookCounts[c.name]).length}
          sub="Tracks awaiting uploads"
          icon={FolderTree}
          accent="amber"
        />
      </div>

      {/* Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat) => {
          const color = CATEGORY_COLORS[cat.color];
          const count = bookCounts[cat.name] ?? 0;
          return (
            <Card
              key={cat.id}
              className="admin-3d-card admin-3d-card-hover group bg-card rounded-2xl"
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={cn("size-9 shrink-0 rounded-xl", color.swatch)} />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900 dark:text-white">
                        {cat.name}
                      </p>
                      <Badge variant="secondary" className={cn("mt-1 text-[10px]", color.badge)}>
                        {count} book{count !== 1 ? "s" : ""}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 cursor-pointer"
                      aria-label={`Edit ${cat.name}`}
                      onClick={() => setEditState({ mode: "edit", category: cat })}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive cursor-pointer"
                      aria-label={`Delete ${cat.name}`}
                      onClick={() => setPendingDelete(cat)}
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
              </CardContent>
            </Card>
          );
        })}
      </div>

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
          const res = updateCategory(id, data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Category "${data.name}" updated`);
          return true;
        }}
      />

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{pendingDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete && (bookCounts[pendingDelete.name] ?? 0) > 0 ? (
                <>
                  {bookCounts[pendingDelete.name]} book
                  {bookCounts[pendingDelete.name] !== 1 ? "s" : ""} still use this category. They
                  will keep the label but it will no longer appear as a filter until you re-add it.
                </>
              ) : (
                "This category will be removed from the library filters. This can't be undone."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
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
