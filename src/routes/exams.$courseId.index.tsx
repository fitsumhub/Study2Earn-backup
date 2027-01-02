import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  ClipboardList,
  Clock,
  Coins,
  HelpCircle,
  Loader2,
  Play,
  RotateCcw,
  Target,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { ExamChapterCard } from "@/components/exam-chapter-card";
import { CourseCover } from "@/components/course-cover";
import { BackToTop, SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useExamsCatalog } from "@/hooks/use-exams-catalog";
import { useLiveRates } from "@/hooks/use-live-rates";
import { MAX_EXAM_XP } from "@/lib/exam-access";
import { PASSING_SCORE, getCourseById } from "@/lib/exam-data";
import { buildBreadcrumbSchema, buildCourseSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/exams/$courseId/")({
  head: ({ params }) => {
    const course = getCourseById(params.courseId);
    const label = course
      ? course.short && course.short !== course.name
        ? `${course.name} (${course.short})`
        : course.courseCode
          ? `${course.name} (${course.courseCode})`
          : course.name
      : "";
    return buildSeoHead({
      title: course ? `${label} — MoE Exit Exam Practice` : "Mock Exams — Study2Earn",
      description: course
        ? `Exit exam practice for ${course.name} (${course.short}): timed chapter mock exams with instant scoring and explanations.`
        : "Course mock exams",
      path: `/exams/${params.courseId}`,
      keywords: course
        ? `${course.name}, ${course.short}, Ethiopian exit exam ${course.short}, freshman ${course.short} questions`
        : undefined,
    });
  },
  component: CourseChaptersPage,
});

type ChapterFilter = "all" | "remaining" | "completed";

// A stable empty list. A fresh [] on each render would make the memos below recompute every time.
const NO_CHAPTERS: never[] = [];

function CourseChaptersPage() {
  const { courseId } = Route.useParams();
  const staticCourse = getCourseById(courseId);
  const catalog = useExamsCatalog();
  const { getChapterProgress, isChapterCompleted } = useExamProgress();
  const rates = useLiveRates();
  const [filter, setFilter] = useState<ChapterFilter>("all");
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");

  const catalogCourse = catalog.courses.find((c) => c.id === courseId);
  const course = catalogCourse ?? staticCourse;
  // Live chapters are the only ones counted, paid and given a Take Exam button. Drafts are listed
  // only as practice (or as not open yet), and never with XP.
  const liveChapters = catalogCourse?.chapters ?? NO_CHAPTERS;
  const shownChapters = catalogCourse?.shownChapters ?? NO_CHAPTERS;
  const resolvedCourseId = course?.id ?? courseId;

  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    for (const ch of shownChapters) {
      if (ch.yearEc) yrs.add(ch.yearEc);
    }
    return [...yrs].sort((a, b) => b - a);
  }, [shownChapters]);

  const filteredChapters = useMemo(() => {
    return shownChapters
      .map((chapter, index) => ({
        chapter,
        index,
        progress: getChapterProgress(resolvedCourseId, chapter.id),
      }))
      .filter(({ chapter, progress }) => {
        if (selectedYear !== "all" && chapter.yearEc !== selectedYear) return false;
        // Only a live chapter can be completed: a practice draft never counts as done.
        const done = chapter.access === "live" && (progress?.completed ?? false);
        if (filter === "remaining") return !done;
        if (filter === "completed") return done;
        return true;
      });
  }, [shownChapters, resolvedCourseId, filter, selectedYear, getChapterProgress]);

  if (!course) {
    if (catalog.catalogState === "loading") {
      return (
        <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[color:var(--s2e-night-1,#090e1a)] text-slate-900 dark:text-slate-100">
          <SiteHeader />
          <main className="flex flex-1 items-center justify-center p-12">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </main>
          <SiteFooter />
        </div>
      );
    }
    throw notFound();
  }

  const { catalogState, draftPractice } = catalog;
  const isExit = course.level === "exit";

  const totalLive = liveChapters.length;
  const completedLive = liveChapters.filter((ch) => isChapterCompleted(course.id, ch.id)).length;
  const stats = {
    completed: completedLive,
    total: totalLive,
    percent: totalLive ? Math.round((completedLive / totalLive) * 100) : 0,
  };
  const allCompleted = stats.total > 0 && stats.completed === stats.total;
  const targetChapter =
    liveChapters.find((ch) => !isChapterCompleted(course.id, ch.id)) ?? liveChapters[0];
  const targetPosition = Math.max(
    0,
    liveChapters.findIndex((ch) => ch.id === targetChapter?.id),
  );

  const totalCourseXp = totalLive * MAX_EXAM_XP;
  const earnedCourseXp = completedLive * MAX_EXAM_XP;
  const maxEtb = rates.toEtb(totalCourseXp);
  const remainingCount = stats.total - stats.completed;

  const isLoading = catalogState === "loading";
  const isUnavailable = catalogState === "unavailable";

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[color:var(--s2e-night-1,#090e1a)] text-slate-900 dark:text-slate-100 transition-colors">
      <JsonLd
        data={[
          buildCourseSchema({ ...course, chapters: liveChapters }),
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Mock Exams", path: "/exams" },
            { name: course.name, path: `/exams/${course.id}` },
          ]),
        ]}
      />
      <SiteHeader />

      <main className="flex-1">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
          {/* Navigation Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Breadcrumbs items={[{ label: "Mock Exams", to: "/exams" }, { label: course.short }]} />
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-brand-navy dark:hover:text-white"
              asChild
            >
              <Link to="/exams">
                <ArrowLeft className="size-3.5" />
                All Exam Courses
              </Link>
            </Button>
          </div>

          {/* ═══════════════════════════════════════════════════
              COURSE EXAM HERO HUB
              ═══════════════════════════════════════════════════ */}
          <header className="section-enter rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm overflow-hidden">
            <CourseCover
              courseId={course.id}
              name={course.name}
              coverUrl={course.coverUrl}
              code={course.courseCode}
              className="h-44 sm:h-52"
            >
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 p-5 z-10">
                <span className="rounded-full bg-brand-navy/90 border border-white/15 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                  {isExit && course.department
                    ? `${course.department} · Exit Exam`
                    : course.category}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/55 border border-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                  <ClipboardList className="size-3" />
                  {totalLive === 0
                    ? isLoading
                      ? "Loading…"
                      : isUnavailable
                        ? "Temporarily unavailable"
                        : "Coming soon"
                    : isExit
                      ? `${totalLive} Yearly Papers${availableYears.length > 1 ? ` · ${availableYears[availableYears.length - 1]}–${availableYears[0]} E.C.` : ""}`
                      : `${totalLive} Chapter Exams`}
                </span>
                {allCompleted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white shadow-xs">
                    <Award className="size-3" /> Course Mastered
                  </span>
                )}
              </div>
            </CourseCover>

            <div className="p-6 sm:p-8">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                {/* Course Title & Details */}
                <div className="space-y-4 flex-1">
                  <div>
                    <h1 className="font-serif text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {course.name}
                    </h1>
                    {totalLive === 0 ? (
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                        {isLoading
                          ? "Loading this course's exams…"
                          : isUnavailable
                            ? "Exams are temporarily unavailable. Please try again in a few minutes."
                            : draftPractice && shownChapters.length > 0
                              ? "These exams are not live yet. You can practise them now, but they pay no XP."
                              : "These exams are not live yet. They will open here once they are published."}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                        {isExit ? (
                          <>
                            Select any exam year below and click{" "}
                            <strong className="text-slate-900 dark:text-white">Take Paper</strong>{" "}
                            for a full multi-subject mock sitting. Score{" "}
                          </>
                        ) : (
                          <>
                            Select any chapter below and click{" "}
                            <strong className="text-slate-900 dark:text-white">Take Exam</strong> to
                            start a timed multiple-choice exam. Score{" "}
                          </>
                        )}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {PASSING_SCORE}%+
                        </strong>{" "}
                        to pass each {isExit ? "paper" : "chapter"} and unlock up to{" "}
                        <strong className="text-amber-600 dark:text-amber-400">
                          +{totalCourseXp} XP
                        </strong>{" "}
                        (worth up to {maxEtb} ETB).
                      </p>
                    )}
                  </div>

                  {/* Key Metrics Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50/80 dark:bg-slate-800/80 border border-sky-200/70 dark:border-slate-700/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <Clock className="size-3.5 text-sky-600 dark:text-sky-400" />
                      {course.durationMinutes} min / exam
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50/80 dark:bg-slate-800/80 border border-sky-200/70 dark:border-slate-700/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <HelpCircle className="size-3.5 text-blue-600 dark:text-blue-400" />
                      {course.questionsPerExam} Qs / exam
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50/80 dark:bg-slate-800/80 border border-sky-200/70 dark:border-slate-700/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <Target className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      Pass {PASSING_SCORE}%+
                    </span>
                    {totalLive > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <Coins className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        Up to {maxEtb} ETB
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                        {isLoading
                          ? "Checking XP…"
                          : isUnavailable
                            ? "XP unavailable"
                            : "Coming soon"}
                      </span>
                    )}
                  </div>

                  {/* Direct Quick-Start CTA: the next live chapter */}
                  {targetChapter && (
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <Link
                        to="/exams/$courseId/$chapterId"
                        params={{ courseId: course.id, chapterId: targetChapter.id }}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 active:scale-95",
                          allCompleted
                            ? "bg-emerald-600 hover:bg-emerald-700"
                            : "bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 shadow-sky-500/20",
                        )}
                      >
                        <Play className="size-4 fill-current" />
                        <span>
                          {isExit
                            ? allCompleted
                              ? `Retake ${targetChapter.title}`
                              : `Start ${targetChapter.title}`
                            : allCompleted
                              ? `Retake Exam 1: ${targetChapter.title}`
                              : `Take Next Exam (${targetPosition + 1}/${totalLive}): ${targetChapter.title}`}
                        </span>
                        <ArrowRight className="size-4" />
                      </Link>
                    </div>
                  )}
                </div>

                {/* Mastery Radial Card */}
                <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-5 shadow-xs lg:min-w-[230px]">
                  <div className="relative size-16 shrink-0">
                    <svg viewBox="0 0 64 64" className="size-16 -rotate-90">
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
                          stats.percent >= 80
                            ? "#10b981"
                            : stats.percent >= 40
                              ? "#f59e0b"
                              : "#3b82f6"
                        }
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={String(2 * Math.PI * 26)}
                        strokeDashoffset={String(
                          2 * Math.PI * 26 * (1 - (stats.total > 0 ? stats.percent / 100 : 0)),
                        )}
                        className="transition-all duration-500"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center font-serif text-sm font-black text-slate-900 dark:text-white tabular-nums">
                      {stats.percent}%
                    </span>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Course Mastery
                    </p>
                    <p className="font-bold text-slate-900 dark:text-white text-base tabular-nums">
                      {stats.completed} / {stats.total} Exams
                    </p>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 flex items-center gap-1 tabular-nums">
                      <Zap className="size-3" />+{earnedCourseXp} XP earned
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </header>

          {/* ═══════════════════════════════════════════════════
              CHAPTER FILTER BAR & EXAMS GRID
              ═══════════════════════════════════════════════════ */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                  {isExit ? "Exit Exam Papers by Year" : "Chapter Mock Exams"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {totalLive === 0
                    ? "No exam in this course is live yet."
                    : isExit
                      ? "Comprehensive multi-subject practice exams organized by Ethiopian Calendar year (50 curated Qs per paper)."
                      : remainingCount === 0
                        ? "All chapter exams completed! Retake any chapter to beat your high score."
                        : `${remainingCount} exam${remainingCount !== 1 ? "s" : ""} remaining to master ${course.short}`}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs self-start">
                {[
                  { id: "all", label: "All", count: totalLive },
                  { id: "remaining", label: "Remaining", count: remainingCount },
                  { id: "completed", label: "Completed", count: stats.completed },
                ].map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id as ChapterFilter)}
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

            {isExit && availableYears.length > 1 && (
              <div
                role="group"
                aria-label="Filter exit exam papers by Ethiopian year"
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
                {availableYears.map((yr) => (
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

            {isLoading ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center">
                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  Loading exams…
                </p>
              </div>
            ) : isUnavailable ? (
              <div
                role="alert"
                className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 py-12 text-center"
              >
                <p className="font-bold text-amber-900 dark:text-amber-200 text-sm">
                  Exams are temporarily unavailable
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">
                  Nothing can be started or paid until the list loads again. Try refreshing in a few
                  minutes.
                </p>
              </div>
            ) : filteredChapters.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center">
                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {filter === "completed"
                    ? "No chapter exams completed yet"
                    : totalLive === 0
                      ? "Coming soon"
                      : "All chapter exams completed!"}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {totalLive === 0 ? (
                    "No exam in this course has been published yet."
                  ) : (
                    <>
                      Switch filters to view {filter === "completed" ? "remaining" : "all"} chapter
                      exams.
                    </>
                  )}
                </p>
                {totalLive > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter("all")}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-navy dark:bg-blue-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" /> Show All Chapters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredChapters.map(({ chapter, index, progress }) => (
                  <ExamChapterCard
                    key={chapter.id}
                    chapter={chapter}
                    index={index}
                    isNextUp={!allCompleted && chapter.id === targetChapter?.id}
                    completed={chapter.access === "live" && (progress?.completed ?? false)}
                    progress={progress}
                    courseId={course.id}
                    durationMinutes={course.durationMinutes}
                    questionsPerExam={course.questionsPerExam}
                    access={chapter.access}
                    draftPractice={draftPractice}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      <SiteFooter />
      <BackToTop />
    </div>
  );
}
