import { createFileRoute, notFound } from "@tanstack/react-router";
import { Tag } from "lucide-react";

import { getBlogTaxonomyFn, getTagFn, listArticlesFn } from "@/lib/api/blog.functions";
import { unwrap } from "@/lib/api/client";
import { buildSeoHead } from "@/lib/seo-metadata";
import { BlogListing, pageNumber } from "@/components/platform/blog-listing";
import { qs } from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";

export const Route = createFileRoute("/blog/tag/$slug")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({ page: pageNumber(s.page) }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ params, deps }) => {
    const tag = await unwrap(getTagFn({ data: { slug: params.slug } }));
    if (!tag) throw notFound();
    const [list, taxonomy] = await Promise.all([
      unwrap(listArticlesFn({ data: { tag: params.slug, page: deps.page, pageSize: 12 } })),
      unwrap(getBlogTaxonomyFn()),
    ]);
    return { tag, list, taxonomy, page: deps.page ?? 1 };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Tag not found — Study2Earn" }] };
    const { tag, list, page } = loaderData;
    return buildSeoHead({
      title: `${tag.name} — articles tagged on the Study2Earn Blog${page > 1 ? ` (page ${page})` : ""}`,
      description: `Study2Earn articles about ${tag.name}.`,
      path: `/blog/tag/${tag.slug}${page > 1 ? `?page=${page}` : ""}`,
      // Thin tag pages hurt more than they help in search: keep them out until there's something here.
      noindex: list.total < 2,
    });
  },
  component: TagPage,
});

function TagPage() {
  const { tag, list, taxonomy } = Route.useLoaderData();
  const { text } = useLang();
  const name = text(tag.name, tag.nameAm);
  return (
    <BlogListing
      eyebrow={
        <>
          <Tag className="size-3.5" /> Tag
        </>
      }
      title={`#${name}`}
      subtitle={`${list.total} ${list.total === 1 ? "article" : "articles"} tagged “${name}”.`}
      path={`/blog/tag/${tag.slug}`}
      crumbs={[{ name: `#${tag.name}`, path: `/blog/tag/${tag.slug}` }]}
      list={list}
      hrefFor={(p) => `/blog/tag/${tag.slug}${qs({ page: p > 1 ? p : null })}`}
      categories={taxonomy.categories}
      tags={taxonomy.tags}
    />
  );
}
