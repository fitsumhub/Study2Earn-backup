import type { ReactNode } from "react";

import type { ArticleCardDto, CategoryDto, Paged, TagDto } from "@/lib/platform/types";
import { articleItems, collectionSchema } from "@/lib/platform/seo";
import { buildBreadcrumbSchema, JsonLd } from "@/lib/seo-metadata";
import { useLang } from "@/hooks/use-lang";
import {
  ArticleGrid,
  BlogHero,
  CategoryBar,
  ContributorCta,
  PastExamsCta,
  TagCloud,
} from "./blog-parts";
import { Container, PageShell, Pager, SectionHeading } from "./ui";

/** Shared layout for the category, tag and author pages. */
export function BlogListing({
  eyebrow,
  title,
  subtitle,
  path,
  crumbs,
  list,
  hrefFor,
  categories,
  activeCategory,
  tags,
  extraJsonLd,
  aside,
  header,
}: {
  eyebrow?: ReactNode;
  title: string;
  subtitle?: string;
  path: string;
  crumbs: Array<{ name: string; path: string }>;
  list: Paged<ArticleCardDto>;
  hrefFor: (page: number) => string;
  categories: CategoryDto[];
  activeCategory?: string | null;
  tags?: TagDto[];
  extraJsonLd?: Record<string, unknown>[];
  aside?: ReactNode;
  header?: ReactNode;
}) {
  const { t } = useLang();
  return (
    <PageShell>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Blog", path: "/blog" },
            ...crumbs,
          ]),
          collectionSchema({
            name: title,
            description: subtitle ?? title,
            path,
            items: articleItems(list.items),
          }),
          ...(extraJsonLd ?? []),
        ]}
      />
      <BlogHero eyebrow={eyebrow} title={title} subtitle={subtitle}>
        {header}
      </BlogHero>
      <Container className="space-y-8 py-8 sm:py-10">
        <CategoryBar categories={categories} active={activeCategory} />
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-label={title}>
            <ArticleGrid items={list.items} columns={2} priorityFirst />
            <Pager className="mt-8" page={list.page} pageCount={list.pageCount} hrefFor={hrefFor} />
          </section>
          <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
            {aside}
            <PastExamsCta />
            <ContributorCta />
            {tags && tags.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <SectionHeading title={t("blog.popularTags")} />
                <TagCloud tags={tags} />
              </section>
            )}
          </aside>
        </div>
      </Container>
    </PageShell>
  );
}

export function pageNumber(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isInteger(n) && n > 1 && n < 10_000 ? n : undefined;
}
