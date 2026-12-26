import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlignLeft,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Clock,
  Info,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import {
  useEffect,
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
  listAdminExamsFn,
  listMyExamsFn,
  submitExamFn,
  updateExamFn,
} from "@/lib/api/exams.functions";
import { examSubmitClosedFn } from "@/lib/api/writing.functions";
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
import {
  ExamLivePreviewCard,
  examPreviewTitle,
  SubmitChecklistCard,
  SubmitProgressRail,
  type ChecklistItem,
  type StepStatus,
} from "@/components/platform/exam-submit-preview";
import { ExamSubmitFullPreview } from "@/components/platform/exam-submit-full-preview";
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
const DRAFT_KEY = "study2earn-exam-submit-draft-v1";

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

type SavedDraft = {
  userId: string;
  savedAt: number;
  form: Omit<FormState, "rights">;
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

function hasDraftContent(f: FormState, defaultName: string): boolean {
  return Boolean(
    f.paper ||
    f.answer ||
    f.paperText.trim() ||
    f.answerText.trim() ||
    f.university ||
    f.proposedUniversity.trim() ||
    f.faculty ||
    f.department ||
    f.proposedDepartment.trim() ||
    f.courseName.trim() ||
    f.courseCode.trim() ||
    f.year ||
    f.description.trim() ||
    f.note.trim() ||
    (f.uploaderName.trim() && f.uploaderName.trim() !== defaultName),
  );
}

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
  labelRight,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  labelRight?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="block text-sm font-semibold">
          {label}
          {required && (
            <span className="ml-0.5 text-red-500" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </label>
        {labelRight}
      </div>
      {children}
      {hint && !error && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      {error && (
        <p
          id={htmlFor ? `${htmlFor}-err` : undefined}
          role="alert"
          className="text-xs font-medium text-red-600 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function Step({
  id,
  n,
  title,
  done,
  badge,
  children,
}: {
  id: string;
  n: number;
  title: string;
  done?: boolean;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-3 font-serif text-lg font-bold">
          <span
            className={cn(
              "grid size-7 place-items-center rounded-full text-sm text-white transition-colors",
              done ? "bg-emerald-600" : "bg-sky-600",
            )}
          >
            {done ? <CheckCircle2 className="size-4" /> : n}
          </span>
          {title}
        </h2>
        {badge}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

// ── Course picker ───────────────────────────────────────────────────────────

type CourseChoice = {
  courseId: string | null;
  courseName: string;
  courseCode: string;
  linkedDepartmentId?: string | null;
};

function CourseField({
  taxonomy,
  departmentId,
  value,
  onChange,
  error,
}: {
  taxonomy: ExamTaxonomyDto;
  departmentId: string;
  value: { courseId: string | null; courseName: string; courseCode: string };
  onChange: (v: CourseChoice) => void;
  error?: string;
}) {
  const { t, text } = useLang();
  const id = "s-course";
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
      .slice(0, 7);
  }, [taxonomy.courses, value.courseName, departmentId]);

  const choose = (c: ExamTaxonomyDto["courses"][number]) => {
    onChange({
      courseId: c.id,
      courseName: c.name,
      courseCode: c.code ?? "",
      linkedDepartmentId: c.departmentId ?? null,
    });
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
    <div className={cn("grid gap-4", !exactExisting && "sm:grid-cols-[minmax(0,1fr)_12rem]")}>
      <Field label={t("submit.courseLabel")} htmlFor={id} required error={error}>
        <div className="relative">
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
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-err` : undefined}
            className={cn("h-11 rounded-xl", exactExisting && "pr-28")}
          />
          {exactExisting && (
            <span className="pointer-events-none absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
              <CheckCircle2 className="size-3.5" /> {value.courseCode || "Matched"}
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
                    {c.code && (
                      <span className="shrink-0 font-mono text-xs text-slate-500">{c.code}</span>
                    )}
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
        </div>
      </Field>
      {!exactExisting && (
        <Field label={t("submit.courseCode")} htmlFor={`${id}-code`}>
          <Input
            id={`${id}-code`}
            value={value.courseCode}
            onChange={(e) => onChange({ ...value, courseCode: e.target.value })}
            maxLength={60}
            placeholder="MATH 101"
            className="h-11 rounded-xl font-mono uppercase placeholder:font-sans placeholder:normal-case"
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
  const [previewOpen, setPreviewOpen] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ slug: string; title: string } | null>(null);
  const [done, setDone] = useState<{ slug: string; title: string; status: string } | null>(null);
  const hydrated = useRef<string | null>(null);
  const manager = can("exam.manage");
  // An admin adding a new paper gets their own tools on this page.
  const adminMode = manager && !edit;
  const [publishNow, setPublishNow] = useState(true);
  const waiting = useQuery({
    queryKey: ["platform", "cms", "exams-waiting"],
    enabled: mounted && adminMode,
    queryFn: async () => unwrap(listAdminExamsFn({ data: { status: "pending", pageSize: 1 } })),
  }).data?.counts.pending;
  // Say so up front when an admin has paused submissions or blocked this account.
  const closed = useQuery({
    queryKey: ["platform", "exam-submit-closed", user?.id ?? null],
    enabled: mounted && !!user && !manager,
    queryFn: async () => unwrap(examSubmitClosedFn()),
  }).data?.reason;
  const blockedOut = !edit && !!closed;
  const closedNotice = blockedOut && (
    <p
      role="alert"
      className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800 dark:bg-red-950/40 dark:text-red-200"
    >
      {t(closed === "blocked" ? "submit.blocked" : "submit.paused")}
    </p>
  );
  const defaultFirstName = user?.name.split(/\s+/)[0] ?? "";

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (k === "paper" || k === "paperText") setErrors((e) => ({ ...e, paper: undefined }));
    if (k === "university" || k === "proposedUniversity")
      setErrors((e) => ({ ...e, university: undefined }));
    if (k === "year") setErrors((e) => ({ ...e, year: undefined }));
    if (k === "rights") setErrors((e) => ({ ...e, rights: undefined }));
  };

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

  const myExams = useQuery({
    queryKey: ["platform", "my-exams", user?.id ?? null],
    enabled: mounted && !!user,
    staleTime: 60_000,
    queryFn: () => unwrap(listMyExamsFn()),
  });

  const myCounts = useMemo(() => {
    const rows = myExams.data ?? [];
    return {
      total: rows.length,
      verified: rows.filter((x) => x.status === "verified").length,
      pending: rows.filter((x) => x.status === "pending").length,
      rejected: rows.filter((x) => x.status === "rejected").length,
    };
  }, [myExams.data]);

  // Prefill once per paper being edited; for a new paper, restore saved draft or default attribution.
  useEffect(() => {
    if (edit && editing.data && hydrated.current !== editing.data.id) {
      hydrated.current = editing.data.id;
      const loaded = formFromEditor(editing.data);
      setForm(loaded);
    }
  }, [edit, editing.data]);

  useEffect(() => {
    if (edit || !user || hydrated.current === "new") return;
    hydrated.current = "new";
    const first = user.name.split(/\s+/)[0] ?? "";
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedDraft;
        if (parsed && parsed.userId === user.id && parsed.form) {
          const restored: FormState = {
            ...emptyForm(mode === "text" ? "text" : "files"),
            ...parsed.form,
            inputMode: mode ?? parsed.form.inputMode,
            rights: false,
          };
          setForm(restored);
          if (hasDraftContent(restored, first)) {
            setDraftRestored(true);
            setDraftSavedAt(parsed.savedAt);
          }
          return;
        }
      }
    } catch {
      /* ignore corrupt draft */
    }
    setForm((f) => ({ ...f, uploaderName: f.uploaderName || first }));
  }, [edit, user, mode]);

  // Auto-save new drafts locally whenever fields change.
  useEffect(() => {
    if (edit || !user || done || hydrated.current !== "new") return;
    const timer = window.setTimeout(() => {
      try {
        if (!hasDraftContent(form, defaultFirstName)) {
          localStorage.removeItem(DRAFT_KEY);
          setDraftSavedAt(null);
          return;
        }
        const { rights: _rights, ...persistable } = form;
        void _rights;
        const payload: SavedDraft = { userId: user.id, savedAt: Date.now(), form: persistable };
        localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
        setDraftSavedAt(payload.savedAt);
      } catch {
        /* storage full or unavailable */
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [edit, user, done, form, defaultFirstName]);

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setForm({ ...emptyForm(mode === "text" ? "text" : "files"), uploaderName: defaultFirstName });
    setDraftRestored(false);
    setDraftSavedAt(null);
    setErrors({});
    toast.success(t("submit.clearDraft"));
  };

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

  const matchedProfileUni = useMemo(() => {
    if (!tax || !user?.university) return null;
    const needle = user.university.trim().toLowerCase();
    if (!needle) return null;
    return (
      tax.universities.find(
        (u) =>
          u.name.toLowerCase() === needle ||
          (u.shortName ?? "").toLowerCase() === needle ||
          (u.nameAm ?? "") === user.university?.trim(),
      ) ?? null
    );
  }, [tax, user?.university]);

  const selectedUniLabel = useMemo(() => {
    if (form.university === OTHER) return form.proposedUniversity.trim();
    const u = tax?.universities.find((x) => x.id === form.university);
    return u ? text(u.name, u.nameAm) : "";
  }, [tax, form.university, form.proposedUniversity, text]);

  const selectedDeptLabel = useMemo(() => {
    if (form.department === OTHER) return form.proposedDepartment.trim();
    const d = tax?.departments.find((x) => x.id === form.department);
    return d ? text(d.name, d.nameAm) : "";
  }, [tax, form.department, form.proposedDepartment, text]);

  // Live readiness state shared by Step Progress Rail, Sidebar Checklist & Submit bar
  const paperReady =
    form.inputMode === "text" ? form.paperText.trim().length >= 40 : Boolean(form.paper);
  const uniReady =
    Boolean(form.university) &&
    (form.university !== OTHER || Boolean(form.proposedUniversity.trim()));
  const courseReady = Boolean(form.courseName.trim());
  const yearReady = Boolean(form.year);
  const rightsReady = form.rights;

  const checklist: ChecklistItem[] = [
    {
      key: "paper",
      label: form.inputMode === "text" ? t("submit.paperTextLabel") : t("submit.paperPdf"),
      done: paperReady,
      targetId: "step-1",
    },
    {
      key: "university",
      label: t("submit.universityLabel"),
      done: uniReady,
      targetId: form.university === OTHER ? "s-uni-name" : "s-uni",
    },
    {
      key: "course",
      label: t("submit.courseLabel"),
      done: courseReady,
      targetId: "s-course",
    },
    {
      key: "year",
      label: t("submit.yearLabel"),
      done: yearReady,
      targetId: "s-year",
    },
    {
      key: "rights",
      label: t("submit.checklistRights"),
      done: rightsReady,
      targetId: "s-rights",
    },
  ];
  const missingCount = checklist.filter((x) => !x.done).length;
  const detailsDone = uniReady && courseReady && yearReady;

  const progressSteps: StepStatus[] = [
    { id: "step-1", n: 1, label: t("submit.step1Short"), done: paperReady },
    { id: "step-2", n: 2, label: t("submit.step2Short"), done: detailsDone },
    { id: "step-3", n: 3, label: t("submit.step3Short"), done: rightsReady, optional: true },
  ];

  const cardProps = {
    inputMode: form.inputMode,
    paper: form.paper,
    answer: form.answer,
    paperText: form.paperText,
    answerText: form.answerText,
    universityLabel: selectedUniLabel,
    departmentLabel: selectedDeptLabel,
    courseName: form.courseName,
    courseCode: form.courseCode,
    year: form.year ? Number(form.year) : null,
    semester: form.semester,
    examType: form.examType,
    language: form.language,
    uploaderName: form.uploaderName,
  };
  const previewTitle =
    examPreviewTitle({ ...cardProps, lang }) ??
    (form.courseName.trim() || t("submit.previewPaper"));

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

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

  const focusFirstError = (e: Errors) => {
    const targetId = e.paper
      ? "step-1"
      : e.university
        ? form.university === OTHER
          ? "s-uni-name"
          : "s-uni"
        : e.course
          ? "s-course"
          : e.year
            ? "s-year"
            : e.rights
              ? "s-rights"
              : null;
    if (!targetId) return;
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      if ("focus" in el && typeof el.focus === "function") {
        window.setTimeout(() => el.focus({ preventScroll: true }), 260);
      }
    }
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
      focusFirstError(e);
      return;
    }
    const dto: ExamInputDto = {
      fileId: form.inputMode === "files" ? form.paper!.id : null,
      extraFileIds:
        form.inputMode === "files" ? (form.paper?.extraFiles?.map((x) => x.id) ?? []) : [],
      answerFileId: form.answer?.id ?? null,
      answerExtraFileIds: form.answer?.extraFiles?.map((x) => x.id) ?? [],
      paperText: form.inputMode === "text" ? form.paperText.trim() : null,
      answerText: form.answer ? null : form.answerText.trim() || null,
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
      ...(adminMode ? { publish: publishNow } : {}),
    };
    setBusy(true);
    try {
      const res = edit
        ? await unwrap(updateExamFn({ data: { id: edit, patch: dto } }))
        : await unwrap(submitExamFn({ data: dto }));
      try {
        if (!edit) localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      setDraftSavedAt(null);
      setDraftRestored(false);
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
    hydrated.current = "new";
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setForm({ ...emptyForm(mode === "text" ? "text" : "files"), uploaderName: defaultFirstName });
    setDraftRestored(false);
    setDraftSavedAt(null);
    setErrors({});
    setDone(null);
    setDuplicate(null);
    setProblem(null);
  };

  /** Admins often enter a stack of papers from one sitting: keep what they share. */
  const nextInBatch = () => {
    const keep = form;
    reset();
    setForm((f) => ({
      ...f,
      inputMode: keep.inputMode,
      university: keep.university,
      proposedUniversity: keep.proposedUniversity,
      faculty: keep.faculty,
      department: keep.department,
      proposedDepartment: keep.proposedDepartment,
      year: keep.year,
      semester: keep.semester,
      examType: keep.examType,
      language: keep.language,
    }));
  };

  // ── Page body ──
  let body: ReactNode;
  if (!mounted || loading) {
    body = (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-52 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  } else if (!user) {
    body = (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-10">
        <span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800">
          <Lock className="size-7" />
        </span>
        <h2 className="font-serif text-xl font-bold sm:text-2xl">{t("submit.signInTitle")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {t("submit.signInBody")}
        </p>
        <Button size="lg" className="mt-5" onClick={() => void requestAuth(t("submit.signInBody"))}>
          {t("common.signIn")}
        </Button>
      </div>
    );
  } else if (done) {
    const live = done.status === "verified";
    body = (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center shadow-sm dark:border-emerald-900/50 dark:bg-emerald-950/20 sm:p-10">
        <span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-emerald-600 text-white shadow-sm">
          <CheckCircle2 className="size-8" />
        </span>
        <h2 className="font-serif text-2xl font-bold">{t("submit.doneTitle")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-700 dark:text-slate-300">
          {live ? t("submit.doneStaff") : t(manager ? "submit.adminSaved" : "submit.doneBody")}
        </p>
        <p className="mx-auto mt-3 inline-block max-w-lg rounded-xl border border-emerald-200/80 bg-white px-4 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-white">
          {done.title}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <AppLink
            href={`/past-exams/${done.slug}`}
            className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-700"
          >
            {live ? t("exams.viewPaper") : t("exams.preview")}
          </AppLink>
          <AppLink
            href="/past-exams/mine"
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold transition hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
          >
            {t("exams.mine")}
          </AppLink>
          {adminMode && (
            <>
              <Button variant="outline" onClick={nextInBatch}>
                {t("submit.adminNext")}
              </Button>
              <AppLink
                href="/admin?section=pastExams"
                className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold transition hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
              >
                {t("submit.adminQueue")}
              </AppLink>
            </>
          )}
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
        {closedNotice}
        <SubmitProgressRail steps={progressSteps} onJump={jumpTo} />
        <Button
          type="button"
          variant="outline"
          className="w-full gap-2 lg:hidden"
          onClick={() => setPreviewOpen(true)}
        >
          <Eye className="size-4" /> {t("submit.openPreview")}
        </Button>

        {!edit && draftRestored && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/75 px-4 py-2.5 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-100"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Info className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
              {t("submit.draftRestored")}
            </span>
            <button
              type="button"
              onClick={clearDraft}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:text-red-600 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
            >
              <RotateCcw className="size-3" /> {t("submit.clearDraft")}
            </button>
          </div>
        )}

        {edit && editing.data?.rejectReason && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-100"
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

        {/* ── STEP 1: The paper ── */}
        <Step
          id="step-1"
          n={1}
          title={t("submit.stepFile")}
          done={paperReady}
          badge={
            !edit && draftSavedAt ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <Clock className="size-3" /> {t("submit.draftSaved")}
              </span>
            ) : undefined
          }
        >
          <div
            role="tablist"
            aria-label={t("submit.modeLabel")}
            className="grid gap-2.5 sm:grid-cols-2"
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
                "flex items-start gap-3 rounded-xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
                form.inputMode === "files"
                  ? "border-sky-600 bg-sky-50/70 shadow-2xs ring-1 ring-sky-600 dark:border-sky-500 dark:bg-sky-950/35 dark:ring-sky-500"
                  : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg",
                  form.inputMode === "files"
                    ? "bg-sky-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
                )}
              >
                <UploadCloud className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900 dark:text-white">
                  {t("submit.modeFiles")}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                  {t("submit.modeFilesSub")}
                </span>
              </span>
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
                "flex items-start gap-3 rounded-xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
                form.inputMode === "text"
                  ? "border-sky-600 bg-sky-50/70 shadow-2xs ring-1 ring-sky-600 dark:border-sky-500 dark:bg-sky-950/35 dark:ring-sky-500"
                  : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg",
                  form.inputMode === "text"
                    ? "bg-sky-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
                )}
              >
                <AlignLeft className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900 dark:text-white">
                  {t("submit.modeText")}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                  {t("submit.modeTextSub")}
                </span>
              </span>
            </button>
          </div>

          {form.inputMode === "text" ? (
            <>
              <ExamTextFields
                showHelpers
                paperText={form.paperText}
                onPaperTextChange={(val) => set("paperText", val)}
                answerText={form.answerText}
                onAnswerTextChange={(val) => set("answerText", val)}
                error={errors.paper}
              />
            </>
          ) : (
            <>
              <ExamFileSlot
                label={t("submit.paperPdf")}
                required
                enableClipboardPaste={!form.paper}
                value={form.paper}
                onChange={(f) => set("paper", f)}
                error={errors.paper}
                suggestedName={form.courseCode || form.courseName || undefined}
              />

              {form.answer ? (
                // Only drafts and submissions saved earlier can still carry an answer file.
                <ExamFileSlot
                  compact
                  label={t("exams.answerKey")}
                  value={form.answer}
                  onChange={(f) => set("answer", f)}
                />
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor="s-answer-text" className="block text-sm font-semibold">
                    {t("submit.answerTextLabel")}
                  </label>
                  <Textarea
                    id="s-answer-text"
                    value={form.answerText}
                    onChange={(e) => set("answerText", e.target.value)}
                    rows={6}
                    maxLength={60_000}
                    placeholder={t("submit.answerTextPlaceholder")}
                    className="rounded-xl font-sans text-sm leading-relaxed"
                  />
                </div>
              )}
            </>
          )}
        </Step>

        {/* ── STEP 2: Which exam is it? ── */}
        <Step id="step-2" n={2} title={t("submit.stepDetails")} done={detailsDone}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t("submit.universityLabel")}
              htmlFor="s-uni"
              required
              error={errors.university}
              labelRight={
                matchedProfileUni && !form.university ? (
                  <button
                    type="button"
                    onClick={() => set("university", matchedProfileUni.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-200 transition hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800"
                  >
                    <Sparkles className="size-3" />
                    {t("submit.useMyUni", {
                      name: matchedProfileUni.shortName || matchedProfileUni.name,
                    })}
                  </button>
                ) : undefined
              }
            >
              <select
                id="s-uni"
                className={inputCls}
                value={form.university}
                onChange={(e) => set("university", e.target.value)}
                aria-invalid={!!errors.university}
                aria-describedby={errors.university ? "s-uni-err" : undefined}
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
                  placeholder="e.g. Dire Dawa University"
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
            {form.department === OTHER ? (
              <Field label={t("submit.typeDepartment")} htmlFor="s-dept-name">
                <Input
                  id="s-dept-name"
                  value={form.proposedDepartment}
                  onChange={(e) => set("proposedDepartment", e.target.value)}
                  maxLength={200}
                  className="h-11 rounded-xl"
                />
              </Field>
            ) : (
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
            onChange={(v) => {
              setErrors((e) => ({ ...e, course: undefined }));
              setForm((f) => {
                const next: FormState = {
                  ...f,
                  courseId: v.courseId,
                  courseName: v.courseName,
                  courseCode: v.courseCode,
                };
                if (v.linkedDepartmentId && !f.department) {
                  const dept = tax.departments.find((d) => d.id === v.linkedDepartmentId);
                  if (dept) {
                    next.department = dept.id;
                    if (!f.faculty && dept.facultyId) next.faculty = dept.facultyId;
                    toast.info(t("submit.autoLinkedDept"));
                  }
                }
                return next;
              });
            }}
            error={errors.course}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("submit.yearLabel")} htmlFor="s-year" required error={errors.year}>
              <select
                id="s-year"
                className={inputCls}
                value={form.year}
                onChange={(e) => set("year", e.target.value)}
                aria-invalid={!!errors.year}
                aria-describedby={errors.year ? "s-year-err" : undefined}
              >
                <option value="">{t("submit.pickYear")}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {yearLabel(y, lang)}
                  </option>
                ))}
              </select>
              {years.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {years.slice(0, 3).map((y) => {
                    const active = form.year === String(y);
                    const ec = y - 7;
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => set("year", String(y))}
                        className={cn(
                          "rounded-full px-2.5 py-1 text-xs font-semibold transition",
                          active
                            ? "bg-sky-600 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300",
                        )}
                      >
                        {ec} {lang === "am" ? "ዓ.ም." : "E.C."}
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>

            <Field label={t("submit.semesterLabel")} htmlFor="s-sem">
              <div
                role="radiogroup"
                aria-label={t("submit.semesterLabel")}
                className="grid grid-cols-2 gap-1.5 sm:grid-cols-3"
              >
                {SEMESTERS.map((s) => {
                  const active = form.semester === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set("semester", s)}
                      className={cn(
                        "h-10 rounded-xl border px-2 text-center text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
                        active
                          ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
                          : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                      )}
                    >
                      {pickLabel(SEMESTER_LABELS[s], lang)}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>

          <Field label={t("submit.typeLabel")}>
            <div
              role="radiogroup"
              aria-label={t("submit.typeLabel")}
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {EXAM_TYPES.map((x) => {
                const active = form.examType === x;
                return (
                  <button
                    key={x}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set("examType", x)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-center text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
                      active
                        ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
                        : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    )}
                  >
                    {pickLabel(EXAM_TYPE_LABELS[x], lang)}
                  </button>
                );
              })}
            </div>
          </Field>

          {form.department === OTHER && (
            <Field label={t("submit.languageLabel")} htmlFor="s-lang-extra" className="sm:max-w-xs">
              <select
                id="s-lang-extra"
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
          )}
        </Step>

        {/* ── STEP 3: Extras ── */}
        <Step id="step-3" n={3} title={t("submit.stepExtras")} done={rightsReady}>
          <Field
            label={t("submit.descriptionLabel")}
            htmlFor="s-desc"
            hint={t("submit.descriptionHint")}
            labelRight={
              <span className="text-xs tabular-nums text-slate-400">
                {form.description.length} / 2000
              </span>
            }
          >
            <Textarea
              id="s-desc"
              value={form.description}
              onChange={(e) => set("description", e.target.value.slice(0, 2000))}
              rows={3}
              placeholder="e.g. Covers Chapters 1–4, includes multiple-choice and workout problems."
              className="rounded-xl"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t("submit.sharedAsLabel")}
              htmlFor="s-by"
              hint={t("submit.sharedAsHint")}
              labelRight={
                <button
                  type="button"
                  onClick={() => set("uploaderName", form.uploaderName ? "" : defaultFirstName)}
                  className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
                >
                  {form.uploaderName ? t("submit.anonymous") : defaultFirstName || "Reset"}
                </button>
              }
            >
              <Input
                id="s-by"
                value={form.uploaderName}
                onChange={(e) => set("uploaderName", e.target.value)}
                maxLength={120}
                placeholder="Anonymous"
                className="h-11 rounded-xl"
              />
            </Field>
            <Field
              label={t("submit.reviewerNote")}
              htmlFor="s-note"
              labelRight={
                <span className="text-xs tabular-nums text-slate-400">
                  {form.note.length} / 1200
                </span>
              }
            >
              <Textarea
                id="s-note"
                value={form.note}
                onChange={(e) => set("note", e.target.value.slice(0, 1200))}
                rows={2}
                placeholder="Optional context only reviewers see"
                className="rounded-xl"
              />
            </Field>
          </div>
        </Step>

        {/* ── Rights & Submit card ── */}
        <div
          className={cn(
            "space-y-4 rounded-2xl border p-5 shadow-sm transition-colors sm:p-6",
            missingCount === 0
              ? "border-emerald-200 bg-emerald-50/55 dark:border-emerald-900/60 dark:bg-emerald-950/20"
              : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900",
          )}
        >
          <div className="space-y-2">
            <label htmlFor="s-rights" className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                id="s-rights"
                name="rights"
                type="checkbox"
                className="mt-0.5 size-4 accent-sky-600"
                checked={form.rights}
                onChange={(e) => set("rights", e.target.checked)}
                aria-invalid={!!errors.rights}
                aria-describedby={errors.rights ? "s-rights-err" : undefined}
              />
              <span className="leading-relaxed text-slate-800 dark:text-slate-200">
                {t("submit.rights")}
              </span>
            </label>
            {errors.rights && (
              <p
                id="s-rights-err"
                role="alert"
                className="pl-7 text-xs font-medium text-red-600 dark:text-red-400"
              >
                {errors.rights}
              </p>
            )}
          </div>

          {closedNotice}

          {adminMode && (
            <fieldset className="rounded-xl bg-amber-50 px-3.5 py-3 dark:bg-amber-950/35">
              <legend className="sr-only">{t("submit.adminWhen")}</legend>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-amber-950 dark:text-amber-100">
                <ShieldCheck className="size-4 shrink-0" />
                {[true, false].map((now) => (
                  <label key={String(now)} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="publish-when"
                      className="size-4 accent-sky-600"
                      checked={publishNow === now}
                      onChange={() => setPublishNow(now)}
                    />
                    {t(now ? "submit.sendStaff" : "submit.adminHold")}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div className="flex flex-col gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {missingCount === 0
                ? adminMode && publishNow
                  ? t("submit.readyToPublish")
                  : t("submit.readyToSubmit")
                : t("submit.fixMissing", { n: missingCount })}
            </p>
            <Button
              type="submit"
              size="lg"
              disabled={busy || blockedOut}
              className="w-full gap-2 sm:w-auto sm:min-w-44"
            >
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
                    ? t(publishNow ? "submit.sendStaff" : "submit.adminHold")
                    : t("submit.send")}
            </Button>
          </div>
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
        title={
          edit ? t("submit.editTitle") : t(adminMode ? "submit.adminTitle" : "exams.submitTitle")
        }
        subtitle={
          edit
            ? t("submit.editBody")
            : adminMode
              ? t("submit.adminBody")
              : form.inputMode === "text"
                ? t("exams.submitTextBody")
                : t("exams.submitBody")
        }
        stats={
          <>
            <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/85 px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200">
              {t("submit.statFormats")}
            </span>
            <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/85 px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200">
              {t("submit.statLimits")}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-2xs dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="size-3.5" />{" "}
              {t(adminMode ? "submit.adminBadge" : "submit.statReview")}
            </span>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <AppLink
            href="/blog?tab=papers"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            ← {t("exams.backToAll")}
          </AppLink>
          {adminMode && (
            <AppLink
              href="/admin?section=pastExams"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 shadow-sm hover:border-amber-400 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <span>{t("submit.adminQueue")}</span>
              {!!waiting && (
                <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-bold tabular-nums dark:bg-amber-900">
                  {waiting}
                </span>
              )}
            </AppLink>
          )}
          {mounted && user && (
            <AppLink
              href="/past-exams/mine"
              className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-white/90 px-4 py-2 text-sm font-semibold text-sky-800 shadow-sm hover:border-sky-300 hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200"
            >
              <span>{t("exams.mine")}</span>
              {myCounts.total > 0 && (
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold tabular-nums text-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                  {myCounts.total}
                </span>
              )}
            </AppLink>
          )}
        </div>
      </BlogHero>
      <Container className="py-8 pb-24 sm:py-10 lg:pb-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0">{body}</div>
          <aside
            className="space-y-4 lg:sticky lg:top-20 lg:self-start"
            aria-label={
              form.inputMode === "text"
                ? t("submit.guidelinesTextTitle")
                : t("submit.guidelinesTitle")
            }
          >
            {mounted && user && !done && (
              <>
                <ExamLivePreviewCard {...cardProps} onOpen={() => setPreviewOpen(true)} />
                <SubmitChecklistCard items={checklist} />
              </>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 font-serif text-base font-bold">
                {form.inputMode === "text"
                  ? t("submit.guidelinesTextTitle")
                  : t("submit.guidelinesTitle")}
              </h2>
              <ul className="space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {(form.inputMode === "text"
                  ? ([
                      "submit.guide1Text",
                      "submit.guide2",
                      "submit.guide3Text",
                      "submit.guide4",
                    ] as const)
                  : (["submit.guide1", "submit.guide2", "submit.guide3", "submit.guide4"] as const)
                )
                  // Admins publish directly, so the "a reviewer checks first" line is not for them.
                  .filter((k) => !adminMode || k !== "submit.guide4")
                  .map((k) => (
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
                className="block rounded-2xl border border-dashed border-sky-300 bg-sky-50/60 px-4 py-3 text-center text-sm font-semibold text-sky-800 transition hover:bg-sky-50 dark:border-sky-800 dark:bg-sky-950/20 dark:text-sky-200"
              >
                <span className="block">{t("exams.mine")} →</span>
                {myCounts.total > 0 && (
                  <span className="mt-1 block text-xs font-medium text-sky-700/80 dark:text-sky-300/80">
                    {[
                      myCounts.verified > 0 ? `${myCounts.verified} verified` : null,
                      myCounts.pending > 0 ? `${myCounts.pending} pending` : null,
                      myCounts.rejected > 0 ? `${myCounts.rejected} needs changes` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </AppLink>
            )}
          </aside>
        </div>
      </Container>
      {previewOpen && (
        <ExamSubmitFullPreview
          title={previewTitle}
          inputMode={form.inputMode}
          paper={form.paper}
          answer={form.answer}
          paperText={form.paperText}
          answerText={form.answerText}
          card={<ExamLivePreviewCard {...cardProps} />}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </PageShell>
  );
}
