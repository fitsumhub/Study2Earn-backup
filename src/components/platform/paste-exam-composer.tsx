import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import {
  AlignLeft,
  CheckCircle2,
  Eye,
  FileText,
  Info,
  Loader2,
  Lock,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { ApiError, errorMessage, unwrap } from "@/lib/api/client";
import { getExamTaxonomyFn, submitExamFn } from "@/lib/api/exams.functions";
import {
  EXAM_LANGUAGES,
  EXAM_LANGUAGE_LABELS,
  EXAM_TYPES,
  EXAM_TYPE_LABELS,
  SEMESTERS,
  SEMESTER_LABELS,
  pick as pickLabel,
  type ExamLanguage,
  type ExamType,
  type Semester,
} from "@/lib/platform/constants";
import { countWords } from "@/lib/platform/text";
import type { ExamInputDto } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { requestAuth } from "./auth-dialog";
import { yearLabel } from "./cards";
import { ExamTextViewer } from "./exam-text-viewer";
import { AppLink } from "./ui";

const OTHER = "__other";

const selectCls =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-sky-900";

const EXAM_TEXT_TEMPLATE = `Part I — Multiple Choice
1. Write the first question here...
   A) Option A
   B) Option B
   C) Option C
   D) Option D

Part II — Short Answer
2. Write the second question here...`;

/** Reusable Question-Text + optional Answer-Text editor with live formatted preview. */
export function ExamTextFields({
  paperText,
  onPaperTextChange,
  answerText,
  onAnswerTextChange,
  error,
  showAnswerToggle = false,
  compact = false,
  showHelpers = false,
}: {
  paperText: string;
  onPaperTextChange: (next: string) => void;
  answerText: string;
  onAnswerTextChange: (next: string) => void;
  error?: string;
  showAnswerToggle?: boolean;
  compact?: boolean;
  showHelpers?: boolean;
}) {
  const { t } = useLang();
  const uid = useId();
  const [preview, setPreview] = useState(false);
  const [showAnswers, setShowAnswers] = useState(!!answerText.trim() || !showAnswerToggle);

  const trimmedLen = paperText.trim().length;
  const paperWords = useMemo(() => countWords(paperText), [paperText]);
  const paperLines = useMemo(
    () => (trimmedLen ? paperText.trim().split("\n").length : 0),
    [paperText, trimmedLen],
  );
  const estPages = useMemo(
    () => (paperWords > 0 ? Math.max(1, Math.ceil(paperWords / 260)) : 0),
    [paperWords],
  );

  const cleanSpacing = () => {
    const cleaned = paperText
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/g, ""))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    onPaperTextChange(cleaned);
    toast.success("Cleaned spacing and extra blank lines.");
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${uid}-paper-text`} className="block text-sm font-semibold">
            {t("submit.paperTextLabel")}
            <span className="ml-0.5 text-red-500" aria-hidden="true">
              {" "}
              *
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {trimmedLen > 0 && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t("exams.textStats", {
                  words: paperWords.toLocaleString(),
                  lines: paperLines.toLocaleString(),
                })}
                {estPages > 0 ? ` · ~${estPages}p` : ""}
              </span>
            )}
            {showHelpers && trimmedLen === 0 && (
              <button
                type="button"
                onClick={() => onPaperTextChange(EXAM_TEXT_TEMPLATE)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Sparkles className="size-3.5 text-sky-600" />
                {t("submit.insertTemplate")}
              </button>
            )}
            {showHelpers && trimmedLen > 0 && !preview && (
              <>
                <button
                  type="button"
                  onClick={cleanSpacing}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  {t("submit.cleanLines")}
                </button>
                <button
                  type="button"
                  onClick={() => onPaperTextChange("")}
                  aria-label="Clear exam text"
                  className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs text-slate-400 transition hover:text-red-600"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setPreview((v) => !v)}
              disabled={!trimmedLen}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-700 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {preview ? <FileText className="size-3.5" /> : <Eye className="size-3.5" />}
              {preview ? t("submit.editText") : t("submit.previewText")}
            </button>
          </div>
        </div>

        {preview && trimmedLen > 0 ? (
          <ExamTextViewer text={paperText} title={t("submit.paperTextLabel")} />
        ) : (
          <Textarea
            id={`${uid}-paper-text`}
            value={paperText}
            onChange={(e) => onPaperTextChange(e.target.value.slice(0, 120_000))}
            rows={compact ? 7 : 10}
            maxLength={120_000}
            placeholder={t("submit.paperTextPlaceholder")}
            aria-invalid={!!error}
            className="rounded-xl font-sans text-sm leading-relaxed"
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {error ? (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("submit.paperTextHint")}
            </p>
          )}
          {showHelpers && trimmedLen > 0 && trimmedLen < 40 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              {t("submit.charsMin", { n: trimmedLen })}
            </span>
          )}
        </div>
      </div>

      {showAnswerToggle && !showAnswers ? (
        <button
          type="button"
          onClick={() => setShowAnswers(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
        >
          <Plus className="size-3.5" /> {t("submit.answerTextLabel")}
        </button>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${uid}-answer-text`} className="block text-sm font-semibold">
              {t("submit.answerTextLabel")}
            </label>
            {showAnswerToggle && !answerText.trim() && (
              <button
                type="button"
                onClick={() => setShowAnswers(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Textarea
            id={`${uid}-answer-text`}
            value={answerText}
            onChange={(e) => onAnswerTextChange(e.target.value.slice(0, 60_000))}
            rows={compact ? 4 : 5}
            maxLength={60_000}
            placeholder={t("submit.answerTextPlaceholder")}
            className="rounded-xl font-sans text-sm leading-relaxed"
          />
        </div>
      )}
    </div>
  );
}

/**
 * In-page drawer/panel rendered directly inside `/blog?tab=papers` so students and staff
 * can paste exam text + optional answers without leaving the Past Exam Papers hub.
 */
export function PasteExamComposer({ onClose }: { onClose: () => void }) {
  const { lang, t, text } = useLang();
  const { user, can } = usePlatformSession();
  const router = useRouter();
  const qc = useQueryClient();
  const uid = useId();
  const manager = can("exam.manage");

  const taxonomy = useQuery({
    queryKey: ["platform", "exam-taxonomy"],
    staleTime: 5 * 60_000,
    queryFn: () => unwrap(getExamTaxonomyFn()),
  });

  const [paperText, setPaperText] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [university, setUniversity] = useState("");
  const [proposedUniversity, setProposedUniversity] = useState("");
  const [courseId, setCourseId] = useState<string | null>(null);
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [year, setYear] = useState("");
  const [semester, setSemester] = useState<Semester>("1");
  const [examType, setExamType] = useState<ExamType>("final");
  const [language, setLanguage] = useState<ExamLanguage>("en");
  const [uploaderName, setUploaderName] = useState("");
  const [rights, setRights] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ slug: string; title: string } | null>(null);
  const [done, setDone] = useState<{ slug: string; title: string; status: string } | null>(null);

  useEffect(() => {
    if (user && !uploaderName) {
      setUploaderName(user.name.split(/\s+/)[0] ?? "");
    }
  }, [user, uploaderName]);

  const tax = taxonomy.data;
  const years = useMemo(() => {
    if (!tax) return [];
    const out: number[] = [];
    for (let y = tax.yearMax; y >= tax.yearMin; y--) out.push(y);
    return out;
  }, [tax]);

  const courseSuggestions = useMemo(() => {
    if (!tax) return [];
    const q = courseName.trim().toLowerCase();
    if (!q) return [];
    return tax.courses
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.code ?? "").toLowerCase().includes(q) ||
          (c.nameAm ?? "").includes(q),
      )
      .slice(0, 5);
  }, [tax, courseName]);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    if (!user) {
      void requestAuth(t("submit.signInBody"));
      return;
    }
    setErrorMsg(null);
    setDuplicate(null);

    if (paperText.trim().length < 40) {
      setErrorMsg(t("submit.errPaperText"));
      return;
    }
    if (!university || (university === OTHER && !proposedUniversity.trim())) {
      setErrorMsg(t("submit.errUniversity"));
      return;
    }
    if (courseName.trim().length < 2) {
      setErrorMsg(t("submit.errCourse"));
      return;
    }
    if (!year) {
      setErrorMsg(t("submit.errYear"));
      return;
    }
    if (!rights) {
      setErrorMsg(t("submit.errRights"));
      return;
    }

    const dto: ExamInputDto = {
      fileId: null,
      paperText: paperText.trim(),
      answerText: answerText.trim() || null,
      universityId: university !== OTHER ? university : null,
      proposedUniversity: university === OTHER ? proposedUniversity.trim() : null,
      courseId,
      courseName: courseName.trim(),
      courseCode: courseCode.trim() || null,
      yearStart: Number(year),
      semester,
      examType,
      language,
      uploaderName: uploaderName.trim() || null,
    };

    setBusy(true);
    try {
      const res = await unwrap(submitExamFn({ data: dto }));
      setDone({ slug: res.slug, title: res.title, status: res.status });
      toast.success(res.status === "verified" ? t("submit.doneStaff") : t("submit.doneTitle"));
      await qc.invalidateQueries({
        queryKey: ["platform"],
        predicate: (q) => q.queryKey[1] !== "session",
      });
      await router.invalidate();
    } catch (err) {
      if (err instanceof ApiError && err.code === "duplicate_exam" && err.data?.slug) {
        setDuplicate({ slug: String(err.data.slug), title: String(err.data.title ?? "") });
      } else {
        setErrorMsg(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const resetForAnother = () => {
    setDone(null);
    setDuplicate(null);
    setErrorMsg(null);
    setPaperText("");
    setAnswerText("");
  };

  return (
    <section
      aria-labelledby={`${uid}-h`}
      className="rounded-3xl border border-violet-200/90 bg-gradient-to-br from-violet-50/60 via-white to-sky-50/50 p-5 shadow-sm dark:border-violet-900/50 dark:from-violet-950/20 dark:via-slate-900 dark:to-sky-950/20 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-600 text-white shadow-xs">
            <AlignLeft className="size-5" />
          </span>
          <div>
            <h2 id={`${uid}-h`} className="font-serif text-lg font-bold sm:text-xl">
              {t("exams.pasteTitle")}
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              {t("exams.pasteSubtitle")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("exams.pasteClose")}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <X className="size-3.5" /> {t("exams.pasteClose")}
        </button>
      </div>

      {done ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6 text-center dark:border-emerald-900/50 dark:bg-emerald-950/25">
          <CheckCircle2 className="mx-auto mb-2 size-9 text-emerald-600" />
          <h3 className="font-serif text-xl font-bold">{t("submit.doneTitle")}</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-700 dark:text-slate-300">
            {done.status === "verified" ? t("submit.doneStaff") : t("submit.doneBody")}
          </p>
          <p className="mt-2 text-sm font-semibold">{done.title}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <AppLink
              href={`/past-exams/${done.slug}`}
              className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              {done.status === "verified" ? t("exams.viewPaper") : t("exams.preview")}
            </AppLink>
            <AppLink
              href="/past-exams/mine"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              {t("exams.mine")}
            </AppLink>
            <Button type="button" size="sm" variant="ghost" onClick={resetForAnother}>
              {t("submit.another")}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-sm dark:border-sky-900/60 dark:bg-sky-950/30">
              <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <Lock className="size-4 shrink-0 text-sky-600" />
                {t("submit.signInBody")}
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => void requestAuth(t("submit.signInBody"))}
              >
                {t("common.signIn")}
              </Button>
            </div>
          )}

          {duplicate && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
            >
              <div className="flex items-center gap-2">
                <Info className="size-4 shrink-0" />
                <span>
                  {t("submit.duplicateTitle")}: <strong>{duplicate.title}</strong>
                </span>
              </div>
              <AppLink
                href={`/past-exams/${duplicate.slug}`}
                className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold shadow-sm dark:bg-slate-900"
              >
                {t("submit.duplicateOpen")}
              </AppLink>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
            >
              {errorMsg}
            </p>
          )}

          <ExamTextFields
            compact
            showAnswerToggle
            paperText={paperText}
            onPaperTextChange={setPaperText}
            answerText={answerText}
            onAnswerTextChange={setAnswerText}
          />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor={`${uid}-uni`} className="block text-xs font-semibold">
                {t("submit.universityLabel")} *
              </label>
              <select
                id={`${uid}-uni`}
                className={selectCls}
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
              >
                <option value="">{t("submit.pickUniversity")}</option>
                {(tax?.universities ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {text(u.name, u.nameAm)}
                  </option>
                ))}
                <option value={OTHER}>{t("submit.notListed")}</option>
              </select>
            </div>

            {university === OTHER && (
              <div className="space-y-1">
                <label htmlFor={`${uid}-uni-other`} className="block text-xs font-semibold">
                  {t("submit.typeUniversity")} *
                </label>
                <Input
                  id={`${uid}-uni-other`}
                  value={proposedUniversity}
                  onChange={(e) => setProposedUniversity(e.target.value)}
                  maxLength={200}
                  className="h-10 rounded-xl"
                />
              </div>
            )}

            <div className="relative space-y-1">
              <label htmlFor={`${uid}-crs`} className="block text-xs font-semibold">
                {t("submit.courseLabel")} *
              </label>
              <Input
                id={`${uid}-crs`}
                value={courseName}
                onChange={(e) => {
                  setCourseId(null);
                  setCourseName(e.target.value);
                }}
                placeholder={t("submit.coursePlaceholder")}
                maxLength={200}
                className="h-10 rounded-xl"
              />
              {!courseId && courseSuggestions.length > 0 && (
                <ul className="mt-1 flex flex-wrap gap-1">
                  {courseSuggestions.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setCourseId(c.id);
                          setCourseName(c.name);
                          setCourseCode(c.code ?? "");
                        }}
                        className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 hover:border-sky-400 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
                      >
                        {c.code ? `${c.code} · ` : ""}
                        {text(c.name, c.nameAm)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {!courseId && (
              <div className="space-y-1">
                <label htmlFor={`${uid}-code`} className="block text-xs font-semibold">
                  {t("submit.courseCode")}
                </label>
                <Input
                  id={`${uid}-code`}
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="MATH 101"
                  maxLength={60}
                  className="h-10 rounded-xl"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor={`${uid}-yr`} className="block text-xs font-semibold">
                {t("submit.yearLabel")} *
              </label>
              <select
                id={`${uid}-yr`}
                className={selectCls}
                value={year}
                onChange={(e) => setYear(e.target.value)}
              >
                <option value="">{t("submit.pickYear")}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {yearLabel(y, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${uid}-type`} className="block text-xs font-semibold">
                {t("submit.typeLabel")}
              </label>
              <select
                id={`${uid}-type`}
                className={selectCls}
                value={examType}
                onChange={(e) => setExamType(e.target.value as ExamType)}
              >
                {EXAM_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {pickLabel(EXAM_TYPE_LABELS[x], lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${uid}-sem`} className="block text-xs font-semibold">
                {t("submit.semesterLabel")}
              </label>
              <select
                id={`${uid}-sem`}
                className={selectCls}
                value={semester}
                onChange={(e) => setSemester(e.target.value as Semester)}
              >
                {SEMESTERS.map((s) => (
                  <option key={s} value={s}>
                    {pickLabel(SEMESTER_LABELS[s], lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${uid}-lang`} className="block text-xs font-semibold">
                {t("submit.languageLabel")}
              </label>
              <select
                id={`${uid}-lang`}
                className={selectCls}
                value={language}
                onChange={(e) => setLanguage(e.target.value as ExamLanguage)}
              >
                {EXAM_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {pickLabel(EXAM_LANGUAGE_LABELS[l], lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <label
              htmlFor={`${uid}-rights`}
              className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300"
            >
              <input
                id={`${uid}-rights`}
                name="rights"
                type="checkbox"
                checked={rights}
                onChange={(e) => setRights(e.target.checked)}
                className="mt-0.5 size-4 accent-sky-600"
              />
              <span>{t("submit.rights")}</span>
            </label>

            <div className="flex shrink-0 items-center gap-2">
              <AppLink
                href="/past-exams/submit?mode=text"
                className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
              >
                Full form →
              </AppLink>
              <Button type="submit" disabled={busy} className="gap-1.5 rounded-xl">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {busy ? t("submit.saving") : manager ? t("submit.sendStaff") : t("submit.send")}
              </Button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
