import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardList,
  Copy,
  Eye,
  FileQuestion,
  LayoutList,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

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
import { AdminEmptyState } from "@/components/admin/admin-ui";
import { CmsTableSkeleton } from "@/components/admin/exams/cms-shell";
import { ExitBlueprintGuide } from "@/components/admin/exit-blueprint-card";
import { ExitProgramsDirectory } from "@/components/admin/exit-programs-directory";
import { ModelExamsCard } from "@/components/admin/model-exams-card";
import { getExitBlueprint } from "@/lib/exit-exam-blueprints";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import {
  resolveEffectiveExamQuality,
  useAdminExamBankReports,
  type EffectiveExamQuality,
} from "@/hooks/use-admin-exam-banks";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  buildRealExamStats,
  EXAM_DIFFICULTIES,
  realStatsKey,
  type ExamRealStats,
} from "@/lib/admin-exam-data";
import { RULES, examPassXp } from "@/lib/business-rules";
import type { AdminExam } from "@/lib/admin-types";
import type { ExamFormData } from "@/components/admin/forms/exam-form";
import { examToForm } from "@/components/admin/forms/exam-form";
import { examCourses, getCourseById } from "@/lib/exam-data";
import { summarizeBlockingReasons } from "@/lib/exam-quality";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { cn } from "@/lib/utils";

// ─── helpers ──────────────────────────────────────────────────────────────────

type ExamSortKey = "title" | "attempts" | "passScore" | "xp" | "status" | "bank";

function SortableHead({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  className,
}: {
  label: string;
  sortKey: ExamSortKey;
  activeKey: ExamSortKey | null;
  dir: "asc" | "desc";
  onSort: (key: ExamSortKey) => void;
  className?: string;
}) {
  const active = activeKey === sortKey;
  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-foreground cursor-pointer",
          active && "font-semibold text-foreground",
        )}
      >
        {label}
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

function patchExamForm(
  exam: AdminExam,
  patch: Partial<
    Pick<AdminExam, "xpReward" | "passScore" | "duration" | "published" | "etbReward" | "badge">
  >,
): ExamFormData {
  return {
    ...examToForm(exam),
    xpReward: String(patch.xpReward ?? exam.xpReward),
    etbReward: String(patch.etbReward ?? exam.etbReward ?? 25),
    badge: patch.badge ?? exam.badge ?? "",
    passScore: String(patch.passScore ?? exam.passScore),
    duration: String(patch.duration ?? exam.duration),
    published: patch.published ?? exam.published,
  };
}

// ─── main section ─────────────────────────────────────────────────────────────

export function ExamsSection({
  admin,
  mode = "mock",
}: {
  admin: AdminDashboardState;
  mode?: "mock" | "exit";
}) {
  const {
    exams: allExams,
    storeReady,
    searchQuery,
    setSearchQuery,
    toggleExamPublished,
    openExamManager,
    duplicateExam,
    publishCourseExams,
    bulkPublishExams,
    bulkUnpublishExams,
    bulkDeleteExams,
    deleteExam,
    updateExam,
  } = admin;

  const { data: serverBankReports, isLoading: bankReportsLoading } = useAdminExamBankReports();
  const checkingBanks = bankReportsLoading && !serverBankReports;

  const isExitMode = mode === "exit";
  const coursePool = useMemo(
    () => examCourses.filter((c) => (isExitMode ? c.level === "exit" : c.level !== "exit")),
    [isExitMode],
  );
  const exams = useMemo(
    () =>
      allExams.filter((e) => {
        const isExit = getCourseById(e.courseId)?.level === "exit";
        return isExitMode ? isExit : !isExit;
      }),
    [allExams, isExitMode],
  );

  const openNewExam = () => {
    if (isExitMode && coursePool[0]) {
      const c = coursePool[0];
      openExamManager(undefined, {
        courseId: c.id,
        subject: c.category,
        duration: String(c.durationMinutes),
        questions: String(c.questionsPerExam),
      });
    } else {
      openExamManager();
    }
  };

  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [categoryTab, setCategoryTab] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const { debounced: debouncedSearch, pending: isSearchPending } = useDebouncedValue(
    searchQuery,
    250,
    { immediateEmpty: true },
  );
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(
    () => new Set(coursePool.slice(0, 2).map((c) => c.id)),
  );
  const [viewMode, setViewMode] = useState<"grouped" | "table">("grouped");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<AdminExam | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const categoryTabs = useMemo(() => {
    const labelOf = (e: AdminExam) => {
      const course = getCourseById(e.courseId);
      return isExitMode
        ? (course?.department ?? "Other")
        : (course?.category ?? e.subject ?? "Common");
    };
    const counts = new Map<string, number>();
    for (const e of exams) {
      const key = labelOf(e);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const order = isExitMode
      ? ["Computing", "Engineering", "Business", "Law", "Health", "Other"]
      : ["Natural Science", "Social Science", "Common"];
    const ordered = [...counts.entries()].sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a[0].localeCompare(b[0]);
    });
    return [
      { key: "all", label: "All", count: exams.length },
      ...ordered.map(([k, count]) => ({ key: k, label: k, count })),
    ];
  }, [exams, isExitMode]);

  const exitYears = useMemo(
    () =>
      [
        ...new Set(
          coursePool
            .flatMap((c) => c.chapters.map((ch) => ch.yearEc))
            .filter((y): y is number => typeof y === "number"),
        ),
      ].sort((a, b) => b - a),
    [coursePool],
  );

  // ── derived ────────────────────────────────────────────────────────────────
  const [realStats] = useState(() => buildRealExamStats());

  const qualityById = useMemo(() => {
    const map = new Map<string, EffectiveExamQuality>();
    for (const e of exams) map.set(e.id, resolveEffectiveExamQuality(e, serverBankReports));
    return map;
  }, [exams, serverBankReports]);

  const stats = useMemo(() => {
    const published = exams.filter((e) => e.published).length;
    const totalQuestions = exams.reduce(
      (sum, e) => sum + (qualityById.get(e.id)?.bankCount ?? 0),
      0,
    );
    let totalAttempts = 0;
    let totalPassed = 0;
    for (const e of exams) {
      const s = realStats.get(realStatsKey(e));
      if (!s) continue;
      totalAttempts += s.attempts;
      totalPassed += Math.round((s.passRate / 100) * s.attempts);
    }
    const withIssues = exams.filter(
      (e) => qualityById.get(e.id)?.report.canPublish === false,
    ).length;
    const withWarnings = exams.filter((e) => {
      const r = qualityById.get(e.id)?.report;
      return r?.canPublish && r.warnings.length > 0;
    }).length;
    return {
      total: exams.length,
      published,
      drafts: exams.length - published,
      courses: coursePool.length,
      totalQuestions,
      totalAttempts,
      passRate: totalAttempts > 0 ? Math.round((totalPassed / totalAttempts) * 100) : null,
      withIssues,
      withWarnings,
    };
  }, [exams, realStats, qualityById, coursePool.length]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return exams.filter((e) => {
      if (statusFilter === "published" && !e.published) return false;
      if (statusFilter === "draft" && e.published) return false;
      if (difficultyFilter !== "all" && e.difficulty !== difficultyFilter) return false;
      const course = getCourseById(e.courseId);
      const catKey = isExitMode
        ? (course?.department ?? "Other")
        : (course?.category ?? e.subject ?? "Common");
      if (categoryTab !== "all" && catKey !== categoryTab) return false;
      if (isExitMode && yearFilter !== "all") {
        const matchCh = course?.chapters.find((ch) => ch.id === e.chapterId);
        const yearStr = String(matchCh?.yearEc ?? "");
        if (yearStr !== yearFilter && !e.chapterTitle.includes(yearFilter)) return false;
      }
      if (tokens.length === 0) return true;
      const displayCode =
        course?.courseCode ?? (course ? getExamThumbnail(e.courseId).courseCode : "");
      const haystack = [
        e.id,
        e.title,
        e.chapterTitle,
        e.courseId,
        e.subject,
        course?.department ?? "",
        displayCode,
        course?.name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [exams, statusFilter, categoryTab, yearFilter, difficultyFilter, debouncedSearch, isExitMode]);

  const groupedByCategory = useMemo(() => {
    const catMap = new Map<string, Map<string, AdminExam[]>>();
    for (const exam of filtered) {
      const course = getCourseById(exam.courseId);
      const catKey = isExitMode
        ? (course?.department ?? "Other")
        : (course?.category ?? exam.subject ?? "Common");
      const courseId = exam.courseId || "uncategorized";
      let courseMap = catMap.get(catKey);
      if (!courseMap) {
        courseMap = new Map<string, AdminExam[]>();
        catMap.set(catKey, courseMap);
      }
      const list = courseMap.get(courseId) ?? [];
      list.push(exam);
      courseMap.set(courseId, list);
    }
    const order = isExitMode
      ? ["Computing", "Engineering", "Business", "Law", "Health", "Other"]
      : ["Natural Science", "Social Science", "Common"];
    return [...catMap.entries()]
      .sort((a, b) => {
        const ia = order.indexOf(a[0]);
        const ib = order.indexOf(b[0]);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a[0].localeCompare(b[0]);
      })
      .map(([cat, courseMap]) => ({
        category: cat,
        courses: [...courseMap.entries()].sort((a, b) => {
          const nameA = getCourseById(a[0])?.name ?? a[0];
          const nameB = getCourseById(b[0])?.name ?? b[0];
          return nameA.localeCompare(nameB);
        }),
        examCount: [...courseMap.values()].reduce((s, list) => s + list.length, 0),
      }));
  }, [filtered, isExitMode]);

  const visibleCourseIds = useMemo(
    () => groupedByCategory.flatMap((g) => g.courses.map(([courseId]) => courseId)),
    [groupedByCategory],
  );
  const allCoursesExpanded =
    visibleCourseIds.length > 0 && visibleCourseIds.every((id) => expandedCourses.has(id));

  const expandAllCourses = () => setExpandedCourses(new Set(visibleCourseIds));
  const collapseAllCourses = () => setExpandedCourses(new Set());

  // ── table-view sorting ─────────────────────────────────────────────────────
  const [sortKey, setSortKey] = useState<ExamSortKey | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const toggleSort = (key: ExamSortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const sortedForTable = useMemo(() => {
    if (!sortKey) return filtered;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "title":
          return dir * (a.chapterTitle || a.title).localeCompare(b.chapterTitle || b.title);
        case "attempts":
          return (
            dir *
            ((realStats.get(realStatsKey(a))?.attempts ?? 0) -
              (realStats.get(realStatsKey(b))?.attempts ?? 0))
          );
        case "passScore":
          return dir * (a.passScore - b.passScore);
        case "xp":
          return dir * (a.xpReward - b.xpReward);
        case "bank":
          return (
            dir *
            ((qualityById.get(a.id)?.bankCount ?? a.questionBank?.length ?? 0) -
              (qualityById.get(b.id)?.bankCount ?? b.questionBank?.length ?? 0))
          );
        case "status":
          return dir * (Number(a.published) - Number(b.published));
        default:
          return 0;
      }
    });
  }, [filtered, sortKey, sortDir, realStats, qualityById]);

  // ── selection helpers ──────────────────────────────────────────────────────
  const allFilteredIds = filtered.map((e) => e.id);
  const allSelected = allFilteredIds.length > 0 && allFilteredIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0;

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });

  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(allFilteredIds));
  const clearSelection = () => setSelected(new Set());

  const publishToggleWithCheck = (exam: AdminExam) => {
    toggleExamPublished(exam.id);
  };

  const unpublishCourseExams = (courseId: string) => {
    const ids = exams.filter((e) => e.courseId === courseId && e.published).map((e) => e.id);
    if (ids.length > 0) bulkUnpublishExams(ids);
  };

  const bulkPublish = () => {
    bulkPublishExams([...selected]);
    clearSelection();
  };

  const bulkUnpublish = () => {
    bulkUnpublishExams([...selected]);
    clearSelection();
  };

  const bulkDeleteConfirmed = () => {
    bulkDeleteExams([...selected]);
    clearSelection();
    setConfirmBulkDelete(false);
  };

  const toggleCourse = (courseId: string) =>
    setExpandedCourses((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });

  const handleQuickSave = (
    exam: AdminExam,
    patch: Partial<Pick<AdminExam, "xpReward" | "passScore" | "duration">>,
  ) => {
    updateExam(exam.id, patchExamForm(exam, patch));
  };

  const hasFilters =
    statusFilter !== "all" ||
    categoryTab !== "all" ||
    difficultyFilter !== "all" ||
    (isExitMode && yearFilter !== "all") ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setStatusFilter("all");
    setCategoryTab("all");
    setDifficultyFilter("all");
    setYearFilter("all");
    setSearchQuery("");
  };

  return (
    <div className="space-y-4">
      {/* ── Clean Header ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-2xl font-bold tracking-tight text-foreground">
              {isExitMode ? "National Exit Exams" : "Freshman Mock Exams"}
            </h2>
            {checkingBanks ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                <Loader2 className="size-3 animate-spin" />
                Checking banks…
              </span>
            ) : (
              <>
                {stats.withIssues > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="size-3" />
                    {stats.withIssues} broken
                  </span>
                )}
                {stats.withWarnings > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="size-3" />
                    {stats.withWarnings} warning{stats.withWarnings !== 1 ? "s" : ""}
                  </span>
                )}
              </>
            )}
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {isExitMode
              ? "Manage degree exit programs, E.C. year papers, and question banks."
              : "Manage freshman courses, chapter exams, and question banks."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            size="sm"
            className="h-9 gap-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 px-3.5 text-xs font-semibold shadow-xs cursor-pointer"
            onClick={openNewExam}
          >
            <Plus className="size-3.5" />
            {isExitMode ? "New exit exam" : "New exam"}
          </Button>
        </div>
      </div>

      {/* ── Compact Summary Strip (above Model Exams so key numbers come first) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden">
        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-muted-foreground">
            {isExitMode ? "Exit exam sittings" : "Chapter exams"}
          </p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.total}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {stats.courses} {isExitMode ? "programs" : "courses"}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-muted-foreground">Published</p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.published}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {stats.drafts} draft{stats.drafts !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-muted-foreground">Question bank</p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums text-foreground">
            {checkingBanks ? "—" : stats.totalQuestions.toLocaleString()}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {checkingBanks
              ? "Loading server banks…"
              : stats.withIssues > 0
                ? `${stats.withIssues} incomplete`
                : stats.withWarnings > 0
                  ? `${stats.withWarnings} with warnings`
                  : "All banks verified"}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-muted-foreground">Server rule</p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums text-foreground">
            {examPassXp(100)} XP
          </p>
          <p className="text-[11px] text-muted-foreground">
            Max/chapter · {RULES.examPassPercent}% pass
          </p>
        </div>
      </div>

      {/* ── Collapsible Model Exams Bar ── */}
      <ModelExamsCard level={isExitMode ? "exit" : "freshman"} />

      {/* ── MoE Blueprint Reference (Exit Exams only) ── */}
      {isExitMode && <ExitBlueprintGuide />}

      {/* ── Category Tabs ── */}
      <div
        role="tablist"
        aria-label={isExitMode ? "Exit exam departments" : "Mock exam tracks"}
        className="flex flex-wrap items-center gap-1.5"
      >
        {categoryTabs.map((tab) => {
          const active = categoryTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategoryTab(tab.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer",
                active
                  ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                  : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60",
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded px-1 font-mono text-[10px] tabular-nums",
                  active
                    ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Compact Single-Row Filter Toolbar ── */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative max-w-sm flex-1">
          {isSearchPending ? (
            <Loader2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : (
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          )}
          <Input
            id="admin-exams-search"
            name="admin-exams-search"
            type="search"
            aria-label={isExitMode ? "Search exit exams" : "Search mock exams"}
            aria-busy={isSearchPending}
            placeholder={
              isExitMode ? "Search degree, code, year…" : "Search course, code, chapter…"
            }
            className="h-9 rounded-lg border-border bg-card pl-9 pr-8 text-xs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchQuery) {
                e.preventDefault();
                setSearchQuery("");
              }
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
          >
            <SelectTrigger
              aria-label="Filter by status"
              className="h-9 w-30 rounded-lg border-border bg-card text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Drafts</SelectItem>
            </SelectContent>
          </Select>

          {isExitMode && (
            <Select value={yearFilter} onValueChange={setYearFilter}>
              <SelectTrigger
                aria-label="Filter by Ethiopian Calendar year"
                className="h-9 w-28 rounded-lg border-border bg-card text-xs"
              >
                <SelectValue placeholder="Year" />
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
          )}

          <Select value={difficultyFilter} onValueChange={setDifficultyFilter}>
            <SelectTrigger
              aria-label="Filter by difficulty"
              className="h-9 w-32 rounded-lg border-border bg-card text-xs"
            >
              <SelectValue placeholder="Difficulty" />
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

          {viewMode === "grouped" && visibleCourseIds.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 gap-1 rounded-lg px-2.5 text-xs"
              onClick={allCoursesExpanded ? collapseAllCourses : expandAllCourses}
            >
              {allCoursesExpanded ? (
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
              title="Grouped by course"
              onClick={() => setViewMode("grouped")}
              className={cn(
                "flex items-center gap-1 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
                viewMode === "grouped"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutList className="size-3.5" />
              <span className="hidden sm:inline">Courses</span>
            </button>
            <button
              type="button"
              title="Flat sortable table"
              onClick={() => setViewMode("table")}
              className={cn(
                "flex items-center gap-1 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
                viewMode === "table"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Table2 className="size-3.5" />
              <span className="hidden sm:inline">Table</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Bulk Action Bar ── */}
      {someSelected && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/8 px-3.5 py-2.5 animate-in fade-in-0 duration-150">
          <span className="text-xs font-semibold text-foreground tabular-nums">
            {selected.size} selected
          </span>
          <div className="ml-auto flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" onClick={bulkPublish} className="h-8 gap-1 text-xs">
              <Check className="size-3.5 text-emerald-600" /> Publish
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={bulkUnpublish}
              className="h-8 gap-1 text-xs"
            >
              <X className="size-3.5" /> Set draft
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmBulkDelete(true)}
              className="h-8 gap-1 border-rose-500/30 text-xs text-rose-600 hover:bg-rose-600 hover:text-white"
            >
              <Trash2 className="size-3.5" /> Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={clearSelection} className="h-8 text-xs">
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* ── Result Count Line ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>
          {isSearchPending ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-3 animate-spin" />
              Searching…
            </span>
          ) : (
            <>
              Showing <strong className="text-foreground">{filtered.length}</strong> of{" "}
              {exams.length} {isExitMode ? "sittings" : "exams"}
              {debouncedSearch.trim() ? ` matching “${debouncedSearch.trim()}”` : ""}
            </>
          )}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* ══ TABLE VIEW ══ */}
      {viewMode === "table" &&
        (!storeReady || checkingBanks ? (
          <CmsTableSkeleton rows={6} />
        ) : filtered.length === 0 ? (
          <AdminEmptyState
            icon={ClipboardList}
            title="No exams match your filters"
            description="Try clearing your search or adjusting the status, track, or difficulty filters."
          />
        ) : (
          <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
            <div className="overflow-x-auto">
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected}
                        onCheckedChange={toggleAll}
                        aria-label="Select all visible exams"
                      />
                    </TableHead>
                    <SortableHead
                      label="Chapter / Paper"
                      sortKey="title"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                    />
                    <TableHead>Course</TableHead>
                    <SortableHead
                      label="Bank"
                      sortKey="bank"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      className="text-center"
                    />
                    <TableHead className="text-center">Format</TableHead>
                    <SortableHead
                      label="Pass"
                      sortKey="passScore"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      className="text-center"
                    />
                    <SortableHead
                      label="Display XP"
                      sortKey="xp"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      className="text-center"
                    />
                    <SortableHead
                      label="Attempts"
                      sortKey="attempts"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      className="text-center"
                    />
                    <SortableHead
                      label="Status"
                      sortKey="status"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      className="text-center"
                    />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedForTable.map((exam) => {
                    const course = getCourseById(exam.courseId);
                    const real = realStats.get(realStatsKey(exam));
                    const quality = qualityById.get(exam.id);
                    const bankSize = quality?.bankCount ?? exam.questionBank?.length ?? 0;
                    return (
                      <TableRow
                        key={exam.id}
                        className={cn(selected.has(exam.id) && "bg-sky-500/6")}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selected.has(exam.id)}
                            onCheckedChange={() => toggleSelect(exam.id)}
                            aria-label={`Select ${exam.chapterTitle || exam.title}`}
                          />
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => openExamManager(exam)}
                            className="text-left text-xs font-semibold text-foreground hover:text-sky-600 hover:underline dark:hover:text-sky-400 cursor-pointer"
                          >
                            {exam.chapterTitle || exam.title}
                          </button>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {exam.id}
                            </span>
                            {quality && <HealthIndicator quality={quality} />}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {course?.short ?? exam.courseId}
                        </TableCell>
                        <TableCell className="text-center">
                          <button
                            type="button"
                            title={
                              quality?.source === "server"
                                ? "Curated server question bank"
                                : "Custom local question bank"
                            }
                            onClick={() => openExamManager(exam, undefined, "questions")}
                            className="rounded-md bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium text-foreground hover:bg-muted cursor-pointer"
                          >
                            {bankSize} Q
                          </button>
                        </TableCell>
                        <TableCell className="text-center text-xs tabular-nums text-muted-foreground">
                          {exam.questions}Q · {exam.duration}m
                        </TableCell>
                        <TableCell className="text-center">
                          <QuickEditCell
                            label="Pass score"
                            value={exam.passScore}
                            unit="%"
                            min={30}
                            max={100}
                            onSave={(v) => handleQuickSave(exam, { passScore: v })}
                          />
                        </TableCell>
                        <TableCell className="text-center">
                          <QuickEditCell
                            label="Display XP"
                            helper={`Server pays max ${examPassXp(100)} XP at ${RULES.examPassPercent}%+.`}
                            value={exam.xpReward}
                            unit="XP"
                            min={10}
                            max={1000}
                            onSave={(v) => handleQuickSave(exam, { xpReward: v })}
                            highlight
                          />
                        </TableCell>
                        <TableCell className="text-center text-xs text-muted-foreground tabular-nums">
                          {real ? (
                            <span title={`${real.passRate}% pass · avg ${real.avgScore}%`}>
                              {real.attempts}
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <StatusPill
                            published={exam.published}
                            onClick={() => publishToggleWithCheck(exam)}
                          />
                        </TableCell>
                        <TableCell>
                          <RowActions
                            exam={exam}
                            bankSize={bankSize}
                            bankSource={quality?.source}
                            onEdit={() => openExamManager(exam)}
                            onQuestions={() => openExamManager(exam, undefined, "questions")}
                            onPreview={() => openExamManager(exam, undefined, "preview")}
                            onDuplicate={() => duplicateExam(exam.id)}
                            onToggle={() => publishToggleWithCheck(exam)}
                            onDelete={() => setConfirmDelete(exam)}
                            compact
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>
        ))}

      {/* ══ GROUPED BY COURSE VIEW ══ */}
      {viewMode === "grouped" &&
        (!storeReady || checkingBanks ? (
          <CmsTableSkeleton rows={6} />
        ) : groupedByCategory.length === 0 ? (
          <AdminEmptyState
            icon={ClipboardList}
            title="No exams match your filters"
            description="Try clearing your search or picking a different category."
          />
        ) : (
          <div className="space-y-5">
            {groupedByCategory.map((group) => (
              <section key={group.category} className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.category}
                  </h3>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {group.courses.length} {isExitMode ? "program" : "course"}
                    {group.courses.length !== 1 ? "s" : ""} · {group.examCount}{" "}
                    {isExitMode ? "sittings" : "exams"}
                  </span>
                </div>

                <div className="space-y-2">
                  {group.courses.map(([courseId, courseExams]) => {
                    const course = getCourseById(courseId);
                    const displayCode =
                      course?.courseCode ?? (course ? getExamThumbnail(courseId).courseCode : "");
                    const expanded = expandedCourses.has(courseId);
                    const publishedCount = courseExams.filter((e) => e.published).length;
                    const publishPct =
                      courseExams.length > 0
                        ? Math.round((publishedCount / courseExams.length) * 100)
                        : 0;
                    const bankTotal = courseExams.reduce(
                      (sum, e) =>
                        sum + (qualityById.get(e.id)?.bankCount ?? e.questionBank?.length ?? 0),
                      0,
                    );
                    const courseSelCount = courseExams.filter((e) => selected.has(e.id)).length;
                    const courseAllSelected =
                      courseExams.length > 0 && courseSelCount === courseExams.length;

                    return (
                      <Card
                        key={courseId}
                        className="overflow-hidden rounded-xl border border-border bg-card shadow-none"
                      >
                        <div className="flex w-full flex-col gap-2.5 px-4 py-3 transition hover:bg-muted/30 sm:flex-row sm:items-center">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <Checkbox
                              checked={courseAllSelected || (courseSelCount > 0 && "indeterminate")}
                              onCheckedChange={(v) =>
                                setSelected((prev) => {
                                  const next = new Set(prev);
                                  for (const e of courseExams) {
                                    if (v === true) next.add(e.id);
                                    else next.delete(e.id);
                                  }
                                  return next;
                                })
                              }
                              aria-label={`Select all exams in ${course?.name ?? "this course"}`}
                              className="shrink-0"
                            />
                            <button
                              type="button"
                              onClick={() => toggleCourse(courseId)}
                              aria-expanded={expanded}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer focus-visible:rounded-md"
                            >
                              {expanded ? (
                                <ChevronDown className="size-4 shrink-0 text-foreground/70" />
                              ) : (
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-foreground">
                                    {course?.name ?? "Other"}
                                  </span>
                                  {displayCode && (
                                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                                      {displayCode}
                                    </span>
                                  )}
                                  {courseSelCount > 0 && (
                                    <span className="rounded bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                      {courseSelCount} selected
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                                  <span>
                                    {publishedCount}/{courseExams.length} published
                                  </span>
                                  <span>{bankTotal} Qs in bank</span>
                                  <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-muted sm:inline-block">
                                    <span
                                      className={cn(
                                        "block h-full rounded-full transition-all",
                                        publishPct === 100
                                          ? "bg-emerald-500"
                                          : publishPct > 0
                                            ? "bg-sky-500"
                                            : "bg-transparent",
                                      )}
                                      style={{ width: `${publishPct}%` }}
                                    />
                                  </span>
                                </div>
                              </div>
                            </button>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 pl-7 sm:pl-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 gap-1 rounded-lg px-2.5 text-xs"
                              onClick={() =>
                                openExamManager(undefined, {
                                  courseId,
                                  subject: course?.category ?? "Common",
                                  duration: String(course?.durationMinutes ?? 25),
                                  questions: String(course?.questionsPerExam ?? 10),
                                })
                              }
                            >
                              <Plus className="size-3.5" />
                              Add
                            </Button>

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="size-8 rounded-lg p-0 text-muted-foreground hover:text-foreground"
                                  aria-label={`Course actions for ${course?.name ?? courseId}`}
                                >
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                <DropdownMenuItem
                                  disabled={publishedCount === courseExams.length}
                                  onClick={() => publishCourseExams(courseId)}
                                >
                                  <Check className="mr-2 size-3.5 text-emerald-600" />
                                  Publish all ({courseExams.length - publishedCount})
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={publishedCount === 0}
                                  onClick={() => unpublishCourseExams(courseId)}
                                >
                                  <X className="mr-2 size-3.5" />
                                  Set all draft ({publishedCount})
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => toggleCourse(courseId)}>
                                  {expanded ? "Collapse course" : "Expand course"}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>

                        {expanded && (
                          <CardContent className="divide-y divide-border/70 border-t border-border/70 p-0">
                            {isExitMode &&
                              (() => {
                                const bp = getExitBlueprint(courseId);
                                if (!bp) return null;
                                return (
                                  <div className="flex flex-wrap items-center gap-1.5 bg-muted/15 px-4 py-2 text-[11px] text-muted-foreground">
                                    <span className="font-medium text-foreground/80">
                                      MoE domains:
                                    </span>
                                    {bp.themes.map((t) => (
                                      <span
                                        key={t.name}
                                        className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px]"
                                      >
                                        {t.name}
                                        {typeof t.approxWeightPct === "number"
                                          ? ` (~${t.approxWeightPct}%)`
                                          : ""}
                                      </span>
                                    ))}
                                  </div>
                                );
                              })()}
                            {courseExams.map((exam, idx) => {
                              const chapterMeta = course?.chapters.find(
                                (ch) => ch.id === exam.chapterId,
                              );
                              return (
                                <ExamRow
                                  key={exam.id}
                                  exam={exam}
                                  chapterIndex={idx + 1}
                                  yearEc={chapterMeta?.yearEc}
                                  real={realStats.get(realStatsKey(exam))}
                                  quality={qualityById.get(exam.id)}
                                  selected={selected.has(exam.id)}
                                  onSelect={() => toggleSelect(exam.id)}
                                  onEdit={() => openExamManager(exam)}
                                  onQuestions={() => openExamManager(exam, undefined, "questions")}
                                  onPreview={() => openExamManager(exam, undefined, "preview")}
                                  onToggle={() => publishToggleWithCheck(exam)}
                                  onDuplicate={() => duplicateExam(exam.id)}
                                  onDelete={() => setConfirmDelete(exam)}
                                  onQuickSave={(patch) => handleQuickSave(exam, patch)}
                                />
                              );
                            })}
                          </CardContent>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ))}

      {/* ── Ethiopia Exit Exam Programs Directory (Exit Exams only) ── */}
      {isExitMode && (
        <ExitProgramsDirectory
          liveCountsByCourseId={
            new Map(coursePool.map((c) => [c.id, exams.filter((e) => e.courseId === c.id).length]))
          }
          onFocusLiveCourse={(courseId) => {
            setCategoryTab("all");
            setExpandedCourses((prev) => new Set(prev).add(courseId));
            setViewMode("grouped");
          }}
          onCreateProgramExam={(prog) => {
            openExamManager(undefined, {
              title: `${prog.degree} ${prog.name} — Practice Set`,
              subject: prog.track,
              duration: "120",
              questions: "100",
              passScore: "60",
              description: `Practice set aligned to MoE ${prog.name} (${prog.code}) competency areas: ${prog.coreAreas.join(", ")}.`,
            });
          }}
        />
      )}

      {/* ── Concise Footer Tip ── */}
      <p className="pt-1 text-xs text-muted-foreground">
        Tip: Click <strong className="font-medium text-foreground">Live / Draft</strong> to toggle
        status, or click <strong className="font-medium text-foreground">Pass / XP</strong> values
        to edit inline. Student path:{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
          /exams/&#123;course&#125;/&#123;chapter&#125;
        </code>
      </p>

      {/* ── Delete Single Confirmation ── */}
      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete &ldquo;{confirmDelete?.chapterTitle || confirmDelete?.title}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This exam ({confirmDelete?.id}) will be permanently removed.
              {confirmDelete && (realStats.get(realStatsKey(confirmDelete))?.attempts ?? 0) > 0 && (
                <span className="mt-1 block font-semibold text-amber-600">
                  Warning: {realStats.get(realStatsKey(confirmDelete))!.attempts} recorded student
                  attempt
                  {realStats.get(realStatsKey(confirmDelete))!.attempts !== 1 ? "s" : ""} will be
                  unlinked.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                deleteExam(confirmDelete!.id);
                setConfirmDelete(null);
              }}
            >
              Delete exam
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Delete Bulk Confirmation ── */}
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
              onClick={bulkDeleteConfirmed}
            >
              Delete {selected.size} exam{selected.size !== 1 ? "s" : ""}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── ExamRow ──────────────────────────────────────────────────────────────────

function ExamRow({
  exam,
  chapterIndex,
  yearEc,
  real,
  quality,
  selected,
  onSelect,
  onEdit,
  onQuestions,
  onPreview,
  onToggle,
  onDuplicate,
  onDelete,
  onQuickSave,
}: {
  exam: AdminExam;
  chapterIndex: number;
  yearEc?: number;
  real?: ExamRealStats;
  quality?: EffectiveExamQuality;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onQuestions: () => void;
  onPreview: () => void;
  onToggle: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onQuickSave: (patch: Partial<Pick<AdminExam, "xpReward" | "passScore" | "duration">>) => void;
}) {
  const bankSize = quality?.bankCount ?? exam.questionBank?.length ?? 0;
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center sm:justify-between",
        selected && "bg-sky-500/6",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Checkbox
          checked={selected}
          onCheckedChange={onSelect}
          aria-label={`Select ${exam.chapterTitle || exam.title}`}
          className="mt-0.5 shrink-0"
        />

        <span
          className={cn(
            "mt-0.5 flex shrink-0 items-center justify-center rounded-md bg-muted font-mono text-[10px] font-semibold text-muted-foreground",
            yearEc ? "h-5 px-1.5" : "size-5",
          )}
        >
          {yearEc ?? chapterIndex}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onEdit}
              className="text-left text-sm font-medium text-foreground hover:text-sky-600 hover:underline dark:hover:text-sky-400 cursor-pointer focus-visible:rounded-sm"
            >
              {exam.chapterTitle || exam.title}
            </button>
            <StatusPill published={exam.published} onClick={onToggle} />
            <span className="rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {exam.difficulty}
            </span>
            {quality && <HealthIndicator quality={quality} />}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-muted-foreground">
            <span className="tabular-nums">
              {exam.questions} Q · {exam.duration}m
            </span>
            <span className="inline-flex items-center gap-0.5">
              Pass
              <QuickEditCell
                label="Pass score"
                value={exam.passScore}
                unit="%"
                min={30}
                max={100}
                onSave={(v) => onQuickSave({ passScore: v })}
                compact
              />
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Zap className="size-3 text-amber-500" />
              <QuickEditCell
                label="Display XP"
                helper={`Server pays max ${examPassXp(100)} XP at ${RULES.examPassPercent}%+.`}
                value={exam.xpReward}
                unit="XP"
                min={10}
                max={1000}
                onSave={(v) => onQuickSave({ xpReward: v })}
                compact
                highlight
              />
            </span>
            {real && (
              <span className="font-medium text-foreground/80 tabular-nums">
                {real.attempts} attempt{real.attempts !== 1 ? "s" : ""} · {real.passRate}% pass
              </span>
            )}
          </div>
        </div>
      </div>

      <RowActions
        exam={exam}
        bankSize={bankSize}
        bankSource={quality?.source}
        onEdit={onEdit}
        onQuestions={onQuestions}
        onPreview={onPreview}
        onDuplicate={onDuplicate}
        onToggle={onToggle}
        onDelete={onDelete}
      />
    </div>
  );
}

// ─── Streamlined Row Actions ──────────────────────────────────────────────────

function RowActions({
  exam,
  bankSize: bankSizeProp,
  bankSource,
  onEdit,
  onQuestions,
  onPreview,
  onDuplicate,
  onToggle,
  onDelete,
  compact = false,
}: {
  exam: AdminExam;
  bankSize?: number;
  bankSource?: "server" | "custom";
  onEdit: () => void;
  onQuestions: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onToggle: () => void;
  onDelete: () => void;
  compact?: boolean;
}) {
  const bankSize = bankSizeProp ?? exam.questionBank?.length ?? 0;
  const bankTitle =
    bankSource === "server" ? "Curated server question bank" : "Custom local question bank";
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1.5",
        compact ? "justify-end" : "pl-11 sm:pl-0",
      )}
    >
      {!compact && (
        <Button
          size="sm"
          variant="outline"
          title={bankTitle}
          className="h-7.5 gap-1 rounded-lg px-2.5 text-xs"
          onClick={onQuestions}
        >
          <FileQuestion className="size-3.5 text-muted-foreground" />
          <span>Questions</span>
          <span className="font-mono text-[10px] text-muted-foreground">{bankSize}</span>
        </Button>
      )}
      <Button
        size="sm"
        variant={compact ? "ghost" : "outline"}
        className={cn("rounded-lg text-xs", compact ? "h-7 px-2" : "h-7.5 gap-1 px-2.5")}
        onClick={onEdit}
      >
        <Pencil className="size-3" />
        {!compact && <span>Edit</span>}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            className="size-7.5 rounded-lg p-0 text-muted-foreground hover:text-foreground"
            aria-label={`More actions for ${exam.chapterTitle || exam.title}`}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {compact && (
            <DropdownMenuItem onClick={onQuestions}>
              <FileQuestion className="mr-2 size-3.5" />
              Questions ({bankSize})
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={onPreview}>
            <Eye className="mr-2 size-3.5" />
            Preview
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onToggle}>
            {exam.published ? (
              <>
                <X className="mr-2 size-3.5" />
                Set as draft
              </>
            ) : (
              <>
                <Check className="mr-2 size-3.5 text-emerald-600" />
                Publish
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onDuplicate}>
            <Copy className="mr-2 size-3.5" />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={onDelete}
            className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
          >
            <Trash2 className="mr-2 size-3.5" />
            Delete exam
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// ─── StatusPill ───────────────────────────────────────────────────────────────

function StatusPill({ published, onClick }: { published: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={published ? "Click to set as draft" : "Click to publish"}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer",
        published
          ? "bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          : "bg-muted text-muted-foreground hover:text-foreground",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          published ? "bg-emerald-500" : "bg-muted-foreground/60",
        )}
      />
      {published ? "Live" : "Draft"}
    </button>
  );
}

// ─── HealthIndicator ──────────────────────────────────────────────────────────

function HealthIndicator({ quality }: { quality: EffectiveExamQuality }) {
  const { report } = quality;
  if (!report.canPublish) {
    const reasons = summarizeBlockingReasons(report);
    return (
      <Badge
        variant="outline"
        title={reasons.join("\n")}
        className="h-4.5 gap-1 border-rose-500/30 bg-rose-500/10 px-1.5 text-[10px] font-medium text-rose-700 dark:text-rose-300"
      >
        <AlertTriangle className="size-2.5" />
        {report.blocking.length} issue{report.blocking.length !== 1 ? "s" : ""}
      </Badge>
    );
  }
  if (report.warnings.length > 0) {
    const onlyXp = report.warnings.every((w) => w.code === "xp_above_server_max");
    const label =
      report.templateCount > 0
        ? "Template"
        : onlyXp
          ? "XP note"
          : `${report.warnings.length} warning${report.warnings.length !== 1 ? "s" : ""}`;
    return (
      <Badge
        variant="outline"
        title={report.warnings.map((w) => w.message).join("\n")}
        className="h-4.5 gap-1 border-amber-500/30 bg-amber-500/10 px-1.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
      >
        <AlertTriangle className="size-2.5" />
        {label}
      </Badge>
    );
  }
  return null;
}

// ─── QuickEditCell ────────────────────────────────────────────────────────────

function QuickEditCell({
  label,
  helper,
  value,
  unit,
  min,
  max,
  onSave,
  compact = false,
  highlight = false,
}: {
  label: string;
  helper?: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  onSave: (v: number) => void;
  compact?: boolean;
  highlight?: boolean;
}) {
  const [draft, setDraft] = useState(String(value));
  const [open, setOpen] = useState(false);

  // Always reset draft when the popover opens or external value changes.
  useEffect(() => {
    if (open) setDraft(String(value));
  }, [open, value]);

  const inputId = `quick-edit-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  const commit = () => {
    const n = parseInt(draft, 10);
    if (!Number.isNaN(n) && n >= min && n <= max) {
      onSave(n);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`Edit ${label}`}
          className={cn(
            "inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-medium transition hover:bg-muted cursor-pointer",
            highlight ? "text-amber-700 dark:text-amber-400" : "text-foreground/85",
            compact ? "text-[11.5px]" : "text-xs",
          )}
        >
          <span>
            {value}
            {unit === "%" ? "%" : ` ${unit}`}
          </span>
          <Pencil className="size-2.5 opacity-35" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-3" align="start">
        <Label htmlFor={inputId} className="mb-2 block text-xs font-semibold text-foreground">
          {label}
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id={inputId}
            name={inputId}
            type="number"
            min={min}
            max={max}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setOpen(false);
            }}
            className="h-8 text-xs tabular-nums"
            autoFocus
          />
          <span className="text-xs text-muted-foreground">{unit}</span>
        </div>
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          Range: {min}–{max}
          {helper ? ` · ${helper}` : ""}
        </p>
        <div className="mt-3 flex gap-2">
          <Button size="sm" className="h-7 flex-1 text-xs" onClick={commit}>
            Save
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
