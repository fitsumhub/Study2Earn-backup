import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bell,
  BookmarkCheck,
  Clock,
  Download,
  LayoutDashboard,
  LogIn,
  PenLine,
  UserRound,
} from "lucide-react";

import { getUnreadCountFn } from "@/lib/api/hub.functions";
import { unwrap } from "@/lib/api/client";
import { ROLE_LABELS, pick as pickLabel } from "@/lib/platform/constants";
import { buildSeoHead } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  ContributionsPanel,
  DownloadsPanel,
  HistoryPanel,
  NotificationsPanel,
  OverviewPanel,
  ProfilePanel,
  SavedPanel,
} from "@/components/platform/account-panels";
import { requestAuth } from "@/components/platform/auth-dialog";
import { AppLink, Container, EmptyState, PageShell, Skeleton } from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";

const TABS = [
  "overview",
  "saved",
  "history",
  "downloads",
  "contributions",
  "notifications",
  "profile",
] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/account")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => {
    const tab = typeof s.tab === "string" ? s.tab : undefined;
    return {
      tab:
        tab && tab !== "overview" && (TABS as readonly string[]).includes(tab)
          ? (tab as Tab)
          : undefined,
    };
  },
  head: () => {
    const seo = buildSeoHead({
      title: "My Study Space | Study2Earn",
      description:
        "Your saved articles, bookmarked past exams, downloads, notifications and profile.",
      path: "/account",
      noindex: true,
    });
    return { meta: seo.meta, links: seo.links };
  },
  component: AccountPage,
});

function AccountPage() {
  const { tab = "overview" } = Route.useSearch();
  const { t, lang } = useLang();
  const { user, loading, can, isStaff } = usePlatformSession();
  const unread = useQuery({
    queryKey: ["platform", "unread", user?.id ?? "anon"],
    queryFn: async () => (await unwrap(getUnreadCountFn())).unread,
    enabled: !!user,
    staleTime: 30_000,
  });

  const tabs: Array<{ key: Tab; label: string; icon: typeof Bell; badge?: number }> = [
    { key: "overview", label: t("account.overview"), icon: LayoutDashboard },
    { key: "saved", label: t("account.saved"), icon: BookmarkCheck },
    { key: "history", label: t("account.history"), icon: Clock },
    { key: "downloads", label: t("account.downloads"), icon: Download },
    { key: "contributions", label: t("account.contributions"), icon: PenLine },
    { key: "notifications", label: t("account.notifications"), icon: Bell, badge: unread.data },
    { key: "profile", label: t("account.profile"), icon: UserRound },
  ];

  if (loading) {
    return (
      <PageShell>
        <Container className="space-y-4 py-10">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </Container>
      </PageShell>
    );
  }

  if (!user) {
    return (
      <PageShell>
        <Container narrow className="py-16">
          <EmptyState
            icon={LogIn}
            title={t("account.signInTitle")}
            body={t("account.signInBody")}
            action={
              <Button onClick={() => void requestAuth(t("account.signInBody"))}>
                {t("common.signIn")}
              </Button>
            }
          />
        </Container>
      </PageShell>
    );
  }

  const canWrite = can("article.write") || can("article.submit");
  return (
    <PageShell>
      <section className="border-b border-sky-200/80 bg-gradient-to-br from-white via-sky-50/95 to-blue-100/80 py-8 dark:border-slate-800 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] sm:py-10">
        <Container>
          <div className="flex flex-wrap items-center gap-4">
            <Avatar user={user} size={64} />
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                {t("account.title")}
              </p>
              <h1 className="truncate font-serif text-2xl font-bold sm:text-3xl">
                {t("account.hello", { name: user.name.split(/\s+/)[0] ?? user.name })}
              </h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-slate-600 dark:text-slate-400">
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                  {pickLabel(ROLE_LABELS[user.role], lang)}
                </span>
                {user.university && <span>{user.university}</span>}
                <span className="truncate">{user.email}</span>
              </p>
            </div>
          </div>
        </Container>
      </section>

      <Container className="py-6 sm:py-8">
        <nav
          aria-label={t("account.title")}
          className="-mx-4 mb-6 overflow-x-auto overflow-y-hidden px-4 sm:mx-0 sm:px-0"
        >
          <ul className="flex min-w-max gap-1 border-b border-slate-200 dark:border-slate-800">
            {tabs.map((x) => {
              const active = tab === x.key;
              return (
                <li key={x.key}>
                  <AppLink
                    href={x.key === "overview" ? "/account" : `/account?tab=${x.key}`}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "-mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-3 text-sm font-semibold transition",
                      active
                        ? "border-sky-600 text-sky-700 dark:text-sky-300"
                        : "border-transparent text-slate-600 hover:text-sky-700 dark:text-slate-400",
                    )}
                  >
                    <x.icon className="size-4" aria-hidden="true" />
                    {x.label}
                    {!!x.badge && (
                      <span className="rounded-full bg-sky-600 px-1.5 text-xs font-bold text-white">
                        {x.badge}
                      </span>
                    )}
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </nav>

        {tab === "overview" && <OverviewPanel user={user} canWrite={canWrite} isStaff={isStaff} />}
        {tab === "saved" && <SavedPanel user={user} />}
        {tab === "history" && <HistoryPanel user={user} />}
        {tab === "downloads" && <DownloadsPanel user={user} />}
        {tab === "contributions" && <ContributionsPanel user={user} />}
        {tab === "notifications" && <NotificationsPanel user={user} />}
        {tab === "profile" && <ProfilePanel user={user} />}
      </Container>
    </PageShell>
  );
}
