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
  LayoutList,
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
import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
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

export function ExamsSection({ admin }: { admin: AdminDashboardState }) {
  const {
    exams,
    searchQuery,
    setSearchQuery,
    toggleExamPublished,
    openExamManager,
    duplicateExam,
    publishCourseExams,
    deleteExam,
    updateExam,
  } = admin;

  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(
    () => new Set(examCourses.slice(0, 3).map((c) => c.id)),
  );
  const [viewMode, setViewMode] = useState<"grouped" | "table">("grouped");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<AdminExam | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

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
    for (const s of realStats.values()) {
      totalAttempts += s.attempts;
      totalPassed += Math.round((s.passRate / 100) * s.attempts);
    }
    const withIssues = exams.filter((e) => !healthById.get(e.id)?.ok).length;
    return {
      total: exams.length,
      published,
      drafts: exams.length - published,
      courses: examCourses.length,
      totalQuestions,
      totalAttempts,
      passRate: totalAttempts > 0 ? Math.round((totalPassed / totalAttempts) * 100) : null,
      withIssues,
    };
  }, [exams, realStats, healthById]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((e) => {
      if (statusFilter === "published" && !e.published) return false;
      if (statusFilter === "draft" && e.published) return false;
      if (subjectFilter !== "all" && e.subject !== subjectFilter) return false;
      if (difficultyFilter !== "all" && e.difficulty !== difficultyFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.chapterTitle.toLowerCase().includes(q) ||
        e.courseId.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q)
      );
    });
  }, [exams, statusFilter, subjectFilter, difficultyFilter, searchQuery]);

  const grouped = useMemo(() => {
    const map = new Map<string, AdminExam[]>();
    for (const exam of filtered) {
      const key = exam.courseId || "uncategorized";
      const list = map.get(key) ?? [];
      list.push(exam);
      map.set(key, list);
    }
    return [...map.entries()].sort((a, b) => {
      const nameA = getCourseById(a[0])?.name ?? a[0];
      const nameB = getCourseById(b[0])?.name ?? b[0];
      return nameA.localeCompare(nameB);
    });
  }, [filtered]);

  const subjects = useMemo(() => [...new Set(exams.map((e) => e.subject))].sort(), [exams]);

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
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Assessment Engine"
        eyebrowIcon={ClipboardList}
        title="Mock Exams & Question Bank Studio"
        description="Manage curriculum courses, audit question bank health, adjust XP/ETB rewards, and publish live exam simulations."
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              {stats.published}/{stats.total} Published
            </span>
            {stats.withIssues > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                <AlertTriangle className="size-3" />
                {stats.withIssues} Needs Question Review
              </span>
            )}
          </>
        }
        actions={
          <Button
            size="sm"
            className="admin-3d-btn h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
            onClick={() => openExamManager()}
          >
            <Plus className="size-4" />
            New exam
          </Button>
        }
      />

      {/* ── stat cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Chapter exams"
          value={stats.total}
          sub={`${stats.courses} curriculum courses`}
          icon={ClipboardList}
          accent="blue"
        />
        <AdminKpiCard
          label="Published"
          value={stats.published}
          sub={`${stats.drafts} unpublished drafts`}
          icon={Check}
          accent="emerald"
        />
        <AdminKpiCard
          label="Question bank"
          value={stats.totalQuestions.toLocaleString()}
          sub={
            stats.withIssues > 0
              ? `${stats.withIssues} exam${stats.withIssues !== 1 ? "s" : ""} needing review`
              : "All question banks healthy"
          }
          icon={Zap}
          accent="amber"
        />
        <AdminKpiCard
          label="Student attempts"
          value={stats.totalAttempts.toLocaleString()}
          sub={stats.passRate !== null ? `${stats.passRate}% avg pass rate` : "No attempts yet"}
          icon={Eye}
          accent="violet"
        />
      </div>

      {/* ── toolbar ── */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search exams, chapters, courses…"
            className="pl-9 bg-card border-border h-9 text-xs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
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
          <Select value={subjectFilter} onValueChange={setSubjectFilter}>
            <SelectTrigger className="w-36 h-9 bg-card border-border text-xs">
              <SelectValue placeholder="Subject" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tracks</SelectItem>
              {subjects.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <div className="flex rounded-xl border border-border bg-card h-9 p-0.5">
            <button
              type="button"
              title="Grouped view"
              onClick={() => setViewMode("grouped")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition cursor-pointer focus-visible:rounded-lg",
                viewMode === "grouped"
                  ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-muted",
              )}
            >
              <LayoutList className="size-3.5" /> Grouped
            </button>
            <button
              type="button"
              title="Table view"
              onClick={() => setViewMode("table")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition cursor-pointer focus-visible:rounded-lg",
                viewMode === "table"
                  ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-muted",
              )}
            >
              <Table2 className="size-3.5" /> Table
            </button>
          </div>

          <Button
            className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold shadow-sm cursor-pointer"
            onClick={() => openExamManager()}
          >
            <Plus className="size-4" /> New exam
          </Button>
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
        Showing {filtered.length} of {exams.length} chapter exams
        {searchQuery ? ` matching "${searchQuery}"` : ""}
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

      {/* ══ GROUPED VIEW ══ */}
      {viewMode === "grouped" &&
        (grouped.length === 0 ? (
          <AdminEmptyState
            icon={ClipboardList}
            title="No exams match your filters"
            description="Try clearing the search query or adjusting the track or difficulty filters."
          />
        ) : (
          <div className="space-y-4">
            {grouped.map(([courseId, courseExams]) => {
              const course = getCourseById(courseId);
              const expanded = expandedCourses.has(courseId);
              const publishedCount = courseExams.filter((e) => e.published).length;
              const courseSelCount = courseExams.filter((e) => selected.has(e.id)).length;
              const courseAllSelected =
                courseExams.length > 0 && courseSelCount === courseExams.length;

              return (
                <Card key={courseId} className="admin-3d-card bg-card rounded-2xl overflow-hidden">
                  {/* div (not button) — the action buttons inside would otherwise
                      nest interactive elements, which is invalid HTML */}
                  <div className="flex w-full flex-col gap-3 border-b border-border bg-muted/40 px-5 py-4 text-left transition hover:bg-muted/60 sm:flex-row sm:items-center">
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
                        className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer focus-visible:rounded-lg"
                      >
                        {expanded ? (
                          <ChevronDown className="size-5 shrink-0 text-sky-600 dark:text-sky-400" />
                        ) : (
                          <ChevronRight className="size-5 shrink-0 text-slate-500 dark:text-slate-400" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block font-serif text-lg font-bold text-slate-900 dark:text-white">
                            {course?.name ?? "Other"}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {courseExams.length} chapters · {publishedCount} published ·{" "}
                            {course?.category ?? "—"}
                            {courseSelCount > 0 && (
                              <span className="ml-2 font-semibold text-sky-600 dark:text-sky-400">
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
                        onClick={() => publishCourseExams(courseId)}
                        disabled={publishedCount === courseExams.length}
                      >
                        Publish all
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openExamManager(undefined, {
                            courseId,
                            subject: course?.category ?? "Common",
                            duration: String(course?.durationMinutes ?? 25),
                            questions: String(course?.questionsPerExam ?? 10),
                          })
                        }
                      >
                        <Plus className="size-3.5 mr-1" /> Add chapter
                      </Button>
                    </div>
                  </div>

                  {expanded && (
                    <CardContent className="divide-y p-0">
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
        ))}

      {/* ── quick-tip card ── */}
      <Card className="border-dashed border-border bg-card rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-serif text-slate-900 dark:text-white">
            <ClipboardList className="size-5 text-sky-600 dark:text-sky-400" /> CRUD reference
          </CardTitle>
          <CardDescription className="space-y-1 text-sm">
            <span className="block">
              <kbd className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-foreground">
                New exam
              </kbd>{" "}
              — create a chapter exam with full question bank editor.
            </span>
            <span className="block">
              <kbd className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-foreground">
                Manage / Edit
              </kbd>{" "}
              — edit metadata, questions, and preview before publishing.
            </span>
            <span className="block">
              <kbd className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-foreground">
                Quick edit
              </kbd>{" "}
              — click any XP or Pass% value in the table to edit inline.
            </span>
            <span className="block">
              Student route:{" "}
              <code className="rounded bg-muted px-1 text-xs text-foreground">
                /exams/&#123;course&#125;/&#123;chapter&#125;
              </code>
              . Publish an exam to make it visible to students.
            </span>
          </CardDescription>
        </CardHeader>
      </Card>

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
