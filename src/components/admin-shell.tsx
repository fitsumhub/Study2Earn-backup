import { Link, useNavigate } from "@tanstack/react-router";
import { BrandMark, BrandWordmark } from "@/components/brand-logo";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Crown,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Gift,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Banknote,
  Moon,
  FileImage,
  Newspaper,
  Palette,
  PanelTop,
  Plus,
  Radio,
  Search,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Sun,
  TestTube2,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useAuth } from "@/hooks/use-auth";
import { isDeveloperUser } from "@/lib/auth-data";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { firstAllowedAdminSection } from "@/lib/platform/admin-access";
import { ROLE_LABELS } from "@/lib/platform/constants";
import { useFrames } from "@/hooks/use-frames";
import { useTheme } from "@/hooks/use-theme";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { DefaultStudentAvatar } from "@/components/frames/DefaultStudentAvatar";
import { AdminCommandPalette } from "@/components/admin/admin-command-palette";
import { AdminKpiCard, type AdminAccent } from "@/components/admin/admin-ui";
import { adminSystemHealthFn } from "@/lib/api/admin-stats.functions";
import { unwrap } from "@/lib/api/client";
import type { AdminNotification, AdminSection } from "@/lib/admin-types";
import type { AdminSystemHealth } from "@/server/services/system-health.server";
import { cn } from "@/lib/utils";

type NavItemConfig = {
  label: string;
  section: AdminSection;
  icon: typeof LayoutDashboard;
  badgeKey?: keyof AdminDashboardState["navBadges"];
  children?: NavItemConfig[];
};

const navGroups: {
  id: string;
  label: string;
  collapsible?: boolean;
  items: NavItemConfig[];
}[] = [
  {
    id: "core",
    label: "Core",
    items: [
      { label: "Overview", section: "overview", icon: LayoutDashboard },
      { label: "Students", section: "students", icon: Users, badgeKey: "students" },
      { label: "Broadcasts", section: "broadcasts", icon: Radio },
      { label: "Analytics", section: "analytics", icon: BarChart3 },
    ],
  },
  {
    id: "academics",
    label: "Academics & Content",
    collapsible: true,
    items: [
      { label: "Content", section: "content", icon: BookOpen, badgeKey: "content" },
      { label: "Categories", section: "categories", icon: FolderTree },
      {
        label: "Mock Exams",
        section: "exams",
        icon: ClipboardList,
        badgeKey: "exams",
      },
      {
        label: "Exit Exams",
        section: "exitExams",
        icon: GraduationCap,
        badgeKey: "exitExams",
      },
      { label: "AI Study", section: "aiStudy", icon: Sparkles },
      { label: "Site Content", section: "siteContent", icon: PanelTop },
      { label: "Blog & Articles", section: "blog", icon: Newspaper, badgeKey: "blog" },
      { label: "Past Papers", section: "pastExams", icon: FileImage, badgeKey: "pastExams" },
    ],
  },
  {
    id: "monetization",
    label: "Economy & Growth",
    collapsible: true,
    items: [
      { label: "Rewards", section: "rewards", icon: Gift, badgeKey: "rewards" },
      { label: "Leaderboard", section: "leaderboard", icon: Trophy },
      { label: "Withdrawals", section: "withdrawals", icon: Banknote, badgeKey: "withdrawals" },
      { label: "Referrals", section: "referrals", icon: Share2, badgeKey: "referrals" },
      { label: "Certificates", section: "certificates", icon: GraduationCap },
      { label: "Profile Frames", section: "frames", icon: Crown },
      { label: "Sponsors", section: "ads", icon: Megaphone },
      { label: "Inquiries", section: "inquiries", icon: Mail, badgeKey: "inquiries" },
    ],
  },
  {
    id: "appearance",
    label: "Appearance",
    items: [{ label: "Theme Management", section: "appearance", icon: Palette }],
  },
  {
    id: "system",
    label: "System & Integrity",
    collapsible: true,
    items: [
      { label: "Integrations", section: "integrations", icon: KeyRound },
      { label: "Roles & Access", section: "roles", icon: Shield, badgeKey: "roleRequests" },
      { label: "Anti-Cheat", section: "moderation", icon: Shield, badgeKey: "moderation" },
      { label: "Settings", section: "settings", icon: Settings },
      { label: "System Tests", section: "tests", icon: TestTube2 },
    ],
  },
];

function getSectionGroupLabel(section: AdminSection): string {
  for (const grp of navGroups) {
    if (
      grp.items.some((i) => i.section === section || i.children?.some((c) => c.section === section))
    ) {
      return grp.label;
    }
  }
  return "Core";
}

export function AdminShell({
  title,
  description,
  admin,
  children,
}: {
  title: string;
  description?: string;
  admin: AdminDashboardState;
  children: ReactNode;
}) {
  const {
    section,
    setSection,
    searchQuery,
    setSearchQuery,
    notifications,
    unreadCount,
    notificationsOpen,
    setNotificationsOpen,
    markAllNotificationsRead,
    openNotification,
    exportReport,
    openQuickAction,
    openExamManager,
    navBadges,
  } = admin;
  const { user, signOut } = useAuth();
  const { role, isFullAdmin, canAccess } = useAdminAccess();
  const homeSection = firstAllowedAdminSection(role);
  const roleSubtitle = isDeveloperUser(user)
    ? "Lead Developer"
    : role
      ? ROLE_LABELS[role].en
      : "Staff";
  const canQuickCreate =
    canAccess("exams") ||
    canAccess("content") ||
    canAccess("rewards") ||
    canAccess("aiStudy") ||
    canAccess("broadcasts");
  const canViewHealth = canAccess("integrations");
  const [liveHealth, setLiveHealth] = useState<AdminSystemHealth | null>(null);
  const [healthFailed, setHealthFailed] = useState(false);
  useEffect(() => {
    if (!canViewHealth) return;
    let alive = true;
    const poll = () => {
      void unwrap(adminSystemHealthFn())
        .then((res) => {
          if (alive) {
            setLiveHealth(res);
            setHealthFailed(false);
          }
        })
        .catch(() => {
          if (alive) setHealthFailed(true);
        });
    };
    poll();
    const timer = window.setInterval(poll, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [canViewHealth]);
  const { equipped: equippedFrame } = useFrames();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const savedSidebar = window.localStorage.getItem("study2earn_admin_sidebar_open");
      if (savedSidebar === "false") setSidebarOpen(false);
      const savedGroups = window.localStorage.getItem("study2earn_admin_nav_groups");
      if (savedGroups) {
        const parsed = JSON.parse(savedGroups) as Record<string, boolean>;
        if (parsed && typeof parsed === "object") setCollapsedGroups(parsed);
      }
    } catch {
      // Ignore storage read failures
    }
  }, []);

  const handleSidebarOpenChange = (next: boolean) => {
    setSidebarOpen(next);
    try {
      window.localStorage.setItem("study2earn_admin_sidebar_open", String(next));
    } catch {
      // Ignore storage write failures
    }
  };

  const adminName = user?.name ?? "Admin";
  const cleanedAdminParts = adminName
    .replace(/\([^)]*\)/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const adminInitials =
    cleanedAdminParts.length >= 2
      ? `${cleanedAdminParts[0][0]}${cleanedAdminParts[1][0]}`.toUpperCase()
      : (cleanedAdminParts[0]?.slice(0, 2) ?? "AD").toUpperCase();
  const groupLabel = getSectionGroupLabel(section);

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem("study2earn_admin_nav_groups", JSON.stringify(next));
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
  };

  const handleSignOut = () => {
    signOut();
    void navigate({ to: "/admin/login" });
  };

  // Reset viewport scroll to top whenever the admin switches sections
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [section]);

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={handleSidebarOpenChange}>
      <Sidebar
        collapsible="icon"
        className="border-r border-slate-200/85 dark:border-slate-800/85 bg-white/95 dark:bg-[color:var(--s2e-night-bar,#080e1c)]/95 backdrop-blur-xl"
      >
        <SidebarHeader className="border-b border-slate-200/75 dark:border-slate-800/75 px-3.5 py-3.5 group-data-[collapsible=icon]:px-2">
          <Link to="/" className="flex items-center gap-2.5 group overflow-hidden">
            <div className="relative flex size-9 shrink-0 items-center justify-center rounded-xl shadow-md shadow-sky-600/25 transition-transform duration-200 group-hover:scale-105">
              <BrandMark variant="app-icon" className="size-full rounded-xl" />
              <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-white dark:border-[#080e1c] bg-emerald-400" />
            </div>
            <div className="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
              <div className="flex items-center gap-1.5">
                <BrandWordmark className="text-base truncate" />
                <span className="rounded-md bg-sky-500/12 dark:bg-sky-500/20 px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 border border-sky-500/20">
                  OS
                </span>
              </div>
              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                <Shield className="size-2.5 text-sky-600 dark:text-sky-400 shrink-0" />
                {role ? `${ROLE_LABELS[role].en} Console` : "Admin Control"}
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => admin.setCommandPaletteOpen(true)}
            className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:border-sky-400/50 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer group-data-[collapsible=icon]:hidden"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Search className="size-3 shrink-0 text-sky-500" />
              <span>Quick jump…</span>
            </span>
            <kbd className="rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.2 font-mono text-[9px] font-bold text-slate-500 dark:text-slate-300">
              ⌘K
            </kbd>
          </button>
        </SidebarHeader>

        <SidebarContent className="px-2.5 py-2 pb-4 gap-1 group-data-[collapsible=icon]:px-1.5">
          {navGroups
            .map((group) => ({
              ...group,
              items: group.items
                .filter((i) => canAccess(i.section))
                .map((i) => ({
                  ...i,
                  children: i.children?.filter((c) => canAccess(c.section)),
                })),
            }))
            .filter((group) => group.items.length > 0)
            .map((group) => {
              const hasActiveChild = group.items.some(
                (i) => i.section === section || i.children?.some((c) => c.section === section),
              );
              const isCollapsed = Boolean(collapsedGroups[group.id]) && !hasActiveChild;
              const groupBadgeTotal = group.items.reduce(
                (sum, i) =>
                  sum +
                  (i.badgeKey ? (navBadges[i.badgeKey] ?? 0) : 0) +
                  (i.children?.reduce(
                    (cs, c) => cs + (c.badgeKey ? (navBadges[c.badgeKey] ?? 0) : 0),
                    0,
                  ) ?? 0),
                0,
              );
              return (
                <SidebarGroup key={group.id} className="p-1">
                  {group.collapsible ? (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={!isCollapsed}
                      className="flex w-full items-center justify-between rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer group-data-[collapsible=icon]:hidden"
                    >
                      <span className="flex items-center gap-1.5">
                        <span>{group.label}</span>
                        {isCollapsed && groupBadgeTotal > 0 && (
                          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500/20 px-1 font-mono text-[9px] font-bold text-amber-700 dark:text-amber-300">
                            {groupBadgeTotal}
                          </span>
                        )}
                      </span>
                      {isCollapsed ? (
                        <ChevronRight className="size-3" />
                      ) : (
                        <ChevronDown className="size-3" />
                      )}
                    </button>
                  ) : (
                    <SidebarGroupLabel className="h-6 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {group.label}
                    </SidebarGroupLabel>
                  )}
                  {!isCollapsed && (
                    <SidebarGroupContent className="mt-0.5">
                      <SidebarMenu className="gap-0.5">
                        {group.items.map((item) => (
                          <AdminNavItem
                            key={item.section}
                            item={item}
                            active={section === item.section}
                            badge={item.badgeKey ? navBadges[item.badgeKey] : 0}
                            activeSection={section}
                            navBadges={navBadges}
                            onSelect={setSection}
                          />
                        ))}
                      </SidebarMenu>
                    </SidebarGroupContent>
                  )}
                </SidebarGroup>
              );
            })}
        </SidebarContent>

        <SidebarFooter className="border-t border-slate-200/80 dark:border-slate-800/80 bg-card/95 dark:bg-[color:var(--s2e-night-bar,#0b1220)]/95 p-2.5 group-data-[collapsible=icon]:p-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 p-2 text-left transition-colors hover:border-sky-300 dark:hover:border-slate-700 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 cursor-pointer group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-1.5"
              >
                {equippedFrame ? (
                  <ProfileFrameAvatar
                    initials={adminInitials}
                    frameId={equippedFrame}
                    size="xs"
                    equipped
                  />
                ) : (
                  <Avatar className="size-8 shrink-0 ring-1 ring-slate-200 dark:ring-slate-700">
                    <AvatarFallback className="p-0 overflow-hidden">
                      <DefaultStudentAvatar initials={adminInitials} className="size-full" />
                    </AvatarFallback>
                  </Avatar>
                )}
                <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {adminName}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className={cn(
                        "size-1.5 rounded-full shrink-0",
                        isDeveloperUser(user) ? "bg-sky-500" : "bg-emerald-500",
                      )}
                    />
                    <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {roleSubtitle}
                    </p>
                  </div>
                </div>
                <ChevronDown className="size-3.5 text-slate-400 shrink-0 group-data-[collapsible=icon]:hidden" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56">
              {canAccess("settings") && (
                <DropdownMenuItem onClick={() => setSection("settings")}>
                  <Settings className="mr-2 size-4" />
                  Platform Settings
                </DropdownMenuItem>
              )}
              {canAccess("integrations") && (
                <DropdownMenuItem onClick={() => setSection("integrations")}>
                  <KeyRound className="mr-2 size-4" />
                  API &amp; Integrations
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => void navigate({ to: "/" })}>
                <ExternalLink className="mr-2 size-4" />
                View Live Site
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-rose-600 dark:text-rose-400"
                onClick={handleSignOut}
              >
                <LogOut className="mr-2 size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="min-w-0 overflow-x-clip admin-canvas-bg">
        <header className="sticky top-0 z-20 flex h-14 sm:h-16 shrink-0 items-center gap-1.5 sm:gap-2.5 xl:gap-3.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[color:var(--s2e-night-bar,#080e1c)]/85 px-3 sm:px-6 backdrop-blur-xl">
          <SidebarTrigger className="-ml-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-xl" />
          <div className="hidden h-5 w-px bg-slate-200/80 dark:bg-slate-800 sm:block" />
          <div className="flex flex-1 flex-col min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap overflow-hidden">
              <button
                type="button"
                onClick={() => setSection(homeSection)}
                className="hidden sm:inline hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer shrink-0 font-medium"
              >
                {role === "payment_manager"
                  ? "Payment Console"
                  : role === "content_manager"
                    ? "Content Console"
                    : "Admin Console"}
              </button>
              <ChevronRight className="hidden sm:inline size-3 shrink-0 opacity-60" />
              <span className="hidden md:inline-flex items-center rounded-md bg-slate-100/90 dark:bg-slate-800/80 px-1.5 py-0.2 text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                {groupLabel}
              </span>
            </div>
            {/* The title keeps its full width: the description only takes what is left over. */}
            <div className="flex items-center gap-2 min-w-0 overflow-hidden">
              {section === "exitExams" ? (
                <span className="max-w-full shrink-0 truncate font-serif text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  Exit Exams
                </span>
              ) : (
                <h1
                  title={title}
                  className="max-w-full shrink-0 truncate font-serif text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white"
                >
                  {title}
                </h1>
              )}
              {description && (
                <span className="hidden 2xl:inline min-w-0 basis-0 grow max-w-max text-xs text-slate-500 dark:text-slate-400 truncate">
                  · {description}
                </span>
              )}
              {canViewHealth && (
                <button
                  type="button"
                  onClick={() => setSection("integrations")}
                  title="Open Cloudflare & Database Health"
                  className={cn(
                    "hidden xl:inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ml-1 min-w-0 transition hover:brightness-95 cursor-pointer",
                    healthFailed || (liveHealth && !liveHealth.database.ok)
                      ? "bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300"
                      : liveHealth && (liveHealth.database.schemaVersion ?? 0) < 21
                        ? "bg-amber-500/12 border-amber-500/30 text-amber-700 dark:text-amber-300"
                        : liveHealth?.database.ok
                          ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-500/10 border-slate-500/20 text-slate-600 dark:text-slate-300",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      healthFailed || (liveHealth && !liveHealth.database.ok)
                        ? "bg-rose-500"
                        : liveHealth && (liveHealth.database.schemaVersion ?? 0) < 21
                          ? "bg-amber-500"
                          : liveHealth?.database.ok
                            ? "bg-emerald-500"
                            : "bg-slate-400 animate-pulse",
                    )}
                  />
                  <span className="truncate">
                    {healthFailed
                      ? "DB Offline"
                      : !liveHealth
                        ? "Checking DB…"
                        : !liveHealth.database.ok
                          ? "DB Error"
                          : `DB ${liveHealth.database.latencyMs}ms · v${liveHealth.database.schemaVersion ?? "?"}`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Live Filter Search Input + Command Palette Shortcut */}
          <div className="hidden min-[960px]:flex items-center relative w-48 lg:w-52 xl:w-60 2xl:w-64 shrink-0">
            <Search className="pointer-events-none absolute left-3 size-3.5 text-slate-400 z-10" />
            <Input
              id="admin-global-filter"
              name="adminGlobalFilter"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                role === "payment_manager"
                  ? "Search withdrawals…"
                  : role === "content_manager"
                    ? "Search content, exams…"
                    : "Search students, exams…"
              }
              aria-label="Filter admin dashboard"
              className="h-9 rounded-xl border-slate-200/90 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/90 pl-8 pr-7 xl:pr-16 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:ring-sky-500"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear filter"
                className="absolute right-2 flex size-5 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="size-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => admin.setCommandPaletteOpen(true)}
                title="Open Command Palette (Ctrl+K)"
                className="absolute right-1.5 hidden xl:block rounded-md border border-slate-200 dark:border-slate-700 bg-card dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-300 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer"
              >
                Ctrl K
              </button>
            )}
          </div>

          {/* Mobile Search / Command Palette Button */}
          <button
            type="button"
            onClick={() => admin.setCommandPaletteOpen(true)}
            className="flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-card text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-[960px]:hidden cursor-pointer"
            aria-label="Open command palette"
          >
            <Search className="size-4" />
          </button>

          {/* Quick Action + Create Menu */}
          {canQuickCreate && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  aria-label="Quick Action"
                  className="admin-3d-btn admin-sheen-btn hidden sm:inline-flex h-9 gap-1.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-semibold cursor-pointer shadow-sm shadow-orange-600/20"
                >
                  <Plus className="size-3.5" />
                  <span className="hidden xl:inline">Quick Action</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {canAccess("exams") && (
                  <DropdownMenuItem
                    onClick={() => {
                      setSection("exams");
                      openExamManager();
                    }}
                  >
                    <ClipboardList className="mr-2 size-4 text-indigo-600" />
                    New Mock Exam
                  </DropdownMenuItem>
                )}
                {canAccess("content") && (
                  <DropdownMenuItem onClick={() => openQuickAction("uploadContent")}>
                    <BookOpen className="mr-2 size-4 text-emerald-600" />
                    Upload Textbook
                  </DropdownMenuItem>
                )}
                {canAccess("rewards") && (
                  <DropdownMenuItem onClick={() => openQuickAction("createReward")}>
                    <Gift className="mr-2 size-4 text-amber-600" />
                    Create Reward
                  </DropdownMenuItem>
                )}
                {canAccess("aiStudy") && (
                  <DropdownMenuItem
                    onClick={() => {
                      setSection("aiStudy");
                      const url = new URL(window.location.href);
                      url.searchParams.set("section", "aiStudy");
                      url.searchParams.set("tab", "prompts");
                      window.history.replaceState({}, "", url.toString());
                      window.dispatchEvent(new PopStateEvent("popstate"));
                    }}
                  >
                    <Sparkles className="mr-2 size-4 text-sky-600" />
                    Manage AI Prompts
                  </DropdownMenuItem>
                )}
                {canAccess("broadcasts") && (
                  <DropdownMenuItem onClick={() => setSection("broadcasts")}>
                    <Radio className="mr-2 size-4 text-rose-600" />
                    Send Broadcast
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open live site in new tab"
            title="Open live site"
            className="hidden sm:flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-card text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
          >
            <ExternalLink className="size-4" />
          </a>

          <ThemeToggle />

          <button
            type="button"
            className="relative flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-card text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            onClick={() => setNotificationsOpen(true)}
            aria-label="Open notifications"
          >
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white shadow-xs tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {section !== "exitExams" &&
            (canAccess("students") || canAccess("withdrawals") || isFullAdmin) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label="Export"
                    title="Export"
                    className="hidden gap-1.5 sm:flex h-9 rounded-xl text-xs font-semibold border-slate-200 dark:border-slate-800 bg-card text-slate-700 dark:text-slate-200 hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileText className="size-3.5 text-slate-500" />
                    <span className="hidden 2xl:inline">Export</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {canAccess("students") && (
                    <DropdownMenuItem onClick={() => exportReport("csv")}>
                      <FileSpreadsheet className="mr-2 size-4 text-emerald-600" />
                      Export students (CSV)
                    </DropdownMenuItem>
                  )}
                  {canAccess("withdrawals") && (
                    <DropdownMenuItem onClick={() => exportReport("withdrawals")}>
                      <Banknote className="mr-2 size-4 text-amber-600" />
                      Export withdrawals (CSV)
                    </DropdownMenuItem>
                  )}
                  {isFullAdmin && (
                    <>
                      <DropdownMenuItem onClick={() => exportReport("summary")}>
                        <FileText className="mr-2 size-4 text-sky-600" />
                        Download summary (TXT)
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => admin.exportFullSystemSnapshot()}>
                        <Sparkles className="mr-2 size-4 text-indigo-600" />
                        Full System Backup (JSON)
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

          {/* Top Header Avatar Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Open user menu"
                className="flex items-center rounded-full ring-1 ring-slate-200 dark:ring-slate-700 hover:ring-sky-500 transition-all cursor-pointer shrink-0"
              >
                <Avatar className="size-8">
                  <AvatarFallback className="p-0 overflow-hidden">
                    <DefaultStudentAvatar initials={adminInitials} className="size-full" />
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <div className="px-2 py-1.5 text-xs border-b border-slate-100 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white truncate">{adminName}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{roleSubtitle}</p>
              </div>
              {canAccess("settings") && (
                <DropdownMenuItem onClick={() => setSection("settings")}>
                  <Settings className="mr-2 size-4" />
                  Settings
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => void navigate({ to: "/" })}>
                <ExternalLink className="mr-2 size-4" />
                Live Site
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-rose-600 dark:text-rose-400"
                onClick={handleSignOut}
              >
                <LogOut className="mr-2 size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <div className="min-w-0 flex-1 p-3.5 sm:p-6 lg:p-7 pb-24 md:pb-6 lg:pb-7 text-slate-900 dark:text-slate-100">
          {children}
        </div>
        <AdminMobileBottomNav
          section={section}
          navBadges={navBadges}
          canAccess={canAccess}
          onSelect={setSection}
        />
      </SidebarInset>

      <NotificationSheet
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        notifications={notifications}
        onMarkAllRead={markAllNotificationsRead}
        onOpen={openNotification}
      />
      <AdminCommandPalette admin={admin} />
    </SidebarProvider>
  );
}

function AdminNavItem({
  item,
  active,
  badge,
  activeSection,
  navBadges,
  onSelect,
}: {
  item: NavItemConfig;
  active: boolean;
  badge: number;
  activeSection: AdminSection;
  navBadges: AdminDashboardState["navBadges"];
  onSelect: (section: AdminSection) => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const hasChildren = Boolean(item.children && item.children.length > 0);
  const childActive = Boolean(item.children?.some((c) => c.section === activeSection));
  const [expanded, setExpanded] = useState(true);
  const showChildren = hasChildren && (expanded || childActive);
  const badgeHint =
    item.section === "content" && badge > 0
      ? `${badge} pending sync`
      : (item.section === "exams" || item.section === "exitExams") && badge > 0
        ? `${badge} draft${badge === 1 ? "" : "s"}`
        : undefined;
  const badgeText =
    (item.section === "exams" || item.section === "exitExams") && badge > 0
      ? `${badge} drafts`
      : String(badge);

  return (
    <SidebarMenuItem>
      <div className="flex items-center gap-0.5">
        <SidebarMenuButton
          isActive={active}
          tooltip={badgeHint ? `${item.label} (${badgeHint})` : item.label}
          onClick={() => {
            onSelect(item.section);
            if (isMobile) setOpenMobile(false);
          }}
          className={cn(
            "group relative flex-1 h-8.5 transition-all duration-150 cursor-pointer rounded-xl px-2.5 text-[13px]",
            active
              ? "bg-[#0b1f3f] text-white font-semibold shadow-sm shadow-[#0b1f3f]/25 ring-1 ring-[#0b1f3f]/40 before:absolute before:left-1 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-[#f97316] data-[active=true]:bg-[#0b1f3f] data-[active=true]:text-white hover:text-white data-[active=true]:hover:text-white dark:bg-[#162d52] dark:ring-slate-700/80"
              : childActive
                ? "text-[#0b1f3f] bg-[#0b1f3f]/8 hover:bg-[#0b1f3f]/12 font-semibold dark:text-slate-100"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/90 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/75",
          )}
        >
          <item.icon
            className={cn(
              "size-4 shrink-0 transition-colors",
              active
                ? "text-[#fb923c]"
                : childActive
                  ? "text-[#0b1f3f] dark:text-slate-200"
                  : "text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200",
            )}
          />
          <span className="flex-1 truncate group-data-[collapsible=icon]:hidden">{item.label}</span>
          {badge > 0 && (
            <Badge
              title={badgeHint}
              aria-label={badgeHint}
              className={cn(
                "h-5 min-w-5 justify-center px-1.5 text-[10px] font-mono font-medium whitespace-nowrap group-data-[collapsible=icon]:hidden",
                active
                  ? "bg-white/20 text-white border border-white/25"
                  : "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
              )}
            >
              {badgeText}
            </Badge>
          )}
        </SidebarMenuButton>
        {hasChildren && (
          <button
            type="button"
            aria-label={showChildren ? `Collapse ${item.label}` : `Expand ${item.label}`}
            aria-expanded={showChildren}
            onClick={() => setExpanded((v) => !v)}
            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer group-data-[collapsible=icon]:hidden"
          >
            {showChildren ? (
              <ChevronDown className="size-3.5" />
            ) : (
              <ChevronRight className="size-3.5" />
            )}
          </button>
        )}
      </div>

      {showChildren && (
        <div className="ml-4 mt-0.5 space-y-0.5 border-l border-border pl-2.5 group-data-[collapsible=icon]:hidden">
          {item.children!.map((child) => {
            const isChildActive = activeSection === child.section;
            const childBadge = child.badgeKey ? (navBadges[child.badgeKey] ?? 0) : 0;
            const childHint =
              child.section === "exitExams" && childBadge > 0
                ? `${childBadge} draft exit exam${childBadge === 1 ? "" : "s"}`
                : undefined;
            return (
              <button
                key={child.section}
                type="button"
                title={childHint}
                onClick={() => {
                  onSelect(child.section);
                  if (isMobile) setOpenMobile(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors cursor-pointer",
                  isChildActive
                    ? "bg-slate-900 text-white font-medium dark:bg-white dark:text-slate-950"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white",
                )}
              >
                <child.icon
                  className={cn(
                    "size-3.5 shrink-0",
                    isChildActive ? "text-current" : "text-slate-400 dark:text-slate-500",
                  )}
                />
                <span className="flex-1 truncate">{child.label}</span>
                {childBadge > 0 && (
                  <span
                    title={childHint}
                    aria-label={childHint}
                    className={cn(
                      "inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-md px-1 font-mono text-[10px] font-medium tabular-nums",
                      isChildActive
                        ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {childBadge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </SidebarMenuItem>
  );
}

function NotificationSheet({
  open,
  onOpenChange,
  notifications,
  onMarkAllRead,
  onOpen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notifications: AdminNotification[];
  onMarkAllRead: () => void;
  onOpen: (n: AdminNotification) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Notifications</SheetTitle>
          <SheetDescription>Platform alerts and pending actions</SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex justify-end">
          <Button variant="ghost" size="sm" className="gap-2" onClick={onMarkAllRead}>
            <CheckCheck className="size-4" />
            Mark all read
          </Button>
        </div>
        <ScrollArea className="mt-2 h-[calc(100vh-10rem)]">
          <div className="space-y-2 pr-4">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onOpen(n)}
                className={cn(
                  "w-full rounded-xl border p-4 text-left transition-all hover:shadow-sm",
                  !n.read
                    ? "border-sky-300/60 bg-sky-50/70 hover:bg-sky-50 dark:border-sky-500/30 dark:bg-sky-500/10 dark:hover:bg-sky-500/15"
                    : "border-slate-100 bg-white hover:bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70",
                )}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={cn(
                      "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                      !n.read
                        ? "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
                        : "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500",
                    )}
                  >
                    <Bell className="size-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                        {n.title}
                      </p>
                      {!n.read && (
                        <span className="shrink-0 size-2 rounded-full bg-sky-500 mt-1.5" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {n.body}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

const statIconMap: Record<string, { icon: typeof Users; accent: AdminAccent }> = {
  "Total Students": { icon: Users, accent: "blue" },
  "Active Today": { icon: Zap, accent: "emerald" },
  "Exams Completed": { icon: ClipboardList, accent: "violet" },
  "Rewards Redeemed": { icon: Wallet, accent: "amber" },
  "Pending Payouts": { icon: Banknote, accent: "emerald" },
  "Total Reading Time": { icon: BookOpen, accent: "blue" },
  "Campus Referrals": { icon: Share2, accent: "amber" },
  "Moderation & Flags": { icon: Shield, accent: "rose" },
  "Exit Exam Pass Rate": { icon: ClipboardList, accent: "violet" },
  "Active Study Streaks": { icon: Zap, accent: "amber" },
  "ETB Disbursed": { icon: Banknote, accent: "emerald" },
};

export function AdminStatCard({
  label,
  value,
  change,
  trend,
  sub,
  accent,
  sparkline,
  progress,
  delayMs = 0,
  animateKey = 0,
  onClick,
}: {
  label: string;
  value: string;
  change: string;
  trend: "up" | "down";
  sub: string;
  accent?: AdminAccent;
  sparkline?: number[];
  progress?: number;
  delayMs?: number;
  animateKey?: string | number;
  onClick?: () => void;
}) {
  const meta = statIconMap[label];
  const Icon = meta?.icon ?? TrendingUp;
  const resolvedAccent = accent ?? meta?.accent ?? "blue";

  return (
    <AdminKpiCard
      label={label}
      value={value}
      change={change}
      trend={trend}
      sub={sub}
      accent={resolvedAccent}
      icon={Icon}
      sparkline={sparkline}
      progress={progress}
      delayMs={delayMs}
      animateKey={animateKey}
      onClick={onClick}
    />
  );
}

function AdminMobileBottomNav({
  section,
  navBadges,
  canAccess,
  onSelect,
}: {
  section: AdminSection;
  navBadges: AdminDashboardState["navBadges"];
  canAccess: (s: AdminSection) => boolean;
  onSelect: (s: AdminSection) => void;
}) {
  const { setOpenMobile } = useSidebar();
  const candidates: {
    section: AdminSection;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { section: "overview", label: "Home", icon: LayoutDashboard },
    { section: "students", label: "Students", icon: Users, badge: navBadges.students },
    { section: "withdrawals", label: "Payouts", icon: Banknote, badge: navBadges.withdrawals },
    { section: "moderation", label: "Shields", icon: Shield, badge: navBadges.moderation },
    { section: "exams", label: "Exams", icon: ClipboardList, badge: navBadges.exams },
    { section: "leaderboard", label: "Ranks", icon: Trophy },
  ];
  const visible = candidates.filter((c) => canAccess(c.section)).slice(0, 4);

  return (
    <nav
      aria-label="Mobile admin navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[color:var(--s2e-night-bar,#080e1c)]/95 px-1.5 py-1.5 backdrop-blur-xl md:hidden"
    >
      {visible.map((item) => {
        const active = section === item.section;
        return (
          <button
            key={item.section}
            type="button"
            onClick={() => onSelect(item.section)}
            className={cn(
              "relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition-colors cursor-pointer",
              active
                ? "text-[#0b1f3f] dark:text-white bg-[#0b1f3f]/8 dark:bg-slate-800/90 before:absolute before:top-0 before:h-[2.5px] before:w-7 before:rounded-full before:bg-[#ea580c]"
                : "text-slate-500 dark:text-slate-400",
            )}
          >
            <span className="relative">
              <item.icon
                className={cn("size-4", active && "text-[#ea580c] dark:text-orange-400")}
              />
              {item.badge && item.badge > 0 ? (
                <span className="absolute -right-2 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#ea580c] px-1 font-mono text-[8px] font-bold text-white">
                  {item.badge > 9 ? "9+" : item.badge}
                </span>
              ) : null}
            </span>
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => setOpenMobile(true)}
        className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
      >
        <Menu className="size-4" />
        <span>More</span>
      </button>
    </nav>
  );
}

function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-card text-slate-700 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-sky-600 dark:hover:text-amber-300 transition-colors cursor-pointer"
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
    >
      <Moon className="size-4 dark:hidden" />
      <Sun className="size-4 hidden dark:block text-amber-400" />
    </button>
  );
}
