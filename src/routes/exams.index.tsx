import { useLiveRates } from "@/hooks/use-live-rates";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpDown,
  Brain,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  ClipboardList,
  Clock,
  Code2,
  Coins,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  LayoutGrid,
  LayoutList,
  Play,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  Star,
  Stethoscope,
  Target,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { ComingSoonGate } from "@/components/coming-soon-gate";
import { CourseCover } from "@/components/course-cover";
import { BackToTop, SiteFooter, SiteHeader } from "@/components/site-chrome";
import { useAuth } from "@/hooks/use-auth";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useWallet } from "@/hooks/use-wallet";
import { useExamAccess, useIsLiveExam } from "@/hooks/use-exam-access";
import { usePublishedExitPrograms } from "@/hooks/use-published-exit-programs";
import { useExamsCatalog, type EnrichedExamCourse } from "@/hooks/use-exams-catalog";
import { useMistakes } from "@/hooks/use-mistakes";
import { useModelCatalog } from "@/hooks/use-model-catalog";
import {
  getModelCategory,
  modelCourseFor,
  modelPassRate,
  type ModelCatalogCategory,
  type ModelCategoryId,
} from "@/lib/model-exams";
import { STUDY_TRACK_LABELS } from "@/lib/auth-data";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/exams/")({
  head: () =>
    buildSeoHead({
      title: "MoE Exit Exam Practice Arena — Ethiopian University Mock Exams",
      description:
        "Exit exam practice for Ethiopian university students: timed chapter mock exams with explanations. Pass to earn XP you can withdraw as ETB.",
      path: "/exams",
      keywords:
        "Ethiopian exit exam practice, MoE university exit exam questions, natural science exit exam, social science exit exam, Ethiopian university past questions",
    }),
  component: ExamsPage,
});

// ─── Constants ────────────────────────────────────────────────────────────────

const CATEGORY_META: Record<
  string,
  { pill: string; badge: string; accent: string; icon: typeof Target }
> = {
  "Natural Science": {
    pill: "bg-sky-500 text-white",
    badge:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/80",
    accent: "text-sky-600 dark:text-sky-400",
    icon: CircleDot,
  },
  "Social Science": {
    pill: "bg-blue-500 text-white",
    badge:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/80",
    accent: "text-blue-600 dark:text-blue-400",
    icon: Compass,
  },
  Common: {
    pill: "bg-amber-400 text-slate-950",
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80",
    accent: "text-amber-600 dark:text-amber-400",
    icon: Star,
  },
};

const CATEGORIES = ["All", "Natural Science", "Social Science", "Common"] as const;
const EXIT_DEPARTMENTS = ["All", "Computing", "Business", "Law", "Health"] as const;
const LEVELS = ["freshman", "exit", "model"] as const;
type ExamLevelFilter = (typeof LEVELS)[number];

const EXIT_DEPT_META: Record<string, { pill: string; badge: string; icon: typeof Target }> = {
  Computing: {
    pill: "bg-cyan-600 text-white",
    badge:
      "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/80",
    icon: Code2,
  },
  Engineering: {
    pill: "bg-indigo-600 text-white",
    badge:
      "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/80",
    icon: Target,
  },
  Business: {
    pill: "bg-emerald-600 text-white",
    badge:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80",
    icon: Briefcase,
  },
  Law: {
    pill: "bg-rose-700 text-white",
    badge:
      "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80",
    icon: Scale,
  },
  Health: {
    pill: "bg-teal-600 text-white",
    badge:
      "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/80",
    icon: Stethoscope,
  },
};

type GameMode = "all" | "speed" | "national" | "in-progress" | "mastered" | "mistakes";
type SortOption = "recommended" | "etb" | "duration" | "pass-rate" | "progress";

const SCORE_GRADE = (score: number) => {
  if (score >= 90) {
    return {
      label: "A+",
      color:
        "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800",
    };
  }
  if (score >= 80) {
    return {
      label: "A",
      color:
        "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800",
    };
  }
  if (score >= 70) {
    return {
      label: "B",
      color:
        "text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800",
    };
  }
  if (score >= 60) {
    return {
      label: "C",
      color:
        "text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800",
    };
  }
  return {
    label: "F",
    color:
      "text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800",
  };
};

/** Formats remaining time until midnight East Africa Time (UTC+3). */
function getSprintCountdown(): string {
  const now = new Date();
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const eatNow = new Date(now.getTime() + eatOffsetMs);
  const secondsPassed =
    eatNow.getUTCHours() * 3600 + eatNow.getUTCMinutes() * 60 + eatNow.getUTCSeconds();
  const remaining = Math.max(0, 86400 - secondsPassed);
  const h = String(Math.floor(remaining / 3600)).padStart(2, "0");
  const m = String(Math.floor((remaining % 3600) / 60)).padStart(2, "0");
  const s = String(remaining % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function formatRelativeAttempt(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ─── Main Exams Page ──────────────────────────────────────────────────────────

const searching = (q: string) => q.trim().length > 0;

/**
 * A catalog card: an exam course, or a model category (`model` set) whose chapters are its papers.
 * Both kinds use the same card and row components.
 */
type CatalogCard = EnrichedExamCourse & { model?: ModelCardInfo };
type ModelCardInfo = {
  categoryId: ModelCategoryId;
  label: string;
  code: string;
  /** First and last Ethiopian year of its papers, or null when the banks carry no year. */
  years: [number, number] | null;
};
type CardKind = "freshman" | "exit" | "model";

const kindOf = (course: CatalogCard): CardKind =>
  course.model ? "model" : course.level === "exit" ? "exit" : "freshman";

/** The tabs and sorts that mean something for model papers: no speed, national, mistakes or XP. */
const MODEL_MODES: readonly GameMode[] = ["all", "in-progress", "mastered"];
const MODEL_SORTS: readonly SortOption[] = ["recommended", "duration", "progress"];

/** A model category as a catalog card, with its papers as the chapters. */
function modelCardFor(cat: ModelCatalogCategory): CatalogCard | null {
  const meta = getModelCategory(cat.id);
  if (!meta) return null;
  const course = modelCourseFor(meta, cat.papers, {
    questions: cat.questions,
    minutes: cat.minutes,
  });
  const years = cat.papers.map((p) => p.year).filter((y): y is number => y !== null);
  // Model papers are always live (they earn no XP); they are listed as the course's chapters.
  const papers = course.chapters.map((ch) => ({ ...ch, access: "live" as const }));
  return {
    ...course,
    id: `model:${cat.id}`,
    chapters: papers,
    shownChapters: papers,
    catalogState: "ready" as const,
    totalChapters: papers.length,
    publishedChapters: papers.length,
    maxXp: 0,
    passRate: modelPassRate(cat.papers),
    model: {
      categoryId: cat.id,
      label: cat.name,
      code: cat.code,
      years: years.length ? [Math.min(...years), Math.max(...years)] : null,
    },
  };
}

function modelYearText({ years }: ModelCardInfo, papers: number) {
  if (!years) return `${papers} Paper${papers === 1 ? "" : "s"}`;
  return years[0] === years[1] ? `${years[0]} E.C.` : `${years[0]}–${years[1]} E.C.`;
}

/** Links a card to its course page, or to the model category page for a model card. */
function CourseDetailLink({
  course,
  className,
  ariaLabel,
  children,
}: {
  course: CatalogCard;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  if (course.model) {
    return (
      <Link
        to="/exams/model/$category"
        params={{ category: course.model.categoryId }}
        className={className}
        aria-label={ariaLabel}
      >
        {children}
      </Link>
    );
  }
  return (
    <Link
      to="/exams/$courseId"
      params={{ courseId: course.id }}
      className={className}
      aria-label={ariaLabel}
    >
      {children}
    </Link>
  );
}

/** Links a card to its next exam chapter, or to the next paper of a model category. */
function CourseStartLink({
  course,
  chapterId,
  className,
  children,
}: {
  course: CatalogCard;
  chapterId: string;
  className?: string;
  children: ReactNode;
}) {
  if (course.model) {
    return (
      <Link
        to="/exams/model/$category/$paperId"
        params={{ category: course.model.categoryId, paperId: chapterId }}
        className={className}
      >
        {children}
      </Link>
    );
  }
  return (
    <Link
      to="/exams/$courseId/$chapterId"
      params={{ courseId: course.id, chapterId }}
      className={className}
    >
      {children}
    </Link>
  );
}

function ExamsPage() {
  const rates = useLiveRates();
  const { user } = useAuth();
  const { courses } = useExamsCatalog();
  const { getOverallStats, getRecentAttempts, getNextChapter, isChapterCompleted } =
    useExamProgress();
  const { loading: accessLoading } = useExamAccess();
  const isLive = useIsLiveExam();
  const { unresolvedCount, mistakes } = useMistakes();
  const modelCatalog = useModelCatalog();
  // Open categories with papers, in catalog order. Papers are server data, never this browser's.
  const modelCategories = useMemo(
    () => (modelCatalog.data?.categories ?? []).filter((c) => c.open && c.papers.length > 0),
    [modelCatalog.data],
  );
  const modelCards = useMemo(
    () => modelCategories.map(modelCardFor).filter((card): card is CatalogCard => card !== null),
    [modelCategories],
  );
  const modelPaperCount = useMemo(
    () => modelCategories.reduce((sum, c) => sum + c.papers.length, 0),
    [modelCategories],
  );
  const showModelTab = modelCatalog.isPending || modelCatalog.isError || modelCategories.length > 0;
  // A paper is done once the server has it as passed for this student (never from local progress).
  const modelPassedIds = useMemo(
    () =>
      new Set(
        modelCategories.flatMap((c) => c.papers.filter((p) => p.you?.passed).map((p) => p.id)),
      ),
    [modelCategories],
  );
  const isModelPaperDone = (_courseId: string, chapterId: string) => modelPassedIds.has(chapterId);
  const allCards = useMemo<CatalogCard[]>(() => [...courses, ...modelCards], [courses, modelCards]);

  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<ExamLevelFilter>("freshman");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [exitDepartment, setExitDepartment] = useState<(typeof EXIT_DEPARTMENTS)[number]>("All");
  const [modelCategory, setModelCategory] = useState<ModelCategoryId | "all">("all");
  const [gameMode, setGameMode] = useState<GameMode>("all");
  const [sortBy, setSortBy] = useState<SortOption>("recommended");
  const [displayMode, setDisplayMode] = useState<"grid" | "list">("grid");
  const [sprintCountdown, setSprintCountdown] = useState("--:--:--");

  useEffect(() => {
    setSprintCountdown(getSprintCountdown());
    const id = window.setInterval(() => setSprintCountdown(getSprintCountdown()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const overall = getOverallStats(isLive);
  // Exam XP is what the server's ledger paid, not a count kept in this browser.
  const wallet = useWallet();
  const recentAttempts = getRecentAttempts(6);
  const nextChapter = getNextChapter(isLive);
  const trackCategory = user?.studyTrack ? STUDY_TRACK_LABELS[user.studyTrack] : null;

  const sprintTarget = useMemo(() => {
    const speedCourse = courses.find((c) => c.durationMinutes <= 20 && c.chapters.length > 0);
    if (!speedCourse) return nextChapter;
    const ch =
      speedCourse.chapters.find((c) => !isChapterCompleted(speedCourse.id, c.id)) ??
      speedCourse.chapters[0];
    return { course: speedCourse, chapter: ch };
  }, [courses, isChapterCompleted, nextChapter]);

  const averageScore = useMemo(() => {
    if (recentAttempts.length === 0) return null;
    const total = recentAttempts.reduce((sum, a) => sum + a.score, 0);
    return Math.round(total / recentAttempts.length);
  }, [recentAttempts]);

  const studyStreakDays = useMemo(() => {
    const days = new Set(recentAttempts.map((a) => new Date(a.date).toDateString()));
    return days.size;
  }, [recentAttempts]);

  const mistakeCourseIds = useMemo(
    () => new Set(mistakes.filter((m) => !m.resolved).map((m) => m.courseId)),
    [mistakes],
  );

  const statsByCourse = useMemo(() => {
    const map = new Map<string, { completed: number; total: number; percent: number }>();
    for (const c of allCards) {
      if (c.model) {
        // Model papers are not chapters of a course: progress is the server's passed papers.
        const completed = c.chapters.filter((ch) => modelPassedIds.has(ch.id)).length;
        const total = c.chapters.length;
        map.set(c.id, {
          completed,
          total,
          percent: total ? Math.round((completed / total) * 100) : 0,
        });
      } else {
        // Only live chapters count toward progress; a practice attempt never completes a chapter.
        const completed = c.chapters.filter((ch) => isChapterCompleted(c.id, ch.id)).length;
        const total = c.chapters.length;
        map.set(c.id, {
          completed,
          total,
          percent: total ? Math.round((completed / total) * 100) : 0,
        });
      }
    }
    return map;
  }, [allCards, isChapterCompleted, modelPassedIds]);

  const activeCourse = useMemo(() => {
    const started = courses.find((c) => {
      const s = statsByCourse.get(c.id);
      return s && s.completed > 0 && s.completed < s.total;
    });
    return started ?? null;
  }, [courses, statsByCourse]);

  const levelCounts = useMemo(() => {
    let freshman = 0;
    let exit = 0;
    for (const c of courses) {
      if (c.level === "exit") exit++;
      else freshman++;
    }
    return { freshman, exit };
  }, [courses]);

  const { programs: publishedExitPrograms } = usePublishedExitPrograms();
  const freshmanCourses = useMemo(() => courses.filter((c) => c.level !== "exit"), [courses]);
  const exitCourses = useMemo(() => courses.filter((c) => c.level === "exit"), [courses]);

  const categoryCounts = useMemo(() => {
    const pool = level === "freshman" ? freshmanCourses : courses;
    return Object.fromEntries(
      CATEGORIES.map((cat) => [
        cat,
        cat === "All" ? pool.length : pool.filter((c) => c.category === cat).length,
      ]),
    );
  }, [courses, freshmanCourses, level]);

  const exitDeptCounts = useMemo(
    () =>
      Object.fromEntries(
        EXIT_DEPARTMENTS.map((dept) => [
          dept,
          dept === "All"
            ? exitCourses.length
            : exitCourses.filter((c) => c.department === dept).length,
        ]),
      ),
    [exitCourses],
  );

  const visibleChips = useMemo(() => {
    if (level === "exit") {
      return EXIT_DEPARTMENTS.map((dept) => ({
        key: dept,
        label: dept,
        count: exitDeptCounts[dept] ?? 0,
        active: exitDepartment === dept,
        icon: EXIT_DEPT_META[dept]?.icon ?? Layers,
        isUserTrack: false,
        onClick: () => setExitDepartment(dept),
      }));
    }
    return CATEGORIES.map((cat) => ({
      key: cat,
      label: cat,
      count: categoryCounts[cat] ?? 0,
      active: category === cat,
      icon: CATEGORY_META[cat]?.icon ?? Layers,
      isUserTrack: trackCategory !== null && cat === trackCategory,
      onClick: () => setCategory(cat),
    }));
  }, [level, exitDeptCounts, exitDepartment, categoryCounts, category, trackCategory]);

  // Model categories as chips, counted in papers, with "All" first.
  const modelChips = useMemo(
    () => [
      {
        key: "all",
        label: "All",
        count: modelPaperCount,
        active: modelCategory === "all",
        icon: Layers,
        isUserTrack: false,
        onClick: () => setModelCategory("all"),
      },
      ...modelCategories.map((cat) => ({
        key: cat.id,
        label: cat.name,
        count: cat.papers.length,
        active: modelCategory === cat.id,
        icon: (cat.level === "exit" ? EXIT_DEPT_META : CATEGORY_META)[cat.name]?.icon ?? Layers,
        isUserTrack: false,
        onClick: () => setModelCategory(cat.id),
      })),
    ],
    [modelCategories, modelPaperCount, modelCategory],
  );

  const modeCounts = useMemo(() => {
    let speed = 0;
    let national = 0;
    let inProgress = 0;
    let mastered = 0;
    let mistakeCourses = 0;
    // Count the same courses the grid below is showing.
    const pool = searching(query) ? allCards : allCards.filter((c) => kindOf(c) === level);
    for (const c of pool) {
      const s = statsByCourse.get(c.id);
      if (c.durationMinutes <= 20) speed++;
      if (
        c.level === "exit" ||
        c.category === "Natural Science" ||
        c.short.includes("Demo") ||
        c.durationMinutes >= 25
      ) {
        national++;
      }
      if (s && s.completed > 0 && s.completed < s.total) inProgress++;
      if (s && s.total > 0 && s.completed === s.total) mastered++;
      if (mistakeCourseIds.has(c.id)) mistakeCourses++;
    }
    return {
      all: pool.length,
      speed,
      national,
      "in-progress": inProgress,
      mastered,
      mistakes: mistakeCourses,
    };
  }, [allCards, statsByCourse, mistakeCourseIds, level, query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = allCards.filter((course) => {
      const stats = statsByCourse.get(course.id);
      const isExit = course.level === "exit";
      // A search looks through every course, whatever level is selected.
      const matchesLevel = q !== "" || kindOf(course) === level;
      if (!matchesLevel) return false;

      const matchesCategory =
        q !== "" ||
        (level === "model"
          ? modelCategory === "all" || course.model?.categoryId === modelCategory
          : level === "exit"
            ? exitDepartment === "All" || course.department === exitDepartment
            : category === "All" || course.category === category);

      const matchesQuery =
        !q ||
        course.name.toLowerCase().includes(q) ||
        course.short.toLowerCase().includes(q) ||
        course.category.toLowerCase().includes(q) ||
        (course.department ?? "").toLowerCase().includes(q) ||
        (course.courseCode ?? "").toLowerCase().includes(q) ||
        course.chapters.some(
          (ch) =>
            ch.title.toLowerCase().includes(q) ||
            (ch.yearEc ? String(ch.yearEc).includes(q) : false),
        );

      if (!matchesCategory || !matchesQuery) return false;

      if (gameMode === "speed") return course.durationMinutes <= 20;
      if (gameMode === "national") {
        return (
          isExit ||
          course.category === "Natural Science" ||
          course.short.includes("Demo") ||
          course.durationMinutes >= 25
        );
      }
      if (gameMode === "in-progress") {
        return Boolean(stats && stats.completed > 0 && stats.completed < stats.total);
      }
      if (gameMode === "mastered") {
        return Boolean(stats && stats.total > 0 && stats.completed === stats.total);
      }
      if (gameMode === "mistakes") {
        return mistakeCourseIds.size === 0 || mistakeCourseIds.has(course.id);
      }
      return true;
    });

    const sorted = [...matches];
    if (sortBy === "etb") {
      sorted.sort((a, b) => b.maxXp - a.maxXp);
    } else if (sortBy === "duration") {
      sorted.sort((a, b) => a.durationMinutes - b.durationMinutes);
    } else if (sortBy === "pass-rate") {
      sorted.sort((a, b) => (b.passRate ?? 0) - (a.passRate ?? 0));
    } else if (sortBy === "progress") {
      sorted.sort(
        (a, b) => (statsByCourse.get(b.id)?.percent ?? 0) - (statsByCourse.get(a.id)?.percent ?? 0),
      );
    } else if (trackCategory && level !== "model") {
      const rank = (course: EnrichedExamCourse) =>
        course.category === trackCategory ? 0 : course.category === "Common" ? 1 : 2;
      sorted.sort((a, b) => rank(a) - rank(b));
    }

    return sorted;
  }, [
    allCards,
    query,
    level,
    category,
    exitDepartment,
    modelCategory,
    gameMode,
    sortBy,
    trackCategory,
    mistakeCourseIds,
    statsByCourse,
  ]);

  const { openCourses, comingSoonCourses } = useMemo(() => {
    if (level === "model" || accessLoading) {
      return { openCourses: filtered, comingSoonCourses: [] as CatalogCard[] };
    }
    const open: CatalogCard[] = [];
    const soon: CatalogCard[] = [];
    for (const course of filtered) {
      const hasLive = course.model || course.chapters.some((ch) => isLive(course.id, ch.id));
      if (hasLive) open.push(course);
      else soon.push(course);
    }
    return { openCourses: open, comingSoonCourses: soon };
  }, [filtered, level, accessLoading, isLive]);

  const hasActiveFilter =
    query.trim().length > 0 ||
    level !== "freshman" ||
    category !== "All" ||
    exitDepartment !== "All" ||
    modelCategory !== "all" ||
    gameMode !== "all";

  const scrollToCatalog = () => {
    const el = document.getElementById("courses-catalog");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleLevelChange = (next: ExamLevelFilter) => {
    setLevel(next);
    setQuery("");
    if (next !== "freshman") setCategory("All");
    if (next !== "exit") setExitDepartment("All");
    if (next !== "model") setModelCategory("all");
    if (next === "model") {
      // A tab or sort that only suits exam courses falls back to the plain view.
      if (!MODEL_MODES.includes(gameMode)) setGameMode("all");
      if (!MODEL_SORTS.includes(sortBy)) setSortBy("recommended");
    }
  };

  const handleHeroSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    scrollToCatalog();
  };

  const resetAllFilters = () => {
    setQuery("");
    setLevel("freshman");
    setCategory("All");
    setExitDepartment("All");
    setModelCategory("all");
    setGameMode("all");
  };

  return (
    <ComingSoonGate pageKey="exams">
      <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors">
        <JsonLd
          data={buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Exam Arena", path: "/exams" },
          ])}
        />
        <SiteHeader />

        {/* ═════════════════════════════════════════════════════
            LIVE CURRICULUM SUMMARY BAR
            ═════════════════════════════════════════════════════ */}
        <div className="border-b border-sky-200/80 dark:border-slate-800/80 bg-sky-50/90 dark:bg-[color:var(--s2e-night-deep,#060b16)] py-2 px-4 text-slate-700 dark:text-slate-200 text-xs">
          <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="relative flex size-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white font-bold">
                  {courses.length} Courses
                </strong>{" "}
                · {overall.total} Chapter Exams
              </span>
            </div>
          </div>
        </div>

        <main className="flex-1">
          {/* ═══════════════════════════════════════════════════
              LUMINOUS WHITE-BLUE COMMAND HERO
              ═══════════════════════════════════════════════════ */}
          <section className="relative overflow-hidden bg-gradient-to-br from-white/88 via-sky-50/82 to-blue-100/70 dark:from-[color:var(--s2e-night-1,#090e1a)]/90 dark:via-[color:var(--s2e-night-2,#0d172e)]/88 dark:to-[color:var(--s2e-night-3,#0c1c38)]/90 text-slate-900 dark:text-white border-b border-sky-200/80 dark:border-slate-800/80">
            <div
              className="pointer-events-none absolute inset-0 opacity-80"
              style={{ backgroundImage: "var(--s2e-pattern)" }}
              aria-hidden="true"
            />
            {/* Soft white-blue ambient highlights */}
            <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-sky-300/30 dark:bg-sky-400/12 blur-3xl" />
            <div className="pointer-events-none absolute -left-20 bottom-0 size-80 rounded-full bg-blue-300/25 dark:bg-blue-500/12 blur-3xl" />
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.2] dark:opacity-[0.05]"
              style={{
                backgroundImage:
                  "radial-gradient(color-mix(in oklab, var(--s2e-deco-1, #38bdf8) 42%, transparent) 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            />

            <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-6 lg:py-8">
              <div className="grid gap-6 lg:gap-8 lg:grid-cols-12 lg:items-center">
                {/* Left Column */}
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/80 dark:border-sky-400/35 bg-white/90 dark:bg-sky-400/12 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300 shadow-2xs backdrop-blur-sm">
                      <Sparkles className="size-3 text-sky-500 dark:text-sky-300" />
                      {level === "model"
                        ? `Model Exam Practice • ${modelPaperCount} Papers`
                        : `Exit Exam Practice • ${courses.length} Courses`}
                    </span>
                  </div>

                  <div>
                    <h1 className="font-serif text-xl font-black text-slate-900 dark:text-white sm:text-2xl lg:text-[32px] leading-[1.18] tracking-tight">
                      Ethiopian Exit Exam Arena.{" "}
                      <span className="block sm:inline bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200 bg-clip-text text-transparent">
                        Take Exam. Master. Get Paid.
                      </span>
                    </h1>
                    <p className="mt-1.5 max-w-xl text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-snug">
                      Timed chapter exams and full-length model exams. Score{" "}
                      <strong className="text-sky-700 dark:text-sky-300">60%+</strong> to pass, earn{" "}
                      <strong className="text-slate-900 dark:text-white">XP</strong>, and withdraw{" "}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        ETB payouts
                      </strong>{" "}
                      via Telebirr or CBE.
                    </p>
                  </div>

                  {/* Hero Search Bar + Submit Button */}
                  <form
                    onSubmit={handleHeroSearchSubmit}
                    role="search"
                    aria-label="Search mock exams"
                    className="max-w-xl rounded-2xl border border-sky-200/90 dark:border-slate-700 bg-white dark:bg-slate-900/95 p-1.5 shadow-md shadow-sky-900/5 dark:shadow-xl focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 transition"
                  >
                    <div className="flex items-center gap-2">
                      <div className="relative flex flex-1 items-center min-w-0">
                        <Search
                          className="pointer-events-none absolute left-3 size-4 text-sky-500 dark:text-sky-400"
                          aria-hidden="true"
                        />
                        <input
                          id="hero-exams-search"
                          name="heroExamsSearch"
                          type="search"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder={
                            level === "model" ? "Search model exams…" : "Search courses or codes…"
                          }
                          aria-label={
                            level === "model"
                              ? "Search model exams, codes, or years"
                              : "Search courses, codes, or chapter topics"
                          }
                          className={cn(
                            "w-full bg-transparent py-2.5 pl-9 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none",
                            query ? "pr-8" : "pr-2",
                          )}
                        />
                        {query && (
                          <button
                            type="button"
                            onClick={() => setQuery("")}
                            aria-label="Clear search"
                            className="absolute right-2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                      >
                        <Search className="size-3.5 sm:size-4" />
                        <span>Search</span>
                      </button>
                    </div>
                  </form>

                  {/* Step 1: level */}
                  <p className="pt-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                    1. What do you want to take?
                  </p>
                  <div
                    role="tablist"
                    aria-label="Kind of exam"
                    className="grid max-w-xl grid-cols-3 gap-2"
                  >
                    {(
                      [
                        {
                          id: "freshman",
                          label: "Freshman",
                          hint: `${levelCounts.freshman} courses`,
                          icon: Layers,
                        },
                        {
                          id: "exit",
                          label: "Exit Exam",
                          hint: `${levelCounts.exit} programs`,
                          icon: GraduationCap,
                        },
                        {
                          id: "model",
                          label: "Model Exams",
                          hint: modelCatalog.isError
                            ? "Unavailable"
                            : modelCatalog.isPending
                              ? "Loading…"
                              : `${modelPaperCount} papers`,
                          icon: ClipboardList,
                        },
                      ] as const
                    )
                      .filter((item) => item.id !== "model" || showModelTab)
                      .map((item) => {
                        const active = level === item.id && !searching(query);
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => handleLevelChange(item.id)}
                            className={cn(
                              "flex flex-col items-center gap-0.5 rounded-2xl border px-2 py-3 text-center transition cursor-pointer",
                              active
                                ? "border-sky-500 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md"
                                : "border-sky-200/90 dark:border-white/15 bg-white/90 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-sky-400",
                            )}
                          >
                            <Icon className="size-5" />
                            <span className="text-xs sm:text-sm font-black">{item.label}</span>
                            <span className="text-[10px] font-medium opacity-80">{item.hint}</span>
                          </button>
                        );
                      })}
                  </div>

                  {/* Step 2: category */}
                  <p className="pt-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                    2. Pick your category
                  </p>
                  <div
                    role="group"
                    aria-label={level === "model" ? "Model category" : "Category"}
                    className="flex flex-wrap gap-2"
                  >
                    {(level === "model" ? modelChips : visibleChips).map((chip) => {
                      const Icon = chip.icon;
                      const active = chip.active && !searching(query);
                      return (
                        <button
                          key={chip.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setQuery("");
                            chip.onClick();
                            scrollToCatalog();
                          }}
                          className={cn(
                            "inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer",
                            active
                              ? "border-sky-500 bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs"
                              : "border-sky-200/90 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:border-sky-400",
                          )}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span>{chip.label}</span>
                          {chip.isUserTrack && (
                            <GraduationCap className="size-3.5" aria-label="Your track" />
                          )}
                          <span className="text-[11px] tabular-nums opacity-70">{chip.count}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Shortcuts */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold">
                    {nextChapter && (
                      <Link
                        to="/exams/$courseId/$chapterId"
                        params={{
                          courseId: nextChapter.course.id,
                          chapterId: nextChapter.chapter.id,
                        }}
                        className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 hover:underline"
                      >
                        <Play className="size-3.5 fill-current" /> Continue:{" "}
                        {nextChapter.course.short}
                      </Link>
                    )}
                    {unresolvedCount > 0 && (
                      <Link
                        to="/exams/mistakes"
                        className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-300 hover:underline"
                      >
                        <Brain className="size-3.5" /> Drill mistakes ({unresolvedCount})
                      </Link>
                    )}
                  </div>

                  {/* 4-Metric HUD Strip */}
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div className="rounded-2xl border border-sky-200/80 dark:border-white/10 bg-white/90 dark:bg-white/[0.06] p-3.5 shadow-2xs backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-300 text-[11px] font-medium">
                        <Trophy className="size-3.5 text-sky-500 dark:text-sky-400" />
                        <span>Exams Done</span>
                      </div>
                      <p className="mt-1 text-xl font-black text-slate-900 dark:text-white tabular-nums">
                        {overall.completed}
                        <span className="text-xs font-semibold text-slate-400">
                          {" "}
                          / {overall.total}
                        </span>
                      </p>
                    </div>

                    <div className="rounded-2xl border border-sky-200/80 dark:border-white/10 bg-white/90 dark:bg-white/[0.06] p-3.5 shadow-2xs backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-300 text-[11px] font-medium">
                        <Zap className="size-3.5 text-amber-500 dark:text-amber-400" />
                        <span>XP Earned</span>
                      </div>
                      <p className="mt-1 text-xl font-black text-slate-900 dark:text-white tabular-nums">
                        {wallet.examXp.toLocaleString()} <span className="text-xs">XP</span>
                      </p>
                    </div>

                    <div className="rounded-2xl border border-orange-200/80 dark:border-orange-400/25 bg-white/90 dark:bg-orange-500/10 p-3.5 shadow-2xs backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-orange-600 dark:text-orange-300 text-[11px] font-medium">
                        <Flame className="size-3.5 text-orange-500 dark:text-orange-400" />
                        <span>Avg / Streak</span>
                      </div>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <p className="text-xl font-black text-orange-600 dark:text-orange-300 tabular-nums">
                          {averageScore !== null ? `${averageScore}%` : `${studyStreakDays}d`}
                        </p>
                        {studyStreakDays >= 1 && averageScore !== null && (
                          <span className="rounded bg-orange-100 dark:bg-orange-500/25 px-1.5 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-200">
                            {studyStreakDays}d
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Speed Sprint & Curriculum Readiness */}
                <div className="space-y-3.5 lg:col-span-5">
                  {/* Daily Speed Sprint Card */}
                  <div className="relative overflow-hidden rounded-3xl border border-sky-200/90 dark:border-sky-500/30 bg-white/95 dark:bg-slate-900/90 p-5 sm:p-6 shadow-lg shadow-sky-900/5 dark:shadow-2xl backdrop-blur-xl">
                    <div className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-sky-200/35 dark:bg-sky-500/15 blur-2xl" />
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-xs">
                        <Flame className="size-3 fill-white" /> Daily Speed Sprint
                      </span>
                      <span
                        className="font-mono text-xs font-bold text-sky-700 dark:text-sky-200 flex items-center gap-1.5 bg-sky-50 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-sky-200/80 dark:border-slate-700"
                        aria-label="Time remaining in daily sprint"
                      >
                        <Clock className="size-3 text-sky-500 dark:text-sky-400" />{" "}
                        {sprintCountdown}
                      </span>
                    </div>

                    <div className="relative mt-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-300">
                        {sprintTarget ? sprintTarget.course.name : "Featured Challenge"}
                      </p>
                      <h2 className="mt-0.5 font-serif text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                        {sprintTarget
                          ? sprintTarget.chapter.title
                          : "Freshman Mathematics & Logic Sprint"}
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        {sprintTarget ? sprintTarget.course.questionsPerExam : 10} MCQs •{" "}
                        {sprintTarget ? sprintTarget.course.durationMinutes : 15} Minutes • Score
                        60%+ to pass.
                      </p>
                    </div>

                    <div className="relative mt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3.5">
                      {sprintTarget && (
                        <Link
                          to="/exams/$courseId/$chapterId"
                          params={{
                            courseId: sprintTarget.course.id,
                            chapterId: sprintTarget.chapter.id,
                          }}
                          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-sky-500/20 transition active:scale-95"
                        >
                          <Play className="size-3.5 fill-white" /> Take Exam
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Curriculum Readiness Ring Card */}
                  <div className="flex items-center justify-between rounded-2xl border border-sky-200/80 dark:border-white/12 bg-white/90 dark:bg-white/[0.06] p-4 shadow-2xs backdrop-blur-md">
                    <div className="flex items-center gap-3.5">
                      <div className="relative flex size-12 shrink-0 items-center justify-center">
                        <svg viewBox="0 0 48 48" className="size-full -rotate-90">
                          <circle
                            cx="24"
                            cy="24"
                            r="20"
                            fill="none"
                            stroke="currentColor"
                            className="text-sky-100 dark:text-white/12"
                            strokeWidth="4"
                          />
                          <circle
                            cx="24"
                            cy="24"
                            r="20"
                            fill="none"
                            stroke={
                              overall.percent >= 75
                                ? "#10b981"
                                : overall.percent >= 40
                                  ? "#f59e0b"
                                  : "#0ea5e9"
                            }
                            strokeWidth="4"
                            strokeLinecap="round"
                            strokeDasharray={String(2 * Math.PI * 20)}
                            strokeDashoffset={String(
                              2 * Math.PI * 20 * (1 - (overall.percent / 100 || 0)),
                            )}
                          />
                        </svg>
                        <span className="absolute font-bold text-xs text-slate-900 dark:text-white tabular-nums">
                          {overall.percent}%
                        </span>
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          National Exam Readiness
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {overall.completed} of {overall.total} chapter exams mastered
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[10px] font-bold border",
                        overall.percent >= 80
                          ? "bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35"
                          : overall.percent >= 40
                            ? "bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/35"
                            : "bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/35",
                      )}
                    >
                      {overall.percent >= 80
                        ? "Exam Ready"
                        : overall.percent >= 40
                          ? "On Track"
                          : "Starting Out"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ═══════════════════════════════════════════════════
              MAIN EXAM ARENA CONTENT
              ═══════════════════════════════════════════════════ */}
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
            {/* ── Resume & Mistakes Priority Row ── */}
            {(activeCourse || unresolvedCount > 0) && (
              <div
                className={cn(
                  "grid gap-4",
                  activeCourse && unresolvedCount > 0 ? "lg:grid-cols-2" : "grid-cols-1",
                )}
              >
                {activeCourse &&
                  (() => {
                    const s = statsByCourse.get(activeCourse.id) ?? {
                      completed: 0,
                      total: activeCourse.chapters.length,
                      percent: 0,
                    };
                    const resumeChapter =
                      activeCourse.chapters.find(
                        (ch) => !isChapterCompleted(activeCourse.id, ch.id),
                      ) ?? activeCourse.chapters[0];
                    return (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-sky-200/90 dark:border-sky-800/70 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 border border-sky-200/70 dark:border-sky-800">
                            <Play className="size-5 fill-current" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                                Continue Course
                              </span>
                              <span className="rounded-full bg-sky-50 dark:bg-sky-950 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                {s.completed}/{s.total} Done
                              </span>
                            </div>
                            <p className="font-bold text-slate-900 dark:text-white truncate mt-0.5">
                              {activeCourse.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Next up: {resumeChapter.title}
                            </p>
                          </div>
                        </div>
                        <Link
                          to="/exams/$courseId/$chapterId"
                          params={{ courseId: activeCourse.id, chapterId: resumeChapter.id }}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition"
                        >
                          <Play className="size-3.5 fill-current" /> Take Exam
                        </Link>
                      </div>
                    );
                  })()}

                {unresolvedCount > 0 && (
                  <Link
                    to="/exams/mistakes"
                    className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-red-200/90 dark:border-red-900/60 bg-white dark:bg-slate-900/90 p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-red-50 dark:bg-red-950/70 text-red-600 dark:text-red-400 border border-red-200/70 dark:border-red-800">
                        <Brain className="size-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-slate-900 dark:text-white">
                            Mistakes Notebook Drill
                          </p>
                          <span className="rounded-full bg-red-100 dark:bg-red-950/80 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:text-red-300">
                            {unresolvedCount} Open
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Turn missed questions into passing accuracy before taking your next mock
                          exam.
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-auto rounded-xl border border-red-200 dark:border-red-800/80 bg-red-50 dark:bg-red-950/50 px-3.5 py-2 text-xs font-bold text-red-700 dark:text-red-300 group-hover:bg-red-100 dark:group-hover:bg-red-900/60 transition-colors">
                      Drill Mistakes{" "}
                      <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                )}
              </div>
            )}

            {level === "exit" && publishedExitPrograms.length > 0 && (
              <section
                id="admin-exit-programs"
                aria-label="Exit exam programs added by the admin"
                className="space-y-3"
              >
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  More exit exam programs
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {publishedExitPrograms.map((program) => (
                    <li
                      key={program.id}
                      className="rounded-2xl border border-sky-200/70 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{program.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {program.degree} • {program.track} • {program.category}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Practice bank coming soon
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {program.questionsPerExam} questions • {program.durationMinutes} min
                      </p>
                      {program.coreAreas.length > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Core areas: {program.coreAreas.join(", ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* ── Unified Command Filter Bar ── */}
            <section id="courses-catalog" className="space-y-4">
              <div className="rounded-2xl border border-sky-200/70 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-4">
                {/* Mode Switcher Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3.5">
                  {[
                    {
                      id: "all",
                      label: level === "model" ? "All categories" : "All Courses",
                      count: modeCounts.all,
                      icon: Target,
                    },
                    {
                      id: "speed",
                      label: "Speed Sprints (≤20m)",
                      count: modeCounts.speed,
                      icon: Zap,
                    },
                    {
                      id: "national",
                      label: "National Exit Prep",
                      count: modeCounts.national,
                      icon: Trophy,
                    },
                    {
                      id: "in-progress",
                      label: "In Progress",
                      count: modeCounts["in-progress"],
                      icon: TrendingUp,
                    },
                    {
                      id: "mastered",
                      label: "Mastered",
                      count: modeCounts.mastered,
                      icon: CheckCircle2,
                    },
                    {
                      id: "mistakes",
                      label: "Mistakes Drill",
                      count: unresolvedCount > 0 ? modeCounts.mistakes : 0,
                      icon: Brain,
                    },
                  ]
                    .filter((tab) => level !== "model" || MODEL_MODES.includes(tab.id as GameMode))
                    .map((tab) => {
                      const Icon = tab.icon;
                      const active = gameMode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setGameMode(tab.id as GameMode)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer border",
                            active
                              ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white border-sky-500 shadow-xs"
                              : "bg-sky-50/50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-sky-300 dark:hover:border-slate-600 hover:text-sky-900 dark:hover:text-white",
                          )}
                        >
                          <Icon
                            className={cn(
                              "size-3.5",
                              active ? "text-white" : "text-sky-500 dark:text-slate-400",
                            )}
                          />
                          <span>{tab.label}</span>
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums",
                              active
                                ? "bg-white/25 text-white"
                                : "bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-transparent",
                            )}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                </div>

                <div className="flex justify-end">
                  {/* Sort + Display Toggle + Reset */}
                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <ArrowUpDown className="size-3.5 text-sky-500" />
                      <select
                        aria-label="Sort courses"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-sky-50/50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:border-sky-500 focus:outline-none cursor-pointer"
                      >
                        <option value="recommended">Recommended</option>
                        {level !== "model" && <option value="etb">Highest Cash (ETB)</option>}
                        <option value="duration">Shortest Time</option>
                        {level !== "model" && <option value="pass-rate">Highest Pass Rate</option>}
                        <option value="progress">Most Completed</option>
                      </select>
                    </div>

                    {/* Grid / List View Switcher */}
                    <div
                      className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-sky-50/50 dark:bg-slate-800 p-0.5"
                      role="group"
                      aria-label="Catalog layout view"
                    >
                      <button
                        type="button"
                        onClick={() => setDisplayMode("grid")}
                        aria-label="Grid view"
                        aria-pressed={displayMode === "grid"}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer",
                          displayMode === "grid"
                            ? "bg-white dark:bg-slate-700 text-sky-700 dark:text-white shadow-2xs"
                            : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white",
                        )}
                      >
                        <LayoutGrid className="size-3.5" />
                        <span className="hidden sm:inline">Grid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisplayMode("list")}
                        aria-label="List view"
                        aria-pressed={displayMode === "list"}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer",
                          displayMode === "list"
                            ? "bg-white dark:bg-slate-700 text-sky-700 dark:text-white shadow-2xs"
                            : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white",
                        )}
                      >
                        <LayoutList className="size-3.5" />
                        <span className="hidden sm:inline">List</span>
                      </button>
                    </div>

                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800 transition cursor-pointer"
                      >
                        <RotateCcw className="size-3" /> Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* ── Courses Grid ── */}
              {level === "model" && modelCatalog.isPending ? (
                <div
                  aria-busy="true"
                  aria-label="Loading model exams"
                  className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                >
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-72 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800"
                    />
                  ))}
                </div>
              ) : level === "model" && modelCatalog.isError ? (
                <div
                  role="alert"
                  className="rounded-3xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 py-12 text-center"
                >
                  <p className="font-bold text-slate-900 dark:text-white">
                    Could not load the model exams.
                  </p>
                  <button
                    type="button"
                    onClick={() => void modelCatalog.refetch()}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" /> Try again
                  </button>
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-3xl border-2 border-dashed border-sky-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-16 text-center">
                  <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-sky-50 dark:bg-slate-800 text-sky-500">
                    <Search className="size-6" />
                  </div>
                  <h3 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                    {level === "model" ? "No matching model exams" : "No matching exam courses"}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Try another search term or switch filters to see all available mock exams.
                  </p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" /> Show All Courses
                  </button>
                </div>
              ) : displayMode === "list" ? (
                <div className="space-y-4">
                  {openCourses.length > 0 && (
                    <div className="space-y-3">
                      {openCourses.map((course) => (
                        <CourseListRow
                          key={course.id}
                          course={course}
                          stats={
                            statsByCourse.get(course.id) ?? {
                              completed: 0,
                              total: course.chapters.length,
                              percent: 0,
                            }
                          }
                          isChapterCompleted={course.model ? isModelPaperDone : isChapterCompleted}
                          recommended={
                            !course.model &&
                            trackCategory !== null &&
                            course.category === trackCategory
                          }
                        />
                      ))}
                    </div>
                  )}
                  {comingSoonCourses.length > 0 && (
                    <details className="group rounded-2xl border border-slate-200/80 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white">
                        <span className="flex items-center gap-2">
                          <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" />
                          <span>Coming soon</span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {comingSoonCourses.length}
                          </span>
                        </span>
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          {comingSoonCourses.length === 1
                            ? "1 course in preparation"
                            : `${comingSoonCourses.length} courses in preparation`}
                        </span>
                      </summary>
                      <div className="space-y-3 border-t border-slate-200/80 p-3 dark:border-slate-800">
                        {comingSoonCourses.map((course) => (
                          <CourseListRow
                            key={course.id}
                            course={course}
                            stats={
                              statsByCourse.get(course.id) ?? {
                                completed: 0,
                                total: course.chapters.length,
                                percent: 0,
                              }
                            }
                            isChapterCompleted={
                              course.model ? isModelPaperDone : isChapterCompleted
                            }
                            recommended={
                              !course.model &&
                              trackCategory !== null &&
                              course.category === trackCategory
                            }
                          />
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {openCourses.length > 0 && (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {openCourses.map((course) => (
                        <CourseCard
                          key={course.id}
                          course={course}
                          stats={
                            statsByCourse.get(course.id) ?? {
                              completed: 0,
                              total: course.chapters.length,
                              percent: 0,
                            }
                          }
                          isChapterCompleted={course.model ? isModelPaperDone : isChapterCompleted}
                          recommended={
                            !course.model &&
                            trackCategory !== null &&
                            course.category === trackCategory
                          }
                        />
                      ))}
                    </div>
                  )}
                  {comingSoonCourses.length > 0 && (
                    <details className="group rounded-2xl border border-slate-200/80 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white">
                        <span className="flex items-center gap-2">
                          <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" />
                          <span>Coming soon</span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {comingSoonCourses.length}
                          </span>
                        </span>
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          {comingSoonCourses.length === 1
                            ? "1 course in preparation"
                            : `${comingSoonCourses.length} courses in preparation`}
                        </span>
                      </summary>
                      <div className="grid gap-5 border-t border-slate-200/80 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 dark:border-slate-800">
                        {comingSoonCourses.map((course) => (
                          <CourseCard
                            key={course.id}
                            course={course}
                            stats={
                              statsByCourse.get(course.id) ?? {
                                completed: 0,
                                total: course.chapters.length,
                                percent: 0,
                              }
                            }
                            isChapterCompleted={
                              course.model ? isModelPaperDone : isChapterCompleted
                            }
                            recommended={
                              !course.model &&
                              trackCategory !== null &&
                              course.category === trackCategory
                            }
                          />
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </section>

            {/* ── Recent Exam Attempts & Arena Insights Row ── */}
            <div className="grid gap-6 lg:grid-cols-3 pt-2">
              {/* Recent Activity Table */}
              <div className="lg:col-span-2 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-6 py-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200/70 dark:border-sky-800">
                      <Trophy className="size-4" />
                    </div>
                    <div>
                      <h3 className="font-serif font-bold text-slate-900 dark:text-white text-base leading-tight">
                        Recent Exam Attempts
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Click any attempt to retake and improve your score
                      </p>
                    </div>
                  </div>
                  {recentAttempts.length > 0 && (
                    <span className="rounded-full bg-sky-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-slate-300 border border-sky-200/70 dark:border-transparent">
                      {recentAttempts.length} recent
                    </span>
                  )}
                </div>

                {recentAttempts.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 text-center px-6">
                    <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-sky-50 dark:bg-slate-800 text-sky-500">
                      <Play className="size-5" />
                    </div>
                    <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                      No exam attempts recorded yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                      Select any course above and click <strong>Take Exam</strong> to start earning
                      XP and tracking accuracy.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentAttempts.map((attempt) => {
                      const grade = SCORE_GRADE(attempt.score);
                      return (
                        <Link
                          key={attempt.id}
                          to="/exams/$courseId/$chapterId"
                          params={{ courseId: attempt.courseId, chapterId: attempt.chapterId }}
                          className="group flex items-center gap-3.5 px-6 py-3.5 hover:bg-sky-50/50 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <div
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-black border",
                              grade.color,
                            )}
                          >
                            {grade.label}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                              {attempt.chapterTitle}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {attempt.courseName} · {formatRelativeAttempt(attempt.date)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                              {attempt.score}%
                            </p>
                            <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              +{attempt.xp} XP
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border",
                              attempt.passed
                                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                : "bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 border-red-200 dark:border-red-800",
                            )}
                          >
                            {attempt.passed ? (
                              <>
                                <CheckCircle2 className="size-2.5" /> Passed
                              </>
                            ) : (
                              <>
                                <X className="size-2.5" /> Retry
                              </>
                            )}
                          </span>
                          <ChevronRight className="size-4 text-slate-300 dark:text-slate-600 group-hover:text-sky-500 transition-colors shrink-0" />
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Streak & Cashout Stack */}
              <div className="space-y-4">
                <div className="rounded-3xl border border-orange-200/80 dark:border-orange-900/50 bg-white dark:bg-slate-900/90 p-6 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      <Flame className="size-4 text-orange-500 fill-orange-500" /> Exam Streak
                    </span>
                    <span className="rounded-full bg-orange-50 dark:bg-orange-950/70 border border-orange-200 dark:border-orange-800 px-2.5 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                      Daily practice
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-serif text-4xl font-black text-slate-900 dark:text-white tabular-nums">
                      {studyStreakDays}
                    </span>
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                      Active Day{studyStreakDays !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Pass at least one mock exam a day to keep your streak going.
                  </p>
                </div>

                <div className="rounded-3xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-slate-900/90 p-6 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      <Coins className="size-4 text-emerald-600 dark:text-emerald-400" /> Cash
                      Withdrawals
                    </span>
                    <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                      Telebirr &amp; CBE
                    </span>
                  </div>
                  <p className="mt-3 font-serif text-2xl font-bold text-slate-900 dark:text-white">
                    {rates.rate} XP = 1 ETB
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Zero transaction fees. Convert exam winnings directly to your Ethiopian bank or
                    mobile wallet.
                  </p>
                  <Link
                    to="/rewards"
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Open Reward Hub <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </main>

        <SiteFooter />
        <BackToTop />
      </div>
    </ComingSoonGate>
  );
}

// ─── Redesigned Course Card (Take Exam Only) ─────────────────────────────────

function CourseCard({
  course,
  stats,
  isChapterCompleted,
  recommended = false,
}: {
  course: CatalogCard;
  stats: { completed: number; total: number; percent: number };
  isChapterCompleted: (courseId: string, chapterId: string) => boolean;
  recommended?: boolean;
}) {
  const rates = useLiveRates();
  const nextIndex = course.chapters.findIndex((ch) => !isChapterCompleted(course.id, ch.id));
  const resolvedIndex = nextIndex >= 0 ? nextIndex : 0;
  const nextChapter = course.chapters[resolvedIndex];

  const catMeta = CATEGORY_META[course.category] ?? {
    pill: "bg-sky-500 text-white",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    accent: "text-sky-600",
    icon: Target,
  };

  const isComplete = stats.completed === stats.total && stats.total > 0;
  const isStarted = stats.completed > 0 && !isComplete;

  // Live chapters only: a course with none is "Coming soon" (or practice-only when drafts are on).
  const { draftPractice } = useExamAccess();
  const catalogLoading = !course.model && course.catalogState === "loading";
  const catalogDown = !course.model && course.catalogState === "unavailable";
  const hasLive = course.chapters.length > 0;
  const practiceChapter =
    !course.model && !hasLive && draftPractice ? course.shownChapters[0] : undefined;
  const statusLabel = course.model
    ? isComplete
      ? "Mastered"
      : isStarted
        ? "In Progress"
        : "Ready"
    : catalogLoading
      ? "Loading"
      : catalogDown
        ? "Unavailable"
        : !hasLive
          ? practiceChapter
            ? "Practice"
            : "Coming soon"
          : isComplete
            ? "Mastered"
            : isStarted
              ? "In Progress"
              : "Ready";
  const statusStyle = isComplete
    ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800"
    : isStarted
      ? "text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800"
      : "text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700";

  return (
    <article
      className={cn(
        "group flex flex-col rounded-3xl border bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl",
        isComplete
          ? "border-emerald-400/80 dark:border-emerald-600/80"
          : isStarted
            ? "border-sky-400/80 dark:border-sky-500/80"
            : "border-slate-200/90 dark:border-slate-800/90 hover:border-sky-300 dark:hover:border-slate-700",
      )}
    >
      {/* Course Cover Header */}
      <CourseDetailLink course={course} className="block">
        <CourseCover
          courseId={course.id}
          name={course.name}
          coverUrl={course.coverUrl}
          code={course.model?.code ?? course.courseCode}
          className="h-40 sm:h-44"
        >
          {/* Status Accent Bar */}
          <div
            className={cn(
              "absolute inset-x-0 top-0 h-1 z-20",
              isComplete
                ? "bg-gradient-to-r from-emerald-400 to-teal-400"
                : isStarted
                  ? "bg-gradient-to-r from-sky-400 to-blue-500"
                  : "bg-white/25",
            )}
          />

          {/* Overlay Metadata Row */}
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-1.5 p-3 z-10">
            {course.model && (
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-600 text-white shadow-xs">
                <ClipboardList className="size-2.5" /> Model Exam
              </span>
            )}
            {course.level === "exit" && !course.model && (
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow-xs">
                <GraduationCap className="size-2.5" /> Exit Exam
              </span>
            )}
            <span
              className={cn(
                "text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs",
                course.level === "exit" && course.department
                  ? (EXIT_DEPT_META[course.department]?.pill ?? catMeta.pill)
                  : catMeta.pill,
              )}
            >
              {course.level === "exit" && course.department ? course.department : course.category}
            </span>

            {recommended && course.level !== "exit" && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-sky-800 shadow-xs">
                <Sparkles className="size-2.5 text-sky-500" /> For You
              </span>
            )}

            <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-black/60 text-white border border-white/15 backdrop-blur-md">
              <ClipboardList className="size-2.5 text-white/80" />
              {course.model
                ? modelYearText(course.model, course.chapters.length)
                : course.level === "exit"
                  ? (() => {
                      const yrs = course.chapters
                        .map((c) => c.yearEc)
                        .filter((y): y is number => typeof y === "number");
                      return yrs.length > 1
                        ? `${Math.min(...yrs)}–${Math.max(...yrs)} E.C.`
                        : hasLive
                          ? `${course.chapters.length} Years`
                          : "Coming soon";
                    })()
                  : hasLive
                    ? `${course.chapters.length} Exams`
                    : catalogLoading
                      ? "Loading…"
                      : "Coming soon"}
            </span>
          </div>
        </CourseCover>
      </CourseDetailLink>

      {/* Card Body */}
      <div className="flex flex-col flex-1 p-5">
        {/* Bounty + Status Row */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          {course.model ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-950/60 border border-violet-200/80 dark:border-violet-800 px-2 py-0.5 text-[11px] font-black text-violet-700 dark:text-violet-300">
              Practice · No XP
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 px-2 py-0.5 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
              <Coins className="size-3 text-emerald-600 dark:text-emerald-400" />
              {hasLive
                ? `Up to ${rates.toEtb(course.maxXp)} ETB`
                : catalogLoading
                  ? "Checking XP…"
                  : catalogDown
                    ? "XP unavailable"
                    : "Coming soon"}
            </span>
          )}

          <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-md border", statusStyle)}>
            {statusLabel}
          </span>
        </div>

        {/* Title */}
        <CourseDetailLink course={course} className="block">
          <h3 className="font-serif text-base font-bold leading-snug text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors line-clamp-2 min-h-[2.75rem]">
            {course.name}
          </h3>
        </CourseDetailLink>

        {/* Metrics Pills */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50/60 dark:bg-slate-800/80 border border-sky-100 dark:border-slate-700/70 px-2 py-1 text-[11px] font-medium">
            <Clock className="size-3 text-sky-500" />
            {course.durationMinutes}m · {course.questionsPerExam} Qs
          </span>
          {course.passRate !== undefined && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50/60 dark:bg-slate-800/80 border border-sky-100 dark:border-slate-700/70 px-2 py-1 text-[11px] font-medium">
              <TrendingUp className="size-3 text-sky-500" />
              {course.passRate}% {course.model ? "Pass in Practice" : "Pass"}
            </span>
          )}
          {!course.model && hasLive && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800 px-2 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              <Zap className="size-3 text-amber-600 dark:text-amber-400" />+{course.maxXp} XP
            </span>
          )}
        </div>

        {/* Course Exam Progress Track */}
        <div className="mt-auto pt-4 space-y-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500 dark:text-slate-400 font-medium truncate pr-2">
              {nextChapter
                ? isComplete
                  ? course.model
                    ? "All papers passed"
                    : course.level === "exit"
                      ? "All year papers passed"
                      : "All exams passed"
                  : course.model || course.level === "exit"
                    ? `Next: ${nextChapter.title}`
                    : `Next: Exam ${resolvedIndex + 1} · ${nextChapter.title}`
                : "Exam Progress"}
            </span>
            <span className="font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0 tabular-nums">
              {stats.completed}/{stats.total}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700/80">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                isComplete ? "bg-emerald-500" : "bg-sky-500",
              )}
              style={{ width: `${stats.percent}%` }}
            />
          </div>
        </div>

        {/* Actions: Take Exam, and the list of every exam or paper in the course */}
        <div className={cn("mt-4 flex items-center gap-1.5", course.model && "flex-wrap")}>
          {nextChapter && (
            <CourseStartLink
              course={course}
              chapterId={nextChapter.id}
              className={cn(
                "flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold shadow-xs transition cursor-pointer",
                isComplete
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white",
              )}
            >
              <Play className="size-3.5 fill-current" />
              <span>
                {isComplete ? "Retake Exam" : isStarted && !course.model ? "Continue" : "Take Exam"}
              </span>
            </CourseStartLink>
          )}

          {!nextChapter &&
            !course.model &&
            (practiceChapter ? (
              <CourseStartLink
                course={course}
                chapterId={practiceChapter.id}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-700 hover:bg-slate-800 px-3 py-2.5 text-xs font-bold text-white shadow-xs transition"
              >
                <Play className="size-3.5 fill-current" />
                <span>Practice (no XP)</span>
              </CourseStartLink>
            ) : (
              <span
                aria-disabled="true"
                className="flex-1 inline-flex items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-500 dark:text-slate-400"
              >
                {catalogLoading ? "Checking…" : catalogDown ? "Unavailable" : "Coming soon"}
              </span>
            ))}
          {course.model ? (
            <CourseDetailLink
              course={course}
              ariaLabel={`All ${course.model.label} model exams`}
              className="basis-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-sky-800 dark:text-slate-200 hover:bg-sky-50 dark:hover:border-slate-600 transition"
            >
              All {course.model.label} model exams
              <ChevronRight className="size-3.5" />
            </CourseDetailLink>
          ) : (
            <CourseDetailLink
              course={course}
              ariaLabel={`All ${course.short} exams`}
              className="inline-flex items-center justify-center rounded-xl border border-sky-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-slate-200 hover:bg-sky-50 dark:hover:border-slate-600 transition"
            >
              <ChevronRight className="size-3.5" />
            </CourseDetailLink>
          )}
        </div>
      </div>
    </article>
  );
}

// ─── Compact Horizontal List Row (Take Exam Only) ────────────────────────────

function CourseListRow({
  course,
  stats,
  isChapterCompleted,
  recommended = false,
}: {
  course: CatalogCard;
  stats: { completed: number; total: number; percent: number };
  isChapterCompleted: (courseId: string, chapterId: string) => boolean;
  recommended?: boolean;
}) {
  const rates = useLiveRates();
  const nextIndex = course.chapters.findIndex((ch) => !isChapterCompleted(course.id, ch.id));
  const resolvedIndex = nextIndex >= 0 ? nextIndex : 0;
  const nextChapter = course.chapters[resolvedIndex];
  const isComplete = stats.completed === stats.total && stats.total > 0;
  const { draftPractice } = useExamAccess();
  const catalogLoading = !course.model && course.catalogState === "loading";
  const catalogDown = !course.model && course.catalogState === "unavailable";
  const hasLive = course.chapters.length > 0;
  const practiceChapter =
    !course.model && !hasLive && draftPractice ? course.shownChapters[0] : undefined;
  const catMeta = CATEGORY_META[course.category] ?? {
    pill: "bg-sky-500 text-white",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    accent: "text-sky-600",
    icon: Target,
  };

  return (
    <article className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 shadow-xs hover:border-sky-300 dark:hover:border-slate-700 transition">
      <div className="flex items-start gap-4 min-w-0 flex-1">
        <CourseDetailLink course={course} className="shrink-0">
          <CourseCover
            courseId={course.id}
            name={course.name}
            coverUrl={course.coverUrl}
            showCourseCode={false}
            className="size-20 sm:size-24 rounded-xl"
          />
        </CourseDetailLink>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {course.model && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                <ClipboardList className="size-2.5" /> Model Exam
              </span>
            )}
            {course.level === "exit" && !course.model && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                <GraduationCap className="size-2.5" /> Exit Exam
              </span>
            )}
            <span
              className={cn(
                "text-[10px] font-bold px-2 py-0.5 rounded-full border",
                course.level === "exit" && course.department
                  ? (EXIT_DEPT_META[course.department]?.badge ?? catMeta.badge)
                  : catMeta.badge,
              )}
            >
              {course.level === "exit" && course.department ? course.department : course.category}
            </span>
            {recommended && course.level !== "exit" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                <Sparkles className="size-2.5" /> Track Match
              </span>
            )}
            {course.model ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                Practice · No XP
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                <Coins className="size-2.5" />{" "}
                {hasLive
                  ? `Up to ${rates.toEtb(course.maxXp)} ETB · +${course.maxXp} XP`
                  : catalogLoading
                    ? "Checking XP…"
                    : catalogDown
                      ? "XP unavailable"
                      : "Coming soon"}
              </span>
            )}
          </div>

          <CourseDetailLink course={course} className="block">
            <h3 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              {course.name}
            </h3>
          </CourseDetailLink>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {course.chapters.length}{" "}
              {course.model ? "Papers" : course.level === "exit" ? "Yearly Papers" : "Exams"} ·{" "}
              {course.questionsPerExam} Qs · {course.durationMinutes}m
            </span>
            {course.passRate !== undefined && (
              <span>
                {course.passRate}% {course.model ? "Pass in Practice" : "Avg Pass"}
              </span>
            )}
            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
              {stats.completed}/{stats.total} Done ({stats.percent}%)
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 lg:self-center">
        {!nextChapter &&
          !course.model &&
          (practiceChapter ? (
            <CourseStartLink
              course={course}
              chapterId={practiceChapter.id}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-700 hover:bg-slate-800 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition"
            >
              <Play className="size-3.5 fill-current" />
              <span>Practice (no XP)</span>
            </CourseStartLink>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-500 dark:text-slate-400"
            >
              {catalogLoading ? "Checking…" : catalogDown ? "Unavailable" : "Coming soon"}
            </span>
          ))}
        {nextChapter && (
          <CourseStartLink
            course={course}
            chapterId={nextChapter.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs transition",
              isComplete
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white",
            )}
          >
            <Play className="size-3.5 fill-current" />
            <span>
              {isComplete
                ? "Retake Paper"
                : course.model
                  ? "Take Exam"
                  : course.level === "exit"
                    ? `Start ${nextChapter.yearEc ? `${nextChapter.yearEc} E.C.` : "Paper"}`
                    : `Take Exam ${resolvedIndex + 1}`}
            </span>
          </CourseStartLink>
        )}
        <CourseDetailLink
          course={course}
          className="inline-flex items-center gap-1 rounded-xl border border-sky-200 dark:border-slate-700 bg-sky-50/70 dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-sky-800 dark:text-slate-200 hover:bg-sky-100 transition"
        >
          {course.model ? `All ${course.model.label} model exams` : "All Exams"}
          <ChevronRight className="size-3.5" />
        </CourseDetailLink>
      </div>
    </article>
  );
}
