import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlignLeft,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
  UploadCloud,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import {
  getExamForEditFn,
  getExamTaxonomyFn,
  submitExamFn,
  updateExamFn,
} from "@/lib/api/exams.functions";
import { ApiError, errorMessage, unwrap } from "@/lib/api/client";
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
import type { ExamEditorDto, ExamInputDto, ExamTaxonomyDto } from "@/lib/platform/types";
import { buildSeoHead } from "@/lib/seo-metadata";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requestAuth } from "@/components/platform/auth-dialog";
import { BlogHero } from "@/components/platform/blog-parts";
import { yearLabel } from "@/components/platform/cards";
import { ExamFileSlot, type ExamSlotFile } from "@/components/platform/exam-file-slot";
import { ExamTextFields } from "@/components/platform/paste-exam-composer";
import { AppLink, Container, ErrorState, PageShell, Skeleton } from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { cn } from "@/lib/utils";

type Search = { edit?: string; mode?: "files" | "text" };

export const Route = createFileRoute("/past-exams/submit")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    edit: typeof s.edit === "string" && /^[0-9a-f-]{36}$/i.test(s.edit) ? s.edit : undefined,
    mode: s.mode === "text" || s.mode === "files" ? s.mode : undefined,
  }),
  head: () =>
    buildSeoHead({
      title: "Share a Past Exam | Study2Earn",
      description: "Upload a past exam paper to help other Ethiopian university students.",
      path: "/past-exams/submit",
      noindex: true,
    }),
  component: SubmitPage,
});

// ── Form model ──────────────────────────────────────────────────────────────

const OTHER = "__other";

type FileSlot = ExamSlotFile;

type FormState = {
  inputMode: "files" | "text";
  paper: FileSlot | null;
  answer: FileSlot | null;
  paperText: string;
  answerText: string;
  university: string; // "" | university id | OTHER
  proposedUniversity: string;
  faculty: string;
  department: string; // "" | department id | OTHER
  proposedDepartment: string;
  courseId: string | null;
  courseName: string;
  courseCode: string;
  year: string;
  semester: Semester;
  examType: ExamType;
  language: ExamLanguage;
  description: string;
  uploaderName: string;
  note: string;
  rights: boolean;
};

const emptyForm = (initialMode: "files" | "text" = "files"): FormState => ({
  inputMode: initialMode,
  paper: null,
  answer: null,
  paperText: "",
  answerText: "",
  university: "",
  proposedUniversity: "",
  faculty: "",
  department: "",
  proposedDepartment: "",
  courseId: null,
  courseName: "",
  courseCode: "",
  year: "",
  semester: "1",
  examType: "final",
  language: "en",
  description: "",
  uploaderName: "",
  note: "",
  rights: false,
});

const slotOf = (
  f: ExamEditorDto["file"],
  extras?: ExamEditorDto["extraFiles"],
): FileSlot | null => {
  if (!f) return null;
  const ex = extras ?? [];
  const totalSize = f.size + ex.reduce((sum, x) => sum + x.size, 0);
  const isImg = f.kind === "image" || ex.length > 0;
  return {
    id: f.id,
    url: f.url,
    kind: f.kind ?? (isImg ? "image" : "pdf"),
    name: isImg && ex.length > 0 ? `${1 + ex.length} exam photos` : f.name,
    size: totalSize,
    pageCount: isImg ? 1 + ex.length : f.pageCount,
    extraFiles: ex.map((x) => ({ id: x.id, url: x.url, name: x.name, size: x.size })),
  };
};

function formFromEditor(x: ExamEditorDto): FormState {
  return {
    inputMode: !x.file && x.paperText ? "text" : "files",
    paper: slotOf(x.file, x.extraFiles),
    answer: slotOf(x.answerFile, x.answerExtraFiles),
    paperText: x.paperText ?? "",
    answerText: x.answerText ?? "",
    university: x.universityId ?? (x.submission?.proposedUniversity ? OTHER : ""),
    proposedUniversity: x.submission?.proposedUniversity ?? "",
    faculty: x.facultyId ?? "",
    department: x.departmentId ?? (x.submission?.proposedDepartment ? OTHER : ""),
    proposedDepartment: x.submission?.proposedDepartment ?? "",
    courseId: x.courseId,
    courseName: x.courseName,
    courseCode: x.courseCode ?? "",
    year: String(x.yearStart),
    semester: x.semester,
    examType: x.examType,
    language: x.language,
    description: x.description ?? "",
    uploaderName: x.uploaderName ?? "",
    note: x.submission?.note ?? "",
    rights: true,
  };
}

type Errors = Partial<Record<"paper" | "university" | "course" | "year" | "rights", string>>;

const inputCls =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-sky-900";

function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
        {required && (
          <span className="ml-0.5 text-red-500" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <h2 className="mb-4 flex items-center gap-3 font-serif text-lg font-bold">
        <span className="grid size-7 place-items-center rounded-full bg-sky-600 text-sm text-white">
          {n}
        </span>
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

// ── Course picker ───────────────────────────────────────────────────────────

type CourseValue = { courseId: string | null; courseName: string; courseCode: string };

function CourseField({
  taxonomy,
  departmentId,
  value,
  onChange,
  error,
}: {
  taxonomy: ExamTaxonomyDto;
  departmentId: string;
  value: CourseValue;
  onChange: (v: CourseValue) => void;
  error?: string;
}) {
  const { t, text } = useLang();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);

  const suggestions = useMemo(() => {
    const q = value.courseName.trim().toLowerCase();
    const inDept = (c: ExamTaxonomyDto["courses"][number]) =>
      departmentId && c.departmentId === departmentId ? 0 : 1;
    return taxonomy.courses
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.code ?? "").toLowerCase().includes(q) ||
          (c.nameAm ?? "").includes(q),
      )
      .sort((a, b) => inDept(a) - inDept(b) || a.name.localeCompare(b.name))
      .slice(0, 6);
  }, [taxonomy.courses, value.courseName, departmentId]);

  const choose = (c: ExamTaxonomyDto["courses"][number]) => {
    onChange({ courseId: c.id, courseName: c.name, courseCode: c.code ?? "" });
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || !suggestions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => (h + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => (h - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(suggestions[hi]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const typed = value.courseName.trim();
  const exactExisting = !!value.courseId;

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
      <Field
        label={t("submit.courseLabel")}
        htmlFor={id}
        required
        error={error}
        className="relative"
      >
        <Input
          id={id}
          value={value.courseName}
          onChange={(e) => {
            onChange({
              courseId: null,
              courseName: e.target.value,
              courseCode: value.courseId ? "" : value.courseCode,
            });
            setHi(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKey}
          placeholder={t("submit.coursePlaceholder")}
          maxLength={200}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          className="h-11 rounded-xl"
        />
        {exactExisting && (
          <span className="absolute right-3 top-[2.35rem] inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
            <CheckCircle2 className="size-3.5" /> {value.courseCode || "✓"}
          </span>
        )}
        {open && suggestions.length > 0 && (
          <ul
            id={`${id}-list`}
            role="listbox"
            className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
          >
            {suggestions.map((c, i) => (
              <li key={c.id} role="option" aria-selected={i === hi}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(c)}
                  onMouseEnter={() => setHi(i)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm",
                    i === hi ? "bg-sky-50 text-sky-900 dark:bg-sky-950/50 dark:text-sky-100" : "",
                  )}
                >
                  <span className="truncate">{text(c.name, c.nameAm)}</span>
                  {c.code && <span className="shrink-0 text-xs text-slate-500">{c.code}</span>}
                </button>
              </li>
            ))}
            {typed.length > 1 && !exactExisting && (
              <li
                role="presentation"
                className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800"
              >
                {t("submit.courseNew", { name: typed })}
              </li>
            )}
          </ul>
        )}
      </Field>
      {!exactExisting && (
        <Field label={t("submit.courseCode")} htmlFor={`${id}-code`}>
          <Input
            id={`${id}-code`}
            value={value.courseCode}
            onChange={(e) => onChange({ ...value, courseCode: e.target.value })}
            maxLength={60}
            placeholder="MATH 101"
            className="h-11 rounded-xl"
          />
        </Field>
      )}
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

function SubmitPage() {
  const { edit, mode } = Route.useSearch();
  const { t, lang, text } = useLang();
  const { user, loading, can } = usePlatformSession();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(() => emptyForm(mode === "text" ? "text" : "files"));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ slug: string; title: string } | null>(null);
  const [done, setDone] = useState<{ slug: string; title: string; status: string } | null>(null);
  const hydrated = useRef<string | null>(null);
  const manager = can("exam.manage");
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const taxonomy = useQuery({
    queryKey: ["platform", "exam-taxonomy"],
    staleTime: 5 * 60_000,
    queryFn: () => unwrap(getExamTaxonomyFn()),
  });

  const editing = useQuery({
    queryKey: ["platform", "exam-edit", edit, user?.id ?? null],
    enabled: !!edit && !!user,
    retry: false,
    staleTime: 0,
    queryFn: () => unwrap(getExamForEditFn({ data: { id: edit! } })),
  });

  // Prefill once per paper being edited; for a new paper, default the attribution to the member's first name.
  useEffect(() => {
    if (edit && editing.data && hydrated.current !== editing.data.id) {
      hydrated.current = editing.data.id;
      setForm(formFromEditor(editing.data));
    }
  }, [edit, editing.data]);
  useEffect(() => {
    if (!edit && user && !form.uploaderName && hydrated.current !== "new") {
      hydrated.current = "new";
      set("uploaderName", user.name.split(/\s+/)[0] ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit, user]);

  const tax = taxonomy.data;
  const departments = useMemo(() => {
    if (!tax) return [];
    return tax.departments
      .filter((d) => !form.faculty || !d.facultyId || d.facultyId === form.faculty)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tax, form.faculty]);

  const years = useMemo(() => {
    if (!tax) return [];
    const out: number[] = [];
    for (let y = tax.yearMax; y >= tax.yearMin; y--) out.push(y);
    return out;
  }, [tax]);

  const validate = (): Errors => {
    const e: Errors = {};
    if (form.inputMode === "text") {
      if (form.paperText.trim().length < 40) e.paper = t("submit.errPaperText");
    } else if (!form.paper) {
      e.paper = t("submit.errFile");
    }
    if (!form.university || (form.university === OTHER && !form.proposedUniversity.trim()))
      e.university = t("submit.errUniversity");
    if (!form.courseName.trim()) e.course = t("submit.errCourse");
    if (!form.year) e.year = t("submit.errYear");
    if (!form.rights) e.rights = t("submit.errRights");
    return e;
  };

  const send = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    setProblem(null);
    setDuplicate(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(Object.values(e)[0]);
      return;
    }
    const dto: ExamInputDto = {
      fileId: form.inputMode === "files" ? form.paper!.id : null,
      extraFileIds:
        form.inputMode === "files" ? (form.paper?.extraFiles?.map((x) => x.id) ?? []) : [],
      answerFileId: form.answer?.id ?? null,
      answerExtraFileIds: form.answer?.extraFiles?.map((x) => x.id) ?? [],
      paperText: form.inputMode === "text" ? form.paperText.trim() : null,
      answerText: form.inputMode === "text" ? form.answerText.trim() || null : null,
      universityId: form.university && form.university !== OTHER ? form.university : null,
      proposedUniversity: form.university === OTHER ? form.proposedUniversity.trim() : null,
      facultyId: form.faculty || null,
      departmentId: form.department && form.department !== OTHER ? form.department : null,
      proposedDepartment: form.department === OTHER ? form.proposedDepartment.trim() || null : null,
      courseId: form.courseId,
      courseName: form.courseName.trim(),
      courseCode: form.courseCode.trim() || null,
      yearStart: Number(form.year),
      semester: form.semester,
      examType: form.examType,
      language: form.language,
      description: form.description.trim() || null,
      note: form.note.trim() || null,
      uploaderName: form.uploaderName.trim() || null,
    };
    setBusy(true);
    try {
      const res = edit
        ? await unwrap(updateExamFn({ data: { id: edit, patch: dto } }))
        : await unwrap(submitExamFn({ data: dto }));
      setDone({ slug: res.slug, title: res.title, status: res.status });
      void qc.invalidateQueries({
        queryKey: ["platform"],
        predicate: (q) => q.queryKey[1] !== "session",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      if (err instanceof ApiError && err.code === "duplicate_exam" && err.data?.slug) {
        setDuplicate({ slug: String(err.data.slug), title: String(err.data.title ?? "") });
      } else {
        setProblem(errorMessage(err));
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    hydrated.current = null;
    setForm({ ...emptyForm(), uploaderName: user?.name.split(/\s+/)[0] ?? "" });
    setErrors({});
    setDone(null);
    setDuplicate(null);
    setProblem(null);
  };

  // ── Page body ──
  let body: ReactNode;
  if (!mounted || loading) {
    body = (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  } else if (!user) {
    body = (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Lock className="mx-auto mb-3 size-9 text-sky-600" />
        <h2 className="font-serif text-xl font-bold">{t("submit.signInTitle")}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
          {t("submit.signInBody")}
        </p>
        <Button className="mt-4" onClick={() => void requestAuth(t("submit.signInBody"))}>
          {t("common.signIn")}
        </Button>
      </div>
    );
  } else if (done) {
    const live = done.status === "verified";
    body = (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center dark:border-emerald-900/50 dark:bg-emerald-950/20">
        <CheckCircle2 className="mx-auto mb-3 size-10 text-emerald-600" />
        <h2 className="font-serif text-2xl font-bold">{t("submit.doneTitle")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-700 dark:text-slate-300">
          {live ? t("submit.doneStaff") : t("submit.doneBody")}
        </p>
        <p className="mx-auto mt-3 max-w-lg truncate text-sm font-semibold">{done.title}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <AppLink
            href={`/past-exams/${done.slug}`}
            className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
          >
            {live ? t("exams.viewPaper") : t("exams.preview")}
          </AppLink>
          <AppLink
            href="/past-exams/mine"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
          >
            {t("exams.mine")}
          </AppLink>
          {!edit && (
            <Button variant="ghost" onClick={reset}>
              {t("submit.another")}
            </Button>
          )}
        </div>
      </div>
    );
  } else if (edit && editing.isPending) {
    body = <Skeleton className="h-96 w-full rounded-2xl" />;
  } else if (edit && editing.isError) {
    body = (
      <ErrorState message={errorMessage(editing.error)} onRetry={() => void editing.refetch()} />
    );
  } else if (edit && editing.data && !editing.data.canEdit) {
    body = <ErrorState message={t("submit.notEditable")} />;
  } else if (taxonomy.isError) {
    body = (
      <ErrorState message={errorMessage(taxonomy.error)} onRetry={() => void taxonomy.refetch()} />
    );
  } else if (!tax) {
    body = <Skeleton className="h-96 w-full rounded-2xl" />;
  } else {
    body = (
      <form onSubmit={send} noValidate className="space-y-5">
        {edit && editing.data?.rejectReason && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-100"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">{t("submit.reviewerSaid")}</p>
              <p className="mt-0.5">“{editing.data.rejectReason}”</p>
            </div>
          </div>
        )}
        {duplicate && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
          >
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">{t("submit.duplicateTitle")}</p>
                {duplicate.title && <p className="mt-0.5 opacity-90">{duplicate.title}</p>}
              </div>
            </div>
            <AppLink
              href={`/past-exams/${duplicate.slug}`}
              className="rounded-xl bg-white px-3 py-1.5 font-semibold shadow-sm ring-1 ring-black/5 dark:bg-slate-900"
            >
              {t("submit.duplicateOpen")}
            </AppLink>
          </div>
        )}
        {problem && (
          <p
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
          >
            {problem}
          </p>
        )}

        <Step n={1} title={t("submit.stepFile")}>
          <div
            role="tablist"
            aria-label={t("submit.modeLabel")}
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={form.inputMode === "files"}
              onClick={() => {
                set("inputMode", "files");
                setErrors((err) => ({ ...err, paper: undefined }));
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition",
                form.inputMode === "files"
                  ? "bg-sky-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white",
              )}
            >
              <UploadCloud className="size-3.5" /> {t("submit.modeFiles")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={form.inputMode === "text"}
              onClick={() => {
                set("inputMode", "text");
                setErrors((err) => ({ ...err, paper: undefined }));
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition",
                form.inputMode === "text"
                  ? "bg-sky-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white",
              )}
            >
              <AlignLeft className="size-3.5" /> {t("submit.modeText")}
            </button>
          </div>

          {form.inputMode === "text" ? (
            <>
              <ExamTextFields
                paperText={form.paperText}
                onPaperTextChange={(val) => set("paperText", val)}
                answerText={form.answerText}
                onAnswerTextChange={(val) => set("answerText", val)}
                error={errors.paper}
              />
              {!form.answerText.trim() && (
                <ExamFileSlot
                  label={t("submit.answerPdf")}
                  value={form.answer}
                  onChange={(f) => set("answer", f)}
                  suggestedName={
                    form.courseCode || form.courseName
                      ? `${form.courseCode || form.courseName}-answers`
                      : "answer-key"
                  }
                />
              )}
            </>
          ) : (
            <>
              <ExamFileSlot
                label={t("submit.paperPdf")}
                required
                value={form.paper}
                onChange={(f) => set("paper", f)}
                error={errors.paper}
                suggestedName={form.courseCode || form.courseName || undefined}
              />
              <ExamFileSlot
                label={t("submit.answerPdf")}
                value={form.answer}
                onChange={(f) => set("answer", f)}
                suggestedName={
                  form.courseCode || form.courseName
                    ? `${form.courseCode || form.courseName}-answers`
                    : "answer-key"
                }
              />
            </>
          )}
        </Step>

        <Step n={2} title={t("submit.stepDetails")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t("submit.universityLabel")}
              htmlFor="s-uni"
              required
              error={errors.university}
            >
              <select
                id="s-uni"
                className={inputCls}
                value={form.university}
                onChange={(e) => set("university", e.target.value)}
              >
                <option value="">{t("submit.pickUniversity")}</option>
                {tax.universities.map((u) => (
                  <option key={u.id} value={u.id}>
                    {text(u.name, u.nameAm)}
                  </option>
                ))}
                <option value={OTHER}>{t("submit.notListed")}</option>
              </select>
            </Field>
            {form.university === OTHER ? (
              <Field label={t("submit.typeUniversity")} htmlFor="s-uni-name" required>
                <Input
                  id="s-uni-name"
                  value={form.proposedUniversity}
                  onChange={(e) => set("proposedUniversity", e.target.value)}
                  maxLength={200}
                  className="h-11 rounded-xl"
                />
              </Field>
            ) : (
              <Field label={t("submit.facultyLabel")} htmlFor="s-fac">
                <select
                  id="s-fac"
                  className={inputCls}
                  value={form.faculty}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      faculty: e.target.value,
                      department: f.department === OTHER ? f.department : "",
                    }))
                  }
                >
                  <option value="">—</option>
                  {tax.faculties.map((x) => (
                    <option key={x.id} value={x.id}>
                      {text(x.name, x.nameAm)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("submit.departmentLabel")} htmlFor="s-dept">
              <select
                id="s-dept"
                className={inputCls}
                value={form.department}
                onChange={(e) => set("department", e.target.value)}
              >
                <option value="">{t("submit.pickDepartment")}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {text(d.name, d.nameAm)}
                  </option>
                ))}
                <option value={OTHER}>{t("submit.deptNotListed")}</option>
              </select>
            </Field>
            {form.department === OTHER && (
              <Field label={t("submit.typeDepartment")} htmlFor="s-dept-name">
                <Input
                  id="s-dept-name"
                  value={form.proposedDepartment}
                  onChange={(e) => set("proposedDepartment", e.target.value)}
                  maxLength={200}
                  className="h-11 rounded-xl"
                />
              </Field>
            )}
          </div>

          <CourseField
            taxonomy={tax}
            departmentId={form.department === OTHER ? "" : form.department}
            value={{
              courseId: form.courseId,
              courseName: form.courseName,
              courseCode: form.courseCode,
            }}
            onChange={(v) => setForm((f) => ({ ...f, ...v }))}
            error={errors.course}
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("submit.yearLabel")} htmlFor="s-year" required error={errors.year}>
              <select
                id="s-year"
                className={inputCls}
                value={form.year}
                onChange={(e) => set("year", e.target.value)}
              >
                <option value="">{t("submit.pickYear")}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {yearLabel(y, lang)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("submit.semesterLabel")} htmlFor="s-sem">
              <select
                id="s-sem"
                className={inputCls}
                value={form.semester}
                onChange={(e) => set("semester", e.target.value as Semester)}
              >
                {SEMESTERS.map((s) => (
                  <option key={s} value={s}>
                    {pickLabel(SEMESTER_LABELS[s], lang)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("submit.typeLabel")} htmlFor="s-type">
              <select
                id="s-type"
                className={inputCls}
                value={form.examType}
                onChange={(e) => set("examType", e.target.value as ExamType)}
              >
                {EXAM_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {pickLabel(EXAM_TYPE_LABELS[x], lang)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("submit.languageLabel")} htmlFor="s-lang">
              <select
                id="s-lang"
                className={inputCls}
                value={form.language}
                onChange={(e) => set("language", e.target.value as ExamLanguage)}
              >
                {EXAM_LANGUAGES.map((x) => (
                  <option key={x} value={x}>
                    {pickLabel(EXAM_LANGUAGE_LABELS[x], lang)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Step>

        <Step n={3} title={t("submit.stepExtras")}>
          <Field
            label={t("submit.descriptionLabel")}
            htmlFor="s-desc"
            hint={t("submit.descriptionHint")}
          >
            <Textarea
              id="s-desc"
              value={form.description}
              onChange={(e) => set("description", e.target.value.slice(0, 2000))}
              rows={3}
              className="rounded-xl"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("submit.sharedAsLabel")} htmlFor="s-by" hint={t("submit.sharedAsHint")}>
              <Input
                id="s-by"
                value={form.uploaderName}
                onChange={(e) => set("uploaderName", e.target.value)}
                maxLength={120}
                className="h-11 rounded-xl"
              />
            </Field>
            <Field label={t("submit.reviewerNote")} htmlFor="s-note">
              <Textarea
                id="s-note"
                value={form.note}
                onChange={(e) => set("note", e.target.value.slice(0, 1200))}
                rows={2}
                className="rounded-xl"
              />
            </Field>
          </div>
        </Step>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <label htmlFor="s-rights" className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              id="s-rights"
              name="rights"
              type="checkbox"
              className="mt-0.5 size-4 accent-sky-600"
              checked={form.rights}
              onChange={(e) => set("rights", e.target.checked)}
              aria-invalid={!!errors.rights}
            />
            <span>{t("submit.rights")}</span>
          </label>
          {errors.rights && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errors.rights}
            </p>
          )}
          {manager && !edit && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              {t("submit.staffNote")}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy} className="w-full gap-2 sm:w-auto">
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <UploadCloud className="size-4" />
            )}
            {busy
              ? t("submit.saving")
              : edit
                ? t("submit.save")
                : manager
                  ? t("submit.sendStaff")
                  : t("submit.send")}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <PageShell>
      <BlogHero
        eyebrow={
          <>
            <UploadCloud className="size-3.5" /> {t("exams.heroEyebrow")}
          </>
        }
        title={edit ? t("submit.editTitle") : t("exams.submitTitle")}
        subtitle={
          edit
            ? t("submit.editBody")
            : form.inputMode === "text"
              ? t("exams.submitTextBody")
              : t("exams.submitBody")
        }
      >
        <AppLink
          href="/blog?tab=papers"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          ← {t("exams.backToAll")}
        </AppLink>
      </BlogHero>
      <Container className="py-8 sm:py-10">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0">{body}</div>
          <aside
            className="space-y-4 lg:sticky lg:top-20 lg:self-start"
            aria-label={
              form.inputMode === "text"
                ? t("submit.guidelinesTextTitle")
                : t("submit.guidelinesTitle")
            }
          >
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 font-serif text-lg font-bold">
                {form.inputMode === "text"
                  ? t("submit.guidelinesTextTitle")
                  : t("submit.guidelinesTitle")}
              </h2>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                {(form.inputMode === "text"
                  ? ([
                      "submit.guide1Text",
                      "submit.guide2",
                      "submit.guide3Text",
                      "submit.guide4",
                    ] as const)
                  : (["submit.guide1", "submit.guide2", "submit.guide3", "submit.guide4"] as const)
                ).map((k) => (
                  <li key={k} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    <span>{t(k)}</span>
                  </li>
                ))}
              </ul>
            </section>
            {mounted && user && (
              <AppLink
                href="/past-exams/mine"
                className="block rounded-2xl border border-dashed border-sky-300 bg-sky-50/60 px-4 py-3 text-center text-sm font-semibold text-sky-800 hover:bg-sky-50 dark:border-sky-800 dark:bg-sky-950/20 dark:text-sky-200"
              >
                {t("exams.mine")} →
              </AppLink>
            )}
          </aside>
        </div>
      </Container>
    </PageShell>
  );
}
