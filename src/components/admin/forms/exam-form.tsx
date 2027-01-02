import { ChevronDown, ChevronRight, Info, Lock, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";

import { FormField } from "@/components/admin/forms/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import type { AdminExam, AdminExamQuestion, CustomCourseMeta } from "@/lib/admin-types";
import { EXAM_DIFFICULTIES, templateQuestionsForChapter } from "@/lib/admin-exam-data";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { RULES, examPassXp } from "@/lib/business-rules";
import {
  CUSTOM_COURSE_CATEGORIES,
  NEW_CHAPTER_VALUE,
  NEW_COURSE_VALUE,
  buildCustomCourses,
  customChapterId,
  customCourseId,
  findExistingCourseByName,
  isCustomCourseId,
  type CustomCourseCategory,
} from "@/lib/custom-courses";
import {
  examCourses,
  getCourseById,
  isBuiltInChapter,
  PASSING_SCORE,
  type ExamCourse,
} from "@/lib/exam-data";
import { useMockCoursesAdmin } from "@/lib/mock-courses-store";
import { calcExamPassXp } from "@/lib/rewards-control-store";
import {
  EXAM_MAX_DURATION,
  EXAM_MAX_QUESTIONS,
  EXAM_MIN_DURATION,
  getExamPlacementError,
  validateExamSettings,
} from "@/lib/exam-quality";
import { cn } from "@/lib/utils";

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
  /** Metadata preserved on every exam belonging to an inline custom course. */
  customCourse?: CustomCourseMeta;
  /** Draft-only UI state lifted into ExamFormData so values survive switching sheet tabs. */
  creatingCourse?: boolean;
  creatingChapter?: boolean;
  newCourseName?: string;
  newCourseCode?: string;
  newCourseCategory?: CustomCourseCategory;
  titleEdited?: boolean;
};

const QUICK_BADGES = ["Featured", "Updated", "New", "Model paper"] as const;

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
  xpReward: "75",
  etbReward: "25",
  badge: "",
  questionBank: [],
  creatingCourse: false,
  creatingChapter: false,
  newCourseName: "",
  newCourseCode: "",
  newCourseCategory: "Natural Science",
  titleEdited: false,
};

function autoExamTitle(courseLabel: string, chapterLabel: string): string {
  const c = courseLabel.trim();
  const ch = chapterLabel.trim();
  if (c && ch) return `${c} — ${ch}`;
  return c || ch || "";
}

/** Resolve course error for "Add new course" mode, checking built-in + custom courses. */
export function getNewCourseError(
  name: string,
  builtInCourses: readonly ExamCourse[],
  existingCustomCourses: readonly ExamCourse[],
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Enter a course name.";
  if (trimmed.length < 2) return "Course name must be at least 2 characters.";
  if (trimmed.length > 120) return "Course name must be 120 characters or fewer.";
  const dup = findExistingCourseByName(trimmed, builtInCourses, existingCustomCourses);
  if (dup) {
    return `A course named "${dup.name}" already exists. Choose it from the Course list instead.`;
  }
  return null;
}

export function ExamForm({
  initial,
  existingExams = [],
  onSubmit,
  onChange,
  onCancel,
  submitLabel = "Save",
  compact,
  formId,
  hideActions = false,
  hideVisibilityToggle = false,
  effectiveBankSize,
}: {
  initial?: Partial<ExamFormData>;
  /** All exams in the admin workspace so custom courses & duplicate-name checks stay accurate. */
  existingExams?: readonly AdminExam[];
  onSubmit: (data: ExamFormData) => void;
  /** Optional live change callback so an enclosing drawer can own the Save footer. */
  onChange?: (data: ExamFormData) => void;
  onCancel?: () => void;
  submitLabel?: string;
  compact?: boolean;
  formId?: string;
  hideActions?: boolean;
  /** Hide the inline Published toggle when an enclosing drawer provides a single guarded header toggle. */
  hideVisibilityToggle?: boolean;
  /** Effective question pool size (real server bank or custom bank) for inline validation. */
  effectiveBankSize?: number;
}) {
  const [form, setForm] = useState<ExamFormData>({ ...emptyExam, ...initial });
  const [showAdvancedRewards, setShowAdvancedRewards] = useState(false);
  const [missingPlacementError, setMissingPlacementError] = useState<string | null>(null);
  const { config: rewardsControl } = useRewardsControl();
  const { courses: mockCourses } = useMockCoursesAdmin();
  const livePassPercent = rewardsControl.examPassPercent;
  const liveMaxXp = calcExamPassXp(100, rewardsControl);

  const customCourses = useMemo(
    () => buildCustomCourses(existingExams, { includeArchived: true }),
    [existingExams],
  );
  const allCourses = useMemo<ExamCourse[]>(() => {
    const seen = new Set<string>();
    const list: ExamCourse[] = [];
    for (const c of [
      ...mockCourses,
      ...customCourses,
      ...examCourses.filter((x) => x.level === "exit"),
    ]) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      list.push(c);
    }
    return list;
  }, [mockCourses, customCourses]);

  const courses = useMemo(
    () =>
      allCourses.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        isCustom: isCustomCourseId(c.id),
      })),
    [allCourses],
  );

  const creatingCourse = Boolean(form.creatingCourse);
  const selectedCourse =
    !creatingCourse && form.courseId
      ? (allCourses.find((c) => c.id === form.courseId) ??
        getCourseById(form.courseId, customCourses))
      : undefined;
  const isCustomSelected = Boolean(
    !creatingCourse && selectedCourse && (isCustomCourseId(selectedCourse.id) || form.customCourse),
  );
  const creatingChapter = creatingCourse || Boolean(isCustomSelected && form.creatingChapter);
  const chapters = useMemo(
    () => selectedCourse?.chapters.map((ch) => ({ id: ch.id, title: ch.title })) ?? [],
    [selectedCourse],
  );
  const isExit = selectedCourse?.level === "exit";

  const formRef = useRef(form);
  formRef.current = form;
  const apply = (updater: (prev: ExamFormData) => ExamFormData) => {
    const next = updater(formRef.current);
    formRef.current = next;
    setForm(next);
    onChange?.(next);
  };

  const set = <K extends keyof ExamFormData>(key: K, value: ExamFormData[K]) =>
    apply((prev) => ({ ...prev, [key]: value }));

  const newCourseError = creatingCourse
    ? getNewCourseError(form.newCourseName ?? "", [...examCourses, ...mockCourses], customCourses)
    : null;

  const onCourseChange = (rawCourseId: string) => {
    // Radix fires "" when Select options change — ignore it so the chosen chapter/title never wipe.
    if (!rawCourseId) return;
    setMissingPlacementError(null);

    if (rawCourseId === NEW_COURSE_VALUE) {
      apply((prev) => {
        const category = prev.newCourseCategory ?? "Natural Science";
        const name = prev.newCourseName ?? "";
        const chTitle = prev.creatingCourse ? prev.chapterTitle : "";
        return {
          ...prev,
          creatingCourse: true,
          creatingChapter: true,
          courseId: name.trim() ? customCourseId(name) : "",
          chapterId: chTitle.trim() ? customChapterId(chTitle) : "",
          chapterTitle: chTitle,
          subject: category,
          newCourseCategory: category,
          customCourse: name.trim()
            ? {
                name: name.trim(),
                ...(prev.newCourseCode?.trim() ? { code: prev.newCourseCode.trim() } : {}),
                category,
              }
            : undefined,
          title: prev.titleEdited ? prev.title : autoExamTitle(name, chTitle),
        };
      });
      return;
    }

    const course =
      allCourses.find((c) => c.id === rawCourseId) ?? getCourseById(rawCourseId, customCourses);
    const customMatch = isCustomCourseId(rawCourseId);
    const firstChapter = course?.chapters[0];
    const courseLabel = course ? (customMatch ? course.name : course.short) : "";
    apply((prev) => {
      const nextCustomMeta: CustomCourseMeta | undefined =
        customMatch && course
          ? {
              name: course.name,
              ...(course.courseCode ? { code: course.courseCode } : {}),
              category: course.category,
            }
          : undefined;
      return {
        ...prev,
        creatingCourse: false,
        creatingChapter: false,
        courseId: rawCourseId,
        chapterId: firstChapter?.id ?? "",
        chapterTitle: firstChapter?.title ?? "",
        customCourse: nextCustomMeta,
        subject:
          course?.level === "exit" && course.department
            ? course.department
            : (course?.category ?? prev.subject),
        duration: String(course?.durationMinutes ?? prev.duration),
        questions: String(course?.questionsPerExam ?? prev.questions),
        title:
          !prev.titleEdited && firstChapter && course
            ? autoExamTitle(courseLabel, firstChapter.title)
            : prev.title,
      };
    });
  };

  const leaveNewCourseMode = () => {
    setMissingPlacementError(null);
    apply((prev) => ({
      ...prev,
      creatingCourse: false,
      creatingChapter: false,
      courseId: "",
      chapterId: "",
      chapterTitle: "",
      customCourse: undefined,
      title: prev.titleEdited ? prev.title : "",
    }));
  };

  const onNewCourseNameChange = (name: string) => {
    setMissingPlacementError(null);
    apply((prev) => {
      const category = prev.newCourseCategory ?? "Natural Science";
      const trimmed = name.trim();
      const meta: CustomCourseMeta | undefined = trimmed
        ? {
            name: trimmed,
            ...(prev.newCourseCode?.trim() ? { code: prev.newCourseCode.trim() } : {}),
            category,
          }
        : undefined;
      return {
        ...prev,
        newCourseName: name,
        courseId: trimmed ? customCourseId(trimmed) : "",
        customCourse: meta,
        title: prev.titleEdited ? prev.title : autoExamTitle(name, prev.chapterTitle),
      };
    });
  };

  const onNewCourseCodeChange = (code: string) => {
    apply((prev) => {
      const trimmedName = (prev.newCourseName ?? "").trim();
      const category = prev.newCourseCategory ?? "Natural Science";
      return {
        ...prev,
        newCourseCode: code,
        customCourse: trimmedName
          ? {
              name: trimmedName,
              ...(code.trim() ? { code: code.trim() } : {}),
              category,
            }
          : prev.customCourse,
      };
    });
  };

  const onNewCourseCategoryChange = (rawCategory: string) => {
    if (!rawCategory) return;
    if (!CUSTOM_COURSE_CATEGORIES.includes(rawCategory as CustomCourseCategory)) return;
    const category = rawCategory as CustomCourseCategory;
    apply((prev) => {
      const trimmedName = (prev.newCourseName ?? "").trim();
      return {
        ...prev,
        newCourseCategory: category,
        subject: category,
        customCourse: trimmedName
          ? {
              name: trimmedName,
              ...(prev.newCourseCode?.trim() ? { code: prev.newCourseCode.trim() } : {}),
              category,
            }
          : prev.customCourse,
      };
    });
  };

  const onChapterChange = (rawChapterId: string) => {
    // Radix fires "" when options change — ignore it so the chosen chapter and title stay intact.
    if (!rawChapterId) return;
    setMissingPlacementError(null);

    if (rawChapterId === NEW_CHAPTER_VALUE && isCustomSelected) {
      apply((prev) => ({
        ...prev,
        creatingChapter: true,
        chapterId: "",
        chapterTitle: "",
        title: prev.titleEdited ? prev.title : (selectedCourse?.name ?? prev.title),
      }));
      return;
    }

    const chapter = chapters.find((c) => c.id === rawChapterId);
    const course = selectedCourse ?? getCourseById(form.courseId, customCourses);
    const courseLabel = course ? (isCustomSelected ? course.name : course.short) : "";
    apply((prev) => ({
      ...prev,
      creatingChapter: false,
      chapterId: rawChapterId,
      chapterTitle: chapter?.title ?? "",
      title:
        !prev.titleEdited && chapter && course
          ? autoExamTitle(courseLabel, chapter.title)
          : prev.title,
    }));
  };

  const onChapterTextChange = (chapterTitle: string) => {
    setMissingPlacementError(null);
    apply((prev) => {
      const courseLabel = prev.creatingCourse
        ? (prev.newCourseName ?? "")
        : (selectedCourse?.name ?? prev.customCourse?.name ?? "");
      return {
        ...prev,
        chapterTitle,
        chapterId: chapterTitle.trim() ? customChapterId(chapterTitle) : "",
        title: prev.titleEdited ? prev.title : autoExamTitle(courseLabel, chapterTitle),
      };
    });
  };

  const defaultsDiffer =
    selectedCourse !== undefined &&
    (form.duration !== String(selectedCourse.durationMinutes) ||
      form.questions !== String(selectedCourse.questionsPerExam));

  const resetToCourseDefaults = () => {
    if (!selectedCourse) return;
    apply((prev) => ({
      ...prev,
      duration: String(selectedCourse.durationMinutes),
      questions: String(selectedCourse.questionsPerExam),
    }));
  };

  const settingsValidation = validateExamSettings({
    questions: form.questions,
    duration: form.duration,
    passScore: livePassPercent,
    bankSize: effectiveBankSize ?? form.questionBank.length,
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (creatingCourse) {
      const err = getNewCourseError(
        form.newCourseName ?? "",
        [...examCourses, ...mockCourses],
        customCourses,
      );
      if (err) {
        setMissingPlacementError(err);
        return;
      }
    }
    if (creatingChapter && !form.chapterTitle.trim()) {
      setMissingPlacementError("Enter a chapter title before saving.");
      return;
    }
    const resolvedCourseId = creatingCourse
      ? customCourseId(form.newCourseName ?? "")
      : form.courseId;
    const resolvedChapterId = creatingChapter ? customChapterId(form.chapterTitle) : form.chapterId;
    const placementError = getExamPlacementError(resolvedCourseId, resolvedChapterId);
    if (placementError) {
      setMissingPlacementError(placementError);
      return;
    }
    if (!settingsValidation.ok) {
      setMissingPlacementError(settingsValidation.summary[0] ?? "Check exam rules.");
      return;
    }
    setMissingPlacementError(null);
    onSubmit(formRef.current);
  };

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-4">
      {/* 1. Exam Details */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {isExit ? "Sitting Details" : "Exam Details"}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isExit
                ? "Placement, title, and student-facing overview for this exit exam sitting."
                : "Placement, title, and student-facing overview for this mock exam."}
            </p>
          </div>
          {(selectedCourse || creatingCourse) && (
            <Badge
              variant="secondary"
              className="rounded-md bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300"
            >
              {creatingCourse || isCustomSelected
                ? "Custom Course"
                : isExit
                  ? "National Exit Exam"
                  : "Mock Exam"}
            </Badge>
          )}
        </div>

        {missingPlacementError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/8 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            {missingPlacementError}
          </p>
        )}

        {creatingCourse ? (
          <div className="space-y-3 rounded-xl border border-sky-200/80 bg-sky-50/40 p-3.5 dark:border-sky-900/70 dark:bg-sky-950/25">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">New course</p>
              <button
                type="button"
                onClick={leaveNewCourseMode}
                className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-300 cursor-pointer"
              >
                Choose an existing course
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="new-course-name" className="text-xs font-medium">
                  Course name *
                </Label>
                <Input
                  id="new-course-name"
                  name="new-course-name"
                  value={form.newCourseName ?? ""}
                  onChange={(e) => onNewCourseNameChange(e.target.value)}
                  placeholder="e.g. General Chemistry"
                  required
                  className="h-10 bg-background text-sm"
                />
                {newCourseError && (form.newCourseName ?? "").trim().length > 0 && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {newCourseError}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-course-code" className="text-xs font-medium">
                  Code (optional)
                </Label>
                <Input
                  id="new-course-code"
                  name="new-course-code"
                  value={form.newCourseCode ?? ""}
                  onChange={(e) => onNewCourseCodeChange(e.target.value)}
                  placeholder="e.g. CHEM 1012"
                  maxLength={32}
                  className="h-10 bg-background font-mono text-sm uppercase"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-1">
                <Label htmlFor="new-course-stream" className="text-xs font-medium">
                  Stream
                </Label>
                <Select
                  value={form.newCourseCategory ?? "Natural Science"}
                  onValueChange={onNewCourseCategoryChange}
                >
                  <SelectTrigger id="new-course-stream" className="h-10 bg-background text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CUSTOM_COURSE_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="new-chapter-title" className="text-xs font-medium">
                  Chapter *
                </Label>
                <Input
                  id="new-chapter-title"
                  name="new-chapter-title"
                  value={form.chapterTitle}
                  onChange={(e) => onChapterTextChange(e.target.value)}
                  placeholder="e.g. Atomic Structure"
                  required
                  className="h-10 bg-background text-sm"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="exam-course" className="text-xs font-medium leading-tight">
                {isExit ? "Program" : "Course"}
              </Label>
              <Select value={form.courseId} onValueChange={onCourseChange}>
                <SelectTrigger id="exam-course" className="h-10 bg-background text-sm">
                  <SelectValue placeholder={isExit ? "Select program" : "Select course"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    value={NEW_COURSE_VALUE}
                    className="font-semibold text-sky-700 dark:text-sky-300"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Plus className="size-3.5" />
                      Add new course
                    </span>
                  </SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor={creatingChapter ? "new-chapter-title" : "exam-chapter"}
                  className="text-xs font-medium leading-tight"
                >
                  {isExit ? "Sitting / Year paper" : "Chapter"}
                </Label>
                {isCustomSelected && creatingChapter && chapters.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      apply((prev) => ({
                        ...prev,
                        creatingChapter: false,
                        chapterId: chapters[0]?.id ?? "",
                        chapterTitle: chapters[0]?.title ?? "",
                        title: prev.titleEdited
                          ? prev.title
                          : autoExamTitle(selectedCourse?.name ?? "", chapters[0]?.title ?? ""),
                      }))
                    }
                    className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
                  >
                    Choose an existing chapter
                  </button>
                )}
              </div>
              {isCustomSelected && creatingChapter ? (
                <Input
                  id="new-chapter-title"
                  name="new-chapter-title"
                  value={form.chapterTitle}
                  onChange={(e) => onChapterTextChange(e.target.value)}
                  placeholder="e.g. Chemical Bonding"
                  required
                  className="h-10 bg-background text-sm"
                />
              ) : (
                <Select
                  value={form.chapterId}
                  onValueChange={onChapterChange}
                  disabled={!form.courseId}
                >
                  <SelectTrigger id="exam-chapter" className="h-10 bg-background text-sm">
                    <SelectValue placeholder={isExit ? "Select sitting" : "Select chapter"} />
                  </SelectTrigger>
                  <SelectContent>
                    {isCustomSelected && (
                      <SelectItem
                        value={NEW_CHAPTER_VALUE}
                        className="font-semibold text-sky-700 dark:text-sky-300"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Plus className="size-3.5" />
                          Add new chapter
                        </span>
                      </SelectItem>
                    )}
                    {chapters.map((ch) => (
                      <SelectItem key={ch.id} value={ch.id}>
                        {ch.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="exam-title" className="text-xs font-medium leading-tight">
              Exam title
            </Label>
            <span className="text-xs tabular-nums text-muted-foreground">
              {form.title.length} chars
            </span>
          </div>
          <Input
            id="exam-title"
            name="exam-title"
            value={form.title}
            onChange={(e) =>
              apply((prev) => ({
                ...prev,
                title: e.target.value,
                titleEdited: e.target.value.trim().length > 0,
              }))
            }
            placeholder={
              isExit ? "e.g. CS Exit — 2019 E.C. Model I" : "e.g. Physics — Units & Measurement"
            }
            required
            className="h-10 bg-background text-sm font-medium"
          />
        </div>

        {!compact && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="exam-description" className="text-xs font-medium leading-tight">
                Student description
              </Label>
              <span className="text-xs tabular-nums text-muted-foreground">
                {form.description.length} chars
              </span>
            </div>
            <Textarea
              id="exam-description"
              name="exam-description"
              rows={3}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder={
                isExit
                  ? "Short summary shown before students start this exit exam sitting"
                  : "Short summary shown before students start this exam"
              }
              className="min-h-[84px] resize-y bg-background text-sm leading-relaxed"
            />
          </div>
        )}
      </section>

      {/* 2. Exam Rules */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Exam Rules
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Controls difficulty label, attempt draw size, and countdown timer.
            </p>
          </div>
          {defaultsDiffer && selectedCourse && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={resetToCourseDefaults}
              className="h-8 gap-1.5 px-2.5 text-xs text-sky-700 hover:bg-sky-500/10 hover:text-sky-800 dark:text-sky-300"
            >
              <RotateCcw className="size-3.5" />
              Use defaults ({selectedCourse.questionsPerExam} Qs · {selectedCourse.durationMinutes}
              m)
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="exam-difficulty" className="text-xs font-medium leading-tight">
              Difficulty
            </Label>
            <Select value={form.difficulty} onValueChange={(v) => set("difficulty", v)}>
              <SelectTrigger id="exam-difficulty" className="h-10 bg-background text-sm">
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

          <FormField
            label="Qs / attempt"
            id="exam-questions"
            type="number"
            value={form.questions}
            onChange={(v) => set("questions", v)}
            required
            min={1}
            max={EXAM_MAX_QUESTIONS}
            error={settingsValidation.errors.questions}
          />

          <FormField
            label="Duration (min)"
            id="exam-duration"
            type="number"
            value={form.duration}
            onChange={(v) => set("duration", v)}
            required
            min={EXAM_MIN_DURATION}
            max={EXAM_MAX_DURATION}
            error={settingsValidation.errors.duration}
          />

          {!compact ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label
                htmlFor="exam-pass"
                className="inline-flex items-center gap-1 text-xs font-medium leading-tight text-muted-foreground"
              >
                <Lock className="size-3" aria-hidden />
                Pass score (%)
              </Label>
              <Input
                id="exam-pass"
                value={livePassPercent}
                readOnly
                disabled
                className="h-10 bg-muted/50 text-sm tabular-nums"
              />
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
          <p className="flex items-center gap-1.5 rounded-lg bg-muted/45 px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span>
              Pass score is fixed at <strong className="text-foreground">{livePassPercent}%</strong>{" "}
              across all exams (editable in Reward Management).
            </span>
          </p>
        )}

        {!compact && (
          <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
            <FormField
              label="Subject track"
              id="exam-subject"
              value={form.subject}
              onChange={(v) => set("subject", v)}
              required
              placeholder={isExit ? "e.g. Computing, Business, Law" : "e.g. Natural Science"}
            />

            <div className="flex min-w-0 flex-col gap-1.5">
              <FormField
                label="Badge / Tag (optional)"
                id="exam-badge"
                value={form.badge}
                onChange={(v) => set("badge", v)}
                placeholder="e.g. Featured, Updated"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {QUICK_BADGES.map((chip) => {
                  const selected = form.badge.trim().toLowerCase() === chip.toLowerCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => set("badge", selected ? "" : chip)}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-xs font-medium transition cursor-pointer",
                        selected
                          ? "border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                          : "border-border bg-muted/35 text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                      )}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3. Server Payout Rules & Optional Metadata */}
      {(!hideVisibilityToggle || !compact) && (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs">
          {!hideVisibilityToggle && (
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
          )}

          {!compact && (
            <>
              <div className="flex items-start gap-2.5 rounded-xl border border-sky-200/80 bg-sky-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/35 dark:text-sky-200">
                <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <span>
                  Student payouts are enforced by the server: passing at{" "}
                  <strong>{livePassPercent}%+</strong> pays{" "}
                  <strong>{isExit ? "once per sitting" : "once per chapter"}</strong> up to{" "}
                  <strong>{liveMaxXp} XP</strong> ({RULES.xpPerEtb} XP = 1 ETB).
                </span>
              </div>

              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowAdvancedRewards((v) => !v)}
                  aria-expanded={showAdvancedRewards}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-muted-foreground transition hover:text-foreground cursor-pointer"
                >
                  {showAdvancedRewards ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                  Display reward metadata (optional)
                </button>
                {showAdvancedRewards && (
                  <div className="mt-2.5 grid grid-cols-1 gap-4 rounded-xl border border-border/70 bg-muted/30 p-3.5 sm:grid-cols-2">
                    <FormField
                      label="Display XP (set by rule)"
                      id="exam-xp"
                      type="number"
                      value={String(liveMaxXp)}
                      onChange={() => undefined}
                      readOnly
                      disabled
                      hint="Server always enforces this cap."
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
                      hint="Metadata label only; payouts use XP."
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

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
  const courseLabel = exam.customCourse?.name ?? course?.short ?? "";
  const isAuto =
    Boolean(courseLabel && exam.chapterTitle) &&
    exam.title === autoExamTitle(courseLabel, exam.chapterTitle);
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
    customCourse: exam.customCourse,
    questionBank: exam.questionBank ?? [],
    creatingCourse: false,
    creatingChapter: false,
    newCourseName: exam.customCourse?.name ?? "",
    newCourseCode: exam.customCourse?.code ?? "",
    newCourseCategory: exam.customCourse?.category ?? "Natural Science",
    titleEdited: exam.title.trim().length > 0 && !isAuto,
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
  const trimmedNewName = (data.newCourseName ?? "").trim();
  const creatingCourse = Boolean(data.creatingCourse && trimmedNewName);
  const category: CustomCourseCategory = data.newCourseCategory ?? "Natural Science";
  const customCourse: CustomCourseMeta | undefined = creatingCourse
    ? {
        name: trimmedNewName,
        ...(data.newCourseCode?.trim() ? { code: data.newCourseCode.trim() } : {}),
        category,
      }
    : data.customCourse;
  const courseId = creatingCourse ? customCourseId(trimmedNewName) : data.courseId;
  const chapterTitle = data.chapterTitle.trim();
  const chapterId =
    creatingCourse || (data.creatingChapter && chapterTitle)
      ? customChapterId(chapterTitle)
      : data.chapterId;

  return {
    id,
    title: data.title,
    subject: creatingCourse ? category : data.subject,
    questions: parseBounded(data.questions, 10, 1, EXAM_MAX_QUESTIONS),
    duration: parseBounded(data.duration, 25, 1, 300),
    difficulty: data.difficulty,
    published: data.published,
    courseId,
    chapterId,
    chapterTitle,
    description: data.description,
    passScore: parseBounded(data.passScore, PASSING_SCORE, 1, 100),
    // Display only: the live rewards rule governs actual student payouts.
    xpReward: parseBounded(data.xpReward, examPassXp(100), 0, 5000),
    etbReward: parseBounded(data.etbReward, 25, 0, 5000),
    badge: data.badge.trim() || undefined,
    ...(customCourse ? { customCourse } : null),
    questionBank: data.questionBank,
    attempts: 0,
  };
}

export function loadTemplateBank(courseId: string, chapterId: string): AdminExamQuestion[] {
  if (!isBuiltInChapter(courseId, chapterId)) return [];
  return templateQuestionsForChapter(courseId, chapterId);
}
