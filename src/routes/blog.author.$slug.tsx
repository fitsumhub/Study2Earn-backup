import { createFileRoute, notFound } from "@tanstack/react-router";
import { Globe, Send, Twitter, UserRound } from "lucide-react";

import { getAuthorFn, getBlogTaxonomyFn, listArticlesFn } from "@/lib/api/blog.functions";
import { unwrap } from "@/lib/api/client";
import { personSchema } from "@/lib/platform/seo";
import { buildSeoHead } from "@/lib/seo-metadata";
import { BlogListing, pageNumber } from "@/components/platform/blog-listing";
import { qs } from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";

export const Route = createFileRoute("/blog/author/$slug")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({ page: pageNumber(s.page) }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ params, deps }) => {
    const author = await unwrap(getAuthorFn({ data: { slug: params.slug } }));
    if (!author) throw notFound();
    const [list, taxonomy] = await Promise.all([
      unwrap(listArticlesFn({ data: { author: params.slug, page: deps.page, pageSize: 12 } })),
      unwrap(getBlogTaxonomyFn()),
    ]);
    return { author, list, taxonomy, page: deps.page ?? 1 };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Author not found — Study2Earn" }] };
    const { author, list, page } = loaderData;
    return buildSeoHead({
      title: `${author.name}${author.title ? `, ${author.title}` : ""} — Study2Earn Blog${page > 1 ? ` (page ${page})` : ""}`,
      description: author.bio ?? `Articles by ${author.name} on the Study2Earn Blog.`,
      path: `/blog/author/${author.slug}${page > 1 ? `?page=${page}` : ""}`,
      ogType: "profile",
      ogImage: author.avatarUrl ?? undefined,
      noindex: list.total === 0,
    });
  },
  component: AuthorPage,
});

function AuthorPage() {
  const { author, list, taxonomy } = Route.useLoaderData();
  const { text } = useLang();
  const name = text(author.name, author.nameAm);
  return (
    <BlogListing
      eyebrow={
        <>
          <UserRound className="size-3.5" /> Author
        </>
      }
      title={name}
      subtitle={
        [author.title, text(author.bio, author.bioAm)].filter(Boolean).join(" — ") || undefined
      }
      path={`/blog/author/${author.slug}`}
      crumbs={[{ name: author.name, path: `/blog/author/${author.slug}` }]}
      list={list}
      hrefFor={(p) => `/blog/author/${author.slug}${qs({ page: p > 1 ? p : null })}`}
      categories={taxonomy.categories}
      tags={taxonomy.tags}
      extraJsonLd={[personSchema(author)]}
      header={
        <div className="flex flex-wrap items-center gap-4">
          {author.avatarUrl ? (
            <img src={author.avatarUrl} alt="" className="size-16 rounded-full object-cover" />
          ) : null}
          <div className="flex flex-wrap gap-3 text-sm">
            {author.website && (
              <a
                href={author.website}
                rel="me noopener nofollow"
                target="_blank"
                className="inline-flex items-center gap-1 text-slate-600 hover:text-sky-700 dark:text-slate-300"
              >
                <Globe className="size-4" /> Website
              </a>
            )}
            {author.telegram && (
              <a
                href={`https://t.me/${author.telegram.replace(/^@/, "")}`}
                rel="me noopener nofollow"
                target="_blank"
                className="inline-flex items-center gap-1 text-slate-600 hover:text-sky-700 dark:text-slate-300"
              >
                <Send className="size-4" /> Telegram
              </a>
            )}
            {author.twitter && (
              <a
                href={`https://twitter.com/${author.twitter.replace(/^@/, "")}`}
                rel="me noopener nofollow"
                target="_blank"
                className="inline-flex items-center gap-1 text-slate-600 hover:text-sky-700 dark:text-slate-300"
              >
                <Twitter className="size-4" /> X
              </a>
            )}
            <span className="text-slate-500">
              {author.articleCount} {author.articleCount === 1 ? "article" : "articles"}
            </span>
          </div>
        </div>
      }
    />
  );
}
