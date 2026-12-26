import { notFound } from "@tanstack/react-router";
import { BookOpenCheck, Building2, FileSearch, GraduationCap, Layers } from "lucide-react";

import { getExamFacetsFn, getExamLandingFn } from "@/lib/api/exams.functions";
import { unwrap } from "@/lib/api/client";
import { EXAM_TYPE_LABELS, pick as pickLabel } from "@/lib/platform/constants";
import { examHref, parseExamSearch, type ExamSearch } from "@/lib/platform/exam-query";
import { collectionSchema, examItems } from "@/lib/platform/seo";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { useLang } from "@/hooks/use-lang";
import { BlogHero } from "./blog-parts";
import { ExamCard, yearLabel } from "./cards";
import { useExamNavigate } from "./exam-filters";
import { AppLink, Container, EmptyState, PageShell, Pager, SectionHeading } from "./ui";

export type LandingKind = "university" | "department" | "course";

/** The landing pages only understand paging, sorting, year and type. */
export function parseLandingSearch(s: Record<string, unknown>): ExamSearch {
  const all = parseExamSearch(s);
  return { page: all.page, sort: all.sort, year: all.year, type: all.type };
}

export async function loadExamLanding(kind: LandingKind, slug: string, search: ExamSearch) {
  const [landing, facets] = await Promise.all([
    unwrap(
      getExamLandingFn({
        data: {
          kind,
          slug,
          page: search.page,
          sort: search.sort,
          year: search.year,
          type: search.type,
        },
      }),
    ),
    unwrap(getExamFacetsFn({ data: { [kind]: slug } })),
  ]);
  if (!landing) throw notFound();
  return { landing, facets, search };
}

type Loaded = Awaited<ReturnType<typeof loadExamLanding>>;

export function landingHead(kind: LandingKind, data: Loaded | undefined) {
  if (!data)
    return { meta: [{ title: "Not found — Study2Earn" }, { name: "robots", content: "noindex" }] };
  const { landing, search } = data;
  const base = `/past-exams/${kind}/${landing.slug}`;
  const filtered = !!(search.year || search.type || search.sort);
  const seo = buildSeoHead({
    title: `${landing.seo.title}${(search.page ?? 1) > 1 ? ` — Page ${search.page}` : ""} | Study2Earn`,
    description: landing.seo.description,
    path: examHref(base, { page: filtered ? undefined : search.page }),
    canonical: filtered ? base : undefined,
    noindex: landing.seo.noindex || filtered,
  });
  return { meta: seo.meta, links: seo.links };
}

const KIND_ICON = { university: Building2, department: Layers, course: BookOpenCheck } as const;

export function ExamLandingPage({ kind, data }: { kind: LandingKind; data: Loaded }) {
  const { landing, facets, search } = data;
  const { lang, t, text } = useLang();
  const base = `/past-exams/${kind}/${landing.slug}`;
  const go = useExamNavigate(base, search);
  const Icon = KIND_ICON[kind];
  const name = text(landing.name, landing.nameAm);
  const title = kind === "course" && landing.code ? `${name} (${landing.code})` : name;
  const f = landing.facts;
  const sel =
    "h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-sky-900";

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
    { name: "Past Papers", path: "/blog?tab=papers" },
    ...landing.context.map((c) => ({
      name: c.name,
      path: c.kind === "faculty" ? "/blog?tab=papers" : `/past-exams/${c.kind}/${c.slug}`,
    })),
    { name: landing.name, path: base },
  ];

  return (
    <PageShell>
      <JsonLd
        data={[
          buildBreadcrumbSchema(crumbs),
          collectionSchema({
            name: landing.seo.title,
            description: landing.seo.description,
            path: base,
            items: examItems(landing.exams.items),
          }),
        ]}
      />

      <BlogHero
        eyebrow={
          <>
            <Icon className="size-3.5" />{" "}
            {kind === "university"
              ? t("exams.university")
              : kind === "department"
                ? t("exams.department")
                : t("exams.course")}
          </>
        }
        title={title}
        subtitle={[
          f.exams === 1 ? t("exams.foundOne") : t("exams.found", { n: f.exams }),
          f.yearMin && f.yearMax
            ? f.yearMin === f.yearMax
              ? yearLabel(f.yearMin, lang)
              : `${f.yearMin - 7}–${f.yearMax - 7} ${t("exams.ec")}`
            : null,
          f.withAnswers ? t("exams.statAnswers", { n: f.withAnswers }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {f.exams > 0 && (
          <p className="mb-3 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {landing.seo.description}
          </p>
        )}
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
            {landing.context.map((c) => (
              <li key={`${c.kind}-${c.slug}`} className="flex items-center gap-1.5">
                <span aria-hidden="true">›</span>
                {c.kind === "faculty" ? (
                  <span>{c.name}</span>
                ) : (
                  <AppLink
                    href={`/past-exams/${c.kind}/${c.slug}`}
                    className="hover:text-sky-700 hover:underline"
                  >
                    {c.name}
                  </AppLink>
                )}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true">›</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">{name}</span>
            </li>
          </ol>
        </nav>
      </BlogHero>

      <Container className="space-y-8 py-8 sm:py-10">
        {landing.children.length > 0 && (
          <section aria-labelledby="landing-children">
            <SectionHeading
              title={kind === "university" ? t("exams.departmentsHere") : t("exams.coursesHere")}
            />
            <h2 id="landing-children" className="sr-only">
              {kind === "university" ? t("exams.departmentsHere") : t("exams.coursesHere")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {landing.children.map((c) => (
                <li key={`${c.kind}-${c.slug}`}>
                  <AppLink
                    href={`/past-exams/${c.kind}/${c.slug}`}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:hover:text-sky-300"
                  >
                    <GraduationCap className="size-3.5 text-sky-600" />
                    {c.name}
                    {c.code ? <span className="text-xs text-slate-500">{c.code}</span> : null}
                    <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {c.count}
                    </span>
                  </AppLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label={title} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="landing-year">
              {t("exams.year")}
            </label>
            <select
              id="landing-year"
              className={sel}
              value={search.year ?? ""}
              onChange={(e) => go({ year: e.target.value ? Number(e.target.value) : undefined })}
            >
              <option value="">{t("exams.allYears")}</option>
              {facets.years.map((y) => (
                <option key={y.year} value={y.year}>
                  {y.year - 7} {t("exams.ec")} ({y.count})
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="landing-type">
              {t("exams.type")}
            </label>
            <select
              id="landing-type"
              className={sel}
              value={search.type ?? ""}
              onChange={(e) => go({ type: (e.target.value || undefined) as ExamSearch["type"] })}
            >
              <option value="">{t("exams.allTypes")}</option>
              {facets.types.map((x) => (
                <option key={x.type} value={x.type}>
                  {pickLabel(EXAM_TYPE_LABELS[x.type], lang)} ({x.count})
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="landing-sort">
              {t("exams.sortLabel")}
            </label>
            <select
              id="landing-sort"
              className={`${sel} ml-auto`}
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
          </div>

          {landing.exams.items.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {landing.exams.items.map((e) => (
                <ExamCard key={e.id} exam={e} />
              ))}
            </div>
          ) : search.year || search.type ? (
            <EmptyState
              icon={FileSearch}
              title={t("exams.empty")}
              body={t("exams.emptyHint")}
              action={
                <AppLink
                  href={base}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
                >
                  {t("common.clearFilters")}
                </AppLink>
              }
            />
          ) : (
            <EmptyState
              icon={FileSearch}
              title={t("exams.landingEmptyTitle")}
              body={t("exams.landingEmptyBody", { name })}
              action={
                <AppLink
                  href="/past-exams/submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                >
                  {t("exams.submit")}
                </AppLink>
              }
            />
          )}

          <Pager
            page={landing.exams.page}
            pageCount={landing.exams.pageCount}
            hrefFor={(p) => examHref(base, { ...search, page: p > 1 ? p : undefined })}
          />
        </section>

        <AppLink
          href={`/blog?tab=papers&${kind === "university" ? `university=${landing.slug}` : kind === "department" ? `department=${landing.slug}` : `course=${landing.slug}`}`}
          className="inline-block text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
        >
          {t("exams.openInFilters")}
        </AppLink>
      </Container>
    </PageShell>
  );
}

export function ExamLandingMissing() {
  const { t } = useLang();
  return (
    <PageShell>
      <Container narrow className="py-16">
        <EmptyState
          icon={FileSearch}
          title={t("exams.landingNotFoundTitle")}
          body={t("exams.landingNotFoundBody")}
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
