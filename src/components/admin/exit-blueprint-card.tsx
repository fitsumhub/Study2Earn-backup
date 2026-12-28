import {
  ArrowRight,
  Award,
  BookOpenCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Info,
  Target,
  Zap,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { RULES } from "@/lib/business-rules";
import { getCourseById } from "@/lib/exam-data";
import {
  EXIT_PROGRAM_BLUEPRINTS,
  MOE_EXIT_EXAM_STANDARD,
  getExitBlueprint,
} from "@/lib/exit-exam-blueprints";
import { getMaxChapterXp } from "@/lib/exam-quality";
import { cn } from "@/lib/utils";

/**
 * Ethiopian MoE National Exit Exam blueprint reference for admins.
 * Can render collapsible (inline banner) or always-open (inside its dedicated sub-tab).
 */
export function ExitBlueprintGuide({
  activeCourseId,
  alwaysOpen = false,
  onViewSittings,
}: {
  activeCourseId?: string;
  alwaysOpen?: boolean;
  onViewSittings?: (courseId: string) => void;
}) {
  const [open, setOpen] = useState(alwaysOpen);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("all");
  const isOpen = alwaysOpen || open;
  const programs = Object.values(EXIT_PROGRAM_BLUEPRINTS);
  const focused = activeCourseId ? getExitBlueprint(activeCourseId) : undefined;
  const serverMaxXp = getMaxChapterXp();

  const visiblePrograms = focused
    ? [focused]
    : selectedCourseId === "all"
      ? programs
      : programs.filter((p) => p.courseId === selectedCourseId);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card admin-3d-card">
      {!alwaysOpen ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={isOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-muted/40 cursor-pointer"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {isOpen ? (
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <BookOpenCheck className="size-3.5 shrink-0 text-foreground/75" />
            <span className="font-semibold text-foreground">MoE Blueprint Reference</span>
            <span className="text-muted-foreground">
              {MOE_EXIT_EXAM_STANDARD.standardQuestions} MCQ ·{" "}
              {MOE_EXIT_EXAM_STANDARD.standardDurationRange} ·{" "}
              {MOE_EXIT_EXAM_STANDARD.officialPassPercent}% official pass
            </span>
          </div>
          <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-sky-600 dark:text-sky-400">
            {isOpen ? "Hide" : "View blueprints"}
          </span>
        </button>
      ) : (
        <div className="space-y-4 border-b border-border p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                <BookOpenCheck className="size-4" />
              </span>
              <div>
                <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                  MoE Exit Exam Blueprint Reference
                </h3>
                <p className="text-xs text-muted-foreground">
                  Official competency structure aligned with Ethiopia&apos;s National Exit Exam.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {MOE_EXIT_EXAM_STANDARD.bloomLevels.map((lvl) => (
                <span
                  key={lvl}
                  className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                >
                  {lvl}
                </span>
              ))}
            </div>
          </div>

          {/* 4 Benchmark Tiles */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-background p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Target className="size-3.5 text-sky-600 dark:text-sky-400" />
                Official format
              </span>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {MOE_EXIT_EXAM_STANDARD.standardQuestions} MCQ
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Clock className="size-3.5 text-indigo-600 dark:text-indigo-400" />
                Official duration
              </span>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {MOE_EXIT_EXAM_STANDARD.standardDurationRange}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Award className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                MoE pass mark
              </span>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {MOE_EXIT_EXAM_STANDARD.officialPassPercent}%
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                <Zap className="size-3.5" />
                Study2Earn reward
              </span>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {RULES.examPassPercent}%+ · max {serverMaxXp} XP
              </p>
            </div>
          </div>

          {!focused && (
            <div
              role="group"
              aria-label="Filter blueprints by program"
              className="flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                aria-pressed={selectedCourseId === "all"}
                onClick={() => setSelectedCourseId("all")}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer",
                  selectedCourseId === "all"
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                All ({programs.length})
              </button>
              {programs.map((bp) => {
                const course = getCourseById(bp.courseId);
                const active = selectedCourseId === bp.courseId;
                return (
                  <button
                    key={bp.courseId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCourseId(active ? "all" : bp.courseId)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                      active
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {course?.coverUrl && (
                      <img src={course.coverUrl} alt="" className="size-4 rounded object-cover" />
                    )}
                    <span>{course?.short.replace(/\s*Exit$/i, "") ?? bp.program}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {isOpen && (
        <div className={cn("space-y-4 p-4 sm:p-5", !alwaysOpen && "border-t border-border")}>
          <div className="flex items-start gap-2 rounded-xl border border-border/80 bg-muted/35 px-3.5 py-2.5 text-[11.5px] text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>{MOE_EXIT_EXAM_STANDARD.disclaimer}</span>
          </div>

          <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {visiblePrograms.map((bp) => {
              const course = getCourseById(bp.courseId);
              const single = Boolean(focused) || visiblePrograms.length === 1;
              return (
                <div
                  key={bp.courseId}
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-xl border border-border bg-background p-4 transition-colors hover:border-sky-500/35",
                    single && "md:col-span-2 xl:col-span-3",
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {course?.coverUrl && (
                          <img
                            src={course.coverUrl}
                            alt=""
                            loading="lazy"
                            className="size-10 shrink-0 rounded-lg border border-border object-cover shadow-2xs"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug text-foreground">
                            {bp.program}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{bp.stream}</p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-border bg-muted/60 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-muted-foreground">
                        {bp.officialQuestionCount} Q · {bp.officialPassPct}%
                      </span>
                    </div>

                    <ul className="space-y-2.5 border-t border-border/70 pt-3">
                      {bp.themes.map((t) => {
                        const hasWeight = typeof t.approxWeightPct === "number";
                        return (
                          <li key={t.name} className="space-y-1 text-[11.5px]">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-semibold text-foreground">{t.name}</span>
                              <span
                                className={cn(
                                  "shrink-0 font-mono text-[10.5px] tabular-nums",
                                  hasWeight
                                    ? "font-semibold text-sky-700 dark:text-sky-400"
                                    : "text-muted-foreground",
                                )}
                              >
                                {hasWeight ? `~${t.approxWeightPct}%` : "Weight N/A"}
                              </span>
                            </div>
                            {hasWeight && (
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-600"
                                  style={{ width: `${Math.min(100, t.approxWeightPct!)}%` }}
                                />
                              </div>
                            )}
                            <p className="text-[11px] leading-snug text-muted-foreground">
                              {t.courses.join(" · ")}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {onViewSittings && (
                    <div className="flex items-center justify-end border-t border-border/70 pt-2.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 rounded-lg border-sky-500/30 bg-sky-500/[0.06] text-[11px] font-semibold text-sky-700 hover:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                        onClick={() => onViewSittings(bp.courseId)}
                      >
                        View sittings
                        <ArrowRight className="size-3" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
