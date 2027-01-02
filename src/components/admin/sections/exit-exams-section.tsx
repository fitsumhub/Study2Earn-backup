/**
 * Exit Exams admin section (`?section=exitExams`).
 * Matches the student `/exams` course card and `/exams/$courseId` paper card styles, fonts,
 * colours, and cover images (`<CourseCover>`).
 *
 * Structure:
 * - Single soft-tinted header + one circular progress summary card (no dark hero, no 4 stat cards)
 * - Conditional warm amber answer-skew alert (shown only when flagged sittings exist)
 * - Default view: 3-column program cards; clicking one opens its sittings as cards with year filters
 * - Bottom navigation cards: Programs (69), Model exams, and MoE blueprint (plus Archive access)
 * - Explicit confirmation dialog before publishing one or many sittings
 */
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileJson,
  FileSpreadsheet,
  HelpCircle,
  Layers,
  LayoutGrid,
  LayoutList,
  Library,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shuffle,
  Trash2,
  TrendingUp,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { AdminEmptyState, AdminKpiCard } from "@/components/admin/admin-ui";
import { ExitBlueprintGuide } from "@/components/admin/exit-blueprint-card";
import { ExitProgramsDirectory } from "@/components/admin/exit-programs-directory";
import { CmsErrorState, useUrlParamState } from "@/components/admin/exams/cms-shell";
import { AddExitProgramDialog } from "@/components/admin/exams/add-exit-program-dialog";
import {
  exportExitExamsCsv,
  exportExitExamsJson,
  MiniDistributionSpark,
  SafeShuffleDialog,
  SittingQualityDialog,
} from "@/components/admin/exams/exit-quality-dialogs";
import { toast } from "sonner";
import { dbProgramToCustomShape, useExitPrograms } from "@/hooks/use-exit-programs";
import { isBuiltInExam } from "@/lib/admin-exam-data";
import {
  customProgramToCourse,
  useCustomExitPrograms,
  type CustomExitProgram,
} from "@/lib/exit-programs-store";
import type { ExitProgramCatalogEntry } from "@/lib/exit-exam-blueprints";
import { examToForm } from "@/components/admin/forms/exam-form";
import { ModelExamsTab } from "@/components/admin/exams/model-exams-tab";
import { CourseCover } from "@/components/course-cover";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { resolveEffectiveExamQuality, useAdminExamBankReports } from "@/hooks/use-admin-exam-banks";
import { useAdminRecords } from "@/hooks/use-admin-records";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useModelCatalog } from "@/hooks/use-model-catalog";
import { useModelExams } from "@/hooks/use-model-exams";
import type { AdminExam } from "@/lib/admin-types";
import { editedAgo } from "@/lib/admin-edited-ago";
import { ExamRewardsPanel } from "@/components/admin/exams/exam-rewards-panel";
import { examCourses, getCourseById, PASSING_SCORE, type ExamCourse } from "@/lib/exam-data";
import {
  getMaxChapterXp,
  summarizeBlockingReasons,
  type ExamQualityReport,
} from "@/lib/exam-quality";
import {
  buildExamTelemetry,
  examPaperKey,
  formatAttemptChip,
  type AttemptStats,
} from "@/lib/exam-telemetry";
import { ETHIOPIA_EXIT_EXAM_CATALOG, EXIT_PROGRAM_BLUEPRINTS } from "@/lib/exit-exam-blueprints";
import { MODEL_CATEGORIES } from "@/lib/model-exams";
import { cn } from "@/lib/utils";

type ExitView = "overview" | "programs" | "models" | "blueprint" | "archived";
type ProgramFilter = "all" | "ready" | "needs-fix" | "live";
type ProgramSort = "default" | "needs-fix" | "ready" | "live" | "attempts" | "name";
type ProgramDisplay = "cards" | "list";
type SittingStatusFilter = "all" | "ready" | "needs-fix" | "live" | "archived";
type SittingTypeFilter = "all" | "Mock" | "Regular" | "Re-exam";
type SittingSort =
  | "year-desc"
  | "year-asc"
  | "needs-fix"
  | "bank"
  | "attempts"
  | "title"
  | "recent";

type SittingRow = {
  exam: AdminExam;
  course: ExamCourse;
  title: string;
  yearEc: number | null;
  sitting?: "Mock" | "Regular" | "Re-exam";
  report: ExamQualityReport;
  bankCount: number;
  bankSource: "server" | "custom";
  hasAnswerSkew: boolean;
  needsFix: boolean;
  isReadyDraft: boolean;
};

type ProgramSummary = {
  course: ExamCourse;
  name: string;
  departmentLabel: string;
  isCustom: boolean;
  custom?: CustomExitProgram;
  rows: SittingRow[];
  activeRows: SittingRow[];
  archivedRows: SittingRow[];
  liveCount: number;
  readyCount: number;
  fixCount: number;
  blockingCount: number;
  skewCount: number;
  years: number[];
  percentLive: number;
};

function cleanProgramName(rawName: string): string {
  return rawName.replace(/\s*\(Exit Exam\)\s*$/i, "").trim();
}

function hasAnswerSkewWarning(report: ExamQualityReport): boolean {
  return (
    report.warnings.some((w) => w.code === "answer_skew_warn") ||
    report.blocking.some((b) => b.code === "answer_cycle_block")
  );
}

function sittingTypeLabel(sitting?: "Mock" | "Regular" | "Re-exam"): string | null {
  if (!sitting) return null;
  if (sitting === "Mock") return "Model Practice";
  if (sitting === "Re-exam") return "Re-exam Practice";
  return "Practice Set";
}

function sittingTypeClass(sitting?: "Mock" | "Regular" | "Re-exam"): string {
  if (sitting === "Mock") {
    return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800";
  }
  if (sitting === "Re-exam") {
    return "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800";
  }
  return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

/** Circular percentage ring matching `/exams/$courseId` mastery radial styling. */
function ProgressRing({
  percent,
  size = 56,
  stroke = 5,
}: {
  percent: number;
  size?: number;
  stroke?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  const color = clamped >= 100 ? "#10b981" : clamped > 0 ? "#0284c7" : "#cbd5e1";

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        style={{ width: size, height: size }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-slate-200/90 dark:text-slate-700/80"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={String(c)}
          strokeDashoffset={String(offset)}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-sans text-xs font-bold tabular-nums text-slate-900 dark:text-white">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

/** Reusable warm amber alert shown strictly when flagged answer-skew sittings exist. */
function AnswerSkewAlert({
  flaggedRows,
  programName,
  onFix,
  onShuffle,
}: {
  flaggedRows: SittingRow[];
  programName?: string;
  onFix: () => void;
  onShuffle: () => void;
}) {
  if (flaggedRows.length === 0) return null;

  const uniquePrograms = new Set(flaggedRows.map((r) => r.course.id));
  const singleProgramName =
    programName ??
    (uniquePrograms.size === 1
      ? cleanProgramName(flaggedRows[0].course.name).replace(/^(BSc|BA|LLB|LL\.B)\s+/i, "")
      : null);

  const count = flaggedRows.length;
  const heading = singleProgramName
    ? `${count} ${singleProgramName} sitting${count !== 1 ? "s" : ""} ${count !== 1 ? "have" : "has"} predictable answers`
    : `${count} sitting${count !== 1 ? "s" : ""} across ${uniquePrograms.size} programs have predictable answers`;

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/75 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-amber-800/70 dark:bg-amber-950/30"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/90 text-amber-700 dark:border-amber-800/80 dark:bg-amber-900/50 dark:text-amber-300">
          <Shuffle className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-bold leading-snug text-slate-900 dark:text-white">{heading}</p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-amber-200/80">
            One option is correct too often. Shuffle the answer positions before publishing.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onFix}
          className="h-9 rounded-full border-amber-300/90 bg-white px-4 text-xs font-semibold text-amber-900 shadow-2xs hover:bg-amber-100/80 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-900/60 cursor-pointer"
        >
          Fix answers
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={onShuffle}
          className="h-9 gap-1.5 rounded-full bg-amber-600 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-amber-700 cursor-pointer"
        >
          <Shuffle className="size-3.5" />
          Shuffle all ({count})
        </Button>
      </div>
    </div>
  );
}

/** One sitting/paper rendered like the student `/exams/$courseId` `ExamChapterCard`. */
function AdminSittingCard({
  row,
  selected,
  serverMaxXp,
  attemptStats,
  onToggleSelect,
  onEdit,
  onInspectQuality,
  onOpenQuestions,
  onPreview,
  onRequestPublish,
  onUnpublish,
  onDuplicate,
  onArchive,
  onRestore,
  onRequestDelete,
}: {
  row: SittingRow;
  selected: boolean;
  serverMaxXp: number;
  attemptStats?: AttemptStats;
  onToggleSelect: () => void;
  onEdit: () => void;
  onInspectQuality: () => void;
  onOpenQuestions: () => void;
  onPreview: () => void;
  onRequestPublish: () => void;
  onUnpublish: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onRequestDelete: () => void;
}) {
  const { exam, report } = row;
  const isArchived = Boolean(exam.archived);
  const isLive = exam.published && !isArchived;
  const isBlocked = !report.canPublish;
  const typeLabel = sittingTypeLabel(row.sitting);
  const blockingSummary = isBlocked ? summarizeBlockingReasons(report)[0] : undefined;
  const xpOverCap = exam.xpReward > serverMaxXp;

  return (
    <article
      className={cn(
        "group flex min-w-0 flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-xs transition-all duration-200 sm:p-5 dark:bg-slate-900/90",
        !isArchived && "hover:-translate-y-0.5 hover:shadow-md",
        selected
          ? "border-sky-500 ring-2 ring-sky-500/20 dark:border-sky-400"
          : isArchived
            ? "border-dashed border-slate-300 opacity-85 dark:border-slate-700"
            : isLive
              ? "border-emerald-300/80 dark:border-emerald-700/70"
              : isBlocked
                ? "border-rose-300/80 dark:border-rose-800/70"
                : row.hasAnswerSkew
                  ? "border-amber-300/90 dark:border-amber-700/70"
                  : "border-slate-200/90 hover:border-sky-300/80 dark:border-slate-800 dark:hover:border-slate-700",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="pt-1 shrink-0">
          <Checkbox
            checked={selected}
            onCheckedChange={onToggleSelect}
            aria-label={`Select ${row.title}`}
          />
        </div>

        {/* Year badge matching ExamChapterCard */}
        <div
          className={cn(
            "flex shrink-0 flex-col items-center justify-center rounded-xl border font-bold leading-none",
            row.yearEc ? "h-12 w-16" : "size-11",
            isLive
              ? "border-emerald-500 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
              : isBlocked
                ? "border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                : row.hasAnswerSkew
                  ? "border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
          )}
        >
          {isLive ? (
            <CheckCircle2 className="size-5" aria-hidden="true" />
          ) : row.yearEc ? (
            <>
              <span className="font-mono text-xs font-black">{row.yearEc}</span>
              <span className="mt-0.5 text-xs font-bold opacity-75">E.C.</span>
            </>
          ) : (
            <ClipboardList className="size-4" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {row.yearEc && (
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {row.yearEc} E.C.
              </span>
            )}
            {editedAgo(exam.updatedAt) && (
              <span className="text-xs text-muted-foreground">{editedAgo(exam.updatedAt)}</span>
            )}
            {typeLabel && (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-xs font-bold",
                  sittingTypeClass(row.sitting),
                )}
              >
                {typeLabel}
              </span>
            )}
            {isArchived ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Archive className="size-2.5" />
                Archived
              </span>
            ) : isLive ? (
              <span className="rounded-full border border-emerald-200 bg-emerald-100/90 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                Live
              </span>
            ) : isBlocked ? (
              <button
                type="button"
                onClick={onInspectQuality}
                className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300 cursor-pointer"
              >
                {report.blocking.length} blocking
              </button>
            ) : row.hasAnswerSkew ? (
              <button
                type="button"
                onClick={onInspectQuality}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100/80 px-2 py-0.5 text-xs font-bold text-amber-800 hover:bg-amber-200/80 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300 cursor-pointer"
              >
                <Shuffle className="size-2.5" />
                Answer fix needed
              </button>
            ) : (
              <button
                type="button"
                onClick={onInspectQuality}
                className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
              >
                Ready to publish
              </button>
            )}
            {row.hasAnswerSkew && <MiniDistributionSpark distribution={report.distribution} />}
          </div>

          <button
            type="button"
            onClick={onEdit}
            className="mt-1 block max-w-full text-left font-serif text-base font-bold leading-snug text-slate-900 transition-colors hover:text-blue-600 dark:text-white dark:hover:text-sky-400 cursor-pointer"
          >
            {row.title}
          </button>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {exam.questions} Qs · {exam.duration}m
            </span>
            <span
              className={cn(
                "font-semibold",
                row.bankSource === "server"
                  ? "text-sky-700 dark:text-sky-300"
                  : "text-slate-600 dark:text-slate-300",
              )}
            >
              {row.bankCount} {row.bankSource === "server" ? "hand-written" : "in bank"}
            </span>
            <span>Pass {exam.passScore}%</span>
            <span
              className="text-slate-500 dark:text-slate-400"
              title={
                xpOverCap
                  ? `Displayed XP is ${exam.xpReward}; server rewards cap at ${serverMaxXp} XP.`
                  : undefined
              }
            >
              {exam.xpReward} XP{xpOverCap ? ` (cap ${serverMaxXp})` : ""}
            </span>
            {(() => {
              const chip = formatAttemptChip(attemptStats);
              return chip ? (
                <span className="font-semibold text-[#c2410c] dark:text-orange-300">{chip}</span>
              ) : null;
            })()}
          </div>

          {blockingSummary && (
            <p className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {blockingSummary}
            </p>
          )}
        </div>
      </div>

      {/* Footer matching ExamChapterCard */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="flex items-center gap-1">
          <span className="mr-1 font-mono text-xs font-medium text-slate-400">{exam.id}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Preview ${row.title}`}
            title="Preview as student"
            onClick={onPreview}
            className="size-8 rounded-lg p-0 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
          >
            <Eye className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Edit ${row.title}`}
            title="Edit sitting"
            onClick={onEdit}
            className="size-8 rounded-lg p-0 text-slate-500 hover:bg-slate-100 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400 cursor-pointer"
          >
            <Pencil className="size-3.5" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`More actions for ${row.title}`}
                className="size-8 rounded-lg p-0 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuItem onClick={onInspectQuality}>
                <CheckCircle2 className="mr-2 size-3.5 text-sky-600" />
                Inspect quality &amp; answers
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onOpenQuestions}>
                <Wrench className="mr-2 size-3.5" />
                Question editor &amp; shuffle
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy className="mr-2 size-3.5" />
                Duplicate (as draft)
              </DropdownMenuItem>
              {isLive && (
                <DropdownMenuItem onClick={onUnpublish}>
                  <X className="mr-2 size-3.5" />
                  Move to draft
                </DropdownMenuItem>
              )}
              {isArchived ? (
                <DropdownMenuItem onClick={onRestore}>
                  <ArchiveRestore className="mr-2 size-3.5 text-sky-600" />
                  Restore to draft
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={onArchive}>
                  <Archive className="mr-2 size-3.5" />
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
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isArchived ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRestore}
              className="h-8 gap-1.5 rounded-xl border-sky-200 bg-sky-50 px-3 text-xs font-bold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 cursor-pointer"
            >
              <ArchiveRestore className="size-3.5" />
              Restore
            </Button>
          ) : isLive ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onUnpublish}
              className="h-8 gap-1.5 rounded-xl px-3 text-xs font-semibold cursor-pointer"
            >
              Move to draft
            </Button>
          ) : isBlocked ? (
            <>
              <Button
                type="button"
                size="sm"
                onClick={onOpenQuestions}
                className="h-8 gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                <Wrench className="size-3.5" />
                {row.hasAnswerSkew ? "Fix answers" : "Fix issues"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled
                title={blockingSummary ?? "Fix blocking quality issues before publishing"}
                className="h-8 gap-1.5 rounded-xl bg-slate-200 px-3.5 text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed"
              >
                <Send className="size-3" />
                Publish
              </Button>
            </>
          ) : (
            <>
              {row.hasAnswerSkew && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onOpenQuestions}
                  className="h-8 gap-1.5 rounded-xl border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
                >
                  <Shuffle className="size-3" />
                  Fix answers
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                disabled={row.hasAnswerSkew}
                title={
                  row.hasAnswerSkew
                    ? "Shuffle predictable answer positions before publishing"
                    : undefined
                }
                onClick={onRequestPublish}
                className={cn(
                  "h-8 gap-1.5 rounded-xl px-4 text-xs font-bold shadow-2xs",
                  row.hasAnswerSkew
                    ? "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed"
                    : "bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:from-sky-600 hover:to-blue-700 cursor-pointer",
                )}
              >
                <Send className="size-3" />
                Publish
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function ExitExamsSection({ admin }: { admin: AdminDashboardState }) {
  const {
    exams: allExams,
    storeReady,
    openExamManager,
    updateExam,
    duplicateExam,
    toggleExamPublished,
    archiveExam,
    restoreExam,
    normalizeExamsXp,
    setExamsXp,
    deleteExam,
    bulkPublishExams,
    bulkUnpublishExams,
    bulkArchiveExams,
    bulkRestoreExams,
    bulkDeleteExams,
  } = admin;

  const bankReportsQuery = useAdminExamBankReports();
  const serverBankReports = bankReportsQuery.data;
  const checkingBanks = bankReportsQuery.isLoading && !serverBankReports;
  const serverMaxXp = getMaxChapterXp();

  const { config: modelConfig } = useModelExams();
  const modelCatalog = useModelCatalog();
  const {
    programs: dbPrograms,
    isError: dbProgramsError,
    refetch: refetchDbPrograms,
    createProgram: createDbProgram,
    updateProgram: updateDbProgram,
    archiveProgram: archiveDbProgram,
    restoreProgram: restoreDbProgram,
    deleteDraftProgram: deleteDbDraftProgram,
    importLocalPrograms,
    isImporting: importingLocalPrograms,
  } = useExitPrograms();
  // Legacy browser-only drafts are surfaced only for explicit one-time import into the database.
  const { programs: legacyLocalPrograms, removeProgram: removeLegacyLocalProgram } =
    useCustomExitPrograms();
  const customPrograms = useMemo(
    () => dbPrograms.filter((p) => p.status !== "archived").map(dbProgramToCustomShape),
    [dbPrograms],
  );
  const archivedDbPrograms = useMemo(
    () => dbPrograms.filter((p) => p.status === "archived").map(dbProgramToCustomShape),
    [dbPrograms],
  );
  const allDbProgramsCustomShape = useMemo(
    () => dbPrograms.map(dbProgramToCustomShape),
    [dbPrograms],
  );

  const [programDialogOpen, setProgramDialogOpen] = useState(false);
  const [editingCustomProgram, setEditingCustomProgram] = useState<CustomExitProgram | null>(null);
  const [duplicateCustomProgram, setDuplicateCustomProgram] = useState<CustomExitProgram | null>(
    null,
  );
  const [prefillCatalogEntry, setPrefillCatalogEntry] = useState<ExitProgramCatalogEntry | null>(
    null,
  );
  const [confirmRemoveProgram, setConfirmRemoveProgram] = useState<CustomExitProgram | null>(null);
  const [confirmArchiveProgram, setConfirmArchiveProgram] = useState<CustomExitProgram | null>(
    null,
  );
  const [customSittingInfoProgram, setCustomSittingInfoProgram] =
    useState<CustomExitProgram | null>(null);
  const [confirmGlobalCapXp, setConfirmGlobalCapXp] = useState(false);

  const [tabRaw, setTab] = useUrlParamState("tab", "overview");
  const activeView: ExitView =
    tabRaw === "programs" || tabRaw === "blueprint" || tabRaw === "archived"
      ? tabRaw
      : tabRaw === "models" || tabRaw === "modelsn"
        ? "models"
        : "overview";

  const [selectedProgramRaw, setSelectedProgram] = useUrlParamState("program", "");
  const [programSearch, setProgramSearch] = useUrlParamState("q", "");
  const [programFilterRaw, setProgramFilter] = useUrlParamState("pf", "all");
  const programFilter: ProgramFilter =
    programFilterRaw === "ready" || programFilterRaw === "needs-fix" || programFilterRaw === "live"
      ? programFilterRaw
      : "all";

  const [programSort, setProgramSort] = useState<ProgramSort>("default");
  const [programDisplay, setProgramDisplay] = useState<ProgramDisplay>("cards");
  const [sittingSearch, setSittingSearch] = useState("");
  const [sittingStatus, setSittingStatus] = useState<SittingStatusFilter>("all");
  const [sittingTypeFilter, setSittingTypeFilter] = useState<SittingTypeFilter>("all");
  const [sittingSort, setSittingSort] = useState<SittingSort>("year-desc");
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [inspectRowId, setInspectRowId] = useState<string | null>(null);
  const [shuffleTargets, setShuffleTargets] = useState<SittingRow[] | null>(null);
  const [pendingPublishIds, setPendingPublishIds] = useState<string[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminExam | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmBulkArchive, setConfirmBulkArchive] = useState(false);
  const [confirmBulkUnpublish, setConfirmBulkUnpublish] = useState(false);
  const [confirmBulkCapXp, setConfirmBulkCapXp] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const { debounced: debouncedProgramSearch } = useDebouncedValue(programSearch, 180, {
    immediateEmpty: true,
  });
  const { debounced: debouncedSittingSearch } = useDebouncedValue(sittingSearch, 180, {
    immediateEmpty: true,
  });
  const { records: adminRecords, refresh: refreshRecords } = useAdminRecords();
  const telemetry = useMemo(
    () => buildExamTelemetry(adminRecords.attempts, "exit"),
    [adminRecords.attempts],
  );
  const [refreshingAll, setRefreshingAll] = useState(false);
  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      await Promise.all([
        bankReportsQuery.refetch(),
        refetchDbPrograms(),
        modelCatalog.refetch(),
        refreshRecords(),
      ]);
      toast.success("Exit exam banks, programs & telemetry refreshed");
    } finally {
      setRefreshingAll(false);
    }
  };

  const exitCourses = useMemo(() => examCourses.filter((c) => c.level === "exit"), []);
  const exitExams = useMemo(
    () => allExams.filter((e) => getCourseById(e.courseId)?.level === "exit"),
    [allExams],
  );

  // Build normalized rows with real server-backed quality reports
  const allRows = useMemo<SittingRow[]>(() => {
    const out: SittingRow[] = [];
    for (const exam of exitExams) {
      const course = getCourseById(exam.courseId);
      if (!course || course.level !== "exit") continue;
      const chapterMeta = course.chapters.find((ch) => ch.id === exam.chapterId);
      const effective = resolveEffectiveExamQuality(exam, serverBankReports);
      const hasSkew = hasAnswerSkewWarning(effective.report);
      const needsFix = !exam.archived && (!effective.report.canPublish || hasSkew);
      const isReadyDraft =
        !exam.archived && !exam.published && effective.report.canPublish && !hasSkew;
      out.push({
        exam,
        course,
        title: exam.chapterTitle || exam.title,
        yearEc: chapterMeta?.yearEc ?? null,
        sitting: chapterMeta?.sitting,
        report: effective.report,
        bankCount: effective.bankCount,
        bankSource: effective.source,
        hasAnswerSkew: hasSkew,
        needsFix,
        isReadyDraft,
      });
    }
    return out;
  }, [exitExams, serverBankReports]);

  const rowsByExamId = useMemo(() => new Map(allRows.map((r) => [r.exam.id, r])), [allRows]);

  const programSummaries = useMemo<ProgramSummary[]>(() => {
    const builtInSummaries: ProgramSummary[] = exitCourses.map((course) => {
      const rows = allRows
        .filter((r) => r.course.id === course.id)
        .sort((a, b) => (b.yearEc ?? 0) - (a.yearEc ?? 0) || a.title.localeCompare(b.title));
      const activeRows = rows.filter((r) => !r.exam.archived);
      const archivedRows = rows.filter((r) => r.exam.archived);
      const liveCount = activeRows.filter((r) => r.exam.published).length;
      const readyCount = activeRows.filter((r) => r.isReadyDraft).length;
      const fixCount = activeRows.filter((r) => r.needsFix).length;
      const blockingCount = activeRows.filter((r) => !r.report.canPublish).length;
      const skewCount = activeRows.filter((r) => r.hasAnswerSkew).length;
      const years = [
        ...new Set(
          activeRows.map((r) => r.yearEc).filter((y): y is number => typeof y === "number"),
        ),
      ].sort((a, b) => b - a);
      return {
        course,
        name: cleanProgramName(course.name),
        departmentLabel: course.department ?? course.category,
        isCustom: false,
        rows,
        activeRows,
        archivedRows,
        liveCount,
        readyCount,
        fixCount,
        blockingCount,
        skewCount,
        years,
        percentLive: activeRows.length > 0 ? Math.round((liveCount / activeRows.length) * 100) : 0,
      };
    });

    const customSummaries: ProgramSummary[] = customPrograms.map((custom) => {
      const course = customProgramToCourse(custom);
      return {
        course,
        name: `${custom.degree} ${custom.name}`.trim(),
        departmentLabel: custom.category,
        isCustom: true,
        custom,
        rows: [],
        activeRows: [],
        archivedRows: [],
        liveCount: 0,
        readyCount: 0,
        fixCount: 0,
        blockingCount: 0,
        skewCount: 0,
        years: [],
        percentLive: 0,
      };
    });

    return [...builtInSummaries, ...customSummaries];
  }, [exitCourses, allRows, customPrograms]);

  const overall = useMemo(() => {
    const activeRows = allRows.filter((r) => !r.exam.archived);
    const archivedRows = allRows.filter((r) => r.exam.archived);
    const liveCount = activeRows.filter((r) => r.exam.published).length;
    const readyCount = activeRows.filter((r) => r.isReadyDraft).length;
    const skewRows = activeRows.filter((r) => r.hasAnswerSkew);
    const blockingRows = activeRows.filter((r) => !r.report.canPublish);
    const fixRows = activeRows.filter((r) => r.needsFix);
    const overXpRows = activeRows.filter((r) => r.exam.xpReward > serverMaxXp);
    const percentLive =
      activeRows.length > 0 ? Math.round((liveCount / activeRows.length) * 100) : 0;

    return {
      activeTotal: activeRows.length,
      archivedRows,
      liveCount,
      readyCount,
      skewRows,
      overXpRows,
      blockingCount: blockingRows.length,
      fixCount: fixRows.length,
      percentLive,
    };
  }, [allRows, serverMaxXp]);

  const totalArchivedCount = overall.archivedRows.length + archivedDbPrograms.length;

  const authoredProgramCount = useMemo(
    () => ETHIOPIA_EXIT_EXAM_CATALOG.filter((p) => Boolean(p.liveCourseId)).length,
    [],
  );

  // Live Model Exams summary for the bottom card
  const exitModelSummary = useMemo(() => {
    const exitCats = MODEL_CATEGORIES.filter((c) => c.level === "exit");
    const active = exitCats.filter(
      (c) => modelConfig.enabled && modelConfig.categories[c.id]?.enabled,
    ).length;
    const papers = (modelCatalog.data?.categories ?? [])
      .filter((c) => exitCats.some((meta) => meta.id === c.id))
      .reduce((sum, c) => sum + c.papers.length, 0);
    return { active, total: exitCats.length, papers };
  }, [modelConfig, modelCatalog.data]);

  const liveCountsByCourseId = useMemo(
    () => new Map(programSummaries.map((p) => [p.course.id, p.rows.length])),
    [programSummaries],
  );
  const publishedCountsByCourseId = useMemo(
    () => new Map(programSummaries.map((p) => [p.course.id, p.liveCount])),
    [programSummaries],
  );

  const selectedProgram = useMemo(() => {
    if (!selectedProgramRaw || activeView !== "overview") return null;
    return programSummaries.find((p) => p.course.id === selectedProgramRaw) ?? null;
  }, [selectedProgramRaw, activeView, programSummaries]);

  // Filter counts for overview pill tabs
  const programTabCounts = useMemo(
    () => ({
      all: programSummaries.length,
      ready: programSummaries.filter((p) => p.readyCount > 0 || p.liveCount > 0).length,
      "needs-fix": programSummaries.filter((p) => p.fixCount > 0).length,
      live: programSummaries.filter((p) => p.liveCount > 0).length,
    }),
    [programSummaries],
  );

  const filteredPrograms = useMemo(() => {
    const q = debouncedProgramSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const list = programSummaries.filter((p) => {
      if (programFilter === "ready" && p.readyCount === 0 && p.liveCount === 0) return false;
      if (programFilter === "needs-fix" && p.fixCount === 0) return false;
      if (programFilter === "live" && p.liveCount === 0) return false;
      if (tokens.length === 0) return true;
      const haystack = [
        p.name,
        p.course.short,
        p.course.courseCode ?? "",
        p.course.department ?? "",
        ...p.rows.flatMap((r) => [r.title, r.exam.id, r.yearEc ? String(r.yearEc) : ""]),
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });

    if (programSort === "needs-fix") {
      return [...list].sort((a, b) => b.fixCount - a.fixCount || a.name.localeCompare(b.name));
    }
    if (programSort === "ready") {
      return [...list].sort((a, b) => b.readyCount - a.readyCount || a.name.localeCompare(b.name));
    }
    if (programSort === "live") {
      return [...list].sort((a, b) => b.percentLive - a.percentLive || b.liveCount - a.liveCount);
    }
    if (programSort === "attempts") {
      return [...list].sort(
        (a, b) =>
          (telemetry.byCourseId.get(b.course.id)?.attempts ?? 0) -
            (telemetry.byCourseId.get(a.course.id)?.attempts ?? 0) || a.name.localeCompare(b.name),
      );
    }
    if (programSort === "name") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [programSummaries, programFilter, programSort, debouncedProgramSearch, telemetry]);

  // Filtered & sorted sittings inside the active program drill-down
  const filteredSittings = useMemo(() => {
    if (!selectedProgram) return [];
    const q = debouncedSittingSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const list = selectedProgram.rows.filter((row) => {
      if (sittingStatus === "archived") {
        if (!row.exam.archived) return false;
      } else {
        if (row.exam.archived) return false;
        if (sittingStatus === "ready" && !row.isReadyDraft) return false;
        if (sittingStatus === "needs-fix" && !row.needsFix) return false;
        if (sittingStatus === "live" && !row.exam.published) return false;
      }
      if (sittingTypeFilter !== "all" && row.sitting !== sittingTypeFilter) return false;
      if (selectedYear !== "all" && row.yearEc !== selectedYear) return false;
      if (tokens.length === 0) return true;
      const haystack = [
        row.title,
        row.exam.id,
        row.yearEc ? String(row.yearEc) : "",
        row.sitting ?? "",
        sittingTypeLabel(row.sitting) ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });

    return [...list].sort((a, b) => {
      switch (sittingSort) {
        case "recent":
          // Exams without an updatedAt stamp sort last.
          return (
            (Date.parse(b.exam.updatedAt ?? "") || 0) - (Date.parse(a.exam.updatedAt ?? "") || 0) ||
            (b.yearEc ?? 0) - (a.yearEc ?? 0) ||
            a.title.localeCompare(b.title)
          );
        case "year-asc":
          return (a.yearEc ?? 0) - (b.yearEc ?? 0) || a.title.localeCompare(b.title);
        case "needs-fix":
          return (
            Number(b.needsFix) - Number(a.needsFix) ||
            b.report.blocking.length - a.report.blocking.length ||
            (b.yearEc ?? 0) - (a.yearEc ?? 0)
          );
        case "bank":
          return b.bankCount - a.bankCount || a.title.localeCompare(b.title);
        case "attempts":
          return (
            (telemetry.byPaperKey.get(examPaperKey(b.exam.courseId, b.exam.chapterId))?.attempts ??
              0) -
              (telemetry.byPaperKey.get(examPaperKey(a.exam.courseId, a.exam.chapterId))
                ?.attempts ?? 0) || a.title.localeCompare(b.title)
          );
        case "title":
          return a.title.localeCompare(b.title);
        case "year-desc":
        default:
          return (b.yearEc ?? 0) - (a.yearEc ?? 0) || a.title.localeCompare(b.title);
      }
    });
  }, [
    selectedProgram,
    sittingStatus,
    sittingTypeFilter,
    sittingSort,
    selectedYear,
    debouncedSittingSearch,
    telemetry.byPaperKey,
  ]);

  // Archive view rows
  const filteredArchived = useMemo(() => {
    const q = debouncedSittingSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return overall.archivedRows.filter((row) => {
      if (tokens.length === 0) return true;
      const haystack = [
        row.title,
        row.exam.id,
        cleanProgramName(row.course.name),
        row.course.courseCode ?? "",
        row.yearEc ? String(row.yearEc) : "",
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [overall.archivedRows, debouncedSittingSearch]);

  // Navigation helpers
  const openProgram = (courseId: string, nextStatus: SittingStatusFilter = "all") => {
    setTab("overview");
    setSelectedProgram(courseId);
    setSittingStatus(nextStatus);
    setSittingTypeFilter("all");
    setSelectedYear("all");
    setSittingSearch("");
    setSelectedIds(new Set());
  };

  const backToPrograms = () => {
    setTab("overview");
    setSelectedProgram("");
    setSittingSearch("");
    setSittingTypeFilter("all");
    setSelectedYear("all");
    setSittingStatus("all");
    setSelectedIds(new Set());
  };

  // Keyboard shortcuts: `/` focuses the visible search box; `Escape` steps back when no overlay is open.
  useEffect(() => {
    const hasOverlayOpen = () =>
      Boolean(
        programDialogOpen ||
        confirmRemoveProgram ||
        confirmArchiveProgram ||
        customSittingInfoProgram ||
        confirmGlobalCapXp ||
        confirmBulkDelete ||
        confirmBulkArchive ||
        confirmBulkUnpublish ||
        confirmBulkCapXp ||
        pendingPublishIds ||
        confirmDelete ||
        inspectRowId ||
        shuffleTargets ||
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]',
        ),
      );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !inField && !hasOverlayOpen()) {
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        }
      } else if (
        e.key === "Escape" &&
        !inField &&
        !hasOverlayOpen() &&
        (selectedProgram || activeView !== "overview")
      ) {
        backToPrograms();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedProgram,
    activeView,
    programDialogOpen,
    confirmRemoveProgram,
    confirmArchiveProgram,
    customSittingInfoProgram,
    confirmGlobalCapXp,
    confirmBulkDelete,
    confirmBulkArchive,
    confirmBulkUnpublish,
    confirmBulkCapXp,
    pendingPublishIds,
    confirmDelete,
    inspectRowId,
    shuffleTargets,
  ]);

  const openNewSitting = (course?: ExamCourse) => {
    const target = course ?? selectedProgram?.course ?? exitCourses[0];
    if (target) {
      openExamManager(undefined, {
        courseId: target.id,
        subject: target.department ?? target.category,
        duration: String(target.durationMinutes),
        questions: String(target.questionsPerExam),
        xpReward: String(serverMaxXp),
      });
    } else {
      openExamManager();
    }
  };

  const handleGlobalFixAnswers = () => {
    const flagged = overall.skewRows;
    if (flagged.length === 0) return;
    if (flagged.length === 1) {
      openExamManager(flagged[0].exam, undefined, "questions");
      return;
    }
    const programIds = [...new Set(flagged.map((r) => r.course.id))];
    if (programIds.length === 1) {
      openProgram(programIds[0], "needs-fix");
    } else {
      setProgramFilter("needs-fix");
      setSelectedProgram("");
      setTab("overview");
    }
  };

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const currentCardIds = (activeView === "archived" ? filteredArchived : filteredSittings).map(
    (r) => r.exam.id,
  );
  const allCurrentSelected =
    currentCardIds.length > 0 && currentCardIds.every((id) => selectedIds.has(id));

  const toggleSelectAllCurrent = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allCurrentSelected) {
        for (const id of currentCardIds) next.delete(id);
      } else {
        for (const id of currentCardIds) next.add(id);
      }
      return next;
    });
  };

  // Publish confirmation breakdown
  const publishDialogInfo = useMemo(() => {
    if (!pendingPublishIds || pendingPublishIds.length === 0) return null;
    const rows = pendingPublishIds
      .map((id) => rowsByExamId.get(id))
      .filter((r): r is SittingRow => Boolean(r));
    const draftRows = rows.filter((r) => !r.exam.published && !r.exam.archived);
    const publishable = draftRows.filter((r) => r.report.canPublish && !r.hasAnswerSkew);
    const skipped = draftRows.filter((r) => !r.report.canPublish || r.hasAnswerSkew);
    const skewWarnings = skipped.filter((r) => r.hasAnswerSkew);
    return { rows, publishable, skipped, skewWarnings };
  }, [pendingPublishIds, rowsByExamId]);

  const confirmPublish = () => {
    if (!publishDialogInfo) return;
    const allDraftIds = [
      ...publishDialogInfo.publishable.map((r) => r.exam.id),
      ...publishDialogInfo.skipped.map((r) => r.exam.id),
    ];
    if (publishDialogInfo.publishable.length === 1 && publishDialogInfo.skipped.length === 0) {
      toggleExamPublished(publishDialogInfo.publishable[0].exam.id);
    } else if (allDraftIds.length > 0) {
      bulkPublishExams(publishDialogInfo.publishable.map((r) => r.exam.id));
      if (publishDialogInfo.skipped.length > 0) {
        toast.info(
          `Skipped ${publishDialogInfo.skipped.length} sitting${publishDialogInfo.skipped.length !== 1 ? "s" : ""}`,
          {
            description: publishDialogInfo.skipped
              .slice(0, 4)
              .map(
                (r) =>
                  `${r.exam.id}: ${summarizeBlockingReasons(r.report)[0] ?? "predictable answer key"}`,
              )
              .join(" · "),
          },
        );
      }
    }
    setPendingPublishIds(null);
    setSelectedIds(new Set());
  };

  const selectedArray = [...selectedIds];
  const selectedRows = selectedArray
    .map((id) => rowsByExamId.get(id))
    .filter((r): r is SittingRow => Boolean(r));
  const selectedDraftPublishableCount = selectedRows.filter(
    (r) => !r.exam.published && !r.exam.archived && r.report.canPublish && !r.hasAnswerSkew,
  ).length;
  const selectedLiveCount = selectedRows.filter((r) => r.exam.published && !r.exam.archived).length;
  const selectedActiveCount = selectedRows.filter((r) => !r.exam.archived).length;
  const selectedArchivedCount = selectedRows.filter((r) => r.exam.archived).length;
  const selectedOverXpIds = selectedRows
    .filter((r) => r.exam.xpReward > serverMaxXp)
    .map((r) => r.exam.id);
  const inspectedRow = inspectRowId ? (rowsByExamId.get(inspectRowId) ?? null) : null;
  const exportScopeRows = selectedProgram
    ? filteredSittings
    : activeView === "archived"
      ? filteredArchived
      : allRows;
  const exportScopeName = selectedProgram
    ? `${selectedProgram.course.id}-sittings`
    : activeView === "archived"
      ? "exit-exams-archived"
      : "exit-exams-all";

  const progressSubText = checkingBanks
    ? "Checking server question banks…"
    : (() => {
        const parts: string[] = [];
        if (overall.readyCount > 0) parts.push(`${overall.readyCount} ready to publish`);
        if (overall.skewRows.length > 0) {
          parts.push(
            `${overall.skewRows.length} need${overall.skewRows.length === 1 ? "s" : ""} an answer fix`,
          );
        }
        if (overall.blockingCount > 0) {
          parts.push(`${overall.blockingCount} blocked`);
        }
        if (customPrograms.length > 0) {
          parts.push(
            `${customPrograms.length} DB draft program${customPrograms.length !== 1 ? "s" : ""}`,
          );
        }
        if (parts.length === 0) {
          return overall.liveCount === overall.activeTotal && overall.activeTotal > 0
            ? "All active sittings are live to students"
            : "All sittings pass readiness checks";
        }
        return parts.join(", ");
      })();

  const blueprintProgramCount = Object.keys(EXIT_PROGRAM_BLUEPRINTS).length;
  const promotedCatalogCount = useMemo(() => {
    const builtInPlannedCodes = new Set(
      ETHIOPIA_EXIT_EXAM_CATALOG.filter((p) => !p.liveCourseId).map((p) => p.code.toUpperCase()),
    );
    const matched = new Set<string>();
    for (const p of customPrograms) {
      const catalogKey = p.catalogCode?.toUpperCase();
      const codeKey = p.code.toUpperCase();
      if (catalogKey && builtInPlannedCodes.has(catalogKey)) matched.add(catalogKey);
      else if (builtInPlannedCodes.has(codeKey)) matched.add(codeKey);
    }
    return matched.size;
  }, [customPrograms]);
  const plannedProgramCount = Math.max(
    0,
    ETHIOPIA_EXIT_EXAM_CATALOG.length - authoredProgramCount - promotedCatalogCount,
  );

  const handleRestoreDbProgram = async (prog: CustomExitProgram) => {
    try {
      await restoreDbProgram(prog.id);
      toast.success(`Restored ${prog.degree} ${prog.name} to drafts`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not restore program");
    }
  };

  const openDuplicateProgram = (prog: CustomExitProgram) => {
    setEditingCustomProgram(null);
    setPrefillCatalogEntry(null);
    setDuplicateCustomProgram(prog);
    setProgramDialogOpen(true);
  };

  const openEditProgram = (prog: CustomExitProgram) => {
    setDuplicateCustomProgram(null);
    setPrefillCatalogEntry(null);
    setEditingCustomProgram(prog);
    setProgramDialogOpen(true);
  };

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {/* ── 60-30-10 Executive Header + Progress Summary ── */}
      <section className="animate-admin-enter rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#0f1623]">
        <div className="flex flex-col gap-4 min-[1200px]:flex-row min-[1200px]:items-start min-[1200px]:justify-between">
          <div className="min-w-0 space-y-1">
            <h1 className="font-serif text-2xl font-bold tracking-tight text-[#0b1f3f] sm:text-3xl dark:text-white">
              Exit Exams
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Review each program&apos;s sittings, monitor live pass rates, and publish to students.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleRefreshAll()}
              disabled={refreshingAll}
              className="h-9 gap-1.5 rounded-xl border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw
                className={cn("size-3.5", refreshingAll && "animate-spin")}
                aria-hidden="true"
              />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => openNewSitting()}
              className="admin-sheen-btn h-9 gap-1.5 rounded-xl bg-[#ea580c] px-3.5 text-xs font-semibold text-white shadow-sm shadow-orange-600/20 hover:bg-[#c2410c] cursor-pointer"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New sitting
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingCustomProgram(null);
                setDuplicateCustomProgram(null);
                setPrefillCatalogEntry(null);
                setProgramDialogOpen(true);
              }}
              className="h-9 gap-1.5 rounded-xl border-[#0b1f3f]/20 bg-white px-3.5 text-xs font-semibold text-[#0b1f3f] shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add program
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="More Exit Exams actions"
                  className="h-9 gap-1.5 rounded-xl border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                  <span>More</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem asChild>
                  <a href="/exams" target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 size-3.5 opacity-70" />
                    View as student
                  </a>
                </DropdownMenuItem>
                {overall.overXpRows.length > 0 && (
                  <DropdownMenuItem onClick={() => setConfirmGlobalCapXp(true)}>
                    <Zap className="mr-2 size-3.5 text-amber-600" />
                    Cap XP to {serverMaxXp} ({overall.overXpRows.length})
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setTab("archived")}>
                  <Archive className="mr-2 size-3.5 opacity-70" />
                  Archive ({totalArchivedCount})
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() =>
                    exportExitExamsCsv(exportScopeRows, serverMaxXp, `${exportScopeName}.csv`)
                  }
                >
                  <FileSpreadsheet className="mr-2 size-3.5 text-emerald-600" />
                  Export CSV ({exportScopeRows.length})
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    exportExitExamsJson(exportScopeRows, serverMaxXp, `${exportScopeName}.json`)
                  }
                >
                  <FileJson className="mr-2 size-3.5 text-sky-600" />
                  Export JSON ({exportScopeRows.length})
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* One Progress Summary Card */}
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/75 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex min-w-0 items-center gap-3.5">
            <ProgressRing percent={overall.percentLive} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 sm:text-base tabular-nums dark:text-white">
                {overall.liveCount} of {overall.activeTotal} sittings live
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{progressSubText}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedProgram("");
              setTab("programs");
            }}
            className="inline-flex shrink-0 items-center gap-1.5 self-start text-xs font-medium text-slate-600 transition-colors hover:text-[#ea580c] sm:self-center dark:text-slate-300 dark:hover:text-orange-400 cursor-pointer"
          >
            <span>
              {authoredProgramCount} of {ETHIOPIA_EXIT_EXAM_CATALOG.length} MoE programs have
              sittings
            </span>
            <ArrowRight className="size-3.5 opacity-60" aria-hidden="true" />
          </button>
        </div>
      </section>

      {activeView === "overview" && !selectedProgram && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <AdminKpiCard
            label="Live Sittings"
            value={`${overall.liveCount}/${overall.activeTotal}`}
            accent="blue"
            icon={ClipboardList}
            change={`${overall.percentLive}% live`}
            trend="up"
            sub={`${overall.readyCount} ready · ${totalArchivedCount} archived`}
            progress={overall.percentLive}
            delayMs={0}
          />
          <AdminKpiCard
            label="MoE Programs"
            value={`${authoredProgramCount}/${ETHIOPIA_EXIT_EXAM_CATALOG.length}`}
            accent="violet"
            icon={BookOpenCheck}
            change={`${exitModelSummary.papers} model papers`}
            trend="up"
            sub={`${exitModelSummary.active}/${exitModelSummary.total} model categories live`}
            progress={Math.round(
              (authoredProgramCount / Math.max(1, ETHIOPIA_EXIT_EXAM_CATALOG.length)) * 100,
            )}
            delayMs={50}
          />
          <AdminKpiCard
            label="Exit Attempts"
            value={telemetry.totals.attempts.toLocaleString()}
            accent="amber"
            icon={TrendingUp}
            change={
              telemetry.totals.passRate !== null
                ? `${telemetry.totals.passRate}% pass rate`
                : "No attempts yet"
            }
            trend={telemetry.totals.attempts > 0 ? "up" : "neutral"}
            sub={
              telemetry.totals.avgScore !== null
                ? `${telemetry.totals.avgScore}% avg score · ${telemetry.totals.xpPaid.toLocaleString()} XP`
                : "Real Postgres attempts"
            }
            progress={telemetry.totals.passRate ?? 0}
            delayMs={100}
          />
          <AdminKpiCard
            label="Quality Health"
            value={String(overall.fixCount + overall.skewRows.length)}
            accent={overall.fixCount > 0 || overall.skewRows.length > 0 ? "rose" : "slate"}
            icon={Wrench}
            change={
              overall.fixCount === 0 && overall.skewRows.length === 0
                ? "All checks clear"
                : `${overall.skewRows.length} skew · ${overall.overXpRows.length} XP cap`
            }
            trend={overall.fixCount > 0 || overall.skewRows.length > 0 ? "down" : "up"}
            sub={`${overall.blockingCount} blocking publish`}
            progress={
              overall.activeTotal > 0
                ? Math.max(
                    8,
                    Math.round(
                      ((overall.activeTotal - overall.blockingCount) / overall.activeTotal) * 100,
                    ),
                  )
                : 100
            }
            delayMs={150}
          />
        </div>
      )}

      {bankReportsQuery.isError && (
        <CmsErrorState
          title="Could not fetch live server bank reports"
          message="Displaying local draft metadata until server question bank reports load."
          onRetry={() => void bankReportsQuery.refetch()}
        />
      )}

      {dbProgramsError && (
        <CmsErrorState
          title="Could not load draft Exit Exam programs from the database"
          message="Built-in Wave 1 programs remain available below. Retry to fetch saved database drafts."
          onRetry={() => void refetchDbPrograms()}
        />
      )}

      {legacyLocalPrograms.length > 0 && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/75 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-amber-800/70 dark:bg-amber-950/30"
        >
          <div className="min-w-0 space-y-0.5 text-xs">
            <p className="font-bold text-slate-900 dark:text-white">
              {legacyLocalPrograms.length} browser-only draft program
              {legacyLocalPrograms.length !== 1 ? "s" : ""} found
            </p>
            <p className="text-slate-600 dark:text-amber-200/80">
              Import {legacyLocalPrograms.length === 1 ? "it" : "them"} into the database as
              unpublished drafts so{" "}
              {legacyLocalPrograms.length === 1 ? "it persists" : "they persist"} across devices.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={importingLocalPrograms}
            onClick={async () => {
              try {
                const res = await importLocalPrograms(legacyLocalPrograms);
                const doneCodes = new Set(res.imported.map((p) => p.code.toUpperCase()));
                for (const local of legacyLocalPrograms) {
                  if (doneCodes.has(local.code.toUpperCase())) {
                    removeLegacyLocalProgram(local.id);
                  }
                }
                if (res.imported.length > 0) {
                  toast.success(
                    `Imported ${res.imported.length} program${res.imported.length !== 1 ? "s" : ""} as DB draft${res.imported.length !== 1 ? "s" : ""}`,
                  );
                }
                if (res.skipped.length > 0) {
                  toast.info(
                    `Skipped ${res.skipped.length}: ${res.skipped.map((s) => `${s.code} (${s.reason})`).join(" · ")}`,
                  );
                }
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not import local drafts");
              }
            }}
            className="h-9 shrink-0 self-start rounded-full bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 sm:self-center cursor-pointer"
          >
            {importingLocalPrograms ? (
              <>
                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                Importing…
              </>
            ) : (
              "Import to database"
            )}
          </Button>
        </div>
      )}

      {/* ── Secondary Views: Programs (69), Model Exams, MoE Blueprint, Archive ── */}
      {activeView === "programs" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={backToPrograms}
              className="h-9 gap-1.5 rounded-xl bg-white dark:bg-slate-900 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              Back to program cards
            </Button>
          </div>
          <ExitProgramsDirectory
            liveCountsByCourseId={liveCountsByCourseId}
            publishedCountsByCourseId={publishedCountsByCourseId}
            customPrograms={customPrograms}
            archivedCustomPrograms={archivedDbPrograms}
            onAddProgram={() => {
              setEditingCustomProgram(null);
              setDuplicateCustomProgram(null);
              setPrefillCatalogEntry(null);
              setProgramDialogOpen(true);
            }}
            onEditCustomProgram={openEditProgram}
            onDuplicateCustomProgram={openDuplicateProgram}
            onArchiveCustomProgram={(prog) => setConfirmArchiveProgram(prog)}
            onRestoreCustomProgram={(prog) => void handleRestoreDbProgram(prog)}
            onViewBlueprint={() => {
              setSelectedProgram("");
              setTab("blueprint");
            }}
            onPromoteProgram={(prog) => {
              setEditingCustomProgram(null);
              setDuplicateCustomProgram(null);
              setPrefillCatalogEntry(prog);
              setProgramDialogOpen(true);
            }}
            onFocusLiveCourse={(courseId) => openProgram(courseId, "all")}
            onCreateProgramExam={(prog) => {
              openExamManager(undefined, {
                title: `${prog.degree} ${prog.name} — Practice Set`,
                subject: prog.track,
                duration: "45",
                questions: "20",
                passScore: String(PASSING_SCORE),
                xpReward: String(serverMaxXp),
                description: `Practice set aligned to MoE ${prog.name} (${prog.code}) competency areas: ${prog.coreAreas.join(", ")}.`,
              });
            }}
          />
        </div>
      )}

      {activeView === "models" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={backToPrograms}
              className="h-9 gap-1.5 rounded-xl bg-white dark:bg-slate-900 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              Back to program cards
            </Button>
          </div>
          <ModelExamsTab level="exit" />
        </div>
      )}

      {activeView === "blueprint" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={backToPrograms}
              className="h-9 gap-1.5 rounded-xl bg-white dark:bg-slate-900 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              Back to program cards
            </Button>
          </div>
          <ExitBlueprintGuide alwaysOpen onViewSittings={(courseId) => openProgram(courseId)} />
        </div>
      )}

      {activeView === "archived" && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={backToPrograms}
                className="h-9 gap-1.5 rounded-xl bg-white dark:bg-slate-900 cursor-pointer"
              >
                <ArrowLeft className="size-3.5" />
                Back to program cards
              </Button>
              <h3 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                Archive ({totalArchivedCount})
              </h3>
            </div>

            {overall.archivedRows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label="Search archived sittings"
                    placeholder="Search archived sittings"
                    value={sittingSearch}
                    onChange={(e) => setSittingSearch(e.target.value)}
                    className="h-9 rounded-full border-slate-200 bg-white pl-9 pr-8 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  {sittingSearch && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSittingSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <label className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
                  <Checkbox
                    checked={allCurrentSelected}
                    onCheckedChange={toggleSelectAllCurrent}
                    aria-label="Select all archived sittings"
                  />
                  <span>Select all</span>
                </label>
              </div>
            )}
          </div>

          {/* Archived DB Draft Programs */}
          {archivedDbPrograms.length > 0 && (
            <section className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Archived draft programs ({archivedDbPrograms.length})
              </h4>
              <div className="grid gap-3 md:grid-cols-2">
                {archivedDbPrograms.map((prog) => (
                  <div
                    key={prog.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/90 p-4 dark:border-slate-700 dark:bg-slate-900/70"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {prog.category}
                          </span>
                          <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {prog.code}
                          </span>
                        </div>
                        <p className="mt-1 font-serif text-base font-bold text-slate-900 dark:text-white">
                          {prog.degree} {prog.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {prog.durationMinutes} min · {prog.questionsPerExam} Qs · {prog.track}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleRestoreDbProgram(prog)}
                        className="h-8 shrink-0 gap-1.5 rounded-xl border-sky-200 bg-sky-50 px-3 text-xs font-bold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 cursor-pointer"
                      >
                        <ArchiveRestore className="size-3.5" />
                        Restore
                      </Button>
                    </div>
                    {prog.coreAreas.length > 0 && (
                      <div className="flex flex-wrap gap-1 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        {prog.coreAreas.slice(0, 6).map((area) => (
                          <span
                            key={area}
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {area}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Archived Sittings */}
          <section className="space-y-3">
            {archivedDbPrograms.length > 0 && (
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Archived sittings ({overall.archivedRows.length})
              </h4>
            )}
            {filteredArchived.length === 0 ? (
              <AdminEmptyState
                icon={Archive}
                title={
                  overall.archivedRows.length === 0
                    ? archivedDbPrograms.length > 0
                      ? "No archived sittings"
                      : "Archive is empty"
                    : "No archived sittings match your search"
                }
                description={
                  overall.archivedRows.length === 0
                    ? "Archived sittings and draft programs are hidden safely here and can be restored anytime."
                    : "Try clearing the search box to see all archived sittings."
                }
                action={
                  sittingSearch ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setSittingSearch("")}
                    >
                      Clear search
                    </Button>
                  ) : (
                    <Button type="button" size="sm" variant="outline" onClick={backToPrograms}>
                      Back to programs
                    </Button>
                  )
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredArchived.map((row) => (
                  <AdminSittingCard
                    key={row.exam.id}
                    row={row}
                    selected={selectedIds.has(row.exam.id)}
                    serverMaxXp={serverMaxXp}
                    attemptStats={telemetry.byPaperKey.get(
                      examPaperKey(row.exam.courseId, row.exam.chapterId),
                    )}
                    onToggleSelect={() => toggleSelect(row.exam.id)}
                    onEdit={() => openExamManager(row.exam)}
                    onInspectQuality={() => setInspectRowId(row.exam.id)}
                    onOpenQuestions={() => openExamManager(row.exam, undefined, "questions")}
                    onPreview={() => openExamManager(row.exam, undefined, "preview")}
                    onRequestPublish={() => setPendingPublishIds([row.exam.id])}
                    onUnpublish={() => toggleExamPublished(row.exam.id)}
                    onDuplicate={() => duplicateExam(row.exam.id)}
                    onArchive={() => archiveExam(row.exam.id)}
                    onRestore={() => restoreExam(row.exam.id)}
                    onRequestDelete={() => setConfirmDelete(row.exam)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── Program Drill-Down View: Sittings as Cards with Year Filters ── */}
      {activeView === "overview" && selectedProgram && (
        <div className="space-y-5">
          {/* Top Breadcrumb Bar + 1-click Program Switcher */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={backToPrograms}
                className="h-9 shrink-0 gap-1.5 rounded-xl border-slate-200 bg-white text-slate-700 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <ArrowLeft className="size-3.5" />
                All programs
              </Button>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {selectedProgram.isCustom && selectedProgram.custom ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditProgram(selectedProgram.custom!)}
                      className="h-9 gap-1.5 rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openDuplicateProgram(selectedProgram.custom!)}
                      className="h-9 gap-1.5 rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                    >
                      <Copy className="size-3.5" />
                      Duplicate
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmArchiveProgram(selectedProgram.custom!)}
                      className="h-9 gap-1.5 rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                    >
                      <Archive className="size-3.5" />
                      Archive
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmRemoveProgram(selectedProgram.custom!)}
                      className="h-9 gap-1.5 rounded-xl border-rose-200 bg-white text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                      Delete
                    </Button>
                  </>
                ) : (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-9 gap-1.5 rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <a
                      href={`/exams/${selectedProgram.course.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="size-3.5 opacity-70" />
                      Student page
                    </a>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    selectedProgram.isCustom && selectedProgram.custom
                      ? setCustomSittingInfoProgram(selectedProgram.custom)
                      : openNewSitting(selectedProgram.course)
                  }
                  className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3.5 text-xs font-semibold text-white hover:from-sky-700 hover:to-blue-700 cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Add sitting
                </Button>
              </div>
            </div>

            <div
              role="group"
              aria-label="Quick switch program"
              className="flex flex-wrap items-center gap-1.5"
            >
              {programSummaries.map((p) => {
                const active = p.course.id === selectedProgram.course.id;
                return (
                  <button
                    key={p.course.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => openProgram(p.course.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition cursor-pointer",
                      active
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                        : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                    )}
                  >
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        p.blockingCount > 0
                          ? "bg-rose-500"
                          : p.skewCount > 0
                            ? "bg-amber-400"
                            : p.liveCount === p.activeRows.length && p.activeRows.length > 0
                              ? "bg-emerald-500"
                              : "bg-sky-500",
                      )}
                    />
                    <span>{p.course.short.replace(/\s*Exit$/i, "")}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Student `/exams/$courseId`-style Program Header Banner */}
          <header className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
            <CourseCover
              courseId={selectedProgram.course.id}
              name={selectedProgram.name}
              coverUrl={selectedProgram.course.coverUrl}
              code={selectedProgram.course.courseCode}
              showCourseCode={false}
              className="h-36 sm:h-44"
            >
              {selectedProgram.course.courseCode && (
                <div className="absolute right-3 top-3 z-10">
                  <span className="inline-flex items-center rounded-lg border border-white/20 bg-black/65 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-white backdrop-blur-md">
                    {selectedProgram.course.courseCode}
                  </span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center gap-2 p-4 sm:p-5">
                <span className="rounded-full bg-white px-3 py-0.5 text-xs font-bold text-slate-900 shadow-xs">
                  {selectedProgram.departmentLabel}
                </span>
                {selectedProgram.isCustom && (
                  <span className="rounded-full bg-sky-500 px-2.5 py-0.5 text-xs font-bold text-white shadow-xs">
                    Draft
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/65 px-3 py-0.5 text-xs font-semibold text-white backdrop-blur-md">
                  <ClipboardList className="size-3" />
                  {selectedProgram.activeRows.length} sitting
                  {selectedProgram.activeRows.length !== 1 ? "s" : ""}
                  {selectedProgram.years.length > 1
                    ? ` · ${selectedProgram.years[selectedProgram.years.length - 1]}–${selectedProgram.years[0]} E.C.`
                    : ""}
                </span>
              </div>
            </CourseCover>

            <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="min-w-0 space-y-3">
                <h3 className="font-serif text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                  {selectedProgram.name}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/70 bg-sky-50/80 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Clock className="size-3.5 text-sky-600 dark:text-sky-400" />
                    {selectedProgram.course.durationMinutes} min / sitting
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/70 bg-sky-50/80 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <HelpCircle className="size-3.5 text-blue-600 dark:text-blue-400" />
                    {selectedProgram.course.questionsPerExam} Qs drawn
                  </span>
                  {selectedProgram.readyCount > 0 && (
                    <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {selectedProgram.readyCount} ready
                    </span>
                  )}
                  {selectedProgram.fixCount > 0 && (
                    <span className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      {selectedProgram.fixCount} to fix
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <ProgressRing percent={selectedProgram.percentLive} />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Live to students
                  </p>
                  <p className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {selectedProgram.liveCount} / {selectedProgram.activeRows.length}
                  </p>
                  {selectedProgram.readyCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingPublishIds(
                          selectedProgram.activeRows
                            .filter((r) => !r.exam.published && r.report.canPublish)
                            .map((r) => r.exam.id),
                        )
                      }
                      className="mt-0.5 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
                    >
                      Publish eligible drafts →
                    </button>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* DB Draft Program Note & Core Competency Areas */}
          {selectedProgram.isCustom && selectedProgram.custom && (
            <div className="space-y-2.5 rounded-2xl border border-sky-200/80 bg-sky-50/55 p-4 text-xs dark:border-sky-900/60 dark:bg-sky-950/25">
              <p className="font-semibold text-sky-950 dark:text-sky-100">
                Unpublished database draft
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                This program ({selectedProgram.custom.code}) is saved in PostgreSQL as{" "}
                <code>status = draft</code> and is hidden from students until sittings are wired and
                published.
              </p>
              {selectedProgram.custom.coreAreas.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedProgram.custom.coreAreas.map((area) => (
                    <span
                      key={area}
                      className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:border-sky-800 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {area}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Program-scoped Answer-Skew Alert (only when this program has flagged sittings) */}
          {!checkingBanks && (
            <AnswerSkewAlert
              flaggedRows={selectedProgram.activeRows.filter((r) => r.hasAnswerSkew)}
              programName={selectedProgram.name.replace(/^(BSc|BA|LLB|LL\.B)\s+/i, "")}
              onFix={() => {
                setSittingStatus("needs-fix");
                setSelectedYear("all");
              }}
              onShuffle={() =>
                setShuffleTargets(selectedProgram.activeRows.filter((r) => r.hasAnswerSkew))
              }
            />
          )}

          {/* Filter Bar: Status + Year Pills + Search + Bulk Select */}
          <div className="space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div
                role="group"
                aria-label="Filter sittings by status"
                className="flex flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    ["all", "All", selectedProgram.activeRows.length],
                    ["ready", "Ready", selectedProgram.readyCount],
                    ["needs-fix", "Needs a fix", selectedProgram.fixCount],
                    ["live", "Live", selectedProgram.liveCount],
                    ["archived", "Archived", selectedProgram.archivedRows.length],
                  ] as const
                ).map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={sittingStatus === key}
                    onClick={() => setSittingStatus(key)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                      sittingStatus === key
                        ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
                        : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white",
                    )}
                  >
                    <span>{label}</span>
                    <span className="font-mono text-xs tabular-nums opacity-85">{count}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-60 sm:flex-none">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    ref={searchInputRef}
                    type="search"
                    aria-label="Search sittings in this program"
                    placeholder="Search sittings (/)"
                    value={sittingSearch}
                    onChange={(e) => setSittingSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && sittingSearch) {
                        e.preventDefault();
                        setSittingSearch("");
                      }
                    }}
                    className="h-9 rounded-full border-slate-200 bg-white pl-9 pr-8 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  {sittingSearch && (
                    <button
                      type="button"
                      aria-label="Clear sitting search"
                      onClick={() => setSittingSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <Select
                  value={sittingTypeFilter}
                  onValueChange={(v) => setSittingTypeFilter(v as SittingTypeFilter)}
                >
                  <SelectTrigger
                    aria-label="Filter by sitting type"
                    className="h-9 w-[124px] rounded-full border-slate-200 bg-white text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    <SelectItem value="Mock">Model paper</SelectItem>
                    <SelectItem value="Regular">Practice set</SelectItem>
                    <SelectItem value="Re-exam">Re-exam</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={sittingSort} onValueChange={(v) => setSittingSort(v as SittingSort)}>
                  <SelectTrigger
                    aria-label="Sort sittings"
                    className="h-9 w-[132px] rounded-full border-slate-200 bg-white text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <SelectValue placeholder="Sort" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="year-desc">Newest year</SelectItem>
                    <SelectItem value="year-asc">Oldest year</SelectItem>
                    <SelectItem value="needs-fix">Needs fix first</SelectItem>
                    <SelectItem value="bank">Most questions</SelectItem>
                    <SelectItem value="attempts">Most attempted</SelectItem>
                    <SelectItem value="title">Title A–Z</SelectItem>
                    <SelectItem value="recent">Recently edited</SelectItem>
                  </SelectContent>
                </Select>

                {filteredSittings.length > 0 && (
                  <label className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
                    <Checkbox
                      checked={allCurrentSelected}
                      onCheckedChange={toggleSelectAllCurrent}
                      aria-label="Select all visible sittings"
                    />
                    <span>Select all</span>
                  </label>
                )}
              </div>
            </div>

            {/* Ethiopian Calendar Year Filter Pills (exact student `/exams/$courseId` style) */}
            {selectedProgram.years.length > 1 && sittingStatus !== "archived" && (
              <div
                role="group"
                aria-label="Filter sittings by Ethiopian year"
                className="flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  aria-pressed={selectedYear === "all"}
                  onClick={() => setSelectedYear("all")}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer",
                    selectedYear === "all"
                      ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
                      : "border-slate-200 bg-white text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                  )}
                >
                  All Years
                </button>
                {selectedProgram.years.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    aria-pressed={selectedYear === yr}
                    onClick={() => setSelectedYear(yr)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition cursor-pointer",
                      selectedYear === yr
                        ? "border-amber-500 bg-amber-400 text-slate-950 shadow-2xs"
                        : "border-slate-200 bg-white text-slate-600 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                    )}
                  >
                    {yr} E.C.
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 2-Column Sittings Cards Grid */}
          {!storeReady || checkingBanks ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-44 rounded-2xl" />
              ))}
            </div>
          ) : filteredSittings.length === 0 ? (
            <AdminEmptyState
              icon={ClipboardList}
              title={
                sittingStatus === "archived"
                  ? "No archived sittings in this program"
                  : selectedProgram.rows.length === 0
                    ? "No sittings yet"
                    : "No sittings match these filters"
              }
              description={
                selectedProgram.rows.length === 0 && selectedProgram.isCustom
                  ? "This draft program is saved in PostgreSQL. Edit its details now while exam chapters are wired for students."
                  : "Try switching year or status filters, or add a new sitting for this program."
              }
              action={
                selectedProgram.rows.length === 0 &&
                selectedProgram.isCustom &&
                selectedProgram.custom ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openEditProgram(selectedProgram.custom!)}
                  >
                    <Pencil className="mr-1.5 size-3.5" />
                    Edit program
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSittingStatus("all");
                      setSittingTypeFilter("all");
                      setSelectedYear("all");
                      setSittingSearch("");
                    }}
                  >
                    Reset filters
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredSittings.map((row) => (
                <AdminSittingCard
                  key={row.exam.id}
                  row={row}
                  selected={selectedIds.has(row.exam.id)}
                  serverMaxXp={serverMaxXp}
                  attemptStats={telemetry.byPaperKey.get(
                    examPaperKey(row.exam.courseId, row.exam.chapterId),
                  )}
                  onToggleSelect={() => toggleSelect(row.exam.id)}
                  onEdit={() => openExamManager(row.exam)}
                  onInspectQuality={() => setInspectRowId(row.exam.id)}
                  onOpenQuestions={() => openExamManager(row.exam, undefined, "questions")}
                  onPreview={() => openExamManager(row.exam, undefined, "preview")}
                  onRequestPublish={() => setPendingPublishIds([row.exam.id])}
                  onUnpublish={() => toggleExamPublished(row.exam.id)}
                  onDuplicate={() => duplicateExam(row.exam.id)}
                  onArchive={() => archiveExam(row.exam.id)}
                  onRestore={() => restoreExam(row.exam.id)}
                  onRequestDelete={() => setConfirmDelete(row.exam)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Default Overview: Conditional Alert + Program Cards + Bottom Links ── */}
      {activeView === "overview" && !selectedProgram && (
        <div className="space-y-5">
          <ExamRewardsPanel
            noun="exit exams"
            exams={allExams.filter((e) => getCourseById(e.courseId)?.level === "exit")}
            maxXp={getMaxChapterXp()}
            onSetXp={setExamsXp}
            onCapXp={(ids) => void normalizeExamsXp(ids)}
          />
          {/* Answer-skew alert (hidden when zero flagged sittings exist) */}
          {!checkingBanks && (
            <AnswerSkewAlert
              flaggedRows={overall.skewRows}
              onFix={handleGlobalFixAnswers}
              onShuffle={() => setShuffleTargets(overall.skewRows)}
            />
          )}

          {/* Filter Pills + Search Programs */}
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div
              role="group"
              aria-label="Filter exit exam programs"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  ["all", "All programs", programTabCounts.all],
                  ["ready", "Ready", programTabCounts.ready],
                  ["needs-fix", "Needs a fix", programTabCounts["needs-fix"]],
                  ["live", "Live", programTabCounts.live],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={programFilter === key}
                  onClick={() => setProgramFilter(key)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                    programFilter === key
                      ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white",
                  )}
                >
                  <span>{label}</span>
                  <span className="font-mono text-xs tabular-nums opacity-85">{count}</span>
                </button>
              ))}
              {totalArchivedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("archived")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                >
                  <Archive className="size-3" />
                  <span>Archived</span>
                  <span className="font-mono text-xs tabular-nums opacity-80">
                    {totalArchivedCount}
                  </span>
                </button>
              )}
            </div>

            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative w-full sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  ref={searchInputRef}
                  id="exit-programs-overview-search"
                  type="search"
                  aria-label="Search exit exam programs"
                  placeholder="Search programs (/)"
                  value={programSearch}
                  onChange={(e) => setProgramSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && programSearch) {
                      e.preventDefault();
                      setProgramSearch("");
                    }
                  }}
                  className="h-9 rounded-full border-slate-200 bg-white pl-9 pr-8 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                {programSearch && (
                  <button
                    type="button"
                    aria-label="Clear program search"
                    onClick={() => setProgramSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-start">
                <Select value={programSort} onValueChange={(v) => setProgramSort(v as ProgramSort)}>
                  <SelectTrigger
                    aria-label="Sort programs"
                    className="h-9 flex-1 rounded-full border-slate-200 bg-white text-xs sm:w-[132px] sm:flex-none dark:border-slate-700 dark:bg-slate-900"
                  >
                    <SelectValue placeholder="Sort" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Default order</SelectItem>
                    <SelectItem value="needs-fix">Needs fix first</SelectItem>
                    <SelectItem value="ready">Most ready</SelectItem>
                    <SelectItem value="live">Most live</SelectItem>
                    <SelectItem value="attempts">Most attempted</SelectItem>
                    <SelectItem value="name">Name A–Z</SelectItem>
                  </SelectContent>
                </Select>

                <div
                  role="group"
                  aria-label="Program layout"
                  className="inline-flex h-9 shrink-0 items-center rounded-full border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    aria-label="Card grid view"
                    aria-pressed={programDisplay === "cards"}
                    onClick={() => setProgramDisplay("cards")}
                    className={cn(
                      "grid size-8 place-items-center rounded-full transition cursor-pointer",
                      programDisplay === "cards"
                        ? "bg-[#0b1f3f] text-white dark:bg-[#ea580c]"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                    )}
                  >
                    <LayoutGrid className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Compact list view"
                    aria-pressed={programDisplay === "list"}
                    onClick={() => setProgramDisplay("list")}
                    className={cn(
                      "grid size-8 place-items-center rounded-full transition cursor-pointer",
                      programDisplay === "list"
                        ? "bg-[#0b1f3f] text-white dark:bg-[#ea580c]"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                    )}
                  >
                    <LayoutList className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Program Cards Grid (reusing student `/exams` CourseCard + CourseCover) */}
          {!storeReady || checkingBanks ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-[340px] rounded-3xl" />
              ))}
            </div>
          ) : filteredPrograms.length === 0 ? (
            <AdminEmptyState
              icon={ClipboardList}
              title="No exit exam programs match"
              description="Try clearing your search or switching to All programs."
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setProgramFilter("all");
                    setProgramSearch("");
                  }}
                >
                  Show all programs
                </Button>
              }
            />
          ) : programDisplay === "list" ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs divide-y divide-slate-100 dark:border-slate-800 dark:bg-slate-900/90 dark:divide-slate-800">
              {filteredPrograms.map((program) => {
                const { course } = program;
                const isComplete =
                  program.activeRows.length > 0 && program.liveCount === program.activeRows.length;
                return (
                  <div
                    key={course.id}
                    className="flex flex-col gap-3 p-4 transition-colors hover:bg-sky-50/40 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/40"
                  >
                    <button
                      type="button"
                      onClick={() => openProgram(course.id)}
                      className="flex min-w-0 flex-1 items-center gap-3.5 text-left cursor-pointer"
                    >
                      {course.coverUrl ? (
                        <img
                          src={course.coverUrl}
                          alt=""
                          loading="lazy"
                          className="size-12 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                        />
                      ) : (
                        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-sky-100 font-mono text-xs font-bold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                          {course.courseCode?.slice(0, 3) ?? "EX"}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-serif text-base font-bold text-slate-900 dark:text-white">
                            {program.name}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {program.departmentLabel}
                          </span>
                          {program.isCustom && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                              Draft
                            </span>
                          )}
                          {program.fixCount > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              {program.fixCount} to fix
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {program.activeRows.length} sittings · {program.readyCount} ready ·{" "}
                          {program.liveCount}/{program.activeRows.length} live
                          {program.years.length > 1
                            ? ` · ${program.years[program.years.length - 1]}–${program.years[0]} E.C.`
                            : ""}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="hidden h-2 w-24 overflow-hidden rounded-full bg-slate-200 sm:block dark:bg-slate-700">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            isComplete ? "bg-emerald-500" : "bg-sky-600",
                          )}
                          style={{ width: `${program.percentLive}%` }}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openProgram(course.id)}
                        className="h-8 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3.5 text-xs font-bold text-white hover:from-sky-700 hover:to-blue-700 cursor-pointer"
                      >
                        Review sittings
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPrograms.map((program) => {
                const { course } = program;
                const isComplete =
                  program.activeRows.length > 0 && program.liveCount === program.activeRows.length;
                return (
                  <article
                    key={course.id}
                    className={cn(
                      "group flex min-w-0 flex-col overflow-hidden rounded-3xl border bg-white shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg dark:bg-slate-900/90",
                      isComplete
                        ? "border-emerald-400/80 dark:border-emerald-600/80"
                        : "border-slate-200/90 hover:border-sky-300 dark:border-slate-800/90 dark:hover:border-slate-700",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => openProgram(course.id)}
                      className="block w-full text-left cursor-pointer"
                    >
                      <CourseCover
                        courseId={course.id}
                        name={program.name}
                        coverUrl={course.coverUrl}
                        code={course.courseCode}
                        showCourseCode={false}
                        className="h-36 sm:h-40"
                      >
                        {course.courseCode && (
                          <div className="absolute right-3 top-3 z-10">
                            <span className="inline-flex items-center rounded-lg border border-white/20 bg-black/65 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-white backdrop-blur-md">
                              {course.courseCode}
                            </span>
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 p-3.5">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-900 shadow-xs">
                            {program.departmentLabel}
                          </span>
                          <span className="rounded-full bg-black/70 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-white backdrop-blur-md">
                            {program.activeRows.length} sitting
                            {program.activeRows.length !== 1 ? "s" : ""}
                          </span>
                        </div>
                      </CourseCover>
                    </button>

                    <div className="flex flex-1 flex-col p-5">
                      <button
                        type="button"
                        onClick={() => openProgram(course.id)}
                        className="text-left cursor-pointer"
                      >
                        <h3 className="font-serif text-lg font-bold leading-snug text-slate-900 transition-colors group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-400">
                          {program.name}
                        </h3>
                      </button>

                      {/* Status Chips */}
                      <div className="mt-2.5 flex min-h-[1.5rem] flex-wrap items-center gap-1.5">
                        {program.isCustom && (
                          <span className="rounded-full border border-sky-200/80 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                            Custom · Draft
                          </span>
                        )}
                        {program.readyCount > 0 && (
                          <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {program.readyCount} ready
                          </span>
                        )}
                        {program.fixCount > 0 && (
                          <span
                            className={cn(
                              "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                              program.blockingCount > 0
                                ? "border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                : "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
                            )}
                          >
                            {program.fixCount} to fix
                          </span>
                        )}
                        {isComplete && (
                          <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            All live
                          </span>
                        )}
                        {program.archivedRows.length > 0 && (
                          <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {program.archivedRows.length} archived
                          </span>
                        )}
                      </div>

                      {/* Live Progress Track */}
                      {(() => {
                        const progPerf = formatAttemptChip(telemetry.byCourseId.get(course.id));
                        return progPerf ? (
                          <p className="mt-2 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                            {progPerf}
                          </p>
                        ) : null;
                      })()}
                      <div className="mt-4 space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-500 dark:text-slate-400">
                            Live to students
                          </span>
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {program.liveCount}/{program.activeRows.length}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-700/80">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-300",
                              isComplete ? "bg-emerald-500" : "bg-[#0b1f3f] dark:bg-orange-400",
                            )}
                            style={{ width: `${program.percentLive}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2">
                        <Button
                          type="button"
                          onClick={() => openProgram(course.id)}
                          className="admin-sheen-btn h-10 flex-1 rounded-xl bg-[#ea580c] text-xs font-bold text-white shadow-sm shadow-orange-600/20 hover:bg-[#c2410c] cursor-pointer"
                        >
                          Review sittings
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`More actions for ${program.name}`}
                              className="size-10 shrink-0 rounded-xl border-slate-200 p-0 text-slate-500 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:text-white"
                            >
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem onClick={() => openProgram(course.id)}>
                              <ArrowRight className="mr-2 size-3.5" />
                              Review sittings
                            </DropdownMenuItem>
                            {program.readyCount > 0 && (
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingPublishIds(
                                    program.activeRows
                                      .filter((r) => r.isReadyDraft)
                                      .map((r) => r.exam.id),
                                  )
                                }
                              >
                                <Send className="mr-2 size-3.5 text-sky-600" />
                                Publish ready ({program.readyCount})
                              </DropdownMenuItem>
                            )}
                            {program.skewCount > 0 && (
                              <DropdownMenuItem
                                onClick={() =>
                                  setShuffleTargets(
                                    program.activeRows.filter((r) => r.hasAnswerSkew),
                                  )
                                }
                              >
                                <Shuffle className="mr-2 size-3.5 text-amber-600" />
                                Shuffle flagged ({program.skewCount})
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() =>
                                program.isCustom && program.custom
                                  ? setCustomSittingInfoProgram(program.custom)
                                  : openNewSitting(course)
                              }
                            >
                              <Plus className="mr-2 size-3.5" />
                              Add sitting
                            </DropdownMenuItem>
                            {!program.isCustom &&
                              program.activeRows.some((r) => r.exam.xpReward > serverMaxXp) && (
                                <DropdownMenuItem
                                  onClick={() =>
                                    normalizeExamsXp(
                                      program.activeRows
                                        .filter((r) => r.exam.xpReward > serverMaxXp)
                                        .map((r) => r.exam.id),
                                    )
                                  }
                                >
                                  <Zap className="mr-2 size-3.5 text-amber-600" />
                                  Cap XP to {serverMaxXp} (
                                  {
                                    program.activeRows.filter((r) => r.exam.xpReward > serverMaxXp)
                                      .length
                                  }
                                  )
                                </DropdownMenuItem>
                              )}
                            {program.isCustom && program.custom ? (
                              <>
                                <DropdownMenuItem onClick={() => openEditProgram(program.custom!)}>
                                  <Pencil className="mr-2 size-3.5" />
                                  Edit program
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => openDuplicateProgram(program.custom!)}
                                >
                                  <Copy className="mr-2 size-3.5" />
                                  Duplicate as draft
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setConfirmArchiveProgram(program.custom!)}
                                >
                                  <Archive className="mr-2 size-3.5" />
                                  Archive program
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setConfirmRemoveProgram(program.custom!)}
                                  className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
                                >
                                  <Trash2 className="mr-2 size-3.5" />
                                  Delete draft
                                </DropdownMenuItem>
                              </>
                            ) : (
                              <DropdownMenuItem asChild>
                                <a
                                  href={`/exams/${course.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <ExternalLink className="mr-2 size-3.5" />
                                  Open student page
                                </a>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() =>
                                exportExitExamsCsv(
                                  program.rows,
                                  serverMaxXp,
                                  `${course.id}-sittings.csv`,
                                )
                              }
                            >
                              <FileSpreadsheet className="mr-2 size-3.5 text-emerald-600" />
                              Export program CSV
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                exportExitExamsJson(
                                  program.rows,
                                  serverMaxXp,
                                  `${course.id}-sittings.json`,
                                )
                              }
                            >
                              <FileJson className="mr-2 size-3.5 text-sky-600" />
                              Export program JSON
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Bottom Secondary Workspace Cards: Model exams, MoE blueprint, Programs (69) */}
          <div className="grid gap-4 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setSelectedProgram("");
                setTab("models");
              }}
              className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-sky-300 hover:shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700 cursor-pointer"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                  <Layers className="size-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Model exams</p>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {exitModelSummary.active} of {exitModelSummary.total} on
                    {modelCatalog.isPending ? "" : `, ${exitModelSummary.papers} generated papers`},
                    no XP
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600 dark:text-slate-600" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedProgram("");
                setTab("blueprint");
              }}
              className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-sky-300 hover:shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700 cursor-pointer"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                  <BookOpenCheck className="size-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">MoE blueprint</p>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Competency weights for {blueprintProgramCount} programs
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600 dark:text-slate-600" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedProgram("");
                setTab("programs");
              }}
              className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-sky-300 hover:shadow-sm sm:col-span-2 sm:p-5 lg:col-span-1 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700 cursor-pointer"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Library className="size-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Programs ({ETHIOPIA_EXIT_EXAM_CATALOG.length})
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {authoredProgramCount} with sittings
                    {customPrograms.length > 0
                      ? `, ${customPrograms.length} DB draft${customPrograms.length !== 1 ? "s" : ""}`
                      : ""}
                    , {plannedProgramCount} planned
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600 dark:text-slate-600" />
            </button>
          </div>

          {/* Subtle Archive shortcut even when archive is empty */}
          {totalArchivedCount === 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setTab("archived")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <Archive className="size-3.5" />
                Archive (0)
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Fixed Floating Bulk Action Bar (Program Drill-Down & Archive Views) ── */}
      {selectedIds.size > 0 && (selectedProgram || activeView === "archived") && (
        <>
          <div aria-hidden="true" className="h-24" />
          <div
            role="region"
            aria-label="Bulk sitting actions"
            className="fixed bottom-20 md:bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-[#0b1f3f]/25 bg-white/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              <span className="grid size-5 place-items-center rounded-md bg-[#ea580c] text-xs font-bold text-white">
                {selectedIds.size}
              </span>
              selected
            </span>

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {selectedDraftPublishableCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setPendingPublishIds(selectedArray)}
                  className="admin-sheen-btn h-8 gap-1 rounded-lg bg-[#ea580c] px-3 text-xs font-semibold text-white hover:bg-[#c2410c] cursor-pointer"
                >
                  <Send className="size-3.5" />
                  Publish ({selectedDraftPublishableCount})
                </Button>
              )}
              {selectedActiveCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShuffleTargets(selectedRows.filter((r) => !r.exam.archived))}
                  className="h-8 gap-1 rounded-lg border-amber-300 bg-amber-50 text-xs text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
                >
                  <Shuffle className="size-3.5" />
                  Shuffle
                </Button>
              )}
              {selectedOverXpIds.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmBulkCapXp(true)}
                  className="h-8 gap-1 rounded-lg text-xs cursor-pointer"
                >
                  <Zap className="size-3.5 text-amber-600" />
                  Cap XP ({serverMaxXp})
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  exportExitExamsCsv(selectedRows, serverMaxXp, "exit-exams-selected.csv")
                }
                className="h-8 gap-1 rounded-lg text-xs cursor-pointer"
              >
                <Download className="size-3.5" />
                CSV
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  exportExitExamsJson(selectedRows, serverMaxXp, "exit-exams-selected.json")
                }
                className="h-8 gap-1 rounded-lg text-xs cursor-pointer"
              >
                <FileJson className="size-3.5" />
                JSON
              </Button>
              {selectedLiveCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmBulkUnpublish(true)}
                  className="h-8 gap-1 rounded-lg text-xs cursor-pointer"
                >
                  <X className="size-3.5" />
                  Move to draft
                </Button>
              )}
              {selectedActiveCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmBulkArchive(true)}
                  className="h-8 gap-1 rounded-lg text-xs cursor-pointer"
                >
                  <Archive className="size-3.5" />
                  Archive
                </Button>
              )}
              {selectedArchivedCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    bulkRestoreExams(selectedArray);
                    setSelectedIds(new Set());
                  }}
                  className="h-8 gap-1 rounded-lg border-sky-200 bg-sky-50 text-xs text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 cursor-pointer"
                >
                  <ArchiveRestore className="size-3.5" />
                  Restore
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmBulkDelete(true)}
                className="h-8 gap-1 rounded-lg border-rose-200 text-xs text-rose-600 hover:bg-rose-600 hover:text-white dark:border-rose-900 dark:text-rose-400 cursor-pointer"
              >
                <Trash2 className="size-3.5" />
                Delete
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSelectedIds(new Set())}
                className="h-8 rounded-lg text-xs cursor-pointer"
              >
                Clear
              </Button>
            </div>
          </div>
        </>
      )}

      {/* ── Add / Edit / Duplicate Exit Exam Program Dialog ── */}
      <AddExitProgramDialog
        open={programDialogOpen}
        editingProgram={editingCustomProgram}
        duplicateFrom={duplicateCustomProgram}
        prefillEntry={prefillCatalogEntry}
        existingPrograms={allDbProgramsCustomShape}
        onClose={() => {
          setProgramDialogOpen(false);
          setEditingCustomProgram(null);
          setDuplicateCustomProgram(null);
          setPrefillCatalogEntry(null);
        }}
        onSave={async (input, editingId) => {
          if (editingId) {
            const updated = await updateDbProgram(editingId, input);
            toast.success(`Updated draft ${updated.degree} ${updated.name}`);
          } else {
            const created = await createDbProgram(input);
            toast.success(`Saved ${created.degree} ${created.name} as an unpublished draft`);
            openProgram(created.id, "all");
          }
        }}
      />

      {/* ── Confirm Archive Custom Program ── */}
      <AlertDialog
        open={Boolean(confirmArchiveProgram)}
        onOpenChange={(open) => !open && setConfirmArchiveProgram(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Archive &ldquo;{confirmArchiveProgram?.degree} {confirmArchiveProgram?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This hides the draft program ({confirmArchiveProgram?.code}) from the overview grid
              without deleting it. You can restore it to draft anytime from the Archive view.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (confirmArchiveProgram) {
                  try {
                    await archiveDbProgram(confirmArchiveProgram.id);
                    toast.success(
                      `Archived ${confirmArchiveProgram.degree} ${confirmArchiveProgram.name}`,
                    );
                    if (selectedProgramRaw === confirmArchiveProgram.id) backToPrograms();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Could not archive program");
                  }
                }
                setConfirmArchiveProgram(null);
              }}
            >
              Archive program
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Info Dialog: Custom DB Program Sitting Guard ── */}
      <AlertDialog
        open={Boolean(customSittingInfoProgram)}
        onOpenChange={(open) => !open && setCustomSittingInfoProgram(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Student route not wired yet</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2.5 text-sm text-muted-foreground">
                <p>
                  <strong className="text-foreground">
                    {customSittingInfoProgram?.degree} {customSittingInfoProgram?.name}
                  </strong>{" "}
                  (<code className="font-mono text-xs">{customSittingInfoProgram?.code}</code>) is
                  saved as an unpublished database draft, so its student exam chapters aren&apos;t
                  registered in the exam runner yet.
                </p>
                <p>
                  Format configured:{" "}
                  <strong className="text-foreground">
                    {customSittingInfoProgram?.durationMinutes} min ·{" "}
                    {customSittingInfoProgram?.questionsPerExam} questions
                  </strong>
                  {customSittingInfoProgram?.coreAreas.length
                    ? ` · ${customSittingInfoProgram.coreAreas.length} competency areas`
                    : ""}
                  . Update its details now, or check the MoE blueprint reference while chapters are
                  wired.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const target = customSittingInfoProgram;
                setCustomSittingInfoProgram(null);
                if (target) openEditProgram(target);
              }}
              className="cursor-pointer"
            >
              <Pencil className="mr-1.5 size-3.5" />
              Edit program
            </Button>
            <AlertDialogAction
              onClick={() => {
                setCustomSittingInfoProgram(null);
                setSelectedProgram("");
                setTab("blueprint");
              }}
            >
              Open MoE blueprint
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Global Cap XP ── */}
      <AlertDialog open={confirmGlobalCapXp} onOpenChange={setConfirmGlobalCapXp}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cap displayed XP to {serverMaxXp} for all {overall.overXpRows.length} sittings?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Server rewards already cap at {serverMaxXp} XP per passed chapter. This updates only
              the displayed XP label on your CMS drafts without changing XP rules or publish status.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-600 text-white hover:bg-amber-700"
              onClick={() => {
                normalizeExamsXp(overall.overXpRows.map((r) => r.exam.id));
                setConfirmGlobalCapXp(false);
              }}
            >
              Set all to {serverMaxXp} XP
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Remove Custom Program ── */}
      <AlertDialog
        open={Boolean(confirmRemoveProgram)}
        onOpenChange={(open) => !open && setConfirmRemoveProgram(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove &ldquo;{confirmRemoveProgram?.degree} {confirmRemoveProgram?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the staged program ({confirmRemoveProgram?.code}) from your Exit Exams
              dashboard. Built-in MoE programs and live exams are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={async () => {
                if (confirmRemoveProgram) {
                  try {
                    await deleteDbDraftProgram(confirmRemoveProgram.id);
                    toast.success(
                      `Deleted draft ${confirmRemoveProgram.degree} ${confirmRemoveProgram.name}`,
                    );
                    if (selectedProgramRaw === confirmRemoveProgram.id) backToPrograms();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Could not delete draft");
                  }
                }
                setConfirmRemoveProgram(null);
              }}
            >
              Remove program
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Quality & Answer Distribution Inspector Dialog ── */}
      <SittingQualityDialog
        row={inspectedRow}
        serverMaxXp={serverMaxXp}
        onClose={() => setInspectRowId(null)}
        onOpenQuestions={(exam) => openExamManager(exam, undefined, "questions")}
        onPreview={(exam) => openExamManager(exam, undefined, "preview")}
        onRequestPublish={(exam) => setPendingPublishIds([exam.id])}
        onOpenShuffle={(rows) =>
          setShuffleTargets(
            rows.map((r) => rowsByExamId.get(r.exam.id)).filter((x): x is SittingRow => Boolean(x)),
          )
        }
      />

      {/* ── Safe Option Shuffle Dialog (drafts only, skips letter-referencing questions) ── */}
      <SafeShuffleDialog
        targets={shuffleTargets}
        onClose={() => {
          setShuffleTargets(null);
          setSelectedIds(new Set());
        }}
        onApplyBank={(exam, shuffledBank) => {
          updateExam(exam.id, { ...examToForm(exam), questionBank: shuffledBank });
        }}
      />

      {/* ── Confirm Bulk Cap XP ── */}
      <AlertDialog open={confirmBulkCapXp} onOpenChange={setConfirmBulkCapXp}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cap displayed XP to {serverMaxXp} for {selectedOverXpIds.length} sitting
              {selectedOverXpIds.length !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Server rewards already cap at {serverMaxXp} XP per passed chapter. This updates only
              the displayed XP label in your CMS draft without changing XP rules or publish status.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-600 text-white hover:bg-amber-700"
              onClick={() => {
                normalizeExamsXp(selectedOverXpIds);
                setSelectedIds(new Set());
                setConfirmBulkCapXp(false);
              }}
            >
              Set to {serverMaxXp} XP
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Publish Dialog (single OR bulk) ── */}
      <AlertDialog
        open={Boolean(publishDialogInfo)}
        onOpenChange={(open) => !open && setPendingPublishIds(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {publishDialogInfo?.publishable.length === 1
                ? `Publish "${publishDialogInfo.publishable[0].title}"?`
                : `Publish ${publishDialogInfo?.publishable.length ?? 0} sittings?`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2.5 text-sm text-muted-foreground">
                <p>
                  Published sittings become visible to students and follow server XP and pass rules.
                </p>

                {publishDialogInfo && publishDialogInfo.skewWarnings.length > 0 && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      {publishDialogInfo.skewWarnings.length === 1
                        ? "This sitting has predictable answer positions. You can still publish, or cancel and shuffle answers first."
                        : `${publishDialogInfo.skewWarnings.length} of these sittings have predictable answer positions. You can still publish, or cancel and shuffle answers first.`}
                    </span>
                  </div>
                )}

                {publishDialogInfo && publishDialogInfo.skipped.length > 0 && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200">
                    {publishDialogInfo.skipped.length} sitting
                    {publishDialogInfo.skipped.length !== 1 ? "s" : ""} with blocking issues will be
                    skipped.
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            {publishDialogInfo && publishDialogInfo.publishable.length > 0 && (
              <AlertDialogAction
                onClick={confirmPublish}
                className="bg-gradient-to-r from-sky-600 to-blue-600 text-white hover:from-sky-700 hover:to-blue-700"
              >
                {publishDialogInfo.publishable.length === 1
                  ? "Publish sitting"
                  : `Publish ${publishDialogInfo.publishable.length} sittings`}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Single Delete ── */}
      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete &ldquo;{confirmDelete?.chapterTitle || confirmDelete?.title}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete && isBuiltInExam(confirmDelete, allExams)
                ? `This sitting (${confirmDelete.id}) is built in, so it can't be removed for good. It will be archived: hidden from students, and you can restore it.`
                : `This sitting (${confirmDelete?.id}) will be permanently removed.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (confirmDelete) deleteExam(confirmDelete.id);
                setConfirmDelete(null);
              }}
            >
              Delete sitting
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Bulk Unpublish ── */}
      <AlertDialog open={confirmBulkUnpublish} onOpenChange={setConfirmBulkUnpublish}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Move {selectedLiveCount} live sitting{selectedLiveCount !== 1 ? "s" : ""} back to
              draft?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Students will no longer see these sittings as live until you publish them again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                bulkUnpublishExams(selectedArray);
                setSelectedIds(new Set());
                setConfirmBulkUnpublish(false);
              }}
            >
              Move to draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Bulk Archive ── */}
      <AlertDialog open={confirmBulkArchive} onOpenChange={setConfirmBulkArchive}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Archive {selectedActiveCount} sitting{selectedActiveCount !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Archived sittings are hidden from students without deleting any questions. You can
              restore them as drafts at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                bulkArchiveExams(selectedArray);
                setSelectedIds(new Set());
                setConfirmBulkArchive(false);
              }}
            >
              Archive selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Bulk Delete ── */}
      <AlertDialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedIds.size} sitting{selectedIds.size !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Built-in sittings are archived (hidden from students, and you can restore them).
              Copies and sittings you created are removed permanently.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                bulkDeleteExams(selectedArray);
                setSelectedIds(new Set());
                setConfirmBulkDelete(false);
              }}
            >
              Delete selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {checkingBanks && !storeReady && (
        <span className="sr-only">
          <Loader2 className="animate-spin" />
          Loading Exit Exams
        </span>
      )}
    </div>
  );
}
