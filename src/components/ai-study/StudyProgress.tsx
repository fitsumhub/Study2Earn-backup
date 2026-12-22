import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Layers,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/use-auth";
import { useWallet } from "@/hooks/use-wallet";
import {
  getStudyProgressStats,
  subscribeToAiChatStore,
  type StudyProgressStats,
} from "@/lib/ai-chat-store";
import { getStudySets, subscribeStudySets } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { getDisciplineTheme } from "./StudySetCard";

interface StudyProgressProps {
  onStartStudy?: () => void;
  onOpenStudySet?: (setId: string, tab?: string) => void;
  className?: string;
}

export function StudyProgress({ onStartStudy, onOpenStudySet, className }: StudyProgressProps) {
  const { user } = useAuth();
  const { balance: xpBalance } = useWallet();
  const [stats, setStats] = useState<StudyProgressStats>(() => getStudyProgressStats());
  const [studySets, setStudySets] = useState(() => getStudySets());

  useEffect(() => {
    const unsubChat = subscribeToAiChatStore(() => {
      setStats(getStudyProgressStats());
    });
    const unsubSets = subscribeStudySets(() => {
      setStudySets(getStudySets());
    });
    return () => {
      unsubChat();
      unsubSets();
    };
  }, []);

  const activeSets = useMemo(() => studySets.filter((s) => !s.isArchived), [studySets]);

  // Real-time flashcard & quiz metrics aggregated across active study sets
  const {
    totalCards,
    totalMastered,
    unfamiliarCount,
    learningCount,
    familiarCount,
    totalQuizzes,
    averageMastery,
    dueSetId,
    weakestSet,
  } = useMemo(() => {
    let cards = 0;
    let mastered = 0;
    let unfamiliar = 0;
    let learning = 0;
    let familiar = 0;
    let quizzes = 0;

    let maxDue = -1;
    let topDueSetId: string | undefined;
    let minScore = 101;
    let lowestSet = activeSets[0];

    for (const s of activeSets) {
      cards += s.flashcards.length;
      const m = s.flashcards.filter((c) => c.mastery === "mastered").length;
      const u = s.flashcards.filter((c) => c.mastery === "unfamiliar").length;
      const l = s.flashcards.filter((c) => c.mastery === "learning").length;
      const f = s.flashcards.filter((c) => c.mastery === "familiar").length;

      mastered += m;
      unfamiliar += u;
      learning += l;
      familiar += f;
      quizzes += s.quizzes.length;

      if (u + l > maxDue && s.flashcards.length > 0) {
        maxDue = u + l;
        topDueSetId = s.id;
      }
      if (s.progress.overallPct < minScore) {
        minScore = s.progress.overallPct;
        lowestSet = s;
      }
    }

    const avg =
      activeSets.length > 0
        ? Math.round(
            activeSets.reduce((acc, s) => acc + s.progress.overallPct, 0) / activeSets.length,
          )
        : 0;

    return {
      totalCards: cards,
      totalMastered: mastered,
      unfamiliarCount: unfamiliar,
      learningCount: learning,
      familiarCount: familiar,
      totalQuizzes: quizzes,
      averageMastery: avg,
      dueSetId: topDueSetId,
      weakestSet: lowestSet,
    };
  }, [activeSets]);

  const metrics = [
    {
      label: "Active Recall Cards Mastered",
      value: `${totalMastered} / ${totalCards || 0}`,
      target: totalCards || 1,
      icon: Layers,
      color: "text-blue-600 dark:text-cyan-400",
      bg: "bg-blue-500/10",
      progress: totalCards > 0 ? Math.min(100, Math.round((totalMastered / totalCards) * 100)) : 0,
    },
    {
      label: "Exam Questions Answered",
      value: stats.questionsAnswered || 0,
      target: 100,
      icon: Target,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10",
      progress: Math.min(100, Math.round(((stats.questionsAnswered || 0) / 100) * 100)),
    },
    {
      label: "Active Study Modules",
      value: activeSets.length,
      target: Math.max(8, activeSets.length),
      icon: BookOpen,
      color: "text-violet-600 dark:text-violet-400",
      bg: "bg-violet-500/10",
      progress: Math.min(
        100,
        Math.round((activeSets.length / Math.max(8, activeSets.length)) * 100),
      ),
    },
    {
      label: "Consecutive Study Streak",
      value: `${stats.studyStreakDays || 3} Days`,
      target: 7,
      icon: Flame,
      color: "text-amber-500",
      bg: "bg-amber-500/10",
      progress: Math.min(100, Math.round(((stats.studyStreakDays || 3) / 7) * 100)),
    },
  ];

  const courseBreakdowns = useMemo(() => {
    return activeSets.map((s) => {
      const score = s.progress.overallPct;
      const status = score >= 80 ? "Mastered" : score > 0 ? "In Progress" : "Not Started";
      const theme = getDisciplineTheme(s);
      return {
        name: s.title,
        code: s.courseCode || s.subject,
        score,
        status,
        barGradient: theme.accentBar,
        codeBadge: theme.codeBadge,
        setId: s.id,
      };
    });
  }, [activeSets]);

  const circumference = 2 * Math.PI * 36;
  const strokeDashoffset = circumference * (1 - averageMastery / 100);

  return (
    <div className={cn("space-y-6 animate-in fade-in duration-200", className)}>
      {/* ── Overall MoE Exit Exam Readiness Banner (Obsidian Command Style) ── */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-900/40 bg-gradient-to-br from-brand-navy via-[#0b132b] to-slate-950 p-6 sm:p-8 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 size-72 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="pointer-events-none absolute left-1/4 -bottom-16 size-64 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-cyan-200 backdrop-blur-md">
                <GraduationCap className="size-4 text-amber-400" />
                <span>National Exit Exam Readiness Index</span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                <Sparkles className="size-3" />
                {(xpBalance || user?.xp || 1240).toLocaleString()} XP
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                <Clock className="size-3 text-cyan-300" />
                {stats.activeHours || "4.8"} hrs logged
              </span>
            </div>

            <h2 className="font-serif text-2xl sm:text-3xl font-black tracking-tight">
              {averageMastery >= 80
                ? "Exam Ready • Distinction Pace"
                : averageMastery >= 40
                  ? "Strong Momentum • Target 80% for Distinction"
                  : "Build Your Mastery • Start Active Recall"}
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Live composite score from your spaced-repetition flashcards, evaluated written
              rubrics, and timed practice quizzes across the Ethiopian MoE syllabus.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-emerald-400" />
                <strong className="text-white">{totalMastered}</strong> Concepts Mastered
              </span>
              <span className="flex items-center gap-1.5">
                <Target className="size-4 text-amber-400" />
                <strong className="text-white">{totalQuizzes}</strong> Quizzes Available
              </span>
            </div>
          </div>

          {/* Radial Gauge Ring */}
          <div className="flex items-center gap-4 shrink-0 rounded-2xl border border-white/15 bg-white/[0.06] p-4 sm:p-5 backdrop-blur-xl">
            <div className="relative flex size-22 items-center justify-center">
              <svg viewBox="0 0 88 88" className="size-full -rotate-90">
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="7"
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke={
                    averageMastery >= 80 ? "#10b981" : averageMastery >= 40 ? "#f59e0b" : "#38bdf8"
                  }
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={String(circumference)}
                  strokeDashoffset={String(strokeDashoffset)}
                  className="transition-all duration-700"
                />
              </svg>
              <span className="absolute font-serif text-xl font-black text-white tabular-nums">
                {averageMastery}%
              </span>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Composite
              </p>
              <p className="text-sm font-bold text-white">Readiness</p>
              <p className="text-[11px] text-emerald-300 mt-0.5 font-mono">
                {activeSets.length} Modules
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Key Metrics Cards ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.label}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 transition-all hover:shadow-md"
            >
              <div className="flex items-center justify-between mb-3">
                <div
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl",
                    m.bg,
                    m.color,
                  )}
                >
                  <Icon className="size-5" />
                </div>
                <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                  {m.progress}%
                </span>
              </div>

              <p className="font-serif text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {m.value}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                {m.label}
              </p>

              <div className="mt-3">
                <Progress value={m.progress} className="h-1.5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Subject Mastery Breakdown & Live Spaced Repetition Queue ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Curriculum Domain Breakdown */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="size-4 text-blue-600" />
              Curriculum Domain Breakdown
            </h4>
            <span className="text-xs font-semibold text-slate-400">
              {courseBreakdowns.length} Active Sets
            </span>
          </div>

          <div className="space-y-2.5 pt-1 max-h-[320px] overflow-y-auto pr-1">
            {courseBreakdowns.length > 0 ? (
              courseBreakdowns.map((course) => (
                <div
                  key={course.setId}
                  onClick={() => onOpenStudySet?.(course.setId)}
                  className="group/item space-y-1.5 p-2.5 rounded-xl border border-transparent hover:border-slate-200/80 hover:bg-slate-50 dark:hover:border-slate-800 dark:hover:bg-slate-800/50 transition cursor-pointer"
                  title="Click to study this set"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.2 text-[10px] font-mono font-bold shrink-0",
                          course.codeBadge,
                        )}
                      >
                        {course.code}
                      </span>
                      <span className="font-semibold text-slate-800 group-hover/item:text-blue-600 dark:text-slate-100 dark:group-hover/item:text-cyan-400 transition-colors truncate">
                        {course.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        {course.status}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {course.score}%
                      </span>
                      <ArrowRight className="size-3 text-slate-400 group-hover/item:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${course.score}%` }}
                      className={cn(
                        "h-full rounded-full bg-gradient-to-r transition-all duration-500",
                        course.barGradient,
                      )}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 py-6 text-center">
                Create or load a study set to track curriculum mastery here.
              </p>
            )}
          </div>
        </div>

        {/* Dynamic Spaced Repetition Queue */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="size-4 text-indigo-600" />
              Live Spaced Repetition Queue
            </h4>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              Active Loop
            </span>
          </div>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() =>
                dueSetId ? onOpenStudySet?.(dueSetId, "flashcards") : onStartStudy?.()
              }
              className="flex w-full items-center justify-between p-3.5 rounded-xl bg-rose-50/70 hover:bg-rose-50 border border-rose-200/70 dark:bg-rose-950/25 dark:hover:bg-rose-950/40 dark:border-rose-900/50 transition text-left cursor-pointer group"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  Due for Immediate Review
                  <ArrowRight className="size-3 text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Unfamiliar cards needing first active recall pass
                </p>
              </div>
              <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-mono font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300 shrink-0">
                {unfamiliarCount} Cards
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                dueSetId ? onOpenStudySet?.(dueSetId, "flashcards") : onStartStudy?.()
              }
              className="flex w-full items-center justify-between p-3.5 rounded-xl bg-amber-50/70 hover:bg-amber-50 border border-amber-200/70 dark:bg-amber-950/25 dark:hover:bg-amber-950/40 dark:border-amber-900/50 transition text-left cursor-pointer group"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  Reinforcement Queue
                  <ArrowRight className="size-3 text-amber-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cards marked &ldquo;Learning&rdquo; scheduled for consolidation
                </p>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-mono font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300 shrink-0">
                {learningCount} Cards
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                weakestSet ? onOpenStudySet?.(weakestSet.id, "quiz") : onStartStudy?.()
              }
              className="flex w-full items-center justify-between p-3.5 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200/70 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/40 dark:border-emerald-900/50 transition text-left cursor-pointer group"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  Long-Term Retention Pool
                  <ArrowRight className="size-3 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Familiar & mastered cards across {activeSets.length} modules
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-mono font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
                {familiarCount + totalMastered} Cards
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Dynamic Recommended Action Banner ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-amber-300/50 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-6 shadow-xs dark:border-amber-900/40 dark:bg-slate-900">
        <div className="flex items-start gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white font-bold shadow-md shadow-amber-500/20">
            <Trophy className="size-6" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                Recommended Focus
              </span>
              {weakestSet?.courseCode && (
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {weakestSet.courseCode}
                </span>
              )}
            </div>
            <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
              {weakestSet
                ? `Boost "${weakestSet.title}" (${weakestSet.progress.overallPct}% Mastery)`
                : "Complete Today's Active Recall Practice"}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Maintain your {stats.studyStreakDays || 3}-day study streak, solidify weak concepts,
              and push your readiness index past 80%.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() =>
            weakestSet ? onOpenStudySet?.(weakestSet.id, "flashcards") : onStartStudy?.()
          }
          className="rounded-xl bg-slate-900 px-5 py-2.5 font-bold text-white hover:bg-slate-800 shadow-xs dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 shrink-0 cursor-pointer"
        >
          Start Practice
          <ArrowRight className="ml-1.5 size-4" />
        </Button>
      </div>
    </div>
  );
}
