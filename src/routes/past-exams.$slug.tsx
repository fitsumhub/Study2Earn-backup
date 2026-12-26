import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import {
  AlignLeft,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSearch,
  FileText,
  Flag,
  Lock,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { getExamFn, recordExamViewFn } from "@/lib/api/exams.functions";
import { unwrap } from "@/lib/api/client";
import {
  EXAM_LANGUAGE_LABELS,
  SEMESTER_LABELS,
  pick as pickLabel,
  type ReportReason,
} from "@/lib/platform/constants";
import { examSchema, clip } from "@/lib/platform/seo";
import { visitorId } from "@/lib/platform/visitor";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { Button } from "@/components/ui/button";
import { BookmarkButton, ReportDialog, ShareMenu } from "@/components/platform/actions";
import { ExamCard, ExamTypeBadge, examTypeLabel, yearLabel } from "@/components/platform/cards";
import { PromoSlot } from "@/components/platform/promo-slot";
import { ExamPdfPreview } from "@/components/platform/exam-pdf-preview";
import { ExamPhotoGallery } from "@/components/platform/exam-photo-gallery";
import { ExamTextViewer } from "@/components/platform/exam-text-viewer";
import {
  AppLink,
  Container,
  EmptyState,
  PageShell,
  SectionHeading,
  formatBytes,
  formatCount,
  formatDate,
} from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/past-exams/$slug")({
  loader: async ({ params }) => {
    const res = await unwrap(getExamFn({ data: { slug: params.slug } }));
    if (!res) throw notFound();
    if ("redirect" in res) throw redirect({ to: res.redirect as never, statusCode: 301 });
    return res.exam;
  },
  head: ({ loaderData: e }) => {
    if (!e)
      return {
        meta: [{ title: "Paper not found — Study2Earn" }, { name: "robots", content: "noindex" }],
      };
    const kw = [
      e.courseName,
      e.courseCode,
      e.university?.name,
      e.department?.name,
      `${e.yearStart - 7} E.C.`,
      "past exam",
      "PDF",
    ]
      .filter(Boolean)
      .join(", ");
    return buildSeoHead({
      title: `${e.seo.title} | Study2Earn`,
      description: clip(e.seo.description),
      path: `/past-exams/${e.slug}`,
      noindex: e.seo.noindex,
      keywords: kw,
      plainKeywords: true,
    });
  },
  notFoundComponent: ExamNotFound,
  component: ExamPage,
});

const REPORT_REASONS_FOR_EXAM: ReportReason[] = [
  "incorrect",
  "wrong_course",
  "duplicate",
  "copyright",
  "low_quality",
  "inappropriate",
  "other",
];

function ExamNotFound() {
  const { t } = useLang();
  return (
    <PageShell>
      <Container narrow className="py-16">
        <EmptyState
          icon={FileSearch}
          title={t("exams.notFoundTitle")}
          body={t("exams.notFoundBody")}
          action={
            <AppLink
              href="/blog?tab=papers"
              className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
            >
              {t("exams.backToAll")}
            </AppLink>
          }
        />
      </Container>
    </PageShell>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2.5 last:border-0 dark:border-slate-800">
      <dt className="shrink-0 text-sm text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium">{children}</dd>
    </div>
  );
}

const factLink = "text-sky-700 hover:underline dark:text-sky-300";

function ExamPage() {
  const e = Route.useLoaderData();
  const { lang, t, text } = useLang();
  const { can, user } = usePlatformSession();
  const [view, setView] = useState<"paper" | "answers">("paper");
  const live = e.status === "verified";
  const isStaff = can("exam.manage") || can("submissions.review");
  const owner = !!e.viewer?.isOwner;

  // Count the visit (once per visitor per half hour — the server decides) and put it in "recently viewed".
  useEffect(() => {
    if (!live) return;
    void unwrap(
      recordExamViewFn({
        data: { examId: e.id, visitor: visitorId(), referrer: document.referrer || null, lang },
      }),
    ).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.id, live]);

  // A different paper (e.g. via "more for this course") starts on its own question paper again.
  useEffect(() => setView("paper"), [e.id]);

  const uni = e.university ? text(e.university.name, e.university.nameAm) : null;
  const dept = e.department ? text(e.department.name, e.department.nameAm) : null;
  const fac = e.faculty ? text(e.faculty.name, e.faculty.nameAm) : null;
  const courseTitle = e.courseCode ? `${e.courseName} (${e.courseCode})` : e.courseName;
  const semester = pickLabel(SEMESTER_LABELS[e.semester], lang);
  const downloadPaper = `/api/exams/${e.slug}/download?kind=paper`;
  const downloadAnswers = `/api/exams/${e.slug}/download?kind=answer`;
  const hasKeyFile = !!e.answerFileUrl;
  const hasKeyContent = !!(e.answerFileUrl || e.answerText);
  const hasPaperContent = !!(e.fileUrl || e.paperText);
  const photoLabel = (n: number) => (n === 1 ? t("exams.photoOne") : t("exams.photoPages", { n }));

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
    { name: "Past Papers", path: "/blog?tab=papers" },
    ...(e.university
      ? [
          {
            name: e.university.shortName ?? e.university.name,
            path: `/past-exams/university/${e.university.slug}`,
          },
        ]
      : []),
    ...(e.courseSlug ? [{ name: e.courseName, path: `/past-exams/course/${e.courseSlug}` }] : []),
    { name: e.title, path: `/past-exams/${e.slug}` },
  ];

  const showFile = view === "answers" && e.answerFileUrl ? e.answerFileUrl : e.fileUrl;
  const showPhotos = view === "answers" ? e.answerPhotoUrls : e.photoUrls;
  const showText = view === "answers" ? e.answerText : e.fileKind === "text" ? e.paperText : null;
  const showPages = view === "answers" ? e.answerPages : e.pageCount;
  const showSize = view === "answers" ? e.answerFileSize : e.fileSize;
  const viewingPhotos = view === "answers" ? e.answerPhotoUrls.length > 0 : showPhotos.length > 0;
  const viewingText =
    view === "answers"
      ? !e.answerFileUrl && !!e.answerText
      : e.fileKind === "text" && !!e.paperText;

  return (
    <PageShell>
      <JsonLd data={[buildBreadcrumbSchema(crumbs), ...(live ? [examSchema(e)] : [])]} />

      <section className="border-b border-sky-200/80 bg-gradient-to-br from-white via-sky-50/95 to-blue-100/80 pb-7 pt-5 dark:border-slate-800 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)]">
        <Container>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
              <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <li>
                  <AppLink href="/blog" className="hover:text-sky-700 hover:underline">
                    {t("nav.blog")}
                  </AppLink>
                </li>
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true">›</span>
                  <AppLink href="/blog?tab=papers" className="hover:text-sky-700 hover:underline">
                    {t("nav.pastExams")}
                  </AppLink>
                </li>
                {e.university && (
                  <li className="flex items-center gap-1.5">
                    <span aria-hidden="true">›</span>
                    <AppLink
                      href={`/past-exams/university/${e.university.slug}`}
                      className="hover:text-sky-700 hover:underline"
                    >
                      {text(e.university.shortName ?? e.university.name, e.university.nameAm)}
                    </AppLink>
                  </li>
                )}
                {e.courseSlug && (
                  <li className="flex items-center gap-1.5">
                    <span aria-hidden="true">›</span>
                    <AppLink
                      href={`/past-exams/course/${e.courseSlug}`}
                      className="hover:text-sky-700 hover:underline"
                    >
                      {e.courseName}
                    </AppLink>
                  </li>
                )}
              </ol>
            </nav>

            <AppLink
              href="/blog?tab=papers"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/85 px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200"
            >
              <ArrowLeft className="size-3.5" /> {t("exams.backToAll")}
            </AppLink>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExamTypeBadge type={e.examType} />
            {e.fileKind === "image" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                <Camera className="size-3" />
                {e.pageCount ? photoLabel(e.pageCount) : t("exams.photoSingle")}
              </span>
            ) : e.fileKind === "text" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
                <AlignLeft className="size-3" /> {t("exams.formatText")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <FileText className="size-3" /> PDF
              </span>
            )}
            {live && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="size-3" /> {t("exams.verified")}
              </span>
            )}
            {e.hasAnswers && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <ShieldCheck className="size-3" /> {t("exams.answerKey")}
              </span>
            )}
            {e.access === "premium" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                <Lock className="size-3" /> {t("exams.premium")}
              </span>
            )}
          </div>

          <h1 className="mt-3 max-w-4xl font-serif text-2xl font-bold leading-tight tracking-tight sm:text-3xl lg:text-4xl">
            {courseTitle}
          </h1>
          <p className="mt-2 max-w-3xl text-base text-slate-600 dark:text-slate-300">
            {examTypeLabel(e.examType, lang)} ·{" "}
            {semester !== pickLabel(SEMESTER_LABELS.unspecified, lang) ? `${semester} · ` : ""}
            {yearLabel(e.yearStart, lang)}
            {uni ? ` · ${uni}` : ""}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {hasPaperContent && !e.locked && (
              <Button asChild className="gap-2">
                <a href={downloadPaper}>
                  <Download className="size-4" />{" "}
                  {e.fileKind === "text" ? t("exams.downloadText") : t("exams.downloadPaper")}
                </a>
              </Button>
            )}
            {hasKeyContent && !e.locked && (
              <Button asChild variant="outline" className="gap-2">
                <a href={downloadAnswers}>
                  <ShieldCheck className="size-4 text-emerald-600" />{" "}
                  {!hasKeyFile && e.answerText
                    ? t("exams.downloadAnswersText")
                    : t("exams.downloadAnswers")}
                </a>
              </Button>
            )}
            {live && (
              <BookmarkButton
                type="exam"
                id={e.id}
                initial={!!e.viewer?.bookmarked}
                count={e.bookmarkCount}
              />
            )}
            <ShareMenu path={`/past-exams/${e.slug}`} title={e.title} />
            {live && (
              <ReportDialog
                entityType="exam"
                entityId={e.id}
                reasons={REPORT_REASONS_FOR_EXAM}
                alreadyReported={!!e.viewer?.reported}
                trigger={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-slate-500"
                    disabled={!!e.viewer?.reported}
                  >
                    <Flag className="size-4" />{" "}
                    {e.viewer?.reported ? t("exams.reported") : t("exams.reportProblem")}
                  </Button>
                }
              />
            )}
          </div>
        </Container>
      </section>

      <Container className="py-7 sm:py-9">
        {!live && (
          <div
            role="status"
            className={cn(
              "mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm",
              e.status === "rejected"
                ? "border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-100"
                : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100",
            )}
          >
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  {e.status === "pending"
                    ? t("exams.notePending")
                    : e.status === "rejected"
                      ? t("exams.noteRejected")
                      : t("exams.noteArchived")}
                </p>
                {e.rejectReason && <p className="mt-0.5 opacity-90">“{e.rejectReason}”</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {owner && (e.status === "pending" || e.status === "rejected") && (
                <AppLink
                  href={`/past-exams/submit?edit=${e.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-semibold shadow-sm ring-1 ring-black/5 hover:bg-slate-50 dark:bg-slate-900"
                >
                  <Edit3 className="size-3.5" /> {t("exams.editResubmit")}
                </AppLink>
              )}
              {isStaff && (user?.role === "admin" || user?.role === "superadmin") && (
                <AppLink
                  href={`/admin?section=pastExams&item=${e.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-semibold shadow-sm ring-1 ring-black/5 hover:bg-slate-50 dark:bg-slate-900"
                >
                  {t("exams.openInStudio")}
                </AppLink>
              )}
            </div>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-8">
            {/* the paper */}
            <section aria-label={t("exams.preview")} className="space-y-3">
              {hasKeyContent && !e.locked && (
                <div
                  role="tablist"
                  aria-label={t("exams.preview")}
                  className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 text-sm font-semibold shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  {(["paper", "answers"] as const).map((v) => {
                    const isAnswers = v === "answers";
                    const tabPages = isAnswers ? e.answerPages : e.pageCount;
                    const tabKind = isAnswers
                      ? (e.answerFileKind ?? (e.answerText ? "text" : "pdf"))
                      : e.fileKind;
                    const tabIsPhotos = tabKind === "image";
                    const tabIsText = tabKind === "text";
                    return (
                      <button
                        key={v}
                        type="button"
                        role="tab"
                        aria-selected={view === v}
                        onClick={() => setView(v)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 transition",
                          view === v
                            ? isAnswers
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-sky-600 text-white shadow-xs"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
                        )}
                      >
                        {isAnswers ? (
                          <ShieldCheck className="size-4" />
                        ) : tabIsPhotos ? (
                          <Camera className="size-4" />
                        ) : tabIsText ? (
                          <AlignLeft className="size-4" />
                        ) : (
                          <FileText className="size-4" />
                        )}
                        <span>{isAnswers ? t("exams.answerKey") : t("exams.viewPaper")}</span>
                        {tabPages ? (
                          <span className="text-xs opacity-80">
                            · {tabIsPhotos ? photoLabel(tabPages) : `${tabPages}p`}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}

              {e.locked ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-900/50 dark:bg-amber-950/20">
                  <Lock className="mx-auto mb-3 size-9 text-amber-600" />
                  <h2 className="font-serif text-xl font-bold">{t("exams.lockedTitle")}</h2>
                  <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-300">
                    {t("exams.lockedBody")}
                  </p>
                </div>
              ) : viewingText && showText ? (
                <ExamTextViewer
                  key={`${e.id}:${view}`}
                  text={showText}
                  title={view === "answers" ? `${e.title} — ${t("exams.answerKey")}` : e.title}
                  sizeBytes={showSize}
                  downloadHref={view === "answers" ? downloadAnswers : downloadPaper}
                  downloadLabel=".txt"
                />
              ) : viewingPhotos ? (
                <ExamPhotoGallery
                  key={`${e.id}:${view}`}
                  photos={showPhotos}
                  title={view === "answers" ? `${e.title} — ${t("exams.answerKey")}` : e.title}
                  sizeBytes={showSize}
                  downloadHref={view === "answers" ? downloadAnswers : downloadPaper}
                  downloadFilename={`${e.slug}${view === "answers" ? "-answer-key" : ""}`}
                />
              ) : showFile ? (
                <ExamPdfPreview
                  key={`${e.id}:${view}`}
                  url={showFile}
                  title={view === "answers" ? `${e.title} — ${t("exams.answerKey")}` : e.title}
                  pageCount={showPages}
                  sizeBytes={showSize}
                  downloadHref={view === "answers" ? downloadAnswers : downloadPaper}
                />
              ) : (
                <EmptyState icon={FileSearch} title={t("exams.noFile")} />
              )}
            </section>

            {(e.description || e.answerExam || e.paperOf) && (
              <section className="space-y-4">
                {e.description && (
                  <div>
                    <SectionHeading title={t("exams.aboutPaper")} />
                    <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">
                      {e.description}
                    </p>
                  </div>
                )}
                {e.answerExam && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                      <ShieldCheck className="size-4" /> {t("exams.solutionAvailable")}
                    </p>
                    <AppLink
                      href={`/past-exams/${e.answerExam.slug}`}
                      className="rounded-xl bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
                    >
                      {t("exams.viewSolution")}
                    </AppLink>
                  </div>
                )}
                {e.paperOf && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900/50 dark:bg-sky-950/20">
                    <p className="text-sm font-semibold text-sky-900 dark:text-sky-200">
                      {t("exams.solvesPaper")}: {e.paperOf.title}
                    </p>
                    <AppLink
                      href={`/past-exams/${e.paperOf.slug}`}
                      className="rounded-xl bg-sky-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-sky-700"
                    >
                      {t("exams.viewPaper")}
                    </AppLink>
                  </div>
                )}
              </section>
            )}

            {e.sameCourse.length > 0 && (
              <section aria-labelledby="same-course">
                <SectionHeading
                  title={t("exams.sameCourse")}
                  action={
                    e.courseSlug ? (
                      <AppLink
                        href={`/past-exams/course/${e.courseSlug}`}
                        className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {t("common.viewAll")} →
                      </AppLink>
                    ) : undefined
                  }
                />
                <h2 id="same-course" className="sr-only">
                  {t("exams.sameCourse")}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {e.sameCourse.slice(0, 6).map((x) => (
                    <ExamCard key={x.id} exam={x} variant="row" className="relative" />
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-6" aria-label={t("exams.paperFacts")}>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-1 font-serif text-lg font-bold">{t("exams.paperFacts")}</h2>
              <dl>
                {e.university && (
                  <Fact label={t("exams.university")}>
                    <AppLink
                      href={`/past-exams/university/${e.university.slug}`}
                      className={factLink}
                    >
                      {uni}
                    </AppLink>
                  </Fact>
                )}
                {fac && <Fact label={t("exams.faculty")}>{fac}</Fact>}
                {e.department && (
                  <Fact label={t("exams.department")}>
                    <AppLink
                      href={`/past-exams/department/${e.department.slug}`}
                      className={factLink}
                    >
                      {dept}
                    </AppLink>
                  </Fact>
                )}
                <Fact label={t("exams.course")}>
                  {e.courseSlug ? (
                    <AppLink href={`/past-exams/course/${e.courseSlug}`} className={factLink}>
                      {courseTitle}
                    </AppLink>
                  ) : (
                    courseTitle
                  )}
                </Fact>
                <Fact label={t("exams.year")}>{yearLabel(e.yearStart, lang)}</Fact>
                {e.semester !== "unspecified" && (
                  <Fact label={t("exams.semester")}>{semester}</Fact>
                )}
                <Fact label={t("exams.type")}>{examTypeLabel(e.examType, lang)}</Fact>
                <Fact label={t("exams.language")}>
                  {pickLabel(EXAM_LANGUAGE_LABELS[e.language], lang)}
                </Fact>
                {e.pageCount ? (
                  <Fact
                    label={
                      e.fileKind === "image"
                        ? t("exams.photos")
                        : e.fileKind === "text"
                          ? t("exams.segText")
                          : "PDF"
                    }
                  >
                    {`${e.fileKind === "image" ? photoLabel(e.pageCount) : t("common.pages", { n: e.pageCount })}${e.fileSize ? ` · ${formatBytes(e.fileSize)}` : ""}`}
                  </Fact>
                ) : null}
                {(e.answerFileUrl || e.answerText) && (
                  <Fact label={t("exams.answerKey")}>
                    {`${e.answerFileKind === "image" ? photoLabel(e.answerPages ?? 1) : !e.answerFileUrl && e.answerText ? t("exams.segText") : e.answerPages ? `${t("common.pages", { n: e.answerPages })} PDF` : "PDF"}${e.answerFileSize ? ` · ${formatBytes(e.answerFileSize)}` : ""}`}
                  </Fact>
                )}
                {e.verifiedAt && (
                  <Fact label={t("exams.verified")}>{formatDate(e.verifiedAt, lang)}</Fact>
                )}
                {e.uploaderName && <Fact label={t("exams.uploadedBy")}>{e.uploaderName}</Fact>}
              </dl>
              {live && (
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1">
                    <Download className="size-3" />{" "}
                    {t("exams.downloadsCount", { n: formatCount(e.downloadCount) })}
                  </span>
                  <span>{t("exams.viewsCount", { n: formatCount(e.viewCount) })}</span>
                </p>
              )}
            </section>

            {e.related.length > 0 && (
              <section>
                <SectionHeading title={t("exams.related")} />
                <div className="-mx-2.5 space-y-0.5">
                  {e.related.map((x) => (
                    <ExamCard key={x.id} exam={x} variant="compact" />
                  ))}
                </div>
              </section>
            )}

            <PromoSlot placement="exam_detail" />

            <aside className="rounded-2xl bg-gradient-to-br from-sky-600 to-blue-800 p-5 text-white shadow-md">
              <UploadCloud className="mb-2 size-7 text-amber-300" />
              <h2 className="font-serif text-lg font-bold">{t("exams.contributeTitle")}</h2>
              <p className="mt-1 text-sm text-sky-100">{t("exams.contributeBody")}</p>
              <AppLink
                href="/past-exams/submit"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-50"
              >
                {t("exams.submit")}
              </AppLink>
            </aside>
          </aside>
        </div>
      </Container>
    </PageShell>
  );
}
