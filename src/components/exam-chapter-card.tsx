import { Link } from "@tanstack/react-router";
import { CheckCircle2, Play } from "lucide-react";

import type { ChapterAccess } from "@/hooks/use-exam-access";
import type { ExamChapter } from "@/lib/exam-data";
import { hasCuratedBank } from "@/lib/exam-banks/curated";
import { cn } from "@/lib/utils";

/**
 * One exam or paper, as a card. Used by a course's chapters (exit papers, freshman chapters) and by
 * a model category's papers. A model paper links to its own exam page and earns no XP. A draft is
 * practice only: it never promises XP, and when drafts are blocked it cannot be opened.
 */
export function ExamChapterCard({
  chapter,
  index,
  isNextUp,
  completed,
  progress,
  courseId,
  durationMinutes,
  questionsPerExam,
  model,
  access = "live",
  draftPractice = false,
  xp = 0,
}: {
  chapter: ExamChapter;
  index: number;
  isNextUp: boolean;
  completed: boolean;
  progress?: { bestScore?: number; attempts?: number; lastAttempt?: string };
  courseId: string;
  durationMinutes: number;
  questionsPerExam: number;
  /** Set for a model paper: the category it belongs to. */
  model?: { categoryId: string };
  /** The server's status for this chapter. */
  access?: ChapterAccess;
  /** Whether a draft may be practised right now. False means drafts are blocked. */
  draftPractice?: boolean;
  /** The most XP a first pass can pay right now, from the server. 0 = practice. */
  xp?: number;
}) {
  const isModel = Boolean(model);
  const draft = !isModel && access === "draft";
  const practiceOnly = draft && draftPractice;
  const blocked = draft && !draftPractice;
  const loading = !isModel && access === "loading";
  const unavailable = !isModel && access === "unavailable";
  const disabled = blocked || loading || unavailable;

  const scoreColor =
    progress?.bestScore !== undefined
      ? progress.bestScore >= 80
        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
        : progress.bestScore >= 60
          ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
          : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800"
      : "";
  const questions = chapter.questionCount ?? questionsPerExam;
  const minutes = chapter.minutes ?? durationMinutes;

  const xpLabel = isModel
    ? "No XP"
    : practiceOnly
      ? "Practice · No XP"
      : blocked
        ? "Not open yet · No XP"
        : loading
          ? "Checking…"
          : unavailable
            ? "Temporarily unavailable"
            : xp > 0
              ? `+${xp} XP`
              : "Practice · No XP";

  const footerLabel = isModel
    ? "Not an official MoE paper"
    : blocked
      ? "Coming soon"
      : practiceOnly
        ? "Practice only · no XP"
        : loading
          ? "Checking availability"
          : unavailable
            ? "Temporarily unavailable"
            : completed
              ? "Beat your personal best"
              : "Timed MCQ simulation";

  const ctaLabel = blocked
    ? "Coming soon"
    : practiceOnly
      ? "Practice"
      : loading
        ? "Checking…"
        : unavailable
          ? "Unavailable"
          : completed
            ? "Retake Exam"
            : "Take Exam";

  const body = (
    <>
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
            <CheckCircle2 className="size-5" aria-hidden="true" />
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
              {isModel
                ? "Practice paper"
                : chapter.yearEc
                  ? `${chapter.yearEc} E.C.`
                  : `Exam ${index + 1}`}
            </span>
            {!isModel && chapter.sitting && (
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
            {draft && (
              <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {blocked ? "Coming soon" : "Practice only"}
              </span>
            )}
            {isNextUp && !completed && !disabled && (
              <span className="rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                {isModel ? "Next up" : chapter.yearEc ? "Latest" : "Recommended Next"}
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
              {questions} Qs · {minutes}m
            </span>
            {!isModel && hasCuratedBank(courseId) && (
              <span className="font-semibold text-sky-700 dark:text-sky-300">50 hand-written</span>
            )}
            <span
              className={cn(
                "font-semibold",
                isModel || blocked || practiceOnly || loading || unavailable
                  ? "text-slate-500 dark:text-slate-400"
                  : "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {xpLabel}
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
        <span className="text-[11px] font-medium text-slate-400">{footerLabel}</span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-2xs transition",
            disabled
              ? "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              : practiceOnly
                ? "bg-slate-700 group-hover:bg-slate-800 text-white"
                : completed
                  ? "bg-emerald-600 group-hover:bg-emerald-700 text-white"
                  : "bg-gradient-to-r from-sky-500 to-blue-600 group-hover:from-sky-600 group-hover:to-blue-700 text-white",
          )}
        >
          {!disabled && <Play className="size-3.5 fill-current" aria-hidden="true" />}
          {ctaLabel}
        </span>
      </div>
    </>
  );

  const className = cn(
    "group flex flex-col justify-between gap-4 rounded-2xl border bg-white dark:bg-slate-900/90 p-5 shadow-xs transition-all duration-200",
    disabled
      ? "border-slate-200 dark:border-slate-800 opacity-80 cursor-not-allowed"
      : "hover:-translate-y-0.5 hover:shadow-lg",
    completed
      ? "border-emerald-300/80 dark:border-emerald-700/70"
      : isNextUp && !disabled
        ? "border-amber-400/80 dark:border-amber-500/80 ring-1 ring-amber-400/20"
        : disabled
          ? ""
          : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700",
  );

  if (disabled) {
    // Not a link: a blocked, loading or unavailable chapter cannot be opened from the list.
    return (
      <div className={className} aria-disabled="true">
        {body}
      </div>
    );
  }

  return model ? (
    <Link
      to="/exams/model/$category/$paperId"
      params={{ category: model.categoryId, paperId: chapter.id }}
      className={className}
    >
      {body}
    </Link>
  ) : (
    <Link
      to="/exams/$courseId/$chapterId"
      params={{ courseId, chapterId: chapter.id }}
      className={className}
    >
      {body}
    </Link>
  );
}
