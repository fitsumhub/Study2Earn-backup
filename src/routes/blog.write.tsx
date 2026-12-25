import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { ExternalLink, PenLine, Pencil, Plus } from "lucide-react";

import { requestAuth } from "@/components/platform/auth-dialog";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { ArticleEditorScreen } from "@/components/studio/article-editor";
import { Button } from "@/components/ui/button";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { unwrap, errorMessage } from "@/lib/api/client";
import { listAdminArticlesFn } from "@/lib/api/blog.functions";
import { canSubmitNowFn } from "@/lib/api/writing.functions";
import { ARTICLE_STATUS_LABELS, type ArticleStatus } from "@/lib/platform/constants";
import { buildSeoHead } from "@/lib/seo-metadata";

export const Route = createFileRoute("/blog/write")({
  validateSearch: (s: Record<string, unknown>): { item?: string } =>
    typeof s.item === "string" && s.item ? { item: s.item } : {},
  head: () =>
    buildSeoHead({
      title: "Write for Study2Earn — Share Your Study Tips",
      description: "Write your own article with pictures and send it to the Study2Earn blog.",
      path: "/blog/write",
      noindex: true,
    }),
  component: WritePage,
});

/** Admins write inside /admin; everyone else uses the same editor here and submits for review. */
function WritePage() {
  const { user, loading, can } = usePlatformSession();
  const { item } = Route.useSearch();
  const writer = !!user && (can("article.write") || can("article.submit"));
  const status = useQuery({
    queryKey: ["platform", "blog", "can-submit", user?.id],
    queryFn: async () => unwrap(canSubmitNowFn()),
    enabled: writer,
  });

  if (user?.role === "admin" || user?.role === "superadmin")
    return (
      <Navigate to="/admin" search={{ section: "blog", item: item ?? "new" } as never} replace />
    );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10">
        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        ) : !writer ? (
          <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <h1 className="font-serif text-2xl font-bold sm:text-3xl">Write for Study2Earn</h1>
            <p className="mt-2 text-slate-600 dark:text-slate-300">
              Sign in to write an article with pictures. An editor checks it before it goes live.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={() => void requestAuth("Sign in to write for the blog.")}>
                Sign in
              </Button>
              <Button variant="outline" asChild>
                <Link to="/blog">Back to the blog</Link>
              </Button>
            </div>
          </div>
        ) : status.data?.open === false ? (
          <p
            role="status"
            className="mx-auto max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            Article submissions are closed for your account right now. Please contact the team if
            you think this is a mistake.
          </p>
        ) : item ? (
          <ArticleEditorScreen
            key={item === "new" ? "new" : "open"}
            id={item}
            backHref="/blog/write"
          />
        ) : (
          <MyArticles />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function MyArticles() {
  const list = useQuery({
    queryKey: ["platform", "blog", "my-articles"],
    queryFn: async () => unwrap(listAdminArticlesFn({ data: { mine: true, pageSize: 50 } })),
    refetchOnMount: "always",
  });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold sm:text-3xl">My articles</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            Add a cover and pictures, then submit. An editor checks every article before it goes
            live.
          </p>
        </div>
        <Button asChild className="gap-2">
          <Link to="/blog/write" search={{ item: "new" }}>
            <Plus className="size-4" /> New article
          </Link>
        </Button>
      </div>

      {list.isError ? (
        <p role="alert" className="mt-6 text-sm text-red-600">
          {errorMessage(list.error)}
        </p>
      ) : !list.data ? (
        <div className="mt-6 h-32 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      ) : !list.data.items.length ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <PenLine className="mx-auto size-7 text-slate-400" />
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            You haven't written anything yet.
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-2">
          {list.data.items.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{a.title}</p>
                {a.status === "rejected" && a.rejectReason && (
                  <p className="mt-0.5 text-xs text-red-700 dark:text-red-300">{a.rejectReason}</p>
                )}
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold dark:bg-slate-800">
                {ARTICLE_STATUS_LABELS[a.status as ArticleStatus].en}
              </span>
              {a.editStatus && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                  {a.editStatus === "pending" ? "Changes waiting" : "Changes rejected"}
                </span>
              )}
              {a.status === "published" && (
                <Button asChild size="sm" variant="outline" className="gap-1.5">
                  <a href={`/blog/${a.slug}`}>
                    <ExternalLink className="size-3.5" /> Open
                  </a>
                </Button>
              )}
              {a.status !== "scheduled" && a.status !== "archived" && (
                <Button asChild size="sm" variant="outline" className="gap-1.5">
                  <Link to="/blog/write" search={{ item: a.id }}>
                    <Pencil className="size-3.5" /> Edit
                  </Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
