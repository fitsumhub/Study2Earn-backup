import { createFileRoute, Link, notFound, Outlet, useChildMatches } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  ClipboardList,
  Clock,
  HelpCircle,
  Play,
  RotateCcw,
  Target,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { CourseCover } from "@/components/course-cover";
import { ExamChapterCard } from "@/components/exam-chapter-card";
import { BackToTop, SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useModelCatalog } from "@/hooks/use-model-catalog";
import { PASSING_SCORE } from "@/lib/exam-data";
import {
  getModelCategory,
  MODEL_COURSE_ID,
  modelCourseFor,
  modelPaperTitle,
  type ModelCatalogCategory,
} from "@/lib/model-exams";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/exams/model/$category")({
  head: ({ params }) => {
    const category = getModelCategory(params.category);
    return buildSeoHead({
      title: category
        ? `${category.name} Model Exams — Practice Papers`
        : "Model Exams — Study2Earn",
      description: category
        ? `Timed ${category.name} model papers with explanations. Practice only, not official Ministry of Education papers.`
        : "Model exam papers",
      path: `/exams/model/${params.category}`,
    });
  },
  component: ModelCategoryRoute,
});

/** The category page, or the paper page nested under it (/exams/model/$category/$paperId). */
function ModelCategoryRoute() {
  const hasChild = useChildMatches().length > 0;
  return hasChild ? <Outlet /> : <ModelCategoryPage />;
}

type PaperFilter = "all" | "remaining" | "completed";

/** A paper counts as done once the student has passed it. */
const passed = (paper: { you: { passed: boolean } | null }) => paper.you?.passed === true;

function ModelCategoryPage() {
  const { category: categoryId } = Route.useParams();
  const meta = getModelCategory(categoryId);
  const catalog = useModelCatalog();
  const { user } = useAuth();
  const [filter, setFilter] = useState<PaperFilter>("all");
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");

  const category: ModelCatalogCategory | undefined = catalog.data?.categories.find(
    (c) => c.id === categoryId,
  );
  const papers = useMemo(() => category?.papers ?? [], [category]);
  const years = useMemo(
    () =>
      [...new Set(papers.map((p) => p.year).filter((y): y is number => y !== null))].sort(
        (a, b) => b - a,
      ),
    [papers],
  );
  const completed = papers.filter(passed).length;
  const total = papers.length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  const allCompleted = total > 0 && completed === total;
  const nextPaper = papers.find((p) => !passed(p)) ?? papers[0];

  const filteredPapers = useMemo(
    () =>
      papers.filter((paper) => {
        if (selectedYear !== "all" && paper.year !== selectedYear) return false;
        if (filter === "remaining") return !passed(paper);
        if (filter === "completed") return passed(paper);
        return true;
      }),
    [papers, filter, selectedYear],
  );

  if (!meta) throw notFound();

  const course =
    category && papers.length
      ? modelCourseFor(meta, papers, { questions: category.questions, minutes: category.minutes })
      : null;
  const maxMinutes = Math.max(0, ...papers.map((p) => p.minutes));
  const maxQuestions = Math.max(0, ...papers.map((p) => p.questionCount));
  const yearLabel =
    years.length > 1
      ? `${total} Papers · ${years[years.length - 1]}–${years[0]} E.C.`
      : years.length === 1
        ? `${total} Paper${total === 1 ? "" : "s"} · ${years[0]} E.C.`
        : `${total} Paper${total === 1 ? "" : "s"}`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[color:var(--s2e-night-1,#090e1a)] text-slate-900 dark:text-slate-100 transition-colors">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Exam Arena", path: "/exams" },
          { name: meta.name, path: `/exams/model/${meta.id}` },
        ])}
      />
      <SiteHeader />

      <main className="flex-1">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Breadcrumbs
              items={[
                { label: "Mock Exams", to: "/exams" },
                { label: "Model Exams", to: "/exams" },
                { label: meta.name },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              asChild
            >
              <Link to="/exams">
                <ArrowLeft className="size-3.5" />
                All Exam Courses
              </Link>
            </Button>
          </div>

          {catalog.isError ? (
            <div
              role="alert"
              className="rounded-3xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-8 text-center"
            >
              <p className="font-bold text-slate-900 dark:text-white">
                Could not load these model papers.
              </p>
              <Button className="mt-4 gap-2 cursor-pointer" onClick={() => void catalog.refetch()}>
                <RotateCcw className="size-3.5" /> Try again
              </Button>
            </div>
          ) : catalog.isPending ? (
            <div aria-busy="true" aria-label="Loading model papers" className="space-y-6">
              <div className="h-52 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800" />
              <div className="grid gap-4 md:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-36 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
                  />
                ))}
              </div>
            </div>
          ) : !category || !course || !category.open ? (
            <div className="rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="font-bold text-slate-900 dark:text-white">
                {category && category.publishedSittings === 0
                  ? "No published sittings yet for this category."
                  : "This model exam is not open right now."}
              </p>
              {category && category.publishedSittings === 0 && (
                <p className="mt-2 text-sm text-slate-500">
                  Model papers are drawn only from published exams. Check back soon.
                </p>
              )}
              <Button asChild className="mt-4">
                <Link to="/exams">Back to exam arena</Link>
              </Button>
            </div>
          ) : (
            <>
              {/* ═════ HERO ═════ */}
              <header className="section-enter rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm overflow-hidden">
                <CourseCover
                  courseId={course.id}
                  name={`${meta.name} Model Exams`}
                  coverUrl={course.coverUrl}
                  code={meta.code}
                  className="h-44 sm:h-52"
                >
                  <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 p-5 z-10">
                    <span className="inline-flex items-center rounded-full bg-violet-600 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-xs">
                      Model Exam
                    </span>
                    <span className="rounded-full bg-brand-navy/90 border border-white/15 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                      {meta.level === "exit" ? `${meta.name} · Exit Exam` : meta.name}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/55 border border-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                      <ClipboardList className="size-3" />
                      {yearLabel}
                    </span>
                    {allCompleted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white shadow-xs">
                        <Award className="size-3" /> All papers passed
                      </span>
                    )}
                  </div>
                </CourseCover>

                <div className="p-6 sm:p-8">
                  <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-4 flex-1">
                      <div>
                        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
                          {meta.name} Model Exams
                        </h1>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                          Practice papers mixed from this category&apos;s question banks. They are
                          practice only: no XP, no certificate, and not official Ministry of
                          Education papers. Score{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {PASSING_SCORE}%+
                          </strong>{" "}
                          to pass a paper.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50/80 dark:bg-slate-800/80 border border-sky-200/70 dark:border-slate-700/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <Clock className="size-3.5 text-sky-600 dark:text-sky-400" />
                          Up to {maxMinutes} min / paper
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50/80 dark:bg-slate-800/80 border border-sky-200/70 dark:border-slate-700/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <HelpCircle className="size-3.5 text-blue-600 dark:text-blue-400" />
                          Up to {maxQuestions} Qs / paper
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50/80 dark:bg-slate-800/80 border border-sky-200/70 dark:border-slate-700/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <Target className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                          Pass {PASSING_SCORE}%+
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                          <Zap className="size-3.5 text-slate-500" />
                          No XP
                        </span>
                      </div>

                      {nextPaper && (
                        <div className="pt-1 flex flex-wrap items-center gap-3">
                          <Link
                            to="/exams/model/$category/$paperId"
                            params={{ category: meta.id, paperId: nextPaper.id }}
                            className={cn(
                              "inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 active:scale-95",
                              allCompleted
                                ? "bg-emerald-600 hover:bg-emerald-700"
                                : "bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 shadow-sky-500/20",
                            )}
                          >
                            <Play className="size-4 fill-current" />
                            <span>
                              {allCompleted
                                ? `Retake ${modelPaperTitle(nextPaper)}`
                                : `Start ${modelPaperTitle(nextPaper)}`}
                            </span>
                            <ArrowRight className="size-4" />
                          </Link>
                          {!user && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              Sign in to start a paper. Your results are saved to your account.
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-5 shadow-xs lg:min-w-[230px]">
                      <div className="relative size-16 shrink-0">
                        <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden="true">
                          <circle
                            cx="32"
                            cy="32"
                            r="26"
                            fill="none"
                            stroke="currentColor"
                            className="text-slate-200 dark:text-slate-800"
                            strokeWidth="6"
                          />
                          <circle
                            cx="32"
                            cy="32"
                            r="26"
                            fill="none"
                            stroke={
                              percent >= 80 ? "#10b981" : percent >= 40 ? "#f59e0b" : "#3b82f6"
                            }
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeDasharray={String(2 * Math.PI * 26)}
                            strokeDashoffset={String(2 * Math.PI * 26 * (1 - percent / 100))}
                            className="transition-all duration-500"
                          />
                        </svg>
                        <span className="absolute inset-0 flex items-center justify-center font-serif text-sm font-black text-slate-900 dark:text-white tabular-nums">
                          {percent}%
                        </span>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Paper Mastery
                        </p>
                        <p className="font-bold text-slate-900 dark:text-white text-base tabular-nums">
                          {completed} / {total} Papers
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                          Practice only · no XP
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </header>

              {/* ═════ PAPERS ═════ */}
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                      {years.length ? "Model Exam Papers by Year" : "Model Exam Papers"}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {years.length
                        ? "Practice papers from each Ethiopian Calendar year, newest first. Not official papers."
                        : "Practice papers for this category. Not official papers."}
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label="Show papers"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs self-start"
                  >
                    {(
                      [
                        { id: "all", label: "All", count: total },
                        { id: "remaining", label: "Remaining", count: total - completed },
                        { id: "completed", label: "Completed", count: completed },
                      ] as const
                    ).map((tab) => {
                      const active = filter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilter(tab.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                            active
                              ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-2xs"
                              : "text-slate-600 dark:text-slate-300 hover:text-sky-900 dark:hover:text-white",
                          )}
                        >
                          <span>{tab.label}</span>
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-px text-[10px] tabular-nums",
                              active
                                ? "bg-white/20 text-white"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400",
                            )}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {years.length > 1 && (
                  <div
                    role="group"
                    aria-label="Filter model papers by Ethiopian year"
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
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-sky-400",
                      )}
                    >
                      All Years
                    </button>
                    {years.map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        aria-pressed={selectedYear === yr}
                        onClick={() => setSelectedYear(yr)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition cursor-pointer",
                          selectedYear === yr
                            ? "border-amber-500 bg-amber-400 text-slate-950 shadow-2xs"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-400",
                        )}
                      >
                        {yr} E.C.
                      </button>
                    ))}
                  </div>
                )}

                {filteredPapers.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center">
                    <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                      {filter === "completed"
                        ? "No papers passed yet"
                        : "No papers match these filters"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Change the filters to see more papers.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setFilter("all");
                        setSelectedYear("all");
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-navy dark:bg-blue-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <RotateCcw className="size-3.5" /> Show all papers
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {filteredPapers.map((paper) => {
                      const chapter = course.chapters.find((ch) => ch.id === paper.id);
                      if (!chapter) return null;
                      return (
                        <ExamChapterCard
                          key={paper.id}
                          chapter={chapter}
                          index={papers.indexOf(paper)}
                          isNextUp={!allCompleted && paper.id === nextPaper?.id}
                          completed={passed(paper)}
                          progress={{ bestScore: paper.you?.best, attempts: paper.you?.attempts }}
                          courseId={MODEL_COURSE_ID}
                          durationMinutes={course.durationMinutes}
                          questionsPerExam={course.questionsPerExam}
                          model={{ categoryId: meta.id }}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
      <SiteFooter />
      <BackToTop />
    </div>
  );
}
