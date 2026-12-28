/**
 * Dialog to add a new Exit Exam degree program (from scratch or quick-filled from any of the
 * 63 planned Ethiopian MoE catalog entries) or edit an existing staged draft.
 *
 * UX highlights:
 * - Sticky header and sticky footer; only the form body scrolls, with the scrollbar clipped inside
 *   the dialog's rounded corners (`overflow-hidden rounded-2xl`).
 * - Close button has a 40x40px click target (via `DialogContent` in `ui/dialog.tsx`).
 * - Compact preview strip (56px high) stays hidden until a program name is entered.
 * - Defaults: 45 min / 20 questions (matches all 40 current Exit Exam sittings).
 * - Cover image upload alongside URL field (`ImageUploadField`).
 * - Interactive tag chips for competency areas (Enter / comma to add, × or Backspace to remove).
 * - Local-draft warning sits directly above the sticky "Save local draft" action button.
 */
import { GraduationCap, Info, Loader2, Plus, Search, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";

import { ImageUploadField } from "@/components/admin/forms/media-upload";
import { Button } from "@/components/ui/button";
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
import {
  EXIT_EXAM_CATEGORIES,
  type ExitExamCategory,
  type ExitProgramCatalogEntry,
} from "@/lib/exit-exam-blueprints";
import {
  buildProgramId,
  getAvailableCatalogToPromote,
  suggestProgramCode,
  validateProgramCodeUnique,
  type CustomExitProgram,
  type CustomExitProgramInput,
} from "@/lib/exit-programs-store";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { isLocalFileUrl, resolveMediaUrl } from "@/lib/media-store";
import { cn } from "@/lib/utils";

const DEGREE_OPTIONS = ["BSc", "BA", "LL.B", "BPharm", "BEd", "BArch", "MD", "DVM"] as const;
const TRACK_OPTIONS = ["Natural Science", "Social Science", "Common"] as const;
const DEFAULT_DURATION_MINUTES = 45;
const DEFAULT_QUESTIONS_PER_EXAM = 20;
const FORM_ID = "add-exit-program-form";

function CompetencyTagInput({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  const addTokens = (raw: string) => {
    const incoming = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    const seen = new Set(tags.map((t) => t.toLowerCase()));
    const next = [...tags];
    for (const item of incoming) {
      if (!seen.has(item.toLowerCase())) {
        seen.add(item.toLowerCase());
        next.push(item);
      }
    }
    onChange(next);
    setDraft("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTokens(draft);
    } else if (e.key === "Backspace" && draft.length === 0 && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  const removeTag = (target: string) => {
    onChange(tags.filter((t) => t !== target));
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        <Input
          id="exit-prog-areas"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) addTokens(draft);
          }}
          placeholder="Type a competency and press Enter…"
          className="h-9 rounded-lg text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => addTokens(draft)}
          disabled={!draft.trim()}
          className="h-9 shrink-0 rounded-lg px-3 text-xs font-semibold cursor-pointer"
        >
          Add
        </Button>
      </div>

      {tags.length > 0 && (
        <div
          className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-900/60"
          aria-label="Core competency tags"
        >
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white pl-2.5 pr-1 py-0.5 text-xs font-medium text-slate-800 shadow-2xs dark:border-sky-800 dark:bg-slate-800 dark:text-slate-100"
            >
              <span>{tag}</span>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => removeTag(tag)}
                className="grid size-5 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function buildDuplicateCode(sourceCode: string, existingPrograms: CustomExitProgram[]): string {
  const base = sourceCode
    .trim()
    .toUpperCase()
    .replace(/-EXIT$/i, "")
    .replace(/-COPY(?:-\d+)?$/i, "");
  let candidate = `${base}-COPY`;
  let n = 2;
  while (validateProgramCodeUnique(candidate, existingPrograms)) {
    candidate = `${base}-COPY-${n}`;
    n += 1;
  }
  return candidate;
}

export function AddExitProgramDialog({
  open,
  editingProgram,
  duplicateFrom,
  prefillEntry,
  existingPrograms,
  onClose,
  onSave,
}: {
  open: boolean;
  editingProgram?: CustomExitProgram | null;
  duplicateFrom?: CustomExitProgram | null;
  prefillEntry?: ExitProgramCatalogEntry | null;
  existingPrograms: CustomExitProgram[];
  onClose: () => void;
  onSave: (input: CustomExitProgramInput, editingId?: string) => void | Promise<void>;
}) {
  const isEdit = Boolean(editingProgram);
  const isDuplicate = Boolean(!editingProgram && duplicateFrom);
  const [saving, setSaving] = useState(false);

  const [catalogSearch, setCatalogSearch] = useState("");
  const [showCatalogPicker, setShowCatalogPicker] = useState(false);

  const [degree, setDegree] = useState("BSc");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [category, setCategory] = useState<ExitExamCategory>("Computing");
  const [track, setTrack] = useState<"Natural Science" | "Social Science" | "Common">(
    "Natural Science",
  );
  const [durationMinutes, setDurationMinutes] = useState(String(DEFAULT_DURATION_MINUTES));
  const [questionsPerExam, setQuestionsPerExam] = useState(String(DEFAULT_QUESTIONS_PER_EXAM));
  const [coreAreas, setCoreAreas] = useState<string[]>([]);
  const [coverUrl, setCoverUrl] = useState("");
  const [catalogCode, setCatalogCode] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCatalogSearch("");
    setShowCatalogPicker(false);

    if (editingProgram) {
      setDegree(editingProgram.degree);
      setName(editingProgram.name);
      setCode(editingProgram.code);
      setCodeTouched(true);
      setCategory(editingProgram.category);
      setTrack(editingProgram.track);
      setDurationMinutes(String(editingProgram.durationMinutes));
      setQuestionsPerExam(String(editingProgram.questionsPerExam));
      setCoreAreas([...editingProgram.coreAreas]);
      setCoverUrl(editingProgram.coverUrl ?? "");
      setCatalogCode(editingProgram.catalogCode);
    } else if (duplicateFrom) {
      setDegree(duplicateFrom.degree);
      setName(`${duplicateFrom.name} Copy`);
      setCode(buildDuplicateCode(duplicateFrom.code, existingPrograms));
      setCodeTouched(true);
      setCategory(duplicateFrom.category);
      setTrack(duplicateFrom.track);
      setDurationMinutes(String(duplicateFrom.durationMinutes));
      setQuestionsPerExam(String(duplicateFrom.questionsPerExam));
      setCoreAreas([...duplicateFrom.coreAreas]);
      setCoverUrl(duplicateFrom.coverUrl ?? "");
      setCatalogCode(undefined);
    } else if (prefillEntry) {
      setDegree(prefillEntry.degree);
      setName(prefillEntry.name);
      setCode(prefillEntry.code);
      setCodeTouched(true);
      setCategory(prefillEntry.category);
      setTrack(prefillEntry.track);
      setDurationMinutes(String(DEFAULT_DURATION_MINUTES));
      setQuestionsPerExam(String(DEFAULT_QUESTIONS_PER_EXAM));
      setCoreAreas([...prefillEntry.coreAreas]);
      setCoverUrl("");
      setCatalogCode(prefillEntry.code);
    } else {
      setDegree("BSc");
      setName("");
      setCode("");
      setCodeTouched(false);
      setCategory("Computing");
      setTrack("Natural Science");
      setDurationMinutes(String(DEFAULT_DURATION_MINUTES));
      setQuestionsPerExam(String(DEFAULT_QUESTIONS_PER_EXAM));
      setCoreAreas([]);
      setCoverUrl("");
      setCatalogCode(undefined);
    }
  }, [open, editingProgram, duplicateFrom, prefillEntry, existingPrograms]);

  const promotable = useMemo(
    () => getAvailableCatalogToPromote(existingPrograms),
    [existingPrograms],
  );

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const pool = q
      ? promotable.filter((p) =>
          [p.code, p.name, p.degree, p.category, ...p.coreAreas]
            .join(" ")
            .toLowerCase()
            .includes(q),
        )
      : promotable;
    return pool.slice(0, 18);
  }, [promotable, catalogSearch]);

  const applyCatalogEntry = (entry: ExitProgramCatalogEntry) => {
    setDegree(entry.degree);
    setName(entry.name);
    setCode(entry.code);
    setCodeTouched(true);
    setCategory(entry.category);
    setTrack(entry.track);
    setCoreAreas([...entry.coreAreas]);
    setCatalogCode(entry.code);
    setShowCatalogPicker(false);
    setError(null);
  };

  const handleNameChange = (next: string) => {
    setName(next);
    setError(null);
    if (!codeTouched && !isEdit) {
      setCode(next.trim() ? suggestProgramCode(next) : "");
    }
  };

  const hasName = name.trim().length > 0;
  const previewId = editingProgram?.id ?? buildProgramId(code || name || "program");
  const previewName = `${degree} ${name.trim()}`.trim();
  const previewCode = code.trim().toUpperCase() || "NEW-EXIT";
  const previewStyle = getExamThumbnail(previewId);
  const previewCoverSrc = resolveMediaUrl(coverUrl.trim() || undefined);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanName) {
      setError("Enter a program name.");
      return;
    }
    const codeErr = validateProgramCodeUnique(cleanCode, existingPrograms, editingProgram?.id);
    if (codeErr) {
      setError(codeErr);
      return;
    }
    const dur = Math.round(Number(durationMinutes));
    if (!Number.isFinite(dur) || dur < 5 || dur > 300) {
      setError("Duration must be between 5 and 300 minutes.");
      return;
    }
    const qCount = Math.round(Number(questionsPerExam));
    if (!Number.isFinite(qCount) || qCount < 1 || qCount > 200) {
      setError("Questions per sitting must be between 1 and 200.");
      return;
    }
    const safeCover = coverUrl.trim();
    if (
      safeCover &&
      !isLocalFileUrl(safeCover) &&
      !/^(https?:\/\/|\/|data:image\/)/i.test(safeCover)
    ) {
      setError("Cover image URL must start with https://, http://, /, or be an uploaded image.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          id: editingProgram?.id,
          degree: degree.trim() || "BSc",
          name: cleanName,
          code: cleanCode,
          category,
          track,
          durationMinutes: dur,
          questionsPerExam: qCount,
          coreAreas,
          coverUrl: safeCover || undefined,
          catalogCode,
        },
        editingProgram?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save program draft.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="flex max-h-[min(90vh,760px)] w-[calc(100%-1.5rem)] max-w-xl flex-col gap-0 overflow-hidden rounded-2xl p-0">
        {/* Sticky Header */}
        <DialogHeader className="shrink-0 border-b border-border bg-background px-5 py-4 pr-14 text-left sm:px-6">
          <DialogTitle className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
            <GraduationCap className="size-5 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>
              {isEdit
                ? "Edit Exit Exam Program"
                : isDuplicate
                  ? "Duplicate Exit Exam Program"
                  : "Add Exit Exam Program"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {isEdit
              ? "Update this unpublished database draft program."
              : isDuplicate && duplicateFrom
                ? `Creates a new unpublished database draft copied from ${duplicateFrom.degree} ${duplicateFrom.name}.`
                : "Quick-fill from Ethiopia's MoE catalog or enter a custom degree program."}
          </DialogDescription>
        </DialogHeader>

        {/* Scrollable Form Body (scrollbar clipped inside dialog rounded corners) */}
        <form
          id={FORM_ID}
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6"
        >
          {/* Compact Preview Banner (<= 64px, hidden until a name is entered) */}
          {hasName && (
            <div
              className={cn(
                "relative h-14 overflow-hidden rounded-xl border border-slate-200/90 bg-gradient-to-br shadow-2xs dark:border-slate-800",
                previewStyle.gradient,
              )}
            >
              {previewCoverSrc && (
                <>
                  <img
                    src={previewCoverSrc}
                    alt=""
                    className="absolute inset-0 size-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/70" />
                </>
              )}
              <div className="relative z-10 flex h-full items-center justify-between gap-2 px-3.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-900 shadow-xs">
                    {category}
                  </span>
                  <span className="truncate font-serif text-sm font-bold text-white drop-shadow-xs">
                    {previewName}
                  </span>
                </div>
                <span className="shrink-0 rounded-md bg-black/65 px-2 py-0.5 font-mono text-xs font-semibold text-white backdrop-blur-sm">
                  {previewCode}
                </span>
              </div>
            </div>
          )}

          {/* Quick-Fill from Planned MoE Catalog */}
          {!isEdit && !isDuplicate && promotable.length > 0 && (
            <div className="space-y-2 rounded-xl border border-sky-200/80 bg-sky-50/50 p-3 dark:border-sky-900/60 dark:bg-sky-950/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900 dark:text-sky-200">
                  <Sparkles className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                  Quick-fill from MoE catalog ({promotable.length} planned)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowCatalogPicker((v) => !v)}
                  className="h-8 rounded-lg border-sky-200 bg-white px-3 text-xs font-semibold text-sky-700 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300 cursor-pointer"
                >
                  {showCatalogPicker ? "Hide list" : "Browse catalog"}
                </Button>
              </div>

              {showCatalogPicker && (
                <div className="space-y-2 pt-1">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      type="search"
                      placeholder="Filter e.g. Civil, Pharmacy, IT, Economics…"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      className="h-9 rounded-lg bg-white pl-8 pr-8 text-xs dark:bg-slate-900"
                    />
                    {catalogSearch && (
                      <button
                        type="button"
                        onClick={() => setCatalogSearch("")}
                        className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="Clear catalog search"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid max-h-44 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredCatalog.length === 0 ? (
                      <p className="col-span-full py-3 text-center text-xs text-slate-500">
                        No planned MoE programs match &ldquo;{catalogSearch}&rdquo;.
                      </p>
                    ) : (
                      filteredCatalog.map((entry) => (
                        <button
                          key={entry.code}
                          type="button"
                          onClick={() => applyCatalogEntry(entry)}
                          className="flex flex-col items-start rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-sky-400 hover:bg-sky-50/70 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-sky-500 cursor-pointer"
                        >
                          <span className="line-clamp-1 text-xs font-semibold text-slate-900 dark:text-white">
                            {entry.degree} {entry.name}
                          </span>
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {entry.code} · {entry.category}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Degree, Name, Code */}
          <div className="grid gap-3 sm:grid-cols-[5.5rem_1fr_8.5rem]">
            <div className="space-y-1.5">
              <Label htmlFor="exit-prog-degree" className="text-xs font-semibold">
                Degree
              </Label>
              <Select value={degree} onValueChange={setDegree}>
                <SelectTrigger id="exit-prog-degree" className="h-9 rounded-lg text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEGREE_OPTIONS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exit-prog-name" className="text-xs font-semibold">
                Program name *
              </Label>
              <Input
                id="exit-prog-name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Information Technology"
                className="h-9 rounded-lg text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exit-prog-code" className="text-xs font-semibold">
                Code *
              </Label>
              <Input
                id="exit-prog-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  setCodeTouched(true);
                  setError(null);
                }}
                placeholder="IT-EXIT"
                className="h-9 rounded-lg font-mono text-xs uppercase"
              />
            </div>
          </div>

          {/* Academic Field + Track */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exit-prog-category" className="text-xs font-semibold">
                Academic field
              </Label>
              <Select value={category} onValueChange={(v) => setCategory(v as ExitExamCategory)}>
                <SelectTrigger id="exit-prog-category" className="h-9 rounded-lg text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXIT_EXAM_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exit-prog-track" className="text-xs font-semibold">
                Stream / track
              </Label>
              <Select
                value={track}
                onValueChange={(v) => setTrack(v as (typeof TRACK_OPTIONS)[number])}
              >
                <SelectTrigger id="exit-prog-track" className="h-9 rounded-lg text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TRACK_OPTIONS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Defaults: 45 min / 20 questions */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exit-prog-duration" className="text-xs font-semibold">
                Default duration (min)
              </Label>
              <Input
                id="exit-prog-duration"
                type="number"
                min={5}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="h-9 rounded-lg text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exit-prog-questions" className="text-xs font-semibold">
                Questions per sitting
              </Label>
              <Input
                id="exit-prog-questions"
                type="number"
                min={1}
                max={200}
                value={questionsPerExam}
                onChange={(e) => setQuestionsPerExam(e.target.value)}
                className="h-9 rounded-lg text-xs tabular-nums"
              />
            </div>
          </div>

          {/* Core Competency Tag Chips */}
          <div className="space-y-1.5">
            <Label htmlFor="exit-prog-areas" className="text-xs font-semibold">
              Core competencies
            </Label>
            <CompetencyTagInput tags={coreAreas} onChange={setCoreAreas} />
          </div>

          {/* Cover Image Upload alongside URL field */}
          <ImageUploadField
            label="Cover image (optional)"
            value={coverUrl}
            onChange={(val) => {
              setCoverUrl(val);
              setError(null);
            }}
            hint="Paste an image URL or upload from your device (auto-resized)."
          />

          {error && (
            <p
              role="alert"
              className={cn(
                "rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300",
              )}
            >
              {error}
            </p>
          )}
        </form>

        {/* Sticky Footer with DB Unpublished Draft Notice Directly Above Action Button */}
        <div className="shrink-0 space-y-2.5 border-t border-border bg-muted/30 px-5 py-3.5 sm:px-6 dark:bg-slate-900/95">
          <div
            role="note"
            className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-xs text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-200"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>
              <strong>Saved as unpublished draft:</strong> stored in the database and hidden from
              students until sittings are added and published.
            </span>
          </div>

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
              className="h-9 rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              disabled={saving}
              className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 text-xs font-bold text-white hover:from-sky-700 hover:to-blue-700 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Plus className="size-3.5" />
                  {isEdit ? "Save draft changes" : "Save draft"}
                </>
              )}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
