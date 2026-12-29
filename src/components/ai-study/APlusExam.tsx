import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flag,
  Flame,
  GraduationCap,
  ListChecks,
  type LucideIcon,
  Minus,
  MinusCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  getAiStudySetDetailFn,
  gradeFillBlankFn,
  recordAiStudyQuizAttemptFn,
} from "@/lib/api/ai-study-db.functions";
import { getBlob, putBlob } from "@/lib/aplus/blob";
import type { APlusQuestion, Difficulty, ExamQType } from "@/lib/aplus/types";
import {
  isValueAnswer,
  normalizeClozeAnswer,
  offlineShare,
  sameValue,
  shuffle,
  shuffleQuestion,
} from "@/lib/aplus/validate";
import {
  clearAPlusAttempt,
  loadAPlusAttempt,
  remainingSeconds,
  saveAPlusAttempt,
} from "@/lib/quiz-attempt";
import { logActivity } from "@/lib/study-coach-store";
import { recordQuizAttempt, updateStudySet, type StudySet } from "@/lib/study-set-store";
import { getActiveStorageUserId, scopedKey } from "@/lib/user-scope";
import { cn } from "@/lib/utils";
import { MissingChunksNotice } from "./MissingChunksNotice";
import { OfflineChip, OfflineNotice } from "./OfflineNotice";

type Mode = "practice" | "exam" | "chapter" | "final" | "weakness";

const MODES: Array<{ id: Mode; label: string; desc: string; icon: LucideIcon; timed?: boolean }> = [
  {
    id: "practice",
    label: "Practice",
    desc: "Instant feedback and explanations after every question.",
    icon: Target,
  },
  {
    id: "exam",
    label: "Exam mode",
    desc: "Timed. Results and answers only at the end.",
    icon: Clock,
    timed: true,
  },
  {
    id: "chapter",
    label: "Chapter exam",
    desc: "Pick the chapters you want to be tested on.",
    icon: ListChecks,
  },
  {
    id: "final",
    label: "Final exam",
    desc: "A comprehensive paper across every chapter.",
    icon: GraduationCap,
    timed: true,
  },
  {
    id: "weakness",
    label: "Weakness practice",
    desc: "Questions you previously got wrong.",
    icon: Flame,
  },
];

const TYPE_LABEL: Record<ExamQType, string> = {
  mcq: "Multiple choice",
  "true-false": "True / false",
  "fill-blank": "Fill in the blank",
  "short-answer": "Short answer",
  matching: "Matching",
  scenario: "Scenario",
  calculation: "Calculation",
};

/** Seconds on the clock per question in a timed paper. */
const SECONDS_PER_QUESTION = 75;

/** Colours for a score, as whole class names so Tailwind can see them. */
const TONE = {
  good: {
    stroke: "stroke-emerald-500",
    chip: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  ok: {
    stroke: "stroke-amber-500",
    chip: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  bad: {
    stroke: "stroke-rose-500",
    chip: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
};
const toneOf = (pct: number) => (pct >= 80 ? TONE.good : pct >= 60 ? TONE.ok : TONE.bad);

interface History {
  wrong: Record<string, number>;
  attempts: Array<{ at: number; mode: Mode; pct: number; total: number }>;
}
const hKey = (id: string) => scopedKey(`study2earn-aplus-history:${id}`);
function loadHistory(id: string): History {
  try {
    return { wrong: {}, attempts: [], ...JSON.parse(localStorage.getItem(hKey(id)) ?? "{}") };
  } catch {
    return { wrong: {}, attempts: [] };
  }
}

type Answer = { value: string | number | Record<string, string> | null; self?: 0 | 0.5 | 1 };
type ServerGrade = {
  isCorrect: boolean;
  answer: string;
  acceptable?: string[];
  explanation?: string;
};

const isRedactedBlank = (q: APlusQuestion) =>
  q.type === "fill-blank" && (q.redacted === true || !q.answer);

/** Has the student put anything down for this question? */
function isAnswered(a: Answer | undefined): boolean {
  if (!a || a.value === null || a.value === "") return false;
  if (typeof a.value === "object") return Object.values(a.value).some(Boolean);
  return true;
}

/** Score one answer 0..1 without crashing on server-redacted fill-blank items. */
function score(
  q: APlusQuestion,
  a: Answer | undefined,
  serverGrades?: Record<string, ServerGrade>,
): number {
  if (!a || a.value === null || a.value === "") return 0;
  switch (q.type) {
    case "mcq":
    case "scenario":
    case "true-false":
      return typeof q.correctIndex === "number" && a.value === q.correctIndex ? 1 : 0;
    case "fill-blank": {
      const sg = serverGrades?.[q.id];
      if (sg) return sg.isCorrect ? 1 : 0;
      if (q.redacted || typeof q.answer !== "string" || !q.answer.trim()) return 0;
      const ok = [q.answer, ...(q.acceptable ?? [])]
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map(normalizeClozeAnswer);
      const given = normalizeClozeAnswer(String(a.value));
      return Boolean(given) && ok.includes(given) ? 1 : 0;
    }
    case "matching": {
      const given = a.value as Record<string, string>;
      const pairs = q.pairs ?? [];
      const right = pairs.filter((p) => given[p.left] === p.right).length;
      return pairs.length ? right / pairs.length : 0;
    }
    default: {
      // The learner's own judgement wins; otherwise grade by key-term coverage.
      if (a.self !== undefined) return a.self;
      const modelAnswer = typeof q.answer === "string" ? q.answer : "";
      // A bare numeric result is right or wrong: word overlap would skip the number itself.
      if (isValueAnswer(modelAnswer)) {
        const accepted = [modelAnswer, ...(q.acceptable ?? [])].filter(
          (x): x is string => typeof x === "string" && x.trim().length > 0,
        );
        return accepted.some((x) => sameValue(x, String(a.value))) ? 1 : 0;
      }
      const words = (t: string) =>
        new Set(
          t
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\s]/gu, " ")
            .split(/\s+/)
            .filter((w) => w.length > 3),
        );
      const model = words(modelAnswer);
      if (model.size === 0) return 0;
      const given = words(String(a.value));
      let hit = 0;
      model.forEach((w) => given.has(w) && hit++);
      const cover = hit / model.size;
      return cover >= 0.6 ? 1 : cover >= 0.3 ? 0.5 : 0;
    }
  }
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const checkable = (q: APlusQuestion) =>
  (q.type === "mcq" || q.type === "scenario" || q.type === "true-false") &&
  !!q.options &&
  q.correctIndex !== undefined;

type ReviewFilter = "all" | "review" | "flagged";

export function APlusExam({
  studySet,
  onRegenerate,
  onRetryWithAi,
  onRetryChunks,
  onVerifyAnswers,
  verifying = false,
  onPracticeWeakWithAi,
  onTimedActiveChange,
}: {
  studySet: StudySet;
  onRegenerate?: () => void;
  /** Rewrite what was built offline (asks first). */
  onRetryWithAi?: () => void;
  /** Retry only failed/missing chunks for this study set. */
  onRetryChunks?: (chunkKeys: string[]) => void;
  /** Independently verify unverified questions against the source document. */
  onVerifyAnswers?: () => void;
  verifying?: boolean;
  onPracticeWeakWithAi?: (topics: string[]) => void;
  /** Lets the workspace warn before leaving a timed exam attempt. */
  onTimedActiveChange?: (active: boolean) => void;
}) {
  const meta = studySet.aplus!;
  const [remoteQuestions, setRemoteQuestions] = useState<APlusQuestion[] | null>(null);
  const stored = useMemo(
    () => remoteQuestions ?? getBlob<{ questions: APlusQuestion[] }>(meta.examRef)?.questions ?? [],
    [meta.examRef, remoteQuestions],
  );

  // Hydrate exam bank and attempts from Postgres if not cached locally.
  useEffect(() => {
    const local = getBlob<{ questions: APlusQuestion[] }>(meta.examRef)?.questions;
    if ((local && local.length > 0) || !getActiveStorageUserId()) return;
    let cancelled = false;
    void getAiStudySetDetailFn({ data: { setId: studySet.id } }).then((res) => {
      if (cancelled || !res.ok) return;
      const remoteExam = res.data.aplusExam as { questions?: APlusQuestion[] } | null;
      if (remoteExam?.questions?.length) {
        const ref = putBlob({ questions: remoteExam.questions }, meta.examRef);
        setRemoteQuestions(remoteExam.questions);
        updateStudySet(studySet.id, { aplus: { ...meta, examRef: ref } });
      }
      if (res.data.quizAttempts?.length) {
        const wrong: Record<string, number> = {};
        const attempts = [...res.data.quizAttempts].reverse().map((a) => {
          for (const wId of a.wrongIds) wrong[wId] = (wrong[wId] ?? 0) + 1;
          return {
            at: new Date(a.createdAt).getTime(),
            mode: (a.mode as Mode) || "practice",
            pct: a.scorePct,
            total: a.totalQuestions,
          };
        });
        const merged = { wrong, attempts };
        setHistory(merged);
        try {
          localStorage.setItem(hKey(studySet.id), JSON.stringify(merged));
        } catch {
          /* ignore */
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [studySet.id, meta]);
  // Questions the check could not confirm are kept to read, but never put on a paper.
  const bank = useMemo(() => stored.filter((q) => q.verification !== "review"), [stored]);
  const flagged = useMemo(() => stored.filter((q) => q.verification === "review"), [stored]);
  const [history, setHistory] = useState<History>(() => loadHistory(studySet.id));
  const savedAttempt = useMemo(() => loadAPlusAttempt<Mode>(studySet.id), [studySet.id]);

  const [stage, setStage] = useState<"setup" | "run" | "result">(() =>
    savedAttempt ? "run" : "setup",
  );
  const [mode, setMode] = useState<Mode>(() => savedAttempt?.mode ?? "practice");
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [count, setCount] = useState(20);
  const [difficulty, setDifficulty] = useState<"mixed" | Difficulty>("mixed");
  const [paper, setPaper] = useState<APlusQuestion[]>(() => savedAttempt?.paper ?? []);
  const [i, setI] = useState(() => savedAttempt?.index ?? 0);
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => savedAttempt?.answers ?? {});
  const [checked, setChecked] = useState<Record<string, boolean>>(
    () => savedAttempt?.checked ?? {},
  );
  const [marked, setMarked] = useState<Record<string, boolean>>(() => savedAttempt?.marked ?? {}); // flagged "come back to this"
  const [serverGrades, setServerGrades] = useState<Record<string, ServerGrade>>({});
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [endsAt, setEndsAt] = useState<number | null>(() => savedAttempt?.endsAt ?? null);
  const [left, setLeft] = useState(() =>
    savedAttempt?.endsAt ? remainingSeconds(savedAttempt.endsAt) : 0,
  );
  const [summary, setSummary] = useState<{ seconds: number; prevPct: number | null } | null>(null);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const finished = useRef(false);
  const startedAt = useRef(savedAttempt?.startedAt ?? 0);
  const stripRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  const weakCount = bank.filter((q) => history.wrong[q.id]).length;

  // The questions this setup can draw from. The count picker offers only what they can fill, so the
  // number it shows is the number of questions on the paper.
  const eligible = bank.filter(
    (q) =>
      (mode !== "chapter" || chapterIds.includes(q.chapterId)) &&
      (mode !== "weakness" || history.wrong[q.id]) &&
      (difficulty === "mixed" || q.difficulty === difficulty),
  );
  // Before any chapter is picked the chapter exam has nothing yet; show the whole bank meanwhile.
  const available = mode === "chapter" && !chapterIds.length ? bank.length : eligible.length;
  // A final paper is comprehensive: never shorter than 40 questions when there are that many.
  const floor = mode === "final" ? Math.min(available, 40) : 0;
  const countOptions = [5, 10, 20, 30, floor, 50, available]
    .filter((n, k, a) => n > 0 && n >= floor && n <= available && a.indexOf(n) === k)
    .sort((a, b) => a - b);
  const preferred = floor || Math.min(20, available);
  const shownCount = countOptions.includes(count)
    ? count
    : countOptions.includes(preferred)
      ? preferred
      : (countOptions[0] ?? 0);

  const build = () =>
    shuffle(eligible)
      .slice(0, shownCount)
      .map((q) => shuffleQuestion(q));

  /** Begin a round on these questions (optionally switching to another mode first). */
  const launch = (p: APlusQuestion[], as?: Mode) => {
    if (p.length === 0) return;
    const nextMode = as ?? mode;
    const isTimedMode = nextMode === "exam" || nextMode === "final";
    const now = Date.now();
    const durationSec = Math.round(p.length * SECONDS_PER_QUESTION);
    const nextEndsAt = isTimedMode ? now + durationSec * 1000 : null;
    finished.current = false;
    if (as) setMode(as);
    setPaper(p);
    setAnswers({});
    setChecked({});
    setMarked({});
    setServerGrades({});
    setGradingId(null);
    setGradeError(null);
    setConfirmEnd(false);
    setSummary(null);
    setReviewFilter("all");
    setI(0);
    setEndsAt(nextEndsAt);
    setLeft(isTimedMode ? durationSec : 0);
    startedAt.current = now;
    setStage("run");
  };
  const start = () => launch(build());
  const practiceThese = (ids: string[]) =>
    launch(
      shuffle(bank.filter((q) => ids.includes(q.id))).map((q) => shuffleQuestion(q)),
      "practice",
    );

  const timed = mode === "exam" || mode === "final";

  // Persist the active attempt per user and study set so tab switches & refreshes restore it.
  useEffect(() => {
    if (stage !== "run" || paper.length === 0) return;
    saveAPlusAttempt<Mode>(studySet.id, {
      mode,
      stage: "run",
      paper,
      index: i,
      answers,
      checked,
      marked,
      startedAt: startedAt.current || Date.now(),
      endsAt: timed ? endsAt : null,
    });
  }, [stage, studySet.id, mode, paper, i, answers, checked, marked, timed, endsAt]);

  // Notify parent + warn browser before leaving an active timed exam.
  useEffect(() => {
    const active = stage === "run" && timed;
    onTimedActiveChange?.(active);
    if (!active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      onTimedActiveChange?.(false);
    };
  }, [stage, timed, onTimedActiveChange]);

  // Wall-clock countdown: keeps running accurately across background tabs & reloads.
  useEffect(() => {
    if (stage !== "run" || !timed || !endsAt) return;
    const tick = () => setLeft(remainingSeconds(endsAt));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [stage, timed, endsAt]);
  useEffect(() => {
    if (stage === "run" && timed && endsAt && remainingSeconds(endsAt) <= 0) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, stage, timed, endsAt]);

  const grade = (grades: Record<string, ServerGrade> = serverGrades) =>
    paper.map((q) => ({ q, s: score(q, answers[q.id], grades) ?? 0 }));

  const gradeRedactedItem = async (
    item: APlusQuestion,
    rawValue: unknown,
  ): Promise<{ grade?: ServerGrade; error?: string }> => {
    const answerText = String(rawValue ?? "").trim();
    if (!answerText) return { error: "Type an answer before checking." };
    try {
      const res = await gradeFillBlankFn({
        data: { studySetId: studySet.id, blankId: item.id, answer: answerText },
      });
      if (!res.ok) return { error: res.error.message };
      return {
        grade: {
          isCorrect: res.data.isCorrect,
          answer: res.data.blankAnswer,
          acceptable: res.data.acceptedAlternatives,
          explanation: res.data.explanation,
        },
      };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "Could not grade fill-in-the-blank on server.",
      };
    }
  };

  const finish = async () => {
    if (finished.current) return;
    finished.current = true;
    setGradeError(null);
    try {
      const pendingBlanks = paper.filter(
        (item) => isRedactedBlank(item) && isAnswered(answers[item.id]) && !serverGrades[item.id],
      );
      let mergedGrades = serverGrades;
      if (pendingBlanks.length > 0) {
        const fetched = await Promise.all(
          pendingBlanks.map(async (item) => ({
            id: item.id,
            result: await gradeRedactedItem(item, answers[item.id]?.value),
          })),
        );
        const nextGrades = { ...serverGrades };
        for (const entry of fetched) {
          if (entry.result.grade) nextGrades[entry.id] = entry.result.grade;
        }
        mergedGrades = nextGrades;
        setServerGrades(nextGrades);
      }

      const graded = grade(mergedGrades);
      const total = graded.reduce((a, g) => a + g.s, 0);
      const pct = Math.round((total / Math.max(1, paper.length)) * 100);
      const wrong = { ...history.wrong };
      graded.forEach(({ q, s }) => {
        if (s < 0.6) wrong[q.id] = (wrong[q.id] ?? 0) + 1;
        else if (wrong[q.id]) delete wrong[q.id]; // mastered on a later attempt
      });
      const next: History = {
        wrong,
        attempts: [
          ...history.attempts.slice(-30),
          { at: Date.now(), mode, pct, total: paper.length },
        ],
      };
      setSummary({
        seconds: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
        prevPct: history.attempts.length ? history.attempts[history.attempts.length - 1].pct : null,
      });
      setReviewFilter(graded.some((g) => g.s < 0.99) ? "review" : "all");
      setConfirmEnd(false);
      setHistory(next);
      try {
        localStorage.setItem(hKey(studySet.id), JSON.stringify(next));
      } catch {
        /* ignore */
      }
      const byChapter = new Map<string, { t: number; n: number }>();
      const wrongIds: string[] = [];
      const masteredIds: string[] = [];
      const mistakes: Array<{
        questionId: string;
        chapterTitle: string;
        questionText: string;
        correctAnswer: string;
        userAnswer: string;
        explanation: string;
        sourceRef?: string;
      }> = [];
      graded.forEach(({ q, s }) => {
        const c = byChapter.get(q.chapterTitle) ?? { t: 0, n: 0 };
        byChapter.set(q.chapterTitle, { t: c.t + s, n: c.n + 1 });
        if (s < 0.6) {
          wrongIds.push(q.id);
          const given = answers[q.id];
          const sg = mergedGrades[q.id];
          const userAns =
            given?.value === null || given?.value === undefined
              ? "Unanswered"
              : typeof given.value === "number" && q.options
                ? (q.options[given.value] ?? String(given.value))
                : typeof given.value === "object"
                  ? JSON.stringify(given.value)
                  : String(given.value);
          mistakes.push({
            questionId: q.id,
            chapterTitle: q.chapterTitle,
            questionText: q.question,
            correctAnswer: sg?.answer ?? q.answer ?? "",
            userAnswer: userAns,
            explanation: sg?.explanation ?? q.explanation ?? "",
            sourceRef: q.sourceRef,
          });
        } else {
          masteredIds.push(q.id);
        }
      });
      const weakTopics = [...byChapter].filter(([, v]) => v.t / v.n < 0.6).map(([k]) => k);
      const correctCount = graded.filter((g) => g.s >= 0.99).length;
      const durationSec = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
      const hasUnverifiedOrOffline = paper.some(
        (q) => q.offline || (checkable(q) && q.verification !== "verified"),
      );
      const verifiedCorrectCount = graded.filter(
        ({ q, s }) => s >= 0.99 && !q.offline && (!checkable(q) || q.verification === "verified"),
      ).length;
      try {
        recordQuizAttempt(studySet.id, {
          scorePct: pct,
          weakTopics,
          verifiedOnly: !hasUnverifiedOrOffline && verifiedCorrectCount > 0,
        });
      } catch {
        // Local storage quota errors must never block displaying graded results.
      }
      if (getActiveStorageUserId()) {
        void recordAiStudyQuizAttemptFn({
          data: {
            studySetId: studySet.id,
            mode,
            totalQuestions: paper.length,
            correctCount,
            scorePct: pct,
            durationSec,
            weakTopics,
            wrongIds,
            masteredIds,
            mistakes,
            details: {
              xpEligible: !hasUnverifiedOrOffline,
              unverifiedCount: paper.filter((q) => checkable(q) && q.verification !== "verified")
                .length,
              offlineCount: paper.filter((q) => q.offline).length,
            },
          },
        }).catch(() => {});
      }
      if (!hasUnverifiedOrOffline && verifiedCorrectCount > 0) {
        try {
          logActivity(Math.min(10, verifiedCorrectCount));
        } catch {
          /* ignore */
        }
      }
      clearAPlusAttempt(studySet.id);
      setEndsAt(null);
      setStage("result");
    } catch (err) {
      finished.current = false;
      setGradeError(err instanceof Error ? err.message : "Could not grade this exam.");
    }
  };

  const q = paper[i];
  const ans = q ? answers[q.id] : undefined;
  const setAns = (a: Answer) => q && setAnswers((p) => ({ ...p, [q.id]: a }));
  const immediate = mode === "practice" || mode === "weakness" || mode === "chapter";
  const showFeedback = !!q && immediate && checked[q.id];
  const last = i === paper.length - 1;
  const selfGraded = !!q && (q.type === "short-answer" || q.type === "calculation");
  const choice = !!q && (q.type === "mcq" || q.type === "scenario" || q.type === "true-false");
  const answered = isAnswered(ans);
  const unanswered = paper.filter((p) => !isAnswered(answers[p.id])).length;
  const markedCount = paper.filter((p) => marked[p.id]).length;
  const canCheck = immediate && !showFeedback && (answered || selfGraded);

  const check = async () => {
    if (!q || gradingId === q.id) return;
    if (isRedactedBlank(q) && isAnswered(ans) && !serverGrades[q.id]) {
      setGradingId(q.id);
      setGradeError(null);
      const outcome = await gradeRedactedItem(q, ans!.value);
      setGradingId(null);
      if (!outcome.grade) {
        setGradeError(outcome.error ?? "Could not check answer on server.");
        return;
      }
      setServerGrades((p) => ({ ...p, [q.id]: outcome.grade! }));
    }
    setChecked((p) => ({ ...p, [q.id]: true }));
  };
  const toggleMark = () => q && setMarked((p) => ({ ...p, [q.id]: !p[q.id] }));
  /** Finishing asks first when something is unanswered or flagged, and always in a timed paper. */
  const requestFinish = () => {
    if (timed || unanswered > 0 || markedCount > 0) setConfirmEnd(true);
    else void finish();
  };
  const goTo = (k: number) => {
    setConfirmEnd(false);
    setGradeError(null);
    setI(k);
  };
  /** Enter: check the answer, or move on. */
  const primaryAction = () => {
    if (canCheck) void check();
    else if (immediate && !showFeedback)
      return; // nothing chosen yet
    else if (!last) setI(i + 1);
    else requestFinish();
  };

  // Keyboard: A-F or 1-6 pick an option, Enter checks or moves on, arrows move, F flags.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  onKeyRef.current = (e) => {
    if (stage !== "run" || !q || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    const t = e.target instanceof HTMLElement ? e.target : null;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (document.querySelector('[role="dialog"], [role="menu"]')) return;
    if (confirmEnd) {
      if (e.key === "Escape") setConfirmEnd(false);
      return;
    }
    const onOption = !!t?.closest("[data-quiz-option]");
    const onOtherButton = !!t && t.tagName === "BUTTON" && !onOption;
    if (e.key === "Enter") {
      if (onOtherButton) return; // let a focused button do its own thing
      e.preventDefault();
      primaryAction();
      return;
    }
    if (e.key === "ArrowRight" && !last) return void goTo(i + 1);
    if (e.key === "ArrowLeft" && i > 0) return void goTo(i - 1);
    const key = e.key.toLowerCase();
    if (choice && !showFeedback) {
      const pick = "abcdef".indexOf(key) >= 0 ? "abcdef".indexOf(key) : "123456".indexOf(key);
      if (key.length === 1 && pick >= 0 && pick < (q.options?.length ?? 0)) {
        e.preventDefault();
        return void setAns({ value: pick });
      }
    }
    if (key === "f") toggleMark();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Keep the current question's number in view in the strip.
  useEffect(() => {
    const row = stripRef.current;
    const dot = row?.querySelector<HTMLElement>("[data-q-current='true']");
    if (row && dot)
      row.scrollTo({
        left: dot.offsetLeft - row.clientWidth / 2 + dot.clientWidth / 2,
        behavior: "smooth",
      });
  }, [i, stage]);

  // A new question, or a new screen, starts at its top; once an answer is checked the explanation
  // and the Next button are brought into view (they sit below the fold on a short screen).
  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [stage, i]);
  useEffect(() => {
    if (stage === "run" && showFeedback)
      actionsRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [stage, showFeedback, i]);

  useEffect(() => {
    if (confirmEnd) confirmRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [confirmEnd]);

  /* ── Setup ── */
  if (stage === "setup") {
    const types = [...new Set(bank.map((b) => b.type))];
    const confirmed = bank.filter((b) => b.verification === "verified").length;
    const unconfirmed = bank.filter((b) => b.verification === "unverified").length;
    const recent = history.attempts.slice(-6);
    const modeInfo = MODES.find((m) => m.id === mode)!;
    const minutes = Math.max(1, Math.round((shownCount * SECONDS_PER_QUESTION) / 60));
    return (
      <div className="space-y-4">
        <MissingChunksNotice
          report={meta.report}
          field="questions"
          onRetryChunks={onRetryChunks ? (keys) => onRetryChunks(keys) : undefined}
        />
        <OfflineNotice
          share={offlineShare(bank, meta.report.engine)}
          what="questions"
          onRetry={onRetryWithAi}
        />
        <div
          ref={topRef}
          className="scroll-mt-14 rounded-2xl border border-border bg-card p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-serif text-lg font-bold">A+ Exam Quiz</h3>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob(
                      [JSON.stringify({ title: studySet.title, questions: bank }, null, 2)],
                      { type: "application/json" },
                    );
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${studySet.title}-exam-quiz.json`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Download className="size-3" /> Export Quiz
                </button>
                {onRegenerate && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <RefreshCw className="size-3" /> Regenerate
                  </button>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {bank.length} university-style questions across {meta.chapters.length}{" "}
                {meta.chapters.length === 1 ? "chapter" : "chapters"}.
              </p>
              {onPracticeWeakWithAi && Object.keys(history.wrong).length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const weakChapters = Array.from(
                      new Set(bank.filter((q) => history.wrong[q.id]).map((q) => q.chapterTitle)),
                    );
                    onPracticeWeakWithAi(weakChapters);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <Sparkles className="size-3.5" /> Generate AI practice on weak topics
                </button>
              )}
            </div>
            {recent.length > 0 && (
              <div className="sm:text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Recent scores
                </p>
                <div className="mt-1 flex flex-wrap gap-1 sm:justify-end">
                  {recent.map((a) => (
                    <span
                      key={a.at}
                      title={`${MODES.find((m) => m.id === a.mode)?.label ?? a.mode} · ${a.total} questions · ${new Date(a.at).toLocaleDateString()}`}
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 text-[11px] font-bold tabular-nums",
                        toneOf(a.pct).chip,
                      )}
                    >
                      {a.pct}%
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {types.map((t) => (
              <span
                key={t}
                className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
              >
                {TYPE_LABEL[t] ?? t}
              </span>
            ))}
          </div>
          {(confirmed > 0 || unconfirmed > 0) && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                {confirmed} checked against your source by a second AI pass
                {unconfirmed > 0 &&
                  ` · ${unconfirmed} awaiting verification (no XP for unverified answers)`}
                .
              </span>
              {unconfirmed > 0 && onVerifyAnswers && (
                <button
                  type="button"
                  disabled={verifying}
                  onClick={onVerifyAnswers}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20 disabled:opacity-60 dark:text-amber-300"
                >
                  {verifying ? "Verifying…" : "Verify answers"}
                </button>
              )}
            </p>
          )}
        </div>

        <div role="radiogroup" aria-label="Exam type" className="grid gap-2 sm:grid-cols-2">
          {MODES.map((m) => {
            const Icon = m.icon;
            const on = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={m.id === "weakness" && weakCount === 0}
                onClick={() => setMode(m.id)}
                className={cn(
                  "relative flex items-start gap-3 rounded-2xl border p-3.5 text-left transition disabled:opacity-40 sm:[&:last-child:nth-child(odd)]:col-span-2",
                  on
                    ? "border-sky-500 bg-sky-500/5 ring-1 ring-sky-500/30"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-xl",
                    on ? "bg-sky-500 text-white" : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 text-sm font-bold">
                    {m.label}
                    {m.id === "weakness" && (
                      <span className="rounded-full bg-rose-500/10 px-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        {weakCount}
                      </span>
                    )}
                    {m.timed && (
                      <span className="rounded-full bg-muted px-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Timed
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">{m.desc}</span>
                </span>
                {on && <Check className="size-4 shrink-0 text-sky-600" aria-hidden />}
              </button>
            );
          })}
        </div>

        {mode === "chapter" && (
          <div className="rounded-2xl border border-border bg-card p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-muted-foreground">
                Chapters ({chapterIds.length} of {meta.chapters.length} chosen)
              </span>
              <button
                type="button"
                onClick={() =>
                  setChapterIds(
                    chapterIds.length === meta.chapters.length
                      ? []
                      : meta.chapters.map((c) => c.id),
                  )
                }
                className="font-semibold text-sky-600 hover:underline"
              >
                {chapterIds.length === meta.chapters.length ? "Clear" : "Select all"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {meta.chapters.map((c) => {
                const on = chapterIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setChapterIds((p) =>
                        p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id],
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold",
                      on ? "border-sky-500 bg-sky-500 text-white" : "border-border hover:bg-muted",
                    )}
                  >
                    {on && <Check className="size-3" aria-hidden />}
                    {c.title.length > 30 ? c.title.slice(0, 30) + "…" : c.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-2xl border border-border bg-card p-4">
          <label className="text-xs font-semibold text-muted-foreground">
            Questions
            <select
              value={shownCount}
              onChange={(e) => setCount(Number(e.target.value))}
              className="mt-1 block rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground"
            >
              {countOptions.map((n) => (
                <option key={n} value={n}>
                  {n === available ? `All (${n})` : n}
                </option>
              ))}
              {countOptions.length === 0 && <option value={0}>None (0)</option>}
            </select>
          </label>
          <label className="text-xs font-semibold text-muted-foreground">
            Difficulty
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
              className="mt-1 block rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground"
            >
              <option value="mixed">Mixed (30/40/30)</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
          <p className="min-w-0 flex-1 basis-44 pb-2 text-xs text-muted-foreground">
            {shownCount === 0
              ? mode === "chapter"
                ? "Pick at least one chapter."
                : "No questions match these choices."
              : timed
                ? `${shownCount} questions · ${minutes} min on the clock · answers at the end`
                : `${shownCount} questions · no clock · feedback after each answer`}
          </p>
          <button
            type="button"
            onClick={start}
            disabled={eligible.length === 0}
            className="ml-auto rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-40"
          >
            Start {modeInfo.label}
          </button>
        </div>

        {flagged.length > 0 && (
          <details className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
            <summary className="cursor-pointer text-sm font-bold">
              Needs review ({flagged.length})
            </summary>
            <p className="mt-1 text-xs text-muted-foreground">
              The check could not confirm these, so they are left out of practice and exams. The
              marked answer may be wrong.
            </p>
            <ol className="mt-3 space-y-3">
              {flagged.map((f, k) => (
                <li key={f.id} className="rounded-xl border border-border bg-card p-4 text-sm">
                  <p className="font-semibold">
                    {k + 1}. {f.question}
                  </p>
                  {f.flag && (
                    <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      {f.flag}
                    </p>
                  )}
                  <Reveal q={f} />
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    );
  }

  /* ── Result ── */
  if (stage === "result") {
    const graded = grade();
    const total = graded.reduce((a, g) => a + g.s, 0);
    const pct = Math.round((total / Math.max(1, paper.length)) * 100);
    const right = graded.filter((g) => g.s >= 0.99).length;
    const partly = graded.filter((g) => g.s > 0 && g.s < 0.99).length;
    const missed = graded.length - right - partly;
    const skipped = graded.filter((g) => !isAnswered(answers[g.q.id])).length;
    const toReview = graded.filter((g) => g.s < 0.99);
    const by = new Map<string, { t: number; n: number }>();
    graded.forEach(({ q: gq, s }) => {
      const c = by.get(gq.chapterTitle) ?? { t: 0, n: 0 };
      by.set(gq.chapterTitle, { t: c.t + s, n: c.n + 1 });
    });
    const delta = summary?.prevPct != null ? pct - summary.prevPct : null;
    const shown = graded
      .map((g, k) => ({ ...g, k }))
      .filter((g) =>
        reviewFilter === "review" ? g.s < 0.99 : reviewFilter === "flagged" ? marked[g.q.id] : true,
      );
    const filters: Array<[ReviewFilter, string, number]> = [
      ["review", "To review", toReview.length],
      ["flagged", "Flagged", markedCount],
      ["all", "All", graded.length],
    ];
    return (
      <div className="space-y-4">
        <div
          ref={topRef}
          className="scroll-mt-14 rounded-2xl border border-border bg-card p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <ScoreRing pct={pct} />
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-lg font-bold">
                {pct >= 80
                  ? "A+ territory — keep it up!"
                  : pct >= 60
                    ? "Solid. Review the misses below."
                    : "Focus on the weak chapters first."}
              </p>
              <p className="text-sm text-muted-foreground">
                {Math.round(total * 10) / 10} of {paper.length} points ·{" "}
                {MODES.find((m) => m.id === mode)?.label}
              </p>
              {delta !== null && (
                <p
                  className={cn(
                    "mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold",
                    delta > 0 ? TONE.good.chip : delta < 0 ? TONE.bad.chip : TONE.ok.chip,
                  )}
                >
                  {delta > 0 ? (
                    <TrendingUp className="size-3.5" aria-hidden />
                  ) : delta < 0 ? (
                    <TrendingDown className="size-3.5" aria-hidden />
                  ) : (
                    <Minus className="size-3.5" aria-hidden />
                  )}
                  {delta === 0
                    ? "Same as your last attempt"
                    : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} points vs your last attempt`}
                </p>
              )}
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
            {[
              ["Correct", String(right), "text-emerald-600 dark:text-emerald-400"],
              ["Partly", String(partly), "text-amber-600 dark:text-amber-400"],
              ["Missed", String(missed), "text-rose-600 dark:text-rose-400"],
              ["Time", fmt(summary?.seconds ?? 0), "text-foreground"],
            ].map(([label, value, color]) => (
              <div key={label} className="rounded-xl bg-muted/50 px-2 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {label}
                </dt>
                <dd className={cn("text-lg font-bold tabular-nums", color)}>{value}</dd>
              </div>
            ))}
          </dl>
          {skipped > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              {skipped} of the missed {skipped === 1 ? "was" : "were"} left unanswered.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {toReview.length > 0 && (
              <button
                type="button"
                onClick={() => practiceThese(toReview.map((g) => g.q.id))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
              >
                <Target className="size-4" aria-hidden /> Practice the {toReview.length} to review
              </button>
            )}
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-muted"
            >
              <RotateCcw className="size-4" aria-hidden /> Retake
            </button>
            <button
              type="button"
              onClick={() => setStage("setup")}
              className="rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-muted"
            >
              New exam
            </button>
          </div>
        </div>

        <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <p className="text-sm font-bold">By chapter</p>
          {[...by].map(([name, v]) => {
            const p = Math.round((v.t / v.n) * 100);
            return (
              <div key={name} className="text-xs">
                <div className="mb-0.5 flex justify-between gap-2">
                  <span className="truncate">{name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {Math.round(v.t * 10) / 10}/{v.n} ·{" "}
                    <strong className="text-foreground">{p}%</strong>
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full",
                      p >= 70 ? "bg-emerald-500" : p >= 50 ? "bg-amber-500" : "bg-rose-500",
                    )}
                    style={{ width: `${p}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-1 text-sm font-bold">Review</p>
          {filters.map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              aria-pressed={reviewFilter === id}
              disabled={n === 0 && id !== "all"}
              onClick={() => setReviewFilter(id)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-40",
                reviewFilter === id
                  ? "border-sky-500 bg-sky-500 text-white"
                  : "border-border hover:bg-muted",
              )}
            >
              {label} ({n})
            </button>
          ))}
        </div>

        <ol className="space-y-2">
          {shown.length === 0 && (
            <li className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Nothing here. Every question was answered correctly.
            </li>
          )}
          {shown.map(({ q: rq, s, k }) => (
            <li key={rq.id}>
              <details
                open={s < 0.99}
                className="group rounded-2xl border border-border bg-card text-sm"
              >
                <summary className="flex cursor-pointer list-none items-start gap-2 p-3 [&::-webkit-details-marker]:hidden">
                  {s >= 0.99 ? (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-emerald-500"
                      aria-label="Correct"
                    />
                  ) : s > 0 ? (
                    <MinusCircle
                      className="mt-0.5 size-4 shrink-0 text-amber-500"
                      aria-label="Partly correct"
                    />
                  ) : (
                    <XCircle className="mt-0.5 size-4 shrink-0 text-rose-500" aria-label="Missed" />
                  )}
                  <span className="min-w-0 flex-1 font-semibold line-clamp-2 group-open:line-clamp-none">
                    {k + 1}. {rq.question}
                  </span>
                  {marked[rq.id] && (
                    <Flag
                      className="mt-0.5 size-3.5 shrink-0 text-amber-500"
                      aria-label="Flagged"
                    />
                  )}
                  <ChevronRight
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                    aria-hidden
                  />
                </summary>
                <div className="border-t border-border px-3 pb-3">
                  <Reveal q={rq} a={answers[rq.id]} serverGrade={serverGrades[rq.id]} review />
                </div>
              </details>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  /* ── Run ── */
  const dotState = (p: APlusQuestion) => {
    const a = answers[p.id];
    if (immediate && checked[p.id]) {
      const s = score(p, a, serverGrades);
      return s >= 0.99 ? "right" : s > 0 ? "partly" : "wrong";
    }
    return isAnswered(a) ? "answered" : "open";
  };
  const DOT: Record<string, string> = {
    right: "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    partly: "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300",
    wrong: "border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300",
    answered: "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300",
    open: "border-border text-muted-foreground hover:bg-muted",
  };
  const DOT_LABEL: Record<string, string> = {
    right: "correct",
    partly: "partly correct",
    wrong: "incorrect",
    answered: "answered",
    open: "not answered",
  };
  const modeLabel = MODES.find((m) => m.id === mode)?.label;
  const answeredCount = paper.length - unanswered;

  return (
    <div className="space-y-3">
      <div
        ref={topRef}
        className="scroll-mt-14 space-y-2.5 rounded-2xl border border-border bg-card p-3"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span className="rounded-full bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            {modeLabel}
          </span>
          <span className="font-semibold tabular-nums">
            Question {i + 1}{" "}
            <span className="font-normal text-muted-foreground">of {paper.length}</span>
          </span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold capitalize">
            {q.difficulty}
          </span>
          {q.offline && <OfflineChip />}
          <span className="min-w-0 max-w-full truncate text-xs text-muted-foreground">
            {q.chapterTitle}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMark}
              aria-pressed={!!marked[q.id]}
              title="Flag this question to come back to it (F)"
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                marked[q.id]
                  ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-border text-muted-foreground hover:bg-muted",
              )}
            >
              <Flag className={cn("size-3.5", marked[q.id] && "fill-current")} aria-hidden />
              {marked[q.id] ? "Flagged" : "Flag"}
            </button>
            {timed && (
              <span
                role="timer"
                aria-label={`Time left ${fmt(Math.max(0, left))}`}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-sm font-semibold tabular-nums",
                  left < 60
                    ? "animate-pulse border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    : left < 180
                      ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "border-border",
                )}
              >
                <Clock className="size-4" aria-hidden /> {fmt(Math.max(0, left))}
              </span>
            )}
          </div>
        </div>

        <div
          ref={stripRef}
          role="group"
          aria-label="Questions"
          className="flex items-center gap-1 overflow-x-auto px-1 py-1 scrollbar-none"
        >
          {paper.map((p, k) => {
            const st = dotState(p);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => goTo(k)}
                data-q-current={k === i}
                aria-current={k === i ? "step" : undefined}
                aria-label={`Question ${k + 1}, ${DOT_LABEL[st]}${marked[p.id] ? ", flagged" : ""}`}
                className={cn(
                  "relative grid size-7 shrink-0 place-items-center rounded-lg border text-[11px] font-semibold tabular-nums transition-colors",
                  DOT[st],
                  k === i && "ring-2 ring-sky-500 ring-offset-1 ring-offset-card",
                )}
              >
                {k + 1}
                {marked[p.id] && (
                  <span
                    aria-hidden
                    className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <div aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-sky-500 transition-all"
              style={{ width: `${(answeredCount / paper.length) * 100}%` }}
            />
          </div>
          <span className="tabular-nums">
            {answeredCount} of {paper.length} answered
          </span>
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <p className="text-base font-semibold leading-relaxed">{q.question}</p>

        {choice && (
          <div role="group" aria-label="Answer options" className="space-y-2">
            {q.options!.map((o, k) => {
              const picked = ans?.value === k;
              const reveal = showFeedback;
              const isRight = reveal && k === q.correctIndex;
              const isWrong = reveal && picked && k !== q.correctIndex;
              return (
                <button
                  key={k}
                  type="button"
                  data-quiz-option
                  disabled={reveal}
                  aria-pressed={picked}
                  onClick={() => setAns({ value: k })}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition",
                    isRight && "border-emerald-500 bg-emerald-500/10",
                    isWrong && "border-rose-500 bg-rose-500/10",
                    !reveal && picked && "border-sky-500 bg-sky-500/5",
                    !reveal && !picked && "border-border hover:bg-muted/50",
                    reveal && !isRight && !isWrong && "border-border opacity-70",
                  )}
                >
                  <span
                    className={cn(
                      "mt-px grid size-6 shrink-0 place-items-center rounded-md border font-mono text-[11px] font-bold",
                      isRight
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : isWrong
                          ? "border-rose-500 bg-rose-500 text-white"
                          : picked
                            ? "border-sky-500 bg-sky-500 text-white"
                            : "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {isRight ? (
                      <Check className="size-3.5" aria-label="Correct answer" />
                    ) : isWrong ? (
                      <X className="size-3.5" aria-label="Your answer, incorrect" />
                    ) : (
                      "ABCDEF"[k]
                    )}
                  </span>
                  <span className="min-w-0">{o}</span>
                </button>
              );
            })}
          </div>
        )}

        {q.type === "fill-blank" && (
          <input
            value={String(ans?.value ?? "")}
            disabled={showFeedback}
            onChange={(e) => setAns({ value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                primaryAction();
              }
            }}
            placeholder="Type the missing term"
            aria-label="Answer"
            className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
          />
        )}

        {q.type === "matching" && (
          <MatchingInput
            q={q}
            value={(ans?.value as Record<string, string>) ?? {}}
            disabled={showFeedback}
            onChange={(v) => setAns({ value: v })}
          />
        )}

        {selfGraded && (
          <textarea
            value={String(ans?.value ?? "")}
            disabled={showFeedback}
            onChange={(e) => setAns({ ...ans, value: e.target.value })}
            rows={5}
            placeholder="Write your answer…"
            aria-label="Answer"
            className="w-full rounded-xl border border-border bg-background p-3 text-sm"
          />
        )}

        {showFeedback && (
          <div className="space-y-3 rounded-xl bg-muted/50 p-4 text-sm">
            <Reveal q={q} a={ans} serverGrade={serverGrades[q.id]} />
            {selfGraded && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">How did you do?</span>
                {(
                  [
                    ["Missed", 0],
                    ["Partly", 0.5],
                    ["Got it", 1],
                  ] as const
                ).map(([label, v]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setAns({ ...ans!, self: v })}
                    className={cn(
                      "rounded-lg border px-3 py-1 text-xs font-semibold",
                      ans?.self === v ? "border-sky-500 bg-sky-500 text-white" : "border-border",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {confirmEnd && (
        <div
          ref={confirmRef}
          role="group"
          aria-label={timed ? "Submit the exam" : "Finish this round"}
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <p className="font-semibold">{timed ? "Submit the exam?" : "Finish this round?"}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {unanswered > 0 ? `${unanswered} unanswered` : "Every question answered"}
            {markedCount > 0 && ` · ${markedCount} flagged`}
            {timed && ` · ${fmt(Math.max(0, left))} left`}. You can’t change answers afterwards.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {unanswered > 0 && (
              <button
                type="button"
                onClick={() =>
                  goTo(
                    Math.max(
                      0,
                      paper.findIndex((p) => !isAnswered(answers[p.id])),
                    ),
                  )
                }
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-muted"
              >
                Go to first unanswered
              </button>
            )}
            {markedCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  goTo(
                    Math.max(
                      0,
                      paper.findIndex((p) => marked[p.id]),
                    ),
                  )
                }
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-muted"
              >
                Go to first flagged
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmEnd(false)}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-muted"
            >
              Keep working
            </button>
            <button
              type="button"
              onClick={finish}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
            >
              <Flag className="size-3.5" aria-hidden /> {timed ? "Submit exam" : "Finish"}
            </button>
          </div>
        </div>
      )}

      {gradeError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300"
        >
          {gradeError}
        </p>
      )}

      <div ref={actionsRef} className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={i === 0}
          onClick={() => goTo(i - 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-border px-3.5 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden /> Back
        </button>
        <div className="flex flex-wrap justify-end gap-2">
          {canCheck && (
            <button
              type="button"
              disabled={gradingId === q.id}
              onClick={() => void check()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Target className="size-4" aria-hidden />{" "}
              {gradingId === q.id ? "Checking…" : selfGraded ? "Show model answer" : "Check answer"}
            </button>
          )}
          {timed && !last && (
            <button
              type="button"
              onClick={requestFinish}
              className="rounded-xl border border-border px-3.5 py-2 text-sm font-semibold hover:bg-muted"
            >
              Submit exam
            </button>
          )}
          {!last ? (
            <button
              type="button"
              onClick={() => goTo(i + 1)}
              className={cn(
                "inline-flex items-center gap-1 rounded-xl px-4 py-2 text-sm font-bold",
                canCheck
                  ? "border border-border hover:bg-muted"
                  : "bg-sky-600 text-white hover:bg-sky-700",
              )}
            >
              Next <ChevronRight className="size-4" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              onClick={requestFinish}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600"
            >
              <Flag className="size-4" aria-hidden /> {timed ? "Review & submit" : "Finish"}
            </button>
          )}
        </div>
      </div>
      <p className="hidden text-center text-[11px] text-muted-foreground sm:block">
        {choice ? "A–D choose · " : ""}
        Enter {immediate ? "checks, then moves on" : "moves on"} · ← → move · F flags
      </p>
    </div>
  );
}

/** The score as a ring that fills in. */
function ScoreRing({ pct }: { pct: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setShown(pct));
    return () => window.cancelAnimationFrame(id);
  }, [pct]);
  const r = 38;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-24 shrink-0" role="img" aria-label={`Score ${pct} percent`}>
      <svg viewBox="0 0 96 96" className="size-full -rotate-90" aria-hidden>
        <circle cx="48" cy="48" r={r} fill="none" strokeWidth="8" className="stroke-muted" />
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          className={cn(
            "transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none",
            toneOf(pct).stroke,
          )}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xl font-bold tabular-nums">
        {pct}%
      </span>
    </div>
  );
}

function MatchingInput({
  q,
  value,
  disabled,
  onChange,
}: {
  q: APlusQuestion;
  value: Record<string, string>;
  disabled: boolean;
  onChange: (v: Record<string, string>) => void;
}) {
  const rights = useMemo(() => shuffle((q.pairs ?? []).map((p) => p.right)), [q.id]);
  return (
    <div className="space-y-2">
      {(q.pairs ?? []).map((p) => (
        <div key={p.left} className="grid items-center gap-2 sm:grid-cols-[1fr_1.4fr]">
          <span className="text-sm font-medium">{p.left}</span>
          <select
            disabled={disabled}
            value={value[p.left] ?? ""}
            onChange={(e) => onChange({ ...value, [p.left]: e.target.value })}
            aria-label={`Match ${p.left}`}
            className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
          >
            <option value="">Select…</option>
            {rights.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}

function Reveal({
  q,
  a,
  serverGrade,
  review,
}: {
  q: APlusQuestion;
  a?: Answer;
  serverGrade?: ServerGrade;
  review?: boolean;
}) {
  // Decide by question type, not by whether `options` exists: models fill every field of the schema,
  // so a fill-in-the-blank can arrive with "options": [] and "correctIndex": 0.
  const mc =
    (q.type === "mcq" || q.type === "scenario" || q.type === "true-false") &&
    q.correctIndex !== undefined &&
    q.options?.[q.correctIndex] !== undefined;
  const displayAnswer = mc
    ? q.options![q.correctIndex!]
    : q.type === "matching"
      ? (q.pairs ?? []).map((p) => `${p.left} → ${p.right}`).join("; ")
      : (serverGrade?.answer ?? q.answer ?? "Check your answer after grading.");
  const displayExplanation = serverGrade?.explanation ?? q.explanation ?? "";
  return (
    <div className="mt-2 space-y-1.5 text-sm">
      {isAnswered(a) ? (
        <p className="text-xs text-muted-foreground">
          Your answer:{" "}
          <strong className="text-foreground">
            {mc && typeof a!.value === "number"
              ? q.options![a!.value]
              : typeof a!.value === "object"
                ? Object.entries(a!.value as Record<string, string>)
                    .map(([l, r]) => `${l} → ${r}`)
                    .join("; ")
                : String(a!.value)}
          </strong>
        </p>
      ) : (
        review && (
          <p className="text-xs font-semibold text-muted-foreground">You skipped this one.</p>
        )
      )}
      <p>
        <strong className="text-emerald-600">
          {q.verification === "review" ? "Marked answer:" : "Correct answer:"}
        </strong>{" "}
        {displayAnswer}
      </p>
      {displayExplanation && <p className="text-muted-foreground">{displayExplanation}</p>}
      {review && q.offline && <OfflineChip />}
      {q.verification === "unverified" && (
        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          Not verified — check this answer against your notes.
        </p>
      )}
      {q.sourceRef && <p className="text-[11px] text-muted-foreground">Source: {q.sourceRef}</p>}
    </div>
  );
}
