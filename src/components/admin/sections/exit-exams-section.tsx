/**
 * Dedicated Exit Exams CMS section (`?section=exitExams`).
 * Sub-tabs: Sittings | Programs | Model Exams | MoE Blueprint.
 * Uses shared CMS components, URL-persisted filters, and server-rule-backed quality checks.
 */
import { BookOpenCheck, ClipboardList, Layers, Library, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { AdminEmptyState } from "@/components/admin/admin-ui";
import { ExitBlueprintGuide } from "@/components/admin/exit-blueprint-card";
import { ExitProgramsDirectory } from "@/components/admin/exit-programs-directory";
import {
  CmsHeader,
  CmsStatsRow,
  CmsStickyToolbar,
  CmsTableSkeleton,
  useUrlParamState,
} from "@/components/admin/exams/cms-shell";
import {
  ExamDataTable,
  type ExamTableRow,
  type ExamTableSortKey,
} from "@/components/admin/exams/exam-data-table";
import { ModelExamsTab } from "@/components/admin/exams/model-exams-tab";
import { Button } from "@/components/ui/button";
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
import { RULES, examPassXp } from "@/lib/business-rules";
import { examCourses, getCourseById } from "@/lib/exam-data";
import { summarizeBlockingReasons } from "@/lib/exam-quality";
import { ETHIOPIA_EXIT_EXAM_CATALOG } from "@/lib/exit-exam-blueprints";
import { toast } from "sonner";

type ExitTab = "sittings" | "programs" | "models" | "blueprint";
type StatusFilter = "all" | "published" | "draft" | "attention";

function cleanProgramName(rawName: string): string {
  return rawName.replace(/\s*\(Exit Exam\)\s*$/i, "").trim();
}

export function ExitExamsSection({ admin }: { admin: AdminDashboardState }) {
  const {
    exams: allExams,
    storeReady,
    openExamManager,
    duplicateExam,
    toggleExamPublished,
    deleteExam,
    bulkPublishExams,
    bulkUnpublishExams,
    bulkDeleteExams,
    updateExam,
  } = admin;

  const { data: serverBankReports } = useAdminExamBankReports();

  const [tabRaw, setTab] = useUrlParamState("tab", "sittings");
  const activeTab: ExitTab =
    tabRaw === "programs" || tabRaw === "models" || tabRaw === "blueprint" ? tabRaw : "sittings";

  const [search, setSearch] = useUrlParamState("q", "");
  const [programFilter, setProgramFilter] = useUrlParamState("program", "all");
  const [fieldFilter, setFieldFilter] = useUrlParamState("field", "all");
  const [yearFilter, setYearFilter] = useUrlParamState("year", "all");
  const [statusRaw, setStatusFilter] = useUrlParamState("status", "all");
  const statusFilter: StatusFilter =
    statusRaw === "published" || statusRaw === "draft" || statusRaw === "attention"
      ? statusRaw
      : "all";
  const [levelFilter, setLevelFilter] = useUrlParamState("level", "all");
  const [sortRaw, setSortRaw] = useUrlParamState("sort", "year:desc");
  const [pageRaw, setPageRaw] = useUrlParamState("page", "1");
  const [pageSizeRaw, setPageSizeRaw] = useUrlParamState("pageSize", "15");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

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
      };
    });
  }, [exitExams, serverBankReports]);

  const stats = useMemo(() => {
    const published = allRows.filter((r) => r.exam.published).length;
    const drafts = allRows.length - published;
    const needsAttention = allRows.filter(
      (r) => !r.report.canPublish || r.report.warnings.length > 0,
    ).length;
    const blockingCount = allRows.filter((r) => !r.report.canPublish).length;
    return { total: allRows.length, published, drafts, needsAttention, blockingCount };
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
      if (statusFilter === "published" && !row.exam.published) return false;
      if (statusFilter === "draft" && row.exam.published) return false;
      if (
        statusFilter === "attention" &&
        row.report.canPublish &&
        row.report.warnings.length === 0
      ) {
        return false;
      }
      if (tokens.length === 0) return true;
      const haystack = [
        row.title,
        row.exam.id,
        row.groupLabel,
        row.groupCode ?? "",
        course?.department ?? "",
        row.yearEc ? String(row.yearEc) : "",
        row.subtitle ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [allRows, debouncedSearch, programFilter, fieldFilter, yearFilter, levelFilter, statusFilter]);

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

  const hasFilters =
    search.trim().length > 0 ||
    programFilter !== "all" ||
    fieldFilter !== "all" ||
    yearFilter !== "all" ||
    statusFilter !== "all" ||
    levelFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setProgramFilter("all");
    setFieldFilter("all");
    setYearFilter("all");
    setStatusFilter("all");
    setLevelFilter("all");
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

  const applyStatFilter = (next: StatusFilter) => {
    setTab("sittings");
    setStatusFilter(statusFilter === next ? "all" : next);
    setPageRaw("1");
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <CmsHeader
        title="Exit Exams"
        description="Manage degree exit exam sittings, MoE programs, model papers, and competency blueprints."
        action={
          <Button
            size="sm"
            onClick={openNewSitting}
            className="h-9 gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
          >
            <Plus className="size-3.5" />
            New sitting
          </Button>
        }
      />

      {/* Clickable 4-Card Stats Row */}
      <CmsStatsRow
        items={[
          {
            id: "total",
            label: "Total sittings",
            value: stats.total,
            hint: `${exitCourses.length} degree programs · max ${examPassXp(100)} XP/sitting`,
            active: activeTab === "sittings" && statusFilter === "all",
            onClick: () => applyStatFilter("all"),
          },
          {
            id: "published",
            label: "Published",
            value: stats.published,
            hint: `Live at ${RULES.examPassPercent}% reward pass`,
            tone: "success",
            active: activeTab === "sittings" && statusFilter === "published",
            onClick: () => applyStatFilter("published"),
          },
          {
            id: "drafts",
            label: "Drafts",
            value: stats.drafts,
            hint: "Not published yet",
            tone: "muted",
            active: activeTab === "sittings" && statusFilter === "draft",
            onClick: () => applyStatFilter("draft"),
          },
          {
            id: "attention",
            label: "Needs attention",
            value: stats.needsAttention,
            hint:
              stats.blockingCount > 0
                ? `${stats.blockingCount} with blocking issues`
                : "Warnings only",
            tone: stats.blockingCount > 0 ? "danger" : "warning",
            active: activeTab === "sittings" && statusFilter === "attention",
            onClick: () => applyStatFilter("attention"),
          },
        ]}
      />

      {/* Sub-Tabs */}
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

        {/* ── Sittings Tab ── */}
        <TabsContent value="sittings" className="mt-0 space-y-3">
          <CmsStickyToolbar
            searchId="exit-sittings-search"
            searchLabel="Search exit exam sittings"
            searchPlaceholder="Search sitting, program, code, year…"
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPageRaw("1");
            }}
            hasActiveFilters={hasFilters}
            onClearFilters={clearFilters}
            resultSummary={
              <span>
                Showing <strong className="text-foreground">{sorted.length}</strong> of{" "}
                {allRows.length} sittings · Student path:{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10.5px] text-foreground">
                  /exams/&#123;program&#125;/&#123;sitting&#125;
                </code>
              </span>
            }
          >
            <Select
              value={programFilter}
              onValueChange={(v) => {
                setProgramFilter(v);
                setPageRaw("1");
              }}
            >
              <SelectTrigger
                aria-label="Filter by program"
                className="h-9 w-40 rounded-lg bg-card text-xs"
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
                className="h-9 w-32 rounded-lg bg-card text-xs"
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
                className="h-9 w-28 rounded-lg bg-card text-xs"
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
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPageRaw("1");
              }}
            >
              <SelectTrigger
                aria-label="Filter by status"
                className="h-9 w-32 rounded-lg bg-card text-xs"
              >
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="published">Published</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="attention">Needs attention</SelectItem>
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
                className="h-9 w-30 rounded-lg bg-card text-xs"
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
          </CmsStickyToolbar>

          {!storeReady ? (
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
                const idSet = new Set(ids);
                const publishable: string[] = [];
                const skipped: string[] = [];
                for (const row of allRows) {
                  if (!idSet.has(row.exam.id) || row.exam.published) continue;
                  if (row.report.canPublish) publishable.push(row.exam.id);
                  else
                    skipped.push(
                      `${row.exam.id} (${summarizeBlockingReasons(row.report)[0] ?? "issues"})`,
                    );
                }
                if (publishable.length > 0) {
                  for (const id of publishable) {
                    const row = allRows.find((r) => r.exam.id === id);
                    if (row) {
                      updateExam(id, {
                        title: row.exam.title,
                        subject: row.exam.subject,
                        questions: String(row.exam.questions),
                        duration: String(row.exam.duration),
                        difficulty: row.exam.difficulty,
                        published: true,
                        courseId: row.exam.courseId,
                        chapterId: row.exam.chapterId,
                        chapterTitle: row.exam.chapterTitle,
                        description: row.exam.description,
                        passScore: String(row.exam.passScore),
                        xpReward: String(row.exam.xpReward),
                        etbReward: String(row.exam.etbReward ?? 25),
                        badge: row.exam.badge ?? "",
                        questionBank: row.exam.questionBank,
                      });
                    }
                  }
                  toast.success(
                    `Published ${publishable.length} sitting${publishable.length !== 1 ? "s" : ""}`,
                    skipped.length > 0
                      ? { description: `Skipped: ${skipped.join(" · ")}` }
                      : undefined,
                  );
                } else if (skipped.length > 0) {
                  toast.error("No sittings published — all selected have blocking issues", {
                    description: skipped.slice(0, 3).join(" · "),
                  });
                } else {
                  bulkPublishExams(ids);
                }
                setSelected(new Set());
              }}
              onBulkUnpublish={(ids) => {
                bulkUnpublishExams(ids);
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
              onTogglePublish={(exam) => {
                const row = allRows.find((r) => r.exam.id === exam.id);
                if (!exam.published && row?.bankSource === "server" && row.report.canPublish) {
                  updateExam(exam.id, {
                    title: exam.title,
                    subject: exam.subject,
                    questions: String(exam.questions),
                    duration: String(exam.duration),
                    difficulty: exam.difficulty,
                    published: true,
                    courseId: exam.courseId,
                    chapterId: exam.chapterId,
                    chapterTitle: exam.chapterTitle,
                    description: exam.description,
                    passScore: String(exam.passScore),
                    xpReward: String(exam.xpReward),
                    etbReward: String(exam.etbReward ?? 25),
                    badge: exam.badge ?? "",
                    questionBank: exam.questionBank,
                  });
                  return;
                }
                toggleExamPublished(exam.id);
              }}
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
        </TabsContent>

        {/* ── Programs Tab (69 MoE Programs) ── */}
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

        {/* ── Model Exams Tab ── */}
        <TabsContent value="models" className="mt-0">
          <ModelExamsTab level="exit" />
        </TabsContent>

        {/* ── MoE Blueprint Tab ── */}
        <TabsContent value="blueprint" className="mt-0">
          <ExitBlueprintGuide alwaysOpen />
        </TabsContent>
      </Tabs>
    </div>
  );
}
