import { useLiveRates } from "@/hooks/use-live-rates";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock3,
  Copy,
  Crown,
  Filter,
  Flame,
  Gem,
  GraduationCap,
  Medal,
  Megaphone,
  PauseCircle,
  RefreshCw,
  Search,
  Share2,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { ComingSoonGate } from "@/components/coming-soon-gate";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { RequireAuthClient } from "@/components/require-auth-client";
import { BackToTop, SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { useFrames } from "@/hooks/use-frames";
import { useHallOfFame, useLeaderboard, useUniversityBoard } from "@/hooks/use-leaderboard";
import { isAnnouncementActive } from "@/lib/leaderboard-config";
import { PRIZE_ICON_MAP, PRIZE_TINT_MAP, isExamplePrizes } from "@/lib/leaderboard-prizes-store";
import { getEthiopianYear } from "@/lib/ethiopian-calendar";
import { periodBounds, type LeaderboardCadence } from "@/lib/leaderboard-period";
import type { LeaderboardStudent, UniversityStudent } from "@/lib/leaderboard-store";
import { getUniversityLogo } from "@/lib/platform/university-logo";
import { resolveMediaUrl } from "@/lib/media-store";
import { cn } from "@/lib/utils";
import { buildSeoHead, buildBreadcrumbSchema, JsonLd } from "@/lib/seo-metadata";

export const Route = createFileRoute("/leaderboard")({
  head: () =>
    buildSeoHead({
      title: "National Leaderboard & University Rankings — Study2Earn",
      description:
        "Rankings of Study2Earn students by XP and reading time, overall and by university.",
      path: "/leaderboard",
      keywords:
        "Ethiopian university leaderboard, national scholar ranking ethiopia, AAU ranking, ASTU ranking, Jimma University student leaderboard",
    }),
  component: LeaderboardPage,
});

type Tab = "weekly" | "monthly" | "yearly" | "university";

const TABS: {
  id: Tab;
  label: string;
  icon: React.ElementType;
  description: string;
  cadence: string;
}[] = [
  {
    id: "weekly",
    label: "Weekly Sprint",
    icon: Clock3,
    description: "Current week's highest study hours & XP",
    cadence: "Resets Monday 00:00 EAT (Sunday midnight)",
  },
  {
    id: "monthly",
    label: "Monthly Season",
    icon: CalendarDays,
    description: "Monthly academic championship standings",
    cadence: "Resets at the end of the month",
  },
  {
    id: "yearly",
    label: "Annual Scholars",
    icon: Calendar,
    description: "National annual scholarship & grand prize race",
    cadence: `Academic year ${getEthiopianYear()} E.C.`,
  },
  {
    id: "university",
    label: "By University",
    icon: Building2,
    description: "Inter-university competition across Ethiopia",
    cadence: "This academic year, by university",
  },
];

function plural(n: number, singular: string, pluralWord = `${singular}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? singular : pluralWord}`;
}

function uniShort(uni: string): string {
  return uni ? uni.replace(" University", "") : "University not set";
}

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

type RankTier = "diamond" | "platinum" | "gold" | "silver";

const TIER_STYLES: Record<
  RankTier,
  { label: string; icon: typeof Gem; badge: string; pill: string; border: string }
> = {
  diamond: {
    label: "Diamond Scholar",
    icon: Gem,
    badge: "bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-md shadow-cyan-500/30",
    pill: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300",
    border: "border-cyan-400",
  },
  platinum: {
    label: "Platinum Scholar",
    icon: Award,
    badge:
      "bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 text-slate-800 shadow-md shadow-slate-300/30",
    pill: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200",
    border: "border-slate-300",
  },
  gold: {
    label: "Gold Scholar",
    icon: Medal,
    badge:
      "bg-gradient-to-br from-amber-400 via-brand-gold to-amber-600 text-slate-950 shadow-md shadow-amber-500/30",
    pill: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300",
    border: "border-amber-400",
  },
  silver: {
    label: "Silver Scholar",
    icon: Shield,
    badge: "bg-gradient-to-br from-slate-100 to-slate-200 text-slate-600 border border-slate-300",
    pill: "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-400",
    border: "border-slate-200",
  },
};

function getRankTier(rank: number): RankTier {
  if (rank === 1) return "diamond";
  if (rank <= 3) return "platinum";
  if (rank <= 6) return "gold";
  return "silver";
}

function useCadenceCountdown(cadence: Tab) {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  }>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  useEffect(() => {
    function updateCountdown() {
      const now = new Date();
      const period = cadence === "university" ? "yearly" : cadence;
      const diff = Math.max(0, periodBounds(period, now).end.getTime() - now.getTime());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);
      setTimeLeft({ days, hours, minutes, seconds });
    }

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [cadence]);

  return timeLeft;
}

/** The university's own logo on a white tile; a building icon only if there is none. */
function UniLogo({ name, className }: { name: string | null; className?: string }) {
  const src = getUniversityLogo({ name });
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-white p-1 shadow-xs",
        className,
      )}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={`${name} logo`}
          onError={() => setFailed(true)}
          className="size-full object-contain"
        />
      ) : (
        <Building2 className="size-1/2 text-slate-500" />
      )}
    </div>
  );
}

function RankBadge({
  rank,
  className,
  showIcon = true,
}: {
  rank: number;
  className?: string;
  showIcon?: boolean;
}) {
  const tier = TIER_STYLES[getRankTier(rank)];
  const Icon = tier.icon;
  return (
    <div className={cn("flex items-center gap-1.5 shrink-0", className)}>
      <span
        className={cn(
          "flex size-8 sm:size-9 items-center justify-center rounded-xl font-mono font-bold text-xs sm:text-sm tracking-tight",
          tier.badge,
        )}
      >
        {String(rank).padStart(2, "0")}
      </span>
      {showIcon && (
        <span className="hidden sm:block" title={`${tier.label}`}>
          <Icon className="size-3.5 text-slate-400" />
        </span>
      )}
    </div>
  );
}

function LeaderboardPage() {
  return (
    <ComingSoonGate pageKey="leaderboard">
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col selection:bg-brand-gold/30">
        <JsonLd
          data={buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Leaderboard", path: "/leaderboard" },
          ])}
        />
        <SiteHeader />
        <RequireAuthClient redirectTo="/leaderboard">
          <LeaderboardContent />
        </RequireAuthClient>
        <SiteFooter />
        <BackToTop />
      </div>
    </ComingSoonGate>
  );
}

function LeaderboardContent() {
  const rates = useLiveRates();
  const { user } = useAuth();
  const { equipped: equippedFrame } = useFrames();

  const [activeTab, setActiveTab] = useState<Tab>("weekly");
  const [selectedUniversity, setSelectedUniversity] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterUniversity, setFilterUniversity] = useState("All Universities");
  const [filterTrack, setFilterTrack] = useState("all");
  const [quickFilter, setQuickFilter] = useState<"all" | "top10" | "myUni">("all");
  const [showPrizes, setShowPrizes] = useState(true);

  // Interactive Student Profile Modal
  const [inspectedStudent, setInspectedStudent] = useState<
    LeaderboardStudent | UniversityStudent | null
  >(null);

  const countdown = useCadenceCountdown(activeTab);

  function selectUniversity(name: string | null) {
    setSelectedUniversity(name);
    setSearchQuery("");
  }

  const isUniversity = activeTab === "university";
  const [uniPeriod, setUniPeriod] = useState<LeaderboardCadence>("yearly");
  const [uniSortBy, setUniSortBy] = useState<"totalXp" | "avgXp">("totalXp");
  const period: LeaderboardCadence = isUniversity ? uniPeriod : activeTab;
  const board = useLeaderboard(period);
  const cfg = board.config;
  const prizesConfig = cfg.prizes;
  const hallOfFame = useHallOfFame(cfg.hallOfFameEnabled);

  const visibleTabs = useMemo(
    () => TABS.filter((t) => cfg.visiblePeriods[t.id] !== false),
    [cfg.visiblePeriods],
  );

  // If the currently selected tab is disabled by admin, switch to the first visible tab.
  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
      setSelectedUniversity(null);
      setSearchQuery("");
    }
  }, [visibleTabs, activeTab]);

  const universityOptions = useMemo(() => {
    const names = new Set<string>(board.allUniversities);
    if (filterUniversity !== "All Universities") names.add(filterUniversity);
    return ["All Universities", ...[...names].sort((a, b) => a.localeCompare(b))];
  }, [board.allUniversities, filterUniversity]);

  const rawStudentData = useMemo(
    () => (isUniversity ? [] : board.students),
    [isUniversity, board.students],
  );
  const uniData = useMemo(() => {
    if (!isUniversity) return [];
    const list = [...board.universities];
    if (uniSortBy === "avgXp") {
      list.sort(
        (a, b) => b.avgXp - a.avgXp || b.totalXp - a.totalXp || a.name.localeCompare(b.name),
      );
      return list.map((u, i) => ({ ...u, rank: i + 1 }));
    }
    return list;
  }, [isUniversity, board.universities, uniSortBy]);

  const uniBoard = useUniversityBoard(period, selectedUniversity);
  const uniStudents = uniBoard.students;
  const uniInfo = uniData.find((u) => u.name === selectedUniversity);
  const myUniLower = (user?.university ?? "").trim().toLowerCase();

  // Filter student dataset based on search, university dropdown, quick filter, and track
  const studentData = useMemo(() => {
    if (isUniversity) return [];
    return rawStudentData.filter((s) => {
      if (quickFilter === "top10" && s.rank > 10) return false;
      if (quickFilter === "myUni" && myUniLower && s.uni.trim().toLowerCase() !== myUniLower)
        return false;
      if (
        filterUniversity !== "All Universities" &&
        s.uni.trim().toLowerCase() !== filterUniversity.trim().toLowerCase()
      )
        return false;
      if (filterTrack !== "all") {
        const d = (s.department || "").toLowerCase();
        if (
          filterTrack === "tech" &&
          !d.includes("computer") &&
          !d.includes("software") &&
          !d.includes("eng")
        )
          return false;
        if (
          filterTrack === "med" &&
          !d.includes("med") &&
          !d.includes("health") &&
          !d.includes("pharm")
        )
          return false;
        if (
          filterTrack === "natural" &&
          !d.includes("phys") &&
          !d.includes("chem") &&
          !d.includes("bio") &&
          !d.includes("math")
        )
          return false;
        if (
          filterTrack === "business" &&
          !d.includes("econ") &&
          !d.includes("mgmt") &&
          !d.includes("acc") &&
          !d.includes("biz")
        )
          return false;
      }
      return true;
    });
  }, [rawStudentData, filterUniversity, filterTrack, quickFilter, myUniLower, isUniversity]);

  // Hide the "#1 National Champion" podium whenever any narrowing filter/search is active.
  const [first, second, third] = studentData;
  const [firstUni, secondUni, thirdUni] = uniData;
  const myEntry = board.me;
  const myXp = board.me?.xp ?? 0;

  const tabInfo = visibleTabs.find((t) => t.id === activeTab) ?? TABS[0];

  const query = searchQuery.trim().toLowerCase();
  const hasNarrowingFilter =
    Boolean(query) ||
    filterUniversity !== "All Universities" ||
    filterTrack !== "all" ||
    quickFilter !== "all";
  const showStudentPodium =
    !isUniversity && !hasNarrowingFilter && Boolean(first && second && third);
  const rest = showStudentPodium ? studentData.slice(3) : studentData;
  const filteredRest = query
    ? studentData.filter(
        (s) =>
          s.name.toLowerCase().includes(query) ||
          s.uni.toLowerCase().includes(query) ||
          (s.department && s.department.toLowerCase().includes(query)),
      )
    : rest;
  const filteredUniData = query
    ? uniData.filter(
        (u) => u.name.toLowerCase().includes(query) || u.city.toLowerCase().includes(query),
      )
    : uniData;
  const filteredUniStudents = query
    ? uniStudents.filter(
        (s) =>
          s.name.toLowerCase().includes(query) ||
          (s.department ?? "").toLowerCase().includes(query),
      )
    : uniStudents;

  // Calculate Next Rank Gap against the unfiltered national rankings so filters never hide your target.
  const nextTargetRank = useMemo(() => {
    if (!myEntry || myEntry.rank <= 1) return null;
    const higherIndex = rawStudentData.findIndex((s) => s.rank === myEntry.rank - 1);
    if (higherIndex >= 0) {
      const target = rawStudentData[higherIndex];
      const gap = Math.max(0, target.xp - myXp);
      return { targetName: target.name, targetRank: target.rank, xpGap: gap };
    }
    return null;
  }, [myEntry, rawStudentData, myXp]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setFilterUniversity("All Universities");
    setFilterTrack("all");
    setQuickFilter("all");
  };

  const handleScrollToMyRank = () => {
    if (!myEntry) {
      toast.info(
        "You are currently unranked for this period. Complete quizzes and readings to appear!",
      );
      return;
    }
    const row = document.getElementById(`scholar-row-${myEntry.rank}`);
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      row.classList.add("ring-2", "ring-brand-gold", "shadow-md");
      setTimeout(() => {
        row.classList.remove("ring-2", "ring-brand-gold", "shadow-md");
      }, 2500);
    } else {
      handleResetFilters();
      setTimeout(() => {
        const resetRow = document.getElementById(`scholar-row-${myEntry.rank}`);
        resetRow?.scrollIntoView({ behavior: "smooth", block: "center" });
        resetRow?.classList.add("ring-2", "ring-brand-gold", "shadow-md");
        setTimeout(() => {
          resetRow?.classList.remove("ring-2", "ring-brand-gold", "shadow-md");
        }, 2500);
      }, 150);
    }
  };

  const handleShareRank = () => {
    const text = myEntry
      ? `I'm ranked #${myEntry.rank} on Study2Earn with ${myXp.toLocaleString()} XP! See the student leaderboard: ${window.location.href}`
      : `Join me on the Study2Earn student leaderboard: ${window.location.href}`;
    navigator.clipboard.writeText(text);
    toast.success("Leaderboard link & your rank copied to clipboard!", {
      description: "Share on Telegram or WhatsApp with your classmates.",
    });
  };

  if (!board.loading && !board.failed && (!board.enabled || visibleTabs.length === 0)) {
    return (
      <main className="flex-1 px-4 py-20">
        <div className="mx-auto max-w-lg rounded-3xl border border-amber-400/40 bg-white dark:bg-slate-900/90 p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <PauseCircle className="size-7" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
            Leaderboard Temporarily Paused
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {cfg.maintenanceMessage}
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => void board.refetch()}>
              <RefreshCw className="size-3.5 mr-1.5" />
              Check again
            </Button>
            <Link to="/dashboard">
              <Button size="sm">Back to Dashboard</Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const titleWords = cfg.seasonTitle.trim().split(/\s+/);
  const titleLead = titleWords.length > 2 ? titleWords.slice(0, -2).join(" ") : "";
  const titleAccent = titleWords.length > 2 ? titleWords.slice(-2).join(" ") : cfg.seasonTitle;

  return (
    <main className="flex-1 pb-16">
      {/* ── Luminous White-Blue Hero Banner ── */}
      <div className="relative overflow-hidden bg-gradient-to-b from-white via-sky-50/90 to-blue-100/75 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] text-slate-900 dark:text-white border-b border-sky-200/80 dark:border-slate-800 selection:bg-sky-400/30">
        {/* Subtle geometric blueprint grid & ambient illumination */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0ea5e910_1px,transparent_1px),linear-gradient(to_bottom,#0ea5e910_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,#38bdf80f_1px,transparent_1px),linear-gradient(to_bottom,#38bdf80f_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_15%,#000_60%,transparent_100%)] pointer-events-none" />

        {/* Multi-layered radiant auras */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[850px] h-[380px] bg-gradient-to-b from-sky-300/20 via-blue-300/10 to-transparent dark:from-sky-500/20 dark:via-blue-500/10 dark:to-transparent blur-[140px] pointer-events-none" />
        <div className="absolute -top-16 left-1/4 w-80 h-80 bg-sky-300/20 dark:bg-sky-400/15 blur-[120px] pointer-events-none" />
        <div className="absolute -top-16 right-1/4 w-80 h-80 bg-blue-300/20 dark:bg-cyan-400/10 blur-[120px] pointer-events-none" />

        {/* Ambient floating decorative badge */}
        <div className="hidden xl:flex absolute top-12 right-8 items-center gap-2.5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-white/5 px-4 py-2 text-xs backdrop-blur-md shadow-xs pointer-events-none text-slate-700 dark:text-slate-300">
          <Sparkles className="size-3.5 text-amber-500 dark:text-amber-400" />
          <span>Ranked by XP from exams and reading</span>
        </div>

        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 pt-8 pb-10 sm:pt-10 sm:pb-12 text-center">
          {/* League Crest Pill */}
          <div className="inline-flex items-center gap-2.5 rounded-full border border-amber-400/50 bg-amber-500/10 dark:bg-gradient-to-r dark:from-amber-500/20 dark:via-yellow-400/10 dark:to-amber-500/20 px-4 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 shadow-xs dark:shadow-[0_0_30px_rgba(245,158,11,0.25)] backdrop-blur-md mb-5 hover:scale-105 transition-all duration-300 cursor-default">
            <span className="relative flex size-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full size-2 bg-emerald-500"></span>
            </span>
            <Trophy className="size-3.5 text-amber-500 dark:text-amber-400 animate-pulse" />
            <span className="uppercase tracking-widest text-[11px] font-black text-amber-800 dark:text-amber-200">
              Study2Earn league · {getEthiopianYear()} E.C.
            </span>
            <Sparkles className="size-3 text-amber-500 dark:text-yellow-300" />
          </div>

          {/* Hero Headline */}
          <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 dark:text-white leading-[1.1] max-w-4xl mx-auto">
            {titleLead && (
              <>
                <span className="text-slate-900 dark:text-slate-100">{titleLead}</span>{" "}
              </>
            )}
            <span className="bg-gradient-to-r from-amber-600 via-brand-gold to-amber-700 dark:from-amber-200 dark:via-yellow-300 dark:to-amber-500 bg-clip-text text-transparent">
              {titleAccent}
            </span>
          </h1>

          <p className="mt-3.5 text-sm sm:text-base text-slate-600 dark:text-slate-300/90 max-w-2xl mx-auto leading-relaxed font-normal">
            {cfg.seasonSubtitle}
          </p>

          {!board.enabled && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-rose-400/50 bg-rose-500/10 px-4 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <PauseCircle className="size-3.5" />
              <span>Admin preview: leaderboard is currently paused for students.</span>
            </div>
          )}

          {/* Tournament Live Countdown HUD */}
          {activeTab !== "university" && (
            <div className="mt-6 inline-flex flex-col sm:flex-row items-center gap-2.5 sm:gap-4 rounded-2xl border border-slate-200 dark:border-amber-400/30 bg-white/95 dark:bg-slate-900/85 px-4 py-2.5 sm:px-5 sm:py-2.5 shadow-xs dark:shadow-[0_0_35px_rgba(245,158,11,0.18)] backdrop-blur-xl">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 text-xs font-bold uppercase tracking-wider">
                <Clock3 className="size-4 text-amber-500 dark:text-amber-400 animate-pulse" />
                <span>{tabInfo.label} Ends In:</span>
              </div>

              {/* Digital LED Blocks */}
              <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                <div className="flex flex-col items-center">
                  <span className="min-w-9 text-center rounded-lg bg-slate-100 dark:bg-white/10 px-2 py-1 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-amber-200">
                    {countdown.days}
                  </span>
                  <span className="text-[9px] font-sans text-slate-500 dark:text-slate-400 uppercase tracking-tighter mt-0.5">
                    days
                  </span>
                </div>
                <span className="text-amber-500 dark:text-amber-400 font-bold -mt-3.5">:</span>
                <div className="flex flex-col items-center">
                  <span className="min-w-9 text-center rounded-lg bg-slate-100 dark:bg-white/10 px-2 py-1 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-amber-200">
                    {String(countdown.hours).padStart(2, "0")}
                  </span>
                  <span className="text-[9px] font-sans text-slate-500 dark:text-slate-400 uppercase tracking-tighter mt-0.5">
                    hrs
                  </span>
                </div>
                <span className="text-amber-500 dark:text-amber-400 font-bold -mt-3.5">:</span>
                <div className="flex flex-col items-center">
                  <span className="min-w-9 text-center rounded-lg bg-slate-100 dark:bg-white/10 px-2 py-1 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-amber-200">
                    {String(countdown.minutes).padStart(2, "0")}
                  </span>
                  <span className="text-[9px] font-sans text-slate-500 dark:text-slate-400 uppercase tracking-tighter mt-0.5">
                    min
                  </span>
                </div>
                <span className="text-amber-500 dark:text-amber-400 font-bold -mt-3.5">:</span>
                <div className="flex flex-col items-center">
                  <span className="min-w-9 text-center rounded-lg bg-amber-50 dark:bg-amber-500/20 px-2 py-1 border border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-300">
                    {String(countdown.seconds).padStart(2, "0")}
                  </span>
                  <span className="text-[9px] font-sans text-amber-700 dark:text-amber-400/80 uppercase tracking-tighter mt-0.5">
                    sec
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {board.loading ? (
              <span>Loading the rankings…</span>
            ) : board.failed ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-1.5 text-rose-700 dark:text-rose-300">
                <AlertCircle className="size-3.5" />
                <span>Couldn&apos;t load the rankings.</span>
                <button
                  type="button"
                  onClick={() => void board.refetch()}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[11px] font-bold hover:bg-rose-700 transition cursor-pointer"
                >
                  <RefreshCw className="size-3" />
                  Retry
                </button>
              </div>
            ) : (
              <>
                <span>Ranked by XP earned in this period. Spending XP never lowers your rank.</span>
                <button
                  type="button"
                  onClick={() => void board.refetch()}
                  disabled={board.fetching}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-60"
                  title="Refresh live rankings"
                >
                  <RefreshCw className={cn("size-3", board.fetching && "animate-spin")} />
                  Refresh
                </button>
              </>
            )}
          </div>

          {/* ── Modern Segmented Tab Switcher ── */}
          <div className="mt-8 flex overflow-x-auto scrollbar-none touch-scroll gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 backdrop-blur-2xl max-w-full sm:max-w-fit mx-auto shadow-sm dark:shadow-2xl">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSearchQuery("");
                    setSelectedUniversity(null);
                  }}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-xl px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer active:scale-95",
                    active
                      ? "bg-brand-navy dark:bg-gradient-to-r dark:from-amber-500 dark:via-amber-400 dark:to-yellow-500 text-white dark:text-slate-950 font-bold shadow-xs dark:shadow-[0_0_25px_rgba(245,158,11,0.45)] ring-1 ring-brand-navy/10 dark:ring-yellow-300/60 scale-[1.02]"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0 transition-transform",
                      active ? "text-white dark:text-slate-950 scale-110" : "text-slate-400",
                    )}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ── 3D Hall of Champions Podium (Center Stage Spotlight) ── */}
          {showStudentPodium && (
            <div className="mt-8 pt-4 pb-2 relative">
              <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-amber-500/10 via-brand-navy/5 to-transparent blur-2xl pointer-events-none" />

              <div className="flex items-end justify-center gap-2.5 sm:gap-6 max-w-2xl mx-auto relative z-10">
                {/* 🥈 #2 Platinum Scholar */}
                <div
                  onClick={() => setInspectedStudent(second)}
                  className="flex flex-col items-center gap-1.5 flex-1 max-w-[125px] sm:max-w-[175px] cursor-pointer group transition-all duration-300 ease-out hover:-translate-y-2"
                >
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 px-2.5 py-0.5 rounded-full border border-slate-300 dark:border-slate-600 shadow-xs group-hover:border-slate-400 transition-colors inline-flex items-center gap-1">
                    <Medal className="size-3 text-slate-500 dark:text-slate-300" />
                    <span>#2 Platinum</span>
                  </span>

                  <div className="relative my-1 group-hover:scale-105 transition-transform duration-300">
                    <ProfileFrameAvatar
                      initials={initials(second.name)}
                      avatarUrl={resolveMediaUrl(second.avatarUrl)}
                      frameId={second.isYou ? equippedFrame : undefined}
                      size="md"
                      equipped={second.isYou && !!equippedFrame}
                    />
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-center text-slate-900 dark:text-white leading-tight truncate w-full group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                    {second.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 text-center truncate w-full">
                    {uniShort(second.uni)}
                  </p>
                  <div className="flex items-center gap-1 font-mono text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>{second.xp.toLocaleString()} XP</span>
                    {cfg.showReadingTime && (
                      <span className="text-slate-400 font-normal">· {second.hours}</span>
                    )}
                  </div>

                  {/* 2nd Pedestal */}
                  <div className="w-full h-24 sm:h-30 rounded-t-2xl bg-gradient-to-b from-slate-200 via-slate-100 to-slate-200/90 dark:from-slate-700/60 dark:via-slate-800/80 dark:to-slate-900 border border-slate-300 dark:border-slate-600/80 shadow-md flex flex-col items-center justify-center group-hover:border-slate-400 transition-all duration-300 relative overflow-hidden backdrop-blur-md">
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-slate-400 dark:via-slate-300 to-transparent opacity-70" />
                    <span className="text-3xl font-serif font-black text-slate-600 dark:text-slate-200 group-hover:scale-110 transition-transform">
                      2
                    </span>
                    <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Platinum
                    </span>
                  </div>
                </div>

                {/* 🥇 #1 Diamond National Champion */}
                <div
                  onClick={() => setInspectedStudent(first)}
                  className="flex flex-col items-center gap-1.5 flex-1 max-w-[145px] sm:max-w-[210px] cursor-pointer group transition-all duration-300 ease-out hover:-translate-y-2.5 z-10"
                >
                  <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-black text-slate-950 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-3 py-0.5 rounded-full shadow-sm dark:shadow-[0_0_20px_rgba(245,158,11,0.5)] border border-yellow-200 transition-all group-hover:scale-105">
                    <Crown className="size-3.5 text-slate-950 fill-slate-950 animate-bounce" />
                    <span>National Champion</span>
                  </div>

                  <div className="relative my-1 group-hover:scale-105 transition-transform duration-300">
                    <div className="absolute -inset-2 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 opacity-30 dark:opacity-40 blur-md group-hover:opacity-60 transition-opacity" />
                    <ProfileFrameAvatar
                      initials={initials(first.name)}
                      avatarUrl={resolveMediaUrl(first.avatarUrl)}
                      frameId={first.isYou ? equippedFrame || "golden-scholar" : "golden-scholar"}
                      size="lg"
                      equipped
                    />
                    <Sparkles className="absolute -top-2 -right-2 size-5 text-amber-500 dark:text-yellow-300 fill-yellow-200 animate-pulse pointer-events-none drop-shadow-md" />
                  </div>

                  <p className="text-xs sm:text-base font-extrabold text-center text-slate-900 dark:text-white leading-tight truncate w-full group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    {first.name}
                  </p>
                  <p className="text-[10px] sm:text-xs font-semibold text-amber-800 dark:text-amber-200/90 text-center truncate w-full">
                    {first.uni ? `🇪🇹 ${uniShort(first.uni)}` : "University not set"}
                  </p>
                  <div className="flex items-center gap-1 font-mono text-xs font-black text-amber-600 dark:text-amber-400">
                    <span>{first.xp.toLocaleString()} XP</span>
                    {cfg.showReadingTime && (
                      <span className="text-slate-500 dark:text-slate-300 font-normal">
                        · {first.hours}
                      </span>
                    )}
                  </div>

                  {/* 1st Pedestal */}
                  <div className="w-full h-36 sm:h-44 rounded-t-2xl bg-gradient-to-b from-amber-400/30 via-amber-300/20 to-amber-400/25 dark:from-amber-500/35 dark:via-amber-600/20 dark:to-slate-900 border-2 border-amber-400 shadow-md dark:shadow-[0_0_35px_rgba(245,158,11,0.3)] flex flex-col items-center justify-center group-hover:border-yellow-300 transition-all duration-300 relative overflow-hidden backdrop-blur-md">
                    <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-400 shadow-sm" />
                    <span className="text-4xl sm:text-5xl font-serif font-black text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform">
                      1
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-amber-800 dark:text-amber-300">
                      Diamond
                    </span>
                  </div>
                </div>

                {/* 🥉 #3 Gold Scholar */}
                <div
                  onClick={() => setInspectedStudent(third)}
                  className="flex flex-col items-center gap-1.5 flex-1 max-w-[125px] sm:max-w-[175px] cursor-pointer group transition-all duration-300 ease-out hover:-translate-y-2"
                >
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/70 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-700/80 shadow-xs group-hover:border-amber-400 transition-colors inline-flex items-center gap-1">
                    <Award className="size-3 text-amber-500 dark:text-amber-400" />
                    <span>#3 Gold</span>
                  </span>

                  <div className="relative my-1 group-hover:scale-105 transition-transform duration-300">
                    <ProfileFrameAvatar
                      initials={initials(third.name)}
                      avatarUrl={resolveMediaUrl(third.avatarUrl)}
                      frameId={third.isYou ? equippedFrame : undefined}
                      size="md"
                      equipped={third.isYou && !!equippedFrame}
                    />
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-center text-slate-900 dark:text-white leading-tight truncate w-full group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                    {third.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 text-center truncate w-full">
                    {uniShort(third.uni)}
                  </p>
                  <div className="flex items-center gap-1 font-mono text-[10px] sm:text-xs font-bold text-amber-700 dark:text-amber-400/90">
                    <span>{third.xp.toLocaleString()} XP</span>
                    {cfg.showReadingTime && (
                      <span className="text-slate-400 font-normal">· {third.hours}</span>
                    )}
                  </div>

                  {/* 3rd Pedestal */}
                  <div className="w-full h-20 sm:h-24 rounded-t-2xl bg-gradient-to-b from-amber-200/40 via-orange-100/30 to-amber-200/30 dark:from-amber-700/40 dark:via-amber-800/30 dark:to-slate-900 border border-amber-300 dark:border-amber-600/70 shadow-md flex flex-col items-center justify-center group-hover:border-amber-400 transition-all duration-300 relative overflow-hidden backdrop-blur-md">
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent opacity-70" />
                    <span className="text-2xl sm:text-3xl font-serif font-black text-amber-700 dark:text-amber-400 group-hover:scale-110 transition-transform">
                      3
                    </span>
                    <span className="text-[9px] font-extrabold uppercase tracking-widest text-amber-800 dark:text-amber-400/80">
                      Gold
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Campus Champions Podium for University League ── */}
          {isUniversity && !selectedUniversity && firstUni && secondUni && thirdUni && (
            <div className="mt-8 pt-4 pb-2 relative">
              <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-sky-500/10 via-brand-navy/5 to-transparent blur-2xl pointer-events-none" />

              <div className="flex items-end justify-center gap-2.5 sm:gap-6 max-w-2xl mx-auto relative z-10">
                {/* 🥈 #2 Campus */}
                <div
                  onClick={() => selectUniversity(secondUni.name)}
                  className="flex flex-col items-center gap-1.5 flex-1 max-w-[125px] sm:max-w-[175px] cursor-pointer group transition-all duration-300 ease-out hover:-translate-y-2"
                >
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 px-2.5 py-0.5 rounded-full border border-slate-300 dark:border-slate-600 shadow-xs group-hover:border-slate-400 transition-colors inline-flex items-center gap-1">
                    <Building2 className="size-3 text-slate-500 dark:text-slate-300" />
                    <span>#2 Campus</span>
                  </span>

                  <UniLogo
                    key={secondUni.name}
                    name={secondUni.name}
                    className="size-12 sm:size-14 border-slate-300 my-1 transition-transform group-hover:scale-105"
                  />

                  <p className="text-xs sm:text-sm font-bold text-center text-slate-900 dark:text-white leading-tight truncate w-full group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                    {secondUni.name.replace(" University", "")}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 text-center truncate w-full">
                    {secondUni.students.toLocaleString()} ranked
                  </p>
                  <div className="font-mono text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-300">
                    {secondUni.totalXp.toLocaleString()} XP
                  </div>

                  {/* 2nd Pedestal */}
                  <div className="w-full h-24 sm:h-30 rounded-t-2xl bg-gradient-to-b from-slate-200 via-slate-100 to-slate-200/90 dark:from-slate-700/60 dark:via-slate-800/80 dark:to-slate-900 border border-slate-300 dark:border-slate-600/80 shadow-md flex flex-col items-center justify-center group-hover:border-slate-400 transition-all duration-300 relative overflow-hidden backdrop-blur-md">
                    <span className="text-3xl font-serif font-black text-slate-600 dark:text-slate-200">
                      2
                    </span>
                    <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Silver
                    </span>
                  </div>
                </div>

                {/* 🥇 #1 National Champion Campus */}
                <div
                  onClick={() => selectUniversity(firstUni.name)}
                  className="flex flex-col items-center gap-1.5 flex-1 max-w-[145px] sm:max-w-[210px] cursor-pointer group transition-all duration-300 ease-out hover:-translate-y-2.5 z-10"
                >
                  <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-black text-slate-950 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-3 py-0.5 rounded-full shadow-sm dark:shadow-[0_0_20px_rgba(245,158,11,0.5)] border border-yellow-200 transition-all group-hover:scale-105">
                    <Crown className="size-3.5 text-slate-950 fill-slate-950 animate-bounce" />
                    <span>#1 National Campus</span>
                  </div>

                  <UniLogo
                    key={firstUni.name}
                    name={firstUni.name}
                    className="size-14 sm:size-16 border-2 border-amber-400 my-1 transition-transform group-hover:scale-105"
                  />

                  <p className="text-xs sm:text-base font-extrabold text-center text-slate-900 dark:text-white leading-tight truncate w-full group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    {firstUni.name.replace(" University", "")}
                  </p>
                  <p className="text-[10px] sm:text-xs font-semibold text-amber-800 dark:text-amber-200/90 text-center truncate w-full">
                    🇪🇹 {firstUni.students.toLocaleString()} ranked
                  </p>
                  <div className="font-mono text-xs font-black text-amber-600 dark:text-amber-400">
                    {firstUni.totalXp.toLocaleString()} XP
                  </div>

                  {/* 1st Pedestal */}
                  <div className="w-full h-36 sm:h-44 rounded-t-2xl bg-gradient-to-b from-amber-400/30 via-amber-300/20 to-amber-400/25 dark:from-amber-500/35 dark:via-amber-600/20 dark:to-slate-900 border-2 border-amber-400 shadow-md dark:shadow-[0_0_35px_rgba(245,158,11,0.3)] flex flex-col items-center justify-center group-hover:border-yellow-300 transition-all duration-300 relative overflow-hidden backdrop-blur-md">
                    <span className="text-4xl sm:text-5xl font-serif font-black text-amber-600 dark:text-amber-400">
                      1
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-amber-800 dark:text-amber-300">
                      Champion
                    </span>
                  </div>
                </div>

                {/* 🥉 #3 Campus */}
                <div
                  onClick={() => selectUniversity(thirdUni.name)}
                  className="flex flex-col items-center gap-1.5 flex-1 max-w-[125px] sm:max-w-[175px] cursor-pointer group transition-all duration-300 ease-out hover:-translate-y-2"
                >
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/70 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-700/80 shadow-xs group-hover:border-amber-400 transition-colors inline-flex items-center gap-1">
                    <Building2 className="size-3 text-amber-500 dark:text-amber-400" />
                    <span>#3 Campus</span>
                  </span>

                  <UniLogo
                    key={thirdUni.name}
                    name={thirdUni.name}
                    className="size-12 sm:size-14 border-amber-300 my-1 transition-transform group-hover:scale-105"
                  />

                  <p className="text-xs sm:text-sm font-bold text-center text-slate-900 dark:text-white leading-tight truncate w-full group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                    {thirdUni.name.replace(" University", "")}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 text-center truncate w-full">
                    {thirdUni.students.toLocaleString()} ranked
                  </p>
                  <div className="font-mono text-[10px] sm:text-xs font-bold text-amber-700 dark:text-amber-400/90">
                    {thirdUni.totalXp.toLocaleString()} XP
                  </div>

                  {/* 3rd Pedestal */}
                  <div className="w-full h-20 sm:h-24 rounded-t-2xl bg-gradient-to-b from-amber-200/40 via-orange-100/30 to-amber-200/30 dark:from-amber-700/40 dark:via-amber-800/30 dark:to-slate-900 border border-amber-300 dark:border-amber-600/70 shadow-md flex flex-col items-center justify-center group-hover:border-amber-400 transition-all duration-300 relative overflow-hidden backdrop-blur-md">
                    <span className="text-2xl sm:text-3xl font-serif font-black text-amber-700 dark:text-amber-400">
                      3
                    </span>
                    <span className="text-[9px] font-extrabold uppercase tracking-widest text-amber-800 dark:text-amber-400/80">
                      Bronze
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div
        key={`${activeTab}-${selectedUniversity || "all"}`}
        className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-8 animate-in fade-in-0 duration-300"
      >
        {/* ── Scheduled Admin Announcement Banner ── */}
        {isAnnouncementActive(cfg) && (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-xs",
              cfg.announcementSeverity === "promo" &&
                "border-amber-400/60 bg-amber-50/90 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100",
              cfg.announcementSeverity === "warning" &&
                "border-rose-400/60 bg-rose-50/90 text-rose-950 dark:bg-rose-950/40 dark:text-rose-100",
              cfg.announcementSeverity === "info" &&
                "border-sky-300/60 bg-sky-50/90 text-sky-900 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-100",
            )}
          >
            <div className="flex items-start gap-3">
              <Megaphone className="size-4.5 mt-0.5 shrink-0" />
              <p className="leading-snug">{cfg.announcementBanner}</p>
            </div>
            {cfg.announcementLinkUrl &&
              (cfg.announcementLinkUrl.startsWith("/") ? (
                <Link
                  to={cfg.announcementLinkUrl}
                  className="text-xs font-bold underline underline-offset-2 shrink-0"
                >
                  Learn more →
                </Link>
              ) : (
                <a
                  href={cfg.announcementLinkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-bold underline underline-offset-2 shrink-0"
                >
                  Learn more →
                </a>
              ))}
          </div>
        )}

        {/* ── Luxury Grand Prizes Showcase (Yearly & All Seasons) ── */}
        {cfg.showPrizes && (
          <div className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-50/50 via-white to-amber-50/30 dark:from-slate-900 dark:via-indigo-950 dark:to-slate-900 p-6 sm:p-8 text-slate-900 dark:text-white shadow-sm dark:shadow-xl">
            <div className="absolute top-0 right-0 -mr-12 -mt-12 size-56 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Trophy className="size-4 text-amber-500 dark:text-amber-400" />
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                    Annual Scholarship Awards
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {isExamplePrizes(prizesConfig) ? "Season prizes" : prizesConfig.tagline}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mt-0.5">
                  {isExamplePrizes(prizesConfig)
                    ? "Examples only: this season's prizes haven't been announced yet."
                    : prizesConfig.description}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {isExamplePrizes(prizesConfig) && (
                  <Badge
                    variant="outline"
                    className="bg-amber-500/10 border-amber-400/30 text-amber-800 dark:text-amber-300 text-xs px-3 py-1 font-mono"
                  >
                    Example prizes
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={() => setShowPrizes((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all cursor-pointer active:scale-95 shadow-xs"
                >
                  <span>{showPrizes ? "Collapse" : "Show All Prizes"}</span>
                  {showPrizes ? (
                    <ChevronUp className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                </button>
              </div>
            </div>

            {showPrizes && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2 animate-in fade-in-0 duration-200">
                {prizesConfig.prizes.map((p) => {
                  const Icon = PRIZE_ICON_MAP[p.icon] || Trophy;
                  const isRankOne = p.rankLabel.includes("1st") || p.rankLabel === "#1";
                  return (
                    <div
                      key={p.id}
                      className={cn(
                        "rounded-2xl border p-3.5 sm:p-4 text-center transition-all duration-300 ease-out hover:-translate-y-1.5 relative group overflow-hidden flex flex-col justify-between",
                        isRankOne
                          ? "bg-gradient-to-b from-amber-500/15 via-white to-white dark:from-amber-500/20 dark:via-white/5 dark:to-white/5 border-amber-400/60 shadow-sm dark:shadow-[0_0_25px_rgba(245,158,11,0.2)] hover:shadow-md dark:hover:shadow-[0_0_35px_rgba(245,158,11,0.35)]"
                          : "bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25 hover:bg-slate-50 dark:hover:bg-white/8 hover:shadow-md",
                      )}
                    >
                      {isRankOne && (
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500" />
                      )}

                      {/* High-Resolution Product Showcase Stage */}
                      <div className="relative mx-auto mb-3 h-28 sm:h-32 w-full flex items-center justify-center rounded-2xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-white/10 group-hover:border-amber-400/40 p-2 overflow-hidden transition-all duration-300">
                        {/* Ambient product glow aura */}
                        <div
                          className={cn(
                            "absolute inset-0 opacity-25 blur-xl group-hover:opacity-45 transition-opacity duration-300 bg-gradient-to-br",
                            PRIZE_TINT_MAP[p.tint] || "from-amber-400 to-amber-600",
                          )}
                        />

                        {p.image ? (
                          <img
                            src={p.image}
                            alt={p.title}
                            className="relative z-10 max-h-full max-w-full object-contain filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.15)] dark:drop-shadow-[0_8px_16px_rgba(0,0,0,0.6)] group-hover:scale-110 transition-transform duration-300 ease-out rounded-lg"
                            loading="eager"
                          />
                        ) : (
                          <div
                            className={cn(
                              "size-12 rounded-2xl bg-gradient-to-br grid place-items-center shadow-lg transition-transform group-hover:scale-105",
                              PRIZE_TINT_MAP[p.tint] || "from-amber-400 to-amber-600",
                            )}
                          >
                            <Icon className="size-6 text-white" />
                          </div>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 font-mono">
                          {p.rankLabel}
                        </span>
                        <p className="font-bold text-sm text-slate-900 dark:text-white mt-0.5 leading-tight">
                          {p.title}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Active Student Standing & Rank Overtake Target ── */}
        {!isUniversity && user && (
          <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 backdrop-blur-xl p-5 sm:p-6 shadow-sm dark:shadow-xl text-slate-900 dark:text-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <ProfileFrameAvatar
                  initials={initials(user.name)}
                  avatarUrl={resolveMediaUrl(user.avatarUrl)}
                  frameId={equippedFrame}
                  size="md"
                  equipped={!!equippedFrame}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 bg-amber-50 dark:bg-amber-400/10 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-400/30">
                      Your Standing
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {user.university || "University not set"}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {user.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {user.department ? `${user.department} · ` : ""}
                    Study2Earn student
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-end sm:items-center gap-4">
                <div className="text-right">
                  <p className="font-serif text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                    {myEntry ? `#${myEntry.rank}` : "—"}
                  </p>
                  <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    {myXp.toLocaleString()}{" "}
                    <span className="text-[10px] uppercase font-bold">XP</span>
                    {cfg.showEtbEstimate && (
                      <span className="text-slate-500 dark:text-slate-400 font-normal">
                        {" "}
                        (≈ {rates.toEtb(myXp)} ETB)
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleScrollToMyRank}
                    className="h-9 rounded-xl border-amber-400/50 bg-amber-50 dark:bg-amber-400/10 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-400/20 text-xs font-bold cursor-pointer transition-all duration-200 active:scale-95 shadow-xs"
                    title="Jump directly to your rank in the roster"
                  >
                    <Target className="size-3.5 mr-1 text-amber-500 dark:text-amber-400" />
                    Jump to Rank
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleShareRank}
                    className="h-9 rounded-xl border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-semibold cursor-pointer transition-all duration-200 active:scale-95 shadow-xs"
                  >
                    <Share2 className="size-3.5 mr-1 text-slate-400" />
                    Share
                  </Button>

                  <Link to="/ai-study">
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 text-xs font-black cursor-pointer transition-all duration-200 active:scale-95 shadow-md shadow-amber-500/20"
                    >
                      <Zap className="size-3.5 mr-1 text-slate-950 fill-slate-950" />
                      Study to Climb
                    </Button>
                  </Link>
                </div>
              </div>
            </div>

            {/* Overtake Progress Bar */}
            {nextTargetRank && (
              <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Target className="size-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                  <span>
                    Only{" "}
                    <strong className="text-slate-900 dark:text-white font-mono font-bold">
                      {nextTargetRank.xpGap.toLocaleString()} XP
                    </strong>{" "}
                    needed to overtake{" "}
                    <strong className="text-amber-700 dark:text-amber-300">
                      {nextTargetRank.targetName}
                    </strong>{" "}
                    for #{nextTargetRank.targetRank}!
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Progress
                    value={Math.max(
                      5,
                      Math.min(
                        100,
                        100 - (nextTargetRank.xpGap / (myXp + nextTargetRank.xpGap || 1)) * 100,
                      ),
                    )}
                    className="w-32 h-2 bg-slate-100 dark:bg-slate-800"
                  />
                  <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 font-bold">
                    In Reach
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Filters & Search Studio ── */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <tabInfo.icon className="size-4 text-amber-500 dark:text-amber-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {tabInfo.description}
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              ({tabInfo.cadence})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isUniversity && (
              <>
                {cfg.showUniversityFilter && (
                  <Select value={filterUniversity} onValueChange={setFilterUniversity}>
                    <SelectTrigger className="h-9 w-48 text-xs bg-white dark:bg-slate-900/90 border-slate-200 dark:border-white/15 text-slate-900 dark:text-white shadow-xs">
                      <SelectValue placeholder="University" />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-white/15 text-slate-900 dark:text-white shadow-lg max-h-72">
                      {universityOptions.map((u) => (
                        <SelectItem
                          key={u}
                          value={u}
                          className="text-xs focus:bg-slate-100 dark:focus:bg-white/10 focus:text-slate-900 dark:focus:text-white"
                        >
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {cfg.showTrackFilter && (
                  <Select value={filterTrack} onValueChange={setFilterTrack}>
                    <SelectTrigger className="h-9 w-36 text-xs bg-white dark:bg-slate-900/90 border-slate-200 dark:border-white/15 text-slate-900 dark:text-white shadow-xs">
                      <SelectValue placeholder="Field of Study" />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-white/15 text-slate-900 dark:text-white shadow-lg">
                      <SelectItem
                        value="all"
                        className="text-xs focus:bg-slate-100 dark:focus:bg-white/10 focus:text-slate-900 dark:focus:text-white"
                      >
                        All Academic Tracks
                      </SelectItem>
                      <SelectItem
                        value="tech"
                        className="text-xs focus:bg-slate-100 dark:focus:bg-white/10 focus:text-slate-900 dark:focus:text-white"
                      >
                        Engineering & CS
                      </SelectItem>
                      <SelectItem
                        value="med"
                        className="text-xs focus:bg-slate-100 dark:focus:bg-white/10 focus:text-slate-900 dark:focus:text-white"
                      >
                        Health & Medicine
                      </SelectItem>
                      <SelectItem
                        value="natural"
                        className="text-xs focus:bg-slate-100 dark:focus:bg-white/10 focus:text-slate-900 dark:focus:text-white"
                      >
                        Natural Science
                      </SelectItem>
                      <SelectItem
                        value="business"
                        className="text-xs focus:bg-slate-100 dark:focus:bg-white/10 focus:text-slate-900 dark:focus:text-white"
                      >
                        Business & Econ
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </>
            )}

            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
              <Input
                id="leaderboard-search"
                name="leaderboardSearch"
                aria-label="Search scholar or university"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isUniversity
                    ? selectedUniversity
                      ? `Search ${selectedUniversity}…`
                      : "Search universities…"
                    : "Search scholar by name…"
                }
                className="pl-8 pr-8 h-9 text-xs bg-white dark:bg-slate-900/90 border-slate-200 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all focus:border-amber-500 focus:ring-1 focus:ring-amber-500 shadow-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-0.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                  title="Clear search"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quick Filter Chips */}
        {!isUniversity && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1 flex items-center gap-1">
              <Filter className="size-3" /> Quick Filter:
            </span>
            <button
              type="button"
              onClick={() => {
                setQuickFilter("all");
                setFilterUniversity("All Universities");
                setFilterTrack("all");
              }}
              className={cn(
                "rounded-full px-3 py-1.5 min-h-[30px] text-xs font-semibold transition-all duration-200 cursor-pointer active:scale-95 shadow-xs",
                quickFilter === "all" &&
                  filterUniversity === "All Universities" &&
                  filterTrack === "all"
                  ? "bg-brand-navy text-white shadow-xs font-bold dark:bg-white dark:text-slate-950"
                  : "bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white",
              )}
            >
              All Scholars ({rawStudentData.length})
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter((prev) => (prev === "top10" ? "all" : "top10"))}
              className={cn(
                "rounded-full px-3 py-1.5 min-h-[30px] text-xs font-semibold transition-all duration-200 cursor-pointer active:scale-95 shadow-xs",
                quickFilter === "top10"
                  ? "bg-amber-500 text-slate-950 font-bold shadow-xs"
                  : "bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-300/80 dark:bg-amber-400/10 dark:text-amber-300 dark:hover:bg-amber-400/20 dark:border-amber-400/30",
              )}
            >
              ⭐ Top 10 National
            </button>
            {user?.university && (
              <button
                type="button"
                onClick={() => setQuickFilter((prev) => (prev === "myUni" ? "all" : "myUni"))}
                className={cn(
                  "rounded-full px-3 py-1.5 min-h-[30px] text-xs font-semibold transition-all duration-200 cursor-pointer active:scale-95 inline-flex items-center gap-1.5 shadow-xs",
                  quickFilter === "myUni"
                    ? "bg-brand-navy text-white font-bold shadow-xs dark:bg-indigo-500"
                    : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20 dark:border-indigo-500/30",
                )}
              >
                <GraduationCap className="size-3.5 text-indigo-500 dark:text-indigo-400" />
                <span>{user.university.replace(" University", "")} Only</span>
              </button>
            )}
            {(quickFilter !== "all" ||
              filterUniversity !== "All Universities" ||
              filterTrack !== "all" ||
              searchQuery) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-300 underline underline-offset-2 ml-2 transition cursor-pointer"
              >
                Reset All
              </button>
            )}
          </div>
        )}

        {/* ── STUDENT TAB: Complete National Roster ── */}
        {!isUniversity && (
          <>
            {/* Complete Top Scholars Roster */}
            <div className="rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm dark:shadow-2xl backdrop-blur-xl">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Trophy className="size-4.5 text-amber-500 dark:text-amber-400" />
                    National Roster Standings
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click a student to see details · Tie-breaker: XP → Reading time → Join date
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/5 px-3 py-1 rounded-full border border-slate-200 dark:border-white/10">
                  {query
                    ? `${plural(filteredRest.length, "Scholar")} Found`
                    : `${plural(studentData.length, "Scholar")} Ranked`}
                </span>
              </div>

              {/* Desktop Roster Column Headers */}
              <div className="hidden sm:grid grid-cols-12 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10">
                <span className="col-span-1"># Rank</span>
                <span className={cfg.showReadingTime ? "col-span-5" : "col-span-7"}>
                  Scholar & Campus
                </span>
                {cfg.showReadingTime && (
                  <span className="col-span-2 text-center">Reading time</span>
                )}
                <span className="col-span-3 text-center">XP</span>
                <span className="col-span-1 text-right">Details</span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {board.loading ? (
                  <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                    Loading live rankings…
                  </div>
                ) : board.failed ? (
                  <div className="px-6 py-14 text-center space-y-3">
                    <AlertCircle className="mx-auto size-7 text-rose-500" />
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Couldn&apos;t load the rankings right now
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void board.refetch()}
                      className="gap-1.5"
                    >
                      <RefreshCw className="size-3.5" />
                      Try again
                    </Button>
                  </div>
                ) : filteredRest.length === 0 ? (
                  <div className="px-6 py-14 text-center space-y-3">
                    <div className="mx-auto size-12 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-400">
                      <Search className="size-6 text-amber-500 dark:text-amber-400" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      No scholars found matching your filters
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      Try searching for a different scholar name or resetting your university and
                      track filters.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleResetFilters}
                      className="rounded-xl text-xs font-bold transition-all active:scale-95 border-amber-400/50 bg-amber-50 dark:bg-amber-400/10 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-400/20"
                    >
                      Reset All Filters
                    </Button>
                  </div>
                ) : (
                  filteredRest.map((s) => {
                    const isYou = !!s.isYou;
                    return (
                      <div
                        id={`scholar-row-${s.rank}`}
                        key={`${s.id || s.name}-${s.rank}`}
                        onClick={() => setInspectedStudent(s)}
                        className={cn(
                          "cursor-pointer group transition-all duration-200 ease-out hover:bg-slate-50/80 dark:hover:bg-white/5 rounded-xl mx-1 my-0.5 px-4 sm:px-6 py-3.5",
                          isYou &&
                            "bg-amber-500/10 dark:bg-amber-500/15 ring-1 ring-inset ring-amber-400/50 shadow-sm",
                        )}
                      >
                        {/* Desktop Grid View */}
                        <div className="hidden sm:grid grid-cols-12 items-center">
                          <div className="col-span-1">
                            <RankBadge rank={s.rank} />
                          </div>

                          <div
                            className={cn(
                              "flex items-center gap-3 min-w-0 pr-2",
                              cfg.showReadingTime ? "col-span-5" : "col-span-7",
                            )}
                          >
                            <ProfileFrameAvatar
                              initials={initials(s.name)}
                              avatarUrl={resolveMediaUrl(s.avatarUrl)}
                              frameId={isYou ? equippedFrame : undefined}
                              size="xs"
                              equipped={isYou && !!equippedFrame}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                                  {s.name}
                                </p>
                                {isYou && (
                                  <span className="text-[9px] font-black uppercase text-slate-950 bg-amber-400 px-1.5 py-0.5 rounded shrink-0 shadow-xs">
                                    You
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {s.uni || "University not set"}
                                </span>
                                {s.department && <span> · {s.department}</span>}
                              </p>
                            </div>
                          </div>

                          {cfg.showReadingTime && (
                            <div className="col-span-2 text-center">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono">
                                <BookOpen className="size-3 text-slate-400" />
                                {s.hours}
                              </span>
                            </div>
                          )}

                          <div className="col-span-3 text-center">
                            <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white font-mono">
                              {s.xp.toLocaleString()}{" "}
                              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                XP
                              </span>
                            </p>
                            {cfg.showEtbEstimate && (
                              <p className="text-[10px] text-slate-400 font-mono">
                                ≈ {rates.toEtb(s.xp)} ETB
                              </p>
                            )}
                          </div>

                          <div className="col-span-1 flex items-center justify-end text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                            <ChevronRight className="size-4 group-hover:translate-x-1 transition-transform duration-200" />
                          </div>
                        </div>

                        {/* Mobile Row Card */}
                        <div className="flex sm:hidden items-center gap-3">
                          <RankBadge rank={s.rank} showIcon={false} />
                          <ProfileFrameAvatar
                            initials={initials(s.name)}
                            avatarUrl={resolveMediaUrl(s.avatarUrl)}
                            frameId={isYou ? equippedFrame : undefined}
                            size="xs"
                            equipped={isYou && !!equippedFrame}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                {s.name}
                              </p>
                              {isYou && (
                                <span className="text-[9px] font-black uppercase text-slate-950 bg-amber-400 px-1 py-0.2 rounded">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {s.uni || "University not set"}
                              {cfg.showReadingTime ? ` · ${s.hours}` : ""}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-bold text-xs text-slate-900 dark:text-white font-mono">
                              {s.xp.toLocaleString()} XP
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* ── Around Me (shown when signed-in student ranks beyond maxRows) ── */}
            {board.aroundMe.length > 0 && !hasNarrowingFilter && (
              <div className="rounded-3xl bg-white dark:bg-slate-900/90 border border-amber-400/40 overflow-hidden shadow-sm">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Target className="size-4 text-amber-500" />
                      Your Nearby Rankings
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Scholars immediately around your current rank (#{myEntry?.rank}).
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-white/5">
                  {board.aroundMe.map((s) => (
                    <div
                      key={s.id}
                      onClick={() => setInspectedStudent(s)}
                      className={cn(
                        "flex items-center justify-between gap-3 px-6 py-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5",
                        s.isYou && "bg-amber-500/10 ring-1 ring-inset ring-amber-400/50",
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RankBadge rank={s.rank} showIcon={false} />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold truncate">
                            {s.name}{" "}
                            {s.isYou && (
                              <span className="ml-1 text-[9px] font-black uppercase bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {s.uni || "University not set"}
                            {cfg.showReadingTime ? ` · ${s.hours}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold shrink-0">
                        {s.xp.toLocaleString()} XP
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ── UNIVERSITY TAB: Campus League Table ── */}
        {isUniversity && !selectedUniversity && (
          <div className="space-y-6">
            {/* University Table */}
            <div className="rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm dark:shadow-2xl backdrop-blur-xl">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Building2 className="size-5 text-amber-500 dark:text-amber-400" />
                    University Leaderboard Standings
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ranked by {uniSortBy === "avgXp" ? "average XP per student" : "total campus XP"}{" "}
                    ({uniPeriod}).
                    {cfg.minUniversityStudents > 1
                      ? ` Minimum ${cfg.minUniversityStudents} ranked students.`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={uniPeriod}
                    onValueChange={(v) => setUniPeriod(v as LeaderboardCadence)}
                  >
                    <SelectTrigger className="h-8 w-28 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="yearly">Yearly</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/15 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setUniSortBy("totalXp")}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-semibold transition cursor-pointer",
                        uniSortBy === "totalXp"
                          ? "bg-brand-navy text-white dark:bg-amber-400 dark:text-slate-950"
                          : "text-slate-600 dark:text-slate-300",
                      )}
                    >
                      Total XP
                    </button>
                    <button
                      type="button"
                      onClick={() => setUniSortBy("avgXp")}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-semibold transition cursor-pointer",
                        uniSortBy === "avgXp"
                          ? "bg-brand-navy text-white dark:bg-amber-400 dark:text-slate-950"
                          : "text-slate-600 dark:text-slate-300",
                      )}
                    >
                      Avg XP
                    </button>
                  </div>
                </div>
              </div>

              {/* Desktop Table Headers */}
              <div className="hidden sm:grid grid-cols-12 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10">
                <span className="col-span-1">#</span>
                <span className="col-span-5">University Campus</span>
                <span className="col-span-2 text-center">Students ranked</span>
                <span className="col-span-2 text-center">Total XP</span>
                <span className="col-span-1 text-center">Avg XP</span>
                <span className="col-span-1" />
              </div>

              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredUniData.length === 0 ? (
                  <div className="px-6 py-12 text-center text-slate-500 dark:text-slate-400 text-sm">
                    {searchQuery
                      ? `No universities match "${searchQuery}"`
                      : "No qualifying universities ranked for this period yet."}
                  </div>
                ) : (
                  filteredUniData.map((u) => {
                    const isMyUni =
                      myUniLower.length > 0 && u.name.trim().toLowerCase() === myUniLower;
                    return (
                      <button
                        key={u.rank}
                        type="button"
                        onClick={() => selectUniversity(u.name)}
                        className={cn(
                          "w-full px-4 sm:px-6 py-4 text-left transition-all duration-200 ease-out hover:bg-slate-50/80 dark:hover:bg-white/5 cursor-pointer group",
                          isMyUni &&
                            "bg-amber-500/10 dark:bg-amber-500/15 ring-1 ring-inset ring-amber-400/50 shadow-sm",
                        )}
                      >
                        {/* Desktop Grid */}
                        <div className="hidden sm:grid grid-cols-12 items-center">
                          <span className="col-span-1">
                            <span
                              className={cn(
                                "flex size-7 items-center justify-center rounded-lg font-mono font-bold text-xs",
                                TIER_STYLES[getRankTier(u.rank)].badge,
                              )}
                            >
                              {String(u.rank).padStart(2, "0")}
                            </span>
                          </span>

                          <div className="col-span-5 flex min-w-0 items-center gap-3 pr-2">
                            <UniLogo name={u.name} className="size-10 border-slate-200" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate group-hover:text-amber-600 dark:group-hover:text-amber-300 transition">
                                  {u.name}
                                </p>
                                {isMyUni && (
                                  <span className="text-[9px] font-black uppercase text-slate-950 bg-amber-400 px-1.5 py-0.5 rounded shrink-0 shadow-xs">
                                    Your Uni
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {u.city ? `${u.city} · ` : ""}Top Scholar:{" "}
                                <strong className="text-slate-700 dark:text-slate-300">
                                  {u.topStudent}
                                </strong>
                              </p>
                            </div>
                          </div>

                          <div className="col-span-2 text-center">
                            <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                              {u.students.toLocaleString()}
                            </span>
                            <p className="text-[10px] text-slate-400">
                              {u.students === 1 ? "student" : "students"}
                            </p>
                          </div>

                          <div className="col-span-2 text-center">
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white font-mono">
                              {u.totalXp.toLocaleString()}{" "}
                              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                XP
                              </span>
                            </span>
                          </div>

                          <div className="col-span-1 text-center">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono">
                              {u.avgXp}
                            </span>
                          </div>

                          <div className="col-span-1 flex items-center justify-end gap-1">
                            <ChevronRight className="size-4 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 group-hover:translate-x-1 transition-transform duration-200" />
                          </div>
                        </div>

                        {/* Mobile Card */}
                        <div className="flex sm:hidden items-center gap-3">
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-lg font-mono font-bold text-xs",
                              TIER_STYLES[getRankTier(u.rank)].badge,
                            )}
                          >
                            {String(u.rank).padStart(2, "0")}
                          </span>
                          <UniLogo name={u.name} className="size-9 border-slate-200" />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {u.name}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {plural(u.students, "student")} · Avg {u.avgXp} XP
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-bold font-mono text-slate-900 dark:text-white">
                              {u.totalXp.toLocaleString()} XP
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── UNIVERSITY CAMPUS DRILL-DOWN ── */}
        {isUniversity && selectedUniversity && (
          <div className="space-y-6 animate-in fade-in-0 slide-in-from-bottom-2 duration-300">
            <button
              type="button"
              onClick={() => selectUniversity(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all duration-200 cursor-pointer group active:scale-95"
            >
              <ArrowLeft className="size-4 group-hover:-translate-x-1 transition-transform duration-200" />
              <span>Back to University Rankings</span>
            </button>

            {/* University Campus Overview Banner */}
            <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/90 p-6 shadow-sm dark:shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <UniLogo
                  key={selectedUniversity}
                  name={selectedUniversity}
                  className="size-16 border-slate-200"
                />
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    National Standing #{uniInfo?.rank}
                  </span>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedUniversity}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {uniInfo?.city ? `${uniInfo.city} · ` : ""}
                    {plural(uniInfo?.students ?? 0, "student")} ranked
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-6 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-white/10 pt-3 sm:pt-0 sm:pl-6 text-center">
                <div>
                  <p className="font-serif text-2xl font-bold text-slate-900 dark:text-white font-mono">
                    {uniInfo ? uniInfo.totalXp.toLocaleString() : "—"}
                  </p>
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold uppercase">
                    Total XP
                  </p>
                </div>
                <div>
                  <p className="font-serif text-2xl font-bold text-slate-900 dark:text-white font-mono">
                    {uniInfo?.avgXp ?? "—"}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                    Avg XP
                  </p>
                </div>
              </div>
            </div>

            {/* Campus Students Table */}
            <div className="rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm dark:shadow-2xl backdrop-blur-xl">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <GraduationCap className="size-4.5 text-amber-500 dark:text-amber-400" />
                  Top Scholars at {selectedUniversity}
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {plural(filteredUniStudents.length, "Campus Scholar")}
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {uniBoard.loading ? (
                  <div className="px-6 py-12 text-center text-slate-500 dark:text-slate-400 text-sm">
                    Loading campus scholars…
                  </div>
                ) : uniBoard.failed ? (
                  <div className="px-6 py-12 text-center space-y-3">
                    <AlertCircle className="mx-auto size-6 text-rose-500" />
                    <p className="text-sm text-slate-700 dark:text-slate-200">
                      Couldn&apos;t load scholars for {selectedUniversity}.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void uniBoard.refetch()}
                      className="gap-1.5"
                    >
                      <RefreshCw className="size-3.5" />
                      Retry
                    </Button>
                  </div>
                ) : filteredUniStudents.length === 0 ? (
                  <div className="px-6 py-12 text-center text-slate-500 dark:text-slate-400 text-sm">
                    No scholars found matching query.
                  </div>
                ) : (
                  filteredUniStudents.map((s) => {
                    const isYou = !!s.isYou;
                    return (
                      <div
                        key={`${s.id || s.name}-${s.rank}`}
                        onClick={() => setInspectedStudent(s)}
                        className={cn(
                          "flex items-center gap-3.5 sm:gap-4 px-6 py-3.5 transition-all duration-200 ease-out hover:bg-slate-50/80 dark:hover:bg-white/5 hover:translate-x-0.5 cursor-pointer group rounded-xl mx-1 my-0.5",
                          isYou &&
                            "bg-amber-500/10 dark:bg-amber-500/15 ring-1 ring-inset ring-amber-400/50 shadow-sm",
                        )}
                      >
                        <RankBadge rank={s.rank} showIcon={false} />

                        <ProfileFrameAvatar
                          initials={initials(s.name)}
                          avatarUrl={resolveMediaUrl(s.avatarUrl)}
                          frameId={isYou ? equippedFrame : undefined}
                          size="xs"
                          equipped={isYou && !!equippedFrame}
                        />

                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate group-hover:text-amber-600 dark:group-hover:text-amber-300 transition">
                            {s.name}
                            {isYou && (
                              <span className="ml-2 text-[9px] font-black uppercase text-slate-950 bg-amber-400 px-1.5 py-0.5 rounded shadow-xs">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {s.department || "Department not set"}
                            {cfg.showReadingTime ? ` · ${s.hours} verified` : ""}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white font-mono">
                            {s.xp.toLocaleString()}{" "}
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                              XP
                            </span>
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Past Seasons Hall of Fame (frozen Postgres snapshots) ── */}
        {cfg.hallOfFameEnabled && hallOfFame.snapshots.length > 0 && (
          <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-amber-50/40 via-white to-sky-50/30 dark:from-slate-900 dark:via-slate-900/90 dark:to-indigo-950/60 p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl sm:text-2xl font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                  <Crown className="size-5 text-amber-500" />
                  Hall of Fame — Past Seasons
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Official frozen standings and champions preserved permanently in our database.
                </p>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {hallOfFame.snapshots.slice(0, 4).map((snap) => (
                <div
                  key={snap.id}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-slate-950/50 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {snap.label}
                    </h3>
                    <Badge variant="outline" className="text-[10px] uppercase shrink-0">
                      {snap.period}
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    {snap.topStudents.slice(0, 3).map((w) => (
                      <div
                        key={`${snap.id}-${w.rank}`}
                        className="flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-bold text-amber-600 mr-1.5">
                            #{w.rank}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {w.name}
                          </span>
                          {w.prizeTitle && (
                            <span className="ml-1.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                              ({w.prizeTitle})
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0 ml-2">
                          {w.xp.toLocaleString()} XP
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ── Interactive Student Scholar Profile Modal ── */}
      <Dialog
        open={Boolean(inspectedStudent)}
        onOpenChange={(open) => !open && setInspectedStudent(null)}
      >
        <DialogContent className="max-w-md">
          {inspectedStudent && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <ProfileFrameAvatar
                    initials={initials(inspectedStudent.name)}
                    avatarUrl={resolveMediaUrl(inspectedStudent.avatarUrl)}
                    frameId={inspectedStudent.isYou ? equippedFrame : undefined}
                    size="md"
                    equipped={inspectedStudent.isYou && !!equippedFrame}
                  />
                  <div>
                    <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {inspectedStudent.name}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate-500">
                      {(inspectedStudent as LeaderboardStudent).uni ||
                        selectedUniversity ||
                        "University not set"}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 pt-2">
                {/* Academic Metrics Grid */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Rank
                    </p>
                    <p className="font-serif text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      #{inspectedStudent.rank}
                    </p>
                    <span className="text-[10px] text-emerald-600 font-semibold">
                      {TIER_STYLES[getRankTier(inspectedStudent.rank)].label}
                    </span>
                  </div>

                  {cfg.showReadingTime && (
                    <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Reading time
                      </p>
                      <p className="font-serif text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                        {inspectedStudent.hours}
                      </p>
                      <span className="text-[10px] text-slate-400">Counted by the server</span>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Earned Points
                    </p>
                    <p className="font-mono text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {inspectedStudent.xp.toLocaleString()} XP
                    </p>
                    {cfg.showEtbEstimate && (
                      <span className="text-[10px] text-amber-600 font-semibold">
                        ≈ {rates.toEtb(inspectedStudent.xp)} ETB valuation
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Academic Department
                    </p>
                    <p className="font-semibold text-xs text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                      {inspectedStudent.department || "Not set"}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
