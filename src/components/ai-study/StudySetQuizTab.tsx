import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Brain,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  X,
  XCircle,
  Loader2,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useIntegrations } from "@/hooks/use-integrations";
import { applyOptionOrder, buildShuffledOptionOrder, shuffle } from "@/lib/aplus/validate";
import { generateMoreQuizQuestionsFn } from "@/lib/api/ai-study.functions";
import { recordAiStudyQuizAttemptFn } from "@/lib/api/ai-study-db.functions";
import { getActiveStorageUserId } from "@/lib/user-scope";
import {
  clearSimpleQuizAttempt,
  loadSimpleQuizAttempt,
  remainingSeconds,
  saveSimpleQuizAttempt,
} from "@/lib/quiz-attempt";
import {
  recordQuizAttempt,
  updateStudySet,
  type StudySet,
  type StudySetQuizQuestion,
} from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

interface StudySetQuizTabProps {
  studySet: StudySet;
  initialFocusWeak?: boolean;
  onNavigateTab: (tab: string) => void;
  onStudySetUpdated?: () => void;
}

export function StudySetQuizTab({
  studySet,
  initialFocusWeak = false,
  onNavigateTab,
  onStudySetUpdated,
}: StudySetQuizTabProps) {
  const savedAttempt = React.useMemo(() => loadSimpleQuizAttempt(studySet.id), [studySet.id]);
  const [filterDifficulty, setFilterDifficulty] = useState<"all" | "easy" | "medium" | "hard">(
    "all",
  );
  const [focusWeakOnly, setFocusWeakOnly] = useState(initialFocusWeak);
  const [feedbackMode, setFeedbackMode] = useState<"immediate" | "end_of_test">(
    () => savedAttempt?.mode ?? "immediate",
  );
  const [retryMissedOnly, setRetryMissedOnly] = useState(
    () => savedAttempt?.retryMissedOnly ?? false,
  );
  const [missedQuestionIds, setMissedQuestionIds] = useState<string[]>(
    () => savedAttempt?.missedQuestionIds ?? [],
  );
  const [timeSpentSeconds, setTimeSpentSeconds] = useState(0);
  const [questionOrder, setQuestionOrder] = useState<string[]>(
    () => savedAttempt?.questionOrder ?? [],
  );
  const [optionOrders, setOptionOrders] = useState<Record<string, number[]>>(
    () => savedAttempt?.optionOrders ?? {},
  );
  const [startedAt, setStartedAt] = useState<number>(() => savedAttempt?.startedAt ?? Date.now());
  const [endsAt, setEndsAt] = useState<number | null>(() => savedAttempt?.endsAt ?? null);
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>(
    () => savedAttempt?.flaggedIds ?? {},
  );

  // Question count selection: 5, 10, 20, 25, or all
  const [quizCountOption, setQuizCountOption] = useState<5 | 10 | 20 | 25 | "all">("all");
  const [isAiGenModalOpen, setIsAiGenModalOpen] = useState(false);
  const [aiGenCount, setAiGenCount] = useState<5 | 10 | 20 | 25>(10);
  const [aiGenDifficulty, setAiGenDifficulty] = useState<"easy" | "medium" | "hard">("medium");

  // Filtered pool
  const basePool = React.useMemo(() => {
    let pool = studySet.quizzes;
    if (retryMissedOnly && missedQuestionIds.length > 0) {
      const missedSet = new Set(missedQuestionIds);
      pool = pool.filter((q) => missedSet.has(q.id));
    } else {
      if (focusWeakOnly && studySet.weakTopics.length > 0) {
        const weakPool = pool.filter((q) => studySet.weakTopics.includes(q.topic));
        if (weakPool.length > 0) pool = weakPool;
      }
      if (filterDifficulty !== "all") {
        const diffPool = pool.filter((q) => q.difficulty === filterDifficulty);
        if (diffPool.length > 0) pool = diffPool;
      }
    }
    return pool;
  }, [
    studySet.quizzes,
    studySet.weakTopics,
    focusWeakOnly,
    filterDifficulty,
    retryMissedOnly,
    missedQuestionIds,
  ]);

  // Sliced questions with stable per-attempt shuffled option order (skipping T/F & All of the above).
  const questions = React.useMemo(() => {
    const byId = new Map(basePool.map((q) => [q.id, q]));
    const orderedIds =
      questionOrder.length > 0
        ? questionOrder.filter((id) => byId.has(id))
        : basePool.map((q) => q.id);
    const extraIds = basePool.map((q) => q.id).filter((id) => !orderedIds.includes(id));
    const ordered = [...orderedIds, ...extraIds].map((id) => byId.get(id)!);
    const sliced = quizCountOption === "all" ? ordered : ordered.slice(0, quizCountOption);
    return sliced.map((q) => applyOptionOrder(q, optionOrders[q.id]));
  }, [basePool, quizCountOption, questionOrder, optionOrders]);

  // Initialize stable option shuffling once when an attempt starts.
  useEffect(() => {
    if (basePool.length === 0) return;
    const missingOrder = questionOrder.length === 0 || basePool.some((q) => !optionOrders[q.id]);
    if (!missingOrder) return;
    const nextOrder = questionOrder.length > 0 ? questionOrder : shuffle(basePool.map((q) => q.id));
    const nextOpts: Record<string, number[]> = { ...optionOrders };
    for (const q of basePool) {
      if (!nextOpts[q.id]) {
        nextOpts[q.id] = buildShuffledOptionOrder(q.options, q.correctIndex).order;
      }
    }
    setQuestionOrder(nextOrder);
    setOptionOrders(nextOpts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePool.length]);

  const [currentIndex, setCurrentIndex] = useState(() => savedAttempt?.currentIndex ?? 0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>(
    () => savedAttempt?.selectedAnswers ?? {},
  );
  const [showExplanation, setShowExplanation] = useState<Record<string, boolean>>(
    () => savedAttempt?.expandedExplainWhy ?? {},
  );
  const [explainDifferently, setExplainDifferently] = useState<Record<string, boolean>>({});
  const [isFinished, setIsFinished] = useState(() => savedAttempt?.isFinished ?? false);

  // Time tracker
  useEffect(() => {
    if (isFinished) return;
    const interval = setInterval(() => {
      setTimeSpentSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isFinished]);

  const { config: integrations } = useIntegrations();
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  const handleGenerateAiQuestions = async (countToGen: number = aiGenCount) => {
    setIsAiGenerating(true);
    try {
      const activeProvider = integrations.aiStudy.provider || "gemini";
      const settings = integrations.aiStudy.providers?.[activeProvider];
      const apiKey = settings?.apiKey?.trim() || integrations.aiStudy.apiKey?.trim();

      const res = await generateMoreQuizQuestionsFn({
        data: {
          topic: studySet.title,
          count: countToGen,
          difficulty: aiGenDifficulty,
          provider: activeProvider,
          apiKey: apiKey || undefined,
          baseUrl: settings?.baseUrl || undefined,
          model: settings?.model || undefined,
        },
      });

      if (res?.data && res.data.length > 0) {
        const newQuestions: StudySetQuizQuestion[] = res.data.map((q, i) => ({
          id: `ai-qz-${Date.now()}-${i}`,
          question: q.question,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          topic: q.topic || studySet.title,
          difficulty: q.difficulty || "medium",
        }));

        updateStudySet(studySet.id, {
          quizzes: [...studySet.quizzes, ...newQuestions],
        });
        onStudySetUpdated?.();
        setIsAiGenModalOpen(false);
        if (([5, 10, 20, 25] as readonly number[]).includes(countToGen)) {
          setQuizCountOption(countToGen as 5 | 10 | 20 | 25);
        }
        setCurrentIndex(0);
        setSelectedAnswers({});
        setShowExplanation({});
        toast.success(`Generated ${newQuestions.length} exit-exam questions with Google Gemini!`);
      }
    } catch (err) {
      console.error("AI quiz generation error:", err);
      toast.error(
        err instanceof Error && err.message ? err.message : "Failed to generate AI quiz questions.",
      );
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Optional wall-clock Timer (keeps running accurately across tab switches & refreshes)
  const [timerEnabled, setTimerEnabled] = useState(() => savedAttempt?.timed ?? false);
  const [timeLeft, setTimeLeft] = useState(() =>
    savedAttempt?.endsAt ? remainingSeconds(savedAttempt.endsAt) : 60,
  );

  // Persist active attempt per user and study set
  useEffect(() => {
    if (questions.length === 0) return;
    if (isFinished) {
      clearSimpleQuizAttempt(studySet.id);
      return;
    }
    saveSimpleQuizAttempt(studySet.id, {
      questionOrder,
      optionOrders,
      selectedAnswers,
      expandedExplainWhy: showExplanation,
      flaggedIds,
      missedQuestionIds,
      retryMissedOnly,
      mode: feedbackMode,
      currentIndex,
      startedAt,
      endsAt: timerEnabled ? endsAt : null,
      timed: timerEnabled,
      isFinished: false,
    });
  }, [
    studySet.id,
    questions,
    questionOrder,
    optionOrders,
    selectedAnswers,
    showExplanation,
    flaggedIds,
    missedQuestionIds,
    retryMissedOnly,
    feedbackMode,
    currentIndex,
    startedAt,
    endsAt,
    timerEnabled,
    isFinished,
  ]);

  useEffect(() => {
    if (!timerEnabled || isFinished) return;
    const effectiveEnd = endsAt ?? Date.now() + Math.max(1, timeLeft) * 1000;
    if (!endsAt) setEndsAt(effectiveEnd);
    const tick = () => {
      const rem = remainingSeconds(effectiveEnd);
      setTimeLeft(rem);
      if (rem <= 0) handleFinish();
    };
    tick();
    const interval = setInterval(tick, 1000);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerEnabled, isFinished, endsAt]);

  const currentQ = questions[currentIndex] || questions[0];
  const total = questions.length;

  if (total === 0) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
        <HelpCircle className="mx-auto size-12 text-slate-300 dark:text-slate-600 mb-3" />
        <h3 className="font-serif text-lg font-bold text-slate-800 dark:text-white">
          No Quiz Questions Found
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Try resetting the filters or add questions to this Study Set.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setFilterDifficulty("all");
            setFocusWeakOnly(false);
            setRetryMissedOnly(false);
            setMissedQuestionIds([]);
            setCurrentIndex(0);
          }}
          className="mt-4"
        >
          Reset Filters
        </Button>
      </div>
    );
  }

  const handleSelectOption = (optIdx: number) => {
    if (selectedAnswers[currentQ.id] !== undefined && feedbackMode === "immediate") return; // already answered in immediate mode
    setSelectedAnswers((prev) => ({ ...prev, [currentQ.id]: optIdx }));
    if (feedbackMode === "immediate") {
      setShowExplanation((prev) => ({ ...prev, [currentQ.id]: true }));
    }
  };

  const handleFinish = () => {
    setIsFinished(true);

    // Calculate score & missed questions using stable question IDs.
    let correct = 0;
    const missedTopics: string[] = [];
    const missedIds: string[] = [];

    questions.forEach((q) => {
      const ans = selectedAnswers[q.id];
      if (ans === q.correctIndex) {
        correct++;
      } else {
        missedIds.push(q.id);
        if (q.topic) missedTopics.push(q.topic);
      }
    });

    setMissedQuestionIds(missedIds);

    const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const weakTopics = Array.from(new Set(missedTopics));
    clearSimpleQuizAttempt(studySet.id);
    setEndsAt(null);
    if (getActiveStorageUserId() && total > 0) {
      const mistakes = questions
        .filter((q) => selectedAnswers[q.id] !== q.correctIndex)
        .map((q) => ({
          questionId: q.id,
          chapterTitle: q.topic || studySet.title,
          questionText: q.question,
          correctAnswer: q.options[q.correctIndex] ?? "",
          userAnswer:
            selectedAnswers[q.id] !== undefined
              ? (q.options[selectedAnswers[q.id]] ?? String(selectedAnswers[q.id]))
              : "Unanswered",
          explanation: q.explanation ?? "",
          sourceRef: q.sourceReference,
        }));
      const masteredIds = questions
        .filter((q) => selectedAnswers[q.id] === q.correctIndex)
        .map((q) => q.id);
      void recordAiStudyQuizAttemptFn({
        data: {
          studySetId: studySet.id,
          mode: "practice_quiz",
          totalQuestions: total,
          correctCount: correct,
          scorePct,
          durationSec: Math.max(1, timeSpentSeconds),
          weakTopics,
          wrongIds: missedIds,
          masteredIds,
          mistakes,
        },
      }).catch(() => {});
    }
    try {
      recordQuizAttempt(studySet.id, {
        scorePct,
        weakTopics,
      });
      onStudySetUpdated?.();
    } catch {
      // Grading screen stays visible even if browser storage is full.
    }
  };

  const handleRestart = (nextCount?: 5 | 10 | 20 | 25 | "all") => {
    const countToUse = nextCount ?? quizCountOption;
    let pool = studySet.quizzes;
    if (focusWeakOnly && studySet.weakTopics.length > 0) {
      const weakPool = pool.filter((q) => studySet.weakTopics.includes(q.topic));
      if (weakPool.length > 0) pool = weakPool;
    }
    if (filterDifficulty !== "all") {
      const diffPool = pool.filter((q) => q.difficulty === filterDifficulty);
      if (diffPool.length > 0) pool = diffPool;
    }
    const nextOrder = shuffle(pool.map((q) => q.id));
    const nextOpts: Record<string, number[]> = {};
    for (const q of pool) {
      nextOpts[q.id] = buildShuffledOptionOrder(q.options, q.correctIndex).order;
    }
    const nextLen = countToUse === "all" ? pool.length : Math.min(pool.length, countToUse);
    const now = Date.now();
    clearSimpleQuizAttempt(studySet.id);
    setRetryMissedOnly(false);
    setMissedQuestionIds([]);
    setSelectedAnswers({});
    setShowExplanation({});
    setExplainDifferently({});
    setFlaggedIds({});
    setQuestionOrder(nextOrder);
    setOptionOrders(nextOpts);
    setCurrentIndex(0);
    setIsFinished(false);
    setStartedAt(now);
    setEndsAt(timerEnabled ? now + nextLen * 45 * 1000 : null);
    setTimeLeft(nextLen * 45);
    setTimeSpentSeconds(0);
  };

  const handleRetryMissed = () => {
    const missedSet = new Set(missedQuestionIds);
    const missedQs = studySet.quizzes.filter((q) => missedSet.has(q.id));
    const nextOpts: Record<string, number[]> = {};
    for (const q of missedQs) {
      nextOpts[q.id] = buildShuffledOptionOrder(q.options, q.correctIndex).order;
    }
    const now = Date.now();
    setRetryMissedOnly(true);
    setSelectedAnswers({});
    setShowExplanation({});
    setExplainDifferently({});
    setQuestionOrder(shuffle(missedQs.map((q) => q.id)));
    setOptionOrders(nextOpts);
    setCurrentIndex(0);
    setIsFinished(false);
    setStartedAt(now);
    setEndsAt(timerEnabled ? now + missedQs.length * 45 * 1000 : null);
    setTimeLeft(missedQs.length * 45);
    setTimeSpentSeconds(0);
  };

  // Score stats (always aligned by question ID, never stale positional index).
  const correctCount = questions.filter((q) => selectedAnswers[q.id] === q.correctIndex).length;

  /* ── Results Screen ── */
  if (isFinished) {
    const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const passed = scorePct >= 70;
    const formattedTime = `${Math.floor(timeSpentSeconds / 60)}m ${timeSpentSeconds % 60}s`;

    return (
      <div className="mx-auto max-w-2xl space-y-6 py-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-8 sm:p-10 text-center shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div
            className={cn(
              "mx-auto flex size-20 items-center justify-center rounded-3xl mb-4 shadow-xs",
              passed
                ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60"
                : "bg-amber-50 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/60",
            )}
          >
            {passed ? <Trophy className="size-10" /> : <RefreshCw className="size-10" />}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {studySet.courseCode || studySet.subject} • Practice Quiz Results
          </span>

          <h2 className="mt-3 font-serif text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {passed ? "Benchmark Achieved!" : "Diagnostic Complete"}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {passed
              ? "Your score satisfies the 70% university exit exam proficiency benchmark. Conceptual axioms verified."
              : "Review the question breakdowns below to target remaining misconceptions before exam day."}
          </p>

          <div className="my-6 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Final Score
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-0.5">
                {scorePct}%
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Correct
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {correctCount} / {total}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Time Spent
              </p>
              <p className="font-serif text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-200 mt-0.5">
                {formattedTime}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Proficiency
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-black text-blue-600 dark:text-blue-400 mt-0.5">
                {passed ? "Advanced" : "Developing"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {missedQuestionIds.length > 0 && (
              <Button
                type="button"
                onClick={handleRetryMissed}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl h-9 shadow-xs"
              >
                <RotateCcw className="size-3.5 mr-1.5" />
                Retry Incorrect Questions ({missedQuestionIds.length})
              </Button>
            )}
            <Button
              type="button"
              onClick={() => handleRestart()}
              variant="outline"
              className="font-bold text-xs rounded-xl h-9"
            >
              <RefreshCw className="size-3.5 mr-1.5" />
              Retake All Questions
            </Button>
            <Button
              type="button"
              onClick={() => onNavigateTab("notes")}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl h-9 shadow-xs"
            >
              <Sparkles className="size-3.5 mr-1.5 text-amber-300" />
              Review Weak Areas in AI Summary
            </Button>
          </div>

          {/* Quick Practice Next by Question Count (5, 10, 20, 25) */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
              <SlidersHorizontal className="size-3 text-purple-500" />
              Practice Next:
            </span>
            {([5, 10, 20, 25] as const).map((cnt) => (
              <Button
                key={cnt}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setQuizCountOption(cnt);
                  handleRestart(cnt);
                }}
                className={cn(
                  "text-xs font-bold rounded-xl h-8 cursor-pointer",
                  quizCountOption === cnt &&
                    "border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
                )}
              >
                {cnt} Questions
              </Button>
            ))}
          </div>

          {/* Identified Knowledge Gaps Banner */}
          {studySet.weakTopics &&
            studySet.weakTopics.length > 0 &&
            Boolean(studySet.lastStudiedAt) && (
              <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50/60 p-4 text-left dark:border-rose-900/40 dark:bg-rose-950/20">
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-bold text-xs">
                  <AlertCircle className="size-4" />
                  Identified Knowledge Gaps for Remediation:
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {studySet.weakTopics.map((wt, i) => (
                    <span
                      key={i}
                      className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-rose-700 border border-rose-200 dark:bg-slate-900 dark:text-rose-300 dark:border-rose-900/60 shadow-2xs"
                    >
                      {wt}
                    </span>
                  ))}
                </div>
              </div>
            )}
        </div>

        {/* Detailed Question Review */}
        <div className="space-y-3">
          <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
            Question Review & Rationales
          </h3>

          {questions.map((q, idx) => {
            const userAns = selectedAnswers[q.id];
            const isCorrect = userAns === q.correctIndex;
            return (
              <div
                key={q.id}
                className={cn(
                  "rounded-2xl border p-4.5 text-xs transition shadow-2xs",
                  isCorrect
                    ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-950/60 dark:bg-emerald-950/20"
                    : "border-rose-200 bg-rose-50/40 dark:border-rose-950/60 dark:bg-rose-950/20",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {isCorrect ? (
                      <CheckCircle2 className="size-4.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="size-4.5 text-rose-500 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="font-serif font-bold text-slate-900 dark:text-slate-100 text-sm">
                        {idx + 1}. {q.question}
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          Correct Answer:
                        </strong>{" "}
                        {q.options[q.correctIndex]}
                      </p>
                      {!isCorrect && userAns !== undefined && (
                        <p className="text-rose-700 dark:text-rose-300">
                          <strong>Your Answer:</strong> {q.options[userAns]}
                        </p>
                      )}
                      <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed border-t border-slate-200/50 pt-2 dark:border-slate-800">
                        💡 {q.explanation}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700">
                    {q.topic}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const answeredThis = selectedAnswers[currentQ.id] !== undefined;
  const isCorrectChoice = answeredThis && selectedAnswers[currentQ.id] === currentQ.correctIndex;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* ── Quiz Proctor Header Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Question {currentIndex + 1} of {total}
          </span>
          <span className="rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:bg-purple-950 dark:text-purple-300 border border-purple-200/50 dark:border-purple-800/40">
            {currentQ.topic}
          </span>
          {currentQ.difficulty && (
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border",
                currentQ.difficulty === "easy"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900"
                  : currentQ.difficulty === "hard"
                    ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900"
                    : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900",
              )}
            >
              {currentQ.difficulty}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Feedback mode toggle */}
          <div className="hidden sm:inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFeedbackMode("immediate")}
              className={cn(
                "rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer",
                feedbackMode === "immediate"
                  ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300",
              )}
            >
              Instant Feedback
            </button>
            <button
              type="button"
              onClick={() => setFeedbackMode("end_of_test")}
              className={cn(
                "rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer",
                feedbackMode === "end_of_test"
                  ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300",
              )}
            >
              Exam Mode
            </button>
          </div>

          {/* Mistake notebook toggle */}
          {studySet.weakTopics &&
            studySet.weakTopics.length > 0 &&
            Boolean(studySet.lastStudiedAt) && (
              <button
                type="button"
                onClick={() => {
                  setFocusWeakOnly((v) => !v);
                  setCurrentIndex(0);
                }}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold transition cursor-pointer border",
                  focusWeakOnly
                    ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 shadow-2xs"
                    : "text-slate-500 border-slate-200 dark:border-slate-800 hover:text-slate-700 dark:hover:text-slate-200",
                )}
              >
                <AlertCircle className="size-3.5 text-rose-500" />
                Mistake Notebook ({studySet.weakTopics.length})
              </button>
            )}

          {/* AI Question Generation button */}
          <Button
            type="button"
            size="sm"
            onClick={() => setIsAiGenModalOpen(true)}
            disabled={isAiGenerating}
            className="rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 font-bold text-white text-xs h-8 shadow-xs cursor-pointer hover:from-purple-700 hover:to-indigo-700"
          >
            {isAiGenerating ? (
              <>
                <Loader2 className="size-3.5 mr-1 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="size-3.5 mr-1 text-amber-300" />
                AI Questions
              </>
            )}
          </Button>

          {/* Optional Timer toggle */}
          <button
            type="button"
            onClick={() =>
              setTimerEnabled((prev) => {
                if (prev) setEndsAt(null);
                return !prev;
              })
            }
            className={cn(
              "flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold transition cursor-pointer border",
              timerEnabled
                ? timeLeft <= 15
                  ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 animate-pulse"
                  : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300"
                : "text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-700 dark:hover:text-slate-200",
            )}
            title="Toggle exam timer"
          >
            <Clock className="size-3.5" />
            <span>{timerEnabled ? `${timeLeft}s` : "Timer Off"}</span>
          </button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleFinish}
            className="text-xs font-bold rounded-xl h-8 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Submit Exam
          </Button>
        </div>
      </div>

      {/* ── Quiz Length Selection (5, 10, 20, 25, All) ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <SlidersHorizontal className="size-3.5 text-purple-600 dark:text-purple-400" />
            Quiz Length:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {([5, 10, 20, 25] as const).map((count) => {
              const isSelected = quizCountOption === count;
              const hasEnough = basePool.length >= count;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => {
                    setQuizCountOption(count);
                    setCurrentIndex(0);
                    setSelectedAnswers({});
                    setShowExplanation({});
                  }}
                  className={cn(
                    "rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer border",
                    isSelected
                      ? "bg-purple-600 border-purple-600 text-white shadow-xs"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700",
                    !hasEnough && "border-dashed",
                  )}
                  title={
                    hasEnough
                      ? `${count} Questions`
                      : `${count} Questions (${basePool.length} currently available)`
                  }
                >
                  {count} Questions
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setQuizCountOption("all");
                setCurrentIndex(0);
                setSelectedAnswers({});
                setShowExplanation({});
              }}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer border",
                quizCountOption === "all"
                  ? "bg-purple-600 border-purple-600 text-white shadow-xs"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700",
              )}
            >
              All ({basePool.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {typeof quizCountOption === "number" && basePool.length < quizCountOption && (
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Set has {basePool.length} of {quizCountOption} questions
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (typeof quizCountOption === "number") setAiGenCount(quizCountOption);
              setIsAiGenModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-50 px-2.5 py-1 text-xs font-bold text-purple-700 hover:bg-purple-100 dark:bg-purple-950/60 dark:text-purple-300 dark:hover:bg-purple-900/60 transition cursor-pointer border border-purple-200/60 dark:border-purple-800/60"
          >
            <Sparkles className="size-3 text-amber-500" />+ Generate Questions (5, 10, 20, 25)
          </button>
        </div>
      </div>

      {/* ── Question Navigator Ribbon ── */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1">
        {questions.map((qItem, idx) => {
          const isAns = selectedAnswers[qItem.id] !== undefined;
          const isCurr = currentIndex === idx;
          const isRight = isAns && selectedAnswers[qItem.id] === qItem.correctIndex;
          return (
            <button
              key={qItem.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition cursor-pointer select-none",
                isCurr && "ring-2 ring-purple-600 scale-105 shadow-xs font-black",
                isAns
                  ? isRight
                    ? "bg-emerald-500 text-white shadow-2xs"
                    : "bg-rose-500 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300",
              )}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* ── Active Question Card ── */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-6">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Exit Exam Item #{currentIndex + 1}
          </span>
          <h3 className="mt-1 font-serif text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-relaxed tracking-tight">
            {currentQ.question}
          </h3>
        </div>

        {/* 4 Multiple Choice Options */}
        <div className="space-y-3">
          {currentQ.options.map((option, optIdx) => {
            const isSelected = selectedAnswers[currentQ.id] === optIdx;
            const isCorrect = optIdx === currentQ.correctIndex;
            const isRevealed = feedbackMode === "immediate" ? answeredThis : isFinished;

            let optionStyle =
              "border-slate-200 bg-slate-50/70 hover:border-purple-400 hover:bg-purple-50/30 text-slate-800 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200";

            if (isRevealed) {
              if (isCorrect) {
                optionStyle =
                  "border-emerald-500 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200 font-bold shadow-xs";
              } else if (isSelected) {
                optionStyle =
                  "border-rose-500 bg-rose-50/80 text-rose-950 dark:border-rose-500 dark:bg-rose-950/40 dark:text-rose-200";
              } else {
                optionStyle = "opacity-45 border-slate-200 dark:border-slate-800";
              }
            } else if (isSelected) {
              optionStyle =
                "border-purple-500 bg-purple-50/70 text-purple-950 dark:border-purple-600 dark:bg-purple-950/40 dark:text-purple-200 font-semibold shadow-xs";
            }

            const letters = ["A", "B", "C", "D", "E", "F"];

            return (
              <button
                key={`${currentQ.id}-opt-${optIdx}`}
                type="button"
                onClick={() => handleSelectOption(optIdx)}
                disabled={answeredThis && feedbackMode === "immediate"}
                className={cn(
                  "flex w-full items-center justify-between rounded-2xl border p-4 text-left text-xs sm:text-sm transition-all duration-150 cursor-pointer",
                  optionStyle,
                )}
              >
                <div className="flex items-center gap-3.5">
                  <span
                    className={cn(
                      "flex size-7.5 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors",
                      isRevealed && isCorrect
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : isRevealed && isSelected
                          ? "bg-rose-600 text-white shadow-2xs"
                          : isSelected
                            ? "bg-purple-600 text-white shadow-2xs"
                            : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
                    )}
                  >
                    {letters[optIdx] ?? String(optIdx + 1)}
                  </span>
                  <span className="font-medium leading-relaxed">{option}</span>
                </div>

                {isRevealed && (
                  <div className="shrink-0 ml-2">
                    {isCorrect && (
                      <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {!isCorrect && isSelected && (
                      <XCircle className="size-5 text-rose-600 dark:text-rose-400" />
                    )}
                  </div>
                )}
                {!isRevealed && isSelected && (
                  <div className="shrink-0 ml-2">
                    <span className="size-2 rounded-full bg-purple-600 inline-block animate-pulse" />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* ── Socratic Explanation Drawer (Appears upon answer in immediate mode) ── */}
        {answeredThis && feedbackMode === "immediate" && (
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-800/60 space-y-3.5 animate-in fade-in duration-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lightbulb className="size-4.5 text-amber-500" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {isCorrectChoice ? "Correct! Concept Explanation:" : "Incorrect. Here is why:"}
                </span>
              </div>
              {currentQ.sourceReference && (
                <span className="text-[10px] font-semibold text-slate-400">
                  Source: {currentQ.sourceReference}
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal">
              {currentQ.explanation}
            </p>

            {/* "Explain Differently" Socratic re-explanation */}
            <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700">
              <button
                type="button"
                onClick={() =>
                  setExplainDifferently((prev) => ({
                    ...prev,
                    [currentQ.id]: !prev[currentQ.id],
                  }))
                }
                className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:underline dark:text-purple-400 cursor-pointer"
              >
                <Sparkles className="size-3.5" />
                <span>Explain this differently (Intuitive First-Principles Breakdown)</span>
              </button>

              {explainDifferently[currentQ.id] && (
                <div className="mt-2.5 rounded-xl bg-white p-4 text-xs text-slate-700 dark:bg-slate-900 dark:text-slate-300 leading-relaxed border border-purple-200/80 dark:border-purple-900/60 shadow-2xs">
                  <p className="font-bold text-purple-700 dark:text-purple-400 mb-1 flex items-center gap-1.5">
                    💡 Pedagogical Intuition:
                  </p>
                  Think of it from first principles: rather than memorizing the option, remember
                  that in Ethiopian University exams, instructors test whether you can recognize the
                  governing constraint. In this case,{" "}
                  <strong>{currentQ.options[currentQ.correctIndex]}</strong> is the only choice that
                  satisfies all boundary conditions simultaneously!
                </div>
              )}
            </div>
          </div>
        )}

        {/* Navigation Next / Prev */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentIndex === 0}
            className="text-xs rounded-xl"
          >
            <ArrowLeft className="size-3.5 mr-1.5" />
            Previous
          </Button>

          {currentIndex < total - 1 ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setCurrentIndex((prev) => prev + 1)}
              className="bg-brand-navy hover:bg-brand-navy/90 text-white text-xs font-bold rounded-xl"
            >
              Next Question
              <ArrowRight className="size-3.5 ml-1.5" />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={handleFinish}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs"
            >
              Complete Exam
              <CheckCircle2 className="size-3.5 ml-1.5" />
            </Button>
          )}
        </div>
      </div>

      {/* ── AI Question Generator Modal (5, 10, 20, 25) ── */}
      {isAiGenModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setIsAiGenModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="size-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-2xl bg-purple-50 text-purple-600 dark:bg-purple-950/80 dark:text-purple-400 border border-purple-200/50">
                <Brain className="size-5" />
              </div>
              <div>
                <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                  Generate Exam Questions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Google Gemini Exit Exam Multiple-Choice Engine
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Question Count
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {([5, 10, 20, 25] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAiGenCount(opt)}
                      className={cn(
                        "rounded-xl py-2 px-2 text-xs font-bold transition-all border cursor-pointer text-center",
                        aiGenCount === opt
                          ? "border-purple-600 bg-purple-50 text-purple-900 dark:bg-purple-950/70 dark:text-purple-200 shadow-2xs"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50",
                      )}
                    >
                      {opt} Qs
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Exam Difficulty
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "easy", label: "Easy" },
                      { id: "medium", label: "Medium" },
                      { id: "hard", label: "Hard (Exit Exam)" },
                    ] as const
                  ).map((diff) => (
                    <button
                      key={diff.id}
                      type="button"
                      onClick={() => setAiGenDifficulty(diff.id)}
                      className={cn(
                        "rounded-xl py-2 px-2 text-xs font-bold transition-all border cursor-pointer text-center",
                        aiGenDifficulty === diff.id
                          ? "border-purple-600 bg-purple-50 text-purple-900 dark:bg-purple-950/70 dark:text-purple-200 shadow-2xs"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50",
                      )}
                    >
                      {diff.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAiGenModalOpen(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleGenerateAiQuestions(aiGenCount)}
                disabled={isAiGenerating}
                className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs"
              >
                {isAiGenerating ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Generating {aiGenCount} Qs...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 mr-1.5 text-amber-300" />
                    Generate {aiGenCount} Questions
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
