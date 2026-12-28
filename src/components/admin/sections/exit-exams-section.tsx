/**
 * Exit Exams admin section (`?section=exitExams`).
 * High-signal SaaS workspace with navy header, clickable KPI cards, readiness breakdown
 * (distinguishing blocking errors, real content warnings, and XP cap notes), program quick-filter
 * chips, Table + Grouped-by-Program views, one-click XP normalization, Programs catalog,
 * Model Exams, and visual MoE Blueprints.
 */
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardList,
  Copy,
  Database,
  Eye,
  GraduationCap,
  Layers,
  LayoutList,
  Library,
  Loader2,
  MoreHorizontal,
  PenLine,
  Pencil,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Table2,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";

import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { ExitBlueprintGuide } from "@/components/admin/exit-blueprint-card";
import { ExitProgramsDirectory } from "@/components/admin/exit-programs-directory";
import {
  CmsErrorState,
  CmsTableSkeleton,
  ExamWorkspaceSwitcher,
  useUrlParamState,
} from "@/components/admin/exams/cms-shell";
import {
  ExamDataTable,
  formatUpdatedLabel,
  matchesUpdatedDateFilter,
  type ExamTableRow,
  type ExamTableSortKey,
  type UpdatedDateFilter,
} from "@/components/admin/exams/exam-data-table";
import { ModelExamsTab } from "@/components/admin/exams/model-exams-tab";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { resolveEffectiveExamQuality, useAdminExamBankReports } from "@/hooks/use-admin-exam-banks";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { EXAM_DIFFICULTIES } from "@/lib/admin-exam-data";
import { RULES } from "@/lib/business-rules";
import type { AdminExam } from "@/lib/admin-types";
import { examCourses, getCourseById, type ExamCourse } from "@/lib/exam-data";
import { getMaxChapterXp } from "@/lib/exam-quality";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { ETHIOPIA_EXIT_EXAM_CATALOG, MOE_EXIT_EXAM_STANDARD } from "@/lib/exit-exam-blueprints";
import { cn } from "@/lib/utils";

type ExitTab = "sittings" | "programs" | "models" | "blueprint";
type StatusFilter = "all" | "published" | "draft" | "archived" | "ready" | "blocking" | "quality";
type ViewMode = "table" | "grouped";
type SittingFilter = "all" | "Mock" | "Regular" | "Re-exam";

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "All sittings",
  published: "Live sittings",
  draft: "Draft sittings",
  archived: "Archived sittings",
  ready: "Ready to publish",
  blocking: "Blocking issues",
  quality: "Quality notes",
};

const SITTING_BADGE_STYLE: Record<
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

function cleanProgramName(rawName: string): string {
  return rawName.replace(/\s*\(Exit Exam\)\s*$/i, "").trim();
}

function shortProgramLabel(course: ExamCourse): string {
  return course.short.replace(/\s*Exit$/i, "").trim();
}

function ProgramThumb({ course, size = "sm" }: { course: ExamCourse; size?: "xs" | "sm" | "md" }) {
  const dims =
    size === "xs" ? "size-4 rounded" : size === "md" ? "size-10 rounded-xl" : "size-7 rounded-lg";
  const initials = (course.courseCode ?? course.short).replace(/-EXIT$/i, "").slice(0, 3);
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden border border-border/80 bg-muted font-bold tracking-tight text-muted-foreground",
        dims,
        size === "xs" ? "text-[7px]" : size === "md" ? "text-[11px]" : "text-[9px]",
      )}
    >
      <span>{initials}</span>
      {course.coverUrl && (
        <img
          src={course.coverUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      )}
    </span>
  );
}

function yearSpan(rows: ExamTableRow[]): string | null {
  const years = rows.map((r) => r.yearEc).filter((y): y is number => typeof y === "number");
  if (years.length === 0) return null;
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? `${max} E.C.` : `${min}–${max} E.C.`;
}

function hasContentWarning(row: ExamTableRow): boolean {
  return row.report.warnings.some((w) => w.code !== "xp_above_server_max");
}

export function ExitExamsSection({ admin }: { admin: AdminDashboardState }) {
  const {
    exams: allExams,
    storeReady,
    setSection,
    openExamManager,
    duplicateExam,
    toggleExamPublished,
    archiveExam,
    restoreExam,
    normalizeExamsXp,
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

  const [tabRaw, setTab] = useUrlParamState("tab", "sittings");
  // Accept typo `tab=modelsn` gracefully so shared/bookmarked links still open Model Exams.
  const activeTab: ExitTab =
    tabRaw === "programs" || tabRaw === "blueprint"
      ? tabRaw
      : tabRaw === "models" || tabRaw === "modelsn"
        ? "models"
        : "sittings";

  const [search, setSearch] = useUrlParamState("q", "");
  const [programFilter, setProgramFilter] = useUrlParamState("program", "all");
  const [fieldFilter, setFieldFilter] = useUrlParamState("field", "all");
  const [yearFilter, setYearFilter] = useUrlParamState("year", "all");
  const [sittingRaw, setSittingFilter] = useUrlParamState("sitting", "all");
  const sittingFilter: SittingFilter =
    sittingRaw === "Mock" || sittingRaw === "Regular" || sittingRaw === "Re-exam"
      ? sittingRaw
      : "all";
  const [statusRaw, setStatusFilter] = useUrlParamState("status", "all");
  const statusFilter: StatusFilter =
    statusRaw === "published" ||
    statusRaw === "draft" ||
    statusRaw === "archived" ||
    statusRaw === "ready" ||
    statusRaw === "blocking" ||
    statusRaw === "quality"
      ? statusRaw
      : "all";
  const [levelFilter, setLevelFilter] = useUrlParamState("level", "all");
  const [dateRaw, setDateFilter] = useUrlParamState("date", "all");
  const dateFilter: UpdatedDateFilter =
    dateRaw === "today" || dateRaw === "7d" || dateRaw === "30d" ? dateRaw : "all";
  const [viewRaw, setViewMode] = useUrlParamState("view", "table");
  const viewMode: ViewMode = viewRaw === "grouped" ? "grouped" : "table";
  const [sortRaw, setSortRaw] = useUrlParamState("sort", "year:desc");
  const [pageRaw, setPageRaw] = useUrlParamState("page", "1");
  const [pageSizeRaw, setPageSizeRaw] = useUrlParamState("pageSize", "15");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [showFilters, setShowFilters] = useState(false);
  const [confirmCapAllXp, setConfirmCapAllXp] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<AdminExam | null>(null);
  const [expandedPrograms, setExpandedPrograms] = useState<Set<string>>(
    () =>
      new Set(
        examCourses
          .filter((c) => c.level === "exit")
          .slice(0, 2)
          .map((c) => c.id),
      ),
  );

  const { debounced: debouncedSearch } = useDebouncedValue(search, 200, { immediateEmpty: true });

  const [sortKey, sortDir] = useMemo((): [ExamTableSortKey, "asc" | "desc"] => {
    const [k, d] = sortRaw.split(":");
    const allowed: ExamTableSortKey[] = [
      "title",
      "group",
      "year",
      "status",
      "bank",
      "duration",
      "passScore",
      "xp",
      "issues",
    ];
    const validKey = allowed.includes(k as ExamTableSortKey) ? (k as ExamTableSortKey) : "year";
    return [validKey, d === "asc" ? "asc" : "desc"];
  }, [sortRaw]);

  const page = Math.max(1, parseInt(pageRaw, 10) || 1);
  const pageSize = [15, 25, 50].includes(Number(pageSizeRaw)) ? Number(pageSizeRaw) : 15;

  const exitCourses = useMemo(() => examCourses.filter((c) => c.level === "exit"), []);
  const exitExams = useMemo(
    () => allExams.filter((e) => getCourseById(e.courseId)?.level === "exit"),
    [allExams],
  );

  const fields = useMemo(
    () => [...new Set(exitCourses.map((c) => c.department).filter(Boolean))].sort() as string[],
    [exitCourses],
  );

  const exitYears = useMemo(
    () =>
      [
        ...new Set(
          exitCourses
            .flatMap((c) => c.chapters.map((ch) => ch.yearEc))
            .filter((y): y is number => typeof y === "number"),
        ),
      ].sort((a, b) => b - a),
    [exitCourses],
  );

  const mockDraftCount = useMemo(
    () =>
      allExams.filter(
        (e) => !e.published && !e.archived && getCourseById(e.courseId)?.level !== "exit",
      ).length,
    [allExams],
  );

  // Build rows with real server-backed quality reports when using curated server banks
  const allRows = useMemo<ExamTableRow[]>(() => {
    return exitExams.map((exam) => {
      const course = getCourseById(exam.courseId);
      const chapterMeta = course?.chapters.find((ch) => ch.id === exam.chapterId);
      const effective = resolveEffectiveExamQuality(exam, serverBankReports);
      return {
        exam,
        title: exam.chapterTitle || exam.title,
        subtitle: chapterMeta?.sitting
          ? chapterMeta.sitting === "Mock"
            ? "Model practice"
            : chapterMeta.sitting
          : undefined,
        sittingType: chapterMeta?.sitting,
        groupLabel: course ? cleanProgramName(course.name) : exam.courseId,
        groupCode: course?.courseCode,
        groupCoverUrl: course?.coverUrl,
        yearEc: chapterMeta?.yearEc ?? null,
        report: effective.report,
        bankCount: effective.bankCount,
        bankSource: effective.source,
        updatedLabel: formatUpdatedLabel(exam.updatedAt),
      };
    });
  }, [exitExams, serverBankReports]);

  const stats = useMemo(() => {
    const activeRows = allRows.filter((r) => !r.exam.archived);
    const published = activeRows.filter((r) => r.exam.published).length;
    const archived = allRows.length - activeRows.length;
    const drafts = activeRows.filter((r) => !r.exam.published).length;
    const readyDrafts = activeRows.filter((r) => !r.exam.published && r.report.canPublish).length;
    const blockingCount = activeRows.filter((r) => !r.report.canPublish).length;
    const contentWarningCount = activeRows.filter(hasContentWarning).length;
    const overXpIds = activeRows.filter((r) => r.exam.xpReward > serverMaxXp).map((r) => r.exam.id);
    const totalQuestions = activeRows.reduce((sum, r) => sum + (r.bankCount ?? 0), 0);
    const publishedPct =
      activeRows.length > 0 ? Math.round((published / activeRows.length) * 100) : 0;
    return {
      total: allRows.length,
      published,
      drafts,
      archived,
      readyDrafts,
      blockingCount,
      contentWarningCount,
      overXpIds,
      overXpCount: overXpIds.length,
      totalQuestions,
      publishedPct,
    };
  }, [allRows, serverMaxXp]);

  const liveCountsByCourseId = useMemo(
    () =>
      new Map(exitCourses.map((c) => [c.id, exitExams.filter((e) => e.courseId === c.id).length])),
    [exitCourses, exitExams],
  );

  const publishedCountsByCourseId = useMemo(
    () =>
      new Map(
        exitCourses.map((c) => [
          c.id,
          exitExams.filter((e) => e.courseId === c.id && e.published && !e.archived).length,
        ]),
      ),
    [exitCourses, exitExams],
  );

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return allRows.filter((row) => {
      const course = getCourseById(row.exam.courseId);
      if (programFilter !== "all" && row.exam.courseId !== programFilter) return false;
      if (fieldFilter !== "all" && (course?.department ?? "Other") !== fieldFilter) return false;
      if (yearFilter !== "all" && String(row.yearEc ?? "") !== yearFilter) return false;
      if (sittingFilter !== "all" && row.sittingType !== sittingFilter) return false;
      if (levelFilter !== "all" && row.exam.difficulty !== levelFilter) return false;
      if (statusFilter === "published" && (!row.exam.published || row.exam.archived)) return false;
      if (statusFilter === "draft" && (row.exam.published || row.exam.archived)) return false;
      if (statusFilter === "archived" && !row.exam.archived) return false;
      if (
        statusFilter === "ready" &&
        (row.exam.archived || row.exam.published || !row.report.canPublish)
      ) {
        return false;
      }
      if (statusFilter === "blocking" && (row.exam.archived || row.report.canPublish)) return false;
      if (statusFilter === "quality" && (row.exam.archived || !hasContentWarning(row))) {
        return false;
      }
      if (!matchesUpdatedDateFilter(row.exam.updatedAt, dateFilter)) return false;
      if (tokens.length === 0) return true;
      const haystack = [
        row.title,
        row.exam.id,
        row.groupLabel,
        row.groupCode ?? getExamThumbnail(row.exam.courseId).courseCode,
        course?.department ?? "",
        row.yearEc ? String(row.yearEc) : "",
        row.subtitle ?? "",
        row.sittingType ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [
    allRows,
    debouncedSearch,
    programFilter,
    fieldFilter,
    yearFilter,
    sittingFilter,
    levelFilter,
    statusFilter,
    dateFilter,
  ]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "title":
          return dir * a.title.localeCompare(b.title);
        case "group":
          return (
            dir * (a.groupLabel.localeCompare(b.groupLabel) || (b.yearEc ?? 0) - (a.yearEc ?? 0))
          );
        case "year":
          return (
            dir * ((a.yearEc ?? 0) - (b.yearEc ?? 0)) || a.groupLabel.localeCompare(b.groupLabel)
          );
        case "status": {
          const rank = (r: ExamTableRow) => (r.exam.archived ? 0 : r.exam.published ? 2 : 1);
          return dir * (rank(a) - rank(b));
        }
        case "bank":
          return (
            dir *
            ((a.bankCount ?? a.exam.questionBank?.length ?? 0) -
              (b.bankCount ?? b.exam.questionBank?.length ?? 0))
          );
        case "duration":
          return dir * (a.exam.duration - b.exam.duration);
        case "passScore":
          return dir * (a.exam.passScore - b.exam.passScore);
        case "xp":
          return dir * (a.exam.xpReward - b.exam.xpReward);
        case "issues": {
          const score = (r: ExamTableRow) =>
            r.report.blocking.length * 100 +
            (hasContentWarning(r) ? 10 : 0) +
            r.report.warnings.length;
          return dir * (score(a) - score(b));
        }
        default:
          return 0;
      }
    });
  }, [filtered, sortKey, sortDir]);

  const groupedByProgram = useMemo(() => {
    const map = new Map<string, ExamTableRow[]>();
    for (const row of sorted) {
      const list = map.get(row.exam.courseId) ?? [];
      list.push(row);
      map.set(row.exam.courseId, list);
    }
    return exitCourses
      .filter((c) => map.has(c.id))
      .map((course) => {
        const rows = [...(map.get(course.id) ?? [])].sort(
          (a, b) => (b.yearEc ?? 0) - (a.yearEc ?? 0) || a.title.localeCompare(b.title),
        );
        return { course, rows };
      });
  }, [sorted, exitCourses]);

  const allProgramsExpanded =
    groupedByProgram.length > 0 && groupedByProgram.every((g) => expandedPrograms.has(g.course.id));

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize],
  );

  // Field, year, sitting type, difficulty, and date sit behind the Filters toggle.
  const advancedFilterCount = [
    fieldFilter,
    yearFilter,
    sittingFilter,
    levelFilter,
    dateFilter,
  ].filter((v) => v !== "all").length;
  const hasFilters =
    search.trim().length > 0 ||
    statusFilter !== "all" ||
    programFilter !== "all" ||
    advancedFilterCount > 0;
  const filtersVisible = showFilters || advancedFilterCount > 0;

  const authoredProgramCount = useMemo(
    () => ETHIOPIA_EXIT_EXAM_CATALOG.filter((p) => Boolean(p.liveCourseId)).length,
    [],
  );

  const clearFilters = () => {
    setSearch("");
    setProgramFilter("all");
    setFieldFilter("all");
    setYearFilter("all");
    setSittingFilter("all");
    setStatusFilter("all");
    setLevelFilter("all");
    setDateFilter("all");
    setPageRaw("1");
  };

  const handleSort = (nextKey: ExamTableSortKey) => {
    const nextDir = sortKey === nextKey && sortDir === "asc" ? "desc" : "asc";
    setSortRaw(`${nextKey}:${nextDir}`);
  };

  const openNewSitting = (course?: ExamCourse) => {
    const target = course ?? exitCourses[0];
    if (target) {
      openExamManager(undefined, {
        courseId: target.id,
        subject: target.category,
        duration: String(target.durationMinutes),
        questions: String(target.questionsPerExam),
        xpReward: String(serverMaxXp),
      });
    } else {
      openExamManager();
    }
  };

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleSelectAll = (ids: string[], checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const toggleProgramExpanded = (courseId: string) =>
    setExpandedPrograms((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });

  const applyStatFilter = (next: StatusFilter) => {
    setTab("sittings");
    setStatusFilter(statusFilter === next ? "all" : next);
    setPageRaw("1");
  };

  const isSittings = activeTab === "sittings";

  return (
    <div className="space-y-5">
      <AdminSectionBanner
        variant="navy"
        eyebrow="National Exit Exams · MoE"
        eyebrowIcon={GraduationCap}
        title="Exit Exams"
        description="Degree exit sittings, 69 MoE programs, full-length model papers, and competency blueprints."
        badges={
          <div className="flex flex-wrap items-center gap-2">
            {checkingBanks ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                <Loader2 className="size-3 animate-spin" />
                Checking server banks…
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                  {stats.published} live
                </span>
                {stats.readyDrafts > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/30 bg-sky-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-100">
                    <CheckCircle2 className="size-3" />
                    {stats.readyDrafts} ready to publish
                  </span>
                )}
                {stats.blockingCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-rose-100">
                    <AlertTriangle className="size-3" />
                    {stats.blockingCount} blocking
                  </span>
                )}
              </>
            )}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExamWorkspaceSwitcher
              active="exitExams"
              mockDrafts={mockDraftCount}
              exitDrafts={stats.drafts}
              onSwitch={(section) => setSection(section)}
            />
            <Button
              size="sm"
              onClick={() => openNewSitting()}
              className="h-9 gap-1.5 rounded-lg bg-sky-500 px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-400 cursor-pointer"
            >
              <Plus className="size-3.5" />
              New sitting
            </Button>
          </div>
        }
      />

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <AdminKpiCard
          label="All sittings"
          value={stats.total}
          sub={
            checkingBanks
              ? `${exitCourses.length} with sittings · ${ETHIOPIA_EXIT_EXAM_CATALOG.length} in catalog`
              : `${exitCourses.length} with sittings · ${ETHIOPIA_EXIT_EXAM_CATALOG.length} in catalog · ${stats.totalQuestions.toLocaleString()} server Qs`
          }
          icon={ClipboardList}
          accent="blue"
          active={isSittings && statusFilter === "all"}
          onClick={() => applyStatFilter("all")}
        />
        <AdminKpiCard
          label="Live"
          value={stats.published}
          sub={`${stats.publishedPct}% published to students`}
          icon={CheckCircle2}
          accent="emerald"
          progress={stats.publishedPct}
          active={isSittings && statusFilter === "published"}
          onClick={() => applyStatFilter("published")}
        />
        <AdminKpiCard
          label="Drafts"
          value={stats.drafts}
          sub={
            checkingBanks
              ? "Checking readiness…"
              : stats.blockingCount > 0
                ? `${stats.readyDrafts} ready · ${stats.blockingCount} blocked`
                : `${stats.readyDrafts} pass publish checks`
          }
          icon={PenLine}
          accent="amber"
          pulseDot={!checkingBanks && stats.readyDrafts > 0}
          active={isSittings && statusFilter === "draft"}
          onClick={() => applyStatFilter("draft")}
        />
        <AdminKpiCard
          label="Archived"
          value={stats.archived}
          sub="Hidden safely without deleting"
          icon={Archive}
          accent="slate"
          active={isSittings && statusFilter === "archived"}
          onClick={() => applyStatFilter("archived")}
        />
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setTab(v)} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs sm:w-auto">
            <TabsTrigger value="sittings" className="gap-1.5 rounded-lg px-3 py-1.5 text-xs">
              <ClipboardList className="size-3.5" />
              Sittings
              <span className="rounded bg-muted px-1.5 py-px font-mono text-[10px] tabular-nums opacity-80">
                {stats.total}
              </span>
            </TabsTrigger>
            <TabsTrigger value="programs" className="gap-1.5 rounded-lg px-3 py-1.5 text-xs">
              <Library className="size-3.5" />
              Programs
              <span className="rounded bg-muted px-1.5 py-px font-mono text-[10px] tabular-nums opacity-80">
                {authoredProgramCount}/{ETHIOPIA_EXIT_EXAM_CATALOG.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="models" className="gap-1.5 rounded-lg px-3 py-1.5 text-xs">
              <Layers className="size-3.5" />
              Model Exams
            </TabsTrigger>
            <TabsTrigger value="blueprint" className="gap-1.5 rounded-lg px-3 py-1.5 text-xs">
              <BookOpenCheck className="size-3.5" />
              MoE Blueprint
            </TabsTrigger>
          </TabsList>

          <div className="hidden items-center gap-2 rounded-lg border border-border/80 bg-card/80 px-2.5 py-1.5 text-[11px] text-muted-foreground lg:flex">
            <span>
              MoE pass:{" "}
              <strong className="font-semibold text-foreground">
                {MOE_EXIT_EXAM_STANDARD.officialPassPercent}%
              </strong>
            </span>
            <span className="text-border">·</span>
            <span>
              Reward cap:{" "}
              <strong className="font-semibold text-foreground">{serverMaxXp} XP</strong>
              <span className="ml-1 opacity-75">({RULES.examPassPercent}%+)</span>
            </span>
          </div>
        </div>

        {/* ── Sittings ── */}
        <TabsContent value="sittings" className="mt-0 space-y-4">
          {bankReportsQuery.isError && (
            <CmsErrorState
              title="Could not fetch live server bank reports"
              message="Displaying local draft metadata until server question bank reports load."
              onRetry={() => void bankReportsQuery.refetch()}
            />
          )}

          {/* Compact XP Normalization Notice when legacy sittings exceed server payout cap */}
          {!checkingBanks && stats.overXpCount > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Zap className="size-4" />
                </span>
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-foreground">
                    {stats.overXpCount} sitting{stats.overXpCount !== 1 ? "s" : ""} display XP above
                    the {serverMaxXp} XP server cap
                  </p>
                  <p className="text-muted-foreground">
                    Students earn at most {serverMaxXp} XP per chapter pass ({RULES.examPassPercent}
                    %+). This warning does not block publishing — normalize displayed XP to clear
                    it.
                    {stats.contentWarningCount > 0 && (
                      <>
                        {" "}
                        <button
                          type="button"
                          onClick={() => applyStatFilter("quality")}
                          className="font-semibold text-amber-800 underline hover:no-underline dark:text-amber-300 cursor-pointer"
                        >
                          {stats.contentWarningCount} also have answer-distribution notes →
                        </button>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setConfirmCapAllXp(true)}
                className="h-8 shrink-0 gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                <Zap className="size-3.5" />
                Set all to {serverMaxXp} XP
              </Button>
            </div>
          )}

          <Card className="admin-3d-card rounded-2xl bg-card">
            <CardHeader className="gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-serif text-lg text-slate-900 dark:text-white">
                  {STATUS_LABELS[statusFilter]}
                </CardTitle>
                <CardDescription>
                  Showing {sorted.length} of {allRows.length} sittings
                  {programFilter !== "all"
                    ? ` in ${cleanProgramName(getCourseById(programFilter)?.name ?? programFilter)}`
                    : ""}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!checkingBanks && stats.blockingCount > 0 && (
                  <button
                    type="button"
                    aria-pressed={statusFilter === "blocking"}
                    onClick={() => applyStatFilter("blocking")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                      statusFilter === "blocking"
                        ? "border-rose-600 bg-rose-600 text-white"
                        : "border-rose-500/35 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300",
                    )}
                  >
                    <AlertTriangle className="size-3.5" />
                    {stats.blockingCount} blocking
                  </button>
                )}
                {!checkingBanks && stats.contentWarningCount > 0 && (
                  <button
                    type="button"
                    aria-pressed={statusFilter === "quality"}
                    onClick={() => applyStatFilter("quality")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                      statusFilter === "quality"
                        ? "border-amber-600 bg-amber-600 text-white"
                        : "border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/15 dark:text-amber-300",
                    )}
                  >
                    <AlertTriangle className="size-3.5" />
                    {stats.contentWarningCount} skew note
                    {stats.contentWarningCount !== 1 ? "s" : ""}
                  </button>
                )}
                {hasFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={clearFilters}
                    className="h-8 gap-1 text-xs text-sky-700 hover:bg-sky-500/10 dark:text-sky-400 cursor-pointer"
                  >
                    <X className="size-3.5" />
                    Clear filters
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Search + View Switcher + Filters */}
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1 lg:max-w-sm">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="exit-sittings-search"
                    aria-label="Search exit exam sittings"
                    placeholder="Search sitting, program, code or year…"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPageRaw("1");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && search) {
                        e.preventDefault();
                        setSearch("");
                        setPageRaw("1");
                      }
                    }}
                    className="h-9 rounded-lg border-border bg-background pl-9 pr-8 text-sm"
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setSearch("");
                        setPageRaw("1");
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    aria-expanded={filtersVisible}
                    onClick={() => setShowFilters((v) => !v)}
                    className={cn(
                      "h-9 gap-1.5 rounded-lg text-xs cursor-pointer",
                      filtersVisible &&
                        "border-sky-500/50 bg-sky-500/[0.06] text-sky-700 dark:text-sky-300",
                    )}
                  >
                    <SlidersHorizontal className="size-3.5" />
                    Filters
                    {advancedFilterCount > 0 && (
                      <span className="rounded-full bg-sky-600 px-1.5 text-[10px] font-semibold text-white">
                        {advancedFilterCount}
                      </span>
                    )}
                  </Button>

                  {viewMode === "grouped" && groupedByProgram.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 gap-1 rounded-lg px-2.5 text-xs cursor-pointer"
                      onClick={() =>
                        setExpandedPrograms(
                          allProgramsExpanded
                            ? new Set()
                            : new Set(groupedByProgram.map((g) => g.course.id)),
                        )
                      }
                    >
                      {allProgramsExpanded ? (
                        <>
                          <ChevronsDownUp className="size-3.5" />
                          <span className="hidden sm:inline">Collapse all</span>
                        </>
                      ) : (
                        <>
                          <ChevronsUpDown className="size-3.5" />
                          <span className="hidden sm:inline">Expand all</span>
                        </>
                      )}
                    </Button>
                  )}

                  <div className="flex h-9 rounded-lg border border-border bg-muted/40 p-0.5">
                    <button
                      type="button"
                      aria-pressed={viewMode === "table"}
                      onClick={() => setViewMode("table")}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
                        viewMode === "table"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Table2 className="size-3.5" />
                      <span className="hidden sm:inline">Table</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={viewMode === "grouped"}
                      onClick={() => setViewMode("grouped")}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
                        viewMode === "grouped"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <LayoutList className="size-3.5" />
                      <span className="hidden sm:inline">Programs</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Status Pills + Program Chips */}
              <div className="space-y-2">
                <div
                  role="group"
                  aria-label="Filter exit exam sittings by status"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      ["all", "All", stats.total],
                      ["draft", "Drafts", stats.drafts],
                      ["ready", "Ready to publish", stats.readyDrafts],
                      ["published", "Live", stats.published],
                      ["archived", "Archived", stats.archived],
                    ] as const
                  ).map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={statusFilter === key}
                      onClick={() => {
                        setStatusFilter(statusFilter === key && key !== "all" ? "all" : key);
                        setPageRaw("1");
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer",
                        statusFilter === key
                          ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                          : "border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <span>{label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 font-mono text-[10px] tabular-nums",
                          statusFilter === key
                            ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Program Quick-Filter Strip */}
                <div
                  role="group"
                  aria-label="Filter by degree program"
                  className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
                >
                  <button
                    type="button"
                    aria-pressed={programFilter === "all"}
                    onClick={() => {
                      setProgramFilter("all");
                      setPageRaw("1");
                    }}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer",
                      programFilter === "all"
                        ? "border-sky-600 bg-sky-600/10 text-sky-800 dark:border-sky-400/50 dark:bg-sky-400/15 dark:text-sky-200"
                        : "border-border/80 bg-muted/25 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    All programs
                  </button>
                  {exitCourses.map((course) => {
                    const active = programFilter === course.id;
                    const count = liveCountsByCourseId.get(course.id) ?? 0;
                    return (
                      <button
                        key={course.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setProgramFilter(active ? "all" : course.id);
                          setPageRaw("1");
                        }}
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[11.5px] font-medium transition cursor-pointer",
                          active
                            ? "border-sky-600 bg-sky-600/10 text-sky-800 dark:border-sky-400/50 dark:bg-sky-400/15 dark:text-sky-200"
                            : "border-border/80 bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                        )}
                      >
                        <ProgramThumb course={course} size="xs" />
                        <span>{shortProgramLabel(course)}</span>
                        <span className="font-mono text-[10px] opacity-70 tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Advanced Filters Drawer */}
              {filtersVisible && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-3 lg:grid-cols-5">
                  <Select
                    value={fieldFilter}
                    onValueChange={(v) => {
                      setFieldFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by field"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="Field" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All fields</SelectItem>
                      {fields.map((f) => (
                        <SelectItem key={f} value={f}>
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={yearFilter}
                    onValueChange={(v) => {
                      setYearFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by Ethiopian Calendar year"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="E.C. year" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All years</SelectItem>
                      {exitYears.map((y) => (
                        <SelectItem key={y} value={String(y)}>
                          {y} E.C.
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={sittingFilter}
                    onValueChange={(v) => {
                      setSittingFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by sitting type"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="Sitting type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All types</SelectItem>
                      <SelectItem value="Mock">Model paper</SelectItem>
                      <SelectItem value="Regular">Regular sitting</SelectItem>
                      <SelectItem value="Re-exam">Re-exam</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={levelFilter}
                    onValueChange={(v) => {
                      setLevelFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by level"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="Level" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All levels</SelectItem>
                      {EXAM_DIFFICULTIES.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={dateFilter}
                    onValueChange={(v) => {
                      setDateFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by updated date"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="Updated" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any date</SelectItem>
                      <SelectItem value="today">Last 24 hours</SelectItem>
                      <SelectItem value="7d">Last 7 days</SelectItem>
                      <SelectItem value="30d">Last 30 days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Content */}
              {!storeReady || checkingBanks ? (
                <CmsTableSkeleton rows={6} />
              ) : viewMode === "table" ? (
                <ExamDataTable
                  variant="exit"
                  rows={pageRows}
                  totalFiltered={sorted.length}
                  page={safePage}
                  pageSize={pageSize}
                  onPageChange={(next) => setPageRaw(String(next))}
                  onPageSizeChange={(next) => {
                    setPageSizeRaw(String(next));
                    setPageRaw("1");
                  }}
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={handleSort}
                  selected={selected}
                  onToggleSelect={toggleSelect}
                  onToggleSelectAll={toggleSelectAll}
                  onClearSelection={() => setSelected(new Set())}
                  onBulkPublish={(ids) => {
                    bulkPublishExams(ids);
                    setSelected(new Set());
                  }}
                  onBulkUnpublish={(ids) => {
                    bulkUnpublishExams(ids);
                    setSelected(new Set());
                  }}
                  onBulkArchive={(ids) => {
                    bulkArchiveExams(ids);
                    setSelected(new Set());
                  }}
                  onBulkRestore={(ids) => {
                    bulkRestoreExams(ids);
                    setSelected(new Set());
                  }}
                  onBulkFixXp={(ids) => {
                    normalizeExamsXp(ids);
                    setSelected(new Set());
                  }}
                  onBulkDelete={(ids) => {
                    bulkDeleteExams(ids);
                    setSelected(new Set());
                  }}
                  onEdit={(exam) => openExamManager(exam)}
                  onFixQuestions={(exam) => openExamManager(exam, undefined, "questions")}
                  onFixXp={(exam) => normalizeExamsXp([exam.id])}
                  onPreview={(exam) => openExamManager(exam, undefined, "preview")}
                  onDuplicate={(exam) => duplicateExam(exam.id)}
                  onTogglePublish={(exam) => toggleExamPublished(exam.id)}
                  onArchive={(exam) => archiveExam(exam.id)}
                  onRestore={(exam) => restoreExam(exam.id)}
                  onDelete={(exam) => deleteExam(exam.id)}
                  emptyState={
                    <AdminEmptyState
                      icon={ClipboardList}
                      title="No exit exam sittings match"
                      description="Try clearing filters or create a new sitting."
                      action={
                        hasFilters ? (
                          <Button size="sm" variant="outline" onClick={clearFilters}>
                            Clear filters
                          </Button>
                        ) : undefined
                      }
                    />
                  }
                />
              ) : groupedByProgram.length === 0 ? (
                <AdminEmptyState
                  icon={ClipboardList}
                  title="No exit exam sittings match"
                  description="Try clearing your search or picking another filter."
                  action={
                    hasFilters ? (
                      <Button size="sm" variant="outline" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-3">
                  {selected.size > 0 && (
                    <div
                      role="region"
                      aria-label="Bulk actions"
                      className="sticky bottom-3 z-30 flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/40 bg-card/95 px-4 py-2.5 shadow-lg backdrop-blur-md"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-foreground">
                        <span className="grid size-5 place-items-center rounded-md bg-sky-600 text-[10px] font-bold text-white">
                          {selected.size}
                        </span>
                        selected
                      </span>
                      <div className="ml-auto flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          className="h-8 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700 cursor-pointer"
                          onClick={() => {
                            bulkPublishExams([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <Send className="size-3.5" />
                          Publish valid
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 border-amber-500/35 bg-amber-500/10 text-xs text-amber-800 hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                          onClick={() => {
                            normalizeExamsXp([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <Zap className="size-3.5" />
                          Cap XP {serverMaxXp}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 bg-card text-xs cursor-pointer"
                          onClick={() => {
                            bulkUnpublishExams([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <X className="size-3.5" />
                          Draft
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 bg-card text-xs cursor-pointer"
                          onClick={() => {
                            bulkArchiveExams([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <Archive className="size-3.5" />
                          Archive
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 bg-card text-xs text-sky-700 dark:text-sky-400 cursor-pointer"
                          onClick={() => {
                            bulkRestoreExams([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <ArchiveRestore className="size-3.5" />
                          Restore
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs cursor-pointer"
                          onClick={() => setSelected(new Set())}
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                  )}

                  {groupedByProgram.map(({ course, rows }) => {
                    const expanded = expandedPrograms.has(course.id);
                    const activeRows = rows.filter((r) => !r.exam.archived);
                    const pubCount = activeRows.filter((r) => r.exam.published).length;
                    const readyDraftIds = activeRows
                      .filter((r) => !r.exam.published && r.report.canPublish)
                      .map((r) => r.exam.id);
                    const bankTotal = activeRows.reduce((s, r) => s + (r.bankCount ?? 0), 0);
                    const pct =
                      activeRows.length > 0 ? Math.round((pubCount / activeRows.length) * 100) : 0;
                    const selCount = rows.filter((r) => selected.has(r.exam.id)).length;
                    const allSel = rows.length > 0 && selCount === rows.length;
                    const span = yearSpan(rows);

                    return (
                      <section
                        key={course.id}
                        className="overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-sky-500/30"
                      >
                        <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <Checkbox
                              checked={allSel || (selCount > 0 && "indeterminate")}
                              onCheckedChange={(v) =>
                                toggleSelectAll(
                                  rows.map((r) => r.exam.id),
                                  v === true,
                                )
                              }
                              aria-label={`Select all sittings in ${cleanProgramName(course.name)}`}
                            />
                            <button
                              type="button"
                              onClick={() => toggleProgramExpanded(course.id)}
                              aria-expanded={expanded}
                              className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                            >
                              {expanded ? (
                                <ChevronDown className="size-4 shrink-0 text-foreground/70" />
                              ) : (
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                              )}
                              <ProgramThumb course={course} size="md" />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-sm font-semibold text-foreground">
                                    {cleanProgramName(course.name)}
                                  </span>
                                  {course.courseCode && (
                                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                                      {course.courseCode}
                                    </span>
                                  )}
                                  {course.department && (
                                    <span className="rounded-full border border-border bg-background px-2 py-px text-[10px] font-medium text-muted-foreground">
                                      {course.department}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                                  <span>
                                    <strong className="font-semibold text-foreground">
                                      {rows.length}
                                    </strong>{" "}
                                    sitting{rows.length !== 1 ? "s" : ""}
                                  </span>
                                  {span && <span>{span}</span>}
                                  <span className="inline-flex items-center gap-1">
                                    <Database className="size-3 text-sky-600 dark:text-sky-400" />
                                    {bankTotal.toLocaleString()} server Qs
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                                      <span
                                        className="block h-full rounded-full bg-emerald-500 transition-all"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </span>
                                    <span>
                                      {pubCount}/{activeRows.length} live
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </button>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 pl-7 sm:pl-0">
                            {readyDraftIds.length > 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1 rounded-lg border-emerald-500/30 bg-emerald-500/[0.08] px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
                                onClick={() => bulkPublishExams(readyDraftIds)}
                              >
                                <Send className="size-3" />
                                Publish ({readyDraftIds.length})
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-8 gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                              onClick={() => openNewSitting(course)}
                            >
                              <Plus className="size-3.5" />
                              <span className="hidden md:inline">Add</span>
                            </Button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="divide-y divide-border/70 border-t border-border bg-muted/15">
                            {rows.map((row) => {
                              const { exam, report } = row;
                              const isSel = selected.has(exam.id);
                              const bankCount = row.bankCount ?? exam.questionBank?.length ?? 0;
                              const xpTooHigh = exam.xpReward > serverMaxXp;
                              const skewWarn = hasContentWarning(row);
                              const sBadge = row.sittingType
                                ? SITTING_BADGE_STYLE[row.sittingType]
                                : null;
                              return (
                                <div
                                  key={exam.id}
                                  className={cn(
                                    "flex flex-col gap-2 px-4 py-2.5 transition-colors hover:bg-sky-500/[0.03] sm:flex-row sm:items-center",
                                    isSel && "bg-sky-500/[0.07]",
                                  )}
                                >
                                  <div className="flex min-w-0 flex-1 items-center gap-3 pl-0 sm:pl-6">
                                    <Checkbox
                                      checked={isSel}
                                      onCheckedChange={() => toggleSelect(exam.id)}
                                      aria-label={`Select ${row.title}`}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => openExamManager(exam)}
                                          className="truncate text-left text-xs font-semibold text-foreground hover:text-sky-600 hover:underline dark:hover:text-sky-400 cursor-pointer"
                                        >
                                          {row.title}
                                        </button>
                                        {sBadge && (
                                          <span
                                            className={cn(
                                              "rounded border px-1.5 py-px text-[10px] font-semibold",
                                              sBadge.className,
                                            )}
                                          >
                                            {sBadge.label}
                                          </span>
                                        )}
                                        <span className="font-mono text-[10px] text-muted-foreground">
                                          {exam.id}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                                        <span>
                                          <strong className="font-medium text-foreground">
                                            {bankCount}
                                          </strong>{" "}
                                          → {exam.questions} Qs
                                        </span>
                                        <span>{exam.duration}m</span>
                                        <span>{exam.passScore}% pass</span>
                                        <span
                                          className={cn(
                                            xpTooHigh &&
                                              "font-medium text-amber-700 dark:text-amber-400",
                                          )}
                                        >
                                          {serverMaxXp} XP
                                          {xpTooHigh ? ` (stored ${exam.xpReward})` : ""}
                                        </span>
                                        {!report.canPublish ? (
                                          <span className="text-rose-600 dark:text-rose-400">
                                            {report.blocking.length} blocking
                                          </span>
                                        ) : skewWarn ? (
                                          <span className="text-amber-700 dark:text-amber-400">
                                            Answer skew
                                          </span>
                                        ) : null}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center justify-end gap-1.5 pl-7 sm:pl-0">
                                    {exam.archived ? (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-400/35 bg-slate-500/10 px-2 py-0.5 text-[10.5px] font-medium text-slate-700 dark:text-slate-300">
                                        <Archive className="size-3" />
                                        Archived
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => toggleExamPublished(exam.id)}
                                        title={
                                          exam.published
                                            ? "Click to move to draft"
                                            : "Click to publish"
                                        }
                                        className={cn(
                                          "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition cursor-pointer",
                                          exam.published
                                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/18 dark:text-emerald-300"
                                            : "border-slate-300/80 bg-background text-slate-600 hover:border-emerald-500/40 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-300",
                                        )}
                                      >
                                        <span
                                          className={cn(
                                            "size-1.5 rounded-full",
                                            exam.published ? "bg-emerald-500" : "bg-slate-400",
                                          )}
                                        />
                                        {exam.published ? "Live" : "Draft"}
                                      </button>
                                    )}
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      aria-label={`Preview ${row.title}`}
                                      className="size-7 rounded-lg p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                                      onClick={() => openExamManager(exam, undefined, "preview")}
                                    >
                                      <Eye className="size-3.5" />
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      aria-label={`Edit ${row.title}`}
                                      className="size-7 rounded-lg p-0 text-muted-foreground hover:text-sky-600 cursor-pointer"
                                      onClick={() => openExamManager(exam)}
                                    >
                                      <Pencil className="size-3.5" />
                                    </Button>
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="ghost"
                                          className="size-7 rounded-lg p-0 text-muted-foreground hover:text-foreground"
                                          aria-label={`More actions for ${row.title}`}
                                        >
                                          <MoreHorizontal className="size-3.5" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="w-44">
                                        <DropdownMenuItem
                                          onClick={() =>
                                            openExamManager(exam, undefined, "questions")
                                          }
                                        >
                                          <Check className="mr-2 size-3.5" />
                                          Question editor
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => duplicateExam(exam.id)}>
                                          <Copy className="mr-2 size-3.5" />
                                          Duplicate
                                        </DropdownMenuItem>
                                        {xpTooHigh && (
                                          <DropdownMenuItem
                                            onClick={() => normalizeExamsXp([exam.id])}
                                          >
                                            <Zap className="mr-2 size-3.5 text-amber-600" />
                                            Cap XP to {serverMaxXp}
                                          </DropdownMenuItem>
                                        )}
                                        {exam.archived ? (
                                          <DropdownMenuItem onClick={() => restoreExam(exam.id)}>
                                            <ArchiveRestore className="mr-2 size-3.5 text-sky-600" />
                                            Restore to draft
                                          </DropdownMenuItem>
                                        ) : (
                                          <DropdownMenuItem onClick={() => archiveExam(exam.id)}>
                                            <Archive className="mr-2 size-3.5" />
                                            Archive
                                          </DropdownMenuItem>
                                        )}
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                          onClick={() => setConfirmDelete(exam)}
                                          className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
                                        >
                                          <Trash2 className="mr-2 size-3.5" />
                                          Delete
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Programs ── */}
        <TabsContent value="programs" className="mt-0">
          <ExitProgramsDirectory
            liveCountsByCourseId={liveCountsByCourseId}
            publishedCountsByCourseId={publishedCountsByCourseId}
            onFocusLiveCourse={(courseId) => {
              setProgramFilter(courseId);
              setStatusFilter("all");
              setPageRaw("1");
              setTab("sittings");
            }}
            onCreateProgramExam={(prog) => {
              openExamManager(undefined, {
                title: `${prog.degree} ${prog.name} — Practice Set`,
                subject: prog.track,
                duration: "120",
                questions: "100",
                passScore: "60",
                xpReward: String(serverMaxXp),
                description: `Practice set aligned to MoE ${prog.name} (${prog.code}) competency areas: ${prog.coreAreas.join(", ")}.`,
              });
            }}
          />
        </TabsContent>

        {/* ── Model Exams ── */}
        <TabsContent value="models" className="mt-0">
          <ModelExamsTab level="exit" />
        </TabsContent>

        {/* ── MoE Blueprint ── */}
        <TabsContent value="blueprint" className="mt-0">
          <ExitBlueprintGuide
            alwaysOpen
            onViewSittings={(courseId) => {
              setProgramFilter(courseId);
              setStatusFilter("all");
              setPageRaw("1");
              setTab("sittings");
            }}
          />
        </TabsContent>
      </Tabs>

      {/* Confirm Single Delete (Programs grouped view) */}
      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete &ldquo;{confirmDelete?.chapterTitle || confirmDelete?.title}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This sitting ({confirmDelete?.id}) will be permanently removed from your CMS draft
              list.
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

      {/* Confirm Bulk Cap XP */}
      <AlertDialog open={confirmCapAllXp} onOpenChange={setConfirmCapAllXp}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cap XP to {serverMaxXp} across {stats.overXpCount} sitting
              {stats.overXpCount !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Students can earn at most {serverMaxXp} XP per passed chapter on the server (
              {RULES.examPassPercent}%+ pass). Updating displayed XP to {serverMaxXp} removes
              inaccurate reward labels and clears the XP cap warning on those sittings.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-600 text-white hover:bg-amber-700"
              onClick={() => {
                normalizeExamsXp(stats.overXpIds);
                setConfirmCapAllXp(false);
              }}
            >
              Set all to {serverMaxXp} XP
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
