/**
 * Exit Exams admin section (`?section=exitExams`), laid out like the Students section:
 * a banner with the main action, clickable KPI cards that act as the status filter, one search box,
 * and the table in a single card. Other filters sit behind a Filters button.
 * Sub-tabs: Sittings | Programs | Model Exams | MoE Blueprint.
 */
import {
  AlertTriangle,
  Archive,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Layers,
  Library,
  Loader2,
  PenLine,
  Plus,
  SlidersHorizontal,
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { examCourses, getCourseById } from "@/lib/exam-data";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { ETHIOPIA_EXIT_EXAM_CATALOG } from "@/lib/exit-exam-blueprints";
import { cn } from "@/lib/utils";

type ExitTab = "sittings" | "programs" | "models" | "blueprint";
type StatusFilter = "all" | "published" | "draft" | "archived" | "attention";

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "All sittings",
  published: "Live sittings",
  draft: "Drafts",
  archived: "Archived sittings",
  attention: "Needs attention",
};

function cleanProgramName(rawName: string): string {
  return rawName.replace(/\s*\(Exit Exam\)\s*$/i, "").trim();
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
  const [statusRaw, setStatusFilter] = useUrlParamState("status", "all");
  const statusFilter: StatusFilter =
    statusRaw === "published" ||
    statusRaw === "draft" ||
    statusRaw === "archived" ||
    statusRaw === "attention"
      ? statusRaw
      : "all";
  const [levelFilter, setLevelFilter] = useUrlParamState("level", "all");
  const [dateRaw, setDateFilter] = useUrlParamState("date", "all");
  const dateFilter: UpdatedDateFilter =
    dateRaw === "today" || dateRaw === "7d" || dateRaw === "30d" ? dateRaw : "all";
  const [sortRaw, setSortRaw] = useUrlParamState("sort", "year:desc");
  const [pageRaw, setPageRaw] = useUrlParamState("page", "1");
  const [pageSizeRaw, setPageSizeRaw] = useUrlParamState("pageSize", "15");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [showFilters, setShowFilters] = useState(false);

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
        groupLabel: course ? cleanProgramName(course.name) : exam.courseId,
        groupCode: course?.courseCode,
        yearEc: chapterMeta?.yearEc ?? null,
        report: effective.report,
        bankCount: effective.bankCount,
        bankSource: effective.source,
        updatedLabel: formatUpdatedLabel(exam.updatedAt),
      };
    });
  }, [exitExams, serverBankReports]);

  const stats = useMemo(() => {
    const published = allRows.filter((r) => r.exam.published && !r.exam.archived).length;
    const archived = allRows.filter((r) => r.exam.archived).length;
    const drafts = allRows.filter((r) => !r.exam.published && !r.exam.archived).length;
    const needsAttention = allRows.filter(
      (r) => !r.exam.archived && (!r.report.canPublish || r.report.warnings.length > 0),
    ).length;
    const blockingCount = allRows.filter((r) => !r.exam.archived && !r.report.canPublish).length;
    return {
      total: allRows.length,
      published,
      drafts,
      archived,
      needsAttention,
      blockingCount,
    };
  }, [allRows]);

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
          exitExams.filter((e) => e.courseId === c.id && e.published).length,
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
      if (levelFilter !== "all" && row.exam.difficulty !== levelFilter) return false;
      if (statusFilter === "published" && (!row.exam.published || row.exam.archived)) return false;
      if (statusFilter === "draft" && (row.exam.published || row.exam.archived)) return false;
      if (statusFilter === "archived" && !row.exam.archived) return false;
      if (
        statusFilter === "attention" &&
        (row.exam.archived || (row.report.canPublish && row.report.warnings.length === 0))
      ) {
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
          return dir * a.groupLabel.localeCompare(b.groupLabel);
        case "year":
          return dir * ((a.yearEc ?? 0) - (b.yearEc ?? 0));
        case "status":
          return dir * (Number(a.exam.published) - Number(b.exam.published));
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
        case "issues":
          return (
            dir *
            (a.report.blocking.length * 100 +
              a.report.warnings.length -
              (b.report.blocking.length * 100 + b.report.warnings.length))
          );
        default:
          return 0;
      }
    });
  }, [filtered, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize],
  );

  // Program, field, year, level and date sit behind the Filters button; status comes from the KPI cards.
  const advancedFilterCount = [
    programFilter,
    fieldFilter,
    yearFilter,
    levelFilter,
    dateFilter,
  ].filter((v) => v !== "all").length;
  const hasFilters = search.trim().length > 0 || statusFilter !== "all" || advancedFilterCount > 0;
  const filtersVisible = showFilters || advancedFilterCount > 0;

  const clearFilters = () => {
    setSearch("");
    setProgramFilter("all");
    setFieldFilter("all");
    setYearFilter("all");
    setStatusFilter("all");
    setLevelFilter("all");
    setDateFilter("all");
    setPageRaw("1");
  };

  const handleSort = (nextKey: ExamTableSortKey) => {
    const nextDir = sortKey === nextKey && sortDir === "asc" ? "desc" : "asc";
    setSortRaw(`${nextKey}:${nextDir}`);
  };

  const openNewSitting = () => {
    const fallback = exitCourses[0];
    if (fallback) {
      openExamManager(undefined, {
        courseId: fallback.id,
        subject: fallback.category,
        duration: String(fallback.durationMinutes),
        questions: String(fallback.questionsPerExam),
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

  // A KPI card is the status filter: clicking the active one clears it.
  const applyStatFilter = (next: StatusFilter) => {
    setTab("sittings");
    setStatusFilter(statusFilter === next ? "all" : next);
    setPageRaw("1");
  };

  const isSittings = activeTab === "sittings";

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Exit exams"
        eyebrowIcon={GraduationCap}
        title="Exit Exams"
        description="Degree exit sittings, MoE programs, model papers and blueprints. A sitting goes live only after its questions pass the checks."
        badges={
          <div className="flex flex-wrap items-center gap-2">
            {checkingBanks ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                <Loader2 className="size-3 animate-spin" />
                Checking banks…
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                {stats.published} live
              </span>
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
              onClick={openNewSitting}
              className="h-9 gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              <Plus className="size-3.5" />
              New sitting
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <AdminKpiCard
          label="All sittings"
          value={stats.total}
          sub={`${exitCourses.length} degree programs`}
          icon={ClipboardList}
          accent="blue"
          active={isSittings && statusFilter === "all"}
          onClick={() => applyStatFilter("all")}
        />
        <AdminKpiCard
          label="Live"
          value={stats.published}
          sub="Visible to students"
          icon={CheckCircle2}
          accent="emerald"
          active={isSittings && statusFilter === "published"}
          onClick={() => applyStatFilter("published")}
        />
        <AdminKpiCard
          label="Drafts"
          value={stats.drafts}
          sub="Not published yet"
          icon={PenLine}
          accent="amber"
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
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-xl border border-border bg-muted/40 p-1 sm:w-auto">
          <TabsTrigger value="sittings" className="gap-1.5 rounded-lg text-xs">
            <ClipboardList className="size-3.5" />
            Sittings
            <span className="font-mono text-[10px] opacity-75">{stats.total}</span>
          </TabsTrigger>
          <TabsTrigger value="programs" className="gap-1.5 rounded-lg text-xs">
            <Library className="size-3.5" />
            Programs
            <span className="font-mono text-[10px] opacity-75">
              {ETHIOPIA_EXIT_EXAM_CATALOG.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="models" className="gap-1.5 rounded-lg text-xs">
            <Layers className="size-3.5" />
            Model Exams
          </TabsTrigger>
          <TabsTrigger value="blueprint" className="gap-1.5 rounded-lg text-xs">
            <BookOpenCheck className="size-3.5" />
            MoE Blueprint
          </TabsTrigger>
        </TabsList>

        {/* ── Sittings ── */}
        <TabsContent value="sittings" className="mt-0 space-y-4">
          {bankReportsQuery.isError && (
            <CmsErrorState
              title="Could not fetch live server bank reports"
              message="Displaying local draft metadata until server question bank reports load."
              onRetry={() => void bankReportsQuery.refetch()}
            />
          )}
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white">
                  {STATUS_LABELS[statusFilter]}
                </CardTitle>
                <CardDescription>
                  Showing {sorted.length} of {allRows.length} sittings
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {stats.needsAttention > 0 && !checkingBanks && (
                  <button
                    type="button"
                    aria-pressed={statusFilter === "attention"}
                    onClick={() => applyStatFilter("attention")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer",
                      statusFilter === "attention"
                        ? "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                        : "border-amber-500/30 bg-amber-500/8 text-amber-800 hover:bg-amber-500/15 dark:text-amber-300",
                    )}
                  >
                    <AlertTriangle className="size-3.5" />
                    {stats.needsAttention} needs attention
                  </button>
                )}
                {hasFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={clearFilters}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="sm:max-w-sm sm:flex-1">
                  <Input
                    id="exit-sittings-search"
                    aria-label="Search exit exam sittings"
                    placeholder="Search sitting, program, code or year…"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPageRaw("1");
                    }}
                    className="h-9 rounded-lg border-border bg-card text-sm"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  aria-expanded={filtersVisible}
                  onClick={() => setShowFilters((v) => !v)}
                  className="h-9 gap-1.5 rounded-lg text-xs cursor-pointer"
                >
                  <SlidersHorizontal className="size-3.5" />
                  Filters
                  {advancedFilterCount > 0 && (
                    <span className="rounded-full bg-sky-600 px-1.5 text-[10px] font-semibold text-white">
                      {advancedFilterCount}
                    </span>
                  )}
                </Button>
              </div>

              {filtersVisible && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-5">
                  <Select
                    value={programFilter}
                    onValueChange={(v) => {
                      setProgramFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by program"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="Program" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All programs</SelectItem>
                      {exitCourses.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {cleanProgramName(c.name)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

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

              {!storeReady || checkingBanks ? (
                <CmsTableSkeleton rows={6} />
              ) : (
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
                  onBulkDelete={(ids) => {
                    bulkDeleteExams(ids);
                    setSelected(new Set());
                  }}
                  onEdit={(exam) => openExamManager(exam)}
                  onFixQuestions={(exam) => openExamManager(exam, undefined, "questions")}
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
          <ExitBlueprintGuide alwaysOpen />
        </TabsContent>
      </Tabs>
    </div>
  );
}
