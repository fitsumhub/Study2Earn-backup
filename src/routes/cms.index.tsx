import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Clock, FileText, Flag, MessageSquare, PenLine, Plus, SearchX, ShieldCheck } from "lucide-react";

import { getDashboardFn } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { roleCan } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CmsPageHeader, Panel } from "@/components/cms/cms-shell";
import { RankedBars, SplitBar, StatTile, TrendChart, fmtNum } from "@/components/cms/charts";
import { fmtDateTime } from "@/components/cms/cms-ui";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

const RANGES = [7, 30, 90] as const;

export const Route = createFileRoute("/cms/")({
  validateSearch: (s: Record<string, unknown>): { days?: 7 | 90 } => {
    const d = Number(s.days);
    return d === 7 || d === 90 ? { days: d } : {};
  },
  component: Dashboard,
});

const DEVICE_LABELS: Record<string, string> = { mobile: "Phone", desktop: "Computer", tablet: "Tablet", unknown: "Unknown" };
const LANG_LABELS: Record<string, string> = { en: "English", am: "Amharic (አማርኛ)" };

function Dashboard() {
  const { days = 30 } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = usePlatformSession();
  const dash = useQuery({
    queryKey: ["platform", "cms", "dashboard", days],
    queryFn: async () => unwrap(getDashboardFn({ data: { days } })),
    placeholderData: (prev) => prev,
  });
  if (!user) return null;
  const d = dash.data;
  const can = (p: Parameters<typeof roleCan>[1]) => roleCan(user.role, p);
  const firstName = user.name.split(/\s+/)[0] ?? user.name;

  const queues = d
    ? [
        can("exam.manage") || can("submissions.review") ? { label: "Past exams to review", value: d.badges.pendingExams, href: "/cms/exams", icon: ShieldCheck } : null,
        can("article.manage") ? { label: "Articles to review", value: d.badges.pendingArticles, href: "/cms/articles?status=pending", icon: FileText } : null,
        can("article.manage") ? { label: "Scheduled articles", value: d.badges.scheduledArticles, href: "/cms/articles?status=scheduled", icon: Clock, neutral: true } : null,
        can("comment.moderate") ? { label: "Comments held", value: d.badges.pendingComments, href: "/cms/moderation", icon: MessageSquare } : null,
        can("report.manage") ? { label: "Open reports", value: d.badges.openReports, href: "/cms/moderation?tab=reports", icon: Flag } : null,
      ].filter((x): x is NonNullable<typeof x> => !!x)
    : [];

  return (
    <div>
      <CmsPageHeader
        title={`Welcome back, ${firstName}`}
        description="What needs attention, and how the blog and the past-exam archive are doing."
        actions={
          (can("article.write") || can("article.submit")) && (
            <Button asChild>
              <AppLink href="/cms/articles/new">
                <Plus className="size-4" /> New article
              </AppLink>
            </Button>
          )
        }
      />

      {dash.isError && <ErrorState message={errorMessage(dash.error)} onRetry={() => void dash.refetch()} />}
      {dash.isPending && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      )}

      {d && (
        <div className={cn("space-y-6 transition-opacity", dash.isFetching && dash.isPlaceholderData && "opacity-60")}>
          {queues.length > 0 && (
            <section aria-label="Work queues" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {queues.map((qq) => (
                <AppLink
                  key={qq.label}
                  href={qq.href}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border p-4 shadow-sm transition hover:-translate-y-0.5",
                    qq.value > 0 && !qq.neutral
                      ? "border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30"
                      : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60",
                  )}
                >
                  <qq.icon className={cn("size-5 shrink-0", qq.value > 0 && !qq.neutral ? "text-amber-700 dark:text-amber-300" : "text-slate-400")} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-2xl font-semibold leading-none">{qq.value}</p>
                    <p className="mt-1 truncate text-xs font-medium text-slate-600 dark:text-slate-400">{qq.label}</p>
                  </div>
                  {qq.value === 0 && !qq.neutral && <CheckCircle2 className="ml-auto size-4 text-emerald-600" aria-label="All clear" />}
                </AppLink>
              ))}
            </section>
          )}

          {d.mine && (
            <Panel
              title="Your writing"
              actions={
                <AppLink href="/cms/articles?mine=1" className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300">
                  All my articles →
                </AppLink>
              }
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {(
                  [
                    ["draft", "Drafts"],
                    ["pending", "In review"],
                    ["scheduled", "Scheduled"],
                    ["published", "Published"],
                    ["rejected", "Sent back"],
                  ] as const
                ).map(([k, label]) => (
                  <AppLink key={k} href={`/cms/articles?mine=1&status=${k}`} className="rounded-xl bg-slate-50 px-3 py-2.5 hover:bg-sky-50 dark:bg-slate-800/60 dark:hover:bg-slate-800">
                    <p className="text-xl font-semibold">{d.mine![k]}</p>
                    <p className="text-xs text-slate-500">{label}</p>
                  </AppLink>
                ))}
              </div>
              {d.mine.rejected > 0 && (
                <p className="mt-3 flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
                  <PenLine className="size-4" aria-hidden="true" /> {d.mine.rejected} article{d.mine.rejected === 1 ? " was" : "s were"} sent back with notes from an editor.
                </p>
              )}
            </Panel>
          )}

          {d.traffic && d.totals && (
            <>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date range">
                <span className="mr-1 text-sm font-semibold text-slate-600 dark:text-slate-400">Range</span>
                {RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={days === r}
                    onClick={() => void navigate({ to: "/cms", search: r === 30 ? {} : { days: r as 7 | 90 } })}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-sm font-semibold transition",
                      days === r ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700",
                    )}
                  >
                    Last {r} days
                  </button>
                ))}
              </div>

              <section aria-label="Key numbers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile label="Content views" value={d.traffic.views} prev={d.traffic.prevViews} periodLabel={`previous ${days} days`} />
                <StatTile label="Readers" value={d.traffic.visitors} prev={d.traffic.prevVisitors} periodLabel={`previous ${days} days`} />
                <StatTile label="Published articles" value={d.totals.articles} href="/cms/articles?status=published" />
                <StatTile label="Verified past exams" value={d.totals.exams} href={can("exam.manage") ? "/cms/exams?status=verified" : undefined} />
              </section>

              <Panel title={`Views of articles and past exams · last ${days} days`}>
                {d.traffic.views === 0 && d.traffic.prevViews === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">No article or past-exam page views were recorded in this period yet.</p>
                ) : (
                  <TrendChart
                    ariaLabel={`Daily views and readers over the last ${days} days`}
                    days={d.traffic.series.map((p) => p.day)}
                    series={[
                      { key: "views", label: "Views", values: d.traffic.series.map((p) => p.views) },
                      { key: "visitors", label: "Readers", values: d.traffic.series.map((p) => p.visitors) },
                    ]}
                  />
                )}
                <p className="mt-3 text-xs text-slate-500">
                  Counted on this site for article and past-exam pages (one view per reader per 30 minutes, bots excluded). Whole-site traffic is in Google Analytics once it is connected under SEO &amp; analytics.
                </p>
              </Panel>

              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Most-read articles">
                  <RankedBars
                    empty="No article views in this period."
                    items={(d.topArticles ?? []).map((a) => ({ key: a.id, label: a.title, value: a.views, href: `/blog/${a.slug}` }))}
                  />
                </Panel>
                <Panel title="Most-used past exams">
                  <RankedBars
                    empty="No past-exam views or downloads in this period."
                    items={(d.topExams ?? []).map((e) => ({ key: e.id, label: e.title, value: e.downloads, note: `downloads · ${fmtNum(e.views)} views`, href: `/past-exams/${e.slug}` }))}
                  />
                </Panel>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <Panel title="Where readers come from">
                  <RankedBars empty="No visits in this period." items={(d.sources ?? []).map((s) => ({ key: s.host, label: s.host === "(direct)" ? "Direct / apps" : s.host, value: s.views }))} />
                </Panel>
                <Panel title="Devices">
                  <SplitBar empty="No visits in this period." parts={(d.devices ?? []).map((x) => ({ key: x.device, label: DEVICE_LABELS[x.device] ?? x.device, value: x.views }))} />
                </Panel>
                <Panel title="Reading language">
                  <SplitBar empty="No visits in this period." parts={(d.languages ?? []).map((x) => ({ key: x.lang, label: LANG_LABELS[x.lang] ?? x.lang, value: x.views }))} />
                </Panel>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="What people search for">
                  {d.searches?.top.length ? (
                    <ol className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                      {d.searches.top.map((s) => (
                        <li key={s.query} className="flex items-center justify-between gap-3 py-2">
                          <AppLink href={`/search?q=${encodeURIComponent(s.query)}`} className="truncate hover:underline">
                            {s.query}
                          </AppLink>
                          <span className="shrink-0 tabular-nums text-slate-500">{s.searches}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="py-6 text-center text-sm text-slate-500">No searches in this period.</p>
                  )}
                </Panel>
                <Panel title="Searches with no results">
                  {d.searches?.zero.length ? (
                    <>
                      <p className="mb-2 flex items-center gap-2 text-xs text-slate-500">
                        <SearchX className="size-3.5" aria-hidden="true" /> Content people wanted and couldn't find — good ideas for the next article or paper request.
                      </p>
                      <ol className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                        {d.searches.zero.map((s) => (
                          <li key={s.query} className="flex items-center justify-between gap-3 py-2">
                            <span className="truncate">{s.query}</span>
                            <span className="shrink-0 tabular-nums text-slate-500">{s.searches}×</span>
                          </li>
                        ))}
                      </ol>
                    </>
                  ) : (
                    <p className="py-6 text-center text-sm text-slate-500">Every search found something. 🎉</p>
                  )}
                </Panel>
              </div>
            </>
          )}

          {d.recent && (
            <Panel
              title="Recent activity"
              actions={
                <AppLink href="/cms/audit" className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300">
                  Full audit log →
                </AppLink>
              }
            >
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {d.recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
                    <span className="min-w-0">
                      <span className="font-mono text-xs text-sky-700 dark:text-sky-300">{r.action}</span> <span className="text-slate-700 dark:text-slate-300">{r.summary}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {(r.actor ?? "system").replace(/\s*<.*>$/, "")} · {fmtDateTime(r.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
