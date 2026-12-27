import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Copy,
  Eye,
  GraduationCap,
  LayoutList,
  Loader2,
  Pencil,
  Plus,
  Search,
  Settings2,
  Table2,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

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
import { ExitBlueprintGuide } from "@/components/admin/exit-blueprint-card";
import { ExitProgramsDirectory } from "@/components/admin/exit-programs-directory";
import { ModelExamsCard } from "@/components/admin/model-exams-card";
import { getExitBlueprint } from "@/lib/exit-exam-blueprints";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  buildRealExamStats,
  EXAM_DIFFICULTIES,
  getBankHealth,
  realStatsKey,
  type BankHealth,
  type ExamRealStats,
} from "@/lib/admin-exam-data";
import type { AdminExam } from "@/lib/admin-types";
import type { ExamFormData } from "@/components/admin/forms/exam-form";
import { examToForm } from "@/components/admin/forms/exam-form";
import { examCourses, getCourseById } from "@/lib/exam-data";
import { cn } from "@/lib/utils";

// ─── helpers ──────────────────────────────────────────────────────────────────

type ExamSortKey = "title" | "attempts" | "passScore" | "xp" | "status";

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
          "inline-flex items-center gap-1 transition-colors hover:text-brand-navy",
          active && "font-semibold text-brand-navy",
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
          <ArrowUpDown className="size-3 opacity-30" />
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
    searchQuery,
    setSearchQuery,
    setSection,
    toggleExamPublished,
    openExamManager,
    duplicateExam,
    publishCourseExams,
    deleteExam,
    updateExam,
  } = admin;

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
    () => new Set(coursePool.slice(0, isExitMode ? 6 : 3).map((c) => c.id)),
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
  // Real attempt analytics from actual student attempt records (read once per mount)
  const [realStats] = useState(() => buildRealExamStats());

  const healthById = useMemo(() => {
    const map = new Map<string, BankHealth>();
    for (const e of exams) map.set(e.id, getBankHealth(e.questionBank ?? [], e.questions));
    return map;
  }, [exams]);

  const stats = useMemo(() => {
    const published = exams.filter((e) => e.published).length;
    const totalQuestions = exams.reduce((sum, e) => sum + (e.questionBank?.length ?? 0), 0);
    let totalAttempts = 0;
    let totalPassed = 0;
    for (const e of exams) {
      const s = realStats.get(realStatsKey(e));
      if (!s) continue;
      totalAttempts += s.attempts;
      totalPassed += Math.round((s.passRate / 100) * s.attempts);
    }
    const withIssues = exams.filter((e) => !healthById.get(e.id)?.ok).length;
    return {
      total: exams.length,
      published,
      drafts: exams.length - published,
      courses: coursePool.length,
      totalQuestions,
      totalAttempts,
      passRate: totalAttempts > 0 ? Math.round((totalPassed / totalAttempts) * 100) : null,
      withIssues,
    };
  }, [exams, realStats, healthById, coursePool.length]);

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
      const haystack = [
        e.title,
        e.chapterTitle,
        e.courseId,
        e.subject,
        course?.department ?? "",
        course?.courseCode ?? "",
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

  // ── table-view sorting ─────────────────────────────────────────────────────
  const [sortKey, setSortKey] = useState<ExamSortKey | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const toggleSort = (key: ExamSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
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
        case "status":
          return dir * (Number(a.published) - Number(b.published));
        default:
          return 0;
      }
    });
  }, [filtered, sortKey, sortDir, realStats]);

  // ── selection helpers ──────────────────────────────────────────────────────
  const allFilteredIds = filtered.map((e) => e.id);
  const allSelected = allFilteredIds.length > 0 && allFilteredIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0;

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const s = new Set(prev);
      if (s.has(id)) {
        s.delete(id);
      } else {
        s.add(id);
      }
      return s;
    });

  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(allFilteredIds));

  const clearSelection = () => setSelected(new Set());

  const publishToggleWithCheck = (exam: AdminExam) => {
    if (!exam.published) {
      const health = getBankHealth(exam.questionBank ?? [], exam.questions);
      if (!health.ok) {
        toast.warning(`Published "${exam.chapterTitle || exam.title}" with issues`, {
          description: health.issues.join(" · "),
        });
      }
    }
    toggleExamPublished(exam.id);
  };

  const bulkPublish = () => {
    let flagged = 0;
    for (const id of selected) {
      const exam = exams.find((e) => e.id === id);
      if (exam && !exam.published) {
        if (!healthById.get(exam.id)?.ok) flagged += 1;
        toggleExamPublished(id);
      }
    }
    if (flagged > 0) {
      toast.warning(
        `${flagged} published exam${flagged !== 1 ? "s have" : " has"} question-bank issues`,
        { description: "Look for the red issue badge and fix them in the Questions tab." },
      );
    }
    clearSelection();
  };

  const bulkUnpublish = () => {
    for (const id of selected) {
      const exam = exams.find((e) => e.id === id);
      if (exam && exam.published) toggleExamPublished(id);
    }
    clearSelection();
  };

  const bulkDeleteConfirmed = () => {
    for (const id of [...selected]) deleteExam(id);
    clearSelection();
    setConfirmBulkDelete(false);
  };

  const toggleCourse = (courseId: string) =>
    setExpandedCourses((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) {
        next.delete(courseId);
      } else {
        next.add(courseId);
      }
      return next;
    });

  // ── quick-edit handler ─────────────────────────────────────────────────────
  const handleQuickSave = (
    exam: AdminExam,
    patch: Partial<Pick<AdminExam, "xpReward" | "passScore" | "duration">>,
  ) => {
    updateExam(exam.id, patchExamForm(exam, patch));
  };

  return (
    <div className="space-y-5">
      {/* ── Clean Executive Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-2xl font-bold tracking-tight text-foreground">
              {isExitMode ? "National Exit Exams" : "Freshman Mock Exams"}
            </h2>
            {stats.withIssues > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <AlertTriangle className="size-3" />
                {stats.withIssues} need review
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {isExitMode
              ? "Degree exit exam programs, E.C. year sittings, and question banks."
              : "Chapter-based freshman mock exams, difficulty levels, and question banks."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Calm segmented switcher between Mock & Exit Exams */}
          <div
            role="tablist"
            aria-label="Exam category"
            className="inline-flex h-9 items-center rounded-lg border border-border bg-muted/40 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isExitMode}
              onClick={() => setSection("exams")}
              className={cn(
                "inline-flex h-full items-center gap-1.5 rounded-md px-3 text-xs font-medium transition cursor-pointer",
                !isExitMode
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ClipboardList className="size-3.5" />
              Mock Exams
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isExitMode}
              onClick={() => setSection("exitExams")}
              className={cn(
                "inline-flex h-full items-center gap-1.5 rounded-md px-3 text-xs font-medium transition cursor-pointer",
                isExitMode
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <GraduationCap className="size-3.5" />
              Exit Exams
            </button>
          </div>

          <Button
            size="sm"
            className="h-9 gap-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 px-3.5 text-xs font-semibold shadow-xs cursor-pointer"
            onClick={openNewExam}
          >
            <Plus className="size-3.5" />
            {isExitMode ? "New exit exam" : "New mock exam"}
          </Button>
        </div>
      </div>

      <ModelExamsCard level={isExitMode ? "exit" : "freshman"} />

      {/* ── Calm Single-Strip Summary Metrics ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden">
        <div className="p-4">
          <p className="text-xs font-medium text-muted-foreground">
            {isExitMode ? "Exit exam sittings" : "Chapter exams"}
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.total}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.courses} {isExitMode ? "degree programs" : "courses"}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Published</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.published}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.drafts} draft{stats.drafts !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Question bank</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.totalQuestions.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.withIssues > 0 ? `${stats.withIssues} needing review` : "All banks healthy"}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Attempts</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.totalAttempts.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.passRate !== null ? `${stats.passRate}% avg pass rate` : "No attempts yet"}
          </p>
        </div>
      </div>

      {/* ── MoE National Exit Exam Blueprint Reference (Exit Exams only) ── */}
      {isExitMode && <ExitBlueprintGuide />}

      {/* ── Category Tabs ── */}
      <div
        role="tablist"
        aria-label={isExitMode ? "Exit exam departments" : "Mock exam tracks"}
        className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3"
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
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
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

      {/* ── Clean Filter Toolbar ── */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative max-w-sm flex-1">
          {isSearchPending ? (
            <Loader2 className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : (
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          )}
          <Input
            type="search"
            aria-busy={isSearchPending}
            placeholder={
              isExitMode ? "Search degree, department, year…" : "Search mock exams, chapters…"
            }
            className="pl-9 pr-8 bg-card border-border h-9 text-xs rounded-lg"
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
            <SelectTrigger className="w-32 h-9 bg-card border-border text-xs">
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
              <SelectTrigger className="w-32 h-9 bg-card border-border text-xs rounded-lg">
                <SelectValue placeholder="E.C. Year" />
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
            <SelectTrigger className="w-36 h-9 bg-card border-border text-xs">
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

          {/* View toggle */}
          <div className="flex rounded-lg border border-border bg-muted/40 h-9 p-0.5">
            <button
              type="button"
              title="Grouped view"
              onClick={() => setViewMode("grouped")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
                viewMode === "grouped"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutList className="size-3.5" /> Grouped
            </button>
            <button
              type="button"
              title="Table view"
              onClick={() => setViewMode("table")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition cursor-pointer",
                viewMode === "table"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Table2 className="size-3.5" /> Table
            </button>
          </div>
        </div>
      </div>

      {/* ── bulk action bar ── */}
      {someSelected && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-500/35 bg-sky-500/5 px-4 py-3 animate-in fade-in-0 slide-in-from-top-2 duration-200">
          <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
            {selected.size} exam{selected.size !== 1 ? "s" : ""} selected
          </span>
          <div className="flex flex-wrap gap-2 ml-auto">
            <Button
              size="sm"
              variant="outline"
              onClick={bulkPublish}
              className="gap-1.5 bg-card border-border cursor-pointer"
            >
              <Check className="size-3.5 text-emerald-600" /> Publish selected
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={bulkUnpublish}
              className="gap-1.5 bg-card border-border cursor-pointer"
            >
              <X className="size-3.5" /> Unpublish selected
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmBulkDelete(true)}
              className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive hover:text-white cursor-pointer"
            >
              <Trash2 className="size-3.5" /> Delete selected
            </Button>
            <Button size="sm" variant="ghost" onClick={clearSelection} className="cursor-pointer">
              Clear
            </Button>
          </div>
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        {isSearchPending ? (
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="size-3.5 animate-spin text-sky-500" />
            Searching {isExitMode ? "exit exams" : "mock exams"}…
          </span>
        ) : (
          <>
            Showing {filtered.length} of {exams.length}{" "}
            {isExitMode ? "exit exam sittings" : "chapter mock exams"}
            {debouncedSearch.trim() ? ` matching "${debouncedSearch.trim()}"` : ""}
          </>
        )}
      </p>

      {/* ══ TABLE VIEW ══ */}
      {viewMode === "table" &&
        (filtered.length === 0 ? (
          <AdminEmptyState
            icon={ClipboardList}
            title="No exams match your filters"
            description="Try clearing the search query or changing the status, track, or difficulty filters."
          />
        ) : (
          <Card className="admin-3d-card bg-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected}
                        onCheckedChange={toggleAll}
                        aria-label="Select all"
                      />
                    </TableHead>
                    <SortableHead
                      label="Exam / Chapter"
                      sortKey="title"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                    />
                    <TableHead>Course</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead className="text-center">Difficulty</TableHead>
                    <TableHead className="text-center">Q / min</TableHead>
                    <SortableHead
                      label="Pass %"
                      sortKey="passScore"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      className="text-center"
                    />
                    <SortableHead
                      label="XP"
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
                    const health = healthById.get(exam.id);
                    return (
                      <TableRow
                        key={exam.id}
                        className={cn(selected.has(exam.id) && "bg-brand-navy/3")}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selected.has(exam.id)}
                            onCheckedChange={() => toggleSelect(exam.id)}
                            aria-label={`Select ${exam.title}`}
                          />
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => openExamManager(exam)}
                            className="text-left font-semibold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 hover:underline text-sm cursor-pointer focus-visible:rounded-md"
                          >
                            {exam.chapterTitle || exam.title}
                          </button>
                          <div className="flex items-center gap-1.5">
                            <p className="text-[11px] text-muted-foreground font-mono">{exam.id}</p>
                            {health && !health.ok && <HealthBadge health={health} />}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {course?.short ?? exam.courseId}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {exam.subject}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px]",
                              exam.difficulty === "Advanced" &&
                                "border-rose-500/30 text-rose-700 dark:text-rose-300 bg-rose-500/10",
                              exam.difficulty === "Intermediate" &&
                                "border-amber-500/30 text-amber-700 dark:text-amber-300 bg-amber-500/10",
                              exam.difficulty === "Easy" &&
                                "border-emerald-500/30 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10",
                            )}
                          >
                            {exam.difficulty}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center text-sm tabular-nums">
                          {exam.questions} Q / {exam.duration} min
                        </TableCell>
                        {/* Pass score — quick editable */}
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
                        {/* XP reward — quick editable */}
                        <TableCell className="text-center">
                          <QuickEditCell
                            label="XP reward"
                            value={exam.xpReward}
                            unit="XP"
                            min={10}
                            max={1000}
                            onSave={(v) => handleQuickSave(exam, { xpReward: v })}
                            highlight
                          />
                        </TableCell>
                        <TableCell className="text-center text-sm text-muted-foreground">
                          {real ? (
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {real.attempts}
                              </p>
                              <p className="text-[10px]">
                                {real.passRate}% pass · avg {real.avgScore}%
                              </p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <button
                            type="button"
                            onClick={() => publishToggleWithCheck(exam)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer focus-visible:rounded-full",
                              exam.published
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                                : "bg-muted text-slate-600 dark:text-slate-300 hover:bg-muted/80",
                            )}
                          >
                            {exam.published ? (
                              <>
                                <Check className="size-2.5" /> Live
                              </>
                            ) : (
                              "Draft"
                            )}
                          </button>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-slate-700 dark:text-slate-200 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                              aria-label={`Edit ${exam.chapterTitle || exam.title}`}
                              title="Edit exam"
                              onClick={() => openExamManager(exam)}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 cursor-pointer"
                              aria-label={`Duplicate ${exam.chapterTitle || exam.title}`}
                              title="Duplicate"
                              onClick={() => duplicateExam(exam.id)}
                            >
                              <Copy className="size-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-destructive hover:text-destructive cursor-pointer"
                              aria-label={`Delete ${exam.chapterTitle || exam.title}`}
                              title="Delete exam"
                              onClick={() => setConfirmDelete(exam)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>
        ))}

      {/* ══ GROUPED BY CATEGORY VIEW ══ */}
      {viewMode === "grouped" &&
        (groupedByCategory.length === 0 ? (
          <AdminEmptyState
            icon={ClipboardList}
            title="No exams match your filters"
            description="Try clearing the search query or picking a different category."
          />
        ) : (
          <div className="space-y-6">
            {groupedByCategory.map((group) => (
              <section key={group.category} className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.category}
                  </h3>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {group.courses.length} {isExitMode ? "program" : "course"}
                    {group.courses.length !== 1 ? "s" : ""} · {group.examCount}{" "}
                    {isExitMode ? "sittings" : "exams"}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {group.courses.map(([courseId, courseExams]) => {
                    const course = getCourseById(courseId);
                    const expanded = expandedCourses.has(courseId);
                    const publishedCount = courseExams.filter((e) => e.published).length;
                    const courseSelCount = courseExams.filter((e) => selected.has(e.id)).length;
                    const courseAllSelected =
                      courseExams.length > 0 && courseSelCount === courseExams.length;

                    return (
                      <Card
                        key={courseId}
                        className="rounded-xl border border-border bg-card shadow-none overflow-hidden"
                      >
                        <div className="flex w-full flex-col gap-3 border-b border-border/70 bg-muted/25 px-4 py-3 text-left transition hover:bg-muted/45 sm:flex-row sm:items-center">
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
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer focus-visible:rounded-lg"
                            >
                              {expanded ? (
                                <ChevronDown className="size-4 shrink-0 text-foreground/70" />
                              ) : (
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                                  <span>{course?.name ?? "Other"}</span>
                                  {course?.courseCode && (
                                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                                      {course.courseCode}
                                    </span>
                                  )}
                                </span>
                                <span className="block text-xs text-muted-foreground tabular-nums">
                                  {courseExams.length} {isExitMode ? "sittings" : "chapters"} ·{" "}
                                  {publishedCount} published
                                  {courseSelCount > 0 && (
                                    <span className="ml-2 font-medium text-foreground">
                                      · {courseSelCount} selected
                                    </span>
                                  )}
                                </span>
                              </span>
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-2 sm:shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs rounded-lg"
                              onClick={() => publishCourseExams(courseId)}
                              disabled={publishedCount === courseExams.length}
                            >
                              Publish all
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs rounded-lg"
                              onClick={() =>
                                openExamManager(undefined, {
                                  courseId,
                                  subject: course?.category ?? "Common",
                                  duration: String(course?.durationMinutes ?? 25),
                                  questions: String(course?.questionsPerExam ?? 10),
                                })
                              }
                            >
                              <Plus className="mr-1 size-3.5" /> Add
                            </Button>
                          </div>
                        </div>

                        {expanded && (
                          <CardContent className="divide-y p-0">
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
                                        className="rounded border border-border bg-background px-1.5 py-0.5 text-[10.5px]"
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
                            {courseExams.map((exam) => (
                              <ExamRow
                                key={exam.id}
                                exam={exam}
                                real={realStats.get(realStatsKey(exam))}
                                health={healthById.get(exam.id)}
                                selected={selected.has(exam.id)}
                                onSelect={() => toggleSelect(exam.id)}
                                onEdit={() => openExamManager(exam)}
                                onPreview={() => openExamManager(exam, undefined, "preview")}
                                onToggle={() => publishToggleWithCheck(exam)}
                                onDuplicate={() => duplicateExam(exam.id)}
                                onDelete={() => setConfirmDelete(exam)}
                                onQuickSave={(patch) => handleQuickSave(exam, patch)}
                              />
                            ))}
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

      {/* ── All Ethiopia Exit Exam Programs Directory (Exit Exams only) ── */}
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

      {/* ── minimal tip line ── */}
      <p className="text-xs text-muted-foreground pt-1">
        Tip: Click any XP or Pass % value to edit inline. Student path:{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
          /exams/&#123;course&#125;/&#123;chapter&#125;
        </code>
      </p>

      {/* ── delete single confirmation ── */}
      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete "{confirmDelete?.chapterTitle || confirmDelete?.title}"?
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

      {/* ── delete bulk confirmation ── */}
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
  real,
  health,
  selected,
  onSelect,
  onEdit,
  onPreview,
  onToggle,
  onDuplicate,
  onDelete,
  onQuickSave,
}: {
  exam: AdminExam;
  real?: ExamRealStats;
  health?: BankHealth;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onPreview: () => void;
  onToggle: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onQuickSave: (patch: Partial<Pick<AdminExam, "xpReward" | "passScore" | "duration">>) => void;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-muted/30",
        selected && "bg-sky-500/5",
      )}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <Checkbox
          checked={selected}
          onCheckedChange={onSelect}
          aria-label={`Select ${exam.title}`}
          className="mt-0.5 shrink-0"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onEdit}
              className="text-left font-semibold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 hover:underline text-sm cursor-pointer focus-visible:rounded-md"
            >
              {exam.chapterTitle || exam.title}
            </button>
            <Badge
              variant="secondary"
              className={cn(
                exam.published
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-muted text-slate-600 dark:text-slate-300",
              )}
            >
              {exam.published ? "Published" : "Draft"}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                "text-[10px]",
                exam.difficulty === "Advanced" &&
                  "border-rose-500/30 text-rose-700 dark:text-rose-300",
                exam.difficulty === "Intermediate" &&
                  "border-amber-500/30 text-amber-700 dark:text-amber-300",
                exam.difficulty === "Easy" &&
                  "border-emerald-500/30 text-emerald-700 dark:text-emerald-300",
              )}
            >
              {exam.difficulty}
            </Badge>
            {health && !health.ok && <HealthBadge health={health} />}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
            <span>
              {exam.questions} Q / {exam.duration} min
            </span>
            <span className="flex items-center gap-1">
              Pass:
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
            <span className="flex items-center gap-1 text-brand-gold font-medium">
              <Zap className="size-3" />
              <QuickEditCell
                label="XP reward"
                value={exam.xpReward}
                unit="XP"
                min={10}
                max={1000}
                onSave={(v) => onQuickSave({ xpReward: v })}
                compact
                highlight
              />
            </span>
            <span>{exam.questionBank?.length ?? 0} in bank</span>
            <span className={cn(real && "text-slate-600 dark:text-slate-300 font-medium")}>
              {real
                ? `${real.attempts} attempt${real.attempts !== 1 ? "s" : ""} · ${real.passRate}% pass · avg ${real.avgScore}%`
                : "no attempts yet"}
            </span>
          </div>
        </div>
      </div>

      {/* ── action buttons ── */}
      <div className="flex flex-wrap gap-1.5 shrink-0">
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 h-8 bg-card border-border cursor-pointer"
          onClick={onEdit}
        >
          <Settings2 className="size-3.5" /> Manage
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="gap-1.5 h-8 cursor-pointer"
          onClick={onPreview}
        >
          <Eye className="size-3.5" /> Preview
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 w-8 p-0 cursor-pointer"
          onClick={onDuplicate}
          aria-label={`Duplicate ${exam.chapterTitle || exam.title}`}
          title="Duplicate exam"
        >
          <Copy className="size-3.5" />
        </Button>
        <Button
          size="sm"
          variant={exam.published ? "outline" : "default"}
          className={cn(
            "h-8 gap-1 cursor-pointer",
            !exam.published &&
              "bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white",
          )}
          onClick={onToggle}
        >
          {exam.published ? (
            <>
              <X className="size-3.5" /> Unpublish
            </>
          ) : (
            <>
              <Check className="size-3.5" /> Publish
            </>
          )}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 gap-1 text-destructive hover:text-destructive hover:bg-destructive/5"
          onClick={onDelete}
        >
          <Trash2 className="size-3.5" /> Delete
        </Button>
      </div>
    </div>
  );
}

// ─── HealthBadge ──────────────────────────────────────────────────────────────

function HealthBadge({ health }: { health: BankHealth }) {
  return (
    <Badge
      variant="outline"
      title={health.issues.join("\n")}
      className="gap-1 border-rose-500/30 bg-rose-500/10 text-[10px] text-rose-700 dark:text-rose-300"
    >
      <AlertTriangle className="size-2.5" />
      {health.issues.length} issue{health.issues.length !== 1 ? "s" : ""}
    </Badge>
  );
}

// ─── QuickEditCell ────────────────────────────────────────────────────────────

function QuickEditCell({
  label,
  value,
  unit,
  min,
  max,
  onSave,
  compact = false,
  highlight = false,
}: {
  label: string;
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
            "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold transition-colors hover:ring-1",
            highlight
              ? "text-brand-gold hover:bg-brand-gold/8 hover:ring-brand-gold/30"
              : "hover:bg-slate-100 hover:ring-slate-300",
            compact ? "text-xs" : "text-sm",
          )}
        >
          <Pencil className="size-2.5 opacity-40" />
          {value} {unit}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-52 p-3" align="start">
        <p className="mb-2 text-xs font-semibold text-brand-navy">{label}</p>
        <div className="flex gap-2">
          <Input
            type="number"
            min={min}
            max={max}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setOpen(false);
            }}
            className="h-8 text-sm"
            autoFocus
          />
          <Label className="flex items-center text-xs text-muted-foreground">{unit}</Label>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">
          Range: {min}–{max}
        </p>
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            className="flex-1 h-7 bg-brand-navy hover:bg-brand-navy/90 text-xs"
            onClick={commit}
          >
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
