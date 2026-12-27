import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  BookOpenCheck,
  Building2,
  Clock,
  FileText,
  Folder,
  GraduationCap,
  Layers,
  Newspaper,
  Search as SearchIcon,
  Tag as TagIcon,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { unwrap } from "@/lib/api/client";
import { getBlogTaxonomyFn } from "@/lib/api/blog.functions";
import { getExamTaxonomyFn } from "@/lib/api/exams.functions";
import { clearSearchHistoryFn, searchFn, suggestFn } from "@/lib/api/search.functions";
import { EXAM_TYPES, EXAM_TYPE_LABELS, pick as pickLabel } from "@/lib/platform/constants";
import {
  parseSearchParams,
  queryWords,
  searchHref,
  toSearchQuery,
  type SearchParams,
  type SearchTab,
} from "@/lib/platform/search-query";
import { formatAcademicYear } from "@/lib/platform/text";
import type { SearchEntity, SearchHitDto, SuggestDto } from "@/lib/platform/types";
import { buildSeoHead } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";
import { BlogHero } from "@/components/platform/blog-parts";
import {
  AppLink,
  Container,
  EmptyState,
  ErrorState,
  PageShell,
  Pager,
  formatDate,
} from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";

const PAGE_SIZE = 10;

export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>): SearchParams => parseSearchParams(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const search = deps.search;
    if (!search.q) {
      // Nothing typed yet: offer the member's recent searches and real entry points.
      const start = await unwrap(suggestFn({ data: { q: "" } })).catch(() => ({
        items: [],
        recent: [],
        popular: [],
      }));
      return { search, result: null, start, error: null as string | null };
    }
    try {
      const result = await unwrap(searchFn({ data: toSearchQuery(search, PAGE_SIZE) }));
      return { search, result, start: null, error: null as string | null };
    } catch (e) {
      return { search, result: null, start: null, error: e instanceof Error ? e.message : "error" };
    }
  },
  head: ({ loaderData }) => {
    const q = loaderData?.search.q;
    const seo = buildSeoHead({
      title: q
        ? `“${q}” — Search | Study2Earn`
        : "Search articles, past exams and courses | Study2Earn",
      description:
        "Search Study2Earn for articles, verified past exams from Ethiopian universities, courses and departments.",
      path: "/search",
      noindex: true,
    });
    return { meta: seo.meta, links: seo.links };
  },
  component: SearchPage,
});

const TAB_ICON: Record<SearchEntity, typeof Newspaper> = {
  article: Newspaper,
  exam: FileText,
  course: BookOpenCheck,
  book: BookOpenCheck,
  mock_exam: GraduationCap,
  university: Building2,
  department: Layers,
  category: Folder,
  tag: TagIcon,
};

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Wraps the searched words in <mark> (any script; case-insensitive). */
function Highlight({ text, words }: { text: string; words: string[] }) {
  if (!words.length || !text) return <>{text}</>;
  const re = new RegExp(`(${words.map(escapeRe).join("|")})`, "giu");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            className="rounded bg-amber-200/80 px-0.5 text-inherit dark:bg-amber-400/30"
          >
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function useTabs(counts: Partial<Record<SearchEntity, number>>) {
  const { t } = useLang();
  const n = (k: SearchEntity) => counts[k] ?? 0;
  const all = (Object.values(counts) as number[]).reduce((a, b) => a + b, 0);
  const tabs: Array<{ key: SearchTab; label: string; count: number }> = [
    { key: "all", label: t("search.all"), count: all },
    { key: "article", label: t("search.articles"), count: n("article") },
    { key: "exam", label: t("search.exams"), count: n("exam") },
    { key: "course", label: t("search.courses"), count: n("course") },
    { key: "book", label: t("search.books"), count: n("book") },
    { key: "mock_exam", label: t("search.mockExams"), count: n("mock_exam") },
    { key: "university", label: t("search.universities"), count: n("university") },
    { key: "department", label: t("search.departments"), count: n("department") },
    { key: "topic", label: t("search.topics"), count: n("category") + n("tag") },
  ];
  return tabs;
}

function HitCard({ hit, words }: { hit: SearchHitDto; words: string[] }) {
  const { t, lang } = useLang();
  const Icon = TAB_ICON[hit.type] ?? Newspaper;
  const m = hit.meta;
  const count = typeof m.count === "number" ? m.count : null;
  let subtitle = hit.subtitle;
  if (count !== null) {
    if (hit.type === "course" || hit.type === "university" || hit.type === "department")
      subtitle = count === 1 ? t("search.onePaper") : t("search.nPapers", { n: count });
    if (hit.type === "category" || hit.type === "tag")
      subtitle = count === 1 ? t("search.oneArticle") : t("search.nArticles", { n: count });
  }
  const chips: ReactNode[] = [];
  if (hit.type === "exam") {
    if (m.hasAnswer)
      chips.push(
        <span
          key="a"
          className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          {t("exams.answerKey")}
        </span>,
      );
    if (m.premium)
      chips.push(
        <span
          key="p"
          className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
        >
          Premium
        </span>,
      );
    if (typeof m.pages === "number" && m.pages > 0)
      chips.push(
        <span key="pg" className="text-xs text-slate-500">
          {t("common.pages", { n: m.pages })}
        </span>,
      );
  }
  if (hit.type === "article") {
    if (typeof m.readingMinutes === "number")
      chips.push(
        <span key="r" className="text-xs text-slate-500">
          {t("common.minRead", { n: m.readingMinutes })}
        </span>,
      );
    if (typeof m.publishedAt === "string")
      chips.push(
        <span key="d" className="text-xs text-slate-500">
          {formatDate(m.publishedAt, lang)}
        </span>,
      );
  }
  const [coverFailed, setCoverFailed] = useState(false);
  const cover =
    !coverFailed && hit.type === "article" && typeof m.cover === "string" && m.cover
      ? m.cover
      : null;

  return (
    <li>
      <article className="group relative flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700">
        {cover ? (
          <img
            src={cover}
            alt=""
            loading="lazy"
            decoding="async"
            // A picture that already failed before the page became interactive fires no
            // error event, so check it when it mounts too.
            ref={(img) => {
              if (img?.complete && img.naturalWidth === 0) setCoverFailed(true);
            }}
            onError={() => setCoverFailed(true)}
            className="hidden h-20 w-32 shrink-0 rounded-xl object-cover sm:block"
          />
        ) : (
          <div className="hidden size-12 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300 sm:grid">
            <Icon className="size-5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            <Icon className="size-3.5 sm:hidden" aria-hidden="true" />
            {t(`search.type.${hit.type}` as "search.type.article")}
          </div>
          <h3 className="font-serif text-lg font-bold leading-snug">
            <AppLink
              href={hit.url}
              className="after:absolute after:inset-0 hover:text-sky-700 hover:underline dark:hover:text-sky-300"
            >
              <Highlight text={hit.title} words={words} />
            </AppLink>
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
          )}
          {hit.snippet && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              …<Highlight text={hit.snippet} words={words} />…
            </p>
          )}
          {chips.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">{chips}</div>
          )}
        </div>
      </article>
    </li>
  );
}

const field =
  "h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-sky-900";

function Filters({ search }: { search: SearchParams }) {
  const router = useRouter();
  const { t, lang, text } = useLang();
  const exam = search.type === "exam";
  const article = search.type === "article";
  const examTax = useQuery({
    queryKey: ["exam-taxonomy"],
    queryFn: () => unwrap(getExamTaxonomyFn()),
    enabled: exam,
    staleTime: 10 * 60_000,
  });
  const blogTax = useQuery({
    queryKey: ["blog-taxonomy"],
    queryFn: () => unwrap(getBlogTaxonomyFn()),
    enabled: article,
    staleTime: 10 * 60_000,
  });
  const go = (patch: Partial<SearchParams>) =>
    router.history.push(searchHref({ ...search, ...patch, page: undefined }));
  if (!exam && !article) return null;
  const years: number[] = [];
  if (examTax.data)
    for (
      let y = examTax.data.yearMax;
      y >= Math.max(examTax.data.yearMin, examTax.data.yearMax - 15);
      y--
    )
      years.push(y);

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label={t("common.filters")}
    >
      {exam && (
        <>
          <select
            aria-label={t("exams.university")}
            className={field}
            value={search.university ?? ""}
            onChange={(e) => go({ university: e.target.value || undefined })}
          >
            <option value="">{t("exams.allUniversities")}</option>
            {examTax.data?.universities.map((u) => (
              <option key={u.slug} value={u.slug}>
                {text(u.name, u.nameAm)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("exams.year")}
            className={field}
            value={search.year ?? ""}
            onChange={(e) => go({ year: e.target.value ? Number(e.target.value) : undefined })}
          >
            <option value="">{t("exams.allYears")}</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {formatAcademicYear(y, lang)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("exams.type")}
            className={field}
            value={search.examType ?? ""}
            onChange={(e) =>
              go({ examType: (e.target.value || undefined) as SearchParams["examType"] })
            }
          >
            <option value="">{t("exams.allTypes")}</option>
            {EXAM_TYPES.map((x) => (
              <option key={x} value={x}>
                {pickLabel(EXAM_TYPE_LABELS[x], lang)}
              </option>
            ))}
          </select>
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <input
              type="checkbox"
              className="size-4 accent-sky-600"
              checked={!!search.answers}
              onChange={(e) => go({ answers: e.target.checked || undefined })}
            />
            {t("exams.withAnswers")}
          </label>
        </>
      )}
      {article && (
        <select
          aria-label={t("search.categoryLabel")}
          className={field}
          value={search.category ?? ""}
          onChange={(e) => go({ category: e.target.value || undefined })}
        >
          <option value="">{t("search.allCategories")}</option>
          {blogTax.data?.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {text(c.name, c.nameAm)}
            </option>
          ))}
        </select>
      )}
      {(search.university ||
        search.year ||
        search.examType ||
        search.answers ||
        search.category) && (
        <AppLink
          href={searchHref({ q: search.q, type: search.type, sort: search.sort })}
          className="inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
        >
          <X className="size-3.5" /> {t("common.clearFilters")}
        </AppLink>
      )}
    </div>
  );
}

/** The big search box. Keeps the current tab when a new query is typed. */
function SearchBox({ search, autoFocus }: { search: SearchParams; autoFocus?: boolean }) {
  const router = useRouter();
  const { t } = useLang();
  const [value, setValue] = useState(search.q ?? "");
  useEffect(() => setValue(search.q ?? ""), [search.q]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.replace(/\s+/g, " ").trim();
    if (!q) return;
    router.history.push(searchHref({ q, type: search.type }));
  };
  return (
    <form
      onSubmit={submit}
      role="search"
      className="flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus-within:ring-sky-900"
    >
      <SearchIcon className="ml-2.5 size-5 shrink-0 text-slate-400" aria-hidden="true" />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t("search.placeholder")}
        aria-label={t("nav.search")}
        maxLength={120}
        autoFocus={autoFocus}
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-slate-400"
      />
      <button
        type="submit"
        className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700"
      >
        {t("search.button")}
      </button>
    </form>
  );
}

function StartPanel({ start, search }: { start: SuggestDto; search: SearchParams }) {
  const { t } = useLang();
  const router = useRouter();
  const qc = useQueryClient();
  const [recent, setRecent] = useState(start.recent);
  useEffect(() => setRecent(start.recent), [start.recent]);
  const clear = async () => {
    setRecent([]);
    await unwrap(clearSearchHistoryFn({ data: {} })).catch(() => undefined);
    void qc.invalidateQueries({ queryKey: ["platform", "suggest"] });
    void router.invalidate();
  };
  return (
    <div className="space-y-8">
      {recent.length > 0 && (
        <section aria-labelledby="recent-h">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="recent-h" className="flex items-center gap-2 font-serif text-lg font-bold">
              <Clock className="size-4 text-slate-400" /> {t("search.recent")}
            </h2>
            <button
              type="button"
              onClick={clear}
              className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
            >
              {t("search.clearHistory")}
            </button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <li key={r}>
                <AppLink
                  href={searchHref({ q: r, type: search.type })}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:hover:text-sky-300"
                >
                  <SearchIcon className="size-3.5 text-slate-400" /> {r}
                </AppLink>
              </li>
            ))}
          </ul>
        </section>
      )}
      {start.popular.length > 0 && (
        <section aria-labelledby="popular-h">
          <h2 id="popular-h" className="mb-3 font-serif text-lg font-bold">
            {t("search.popular")}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {start.popular.map((p) => {
              const Icon = TAB_ICON[p.type] ?? GraduationCap;
              return (
                <li key={p.url}>
                  <AppLink
                    href={p.url}
                    className="flex h-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300">
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.title}</span>
                      {p.subtitle && (
                        <span className="block truncate text-xs text-slate-500">{p.subtitle}</span>
                      )}
                    </span>
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        <AppLink
          href="/past-exams"
          className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
        >
          <FileText className="size-4" /> {t("search.browseExams")}
        </AppLink>
        <AppLink
          href="/blog"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
        >
          <Newspaper className="size-4" /> {t("search.browseBlog")}
        </AppLink>
      </div>
    </div>
  );
}

function SearchPage() {
  const { search, result, start, error } = Route.useLoaderData();
  const router = useRouter();
  const { t } = useLang();
  const words = queryWords(search.q);
  const tabs = useTabs(result?.counts ?? {});
  const tab = search.type ?? "all";
  const hasFilters = !!(
    search.university ||
    search.year ||
    search.examType ||
    search.answers ||
    search.category
  );

  return (
    <PageShell>
      <BlogHero
        eyebrow={
          <>
            <SearchIcon className="size-3.5" /> {t("search.pageTitle")}
          </>
        }
        title={search.q ? t("search.headingFor", { q: search.q }) : t("search.startTitle")}
        subtitle={search.q ? undefined : t("search.startBody")}
      >
        <SearchBox search={search} autoFocus={!search.q} />
      </BlogHero>

      <Container className="py-8 sm:py-10">
        {!search.q && start && <StartPanel start={start} search={search} />}

        {search.q && error && (
          <ErrorState message={t("search.error")} onRetry={() => void router.invalidate()} />
        )}

        {search.q && result && (
          <div className="space-y-5">
            <nav
              aria-label={t("search.pageTitle")}
              className="-mx-4 overflow-x-auto overflow-y-hidden px-4 sm:mx-0 sm:px-0"
            >
              <ul className="flex min-w-max gap-1.5 border-b border-slate-200 dark:border-slate-800">
                {tabs.map((x) => {
                  const active = tab === x.key;
                  const empty = x.count === 0 && !active;
                  return (
                    <li key={x.key}>
                      <AppLink
                        href={searchHref({
                          q: search.q,
                          type: x.key === "all" ? undefined : x.key,
                          sort: search.sort,
                        })}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition",
                          active
                            ? "border-sky-600 text-sky-700 dark:text-sky-300"
                            : "border-transparent text-slate-600 hover:text-sky-700 dark:text-slate-400",
                          empty && "opacity-50",
                        )}
                      >
                        {x.label}
                        <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {x.count}
                        </span>
                      </AppLink>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Filters search={search} />
              {result.total > 0 && (
                <label className="ml-auto inline-flex items-center gap-2 text-sm text-slate-500">
                  <span className="sr-only sm:not-sr-only">{t("exams.sortLabel")}</span>
                  <select
                    aria-label={t("exams.sortLabel")}
                    className={field}
                    value={search.sort ?? "relevance"}
                    onChange={(e) =>
                      router.history.push(
                        searchHref({
                          ...search,
                          sort: e.target.value === "newest" ? "newest" : undefined,
                          page: undefined,
                        }),
                      )
                    }
                  >
                    <option value="relevance">{t("search.sortRelevance")}</option>
                    <option value="newest">{t("search.sortNewest")}</option>
                  </select>
                </label>
              )}
            </div>

            {result.total > 0 ? (
              <>
                <p className="text-sm text-slate-500" aria-live="polite">
                  {t("search.showing", {
                    from: (result.page - 1) * result.pageSize + 1,
                    to: Math.min(result.total, result.page * result.pageSize),
                    total: result.total,
                  })}
                </p>
                {result.relaxed && (
                  <div
                    role="status"
                    className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
                  >
                    {t("search.relaxed")}
                    {result.suggestion && (
                      <>
                        {" "}
                        {t("search.didYouMean")}{" "}
                        <AppLink
                          href={searchHref({ q: result.suggestion, type: search.type })}
                          className="font-semibold underline"
                        >
                          {result.suggestion}
                        </AppLink>
                        ?
                      </>
                    )}
                  </div>
                )}
                <ul className="relative space-y-3">
                  {result.items.map((h) => (
                    <HitCard key={`${h.type}-${h.id}`} hit={h} words={words} />
                  ))}
                </ul>
                <Pager
                  page={result.page}
                  pageCount={result.pageCount}
                  hrefFor={(p) => searchHref({ ...search, page: p > 1 ? p : undefined })}
                />
              </>
            ) : (
              <EmptyState
                icon={SearchIcon}
                title={t("search.noResults", { q: search.q })}
                body={t("search.noResultsHint")}
                action={
                  <>
                    {hasFilters && (
                      <AppLink
                        href={searchHref({ q: search.q, type: search.type })}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
                      >
                        {t("common.clearFilters")}
                      </AppLink>
                    )}
                    <AppLink
                      href="/past-exams"
                      className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                    >
                      {t("search.browseExams")}
                    </AppLink>
                  </>
                }
              />
            )}
          </div>
        )}
      </Container>
    </PageShell>
  );
}
