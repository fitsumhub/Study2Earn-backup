import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  FileQuestion,
  Loader2,
  RotateCcw,
  Send,
  Settings2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  ExamForm,
  examToForm,
  loadTemplateBank,
  type ExamFormData,
} from "@/components/admin/forms/exam-form";
import { ExamQuestionEditor } from "@/components/admin/exam-question-editor";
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
import { errorMessage, unwrap } from "@/lib/api/client";
import { adminCuratedBankFn } from "@/lib/api/money.functions";
import { examPassXp } from "@/lib/business-rules";
import { getChapter, getCourseById } from "@/lib/exam-data";
import {
  evaluateExamQuality,
  getExamPlacementError,
  isTemplateQuestion,
  summarizeBlockingReasons,
  validateExamSettings,
} from "@/lib/exam-quality";
import type { AdminExam } from "@/lib/admin-types";
import { cn } from "@/lib/utils";

type Tab = "details" | "questions" | "preview";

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
  passScore: "60",
  xpReward: String(examPassXp(100)),
  etbReward: "25",
  badge: "",
  questionBank: [],
};

const FORM_ID = "exam-manager-details-form";

export function ExamManagerSheet({
  exam,
  open,
  onClose,
  onSave,
  mode,
  preset,
  initialTab = "details",
}: {
  exam: AdminExam | null;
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
  const [showAnswersInPreview, setShowAnswersInPreview] = useState(true);
  const [serverLoadState, setServerLoadState] = useState<"idle" | "loading" | "loaded" | "error">(
    "idle",
  );
  const [serverLoadError, setServerLoadError] = useState<string | null>(null);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const savedSnapshotRef = useRef<string>(JSON.stringify(emptyForm));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const requestGenRef = useRef(0);
  const { data: serverBankReports } = useAdminExamBankReports(open);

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
    setShowAnswersInPreview(true);
    setServerLoadError(null);

    const placeholderOnly =
      loaded.questionBank.length === 0 || loaded.questionBank.every((q) => isTemplateQuestion(q));
    const hasBuiltInChapter = Boolean(
      loaded.courseId && loaded.chapterId && getChapter(loaded.courseId, loaded.chapterId),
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

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(form) !== savedSnapshotRef.current,
    [form],
  );

  const course = form.courseId ? getCourseById(form.courseId) : undefined;
  const displayTitle =
    form.chapterTitle || form.title || (mode === "create" ? "New exam" : "Untitled exam");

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
  const publishBlockReason = loadingServerBank
    ? "Loading the real server question bank…"
    : serverBankFailed
      ? "Could not load the server question bank. Retry before saving or publishing."
      : !settingsValidation.ok
        ? (settingsValidation.summary[0] ?? "Fix invalid exam settings before publishing.")
        : !effectiveReport.canPublish
          ? (summarizeBlockingReasons(effectiveReport)[0] ??
            "Fix blocking quality issues before publishing.")
          : null;
  const displayQuestionCount =
    loadingServerBank || serverBankFailed
      ? (serverBankEntry?.count ?? form.questionBank.length)
      : form.questionBank.length;

  const handleLoadServerBank = async () => {
    if (!form.courseId || !form.chapterId) return;
    await fetchServerBank(form.courseId, form.chapterId, false);
  };

  const commitSave = (data: ExamFormData) => {
    if (loadingServerBank || serverBankFailed) {
      toast.error("Question bank not ready", {
        description: publishBlockReason ?? "Wait for the real server bank to finish loading.",
      });
      return;
    }
    const placementMsg = getExamPlacementError(data.courseId, data.chapterId);
    if (placementMsg) {
      setPlacementError(placementMsg);
      setTab("details");
      toast.error("Course and chapter required", { description: placementMsg });
      return;
    }
    if (!data.title.trim()) {
      setTab("details");
      toast.error("Please add an exam title before saving");
      return;
    }
    if (!settingsValidation.ok) {
      setTab("details");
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
    setPlacementError(null);
    savedSnapshotRef.current = JSON.stringify(data);
    onSave(safeData);
  };

  const requestClose = () => {
    if (hasUnsavedChanges) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const loadTemplates =
    form.courseId && form.chapterId
      ? () => {
          const loaded = loadTemplateBank(form.courseId, form.chapterId);
          setForm((prev) => ({ ...prev, questionBank: loaded }));
          toast.success(`Loaded ${loaded.length} starter questions`);
          setTab("questions");
        }
      : undefined;

  const tabs: { id: Tab; label: string; icon: typeof Settings2 }[] = [
    { id: "details", label: "Details", icon: Settings2 },
    { id: "questions", label: "Questions", icon: FileQuestion },
    { id: "preview", label: "Preview", icon: Eye },
  ];

  const previewCount = Math.max(1, parseInt(form.questions, 10) || 10);

  return (
    <Sheet open={open} onOpenChange={(v) => !v && requestClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl lg:max-w-3xl">
        {/* ── Contextual Header ── */}
        <SheetHeader className="shrink-0 space-y-2 border-b border-border px-5 py-4 pr-14 text-left">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {course && (
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                    {course.courseCode ?? course.short}
                  </span>
                )}
                {exam?.id && (
                  <span className="font-mono text-[10px] text-muted-foreground">{exam.id}</span>
                )}
                <Badge
                  variant="secondary"
                  className={cn(
                    "h-5 px-2 text-[10px] font-semibold",
                    form.published
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                  )}
                >
                  {form.published ? "Published" : "Draft"}
                </Badge>
              </div>
              <SheetTitle className="truncate font-serif text-lg font-bold text-foreground">
                {displayTitle}
              </SheetTitle>
              <SheetDescription className="truncate text-xs">
                {course
                  ? course.name
                  : mode === "create"
                    ? "Create a new mock or exit exam sitting."
                    : form.subject}
              </SheetDescription>
            </div>

            <label
              htmlFor="sheet-published-quick-toggle"
              title={
                !form.published && !effectiveCanPublish
                  ? (publishBlockReason ?? undefined)
                  : undefined
              }
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-xs font-medium text-foreground",
                !form.published && !effectiveCanPublish
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer",
              )}
            >
              <span>{form.published ? "Live" : "Draft"}</span>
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
          </div>

          {/* ── Tabs ── */}
          <div
            className="flex gap-1 overflow-x-auto pt-1"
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
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                    active
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <t.icon className="size-3.5" />
                  <span>{t.label}</span>
                  {t.id === "questions" && (
                    <span
                      className={cn(
                        "rounded px-1.5 font-mono text-[10px] tabular-nums",
                        active
                          ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {loadingServerBank ? "…" : displayQuestionCount}
                    </span>
                  )}
                  {t.id === "questions" && !effectiveCanPublish && (
                    <AlertTriangle
                      className={cn(
                        "size-3",
                        active ? "text-amber-300 dark:text-rose-600" : "text-rose-500",
                      )}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </SheetHeader>

        {/* ── Scrollable Tab Content ── */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {tab === "details" && (
            <div className="space-y-3">
              {placementError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/35 bg-rose-500/8 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {placementError}
                </div>
              )}
              <ExamForm
                key={exam?.id ?? "new"}
                formId={FORM_ID}
                hideActions
                initial={form}
                effectiveBankSize={effectiveBankSize}
                onChange={(next) => {
                  if (next.courseId && next.chapterId) setPlacementError(null);
                  setForm({ ...next, questionBank: form.questionBank });
                }}
                onSubmit={(data) => commitSave({ ...data, questionBank: form.questionBank })}
              />
            </div>
          )}

          {tab === "questions" && (
            <div className="space-y-3">
              {loadingServerBank ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-muted/25 py-14 text-center">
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
                  className="flex flex-col items-center justify-center gap-3 rounded-xl border border-rose-500/35 bg-rose-500/8 px-5 py-12 text-center"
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
                        className="h-7 gap-1 text-[11px]"
                        onClick={() => void handleLoadServerBank()}
                      >
                        <RotateCcw className="size-3" />
                        Reload
                      </Button>
                    </div>
                  )}

                  {isLocalPlaceholderOnly && serverBankEntry && serverBankEntry.count > 0 ? (
                    <div className="flex flex-col gap-2.5 rounded-xl border border-sky-500/35 bg-sky-500/[0.06] px-3.5 py-3 text-xs text-foreground sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-2">
                        <Database className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
                        <div className="space-y-0.5">
                          <p className="font-semibold">
                            Real server bank active: {serverBankEntry.count} curated questions
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Load the curated server bank before editing so placeholders are never
                            shown as exam content.
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleLoadServerBank()}
                        className="h-8 shrink-0 gap-1.5 bg-sky-600 text-xs text-white hover:bg-sky-700"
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
                      onChange={(questionBank) => setForm((prev) => ({ ...prev, questionBank }))}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {tab === "preview" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-base font-bold text-foreground">
                      {form.title || "Untitled exam"}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {form.description || "No student description set."}
                    </p>
                  </div>
                  <label
                    htmlFor="preview-show-answers"
                    className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer"
                  >
                    <span>Show answers</span>
                    <Switch
                      id="preview-show-answers"
                      checked={showAnswersInPreview}
                      onCheckedChange={setShowAnswersInPreview}
                    />
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <Badge variant="secondary">{form.subject}</Badge>
                  <Badge variant="secondary">{form.difficulty}</Badge>
                  <Badge variant="secondary">{form.duration} min</Badge>
                  <Badge variant="secondary">{form.questions} Q / attempt</Badge>
                  <Badge variant="secondary">Pass {form.passScore}%</Badge>
                </div>
              </div>

              {loadingServerBank ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-muted/25 py-12 text-center">
                  <Loader2 className="size-5 animate-spin text-sky-600 dark:text-sky-400" />
                  <p className="text-xs font-semibold text-foreground">
                    Loading real server questions for preview…
                  </p>
                </div>
              ) : serverBankFailed ? (
                <div
                  role="alert"
                  className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/8 px-4 py-10 text-center"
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
                <div className="rounded-xl border border-dashed border-border py-10 text-center">
                  <p className="text-sm font-semibold text-foreground">Nothing to preview yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add questions in the Questions tab to preview how students will see this exam.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3 text-xs"
                    onClick={() => setTab("questions")}
                  >
                    Go to Questions
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] text-muted-foreground">
                    Showing first {Math.min(previewCount, form.questionBank.length)} of{" "}
                    {form.questionBank.length} questions in the bank.
                  </p>
                  {form.questionBank.slice(0, previewCount).map((q, i) => (
                    <div key={q.id} className="rounded-xl border border-border bg-card p-4">
                      <p className="text-sm font-medium text-foreground">
                        <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                          {i + 1}.
                        </span>
                        {q.question || "(empty question)"}
                      </p>
                      <ul className="mt-2.5 space-y-1">
                        {q.options.map((opt, oi) => {
                          const isCorrect = showAnswersInPreview && oi === q.correctIndex;
                          return (
                            <li
                              key={oi}
                              className={cn(
                                "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs",
                                isCorrect
                                  ? "bg-emerald-500/12 font-semibold text-emerald-800 dark:text-emerald-300"
                                  : "text-muted-foreground",
                              )}
                            >
                              <span className="font-mono text-[10px] font-bold">
                                {String.fromCharCode(65 + oi)}.
                              </span>
                              <span className="flex-1">{opt || "—"}</span>
                              {isCorrect && <CheckCircle2 className="size-3.5 shrink-0" />}
                            </li>
                          );
                        })}
                      </ul>
                      {showAnswersInPreview && q.explanation && (
                        <p className="mt-2.5 rounded-lg bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                          <strong className="text-foreground">Explanation:</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Single Unified Sticky Footer ── */}
        <div className="shrink-0 space-y-2 border-t border-border bg-card px-5 py-3">
          {!form.published && publishBlockReason && (
            <p
              role="status"
              className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Publish disabled: {publishBlockReason}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span
                className={cn(
                  "size-2 rounded-full",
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
                      : "All changes saved"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              {!form.published && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loadingServerBank || serverBankFailed || !settingsValidation.ok}
                  className="gap-1.5"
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
                  className="gap-1.5 bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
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
                  className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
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
