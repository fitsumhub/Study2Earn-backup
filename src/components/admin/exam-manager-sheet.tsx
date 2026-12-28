import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  FileQuestion,
  Loader2,
  Send,
  Settings2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { getBankHealth } from "@/lib/admin-exam-data";
import { examPassXp } from "@/lib/business-rules";
import { getCourseById } from "@/lib/exam-data";
import { getExamPlacementError, isTemplateQuestion } from "@/lib/exam-quality";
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
  const [loadingServerBank, setLoadingServerBank] = useState(false);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const savedSnapshotRef = useRef<string>(JSON.stringify(emptyForm));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { data: serverBankReports } = useAdminExamBankReports(open);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      const loaded = exam ? examToForm(exam) : { ...emptyForm, ...preset };
      setForm(loaded);
      setPlacementError(null);
      savedSnapshotRef.current = JSON.stringify(loaded);
      setShowAnswersInPreview(true);
    }
    // initialTab is read once per open so re-renders never snap the user back to the first tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exam, preset]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(form) !== savedSnapshotRef.current,
    [form],
  );

  const course = form.courseId ? getCourseById(form.courseId) : undefined;
  const displayTitle =
    form.chapterTitle || form.title || (mode === "create" ? "New exam" : "Untitled exam");

  const bankHealth = useMemo(
    () => getBankHealth(form.questionBank, parseInt(form.questions, 10) || 0),
    [form.questionBank, form.questions],
  );

  const serverBankKey = form.courseId && form.chapterId ? `${form.courseId}:${form.chapterId}` : "";
  const serverBankEntry = serverBankKey ? serverBankReports?.[serverBankKey] : undefined;
  const isLocalPlaceholderOnly =
    form.questionBank.length === 0 || form.questionBank.every((q) => isTemplateQuestion(q));
  const effectiveCanPublish =
    bankHealth.ok || Boolean(isLocalPlaceholderOnly && serverBankEntry?.report.canPublish);

  const handleLoadServerBank = async () => {
    if (!form.courseId || !form.chapterId) return;
    setLoadingServerBank(true);
    try {
      const qs = await unwrap(
        adminCuratedBankFn({ data: { courseId: form.courseId, chapterId: form.chapterId } }),
      );
      if (qs.length === 0) {
        toast.info("No curated server bank found for this sitting.");
        return;
      }
      setForm((prev) => ({ ...prev, questionBank: qs }));
      toast.success(`Loaded ${qs.length} curated questions from the server bank`);
      setTab("questions");
    } catch (e) {
      toast.error("Could not load server bank", { description: errorMessage(e) });
    } finally {
      setLoadingServerBank(false);
    }
  };

  const commitSave = (data: ExamFormData) => {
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
    setPlacementError(null);
    savedSnapshotRef.current = JSON.stringify(data);
    onSave(data);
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
              className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-xs font-medium text-foreground cursor-pointer"
            >
              <span>{form.published ? "Live" : "Draft"}</span>
              <Switch
                id="sheet-published-quick-toggle"
                checked={form.published}
                onCheckedChange={(published) => setForm((prev) => ({ ...prev, published }))}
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
                      {form.questionBank.length}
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
              {isLocalPlaceholderOnly && serverBankEntry && serverBankEntry.count > 0 && (
                <div className="flex flex-col gap-2.5 rounded-xl border border-sky-500/35 bg-sky-500/[0.06] px-3.5 py-3 text-xs text-foreground sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <Database className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        Real server bank active: {serverBankEntry.count} curated questions
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Students already sit the {serverBankEntry.count} hand-written questions
                        stored securely on the server (the {form.questionBank.length} cards below
                        are legacy starter placeholders).
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={loadingServerBank}
                    onClick={() => void handleLoadServerBank()}
                    className="h-8 shrink-0 gap-1.5 bg-sky-600 text-xs text-white hover:bg-sky-700"
                  >
                    {loadingServerBank ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Database className="size-3.5" />
                    )}
                    Load {serverBankEntry.count} real Qs
                  </Button>
                </div>
              )}

              <ExamQuestionEditor
                questions={form.questionBank}
                maxQuestions={parseInt(form.questions, 10) || undefined}
                examSlug={form.title || exam?.id || "exam"}
                onLoadTemplates={loadTemplates}
                serverBankActive={
                  isLocalPlaceholderOnly && serverBankEntry && serverBankEntry.count > 0
                    ? {
                        count: serverBankEntry.count,
                        warnings: serverBankEntry.report.warnings.map((w) => w.message),
                      }
                    : undefined
                }
                onChange={(questionBank) => setForm((prev) => ({ ...prev, questionBank }))}
              />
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

              {form.questionBank.length === 0 ? (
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
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-5 py-3">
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
              {hasUnsavedChanges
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
                className="gap-1.5 bg-sky-600 text-white hover:bg-sky-700"
                onClick={() => commitSave({ ...form, published: true })}
              >
                <Send className="size-3.5" />
                Save &amp; publish
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                onClick={() => commitSave(form)}
              >
                {mode === "create" ? "Create exam" : "Save changes"}
              </Button>
            )}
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
