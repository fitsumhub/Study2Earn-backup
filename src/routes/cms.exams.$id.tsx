import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  deleteExamFn,
  getExamForEditFn,
  getExamTaxonomyFn,
  listAdminExamsFn,
  restoreExamFn,
  reviewExamFn,
  updateExamFn,
} from "@/lib/api/exams.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  ACCESS_TIERS,
  EXAM_LANGUAGES,
  EXAM_LANGUAGE_LABELS,
  EXAM_STATUS_LABELS,
  EXAM_TYPES,
  EXAM_TYPE_LABELS,
  SEMESTERS,
  SEMESTER_LABELS,
  roleCan,
  type AccessTier,
  type ExamLanguage,
  type ExamType,
  type Semester,
} from "@/lib/platform/constants";
import { formatAcademicYear } from "@/lib/platform/text";
import type { ExamEditorDto, ExamFileDto, ExamInputDto } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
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
import { Textarea } from "@/components/ui/textarea";
import { CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import {
  ConfirmAction,
  Field,
  NativeSelect,
  Pill,
  STATUS_TONE,
  fmtDateTime,
  useDebounced,
} from "@/components/cms/cms-ui";
import { ExamFileSlot, type ExamSlotFile } from "@/components/platform/exam-file-slot";
import { ExamPdfPreview } from "@/components/platform/exam-pdf-preview";
import { ExamPhotoGallery } from "@/components/platform/exam-photo-gallery";
import { ExamTextViewer } from "@/components/platform/exam-text-viewer";
import { ExamTextFields } from "@/components/platform/paste-exam-composer";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

export const Route = createFileRoute("/cms/exams/$id")({ component: ExamReview });

type Form = {
  universityId: string;
  facultyId: string;
  departmentId: string;
  courseId: string;
  courseName: string;
  courseCode: string;
  yearStart: number;
  semester: Semester;
  examType: ExamType;
  language: ExamLanguage;
  description: string;
  uploaderName: string;
  title: string;
  slug: string;
  access: AccessTier;
  seoTitle: string;
  seoDescription: string;
  relatedExamId: string;
  file: ExamFileDto | null;
  extraFiles: ExamFileDto[];
  answerFile: ExamFileDto | null;
  answerExtraFiles: ExamFileDto[];
  paperText: string;
  answerText: string;
};

const toForm = (x: ExamEditorDto): Form => ({
  universityId: x.universityId ?? "",
  facultyId: x.facultyId ?? "",
  departmentId: x.departmentId ?? "",
  courseId: x.courseId ?? "",
  courseName: x.courseName,
  courseCode: x.courseCode ?? "",
  yearStart: x.yearStart,
  semester: x.semester,
  examType: x.examType,
  language: x.language,
  description: x.description ?? "",
  uploaderName: x.uploaderName ?? "",
  title: x.title,
  slug: x.slug,
  access: x.access,
  seoTitle: x.seoTitle ?? "",
  seoDescription: x.seoDescription ?? "",
  relatedExamId: x.relatedExamId ?? "",
  file: x.file,
  extraFiles: x.extraFiles ?? [],
  answerFile: x.answerFile,
  answerExtraFiles: x.answerExtraFiles ?? [],
  paperText: x.paperText ?? "",
  answerText: x.answerText ?? "",
});

const REJECT_REASONS = [
  "The photos or PDF are hard to read (blurry, cut off or rotated). Please upload clearer pages.",
  "Some pages are missing. Please upload the complete paper.",
  "The course, year or university doesn't match the paper. Please correct the details.",
  "This paper is already in the archive.",
  "This doesn't look like an exam paper.",
];

function ExamReview() {
  const { id } = Route.useParams();
  const { user } = usePlatformSession();
  const qc = useQueryClient();
  const router = useRouter();
  const allowed =
    !!user && (roleCan(user.role, "exam.manage") || roleCan(user.role, "submissions.review"));
  const manager = !!user && roleCan(user.role, "exam.manage");

  const exam = useQuery({
    queryKey: ["platform", "cms", "exam", id],
    queryFn: async () => unwrap(getExamForEditFn({ data: { id } })),
    enabled: allowed,
  });
  const tax = useQuery({
    queryKey: ["platform", "exam-taxonomy"],
    queryFn: async () => unwrap(getExamTaxonomyFn()),
    enabled: allowed,
    staleTime: 300_000,
  });
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "reject" | "archive">(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (exam.data) setForm(toForm(exam.data));
  }, [exam.data]);

  const x = exam.data;
  const dirty = useMemo(
    () => !!x && !!form && JSON.stringify(toForm(x)) !== JSON.stringify(form),
    [x, form],
  );

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["platform", "cms"] });
    await qc.invalidateQueries({ queryKey: ["platform", "exams"] });
  };

  const run = async (label: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(label);
    try {
      await fn();
      toast.success(ok);
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    run(
      "save",
      async () => {
        if (!form || !x) return;
        const patch: Partial<ExamInputDto> = {
          universityId: form.universityId || null,
          facultyId: form.facultyId || null,
          departmentId: form.departmentId || null,
          yearStart: form.yearStart,
          semester: form.semester,
          examType: form.examType,
          language: form.language,
          description: form.description.trim() || null,
          uploaderName: form.uploaderName.trim() || null,
          fileId: form.file?.id ?? null,
          extraFileIds: form.extraFiles.map((f) => f.id),
          answerFileId: form.answerFile?.id ?? null,
          answerExtraFileIds: form.answerFile ? form.answerExtraFiles.map((f) => f.id) : [],
          paperText: !form.file ? form.paperText.trim() || null : null,
          answerText: !form.answerFile ? form.answerText.trim() || null : null,
        };
        if (form.courseId) patch.courseId = form.courseId;
        else
          Object.assign(patch, {
            courseId: null,
            courseName: form.courseName.trim(),
            courseCode: form.courseCode.trim() || null,
          });
        if (manager) {
          Object.assign(patch, {
            title: form.title.trim() || null,
            slug: form.slug.trim() || null,
            access: form.access,
            relatedExamId: form.relatedExamId || null,
            seoTitle: form.seoTitle.trim() || null,
            seoDescription: form.seoDescription.trim() || null,
          });
        }
        const res = await unwrap(updateExamFn({ data: { id, patch } }));
        if (res.slug !== x.slug)
          toast.message(
            `The paper's address is now /past-exams/${res.slug}${x.verifiedAt ? " (the old one redirects)" : ""}.`,
          );
      },
      "Changes saved.",
    );

  const decide = (decision: "verify" | "reject" | "archive" | "unarchive", note?: string) =>
    run(
      decision,
      async () => {
        if (decision === "verify" && dirty)
          throw new Error("Save your changes first, then publish.");
        await unwrap(reviewExamFn({ data: { id, decision, reason: note || null } }));
        setDialog(null);
        setReason("");
      },
      decision === "verify"
        ? "Published — the paper is live."
        : decision === "reject"
          ? "Sent back to the submitter with your note."
          : decision === "archive"
            ? "Archived."
            : "Back on the site.",
    );

  if (!user) return null;
  if (!allowed) return <NoAccess what="past-exam reviews" />;
  if (exam.isError)
    return <ErrorState message={errorMessage(exam.error)} onRetry={() => void exam.refetch()} />;
  if (!x || !form) return <Skeleton className="h-[70vh] rounded-2xl" />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));
  const t = tax.data;
  const depts = (t?.departments ?? []).filter(
    (d) => !form.facultyId || d.facultyId === form.facultyId,
  );
  const courses = (t?.courses ?? []).filter(
    (c) => !form.departmentId || c.departmentId === form.departmentId || c.departmentId === null,
  );
  const years: number[] = [];
  for (let y = t?.yearMax ?? new Date().getFullYear(); y >= (t?.yearMin ?? 2000); y--)
    years.push(y);
  const status = x.deleted ? "trashed" : x.status;

  return (
    <div>
      <CmsPageHeader
        back={{ href: "/cms/exams", label: "Past exams" }}
        title={<span className="break-words">{x.title}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Pill tone={STATUS_TONE[status]}>
              {x.deleted ? "In trash" : EXAM_STATUS_LABELS[x.status].en}
            </Pill>
            <span>Added {fmtDateTime(x.createdAt)}</span>
            {x.verifiedAt && <span>· Published {fmtDateTime(x.verifiedAt)}</span>}
          </span>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <AppLink href={`/past-exams/${x.slug}`} target="_blank" rel="noopener">
                <ExternalLink className="size-4" /> Open page
              </AppLink>
            </Button>
            {x.deleted ? (
              manager && (
                <Button
                  size="sm"
                  disabled={!!busy}
                  onClick={() =>
                    void run(
                      "restore",
                      () => unwrap(restoreExamFn({ data: { id } })),
                      "Restored from the trash.",
                    )
                  }
                >
                  <RotateCcw className="size-4" /> Restore
                </Button>
              )
            ) : (
              <>
                {x.canReview && x.status !== "verified" && x.status !== "archived" && (
                  <Button
                    size="sm"
                    disabled={!!busy}
                    onClick={() => void decide("verify")}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    {busy === "verify" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-4" />
                    )}{" "}
                    Publish
                  </Button>
                )}
                {x.canReview && x.status === "pending" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => setDialog("reject")}
                  >
                    <Undo2 className="size-4" /> Send back
                  </Button>
                )}
                {manager && x.status === "verified" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => setDialog("archive")}
                  >
                    <Archive className="size-4" /> Archive
                  </Button>
                )}
                {manager && x.status === "archived" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => void decide("unarchive")}
                  >
                    <ArchiveRestore className="size-4" /> Put back online
                  </Button>
                )}
                {manager && (
                  <ConfirmAction
                    destructive
                    title="Move this paper to the trash?"
                    description="It disappears from the site and search straight away. You can restore it from the Trash tab."
                    confirmLabel="Move to trash"
                    onConfirm={() =>
                      run(
                        "trash",
                        async () => {
                          await unwrap(deleteExamFn({ data: { id } }));
                          await router.navigate({ to: "/cms/exams" });
                        },
                        "Moved to the trash.",
                      )
                    }
                    trigger={
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        disabled={!!busy}
                      >
                        <Trash2 className="size-4" /> Trash
                      </Button>
                    }
                  />
                )}
              </>
            )}
          </>
        }
      />

      {x.status === "rejected" && x.rejectReason && (
        <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100">
          <strong>Sent back:</strong> {x.rejectReason}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          {form.file ? (
            form.file.kind === "image" || form.extraFiles.length > 0 ? (
              <ExamPhotoGallery
                key={[form.file.id, ...form.extraFiles.map((f) => f.id)].join(":")}
                photos={[form.file.url, ...form.extraFiles.map((f) => f.url)]}
                title={x.title}
                sizeBytes={form.file.size + form.extraFiles.reduce((s, f) => s + f.size, 0)}
              />
            ) : (
              <ExamPdfPreview
                key={form.file.id}
                url={form.file.url}
                title={x.title}
                sizeBytes={form.file.size}
                pageCount={form.file.pageCount}
              />
            )
          ) : form.paperText.trim() ? (
            <ExamTextViewer text={form.paperText} title={x.title} />
          ) : (
            <Panel>
              <p className="text-sm text-slate-500">No file or text attached.</p>
            </Panel>
          )}
          {!form.answerFile && form.answerText.trim() && (
            <details className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <summary className="cursor-pointer text-sm font-semibold">
                Answer key text preview
              </summary>
              <div className="mt-3">
                <ExamTextViewer text={form.answerText} title={`${x.title} — answer key`} />
              </div>
            </details>
          )}
          {form.answerFile && (
            <details className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <summary className="cursor-pointer text-sm font-semibold">Answer key preview</summary>
              <div className="mt-3">
                {form.answerFile.kind === "image" || form.answerExtraFiles.length > 0 ? (
                  <ExamPhotoGallery
                    key={[form.answerFile.id, ...form.answerExtraFiles.map((f) => f.id)].join(":")}
                    photos={[form.answerFile.url, ...form.answerExtraFiles.map((f) => f.url)]}
                    title={`${x.title} — answer key`}
                    sizeBytes={
                      form.answerFile.size + form.answerExtraFiles.reduce((s, f) => s + f.size, 0)
                    }
                  />
                ) : (
                  <ExamPdfPreview
                    key={form.answerFile.id}
                    url={form.answerFile.url}
                    title={`${x.title} — answer key`}
                    sizeBytes={form.answerFile.size}
                    pageCount={form.answerFile.pageCount}
                  />
                )}
              </div>
            </details>
          )}
        </div>

        <div className="space-y-6">
          <Panel title="Submission">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-slate-500">Shared by</dt>
              <dd>{x.submitter ? `${x.submitter.name} · ${x.submitter.email}` : "Staff upload"}</dd>
              <dt className="text-slate-500">Shown as</dt>
              <dd>{x.uploaderName ?? "—"}</dd>
              {x.submission?.proposedUniversity && (
                <>
                  <dt className="text-slate-500">Typed university</dt>
                  <dd className="font-medium text-amber-800 dark:text-amber-200">
                    {x.submission.proposedUniversity}
                  </dd>
                </>
              )}
              {x.submission?.proposedDepartment && (
                <>
                  <dt className="text-slate-500">Typed department</dt>
                  <dd className="font-medium text-amber-800 dark:text-amber-200">
                    {x.submission.proposedDepartment}
                  </dd>
                </>
              )}
              {x.submission?.proposedCourse && (
                <>
                  <dt className="text-slate-500">Typed course</dt>
                  <dd className="font-medium text-amber-800 dark:text-amber-200">
                    {x.submission.proposedCourse}
                  </dd>
                </>
              )}
              {x.submission?.note && (
                <>
                  <dt className="text-slate-500">Note</dt>
                  <dd className="whitespace-pre-line">{x.submission.note}</dd>
                </>
              )}
              {x.submission?.reviewNote && (
                <>
                  <dt className="text-slate-500">Review note</dt>
                  <dd>{x.submission.reviewNote}</dd>
                </>
              )}
            </dl>
            {(x.submission?.proposedUniversity ||
              x.submission?.proposedDepartment ||
              x.submission?.proposedCourse) && (
              <p className="mt-3 text-xs text-slate-500">
                Typed names aren't in the lists yet: pick the matching entry below, or{" "}
                <AppLink
                  href="/cms/taxonomy"
                  className="font-semibold text-sky-700 hover:underline dark:text-sky-300"
                >
                  add it under Taxonomy
                </AppLink>{" "}
                first.
              </p>
            )}
          </Panel>

          {x.similar.length > 0 && (
            <Panel title="Possible duplicates">
              <p className="mb-2 text-xs text-slate-500">
                Same course, year and type. Compare before publishing.
              </p>
              <ul className="space-y-2 text-sm">
                {x.similar.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50"
                  >
                    <AppLink
                      href={`/cms/exams/${s.id}`}
                      className="min-w-0 truncate font-medium hover:underline"
                    >
                      {s.title}
                    </AppLink>
                    <Pill tone={STATUS_TONE[s.status]}>{EXAM_STATUS_LABELS[s.status].en}</Pill>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title="Details" bodyClassName="space-y-4">
            {!x.canEdit && (
              <p className="text-sm text-amber-700 dark:text-amber-300">
                Only editors can change a paper's details.
              </p>
            )}
            <fieldset disabled={!x.canEdit || !!busy} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="University" htmlFor="ex-uni">
                  <NativeSelect
                    id="ex-uni"
                    value={form.universityId}
                    onChange={(e) => set("universityId", e.target.value)}
                  >
                    <option value="">— Not listed / national —</option>
                    {t?.universities.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                        {u.shortName ? ` (${u.shortName})` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Faculty / college" htmlFor="ex-fac">
                  <NativeSelect
                    id="ex-fac"
                    value={form.facultyId}
                    onChange={(e) =>
                      setForm((f) =>
                        f ? { ...f, facultyId: e.target.value, departmentId: "" } : f,
                      )
                    }
                  >
                    <option value="">— Any —</option>
                    {t?.faculties.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field
                  label="Department"
                  htmlFor="ex-dept"
                  hint="Optional for common (freshman) courses."
                >
                  <NativeSelect
                    id="ex-dept"
                    value={form.departmentId}
                    onChange={(e) => set("departmentId", e.target.value)}
                  >
                    <option value="">— None —</option>
                    {depts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field
                  label="Course from the catalogue"
                  htmlFor="ex-course"
                  hint="Or leave empty and type the course below."
                >
                  <NativeSelect
                    id="ex-course"
                    value={form.courseId}
                    onChange={(e) => {
                      const c = t?.courses.find((cc) => cc.id === e.target.value);
                      setForm((f) =>
                        f
                          ? {
                              ...f,
                              courseId: e.target.value,
                              courseName: c?.name ?? f.courseName,
                              courseCode: c?.code ?? (e.target.value ? "" : f.courseCode),
                            }
                          : f,
                      );
                    }}
                  >
                    <option value="">— Type it instead —</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.code ? ` (${c.code})` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
              {!form.courseId && (
                <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                  <Field label="Course name" htmlFor="ex-cname">
                    <Input
                      id="ex-cname"
                      value={form.courseName}
                      onChange={(e) => set("courseName", e.target.value)}
                      maxLength={120}
                    />
                  </Field>
                  <Field label="Course code" htmlFor="ex-ccode">
                    <Input
                      id="ex-ccode"
                      value={form.courseCode}
                      onChange={(e) => set("courseCode", e.target.value)}
                      maxLength={24}
                      placeholder="e.g. MATH 1041"
                    />
                  </Field>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Academic year" htmlFor="ex-year">
                  <NativeSelect
                    id="ex-year"
                    value={form.yearStart}
                    onChange={(e) => set("yearStart", Number(e.target.value))}
                  >
                    {!years.includes(form.yearStart) && (
                      <option value={form.yearStart}>{formatAcademicYear(form.yearStart)}</option>
                    )}
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {formatAcademicYear(y)}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Semester" htmlFor="ex-sem">
                  <NativeSelect
                    id="ex-sem"
                    value={form.semester}
                    onChange={(e) => set("semester", e.target.value as Semester)}
                  >
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {SEMESTER_LABELS[s].en}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Type" htmlFor="ex-type">
                  <NativeSelect
                    id="ex-type"
                    value={form.examType}
                    onChange={(e) => set("examType", e.target.value as ExamType)}
                  >
                    {EXAM_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {EXAM_TYPE_LABELS[s].en}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Language" htmlFor="ex-lang">
                  <NativeSelect
                    id="ex-lang"
                    value={form.language}
                    onChange={(e) => set("language", e.target.value as ExamLanguage)}
                  >
                    {EXAM_LANGUAGES.map((s) => (
                      <option key={s} value={s}>
                        {EXAM_LANGUAGE_LABELS[s].en}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
              <Field
                label="Description"
                htmlFor="ex-desc"
                hint="Shown on the paper's page. Topics covered, number of questions, time allowed…"
              >
                <Textarea
                  id="ex-desc"
                  rows={3}
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                  maxLength={800}
                />
              </Field>
              <Field label="Credit shown as" htmlFor="ex-up">
                <Input
                  id="ex-up"
                  value={form.uploaderName}
                  onChange={(e) => set("uploaderName", e.target.value)}
                  maxLength={60}
                />
              </Field>

              {!form.file && (
                <ExamTextFields
                  compact
                  paperText={form.paperText}
                  onPaperTextChange={(v) => set("paperText", v)}
                  answerText={form.answerText}
                  onAnswerTextChange={(v) => set("answerText", v)}
                />
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <ExamFileSlot
                  label="Paper (PDF or photos)"
                  required={!form.paperText.trim()}
                  allowRemove={!!form.paperText.trim()}
                  compact
                  value={
                    form.file
                      ? ({
                          id: form.file.id,
                          url: form.file.url,
                          kind: form.file.kind ?? (form.extraFiles.length > 0 ? "image" : "pdf"),
                          name:
                            form.extraFiles.length > 0
                              ? `${1 + form.extraFiles.length} exam photos`
                              : form.file.name,
                          size:
                            form.file.size + form.extraFiles.reduce((sum, ef) => sum + ef.size, 0),
                          pageCount:
                            form.extraFiles.length > 0
                              ? 1 + form.extraFiles.length
                              : form.file.pageCount,
                          extraFiles: form.extraFiles.map((ef) => ({
                            id: ef.id,
                            url: ef.url,
                            name: ef.name,
                            size: ef.size,
                          })),
                        } satisfies ExamSlotFile)
                      : null
                  }
                  onChange={(f) =>
                    setForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            file: f
                              ? {
                                  id: f.id,
                                  url: f.url ?? `/api/files/${f.id}`,
                                  kind: f.kind,
                                  name: f.name,
                                  size: f.size,
                                  pageCount: f.pageCount,
                                }
                              : null,
                            extraFiles: (f?.extraFiles ?? []).map((ef) => ({
                              id: ef.id,
                              url: ef.url ?? `/api/files/${ef.id}`,
                              kind: "image",
                              name: ef.name,
                              size: ef.size,
                              pageCount: null,
                            })),
                          }
                        : prev,
                    )
                  }
                  suggestedName={form.courseCode || form.courseName || undefined}
                />
                <ExamFileSlot
                  label="Answer key (PDF or photos)"
                  compact
                  value={
                    form.answerFile
                      ? ({
                          id: form.answerFile.id,
                          url: form.answerFile.url,
                          kind:
                            form.answerFile.kind ??
                            (form.answerExtraFiles.length > 0 ? "image" : "pdf"),
                          name:
                            form.answerExtraFiles.length > 0
                              ? `${1 + form.answerExtraFiles.length} answer photos`
                              : form.answerFile.name,
                          size:
                            form.answerFile.size +
                            form.answerExtraFiles.reduce((sum, ef) => sum + ef.size, 0),
                          pageCount:
                            form.answerExtraFiles.length > 0
                              ? 1 + form.answerExtraFiles.length
                              : form.answerFile.pageCount,
                          extraFiles: form.answerExtraFiles.map((ef) => ({
                            id: ef.id,
                            url: ef.url,
                            name: ef.name,
                            size: ef.size,
                          })),
                        } satisfies ExamSlotFile)
                      : null
                  }
                  onChange={(f) =>
                    setForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            answerFile: f
                              ? {
                                  id: f.id,
                                  url: f.url ?? `/api/files/${f.id}`,
                                  kind: f.kind,
                                  name: f.name,
                                  size: f.size,
                                  pageCount: f.pageCount,
                                }
                              : null,
                            answerExtraFiles: (f?.extraFiles ?? []).map((ef) => ({
                              id: ef.id,
                              url: ef.url ?? `/api/files/${ef.id}`,
                              kind: "image",
                              name: ef.name,
                              size: ef.size,
                              pageCount: null,
                            })),
                          }
                        : prev,
                    )
                  }
                  suggestedName={
                    form.courseCode || form.courseName
                      ? `${form.courseCode || form.courseName}-answers`
                      : "answer-key"
                  }
                />
              </div>

              {manager && (
                <div className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <p className="text-sm font-bold">Editor settings</p>
                  <Field
                    label="Title"
                    htmlFor="ex-title"
                    hint="Leave as generated unless it reads badly; generated titles follow the details automatically."
                  >
                    <Input
                      id="ex-title"
                      value={form.title}
                      onChange={(e) => set("title", e.target.value)}
                      maxLength={180}
                    />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Address"
                      htmlFor="ex-slug"
                      hint={
                        x.verifiedAt ? "Changing it keeps the old link working (301)." : undefined
                      }
                    >
                      <div className="flex items-center rounded-md border border-input focus-within:ring-[3px] focus-within:ring-ring/50">
                        <span className="pl-3 text-xs text-slate-500">/past-exams/</span>
                        <input
                          id="ex-slug"
                          value={form.slug}
                          onChange={(e) => set("slug", e.target.value)}
                          className="h-9 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none"
                        />
                      </div>
                    </Field>
                    <Field
                      label="Access"
                      htmlFor="ex-access"
                      hint="Premium papers need an active Premium membership (when Premium is switched on)."
                    >
                      <NativeSelect
                        id="ex-access"
                        value={form.access}
                        onChange={(e) => set("access", e.target.value as AccessTier)}
                      >
                        {ACCESS_TIERS.map((a) => (
                          <option key={a} value={a}>
                            {a === "free" ? "Free" : "Premium"}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                  </div>
                  <RelatedPicker
                    value={form.relatedExamId}
                    selfId={x.id}
                    onChange={(v) => set("relatedExamId", v)}
                  />
                  <Field
                    label="Search title"
                    htmlFor="ex-seot"
                    hint={`${form.seoTitle.length}/90 · leave empty to use the paper title`}
                  >
                    <Input
                      id="ex-seot"
                      value={form.seoTitle}
                      onChange={(e) => set("seoTitle", e.target.value)}
                      maxLength={90}
                    />
                  </Field>
                  <Field
                    label="Search description"
                    htmlFor="ex-seod"
                    hint={`${form.seoDescription.length}/200 · leave empty for an automatic one`}
                  >
                    <Textarea
                      id="ex-seod"
                      rows={2}
                      value={form.seoDescription}
                      onChange={(e) => set("seoDescription", e.target.value)}
                      maxLength={200}
                    />
                  </Field>
                </div>
              )}
            </fieldset>

            {x.canEdit && (
              <div className="sticky bottom-3 z-10 flex items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
                {dirty && (
                  <span className="mr-auto pl-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                    Unsaved changes
                  </span>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!dirty || !!busy}
                  onClick={() => setForm(toForm(x))}
                >
                  Discard
                </Button>
                <Button size="sm" disabled={!dirty || !!busy} onClick={() => void save()}>
                  {busy === "save" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}{" "}
                  Save changes
                </Button>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "reject" ? "Send this paper back" : "Archive this paper"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "reject"
                ? "The submitter gets your note and can fix the details or upload a better scan."
                : "Archived papers leave the site and search but stay in the studio. Add an internal note if useful."}
            </DialogDescription>
          </DialogHeader>
          {dialog === "reject" && (
            <div className="flex flex-wrap gap-1.5">
              {REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-left text-xs hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-sky-900/50"
                >
                  {r.split(".")[0]}
                </button>
              ))}
            </div>
          )}
          <Textarea
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            placeholder={
              dialog === "reject" ? "What should they change?" : "Why is it archived? (optional)"
            }
            aria-label="Note"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              disabled={!!busy || (dialog === "reject" && reason.trim().length < 5)}
              onClick={() => void decide(dialog === "reject" ? "reject" : "archive", reason.trim())}
              className={cn(dialog === "reject" && "bg-rose-600 text-white hover:bg-rose-700")}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {dialog === "reject" ? "Send back" : "Archive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RelatedPicker({
  value,
  selfId,
  onChange,
}: {
  value: string;
  selfId: string;
  onChange: (v: string) => void;
}) {
  const [text, setText] = useState("");
  const q = useDebounced(text, 300);
  const current = useQuery({
    queryKey: ["platform", "cms", "exam", value],
    queryFn: async () => unwrap(getExamForEditFn({ data: { id: value } })),
    enabled: !!value,
  });
  const results = useQuery({
    queryKey: ["platform", "cms", "exam-pick", q],
    queryFn: async () => unwrap(listAdminExamsFn({ data: { q, status: "verified", pageSize: 6 } })),
    enabled: q.trim().length >= 2,
  });
  return (
    <Field
      label="Linked paper"
      hint="For an answer sheet or solution: link the exam it answers (and the other way round)."
    >
      {value ? (
        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/50">
          <span className="min-w-0 flex-1 truncate">{current.data?.title ?? "Loading…"}</span>
          <button
            type="button"
            className="text-xs font-semibold text-rose-700 hover:underline dark:text-rose-300"
            onClick={() => onChange("")}
          >
            Unlink
          </button>
        </div>
      ) : (
        <div className="relative">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search published papers…"
            aria-label="Search papers to link"
          />
          {results.data && q.trim().length >= 2 && (
            <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {results.data.items.filter((r) => r.id !== selfId).length === 0 && (
                <li className="px-3 py-2 text-sm text-slate-500">No published paper matches.</li>
              )}
              {results.data.items
                .filter((r) => r.id !== selfId)
                .map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-sky-50 dark:hover:bg-slate-800"
                      onClick={() => {
                        onChange(r.id);
                        setText("");
                      }}
                    >
                      {r.title}
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </Field>
  );
}
