import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Flag, Pause, Play, RotateCcw, Target, Timer, X } from "lucide-react";
import { useEffect, useState } from "react";

import { landingContent, type ExamMockContent } from "@/content/landingContent";
import { cn } from "@/lib/utils";

import { fillText, useInView, useLandingText, usePrefersReducedMotion } from "./landing-hooks";
import { landingIcon } from "./landing-icons";
import {
  GlassCard,
  LandingSection,
  Reveal,
  SampleBadge,
  SectionHeader,
} from "./landing-primitives";
import { primaryButtonClass, secondaryButtonClass, tileClass } from "./landing-styles";

const { mockExams } = landingContent;
const QUESTION_COUNT = 20;

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Playable sample chapter exam: three interactive questions (Q4, Q7, Q12) in a 20-question
 * navigator, instant feedback, pausable countdown, flag toggles, and a dynamic review screen.
 */
function ExamWindow({ m }: { m: ExamMockContent }) {
  const t = useLandingText();
  const reduceMotion = usePrefersReducedMotion();
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  const interactiveNumbers = m.questions.map((q) => q.number);

  const [secondsLeft, setSecondsLeft] = useState(m.startSeconds);
  const [paused, setPaused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [flaggedMap, setFlaggedMap] = useState<Record<number, boolean>>({});
  const [reviewing, setReviewing] = useState(false);
  const [turned, setTurned] = useState(false);

  const activeQ = m.questions[activeIndex];
  const selected = answers[activeQ.number];
  const hasAnswered = selected !== undefined;
  const isFlagged = Boolean(flaggedMap[activeQ.number]);
  const running = inView && !reviewing && !paused && !reduceMotion;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((value) => (value > 0 ? value - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const correctCount = m.questions.filter((q) => answers[q.number] === q.correctIndex).length;
  const answeredCount = m.questions.filter((q) => answers[q.number] !== undefined).length;

  const toggleFlag = () => {
    setFlaggedMap((prev) => ({ ...prev, [activeQ.number]: !prev[activeQ.number] }));
  };

  const pickOption = (optionIndex: number) => {
    setAnswers((prev) => ({ ...prev, [activeQ.number]: optionIndex }));
  };

  const resetExam = () => {
    setAnswers({});
    setFlaggedMap({});
    setActiveIndex(0);
    setSecondsLeft(m.startSeconds);
    setPaused(false);
    setReviewing(false);
    setTurned(true);
  };

  const jumpToQuestion = (qIndex: number) => {
    setActiveIndex(qIndex);
    setReviewing(false);
    setTurned(true);
  };

  return (
    <div ref={ref} className="s2e-3d">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
        <p className="text-sm font-semibold text-foreground">{t(m.title)}</p>
        <div className="flex items-center gap-2">
          {correctCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
              +{correctCount * 10} XP
            </span>
          ) : null}
          <SampleBadge />
        </div>
      </div>

      {reviewing ? (
        <div key="review" className="s2e-turn-in s2e-3d">
          <div className="flex items-center gap-4">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
              <span className="font-serif text-lg font-semibold tabular-nums">
                {correctCount}/{m.questions.length}
              </span>
            </div>
            <div>
              <p className="font-serif text-xl font-semibold text-foreground">
                {t(m.review.title)}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {fillText(t(m.review.answeredLabel), {
                  correct: correctCount,
                  total: m.questions.length,
                })}
              </p>
            </div>
          </div>

          <ul className="mt-4 space-y-2">
            {m.questions.map((q, idx) => {
              const picked = answers[q.number];
              const isCorrect = picked === q.correctIndex;
              const skipped = picked === undefined;
              const wasFlagged = Boolean(flaggedMap[q.number]);
              return (
                <li key={q.number}>
                  <button
                    type="button"
                    onClick={() => jumpToQuestion(idx)}
                    className={cn(
                      "flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-sm",
                      skipped
                        ? "bg-muted/70 text-foreground/80"
                        : isCorrect
                          ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                          : "bg-rose-500/10 text-rose-800 dark:text-rose-200",
                    )}
                  >
                    {skipped ? (
                      <Flag
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      />
                    ) : isCorrect ? (
                      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    ) : (
                      <X aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">Q{q.number}</span>{" "}
                      {wasFlagged ? (
                        <span className="mr-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                          {t(m.review.flaggedTag)}
                        </span>
                      ) : null}
                      {skipped ? t(m.review.skippedText) : t(q.explanation)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setReviewing(false);
                setTurned(true);
              }}
              className={cn(secondaryButtonClass, "h-9 px-4 text-xs")}
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              {t(m.review.back)}
            </button>
            <button
              type="button"
              onClick={resetExam}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t(m.review.retry)}
            </button>
          </div>
        </div>
      ) : (
        <div key={`exam-${activeQ.number}`} className={turned ? "s2e-turn-in" : undefined}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground tabular-nums">
              {fillText(t(m.counter), { current: activeQ.number })} ·{" "}
              <span className="font-semibold text-foreground">{t(activeQ.topic)}</span>
            </p>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? t(m.resumeTimer) : t(m.pauseTimer)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-800 tabular-nums transition hover:bg-amber-500/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-amber-300"
            >
              <Timer aria-hidden="true" className="size-3.5" />
              <span className="sr-only">{t(m.timerLabel)} </span>
              {formatClock(secondsLeft)}
              {paused ? (
                <Play aria-hidden="true" className="size-3" />
              ) : (
                <Pause aria-hidden="true" className="size-3 opacity-70" />
              )}
            </button>
          </div>

          <div role="group" aria-label={t(m.navigator)} className="mt-2.5 grid grid-cols-10 gap-1">
            {Array.from({ length: QUESTION_COUNT }, (_, index) => index + 1).map((number) => {
              const qIdx = interactiveNumbers.indexOf(number);
              const isInteractive = qIdx !== -1;
              const isCurrent = number === activeQ.number;
              const qAnswer = answers[number];
              const qCorrect = isInteractive && qAnswer === m.questions[qIdx].correctIndex;
              const qWrong = isInteractive && qAnswer !== undefined && !qCorrect;
              const qFlagged = Boolean(flaggedMap[number]);

              if (!isInteractive) {
                return (
                  <span
                    key={number}
                    aria-hidden="true"
                    className={cn(
                      "grid h-6 place-items-center rounded-md text-[10px] font-semibold tabular-nums",
                      number < activeQ.number
                        ? "bg-primary/12 text-foreground/60"
                        : "border border-border/50 bg-background/60 text-muted-foreground/70",
                    )}
                  >
                    {number}
                  </span>
                );
              }

              return (
                <button
                  key={number}
                  type="button"
                  onClick={() => setActiveIndex(qIdx)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "relative grid h-6 cursor-pointer place-items-center rounded-md text-[10px] font-bold tabular-nums transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    isCurrent
                      ? cn(
                          "bg-primary text-primary-foreground ring-2",
                          qFlagged ? "ring-amber-400" : "ring-primary/40",
                        )
                      : qCorrect
                        ? "bg-emerald-500/20 text-emerald-800 hover:bg-emerald-500/30 dark:text-emerald-200"
                        : qWrong
                          ? "bg-rose-500/20 text-rose-800 hover:bg-rose-500/30 dark:text-rose-200"
                          : "border border-primary/40 bg-primary/8 text-primary hover:bg-primary/15",
                  )}
                >
                  {number}
                  {qFlagged ? (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-amber-400"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-sm leading-relaxed font-semibold text-foreground sm:text-base">
            {t(activeQ.question)}
          </p>

          <ul className="mt-2.5 grid grid-cols-2 gap-2">
            {activeQ.options.map((option, index) => {
              const isSelected = selected === index;
              const isAnswer = index === activeQ.correctIndex;
              return (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => pickOption(index)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm tabular-nums transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      !hasAnswered &&
                        "border-border/70 bg-background/80 text-foreground hover:border-primary/50 hover:bg-primary/5",
                      hasAnswered &&
                        isAnswer &&
                        "border-emerald-500/70 bg-emerald-500/12 font-semibold text-foreground",
                      hasAnswered &&
                        isSelected &&
                        !isAnswer &&
                        "border-rose-500/70 bg-rose-500/12 text-foreground",
                      hasAnswered &&
                        !isSelected &&
                        !isAnswer &&
                        "border-border/50 bg-background/50 text-muted-foreground",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border text-[11px] font-bold",
                        hasAnswered && isAnswer
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : hasAnswered && isSelected && !isAnswer
                            ? "border-rose-600 bg-rose-600 text-white"
                            : "border-border bg-card text-foreground",
                      )}
                    >
                      {hasAnswered && isAnswer ? (
                        <Check className="size-3" />
                      ) : hasAnswered && isSelected && !isAnswer ? (
                        <X className="size-3" />
                      ) : (
                        String.fromCharCode(65 + index)
                      )}
                    </span>
                    <span className="truncate">{t(option)}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {hasAnswered ? (
            <p
              aria-live="polite"
              className={cn(
                "mt-2.5 rounded-xl px-3 py-1.5 text-xs leading-snug",
                selected === activeQ.correctIndex
                  ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  : "bg-rose-500/10 text-rose-800 dark:text-rose-200",
              )}
            >
              {t(activeQ.explanation)}
            </p>
          ) : (
            <p className="mt-2.5 text-[11px] text-muted-foreground">
              {t(m.sampleHint)} · {answeredCount}/{m.questions.length}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              aria-pressed={isFlagged}
              onClick={toggleFlag}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isFlagged
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  : "border-border bg-background/80 text-foreground hover:border-amber-500/40",
              )}
            >
              <Flag aria-hidden="true" className="size-3.5" />
              {isFlagged ? t(m.flagged) : t(m.flag)}
            </button>
            <button
              type="button"
              onClick={() => {
                setReviewing(true);
                setTurned(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-md shadow-primary/25 transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
              {t(m.submit)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Mock Exams: what a timed chapter exam offers, the plan back from the exam date, and a sample exam. */
export function LandingMockExams() {
  const t = useLandingText();
  const titleId = `${mockExams.id}-title`;
  const chip = mockExams.mock.planChip;

  return (
    <LandingSection id={mockExams.id} labelledBy={titleId}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-10">
        <div>
          <SectionHeader
            id={titleId}
            align="start"
            eyebrow={t(mockExams.eyebrow)}
            title={t(mockExams.title)}
            subtitle={t(mockExams.subtitle)}
          />

          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {mockExams.features.map((feature) => {
              const Icon = landingIcon(feature.icon);
              return (
                <li
                  key={feature.icon}
                  className="flex items-center gap-3 text-sm font-medium text-foreground"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  {t(feature.label)}
                </li>
              );
            })}
          </ul>

          <div className={cn(tileClass, "mt-4 flex gap-3 p-3.5")}>
            <Target aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-semibold text-foreground">{t(mockExams.plan.title)}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                {t(mockExams.plan.body)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/exams" className={primaryButtonClass}>
              {t(mockExams.start)}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link to="/exams/mistakes" className={secondaryButtonClass}>
              {t(mockExams.notebook)}
            </Link>
          </div>
        </div>

        <Reveal>
          <div className="relative sm:pt-6">
            {/* Compact study-plan pill anchored outside the 3D card so text stays razor sharp. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-3 z-10 hidden sm:block"
            >
              <div className="s2e-float flex items-center gap-2 rounded-full border border-border/70 bg-card px-3.5 py-1.5 shadow-lg">
                <span className="text-xs text-muted-foreground">
                  <strong className="font-serif text-sm font-semibold text-foreground tabular-nums">
                    {chip.days}
                  </strong>{" "}
                  {t(chip.daysLabel)}
                </span>
                <span aria-hidden="true" className="h-3.5 w-px bg-border" />
                <span className="text-[11px] font-semibold text-primary">{t(chip.goal)}</span>
              </div>
            </div>
            <GlassCard tiltDeg={5} className="p-4 sm:p-5">
              <ExamWindow m={mockExams.mock} />
            </GlassCard>
          </div>
        </Reveal>
      </div>
    </LandingSection>
  );
}
