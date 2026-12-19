import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import {
  AlignLeft,
  ArrowRight,
  Camera,
  Clock,
  FileSearch,
  FileText,
  LayoutGrid,
  LayoutList,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";

import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { unwrap } from "@/lib/api/client";
import { listReadingHistoryFn } from "@/lib/api/hub.functions";
import { activeFilterCount, examHref, type ExamSearch } from "@/lib/platform/exam-query";
import type { ExamCardDto, ExamFacetsDto, Paged } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { ExamCard } from "./cards";
import { ActiveFilterChips, ExamFilterPanel, ExamSearchBox, useExamNavigate } from "./exam-filters";
import { PasteExamComposer } from "./paste-exam-composer";
import { AppLink, EmptyState, Pager, formatCount } from "./ui";

const SORT_SELECT_CLASS =
  "h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:ring-sky-900";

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
      // A phone swipes along the line; with a mouse it wraps, so no chip is ever out of reach.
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

/**
 * Full searchable & filterable Past Exam Papers archive embedded inside the Blog section.
 * Accepts `base` (e.g. "/blog?tab=papers") so all facet filters, chips, sorting, and paging keep
 * the reader inside the unified Blog & Past Papers reading flow.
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
  const { t, text } = useLang();
  const [viewMode, setViewMode] = useState<"grid" | "row">("grid");
  const [localPasteOpen, setLocalPasteOpen] = useState(false);
  const isPasteOpen = controlledPasteOpen ?? localPasteOpen;
  const setPasteOpen = (open: boolean) => {
    setLocalPasteOpen(open);
    onTogglePaste?.(open);
  };
  const go = useExamNavigate(base, search);
  // Results stay on screen, dimmed, while the next filter or page loads.
  const pending = useRouterState({ select: (s) => s.isLoading });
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

  return (
    <div className="space-y-8">
      {showSearchBox && <ExamSearchBox search={search} base={base} />}
      {isPasteOpen && <PasteExamComposer onClose={() => setPasteOpen(false)} />}

      <div className="grid gap-6 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <ExamFilterPanel facets={facets} search={search} base={base} hideQuickFilters />

        <div className="min-w-0 space-y-4">
          {showRecent && !hasAny && <RecentlyViewedPapers />}

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <p role="status" className="px-2 text-sm">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {list.total === 1 ? t("exams.foundOne") : t("exams.found", { n: list.total })}
              </span>
              {list.pageCount > 1 && (
                <span className="ml-2 text-xs text-slate-500">
                  {t("exams.showing", { from, to, total: list.total })}
                </span>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label={t("exams.format")}
                className="order-1 inline-flex items-center rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800"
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
                        "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition",
                        active
                          ? "bg-white text-sky-700 shadow-xs dark:bg-slate-950 dark:text-sky-300"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100",
                      )}
                    >
                      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-pressed={!!search.answers}
                onClick={() => go({ answers: search.answers ? undefined : true })}
                className={cn(
                  "order-3 inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition",
                  search.answers
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                )}
              >
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                {t("exams.withAnswers")}
                <span className="opacity-70">({facets.withAnswers})</span>
              </button>

              <label className="sr-only" htmlFor="past-papers-sort">
                {t("exams.sortLabel")}
              </label>
              <select
                id="past-papers-sort"
                className={cn(SORT_SELECT_CLASS, "order-4")}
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

              {/* Sits beside the format switch on a phone, at the far right on wider screens. */}
              <div
                role="group"
                aria-label="Layout"
                className="order-2 inline-flex items-center rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800 sm:order-last"
              >
                {views.map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={label}
                    aria-pressed={viewMode === value}
                    onClick={() => setViewMode(value)}
                    className={cn(
                      "grid size-8 place-items-center rounded-lg transition",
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

          <ActiveFilterChips facets={facets} search={search} base={base} />

          <div aria-busy={pending} className={cn("transition-opacity", pending && "opacity-60")}>
            {list.items.length > 0 ? (
              <div
                className={
                  viewMode === "row" ? "space-y-3" : "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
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
        </div>
      </div>

      {showUniversityDirectory && facets.universities.length > 0 && (
        <section
          aria-labelledby="browse-unis-h"
          className="border-t border-slate-200 pt-8 dark:border-slate-800"
        >
          <h2 id="browse-unis-h" className="font-serif text-xl font-bold tracking-tight">
            {t("exams.browseByUniversity")}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("exams.browseByUniversityHint")}
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {facets.universities.map((u) => (
              <li key={u.slug} className="min-w-0">
                <AppLink
                  href={`/past-exams/university/${u.slug}`}
                  className="group flex h-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-12 shrink-0 place-items-center rounded-xl bg-sky-50 text-[11px] font-bold tracking-tight text-sky-800 ring-1 ring-sky-200/70 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900"
                  >
                    {monogram(u)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                      {text(u.name, u.nameAm)}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                      {u.count === 1
                        ? t("exams.foundOne")
                        : t("exams.found", { n: formatCount(u.count) })}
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

      <aside className="flex flex-col gap-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-5 dark:border-sky-900/60 dark:from-sky-950/40 dark:to-slate-900 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sky-600 text-white">
            <UploadCloud className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-serif text-lg font-bold">{t("exams.contributeTitle")}</h2>
            <p className="mt-0.5 max-w-xl text-sm text-slate-600 dark:text-slate-300">
              {t("exams.contributeBody")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setPasteOpen(true);
              if (typeof window !== "undefined") window.scrollTo({ top: 180, behavior: "smooth" });
            }}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-white px-4 py-2.5 text-sm font-semibold text-violet-800 shadow-2xs transition hover:border-violet-400 hover:bg-violet-50 dark:border-violet-800 dark:bg-slate-900 dark:text-violet-200"
          >
            <AlignLeft className="size-4" aria-hidden="true" />
            {t("exams.pasteButton")}
          </button>
          <AppLink
            href="/past-exams/submit"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700"
          >
            {t("exams.submit")} <ArrowRight className="size-4" aria-hidden="true" />
          </AppLink>
        </div>
      </aside>
    </div>
  );
}
