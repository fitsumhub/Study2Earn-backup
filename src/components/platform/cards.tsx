import {
  AlignLeft,
  ArrowRight,
  Bookmark,
  CalendarClock,
  Camera,
  Clock,
  Download,
  Eye,
  FileText,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";

import { useLang } from "@/hooks/use-lang";
import {
  ARTICLE_KIND_LABELS,
  EXAM_LANGUAGE_LABELS,
  EXAM_TYPE_LABELS,
  SEMESTER_LABELS,
  pick as pickLabel,
  type ExamType,
  type Lang,
} from "@/lib/platform/constants";
import type { ArticleCardDto, ExamCardDto } from "@/lib/platform/types";
import { getUniversityLogo } from "@/lib/platform/university-logo";
import { cn } from "@/lib/utils";
import { AppLink, Chip, Cover, catStyle, formatCount, formatDate } from "./ui";

// ── Shared labels ───────────────────────────────────────────────────────────

/** "2010 E.C. (2017/18)" — the academic year a paper belongs to. */
export function yearLabel(yearStart: number, lang: Lang = "en"): string {
  const ec = yearStart - 7;
  const gc = `${yearStart}/${String(yearStart + 1).slice(2)}`;
  return lang === "am" ? `${ec} ዓ.ም. (${gc})` : `${ec} E.C. (${gc})`;
}

export const examTypeLabel = (t: ExamType, lang: Lang) => pickLabel(EXAM_TYPE_LABELS[t], lang);

const TYPE_STYLE: Record<ExamType, string> = {
  midterm: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  final: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
  quiz: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
  exit: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  model: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
  assignment: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
  answer_sheet: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  solution: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
};

const TYPE_ACCENT: Record<ExamType, string> = {
  midterm: "bg-sky-500",
  final: "bg-indigo-500",
  quiz: "bg-teal-500",
  exit: "bg-amber-500",
  model: "bg-violet-500",
  assignment: "bg-slate-400",
  answer_sheet: "bg-emerald-500",
  solution: "bg-emerald-500",
};

export function ExamTypeBadge({ type }: { type: ExamType }) {
  const { lang } = useLang();
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold",
        TYPE_STYLE[type],
      )}
    >
      {examTypeLabel(type, lang)}
    </span>
  );
}

// ── Article card ────────────────────────────────────────────────────────────

export function ArticleCard({
  article: a,
  variant = "grid",
  priority,
  className,
}: {
  article: ArticleCardDto;
  variant?: "grid" | "row" | "compact" | "hero";
  priority?: boolean;
  className?: string;
}) {
  const { lang, t, text } = useLang();
  const title = text(a.title, a.titleAm);
  const excerpt = text(a.excerpt, a.excerptAm);
  const href = `/blog/${a.slug}`;
  const catName = a.category ? text(a.category.name, a.category.nameAm) : null;
  const kindChip = a.kind !== "article" ? pickLabel(ARTICLE_KIND_LABELS[a.kind], lang) : null;

  const meta = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
      {a.author && (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {text(a.author.name, a.author.nameAm)}
        </span>
      )}
      {a.publishedAt && <time dateTime={a.publishedAt}>{formatDate(a.publishedAt, lang)}</time>}
      <span className="inline-flex items-center gap-1">
        <Clock className="size-3" />
        {t("common.minRead", { n: a.readingMinutes })}
      </span>
      {a.viewCount >= 50 && (
        <span className="inline-flex items-center gap-1">
          <Eye className="size-3" />
          {formatCount(a.viewCount)}
        </span>
      )}
      {a.commentCount > 0 && (
        <span className="inline-flex items-center gap-1">
          <MessageCircle className="size-3" />
          {a.commentCount}
        </span>
      )}
    </div>
  );

  if (variant === "compact") {
    return (
      <AppLink
        href={href}
        className={cn(
          "group flex items-start gap-3 rounded-xl p-2 transition hover:bg-white dark:hover:bg-slate-900",
          className,
        )}
      >
        <div className="size-16 shrink-0 overflow-hidden rounded-lg">
          <Cover
            src={a.cover?.url}
            alt={a.cover?.alt}
            title={title}
            color={a.category?.color}
            className="p-1.5 [&_span]:text-[10px]"
          />
        </div>
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-serif text-sm font-bold leading-snug group-hover:text-sky-700 dark:group-hover:text-sky-300">
            {title}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {a.publishedAt ? formatDate(a.publishedAt, lang) : ""} ·{" "}
            {t("common.minRead", { n: a.readingMinutes })}
          </p>
        </div>
      </AppLink>
    );
  }

  if (variant === "row") {
    return (
      <article
        className={cn(
          "group flex gap-4 border-b border-slate-200 py-5 last:border-0 dark:border-slate-800",
          className,
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            {a.category && <Chip color={a.category.color}>{catName}</Chip>}
            {kindChip && <Chip color="amber">{kindChip}</Chip>}
          </div>
          <h3 className="font-serif text-lg font-bold leading-snug sm:text-xl">
            <AppLink href={href} className="hover:text-sky-700 dark:hover:text-sky-300">
              {title}
            </AppLink>
          </h3>
          <p className="mt-1.5 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
            {excerpt}
          </p>
          <div className="mt-2.5">{meta}</div>
        </div>
        <AppLink
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          className="hidden aspect-[4/3] w-36 shrink-0 overflow-hidden rounded-xl sm:block"
        >
          <Cover
            src={a.cover?.url}
            alt=""
            title={title}
            color={a.category?.color}
            className="transition duration-300 group-hover:scale-105"
          />
        </AppLink>
      </article>
    );
  }

  if (variant === "hero") {
    return (
      <article
        className={cn(
          "group relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900",
          className,
        )}
      >
        <div className="grid lg:grid-cols-5">
          <AppLink
            href={href}
            tabIndex={-1}
            aria-hidden="true"
            className="relative aspect-[16/9] overflow-hidden lg:col-span-3 lg:aspect-auto lg:min-h-[300px]"
          >
            <Cover
              src={a.cover?.url}
              alt=""
              title={title}
              color={a.category?.color}
              categorySlug={a.category?.slug}
              kind={a.kind}
              showTitle={false}
              eyebrow={catName ?? kindChip}
              priority={priority}
              width={a.cover?.width}
              height={a.cover?.height}
              className="absolute inset-0 transition duration-500 group-hover:scale-[1.03]"
            />
            {a.hasAmharic && (
              <span className="absolute left-4 top-4 rounded-full border border-white/25 bg-black/45 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
                {t("blog.bilingualBadge")}
              </span>
            )}
          </AppLink>
          <div className="flex flex-col justify-center gap-3 p-6 sm:p-8 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <Chip color="amber">
                <Sparkles className="size-3" /> {t("blog.featured")}
              </Chip>
              {a.category && <Chip color={a.category.color}>{catName}</Chip>}
            </div>
            <h2 className="font-serif text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
              <AppLink href={href} className="hover:text-sky-700 dark:hover:text-sky-300">
                {title}
              </AppLink>
            </h2>
            <p className="line-clamp-3 text-slate-600 dark:text-slate-400">{excerpt}</p>
            {meta}
            <div>
              <AppLink
                href={href}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700"
              >
                {t("common.readMore")} →
              </AppLink>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:border-sky-300/80 hover:shadow-xl hover:shadow-sky-950/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700/70",
        className,
      )}
    >
      <AppLink
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className="relative block aspect-[16/9] overflow-hidden"
      >
        <Cover
          src={a.cover?.url}
          alt=""
          title={title}
          color={a.category?.color}
          categorySlug={a.category?.slug}
          kind={a.kind}
          showTitle={false}
          eyebrow={catName ?? kindChip}
          priority={priority}
          width={a.cover?.width}
          height={a.cover?.height}
          className="transition duration-300 group-hover:scale-105"
        />
        {(a.sponsorName || a.hasAmharic) && (
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {a.sponsorName && (
              <span className="rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-xs">
                {t("blog.sponsored")}
              </span>
            )}
            {a.hasAmharic && (
              <span className="rounded-full border border-white/25 bg-black/45 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                {t("blog.bilingualBadge")}
              </span>
            )}
          </div>
        )}
      </AppLink>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {a.category && <Chip color={a.category.color}>{catName}</Chip>}
          {kindChip && <Chip color="amber">{kindChip}</Chip>}
        </div>
        <h3 className="font-serif text-lg font-bold leading-snug text-slate-900 dark:text-slate-100">
          <AppLink
            href={href}
            className="transition group-hover:text-sky-700 dark:group-hover:text-sky-300"
          >
            {title}
          </AppLink>
        </h3>
        <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{excerpt}</p>
        {a.scholarshipDeadline && (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <CalendarClock className="size-3.5" /> {t("blog.deadline")}:{" "}
            {formatDate(a.scholarshipDeadline, lang)}
          </p>
        )}
        <div className="mt-auto border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
          {meta}
        </div>
      </div>
    </article>
  );
}

// ── Exam card ───────────────────────────────────────────────────────────────

export function ExamCard({
  exam: e,
  variant = "grid",
  className,
}: {
  exam: ExamCardDto;
  variant?: "grid" | "row" | "compact";
  className?: string;
}) {
  const { lang, t, text } = useLang();
  const href = `/past-exams/${e.slug}`;
  const uni = e.university
    ? text(e.university.shortName ?? e.university.name, e.university.nameAm)
    : null;
  const dept = e.department ? text(e.department.name, e.department.nameAm) : null;
  const course = e.courseCode ? `${e.courseName} (${e.courseCode})` : e.courseName;
  const sem = pickLabel(SEMESTER_LABELS[e.semester], lang);
  const subtitle = [uni, dept].filter(Boolean).join(" · ");

  const isPhotos = e.mediaKind === "photos";
  const isText = e.mediaKind === "text";
  const formatChip = isPhotos ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
      <Camera className="size-3" />
      {e.pageCount && e.pageCount > 1
        ? t("exams.photoPages", { n: e.pageCount })
        : t("exams.photoSingle")}
    </span>
  ) : isText ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
      <AlignLeft className="size-3" /> {t("exams.segText")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <FileText className="size-3" /> PDF
    </span>
  );

  if (variant === "compact") {
    return (
      <AppLink
        href={href}
        className={cn(
          "group flex items-start gap-3 rounded-xl p-2.5 transition hover:bg-white dark:hover:bg-slate-900",
          className,
        )}
      >
        <div className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
          {e.coverPhotoUrl ? (
            <img src={e.coverPhotoUrl} alt="" className="size-full object-cover" loading="lazy" />
          ) : isPhotos ? (
            <Camera className="size-5 text-amber-700 dark:text-amber-300" />
          ) : isText ? (
            <AlignLeft className="size-5 text-violet-700 dark:text-violet-300" />
          ) : (
            <FileText className="size-5" />
          )}
        </div>
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold leading-snug group-hover:text-sky-700 dark:group-hover:text-sky-300">
            {course}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {examTypeLabel(e.examType, lang)} ·{" "}
            {isPhotos ? t("exams.photoSingle") : isText ? t("exams.segText") : "PDF"} ·{" "}
            {yearLabel(e.yearStart, lang)}
            {uni ? ` · ${uni}` : ""}
          </p>
        </div>
      </AppLink>
    );
  }

  const stats = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
      {e.pageCount ? (
        <span className="inline-flex items-center gap-1">
          {isPhotos ? (
            <Camera className="size-3" />
          ) : isText ? (
            <AlignLeft className="size-3" />
          ) : (
            <FileText className="size-3" />
          )}
          {t("common.pages", { n: e.pageCount })}
        </span>
      ) : null}
      <span className="inline-flex items-center gap-1">
        <Download className="size-3" />
        {formatCount(e.downloadCount)}
      </span>
      <span className="inline-flex items-center gap-1">
        <Eye className="size-3" />
        {formatCount(e.viewCount)}
      </span>
      {e.bookmarkCount > 0 && (
        <span className="inline-flex items-center gap-1">
          <Bookmark className="size-3" />
          {e.bookmarkCount}
        </span>
      )}
    </div>
  );

  // What makes this paper different from the next one: answers, premium, or not yet published.
  const marks = (
    <>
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
      {e.status !== "verified" && (
        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {t(
            e.status === "pending"
              ? "exams.pending"
              : e.status === "rejected"
                ? "exams.rejected"
                : "exams.archived",
          )}
        </span>
      )}
    </>
  );

  const badges = (
    <div className="flex flex-wrap items-center gap-1.5">
      <ExamTypeBadge type={e.examType} />
      {formatChip}
      {marks}
    </div>
  );

  if (variant === "row") {
    return (
      <article
        className={cn(
          "group @container relative flex items-start gap-4 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 pl-5 shadow-xs transition hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn("absolute inset-y-0 left-0 w-1", TYPE_ACCENT[e.examType])}
        />
        <div className="hidden size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-200/70 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900 sm:grid">
          {e.coverPhotoUrl ? (
            <img src={e.coverPhotoUrl} alt="" className="size-full object-cover" loading="lazy" />
          ) : isPhotos ? (
            <Camera className="size-5 text-amber-700 dark:text-amber-300" />
          ) : isText ? (
            <AlignLeft className="size-5 text-violet-700 dark:text-violet-300" />
          ) : (
            <FileText className="size-5" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {badges}
            <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {e.yearStart - 7} {t("exams.ec")}
            </span>
          </div>
          <h3 className="font-serif text-base font-bold leading-snug text-slate-900 dark:text-slate-100 sm:text-lg">
            <AppLink
              href={href}
              className="after:absolute after:inset-0 group-hover:text-sky-700 dark:group-hover:text-sky-300"
            >
              {course}
            </AppLink>
          </h3>
          {/* One line where the card itself is wide; narrower cards let the stats wrap. */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 @2xl:flex-nowrap @2xl:gap-4">
            <p className="min-w-0 text-sm text-slate-600 dark:text-slate-400 @2xl:truncate">
              {sem} · {yearLabel(e.yearStart, lang)}
              {subtitle ? ` · ${subtitle}` : ""}
            </p>
            <div className="flex shrink-0 items-center gap-3">
              {stats}
              <span className="hidden items-center gap-1 font-semibold text-sky-600 transition group-hover:translate-x-0.5 dark:text-sky-400 sm:inline-flex">
                {t("blog.readPaper")} <ArrowRight className="size-3.5" />
              </span>
            </div>
          </div>
        </div>
      </article>
    );
  }

  // Every grid card has the same anatomy (cover, course, title, one line of detail, footer), so a
  // row of them lines up whether a paper was uploaded as photos or as a PDF.
  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition duration-200 focus-within:ring-2 focus-within:ring-sky-400 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-lg hover:shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700",
        className,
      )}
    >
      <ExamCover exam={e} />
      <div className="flex flex-1 flex-col p-4">
        {(e.courseCode || uni) && (
          <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {e.courseCode && (
              <span className="shrink-0 font-mono text-sky-700 dark:text-sky-300">
                {e.courseCode}
              </span>
            )}
            {e.courseCode && uni && <span aria-hidden="true">·</span>}
            {uni && <span className="truncate">{uni}</span>}
          </p>
        )}
        <h3 className="mt-1.5 line-clamp-2 font-serif text-base font-bold leading-snug text-slate-900 transition group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
          <AppLink href={href} className="outline-none after:absolute after:inset-0">
            {e.courseName}
          </AppLink>
        </h3>
        <p className="mt-1 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
          {[dept, sem, pickLabel(EXAM_LANGUAGE_LABELS[e.language], lang)]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {(e.hasAnswers || e.access === "premium" || e.status !== "verified") && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">{marks}</div>
        )}
        <div className="mt-auto pt-3">
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Download className="size-3.5" aria-hidden="true" />
                <span aria-hidden="true">{formatCount(e.downloadCount)}</span>
                <span className="sr-only">
                  {t("common.downloads", { n: formatCount(e.downloadCount) })}
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="size-3.5" aria-hidden="true" />
                <span aria-hidden="true">{formatCount(e.viewCount)}</span>
                <span className="sr-only">
                  {t("common.views", { n: formatCount(e.viewCount) })}
                </span>
              </span>
              {e.bookmarkCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Bookmark className="size-3.5" aria-hidden="true" />
                  {e.bookmarkCount}
                </span>
              )}
            </div>
            <span
              aria-hidden="true"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-sky-700 dark:text-sky-300"
            >
              {t("blog.readPaper")}
              <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

const PAGE_LINES = ["w-full", "w-11/12", "w-10/12", "w-full", "w-8/12", "w-11/12"];

const TYPE_COVER_BG: Record<ExamType, string> = {
  midterm:
    "from-sky-100/90 via-cyan-50/80 to-emerald-50/90 dark:from-sky-950/60 dark:via-slate-900 dark:to-emerald-950/40",
  final:
    "from-indigo-100/85 via-slate-50 to-sky-100/75 dark:from-indigo-950/60 dark:via-slate-900 dark:to-sky-950/40",
  quiz: "from-teal-100/85 via-cyan-50/80 to-slate-50 dark:from-teal-950/60 dark:via-slate-900 dark:to-cyan-950/40",
  exit: "from-amber-100/90 via-orange-50/80 to-yellow-50/80 dark:from-amber-950/55 dark:via-slate-900 dark:to-orange-950/35",
  model:
    "from-violet-100/85 via-fuchsia-50/60 to-slate-50 dark:from-violet-950/55 dark:via-slate-900 dark:to-indigo-950/40",
  assignment:
    "from-slate-200/80 via-slate-100/70 to-slate-50 dark:from-slate-800/80 dark:via-slate-900 dark:to-slate-950",
  answer_sheet:
    "from-emerald-100/90 via-teal-50/80 to-sky-50/80 dark:from-emerald-950/60 dark:via-slate-900 dark:to-teal-950/40",
  solution:
    "from-emerald-100/90 via-teal-50/80 to-sky-50/80 dark:from-emerald-950/60 dark:via-slate-900 dark:to-teal-950/40",
};

/** The top of a grid card: the paper's first photo, or a rich university-badged exam sheet. */
function ExamCover({ exam: e }: { exam: ExamCardDto }) {
  const { lang, t, text } = useLang();
  const [failed, setFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const isPhotos = e.mediaKind === "photos";
  const isText = e.mediaKind === "text";
  const photo = e.coverPhotoUrl && !failed ? e.coverPhotoUrl : null;
  const university = e.university ? text(e.university.name, e.university.nameAm) : "Study2Earn";
  const uniLogo = !logoFailed ? getUniversityLogo(e.university) : null;
  const size = isPhotos
    ? e.pageCount && e.pageCount > 1
      ? t("exams.photoPages", { n: e.pageCount })
      : t("exams.photoSingle")
    : isText
      ? t("exams.formatText")
      : e.pageCount
        ? `PDF · ${t("common.pages", { n: e.pageCount })}`
        : "PDF";

  return (
    <div
      className={cn(
        "relative aspect-[16/10] overflow-hidden border-b border-slate-200/80 bg-gradient-to-br dark:border-slate-800",
        TYPE_COVER_BG[e.examType],
      )}
    >
      {/* Subtle academic dot lattice */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35 dark:opacity-15"
        style={{
          backgroundImage: "radial-gradient(rgba(15, 23, 42, 0.22) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      />

      {/* Photos, text sheets and PDFs sit below the badges, so nothing covers the paper. */}
      <div aria-hidden="true" className="absolute inset-x-[8%] bottom-0 top-10">
        <div className="h-full overflow-hidden rounded-t-xl border border-b-0 border-slate-200/90 bg-white shadow-md shadow-slate-900/10 transition duration-300 group-hover:-translate-y-1 dark:border-slate-700 dark:bg-slate-900">
          {photo ? (
            <img
              src={photo}
              alt=""
              loading="lazy"
              onError={() => setFailed(true)}
              className="size-full object-cover object-top"
            />
          ) : isText && e.textPreview ? (
            <>
              <div className="h-1.5 bg-gradient-to-r from-violet-600 to-indigo-500" />
              <div className="space-y-1.5 px-3 pt-2.5">
                <div className="flex items-center gap-1.5">
                  {uniLogo && (
                    <span
                      className="grid size-5 shrink-0 place-items-center overflow-hidden rounded-md border border-slate-200/80 p-0.5"
                      style={{ backgroundColor: "#FFFFFF" }}
                    >
                      <img
                        src={uniLogo}
                        alt=""
                        onError={() => setLogoFailed(true)}
                        className="size-full object-contain"
                      />
                    </span>
                  )}
                  <p className="truncate text-[9.5px] font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                    {university}
                  </p>
                </div>
                <p className="line-clamp-4 whitespace-pre-line font-sans text-[9.5px] leading-snug text-slate-500 dark:text-slate-400">
                  {e.textPreview}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className={cn("h-1.5", TYPE_ACCENT[e.examType])} />
              <div className="space-y-2 px-3.5 pt-2.5">
                <div className="flex items-center gap-2">
                  {uniLogo && (
                    <span
                      className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200/90 p-0.5 shadow-2xs"
                      style={{ backgroundColor: "#FFFFFF" }}
                    >
                      <img
                        src={uniLogo}
                        alt=""
                        onError={() => setLogoFailed(true)}
                        className="size-full object-contain"
                      />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10px] font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                      {university}
                    </p>
                    <p className="truncate text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
                      {examTypeLabel(e.examType, lang)} · {e.yearStart - 7} {t("exams.ec")}
                    </p>
                  </div>
                </div>
                <div className="space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                  {e.courseCode && (
                    <p className="font-mono text-[9.5px] font-bold text-slate-700 dark:text-slate-200">
                      {e.courseCode} — {e.courseName}
                    </p>
                  )}
                  {PAGE_LINES.slice(0, 4).map((width, i) => (
                    <span
                      key={i}
                      className={cn(
                        "block h-1 rounded-full bg-slate-200/90 dark:bg-slate-700",
                        width,
                      )}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <span className="absolute left-3 top-2.5 rounded-full shadow-xs">
        <ExamTypeBadge type={e.examType} />
      </span>
      <span className="absolute right-3 top-2.5 rounded-full border border-slate-200/80 bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-slate-800 shadow-xs backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100">
        {e.yearStart - 7} {t("exams.ec")}
      </span>
      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/85 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-xs backdrop-blur-xs">
        {isPhotos ? (
          <Camera className="size-3" />
        ) : isText ? (
          <AlignLeft className="size-3" />
        ) : (
          <FileText className="size-3" />
        )}
        {size}
      </span>
    </div>
  );
}

export { catStyle };
