import { ChevronDown, ChevronRight, Info } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { FormField } from "@/components/admin/forms/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { AdminExam, AdminExamQuestion } from "@/lib/admin-types";
import {
  EXAM_DIFFICULTIES,
  getChapterOptions,
  getCourseOptions,
  templateQuestionsForChapter,
} from "@/lib/admin-exam-data";
import { RULES, examPassXp } from "@/lib/business-rules";
import { getCourseById } from "@/lib/exam-data";
import {
  EXAM_MAX_DURATION,
  EXAM_MAX_PASS_SCORE,
  EXAM_MAX_QUESTIONS,
  EXAM_MIN_DURATION,
  EXAM_MIN_PASS_SCORE,
  getExamPlacementError,
  validateExamSettings,
} from "@/lib/exam-quality";

export type ExamFormData = {
  title: string;
  subject: string;
  questions: string;
  duration: string;
  difficulty: string;
  published: boolean;
  courseId: string;
  chapterId: string;
  chapterTitle: string;
  description: string;
  passScore: string;
  xpReward: string;
  etbReward: string;
  badge: string;
  questionBank: AdminExamQuestion[];
};

const emptyExam: ExamFormData = {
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

export function ExamForm({
  initial,
  onSubmit,
  onChange,
  onCancel,
  submitLabel = "Save",
  compact,
  formId,
  hideActions = false,
  effectiveBankSize,
}: {
  initial?: Partial<ExamFormData>;
  onSubmit: (data: ExamFormData) => void;
  /** Optional live change callback so an enclosing drawer can own the Save footer. */
  onChange?: (data: ExamFormData) => void;
  onCancel?: () => void;
  submitLabel?: string;
  compact?: boolean;
  formId?: string;
  hideActions?: boolean;
  /** Effective question pool size (real server bank or custom bank) for inline validation. */
  effectiveBankSize?: number;
}) {
  const [form, setForm] = useState<ExamFormData>({ ...emptyExam, ...initial });
  const [showAdvancedRewards, setShowAdvancedRewards] = useState(false);
  const [missingPlacementError, setMissingPlacementError] = useState<string | null>(null);
  const courses = getCourseOptions();
  const chapters = getChapterOptions(form.courseId);

  useEffect(() => {
    setForm({ ...emptyExam, ...initial });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.courseId, initial?.chapterId, initial?.title]);

  const apply = (updater: (prev: ExamFormData) => ExamFormData) => {
    setForm((prev) => {
      const next = updater(prev);
      onChange?.(next);
      return next;
    });
  };

  const set = <K extends keyof ExamFormData>(key: K, value: ExamFormData[K]) =>
    apply((prev) => ({ ...prev, [key]: value }));

  const onCourseChange = (courseId: string) => {
    const course = getCourseById(courseId);
    const firstChapter = course?.chapters[0];
    setMissingPlacementError(null);
    apply((prev) => {
      const prevCourse = prev.courseId ? getCourseById(prev.courseId) : undefined;
      const prevChapter = prevCourse?.chapters.find((c) => c.id === prev.chapterId);
      const isAutoTitle =
        !prev.title.trim() ||
        Boolean(
          prevCourse && prevChapter && prev.title === `${prevCourse.short} — ${prevChapter.title}`,
        );
      return {
        ...prev,
        courseId,
        chapterId: firstChapter?.id ?? "",
        chapterTitle: firstChapter?.title ?? "",
        subject:
          course?.level === "exit" && course.department
            ? course.department
            : (course?.category ?? prev.subject),
        duration: String(course?.durationMinutes ?? prev.duration),
        questions: String(course?.questionsPerExam ?? prev.questions),
        title:
          isAutoTitle && firstChapter && course
            ? `${course.short} — ${firstChapter.title}`
            : prev.title,
      };
    });
  };

  const onChapterChange = (chapterId: string) => {
    const chapter = chapters.find((c) => c.id === chapterId);
    const course = getCourseById(form.courseId);
    setMissingPlacementError(null);
    apply((prev) => {
      const prevChapter = course?.chapters.find((c) => c.id === prev.chapterId);
      const isAutoTitle =
        !prev.title.trim() ||
        Boolean(course && prevChapter && prev.title === `${course.short} — ${prevChapter.title}`);
      return {
        ...prev,
        chapterId,
        chapterTitle: chapter?.title ?? "",
        title: isAutoTitle && chapter && course ? `${course.short} — ${chapter.title}` : prev.title,
      };
    });
  };

  const settingsValidation = validateExamSettings({
    questions: form.questions,
    duration: form.duration,
    passScore: form.passScore,
    bankSize: effectiveBankSize ?? form.questionBank.length,
  });

  return (
    <form
      id={formId}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        const placementError = getExamPlacementError(form.courseId, form.chapterId);
        if (placementError) {
          setMissingPlacementError(placementError);
          return;
        }
        if (!settingsValidation.ok) {
          setMissingPlacementError(settingsValidation.summary[0] ?? "Check exam rules.");
          return;
        }
        setMissingPlacementError(null);
        onSubmit(form);
      }}
      className="space-y-4"
    >
      {/* 1. Basics */}
      <section className="space-y-3.5 rounded-xl border border-border bg-card p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Exam Details
        </h3>

        {missingPlacementError && (
          <p
            role="alert"
            className="rounded-lg border border-rose-500/35 bg-rose-500/8 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            {missingPlacementError}
          </p>
        )}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="exam-course">Course</Label>
            <Select value={form.courseId || undefined} onValueChange={onCourseChange}>
              <SelectTrigger id="exam-course" className="bg-background">
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="exam-chapter">Chapter / Year Paper</Label>
            <Select
              value={form.chapterId || undefined}
              onValueChange={onChapterChange}
              disabled={!form.courseId}
            >
              <SelectTrigger id="exam-chapter" className="bg-background">
                <SelectValue placeholder="Select chapter" />
              </SelectTrigger>
              <SelectContent>
                {chapters.map((ch) => (
                  <SelectItem key={ch.id} value={ch.id}>
                    {ch.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <FormField
          label="Exam title"
          id="exam-title"
          value={form.title}
          onChange={(v) => set("title", v)}
          placeholder="e.g. Physics — Kinematics"
          required
        />

        {!compact && (
          <div className="grid gap-1.5">
            <Label htmlFor="exam-description">Student description</Label>
            <Textarea
              id="exam-description"
              name="exam-description"
              rows={2}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Short summary shown before students start this exam"
              className="bg-background"
            />
          </div>
        )}
      </section>

      {/* 2. Rules */}
      <section className="space-y-3.5 rounded-xl border border-border bg-card p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Exam Rules
        </h3>

        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          <div className="grid gap-1.5">
            <Label htmlFor="exam-difficulty">Difficulty</Label>
            <Select value={form.difficulty} onValueChange={(v) => set("difficulty", v)}>
              <SelectTrigger id="exam-difficulty" className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXAM_DIFFICULTIES.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <FormField
              label="Qs / attempt"
              id="exam-questions"
              type="number"
              value={form.questions}
              onChange={(v) => set("questions", v)}
              required
              min={1}
              max={EXAM_MAX_QUESTIONS}
            />
            {settingsValidation.errors.questions && (
              <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                {settingsValidation.errors.questions}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <FormField
              label="Duration (min)"
              id="exam-duration"
              type="number"
              value={form.duration}
              onChange={(v) => set("duration", v)}
              required
              min={EXAM_MIN_DURATION}
              max={EXAM_MAX_DURATION}
            />
            {settingsValidation.errors.duration && (
              <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                {settingsValidation.errors.duration}
              </p>
            )}
          </div>

          {!compact ? (
            <div className="space-y-1">
              <FormField
                label="Pass score (%)"
                id="exam-pass"
                type="number"
                value={form.passScore}
                onChange={(v) => set("passScore", v)}
                min={EXAM_MIN_PASS_SCORE}
                max={EXAM_MAX_PASS_SCORE}
              />
              {settingsValidation.errors.passScore && (
                <p
                  role="alert"
                  className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                >
                  {settingsValidation.errors.passScore}
                </p>
              )}
            </div>
          ) : (
            <FormField
              label="Subject track"
              id="exam-subject"
              value={form.subject}
              onChange={(v) => set("subject", v)}
              required
            />
          )}
        </div>

        {!compact && (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <FormField
              label="Subject track"
              id="exam-subject"
              value={form.subject}
              onChange={(v) => set("subject", v)}
              required
            />
            <FormField
              label="Badge / Tag (optional)"
              id="exam-badge"
              value={form.badge}
              onChange={(v) => set("badge", v)}
              placeholder="e.g. Featured, Updated"
            />
          </div>
        )}
      </section>

      {/* 3. Visibility & Server Payout Note */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="exam-published" className="text-sm font-semibold">
              Published status
            </Label>
            <p className="text-xs text-muted-foreground">
              {form.published
                ? "Marked live in the CMS catalog."
                : "Saved as draft until you publish it."}
            </p>
          </div>
          <Switch
            id="exam-published"
            checked={form.published}
            onCheckedChange={(v) => set("published", v)}
          />
        </div>

        {!compact && (
          <>
            <div className="flex items-start gap-2 rounded-lg border border-sky-200/70 bg-sky-50/70 px-3 py-2 text-[11.5px] text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/35 dark:text-sky-200">
              <Info className="mt-0.5 size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                Student payouts are enforced by the server: passing at{" "}
                <strong>{RULES.examPassPercent}%+</strong> pays once per chapter up to{" "}
                <strong>{examPassXp(100)} XP</strong> ({RULES.xpPerEtb} XP = 1 ETB).
              </span>
            </div>

            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => setShowAdvancedRewards((v) => !v)}
                aria-expanded={showAdvancedRewards}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showAdvancedRewards ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronRight className="size-3.5" />
                )}
                Display reward overrides (optional metadata)
              </button>
              {showAdvancedRewards && (
                <div className="mt-3 grid grid-cols-2 gap-3.5 rounded-lg bg-muted/35 p-3">
                  <FormField
                    label="Display XP (set by the rule)"
                    id="exam-xp"
                    type="number"
                    value={String(examPassXp(100))}
                    onChange={() => undefined}
                    min={1}
                    max={5000}
                  />
                  <FormField
                    label="Display Bounty (ETB)"
                    id="exam-etb"
                    type="number"
                    value={form.etbReward}
                    onChange={(v) => set("etbReward", v)}
                    min={0}
                    max={5000}
                    placeholder="e.g. 25"
                  />
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {!hideActions && (
        <div className="flex justify-end gap-2 pt-1">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit">{submitLabel}</Button>
        </div>
      )}
    </form>
  );
}

export function examToForm(exam: AdminExam): ExamFormData {
  const course = exam.courseId ? getCourseById(exam.courseId) : undefined;
  const isExit = course?.level === "exit";
  const normalizedSubject =
    isExit && course?.department && exam.subject === course.category
      ? course.department
      : exam.subject;
  const normalizedDescription =
    isExit && /^Chapter mock exam for /i.test(exam.description)
      ? exam.description.replace(/^Chapter mock exam for /i, "National Exit Exam practice set for ")
      : exam.description;
  return {
    title: exam.title,
    subject: normalizedSubject,
    questions: String(exam.questions),
    duration: String(exam.duration),
    difficulty: exam.difficulty,
    published: exam.published,
    courseId: exam.courseId,
    chapterId: exam.chapterId,
    chapterTitle: exam.chapterTitle,
    description: normalizedDescription,
    passScore: String(exam.passScore),
    xpReward: String(exam.xpReward),
    etbReward: String(exam.etbReward ?? 25),
    badge: exam.badge ?? "",
    questionBank: exam.questionBank ?? [],
  };
}

/** Parses a numeric field, falling back to `fallback` for NaN/zero/negative/out-of-range input. */
function parseBounded(raw: string, fallback: number, min: number, max: number): number {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

export function formToExam(
  data: ExamFormData,
  id?: string,
): Omit<AdminExam, "id"> & { id?: string } {
  return {
    id,
    title: data.title,
    subject: data.subject,
    questions: parseBounded(data.questions, 10, 1, 100),
    duration: parseBounded(data.duration, 25, 1, 300),
    difficulty: data.difficulty,
    published: data.published,
    courseId: data.courseId,
    chapterId: data.chapterId,
    chapterTitle: data.chapterTitle,
    description: data.description,
    passScore: parseBounded(data.passScore, 60, 1, 100),
    // Display only: the rule sets it, and payouts never read it.
    xpReward: examPassXp(100),
    etbReward: parseBounded(data.etbReward, 25, 0, 5000),
    badge: data.badge.trim() || undefined,
    questionBank: data.questionBank,
    attempts: 0,
  };
}

export function loadTemplateBank(courseId: string, chapterId: string): AdminExamQuestion[] {
  return templateQuestionsForChapter(courseId, chapterId);
}
