import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GraduationCap,
  HelpCircle,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import React, { useEffect, useMemo } from "react";
import { buildShuffledOptionOrder, shuffle } from "@/lib/aplus/validate";
import type { StudySetQuizQuestion } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import type { QuizSessionProgress } from "./workspace-types";

export interface ExamQuizProps {
  questions: StudySetQuizQuestion[];
  topicTitle: string;
  progress: QuizSessionProgress;
  isGenerating: boolean;
  onProgressChange: (next: QuizSessionProgress) => void;
  onGenerateMoreQuestions: (count: 5 | 8 | 10) => void;
  onCompleteQuiz: (scorePct: number, weakTopics: string[]) => void;
  onReviewWeakInTutor: (weakTopics: string[]) => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E"] as const;

export function ExamQuiz({
  questions,
  topicTitle,
  progress,
  isGenerating,
  onProgressChange,
  onGenerateMoreQuestions,
  onCompleteQuiz,
  onReviewWeakInTutor,
}: ExamQuizProps) {
  // Build stable per-attempt question order and safe option shuffles (skipping True/False & All of the above).
  const activeQuestions = useMemo(() => {
    const base =
      progress.retryMissedOnly && progress.missedQuestionIds.length > 0
        ? questions.filter((q) => progress.missedQuestionIds.includes(q.id))
        : questions;
    const byId = new Map(base.map((q) => [q.id, q]));
    const orderedIds =
      progress.questionOrder && progress.questionOrder.length > 0
        ? progress.questionOrder.filter((id) => byId.has(id))
        : base.map((q) => q.id);
    const missingIds = base.map((q) => q.id).filter((id) => !orderedIds.includes(id));
    const finalList = [...orderedIds, ...missingIds]
      .slice(0, progress.questionLimit)
      .map((id) => byId.get(id)!);
    return finalList.map((q) => {
      const savedOrder = progress.optionOrders?.[q.id];
      if (!savedOrder || savedOrder.length !== q.options.length) return q;
      return {
        ...q,
        options: savedOrder.map((oi) => q.options[oi]),
        correctIndex: savedOrder.indexOf(q.correctIndex),
      };
    });
  }, [
    questions,
    progress.retryMissedOnly,
    progress.missedQuestionIds,
    progress.questionLimit,
    progress.questionOrder,
    progress.optionOrders,
  ]);

  // Freeze shuffled question & option order once per attempt so it stays stable across switches/reloads.
  useEffect(() => {
    if (progress.isFinished || questions.length === 0) return;
    const base =
      progress.retryMissedOnly && progress.missedQuestionIds.length > 0
        ? questions.filter((q) => progress.missedQuestionIds.includes(q.id))
        : questions;
    const needsOrder =
      !progress.questionOrder ||
      progress.questionOrder.length === 0 ||
      base.slice(0, progress.questionLimit).some((q) => !progress.optionOrders?.[q.id]);
    if (!needsOrder) return;
    const ordered =
      progress.questionOrder && progress.questionOrder.length > 0
        ? progress.questionOrder
        : shuffle(base.map((q) => q.id));
    const nextOptionOrders: Record<string, number[]> = { ...(progress.optionOrders ?? {}) };
    for (const q of base) {
      if (!nextOptionOrders[q.id]) {
        nextOptionOrders[q.id] = buildShuffledOptionOrder(q.options, q.correctIndex).order;
      }
    }
    onProgressChange({
      ...progress,
      questionOrder: ordered,
      optionOrders: nextOptionOrders,
      startedAt: progress.startedAt || Date.now(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions.length, progress.retryMissedOnly, progress.isFinished]);

  const total = activeQuestions.length;
  const safeIndex = total > 0 ? Math.min(progress.currentIndex, total - 1) : 0;
  const currentQ = activeQuestions[safeIndex] ?? null;

  const answeredCount = useMemo(
    () => activeQuestions.filter((q) => progress.selectedAnswers[q.id] !== undefined).length,
    [activeQuestions, progress.selectedAnswers],
  );

  const correctCount = useMemo(
    () => activeQuestions.filter((q) => progress.selectedAnswers[q.id] === q.correctIndex).length,
    [activeQuestions, progress.selectedAnswers],
  );

  const missedWeakTopics = useMemo(() => {
    const topics = new Set<string>();
    activeQuestions.forEach((q) => {
      if (
        progress.selectedAnswers[q.id] !== undefined &&
        progress.selectedAnswers[q.id] !== q.correctIndex &&
        q.topic
      ) {
        topics.add(q.topic);
      }
    });
    return Array.from(topics);
  }, [activeQuestions, progress.selectedAnswers]);

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (progress.selectedAnswers[questionId] !== undefined) return;
    onProgressChange({
      ...progress,
      startedAt: progress.startedAt || Date.now(),
      selectedAnswers: {
        ...progress.selectedAnswers,
        [questionId]: optionIdx,
      },
      expandedExplainWhy: {
        ...progress.expandedExplainWhy,
        [questionId]: true,
      },
    });
  };

  // Keyboard shortcuts (1-4 or A-D to select, ArrowLeft/ArrowRight to navigate)
  useEffect(() => {
    if (progress.isFinished || !currentQ) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      const letterIdx = OPTION_LETTERS.indexOf(key as (typeof OPTION_LETTERS)[number]);
      const numIdx = ["1", "2", "3", "4", "5"].indexOf(key);
      const optionIdx = letterIdx !== -1 ? letterIdx : numIdx;

      if (
        optionIdx !== -1 &&
        optionIdx < currentQ.options.length &&
        progress.selectedAnswers[currentQ.id] === undefined
      ) {
        e.preventDefault();
        onProgressChange({
          ...progress,
          startedAt: progress.startedAt || Date.now(),
          selectedAnswers: {
            ...progress.selectedAnswers,
            [currentQ.id]: optionIdx,
          },
          expandedExplainWhy: {
            ...progress.expandedExplainWhy,
            [currentQ.id]: true,
          },
        });
      } else if (e.key === "ArrowRight" && safeIndex < total - 1) {
        e.preventDefault();
        onProgressChange({
          ...progress,
          currentIndex: Math.min(total - 1, safeIndex + 1),
        });
      } else if (e.key === "ArrowLeft" && safeIndex > 0) {
        e.preventDefault();
        onProgressChange({
          ...progress,
          currentIndex: Math.max(0, safeIndex - 1),
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentQ, progress, safeIndex, total, onProgressChange]);

  const handleFinish = () => {
    const missedIds: string[] = [];
    const weakTopics: string[] = [];
    let hits = 0;

    activeQuestions.forEach((q) => {
      if (progress.selectedAnswers[q.id] === q.correctIndex) {
        hits++;
      } else {
        missedIds.push(q.id);
        if (q.topic) weakTopics.push(q.topic);
      }
    });

    const pct = total > 0 ? Math.round((hits / total) * 100) : 0;
    const elapsed = progress.startedAt
      ? Math.max(1, Math.round((Date.now() - progress.startedAt) / 1000))
      : total * 20;

    onProgressChange({
      ...progress,
      isFinished: true,
      missedQuestionIds: missedIds,
      completedSeconds: elapsed,
    });
    onCompleteQuiz(pct, Array.from(new Set(weakTopics)));
  };

  const handleRetryMissed = () => {
    const nextAnswers = { ...progress.selectedAnswers };
    progress.missedQuestionIds.forEach((id) => {
      delete nextAnswers[id];
    });
    const missedQs = questions.filter((q) => progress.missedQuestionIds.includes(q.id));
    const nextOptionOrders: Record<string, number[]> = {};
    for (const q of missedQs) {
      nextOptionOrders[q.id] = buildShuffledOptionOrder(q.options, q.correctIndex).order;
    }
    onProgressChange({
      ...progress,
      retryMissedOnly: true,
      currentIndex: 0,
      selectedAnswers: nextAnswers,
      questionOrder: shuffle(missedQs.map((q) => q.id)),
      optionOrders: nextOptionOrders,
      isFinished: false,
      startedAt: Date.now(),
    });
  };

  const handleRestartAll = () => {
    const nextOptionOrders: Record<string, number[]> = {};
    for (const q of questions) {
      nextOptionOrders[q.id] = buildShuffledOptionOrder(q.options, q.correctIndex).order;
    }
    onProgressChange({
      ...progress,
      retryMissedOnly: false,
      currentIndex: 0,
      selectedAnswers: {},
      expandedExplainWhy: {},
      missedQuestionIds: [],
      questionOrder: shuffle(questions.map((q) => q.id)),
      optionOrders: nextOptionOrders,
      isFinished: false,
      startedAt: Date.now(),
      completedSeconds: 0,
    });
  };

  if (total === 0 && !isGenerating) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center">
        <span className="mb-3 grid size-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          <GraduationCap className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-semibold text-foreground">Exam Arena ready</p>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Generate 5–10 exam-style multiple-choice questions from your active topic or pasted notes
          with option-by-option explanations.
        </p>
        <button
          type="button"
          onClick={() => onGenerateMoreQuestions(progress.questionLimit)}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 transition hover:brightness-110 focus-visible:rounded-xl"
        >
          <Sparkles className="size-3.5" aria-hidden />
          <span>Generate {progress.questionLimit} Practice Questions</span>
        </button>
      </div>
    );
  }

  /* Final Score Summary Screen */
  if (progress.isFinished) {
    const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const missedCount = progress.missedQuestionIds.length;
    const mins = Math.floor(progress.completedSeconds / 60);
    const secs = progress.completedSeconds % 60;

    return (
      <div className="space-y-4 pb-6">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 text-center shadow-xs">
          <div
            className={cn(
              "mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl border",
              scorePct >= 70
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400",
            )}
          >
            {scorePct >= 70 ? (
              <Trophy className="size-7" aria-hidden />
            ) : (
              <GraduationCap className="size-7" aria-hidden />
            )}
          </div>

          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {topicTitle} · Exam Summary
          </p>
          <h2 className="mt-1 font-serif text-3xl font-bold text-foreground">{scorePct}% Score</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Answered {correctCount} of {total} questions correctly in {mins}m {secs}s.
          </p>

          <div className="mx-auto mt-5 grid max-w-md grid-cols-3 gap-2.5 rounded-xl border border-border bg-muted/40 p-3">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Correct</p>
              <p className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {correctCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Missed</p>
              <p className="text-lg font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                {missedCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Accuracy</p>
              <p className="text-lg font-semibold tabular-nums text-foreground">{scorePct}%</p>
            </div>
          </div>

          {missedWeakTopics.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Topics to review:
              </span>
              {missedWeakTopics.map((topic) => (
                <span
                  key={topic}
                  className="rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400"
                >
                  {topic}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {missedCount > 0 && (
              <button
                type="button"
                onClick={handleRetryMissed}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-rose-700 focus-visible:rounded-xl"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>Retry Missed ({missedCount})</span>
              </button>
            )}

            {missedWeakTopics.length > 0 && (
              <button
                type="button"
                onClick={() => onReviewWeakInTutor(missedWeakTopics)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 focus-visible:rounded-xl dark:text-sky-300"
              >
                <MessageSquare className="size-3.5" aria-hidden />
                <span>Review Missed in Tutor</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRestartAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-4 py-2 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-muted focus-visible:rounded-xl"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              <span>Retake Quiz</span>
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onGenerateMoreQuestions(progress.questionLimit)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 transition hover:brightness-110 disabled:opacity-50 focus-visible:rounded-xl"
            >
              <Sparkles className="size-3.5" aria-hidden />
              <span>{isGenerating ? "Generating..." : "New Exam Set"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const chosenIndex = currentQ ? progress.selectedAnswers[currentQ.id] : undefined;
  const isAnswered = chosenIndex !== undefined;
  const isExplainOpen = currentQ ? Boolean(progress.expandedExplainWhy[currentQ.id]) : false;

  return (
    <div className="space-y-4 pb-6">
      {/* Quiz Controls Header + Navigator Strip */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tabular-nums text-foreground">
              Question {safeIndex + 1} of {total}
            </span>
            <span className="rounded-full border border-slate-500/20 bg-slate-500/10 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              Score: {correctCount}/{answeredCount || 0}
            </span>
            {progress.retryMissedOnly && (
              <span className="rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                Retry Missed
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-border bg-muted/50 p-0.5">
              {([5, 8, 10] as const).map((limit) => (
                <button
                  key={limit}
                  type="button"
                  onClick={() =>
                    onProgressChange({
                      ...progress,
                      questionLimit: limit,
                      currentIndex: 0,
                    })
                  }
                  className={cn(
                    "rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums transition-colors duration-150 focus-visible:rounded-lg",
                    progress.questionLimit === limit
                      ? "bg-card text-foreground shadow-xs"
                      : "text-slate-500 hover:text-foreground dark:text-slate-400",
                  )}
                >
                  {limit}Q
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onGenerateMoreQuestions(progress.questionLimit)}
              className="inline-flex items-center gap-1 rounded-xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-700 transition-colors duration-150 hover:bg-sky-500/20 disabled:opacity-50 focus-visible:rounded-xl dark:text-sky-300"
            >
              <Sparkles className="size-3.5" aria-hidden />
              <span>{isGenerating ? "Generating..." : "Fresh Questions"}</span>
            </button>
          </div>
        </div>

        {/* Interactive Question Status Navigator */}
        <div className="flex flex-wrap items-center gap-1.5">
          {activeQuestions.map((q, idx) => {
            const ans = progress.selectedAnswers[q.id];
            const isCurrent = idx === safeIndex;
            const answered = ans !== undefined;
            const right = answered && ans === q.correctIndex;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onProgressChange({ ...progress, currentIndex: idx })}
                aria-label={`Jump to question ${idx + 1}`}
                className={cn(
                  "flex h-6 min-w-6 items-center justify-center rounded-lg border px-1.5 text-[11px] font-semibold tabular-nums transition-colors focus-visible:rounded-lg",
                  isCurrent
                    ? "border-sky-600 bg-sky-600 text-white"
                    : answered
                      ? right
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400"
                      : "border-border bg-muted/40 text-slate-600 hover:bg-muted dark:text-slate-300",
                )}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Skeleton when Generating Questions */}
      {isGenerating && (
        <div
          role="status"
          aria-busy="true"
          className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs"
        >
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
            Generating practice questions & option rationales...
          </p>
          <div className="space-y-2 motion-safe:animate-pulse">
            <div className="h-4 w-3/4 rounded-lg bg-muted" />
            <div className="h-10 w-full rounded-xl bg-muted/70" />
            <div className="h-10 w-full rounded-xl bg-muted/70" />
          </div>
        </div>
      )}

      {/* Active Question Card */}
      {currentQ && (
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-500/20 bg-slate-500/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {currentQ.topic || topicTitle}
            </span>
            {currentQ.difficulty && (
              <span className="text-xs font-medium capitalize text-slate-500 dark:text-slate-400">
                Difficulty: {currentQ.difficulty}
              </span>
            )}
          </div>

          <h3 className="text-base font-semibold leading-snug text-foreground">
            {currentQ.question}
          </h3>

          {/* Options */}
          <div className="mt-4 space-y-2.5">
            {currentQ.options.map((opt, idx) => {
              const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
              const isSelected = chosenIndex === idx;
              const isCorrectOption = currentQ.correctIndex === idx;

              let styleClasses =
                "border-border bg-muted/40 text-foreground hover:border-sky-500/40 hover:bg-sky-500/10";

              if (isAnswered) {
                if (isCorrectOption) {
                  styleClasses =
                    "border-emerald-500/45 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200";
                } else if (isSelected && !isCorrectOption) {
                  styleClasses =
                    "border-rose-500/45 bg-rose-500/10 text-rose-900 dark:text-rose-200";
                } else {
                  styleClasses = "border-border/60 bg-muted/20 text-slate-500 dark:text-slate-400";
                }
              }

              return (
                <button
                  key={`${currentQ.id}-opt-${idx}`}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => handleSelectOption(currentQ.id, idx)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors duration-150 focus-visible:rounded-xl",
                    styleClasses,
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold",
                        isAnswered && isCorrectOption
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : isAnswered && isSelected && !isCorrectOption
                            ? "border-rose-600 bg-rose-600 text-white"
                            : "border-border bg-card text-slate-600 dark:text-slate-300",
                      )}
                    >
                      {letter}
                    </span>
                    <span className="pt-0.5 leading-snug">{opt}</span>
                  </div>

                  {isAnswered && isCorrectOption && (
                    <CheckCircle2
                      className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden
                    />
                  )}
                  {isAnswered && isSelected && !isCorrectOption && (
                    <XCircle
                      className="size-4 shrink-0 text-rose-600 dark:text-rose-400"
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Instant Feedback + "Explain Why" Step-by-Step Breakdown for Every Option */}
          {isAnswered && (
            <div className="mt-4 space-y-3 rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {chosenIndex === currentQ.correctIndex ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="size-4" aria-hidden />
                      <span>Correct answer</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                      <XCircle className="size-4" aria-hidden />
                      <span>
                        Incorrect — Option {OPTION_LETTERS[currentQ.correctIndex]} is correct
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onProgressChange({
                      ...progress,
                      expandedExplainWhy: {
                        ...progress.expandedExplainWhy,
                        [currentQ.id]: !isExplainOpen,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-500/10 focus-visible:rounded-xl dark:text-sky-300"
                >
                  <HelpCircle className="size-3.5" aria-hidden />
                  <span>Explain Why</span>
                  {isExplainOpen ? (
                    <ChevronUp className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                </button>
              </div>

              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {currentQ.explanation}
              </p>

              {isExplainOpen && (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Step-by-Step Option Breakdown
                  </p>
                  {currentQ.options.map((opt, idx) => {
                    const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                    const isRight = idx === currentQ.correctIndex;
                    const rationale = currentQ.distractorRationale?.[idx];

                    const fallbackDetail = isRight
                      ? `Correct: ${currentQ.explanation}`
                      : `Incorrect distractor: Option ${letter} (${opt}) does not satisfy the concept tested here — compare against Option ${OPTION_LETTERS[currentQ.correctIndex]}.`;

                    return (
                      <div
                        key={`explain-${currentQ.id}-${letter}`}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-xs",
                          isRight
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                            : "border-border bg-card text-slate-600 dark:text-slate-300",
                        )}
                      >
                        <p className="font-semibold">
                          Step {idx + 1} · Option {letter} —{" "}
                          {isRight ? "Why this is right" : "Why this is wrong"}
                        </p>
                        <p className="mt-0.5 leading-relaxed">{rationale || fallbackDetail}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Bottom Question Navigation */}
          <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-4">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() =>
                onProgressChange({
                  ...progress,
                  currentIndex: Math.max(0, safeIndex - 1),
                })
              }
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 focus-visible:rounded-xl"
            >
              <ChevronLeft className="size-3.5" aria-hidden />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-2">
              {safeIndex < total - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    onProgressChange({
                      ...progress,
                      currentIndex: Math.min(total - 1, safeIndex + 1),
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 hover:brightness-110 focus-visible:rounded-xl"
                >
                  <span>Next Question</span>
                  <ChevronRight className="size-3.5" aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinish}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 focus-visible:rounded-xl"
                >
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  <span>Finish & View Score</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
