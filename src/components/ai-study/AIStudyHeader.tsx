import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  FileText,
  Flame,
  GraduationCap,
  Headphones,
  Layers,
  Mic,
  Plus,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
  Youtube,
  Zap,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useIntegrations } from "@/hooks/use-integrations";
import { useWallet } from "@/hooks/use-wallet";
import {
  getStudyProgressStats,
  subscribeToAiChatStore,
  type StudyProgressStats,
} from "@/lib/ai-chat-store";
import { getStudySets, subscribeStudySets, type StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { AiProviderSettingsModal } from "./AiProviderSettingsModal";
import type { IngestionTab } from "./CreateStudySetModal";
import { ACCEPT_TYPES } from "./text-extraction";

export type AIStudyActiveView = "sets" | "chat" | "tools" | "upload" | "progress";

const NAV_TABS: Array<{
  id: AIStudyActiveView;
  label: string;
  icon: React.ElementType;
  badgeKey?: "sets" | "live" | "tools";
}> = [
  { id: "sets", label: "Study Sets", icon: Layers, badgeKey: "sets" },
  { id: "chat", label: "AI Copilot", icon: Sparkles, badgeKey: "live" },
  { id: "tools", label: "Study Engines", icon: Zap, badgeKey: "tools" },
  { id: "progress", label: "Mastery", icon: Target },
];

const CURRICULUM_QUICK_SETS = [
  {
    id: "set-net-3021",
    code: "CoSc 3021",
    title: "Network Design",
    accent:
      "text-cyan-700 border-cyan-200 bg-cyan-50 dark:text-cyan-300 dark:border-cyan-400/30 dark:bg-cyan-400/10",
  },
  {
    id: "set-phys-1011",
    code: "Phys 1011",
    title: "Physics Mechanics",
    accent:
      "text-amber-700 border-amber-200 bg-amber-50 dark:text-amber-300 dark:border-amber-400/30 dark:bg-amber-400/10",
  },
  {
    id: "set-math-1011",
    code: "Math 1011",
    title: "Freshman Math",
    accent:
      "text-violet-700 border-violet-200 bg-violet-50 dark:text-violet-300 dark:border-violet-400/30 dark:bg-violet-400/10",
  },
  {
    id: "set-cosc-2041",
    code: "CoSc 2041",
    title: "Database Systems",
    accent:
      "text-emerald-700 border-emerald-200 bg-emerald-50 dark:text-emerald-300 dark:border-emerald-400/30 dark:bg-emerald-400/10",
  },
];

export const INGESTION_HUBS: Array<{
  id: IngestionTab;
  shortLabel: string;
  label: string;
  tag: string;
  description: string;
  cta: string;
  icon: React.ElementType;
  iconColor: string;
  accentGradient: string;
  badge: string;
}> = [
  {
    id: "files",
    shortLabel: "Files",
    label: "Documents & Slides",
    tag: ".PDF • .PPTX • .DOCX • Images",
    description: "Drop lecture slides, handouts, textbook scans, or past exam papers.",
    cta: "Select Files from Device",
    icon: FileText,
    iconColor: "text-cyan-300",
    accentGradient: "from-blue-500 to-cyan-500",
    badge: "Direct Drop",
  },
  {
    id: "record",
    shortLabel: "Mic",
    label: "Live Lecture Studio",
    tag: "Browser Mic • Auto-Transcribe",
    description:
      "Record university lectures directly in class and convert spoken explanations into structured flashcards & notes.",
    cta: "Launch Live Audio Recorder",
    icon: Mic,
    iconColor: "text-rose-300",
    accentGradient: "from-rose-500 to-pink-600",
    badge: "In-Class",
  },
  {
    id: "links",
    shortLabel: "YouTube",
    label: "YouTube & Video URL",
    tag: "Lecture Video • Web Articles",
    description:
      "Import any lecture recording or educational URL to generate timed MCQs, summaries, and key concepts.",
    cta: "Import Video / Web URL",
    icon: Youtube,
    iconColor: "text-red-300",
    accentGradient: "from-red-500 to-orange-500",
    badge: "URL Sync",
  },
  {
    id: "paste",
    shortLabel: "Paste",
    label: "Syllabus & Text Paste",
    tag: "Telegram Notes • Outlines",
    description:
      "Paste raw syllabus chapters, professor outlines, or exam review notes for instant multi-modal pack synthesis.",
    cta: "Open Text Paste Studio",
    icon: Sparkles,
    iconColor: "text-amber-300",
    accentGradient: "from-amber-500 to-orange-500",
    badge: "Instant",
  },
  {
    id: "books",
    shortLabel: "MoE",
    label: "MoE Curriculum Library",
    tag: "Ethiopian Textbooks • Exit Prep",
    description: "Load course textbooks from the Library and the chapter practice question banks.",
    cta: "Browse MoE Textbooks",
    icon: BookOpen,
    iconColor: "text-emerald-300",
    accentGradient: "from-emerald-500 to-teal-500",
    badge: "Course books",
  },
];

interface AIStudyHeaderProps {
  activeView: AIStudyActiveView;
  onViewChange: (view: AIStudyActiveView) => void;
  onStartStudyingWithAi: () => void;
  aiReady: boolean;
  onOpenCreateWithTab?: (tab: IngestionTab) => void;
  onDirectUpload?: (files: FileList) => void;
  onSelectQuickSet?: (setId: string) => void;
  className?: string;
}

export function AIStudyHeader({
  activeView,
  onViewChange,
  aiReady,
  onOpenCreateWithTab,
  onDirectUpload,
  onSelectQuickSet,
  className,
}: AIStudyHeaderProps) {
  const { loggedIn, user } = useAuth();
  const { balance: xpBalance } = useWallet();
  const { config: integrations } = useIntegrations();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [consoleTab, setConsoleTab] = useState<IngestionTab>("files");
  const [studySets, setStudySets] = useState<StudySet[]>(() => getStudySets());
  const [stats, setStats] = useState<StudyProgressStats>(() => getStudyProgressStats());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubSets = subscribeStudySets(() => setStudySets(getStudySets()));
    const unsubStats = subscribeToAiChatStore(() => setStats(getStudyProgressStats()));
    return () => {
      unsubSets();
      unsubStats();
    };
  }, []);

  const activeProvider = integrations.aiStudy?.provider || "gemini";
  const activeModel =
    integrations.aiStudy?.providers?.[activeProvider]?.model ||
    (activeProvider === "gemini" ? "gemini-3.5-flash-lite" : activeProvider);

  const providerLabel =
    activeProvider === "gemini"
      ? activeModel.includes("3.8")
        ? "Gemini 3.8"
        : activeModel.includes("3.5")
          ? "Gemini 3.5"
          : "Gemini AI"
      : activeProvider === "groq"
        ? "Groq LPU"
        : activeProvider === "openai"
          ? "OpenAI"
          : activeProvider === "deepseek"
            ? "DeepSeek"
            : activeProvider === "anthropic"
              ? "Claude AI"
              : activeProvider.toUpperCase();

  // Derive student's clean first name
  const displayName = (() => {
    if (!user?.name) return "Scholar";
    const cleanName = user.name.replace(/\(.*?\)/g, "").trim();
    const firstName = cleanName.split(/\s+/)[0];
    return firstName || "Scholar";
  })();

  // Live telemetry calculations
  const activeSets = studySets.filter((s) => !s.isArchived);
  const totalFlashcards = activeSets.reduce((acc, s) => acc + s.flashcards.length, 0);
  const avgMastery =
    activeSets.length > 0
      ? Math.round(
          activeSets.reduce((acc, s) => acc + s.progress.overallPct, 0) / activeSets.length,
        )
      : 0;
  const streakDays = stats.studyStreakDays || 3;

  const activeHub = INGESTION_HUBS.find((h) => h.id === consoleTab) || INGESTION_HUBS[0];

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setConsoleTab("files");
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDirectUpload?.(e.dataTransfer.files);
    }
  };

  return (
    <div className={cn("w-full transition-colors", className)}>
      {/* Hidden native file input shared by console and quick action triggers */}
      <input
        id="ai-study-quick-upload"
        name="aiStudyQuickUpload"
        aria-label="Upload study material"
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPT_TYPES}
        className="hidden"
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onDirectUpload?.(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* ═══════════════════════════════════════════════════════════
          1. STICKY STUDIO MODE NAVIGATION RAIL
         ═══════════════════════════════════════════════════════════ */}
      <div className="sticky top-16 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/90 shadow-2xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between overflow-x-auto no-scrollbar px-4 sm:px-6 py-2.5 gap-3">
          {/* Segmented Navigation Track */}
          <div className="flex items-center gap-1 rounded-2xl bg-slate-100/80 p-1 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shrink-0">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeView === tab.id;
              let badgeContent: string | number | undefined;
              if (tab.badgeKey === "sets") badgeContent = activeSets.length;
              else if (tab.badgeKey === "live") badgeContent = "Live";
              else if (tab.badgeKey === "tools") badgeContent = "8";

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onViewChange(tab.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-all duration-150 cursor-pointer",
                    isActive
                      ? "bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/50",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 transition-transform",
                      isActive
                        ? tab.id === "chat"
                          ? "text-cyan-500"
                          : "text-brand-navy dark:text-amber-400"
                        : "text-slate-400",
                    )}
                  />
                  <span>{tab.label}</span>
                  {badgeContent !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold leading-tight",
                        tab.badgeKey === "live"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                          : isActive
                            ? "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-200"
                            : "bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
                      )}
                    >
                      {badgeContent}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Toolbar: XP, Engine Config Pill, "+ New Set" */}
          <div className="flex items-center gap-2 shrink-0">
            {loggedIn && user && (
              <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50/80 px-2.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                <Sparkles className="size-3 text-amber-500" />
                <span>{(xpBalance || user.xp || 1240).toLocaleString()} XP</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className={cn(
                "group inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold backdrop-blur-xs transition hover:brightness-105 cursor-pointer",
                aiReady
                  ? "border-emerald-300/80 bg-emerald-50/90 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 shadow-2xs"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300",
              )}
              title="Configure AI provider, model & API key"
            >
              <span className="relative flex size-2">
                <span
                  className={cn(
                    "absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping",
                    aiReady ? "bg-emerald-400" : "bg-amber-400",
                  )}
                />
                <span
                  className={cn(
                    "relative inline-flex size-2 rounded-full",
                    aiReady ? "bg-emerald-500" : "bg-amber-500",
                  )}
                />
              </span>
              <span className="hidden sm:inline">{aiReady ? providerLabel : "AI Engine"}</span>
              <Settings className="size-3 opacity-60 group-hover:opacity-100 transition-opacity" />
            </button>

            <button
              type="button"
              onClick={() => onOpenCreateWithTab?.("files")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:brightness-110 active:scale-95 transition cursor-pointer"
            >
              <Plus className="size-3.5 text-white" />
              <span>New Study Set</span>
            </button>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          2. ASYMMETRIC COMMAND HERO BANNER (Active on "sets" view)
         ═══════════════════════════════════════════════════════════ */}
      {activeView === "sets" && (
        <section className="relative overflow-hidden bg-gradient-to-br from-white via-sky-50/90 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] text-slate-900 dark:text-white border-b border-sky-200/80 dark:border-slate-800/80">
          {/* Ambient radial glow orbs */}
          <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-sky-300/25 dark:bg-cyan-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 bottom-0 size-80 rounded-full bg-blue-300/20 dark:bg-blue-400/10 blur-3xl" />
          <div className="pointer-events-none absolute left-1/3 top-1/2 size-72 rounded-full bg-sky-200/25 dark:bg-indigo-500/15 blur-3xl" />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 lg:py-12">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              {/* ── Left 7 Cols: Mission, Live Telemetry HUD & Quick-Load Modules ── */}
              <div className="space-y-5 lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-sky-300/80 dark:border-cyan-400/25 bg-white/90 dark:bg-cyan-400/10 px-3 py-1 text-xs font-bold text-sky-700 dark:text-cyan-200 backdrop-blur-md shadow-2xs">
                  <Sparkles className="size-3.5 text-sky-500 dark:text-amber-300" />
                  <span>🇪🇹 MoE Freshman &amp; Exit Exam AI Studio</span>
                  <span className="h-1 w-1 rounded-full bg-sky-400 dark:bg-cyan-400" />
                  <span className="text-emerald-600 dark:text-emerald-300 font-mono text-[11px]">
                    {providerLabel} Engine
                  </span>
                </div>

                <div>
                  <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-black text-slate-900 dark:text-white leading-[1.12] tracking-tight">
                    Hey {displayName},{" "}
                    <span className="bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200 bg-clip-text text-transparent">
                      turn any lecture into active mastery.
                    </span>
                  </h1>
                  <p className="mt-3 max-w-xl text-slate-600 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed">
                    Convert PDFs, PowerPoint slides, classroom recordings, or YouTube lectures into{" "}
                    <span className="text-slate-900 dark:text-white font-semibold">
                      3D spaced-recall flashcards
                    </span>
                    ,{" "}
                    <span className="text-sky-700 dark:text-sky-300 font-semibold">
                      exit-exam quizzes
                    </span>
                    , and{" "}
                    <span className="text-emerald-600 dark:text-emerald-300 font-semibold">
                      2-host audio briefings
                    </span>
                    .
                  </p>
                </div>

                {/* Live 4-Tile Telemetry HUD */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
                  <div className="rounded-2xl border border-sky-200/80 dark:border-white/10 bg-white/90 dark:bg-white/[0.06] p-3.5 shadow-2xs backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-300 text-[11px] font-semibold">
                      <Layers className="size-3.5 text-sky-500 dark:text-cyan-400" />
                      <span>Study Sets</span>
                    </div>
                    <p className="mt-1 text-xl font-black text-slate-900 dark:text-white tabular-nums">
                      {activeSets.length}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-amber-200/80 dark:border-amber-400/25 bg-white/90 dark:bg-amber-400/10 p-3.5 shadow-2xs backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-200 text-[11px] font-semibold">
                      <Brain className="size-3.5 text-amber-500 dark:text-amber-300" />
                      <span>Flashcards</span>
                    </div>
                    <p className="mt-1 text-xl font-black text-amber-600 dark:text-amber-300 tabular-nums">
                      {totalFlashcards}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-400/25 bg-white/90 dark:bg-emerald-400/10 p-3.5 shadow-2xs backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-200 text-[11px] font-semibold">
                      <TrendingUp className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Avg. Mastery</span>
                    </div>
                    <p className="mt-1 text-xl font-black text-emerald-600 dark:text-emerald-300 tabular-nums">
                      {avgMastery}%
                    </p>
                  </div>

                  <div className="rounded-2xl border border-orange-200/80 dark:border-orange-400/25 bg-white/90 dark:bg-orange-400/10 p-3.5 shadow-2xs backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-orange-600 dark:text-orange-200 text-[11px] font-semibold">
                      <Flame className="size-3.5 text-orange-500 dark:text-orange-400" />
                      <span>Streak</span>
                    </div>
                    <p className="mt-1 text-xl font-black text-orange-600 dark:text-orange-300 tabular-nums">
                      {streakDays}d
                    </p>
                  </div>
                </div>

                {/* 1-Click Starter MoE Curriculum Strip */}
                <div className="pt-1 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <GraduationCap className="size-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Instant MoE Starter Sets:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {CURRICULUM_QUICK_SETS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectQuickSet?.(item.id)}
                        className="group inline-flex items-center gap-2 rounded-xl border border-sky-200/80 dark:border-white/12 bg-white/90 dark:bg-white/[0.06] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-white/12 hover:border-sky-300 dark:hover:border-white/25 transition cursor-pointer backdrop-blur-xs shadow-2xs"
                      >
                        <span
                          className={cn(
                            "rounded-md border px-1.5 py-0.2 text-[10px] font-mono font-bold",
                            item.accent,
                          )}
                        >
                          {item.code}
                        </span>
                        <span>{item.title}</span>
                        <ChevronRight className="size-3 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── Right 5 Cols: Luminous White-Blue / Midnight Ingestion Console ── */}
              <div className="lg:col-span-5">
                <div className="relative overflow-hidden rounded-3xl border border-sky-200/90 dark:border-white/15 bg-white/95 dark:bg-[color:var(--s2e-night-bar,#0a0f1d)]/90 p-5 shadow-xl shadow-sky-900/5 dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.65)] backdrop-blur-xl">
                  {/* Top sky-blue hairline */}
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sky-400 via-blue-500 to-cyan-400" />

                  {/* Console Header */}
                  <div className="flex items-center justify-between gap-2 pb-3.5">
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <span className="relative flex size-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex size-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                      </span>
                      <span>AI Study Generator</span>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      5 Input Modes
                    </span>
                  </div>

                  {/* 5-Tab Console Mode Switcher */}
                  <div className="grid grid-cols-5 gap-1 rounded-2xl border border-sky-200/70 dark:border-white/10 bg-sky-50/70 dark:bg-white/[0.04] p-1">
                    {INGESTION_HUBS.map((hub) => {
                      const Icon = hub.icon;
                      const isActive = consoleTab === hub.id;
                      return (
                        <button
                          key={hub.id}
                          type="button"
                          onClick={() => setConsoleTab(hub.id)}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[10px] font-bold transition-all cursor-pointer",
                            isActive
                              ? "bg-white dark:bg-white/15 text-sky-900 dark:text-white shadow-xs ring-1 ring-sky-200 dark:ring-white/20"
                              : "text-slate-500 dark:text-slate-400 hover:text-sky-800 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-white/[0.05]",
                          )}
                          title={hub.label}
                        >
                          <Icon
                            className={cn(
                              "size-3.5",
                              isActive ? "text-sky-600 dark:text-sky-300" : "text-slate-400",
                            )}
                          />
                          <span className="truncate max-w-full">{hub.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Mode Panel */}
                  <div className="mt-4">
                    {consoleTab === "files" ? (
                      <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={cn(
                          "group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition-all duration-200 cursor-pointer min-h-[210px]",
                          isDraggingOver
                            ? "border-sky-400 bg-sky-50 dark:bg-cyan-500/15 ring-4 ring-sky-400/20"
                            : "border-sky-200 dark:border-white/15 bg-sky-50/40 dark:bg-white/[0.03] hover:border-sky-400 dark:hover:border-cyan-400/50 hover:bg-sky-50/80 dark:hover:bg-white/[0.06]",
                        )}
                      >
                        <div className="relative mb-3 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-lg shadow-sky-500/20 group-hover:scale-105 transition-transform">
                          <Upload className="size-5" />
                        </div>

                        <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-cyan-300 transition-colors">
                          {isDraggingOver
                            ? "Drop Files to Generate!"
                            : "Drop Lecture Files or Browse"}
                        </h3>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                          Instant extraction from PDF, PowerPoint slides, Word notes, or page
                          photos.
                        </p>

                        <div className="mt-3.5 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-1.5 text-xs font-bold text-white shadow-md group-hover:brightness-110 transition">
                            <Upload className="size-3.5" />
                            Browse Files
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenCreateWithTab?.("files");
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-200 dark:border-white/15 bg-white dark:bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-sky-900 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-white/10 dark:hover:text-white transition cursor-pointer"
                          >
                            Multi-Source
                          </button>
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          <span className="rounded bg-white dark:bg-white/8 border border-sky-100 dark:border-transparent px-1.5 py-0.5 text-slate-600 dark:text-slate-300">
                            .PDF
                          </span>
                          <span className="rounded bg-white dark:bg-white/8 border border-sky-100 dark:border-transparent px-1.5 py-0.5 text-slate-600 dark:text-slate-300">
                            .PPTX
                          </span>
                          <span className="rounded bg-white dark:bg-white/8 border border-sky-100 dark:border-transparent px-1.5 py-0.5 text-slate-600 dark:text-slate-300">
                            .DOCX
                          </span>
                          <span className="rounded bg-white dark:bg-white/8 border border-sky-100 dark:border-transparent px-1.5 py-0.5 text-slate-600 dark:text-slate-300">
                            .JPG/PNG
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col justify-between rounded-2xl border border-sky-200/80 dark:border-white/12 bg-sky-50/40 dark:bg-white/[0.03] p-5 min-h-[210px]">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <div
                              className={cn(
                                "flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg",
                                activeHub.accentGradient,
                              )}
                            >
                              <activeHub.icon className="size-5" />
                            </div>
                            <span className="rounded-full border border-sky-200 dark:border-white/15 bg-white dark:bg-white/10 px-2.5 py-0.5 text-[10px] font-mono font-bold text-sky-700 dark:text-slate-200">
                              {activeHub.badge}
                            </span>
                          </div>

                          <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                            {activeHub.label}
                          </h3>
                          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {activeHub.description}
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-sky-200/60 dark:border-white/10 flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {activeHub.tag}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenCreateWithTab?.(activeHub.id)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r px-3.5 py-2 text-xs font-bold text-white shadow-md hover:brightness-110 active:scale-95 transition shrink-0 cursor-pointer",
                              activeHub.accentGradient,
                            )}
                          >
                            <span>{activeHub.cta}</span>
                            <ChevronRight className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Console Footer Output Capabilities */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 dark:border-white/10 pt-3 text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                    <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                      <CheckCircle2 className="size-3 text-emerald-500 dark:text-emerald-400" />
                      Builds 3D Cards, Quiz, Notes &amp; Audio
                    </span>
                    <span className="flex items-center gap-1 font-mono text-sky-600 dark:text-cyan-300">
                      <Headphones className="size-3" /> 1-Click Study Pack
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* AI Provider Settings Modal */}
      <AiProviderSettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </div>
  );
}
