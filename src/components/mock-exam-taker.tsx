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
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
} from "@/lib/exam-data";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { examMinutesFor, type PaperQuestion } from "@/lib/exam-paper";
import { MODEL_COURSE_ID, parseModelPaperId } from "@/lib/model-exams";
import { useAuth } from "@/hooks/use-auth";
import { useExamAccess } from "@/hooks/use-exam-access";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { useRefreshWallet } from "@/hooks/use-server-account";
import { ApiError, errorMessage, unwrap } from "@/lib/api/client";
import {
  discardExamFn,
  examInfoFn,
  openExamFn,
  saveExamAnswersFn,
  startExamFn,
  submitExamFn,
} from "@/lib/api/money.functions";
import { RULES, examPassXp } from "@/lib/business-rules";
import { roleCan } from "@/lib/platform/constants";
import type {
  GradedAttempt,
  PublicAttempt,
  PublicQuestion,
} from "@/server/services/mock-exams.server";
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

/** Why an attempt did or did not earn XP, in words. The server decides; this only explains. */
function xpNote(result: GradedAttempt, minSeconds: number): string {
  if (result.xpAwarded > 0)
    return `+${result.xpAwarded} XP earned · includes the ${RULES.firstPassBonusXp} XP first-pass bonus`;
  switch (result.xpReason) {
    case "too_fast":
      return `No XP: submitted in under ${minSeconds} seconds. It doesn't count, so your next pass can still earn XP.`;
    case "tab_switches":
      return "No XP: too many tab switches. It doesn't count, so your next pass can still earn XP.";
    case "already_paid":
      return "No XP: this chapter already paid its XP. Retakes are practice.";
    case "signed_out":
      return "No XP: sign in before you start an exam to earn XP.";
    case "abandoned":
      return "No XP: this attempt had already been closed.";
    case "draft":
      return "Practice only: this exam isn't live yet, so it pays no XP.";
    case "practice":
      return "Model exams are practice only: they earn no XP.";
    default:
      return `No XP: you need ${RULES.examPassPercent}% to earn XP.`;
  }
}

export function MockExamTaker({ course, chapter }: { course: ExamCourse; chapter: ExamChapter }) {
  const isModel = course.id === MODEL_COURSE_ID;
  const rates = useLiveRates();
  const { user } = useAuth();
  const platformSession = usePlatformSession();
  const { recordAttempt, getChapterProgress } = useExamProgress();
  const examAccess = useExamAccess();
  const refreshWallet = useRefreshWallet();
  const queryClient = useQueryClient();
  const chapterIndex = course.chapters.findIndex((ch) => ch.id === chapter.id);
  const meta = getChapterMeta(course, chapter, chapterIndex >= 0 ? chapterIndex : 0);
  const chapterProgress = getChapterProgress(course.id, chapter.id);
  const [phase, setPhase] = useState<Phase>("intro");
  // The server draws the paper and keeps the answers; this copy has none.
  const [attempt, setAttempt] = useState<PublicAttempt | null>(null);
  // The server's grading of the submitted attempt.
  const [result, setResult] = useState<GradedAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set());
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<"all" | "missed" | "flagged">("all");
  const [viewMode, setViewMode] = useState<"focus" | "sheet">("focus");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [eliminated, setEliminated] = useState<Record<string, number[]>>({});
  /** The paper length the student picked; null means the standard paper. */
  const [pickedCount, setPickedCount] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(course.durationMinutes * 60);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<"starting" | "submitting" | null>(null);
  const [submitError, setSubmitError] = useState<{ message: string; signedOut: boolean } | null>(
    null,
  );
  const [notSaved, setNotSaved] = useState(false);
  // This device's note of an unfinished attempt: answers and flags, never the paper.
  const [localSession, setLocalSession] = useState<ActiveExamSession | null>(null);
  const [sessionRead, setSessionRead] = useState(false);
  const [droppedOldSession, setDroppedOldSession] = useState(false);
  const submittingRef = useRef(false);
  const expiredRef = useRef(false);
  const saveVersionRef = useRef(0);
  const questionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const reviewRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeStartRef = useRef<HTMLDivElement | null>(null);

  const info = useQuery({
    queryKey: ["platform", "exam-info", course.id, chapter.id],
    queryFn: () => unwrap(examInfoFn({ data: { courseId: course.id, chapterId: chapter.id } })),
    retry: 1,
  });
  const openQuery = useQuery({
    queryKey: ["platform", "exam-open", course.id, chapter.id, localSession?.attemptId ?? "none"],
    queryFn: async () => {
      const data = {
        courseId: course.id,
        chapterId: chapter.id,
        attemptId: localSession?.attemptId ?? null,
      };
      return (await unwrap(openExamFn({ data }))).attempt;
    },
    enabled: sessionRead && phase === "intro",
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  });
  const unfinished = phase === "intro" ? (openQuery.data ?? null) : null;
  // Answers this device could not send yet are newer than the server's copy.
  const unfinishedLocal =
    unfinished && localSession?.attemptId === unfinished.attemptId ? localSession : null;
  const unfinishedAnswers = unfinishedLocal?.unsynced
    ? unfinishedLocal.answers
    : (unfinished?.answers ?? {});

  const userUniMatch = user?.university ? getUniversityById(user.university) : undefined;
  const [tabSwitches, setTabSwitches] = useState(0);
  const [fullscreenExits, setFullscreenExits] = useState(0);
  const copyAttemptsRef = useRef(0);
  const devtoolsRef = useRef(0);
  const serverShields = info.data && "shields" in info.data ? info.data.shields : undefined;

  // Live Anti-Cheating & Exam Proctoring driven by server-published shields
  useEffect(() => {
    if (phase !== "active") return;
    const localRules = readIntegrityRules();
    const maxTabs =
      serverShields !== undefined
        ? serverShields.maxTabSwitches
        : localRules.tabSwitchProctor?.enabled
          ? localRules.tabSwitchProctor.threshold
          : null;
    const copyEnabled = serverShields
      ? serverShields.copyPasteBlock.enabled
      : localRules.copyPasteBlock?.enabled;
    const copyMax = serverShields
      ? serverShields.copyPasteBlock.maxAttempts
      : (localRules.copyPasteBlock?.threshold ?? 2);
    const devtoolsEnabled = serverShields
      ? serverShields.devtoolsBlock.enabled
      : localRules.devtoolsBlock?.enabled;
    const fullscreenEnabled = serverShields
      ? serverShields.fullscreenGuard.enabled
      : localRules.fullscreenGuard?.enabled;
    const fullscreenMax = serverShields
      ? serverShields.fullscreenGuard.maxExits
      : (localRules.fullscreenGuard?.threshold ?? 2);

    const handleVisibilityChange = () => {
      if (document.hidden && maxTabs !== null) {
        setTabSwitches((prev) => {
          const next = prev + 1;
          if (next >= maxTabs) {
            toast.error(
              `🚨 Proctor Alert: Max tab switches (${next}/${maxTabs}) reached! Your exam attempt will be flagged for review.`,
              { duration: 5000 },
            );
          } else {
            toast.warning(
              `⚠️ Proctor Warning: Tab switch detected (${next}/${maxTabs}). Stay on this window to protect your exam submission.`,
              { duration: 4000 },
            );
          }
          return next;
        });
      }
    };

    const handleClipboardBlock = (e: Event) => {
      if (!copyEnabled) return;
      e.preventDefault();
      copyAttemptsRef.current += 1;
      toast.warning(
        "📋 Copy/Paste Shield: Clipboard and right-click are restricted during active exams.",
      );
      if (copyAttemptsRef.current >= copyMax) {
        recordIntegrityEvent({
          rule: "copyPasteBlock",
          student: user?.name || "Student",
          detail: `Attempted clipboard/context action ${copyAttemptsRef.current} times during "${chapter.title}"`,
          penalty: localRules.copyPasteBlock?.penalty ?? 20,
          severity: "medium",
        });
      }
    };

    const handleKeyDownShield = (e: KeyboardEvent) => {
      if (!devtoolsEnabled) return;
      const key = e.key.toLowerCase();
      const isDevShortcut =
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === "i" || key === "j" || key === "c")) ||
        ((e.ctrlKey || e.metaKey) && key === "u");
      if (isDevShortcut) {
        e.preventDefault();
        devtoolsRef.current += 1;
        toast.error("🛡️ DevTools Shield: Inspector shortcuts are disabled during live exams.");
        recordIntegrityEvent({
          rule: "devtoolsBlock",
          student: user?.name || "Student",
          detail: `Pressed DevTools shortcut (${e.key}) during "${chapter.title}"`,
          penalty: localRules.devtoolsBlock?.penalty ?? 100,
          severity: "high",
        });
      }
    };

    const handleFullscreenChange = () => {
      if (fullscreenEnabled && !document.fullscreenElement) {
        setFullscreenExits((prev) => {
          const next = prev + 1;
          toast.warning(
            `🖥️ Fullscreen Shield: Exited fullscreen (${next}/${fullscreenMax}). Please return to fullscreen.`,
          );
          return next;
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("copy", handleClipboardBlock);
    document.addEventListener("cut", handleClipboardBlock);
    document.addEventListener("paste", handleClipboardBlock);
    document.addEventListener("contextmenu", handleClipboardBlock);
    document.addEventListener("keydown", handleKeyDownShield);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("copy", handleClipboardBlock);
      document.removeEventListener("cut", handleClipboardBlock);
      document.removeEventListener("paste", handleClipboardBlock);
      document.removeEventListener("contextmenu", handleClipboardBlock);
      document.removeEventListener("keydown", handleKeyDownShield);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [phase, chapter.title, user?.name, serverShields]);

  // Look for this device's note of an unfinished attempt (client-only, after mount).
  useEffect(() => {
    const saved = readExamSession();
    const mine = saved?.courseId === course.id && saved.chapterId === chapter.id ? saved : null;
    if (mine && !mine.attemptId) {
      // Saved by an older version, which drew the paper in the browser: it cannot be graded.
      clearExamSession();
      setDroppedOldSession(true);
    } else {
      setLocalSession(mine);
      if (mine?.questionCount) setPickedCount(mine.questionCount);
    }
    setSessionRead(true);
  }, [course.id, chapter.id]);

  const poolSize = info.data?.poolSize ?? 0;
  const handWrittenCount = info.data?.handWritten ?? 0;
  const generatedCount = info.data?.generated ?? 0;
  const checkedCount = info.data?.checked ?? 0;
  const poolReady = !!info.data;
  // Only a live chapter pays XP. Drafts are locked ("Coming soon") for students unless admin preview.
  const canAdminPreview = Boolean(
    platformSession.user && roleCan(platformSession.user.role, "exam.manage"),
  );
  const publication = isModel ? "live" : (info.data?.publication ?? "loading");
  const serverDraftBlocked = publication === "draft" && !examAccess.draftPractice;
  const draftBlocked = serverDraftBlocked && !canAdminPreview;
  const adminDraftPreview = serverDraftBlocked && canAdminPreview;
  const draftPractice = publication === "draft" && examAccess.draftPractice;
  const notPaying = publication === "draft" || publication === "unavailable";
  const startBlocked = draftBlocked || publication === "unavailable";
  // Nothing to sit: the server could not be asked, or the chapter has no questions.
  const poolEmpty = info.isError || (poolReady && poolSize === 0);
  const minSeconds = info.data?.minSeconds ?? RULES.examMinSeconds;

  // The lengths the server offers: one sitting never uses the whole of a large pool.
  const lengthOptions = info.data?.lengths ?? [];
  const longestPaper = lengthOptions[lengthOptions.length - 1] ?? 0;
  // A paper never asks for more questions than the pool holds.
  // A model exam has one length and time, both set by the admin.
  // The standard paper's length and time as the admin published them, else the course's own.
  const standard = info.data?.standard ?? course;
  const wantedCount = pickedCount ?? standard.questionsPerExam;
  const questionCount =
    lengthOptions.length === 0 || lengthOptions.includes(wantedCount) ? wantedCount : longestPaper;
  const paperSize = isModel
    ? (lengthOptions[0] ?? course.questionsPerExam)
    : Math.min(questionCount, poolSize || questionCount);
  const paperMinutes = info.data?.minutes ?? examMinutesFor(standard, paperSize);

  // The questions on screen: the attempt's fixed paper (empty before an attempt starts).
  const questions: PublicQuestion[] = useMemo(() => attempt?.questions ?? [], [attempt]);
  const totalSeconds = attempt?.durationSeconds ?? paperMinutes * 60;
  // No more changes once time is up or while the paper is being sent.
  const locked = busy === "submitting" || (phase === "active" && secondsLeft <= 0);

  const submitExam = useCallback(async () => {
    if (!attempt || submittingRef.current) return;
    submittingRef.current = true;
    setBusy("submitting");
    setSubmitError(null);
    setSubmitDialogOpen(false);
    let graded: GradedAttempt;
    try {
      graded = await unwrap(
        submitExamFn({ data: { attemptId: attempt.attemptId, answers, tabSwitches } }),
      );
    } catch (e) {
      // Nothing was graded. The answers stay here (and saved) until a submission gets through.
      setSubmitError({
        message: errorMessage(e),
        signedOut: e instanceof ApiError && e.status === 401,
      });
      return;
    } finally {
      submittingRef.current = false;
      setBusy(null);
    }
    saveVersionRef.current += 1;
    clearExamSession();
    setLocalSession(null);
    setResult(graded);
    setAnswers(graded.answers);
    setPhase("results");
    void queryClient.invalidateQueries({
      queryKey: ["platform", "exam-info", course.id, chapter.id],
    });
    // A theme preview may be clicked through, but must not count as a real attempt.
    if (isThemePreview()) return;
    // Model exams leave chapter progress, mistakes and XP alone.
    if (isModel) {
      toast.info(graded.passed ? "Model exam passed" : `Score: ${graded.score}%`, {
        description: xpNote(graded, minSeconds),
      });
      return;
    }

    const withheld = graded.xpReason === "too_fast" || graded.xpReason === "tab_switches";
    // A withheld attempt is not a first pass, so it must not mark the chapter completed.
    const recorded = recordAttempt(
      course.id,
      chapter.id,
      graded.score,
      graded.passed && !withheld,
      graded.attemptId,
      graded.xpAwarded,
      // A draft attempt is practice: it never completes the chapter.
      graded.xpReason === "draft",
    );
    if (recorded.duplicate) return; // another tab already handled this attempt
    recordExamMistakes(course, chapter, graded.questions, graded.answers);
    if (graded.xpAwarded > 0) void refreshWallet();

    if (graded.xpReason === "too_fast") {
      recordIntegrityEvent({
        rule: "examRush",
        student: user?.name || "A student",
        detail: `Submitted "${chapter.title}" (${graded.total} questions) in under ${minSeconds}s — XP withheld`,
        penalty: examPassXp(graded.score),
        severity: "high",
      });
    } else if (graded.xpReason === "tab_switches") {
      recordIntegrityEvent({
        rule: "tabSwitchProctor",
        student: user?.name || "A student",
        detail: `Switched tabs ${tabSwitches} times during "${chapter.title}" — XP withheld`,
        penalty: readIntegrityRules().tabSwitchProctor.penalty,
        severity: "high",
      });
    }

    const note = xpNote(graded, minSeconds);
    if (graded.xpAwarded > 0) toast.success("Chapter complete!", { description: note });
    else if (withheld) toast.warning("XP withheld", { description: note });
    else
      toast.info(
        graded.passed
          ? "Exam passed"
          : `Score: ${graded.score}% — you need ${PASSING_SCORE}% to pass`,
        { description: note },
      );
  }, [
    attempt,
    answers,
    tabSwitches,
    course,
    chapter,
    isModel,
    user,
    minSeconds,
    recordAttempt,
    refreshWallet,
    queryClient,
  ]);

  // Countdown from the server's remaining time. It submits once when it reaches zero.
  useEffect(() => {
    if (phase !== "active" || endsAt === null) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        void submitExam();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, endsAt, submitExam]);

  // Note the attempt on this device at once, and send the answers to the server shortly after.
  useEffect(() => {
    if (phase !== "active" || !attempt || endsAt === null) return;
    const version = ++saveVersionRef.current;
    const session: ActiveExamSession = {
      courseId: course.id,
      chapterId: chapter.id,
      attemptId: attempt.attemptId,
      answers,
      flagged: [...flagged],
      endsAt,
      questionCount: attempt.questions.length,
    };
    writeExamSession({ ...session, unsynced: true });
    const timer = window.setTimeout(() => {
      void unwrap(saveExamAnswersFn({ data: { attemptId: attempt.attemptId, answers } }))
        .then(({ saved }) => {
          if (version !== saveVersionRef.current) return; // changed again since
          setNotSaved(!saved);
          if (saved) writeExamSession({ ...session, unsynced: false });
        })
        .catch(() => {
          if (version === saveVersionRef.current) setNotSaved(true);
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [phase, attempt, endsAt, answers, flagged, course.id, chapter.id]);

  const enterAttempt = (
    next: PublicAttempt,
    savedAnswers: Record<string, number>,
    savedFlags: string[],
    receivedAt: number,
  ) => {
    expiredRef.current = false;
    copyAttemptsRef.current = 0;
    setAttempt(next);
    setResult(null);
    setAnswers(savedAnswers);
    setFlagged(new Set(savedFlags));
    setEliminated({});
    setReviewFilter("all");
    setCurrentIndex(0);
    setTabSwitches(0);
    setSubmitError(null);
    setNotSaved(false);
    setDroppedOldSession(false);
    const deadline = receivedAt + next.secondsLeft * 1000;
    setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    setEndsAt(deadline);
    setPhase("active");
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "auto" });
      activeStartRef.current?.focus({ preventScroll: true });
    });
  };

  /** Ask the server for a paper. `restart` closes an unfinished attempt instead of reopening it. */
  const beginAttempt = async (restart: boolean, forcePractice = false) => {
    if (busy || !poolReady || poolSize === 0 || startBlocked) return;
    setBusy("starting");
    try {
      const fresh = await unwrap(
        startExamFn({
          data: {
            courseId: course.id,
            chapterId: chapter.id,
            questionCount: paperSize,
            restart,
            practice: isThemePreview() || forcePractice,
          },
        }),
      );
      enterAttempt(fresh, fresh.answers, [], Date.now());
    } catch (e) {
      if (e instanceof ApiError && e.code === "unpublished_exam") {
        toast.error("Not open yet", {
          description: "This mock exam is not published yet. Nothing was started.",
        });
      } else if (e instanceof ApiError && e.code === "temporarily_unavailable") {
        toast.error("Exams are temporarily unavailable", {
          description: "Nothing was started. Try again in a few minutes.",
        });
      } else {
        toast.error("Couldn't start the exam", { description: errorMessage(e) });
      }
    } finally {
      setBusy(null);
    }
  };

  const startExam = () => void beginAttempt(!!unfinished);
  const retakeExam = () => void beginAttempt(false);

  const resumeExam = () => {
    if (!unfinished) return;
    const flags = unfinishedLocal?.flagged ?? [];
    enterAttempt(unfinished, unfinishedAnswers, flags, openQuery.dataUpdatedAt);
  };

  const discardSavedSession = async () => {
    if (!unfinished) return;
    try {
      await unwrap(discardExamFn({ data: { attemptId: unfinished.attemptId } }));
    } catch (e) {
      toast.error("Couldn't discard the attempt", { description: errorMessage(e) });
      return;
    }
    clearExamSession();
    setLocalSession(null);
    await queryClient.resetQueries({
      queryKey: ["platform", "exam-open", course.id, chapter.id],
    });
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

  const choose = useCallback(
    (questionId: string, optionIndex: number) => {
      if (locked) return;
      setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
    },
    [locked],
  );

  const clearAnswer = (questionId: string) => {
    if (locked) return;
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
          choose(q.id, chosen);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, viewMode, submitDialogOpen, currentIndex, questions, toggleFlag, choose]);

  const answeredCount = Object.keys(answers).length;

  const requestSubmit = () => {
    const unanswered = questions.length - answeredCount;
    if (unanswered > 0) {
      setSubmitDialogOpen(true);
      return;
    }
    void submitExam();
  };

  // A model paper's id names its category; its page is the category's detail page.
  const modelCategory = isModel ? parseModelPaperId(chapter.id)?.categoryId : undefined;
  const backTo = modelCategory
    ? ({ to: "/exams/model/$category", params: { category: modelCategory } } as const)
    : ({ to: "/exams/$courseId", params: { courseId: course.id } } as const);

  const progressPct = questions.length ? (answeredCount / questions.length) * 100 : 0;
  const timerPct = totalSeconds ? (secondsLeft / totalSeconds) * 100 : 0;
  const timerCritical = secondsLeft <= 60;
  const timerWarning = secondsLeft <= totalSeconds * 0.25 && !timerCritical;

  /* ── MODEL EXAM INTRO ───────────────────────────────── */
  if (phase === "intro" && isModel) {
    const closed = poolReady && poolSize === 0;
    return (
      <section className="mx-auto max-w-2xl rounded-3xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-6 sm:p-8 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          Practice only · no XP
        </p>
        <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-bold">{chapter.title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          A full-length practice paper with fixed questions. The answer options are shuffled on
          every attempt. It is not an official Ministry of Education exam.
        </p>
        {info.isError ? (
          <p role="alert" className="mt-5 text-sm text-red-600 dark:text-red-400">
            {errorMessage(info.error)}
          </p>
        ) : closed ? (
          <p className="mt-5 text-sm font-semibold">This model exam is not open right now.</p>
        ) : (
          <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
            {[
              ["Questions", poolReady ? paperSize : "…"],
              ["Minutes", poolReady ? paperMinutes : "…"],
              ["To pass", `${PASSING_SCORE}%`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-sky-50 dark:bg-slate-800 py-3">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {label}
                </dt>
                <dd className="text-xl font-black tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {unfinished ? (
            <>
              <Button onClick={resumeExam} className="gap-2 cursor-pointer">
                <PlayCircle className="size-4" /> Resume your attempt
              </Button>
              <Button variant="outline" onClick={() => void discardSavedSession()}>
                Discard it
              </Button>
            </>
          ) : !user && !isThemePreview() && !closed ? (
            <Button asChild>
              <Link
                to="/login"
                search={{
                  redirect: modelCategory
                    ? `/exams/model/${modelCategory}/${chapter.id}`
                    : `/exams/${course.id}/${chapter.id}`,
                  ref: undefined,
                }}
              >
                Sign in to start
              </Link>
            </Button>
          ) : (
            <Button
              onClick={startExam}
              disabled={busy !== null || !poolReady || closed || !sessionRead}
              className="gap-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold cursor-pointer"
            >
              <Play className="size-4 fill-current" />
              {busy === "starting" ? "Preparing your paper…" : "Start model exam"}
            </Button>
          )}
        </div>
      </section>
    );
  }

  /* ── INTRO ──────────────────────────────────────────── */
  if (phase === "intro") {
    const isExit = course.level === "exit";
    const coverStyle = getExamThumbnail(course.id);
    const CoverIcon = coverStyle.icon;
    // A chapter pays once, and only to a signed-in student; the server says what it has paid.
    const xpPaid = info.data?.xpPaid ?? null;
    const alreadyPaid = (xpPaid ?? 0) > 0;
    // Null until the server answers: no XP figure is shown from a guess.
    const maxXp = info.data?.maxXp ?? null;
    const approxEtb =
      maxXp === null ? "" : (maxXp / rates.rate).toFixed(maxXp % rates.rate === 0 ? 0 : 1);
    const unfinishedSecondsLeft = unfinished
      ? Math.max(
          0,
          Math.ceil((openQuery.dataUpdatedAt + unfinished.secondsLeft * 1000 - Date.now()) / 1000),
        )
      : 0;
    const minutesSelected = examMinutesFor(standard, paperSize);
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
              {poolSize > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-1 text-[11px] font-bold text-emerald-100 ring-1 ring-emerald-300/35 backdrop-blur-md">
                  <Sparkles className="size-3" /> {poolSize.toLocaleString()} Qs in pool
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

            {droppedOldSession && (
              <p
                role="status"
                className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200"
              >
                An unfinished attempt saved before this update can&apos;t be graded, so it was
                cleared. Nothing was recorded for it.
              </p>
            )}

            {/* An unfinished attempt, kept by the server */}
            {unfinished &&
              (draftBlocked ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/70 p-4 sm:p-5">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Saved draft attempt is unavailable
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    This exam is now marked coming soon and cannot be resumed or submitted until it
                    is published.
                  </p>
                  <div className="mt-3">
                    <Button size="sm" variant="outline" onClick={() => void discardSavedSession()}>
                      Dismiss saved draft
                    </Button>
                  </div>
                </div>
              ) : unfinishedSecondsLeft > 0 ? (
                <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 p-4 sm:p-5 animate-in fade-in-0 duration-300">
                  <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <PlayCircle className="size-4 text-blue-600 dark:text-blue-400" />
                    Unfinished attempt found
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {Object.keys(unfinishedAnswers).length} of {unfinished.questions.length}{" "}
                    answered · {formatTime(unfinishedSecondsLeft)} left — the exam clock keeps
                    running until you submit.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={resumeExam}
                      className="bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white"
                    >
                      Resume exam
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void discardSavedSession()}>
                      Discard attempt
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-4 sm:p-5 animate-in fade-in-0 duration-300">
                  <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Clock className="size-4 text-amber-600 dark:text-amber-400" />
                    Time expired on your unfinished attempt
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    The clock ran out while you were away. The answers saved before the deadline can
                    still be graded.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={resumeExam}
                      className="bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white"
                    >
                      Grade saved answers
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void discardSavedSession()}>
                      Discard attempt
                    </Button>
                  </div>
                </div>
              ))}

            {/* The server could not be asked, or the chapter has no questions yet */}
            {poolEmpty && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/80 dark:bg-red-950/40 p-4 sm:p-5"
              >
                <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <AlertCircle className="size-4 text-red-600 dark:text-red-400" />
                  {info.isError ? "Questions could not be loaded" : "No questions yet"}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {info.isError
                    ? `${errorMessage(info.error)} Saved attempts are kept.`
                    : "This chapter has no questions yet."}
                </p>
                {info.isError && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => void info.refetch()}
                  >
                    <RotateCcw className="size-3.5" /> Try again
                  </Button>
                )}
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
            {poolSize > standard.questionsPerExam && (
              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                      {isExit ? "Choose Paper Length" : "Chapter Question Bank Length"}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isExit
                        ? generatedCount > 0
                          ? `${poolSize.toLocaleString()} practice questions with explanations: ${handWrittenCount} hand-written and ${generatedCount.toLocaleString()} generated (not official exam questions)`
                          : `${poolSize} hand-written practice questions with explanations (not official exam questions)`
                        : generatedCount > 0
                          ? `${poolSize.toLocaleString()} different practice questions with explanations: ${handWrittenCount} hand-written, ${generatedCount.toLocaleString()} generated from the chapter's key facts and calculations`
                          : `${poolSize} hand-written practice questions with explanations`}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    <Layers className="size-3" /> Shuffled each run
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {lengthOptions.map((count) => {
                    const active = paperSize === count;
                    const dur = examMinutesFor(standard, count);
                    const title =
                      count === standard.questionsPerExam
                        ? "Quick Practice"
                        : count === longestPaper
                          ? "Full Sitting"
                          : "Extended Run";
                    const tag =
                      count === standard.questionsPerExam
                        ? "Fast warmup"
                        : count === poolSize
                          ? "Whole pool"
                          : count === longestPaper
                            ? "Longest paper"
                            : "Balanced mix";
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPickedCount(count)}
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
                        {generatedCount > 0
                          ? `Practice questions in a computer-based test layout: ${handWrittenCount} hand-written and ${generatedCount.toLocaleString()} generated.`
                          : "Hand-written practice questions in a computer-based test layout."}{" "}
                        Not official Ministry of Education exam questions.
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
                      {poolSize > 0
                        ? `${poolSize.toLocaleString()} different questions in this chapter's pool`
                        : poolReady || info.isError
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
                  {draftBlocked
                    ? "Coming soon"
                    : adminDraftPreview
                      ? "Admin preview · Draft"
                      : publication === "unavailable"
                        ? "Temporarily unavailable"
                        : "Ready to start"}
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
                        {draftBlocked
                          ? "Coming soon"
                          : adminDraftPreview
                            ? "Admin preview · No XP"
                            : publication === "draft"
                              ? "Practice · No XP"
                              : "Pass reward"}
                      </p>
                      <p className="text-sm font-black text-amber-900 dark:text-amber-200">
                        {publication === "unavailable" ? (
                          "Temporarily unavailable"
                        ) : draftBlocked ? (
                          "Coming soon"
                        ) : adminDraftPreview ? (
                          "Preview only · 0 XP"
                        ) : notPaying ? (
                          "Practice only · 0 XP"
                        ) : alreadyPaid ? (
                          <>Earned: +{xpPaid} XP</>
                        ) : maxXp === null ? (
                          "Checking XP…"
                        ) : (
                          <>
                            Up to {maxXp} XP{" "}
                            <span className="text-xs font-semibold text-amber-700/80 dark:text-amber-300/80">
                              ≈ {approxEtb} ETB
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-amber-800/90 dark:text-amber-300/90">
                    {notPaying
                      ? adminDraftPreview
                        ? "This exam is still a draft and locked for students. Only staff with exam.manage can preview it here (0 XP)."
                        : draftPractice
                          ? "This exam isn't live yet. You can practise it, but it pays no XP and does not count toward your progress."
                          : draftBlocked
                            ? "This exam is coming soon and isn't open to students yet. Check back once it is published."
                            : "Exams can't be started right now. Nothing is paid until the list loads again."
                      : alreadyPaid
                        ? "A chapter pays XP once, so retakes are practice (0 XP)."
                        : poolReady && xpPaid === null
                          ? "Sign in before you start: signed-out attempts earn no XP."
                          : `Your first pass pays ${RULES.examXpPerTenPercent} XP per 10% plus a ${RULES.firstPassBonusXp} XP bonus, once per chapter. Submissions under ${minSeconds} seconds pay nothing. ${rates.rate} XP = 1 ETB.`}
                  </p>
                </div>

                {/* Primary & secondary CTAs */}
                <div className="space-y-2.5">
                  {draftBlocked ? (
                    <div
                      role="status"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                    >
                      Coming soon — not open for attempts yet
                    </div>
                  ) : publication === "live" &&
                    poolReady &&
                    xpPaid === null &&
                    !isThemePreview() ? (
                    <>
                      <Button
                        size="lg"
                        asChild
                        className="w-full gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-bold shadow-md shadow-sky-500/20"
                      >
                        <Link
                          to="/login"
                          search={{
                            redirect: `/exams/${course.id}/${chapter.id}`,
                            ref: undefined,
                          }}
                        >
                          Sign in to Start for XP
                        </Link>
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => void beginAttempt(!!unfinished, true)}
                        disabled={!poolReady || poolSize === 0 || busy !== null}
                        className="w-full gap-2 rounded-xl"
                      >
                        <Play className="size-4" />
                        <span>Practice without XP</span>
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="lg"
                      onClick={
                        draftPractice || adminDraftPreview
                          ? () => void beginAttempt(!!unfinished, true)
                          : startExam
                      }
                      disabled={!poolReady || poolSize === 0 || busy !== null || startBlocked}
                      className="w-full gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-bold shadow-md shadow-sky-500/20 transition-all cursor-pointer"
                    >
                      <Play className="size-4 fill-current" />
                      <span>
                        {busy === "starting"
                          ? "Starting…"
                          : publication === "unavailable"
                            ? "Temporarily unavailable"
                            : poolEmpty
                              ? "No questions available"
                              : !poolReady
                                ? "Loading questions…"
                                : adminDraftPreview
                                  ? "Preview draft (no XP)"
                                  : draftPractice
                                    ? "Start practice (no XP)"
                                    : unfinished
                                      ? "Start Fresh Exam"
                                      : "Start Mock Exam"}
                      </span>
                      <ArrowRight className="size-4" />
                    </Button>
                  )}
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
  if (phase === "results" && result) {
    // The graded paper, with the answers and explanations, as the server returned it.
    const { score, passed, questions, correct: correctCount } = result;
    const grade = gradeLabel(score);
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
            {passed ? `🎉 ${isModel ? "Model" : "Chapter"} Exam Passed!` : "Keep Practising"}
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
            {poolSize > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                <Sparkles className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                {isModel ? (
                  "Fixed paper, options shuffled per attempt"
                ) : (
                  <>Drawn from a {poolSize.toLocaleString()}-question chapter pool</>
                )}
              </span>
            )}
          </div>

          {!passed && !isModel && (
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              Score at least {PASSING_SCORE}% to mark this chapter exam passed
            </p>
          )}

          <div className="mx-auto mt-3 w-fit max-w-xl rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-3.5 py-1.5 text-sm font-bold text-amber-700 dark:text-amber-300 animate-in zoom-in-75 duration-500">
            {isThemePreview()
              ? "Theme preview — this attempt is not counted."
              : xpNote(result, minSeconds)}
          </div>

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
              disabled={busy !== null}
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
            {wrongCount > 0 && !isModel && (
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
              <Link {...backTo}>{isModel ? "All papers" : "All chapters"}</Link>
            </Button>
          </div>

          {/* Next chapter teaser when not passed */}
          {nextChapter && !passed && !isModel && (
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
              value: `+${result.xpAwarded}`,
              color: "text-amber-600 dark:text-amber-400",
              bg: "bg-amber-50/70 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/70",
            },
          ]
            .filter((s) => !isModel || s.label !== "XP earned")
            .map((s) => (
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
                void submitExam();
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
              {tabSwitches > 0 && !isModel && !notPaying ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 animate-pulse">
                  <EyeOff className="size-3" />
                  {tabSwitches} Tab Switch{tabSwitches > 1 ? "es" : ""}
                </span>
              ) : !isModel && !notPaying && publication === "live" ? (
                <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <ShieldCheck className="size-2.5 text-emerald-600 dark:text-emerald-400" />
                  Proctored CBT
                </span>
              ) : (
                <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  Practice · No XP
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

      {submitError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-800 dark:text-red-200"
        >
          <span>
            {secondsLeft <= 0
              ? "Time is up, but your paper is not graded yet. "
              : "Your paper was not submitted. "}
            {submitError.message}
          </span>
          {submitError.signedOut ? (
            <Button size="sm" asChild>
              <Link
                to="/login"
                search={{
                  redirect: modelCategory
                    ? `/exams/model/${modelCategory}/${chapter.id}`
                    : `/exams/${course.id}/${chapter.id}`,
                  ref: undefined,
                }}
              >
                Sign in
              </Link>
            </Button>
          ) : (
            <Button size="sm" onClick={() => void submitExam()} disabled={busy !== null}>
              Try again
            </Button>
          )}
        </div>
      )}

      {/* 2-Column CBT Cockpit */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Question Area (8 Cols) */}
        <div
          ref={activeStartRef}
          tabIndex={-1}
          className="relative lg:col-span-8 space-y-5 outline-none scroll-mt-24"
        >
          {serverShields?.watermarkShield.enabled && !notPaying && (
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 z-10 overflow-hidden rounded-2xl"
              style={{ opacity: Math.min(0.14, 0.035 * serverShields.watermarkShield.strength) }}
            >
              <div className="grid h-full w-full grid-cols-2 gap-8 -rotate-12 scale-125 items-center justify-items-center text-[11px] font-mono font-bold uppercase tracking-widest text-slate-900 dark:text-white">
                {Array.from({ length: 8 }).map((_, i) => (
                  <span key={i}>
                    {user?.name || "Study2Earn"} · {user?.email || "Proctored"}
                  </span>
                ))}
              </div>
            </div>
          )}
          {fullscreenExits > 0 && serverShields?.fullscreenGuard.enabled && (
            <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              <span>Fullscreen Shield: {fullscreenExits} exit(s) detected during this exam.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() =>
                  void document.documentElement.requestFullscreen?.().catch(() => undefined)
                }
              >
                Re-enter Fullscreen
              </Button>
            </div>
          )}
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
                onSelect={(optionIndex) => choose(activeQuestion.id, optionIndex)}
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
                    disabled={answeredCount === 0 || busy !== null}
                    className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    {busy === "submitting" ? "Submitting…" : "Finish & Submit Exam"}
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
                      choose(q.id, optionIndex);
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
                disabled={answeredCount === 0 || busy !== null}
                className="w-full bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-bold shadow-md shadow-sky-500/20 cursor-pointer"
              >
                {busy === "submitting"
                  ? "Submitting…"
                  : `Submit Exam (${answeredCount}/${questions.length})`}
              </Button>
              <Button variant="outline" className="w-full" asChild>
                <Link {...backTo}>Save &amp; exit</Link>
              </Button>
              <p className="text-[10px] text-center text-slate-400 leading-snug">
                {notSaved
                  ? "The server hasn't got your latest answers. They're kept on this device and sent when you submit."
                  : "Autosaved continuously — timer keeps running if you leave."}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Small label saying where a question comes from (and whether its calculation was rechecked). */
function QuestionOriginBadge({
  question,
}: {
  question: Pick<PublicQuestion, "origin" | "checked">;
}) {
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
  question: PublicQuestion;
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
