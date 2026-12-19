/**
 * The studio's frame: a permission-filtered sidebar with live queue counts, a compact top bar
 * on phones, and page headers. Every page inside is still permission-checked by the server.
 */
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  FileText,
  FolderTree,
  Globe2,
  ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareWarning,
  Palette,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { getCmsBadgesFn } from "@/lib/api/cms.functions";
import { unwrap } from "@/lib/api/client";
import { ROLE_LABELS, roleCan, type Permission, type SessionUser } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { AppLink } from "@/components/platform/ui";
import { Avatar } from "@/components/platform/account-panels";
import { usePlatformSession } from "@/hooks/use-platform-session";

export const BADGES_KEY = ["platform", "cms", "badges"] as const;

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Any one of these permissions shows the entry. */
  perms: Permission[];
  badge?: (b: Badges) => number;
  exact?: boolean;
};
type Badges = { pendingExams: number; pendingArticles: number; scheduledArticles: number; pendingComments: number; openReports: number };

export const CMS_NAV: NavItem[] = [
  { href: "/cms", label: "Dashboard", icon: LayoutDashboard, perms: ["article.submit", "article.write", "exam.manage", "submissions.review", "comment.moderate", "users.manage"], exact: true },
  { href: "/cms/exams", label: "Past exams", icon: ShieldCheck, perms: ["exam.manage", "submissions.review"], badge: (b) => b.pendingExams },
  { href: "/cms/articles", label: "Articles", icon: FileText, perms: ["article.manage", "article.write", "article.submit"], badge: (b) => b.pendingArticles },
  { href: "/cms/moderation", label: "Moderation", icon: MessageSquareWarning, perms: ["comment.moderate", "report.manage"], badge: (b) => b.pendingComments + b.openReports },
  { href: "/cms/taxonomy", label: "Taxonomy", icon: FolderTree, perms: ["taxonomy.manage", "authors.manage"] },
  { href: "/cms/media", label: "Media", icon: ImageIcon, perms: ["media.manage"] },
  { href: "/cms/promotions", label: "Promotions", icon: Megaphone, perms: ["promo.manage"] },
  { href: "/cms/seo", label: "SEO & analytics", icon: Globe2, perms: ["seo.manage"] },
  { href: "/cms/users", label: "Users", icon: Users, perms: ["users.manage"] },
  { href: "/cms/appearance", label: "Appearance", icon: Palette, perms: ["theme.manage"] },
  { href: "/cms/settings", label: "Settings", icon: Settings, perms: ["settings.manage"] },
  { href: "/cms/audit", label: "Audit log", icon: ScrollText, perms: ["audit.view"] },
];

export function canSee(user: SessionUser, item: Pick<NavItem, "perms">) {
  return item.perms.some((p) => roleCan(user.role, p));
}

export function useCmsBadges(enabled = true) {
  return useQuery({
    queryKey: BADGES_KEY,
    queryFn: async () => unwrap(getCmsBadgesFn()),
    enabled,
    refetchInterval: 60_000,
    staleTime: 20_000,
  });
}

function NavList({ user, onNavigate }: { user: SessionUser; onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const badges = useCmsBadges();
  const b = badges.data && badges.data.access ? (badges.data as Badges) : null;
  return (
    <nav aria-label="Studio" className="space-y-0.5">
      {CMS_NAV.filter((i) => canSee(user, i)).map((item) => {
        const active = item.exact ? pathname === item.href || pathname === `${item.href}/` : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const count = b && item.badge ? item.badge(b) : 0;
        return (
          <AppLink
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
              active
                ? "bg-sky-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
            )}
          >
            <item.icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate">{item.label}</span>
            {count > 0 && (
              <span
                className={cn(
                  "min-w-5 rounded-full px-1.5 text-center text-xs font-bold tabular-nums",
                  active ? "bg-white/25 text-white" : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
                )}
                aria-label={`${count} waiting`}
              >
                {count > 99 ? "99+" : count}
              </span>
            )}
          </AppLink>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <AppLink href="/cms" className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 font-serif text-lg font-bold text-white shadow-sm">S</span>
      <span className="leading-tight">
        <span className="block font-serif text-base font-bold text-slate-900 dark:text-white">Study2Earn</span>
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">Studio</span>
      </span>
    </AppLink>
  );
}

function UserBox({ user }: { user: SessionUser }) {
  const { signOut } = usePlatformSession();
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
      <Avatar user={user} size={34} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user.name}</p>
        <p className="truncate text-xs text-slate-500">{ROLE_LABELS[user.role].en}</p>
      </div>
      <button
        type="button"
        onClick={() => void signOut().then(() => window.location.assign("/"))}
        className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}

export function CmsShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const side = (
    <div className="flex h-full flex-col gap-5 p-4">
      <Brand />
      <div className="flex-1 overflow-y-auto">
        <NavList user={user} onNavigate={() => setOpen(false)} />
      </div>
      <div className="space-y-2">
        <AppLink href="/" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
          <BarChart3 className="size-4 rotate-90" aria-hidden="true" /> View the site
        </AppLink>
        <UserBox user={user} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[color:var(--s2e-night-bar,#070b14)] dark:text-slate-100">
      <a href="#cms-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[color:var(--s2e-night-bar,#0a1020)] lg:block">{side}</aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-[color:var(--s2e-night-bar,#0a1020)]/95 lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid size-10 place-items-center rounded-xl border border-slate-200 dark:border-slate-700"
          aria-label="Open the studio menu"
          aria-expanded={open}
        >
          <Menu className="size-5" />
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Studio menu">
          <button type="button" className="absolute inset-0 bg-slate-900/50" aria-label="Close the menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[min(18rem,85vw)] bg-white shadow-xl dark:bg-[color:var(--s2e-night-bar,#0a1020)]">
            <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-3 grid size-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close the menu">
              <X className="size-5" />
            </button>
            {side}
          </div>
        </div>
      )}

      <main id="cms-main" className="lg:pl-64">
        <div className={cn("mx-auto px-4 py-6 sm:px-6 lg:py-8", pathname.startsWith("/cms/appearance") ? "max-w-[1500px]" : "max-w-6xl")}>{children}</div>
      </main>
    </div>
  );
}

export function CmsPageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {back && (
          <AppLink href={back.href} className="mb-1 inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:underline dark:text-sky-300">
            ← {back.label}
          </AppLink>
        )}
        <h1 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, actions, children, className, bodyClassName }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          {title && <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</h2>}
          {actions}
        </div>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function NoAccess({ what = "this page" }: { what?: string }) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
      <p className="font-semibold">You don't have access to {what}.</p>
      <p className="mt-1 text-sm">Ask an administrator if you need it. Your role decides what you can open in the studio.</p>
    </div>
  );
}
