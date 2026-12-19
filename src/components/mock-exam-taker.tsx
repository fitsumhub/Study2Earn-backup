import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  EyeOff,
  Flag,
  GraduationCap,
  HelpCircle,
  Keyboard,
  LayoutList,
  Maximize2,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type ExamChapter,
  type ExamCourse,
  type MCQuestion,
  PASSING_SCORE,
  getExamQuestions,
  ETHIOPIAN_EXAM_UNIVERSITIES,
  getUniversityById,
  TOTAL_QUESTIONS_PER_COURSE,
} from "@/lib/exam-data";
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
  const [secondsLeft, setSecondsLeft] = useState(course.durationMinutes * 60);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [savedSession, setSavedSession] = useState<ActiveExamSession | null>(null);
  const questionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const reviewRefs = useRef<Record<string, HTMLDivElement | null>>({});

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
    }
  }, [course.id, chapter.id]);

  const activeUni = useMemo(
    () => getUniversityById(selectedUniversity) || ETHIOPIAN_EXAM_UNIVERSITIES[0],
    [selectedUniversity],
  );

  const questions = useMemo(
    () => getExamQuestions(course, chapter, attemptSeed, selectedUniversity),
    [course, chapter, attemptSeed, selectedUniversity],
  );

  const totalSeconds = course.durationMinutes * 60;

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

  // Autosave the in-progress attempt so a refresh or crash never loses answers
  useEffect(() => {
    if (phase !== "active" || endsAt === null) return;
    writeExamSession({
      courseId: course.id,
      chapterId: chapter.id,
      attemptSeed,
      answers,
      flagged: [...flagged],
      endsAt,
      universityId: selectedUniversity,
    });
  }, [phase, endsAt, attemptSeed, answers, flagged, course.id, chapter.id, selectedUniversity]);

  const score = useMemo(() => {
    if (phase !== "results") return 0;
    let correct = 0;
    for (const q of questions) {
      if (answers[q.id] === q.correctIndex) correct++;
    }
    return Math.round((correct / questions.length) * 100);
  }, [phase, questions, answers]);

  useEffect(() => {
    // A theme preview may be clicked through, but must not count as a real attempt.
    if (phase === "results" && !recordedRef.current && !isThemePreview()) {
      recordedRef.current = true;
      clearExamSession();

      const rules = readIntegrityRules();
      const rush = rules.examRush;
      const tabProctor = rules.tabSwitchProctor;
      const elapsedSeconds = Math.max(0, Math.round((Date.now() - attemptSeed) / 1000));
      const rushed = Boolean(rush?.enabled && elapsedSeconds < rush.threshold);
      const tabSwitchedTooMuch = Boolean(tabProctor?.enabled && tabSwitches >= tabProctor.threshold);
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

  const startExam = () => {
    setAttemptSeed(Date.now());
    setAnswers({});
    setEliminated({});
    setReviewFilter("all");
    setCurrentIndex(0);
    setFlagged(new Set());
    setSecondsLeft(totalSeconds);
    setEndsAt(Date.now() + totalSeconds * 1000);
    setSavedSession(null);
    setPhase("active");
  };

  const retakeExam = () => {
    setAttemptSeed(Date.now() + Math.random() * 1000);
    setAnswers({});
    setEliminated({});
    setReviewFilter("all");
    setCurrentIndex(0);
    setFlagged(new Set());
    setSecondsLeft(totalSeconds);
    setEndsAt(Date.now() + totalSeconds * 1000);
    setSavedSession(null);
    setPhase("active");
  };

  const resumeExam = () => {
    if (!savedSession) return;
    const remaining = Math.max(0, Math.ceil((savedSession.endsAt - Date.now()) / 1000));
    setAttemptSeed(savedSession.attemptSeed);
    setAnswers(savedSession.answers);
    setEliminated({});
    setCurrentIndex(0);
    setFlagged(new Set(savedSession.flagged));
    setEndsAt(savedSession.endsAt);
    setSecondsLeft(remaining);
    if (savedSession.universityId) setSelectedUniversity(savedSession.universityId);
    setSavedSession(null);
    // Clock ran out while away → grade the saved answers directly
    setPhase(remaining > 0 ? "active" : "results");
  };

  const discardSavedSession = () => {
    clearExamSession();
    setSavedSession(null);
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
        const idxMap: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, a: 0, b: 1, c: 2, d: 3, e: 4 };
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

  const progressPct = (answeredCount / questions.length) * 100;
  const timerPct = (secondsLeft / totalSeconds) * 100;
  const timerCritical = secondsLeft <= 60;
  const timerWarning = secondsLeft <= totalSeconds * 0.25 && !timerCritical;

  /* ── INTRO ──────────────────────────────────────────── */
  if (phase === "intro") {
    return (
      <div className="space-y-6">
        <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 sm:p-8 shadow-sm">
          {/* Header icon + status */}
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="size-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 grid place-items-center">
              <ClipboardList className="size-7 text-amber-600 dark:text-amber-400" />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-bold text-slate-700 dark:text-slate-200">
              {course.short} · Exam {chapterIndex + 1}
            </span>
          </div>

          <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Ready to Begin Timed Simulation
          </p>
          <h2 className="mt-1.5 font-serif text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {chapter.title}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {meta.summary}
          </p>

          {chapterProgress && chapterProgress.attempts > 0 && (
            <div
              className={cn(
                "mt-5 rounded-xl px-4 py-3 text-sm font-medium border",
                chapterProgress.completed
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
              )}
            >
              {chapterProgress.completed
                ? `✓ Passed · Best score: ${chapterProgress.bestScore}%`
                : `Previous best: ${chapterProgress.bestScore}% — score ${PASSING_SCORE}%+ to pass`}
              {" · "}
              {chapterProgress.attempts} attempt{chapterProgress.attempts !== 1 ? "s" : ""}
            </div>
          )}

          {/* Autosaved attempt found */}
          {savedSession &&
            (savedSession.endsAt > Date.now() ? (
              <div className="mt-5 rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 p-4 animate-in fade-in-0 duration-300">
                <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <PlayCircle className="size-4 text-blue-600 dark:text-blue-400" />
                  Unfinished attempt found
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {Object.keys(savedSession.answers).length} of {course.questionsPerExam} answered ·{" "}
                  {formatTime(Math.max(0, Math.ceil((savedSession.endsAt - Date.now()) / 1000)))}{" "}
                  left — the exam clock keeps running until you submit.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={resumeExam}
                    className="bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white"
                  >
                    Resume exam
                  </Button>
                  <Button size="sm" variant="outline" onClick={discardSavedSession}>
                    Discard attempt
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 p-4 animate-in fade-in-0 duration-300">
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
                    className="bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white"
                  >
                    Grade saved answers
                  </Button>
                  <Button size="sm" variant="outline" onClick={discardSavedSession}>
                    Discard attempt
                  </Button>
                </div>
              </div>
            ))}

          {/* Exam stats */}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              {
                icon: HelpCircle,
                label: "Questions",
                value: course.questionsPerExam,
                color: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60",
              },
              {
                icon: Clock,
                label: "Time limit",
                value: `${course.durationMinutes} min`,
                color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60",
              },
              {
                icon: Target,
                label: "Pass mark",
                value: `${PASSING_SCORE}%`,
                color: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-4 text-center"
              >
                <div
                  className={cn(
                    "size-9 rounded-full grid place-items-center mx-auto mb-2",
                    item.color,
                  )}
                >
                  <item.icon className="size-4" />
                </div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {item.label}
                </p>
                <p className="mt-1 font-serif text-xl font-bold text-slate-900 dark:text-white">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {/* University Exam Blueprint */}
          <div className="mt-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/20 border border-blue-600/20 dark:border-blue-500/30 grid place-items-center text-blue-600 dark:text-blue-400">
                  <GraduationCap className="size-5" />
                </div>
                <div>
                  <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                    University &amp; Exam Blueprint
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Curriculum target for question generation &amp; difficulty curve
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold self-start sm:self-auto">
                <Sparkles className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{TOTAL_QUESTIONS_PER_COURSE.toLocaleString()}+ Questions Pool Active</span>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                  Select University Exam Pattern
                </Label>
                <Select value={selectedUniversity} onValueChange={setSelectedUniversity}>
                  <SelectTrigger className="w-full bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
                    <SelectValue placeholder="Choose university blueprint..." />
                  </SelectTrigger>
                  <SelectContent>
                    {ETHIOPIAN_EXAM_UNIVERSITIES.map((uni) => (
                      <SelectItem key={uni.id} value={uni.id}>
                        <span className="font-medium">{uni.name}</span>{" "}
                        <span className="text-slate-400 text-xs">({uni.short})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 text-xs">
                <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Building2 className="size-3.5 text-blue-600 dark:text-blue-400" />
                  {activeUni.name}
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeUni.focus}
                </p>
                <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <span>Years: {activeUni.years.join(", ")}</span>
                  <span>•</span>
                  <span>MoE Curriculum Standards</span>
                </div>
              </div>
            </div>
          </div>

          {/* XP reward potential */}
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3">
            <Coins className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="text-sm text-slate-700 dark:text-slate-200">
              Pass to earn{" "}
              <span className="font-bold text-amber-700 dark:text-amber-300">
                up to {chapterProgress?.completed ? "100" : "200"} XP
              </span>
              {!chapterProgress?.completed && (
                <span className="text-slate-500 dark:text-slate-400">
                  {" "}
                  · includes first-pass bonus
                </span>
              )}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              onClick={startExam}
              className="bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-bold shadow-md shadow-sky-500/20 px-6 transition-all cursor-pointer"
            >
              {savedSession ? "Start Fresh Exam" : "Start Mock Exam"}
            </Button>
            <Button variant="outline" asChild>
              <Link to="/exams/$courseId" params={{ courseId: course.id }}>
                Back to chapters
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-xs">
            <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
              Learning objectives
            </h3>
            <ul className="mt-4 space-y-2.5">
              {meta.objectives.map((obj, i) => (
                <li key={i} className="flex gap-2.5 text-sm text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                  {obj}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-white dark:bg-slate-900/90 p-6 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertCircle className="size-4 text-amber-600 dark:text-amber-400" />
              Before you start
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {meta.examTips.map((tip, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="size-1.5 rounded-full bg-amber-500 shrink-0 mt-2" />
                  {tip}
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
                  passed ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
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
              Pattern: {activeUni.name} ({activeUni.short})
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              <Sparkles className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              10,000 Questions MoE Curriculum Engine
            </span>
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
                !passed && "bg-brand-navy hover:bg-brand-navy/90 dark:bg-blue-600 dark:hover:bg-blue-500 text-white",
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
              color: passed ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400",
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
              {([
                { id: "all", label: `All (${questions.length})` },
                { id: "missed", label: `Missed (${wrongCount})` },
                ...(flaggedCount > 0 ? [{ id: "flagged" as const, label: `Flagged (${flaggedCount})` }] : []),
              ] as const).map((filter) => (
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
                      reviewRefs.current[q.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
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
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <GraduationCap className="size-3 text-sky-500" />
                {activeUni.short}
              </span>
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
  question: MCQuestion;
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
                  aria-label={isEliminated ? `Restore option ${LETTERS[i]}` : `Strike out option ${LETTERS[i]}`}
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
  question: MCQuestion;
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
