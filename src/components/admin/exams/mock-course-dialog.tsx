/**
 * Dialog to create, edit, or duplicate a Mock Exam course (and manage its chapters inline).
 *
 * Works for both brand-new custom courses and overrides of built-in freshman courses.
 * Freezes mode/source while closing so exit animations never flash back to "Add".
 */
import { ArrowDown, ArrowUp, BookOpen, Plus, RotateCcw, Save, Trash2, Undo2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { ImageUploadField } from "@/components/admin/forms/media-upload";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  buildChapterId,
  buildUniqueCourseId,
  isBuiltInFreshmanCourse,
  MOCK_COURSE_CATEGORIES,
  suggestCourseCode,
  validateMockCourseInput,
  type MergedMockCourse,
  type MockCourseCategory,
  type MockCourseChapterDef,
  type MockCourseConfig,
} from "@/lib/mock-courses";

export type MockCourseDialogMode = "create" | "edit" | "duplicate";

export type MockCourseSubmitPayload = {
  config: MockCourseConfig;
  createStubExams: boolean;
  /** True when the admin clicked "Restore built-in defaults" on an overridden built-in course. */
  resetOverride?: boolean;
};

type Snapshot = {
  mode: MockCourseDialogMode;
  source: MergedMockCourse | null;
};

export function MockCourseDialog({
  open,
  mode,
  course,
  existingCourses,
  onClose,
  onSave,
}: {
  open: boolean;
  mode: MockCourseDialogMode;
  course: MergedMockCourse | null;
  existingCourses: readonly MergedMockCourse[];
  onClose: () => void;
  onSave: (payload: MockCourseSubmitPayload) => void;
}) {
  const titleId = useId();
  const [snap, setSnap] = useState<Snapshot>({ mode, source: course });
  const nameRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [shortTouched, setShortTouched] = useState(false);
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [category, setCategory] = useState<MockCourseCategory>("Common");
  const [durationMinutes, setDurationMinutes] = useState("25");
  const [questionsPerExam, setQuestionsPerExam] = useState("10");
  const [description, setDescription] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [chapters, setChapters] = useState<MockCourseChapterDef[]>([]);
  const [newChapterTitle, setNewChapterTitle] = useState("");
  const [createStubExams, setCreateStubExams] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    const opening = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open || !opening) return;

    setSnap({ mode, source: course });
    setError(null);
    setNewChapterTitle("");

    const existingIds = existingCourses.map((c) => c.id);
    const existingCodes = existingCourses.map((c) => c.courseCode ?? "").filter(Boolean);

    if (mode === "edit" && course) {
      setCourseId(course.id);
      setName(course.name);
      setShort(course.short);
      setShortTouched(true);
      setCode(course.courseCode ?? "");
      setCodeTouched(Boolean(course.courseCode));
      setCategory(course.category);
      setDurationMinutes(String(course.durationMinutes));
      setQuestionsPerExam(String(course.questionsPerExam));
      setDescription(course.description ?? "");
      setCoverUrl(course.coverUrl ?? "");
      setChapters([
        ...course.chapters.map((ch) => ({ id: ch.id, title: ch.title })),
        ...course.removedChapters.map((ch) => ({ id: ch.id, title: ch.title, removed: true })),
      ]);
      setCreateStubExams(false);
    } else if (mode === "duplicate" && course) {
      const nextName = `${course.name} (Copy)`;
      setCourseId(buildUniqueCourseId(nextName, existingIds));
      setName(nextName);
      setShort(`${course.short} 2`.slice(0, 40));
      setShortTouched(true);
      setCode(suggestCourseCode(nextName, existingCodes));
      setCodeTouched(false);
      setCategory(course.category);
      setDurationMinutes(String(course.durationMinutes));
      setQuestionsPerExam(String(course.questionsPerExam));
      setDescription(course.description ?? "");
      setCoverUrl(course.coverUrl ?? "");
      setChapters(course.chapters.map((ch) => ({ id: ch.id, title: ch.title })));
      setCreateStubExams(true);
    } else {
      setCourseId("");
      setName("");
      setShort("");
      setShortTouched(false);
      setCode("");
      setCodeTouched(false);
      setCategory("Common");
      setDurationMinutes("25");
      setQuestionsPerExam("10");
      setDescription("");
      setCoverUrl("");
      setChapters([
        { id: "ch-1", title: "Introduction & Foundations" },
        { id: "ch-2", title: "Core Concepts" },
      ]);
      setCreateStubExams(true);
    }

    requestAnimationFrame(() => nameRef.current?.focus());
    // Intentionally sync only when dialog transitions from closed -> open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const activeChapters = chapters.filter((ch) => !ch.removed);
  const removedChapters = chapters.filter((ch) => ch.removed);
  const existingIds = existingCourses.map((c) => c.id);
  const existingCodes = existingCourses.map((c) => c.courseCode ?? "").filter(Boolean);

  const handleNameChange = (value: string) => {
    setName(value);
    setError(null);
    if (!shortTouched) {
      setShort(value.trim().slice(0, 24));
    }
    if (!codeTouched && snap.mode !== "edit") {
      setCode(value.trim() ? suggestCourseCode(value, existingCodes) : "");
    }
  };

  const addChapter = () => {
    const title = newChapterTitle.trim();
    if (!title) return;
    const id = buildChapterId(
      title,
      chapters.map((c) => c.id),
    );
    setChapters((prev) => [...prev, { id, title }]);
    setNewChapterTitle("");
    setError(null);
  };

  const renameChapter = (id: string, title: string) => {
    setChapters((prev) => prev.map((ch) => (ch.id === id ? { ...ch, title } : ch)));
  };

  const moveChapter = (id: string, delta: -1 | 1) => {
    setChapters((prev) => {
      const activeIdxList = prev.map((ch, idx) => ({ ch, idx })).filter((item) => !item.ch.removed);
      const pos = activeIdxList.findIndex((item) => item.ch.id === id);
      const swapPos = pos + delta;
      if (pos < 0 || swapPos < 0 || swapPos >= activeIdxList.length) return prev;
      const a = activeIdxList[pos].idx;
      const b = activeIdxList[swapPos].idx;
      const next = [...prev];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  };

  const removeChapter = (id: string) => {
    const isBuiltIn = snap.mode === "edit" && snap.source && !snap.source.isCustom;
    setChapters((prev) =>
      isBuiltIn
        ? prev.map((ch) => (ch.id === id ? { ...ch, removed: true } : ch))
        : prev.filter((ch) => ch.id !== id),
    );
  };

  const restoreChapter = (id: string) => {
    setChapters((prev) => prev.map((ch) => (ch.id === id ? { ...ch, removed: false } : ch)));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const pendingTitle = newChapterTitle.trim();
    let finalChapters = chapters;
    if (pendingTitle) {
      const id = buildChapterId(
        pendingTitle,
        chapters.map((c) => c.id),
      );
      finalChapters = [...chapters, { id, title: pendingTitle }];
      setChapters(finalChapters);
      setNewChapterTitle("");
    }

    const finalId =
      snap.mode === "edit" && snap.source
        ? snap.source.id
        : courseId.trim().toLowerCase() || buildUniqueCourseId(name, existingIds);
    const finalShort = short.trim() || name.trim().slice(0, 24);
    const dur = Math.round(Number(durationMinutes));
    const qCount = Math.round(Number(questionsPerExam));

    const payload: MockCourseConfig = {
      id: finalId,
      name: name.trim(),
      short: finalShort,
      ...(code.trim() ? { courseCode: code.trim().toUpperCase() } : {}),
      category,
      durationMinutes: dur,
      questionsPerExam: qCount,
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(coverUrl.trim() ? { coverUrl: coverUrl.trim() } : {}),
      chapters: finalChapters.map((ch) =>
        ch.removed
          ? { id: ch.id, title: ch.title.trim(), removed: true }
          : { id: ch.id, title: ch.title.trim() },
      ),
      ...(snap.mode === "edit" && snap.source?.archived ? { archived: true } : {}),
      ...(isBuiltInFreshmanCourse(finalId) ? { isBuiltInOverride: true } : {}),
    };

    const validationError = validateMockCourseInput(
      payload,
      existingIds,
      snap.mode === "edit" && snap.source ? snap.source.id : undefined,
    );
    if (validationError) {
      setError(validationError);
      return;
    }

    onSave({
      config: payload,
      createStubExams: snap.mode !== "edit" && createStubExams,
    });
    onClose();
  };

  const canResetBuiltIn =
    snap.mode === "edit" && snap.source && !snap.source.isCustom && snap.source.isOverridden;

  const heading =
    snap.mode === "edit"
      ? "Edit course & chapters"
      : snap.mode === "duplicate"
        ? "Duplicate course"
        : "Add mock exam course";

  const descriptionText =
    snap.mode === "edit"
      ? snap.source?.isCustom
        ? "Update this course's details, cover image, defaults, and chapter list."
        : "Override this built-in course's display details, cover, defaults, or chapters without breaking shipped question banks."
      : "Create a freshman mock exam course with default timing, cover art, and chapters. Remember to publish via Save changes.";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        aria-labelledby={titleId}
        className="flex max-h-[90vh] w-[calc(100vw-2rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl p-0"
      >
        <DialogHeader className="shrink-0 border-b border-border bg-card px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                <BookOpen className="size-4.5" />
              </span>
              <div className="space-y-0.5">
                <DialogTitle id={titleId} className="font-serif text-lg font-bold">
                  {heading}
                </DialogTitle>
                <DialogDescription className="text-xs leading-relaxed">
                  {descriptionText}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="mc-name" className="text-xs font-semibold">
                  Course name *
                </Label>
                <Input
                  ref={nameRef}
                  id="mc-name"
                  name="name"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Applied Mathematics I"
                  required
                  className="h-10"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mc-short" className="text-xs font-semibold">
                  Short label *
                </Label>
                <Input
                  id="mc-short"
                  name="short"
                  value={short}
                  onChange={(e) => {
                    setShortTouched(true);
                    setShort(e.target.value);
                  }}
                  placeholder="e.g. Applied Math"
                  maxLength={40}
                  required
                  className="h-10"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mc-code" className="text-xs font-semibold">
                  Course code
                </Label>
                <Input
                  id="mc-code"
                  name="courseCode"
                  value={code}
                  onChange={(e) => {
                    setCodeTouched(true);
                    setCode(e.target.value.toUpperCase());
                  }}
                  placeholder="e.g. MATH-101"
                  maxLength={32}
                  className="h-10 font-mono uppercase"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mc-category" className="text-xs font-semibold">
                  Stream
                </Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as MockCourseCategory)}
                >
                  <SelectTrigger id="mc-category" className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MOCK_COURSE_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="mc-duration" className="text-xs font-semibold">
                    Minutes / exam
                  </Label>
                  <Input
                    id="mc-duration"
                    type="number"
                    min={1}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    required
                    className="h-10 tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="mc-questions" className="text-xs font-semibold">
                    Qs / attempt
                  </Label>
                  <Input
                    id="mc-questions"
                    type="number"
                    min={1}
                    max={200}
                    value={questionsPerExam}
                    onChange={(e) => setQuestionsPerExam(e.target.value)}
                    required
                    className="h-10 tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="mc-desc" className="text-xs font-semibold">
                  Description (optional)
                </Label>
                <Textarea
                  id="mc-desc"
                  rows={2}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short course overview shown to students on the course page"
                  className="resize-y text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <ImageUploadField
                  name="coverUrl"
                  label="Cover image (optional)"
                  value={coverUrl}
                  onChange={setCoverUrl}
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hint="PNG, JPG, WebP, or GIF. Leave blank to use the generated course cover."
                />
              </div>
            </div>

            {/* Chapters Editor */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Chapters ({activeChapters.length})
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Rename, reorder, add, or remove chapters for this course.
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <Input
                  id="mc-new-chapter"
                  aria-label="New chapter title"
                  placeholder="Add chapter title (press Enter or click Add)…"
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addChapter();
                    }
                  }}
                  className="h-9 flex-1 text-sm"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addChapter}
                  disabled={!newChapterTitle.trim()}
                  className="h-9 gap-1 px-3 text-xs cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Add
                </Button>
              </div>

              {activeChapters.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-4 text-center text-xs text-muted-foreground">
                  No active chapters yet. Add one above or add chapters later from the exam form.
                </p>
              ) : (
                <ul className="space-y-2">
                  {activeChapters.map((ch, idx) => (
                    <li
                      key={ch.id}
                      className="flex items-center gap-2 rounded-xl border border-border bg-muted/25 px-2.5 py-2"
                    >
                      <span className="w-9 shrink-0 text-center font-mono text-xs font-semibold text-muted-foreground">
                        {idx + 1}
                      </span>
                      <Input
                        aria-label={`Chapter ${idx + 1} title`}
                        value={ch.title}
                        onChange={(e) => renameChapter(ch.id, e.target.value)}
                        className="h-8 flex-1 bg-background text-xs"
                      />
                      <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
                        {ch.id}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Move ${ch.title} up`}
                        disabled={idx === 0}
                        onClick={() => moveChapter(ch.id, -1)}
                        className="size-7 p-0"
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Move ${ch.title} down`}
                        disabled={idx === activeChapters.length - 1}
                        onClick={() => moveChapter(ch.id, 1)}
                        className="size-7 p-0"
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove ${ch.title}`}
                        onClick={() => removeChapter(ch.id)}
                        className="size-7 p-0 text-rose-600 hover:bg-rose-500/10 hover:text-rose-700"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              {removedChapters.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Hidden built-in chapters ({removedChapters.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {removedChapters.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => restoreChapter(ch.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200 cursor-pointer"
                      >
                        <Undo2 className="size-3" />
                        Restore {ch.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {snap.mode !== "edit" && activeChapters.length > 0 && (
                <label className="flex items-start gap-2.5 rounded-xl border border-sky-200/80 bg-sky-50/60 p-3 text-xs dark:border-sky-900 dark:bg-sky-950/30 cursor-pointer">
                  <Checkbox
                    checked={createStubExams}
                    onCheckedChange={(v) => setCreateStubExams(v === true)}
                    className="mt-0.5"
                  />
                  <span className="leading-relaxed">
                    <strong className="text-foreground">
                      Create draft exam entries for all {activeChapters.length} chapters
                    </strong>{" "}
                    <span className="text-muted-foreground">
                      — lets you immediately open each chapter and add or import questions.
                    </span>
                  </span>
                </label>
              )}
            </div>
          </div>

          <DialogFooter className="shrink-0 flex-col-reverse gap-2 border-t border-border bg-card px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              {canResetBuiltIn && snap.source && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onSave({
                      config: {
                        id: snap.source!.id,
                        name: snap.source!.name,
                        short: snap.source!.short,
                        category: snap.source!.category,
                        durationMinutes: snap.source!.durationMinutes,
                        questionsPerExam: snap.source!.questionsPerExam,
                        chapters: [],
                      },
                      createStubExams: false,
                      resetOverride: true,
                    });
                    onClose();
                  }}
                  className="gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RotateCcw className="size-3.5" />
                  Restore built-in defaults
                </Button>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" className="gap-1.5 cursor-pointer">
                {snap.mode === "edit" ? (
                  <>
                    <Save className="size-3.5" />
                    Save course
                  </>
                ) : (
                  <>
                    <Plus className="size-3.5" />
                    {snap.mode === "duplicate" ? "Create copy" : "Create course"}
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
