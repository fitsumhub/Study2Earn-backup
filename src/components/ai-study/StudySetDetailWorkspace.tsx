import {
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit2,
  FileText,
  Download,
  FileCode,
  Headphones,
  HelpCircle,
  Pencil,
  Printer,
  Share2,
  Sparkles,
  Star,
  X,
  Zap,
} from "lucide-react";
import React, { lazy, Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useNotesReadPct } from "@/lib/aplus/notes-progress";
import {
  addFlashcardToSet,
  getStudySets,
  toggleFavoriteStudySet,
  updateFlashcardMastery,
  updateStudySet,
  type FlashcardMastery,
  type StudySet,
} from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { sourceOfSet } from "@/lib/aplus/source";
import { OfflineNotice } from "./OfflineNotice";
import { StudyPanelSkeleton } from "./StudySkeletons";
import type { PodcastEpisode } from "./types";

const AiPodcastPlayer = lazy(() =>
  import("./AiPodcastPlayer").then((m) => ({ default: m.AiPodcastPlayer })),
);
const FlashcardsMode = lazy(() =>
  import("./FlashcardsMode").then((m) => ({ default: m.FlashcardsMode })),
);
const StudySetFillBlanksTab = lazy(() =>
  import("./StudySetFillBlanksTab").then((m) => ({ default: m.StudySetFillBlanksTab })),
);
const StudySetNotesTab = lazy(() =>
  import("./StudySetNotesTab").then((m) => ({ default: m.StudySetNotesTab })),
);
const StudySetQuizTab = lazy(() =>
  import("./StudySetQuizTab").then((m) => ({ default: m.StudySetQuizTab })),
);
const StudySetSourcesTab = lazy(() =>
  import("./StudySetSourcesTab").then((m) => ({ default: m.StudySetSourcesTab })),
);
const StudySetSummaryTab = lazy(() =>
  import("./StudySetSummaryTab").then((m) => ({ default: m.StudySetSummaryTab })),
);
const StudySetWrittenTab = lazy(() =>
  import("./StudySetWrittenTab").then((m) => ({ default: m.StudySetWrittenTab })),
);
const StudySetDeepLearningCopilot = lazy(() =>
  import("./StudySetDeepLearningCopilot").then((m) => ({
    default: m.StudySetDeepLearningCopilot,
  })),
);

function NotesReadBadge({ studySet }: { studySet: StudySet }) {
  const readPct = useNotesReadPct(studySet);
  return (
    <div className="hidden sm:inline-flex items-center gap-1 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-2.5 py-1 text-xs font-bold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300 tabular-nums">
      <BookOpen className="size-3" />
      <span>{readPct}% Read</span>
    </div>
  );
}

export type StudySetTabKey =
  | "notes"
  | "flashcards"
  | "quiz"
  | "summary"
  | "written"
  | "fillblanks"
  | "tutor"
  | "sources"
  | "overview"
  | "podcast";

interface StudySetDetailWorkspaceProps {
  studySet: StudySet;
  initialTab?: StudySetTabKey;
  onBackToLibrary: () => void;
  onStudySetUpdated?: () => void;
  onSelectStudySet?: (setId: string, tab?: string) => void;
}

function getEffectivePodcast(studySet: StudySet): PodcastEpisode {
  if (studySet.podcast?.dialogue && studySet.podcast.dialogue.length > 0) {
    return {
      title: studySet.podcast.title || `${studySet.title} Audio Brief`,
      hosts: studySet.podcast.hosts || ["Alex", "Jordan"],
      durationEstimate: studySet.podcast.durationEstimate || "3-4 min",
      dialogue: studySet.podcast.dialogue.map((d) => ({
        id: d.id,
        speaker: d.speaker.includes("Alex") ? "Alex" : "Jordan",
        role: d.role || (d.speaker.includes("Alex") ? "Tutor" : "Scholar"),
        text: d.text,
      })),
    };
  }

  const summaryText =
    studySet.notes?.summary ||
    (typeof studySet.overview === "string"
      ? studySet.overview
      : studySet.overview?.academicContext) ||
    `Essential curriculum concepts and review points for ${studySet.title}.`;
  const keyPoints = studySet.notes?.keyConcepts?.slice(0, 4) || [];

  return {
    title: `${studySet.title} — Executive Audio Review`,
    hosts: ["Alex", "Jordan"],
    durationEstimate: "3-4 min",
    dialogue: [
      {
        id: "d-1",
        speaker: "Alex",
        role: "Tutor",
        text: `Welcome scholars to today's high-yield audio overview of ${studySet.title}. Today, we're zeroing in on key concepts tested on university semester and exit exams.`,
      },
      {
        id: "d-2",
        speaker: "Jordan",
        role: "Scholar",
        text: `Thanks Alex! Looking at the course syllabus, our primary core focus is: ${summaryText.slice(0, 180)}.`,
      },
      ...keyPoints.map((kp, idx) => ({
        id: `d-kp-${idx}`,
        speaker: (idx % 2 === 0 ? "Alex" : "Jordan") as "Alex" | "Jordan",
        role: idx % 2 === 0 ? "Tutor" : "Scholar",
        text: `${kp.concept}: ${kp.explanation}. Key exit exam takeaway: ${kp.examTip || "Master the fundamental definitions and conditions."}`,
      })),
      {
        id: "d-end",
        speaker: "Alex",
        role: "Tutor",
        text: `Make sure to review the 3D flashcards and practice quiz right after this audio briefing to solidify your active recall score!`,
      },
    ],
  };
}

export function StudySetDetailWorkspace({
  studySet,
  initialTab = "notes",
  onBackToLibrary,
  onStudySetUpdated,
  onSelectStudySet,
}: StudySetDetailWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<StudySetTabKey>(
    initialTab === "overview" ? "notes" : initialTab,
  );
  const [isFav, setIsFav] = useState(studySet.isFavorite);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState(studySet.title);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [focusWeakInQuiz, setFocusWeakInQuiz] = useState(false);
  const navScrollRef = React.useRef<HTMLDivElement>(null);

  const scrollNav = (direction: "left" | "right") => {
    if (navScrollRef.current) {
      navScrollRef.current.scrollBy({
        left: direction === "left" ? -220 : 220,
        behavior: "smooth",
      });
    }
  };

  const effectivePodcast = useMemo(() => getEffectivePodcast(studySet), [studySet]);

  const allSets = useMemo(() => getStudySets(), []);

  const handleExportMarkdown = () => {
    let md = `# ${studySet.title}\n`;
    md += `**Subject:** ${studySet.subject} | **Course Code:** ${studySet.courseCode || "N/A"}\n\n`;
    if (studySet.overview) md += `## Overview\n${studySet.overview}\n\n`;
    if (studySet.notes?.summary) md += `## Executive Summary\n${studySet.notes.summary}\n\n`;
    if (studySet.notes?.keyConcepts && studySet.notes.keyConcepts.length > 0) {
      md += `## Key Concepts\n`;
      studySet.notes.keyConcepts.forEach((kc) => {
        md += `### ${kc.concept}\n${kc.explanation}\n`;
        if (kc.examTip) md += `*Exam Tip:* ${kc.examTip}\n`;
        md += `\n`;
      });
    }
    if (studySet.notes?.formulasAndRules && studySet.notes.formulasAndRules.length > 0) {
      md += `## Key Formulas & Axioms\n`;
      studySet.notes.formulasAndRules.forEach((f) => {
        md += `### ${f.title}\n\`${f.formula}\`\n${f.explanation}\n\n`;
      });
    }
    if (studySet.flashcards && studySet.flashcards.length > 0) {
      md += `## Active Recall Flashcards (${studySet.flashcards.length} cards)\n`;
      studySet.flashcards.forEach((fc, i) => {
        md += `**Q${i + 1}:** ${fc.front}\n**A:** ${fc.back}\n\n`;
      });
    }
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${studySet.title.replace(/[^a-zA-Z0-9_-]/g, "_")}_StudyGuide.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Markdown study guide exported!");
    setIsExportOpen(false);
  };

  const handleExportAnki = () => {
    if (studySet.flashcards.length === 0) {
      toast.error("No flashcards to export.");
      return;
    }
    const tsv = studySet.flashcards
      .map(
        (fc) =>
          `${fc.front.replace(/\t/g, " ")}\t${fc.back.replace(/\t/g, " ")}\t${fc.topic || ""}`,
      )
      .join("\n");
    const blob = new Blob([tsv], { type: "text/tab-separated-values;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${studySet.title.replace(/[^a-zA-Z0-9_-]/g, "_")}_AnkiDeck.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Anki flashcard deck exported (.txt)!");
    setIsExportOpen(false);
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify(studySet, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${studySet.title.replace(/[^a-zA-Z0-9_-]/g, "_")}_StudyPack.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("JSON study pack exported!");
    setIsExportOpen(false);
  };

  const handlePrintStudyGuide = () => {
    setIsExportOpen(false);
    setTimeout(() => {
      if (typeof window !== "undefined") {
        window.print();
      }
    }, 200);
  };

  const handleTabSelect = (tabKey: StudySetTabKey) => {
    setActiveTab(tabKey);
    if (tabKey !== "quiz") setFocusWeakInQuiz(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("set", studySet.id);
      url.searchParams.set("tab", tabKey);
      window.history.replaceState({}, "", url);
    }
  };

  const handleToggleFavorite = () => {
    const newFav = toggleFavoriteStudySet(studySet.id);
    setIsFav(newFav);
    onStudySetUpdated?.();
    toast.success(newFav ? "Added to favorites" : "Removed from favorites");
  };

  const handleSaveRename = () => {
    if (!renameTitle.trim()) return;
    updateStudySet(studySet.id, { title: renameTitle.trim() });
    setIsRenameOpen(false);
    onStudySetUpdated?.();
    toast.success("Study set renamed");
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      const url = `${window.location.origin}/ai-study?set=${studySet.id}&tab=${activeTab}`;
      navigator.clipboard.writeText(url);
      setCopiedShare(true);
      toast.success("Study set link copied to clipboard!");
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const tabsConfig: Array<{
    key: StudySetTabKey;
    label: string;
    tagline: string;
    icon: React.ElementType;
    badge?: number | string;
    iconColor: string;
    activeBgGlow: string;
    indicatorColor: string;
  }> = [
    {
      key: "notes",
      label: "AI Summary",
      tagline: "Structured Academic Monograph & Core Derivations",
      icon: FileText,
      iconColor: "text-blue-600 dark:text-blue-400",
      activeBgGlow: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      indicatorColor: "bg-blue-600 dark:bg-blue-400",
    },
    {
      key: "flashcards",
      label: "Flashcards",
      tagline: "Active Recall & 3D Spaced Repetition Decks",
      icon: Brain,
      badge: studySet.flashcards.length,
      iconColor: "text-amber-500 dark:text-amber-400",
      activeBgGlow: "bg-amber-500/15 text-amber-500 dark:text-amber-400",
      indicatorColor: "bg-amber-500 dark:bg-amber-400",
    },
    {
      key: "quiz",
      label: "Practice Quiz",
      tagline: "Curriculum Multiple-Choice & Exam Mode Simulation",
      icon: HelpCircle,
      badge: studySet.quizzes.length,
      iconColor: "text-purple-600 dark:text-purple-400",
      activeBgGlow: "bg-purple-500/15 text-purple-600 dark:text-purple-400",
      indicatorColor: "bg-purple-600 dark:bg-purple-400",
    },
    {
      key: "summary",
      label: "Cheat Sheet",
      tagline: "High-Yield Formulas, Axioms & Distractor Traps",
      icon: Zap,
      iconColor: "text-orange-500 dark:text-orange-400",
      activeBgGlow: "bg-orange-500/15 text-orange-500 dark:text-orange-400",
      indicatorColor: "bg-orange-500 dark:bg-orange-400",
    },
    {
      key: "written",
      label: "Written Test",
      tagline: "Rubric-Graded Descriptive Problem Assessments",
      icon: Pencil,
      badge: studySet.writtenTests.length,
      iconColor: "text-emerald-600 dark:text-emerald-400",
      activeBgGlow: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      indicatorColor: "bg-emerald-600 dark:bg-emerald-400",
    },
    {
      key: "fillblanks",
      label: "Fill in the Blanks",
      tagline: "Terminology Drills & Active Recall Exercises",
      icon: CheckCircle2,
      badge: studySet.fillBlanks.length,
      iconColor: "text-cyan-600 dark:text-cyan-400",
      activeBgGlow: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
      indicatorColor: "bg-cyan-600 dark:bg-cyan-400",
    },
    {
      key: "tutor",
      label: "AI Tutor",
      tagline: "24/7 Contextual Reasoning & Chapter Copilot",
      icon: Sparkles,
      iconColor: "text-rose-500 dark:text-rose-400",
      activeBgGlow: "bg-rose-500/15 text-rose-500 dark:text-rose-400",
      indicatorColor: "bg-rose-500 dark:bg-rose-400",
    },
    {
      key: "podcast",
      label: "Audio Overview",
      tagline: "Dual-Host AI Lecture Discussion & Audio Review",
      icon: Headphones,
      badge: "Audio",
      iconColor: "text-pink-600 dark:text-pink-400",
      activeBgGlow: "bg-pink-500/15 text-pink-600 dark:text-pink-400",
      indicatorColor: "bg-pink-600 dark:bg-pink-400",
    },
    {
      key: "sources",
      label: "Source Notes",
      tagline: "Verified Raw Lecture Notes & Syllabus Transcripts",
      icon: BookOpen,
      badge: studySet.sources?.length || undefined,
      iconColor: "text-slate-600 dark:text-slate-300",
      activeBgGlow: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
      indicatorColor: "bg-slate-600 dark:bg-slate-400",
    },
  ];

  const activeTabConfig = tabsConfig.find((t) => t.key === activeTab) || tabsConfig[0];

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950 pb-20">
      {/* ── Top Sticky Workspace Navigation Bar ── */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200/80 bg-white/95 px-4 sm:px-6 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/95 shadow-xs transition-colors">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-2.5">
          {/* Brand + Back & Study Set Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 group mr-0.5 sm:mr-1 text-slate-900 dark:text-white shrink-0"
              title="Study2Earn Home"
            >
              <div className="size-7 rounded-lg bg-brand-navy dark:bg-indigo-600 grid place-items-center text-white font-serif font-bold text-xs transition-transform group-hover:scale-105 shadow-2xs">
                S
              </div>
              <span className="hidden lg:inline font-serif text-sm font-bold tracking-tight">
                Study2Earn
              </span>
            </Link>

            <div className="hidden lg:block h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onBackToLibrary}
              className="h-8 px-2 sm:px-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 shrink-0 rounded-xl"
            >
              <ArrowLeft className="size-3.5 sm:size-4 mr-1 sm:mr-1.5" />
              <span>Library</span>
            </Button>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-[10px] font-bold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-200/60 dark:border-blue-900/60 shrink-0">
                {studySet.courseCode || studySet.subject}
              </span>

              <h1 className="truncate font-serif text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight max-w-[120px] xs:max-w-[180px] sm:max-w-[240px] md:max-w-[320px] lg:max-w-[420px]">
                {studySet.title}
              </h1>

              <button
                type="button"
                onClick={() => {
                  setRenameTitle(studySet.title);
                  setIsRenameOpen(true);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg transition hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                title="Rename study set"
                aria-label="Rename study set"
              >
                <Edit2 className="size-3" />
              </button>

              {/* Course / Chapter Switcher Dropdown */}
              {allSets.length > 1 && (
                <div className="hidden lg:flex items-center gap-1.5 ml-1.5 border-l border-slate-200 dark:border-slate-800 pl-2 shrink-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold shrink-0">
                    Chapter:
                  </span>
                  <select
                    aria-label="Switch course chapter"
                    value={studySet.id}
                    onChange={(e) => {
                      if (onSelectStudySet) {
                        onSelectStudySet(e.target.value, activeTab);
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer max-w-[150px] lg:max-w-[200px] xl:max-w-[260px] truncate outline-hidden focus:ring-1 focus:ring-brand-navy"
                  >
                    {allSets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.courseCode ? `[${s.courseCode}] ` : ""}
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Action buttons on right */}
          <div className="flex items-center gap-1.5 shrink-0">
            {studySet.isSample && (
              <span className="hidden sm:inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/60 dark:text-sky-300">
                Sample set
              </span>
            )}
            <NotesReadBadge studySet={studySet} />
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-100/80 px-2.5 py-1 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-200 shadow-2xs">
              <Sparkles className="size-3 text-amber-500 fill-amber-500/20" />
              <span>{studySet.progress.overallPct}% Mastered</span>
            </div>

            <button
              type="button"
              onClick={handleToggleFavorite}
              className={cn(
                "rounded-xl p-1.5 transition cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800",
                isFav
                  ? "text-amber-500 hover:text-amber-600"
                  : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200",
              )}
              title={isFav ? "Favorited" : "Add to favorites"}
              aria-label={isFav ? "Favorited" : "Add to favorites"}
            >
              <Star className={cn("size-4", isFav && "fill-amber-400")} />
            </button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsExportOpen(true)}
              className="h-8 px-2.5 text-xs font-semibold rounded-xl border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="size-3.5 sm:mr-1 text-blue-500" />
              <span className="hidden xs:inline">Export</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsShareOpen(true)}
              className="h-8 px-2.5 text-xs font-semibold rounded-xl border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Share2 className="size-3.5 sm:mr-1" />
              <span className="hidden xs:inline">Share</span>
            </Button>
          </div>
        </div>
      </header>

      {/* ── Ultra-Professional Segmented Study Tab Bar ── */}
      <nav
        aria-label="Study modes"
        className="sticky top-14 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90 shadow-2xs transition-colors"
      >
        <div className="mx-auto max-w-5xl px-3 sm:px-6 py-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollNav("left")}
              aria-label="Scroll study tabs left"
              className="hidden sm:flex lg:hidden size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shadow-2xs cursor-pointer"
            >
              <ChevronLeft className="size-3.5" />
            </button>

            <div
              ref={navScrollRef}
              className="flex flex-1 items-center justify-start lg:justify-center gap-1 overflow-x-auto no-scrollbar scrollbar-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-1 rounded-xl bg-slate-100/85 dark:bg-slate-950/75 border border-slate-200/70 dark:border-slate-800/70 scroll-smooth"
            >
              {tabsConfig.map((t) => {
                const Icon = t.icon;
                const isActive = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleTabSelect(t.key)}
                    className={cn(
                      "group relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 sm:px-3 text-xs font-semibold transition-all duration-200 cursor-pointer select-none",
                      isActive
                        ? "bg-white text-slate-950 shadow-xs border border-slate-200/90 dark:bg-slate-800 dark:text-white dark:border-slate-700/80 font-bold"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/40 font-medium",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-md transition-transform group-hover:scale-110",
                        isActive ? t.activeBgGlow : "bg-transparent",
                      )}
                    >
                      <Icon className={cn("size-3.5", t.iconColor)} />
                    </span>
                    <span>{t.label}</span>
                    {t.badge !== undefined && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none border transition-colors",
                          isActive
                            ? "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600"
                            : "bg-slate-200/70 text-slate-600 border-transparent dark:bg-slate-800 dark:text-slate-400",
                        )}
                      >
                        {t.badge}
                      </span>
                    )}
                    {isActive && (
                      <span
                        className={cn(
                          "absolute -bottom-1 left-1/2 -translate-x-1/2 h-0.5 w-5 rounded-full shadow-xs",
                          t.indicatorColor,
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => scrollNav("right")}
              aria-label="Scroll tabs right"
              className="hidden sm:flex lg:hidden size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shadow-2xs cursor-pointer"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </nav>

      {/* ── Active Tab Workspace Area ── */}
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-4 sm:py-6">
        {(() => {
          const src = sourceOfSet(studySet);
          const share = src?.source === "offline" ? "all" : src?.source === "mixed" ? "some" : null;
          return share ? <OfflineNotice share={share} what="study materials" /> : null;
        })()}
        {/* Subtle Executive Header for Active Mode (omitted on Notes tab to avoid duplicating its monograph header) */}
        {activeTabConfig && activeTab !== "notes" && activeTab !== "overview" && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3.5 dark:border-slate-800/60 animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8.5 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
                <activeTabConfig.icon className={cn("size-4", activeTabConfig.iconColor)} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                    {activeTabConfig.label}
                  </h2>
                  <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                    {studySet.courseCode || studySet.subject}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeTabConfig.tagline}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400 dark:text-slate-500 text-[11px]">
                Chapter:{" "}
                <strong className="text-slate-700 dark:text-slate-300 font-semibold">
                  {studySet.title}
                </strong>
              </span>
            </div>
          </div>
        )}

        {/* 1. AI NOTES & FORMULAS (PRIMARY ACADEMIC SUMMARY) */}
        {(activeTab === "notes" || activeTab === "overview") && (
          <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
            <StudySetNotesTab
              studySet={studySet}
              onStudySetUpdated={onStudySetUpdated}
              onNavigateTab={(tab) => handleTabSelect(tab as StudySetTabKey)}
            />
          </Suspense>
        )}

        {/* 2. FLASHCARDS */}
        {activeTab === "flashcards" && (
          <Suspense fallback={<StudyPanelSkeleton variant="cards" />}>
            <FlashcardsMode
              initialFlashcards={studySet.flashcards}
              subjectTitle={studySet.title}
              onMasteryChange={(cardId, mastery) => {
                updateFlashcardMastery(studySet.id, cardId, mastery as FlashcardMastery);
                onStudySetUpdated?.();
              }}
              onCardAdd={(card) => {
                addFlashcardToSet(studySet.id, card);
                onStudySetUpdated?.();
              }}
              onNavigateTab={(tab) => handleTabSelect(tab as StudySetTabKey)}
            />
          </Suspense>
        )}

        {/* 3. AI QUIZ */}
        {activeTab === "quiz" && (
          <Suspense fallback={<StudyPanelSkeleton variant="quiz" />}>
            <StudySetQuizTab
              studySet={studySet}
              initialFocusWeak={focusWeakInQuiz}
              onNavigateTab={(tab) => handleTabSelect(tab as StudySetTabKey)}
              onStudySetUpdated={onStudySetUpdated}
            />
          </Suspense>
        )}

        {/* 4. WRITTEN TEST */}
        {activeTab === "written" && (
          <Suspense fallback={<StudyPanelSkeleton variant="quiz" />}>
            <StudySetWrittenTab
              studySet={studySet}
              onStudySetUpdated={onStudySetUpdated}
              onNavigateTab={(tab) => handleTabSelect(tab as StudySetTabKey)}
            />
          </Suspense>
        )}

        {/* 5. FILL IN THE BLANKS */}
        {activeTab === "fillblanks" && (
          <Suspense fallback={<StudyPanelSkeleton variant="quiz" />}>
            <StudySetFillBlanksTab
              studySet={studySet}
              onStudySetUpdated={onStudySetUpdated}
              onNavigateTab={(tab) => handleTabSelect(tab as StudySetTabKey)}
            />
          </Suspense>
        )}

        {/* 6. SUMMARY & CHEAT SHEET */}
        {activeTab === "summary" && (
          <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
            <StudySetSummaryTab
              studySet={studySet}
              onStudySetUpdated={onStudySetUpdated}
              onNavigateTab={(tab) => handleTabSelect(tab as StudySetTabKey)}
            />
          </Suspense>
        )}

        {/* 7. AI TUTOR & DEEP LEARNING COPILOT */}
        {activeTab === "tutor" && (
          <Suspense fallback={<StudyPanelSkeleton variant="list" />}>
            <StudySetDeepLearningCopilot
              studySet={studySet}
              onNavigateTab={(tab) => handleTabSelect(tab as StudySetTabKey)}
            />
          </Suspense>
        )}

        {/* 8. AUDIO OVERVIEW / AI PODCAST PLAYER */}
        {activeTab === "podcast" && (
          <Suspense fallback={<StudyPanelSkeleton variant="list" />}>
            <div className="animate-in fade-in-0 duration-200">
              <AiPodcastPlayer podcast={effectivePodcast} />
            </div>
          </Suspense>
        )}

        {/* 9. SOURCE NOTES & RAW MATERIALS */}
        {activeTab === "sources" && (
          <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
            <StudySetSourcesTab studySet={studySet} />
          </Suspense>
        )}
      </div>

      {/* ── Rename Modal ── */}
      {isRenameOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
              Rename Study Set
            </h3>
            <Input
              autoFocus
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              className="text-sm font-medium"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsRenameOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveRename}
                className="bg-brand-navy hover:bg-brand-navy/90 text-white font-bold"
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Share Modal ── */}
      {isShareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Share2 className="size-4 text-blue-500" />
                Share Study Set
              </h3>
              <button
                type="button"
                onClick={() => setIsShareOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="size-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Anyone with this link can practice your flashcards, quizzes, and written tests on
              Study2Earn:
            </p>

            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/60">
              <input
                readOnly
                value={
                  typeof window !== "undefined"
                    ? `${window.location.origin}/ai-study?set=${studySet.id}&tab=${activeTab}`
                    : ""
                }
                className="flex-1 bg-transparent text-xs text-slate-700 dark:text-slate-300 font-mono outline-hidden truncate"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleShare}
                className="bg-brand-navy hover:bg-brand-navy/90 text-white text-xs shrink-0"
              >
                {copiedShare ? (
                  <>
                    <Check className="size-3.5 mr-1 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 mr-1" />
                    Copy Link
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Export & Print Modal ── */}
      {isExportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Download className="size-4" />
                </div>
                <div>
                  <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                    Export & Print Study Set
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {studySet.title} • {studySet.subject}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExportOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="size-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Export your study materials for offline review, printing, or external flashcard apps:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Option 1: Print / PDF */}
              <button
                type="button"
                onClick={handlePrintStudyGuide}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-3.5 text-left transition hover:border-blue-500 hover:bg-blue-50/50 dark:border-slate-800 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/20 group cursor-pointer"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform">
                  <Printer className="size-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Print / Save PDF
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Print full study notes, cheat sheet & formulas
                  </p>
                </div>
              </button>

              {/* Option 2: Markdown */}
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-3.5 text-left transition hover:border-purple-500 hover:bg-purple-50/50 dark:border-slate-800 dark:hover:border-purple-500/50 dark:hover:bg-purple-950/20 group cursor-pointer"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 group-hover:scale-105 transition-transform">
                  <FileText className="size-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Markdown (.md)</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Academic monograph for Obsidian, Notion or GitHub
                  </p>
                </div>
              </button>

              {/* Option 3: Anki Deck */}
              <button
                type="button"
                onClick={handleExportAnki}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-3.5 text-left transition hover:border-amber-500 hover:bg-amber-50/50 dark:border-slate-800 dark:hover:border-amber-500/50 dark:hover:bg-amber-950/20 group cursor-pointer"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
                  <Brain className="size-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Anki Deck (.txt)
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {studySet.flashcards.length} cards tab-separated for Anki import
                  </p>
                </div>
              </button>

              {/* Option 4: Full JSON */}
              <button
                type="button"
                onClick={handleExportJson}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-3.5 text-left transition hover:border-emerald-500 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:border-emerald-500/50 dark:hover:bg-emerald-950/20 group cursor-pointer"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <FileCode className="size-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    JSON Pack (.json)
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Complete backup with quizzes, rubrics & sources
                  </p>
                </div>
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsExportOpen(false)}
                className="text-xs font-semibold"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
