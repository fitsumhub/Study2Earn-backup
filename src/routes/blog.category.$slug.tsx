import { createFileRoute, notFound } from "@tanstack/react-router";
import { FolderOpen } from "lucide-react";

import { getBlogTaxonomyFn, getCategoryFn, listArticlesFn } from "@/lib/api/blog.functions";
import { unwrap } from "@/lib/api/client";
import { buildSeoHead } from "@/lib/seo-metadata";
import { BlogListing, pageNumber } from "@/components/platform/blog-listing";
import { qs } from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";

export const Route = createFileRoute("/blog/category/$slug")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({ page: pageNumber(s.page) }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ params, deps }) => {
    const category = await unwrap(getCategoryFn({ data: { slug: params.slug } }));
    if (!category) throw notFound();
    const [list, taxonomy] = await Promise.all([
      unwrap(listArticlesFn({ data: { category: params.slug, page: deps.page, pageSize: 12 } })),
      unwrap(getBlogTaxonomyFn()),
    ]);
    return { category, list, taxonomy, page: deps.page ?? 1 };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Topic not found — Study2Earn" }] };
    const { category, list, page } = loaderData;
    return buildSeoHead({
      title: `${category.name} — Study2Earn Blog${page > 1 ? ` (page ${page})` : ""}`,
      description:
        category.description ??
        `Articles about ${category.name.toLowerCase()} for Ethiopian university students.`,
      path: `/blog/category/${category.slug}${page > 1 ? `?page=${page}` : ""}`,
      noindex: list.total === 0,
    });
  },
  component: CategoryPage,
});

function CategoryPage() {
  const { category, list, taxonomy } = Route.useLoaderData();
  const { text } = useLang();
  const name = text(category.name, category.nameAm);
  return (
    <BlogListing
      eyebrow={
        <>
          <FolderOpen className="size-3.5" /> Topic
        </>
      }
      title={name}
      subtitle={text(category.description, category.descriptionAm) || undefined}
      path={`/blog/category/${category.slug}`}
      crumbs={[{ name: category.name, path: `/blog/category/${category.slug}` }]}
      list={list}
      hrefFor={(p) => `/blog/category/${category.slug}${qs({ page: p > 1 ? p : null })}`}
      categories={taxonomy.categories}
      activeCategory={category.slug}
      tags={taxonomy.tags}
    />
  );
}
