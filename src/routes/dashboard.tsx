import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveRates } from "@/hooks/use-live-rates";
import type { CSSProperties } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Coins,
  FileCheck2,
  Flame,
  Gift,
  GraduationCap,
  Landmark,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";

import { RequireAuthClient } from "@/components/require-auth-client";
import { ReadingRewardCard } from "@/components/reading-reward-card";
import {
  DashboardActionTile,
  DashboardStatCard,
  type QuickActionTileSpec,
  type StatCardSpec,
} from "@/components/dashboard/tactile-cards";
import { SponsorAd } from "@/components/sponsor-ad";
import { SiteHeader, SiteFooter, BookCover } from "@/components/site-chrome";
import { BankLogo } from "@/components/bank-logo";
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { isBookAvailable } from "@/lib/library-store";
import type { LibraryBook } from "@/lib/mock-data";
import { getEthiopianYear } from "@/lib/ethiopian-calendar";
import { useReadingTime } from "@/hooks/use-reading-time";
import { getReadingActiveDays } from "@/lib/reading-time-store";
import { useAuth } from "@/hooks/use-auth";
import { useIsLiveExam } from "@/hooks/use-exam-access";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useWallet } from "@/hooks/use-wallet";
import { useFrames } from "@/hooks/use-frames";
import { useMistakes } from "@/hooks/use-mistakes";
import { useWithdrawals } from "@/hooks/use-withdrawals";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { resolveMediaUrl } from "@/lib/media-store";
import { useLeaderboard } from "@/hooks/use-leaderboard";
import { getStudySets } from "@/lib/study-set-store";
import { ethiopianBanks } from "@/lib/ethiopian-banks";
import { useEvaluatedCertificates } from "@/hooks/use-certificates-catalog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Study2Earn" },
      {
        name: "description",
        content: "Your study progress, recent books, exam history, and XP wallet.",
      },
    ],
  }),
  component: DashboardPage,
});

function formatAttemptDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function scoreStyle(score: number) {
  if (score >= 80) return "bg-green-50 text-green-700 border-l-2 border-green-500";
  if (score >= 60) return "bg-amber-50 text-amber-700 border-l-2 border-amber-400";
  return "bg-red-50 text-red-700 border-l-2 border-red-400";
}

function DashboardPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SiteHeader />
      <RequireAuthClient redirectTo="/dashboard">
        <DashboardContent />
      </RequireAuthClient>
      <SiteFooter />
    </div>
  );
}

/** A day counts toward the streak if the student took an exam OR did verified reading. */
function calcStreak(activeDates: string[]): { current: number; studiedToday: boolean } {
  if (activeDates.length === 0) return { current: 0, studiedToday: false };
  const days = new Set(activeDates.map((d) => d.slice(0, 10)));
  const today = new Date().toISOString().slice(0, 10);
  const studiedToday = days.has(today);
  let streak = studiedToday ? 1 : 0;
  const check = new Date(today);
  check.setDate(check.getDate() - 1);
  while (days.has(check.toISOString().slice(0, 10))) {
    streak++;
    check.setDate(check.getDate() - 1);
  }
  return { current: streak, studiedToday };
}

function DashboardContent() {
  const rates = useLiveRates();
  const { user } = useAuth();
  const wallet = useWallet();
  const { equipped: equippedFrame } = useFrames();
  const reading = useReadingTime();
  const { books } = useLibraryProgress();
  const availableBookCount = books.filter(isBookAvailable).length;
  const { unresolvedCount } = useMistakes();
  const { myRequests } = useWithdrawals();
  const pendingWithdrawal = myRequests.find((r) => r.status === "pending");
  const { evaluatedCertificates, unlockedCount, claimedCount, readyToClaimCount } =
    useEvaluatedCertificates();

  const firstName = user?.name.split(" ")[0] ?? "Student";
  const weekly = useLeaderboard("weekly");
  const myRank = weekly.me;
  const rankInfo = { rank: myRank?.rank ?? null };
  const boardTop3 = weekly.students.slice(0, 3);
  const { getNextChapter, getRecentAttempts, isChapterCompleted } = useExamProgress();
  const isLive = useIsLiveExam();
  // Only a live chapter is offered as the next exam; null when none is open.
  const next = getNextChapter(isLive);
  const recentAttempts = getRecentAttempts(50);
  const examStats = wallet.examStats;
  const activeDates = [
    ...recentAttempts.map((a) => a.date),
    ...getReadingActiveDays(user?.id ?? ""),
  ];
  const { current: streakDays, studiedToday } = calcStreak(activeDates);
  const nextIncomplete = next && !isChapterCompleted(next.course.id, next.chapter.id);
  const totalXp = wallet.balance;
  const withdrawableEtb = rates.toEtb(totalXp);

  const minWithdrawalXp = rates.minXp;
  const withdrawalReady = totalXp >= minWithdrawalXp;
  const withdrawalProgressPct = Math.min(100, Math.round((totalXp / minWithdrawalXp) * 100));
  const etbShortfall = Math.max(0, rates.minEtb - withdrawableEtb);

  const targetReadingMins = 15;
  const currentReadingMins = Math.floor(reading.totalSeconds / 60);
  const readingGoalMet = currentReadingMins >= targetReadingMins;
  const examGoalMet = studiedToday;
  const allDailyGoalsMet = readingGoalMet && examGoalMet;

  const featuredBanks = ethiopianBanks.slice(0, 6);

  const continueBooks = [...books]
    .filter((b) => b.progress > 0 && b.progress < 100 && b.published !== false)
    .sort((a, b) => b.progress - a.progress);

  const inProgressIds = new Set(continueBooks.map((b) => b.id));
  const otherBooks = books.filter((b) => !inProgressIds.has(b.id) && b.published !== false);
  const readingBooks = [...continueBooks, ...otherBooks].slice(
    0,
    Math.max(10, continueBooks.length),
  );

  const displayHistory = recentAttempts.slice(0, 5).map((a) => ({
    key: a.id,
    title: `${a.chapterTitle} — ${a.courseName}`,
    date: formatAttemptDate(a.date),
    score: a.score,
    xp: a.xp,
  }));

  const rankDisplay = rankInfo.rank ? `#${rankInfo.rank}` : "—";
  const rankSub = myRank ? `${myRank.xp.toLocaleString()} XP this week` : "Complete a mock to rank";

  const studySets = getStudySets();

  const certsSummary = useMemo(() => {
    const list = evaluatedCertificates.map((item) => ({
      ...item.template,
      pct: item.percent,
      unlocked: item.unlocked,
      claimed: item.claimed,
      metCount: item.metCount,
      totalCriteria: item.totalCriteria,
    }));
    return {
      list,
      unlockedCount,
      claimedCount,
      readyCount: readyToClaimCount,
    };
  }, [evaluatedCertificates, unlockedCount, claimedCount, readyToClaimCount]);

  const statCards: StatCardSpec[] = [
    {
      to: "/rewards",
      label: "Wallet balance",
      animatedTarget: totalXp,
      formatValue: (xp) => ({ primary: xp.toLocaleString(), unit: "XP" }),
      sub: (xp) => `≈ ${rates.toEtb(xp).toLocaleString()} ETB · ${rates.rate} XP = 1 ETB`,
      pill: withdrawalReady
        ? "Cashout Available"
        : `${etbShortfall} ETB to ${rates.minEtb} ETB min`,
      pillColor: withdrawalReady
        ? "border-emerald-200/85 bg-emerald-50/90 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
        : "border-amber-200/85 bg-amber-50/90 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300",
      actionLabel: "Cashout",
      progressPct: withdrawalProgressPct,
      progressLabel: withdrawalReady ? "Cashout unlocked" : `To ${rates.minEtb} ETB min`,
      progressValueLabel: `${withdrawalProgressPct}%`,
      progressTrackClass: "bg-amber-100/80 dark:bg-amber-950/45",
      progressFillClass: withdrawalReady
        ? "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500"
        : "bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500",
      liveDotClass: withdrawalReady ? "bg-emerald-500" : "bg-amber-500",
      livePulse: withdrawalReady,
      icon: Coins,
      iconBg:
        "bg-gradient-to-br from-amber-100 via-amber-50 to-amber-200/80 text-amber-700 dark:from-amber-900/70 dark:via-amber-950/75 dark:to-amber-950/90 dark:text-amber-300",
      topEdgeGradient: "bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-400",
      glowHex: "var(--color-amber-500)",
      cornerTint: "bg-amber-200/70",
      unitColorClass: "text-amber-600 dark:text-amber-400",
      ringStrokeClass: withdrawalReady
        ? "text-emerald-500 dark:text-emerald-400"
        : "text-amber-500 dark:text-amber-400",
    },
    {
      to: "/library",
      label: "Reading time",
      animatedTarget: currentReadingMins,
      formatValue: (mins) => {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return h > 0 ? { primary: `${h}h ${m}`, unit: "m" } : { primary: `${m}`, unit: "m" };
      },
      sub: `${reading.minutesToNextXp} min to +${reading.xpPerBlock} XP`,
      pill: readingGoalMet
        ? "15m Daily Goal Met"
        : `${Math.max(0, targetReadingMins - currentReadingMins)}m to 15m goal`,
      pillColor: readingGoalMet
        ? "border-emerald-200/85 bg-emerald-50/90 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
        : "border-slate-200/90 bg-slate-100/90 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300",
      actionLabel: "Read",
      progressPct: reading.progressPercent,
      progressLabel: `Next +${reading.xpPerBlock} XP`,
      progressValueLabel: `${reading.progressPercent}%`,
      progressTrackClass: "bg-emerald-100/80 dark:bg-emerald-950/45",
      progressFillClass: "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500",
      liveDotClass: readingGoalMet ? "bg-emerald-500" : "bg-slate-400",
      livePulse: readingGoalMet,
      icon: Clock,
      iconBg:
        "bg-gradient-to-br from-emerald-100 via-emerald-50 to-green-200/80 text-emerald-700 dark:from-emerald-900/70 dark:via-emerald-950/75 dark:to-emerald-950/90 dark:text-emerald-300",
      topEdgeGradient: "bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400",
      glowHex: "#10b981",
      cornerTint: "bg-emerald-200/70",
      unitColorClass: "text-emerald-600 dark:text-emerald-400",
      ringStrokeClass: "text-emerald-500 dark:text-emerald-400",
    },
    {
      to: "/exams",
      label: "Chapters done",
      animatedTarget: examStats.completed,
      formatValue: (done) => ({
        primary: `${done}`,
        unit: examStats.total > 0 ? `/ ${examStats.total}` : undefined,
      }),
      sub:
        examStats.total > 0 ? `${examStats.percent}% of core courses` : "Take a mock exam to begin",
      pill: examGoalMet ? "Practiced Today" : "1 exam pending today",
      pillColor: examGoalMet
        ? "border-blue-200/85 bg-blue-50/90 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300"
        : "border-slate-200/90 bg-slate-100/90 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300",
      actionLabel: "Practice",
      progressPct: examStats.percent,
      progressLabel: "Course mastery",
      progressValueLabel: `${examStats.percent}%`,
      progressTrackClass: "bg-sky-100/85 dark:bg-blue-950/45",
      progressFillClass: "bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500",
      liveDotClass: examGoalMet ? "bg-blue-500" : "bg-sky-400",
      livePulse: examGoalMet,
      icon: CheckCircle2,
      iconBg:
        "bg-gradient-to-br from-sky-100 via-blue-50 to-blue-200/80 text-blue-700 dark:from-blue-900/70 dark:via-blue-950/75 dark:to-blue-950/90 dark:text-blue-300",
      topEdgeGradient: "bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500",
      glowHex: "var(--color-blue-500)",
      cornerTint: "bg-sky-200/70",
      unitColorClass: "text-slate-400 dark:text-slate-400",
      ringStrokeClass: "text-blue-500 dark:text-blue-400",
    },
    {
      to: "/leaderboard",
      label: "Leaderboard",
      animatedTarget: rankInfo.rank ?? undefined,
      formatValue: (r) => ({ prefix: "#", primary: r.toLocaleString() }),
      fallbackValue: { primary: rankDisplay },
      sub: rankSub,
      pill: user?.university ?? "Ethiopian National",
      pillColor:
        "border-amber-200/85 bg-amber-50/95 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200",
      actionLabel: "Rankings",
      shimmerAccent: true,
      progressLabel: rankInfo.rank && rankInfo.rank <= 3 ? "National podium" : "Weekly standing",
      progressValueLabel: rankInfo.rank ? `Rank #${rankInfo.rank}` : "Unranked",
      progressTrackClass: "bg-amber-100/80 dark:bg-amber-950/45",
      progressFillClass: "bg-gradient-to-r from-orange-400 via-amber-400 to-yellow-400",
      liveDotClass: rankInfo.rank ? "bg-amber-500" : "bg-slate-400",
      livePulse: rankInfo.rank === 1,
      icon: Trophy,
      iconBg:
        "bg-gradient-to-br from-amber-100 via-orange-50 to-amber-200/80 text-amber-700 dark:from-amber-900/70 dark:via-orange-950/75 dark:to-orange-950/90 dark:text-amber-300",
      topEdgeGradient: "bg-gradient-to-r from-orange-400 via-amber-400 to-yellow-400",
      glowHex: "var(--color-amber-600)",
      cornerTint: "bg-orange-200/70",
      unitColorClass: "text-amber-600 dark:text-amber-400",
      ringStrokeClass: "text-amber-500 dark:text-amber-400",
    },
  ];

  const quickActions: QuickActionTileSpec[] = [
    {
      to: "/exams",
      icon: ClipboardList,
      label: "Mock Exams",
      sub: "Timed Exit Exam tests",
      statusPill:
        examStats.total > 0
          ? `${Math.max(0, examStats.total - examStats.completed)} left`
          : "Start",
      statusPillClass:
        "border-blue-200/80 bg-blue-50/90 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/60 dark:text-blue-300",
      surfaceClass:
        "from-white/95 via-blue-50/60 to-blue-100/50 dark:from-slate-900/95 dark:via-slate-900 dark:to-blue-950/55",
      borderClass: "border-blue-200/80 dark:border-blue-800/60",
      iconWellClass:
        "bg-gradient-to-br from-white via-blue-50 to-blue-100 dark:from-blue-900/70 dark:via-blue-950/75 dark:to-blue-950/90",
      iconColorClass: "text-blue-700 dark:text-blue-300",
      titleColorClass: "text-slate-900 dark:text-blue-100",
      subColorClass: "text-blue-700/80 dark:text-blue-300/80",
      accentBarClass: "bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500",
      glowHex: "var(--color-blue-600)",
    },
    {
      to: "/library",
      icon: BookOpen,
      label: "MoE Library",
      sub: "Curriculum textbooks",
      statusPill: availableBookCount > 0 ? `${availableBookCount} available` : "Browse",
      statusPillClass:
        "border-emerald-200/80 bg-emerald-50/90 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300",
      surfaceClass:
        "from-white/95 via-emerald-50/60 to-emerald-100/50 dark:from-slate-900/95 dark:via-slate-900 dark:to-emerald-950/55",
      borderClass: "border-emerald-200/80 dark:border-emerald-800/60",
      iconWellClass:
        "bg-gradient-to-br from-white via-emerald-50 to-emerald-100 dark:from-emerald-900/70 dark:via-emerald-950/75 dark:to-emerald-950/90",
      iconColorClass: "text-emerald-700 dark:text-emerald-300",
      titleColorClass: "text-slate-900 dark:text-emerald-100",
      subColorClass: "text-emerald-700/80 dark:text-emerald-300/80",
      accentBarClass: "bg-gradient-to-r from-emerald-400 via-teal-500 to-green-500",
      glowHex: "#059669",
    },
    {
      to: "/ai-study",
      icon: Sparkles,
      label: "AI Study Sets",
      sub: "3D cards & quizzes",
      statusPill: studySets.length > 0 ? `${studySets.length} sets` : "AI 3D",
      statusPillClass:
        "border-amber-200/80 bg-amber-50/90 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300",
      surfaceClass:
        "from-white/95 via-amber-50/65 to-amber-100/55 dark:from-slate-900/95 dark:via-slate-900 dark:to-amber-950/55",
      borderClass: "border-amber-200/85 dark:border-amber-800/60",
      iconWellClass:
        "bg-gradient-to-br from-white via-amber-50 to-amber-100 dark:from-amber-900/70 dark:via-amber-950/75 dark:to-amber-950/90",
      iconColorClass: "text-amber-700 dark:text-amber-300",
      titleColorClass: "text-slate-900 dark:text-amber-100",
      subColorClass: "text-amber-800/80 dark:text-amber-300/80",
      accentBarClass: "bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500",
      glowHex: "var(--color-amber-600)",
    },
    {
      to: "/rewards",
      icon: Landmark,
      label: "Bank Rewards",
      sub: "Cashout to CBE & more",
      statusPill: withdrawalReady
        ? `${withdrawableEtb.toLocaleString()} ETB`
        : `${withdrawalProgressPct}%`,
      statusDotClass: withdrawalReady ? "bg-emerald-500" : undefined,
      statusPulse: withdrawalReady,
      statusPillClass: withdrawalReady
        ? "border-emerald-200/90 bg-emerald-50/95 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
        : "border-purple-200/80 bg-purple-50/90 text-purple-700 dark:border-purple-800/60 dark:bg-purple-950/60 dark:text-purple-300",
      surfaceClass:
        "from-white/95 via-purple-50/60 to-purple-100/50 dark:from-slate-900/95 dark:via-slate-900 dark:to-purple-950/55",
      borderClass: "border-purple-200/80 dark:border-purple-800/60",
      iconWellClass:
        "bg-gradient-to-br from-white via-purple-50 to-purple-100 dark:from-purple-900/70 dark:via-purple-950/75 dark:to-purple-950/90",
      iconColorClass: "text-purple-700 dark:text-purple-300",
      titleColorClass: "text-slate-900 dark:text-purple-100",
      subColorClass: "text-purple-700/80 dark:text-purple-300/80",
      accentBarClass: "bg-gradient-to-r from-purple-400 via-fuchsia-500 to-violet-500",
      glowHex: "#9333ea",
    },
    {
      to: "/exams/mistakes",
      icon: AlertCircle,
      label: "Mistake Notebook",
      sub: unresolvedCount > 0 ? `${unresolvedCount} to master` : "Targeted re-practice",
      statusPill: unresolvedCount > 0 ? `${unresolvedCount} due` : "Cleared",
      statusDotClass: unresolvedCount > 0 ? "bg-rose-500" : "bg-emerald-500",
      statusPulse: unresolvedCount > 0,
      statusPillClass:
        unresolvedCount > 0
          ? "border-rose-200/90 bg-rose-50/95 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
          : "border-emerald-200/80 bg-emerald-50/90 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300",
      surfaceClass:
        "from-white/95 via-rose-50/60 to-rose-100/50 dark:from-slate-900/95 dark:via-slate-900 dark:to-rose-950/55",
      borderClass: "border-rose-200/80 dark:border-rose-800/60",
      iconWellClass:
        "bg-gradient-to-br from-white via-rose-50 to-rose-100 dark:from-rose-900/70 dark:via-rose-950/75 dark:to-rose-950/90",
      iconColorClass: "text-rose-700 dark:text-rose-300",
      titleColorClass: "text-slate-900 dark:text-rose-100",
      subColorClass: "text-rose-700/80 dark:text-rose-300/80",
      accentBarClass: "bg-gradient-to-r from-rose-400 via-pink-500 to-rose-500",
      glowHex: "#e11d48",
    },
    {
      to: "/leaderboard",
      icon: Trophy,
      label: "Leaderboard",
      sub: "National ranking",
      statusPill: rankInfo.rank ? `#${rankInfo.rank} Weekly` : "National",
      statusPillClass:
        "border-violet-200/80 bg-violet-50/90 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/60 dark:text-violet-300",
      surfaceClass:
        "from-white/95 via-violet-50/60 to-violet-100/50 dark:from-slate-900/95 dark:via-slate-900 dark:to-violet-950/55",
      borderClass: "border-violet-200/80 dark:border-violet-800/60",
      iconWellClass:
        "bg-gradient-to-br from-white via-violet-50 to-violet-100 dark:from-violet-900/70 dark:via-violet-950/75 dark:to-violet-950/90",
      iconColorClass: "text-violet-700 dark:text-violet-300",
      titleColorClass: "text-slate-900 dark:text-violet-100",
      subColorClass: "text-violet-700/80 dark:text-violet-300/80",
      accentBarClass: "bg-gradient-to-r from-violet-400 via-indigo-500 to-purple-500",
      glowHex: "var(--color-violet-600)",
    },
  ];

  return (
    <main className="flex-1 min-w-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-12">
        {/* ── Header ── */}
        <header className="mb-8 sm:mb-10 section-enter">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <ProfileFrameAvatar
                initials={
                  user?.name
                    ? user.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()
                    : "ST"
                }
                avatarUrl={resolveMediaUrl(user?.avatarUrl)}
                frameId={equippedFrame}
                size="md"
                className="shrink-0"
                equipped={!!equippedFrame}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-brand-gold uppercase tracking-wider">
                    {new Date().getHours() < 12
                      ? "Good morning"
                      : new Date().getHours() < 17
                        ? "Good afternoon"
                        : "Good evening"}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="size-3 text-emerald-600" />
                    {getEthiopianYear()} E.C. Freshman Track
                  </span>
                  {rankInfo.rank && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-300">
                      <Trophy className="size-3 text-amber-600" />
                      National #{rankInfo.rank}
                    </span>
                  )}
                </div>
                <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl font-bold text-brand-navy mt-1 break-words">
                  {firstName} 👋
                </h1>
                <p className="mt-1 text-slate-500 text-sm break-words">
                  {user?.university ?? "Your university"}
                  {user?.department ? ` · ${user.department}` : ""}
                  {examStats.total > 0 ? (
                    <>
                      {" · "}
                      <span className="font-semibold text-brand-navy tabular-nums">
                        {examStats.completed}/{examStats.total} chapters
                      </span>{" "}
                      done ({examStats.percent}%)
                    </>
                  ) : (
                    <> · Start your first mock exam to begin</>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="hidden sm:inline-block text-xs text-slate-500 mr-1">
                {new Date().toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
              </span>
              <Link
                to="/exams/mistakes"
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition border",
                  unresolvedCount > 0
                    ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                    : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200",
                )}
                title="Mistake Notebook"
              >
                <AlertCircle className="size-3.5 text-rose-500" />
                <span>Mistakes</span>
                <span className="rounded-full bg-rose-600 text-white px-1.5 py-0.2 text-[10px] font-mono leading-none">
                  {unresolvedCount}
                </span>
              </Link>
              <Link
                to="/ai-study"
                className="flex items-center gap-1.5 rounded-full bg-brand-gold/15 px-3 py-1.5 text-xs font-bold text-amber-900 border border-brand-gold/30 hover:bg-brand-gold/25 transition"
              >
                <Sparkles className="size-3.5 text-brand-gold" />
                <span>AI Study</span>
              </Link>
            </div>
          </div>
        </header>

        {/* ── Stat cards ── */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:mb-7 sm:gap-5 md:grid-cols-4">
          {statCards.map((s, i) => (
            <DashboardStatCard key={s.label} stat={s} index={i} />
          ))}
        </div>

        {/* ── Quick Actions ── */}
        <div className="mb-8 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-6">
          {quickActions.map((a, i) => (
            <DashboardActionTile key={a.to} action={a} index={i} />
          ))}
        </div>

        {/* ── Official Ethiopian Bank Cashout Hub ── */}
        <div className="mb-8 rounded-2xl bg-gradient-to-br from-white/90 via-sky-50/88 to-blue-100/75 dark:from-[color:var(--s2e-night-1,#090e1a)]/92 dark:via-[color:var(--s2e-night-2,#0d172e)]/90 dark:to-[color:var(--s2e-night-3,#0c1c38)]/92 p-4 sm:p-7 text-slate-900 dark:text-white border border-sky-200/90 dark:border-slate-800 shadow-lg shadow-sky-900/5 relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 opacity-75"
            style={{ backgroundImage: "var(--s2e-pattern)" }}
            aria-hidden="true"
          />
          {/* Subtle theme-tinted ambient glow */}
          <div className="pointer-events-none absolute -right-20 -top-20 size-60 rounded-full bg-sky-300/25 dark:bg-sky-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 -bottom-20 size-60 rounded-full bg-blue-300/20 dark:bg-blue-600/10 blur-3xl" />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Left side: Balance & Progress */}
            <div className="space-y-3 max-w-xl min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100/90 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 px-3 py-1 text-xs font-bold uppercase tracking-wider">
                  <Landmark className="size-3.5 text-sky-600 dark:text-sky-400" />
                  Ethiopian Bank Cashout Hub
                </span>
                {withdrawalReady ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 text-xs font-bold">
                    <CheckCircle2 className="size-3 text-emerald-500 dark:text-emerald-400" />
                    Ready to Withdraw ({withdrawableEtb} ETB)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-white/10 text-slate-700 dark:text-white/80 border border-sky-200 dark:border-white/20 px-2.5 py-0.5 text-xs font-semibold">
                    {etbShortfall} ETB until min cashout
                  </span>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="font-serif text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
                    {withdrawableEtb}{" "}
                    <span className="text-xl sm:text-2xl text-sky-600 dark:text-sky-300">ETB</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-white/60 font-mono">
                    ({totalXp.toLocaleString()} XP · Current rate: {rates.rate} XP = 1 ETB)
                  </p>
                </div>
                <p className="text-xs text-slate-600 dark:text-white/70 mt-1">
                  Cash out earnings directly to Commercial Bank of Ethiopia, Awash, Dashen, Bank of
                  Abyssinia, Telebirr, or any supported local bank with 0% transaction fee.
                </p>
              </div>

              {/* Progress to minimum withdrawal */}
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-white/60 mb-1.5">
                  <span>
                    Minimum withdrawal: {rates.minEtb} ETB ({rates.minXp.toLocaleString()} XP)
                  </span>
                  <span className="font-mono text-sky-700 dark:text-sky-300 font-bold shrink-0">
                    {withdrawalProgressPct}% reached
                  </span>
                </div>
                <Progress
                  value={withdrawalProgressPct}
                  className="h-2 bg-sky-100 dark:bg-white/10 [&>div]:bg-gradient-to-r [&>div]:from-sky-500 [&>div]:to-blue-600"
                />
              </div>

              {/* Pending withdrawal alert if student has one */}
              {pendingWithdrawal && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="size-4 text-amber-600 dark:text-brand-gold shrink-0 animate-spin" />
                    <span className="truncate">
                      Pending Payout: <strong>{pendingWithdrawal.amountEtb} ETB</strong> to{" "}
                      {pendingWithdrawal.bankName || "Bank"} ({pendingWithdrawal.accountNumber})
                    </span>
                  </div>
                  <span className="shrink-0 rounded bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-brand-gold border border-amber-300 dark:border-amber-400/30">
                    Under Review
                  </span>
                </div>
              )}
            </div>

            {/* Right side: Bank partner logos & CTA */}
            <div className="flex flex-col items-start lg:items-end gap-4 shrink-0 min-w-0 w-full lg:w-auto">
              <div className="w-full lg:w-auto">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-white/50 mb-2 lg:text-right">
                  Supported Ethiopian Banks:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {featuredBanks.map((bank) => (
                    <div
                      key={bank.id}
                      style={{ "--s2e-card-glow": bank.color } as CSSProperties}
                      className="bank-pill-3d group flex items-center gap-1.5 rounded-xl bg-white dark:bg-white/10 hover:bg-sky-50/80 dark:hover:bg-white/15 border border-sky-200/80 dark:border-white/15 px-2.5 py-1.5 shadow-2xs"
                      title={bank.name}
                    >
                      <BankLogo
                        bank={bank}
                        size="sm"
                        className="h-6 w-9 px-1 py-0.5 border-0 shadow-none bg-white rounded-md transition-transform duration-300 group-hover:scale-110"
                      />
                      <span className="text-[11px] font-bold text-slate-700 dark:text-white/90">
                        {bank.short}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <Link
                  to="/rewards"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 font-bold text-white hover:brightness-110 shadow-lg shadow-sky-500/25 transition text-sm group"
                >
                  <Landmark className="size-4" />
                  <span>Withdraw to Bank Account</span>
                  <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
                </Link>
                <Link
                  to="/rewards"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-sky-200 dark:border-white/20 bg-white dark:bg-white/5 px-4 py-3 text-xs font-semibold text-sky-900 dark:text-white hover:bg-sky-50 dark:hover:bg-white/10 transition"
                >
                  <span>Reward History</span>
                  <ArrowUpRight className="size-3.5 opacity-60" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* ── Daily Study Goals & Streak Tracker ── */}
        <div className="mb-6 rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50/60 dark:from-orange-950/40 dark:via-amber-950/30 dark:to-slate-900 border border-orange-200/90 dark:border-orange-500/30 p-4 sm:p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25">
                <Flame className="size-6 animate-pulse" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-serif font-bold text-lg text-orange-950">
                    {streakDays} Day Study Streak 🔥
                  </p>
                  {allDailyGoalsMet && (
                    <span className="rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-bold">
                      ✓ Streak Protected Today
                    </span>
                  )}
                </div>
                <p className="text-xs text-orange-900/80 mt-0.5">
                  {studiedToday
                    ? "Great momentum! Complete both daily goals to claim your +50 Bonus XP daily reward."
                    : "Read a course book or complete a chapter test today to keep your streak intact!"}
                </p>
              </div>
            </div>

            {/* Daily goals checklist */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 bg-white/80 rounded-xl p-2.5 border border-orange-200/80">
              <div
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium border",
                  readingGoalMet
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-50 text-slate-600 border-slate-200",
                )}
              >
                {readingGoalMet ? (
                  <Check className="size-3.5 text-emerald-600 stroke-[3]" />
                ) : (
                  <Clock className="size-3.5 text-slate-400" />
                )}
                <span>15m Reading ({currentReadingMins}/15m)</span>
              </div>

              <div
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium border",
                  examGoalMet
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-50 text-slate-600 border-slate-200",
                )}
              >
                {examGoalMet ? (
                  <Check className="size-3.5 text-emerald-600 stroke-[3]" />
                ) : (
                  <ClipboardList className="size-3.5 text-slate-400" />
                )}
                <span>1 Chapter Mock Exam</span>
              </div>

              <Link
                to={!examGoalMet ? "/exams" : "/library"}
                className="rounded-lg bg-orange-500 hover:bg-orange-600 text-white px-3 py-1 text-xs font-bold transition shadow-xs"
              >
                {!examGoalMet ? "Take Exam →" : "Read →"}
              </Link>
            </div>
          </div>
        </div>

        {/* Sponsored */}
        <SponsorAd placement="dashboard" className="mb-6" />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Next exam hero */}
          <div className="min-w-0 lg:col-span-2 rounded-2xl bg-gradient-to-br from-white via-sky-50/90 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] p-5 sm:p-8 text-slate-900 dark:text-white border border-sky-200/90 dark:border-slate-800 shadow-xs relative overflow-hidden">
            <div className="absolute -right-20 -top-20 size-64 bg-sky-300/25 dark:bg-sky-500/15 rounded-full blur-3xl" />
            <div className="relative min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-block px-3 py-1 bg-white dark:bg-white/10 text-[10px] font-bold uppercase tracking-widest rounded-full border border-sky-200 dark:border-white/20 text-sky-700 dark:text-sky-300">
                  {nextIncomplete ? "Next up" : next ? "Continue practice" : "Get started"}
                </span>
                {next && (
                  <span className="inline-flex px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-500/20 text-xs font-mono text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                    {next.course.short}
                  </span>
                )}
              </div>
              {next ? (
                <>
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold mt-4 text-slate-900 dark:text-white break-words">
                    {next.chapter.title}
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2 break-words">
                    {next.course.name} • {next.course.questionsPerExam} Questions •{" "}
                    {next.course.durationMinutes} Minutes
                  </p>
                  {/* Chapter progress bar */}
                  <div className="mt-3 mb-6">
                    <Progress
                      value={Math.round((examStats.completed / Math.max(examStats.total, 1)) * 100)}
                      className="h-1.5 bg-sky-100 dark:bg-white/10 [&>div]:bg-sky-500"
                    />
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-white/50">
                      {examStats.completed} of {examStats.total} chapters complete
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link
                      to="/exams/$courseId/$chapterId"
                      params={{
                        courseId: next.course.id,
                        chapterId: next.chapter.id,
                      }}
                      className="inline-block bg-gradient-to-r from-sky-500 to-blue-600 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl font-bold text-white text-sm hover:brightness-110 transition-all shadow-md shadow-sky-500/25"
                    >
                      {nextIncomplete ? "Start Exam Now" : "Retake Chapter"}
                    </Link>
                    <Link
                      to="/library"
                      className="inline-block rounded-xl border border-sky-200 dark:border-white/20 bg-white dark:bg-white/10 px-5 sm:px-6 py-2.5 sm:py-3 text-sm font-semibold text-sky-900 dark:text-white hover:bg-sky-50 dark:hover:bg-white/15 transition"
                    >
                      Open Library
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold mt-4 text-slate-900 dark:text-white">
                    All chapters complete!
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2 mb-8">
                    Retake any chapter to improve your score.
                  </p>
                  <Link
                    to="/exams"
                    className="inline-block bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 rounded-xl font-bold text-white text-sm hover:brightness-110 transition-all"
                  >
                    Browse Courses
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Reading reward */}
          <div className="min-w-0 rounded-2xl bg-white dark:bg-slate-900 p-4 sm:p-6 border border-slate-100 dark:border-slate-800">
            <ReadingRewardCard reading={reading} compact />
          </div>

          {/* AI Study Sets Hub */}
          <div className="min-w-0 lg:col-span-3 rounded-2xl bg-gradient-to-r from-white via-sky-50/95 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] p-4 sm:p-6 text-slate-900 dark:text-white border border-sky-200/90 dark:border-slate-800 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                  <Sparkles className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                      AI Study Sets
                    </h3>
                    <span className="rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                      NEW
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                    Upload documents, audio recordings, images, or paste links to generate 3D
                    flashcards, quizzes & cheat sheets.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to="/ai-study"
                  className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-xs font-bold text-white hover:brightness-110 transition shadow-xs"
                >
                  Create Study Set +
                </Link>
                <Link
                  to="/ai-study"
                  className="rounded-xl border border-sky-200 dark:border-white/20 bg-white dark:bg-white/10 px-3 py-2 text-xs font-semibold text-sky-900 dark:text-white hover:bg-sky-50 dark:hover:bg-white/15 transition"
                >
                  View Library →
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {studySets.slice(0, 3).map((st) => (
                <Link
                  key={st.id}
                  to="/ai-study"
                  search={{ set: st.id, tab: "notes" }}
                  className="min-w-0 block rounded-xl bg-white/90 dark:bg-white/5 p-3.5 border border-sky-200/80 dark:border-white/10 hover:border-sky-400 dark:hover:border-sky-400/50 hover:bg-white dark:hover:bg-white/10 transition group"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-white/60 mb-1">
                    <span className="font-mono text-sky-600 dark:text-sky-300 font-bold truncate">
                      {st.courseCode || st.subject}
                    </span>
                    <span className="shrink-0">{st.flashcards.length} cards</span>
                  </div>
                  <p className="font-semibold text-xs text-slate-900 dark:text-white truncate group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                    {st.title}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-white/50">
                    <span>Mastery: {st.progress.overallPct}%</span>
                    <span className="shrink-0 text-sky-600 dark:text-sky-300 font-bold group-hover:translate-x-0.5 transition-transform">
                      Practice →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Academic Certificates & Honors Showcase */}
          <div className="min-w-0 lg:col-span-3 rounded-2xl bg-gradient-to-br from-white via-sky-50/90 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] p-4 sm:p-6 text-slate-900 dark:text-white border border-sky-200/90 dark:border-slate-800 shadow-lg relative overflow-hidden">
            <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-sky-300/20 dark:bg-sky-400/15 blur-3xl" />
            <div className="pointer-events-none absolute -left-16 -bottom-16 size-56 rounded-full bg-blue-300/20 dark:bg-blue-600/15 blur-2xl" />

            <div className="relative min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 dark:border-sky-400/35 bg-white/90 dark:bg-sky-400/15 px-3 py-0.5 text-xs font-bold text-sky-700 dark:text-sky-300 backdrop-blur-md">
                    <GraduationCap className="size-3.5 shrink-0" />
                    <span>Study2Earn Credentials</span>
                  </div>
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Academic Certificates & Honors
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl break-words">
                    Earn Study2Earn achievement certificates for your study hours, chapter mastery,
                    and question milestones.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="rounded-xl border border-sky-200/80 dark:border-white/10 bg-white/90 dark:bg-white/5 px-3 py-1.5 backdrop-blur-md text-center">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                      Claimed
                    </span>
                    <p className="font-serif text-lg font-black text-emerald-600 dark:text-emerald-400 leading-tight">
                      {certsSummary.claimedCount} / {certsSummary.list.length}
                    </p>
                  </div>
                  {certsSummary.readyCount > 0 && (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-400/40 bg-amber-50 dark:bg-amber-400/15 px-3 py-1.5 backdrop-blur-md text-center animate-pulse">
                      <span className="text-[10px] text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider">
                        Ready to Claim
                      </span>
                      <p className="font-serif text-lg font-black text-amber-700 dark:text-brand-gold leading-tight">
                        {certsSummary.readyCount} Available
                      </p>
                    </div>
                  )}
                  <Link
                    to="/certificates"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-xs font-bold text-white hover:brightness-110 shadow-md transition"
                  >
                    <FileCheck2 className="size-4" />
                    <span>All Certificates →</span>
                  </Link>
                </div>
              </div>

              {/* 3 Featured Certificate Teaser Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {certsSummary.list.slice(0, 3).map((cert) => (
                  <Link
                    key={cert.id}
                    to="/certificates"
                    className="min-w-0 group relative flex flex-col justify-between rounded-xl bg-white/90 dark:bg-white/5 p-4 border border-sky-200/80 dark:border-white/10 hover:border-sky-400 dark:hover:border-sky-400/60 hover:bg-white dark:hover:bg-white/10 transition-all duration-200"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-300 truncate">
                          {cert.tier}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold",
                            cert.claimed
                              ? "bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30"
                              : cert.unlocked
                                ? "bg-amber-50 dark:bg-amber-400/20 text-amber-700 dark:text-brand-gold border border-amber-200 dark:border-amber-400/30 animate-pulse"
                                : "bg-sky-50 dark:bg-white/10 text-slate-500 dark:text-slate-400",
                          )}
                        >
                          {cert.claimed
                            ? "✓ Claimed"
                            : cert.unlocked
                              ? `Ready (+${cert.rewardXp} XP)`
                              : `${cert.pct}%`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 mb-2 min-w-0">
                        <div
                          className="size-8 rounded-lg grid place-items-center shrink-0 border"
                          style={{
                            backgroundColor: `${cert.themeColor.primary}80`,
                            borderColor: cert.themeColor.accent,
                          }}
                        >
                          <Award className="size-4" style={{ color: cert.themeColor.accent }} />
                        </div>
                        <p className="min-w-0 font-serif text-xs font-bold text-slate-900 dark:text-white line-clamp-1 group-hover:text-brand-gold transition-colors">
                          {cert.title}
                        </p>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mb-2">
                        {cert.requirement.label}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-sky-200/70 dark:border-white/10">
                      <Progress
                        value={cert.pct}
                        className="h-1.5 bg-sky-100 dark:bg-white/10 [&>div]:bg-gradient-to-r [&>div]:from-amber-400 [&>div]:to-brand-gold"
                      />
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {cert.metCount}/{cert.totalCriteria} criteria met
                        </span>
                        <span className="shrink-0 font-mono font-bold text-brand-gold">
                          {cert.pct}%
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Continue reading */}
          <ContinueReadingShelf
            readingBooks={readingBooks}
            hasInProgress={continueBooks.length > 0}
          />

          {/* Leaderboard snapshot */}
          <div className="min-w-0 rounded-2xl bg-white p-4 sm:p-6 border border-slate-100">
            <div className="flex items-center justify-between gap-2 mb-6">
              <h3 className="font-serif text-xl font-bold text-brand-navy">Your ranking</h3>
              <Link
                to="/leaderboard"
                className="shrink-0 text-sm font-medium text-brand-navy hover:underline decoration-brand-gold underline-offset-2"
              >
                View
              </Link>
            </div>
            <div className="space-y-3">
              {boardTop3.length === 0 && (
                <p className="text-xs text-slate-500">
                  {weekly.loading
                    ? "Loading the rankings…"
                    : "Nobody is ranked yet this week. Finish a mock exam or read to join."}
                </p>
              )}
              {boardTop3.map((s) => (
                <div
                  key={`${s.id || s.name}-${s.rank}`}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <span
                      className={cn(
                        "font-bold text-xs w-5 shrink-0 text-center",
                        s.rank === 1 ? "text-brand-gold" : "text-slate-400",
                      )}
                    >
                      {String(s.rank).padStart(2, "0")}
                    </span>
                    <ProfileFrameAvatar
                      initials={s.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)}
                      avatarUrl={resolveMediaUrl(s.avatarUrl)}
                      frameId={s.isYou ? equippedFrame : undefined}
                      size="xs"
                      className="shrink-0"
                      equipped={s.isYou && !!equippedFrame}
                    />
                    <span className="font-medium text-xs truncate">
                      {s.name.split(" ")[0]}
                      {s.name.split(" ")[1] ? ` ${s.name.split(" ")[1][0]}.` : ""}
                      {s.isYou && (
                        <span className="ml-1 text-[9px] font-bold text-brand-gold bg-brand-gold/10 px-1 py-0.5 rounded">
                          You
                        </span>
                      )}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-slate-500 shrink-0">
                    {s.xp.toLocaleString()} <span className="text-[10px] text-slate-400">XP</span>
                  </span>
                </div>
              ))}
              {myRank && !boardTop3.some((s) => s.isYou || s.id === user?.id) ? (
                <div className="flex items-center justify-between gap-2 text-sm pt-3 border-t border-slate-100 bg-brand-gold/5 sm:-mx-2 px-2 py-2 rounded-lg">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <span className="font-bold text-xs w-5 shrink-0 text-center text-brand-gold">
                      {String(myRank.rank).padStart(2, "0")}
                    </span>
                    <ProfileFrameAvatar
                      initials={
                        user?.name
                          ? user.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)
                          : "ST"
                      }
                      avatarUrl={resolveMediaUrl(user?.avatarUrl)}
                      frameId={equippedFrame}
                      size="xs"
                      className="shrink-0"
                      equipped={!!equippedFrame}
                    />
                    <span className="font-bold text-brand-navy text-xs truncate">You</span>
                  </div>
                  <span className="text-xs font-mono text-brand-navy font-bold shrink-0">
                    {myRank.xp.toLocaleString()}{" "}
                    <span className="text-[10px] text-brand-gold">XP</span>
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Mistake Notebook Banner */}
          <div className="min-w-0 lg:col-span-3 rounded-2xl bg-gradient-to-r from-rose-50 via-amber-50/60 to-white dark:from-rose-950/35 dark:via-slate-900 dark:to-slate-950 border border-rose-200/90 dark:border-rose-500/30 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30">
                <AlertCircle className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif font-bold text-base text-rose-950 dark:text-rose-200">
                    {unresolvedCount > 0
                      ? `Mistake Notebook: ${unresolvedCount} Question${unresolvedCount !== 1 ? "s" : ""} to Master`
                      : "Mistake Notebook: 100% Cleared"}
                  </h3>
                  {unresolvedCount > 0 ? (
                    <span className="rounded-full bg-rose-600 text-white px-2 py-0.5 text-[10px] font-bold">
                      {unresolvedCount} to fix
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 text-[10px] font-bold">
                      Mastered ✨
                    </span>
                  )}
                </div>
                <p className="text-xs text-rose-900/80 mt-1 max-w-2xl break-words">
                  {unresolvedCount > 0
                    ? "Questions missed in recent Exit Exam mock sessions are preserved here with comprehensive answer explanations. Re-practice them to turn weak points into full marks."
                    : "No unresolved mistakes found. Every question from your completed mock exams has been reviewed and solved!"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/exams/mistakes"
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-5 py-2.5 text-xs font-bold transition shadow-xs"
              >
                <RotateCcw className="size-3.5" />
                <span>
                  {unresolvedCount > 0
                    ? `Practice Mistakes (${unresolvedCount}) →`
                    : "Open Mistake Log →"}
                </span>
              </Link>
            </div>
          </div>

          {/* Exam history */}
          <div className="min-w-0 lg:col-span-3 rounded-2xl bg-white p-4 sm:p-6 border border-slate-100">
            <div className="flex items-center justify-between gap-2 mb-6">
              <h3 className="font-serif text-xl font-bold text-brand-navy">Recent exams</h3>
              <Link
                to="/exams"
                className="shrink-0 text-sm font-medium text-brand-navy hover:underline decoration-brand-gold underline-offset-2"
              >
                All courses
              </Link>
            </div>
            {displayHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <BookMarked className="size-8 text-slate-200 mb-3" />
                <p className="text-sm text-slate-400">No exams yet</p>
                <Link
                  to="/exams"
                  className="mt-3 text-xs font-semibold text-brand-navy hover:underline"
                >
                  Start your first mock exam →
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto max-w-full">
                <table className="w-full min-w-[540px] text-sm">
                  <thead>
                    <tr className="text-left text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                      <th className="py-3">Exam</th>
                      <th className="py-3">Date</th>
                      <th className="py-3">Score</th>
                      <th className="py-3 text-right">XP Earned</th>
                      <th className="py-3 text-right">Mistake Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayHistory.map((e, i) => (
                      <tr
                        key={e.key}
                        className={cn(
                          "border-b border-slate-50 last:border-0 transition-colors hover:bg-slate-50/60",
                          i % 2 === 1 && "bg-slate-50/40",
                        )}
                      >
                        <td className="py-4 font-medium">
                          <div className="flex items-center gap-2">
                            <ClipboardList className="size-3.5 text-slate-400 shrink-0" />
                            <span className="truncate max-w-[220px]">{e.title}</span>
                          </div>
                        </td>
                        <td className="py-4 text-slate-500">{e.date}</td>
                        <td className="py-4">
                          <span
                            className={cn(
                              "inline-block px-2 py-0.5 rounded text-xs font-bold",
                              scoreStyle(e.score),
                            )}
                          >
                            {e.score}%
                          </span>
                        </td>
                        <td className="py-4 text-right font-mono font-bold text-brand-gold">
                          +{e.xp}
                        </td>
                        <td className="py-4 text-right">
                          {e.score < 100 ? (
                            <Link
                              to="/exams/mistakes"
                              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline"
                            >
                              <span>Practice</span>
                              <ArrowRight className="size-3" />
                            </Link>
                          ) : (
                            <span className="text-xs font-bold text-emerald-600">✓ Perfect</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

/** Horizontally scrollable bookshelf for Continue reading / Popular books. */
function ContinueReadingShelf({
  readingBooks,
  hasInProgress,
}: {
  readingBooks: LibraryBook[];
  hasInProgress: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => ro.disconnect();
  }, [readingBooks.length, updateScrollState]);

  const scrollShelf = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = Math.max(200, Math.round(el.clientWidth * 0.75));
    el.scrollBy({ left: direction * distance, behavior: "smooth" });
  };

  return (
    <div className="min-w-0 lg:col-span-2 rounded-2xl bg-white p-4 sm:p-6 border border-slate-100">
      <div className="flex items-center justify-between gap-2 mb-5">
        <h3 className="font-serif text-xl font-bold text-brand-navy truncate">
          {hasInProgress ? "Continue reading" : "Popular books"}
        </h3>
        <div className="flex items-center gap-2 shrink-0">
          {(canScrollLeft || canScrollRight) && (
            <div className="flex items-center gap-1" role="group" aria-label="Scroll books">
              <button
                type="button"
                onClick={() => scrollShelf(-1)}
                disabled={!canScrollLeft}
                aria-label="Scroll books left"
                className="inline-flex size-7 sm:size-8 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollShelf(1)}
                disabled={!canScrollRight}
                aria-label="Scroll books right"
                className="inline-flex size-7 sm:size-8 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          )}
          <Link
            to="/library"
            className="shrink-0 text-sm font-medium text-brand-navy hover:underline decoration-brand-gold underline-offset-2"
          >
            All books
          </Link>
        </div>
      </div>
      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        data-testid="continue-reading-scroll"
        className="flex gap-3 sm:gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory touch-scroll max-sm:scrollbar-none sm:[scrollbar-width:thin] sm:[&::-webkit-scrollbar]:h-1.5 sm:[&::-webkit-scrollbar-track]:rounded-full sm:[&::-webkit-scrollbar-track]:bg-slate-100 dark:sm:[&::-webkit-scrollbar-track]:bg-slate-800 sm:[&::-webkit-scrollbar-thumb]:rounded-full sm:[&::-webkit-scrollbar-thumb]:bg-slate-300/80 dark:sm:[&::-webkit-scrollbar-thumb]:bg-slate-600/80 py-2 -my-2 pb-3 px-0.5 -mx-0.5"
      >
        {readingBooks.map((b) => (
          <Link
            key={b.id}
            to="/library/read/$bookId"
            params={{ bookId: b.id }}
            className="min-w-0 shrink-0 snap-start w-[44%] min-[480px]:w-[31%] md:w-[22.5%] group"
          >
            <div className="mb-3 overflow-hidden rounded-lg transition-transform duration-200 group-hover:scale-105">
              <BookCover short={b.short} id={b.id} name={b.name} coverUrl={b.coverUrl} />
            </div>
            <h4 className="text-xs font-bold leading-tight line-clamp-2 group-hover:text-brand-navy transition-colors">
              {b.name}
            </h4>
            <Progress value={b.progress} className="mt-2 h-1 [&>div]:bg-brand-gold" />
            <p className="mt-1 text-[10px] text-slate-500">
              {b.progress > 0 ? `${b.progress}% read` : hasInProgress ? "Up next · 0%" : "0% read"}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
