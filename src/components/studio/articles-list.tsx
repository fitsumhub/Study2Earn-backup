import { studioHref, useStudioGo, useStudioSearch } from "@/components/studio/studio-nav";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpenCheck,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  MessageSquare,
  PencilLine,
  Plus,
  RotateCcw,
  Star,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  getBlogTaxonomyFn,
  listAdminArticlesFn,
  restoreArticleFn,
  setFeaturedFn,
} from "@/lib/api/blog.functions";
import { ArticleQuickReview } from "@/components/studio/article-quick-review";
import { SubmissionControls } from "@/components/studio/writer-controls";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  ARTICLE_KINDS,
  ARTICLE_KIND_LABELS,
  ARTICLE_STATUS_LABELS,
  roleCan,
  type ArticleKind,
  type ArticleStatus,
} from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import {
  EmptyRow,
  MiniPager,
  NativeSelect,
  Pill,
  STATUS_TONE,
  SearchField,
  TabBar,
  fmtDateTime,
  useDebounced,
} from "@/components/cms/cms-ui";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Tab = ArticleStatus | "all" | "trash";
const TABS: Tab[] = [
  "all",
  "pending",
  "draft",
  "scheduled",
  "published",
  "rejected",
  "archived",
  "trash",
];
type Search = {
  status?: Tab;
  q?: string;
  page?: number;
  kind?: ArticleKind;
  category?: string;
  mine?: boolean;
};

const parseSearch = (s: Record<string, unknown>): Search => ({
  status: TABS.includes(s.status as Tab) && s.status !== "all" ? (s.status as Tab) : undefined,
  q: typeof s.q === "string" && s.q.trim() ? s.q.slice(0, 120) : undefined,
  page: Number(s.page) > 1 ? Math.floor(Number(s.page)) : undefined,
  kind: (ARTICLE_KINDS as readonly string[]).includes(String(s.kind))
    ? (s.kind as ArticleKind)
    : undefined,
  category:
    typeof s.category === "string" && /^[0-9a-f-]{36}$/i.test(s.category) ? s.category : undefined,
  mine: s.mine === true || s.mine === 1 || s.mine === "1" || s.mine === "true" ? true : undefined,
});

const waitingDays = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d < 1 ? "Sent today" : `Waiting ${d} day${d === 1 ? "" : "s"}`;
};

const TAB_LABEL: Record<Tab, string> = {
  all: "All",
  pending: "In review",
  draft: "Drafts",
  scheduled: "Scheduled",
  published: "Published",
  rejected: "Sent back",
  archived: "Archived",
  trash: "Trash",
};

export function ArticlesScreen() {
  const search = parseSearch(useStudioSearch());
  const go = useStudioGo("blog");
  const qc = useQueryClient();
  const { user } = usePlatformSession();
  const [text, setText] = useState(search.q ?? "");
  const q = useDebounced(text, 350);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const tab: Tab = search.status ?? "all";
  const set = (patch: Partial<Search>) => void go({ ...search, page: undefined, ...patch }, true);
  useEffect(() => {
    if ((q || undefined) !== search.q) set({ q: q || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const allowed =
    !!user &&
    (roleCan(user.role, "article.manage") ||
      roleCan(user.role, "article.write") ||
      roleCan(user.role, "article.submit"));
  const manager = !!user && roleCan(user.role, "article.manage");
  const list = useQuery({
    queryKey: [
      "platform",
      "cms",
      "articles",
      tab,
      search.q ?? "",
      search.page ?? 1,
      search.kind ?? "",
      search.category ?? "",
      !!search.mine,
    ],
    queryFn: async () =>
      unwrap(
        listAdminArticlesFn({
          data: {
            status: tab === "all" || tab === "trash" ? undefined : tab,
            trash: tab === "trash" || undefined,
            q: search.q,
            kind: search.kind,
            categoryId: search.category,
            mine: search.mine,
            page: search.page ?? 1,
            pageSize: 20,
          },
        }),
      ),
    enabled: allowed,
    placeholderData: (p) => p,
  });
  const tax = useQuery({
    queryKey: ["platform", "blog-taxonomy"],
    queryFn: async () => unwrap(getBlogTaxonomyFn()),
    enabled: allowed,
    staleTime: 300_000,
  });

  if (!user) return null;
  if (!allowed) return <NoAccess what="articles" />;
  const data = list.data;
  const counts = data?.counts;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      await qc.invalidateQueries({ queryKey: ["platform", "cms"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div>
      <CmsPageHeader
        title="Articles"
        description={
          manager
            ? "Every article on the blog: review submissions, schedule, feature and fix."
            : "Your drafts and published articles. Submit a draft when it's ready for an editor."
        }
        actions={
          <Button asChild>
            <AppLink href={studioHref("blog", "new")}>
              <Plus className="size-4" /> New article
            </AppLink>
          </Button>
        }
      />

      {roleCan(user?.role, "academics.manage") && <SubmissionControls />}

      {manager && !!counts?.pending && tab !== "pending" && (
        <button
          type="button"
          onClick={() => set({ status: "pending" })}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm font-semibold text-amber-900 hover:border-amber-400 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <Clock className="size-4 shrink-0" />
          {counts.pending === 1
            ? "1 article is waiting for your review"
            : `${counts.pending} articles are waiting for your review`}
          <span className="ml-auto underline">Show</span>
        </button>
      )}

      <TabBar
        value={tab}
        onChange={(k) => set({ status: k === "all" ? undefined : k })}
        tabs={TABS.filter((k) => manager || k !== "archived").map((k) => ({
          key: k,
          label: TAB_LABEL[k],
          count: counts
            ? k === "all"
              ? counts.draft +
                counts.pending +
                counts.scheduled +
                counts.published +
                counts.rejected +
                counts.archived
              : counts[k]
            : undefined,
        }))}
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
        <SearchField value={text} onChange={setText} placeholder="Search titles…" />
        <NativeSelect
          aria-label="Category"
          value={search.category ?? ""}
          onChange={(e) => set({ category: e.target.value || undefined })}
          className="lg:w-48"
        >
          <option value="">All categories</option>
          {tax.data?.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Kind"
          value={search.kind ?? ""}
          onChange={(e) => set({ kind: (e.target.value || undefined) as ArticleKind | undefined })}
          className="lg:w-40"
        >
          <option value="">All kinds</option>
          {ARTICLE_KINDS.map((k) => (
            <option key={k} value={k}>
              {ARTICLE_KIND_LABELS[k].en}
            </option>
          ))}
        </NativeSelect>
        {manager && (
          <label className="flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm">
            <input
              type="checkbox"
              checked={!!search.mine}
              onChange={(e) => set({ mine: e.target.checked || undefined })}
              className="size-4 accent-sky-600"
            />
            Only mine
          </label>
        )}
      </div>

      {list.isError && (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      )}
      {list.isPending && <Skeleton className="h-96 rounded-2xl" />}
      {data && (
        <Panel
          bodyClassName="p-0"
          className={cn(list.isFetching && list.isPlaceholderData && "opacity-60")}
        >
          {data.items.length === 0 ? (
            <div className="p-4">
              <EmptyRow>
                {tab === "pending"
                  ? "No articles are waiting for review."
                  : tab === "trash"
                    ? "The trash is empty."
                    : search.q
                      ? "No articles match."
                      : "No articles here yet."}
              </EmptyRow>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4 dark:hover:bg-slate-800/40"
                >
                  <span className="hidden h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-400 sm:grid dark:bg-slate-800">
                    {a.coverUrl ? (
                      <img
                        src={a.coverUrl}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <FileText className="size-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={STATUS_TONE[tab === "trash" ? "trashed" : a.status]}>
                        {tab === "trash" ? "In trash" : ARTICLE_STATUS_LABELS[a.status].en}
                      </Pill>
                      {a.kind !== "article" && (
                        <Pill tone="sky">{ARTICLE_KIND_LABELS[a.kind].en}</Pill>
                      )}
                      {a.featured && <Pill tone="amber">Featured</Pill>}
                      {a.editStatus === "pending" && <Pill tone="amber">Changes waiting</Pill>}
                      {(a.status === "pending" || a.editStatus === "pending") && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="size-3" aria-hidden="true" /> {waitingDays(a.updatedAt)}
                        </span>
                      )}
                      {a.status === "scheduled" && a.publishAt && (
                        <span className="text-xs text-violet-700 dark:text-violet-300">
                          goes live {fmtDateTime(a.publishAt)}
                        </span>
                      )}
                    </div>
                    {tab === "trash" ? (
                      <p className="mt-1 truncate font-semibold">{a.title}</p>
                    ) : (
                      <AppLink
                        href={studioHref("blog", a.id)}
                        className="mt-1 block truncate font-semibold hover:text-sky-700 hover:underline dark:hover:text-sky-300"
                      >
                        {a.title}
                      </AppLink>
                    )}
                    <p className="truncate text-xs text-slate-500">
                      {[
                        a.category,
                        a.author ? `by ${a.author}` : null,
                        manager && a.createdByName && a.createdByName !== a.author
                          ? `submitted by ${a.createdByName}`
                          : null,
                        `updated ${fmtDateTime(a.updatedAt)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {a.status === "rejected" && a.rejectReason && (
                      <p className="mt-1 line-clamp-2 text-xs text-rose-700 dark:text-rose-300">
                        Editor's note: {a.rejectReason}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs text-slate-500">
                    {a.status === "published" && (
                      <>
                        <span className="inline-flex items-center gap-1" title="Views">
                          <Eye className="size-3.5" aria-hidden="true" /> {a.viewCount}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Comments">
                          <MessageSquare className="size-3.5" aria-hidden="true" /> {a.commentCount}
                        </span>
                      </>
                    )}
                    {manager && tab !== "trash" && (
                      <button
                        type="button"
                        onClick={() =>
                          void act(
                            () =>
                              unwrap(setFeaturedFn({ data: { id: a.id, featured: !a.featured } })),
                            a.featured ? "No longer featured." : "Featured on the blog home.",
                          )
                        }
                        className={cn(
                          "grid size-8 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800",
                          a.featured ? "text-amber-500" : "text-slate-400",
                        )}
                        aria-pressed={a.featured}
                        aria-label={a.featured ? `Unfeature “${a.title}”` : `Feature “${a.title}”`}
                        title={
                          a.featured ? "Featured — click to unfeature" : "Feature on the blog home"
                        }
                      >
                        <Star className={cn("size-4", a.featured && "fill-current")} />
                      </button>
                    )}
                    {a.status === "published" && tab !== "trash" && (
                      <AppLink
                        href={`/blog/${a.slug}`}
                        target="_blank"
                        rel="noopener"
                        className="grid size-8 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label={`Open “${a.title}” on the site`}
                        title="Open on the site"
                      >
                        <ExternalLink className="size-4" />
                      </AppLink>
                    )}
                    {tab !== "trash" &&
                      (manager && (a.status === "pending" || a.editStatus === "pending") ? (
                        <Button size="sm" className="gap-1.5" onClick={() => setReviewing(a.id)}>
                          <BookOpenCheck className="size-4" /> Review
                        </Button>
                      ) : (
                        <Button asChild size="sm" variant="outline" className="gap-1.5">
                          <AppLink href={studioHref("blog", a.id)}>
                            <PencilLine className="size-4" /> Edit
                          </AppLink>
                        </Button>
                      ))}
                    {tab === "trash" && manager && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void act(
                            () => unwrap(restoreArticleFn({ data: { id: a.id } })),
                            "Restored as a draft.",
                          )
                        }
                      >
                        <RotateCcw className="size-4" /> Restore
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="px-4 pb-4">
            <MiniPager
              page={data.page}
              pageCount={data.pageCount}
              total={data.total}
              label="articles"
              onPage={(p) => void go({ ...search, page: p > 1 ? p : undefined })}
            />
          </div>
        </Panel>
      )}

      {reviewing && (
        <ArticleQuickReview
          key={reviewing}
          id={reviewing}
          categories={tax.data?.categories ?? []}
          onClose={() => setReviewing(null)}
        />
      )}
    </div>
  );
}
