import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Eye,
  FileQuestion,
  Loader2,
  Play,
  RotateCcw,
  Send,
  Settings2,
  Shuffle,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AnswerDistributionBars } from "@/components/admin/exams/exit-quality-dialogs";
import { ExamQuestionEditor } from "@/components/admin/exam-question-editor";
import {
  ExamForm,
  examToForm,
  getNewCourseError,
  loadTemplateBank,
  type ExamFormData,
} from "@/components/admin/forms/exam-form";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useAdminExamBankReports } from "@/hooks/use-admin-exam-banks";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import type { AdminExam, AdminExamQuestion } from "@/lib/admin-types";
import { errorMessage, unwrap } from "@/lib/api/client";
import { adminCuratedBankFn } from "@/lib/api/money.functions";
import {
  buildCustomCourses,
  customChapterId,
  customCourseId,
  isCustomCourseId,
} from "@/lib/custom-courses";
import { examCourses, getCourseById, isBuiltInChapter, PASSING_SCORE } from "@/lib/exam-data";
import { useMockCoursesAdmin } from "@/lib/mock-courses-store";
import { calcExamPassXp } from "@/lib/rewards-control-store";
import {
  evaluateExamQuality,
  getExamPlacementError,
  isTemplateQuestion,
  shuffleQuestionOptions,
  summarizeBlockingReasons,
  validateExamSettings,
} from "@/lib/exam-quality";
import { cn } from "@/lib/utils";

type Tab = "details" | "questions" | "preview";
type PreviewMode = "key" | "test";

const emptyForm: ExamFormData = {
  title: "",
  subject: "Common",
  questions: "10",
  duration: "25",
  difficulty: "Intermediate",
  published: false,
  courseId: "",
  chapterId: "",
  chapterTitle: "",
  description: "",
  passScore: String(PASSING_SCORE),
  xpReward: "75",
  etbReward: "25",
  badge: "",
  questionBank: [],
};

const FORM_ID = "exam-manager-details-form";

function shuffleArray<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function ExamManagerSheet({
  exam,
  existingExams = [],
  open,
  onClose,
  onSave,
  mode,
  preset,
  initialTab = "details",
}: {
  exam: AdminExam | null;
  /** All exams in the workspace so inline custom courses & duplicate-name checks stay current. */
  existingExams?: readonly AdminExam[];
  open: boolean;
  onClose: () => void;
  onSave: (data: ExamFormData) => void;
  mode: "create" | "edit";
  /** Prefill for create mode (e.g. courseId when adding a chapter from a course group). */
  preset?: Partial<ExamFormData> | null;
  /** Which tab to land on when the sheet opens — e.g. "questions" or "preview". */
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>("details");
  const [form, setForm] = useState<ExamFormData>(emptyForm);
  const [showDistributionInDetails, setShowDistributionInDetails] = useState(false);

  // Interactive preview state (strictly local — never touches student data or DB)
  const [previewMode, setPreviewMode] = useState<PreviewMode>("key");
  const [showAnswersInPreview, setShowAnswersInPreview] = useState(true);
  const [previewShowAll, setPreviewShowAll] = useState(false);
  const [previewShuffled, setPreviewShuffled] = useState<AdminExamQuestion[] | null>(null);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, number>>({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  const [serverLoadState, setServerLoadState] = useState<"idle" | "loading" | "loaded" | "error">(
    "idle",
  );
  const [serverLoadError, setServerLoadError] = useState<string | null>(null);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const savedSnapshotRef = useRef<string>(JSON.stringify(emptyForm));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const requestGenRef = useRef(0);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const { data: serverBankReports } = useAdminExamBankReports(open);
  const { config: rewardsControl } = useRewardsControl();
  const { courses: mockCourses, ensureChapterOnCourse } = useMockCoursesAdmin();
  const livePassPercent = rewardsControl.examPassPercent;
  const liveMaxXp = calcExamPassXp(100, rewardsControl);

  const fetchServerBank = useCallback(
    async (courseId: string, chapterId: string, syncSnapshotIfClean: boolean) => {
      const gen = ++requestGenRef.current;
      setServerLoadState("loading");
      setServerLoadError(null);
      try {
        const qs = await unwrap(adminCuratedBankFn({ data: { courseId, chapterId } }));
        if (requestGenRef.current !== gen) return;
        if (qs.length === 0) {
          setServerLoadState("idle");
          return;
        }
        setForm((prev) => ({ ...prev, questionBank: qs }));
        if (syncSnapshotIfClean) {
          try {
            const parsedSnap = JSON.parse(savedSnapshotRef.current) as ExamFormData;
            savedSnapshotRef.current = JSON.stringify({ ...parsedSnap, questionBank: qs });
          } catch {
            // Leave existing snapshot intact if parsing somehow fails.
          }
        }
        setServerLoadState("loaded");
      } catch (e) {
        if (requestGenRef.current !== gen) return;
        setServerLoadError(errorMessage(e));
        setServerLoadState("error");
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) {
      requestGenRef.current += 1;
      setServerLoadState("idle");
      setServerLoadError(null);
      return;
    }
    setTab(initialTab);
    const loaded = exam ? examToForm(exam) : { ...emptyForm, ...preset };
    setForm(loaded);
    setPlacementError(null);
    savedSnapshotRef.current = JSON.stringify(loaded);
    setShowDistributionInDetails(false);
    setPreviewMode("key");
    setShowAnswersInPreview(true);
    setPreviewShowAll(false);
    setPreviewShuffled(null);
    setPreviewAnswers({});
    setPreviewSubmitted(false);
    setServerLoadError(null);
    requestAnimationFrame(() => bodyScrollRef.current?.scrollTo({ top: 0 }));

    const placeholderOnly =
      loaded.questionBank.length === 0 || loaded.questionBank.every((q) => isTemplateQuestion(q));
    const hasBuiltInChapter = Boolean(
      loaded.courseId && loaded.chapterId && isBuiltInChapter(loaded.courseId, loaded.chapterId),
    );
    if (placeholderOnly && hasBuiltInChapter) {
      void fetchServerBank(loaded.courseId, loaded.chapterId, true);
    } else {
      requestGenRef.current += 1;
      setServerLoadState("idle");
    }
    // initialTab is read once per open so re-renders never snap the user back to the first tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exam, preset, fetchServerBank]);

  const switchTab = (next: Tab) => {
    setTab(next);
    requestAnimationFrame(() => bodyScrollRef.current?.scrollTo({ top: 0 }));
  };

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(form) !== savedSnapshotRef.current,
    [form],
  );

  const customCourses = useMemo(
    () => buildCustomCourses(existingExams, { includeArchived: true }),
    [existingExams],
  );
  const course = form.creatingCourse
    ? undefined
    : form.courseId
      ? (mockCourses.find((c) => c.id === form.courseId) ??
        getCourseById(form.courseId, customCourses))
      : undefined;
  const isExit = course?.level === "exit";
  const displayTitle =
    form.chapterTitle ||
    form.title ||
    (form.creatingCourse && form.newCourseName?.trim()) ||
    (mode === "create" ? "New exam" : "Untitled exam");

  const bankReport = useMemo(
    () =>
      evaluateExamQuality({
        id: exam?.id ?? "draft",
        title: form.title,
        chapterTitle: form.chapterTitle,
        published: form.published,
        questions: parseInt(form.questions, 10) || 0,
        questionBank: form.questionBank,
      }),
    [exam?.id, form.title, form.chapterTitle, form.published, form.questions, form.questionBank],
  );

  const serverBankKey = form.courseId && form.chapterId ? `${form.courseId}:${form.chapterId}` : "";
  const serverBankEntry = serverBankKey ? serverBankReports?.[serverBankKey] : undefined;
  const isLocalPlaceholderOnly =
    form.questionBank.length === 0 || form.questionBank.every((q) => isTemplateQuestion(q));
  const loadingServerBank = serverLoadState === "loading";
  const serverBankFailed = serverLoadState === "error" && isLocalPlaceholderOnly;
  const effectiveBankSize =
    isLocalPlaceholderOnly && serverBankEntry?.count
      ? serverBankEntry.count
      : form.questionBank.length;
  const settingsValidation = useMemo(
    () =>
      validateExamSettings({
        questions: form.questions,
        duration: form.duration,
        passScore: form.passScore,
        bankSize: effectiveBankSize,
      }),
    [form.questions, form.duration, form.passScore, effectiveBankSize],
  );
  const effectiveReport =
    isLocalPlaceholderOnly && serverBankEntry?.report ? serverBankEntry.report : bankReport;
  const effectiveCanPublish =
    !loadingServerBank && !serverBankFailed && settingsValidation.ok && effectiveReport.canPublish;
  // Fields the exam cannot be saved without. They count as blocking issues with the quality checks.
  const fieldBlockers = useMemo(
    () => [
      ...(form.creatingCourse
        ? (() => {
            const err = getNewCourseError(
              form.newCourseName ?? "",
              [...examCourses, ...mockCourses],
              customCourses,
            );
            return err ? [err] : [];
          })()
        : form.courseId
          ? []
          : [isExit ? "Choose an exit program" : "Choose a course"]),
      ...(form.chapterId || (form.creatingChapter && form.chapterTitle.trim())
        ? []
        : [isExit ? "Choose a sitting" : "Choose a chapter"]),
      ...(form.title.trim() ? [] : ["Enter an exam title"]),
    ],
    [
      customCourses,
      form.chapterId,
      form.chapterTitle,
      form.courseId,
      form.creatingChapter,
      form.creatingCourse,
      form.newCourseName,
      form.title,
      isExit,
      mockCourses,
    ],
  );
  const blockingReasons = useMemo(
    () => [...fieldBlockers, ...summarizeBlockingReasons(effectiveReport)],
    [fieldBlockers, effectiveReport],
  );
  const publishBlockReason = loadingServerBank
    ? "Loading the real server question bank…"
    : serverBankFailed
      ? "Could not load the server question bank. Retry before saving or publishing."
      : !settingsValidation.ok
        ? (settingsValidation.summary[0] ?? "Fix invalid exam settings before publishing.")
        : !effectiveReport.canPublish
          ? (blockingReasons[0] ?? "Fix blocking quality issues before publishing.")
          : null;
  const displayQuestionCount =
    loadingServerBank || serverBankFailed
      ? (serverBankEntry?.count ?? form.questionBank.length)
      : form.questionBank.length;

  const hasAnswerKeyIssue =
    Boolean(effectiveReport.cycle) ||
    effectiveReport.blocking.some(
      (i) => i.code === "answer_skew_block" || i.code === "answer_cycle_block",
    ) ||
    effectiveReport.warnings.some((w) => w.code === "answer_skew_warn");

  const handleLoadServerBank = async () => {
    if (!form.courseId || !form.chapterId) return;
    await fetchServerBank(form.courseId, form.chapterId, false);
  };

  const handleQuickShuffle = () => {
    if (loadingServerBank || serverBankFailed || isLocalPlaceholderOnly) {
      toast.info("Load the real question bank first before shuffling.");
      return;
    }
    const res = shuffleQuestionOptions(form.questionBank);
    setForm((prev) => ({ ...prev, questionBank: res.questions }));
    setPreviewShuffled(null);
    setShowDistributionInDetails(true);
    toast.success(
      `Shuffled ${res.shuffledCount} question${res.shuffledCount !== 1 ? "s" : ""}`,
      res.skipped.length > 0
        ? {
            description: `Skipped ${res.skipped.length} question${res.skipped.length !== 1 ? "s" : ""} referencing option letters/positions. Click Save changes to apply.`,
          }
        : { description: "Click Save changes to persist the new answer positions." },
    );
  };

  const handleResetUnsaved = () => {
    try {
      const snap = JSON.parse(savedSnapshotRef.current) as ExamFormData;
      setForm(snap);
      setPlacementError(null);
      setPreviewShuffled(null);
      toast.info("Reverted unsaved edits");
    } catch {
      // ignore parse failure
    }
  };

  const commitSave = useCallback(
    (data: ExamFormData) => {
      if (loadingServerBank || serverBankFailed) {
        toast.error("Question bank not ready", {
          description: publishBlockReason ?? "Wait for the real server bank to finish loading.",
        });
        return;
      }
      if (data.creatingCourse) {
        const courseErr = getNewCourseError(
          data.newCourseName ?? "",
          [...examCourses, ...mockCourses],
          customCourses,
        );
        if (courseErr) {
          setPlacementError(courseErr);
          switchTab("details");
          toast.error("Course name required", { description: courseErr });
          return;
        }
      }
      if (data.creatingChapter && !data.chapterTitle.trim()) {
        setPlacementError("Enter a chapter title before saving.");
        switchTab("details");
        toast.error("Chapter required", { description: "Enter a chapter title before saving." });
        return;
      }
      const resolvedCourseId = data.creatingCourse
        ? customCourseId(data.newCourseName ?? "")
        : data.courseId;
      const resolvedChapterId =
        data.creatingCourse || data.creatingChapter
          ? customChapterId(data.chapterTitle)
          : data.chapterId;
      const placementMsg = getExamPlacementError(resolvedCourseId, resolvedChapterId);
      if (placementMsg) {
        setPlacementError(placementMsg);
        switchTab("details");
        toast.error("Course and chapter required", { description: placementMsg });
        return;
      }
      if (!data.title.trim()) {
        switchTab("details");
        toast.error("Please add an exam title before saving");
        return;
      }
      if (!settingsValidation.ok) {
        switchTab("details");
        toast.error("Fix invalid exam settings", {
          description: settingsValidation.summary.join(" · "),
        });
        return;
      }
      const wantsPublish = data.published && !exam?.published;
      if (wantsPublish && !effectiveCanPublish) {
        toast.error("Cannot publish yet", {
          description: publishBlockReason ?? "Fix blocking quality issues first.",
        });
        return;
      }
      // Never overwrite or mask a real server bank with untouched legacy placeholder templates.
      const placeholderOnly =
        data.questionBank.length === 0 || data.questionBank.every((q) => isTemplateQuestion(q));
      const safeData =
        placeholderOnly && serverBankEntry && serverBankEntry.count > 0
          ? { ...data, questionBank: [] }
          : data;
      const targetCourse =
        mockCourses.find((c) => c.id === resolvedCourseId) ??
        getCourseById(resolvedCourseId, customCourses);
      if (
        !data.creatingCourse &&
        !isCustomCourseId(resolvedCourseId) &&
        targetCourse &&
        targetCourse.level !== "exit" &&
        resolvedChapterId
      ) {
        ensureChapterOnCourse(resolvedCourseId, {
          id: resolvedChapterId,
          title: safeData.chapterTitle?.trim() || safeData.title.trim(),
        });
      }
      setPlacementError(null);
      savedSnapshotRef.current = JSON.stringify(data);
      onSave({
        ...safeData,
        courseId: resolvedCourseId,
        chapterId: resolvedChapterId,
        passScore: String(livePassPercent),
        xpReward: String(liveMaxXp),
      });
    },
    [
      customCourses,
      effectiveCanPublish,
      ensureChapterOnCourse,
      exam?.published,
      liveMaxXp,
      livePassPercent,
      loadingServerBank,
      mockCourses,
      onSave,
      publishBlockReason,
      serverBankEntry,
      serverBankFailed,
      settingsValidation,
    ],
  );

  // Ctrl/Cmd + S saves changes quickly while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        commitSave(form);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, form, commitSave]);

  const requestClose = () => {
    if (hasUnsavedChanges) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const loadTemplates =
    form.courseId && form.chapterId && isBuiltInChapter(form.courseId, form.chapterId)
      ? () => {
          const loaded = loadTemplateBank(form.courseId, form.chapterId);
          setForm((prev) => ({ ...prev, questionBank: loaded }));
          toast.success(`Loaded ${loaded.length} starter questions`);
          switchTab("questions");
        }
      : undefined;

  const tabs: { id: Tab; label: string; icon: typeof Settings2 }[] = [
    { id: "details", label: "Details", icon: Settings2 },
    { id: "questions", label: "Questions", icon: FileQuestion },
    { id: "preview", label: "Preview", icon: Eye },
  ];

  const previewCount = Math.max(1, parseInt(form.questions, 10) || 10);
  const previewSource = previewShuffled ?? form.questionBank;
  const previewList = previewShowAll ? previewSource : previewSource.slice(0, previewCount);
  const previewAnsweredCount = previewList.filter((q) => previewAnswers[q.id] !== undefined).length;
  const previewCorrectCount = previewList.filter(
    (q) => previewAnswers[q.id] === q.correctIndex,
  ).length;
  const previewScorePct =
    previewList.length > 0 ? Math.round((previewCorrectCount / previewList.length) * 100) : 0;

  const startShuffledPreview = () => {
    const safeOpts = shuffleQuestionOptions(form.questionBank).questions;
    setPreviewShuffled(shuffleArray(safeOpts));
    setPreviewAnswers({});
    setPreviewSubmitted(false);
    toast.success("Generated a shuffled student draw preview");
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && requestClose()}>
      <SheetContent
        hideCloseButton
        className="flex h-full w-full flex-col gap-0 overflow-hidden border-l border-border bg-background p-0 sm:max-w-2xl lg:max-w-4xl"
      >
        {/* ── Sticky Header with integrated 40×40 close button & single guarded status switch ── */}
        <SheetHeader className="shrink-0 space-y-3 border-b border-border bg-card px-4 pt-4 pb-0 text-left sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {course && (
                  <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
                    {course.courseCode ?? course.short}
                  </span>
                )}
                {exam?.id && (
                  <span className="font-mono text-xs text-muted-foreground">{exam.id}</span>
                )}
                <Badge
                  variant="secondary"
                  className={cn(
                    "px-2 py-0.5 text-xs font-semibold",
                    form.published
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                  )}
                >
                  {form.published ? "Live" : "Draft"}
                </Badge>
                {loadingServerBank ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" />
                    Loading bank
                  </span>
                ) : effectiveCanPublish ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="size-3" />
                    Ready
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="size-3" />
                    Needs fix
                  </span>
                )}
              </div>
              <SheetTitle className="font-serif text-lg font-bold leading-snug text-foreground sm:text-xl">
                {displayTitle}
              </SheetTitle>
              <SheetDescription className="text-xs leading-snug text-muted-foreground">
                {course
                  ? `${course.name.replace(/\s*\(Exit Exam\)\s*$/i, "")} · ${isExit ? "National Exit Exam" : "Mock Exam"}`
                  : mode === "create"
                    ? "Create a new mock or exit exam sitting."
                    : form.subject}
              </SheetDescription>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <label
                htmlFor="sheet-published-quick-toggle"
                title={
                  !form.published && !effectiveCanPublish
                    ? (publishBlockReason ?? undefined)
                    : form.published
                      ? "Switch to draft"
                      : "Mark ready to publish"
                }
                className={cn(
                  "flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 text-xs font-semibold text-foreground transition",
                  !form.published && !effectiveCanPublish
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer hover:bg-muted/70",
                )}
              >
                <span className="hidden sm:inline">{form.published ? "Live" : "Draft"}</span>
                <Switch
                  id="sheet-published-quick-toggle"
                  checked={form.published}
                  disabled={!form.published && !effectiveCanPublish}
                  onCheckedChange={(published) => {
                    if (published && !effectiveCanPublish) {
                      toast.error("Cannot publish yet", {
                        description: publishBlockReason ?? "Fix blocking quality issues first.",
                      });
                      return;
                    }
                    setForm((prev) => ({ ...prev, published }));
                  }}
                />
              </label>

              <button
                type="button"
                onClick={requestClose}
                aria-label="Close exam editor"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* ── Clean Full-Width Tab Bar ── */}
          <div
            className="flex gap-1 overflow-x-auto pb-0 pt-1"
            role="tablist"
            aria-label="Exam editor tabs"
          >
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(t.id)}
                  className={cn(
                    "relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-lg border-b-2 px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer",
                    active
                      ? "border-sky-600 bg-sky-500/[0.06] text-foreground dark:border-sky-400"
                      : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <t.icon
                    className={cn(
                      "size-3.5",
                      active ? "text-sky-600 dark:text-sky-400" : "text-muted-foreground",
                    )}
                  />
                  <span>{t.label}</span>
                  {t.id === "questions" && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 font-mono text-xs leading-none tabular-nums",
                        active
                          ? "bg-sky-600/15 text-sky-800 dark:bg-sky-400/20 dark:text-sky-200"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {loadingServerBank ? "…" : displayQuestionCount}
                    </span>
                  )}
                  {t.id === "questions" && !effectiveCanPublish && (
                    <AlertTriangle
                      className="size-3.5 text-rose-500"
                      aria-label="Blocking issues present"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </SheetHeader>

        {/* ── Scrollable Body (scrolls cleanly to top on tab switch) ── */}
        <div
          ref={bodyScrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/20 px-4 py-4 sm:px-6 sm:py-5"
        >
          {tab === "details" && (
            <div className="space-y-4">
              {/* Quick Stats & Readiness Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => switchTab("questions")}
                  className="flex flex-col items-start rounded-xl border border-border bg-card p-3 text-left transition hover:border-sky-500/40 cursor-pointer"
                >
                  <span className="text-xs text-muted-foreground">Question bank</span>
                  <span className="mt-1 font-mono text-base font-bold tabular-nums text-foreground">
                    {loadingServerBank ? "…" : `${displayQuestionCount} Qs`}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {serverBankEntry?.count ? "Server bank" : "Custom bank"}
                  </span>
                </button>

                <div className="flex flex-col items-start rounded-xl border border-border bg-card p-3">
                  <span className="text-xs text-muted-foreground">Student attempt</span>
                  <span className="mt-1 font-mono text-base font-bold tabular-nums text-foreground">
                    {form.questions || "—"} Qs
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {form.duration || "—"} min timer
                  </span>
                </div>

                <div className="flex flex-col items-start rounded-xl border border-border bg-card p-3">
                  <span className="text-xs text-muted-foreground">Pass threshold</span>
                  <span className="mt-1 font-mono text-base font-bold tabular-nums text-foreground">
                    {livePassPercent}%
                  </span>
                  <span className="text-xs text-muted-foreground">Up to {liveMaxXp} XP</span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowDistributionInDetails((v) => !v)}
                  className={cn(
                    "flex flex-col items-start rounded-xl border p-3 text-left transition cursor-pointer",
                    effectiveReport.cycle ||
                      effectiveReport.blocking.some((i) => i.code === "answer_skew_block")
                      ? "border-rose-500/40 bg-rose-500/[0.06] hover:border-rose-500/60"
                      : hasAnswerKeyIssue
                        ? "border-amber-500/40 bg-amber-500/[0.06] hover:border-amber-500/60"
                        : "border-border bg-card hover:border-sky-500/40",
                  )}
                >
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <BarChart3 className="size-3.5" />
                    Answer key
                  </span>
                  <span
                    className={cn(
                      "mt-1 text-sm font-bold",
                      effectiveReport.cycle ||
                        effectiveReport.blocking.some((i) => i.code === "answer_skew_block")
                        ? "text-rose-700 dark:text-rose-300"
                        : hasAnswerKeyIssue
                          ? "text-amber-800 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-300",
                    )}
                  >
                    {effectiveReport.distribution.total === 0
                      ? "No data"
                      : effectiveReport.cycle
                        ? "Pattern"
                        : hasAnswerKeyIssue
                          ? "Skewed"
                          : "Balanced"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {effectiveReport.distribution.total > 0
                      ? `Top ${effectiveReport.distribution.topLetter}: ${Math.round(effectiveReport.distribution.topRatio * 100)}%`
                      : "View split"}
                  </span>
                </button>
              </div>

              {/* Collapsible Answer Distribution Visualizer */}
              {showDistributionInDetails && (
                <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        Answer key distribution
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {effectiveReport.cycle
                          ? `Detected repeating cycle: ${effectiveReport.cycle.pattern}`
                          : "Even splits keep students from guessing by option letter."}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!loadingServerBank && !serverBankFailed && !isLocalPlaceholderOnly && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleQuickShuffle}
                          className="h-8 gap-1.5 text-xs"
                        >
                          <Shuffle className="size-3.5" />
                          Shuffle safely
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowDistributionInDetails(false)}
                        className="h-8 px-2 text-xs"
                      >
                        Hide
                      </Button>
                    </div>
                  </div>
                  <AnswerDistributionBars distribution={effectiveReport.distribution} />
                </div>
              )}

              {/* Actionable Readiness Alert when blocking issues exist */}
              {!loadingServerBank && blockingReasons.length > 0 && (
                <div
                  role="status"
                  className="flex flex-col gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                      <AlertTriangle className="size-4 shrink-0" />
                      Fix {blockingReasons.length} blocking issue
                      {blockingReasons.length !== 1 ? "s" : ""} before publishing
                    </p>
                    <ul className="list-inside list-disc space-y-0.5 text-xs text-rose-900/90 dark:text-rose-200/90">
                      {blockingReasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {hasAnswerKeyIssue &&
                      !isLocalPlaceholderOnly &&
                      form.questionBank.length > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleQuickShuffle}
                          className="h-8 gap-1.5 border-rose-500/40 bg-background text-xs text-rose-700 dark:text-rose-300"
                        >
                          <Shuffle className="size-3.5" />
                          Shuffle answers
                        </Button>
                      )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => switchTab("questions")}
                      className="h-8 text-xs bg-background"
                    >
                      Open Questions
                    </Button>
                  </div>
                </div>
              )}

              {placementError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/8 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {placementError}
                </div>
              )}

              <ExamForm
                key={exam?.id ?? "new"}
                formId={FORM_ID}
                hideActions
                hideVisibilityToggle
                initial={form}
                existingExams={existingExams}
                effectiveBankSize={effectiveBankSize}
                onChange={(next) => {
                  if (
                    (next.courseId && next.chapterId) ||
                    (next.creatingCourse && next.newCourseName?.trim() && next.chapterTitle.trim())
                  ) {
                    setPlacementError(null);
                  }
                  setForm({ ...next, questionBank: form.questionBank });
                }}
                onSubmit={(data) => commitSave({ ...data, questionBank: form.questionBank })}
              />
            </div>
          )}

          {tab === "questions" && (
            <div className="space-y-3">
              {loadingServerBank ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card py-16 text-center">
                  <Loader2 className="size-6 animate-spin text-sky-600 dark:text-sky-400" />
                  <p className="text-sm font-semibold text-foreground">
                    Loading real server question bank…
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Fetching the curated questions students actually receive.
                  </p>
                </div>
              ) : serverBankFailed ? (
                <div
                  role="alert"
                  className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/8 px-5 py-14 text-center"
                >
                  <AlertTriangle className="size-6 text-rose-600 dark:text-rose-400" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      Could not load the real server question bank
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {serverLoadError ?? "Please retry before editing or saving this exam."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleLoadServerBank()}
                    className="gap-1.5"
                  >
                    <RotateCcw className="size-3.5" />
                    Retry loading bank
                  </Button>
                </div>
              ) : (
                <>
                  {serverLoadState === "loaded" && form.questionBank.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/[0.06] px-3.5 py-2.5 text-xs text-foreground">
                      <span className="inline-flex items-center gap-2">
                        <Database className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
                        <span>
                          Loaded <strong>{form.questionBank.length}</strong> curated questions from
                          the server bank.
                        </span>
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs"
                        onClick={() => void handleLoadServerBank()}
                      >
                        <RotateCcw className="size-3.5" />
                        Reload
                      </Button>
                    </div>
                  )}

                  {isLocalPlaceholderOnly && serverBankEntry && serverBankEntry.count > 0 ? (
                    <div className="flex flex-col gap-2.5 rounded-2xl border border-sky-500/35 bg-sky-500/[0.06] px-4 py-3.5 text-xs text-foreground sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-2.5">
                        <Database className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
                        <div className="space-y-0.5">
                          <p className="font-semibold">
                            Real server bank active: {serverBankEntry.count} curated questions
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Load the curated server bank before editing so placeholders are never
                            shown as exam content.
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleLoadServerBank()}
                        className="h-9 shrink-0 gap-1.5 bg-sky-600 text-xs text-white hover:bg-sky-700"
                      >
                        <Database className="size-3.5" />
                        Load {serverBankEntry.count} real Qs
                      </Button>
                    </div>
                  ) : (
                    <ExamQuestionEditor
                      questions={form.questionBank}
                      maxQuestions={parseInt(form.questions, 10) || undefined}
                      examSlug={form.title || exam?.id || "exam"}
                      onLoadTemplates={loadTemplates}
                      onChange={(questionBank) => {
                        setPreviewShuffled(null);
                        setForm((prev) => ({ ...prev, questionBank }));
                      }}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {tab === "preview" && (
            <div className="space-y-4">
              {/* Preview Header & Interactive Controls */}
              <div className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="font-serif text-base font-bold text-foreground sm:text-lg">
                      {form.title || "Untitled exam"}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {form.description || "No student description set."}
                    </p>
                  </div>

                  {/* Key vs Interactive Test-Drive toggle */}
                  <div
                    role="group"
                    aria-label="Preview mode"
                    className="inline-flex shrink-0 self-start rounded-xl border border-border bg-muted/50 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewMode("key");
                        setPreviewSubmitted(false);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                        previewMode === "key"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Eye className="size-3.5" />
                      Answer key
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewMode("test");
                        setPreviewAnswers({});
                        setPreviewSubmitted(false);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                        previewMode === "test"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Play className="size-3.5" />
                      Test drive
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs">
                  <Badge variant="secondary">{form.subject}</Badge>
                  <Badge variant="secondary">{form.difficulty}</Badge>
                  <Badge variant="secondary">{form.duration} min</Badge>
                  <Badge variant="secondary">{form.questions} Q / attempt</Badge>
                  <Badge variant="secondary">Pass {livePassPercent}%</Badge>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {previewMode === "key" && (
                      <label
                        htmlFor="preview-show-answers"
                        className="flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer"
                      >
                        <Switch
                          id="preview-show-answers"
                          checked={showAnswersInPreview}
                          onCheckedChange={setShowAnswersInPreview}
                        />
                        <span>Show answers</span>
                      </label>
                    )}

                    {form.questionBank.length > previewCount && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setPreviewShowAll((v) => !v)}
                        className={cn(
                          "h-8 rounded-lg px-2.5 text-xs font-medium text-sky-700 hover:bg-sky-500/10 hover:text-sky-800 dark:text-sky-300",
                          previewMode === "key" && "border border-border/80 bg-muted/30",
                        )}
                      >
                        {previewShowAll
                          ? `Show first ${previewCount}`
                          : `Show all ${form.questionBank.length}`}
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {form.questionBank.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5 text-xs"
                        onClick={startShuffledPreview}
                      >
                        <Shuffle className="size-3.5" />
                        Shuffle draw
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      onClick={() => switchTab("questions")}
                    >
                      Edit questions
                    </Button>
                  </div>
                </div>
              </div>

              {/* Test-drive Score Banner */}
              {previewMode === "test" && previewList.length > 0 && (
                <div
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs",
                    previewSubmitted
                      ? previewScorePct >= livePassPercent
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                        : "border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-200"
                      : "border-border bg-card text-muted-foreground",
                  )}
                >
                  {previewSubmitted ? (
                    <span className="font-semibold">
                      Simulated score: {previewScorePct}% ({previewCorrectCount}/
                      {previewList.length} correct) —{" "}
                      {previewScorePct >= livePassPercent ? "Pass" : "Below pass mark"} (local
                      preview only)
                    </span>
                  ) : (
                    <span>
                      Answered <strong>{previewAnsweredCount}</strong> of{" "}
                      <strong>{previewList.length}</strong> — local simulation only, nothing is
                      recorded.
                    </span>
                  )}
                  <div className="flex items-center gap-2">
                    {previewSubmitted ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5 bg-background text-xs"
                        onClick={() => {
                          setPreviewAnswers({});
                          setPreviewSubmitted(false);
                        }}
                      >
                        <RotateCcw className="size-3.5" />
                        Retake preview
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setPreviewSubmitted(true)}
                      >
                        Check answers
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {loadingServerBank ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card py-14 text-center">
                  <Loader2 className="size-5 animate-spin text-sky-600 dark:text-sky-400" />
                  <p className="text-xs font-semibold text-foreground">
                    Loading real server questions for preview…
                  </p>
                </div>
              ) : serverBankFailed ? (
                <div
                  role="alert"
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/8 px-4 py-12 text-center"
                >
                  <p className="text-sm font-semibold text-foreground">
                    Could not load questions to preview
                  </p>
                  <p className="text-xs text-muted-foreground">{serverLoadError}</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleLoadServerBank()}
                  >
                    <RotateCcw className="mr-1.5 size-3.5" />
                    Retry
                  </Button>
                </div>
              ) : form.questionBank.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card py-12 text-center">
                  <p className="text-sm font-semibold text-foreground">Nothing to preview yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add questions in the Questions tab to preview how students will see this exam.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3 text-xs"
                    onClick={() => switchTab("questions")}
                  >
                    Go to Questions
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Showing {previewList.length} of {form.questionBank.length} questions
                    {previewShuffled ? " (shuffled draw preview)" : " in bank order"}.
                  </p>
                  {previewList.map((q, i) => {
                    const selectedIdx = previewAnswers[q.id];
                    const showOutcome =
                      (previewMode === "key" && showAnswersInPreview) ||
                      (previewMode === "test" && previewSubmitted);

                    return (
                      <div key={q.id} className="rounded-2xl border border-border bg-card p-4">
                        <p className="text-sm font-medium leading-relaxed text-foreground">
                          <span className="mr-1.5 font-mono text-xs text-muted-foreground tabular-nums">
                            {i + 1}.
                          </span>
                          {q.question || "(empty question)"}
                        </p>
                        <ul className="mt-3 space-y-1.5">
                          {q.options.map((opt, oi) => {
                            const isCorrect = oi === q.correctIndex;
                            const isSelected = selectedIdx === oi;
                            const highlightRight = showOutcome && isCorrect;
                            const highlightWrong =
                              previewMode === "test" &&
                              previewSubmitted &&
                              isSelected &&
                              !isCorrect;

                            const itemClasses = cn(
                              "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition",
                              highlightRight
                                ? "border-emerald-500/45 bg-emerald-500/12 font-semibold text-emerald-900 dark:text-emerald-200"
                                : highlightWrong
                                  ? "border-rose-500/45 bg-rose-500/10 font-medium text-rose-900 dark:text-rose-200"
                                  : previewMode === "test" && isSelected
                                    ? "border-sky-500 bg-sky-500/10 font-medium text-foreground"
                                    : "border-border/70 bg-background text-muted-foreground",
                              previewMode === "test" &&
                                !previewSubmitted &&
                                "hover:border-sky-500/50 hover:text-foreground cursor-pointer",
                            );

                            const content = (
                              <>
                                <span className="font-mono text-xs font-bold">
                                  {String.fromCharCode(65 + oi)}.
                                </span>
                                <span className="min-w-0 flex-1">{opt || "—"}</span>
                                {highlightRight && (
                                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                )}
                                {highlightWrong && (
                                  <XCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                                )}
                              </>
                            );

                            return (
                              <li key={oi}>
                                {previewMode === "test" ? (
                                  <button
                                    type="button"
                                    disabled={previewSubmitted}
                                    onClick={() =>
                                      setPreviewAnswers((prev) => ({ ...prev, [q.id]: oi }))
                                    }
                                    className={itemClasses}
                                  >
                                    {content}
                                  </button>
                                ) : (
                                  <div className={itemClasses}>{content}</div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        {showOutcome && q.explanation && (
                          <p className="mt-3 rounded-xl bg-muted/45 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
                            <strong className="text-foreground">Explanation:</strong>{" "}
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Responsive Unified Sticky Footer ── */}
        <div className="shrink-0 space-y-2.5 border-t border-border bg-card px-4 py-3 sm:px-6">
          {!form.published && publishBlockReason && (
            <p
              role="status"
              className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Publish disabled: {publishBlockReason}</span>
            </p>
          )}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-2 text-xs sm:justify-start">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    hasUnsavedChanges
                      ? "bg-amber-500"
                      : mode === "create"
                        ? "bg-muted-foreground/60"
                        : "bg-emerald-500",
                  )}
                  aria-hidden="true"
                />
                <span className="text-muted-foreground">
                  {loadingServerBank
                    ? "Loading bank…"
                    : hasUnsavedChanges
                      ? "Unsaved changes"
                      : mode === "create"
                        ? "Not saved yet"
                        : "No edits to this exam"}
                </span>
              </div>
              {hasUnsavedChanges && (
                <button
                  type="button"
                  onClick={handleResetUnsaved}
                  className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-300 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={requestClose}
                className="flex-1 sm:flex-none h-9"
              >
                Cancel
              </Button>
              {!form.published && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    loadingServerBank ||
                    serverBankFailed ||
                    !settingsValidation.ok ||
                    fieldBlockers.length > 0
                  }
                  className="flex-1 gap-1.5 sm:flex-none h-9"
                  onClick={() => commitSave(form)}
                >
                  {mode === "create" ? "Save draft" : "Save changes"}
                </Button>
              )}
              {!form.published ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={!effectiveCanPublish}
                  title={publishBlockReason ?? undefined}
                  className="w-full gap-1.5 bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 sm:w-auto h-9"
                  onClick={() => commitSave({ ...form, published: true })}
                >
                  <Send className="size-3.5" />
                  Save &amp; publish
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={loadingServerBank || serverBankFailed || !settingsValidation.ok}
                  className="flex-1 bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 sm:flex-none h-9"
                  onClick={() => commitSave(form)}
                >
                  {mode === "create" ? "Create exam" : "Save changes"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </SheetContent>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved edits to this exam. Closing now will discard them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                setConfirmDiscard(false);
                onClose();
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}
