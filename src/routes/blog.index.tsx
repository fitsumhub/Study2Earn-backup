import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  AlignLeft,
  Award,
  BookOpenCheck,
  Building2,
  Flame,
  FolderOpen,
  Newspaper,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";

import { useLang } from "@/hooks/use-lang";
import { getBlogHomeFn, getBlogTaxonomyFn, listArticlesFn } from "@/lib/api/blog.functions";
import { unwrap } from "@/lib/api/client";
import { getExamFacetsFn, listExamsFn } from "@/lib/api/exams.functions";
import {
  ARTICLE_KINDS,
  ARTICLE_KIND_LABELS,
  EXAM_TYPE_LABELS,
  pick as pickLabel,
  type ApiResult,
  type ArticleKind,
} from "@/lib/platform/constants";
import {
  examHref,
  hasExamOnlyParams,
  parseExamSearch,
  toExamQuery,
  type ExamSearch,
} from "@/lib/platform/exam-query";
import { articleItems, collectionSchema, examItems } from "@/lib/platform/seo";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd, SITE_URL } from "@/lib/seo-metadata";
import {
  ArticleGrid,
  BlogHubHeader,
  BlogSearchForm,
  CategoryBar,
  ContributorCta,
  PastExamsCta,
  ResumeStudyShelf,
  StudyWorkflowStrip,
  TagCloud,
} from "@/components/platform/blog-parts";
import { ArticleCard, ExamCard } from "@/components/platform/cards";
import { ExamSearchBox } from "@/components/platform/exam-filters";
import { PastPapersArchive } from "@/components/platform/past-papers-view";
import { PromoSlot } from "@/components/platform/promo-slot";
import {
  AppLink,
  Container,
  ErrorState,
  PageShell,
  Pager,
  SectionHeading,
  catStyle,
  formatCount,
  qs,
} from "@/components/platform/ui";
import { cn } from "@/lib/utils";

type BlogTab = "articles" | "papers";

type Search = ExamSearch & {
  tab?: BlogTab;
  page?: number;
  kind?: ArticleKind;
};

/**
 * For calls the page can live without (past papers, categories, tags): a failure resolves to
 * `null` so the rest of the page still renders. The real error is still reported, by the
 * server's error handler and, in dev, by `unwrap`.
 */
async function orNull<T>(call: Promise<ApiResult<T>>): Promise<T | null> {
  try {
    return await unwrap(call);
  } catch {
    return null;
  }
}

/** Stand-in when categories/tags couldn't load: the posts render, just without those filters. */
const noTaxonomy = () => ({ categories: [], tags: [], authors: [] });

export const Route = createFileRoute("/blog/")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const exam = parseExamSearch(s);
    const kind = ARTICLE_KINDS.includes(s.kind as ArticleKind)
      ? (s.kind as ArticleKind)
      : undefined;
    const rawTab = s.tab === "papers" || s.tab === "articles" ? s.tab : undefined;
    const tab: BlogTab | undefined =
      rawTab === "papers" || (!rawTab && !kind && hasExamOnlyParams(exam)) ? "papers" : rawTab;
    const pageNum = Number(s.page);
    const page = Number.isInteger(pageNum) && pageNum > 1 && pageNum < 10_000 ? pageNum : undefined;
    return { ...exam, tab, page, kind };
  },
  loaderDeps: ({ search }) => ({
    tab: search.tab,
    page: search.page,
    kind: search.kind,
    q: search.q,
    university: search.university,
    faculty: search.faculty,
    department: search.department,
    course: search.course,
    year: search.year,
    semester: search.semester,
    type: search.type,
    language: search.language,
    access: search.access,
    answers: search.answers,
    format: search.format,
    sort: search.sort,
  }),
  // Only the call that provides the page's main content may fail the route. Past papers,
  // categories and tags degrade to an empty or "couldn't load" state instead (see `orNull`).
  loader: async ({ deps }) => {
    if (deps.tab === "papers") {
      const [examList, examFacets, taxonomy] = await Promise.all([
        orNull(listExamsFn({ data: toExamQuery(deps, 12) })),
        orNull(
          getExamFacetsFn({
            data: {
              university: deps.university,
              faculty: deps.faculty,
              department: deps.department,
            },
          }),
        ),
        orNull(getBlogTaxonomyFn()),
      ]);
      return {
        mode: "papers" as const,
        search: deps,
        examList,
        examFacets,
        taxonomy: taxonomy ?? noTaxonomy(),
      };
    }

    if (deps.page || deps.kind || deps.tab === "articles") {
      const [list, taxonomy, examFacets] = await Promise.all([
        unwrap(listArticlesFn({ data: { page: deps.page, kind: deps.kind, pageSize: 12 } })),
        orNull(getBlogTaxonomyFn()),
        orNull(getExamFacetsFn({ data: {} })),
      ]);
      return {
        mode: "list" as const,
        list,
        taxonomy: taxonomy ?? noTaxonomy(),
        /** null when the paper archive couldn't be reached (unknown, not zero). */
        papersTotal: examFacets?.total ?? null,
        page: deps.page ?? 1,
        kind: deps.kind,
        tab: deps.tab,
      };
    }

    const [home, papersPreview, examFacets] = await Promise.all([
      unwrap(getBlogHomeFn()),
      orNull(listExamsFn({ data: { sort: "newest", page: 1, pageSize: 6 } })),
      orNull(getExamFacetsFn({ data: {} })),
    ]);

    return {
      mode: "home" as const,
      home,
      papersPreview,
      examFacets,
    };
  },
  head: ({ loaderData }) => {
    if (loaderData?.mode === "papers") {
      const s = loaderData.search;
      const page = s.page ?? 1;
      const filtered = hasExamOnlyParams(s);
      const seo = buildSeoHead({
        title: `${s.q ? `“${s.q}” — ` : ""}Past Exam Papers — Study2Earn Blog${page > 1 ? ` (Page ${page})` : ""}`,
        description:
          "Browse and read verified Ethiopian university past exam papers with answer keys inside the Study2Earn Blog.",
        path: filtered
          ? "/blog?tab=papers"
          : examHref("/blog?tab=papers", { page: page > 1 ? page : undefined }),
        canonical: filtered ? "/blog?tab=papers" : undefined,
        noindex: filtered,
      });
      const links = [...(seo.links ?? [])];
      if (!filtered) {
        if (page > 1)
          links.push({
            rel: "prev",
            href: `${SITE_URL}${examHref("/blog?tab=papers", { page: page === 2 ? undefined : page - 1 })}`,
          });
        if (page < (loaderData.examList?.pageCount ?? 1))
          links.push({
            rel: "next",
            href: `${SITE_URL}${examHref("/blog?tab=papers", { page: page + 1 })}`,
          });
      }
      return { meta: seo.meta, links };
    }

    const page = loaderData?.mode === "list" ? loaderData.page : 1;
    const seo = buildSeoHead({
      title:
        page > 1
          ? `Study2Earn Blog — Page ${page}`
          : "Study2Earn Blog & Past Papers — Exit Exam Tips, Study Skills & Ethiopian Past Exam Archive",
      description:
        "Read practical study advice, Exit Exam strategies, scholarships, and verified Ethiopian university past exam papers in one unified student blog.",
      path: page > 1 ? `/blog?page=${page}` : "/blog",
    });
    const links = [...(seo.links ?? [])];
    if (loaderData?.mode === "list") {
      const baseQs = loaderData.tab === "articles" ? { tab: "articles" as const } : {};
      if (page > 1)
        links.push({
          rel: "prev",
          href: `${SITE_URL}/blog${qs({ ...baseQs, kind: loaderData.kind, page: page > 2 ? page - 1 : null })}`,
        });
      if (page < loaderData.list.pageCount)
        links.push({
          rel: "next",
          href: `${SITE_URL}/blog${qs({ ...baseQs, kind: loaderData.kind, page: page + 1 })}`,
        });
    }
    return { meta: seo.meta, links };
  },
  component: BlogHubPage,
});

function BlogHubPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const { lang, t, text } = useLang();
  const [pasteOpen, setPasteOpen] = useState(false);
  const retry = () => void router.invalidate();

  /** Verified papers in the archive, or null when it couldn't be reached (unknown, not zero). */
  const papersTotal =
    data.mode === "list"
      ? data.papersTotal
      : data.mode === "home"
        ? (data.examFacets?.total ?? data.papersPreview?.total ?? null)
        : (data.examFacets?.total ?? null);

  const categories = data.mode === "home" ? data.home.categories : data.taxonomy.categories;

  const tags = data.mode === "home" ? data.home.tags : data.taxonomy.tags;

  const isPapers = data.mode === "papers";
  const isArticles = data.mode === "list";

  const schemaItems =
    data.mode === "home"
      ? [...articleItems(data.home.latest), ...examItems(data.papersPreview?.items ?? [])]
      : data.mode === "papers"
        ? examItems(data.examList?.items ?? [])
        : articleItems(data.list.items);

  const schemaPath =
    data.mode === "papers"
      ? "/blog?tab=papers"
      : data.mode === "list" && data.tab === "articles"
        ? "/blog?tab=articles"
        : "/blog";

  // No "0 papers" stat when the count is unknown because the archive failed to load.
  const papersStat =
    papersTotal === null
      ? []
      : [
          {
            icon: BookOpenCheck,
            value: formatCount(papersTotal),
            label: t("exams.statPapersLabel"),
          },
        ];
  const guidesStat = (n: number) => ({
    icon: Newspaper,
    value: formatCount(n),
    label: t("blog.statGuidesLabel"),
  });
  const answersStat = (n: number) => ({
    icon: ShieldCheck,
    value: formatCount(n),
    label: t("exams.statAnswersLabel"),
  });
  const stats =
    data.mode === "papers"
      ? data.examFacets
        ? [
            ...papersStat,
            answersStat(data.examFacets.withAnswers),
            {
              icon: Building2,
              value: formatCount(data.examFacets.universities.length),
              label: t("exams.statUniversitiesLabel"),
            },
          ]
        : []
      : data.mode === "home"
        ? [
            guidesStat(data.home.stats.articles),
            ...papersStat,
            ...(data.examFacets && data.examFacets.withAnswers > 0
              ? [answersStat(data.examFacets.withAnswers)]
              : []),
          ]
        : [guidesStat(data.list.total), ...papersStat];

  const tabs = [
    { href: "/blog", label: t("blog.tabAll"), icon: Sparkles, active: data.mode === "home" },
    {
      href: "/blog?tab=articles",
      label: t("blog.tabArticles"),
      icon: Newspaper,
      active: isArticles,
    },
    {
      href: "/blog?tab=papers",
      label: t("blog.tabPapers"),
      icon: BookOpenCheck,
      active: isPapers,
      count: papersTotal ? formatCount(papersTotal) : undefined,
    },
  ];

  const secondaryAction =
    "inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

  const heroArticle = data.mode === "home" ? data.home.hero : null;
  const featuredList =
    data.mode === "home"
      ? data.home.featured.filter((a) => a.id !== heroArticle?.id).slice(0, 3)
      : [];
  const filterableKinds = ["guide", "scholarship", "news", "article"] as const;

  return (
    <PageShell>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Blog & Past Papers", path: "/blog" },
            ...(isPapers ? [{ name: "Past Exam Papers", path: "/blog?tab=papers" }] : []),
          ]),
          collectionSchema({
            name: isPapers ? "Past Exam Papers — Study2Earn Blog" : "Study2Earn Blog & Past Papers",
            description: isPapers ? t("exams.subtitle") : t("blog.hubSubtitle"),
            path: schemaPath,
            items: schemaItems,
          }),
        ]}
      />

      <BlogHubHeader
        eyebrow={
          isPapers ? (
            <>
              <BookOpenCheck className="size-3.5" /> {t("exams.heroEyebrow")}
            </>
          ) : (
            <>
              <Newspaper className="size-3.5" /> {t("nav.blog")}
            </>
          )
        }
        title={isPapers ? t("exams.title") : t("blog.hubTitle")}
        subtitle={isPapers ? t("exams.subtitle") : t("blog.hubSubtitle")}
        stats={stats}
        tabs={tabs}
        search={
          data.mode === "papers" ? (
            <ExamSearchBox search={data.search} base="/blog?tab=papers" />
          ) : (
            <BlogSearchForm
              scope="all"
              placeholder={lang === "am" ? "መመሪያዎችንና ፈተናዎችን ይፈልጉ…" : "Search guides & past exams…"}
            />
          )
        }
        actions={
          <>
            {isPapers ? (
              <>
                <button
                  type="button"
                  onClick={() => setPasteOpen((v) => !v)}
                  aria-expanded={pasteOpen}
                  className={cn(
                    "inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition",
                    pasteOpen
                      ? "border-violet-600 bg-violet-600 text-white shadow-xs"
                      : "border-violet-200 bg-violet-50/80 text-violet-800 hover:border-violet-400 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200",
                  )}
                >
                  <AlignLeft className="size-3.5" />{" "}
                  {pasteOpen ? t("exams.pasteClose") : t("exams.pasteButton")}
                </button>
                <AppLink href="/past-exams/mine" className={secondaryAction}>
                  <FolderOpen className="size-3.5" /> {t("exams.mine")}
                </AppLink>
              </>
            ) : null}
            <AppLink
              href="/past-exams/submit"
              className="order-first inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 sm:order-last"
            >
              <UploadCloud className="size-3.5" /> {t("exams.submit")}
            </AppLink>
          </>
        }
      />

      <Container className="space-y-10 py-8 sm:py-10">
        {!isPapers && (
          <CategoryBar
            categories={categories}
            papersCount={papersTotal ?? undefined}
            papersActive={isPapers}
          />
        )}

        {data.mode === "papers" ? (
          <>
            <PromoSlot placement="exams_top" />
            {data.examList && data.examFacets ? (
              <PastPapersArchive
                list={data.examList}
                facets={data.examFacets}
                search={data.search}
                base="/blog?tab=papers"
                pasteOpen={pasteOpen}
                onTogglePaste={setPasteOpen}
              />
            ) : (
              <ErrorState message={t("exams.loadFailed")} onRetry={retry} />
            )}
          </>
        ) : data.mode === "home" ? (
          <>
            <PromoSlot placement="blog_home_top" />
            <ResumeStudyShelf />
            {heroArticle && (
              <section aria-label={t("blog.featured")}>
                <ArticleCard
                  article={heroArticle}
                  variant="hero"
                  priority
                  className="shadow-md shadow-sky-950/5"
                />
              </section>
            )}

            <StudyWorkflowStrip />

            {featuredList.length > 0 && (
              <section aria-label={t("blog.featured")}>
                <SectionHeading
                  title={t("blog.featured")}
                  action={
                    <AppLink
                      href="/blog?tab=articles"
                      className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
                    >
                      {t("common.viewAll")} →
                    </AppLink>
                  }
                />
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {featuredList.map((a, i) => (
                    <ArticleCard key={a.id} article={a} priority={!heroArticle && i < 3} />
                  ))}
                </div>
              </section>
            )}

            {!data.papersPreview && (
              <section aria-label={t("blog.latestPapers")}>
                <SectionHeading title={t("blog.latestPapers")} />
                <ErrorState message={t("exams.loadFailed")} onRetry={retry} />
              </section>
            )}

            {data.papersPreview && data.papersPreview.items.length > 0 && (
              <section
                aria-labelledby="blog-papers-h"
                className="relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-sky-50/70 p-5 shadow-sm dark:border-emerald-900/40 dark:from-emerald-950/20 dark:via-slate-900 dark:to-sky-950/20 sm:p-7"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                      <BookOpenCheck className="size-3.5" /> {t("blog.tabPapers")}
                    </div>
                    <h2
                      id="blog-papers-h"
                      className="mt-2 font-serif text-xl font-bold sm:text-2xl"
                    >
                      {t("blog.latestPapers")}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {t("blog.latestPapersHint")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AppLink
                      href="/past-exams/submit"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <UploadCloud className="size-3.5" /> {t("exams.submit")}
                    </AppLink>
                    <AppLink
                      href="/blog?tab=papers"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                    >
                      {t("blog.browseAllPapers", {
                        n: formatCount(data.examFacets?.total ?? data.papersPreview.total),
                      })}{" "}
                      →
                    </AppLink>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {data.examFacets && data.examFacets.withAnswers > 0 && (
                    <AppLink
                      href="/blog?tab=papers&answers=1"
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    >
                      <ShieldCheck className="size-3.5" />
                      {t("exams.withAnswers")}
                      <span className="opacity-75">{data.examFacets.withAnswers}</span>
                    </AppLink>
                  )}
                  {data.examFacets?.types
                    .filter((item) => item.count > 0)
                    .slice(0, 4)
                    .map((item) => (
                      <AppLink
                        key={item.type}
                        href={`/blog?tab=papers&type=${item.type}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/80 px-3 py-1 text-xs font-semibold text-amber-900 transition hover:border-amber-400 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        <span>{pickLabel(EXAM_TYPE_LABELS[item.type], lang)}</span>
                        <span className="opacity-70">{item.count}</span>
                      </AppLink>
                    ))}
                  {data.examFacets?.universities.slice(0, 6).map((u) => (
                    <AppLink
                      key={u.slug}
                      href={`/blog?tab=papers&university=${u.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-emerald-400 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <span>{u.shortName || text(u.name, u.nameAm)}</span>
                      <span className="text-[11px] text-slate-400">{u.count}</span>
                    </AppLink>
                  ))}
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data.papersPreview.items.map((e) => (
                    <ExamCard key={e.id} exam={e} />
                  ))}
                </div>
              </section>
            )}

            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <section aria-label={t("blog.latest")} className="min-w-0 space-y-5">
                <SectionHeading
                  title={t("blog.latest")}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      {(["guide", "scholarship", "news"] as const).map((k) => (
                        <AppLink
                          key={k}
                          href={`/blog?tab=articles&kind=${k}`}
                          className="hidden rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:inline-flex"
                        >
                          {pickLabel(ARTICLE_KIND_LABELS[k], lang)}
                        </AppLink>
                      ))}
                      <AppLink
                        href="/blog?tab=articles"
                        className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {t("common.viewAll")} →
                      </AppLink>
                    </div>
                  }
                />
                <ArticleGrid items={data.home.latest} columns={2} />
              </section>

              <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
                {data.home.trending.length > 0 && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-3 flex items-center gap-2 font-serif text-base font-bold">
                      <Flame className="size-4 text-amber-500" /> {t("blog.trending")}
                    </h3>
                    <ul className="space-y-3">
                      {data.home.trending.slice(0, 5).map((a, idx) => (
                        <li key={a.id}>
                          <AppLink
                            href={`/blog/${a.slug}`}
                            className="group flex items-start gap-2.5 text-sm leading-snug"
                          >
                            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-900 transition group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                                {text(a.title, a.titleAm)}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                                {a.category && (
                                  <span
                                    className={cn(
                                      "size-1.5 rounded-full",
                                      catStyle(a.category.color).dot,
                                    )}
                                  />
                                )}
                                {t("common.minRead", { n: a.readingMinutes })}
                              </p>
                            </div>
                          </AppLink>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <PastExamsCta />

                {tags.length > 0 && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-3 font-serif text-base font-bold">{t("blog.popularTags")}</h3>
                    <TagCloud tags={tags} />
                  </section>
                )}

                <ContributorCta />
              </aside>
            </div>

            {data.home.scholarships.length > 0 && (
              <section aria-label={t("blog.scholarships")}>
                <SectionHeading
                  title={t("blog.scholarships")}
                  action={
                    <AppLink
                      href="/blog?kind=scholarship"
                      className="inline-flex items-center gap-1 text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
                    >
                      <Award className="size-4" /> {t("common.viewAll")} →
                    </AppLink>
                  }
                />
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {data.home.scholarships.slice(0, 3).map((a) => (
                    <ArticleCard key={a.id} article={a} />
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SectionHeading
                  className="mb-0"
                  title={
                    data.kind
                      ? pickLabel(ARTICLE_KIND_LABELS[data.kind], lang)
                      : t("blog.tabArticles")
                  }
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <AppLink
                    href="/blog?tab=articles"
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold transition",
                      !data.kind
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                    )}
                  >
                    {t("search.all")}
                  </AppLink>
                  {filterableKinds.map((k) => (
                    <AppLink
                      key={k}
                      href={`/blog?tab=articles&kind=${k}`}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-semibold transition",
                        data.kind === k
                          ? "border-sky-600 bg-sky-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                      )}
                    >
                      {pickLabel(ARTICLE_KIND_LABELS[k], lang)}
                    </AppLink>
                  ))}
                </div>
              </div>
              <ArticleGrid items={data.list.items} columns={2} priorityFirst />
              <Pager
                page={data.list.page}
                pageCount={data.list.pageCount}
                hrefFor={(p) =>
                  `/blog${qs({
                    tab: data.tab,
                    page: p > 1 ? p : null,
                    kind: data.kind,
                  })}`
                }
              />
            </div>

            <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
              <PastExamsCta />
              <PromoSlot placement="blog_sidebar" />
              {tags.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="mb-3 font-serif text-base font-bold">{t("blog.popularTags")}</h3>
                  <TagCloud tags={tags} />
                </section>
              )}
              <ContributorCta />
            </aside>
          </div>
        )}
      </Container>
    </PageShell>
  );
}
