/**
 * Redesigned Mock Exams CMS workspace (`?section=exams`).
 * Mirrors Exit Exams' modern SaaS architecture: navy banner with cross-workspace switcher,
 * 4 clickable KPI cards (Total, Published, Drafts, Archived), URL-persisted search/filters,
 * Table (paginated & sortable) + Grouped-by-Course views, Archive/Restore, and Model Exams tab.
 */
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardList,
  Copy,
  Eye,
  FileQuestion,
  Layers,
  LayoutList,
  Loader2,
  MoreHorizontal,
  PenLine,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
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
import { Badge } from "@/components/ui/badge";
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
import {
  resolveEffectiveExamQuality,
  useAdminExamBankReports,
  type EffectiveExamQuality,
} from "@/hooks/use-admin-exam-banks";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { EXAM_DIFFICULTIES } from "@/lib/admin-exam-data";
import type { AdminExam } from "@/lib/admin-types";
import { examCourses, getCourseById } from "@/lib/exam-data";
import { summarizeBlockingReasons } from "@/lib/exam-quality";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { cn } from "@/lib/utils";

type MockTab = "exams" | "models";
type StatusFilter = "all" | "published" | "draft" | "archived" | "attention";
type ViewMode = "table" | "grouped";

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "All mock exams",
  published: "Published exams",
  draft: "Draft exams",
  archived: "Archived exams",
  attention: "Needs attention",
};

const TRACK_ORDER = ["Natural Science", "Social Science", "Common"];

function displayCourseCode(courseId: string): string {
  const course = getCourseById(courseId);
  return course?.courseCode ?? (course ? getExamThumbnail(courseId).courseCode : "");
}

function GroupedStatusPill({ exam, onToggle }: { exam: AdminExam; onToggle: () => void }) {
  if (exam.archived) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-400/35 bg-slate-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
        <Archive className="size-2.5" aria-hidden="true" />
        Archived
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      title={exam.published ? "Click to unpublish" : "Click to publish"}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer",
        exam.published
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/18 dark:text-emerald-300"
          : "border-border bg-muted/60 text-muted-foreground hover:text-foreground",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          exam.published ? "bg-emerald-500" : "bg-muted-foreground/60",
        )}
        aria-hidden="true"
      />
      {exam.published ? "Published" : "Draft"}
    </button>
  );
}

function GroupedQualityBadge({ quality }: { quality: EffectiveExamQuality }) {
  const { report } = quality;
  if (!report.canPublish) {
    return (
      <Badge
        variant="outline"
        title={summarizeBlockingReasons(report).join("\n")}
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

export function ExamsSection({
  admin,
  mode: _mode = "mock",
}: {
  admin: AdminDashboardState;
  mode?: "mock" | "exit";
}) {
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
    publishCourseExams,
    bulkPublishExams,
    bulkUnpublishExams,
    bulkArchiveExams,
    bulkRestoreExams,
    bulkDeleteExams,
  } = admin;

  const bankReportsQuery = useAdminExamBankReports();
  const serverBankReports = bankReportsQuery.data;
  const checkingBanks = bankReportsQuery.isLoading && !serverBankReports;

  const [tabRaw, setTab] = useUrlParamState("tab", "exams");
  const activeTab: MockTab = tabRaw === "models" || tabRaw === "modelsn" ? "models" : "exams";

  const [search, setSearch] = useUrlParamState("q", "");
  const [statusRaw, setStatusFilter] = useUrlParamState("status", "all");
  const statusFilter: StatusFilter =
    statusRaw === "published" ||
    statusRaw === "draft" ||
    statusRaw === "archived" ||
    statusRaw === "attention"
      ? statusRaw
      : "all";
  const [subjectFilter, setSubjectFilter] = useUrlParamState("subject", "all");
  const [courseFilter, setCourseFilter] = useUrlParamState("course", "all");
  const [levelFilter, setLevelFilter] = useUrlParamState("level", "all");
  const [dateRaw, setDateFilter] = useUrlParamState("date", "all");
  const dateFilter: UpdatedDateFilter =
    dateRaw === "today" || dateRaw === "7d" || dateRaw === "30d" ? dateRaw : "all";
  const [viewRaw, setViewMode] = useUrlParamState("view", "table");
  const viewMode: ViewMode = viewRaw === "grouped" ? "grouped" : "table";
  const [sortRaw, setSortRaw] = useUrlParamState("sort", "group:asc");
  const [pageRaw, setPageRaw] = useUrlParamState("page", "1");
  const [pageSizeRaw, setPageSizeRaw] = useUrlParamState("pageSize", "15");

  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(
    () =>
      new Set(
        examCourses
          .filter((c) => c.level !== "exit")
          .slice(0, 2)
          .map((c) => c.id),
      ),
  );
  const [confirmDelete, setConfirmDelete] = useState<AdminExam | null>(null);

  const { debounced: debouncedSearch } = useDebouncedValue(search, 200, { immediateEmpty: true });

  const [sortKey, sortDir] = useMemo((): [ExamTableSortKey, "asc" | "desc"] => {
    const [k, d] = sortRaw.split(":");
    const allowed: ExamTableSortKey[] = [
      "title",
      "group",
      "status",
      "bank",
      "duration",
      "passScore",
      "xp",
      "issues",
      "updated",
    ];
    const validKey = allowed.includes(k as ExamTableSortKey) ? (k as ExamTableSortKey) : "group";
    return [validKey, d === "desc" ? "desc" : "asc"];
  }, [sortRaw]);

  const page = Math.max(1, parseInt(pageRaw, 10) || 1);
  const pageSize = [15, 25, 50].includes(Number(pageSizeRaw)) ? Number(pageSizeRaw) : 15;

  const mockCourses = useMemo(() => examCourses.filter((c) => c.level !== "exit"), []);
  const mockExams = useMemo(
    () => allExams.filter((e) => getCourseById(e.courseId)?.level !== "exit"),
    [allExams],
  );
  const exitDraftCount = useMemo(
    () =>
      allExams.filter(
        (e) => !e.published && !e.archived && getCourseById(e.courseId)?.level === "exit",
      ).length,
    [allExams],
  );

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const e of mockExams) {
      const course = getCourseById(e.courseId);
      set.add(course?.category ?? e.subject ?? "Common");
    }
    return [...set].sort((a, b) => {
      const ia = TRACK_ORDER.indexOf(a);
      const ib = TRACK_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
    });
  }, [mockExams]);

  const qualityById = useMemo(() => {
    const map = new Map<string, EffectiveExamQuality>();
    for (const exam of mockExams) {
      map.set(exam.id, resolveEffectiveExamQuality(exam, serverBankReports));
    }
    return map;
  }, [mockExams, serverBankReports]);

  const allRows = useMemo<ExamTableRow[]>(() => {
    return mockExams.map((exam) => {
      const course = getCourseById(exam.courseId);
      const effective = qualityById.get(exam.id)!;
      return {
        exam,
        title: exam.chapterTitle || exam.title,
        subtitle: course?.category ?? exam.subject,
        groupLabel: course?.name ?? (exam.courseId || "Uncategorized"),
        groupCode: displayCourseCode(exam.courseId) || undefined,
        report: effective.report,
        bankCount: effective.bankCount,
        bankSource: effective.source,
        updatedLabel: formatUpdatedLabel(exam.updatedAt),
      };
    });
  }, [mockExams, qualityById]);

  // KPI cards reflect unfiltered totals so searching never distorts platform overview counts.
  const stats = useMemo(() => {
    const published = allRows.filter((r) => r.exam.published && !r.exam.archived).length;
    const archived = allRows.filter((r) => r.exam.archived).length;
    const drafts = allRows.filter((r) => !r.exam.published && !r.exam.archived).length;
    const needsAttention = allRows.filter(
      (r) => !r.exam.archived && (!r.report.canPublish || r.report.warnings.length > 0),
    ).length;
    const blockingCount = allRows.filter((r) => !r.exam.archived && !r.report.canPublish).length;
    const totalQuestions = allRows.reduce((sum, r) => sum + (r.bankCount ?? 0), 0);
    return {
      total: allRows.length,
      published,
      drafts,
      archived,
      needsAttention,
      blockingCount,
      totalQuestions,
    };
  }, [allRows]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return allRows.filter((row) => {
      const { exam } = row;
      const course = getCourseById(exam.courseId);
      const subject = course?.category ?? exam.subject ?? "Common";

      if (statusFilter === "published" && (!exam.published || exam.archived)) return false;
      if (statusFilter === "draft" && (exam.published || exam.archived)) return false;
      if (statusFilter === "archived" && !exam.archived) return false;
      if (
        statusFilter === "attention" &&
        (exam.archived || (row.report.canPublish && row.report.warnings.length === 0))
      ) {
        return false;
      }
      if (subjectFilter !== "all" && subject !== subjectFilter) return false;
      if (courseFilter !== "all" && exam.courseId !== courseFilter) return false;
      if (levelFilter !== "all" && exam.difficulty !== levelFilter) return false;
      if (!matchesUpdatedDateFilter(exam.updatedAt, dateFilter)) return false;

      if (tokens.length === 0) return true;
      const haystack = [
        exam.id,
        exam.title,
        exam.chapterTitle,
        exam.courseId,
        exam.subject,
        subject,
        course?.name ?? "",
        row.groupCode ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [
    allRows,
    debouncedSearch,
    statusFilter,
    subjectFilter,
    courseFilter,
    levelFilter,
    dateFilter,
  ]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "title":
          return dir * a.title.localeCompare(b.title);
        case "group":
          return dir * (a.groupLabel.localeCompare(b.groupLabel) || a.title.localeCompare(b.title));
        case "status": {
          const rank = (e: AdminExam) => (e.archived ? 0 : e.published ? 2 : 1);
          return dir * (rank(a.exam) - rank(b.exam));
        }
        case "bank":
          return dir * ((a.bankCount ?? 0) - (b.bankCount ?? 0));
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
        case "updated": {
          const ta = a.exam.updatedAt ? Date.parse(a.exam.updatedAt) : 0;
          const tb = b.exam.updatedAt ? Date.parse(b.exam.updatedAt) : 0;
          return dir * (ta - tb);
        }
        default:
          return 0;
      }
    });
  }, [filtered, sortKey, sortDir]);

  const groupedByCourse = useMemo(() => {
    const trackMap = new Map<string, Map<string, ExamTableRow[]>>();
    for (const row of filtered) {
      const course = getCourseById(row.exam.courseId);
      const track = course?.category ?? row.exam.subject ?? "Common";
      const cid = row.exam.courseId || "uncategorized";
      let courseMap = trackMap.get(track);
      if (!courseMap) {
        courseMap = new Map();
        trackMap.set(track, courseMap);
      }
      const list = courseMap.get(cid) ?? [];
      list.push(row);
      courseMap.set(cid, list);
    }
    return [...trackMap.entries()]
      .sort((a, b) => {
        const ia = TRACK_ORDER.indexOf(a[0]);
        const ib = TRACK_ORDER.indexOf(b[0]);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a[0].localeCompare(b[0]);
      })
      .map(([track, courseMap]) => ({
        track,
        courses: [...courseMap.entries()].sort((a, b) => {
          const nameA = getCourseById(a[0])?.name ?? a[0];
          const nameB = getCourseById(b[0])?.name ?? b[0];
          return nameA.localeCompare(nameB);
        }),
        examCount: [...courseMap.values()].reduce((s, list) => s + list.length, 0),
      }));
  }, [filtered]);

  const visibleCourseIds = useMemo(
    () => groupedByCourse.flatMap((g) => g.courses.map(([cid]) => cid)),
    [groupedByCourse],
  );
  const allExpanded =
    visibleCourseIds.length > 0 && visibleCourseIds.every((id) => expandedCourses.has(id));

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize],
  );

  const advancedFilterCount = [
    subjectFilter !== "all",
    courseFilter !== "all",
    levelFilter !== "all",
    dateFilter !== "all",
  ].filter(Boolean).length;
  const hasFilters = search.trim().length > 0 || statusFilter !== "all" || advancedFilterCount > 0;
  const filtersVisible = showFilters || advancedFilterCount > 0;

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setSubjectFilter("all");
    setCourseFilter("all");
    setLevelFilter("all");
    setDateFilter("all");
    setPageRaw("1");
  };

  const handleSort = (nextKey: ExamTableSortKey) => {
    const nextDir = sortKey === nextKey && sortDir === "asc" ? "desc" : "asc";
    setSortRaw(`${nextKey}:${nextDir}`);
  };

  const applyStatFilter = (next: StatusFilter) => {
    setTab("exams");
    setStatusFilter(statusFilter === next ? "all" : next);
    setPageRaw("1");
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

  const toggleCourse = (courseId: string) =>
    setExpandedCourses((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });

  const isExamsTab = activeTab === "exams";

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Mock exams"
        eyebrowIcon={ClipboardList}
        title="Mock Exams"
        description="Manage freshman chapter exams, 90+ drafts, question bank quality, and full-length practice model papers."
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
                {stats.blockingCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-rose-100">
                    <AlertTriangle className="size-3" />
                    {stats.blockingCount} broken
                  </span>
                )}
              </>
            )}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExamWorkspaceSwitcher
              active="exams"
              mockDrafts={stats.drafts}
              exitDrafts={exitDraftCount}
              onSwitch={(section) => setSection(section)}
            />
            <Button
              size="sm"
              onClick={() => openExamManager()}
              className="h-9 gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              <Plus className="size-3.5" />
              New exam
            </Button>
          </div>
        }
      />

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <AdminKpiCard
          label="Total exams"
          value={stats.total}
          sub={
            checkingBanks
              ? `${mockCourses.length} courses · loading banks…`
              : `${mockCourses.length} courses · ${stats.totalQuestions.toLocaleString()} server Qs`
          }
          icon={ClipboardList}
          accent="blue"
          active={isExamsTab && statusFilter === "all"}
          onClick={() => applyStatFilter("all")}
        />
        <AdminKpiCard
          label="Published"
          value={stats.published}
          sub="Visible to students"
          icon={CheckCircle2}
          accent="emerald"
          active={isExamsTab && statusFilter === "published"}
          onClick={() => applyStatFilter("published")}
        />
        <AdminKpiCard
          label="Drafts"
          value={stats.drafts}
          sub="Ready to review & publish"
          icon={PenLine}
          accent="amber"
          active={isExamsTab && statusFilter === "draft"}
          onClick={() => applyStatFilter("draft")}
        />
        <AdminKpiCard
          label="Archived"
          value={stats.archived}
          sub="Hidden safely without deleting"
          icon={Archive}
          accent="slate"
          active={isExamsTab && statusFilter === "archived"}
          onClick={() => applyStatFilter("archived")}
        />
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setTab(v)} className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-xl border border-border bg-muted/40 p-1 sm:w-auto">
          <TabsTrigger value="exams" className="gap-1.5 rounded-lg text-xs">
            <ClipboardList className="size-3.5" />
            Exams
            <span className="font-mono text-[10px] opacity-75">{stats.total}</span>
          </TabsTrigger>
          <TabsTrigger value="models" className="gap-1.5 rounded-lg text-xs">
            <Layers className="size-3.5" />
            Model Exams
          </TabsTrigger>
        </TabsList>

        <TabsContent value="exams" className="mt-0 space-y-4">
          {bankReportsQuery.isError && (
            <CmsErrorState
              title="Could not fetch live server bank reports"
              message="Displaying local draft metadata until server question bank reports load."
              onRetry={() => void bankReportsQuery.refetch()}
            />
          )}

          <Card className="admin-3d-card rounded-2xl bg-card">
            <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white">
                  {STATUS_LABELS[statusFilter]}
                </CardTitle>
                <CardDescription>
                  Showing {sorted.length} of {allRows.length} mock exams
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
              {/* Search + Filters + View Mode */}
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1 lg:max-w-sm">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="mock-exams-search"
                    aria-label="Search mock exams"
                    placeholder="Search title, course, code, ID…"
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
                    className="h-9 rounded-lg border-border bg-card pl-9 pr-8 text-sm"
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

                  {viewMode === "grouped" && visibleCourseIds.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 gap-1 rounded-lg px-2.5 text-xs"
                      onClick={() =>
                        setExpandedCourses(allExpanded ? new Set() : new Set(visibleCourseIds))
                      }
                    >
                      {allExpanded ? (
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
                        "flex items-center gap-1 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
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
                        "flex items-center gap-1 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
                        viewMode === "grouped"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <LayoutList className="size-3.5" />
                      <span className="hidden sm:inline">Courses</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Status Pills */}
              <div
                role="group"
                aria-label="Filter mock exams by status"
                className="flex flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    ["all", "All", stats.total],
                    ["draft", "Drafts", stats.drafts],
                    ["published", "Published", stats.published],
                    ["archived", "Archived", stats.archived],
                  ] as const
                ).map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={statusFilter === key}
                    onClick={() => {
                      setStatusFilter(key);
                      setPageRaw("1");
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                      statusFilter === key
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                        : "border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <span>{label}</span>
                    <span
                      className={cn(
                        "rounded px-1 font-mono text-[10px] tabular-nums",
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

              {/* Collapsible Advanced Filters */}
              {filtersVisible && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-4">
                  <Select
                    value={subjectFilter}
                    onValueChange={(v) => {
                      setSubjectFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by subject track"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="Subject" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All subjects</SelectItem>
                      {subjects.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={courseFilter}
                    onValueChange={(v) => {
                      setCourseFilter(v);
                      setPageRaw("1");
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by course"
                      className="h-9 rounded-lg bg-card text-xs"
                    >
                      <SelectValue placeholder="Course" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All courses</SelectItem>
                      {mockCourses.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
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
                      aria-label="Filter by difficulty"
                      className="h-9 rounded-lg bg-card text-xs"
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
                  variant="mock"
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
                      title="No mock exams match"
                      description="Try clearing your search or adjusting the status, subject, course, or date filters."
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
              ) : groupedByCourse.length === 0 ? (
                <AdminEmptyState
                  icon={ClipboardList}
                  title="No mock exams match"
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
                <div className="space-y-5">
                  {selected.size > 0 && (
                    <div
                      role="region"
                      aria-label="Bulk actions"
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/[0.06] px-3.5 py-2.5"
                    >
                      <span className="text-xs font-semibold tabular-nums text-foreground">
                        {selected.size} selected
                      </span>
                      <div className="ml-auto flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 bg-card text-xs"
                          onClick={() => {
                            bulkPublishExams([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <Check className="size-3.5 text-emerald-600" />
                          Publish valid
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 bg-card text-xs"
                          onClick={() => {
                            bulkUnpublishExams([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <X className="size-3.5" />
                          Set draft
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 bg-card text-xs"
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
                          className="h-8 gap-1 bg-card text-xs"
                          onClick={() => {
                            bulkRestoreExams([...selected]);
                            setSelected(new Set());
                          }}
                        >
                          <ArchiveRestore className="size-3.5 text-sky-600" />
                          Restore
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs"
                          onClick={() => setSelected(new Set())}
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                  )}

                  {groupedByCourse.map((group) => (
                    <section key={group.track} className="space-y-2.5">
                      <div className="flex items-center justify-between px-0.5">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {group.track}
                        </h3>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {group.courses.length} course{group.courses.length !== 1 ? "s" : ""} ·{" "}
                          {group.examCount} exam{group.examCount !== 1 ? "s" : ""}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {group.courses.map(([courseId, courseRows]) => {
                          const course = getCourseById(courseId);
                          const code = displayCourseCode(courseId);
                          const expanded = expandedCourses.has(courseId);
                          const pubCount = courseRows.filter(
                            (r) => r.exam.published && !r.exam.archived,
                          ).length;
                          const draftCount = courseRows.filter(
                            (r) => !r.exam.published && !r.exam.archived,
                          ).length;
                          const bankTotal = courseRows.reduce((s, r) => s + (r.bankCount ?? 0), 0);
                          const selCount = courseRows.filter((r) => selected.has(r.exam.id)).length;
                          const allCourseSel =
                            courseRows.length > 0 && selCount === courseRows.length;

                          return (
                            <div
                              key={courseId}
                              className="overflow-hidden rounded-xl border border-border bg-card"
                            >
                              <div className="flex flex-col gap-2 px-4 py-3 transition hover:bg-muted/25 sm:flex-row sm:items-center">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <Checkbox
                                    checked={allCourseSel || (selCount > 0 && "indeterminate")}
                                    onCheckedChange={(v) =>
                                      toggleSelectAll(
                                        courseRows.map((r) => r.exam.id),
                                        v === true,
                                      )
                                    }
                                    aria-label={`Select all exams in ${course?.name ?? courseId}`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => toggleCourse(courseId)}
                                    aria-expanded={expanded}
                                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                                  >
                                    {expanded ? (
                                      <ChevronDown className="size-4 shrink-0 text-foreground/70" />
                                    ) : (
                                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                                    )}
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold text-foreground">
                                          {course?.name ?? courseId}
                                        </span>
                                        {code && (
                                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                                            {code}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[11px] tabular-nums text-muted-foreground">
                                        {pubCount}/{courseRows.length} published ·{" "}
                                        {bankTotal.toLocaleString()} server Qs
                                      </p>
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
                                        className="size-8 rounded-lg p-0"
                                        aria-label={`Course actions for ${course?.name ?? courseId}`}
                                      >
                                        <MoreHorizontal className="size-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-48">
                                      <DropdownMenuItem
                                        disabled={draftCount === 0}
                                        onClick={() => publishCourseExams(courseId)}
                                      >
                                        <Check className="mr-2 size-3.5 text-emerald-600" />
                                        Publish all drafts ({draftCount})
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        disabled={pubCount === 0}
                                        onClick={() =>
                                          bulkUnpublishExams(
                                            courseRows
                                              .filter((r) => r.exam.published)
                                              .map((r) => r.exam.id),
                                          )
                                        }
                                      >
                                        <X className="mr-2 size-3.5" />
                                        Unpublish live ({pubCount})
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        onClick={() =>
                                          bulkArchiveExams(
                                            courseRows
                                              .filter((r) => !r.exam.archived)
                                              .map((r) => r.exam.id),
                                          )
                                        }
                                      >
                                        <Archive className="mr-2 size-3.5" />
                                        Archive course exams
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>

                              {expanded && (
                                <div className="divide-y divide-border border-t border-border">
                                  {courseRows.map((row, idx) => {
                                    const { exam } = row;
                                    const quality = qualityById.get(exam.id)!;
                                    return (
                                      <div
                                        key={exam.id}
                                        className={cn(
                                          "flex flex-col gap-2 px-4 py-3 transition hover:bg-muted/25 sm:flex-row sm:items-center sm:justify-between",
                                          selected.has(exam.id) && "bg-sky-500/[0.05]",
                                        )}
                                      >
                                        <div className="flex min-w-0 flex-1 items-start gap-3">
                                          <Checkbox
                                            checked={selected.has(exam.id)}
                                            onCheckedChange={() => toggleSelect(exam.id)}
                                            aria-label={`Select ${row.title}`}
                                            className="mt-0.5 shrink-0"
                                          />
                                          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-[10px] font-semibold text-muted-foreground">
                                            {idx + 1}
                                          </span>
                                          <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => openExamManager(exam)}
                                                className="text-left text-sm font-medium text-foreground hover:text-sky-600 hover:underline dark:hover:text-sky-400 cursor-pointer"
                                              >
                                                {row.title}
                                              </button>
                                              <GroupedStatusPill
                                                exam={exam}
                                                onToggle={() => toggleExamPublished(exam.id)}
                                              />
                                              <GroupedQualityBadge quality={quality} />
                                            </div>
                                            <p className="text-[11px] tabular-nums text-muted-foreground">
                                              {exam.id} · {exam.questions} Q · {exam.duration}m ·
                                              Pass {exam.passScore}% · {exam.xpReward} XP
                                            </p>
                                          </div>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-1.5 pl-11 sm:pl-0">
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7.5 gap-1 rounded-lg px-2.5 text-xs"
                                            onClick={() =>
                                              openExamManager(exam, undefined, "questions")
                                            }
                                          >
                                            <FileQuestion className="size-3.5 text-muted-foreground" />
                                            <span className="font-mono text-[10px]">
                                              {row.bankCount ?? 0} Q
                                            </span>
                                          </Button>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7.5 gap-1 rounded-lg px-2.5 text-xs"
                                            onClick={() => openExamManager(exam)}
                                          >
                                            <Pencil className="size-3" />
                                            Edit
                                          </Button>
                                          <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                className="size-7.5 rounded-lg p-0"
                                                aria-label={`Actions for ${row.title}`}
                                              >
                                                <MoreHorizontal className="size-4" />
                                              </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-44">
                                              <DropdownMenuItem
                                                onClick={() =>
                                                  openExamManager(exam, undefined, "preview")
                                                }
                                              >
                                                <Eye className="mr-2 size-3.5" />
                                                Preview as student
                                              </DropdownMenuItem>
                                              <DropdownMenuItem
                                                onClick={() => duplicateExam(exam.id)}
                                              >
                                                <Copy className="mr-2 size-3.5" />
                                                Duplicate
                                              </DropdownMenuItem>
                                              {exam.archived ? (
                                                <DropdownMenuItem
                                                  onClick={() => restoreExam(exam.id)}
                                                >
                                                  <ArchiveRestore className="mr-2 size-3.5 text-sky-600" />
                                                  Restore
                                                </DropdownMenuItem>
                                              ) : (
                                                <DropdownMenuItem
                                                  onClick={() => archiveExam(exam.id)}
                                                >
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
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="models" className="mt-0">
          <ModelExamsTab level="freshman" />
        </TabsContent>
      </Tabs>

      {/* Single delete confirmation for grouped view */}
      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete &ldquo;{confirmDelete?.chapterTitle || confirmDelete?.title}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This exam ({confirmDelete?.id}) will be permanently removed. Use Archive instead if
              you only want to hide it from students.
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
              Delete exam
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
