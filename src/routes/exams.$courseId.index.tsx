import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  HelpCircle,
  Play,
  RotateCcw,
  Target,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { CourseCover } from "@/components/course-cover";
import { BackToTop, SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useLiveRates } from "@/hooks/use-live-rates";
import { PASSING_SCORE, getCourseById, type ExamChapter } from "@/lib/exam-data";
import { examPassXp } from "@/lib/business-rules";
import { hasCuratedBank } from "@/lib/exam-banks/curated";
import { buildBreadcrumbSchema, buildCourseSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/exams/$courseId/")({
  head: ({ params }) => {
    const course = getCourseById(params.courseId);
    return buildSeoHead({
      title: course
        ? `${course.name} (${course.short}) — MoE Exit Exam Practice`
        : "Mock Exams — Study2Earn",
      description: course
        ? `Exit exam practice for ${course.name} (${course.short}): ${course.chapters.length} timed chapter mock exams with instant scoring and explanations.`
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

function CourseChaptersPage() {
  const { courseId } = Route.useParams();
  const course = getCourseById(courseId);
  const { getChapterProgress, getCourseStats, isChapterCompleted } = useExamProgress();
  const rates = useLiveRates();
  const [filter, setFilter] = useState<ChapterFilter>("all");
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");

  if (!course) throw notFound();

  const isExit = course.level === "exit";
  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    for (const ch of course.chapters) {
      if (ch.yearEc) yrs.add(ch.yearEc);
    }
    return [...yrs].sort((a, b) => b - a);
  }, [course.chapters]);

  const stats = getCourseStats(course.id, course.chapters.length);
  const nextUnfinishedIndex = course.chapters.findIndex(
    (ch) => !isChapterCompleted(course.id, ch.id),
  );
  const targetIndex = nextUnfinishedIndex >= 0 ? nextUnfinishedIndex : 0;
  const targetChapter = course.chapters[targetIndex];
  const allCompleted = stats.total > 0 && stats.completed === stats.total;

  const totalCourseXp = course.chapters.length * examPassXp(100);
  const earnedCourseXp = stats.completed * examPassXp(100);
  const maxEtb = rates.toEtb(totalCourseXp);

  const filteredChapters = useMemo(() => {
    return course.chapters
      .map((chapter, index) => ({
        chapter,
        index,
        progress: getChapterProgress(course.id, chapter.id),
      }))
      .filter(({ chapter, progress }) => {
        if (selectedYear !== "all" && chapter.yearEc !== selectedYear) return false;
        const done = progress?.completed ?? false;
        if (filter === "remaining") return !done;
        if (filter === "completed") return done;
        return true;
      });
  }, [course.chapters, course.id, filter, selectedYear, getChapterProgress]);

  const remainingCount = stats.total - stats.completed;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[color:var(--s2e-night-1,#090e1a)] text-slate-900 dark:text-slate-100 transition-colors">
      <JsonLd
        data={[
          buildCourseSchema(course),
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
                  {isExit
                    ? `${course.chapters.length} Yearly Papers${availableYears.length > 1 ? ` · ${availableYears[availableYears.length - 1]}–${availableYears[0]} E.C.` : ""}`
                    : `${course.chapters.length} Chapter Exams`}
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
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                      {isExit ? (
                        <>
                          Select any exam year below and click{" "}
                          <strong className="text-slate-900 dark:text-white">Take Paper</strong> for
                          a full multi-subject mock sitting. Score{" "}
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
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      <Coins className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      Up to {maxEtb} ETB
                    </span>
                  </div>

                  {/* Direct Quick-Start CTA */}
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
                              : `Take Next Exam (${targetIndex + 1}/${course.chapters.length}): ${targetChapter.title}`}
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
                      <Zap className="size-3" />
                      Up to +{earnedCourseXp} XP earned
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
                  {isExit
                    ? "Comprehensive multi-subject practice exams organized by Ethiopian Calendar year (50 curated Qs per paper)."
                    : remainingCount === 0
                      ? "All chapter exams completed! Retake any chapter to beat your high score."
                      : `${remainingCount} exam${remainingCount !== 1 ? "s" : ""} remaining to master ${course.short}`}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs self-start">
                {[
                  { id: "all", label: "All", count: course.chapters.length },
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

            {filteredChapters.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center">
                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {filter === "completed"
                    ? "No chapter exams completed yet"
                    : "All chapter exams completed!"}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Switch filters to view {filter === "completed" ? "remaining" : "all"} chapter
                  exams.
                </p>
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-navy dark:bg-blue-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <RotateCcw className="size-3.5" /> Show All Chapters
                </button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredChapters.map(({ chapter, index, progress }) => (
                  <ChapterCard
                    key={chapter.id}
                    chapter={chapter}
                    index={index}
                    isNextUp={!allCompleted && index === targetIndex}
                    completed={progress?.completed ?? false}
                    progress={progress}
                    courseId={course.id}
                    durationMinutes={course.durationMinutes}
                    questionsPerExam={course.questionsPerExam}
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

function ChapterCard({
  chapter,
  index,
  isNextUp,
  completed,
  progress,
  courseId,
  durationMinutes,
  questionsPerExam,
}: {
  chapter: ExamChapter;
  index: number;
  isNextUp: boolean;
  completed: boolean;
  progress?: { bestScore?: number; attempts?: number; lastAttempt?: string };
  courseId: string;
  durationMinutes: number;
  questionsPerExam: number;
}) {
  const scoreColor =
    progress?.bestScore !== undefined
      ? progress.bestScore >= 80
        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
        : progress.bestScore >= 60
          ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
          : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800"
      : "";

  return (
    <Link
      to="/exams/$courseId/$chapterId"
      params={{ courseId, chapterId: chapter.id }}
      className={cn(
        "group flex flex-col justify-between gap-4 rounded-2xl border bg-white dark:bg-slate-900/90 p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg",
        completed
          ? "border-emerald-300/80 dark:border-emerald-700/70"
          : isNextUp
            ? "border-amber-400/80 dark:border-amber-500/80 ring-1 ring-amber-400/20"
            : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700",
      )}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={cn(
            "flex shrink-0 flex-col items-center justify-center rounded-xl border font-bold leading-none transition-transform group-hover:scale-105",
            chapter.yearEc ? "h-11 w-14" : "size-10",
            completed
              ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400"
              : isNextUp
                ? "border-amber-400 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
          )}
        >
          {completed ? (
            <CheckCircle2 className="size-5" />
          ) : chapter.yearEc ? (
            <>
              <span className="font-mono text-xs font-black">{chapter.yearEc}</span>
              <span className="mt-0.5 text-[9px] font-bold opacity-75">E.C.</span>
            </>
          ) : (
            <span className="text-xs font-mono">{index + 1}</span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {chapter.yearEc ? `${chapter.yearEc} E.C.` : `Exam ${index + 1}`}
            </span>
            {chapter.sitting && (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                  chapter.sitting === "Mock"
                    ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800"
                    : chapter.sitting === "Re-exam"
                      ? "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800"
                      : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
                )}
              >
                {chapter.sitting === "Mock"
                  ? "Model Practice"
                  : chapter.sitting === "Re-exam"
                    ? "Re-exam Practice"
                    : "Practice Set"}
              </span>
            )}
            {isNextUp && !completed && (
              <span className="rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                {chapter.yearEc ? "Latest" : "Recommended Next"}
              </span>
            )}
            {completed && (
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                Passed
              </span>
            )}
            {progress?.bestScore !== undefined && (
              <span
                className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full border", scoreColor)}
              >
                Best: {progress.bestScore}%
              </span>
            )}
          </div>

          <h3 className="font-serif font-bold text-slate-900 dark:text-white text-base mt-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
            {chapter.title}
          </h3>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            <span>
              {questionsPerExam} Qs · {durationMinutes}m
            </span>
            {hasCuratedBank(courseId) && (
              <span className="font-semibold text-sky-700 dark:text-sky-300">50 Qs bank</span>
            )}
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              +{examPassXp(100)} XP
            </span>
            <span>
              {progress?.attempts
                ? `${progress.attempts} attempt${progress.attempts !== 1 ? "s" : ""}`
                : "Not attempted"}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-[11px] font-medium text-slate-400">
          {completed ? "Beat your personal best" : "Timed MCQ simulation"}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-2xs transition",
            completed
              ? "bg-emerald-600 group-hover:bg-emerald-700 text-white"
              : "bg-gradient-to-r from-sky-500 to-blue-600 group-hover:from-sky-600 group-hover:to-blue-700 text-white",
          )}
        >
          <Play className="size-3.5 fill-current" />
          {completed ? "Retake Exam" : "Take Exam"}
        </span>
      </div>
    </Link>
  );
}
