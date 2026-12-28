/**
 * Shared dense sortable table (desktop) + stacked cards (mobile) for Mock Exams and Exit Exams.
 * Features row checkboxes, bulk actions (publish valid & report skipped, unpublish with confirm,
 * delete with confirm), plain-word Issues popover, and streamlined row overflow menu.
 */
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  MoreHorizontal,
  Pencil,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useState } from "react";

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
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminExam } from "@/lib/admin-types";
import {
  evaluateExamQuality,
  getMaxChapterXp,
  summarizeBlockingReasons,
  type ExamQualityReport,
} from "@/lib/exam-quality";
import { cn } from "@/lib/utils";
import { CmsPagination } from "./cms-shell";

export type ExamTableSortKey =
  | "title"
  | "group"
  | "year"
  | "status"
  | "bank"
  | "duration"
  | "passScore"
  | "xp"
  | "issues"
  | "updated";

export type ExamTableRow = {
  exam: AdminExam;
  title: string;
  subtitle?: string;
  groupLabel: string;
  groupCode?: string;
  yearEc?: number | null;
  report: ExamQualityReport;
  bankCount?: number;
  bankSource?: "server" | "custom";
  updatedLabel?: string;
};

function SortHead({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  className,
}: {
  label: string;
  sortKey: ExamTableSortKey;
  activeKey: ExamTableSortKey;
  dir: "asc" | "desc";
  onSort: (k: ExamTableSortKey) => void;
  className?: string;
}) {
  const active = activeKey === sortKey;
  return (
    <TableHead className={cn("whitespace-nowrap text-[11px] font-semibold", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:underline",
          active && "text-foreground",
        )}
      >
        <span>{label}</span>
        {active ? (
          dir === "asc" ? (
            <ArrowUp className="size-3" />
          ) : (
            <ArrowDown className="size-3" />
          )
        ) : (
          <ArrowUpDown className="size-3 opacity-35" />
        )}
      </button>
    </TableHead>
  );
}

function StatusBadge({ published, archived }: { published: boolean; archived?: boolean }) {
  if (archived) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-400/35 bg-slate-500/10 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-slate-700 dark:text-slate-300">
        <Archive className="size-3 shrink-0 opacity-80" aria-hidden="true" />
        Archived
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        published
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "border-border bg-muted/60 text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          published ? "bg-emerald-500" : "bg-muted-foreground/60",
        )}
        aria-hidden="true"
      />
      {published ? "Published" : "Draft"}
    </span>
  );
}

function IssuesCell({
  report,
  onFixQuestions,
}: {
  report: ExamQualityReport;
  onFixQuestions: () => void;
}) {
  const blockingCount = report.blocking.length;
  const warningCount = report.warnings.length;
  const blockingReasons = summarizeBlockingReasons(report);

  if (blockingCount === 0 && warningCount === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="size-3" />
        Clean
      </span>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50",
            blockingCount > 0
              ? "border-rose-500/35 bg-rose-500/10 text-rose-700 hover:bg-rose-500/18 dark:text-rose-300"
              : "border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/18 dark:text-amber-300",
          )}
        >
          <AlertTriangle className="size-3 shrink-0" />
          <span>
            {blockingCount > 0
              ? `${blockingCount} blocking`
              : `${warningCount} warning${warningCount === 1 ? "" : "s"}`}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 p-3.5 text-xs">
        <div className="space-y-1">
          <p className="font-semibold text-foreground">
            {blockingCount > 0 ? "Blocking publish issues" : "Quality warnings"}
          </p>
          {blockingReasons.length > 0 && (
            <ul className="space-y-1 text-rose-700 dark:text-rose-300">
              {blockingReasons.map((reason) => (
                <li key={reason} className="leading-snug">
                  • {reason}
                </li>
              ))}
            </ul>
          )}
          {warningCount > 0 && (
            <ul
              className={cn(
                "space-y-1 text-amber-800 dark:text-amber-300",
                blockingReasons.length > 0 && "border-t border-border pt-2",
              )}
            >
              {report.warnings.slice(0, 4).map((w, i) => (
                <li key={`${w.code}-${i}`} className="leading-snug">
                  • {w.message}
                </li>
              ))}
              {warningCount > 4 && (
                <li className="text-muted-foreground">+{warningCount - 4} more warning(s)</li>
              )}
            </ul>
          )}
        </div>

        <Button
          size="sm"
          variant="outline"
          className="h-8 w-full gap-1.5 text-xs"
          onClick={onFixQuestions}
        >
          <Wrench className="size-3.5" />
          Open question editor to fix
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function RowMenu({
  exam,
  onEdit,
  onPreview,
  onDuplicate,
  onTogglePublish,
  onArchive,
  onRestore,
  onRequestDelete,
}: {
  exam: AdminExam;
  onEdit: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onTogglePublish: () => void;
  onArchive?: () => void;
  onRestore?: () => void;
  onRequestDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="size-8 rounded-lg p-0 text-muted-foreground hover:text-foreground"
          aria-label={`Actions for ${exam.chapterTitle || exam.title}`}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="mr-2 size-3.5" />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onPreview}>
          <Eye className="mr-2 size-3.5" />
          Preview as student
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDuplicate}>
          <Copy className="mr-2 size-3.5" />
          Duplicate (as Draft)
        </DropdownMenuItem>
        {!exam.archived && (
          <DropdownMenuItem onClick={onTogglePublish}>
            {exam.published ? (
              <>
                <X className="mr-2 size-3.5" />
                Unpublish
              </>
            ) : (
              <>
                <Check className="mr-2 size-3.5 text-emerald-600" />
                Publish
              </>
            )}
          </DropdownMenuItem>
        )}
        {exam.archived && onRestore && (
          <DropdownMenuItem onClick={onRestore}>
            <ArchiveRestore className="mr-2 size-3.5 text-sky-600" />
            Restore to Draft
          </DropdownMenuItem>
        )}
        {!exam.archived && onArchive && (
          <DropdownMenuItem onClick={onArchive}>
            <Archive className="mr-2 size-3.5 text-muted-foreground" />
            Archive
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onRequestDelete}
          className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
        >
          <Trash2 className="mr-2 size-3.5" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ExamDataTable({
  rows,
  totalFiltered,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  sortKey,
  sortDir,
  onSort,
  selected,
  onToggleSelect,
  onToggleSelectAll,
  onClearSelection,
  onBulkPublish,
  onBulkUnpublish,
  onBulkArchive,
  onBulkRestore,
  onBulkDelete,
  onEdit,
  onFixQuestions,
  onPreview,
  onDuplicate,
  onTogglePublish,
  onArchive,
  onRestore,
  onDelete,
  variant,
  emptyState,
}: {
  rows: ExamTableRow[];
  totalFiltered: number;
  page: number;
  pageSize: number;
  onPageChange: (next: number) => void;
  onPageSizeChange: (next: number) => void;
  sortKey: ExamTableSortKey;
  sortDir: "asc" | "desc";
  onSort: (k: ExamTableSortKey) => void;
  selected: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (pageIds: string[], checked: boolean) => void;
  onClearSelection: () => void;
  onBulkPublish: (ids: string[]) => void;
  onBulkUnpublish: (ids: string[]) => void;
  onBulkArchive?: (ids: string[]) => void;
  onBulkRestore?: (ids: string[]) => void;
  onBulkDelete: (ids: string[]) => void;
  onEdit: (exam: AdminExam) => void;
  onFixQuestions: (exam: AdminExam) => void;
  onPreview: (exam: AdminExam) => void;
  onDuplicate: (exam: AdminExam) => void;
  onTogglePublish: (exam: AdminExam) => void;
  onArchive?: (exam: AdminExam) => void;
  onRestore?: (exam: AdminExam) => void;
  onDelete: (exam: AdminExam) => void;
  variant: "mock" | "exit";
  emptyState: React.ReactNode;
}) {
  const [confirmDelete, setConfirmDelete] = useState<AdminExam | null>(null);
  const [confirmBulkUnpublish, setConfirmBulkUnpublish] = useState(false);
  const [confirmBulkArchive, setConfirmBulkArchive] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const serverMaxXp = getMaxChapterXp();
  const pageIds = rows.map((r) => r.exam.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const someOnPageSelected = pageIds.some((id) => selected.has(id)) && !allOnPageSelected;
  const selectedIds = [...selected];
  const anyArchivedSelected = rows.some((r) => selected.has(r.exam.id) && r.exam.archived);
  const anyActiveSelected = rows.some((r) => selected.has(r.exam.id) && !r.exam.archived);

  if (rows.length === 0) return <>{emptyState}</>;

  return (
    <div className="space-y-3">
      {/* Bulk Action Bar */}
      {selected.size > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/[0.06] px-3.5 py-2.5"
        >
          <span className="text-xs font-semibold tabular-nums text-foreground">
            {selected.size} selected
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {anyActiveSelected && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 bg-card text-xs"
                  onClick={() => onBulkPublish(selectedIds)}
                >
                  <Check className="size-3.5 text-emerald-600" />
                  Publish valid
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 bg-card text-xs"
                  onClick={() => setConfirmBulkUnpublish(true)}
                >
                  <X className="size-3.5" />
                  Unpublish
                </Button>
              </>
            )}
            {onBulkArchive && anyActiveSelected && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 bg-card text-xs"
                onClick={() => setConfirmBulkArchive(true)}
              >
                <Archive className="size-3.5" />
                Archive
              </Button>
            )}
            {onBulkRestore && anyArchivedSelected && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 bg-card text-xs text-sky-700 dark:text-sky-400"
                onClick={() => onBulkRestore(selectedIds)}
              >
                <ArchiveRestore className="size-3.5" />
                Restore
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1 border-rose-500/35 bg-card text-xs text-rose-600 hover:bg-rose-600 hover:text-white dark:text-rose-400"
              onClick={() => setConfirmBulkDelete(true)}
            >
              <Trash2 className="size-3.5" />
              Delete
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={onClearSelection}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Desktop Dense Table */}
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <div className="overflow-x-auto">
          <Table className="min-w-[900px]">
            <TableHeader>
              <TableRow className="bg-muted/35 hover:bg-muted/35">
                <TableHead className="w-10">
                  <Checkbox
                    checked={allOnPageSelected || (someOnPageSelected && "indeterminate")}
                    onCheckedChange={(checked) => onToggleSelectAll(pageIds, checked === true)}
                    aria-label="Select all rows on this page"
                  />
                </TableHead>
                <SortHead
                  label={variant === "exit" ? "Sitting" : "Chapter"}
                  sortKey="title"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                />
                <SortHead
                  label={variant === "exit" ? "Program" : "Course"}
                  sortKey="group"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                />
                {variant === "exit" && (
                  <SortHead
                    label="E.C. Year"
                    sortKey="year"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={onSort}
                    className="text-center"
                  />
                )}
                <SortHead
                  label="Status"
                  sortKey="status"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                />
                <SortHead
                  label="Questions"
                  sortKey="bank"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-center"
                />
                <SortHead
                  label="Time"
                  sortKey="duration"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-center"
                />
                <SortHead
                  label="Pass %"
                  sortKey="passScore"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-center"
                />
                <SortHead
                  label="XP"
                  sortKey="xp"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-center"
                />
                <SortHead
                  label="Issues"
                  sortKey="issues"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                />
                {variant === "mock" && (
                  <SortHead
                    label="Updated"
                    sortKey="updated"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={onSort}
                  />
                )}
                <TableHead className="w-12 text-right text-[11px] font-semibold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const { exam, report } = row;
                const bankCount = row.bankCount ?? exam.questionBank?.length ?? 0;
                const xpTooHigh = exam.xpReward > serverMaxXp;
                const isSelected = selected.has(exam.id);
                return (
                  <TableRow
                    key={exam.id}
                    className={cn(
                      "cursor-pointer transition-colors hover:bg-muted/30",
                      isSelected && "bg-sky-500/[0.06]",
                    )}
                    onClick={(e) => {
                      // Ignore clicks coming from interactive controls inside the row
                      const target = e.target as HTMLElement;
                      if (
                        target.closest("button, a, input, [role='checkbox'], [role='menuitem']")
                      ) {
                        return;
                      }
                      onEdit(exam);
                    }}
                  >
                    <TableCell>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => onToggleSelect(exam.id)}
                        aria-label={`Select ${row.title}`}
                      />
                    </TableCell>
                    <TableCell className="max-w-[260px]">
                      <button
                        type="button"
                        onClick={() => onEdit(exam)}
                        className="block truncate text-left text-xs font-semibold text-foreground hover:text-sky-600 hover:underline dark:hover:text-sky-400 cursor-pointer"
                      >
                        {row.title}
                      </button>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {exam.id}
                        {row.subtitle ? ` · ${row.subtitle}` : ""}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="block text-xs font-medium text-foreground">
                        {row.groupLabel}
                      </span>
                      {row.groupCode && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {row.groupCode}
                        </span>
                      )}
                    </TableCell>
                    {variant === "exit" && (
                      <TableCell className="text-center font-mono text-xs tabular-nums text-foreground">
                        {row.yearEc ?? "—"}
                      </TableCell>
                    )}
                    <TableCell>
                      <StatusBadge published={exam.published} archived={exam.archived} />
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs tabular-nums">
                      <div>
                        <span
                          className={cn(
                            bankCount < exam.questions
                              ? "font-semibold text-rose-600 dark:text-rose-400"
                              : "text-foreground",
                          )}
                        >
                          {bankCount}
                        </span>
                        <span className="text-muted-foreground"> / {exam.questions}</span>
                      </div>
                      {row.bankSource === "server" && (
                        <span className="block text-[9.5px] font-sans font-medium text-sky-700 dark:text-sky-400">
                          Server bank
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-center text-xs tabular-nums text-muted-foreground">
                      {exam.duration}m
                    </TableCell>
                    <TableCell className="text-center text-xs tabular-nums text-foreground">
                      {exam.passScore}%
                    </TableCell>
                    <TableCell className="text-center">
                      <span
                        className={cn(
                          "font-mono text-xs tabular-nums",
                          xpTooHigh
                            ? "font-semibold text-amber-700 dark:text-amber-400"
                            : "text-foreground",
                        )}
                        title={
                          xpTooHigh
                            ? `Above server maximum (${serverMaxXp} XP per chapter)`
                            : undefined
                        }
                      >
                        {exam.xpReward}
                      </span>
                    </TableCell>
                    <TableCell>
                      <IssuesCell report={report} onFixQuestions={() => onFixQuestions(exam)} />
                    </TableCell>
                    {variant === "mock" && (
                      <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground tabular-nums">
                        {row.updatedLabel ?? "—"}
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <RowMenu
                        exam={exam}
                        onEdit={() => onEdit(exam)}
                        onPreview={() => onPreview(exam)}
                        onDuplicate={() => onDuplicate(exam)}
                        onTogglePublish={() => onTogglePublish(exam)}
                        onArchive={onArchive ? () => onArchive(exam) : undefined}
                        onRestore={onRestore ? () => onRestore(exam) : undefined}
                        onRequestDelete={() => setConfirmDelete(exam)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <CmsPagination
          page={page}
          pageSize={pageSize}
          total={totalFiltered}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      </div>

      {/* Mobile Card List */}
      <div className="space-y-2.5 md:hidden">
        {rows.map((row) => {
          const { exam, report } = row;
          const bankCount = row.bankCount ?? exam.questionBank?.length ?? 0;
          const isSelected = selected.has(exam.id);
          return (
            <div
              key={exam.id}
              className={cn(
                "rounded-xl border border-border bg-card p-3.5 space-y-2.5",
                isSelected && "border-sky-500 bg-sky-500/[0.05]",
              )}
            >
              <div className="flex items-start gap-2.5">
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => onToggleSelect(exam.id)}
                  aria-label={`Select ${row.title}`}
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onEdit(exam)}
                    className="text-left text-sm font-semibold text-foreground hover:text-sky-600 cursor-pointer"
                  >
                    {row.title}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {row.groupLabel}
                    {variant === "exit" && row.yearEc ? ` · ${row.yearEc} E.C.` : ""}
                  </p>
                </div>
                <RowMenu
                  exam={exam}
                  onEdit={() => onEdit(exam)}
                  onPreview={() => onPreview(exam)}
                  onDuplicate={() => onDuplicate(exam)}
                  onTogglePublish={() => onTogglePublish(exam)}
                  onArchive={onArchive ? () => onArchive(exam) : undefined}
                  onRestore={onRestore ? () => onRestore(exam) : undefined}
                  onRequestDelete={() => setConfirmDelete(exam)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pl-6">
                <StatusBadge published={exam.published} archived={exam.archived} />
                <IssuesCell report={report} onFixQuestions={() => onFixQuestions(exam)} />
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2 pl-6 text-xs text-muted-foreground tabular-nums">
                <span>
                  {bankCount} / {exam.questions} Qs
                  {row.bankSource === "server" ? " (server)" : ""}
                </span>
                <span>{exam.duration}m</span>
                <span>Pass {exam.passScore}%</span>
                <span
                  className={cn(
                    exam.xpReward > serverMaxXp &&
                      "font-semibold text-amber-700 dark:text-amber-400",
                  )}
                >
                  {exam.xpReward} XP
                </span>
              </div>
            </div>
          );
        })}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <CmsPagination
            page={page}
            pageSize={pageSize}
            total={totalFiltered}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </div>
      </div>

      {/* Confirm Single Delete */}
      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete &ldquo;{confirmDelete?.chapterTitle || confirmDelete?.title}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This exam ({confirmDelete?.id}) will be permanently removed from your CMS draft list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (confirmDelete) onDelete(confirmDelete);
                setConfirmDelete(null);
              }}
            >
              Delete exam
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Bulk Unpublish */}
      <AlertDialog open={confirmBulkUnpublish} onOpenChange={setConfirmBulkUnpublish}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Unpublish {selected.size} selected exam{selected.size !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Published exams in your selection will be moved back to Draft. You can re-publish them
              later once quality checks pass.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onBulkUnpublish(selectedIds);
                setConfirmBulkUnpublish(false);
              }}
            >
              Unpublish selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Bulk Archive */}
      <AlertDialog open={confirmBulkArchive} onOpenChange={setConfirmBulkArchive}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Archive {selected.size} selected exam{selected.size !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Archived exams are unpublished and hidden from students, without deleting any records
              or questions. You can restore them as drafts at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onBulkArchive?.(selectedIds);
                setConfirmBulkArchive(false);
              }}
            >
              Archive selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Bulk Delete */}
      <AlertDialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selected.size} exam{selected.size !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              All {selected.size} selected exams will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                onBulkDelete(selectedIds);
                setConfirmBulkDelete(false);
              }}
            >
              Delete {selected.size} exam{selected.size !== 1 ? "s" : ""}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Helper to evaluate quality consistently across rows and stats. */
export function buildExamQualityReport(exam: AdminExam): ExamQualityReport {
  return evaluateExamQuality({
    id: exam.id,
    title: exam.title,
    chapterTitle: exam.chapterTitle,
    published: exam.published,
    questions: exam.questions,
    xpReward: exam.xpReward,
    questionBank: exam.questionBank ?? [],
  });
}

export type UpdatedDateFilter = "all" | "today" | "7d" | "30d";

/** Short human-readable timestamp for CMS tables. */
export function formatUpdatedLabel(iso?: string): string {
  if (!iso) return "—";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "—";
  const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60_000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Matches an optional `updatedAt` ISO string against a quick CMS date range filter. */
export function matchesUpdatedDateFilter(
  iso: string | undefined,
  range: UpdatedDateFilter,
): boolean {
  if (range === "all") return true;
  if (!iso) return false;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return false;
  const ageMs = Date.now() - ms;
  if (range === "today") return ageMs <= 24 * 60 * 60 * 1000;
  if (range === "7d") return ageMs <= 7 * 24 * 60 * 60 * 1000;
  if (range === "30d") return ageMs <= 30 * 24 * 60 * 60 * 1000;
  return true;
}
