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
  Database,
  Eye,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
  Wrench,
  X,
  Zap,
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
  sittingType?: "Mock" | "Regular" | "Re-exam";
  groupLabel: string;
  groupCode?: string;
  groupCoverUrl?: string;
  yearEc?: number | null;
  report: ExamQualityReport;
  bankCount?: number;
  bankSource?: "server" | "custom";
  updatedLabel?: string;
};

const SITTING_TYPE_STYLE: Record<
  "Mock" | "Regular" | "Re-exam",
  { label: string; className: string }
> = {
  Mock: {
    label: "Model",
    className:
      "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-300",
  },
  Regular: {
    label: "Regular",
    className:
      "border-slate-400/25 bg-slate-500/8 text-slate-600 dark:border-slate-600 dark:bg-slate-800/70 dark:text-slate-300",
  },
  "Re-exam": {
    label: "Re-exam",
    className:
      "border-violet-500/25 bg-violet-500/10 text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300",
  },
};

function SittingTypePill({ type }: { type?: "Mock" | "Regular" | "Re-exam" }) {
  if (!type) return null;
  const style = SITTING_TYPE_STYLE[type];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-px text-[10px] font-semibold leading-tight whitespace-nowrap",
        style.className,
      )}
    >
      {style.label}
    </span>
  );
}

function GroupThumbnail({
  coverUrl,
  label,
  code,
}: {
  coverUrl?: string;
  label: string;
  code?: string;
}) {
  if (!coverUrl) return null;
  const initials = (code ?? label)
    .replace(/-EXIT$/i, "")
    .slice(0, 3)
    .toUpperCase();
  return (
    <span className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-border/80 bg-muted text-[9px] font-bold tracking-tight text-muted-foreground shadow-2xs">
      <span>{initials}</span>
      <img
        src={coverUrl}
        alt=""
        loading="lazy"
        className="absolute inset-0 size-full object-cover"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
    </span>
  );
}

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

function StatusBadge({
  published,
  archived,
  liveLabel = "Published",
}: {
  published: boolean;
  archived?: boolean;
  liveLabel?: string;
}) {
  if (archived) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-400/35 bg-slate-500/10 px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-slate-700 dark:text-slate-300">
        <Archive className="size-3 shrink-0 opacity-80" aria-hidden="true" />
        Archived
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        published
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "border-slate-300/80 bg-slate-100/90 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          published ? "bg-emerald-500" : "bg-slate-400 dark:bg-slate-500",
        )}
        aria-hidden="true"
      />
      {published ? liveLabel : "Draft"}
    </span>
  );
}

function summarizeIssuePill(report: ExamQualityReport): {
  label: string;
  tone: "blocking" | "skew" | "xp" | "warning";
} {
  if (report.blocking.length > 0) {
    return { label: `${report.blocking.length} blocking`, tone: "blocking" };
  }
  const codes = new Set(report.warnings.map((w) => w.code));
  const hasXp = codes.has("xp_above_server_max");
  const hasSkew = codes.has("answer_skew_warn");
  const onlyXp = codes.size === 1 && hasXp;
  const onlySkew = codes.size === 1 && hasSkew;
  const skewAndXp = codes.size === 2 && hasSkew && hasXp;

  if (onlyXp) return { label: "XP cap", tone: "xp" };
  if (onlySkew) return { label: "Answer skew", tone: "skew" };
  if (skewAndXp) return { label: "Skew · XP cap", tone: "skew" };
  return {
    label: `${report.warnings.length} warning${report.warnings.length === 1 ? "" : "s"}`,
    tone: "warning",
  };
}

function IssuesCell({
  report,
  serverMaxXp,
  onFixQuestions,
  onFixXp,
}: {
  report: ExamQualityReport;
  serverMaxXp: number;
  onFixQuestions: () => void;
  onFixXp?: () => void;
}) {
  const blockingCount = report.blocking.length;
  const warningCount = report.warnings.length;
  const blockingReasons = summarizeBlockingReasons(report);
  const xpWarnings = report.warnings.filter((w) => w.code === "xp_above_server_max");
  const contentWarnings = report.warnings.filter((w) => w.code !== "xp_above_server_max");

  if (blockingCount === 0 && warningCount === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-3 shrink-0" />
        Ready
      </span>
    );
  }

  const pill = summarizeIssuePill(report);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50",
            pill.tone === "blocking" &&
              "border-rose-500/35 bg-rose-500/10 text-rose-700 hover:bg-rose-500/18 dark:text-rose-300",
            (pill.tone === "skew" || pill.tone === "warning") &&
              "border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/18 dark:text-amber-300",
            pill.tone === "xp" &&
              "border-amber-400/30 bg-amber-500/[0.06] text-amber-800/90 hover:bg-amber-500/14 dark:border-amber-500/25 dark:text-amber-300",
          )}
        >
          {pill.tone === "xp" ? (
            <Zap className="size-3 shrink-0 opacity-80" />
          ) : (
            <AlertTriangle className="size-3 shrink-0" />
          )}
          <span>{pill.label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 rounded-xl p-3.5 text-xs">
        <div className="space-y-2">
          <p className="font-semibold text-foreground">
            {blockingCount > 0 ? "Blocking publish issues" : "Readiness notes"}
          </p>
          {blockingReasons.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-rose-500/8 p-2.5 text-rose-700 dark:text-rose-300">
              {blockingReasons.map((reason) => (
                <li key={reason} className="leading-snug">
                  • {reason}
                </li>
              ))}
            </ul>
          )}
          {contentWarnings.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-amber-500/8 p-2.5 text-amber-800 dark:text-amber-300">
              {contentWarnings.slice(0, 4).map((w, i) => (
                <li key={`${w.code}-${i}`} className="leading-snug">
                  • {w.message}
                </li>
              ))}
              {contentWarnings.length > 4 && (
                <li className="text-muted-foreground">
                  +{contentWarnings.length - 4} more note(s)
                </li>
              )}
            </ul>
          )}
          {xpWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-2.5 text-amber-900 dark:text-amber-200">
              <p className="leading-snug">{xpWarnings[0].message}</p>
            </div>
          )}
          {blockingCount === 0 && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
              No blocking errors — this sitting can still be published now.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          {xpWarnings.length > 0 && onFixXp && (
            <Button
              size="sm"
              className="h-8 w-full gap-1.5 bg-sky-600 text-xs text-white hover:bg-sky-700"
              onClick={onFixXp}
            >
              <Zap className="size-3.5" />
              Cap displayed XP to {serverMaxXp}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-8 w-full gap-1.5 text-xs"
            onClick={onFixQuestions}
          >
            <Wrench className="size-3.5" />
            Open question editor
          </Button>
        </div>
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
  onBulkFixXp,
  onBulkDelete,
  onEdit,
  onFixQuestions,
  onFixXp,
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
  onBulkFixXp?: (ids: string[]) => void;
  onBulkDelete: (ids: string[]) => void;
  onEdit: (exam: AdminExam) => void;
  onFixQuestions: (exam: AdminExam) => void;
  onFixXp?: (exam: AdminExam) => void;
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
  const anyOverXpSelected = rows.some(
    (r) => selected.has(r.exam.id) && r.exam.xpReward > serverMaxXp,
  );
  const liveLabel = variant === "exit" ? "Live" : "Published";

  if (rows.length === 0) return <>{emptyState}</>;

  return (
    <div className={cn("space-y-3", selected.size > 0 && "pb-24")}>
      {/* Fixed Floating Bulk Action Bar */}
      {selected.size > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-sky-500/40 bg-card/95 px-4 py-2.5 shadow-2xl backdrop-blur-md"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-foreground">
            <span className="grid size-5 place-items-center rounded-md bg-sky-600 text-[10px] font-bold text-white">
              {selected.size}
            </span>
            selected
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {anyActiveSelected && (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700 cursor-pointer"
                  onClick={() => onBulkPublish(selectedIds)}
                >
                  <Send className="size-3.5" />
                  Publish valid
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 bg-card text-xs cursor-pointer"
                  onClick={() => setConfirmBulkUnpublish(true)}
                >
                  <X className="size-3.5" />
                  Move to draft
                </Button>
              </>
            )}
            {onBulkFixXp && anyOverXpSelected && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 border-amber-500/35 bg-amber-500/10 text-xs text-amber-800 hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                onClick={() => onBulkFixXp(selectedIds)}
              >
                <Zap className="size-3.5" />
                Cap XP to {serverMaxXp}
              </Button>
            )}
            {onBulkArchive && anyActiveSelected && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 bg-card text-xs cursor-pointer"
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
                className="h-8 gap-1 bg-card text-xs text-sky-700 dark:text-sky-400 cursor-pointer"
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
              className="h-8 gap-1 border-rose-500/35 bg-card text-xs text-rose-600 hover:bg-rose-600 hover:text-white dark:text-rose-400 cursor-pointer"
              onClick={() => setConfirmBulkDelete(true)}
            >
              <Trash2 className="size-3.5" />
              Delete
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs cursor-pointer"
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
          <Table className="min-w-[880px]">
            <TableHeader className="sticky top-0 z-10 bg-muted/60 backdrop-blur-sm">
              <TableRow className="border-b border-border hover:bg-transparent">
                <TableHead className="w-10 pl-4">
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
                    label="Year"
                    sortKey="year"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={onSort}
                    className="w-20 text-center"
                  />
                )}
                <SortHead
                  label="Status"
                  sortKey="status"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="w-24"
                />
                <SortHead
                  label="Bank / Draw"
                  sortKey="bank"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="w-28 text-center"
                />
                <SortHead
                  label="Specs"
                  sortKey="duration"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="w-24 text-center"
                />
                <SortHead
                  label="XP"
                  sortKey="xp"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="w-24 text-center"
                />
                <SortHead
                  label="Readiness"
                  sortKey="issues"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="w-32"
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
                <TableHead className="w-28 pr-4 text-right text-[11px] font-semibold">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const { exam, report } = row;
                const bankCount = row.bankCount ?? exam.questionBank?.length ?? 0;
                const xpTooHigh = exam.xpReward > serverMaxXp;
                const isSelected = selected.has(exam.id);
                const bankShort = bankCount < exam.questions;
                return (
                  <TableRow
                    key={exam.id}
                    className={cn(
                      "group cursor-pointer border-b border-border/60 transition-colors hover:bg-sky-500/[0.03]",
                      isSelected && "bg-sky-500/[0.07] hover:bg-sky-500/[0.09]",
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
                    <TableCell className="pl-4">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => onToggleSelect(exam.id)}
                        aria-label={`Select ${row.title}`}
                      />
                    </TableCell>
                    <TableCell className="max-w-[270px] py-3">
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => onEdit(exam)}
                          className="block max-w-full truncate text-left text-[13px] font-semibold leading-tight text-foreground hover:text-sky-600 hover:underline dark:hover:text-sky-400 cursor-pointer"
                        >
                          {row.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {exam.id}
                          </span>
                          {row.sittingType ? (
                            <SittingTypePill type={row.sittingType} />
                          ) : row.subtitle ? (
                            <span className="text-[10.5px] text-muted-foreground">
                              · {row.subtitle}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <GroupThumbnail
                          coverUrl={row.groupCoverUrl}
                          label={row.groupLabel}
                          code={row.groupCode}
                        />
                        <div className="min-w-0">
                          <span className="block truncate text-xs font-medium text-foreground">
                            {row.groupLabel}
                          </span>
                          {row.groupCode && (
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {row.groupCode}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    {variant === "exit" && (
                      <TableCell className="py-3 text-center">
                        {row.yearEc ? (
                          <span className="inline-flex items-center rounded-md border border-border bg-muted/45 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-foreground">
                            {row.yearEc}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="py-3">
                      <StatusBadge
                        published={exam.published}
                        archived={exam.archived}
                        liveLabel={liveLabel}
                      />
                    </TableCell>
                    <TableCell className="py-3 text-center">
                      <div
                        className="inline-flex flex-col items-center gap-0.5"
                        title={`${bankCount} questions in ${row.bankSource === "server" ? "curated server bank" : "local bank"} · ${exam.questions} drawn per sitting`}
                      >
                        <div className="inline-flex items-baseline gap-1 font-mono text-xs tabular-nums">
                          <span
                            className={cn(
                              "font-semibold",
                              bankShort ? "text-rose-600 dark:text-rose-400" : "text-foreground",
                            )}
                          >
                            {bankCount}
                          </span>
                          <span className="font-sans text-[10px] text-muted-foreground">
                            → {exam.questions}
                          </span>
                        </div>
                        {row.bankSource === "server" ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-700 dark:text-sky-400">
                            <Database className="size-2.5" aria-hidden="true" />
                            Server
                          </span>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">Custom</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-3 text-center">
                      <div className="inline-flex flex-col items-center leading-tight tabular-nums">
                        <span className="text-xs font-medium text-foreground">
                          {exam.duration}m
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {exam.passScore}% pass
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3 text-center">
                      {xpTooHigh ? (
                        <div
                          className="inline-flex flex-col items-center leading-tight"
                          title={`Stored XP (${exam.xpReward}) is above the ${serverMaxXp} XP rule cap; payouts use the rule, not this value`}
                        >
                          <span className="font-mono text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                            {serverMaxXp}
                          </span>
                          <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                            stored {exam.xpReward}
                          </span>
                        </div>
                      ) : (
                        <span className="font-mono text-xs font-medium tabular-nums text-foreground">
                          {serverMaxXp}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="py-3">
                      <IssuesCell
                        report={report}
                        serverMaxXp={serverMaxXp}
                        onFixQuestions={() => onFixQuestions(exam)}
                        onFixXp={onFixXp ? () => onFixXp(exam) : undefined}
                      />
                    </TableCell>
                    {variant === "mock" && (
                      <TableCell className="py-3 whitespace-nowrap text-[11px] text-muted-foreground tabular-nums">
                        {row.updatedLabel ?? "—"}
                      </TableCell>
                    )}
                    <TableCell className="py-3 pr-4 text-right">
                      <div className="inline-flex items-center justify-end gap-0.5">
                        <div className="inline-flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                          {!exam.archived && !exam.published && report.canPublish && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title="Publish"
                              aria-label={`Publish ${row.title}`}
                              className="size-7 rounded-lg p-0 text-emerald-600 hover:bg-emerald-500/12 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
                              onClick={() => onTogglePublish(exam)}
                            >
                              <Send className="size-3.5" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Preview as student"
                            aria-label={`Preview ${row.title}`}
                            className="size-7 rounded-lg p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                            onClick={() => onPreview(exam)}
                          >
                            <Eye className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Edit"
                            aria-label={`Edit ${row.title}`}
                            className="size-7 rounded-lg p-0 text-muted-foreground hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                            onClick={() => onEdit(exam)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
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
          const xpTooHigh = exam.xpReward > serverMaxXp;
          const isSelected = selected.has(exam.id);
          return (
            <div
              key={exam.id}
              className={cn(
                "rounded-xl border border-border bg-card p-3.5 space-y-2.5 transition-colors",
                isSelected && "border-sky-500 bg-sky-500/[0.05]",
              )}
            >
              <div className="flex items-start gap-2.5">
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => onToggleSelect(exam.id)}
                  aria-label={`Select ${row.title}`}
                  className="mt-1 shrink-0"
                />
                <GroupThumbnail
                  coverUrl={row.groupCoverUrl}
                  label={row.groupLabel}
                  code={row.groupCode}
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onEdit(exam)}
                    className="text-left text-sm font-semibold leading-snug text-foreground hover:text-sky-600 cursor-pointer"
                  >
                    {row.title}
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>{row.groupLabel}</span>
                    {variant === "exit" && row.yearEc && (
                      <span className="font-mono text-[11px]">· {row.yearEc} E.C.</span>
                    )}
                    <SittingTypePill type={row.sittingType} />
                  </div>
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
                <StatusBadge
                  published={exam.published}
                  archived={exam.archived}
                  liveLabel={liveLabel}
                />
                <IssuesCell
                  report={report}
                  serverMaxXp={serverMaxXp}
                  onFixQuestions={() => onFixQuestions(exam)}
                  onFixXp={onFixXp ? () => onFixXp(exam) : undefined}
                />
              </div>

              <div className="flex flex-wrap gap-x-3.5 gap-y-1 border-t border-border/70 pt-2 pl-6 text-xs text-muted-foreground tabular-nums">
                <span>
                  <strong className="font-semibold text-foreground">{bankCount}</strong> →{" "}
                  {exam.questions} Qs
                  {row.bankSource === "server" ? " (server)" : ""}
                </span>
                <span>{exam.duration}m</span>
                <span>Pass {exam.passScore}%</span>
                <span
                  className={cn(xpTooHigh && "font-semibold text-amber-700 dark:text-amber-400")}
                >
                  {serverMaxXp} XP{xpTooHigh ? ` (stored ${exam.xpReward})` : ""}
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
