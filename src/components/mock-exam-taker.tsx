import { Link } from "@tanstack/react-router";
import { useLiveRates } from "@/hooks/use-live-rates";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  EyeOff,
  Flag,
  GraduationCap,
  HelpCircle,
  Keyboard,
  Layers,
  LayoutList,
  Maximize2,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Strikethrough,
  Target,
  XCircle,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import {
  PASSING_SCORE,
  getUniversityById,
  type ExamChapter,
  type ExamCourse,
  type MCQuestion,
} from "@/lib/exam-data";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { getCachedChapterQuestions, loadCourseExamBank } from "@/lib/exam-banks/loader";
import {
  drawPaper,
  examMinutesFor,
  paperLengths,
  poolFingerprint,
  restorePaper,
  scorePaper,
  type PaperQuestion,
} from "@/lib/exam-paper";
import {
  combineQuestionPool,
  getCachedGeneratedChapter,
  hasGeneratedCourse,
  isIndependentlyChecked,
  loadGeneratedChapter,
  type GeneratedQuestion,
} from "@/lib/question-gen";
import { useAuth } from "@/hooks/use-auth";
import { calculateExamXp, useExamProgress } from "@/hooks/use-exam-progress";
import { getChapterMeta } from "@/lib/chapter-meta";
import {
  clearExamSession,
  readExamSession,
  writeExamSession,
  type ActiveExamSession,
} from "@/lib/exam-session-store";
import { isThemePreview } from "@/lib/theme/preview";
import { readIntegrityRules, recordIntegrityEvent } from "@/lib/integrity-store";
import { recordExamMistakes } from "@/lib/mistake-store";
import { cn } from "@/lib/utils";

type Phase = "intro" | "active" | "results";

const LETTERS = ["A", "B", "C", "D", "E"] as const;

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function gradeLabel(score: number): { label: string; color: string } {
  if (score >= 90) return { label: "A+", color: "text-emerald-600" };
  if (score >= 80) return { label: "A", color: "text-emerald-600" };
  if (score >= 70) return { label: "B", color: "text-blue-600" };
  if (score >= 60) return { label: "C", color: "text-amber-600" };
  return { label: "F", color: "text-red-600" };
}

/** SVG ring that shows the score percentage */
function ScoreRing({ score, passed }: { score: number; passed: boolean }) {
  const r = 54;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  return (
    <svg viewBox="0 0 128 128" className="size-40 -rotate-90">
      <circle cx="64" cy="64" r={r} className="score-ring-track" />
      <circle
        cx="64"
        cy="64"
        r={r}
        className="score-ring-fill"
        stroke={passed ? "oklch(0.53 0.18 142)" : "oklch(0.58 0.22 27)"}
        strokeDasharray={circ}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

export function MockExamTaker({ course, chapter }: { course: ExamCourse; chapter: ExamChapter }) {
  const rates = useLiveRates();
  const { user } = useAuth();
  const { recordAttempt, getChapterProgress } = useExamProgress();
  const chapterIndex = course.chapters.findIndex((ch) => ch.id === chapter.id);
  const meta = getChapterMeta(course, chapter, chapterIndex >= 0 ? chapterIndex : 0);
  const chapterProgress = getChapterProgress(course.id, chapter.id);
  const recordedRef = useRef(false);
  const [lastResult, setLastResult] = useState<{ xp: number; firstCompletion: boolean } | null>(
    null,
  );
  const [phase, setPhase] = useState<Phase>("intro");
  const [attemptSeed, setAttemptSeed] = useState(() => Date.now());
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set());
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<"all" | "missed" | "flagged">("all");
  const [viewMode, setViewMode] = useState<"focus" | "sheet">("focus");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [eliminated, setEliminated] = useState<Record<string, number[]>>({});
  const [questionCount, setQuestionCount] = useState<number>(course.questionsPerExam);
  const [curatedPool, setCuratedPool] = useState<MCQuestion[] | null>(() =>
    getCachedChapterQuestions(course.id, chapter.id),
  );
  // Generated questions that fill each freshman chapter's pool up to 1,000 (src/lib/question-gen).
  const [generatedPool, setGeneratedPool] = useState<GeneratedQuestion[] | null>(() =>
    getCachedGeneratedChapter(course.id, chapter.id),
  );
  // The paper is drawn from the pool, so starting or resuming waits until the pool has loaded.
  const [poolReady, setPoolReady] = useState(false);
  // Bumped by "Try again" after a failed load.
  const [loadAttempt, setLoadAttempt] = useState(0);
  // The exact questions of the attempt in progress (fixed when it starts or is resumed).
  const [paper, setPaper] = useState<PaperQuestion[] | null>(null);
  // Fingerprint of the pool the current paper came from (saved with the attempt).
  const [paperPoolVersion, setPaperPoolVersion] = useState<string | undefined>(undefined);
  // A saved attempt whose questions can no longer be restored faithfully.
  const [resumeBlocked, setResumeBlocked] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(course.durationMinutes * 60);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [savedSession, setSavedSession] = useState<ActiveExamSession | null>(null);
  const questionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const reviewRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    let active = true;
    setCuratedPool(getCachedChapterQuestions(course.id, chapter.id));
    setGeneratedPool(getCachedGeneratedChapter(course.id, chapter.id));
    setPoolReady(false);
    void Promise.allSettled([
      loadCourseExamBank(course.id),
      hasGeneratedCourse(course.id) ? loadGeneratedChapter(course.id, chapter.id) : null,
    ]).then(() => {
      if (!active) return;
      setCuratedPool(getCachedChapterQuestions(course.id, chapter.id));
      setGeneratedPool(getCachedGeneratedChapter(course.id, chapter.id));
      setPoolReady(true);
    });
    return () => {
      active = false;
    };
  }, [course.id, chapter.id, loadAttempt]);

  const userUniMatch = user?.university ? getUniversityById(user.university) : undefined;
  const [selectedUniversity, setSelectedUniversity] = useState<string>(
    userUniMatch?.id || "moe-national",
  );
  const [tabSwitches, setTabSwitches] = useState(0);
  const copyAttemptsRef = useRef(0);

  // Live Anti-Cheating & Exam Proctoring (Tab switch, Blur, Clipboard Copy)
  useEffect(() => {
    if (phase !== "active") return;
    const rules = readIntegrityRules();

    const handleVisibilityChange = () => {
      if (document.hidden && rules.tabSwitchProctor?.enabled) {
        setTabSwitches((prev) => {
          const next = prev + 1;
          const maxAllowed = rules.tabSwitchProctor.threshold;
          if (next >= maxAllowed) {
            toast.error(
              `🚨 Proctor Alert: Max tab switches (${next}/${maxAllowed}) reached! Your exam attempt will be flagged for review.`,
              { duration: 5000 },
            );
          } else {
            toast.warning(
              `⚠️ Proctor Warning: Tab switch detected (${next}/${maxAllowed}). Stay on this window to protect your exam submission.`,
              { duration: 4000 },
            );
          }
          return next;
        });
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      if (rules.copyPasteBlock?.enabled) {
        e.preventDefault();
        copyAttemptsRef.current += 1;
        toast.warning("📋 Anti-Cheat Shield: Copying questions is restricted during active exams.");
        if (copyAttemptsRef.current >= rules.copyPasteBlock.threshold) {
          recordIntegrityEvent({
            rule: "copyPasteBlock",
            student: user?.name || "Student",
            detail: `Attempted to copy exam questions ${copyAttemptsRef.current} times during "${chapter.title}"`,
            penalty: rules.copyPasteBlock.penalty,
            severity: "medium",
          });
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("copy", handleCopy);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("copy", handleCopy);
    };
  }, [phase, chapter.title, user?.name]);

  useEffect(() => {
    if (user?.university) {
      const match = getUniversityById(user.university);
      if (match) setSelectedUniversity(match.id);
    }
  }, [user?.university]);

  // Look for an autosaved attempt for this chapter (client-only, after mount)
  useEffect(() => {
    const saved = readExamSession();
    if (saved && saved.courseId === course.id && saved.chapterId === chapter.id) {
      setSavedSession(saved);
      if (saved.universityId) setSelectedUniversity(saved.universityId);
      if (saved.questionCount) setQuestionCount(saved.questionCount);
    }
  }, [course.id, chapter.id]);

  // Hand-written questions first, then generated ones, up to 1,000 per chapter.
  const pool = useMemo<MCQuestion[]>(() => {
    const handWritten = curatedPool ?? [];
    if (generatedPool && generatedPool.length > 0) {
      return combineQuestionPool(handWritten, generatedPool);
    }
    return handWritten;
  }, [curatedPool, generatedPool]);
  const handWrittenCount = Math.min(curatedPool?.length ?? 0, pool.length);
  const generatedCount = pool.length - handWrittenCount;
  const poolVersion = useMemo(() => poolFingerprint(pool), [pool]);
  // Calculations whose answer the independent checker recomputed from the question text.
  const checkedCount = useMemo(
    () => pool.reduce((n, q) => n + (isIndependentlyChecked(q) ? 1 : 0), 0),
    [pool],
  );
  // Loaded, but nothing to sit: the question files failed to load or the chapter has none.
  const poolEmpty = poolReady && pool.length === 0;

  // One sitting has at most 50 questions, however large the pool is.
  const lengthOptions = useMemo(() => paperLengths(course, pool.length), [course, pool.length]);
  const longestPaper = lengthOptions[lengthOptions.length - 1] ?? 0;
  // A paper never asks for more questions than the pool holds.
  const paperSize = Math.min(questionCount, pool.length || questionCount);

  // The questions on screen: the attempt's fixed paper (empty before an attempt starts).
  const questions: PaperQuestion[] = useMemo(() => paper ?? [], [paper]);

  const totalSeconds = examMinutesFor(course, paper?.length ?? paperSize) * 60;

  const submitExam = useCallback(() => {
    clearExamSession();
    setPhase("results");
  }, []);

  // Wall-clock countdown derived from the deadline — stays correct across
  // refreshes, resumes, and background-tab timer throttling.
  useEffect(() => {
    if (phase !== "active" || endsAt === null) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) submitExam();
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, endsAt, submitExam]);

  // Autosave the in-progress attempt so a refresh or crash never loses answers. The paper itself
  // is saved too, so a question-bank update can never change the questions of this attempt.
  useEffect(() => {
    if (phase !== "active" || endsAt === null || !paper) return;
    writeExamSession({
      courseId: course.id,
      chapterId: chapter.id,
      attemptSeed,
      answers,
      flagged: [...flagged],
      endsAt,
      universityId: selectedUniversity,
      questionCount: paper.length,
      paper,
      poolVersion: paperPoolVersion,
    });
  }, [
    phase,
    endsAt,
    attemptSeed,
    answers,
    flagged,
    course.id,
    chapter.id,
    selectedUniversity,
    paper,
    paperPoolVersion,
  ]);

  const score = useMemo(
    () => (phase === "results" ? scorePaper(questions, answers).percent : 0),
    [phase, questions, answers],
  );

  useEffect(() => {
    // A theme preview may be clicked through, but must not count as a real attempt.
    // An attempt with no questions (nothing loaded) is never recorded.
    if (phase === "results" && !recordedRef.current && !isThemePreview() && questions.length > 0) {
      recordedRef.current = true;
      clearExamSession();

      const rules = readIntegrityRules();
      const rush = rules.examRush;
      const tabProctor = rules.tabSwitchProctor;
      const elapsedSeconds = Math.max(0, Math.round((Date.now() - attemptSeed) / 1000));
      const rushed = Boolean(rush?.enabled && elapsedSeconds < rush.threshold);
      const tabSwitchedTooMuch = Boolean(
        tabProctor?.enabled && tabSwitches >= tabProctor.threshold,
      );
      const shouldWithhold = rushed || tabSwitchedTooMuch;

      const result = recordAttempt(
        course.id,
        chapter.id,
        score,
        score >= PASSING_SCORE,
        String(attemptSeed),
        { withholdXp: shouldWithhold },
      );
      recordExamMistakes(course, chapter, questions, answers);
      setLastResult(result);

      if (rushed && !result.duplicate) {
        recordIntegrityEvent({
          rule: "examRush",
          student: user?.name || "A student",
          detail: `Submitted "${chapter.title}" (${questions.length} questions) in ${elapsedSeconds}s — XP withheld`,
          penalty: result.firstCompletion
            ? calculateExamXp(score, true)
            : calculateExamXp(score, false),
          severity: "high",
        });
      }

      if (tabSwitchedTooMuch && !result.duplicate) {
        recordIntegrityEvent({
          rule: "tabSwitchProctor",
          student: user?.name || "A student",
          detail: `Switched tabs ${tabSwitches} times (max allowed: ${tabProctor.threshold}) during "${chapter.title}" — XP withheld`,
          penalty: tabProctor.penalty,
          severity: "high",
        });
      }

      if (result.duplicate) {
        toast.info("This attempt was already recorded (e.g. in another tab).");
      } else if (tabSwitchedTooMuch) {
        toast.warning("Excessive tab switching detected — XP withheld for integrity review", {
          description: `${tabSwitches} window switches recorded during exam.`,
        });
      } else if (rushed) {
        toast.warning("Submitted too quickly to review — XP withheld", {
          description: `Take at least ${rush.threshold}s so the attempt counts toward XP.`,
        });
      } else if (score >= PASSING_SCORE) {
        toast.success(
          result.firstCompletion
            ? `Chapter complete! +${result.xp} XP (includes first-pass bonus)`
            : `Exam passed! +${result.xp} XP`,
        );
      } else {
        toast.info(
          `Score: ${score}% — need ${PASSING_SCORE}% to complete. +${result.xp} XP earned.`,
        );
      }
    }
    if (phase !== "results") {
      recordedRef.current = false;
      setLastResult(null);
    }
  }, [phase, score, course, chapter, questions, answers, recordAttempt, attemptSeed, user]);

  /** Draw a fresh paper for a new attempt and start the clock. */
  const beginAttempt = (seed: number) => {
    if (!poolReady || pool.length === 0) return;
    const fresh = drawPaper(pool, paperSize, seed, isIndependentlyChecked);
    if (fresh.length === 0) return;
    const seconds = examMinutesFor(course, fresh.length) * 60;
    setPaper(fresh);
    setPaperPoolVersion(poolVersion);
    setAttemptSeed(seed);
    setAnswers({});
    setEliminated({});
    setReviewFilter("all");
    setCurrentIndex(0);
    setFlagged(new Set());
    setSecondsLeft(seconds);
    setEndsAt(Date.now() + seconds * 1000);
    setSavedSession(null);
    setResumeBlocked(false);
    setPhase("active");
  };

  const startExam = () => beginAttempt(Date.now());

  // A retake gets a new seed even when started in the same millisecond as the last attempt.
  const retakeExam = () => beginAttempt(Date.now() + Math.floor(Math.random() * 1000) + 1);

  const resumeExam = () => {
    if (!savedSession) return;
    const restored = restorePaper(
      savedSession,
      pool,
      course.questionsPerExam,
      isIndependentlyChecked,
    );
    if (!restored.ok) {
      // The question bank changed since this attempt was saved and it has no snapshot of its
      // questions: say so instead of silently showing different questions.
      setResumeBlocked(true);
      return;
    }
    const remaining = Math.max(0, Math.ceil((savedSession.endsAt - Date.now()) / 1000));
    setPaper(restored.paper);
    setPaperPoolVersion(savedSession.poolVersion ?? poolVersion);
    setAttemptSeed(savedSession.attemptSeed);
    setAnswers(savedSession.answers);
    setEliminated({});
    setCurrentIndex(0);
    setFlagged(new Set(savedSession.flagged));
    setEndsAt(savedSession.endsAt);
    setSecondsLeft(remaining);
    if (savedSession.universityId) setSelectedUniversity(savedSession.universityId);
    setSavedSession(null);
    setResumeBlocked(false);
    // Clock ran out while away → grade the saved answers directly
    setPhase(remaining > 0 ? "active" : "results");
  };

  const discardSavedSession = () => {
    clearExamSession();
    setSavedSession(null);
    setResumeBlocked(false);
  };

  const toggleFlag = useCallback((questionId: string) => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  }, []);

  const toggleEliminate = (questionId: string, optionIndex: number) => {
    setEliminated((prev) => {
      const curr = prev[questionId] ?? [];
      const next = curr.includes(optionIndex)
        ? curr.filter((idx) => idx !== optionIndex)
        : [...curr, optionIndex];
      return { ...prev, [questionId]: next };
    });
  };

  const clearAnswer = (questionId: string) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  const jumpToQuestion = (idx: number) => {
    setCurrentIndex(idx);
    if (viewMode === "sheet") {
      const target = questions[idx];
      if (target) {
        questionRefs.current[target.id]?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  // Keyboard shortcuts during Focus CBT mode (1-4 / A-D select, Arrows navigate, F flags)
  useEffect(() => {
    if (phase !== "active" || viewMode !== "focus" || submitDialogOpen) return;
    const q = questions[currentIndex];
    if (!q) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const key = e.key.toLowerCase();
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (key === "f") {
        e.preventDefault();
        toggleFlag(q.id);
      } else {
        const idxMap: Record<string, number> = {
          "1": 0,
          "2": 1,
          "3": 2,
          "4": 3,
          "5": 4,
          a: 0,
          b: 1,
          c: 2,
          d: 3,
          e: 4,
        };
        const chosen = idxMap[key];
        if (chosen !== undefined && chosen < q.options.length) {
          e.preventDefault();
          setAnswers((prev) => ({ ...prev, [q.id]: chosen }));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, viewMode, submitDialogOpen, currentIndex, questions, toggleFlag]);

  const answeredCount = Object.keys(answers).length;

  const requestSubmit = () => {
    const unanswered = questions.length - answeredCount;
    if (unanswered > 0) {
      setSubmitDialogOpen(true);
      return;
    }
    submitExam();
  };

  const progressPct = questions.length ? (answeredCount / questions.length) * 100 : 0;
  const timerPct = totalSeconds ? (secondsLeft / totalSeconds) * 100 : 0;
  const timerCritical = secondsLeft <= 60;
  const timerWarning = secondsLeft <= totalSeconds * 0.25 && !timerCritical;

  /* ── INTRO ──────────────────────────────────────────── */
  if (phase === "intro") {
    const isExit = course.level === "exit";
    const coverStyle = getExamThumbnail(course.id);
    const CoverIcon = coverStyle.icon;
    const maxXpPotential = chapterProgress?.completed ? 100 : 200;
    const approxEtb = (maxXpPotential / rates.rate).toFixed(
      maxXpPotential % rates.rate === 0 ? 0 : 1,
    );
    const minutesSelected = examMinutesFor(course, paperSize);
    const backLabel = isExit ? "Back to exam years" : "Back to chapters";
    // Exit "years" are practice sets written for that year's topics, not the real papers.
    const sessionTag = chapter.yearEc
      ? `${chapter.yearEc} E.C. practice set`
      : `Exam ${chapterIndex + 1}`;

    return (
      <div className="space-y-5">
        {/* ── Themed Hero Banner ── */}
        <section
          className={cn(
            "relative overflow-hidden rounded-3xl bg-gradient-to-br text-white shadow-lg ring-1 ring-black/10",
            coverStyle.gradient,
          )}
        >
          {/* Ambient glow & micro-dot texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-16 size-64 rounded-full blur-3xl opacity-75"
            style={{ background: coverStyle.glowColor }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.09]"
            style={{
              backgroundImage: "radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          />
          <CoverIcon
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-8 -right-4 size-44 text-white/[0.07]"
            strokeWidth={1}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/10"
          />

          <div className="relative p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-md">
                <CoverIcon className={cn("size-5", coverStyle.iconColor)} />
              </span>
              <span className="rounded-full bg-black/40 px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-white ring-1 ring-white/20 backdrop-blur-md">
                {course.courseCode ?? coverStyle.courseCode}
              </span>
              {isExit && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow-xs">
                  <GraduationCap className="size-3" /> Exit Exam
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md">
                {chapter.yearEc ? (
                  <Calendar className="size-3 text-white/90" />
                ) : (
                  <ClipboardList className="size-3 text-white/90" />
                )}
                {sessionTag}
              </span>
              {pool.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-1 text-[11px] font-bold text-emerald-100 ring-1 ring-emerald-300/35 backdrop-blur-md">
                  <Sparkles className="size-3" /> {pool.length.toLocaleString()} Qs in pool
                </span>
              )}
            </div>

            <div className="mt-5 max-w-3xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300">
                {course.name}
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-4xl">
                {chapter.title}
              </h2>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-white/85">
                {meta.summary}
              </p>
            </div>
          </div>
        </section>

        {/* ── 2-Column Balanced Launch Console ── */}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          {/* LEFT: Status, Specs, Paper Length, Format */}
          <div className="space-y-5 min-w-0">
            {chapterProgress && chapterProgress.attempts > 0 && (
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-medium",
                  chapterProgress.completed
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
                )}
              >
                <span className="inline-flex items-center gap-2">
                  {chapterProgress.completed ? (
                    <CheckCircle2 className="size-4 shrink-0" />
                  ) : (
                    <Target className="size-4 shrink-0" />
                  )}
                  {chapterProgress.completed
                    ? `Passed · Best score: ${chapterProgress.bestScore}%`
                    : `Previous best: ${chapterProgress.bestScore}% — score ${PASSING_SCORE}%+ to pass`}
                </span>
                <span className="rounded-full bg-white/80 dark:bg-slate-900/60 px-2.5 py-0.5 text-xs font-bold tabular-nums">
                  {chapterProgress.attempts} attempt{chapterProgress.attempts !== 1 ? "s" : ""}
                </span>
              </div>
            )}

            {/* Autosaved attempt found */}
            {savedSession &&
              (savedSession.endsAt > Date.now() ? (
                <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 p-4 sm:p-5 animate-in fade-in-0 duration-300">
                  <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <PlayCircle className="size-4 text-blue-600 dark:text-blue-400" />
                    Unfinished attempt found
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {Object.keys(savedSession.answers).length} of{" "}
                    {savedSession.questionCount ?? course.questionsPerExam} answered ·{" "}
                    {formatTime(Math.max(0, Math.ceil((savedSession.endsAt - Date.now()) / 1000)))}{" "}
                    left — the exam clock keeps running until you submit.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={resumeExam}
                      disabled={!poolReady}
                      className="bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white"
                    >
                      {poolReady ? "Resume exam" : "Loading questions…"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={discardSavedSession}>
                      Discard attempt
                    </Button>
                  </div>
                  {resumeBlocked && <ResumeBlockedNote />}
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-4 sm:p-5 animate-in fade-in-0 duration-300">
                  <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Clock className="size-4 text-amber-600 dark:text-amber-400" />
                    Time expired on your unfinished attempt
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    The clock ran out while you were away. Your{" "}
                    {Object.keys(savedSession.answers).length} saved answer
                    {Object.keys(savedSession.answers).length !== 1 ? "s" : ""} can still be graded.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={resumeExam}
                      disabled={!poolReady}
                      className="bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white"
                    >
                      {poolReady ? "Grade saved answers" : "Loading questions…"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={discardSavedSession}>
                      Discard attempt
                    </Button>
                  </div>
                  {resumeBlocked && <ResumeBlockedNote />}
                </div>
              ))}

            {/* The question files did not load, or the chapter has no questions yet */}
            {poolEmpty && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/80 dark:bg-red-950/40 p-4 sm:p-5"
              >
                <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <AlertCircle className="size-4 text-red-600 dark:text-red-400" />
                  Questions could not be loaded
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  This chapter&apos;s questions did not load. Check your connection and try again.
                  Saved attempts are kept.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => setLoadAttempt((n) => n + 1)}
                >
                  <RotateCcw className="size-3.5" /> Try again
                </Button>
              </div>
            )}

            {/* Exam Specs Strip */}
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  icon: HelpCircle,
                  label: "Questions",
                  value: `${paperSize} Qs`,
                  color: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60",
                },
                {
                  icon: Clock,
                  label: "Time limit",
                  value: `${minutesSelected} min`,
                  color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60",
                },
                {
                  icon: Target,
                  label: "Pass mark",
                  value: `${PASSING_SCORE}%`,
                  color:
                    "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col sm:flex-row sm:items-center gap-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5 sm:p-4 shadow-xs"
                >
                  <div
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-xl",
                      item.color,
                    )}
                  >
                    <item.icon className="size-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {item.label}
                    </p>
                    <p className="font-serif text-lg sm:text-xl font-bold leading-tight text-slate-900 dark:text-white tabular-nums">
                      {item.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Paper / Question Bank Length Selector */}
            {pool.length > course.questionsPerExam && (
              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                      {isExit ? "Choose Paper Length" : "Chapter Question Bank Length"}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isExit
                        ? `${pool.length} hand-written practice questions with explanations (not official exam questions)`
                        : generatedCount > 0
                          ? `${pool.length.toLocaleString()} different practice questions with explanations: ${handWrittenCount} hand-written, ${generatedCount.toLocaleString()} generated from the chapter's key facts and calculations`
                          : `${pool.length} hand-written practice questions with explanations`}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    <Layers className="size-3" /> Shuffled each run
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {lengthOptions.map((count) => {
                    const active = paperSize === count;
                    const dur = examMinutesFor(course, count);
                    const title =
                      count === course.questionsPerExam
                        ? "Quick Practice"
                        : count === longestPaper
                          ? "Full Sitting"
                          : "Extended Run";
                    const tag =
                      count === course.questionsPerExam
                        ? "Fast warmup"
                        : count === pool.length
                          ? "Whole pool"
                          : count === longestPaper
                            ? "Longest paper"
                            : "Balanced mix";
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setQuestionCount(count);
                          setSecondsLeft(dur * 60);
                        }}
                        className={cn(
                          "cursor-pointer rounded-2xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
                          active
                            ? "border-sky-600 bg-sky-50/75 dark:bg-sky-950/40 ring-1 ring-sky-600 shadow-xs"
                            : "border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/40 hover:border-sky-400",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {title}
                          </span>
                          <span
                            className={cn(
                              "size-4 rounded-full border-2 transition",
                              active
                                ? "border-sky-600 bg-sky-600 shadow-[inset_0_0_0_2px_white]"
                                : "border-slate-300 dark:border-slate-600",
                            )}
                          />
                        </div>
                        <p className="mt-1.5 font-serif text-xl font-black text-slate-900 dark:text-white tabular-nums">
                          {count} <span className="text-xs font-semibold text-slate-500">Qs</span>
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {dur} min · {tag}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Tailored Format / Blueprint Panel */}
            {isExit ? (
              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="grid size-9 place-items-center rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200/70 dark:border-sky-800">
                      <GraduationCap className="size-4.5" />
                    </div>
                    <div>
                      <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                        Exit Exam Practice Format
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Hand-written practice questions in a computer-based test layout. Not
                        official Ministry of Education exam questions.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {course.department ?? "Degree Exit"}
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {[
                    {
                      title: "Multi-subject practice mix",
                      desc: "Questions are drawn at random from this paper's practice set, covering several subjects of the degree.",
                    },
                    {
                      title: "CBT timing & review",
                      desc: "Switch between focus view and full answer sheet, and flag tough items.",
                    },
                    {
                      title: "Instant explanations",
                      desc: "Review the answer key with concise reasoning right after submission.",
                    },
                    {
                      title: "Fresh shuffle every run",
                      desc: "Question sequence and option letters randomize on every retake.",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex gap-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3"
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/20 border border-blue-600/20 dark:border-blue-500/30 grid place-items-center text-blue-600 dark:text-blue-400">
                      <GraduationCap className="size-5" />
                    </div>
                    <div>
                      <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                        About these questions
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Where this chapter&apos;s practice questions come from
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold self-start sm:self-auto">
                    <Sparkles className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {pool.length > 0
                        ? `${pool.length.toLocaleString()} different questions in this chapter's pool`
                        : poolReady
                          ? "No questions loaded"
                          : "Loading questions…"}
                    </span>
                  </div>
                </div>

                <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
                  {[
                    {
                      term: "Hand-written",
                      value: handWrittenCount.toLocaleString(),
                      note: "Written individually for this chapter.",
                    },
                    {
                      term: "Generated practice",
                      value: generatedCount.toLocaleString(),
                      note: "Built by code from the chapter's key facts and worked-calculation patterns. Numbers in calculations are hypothetical.",
                    },
                    {
                      term: "Calculations re-checked",
                      value: checkedCount.toLocaleString(),
                      note: "A separate checker re-did the working and got the marked answer. It checks the arithmetic, not the teaching.",
                    },
                    {
                      term: "Official exam questions",
                      value: "0",
                      note: "None of these are Ministry of Education or university exam questions.",
                    },
                  ].map((row) => (
                    <div
                      key={row.term}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3"
                    >
                      <dt className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                        <span>{row.term}</span>
                        <span className="font-mono tabular-nums">{row.value}</span>
                      </dt>
                      <dd className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                        {row.note}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Building2 className="size-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                  Every university gets the same questions
                  {userUniMatch ? ` (your profile: ${userUniMatch.name})` : ""}. No teacher has
                  reviewed the generated questions yet.
                </p>
              </section>
            )}
          </div>

          {/* RIGHT: Sticky Launch & Reward Card */}
          <aside className="space-y-4 lg:sticky lg:top-20">
            <div className="overflow-hidden rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/95 shadow-md">
              <div className="border-b border-slate-100 dark:border-slate-800 bg-emerald-50/75 dark:bg-emerald-950/25 px-5 py-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
                  Ready to start
                </p>
                <p className="mt-1 font-serif text-lg font-bold text-slate-900 dark:text-white">
                  {paperSize} Questions · {minutesSelected} min
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Pass with {PASSING_SCORE}%+ ({Math.ceil((paperSize * PASSING_SCORE) / 100)}{" "}
                  correct answers)
                </p>
              </div>

              <div className="p-5 space-y-4">
                {/* Reward box */}
                <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                      <Coins className="size-4.5" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800/80 dark:text-amber-300/80">
                        Pass reward
                      </p>
                      <p className="text-sm font-black text-amber-900 dark:text-amber-200">
                        Up to {maxXpPotential} XP{" "}
                        <span className="text-xs font-semibold text-amber-700/80 dark:text-amber-300/80">
                          ≈ {approxEtb} ETB
                        </span>
                      </p>
                    </div>
                  </div>
                  {!chapterProgress?.completed && (
                    <p className="mt-2 text-[11px] font-medium text-amber-800/90 dark:text-amber-300/90">
                      Includes first-pass bonus ({rates.rate} XP = 1 ETB on Rewards).
                    </p>
                  )}
                </div>

                {/* Primary & secondary CTAs */}
                <div className="space-y-2.5">
                  <Button
                    size="lg"
                    onClick={startExam}
                    disabled={!poolReady || pool.length === 0}
                    className="w-full gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-bold shadow-md shadow-sky-500/20 transition-all cursor-pointer"
                  >
                    <Play className="size-4 fill-current" />
                    <span>
                      {!poolReady
                        ? "Loading questions…"
                        : pool.length === 0
                          ? "No questions available"
                          : savedSession
                            ? "Start Fresh Exam"
                            : "Start Mock Exam"}
                    </span>
                    <ArrowRight className="size-4" />
                  </Button>
                  <Button variant="outline" asChild className="w-full rounded-xl">
                    <Link to="/exams/$courseId" params={{ courseId: course.id }}>
                      {backLabel}
                    </Link>
                  </Button>
                </div>

                {/* Compact Keyboard & Proctor Strip */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5 space-y-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Keyboard className="size-3.5" /> Shortcuts
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono font-semibold">
                      1–4 / A–D
                    </span>
                    <span>pick</span>
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono font-semibold">
                      F
                    </span>
                    <span>flag</span>
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono font-semibold">
                      ← →
                    </span>
                    <span>navigate</span>
                  </div>
                  <p className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Timer stays active if you switch tabs during the exam.</span>
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* ── Bottom Info Pair ── */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs">
            <h3 className="flex items-center gap-2 font-serif text-base font-bold text-slate-900 dark:text-white">
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
              {isExit ? "What this paper covers" : "Learning objectives"}
            </h3>
            <ul className="mt-3.5 space-y-2">
              {meta.objectives.map((obj, i) => (
                <li key={i} className="flex gap-2.5 text-sm text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs">
            <h3 className="flex items-center gap-2 font-serif text-base font-bold text-slate-900 dark:text-white">
              <AlertCircle className="size-4 text-amber-600 dark:text-amber-400" />
              Before you start
            </h3>
            <ul className="mt-3.5 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {meta.examTips.map((tip, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="size-1.5 rounded-full bg-amber-500 shrink-0 mt-2" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  /* ── RESULTS ────────────────────────────────────────── */
  if (phase === "results") {
    const passed = score >= PASSING_SCORE;
    const grade = gradeLabel(score);
    let correctCount = 0;
    for (const q of questions) {
      if (answers[q.id] === q.correctIndex) correctCount++;
    }
    const wrongCount = questions.length - correctCount;
    const nextChapter =
      chapterIndex >= 0 && chapterIndex < course.chapters.length - 1
        ? course.chapters[chapterIndex + 1]
        : null;
    const reviewedQuestions = questions
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => {
        if (reviewFilter === "missed") return answers[question.id] !== question.correctIndex;
        if (reviewFilter === "flagged") return flagged.has(question.id);
        return true;
      });
    const flaggedCount = questions.filter((q) => flagged.has(q.id)).length;

    return (
      <div className="space-y-6">
        {/* Score card */}
        <div
          className={cn(
            "rounded-3xl border p-6 sm:p-8 text-center relative overflow-hidden bg-white dark:bg-slate-900/90 shadow-sm",
            passed
              ? "border-emerald-200 dark:border-emerald-800/80"
              : "border-amber-200 dark:border-amber-800/80",
          )}
        >
          {/* Decorative blob */}
          <div
            className={cn(
              "pointer-events-none absolute -right-12 -top-12 size-44 rounded-full blur-3xl opacity-30",
              passed ? "bg-emerald-400" : "bg-amber-400",
            )}
          />

          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
            {passed ? "🎉 Chapter Exam Passed!" : "Keep Practising"}
          </p>

          {/* SVG score ring */}
          <div className="relative inline-block">
            <ScoreRing score={score} passed={passed} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={cn(
                  "font-serif text-4xl font-bold tabular-nums",
                  passed
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400",
                )}
              >
                {score}%
              </span>
              <span className={cn("text-lg font-bold font-serif", grade.color)}>{grade.label}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {correctCount}/{questions.length}
              </span>
            </div>
          </div>

          {/* Correct / Wrong mini-stats */}
          <div className="mt-5 flex justify-center gap-6 text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-4" /> {correctCount} correct
            </span>
            <span className="flex items-center gap-1.5 font-semibold text-red-500 dark:text-red-400">
              <XCircle className="size-4" /> {wrongCount} wrong
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs text-slate-700 dark:text-slate-200 font-medium border border-slate-200/70 dark:border-slate-700">
              <GraduationCap className="size-3.5 text-blue-600 dark:text-blue-400" />
              {questions.filter((q) => q.origin === "hand-written").length} hand-written ·{" "}
              {questions.filter((q) => q.origin === "generated").length} generated practice
            </span>
            {pool.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                <Sparkles className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                Drawn from a {pool.length.toLocaleString()}-question chapter pool
              </span>
            )}
          </div>

          {!passed && (
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              Score at least {PASSING_SCORE}% to mark this chapter exam passed
            </p>
          )}

          {lastResult && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-3.5 py-1 text-sm font-bold text-amber-700 dark:text-amber-300 animate-in zoom-in-75 duration-500">
              +{lastResult.xp} XP earned{lastResult.firstCompletion ? " · first-pass bonus!" : ""}
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {nextChapter && passed && (
              <Button
                asChild
                className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              >
                <Link
                  to="/exams/$courseId/$chapterId"
                  params={{ courseId: course.id, chapterId: nextChapter.id }}
                >
                  Next:{" "}
                  {nextChapter.title.length > 24
                    ? nextChapter.title.slice(0, 24) + "…"
                    : nextChapter.title}{" "}
                  →
                </Link>
              </Button>
            )}
            <Button
              onClick={retakeExam}
              variant={passed ? "outline" : "default"}
              className={cn(
                "gap-2 cursor-pointer",
                !passed &&
                  "bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white",
              )}
            >
              <RotateCcw className="size-4" />
              {passed ? "Retake Exam" : "Try again"}
            </Button>
            {wrongCount > 0 && (
              <Button
                variant="outline"
                asChild
                className="gap-2 border-amber-300 dark:border-amber-800 text-slate-800 dark:text-slate-200"
              >
                <Link to="/exams/mistakes">
                  <Brain className="size-4 text-amber-600 dark:text-amber-400" />
                  Practice my {wrongCount} mistake{wrongCount !== 1 ? "s" : ""}
                </Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link to="/exams/$courseId" params={{ courseId: course.id }}>
                All chapters
              </Link>
            </Button>
          </div>

          {/* Next chapter teaser when not passed */}
          {nextChapter && !passed && (
            <p className="mt-4 text-xs text-slate-400">
              Pass this chapter first to unlock{" "}
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {nextChapter.title}
              </span>
            </p>
          )}
        </div>

        {/* Performance breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {
              label: "Grade",
              value: grade.label,
              color: grade.color,
              bg: passed
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/70"
                : "bg-red-50 dark:bg-red-950/50 border-red-200/80 dark:border-red-800/70",
            },
            {
              label: "Score",
              value: `${score}%`,
              color: passed
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-500 dark:text-red-400",
              bg: "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800",
            },
            {
              label: "Correct",
              value: `${correctCount}/${questions.length}`,
              color: "text-slate-900 dark:text-white",
              bg: "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800",
            },
            {
              label: "XP earned",
              value: lastResult ? `+${lastResult.xp}` : "—",
              color: "text-amber-600 dark:text-amber-400",
              bg: "bg-amber-50/70 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/70",
            },
          ].map((s) => (
            <div key={s.label} className={cn("rounded-2xl border p-3.5 text-center", s.bg)}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {s.label}
              </p>
              <p className={cn("mt-1 font-serif text-xl font-bold tabular-nums", s.color)}>
                {s.value}
              </p>
            </div>
          ))}
        </div>

        {/* Answer review */}
        <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                Answer review
              </h3>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Click any question chip to jump directly to its explanation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter answer review">
              {(
                [
                  { id: "all", label: `All (${questions.length})` },
                  { id: "missed", label: `Missed (${wrongCount})` },
                  ...(flaggedCount > 0
                    ? [{ id: "flagged" as const, label: `Flagged (${flaggedCount})` }]
                    : []),
                ] as const
              ).map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={reviewFilter === filter.id}
                  disabled={filter.id === "missed" && wrongCount === 0}
                  onClick={() => setReviewFilter(filter.id)}
                  className={cn(
                    "rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
                    reviewFilter === filter.id
                      ? "border-sky-500 bg-gradient-to-r from-sky-500 to-blue-600 text-white"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-700",
                  )}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          {/* Clickable Quick Question Status Strip */}
          <div className="mt-4 flex flex-wrap gap-1.5 pb-4 border-b border-slate-100 dark:border-slate-800">
            {questions.map((q, idx) => {
              const ok = answers[q.id] === q.correctIndex;
              const isFlaggedQ = flagged.has(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setReviewFilter("all");
                    window.setTimeout(() => {
                      reviewRefs.current[q.id]?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }, 30);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer",
                    ok
                      ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                      : "border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300",
                  )}
                >
                  <span>Q{idx + 1}</span>
                  <span>{ok ? "✓" : "✗"}</span>
                  {isFlaggedQ && <Flag className="size-2.5 text-amber-500" />}
                </button>
              );
            })}
          </div>

          <div className="mt-6 space-y-5">
            {reviewedQuestions.map(({ question, index }) => {
              const selected = answers[question.id];
              return (
                <div
                  key={question.id}
                  ref={(el) => {
                    reviewRefs.current[question.id] = el;
                  }}
                >
                  <QuestionReview
                    index={index + 1}
                    question={question}
                    selected={selected}
                    isCorrect={selected === question.correctIndex}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  /* ── ACTIVE EXAM (CBT SPLIT WORKSPACE) ────────────────── */
  const activeQuestion = questions[currentIndex] ?? questions[0];

  return (
    <div className="space-y-5">
      <AlertDialog open={submitDialogOpen} onOpenChange={setSubmitDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit exam?</AlertDialogTitle>
            <AlertDialogDescription>
              You have {questions.length - answeredCount} unanswered question
              {questions.length - answeredCount !== 1 ? "s" : ""}. Unanswered questions count as
              incorrect. Submit anyway?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep working</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setSubmitDialogOpen(false);
                submitExam();
              }}
            >
              Submit now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Top Exam Header Bar */}
      <div className="rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-950/60 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                {course.short}
              </span>
              <h2 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {chapter.title}
              </h2>
              {tabSwitches > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 animate-pulse">
                  <EyeOff className="size-3" />
                  {tabSwitches} Tab Switch{tabSwitches > 1 ? "es" : ""}
                </span>
              ) : (
                <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <ShieldCheck className="size-2.5 text-emerald-600 dark:text-emerald-400" />
                  Proctored CBT
                </span>
              )}
            </div>
          </div>

          {/* Display Mode Toggle: Focus 1-by-1 vs Full Sheet */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setViewMode("focus")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer",
                  viewMode === "focus"
                    ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white",
                )}
              >
                <Maximize2 className="size-3" />
                <span>Focus Mode</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("sheet")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer",
                  viewMode === "sheet"
                    ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white",
                )}
              >
                <LayoutList className="size-3" />
                <span>All Questions</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column CBT Cockpit */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Question Area (8 Cols) */}
        <div className="lg:col-span-8 space-y-5">
          {viewMode === "focus" && activeQuestion ? (
            <>
              <QuestionCard
                index={currentIndex + 1}
                totalCount={questions.length}
                question={activeQuestion}
                selected={answers[activeQuestion.id]}
                flagged={flagged.has(activeQuestion.id)}
                eliminatedOptions={eliminated[activeQuestion.id] ?? []}
                onToggleEliminate={(idx) => toggleEliminate(activeQuestion.id, idx)}
                onClearAnswer={() => clearAnswer(activeQuestion.id)}
                onToggleFlag={() => toggleFlag(activeQuestion.id)}
                onSelect={(optionIndex) =>
                  setAnswers((prev) => ({ ...prev, [activeQuestion.id]: optionIndex }))
                }
              />

              {/* Focus Mode Prev / Next Navigation Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs">
                <Button
                  type="button"
                  variant="outline"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                  className="gap-1.5 rounded-xl cursor-pointer"
                >
                  <ArrowLeft className="size-4" /> Previous
                </Button>

                <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                  Question {currentIndex + 1} of {questions.length}
                </span>

                {currentIndex < questions.length - 1 ? (
                  <Button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))
                    }
                    className="gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold hover:brightness-110 cursor-pointer"
                  >
                    Next Question <ArrowRight className="size-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={requestSubmit}
                    disabled={answeredCount === 0}
                    className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Finish &amp; Submit Exam
                  </Button>
                )}
              </div>

              <div className="hidden sm:flex items-center justify-center gap-2 text-[11px] text-slate-400">
                <Keyboard className="size-3.5" />
                <span>Shortcuts: 1–4 or A–D to answer · ← / → to switch question · F to flag</span>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  ref={(el) => {
                    questionRefs.current[q.id] = el;
                  }}
                  id={`question-${q.id}`}
                >
                  <QuestionCard
                    index={idx + 1}
                    totalCount={questions.length}
                    question={q}
                    selected={answers[q.id]}
                    flagged={flagged.has(q.id)}
                    eliminatedOptions={eliminated[q.id] ?? []}
                    onToggleEliminate={(optIdx) => toggleEliminate(q.id, optIdx)}
                    onClearAnswer={() => clearAnswer(q.id)}
                    onToggleFlag={() => toggleFlag(q.id)}
                    onSelect={(optionIndex) => {
                      setCurrentIndex(idx);
                      setAnswers((prev) => ({ ...prev, [q.id]: optionIndex }));
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Sticky Exam Cockpit Sidebar (4 Cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          {/* Countdown + Progress Panel */}
          <div className="rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Remaining Time
              </span>
              <div
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-base font-black border transition-colors",
                  timerCritical
                    ? "bg-red-100 dark:bg-red-950/70 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 animate-pulse"
                    : timerWarning
                      ? "bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                      : "bg-sky-50 dark:bg-slate-800 border-sky-200 dark:border-slate-700 text-sky-900 dark:text-white",
                )}
                aria-live="polite"
              >
                <Clock className="size-4" />
                {formatTime(secondsLeft)}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-600 dark:text-slate-300">
                  Completion ({answeredCount}/{questions.length})
                </span>
                <span className="font-mono text-sky-600 dark:text-sky-400">
                  {Math.round(progressPct)}%
                </span>
              </div>
              <Progress
                value={progressPct}
                className="h-2 bg-sky-100 dark:bg-slate-800 [&>div]:bg-gradient-to-r [&>div]:from-sky-500 [&>div]:to-blue-600"
              />
              <Progress
                value={timerPct}
                className={cn(
                  "h-1",
                  timerCritical
                    ? "[&>div]:bg-red-500"
                    : timerWarning
                      ? "[&>div]:bg-amber-500"
                      : "[&>div]:bg-emerald-500",
                )}
              />
            </div>

            {answeredCount === questions.length && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0" />
                All {questions.length} questions answered!
              </div>
            )}

            {/* Interactive Palette Grid */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Question Palette
                </span>
                {answeredCount < questions.length && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstIdx = questions.findIndex((q) => answers[q.id] === undefined);
                      if (firstIdx >= 0) jumpToQuestion(firstIdx);
                    }}
                    className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Next unanswered →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {questions.map((q, idx) => {
                  const isCurrent = viewMode === "focus" && idx === currentIndex;
                  const answered = answers[q.id] !== undefined;
                  const isFlagged = flagged.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => jumpToQuestion(idx)}
                      className={cn(
                        "relative h-9 rounded-lg text-xs font-bold transition-all cursor-pointer border",
                        isCurrent && "ring-2 ring-sky-500 ring-offset-1 dark:ring-offset-slate-900",
                        answered && !isFlagged
                          ? "bg-gradient-to-br from-sky-500 to-blue-600 border-sky-500 text-white shadow-2xs"
                          : isFlagged
                            ? "bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300"
                            : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-700",
                      )}
                      title={`Question ${idx + 1}${answered ? " ✓" : ""}${isFlagged ? " 🚩" : ""}`}
                    >
                      {idx + 1}
                      {isFlagged && (
                        <span className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Status Counters */}
              <div className="mt-3.5 grid grid-cols-3 gap-2 text-center text-[10px] font-semibold">
                <div className="rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200/60 dark:border-sky-800/60 py-1.5 text-sky-700 dark:text-sky-300">
                  {answeredCount} Answered
                </div>
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/60 py-1.5 text-amber-700 dark:text-amber-300">
                  {flagged.size} Flagged
                </div>
                <div className="rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 py-1.5 text-slate-600 dark:text-slate-300">
                  {questions.length - answeredCount} Left
                </div>
              </div>
            </div>

            {/* Primary Submit & Save Controls */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2">
              <Button
                onClick={requestSubmit}
                disabled={answeredCount === 0}
                className="w-full bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-bold shadow-md shadow-sky-500/20 cursor-pointer"
              >
                Submit Exam ({answeredCount}/{questions.length})
              </Button>
              <Button variant="outline" className="w-full" asChild>
                <Link to="/exams/$courseId" params={{ courseId: course.id }}>
                  Save &amp; exit
                </Link>
              </Button>
              <p className="text-[10px] text-center text-slate-400 leading-snug">
                Autosaved continuously — timer keeps running if you leave.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Shown when a saved attempt cannot be resumed with its original questions. */
function ResumeBlockedNote() {
  return (
    <p
      role="status"
      className="mt-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
    >
      This attempt was saved before the chapter&apos;s questions were updated, so its exact
      questions can&apos;t be restored. Discard it and start a fresh exam; nothing has been recorded
      for it.
    </p>
  );
}

/** Small label saying where a question comes from (and whether its calculation was rechecked). */
function QuestionOriginBadge({ question }: { question: PaperQuestion }) {
  if (!question.origin) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span
        className={cn(
          "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
          question.origin === "hand-written"
            ? "border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300"
            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300",
        )}
        title={
          question.origin === "hand-written"
            ? "Written individually for this chapter"
            : "Generated practice question built from the chapter's key facts and calculations"
        }
      >
        {question.origin === "hand-written" ? "Hand-written" : "Generated practice"}
      </span>
      {question.checked && (
        <span
          className="rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
          title="A separate checker re-did this calculation and got the same answer"
        >
          Calculation re-checked
        </span>
      )}
    </span>
  );
}

function QuestionCard({
  index,
  totalCount,
  question,
  selected,
  flagged,
  eliminatedOptions = [],
  onToggleEliminate,
  onClearAnswer,
  onToggleFlag,
  onSelect,
}: {
  index: number;
  totalCount?: number;
  question: PaperQuestion;
  selected?: number;
  flagged?: boolean;
  eliminatedOptions?: number[];
  onToggleEliminate?: (optionIndex: number) => void;
  onClearAnswer?: () => void;
  onToggleFlag?: () => void;
  onSelect: (index: number) => void;
}) {
  const isAnswered = selected !== undefined;
  return (
    <div
      className={cn(
        "rounded-2xl border bg-white dark:bg-slate-900/95 p-5 sm:p-7 shadow-xs transition-all",
        isAnswered
          ? "border-sky-300/90 dark:border-sky-700/70"
          : flagged
            ? "border-amber-300 dark:border-amber-700"
            : "border-slate-200/90 dark:border-slate-800 hover:shadow-md",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-lg text-xs font-bold font-mono",
              isAnswered
                ? "bg-gradient-to-br from-sky-500 to-blue-600 text-white"
                : "bg-sky-50 dark:bg-slate-800 text-sky-700 dark:text-slate-400 border border-sky-200 dark:border-slate-700",
            )}
          >
            {index}
          </span>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            Question {index}
            {totalCount ? ` / ${totalCount}` : ""}
          </p>
          <QuestionOriginBadge question={question} />
          {isAnswered && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-3" /> Answered
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isAnswered && onClearAnswer && (
            <button
              type="button"
              onClick={onClearAnswer}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
            >
              Clear
            </button>
          )}
          {onToggleFlag && (
            <button
              type="button"
              onClick={onToggleFlag}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                flagged
                  ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 ring-1 ring-amber-300 dark:ring-amber-700"
                  : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200",
              )}
            >
              <Flag className="size-3.5" />
              {flagged ? "Flagged" : "Flag"}
            </button>
          )}
        </div>
      </div>

      <p className="mt-4 font-serif text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
        {question.question}
      </p>

      <RadioGroup
        value={selected !== undefined ? String(selected) : undefined}
        onValueChange={(v) => onSelect(Number(v))}
        className="mt-5 space-y-2.5"
      >
        {question.options.map((opt, i) => {
          const isEliminated = eliminatedOptions.includes(i) && selected !== i;
          return (
            <div key={i} className="group/opt flex items-center gap-1.5">
              <label
                className={cn(
                  "flex-1 flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 sm:p-4 transition-all",
                  selected === i
                    ? "border-sky-500 dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 ring-1 ring-sky-500/25 dark:ring-sky-400/30 shadow-2xs"
                    : isEliminated
                      ? "border-slate-100 dark:border-slate-800/60 bg-slate-50/60 dark:bg-slate-950/40 opacity-50"
                      : "border-slate-200/80 dark:border-slate-800 hover:border-sky-300 dark:hover:border-slate-700 hover:bg-sky-50/40 dark:hover:bg-slate-800/50",
                )}
              >
                <RadioGroupItem value={String(i)} id={`${question.id}-${i}`} className="sr-only" />
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold font-mono transition-colors",
                    selected === i
                      ? "bg-gradient-to-br from-sky-500 to-blue-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400",
                  )}
                >
                  {LETTERS[i]}
                </span>
                <Label
                  htmlFor={`${question.id}-${i}`}
                  className={cn(
                    "flex-1 cursor-pointer font-normal text-sm sm:text-[15px] text-slate-800 dark:text-slate-200 leading-snug",
                    isEliminated && "line-through",
                  )}
                >
                  {opt}
                </Label>
                {selected === i && (
                  <CheckCircle2 className="size-4.5 shrink-0 text-sky-600 dark:text-sky-400" />
                )}
              </label>

              {onToggleEliminate && (
                <button
                  type="button"
                  onClick={() => onToggleEliminate(i)}
                  title={isEliminated ? "Restore option" : "Strike out option"}
                  aria-label={
                    isEliminated
                      ? `Restore option ${LETTERS[i]}`
                      : `Strike out option ${LETTERS[i]}`
                  }
                  className={cn(
                    "shrink-0 size-8 rounded-lg grid place-items-center border transition cursor-pointer",
                    isEliminated
                      ? "border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                      : "border-transparent text-slate-300 dark:text-slate-600 hover:border-slate-200 dark:hover:border-slate-700 hover:text-slate-600 dark:hover:text-slate-300",
                  )}
                >
                  <Strikethrough className="size-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </RadioGroup>
    </div>
  );
}

function QuestionReview({
  index,
  question,
  selected,
  isCorrect,
}: {
  index: number;
  question: PaperQuestion;
  selected?: number;
  isCorrect: boolean;
}) {
  const skipped = selected === undefined;
  return (
    <div
      className={cn(
        "rounded-2xl border-l-4 p-5 bg-white dark:bg-slate-900 shadow-xs border",
        skipped
          ? "border-l-slate-400 border-slate-200 dark:border-slate-800"
          : isCorrect
            ? "border-l-emerald-500 border-emerald-200/80 dark:border-emerald-800/60"
            : "border-l-red-500 border-red-200/80 dark:border-red-800/60",
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
            skipped
              ? "bg-slate-100 dark:bg-slate-800"
              : isCorrect
                ? "bg-emerald-100 dark:bg-emerald-950/70"
                : "bg-red-100 dark:bg-red-950/70",
          )}
        >
          {skipped ? (
            <span className="text-[10px] font-bold text-slate-400">–</span>
          ) : isCorrect ? (
            <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <XCircle className="size-3.5 text-red-500 dark:text-red-400" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Q{index}
            </p>
            <QuestionOriginBadge question={question} />
            {skipped && (
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                Not answered
              </span>
            )}
          </div>
          <p className="font-medium text-slate-900 dark:text-white text-sm">{question.question}</p>
          <ul className="mt-3 space-y-1.5">
            {question.options.map((opt, i) => {
              const isSelected = selected === i;
              const isAnswer = i === question.correctIndex;
              return (
                <li
                  key={i}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm border",
                    isAnswer
                      ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 font-semibold text-emerald-800 dark:text-emerald-300"
                      : isSelected && !isAnswer
                        ? "bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                        : "border-transparent text-slate-600 dark:text-slate-400",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded text-[10px] font-bold font-mono",
                      isAnswer
                        ? "bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200"
                        : isSelected && !isAnswer
                          ? "bg-red-200 dark:bg-red-900 text-red-700 dark:text-red-200"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-400",
                    )}
                  >
                    {LETTERS[i]}
                  </span>
                  <span className={isSelected && !isAnswer ? "line-through" : ""}>{opt}</span>
                  {isAnswer && (
                    <span className="ml-auto text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                      ✓ Correct
                    </span>
                  )}
                  {isSelected && !isAnswer && (
                    <span className="ml-auto text-[10px] font-bold text-red-500 dark:text-red-400 shrink-0">
                      Your answer
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2 border border-slate-200/70 dark:border-slate-700/70">
            <Zap className="size-3.5 shrink-0 text-amber-500 mt-0.5" />
            <p className="text-xs text-slate-600 dark:text-slate-300">{question.explanation}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
