import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import {
  AlignLeft,
  ArrowRight,
  Camera,
  ChevronDown,
  Clock,
  FileSearch,
  FileText,
  LayoutGrid,
  LayoutList,
  ShieldCheck,
  SlidersHorizontal,
  UploadCloud,
} from "lucide-react";

import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { unwrap } from "@/lib/api/client";
import { listReadingHistoryFn } from "@/lib/api/hub.functions";
import {
  EXAM_LANGUAGE_LABELS,
  EXAM_TYPE_LABELS,
  SEMESTER_LABELS,
  pick as pickLabel,
} from "@/lib/platform/constants";
import { activeFilterCount, examHref, type ExamSearch } from "@/lib/platform/exam-query";
import type { ExamCardDto, ExamFacetsDto, Paged } from "@/lib/platform/types";
import { getUniversityLogo } from "@/lib/platform/university-logo";
import { cn } from "@/lib/utils";
import { ExamCard, yearLabel } from "./cards";
import { ActiveFilterChips, ExamSearchBox, useExamNavigate } from "./exam-filters";
import { PasteExamComposer } from "./paste-exam-composer";
import { AppLink, EmptyState, Pager, formatCount } from "./ui";

const SELECT_CLASS =
  "h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:ring-sky-900";

/** Papers this reader opened lately, as one quiet line above the results. */
function RecentlyViewedPapers() {
  const { user } = usePlatformSession();
  const { t } = useLang();
  const history = useQuery({
    queryKey: ["reading-history-exams", user?.id],
    queryFn: () => unwrap(listReadingHistoryFn({ data: { limit: 12 } })),
    enabled: !!user,
    staleTime: 60_000,
  });

  const exams = (history.data ?? [])
    .filter((item): item is Extract<typeof item, { type: "exam" }> => item.type === "exam")
    .slice(0, 4);
  if (!user || exams.length === 0) return null;

  return (
    <nav
      aria-label={t("exams.recentlyViewed")}
      className="flex min-w-0 items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible"
    >
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <Clock className="size-3.5" aria-hidden="true" /> {t("exams.recentlyViewed")}
      </span>
      {exams.map(({ exam }) => {
        const Icon = exam.mediaKind === "photos" ? Camera : FileText;
        return (
          <AppLink
            key={exam.id}
            href={`/past-exams/${exam.slug}`}
            className="inline-flex max-w-[17rem] shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <Icon className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{exam.courseName}</span>
            <span className="shrink-0 text-slate-400">
              {exam.yearStart - 7} {t("exams.ec")}
            </span>
          </AppLink>
        );
      })}
      <AppLink
        href="/account"
        className="ml-auto hidden shrink-0 pl-2 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300 sm:inline"
      >
        {t("nav.account")} →
      </AppLink>
    </nav>
  );
}

/** "AAU", or the initials of a university that has no short name. */
function monogram(u: { name: string; shortName: string | null }): string {
  if (u.shortName) return u.shortName.slice(0, 6);
  return u.name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 4)
    .toUpperCase();
}

/** Real university logo inside a crisp #FFFFFF tile (stays readable in dark mode), with monogram fallback. */
function UniLogoBadge({
  university,
  size = "md",
}: {
  university: { name: string; slug: string; shortName: string | null };
  size?: "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  const src = !failed ? getUniversityLogo(university) : null;
  const dims = size === "sm" ? "size-4 rounded" : "size-12 rounded-xl";

  if (src) {
    return (
      <span
        className={cn(
          "grid shrink-0 place-items-center overflow-hidden border border-slate-200/80 shadow-2xs",
          dims,
          size === "sm" ? "p-px" : "p-1.5",
        )}
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center bg-sky-50 font-bold tracking-tight text-sky-800 ring-1 ring-sky-200/70 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900",
        dims,
        size === "sm" ? "text-[8px]" : "text-[11px]",
      )}
    >
      {monogram(university)}
    </span>
  );
}

/**
 * Full-width Past Exam Papers archive embedded inside `/blog?tab=papers`.
 * Replaces the cramped left sidebar with a 3-column desktop grid, sleek command toolbar,
 * 1-click quick-filter chips (years, exam types, real university logos), and an expandable
 * all-facets filter drawer.
 */
export function PastPapersArchive({
  list,
  facets,
  search,
  base = "/blog?tab=papers",
  showSearchBox = false,
  showRecent = true,
  showUniversityDirectory = true,
  pasteOpen: controlledPasteOpen,
  onTogglePaste,
}: {
  list: Paged<ExamCardDto>;
  facets: ExamFacetsDto;
  search: ExamSearch;
  base?: string;
  showSearchBox?: boolean;
  showRecent?: boolean;
  showUniversityDirectory?: boolean;
  pasteOpen?: boolean;
  onTogglePaste?: (open: boolean) => void;
}) {
  const { lang, t, text } = useLang();
  const [viewMode, setViewMode] = useState<"grid" | "row">("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [localPasteOpen, setLocalPasteOpen] = useState(false);
  const isPasteOpen = controlledPasteOpen ?? localPasteOpen;
  const setPasteOpen = (open: boolean) => {
    setLocalPasteOpen(open);
    onTogglePaste?.(open);
  };
  const go = useExamNavigate(base, search);
  const pending = useRouterState({ select: (s) => s.isLoading });
  const totalActive = activeFilterCount(search) - (search.q ? 1 : 0);
  const hasAny = activeFilterCount(search) > 0 || !!search.sort || list.page > 1;
  const from = list.total === 0 ? 0 : (list.page - 1) * list.pageSize + 1;
  const to = Math.min(list.total, list.page * list.pageSize);

  const formats = [
    { value: undefined, label: t("search.all"), Icon: null },
    { value: "photos" as const, label: t("exams.segPhotos"), Icon: Camera },
    { value: "pdf" as const, label: "PDF", Icon: FileText },
    { value: "text" as const, label: t("exams.segText"), Icon: AlignLeft },
  ];
  const views = [
    { value: "grid" as const, label: t("blog.viewGrid"), Icon: LayoutGrid },
    { value: "row" as const, label: t("blog.viewList"), Icon: LayoutList },
  ];

  const keepOpt = (value: string | undefined, items: Array<{ slug: string }>) =>
    value && !items.some((x) => x.slug === value) ? <option value={value}>{value}</option> : null;

  return (
    <div className="space-y-6">
      {showSearchBox && <ExamSearchBox search={search} base={base} />}
      {isPasteOpen && <PasteExamComposer onClose={() => setPasteOpen(false)} />}
      {showRecent && !hasAny && <RecentlyViewedPapers />}

      {/* ── Unified Command Bar + Quick-Filter Strip ── */}
      <section
        aria-label="Paper filters and layout"
        className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-4"
      >
        {/* Row 1: Count, Formats, Answer key, Filters toggle, Sort, Layout */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <p role="status" className="pr-1 text-sm">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {list.total === 1 ? t("exams.foundOne") : t("exams.found", { n: list.total })}
              </span>
              {list.pageCount > 1 && (
                <span className="ml-2 text-xs text-slate-500">
                  {t("exams.showing", { from, to, total: list.total })}
                </span>
              )}
            </p>

            <div
              role="group"
              aria-label={t("exams.format")}
              className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800"
            >
              {formats.map(({ value, label, Icon }) => {
                const active = search.format === value;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => go({ format: value })}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition sm:px-3",
                      active
                        ? "bg-white text-sky-700 shadow-xs dark:bg-slate-950 dark:text-sky-300"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100",
                    )}
                  >
                    {Icon && <Icon className="size-3.5" aria-hidden="true" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={!!search.answers}
              onClick={() => go({ answers: search.answers ? undefined : true })}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition",
                search.answers
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                  : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              )}
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              <span>{t("exams.withAnswers")}</span>
              <span className="tabular-nums opacity-75">({facets.withAnswers})</span>
            </button>

            <button
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition",
                filtersOpen || totalActive > 0
                  ? "border-sky-500 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/50 dark:text-sky-200"
                  : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              )}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span>{t("common.filters")}</span>
              {totalActive > 0 && (
                <span className="rounded-full bg-sky-600 px-1.5 py-px text-[10px] font-bold text-white tabular-nums">
                  {totalActive}
                </span>
              )}
              <ChevronDown
                className={cn("size-3.5 transition-transform", filtersOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>

            <label className="sr-only" htmlFor="past-papers-sort">
              {t("exams.sortLabel")}
            </label>
            <select
              id="past-papers-sort"
              className={cn(SELECT_CLASS, "w-auto")}
              value={search.sort ?? "newest"}
              onChange={(e) =>
                go({
                  sort:
                    e.target.value === "newest"
                      ? undefined
                      : (e.target.value as ExamSearch["sort"]),
                })
              }
            >
              <option value="newest">{t("exams.sortNewest")}</option>
              <option value="oldest">{t("exams.sortOldest")}</option>
              <option value="popular">{t("exams.sortPopular")}</option>
              <option value="title">{t("exams.sortTitle")}</option>
            </select>

            <div
              role="group"
              aria-label="Layout"
              className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800"
            >
              {views.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-label={label}
                  aria-pressed={viewMode === value}
                  onClick={() => setViewMode(value)}
                  className={cn(
                    "grid size-8 cursor-pointer place-items-center rounded-lg transition",
                    viewMode === value
                      ? "bg-white text-sky-700 shadow-xs dark:bg-slate-950 dark:text-sky-300"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: 1-Click Quick-Filter Pills (Years, Exam Types, Real University Logos) */}
        {(facets.years.length > 0 || facets.types.length > 0 || facets.universities.length > 0) && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 [scrollbar-width:none] dark:border-slate-800 sm:flex-wrap sm:overflow-visible">
            {facets.years.slice(0, 4).map((y) => {
              const active = search.year === y.year;
              return (
                <button
                  key={`yr-${y.year}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => go({ year: active ? undefined : y.year })}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition",
                    active
                      ? "border-amber-500 bg-amber-400 text-slate-950"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-amber-400 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200",
                  )}
                >
                  <span>
                    {y.year - 7} {t("exams.ec")}
                  </span>
                  <span className="opacity-65">{y.count}</span>
                </button>
              );
            })}

            {facets.types.slice(0, 4).map((tp) => {
              const active = search.type === tp.type;
              return (
                <button
                  key={`tp-${tp.type}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => go({ type: active ? undefined : tp.type })}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition",
                    active
                      ? "border-sky-600 bg-sky-600 text-white"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200",
                  )}
                >
                  <span>{pickLabel(EXAM_TYPE_LABELS[tp.type], lang)}</span>
                  <span className="opacity-65">{tp.count}</span>
                </button>
              );
            })}

            {facets.universities.slice(0, 6).map((u) => {
              const active = search.university === u.slug;
              return (
                <button
                  key={`uni-${u.slug}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => go({ university: active ? undefined : u.slug })}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-2.5 text-xs font-semibold transition",
                    active
                      ? "border-sky-600 bg-sky-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200",
                  )}
                >
                  <UniLogoBadge university={u} size="sm" />
                  <span>{u.shortName || monogram(u)}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Expandable All-Facets Filter Drawer */}
        {filtersOpen && (
          <div className="grid gap-3 border-t border-slate-100 pt-3 dark:border-slate-800 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label
                htmlFor="pp-uni"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.university")}
              </label>
              <select
                id="pp-uni"
                className={SELECT_CLASS}
                value={search.university ?? ""}
                onChange={(e) => go({ university: e.target.value || undefined })}
              >
                <option value="">{t("exams.allUniversities")}</option>
                {keepOpt(search.university, facets.universities)}
                {facets.universities.map((u) => (
                  <option key={u.slug} value={u.slug}>
                    {text(u.name, u.nameAm)} ({u.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pp-crs"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.course")}
              </label>
              <select
                id="pp-crs"
                className={SELECT_CLASS}
                value={search.course ?? ""}
                onChange={(e) => go({ course: e.target.value || undefined })}
              >
                <option value="">{t("exams.allCourses")}</option>
                {keepOpt(search.course, facets.courses)}
                {facets.courses.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {text(c.name, c.nameAm)}
                    {c.code ? ` (${c.code})` : ""} · {c.count}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pp-yr"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.year")}
              </label>
              <select
                id="pp-yr"
                className={SELECT_CLASS}
                value={search.year ?? ""}
                onChange={(e) => go({ year: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">{t("exams.allYears")}</option>
                {search.year && !facets.years.some((y) => y.year === search.year) && (
                  <option value={search.year}>{yearLabel(search.year, lang)}</option>
                )}
                {facets.years.map((y) => (
                  <option key={y.year} value={y.year}>
                    {y.year - 7} {t("exams.ec")} ({y.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pp-typ"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.type")}
              </label>
              <select
                id="pp-typ"
                className={SELECT_CLASS}
                value={search.type ?? ""}
                onChange={(e) => go({ type: (e.target.value || undefined) as ExamSearch["type"] })}
              >
                <option value="">{t("exams.allTypes")}</option>
                {search.type && !facets.types.some((x) => x.type === search.type) && (
                  <option value={search.type}>
                    {pickLabel(EXAM_TYPE_LABELS[search.type], lang)}
                  </option>
                )}
                {facets.types.map((x) => (
                  <option key={x.type} value={x.type}>
                    {pickLabel(EXAM_TYPE_LABELS[x.type], lang)} ({x.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pp-sem"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.semester")}
              </label>
              <select
                id="pp-sem"
                className={SELECT_CLASS}
                value={search.semester ?? ""}
                onChange={(e) =>
                  go({ semester: (e.target.value || undefined) as ExamSearch["semester"] })
                }
              >
                <option value="">{t("exams.allSemesters")}</option>
                {facets.semesters.map((s) => (
                  <option key={s.semester} value={s.semester}>
                    {pickLabel(SEMESTER_LABELS[s.semester], lang)} ({s.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pp-fac"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.faculty")}
              </label>
              <select
                id="pp-fac"
                className={SELECT_CLASS}
                value={search.faculty ?? ""}
                onChange={(e) =>
                  go({
                    faculty: e.target.value || undefined,
                    department: undefined,
                    course: undefined,
                  })
                }
              >
                <option value="">{t("exams.allFaculties")}</option>
                {keepOpt(search.faculty, facets.faculties)}
                {facets.faculties.map((f) => (
                  <option key={f.slug} value={f.slug}>
                    {text(f.name, f.nameAm)} ({f.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pp-dep"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.department")}
              </label>
              <select
                id="pp-dep"
                className={SELECT_CLASS}
                value={search.department ?? ""}
                onChange={(e) => go({ department: e.target.value || undefined, course: undefined })}
              >
                <option value="">{t("exams.allDepartments")}</option>
                {keepOpt(search.department, facets.departments)}
                {facets.departments.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {text(d.name, d.nameAm)} ({d.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pp-lng"
                className="text-[11px] font-bold uppercase tracking-wide text-slate-500"
              >
                {t("exams.language")}
              </label>
              <select
                id="pp-lng"
                className={SELECT_CLASS}
                value={search.language ?? ""}
                onChange={(e) =>
                  go({ language: (e.target.value || undefined) as ExamSearch["language"] })
                }
              >
                <option value="">{t("exams.allLanguages")}</option>
                {facets.languages.map((x) => (
                  <option key={x.language} value={x.language}>
                    {pickLabel(EXAM_LANGUAGE_LABELS[x.language], lang)} ({x.count})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      <ActiveFilterChips facets={facets} search={search} base={base} />

      {/* ── Full-Width 3-Column Papers Grid / List ── */}
      <div aria-busy={pending} className={cn("transition-opacity", pending && "opacity-60")}>
        {list.items.length > 0 ? (
          <div
            className={
              viewMode === "row" ? "space-y-3" : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            }
          >
            {list.items.map((e) => (
              <ExamCard key={e.id} exam={e} variant={viewMode} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={FileSearch}
            title={
              search.q
                ? t("exams.noMatchSearch", { q: search.q })
                : facets.total === 0 && !hasAny
                  ? t("exams.noPapersYet")
                  : t("exams.empty")
            }
            body={
              search.q
                ? t("exams.searchHint")
                : facets.total === 0 && !hasAny
                  ? t("exams.noPapersYetHint")
                  : t("exams.emptyHint")
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {hasAny && (
                  <AppLink
                    href={base}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {t("common.clearFilters")}
                  </AppLink>
                )}
                <AppLink
                  href="/past-exams/submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                >
                  {t("exams.submit")}
                </AppLink>
                <button
                  type="button"
                  onClick={() => setPasteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-800 hover:border-violet-400 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200"
                >
                  <AlignLeft className="size-4" /> {t("exams.pasteButton")}
                </button>
              </div>
            }
          />
        )}
      </div>

      <Pager
        page={list.page}
        pageCount={list.pageCount}
        hrefFor={(p) => examHref(base, { ...search, page: p > 1 ? p : undefined })}
      />

      {/* ── Browse by University with Real Ethiopian Logos ── */}
      {showUniversityDirectory && facets.universities.length > 0 && (
        <section
          aria-labelledby="browse-unis-h"
          className="border-t border-slate-200 pt-8 dark:border-slate-800"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="browse-unis-h" className="font-serif text-xl font-bold tracking-tight">
                {t("exams.browseByUniversity")}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t("exams.browseByUniversityHint")}
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {facets.universities.length} universities
            </span>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {facets.universities.map((u) => (
              <li key={u.slug} className="min-w-0">
                <AppLink
                  href={`/past-exams/university/${u.slug}`}
                  className="group flex h-full items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700"
                >
                  <UniLogoBadge university={u} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                      {text(u.name, u.nameAm)}
                    </span>
                    <span className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      {u.shortName && (
                        <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                          {u.shortName}
                        </span>
                      )}
                      {u.shortName && <span aria-hidden="true">·</span>}
                      <span>
                        {u.count === 1
                          ? t("exams.foundOne")
                          : t("exams.found", { n: formatCount(u.count) })}
                      </span>
                    </span>
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-sky-600 dark:text-slate-600"
                    aria-hidden="true"
                  />
                </AppLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Upgraded Contribute Banner ── */}
      <aside className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-600 via-teal-700 to-emerald-800 p-6 text-white shadow-md sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 size-48 rounded-full bg-white/10 blur-2xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs">
              <UploadCloud className="size-6 text-amber-300" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold sm:text-xl">
                {t("exams.contributeTitle")}
              </h2>
              <p className="mt-1 max-w-xl text-sm text-white/85">{t("exams.contributeBody")}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setPasteOpen(true);
                if (typeof window !== "undefined")
                  window.scrollTo({ top: 180, behavior: "smooth" });
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <AlignLeft className="size-4" aria-hidden="true" />
              {t("exams.pasteButton")}
            </button>
            <AppLink
              href="/past-exams/submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-sky-50"
            >
              {t("exams.submit")} <ArrowRight className="size-4" aria-hidden="true" />
            </AppLink>
          </div>
        </div>
      </aside>
    </div>
  );
}
