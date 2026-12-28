import { Link, useRouterState } from "@tanstack/react-router";
import { useLiveRates } from "@/hooks/use-live-rates";
import {
  ArrowRight,
  ArrowUp,
  Award,
  BadgeCheck,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileText,
  Coins,
  Flame,
  GraduationCap,
  Newspaper,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  Lock,
  Megaphone,
  Menu,
  Moon,
  Palette,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AppearancePreference } from "@/components/theme/AppearancePreference";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAuth } from "@/hooks/use-auth";
import { useCosmetics } from "@/hooks/use-cosmetics";
import { useSiteContent } from "@/hooks/use-site-content";
import { useTheme } from "@/hooks/use-theme";
import { useWallet } from "@/hooks/use-wallet";
import { isStaffUser } from "@/lib/auth-data";
import { DEFAULT_AVATAR_RING, GLOW_STYLES } from "@/lib/cosmetics-store";
import { resolveMediaUrl } from "@/lib/media-store";
import { cn, formatCompact, safeHref } from "@/lib/utils";
import { useAnimatedNumber } from "@/components/dashboard/use-fluid-surface";
import { UserNotificationBell } from "@/components/user-notification-bell";
import { DrawerExtras, HeaderTools } from "@/components/platform/header-tools";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { useFrames } from "@/hooks/use-frames";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { DefaultStudentAvatar } from "@/components/frames/DefaultStudentAvatar";
import { BankLogo } from "@/components/bank-logo";
import { ethiopianBanks } from "@/lib/ethiopian-banks";
import {
  ThemeFooterDecor,
  ThemeHeaderDecor,
  ThemeLogoMark,
} from "@/components/theme/ThemeDecorations";
import { useActiveTheme } from "@/components/theme/ThemeProvider";
import { TIBEB_FOR } from "@/components/theme/ethiopian-art";

const DISMISSED_KEY = "study2earn-announcement-dismissed";

/** Site-wide banner, admin-controlled from Site Content → Announcement. Dismissing
 * one message keeps it hidden for that message specifically — editing the message
 * (or its link) brings the banner back even if the old one was dismissed. */
function AnnouncementBanner() {
  const { content } = useSiteContent();
  const { announcement } = content;
  const [dismissedText, setDismissedText] = useState<string | null>(null);

  useEffect(() => {
    setDismissedText(localStorage.getItem(DISMISSED_KEY));
  }, []);

  if (!announcement.enabled || !announcement.message) return null;
  if (dismissedText === announcement.message) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, announcement.message);
    setDismissedText(announcement.message);
  };

  return (
    <div className="relative bg-sky-50/95 border-b border-sky-200/80 text-slate-800 dark:bg-[color:var(--s2e-night-bar,#070c18)] dark:border-slate-800 dark:text-slate-200">
      <div className="mx-auto flex max-w-7xl 2xl:max-w-[1440px] items-center justify-center gap-2 px-10 py-2 text-center text-xs font-medium sm:text-sm">
        <Megaphone className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
        <span className="truncate">{announcement.message}</span>
        {announcement.linkUrl && announcement.linkLabel && safeHref(announcement.linkUrl) && (
          <a
            href={safeHref(announcement.linkUrl)}
            className="inline-flex shrink-0 items-center gap-1 font-bold text-sky-700 dark:text-sky-300 hover:underline"
          >
            {announcement.linkLabel}
            <ArrowRight className="size-3" />
          </a>
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss announcement"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-sky-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, protected: true },
  { to: "/library", label: "Library", icon: BookOpen, protected: false },
  { to: "/ai-study", label: "AI Study", icon: Sparkles, protected: false },
  { to: "/exams", label: "Mock Exams", icon: ClipboardList, protected: false },
  { to: "/blog", label: "Blog & Papers", icon: Newspaper, protected: false },
  { to: "/leaderboard", label: "Leaderboard", icon: Trophy, protected: true },
  { to: "/rewards", label: "Rewards", icon: Coins, protected: true },
] as const;

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function NavLink({
  item,
  pathname,
  loggedIn,
  onNavigate,
  index = 0,
}: {
  item: (typeof navItems)[number];
  pathname: string;
  loggedIn: boolean;
  onNavigate?: () => void;
  index?: number;
}) {
  const active =
    pathname === item.to ||
    pathname.startsWith(item.to + "/") ||
    (item.to === "/blog" && (pathname === "/past-exams" || pathname.startsWith("/past-exams/")));
  const locked = item.protected && !loggedIn;
  const Icon = item.icon;

  const className = cn(
    "s2e-nav-drawer-item group/drawer flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 hover:translate-x-1 active:scale-[0.98]",
    active
      ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white font-semibold shadow-sm shadow-sky-500/20"
      : "text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800/70 hover:text-sky-700 dark:hover:text-sky-300",
  );
  const style = { "--s2e-nav-idx": index } as CSSProperties;

  if (locked) {
    return (
      <Link
        to="/login"
        search={{ redirect: item.to, ref: undefined }}
        className={className}
        style={style}
        onClick={onNavigate}
      >
        <Icon className="size-4 shrink-0 transition-transform duration-200 group-hover/drawer:scale-110" />
        <span className="flex-1">{item.label}</span>
        <Lock className="size-3.5 text-brand-gold" />
      </Link>
    );
  }

  return (
    <Link to={item.to} className={className} style={style} onClick={onNavigate}>
      <Icon className="size-4 shrink-0 transition-transform duration-200 group-hover/drawer:scale-110" />
      <span className="flex-1">{item.label}</span>
    </Link>
  );
}

export function SiteHeader() {
  const rates = useLiveRates();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { loggedIn, user } = useAuth();
  const wallet = useWallet();
  const { active: activeGlow } = useCosmetics();
  const { equipped: equippedFrame } = useFrames();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const [mobileOpen, setMobileOpen] = useState(false);
  const showLoggedIn = mounted && loggedIn;
  const showUser = mounted ? user : null;
  const displayXp = showLoggedIn ? wallet.balance : 0;
  const animatedXp = useAnimatedNumber(displayXp, 580);
  const displayEtb = rates.toEtb(animatedXp);
  const showAdmin = showLoggedIn && isStaffUser(showUser);
  const { isDark, toggleTheme } = useTheme();
  const showDark = mounted && isDark;
  const glow = mounted && activeGlow ? GLOW_STYLES[activeGlow] : null;
  const activeFrame = mounted ? equippedFrame : null;

  const closeMobile = () => setMobileOpen(false);

  // Scroll-reactive glass elevation & hairline scroll progress beam
  const [scrollState, setScrollState] = useState({ scrolled: false, progress: 0 });
  useEffect(() => {
    let raf = 0;
    const readScroll = () => {
      raf = 0;
      const y = window.scrollY;
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const progress = max > 40 ? Math.min(1, Math.max(0, y / max)) : 0;
      const scrolled = y > 14;
      setScrollState((prev) => {
        if (prev.scrolled === scrolled && Math.abs(prev.progress - progress) < 0.004) {
          return prev;
        }
        return { scrolled, progress };
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(readScroll);
    };
    readScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  // Desktop sliding liquid active pill + hover ghost pill
  const desktopTrackRef = useRef<HTMLDivElement | null>(null);
  const hasPlacedPillRef = useRef(false);
  const [activePill, setActivePill] = useState({
    left: 0,
    width: 0,
    ready: false,
    instant: true,
  });
  const [hoverPill, setHoverPill] = useState({ left: 0, width: 0, opacity: 0 });
  const [activeHovered, setActiveHovered] = useState(false);

  const measureActivePill = useCallback(() => {
    const track = desktopTrackRef.current;
    if (!track) return;
    const activeEl = track.querySelector<HTMLElement>('[data-nav-active="true"]');
    if (!activeEl) {
      setActivePill((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const left = activeEl.offsetLeft;
    const width = activeEl.offsetWidth;
    if (width <= 0) return;

    const firstPlacement = !hasPlacedPillRef.current;
    hasPlacedPillRef.current = true;
    setActivePill({ left, width, ready: true, instant: firstPlacement });

    if (firstPlacement) {
      requestAnimationFrame(() => {
        setActivePill((prev) => (prev.instant ? { ...prev, instant: false } : prev));
      });
    }
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (!mounted) return;
    measureActivePill();
  }, [mounted, pathname, showLoggedIn, showAdmin, measureActivePill]);

  useEffect(() => {
    const track = desktopTrackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureActivePill());
    ro.observe(track);
    return () => ro.disconnect();
  }, [measureActivePill, mounted]);

  const handleLinkHover = useCallback((el: HTMLElement, isActive: boolean) => {
    if (isActive) {
      setActiveHovered(true);
      setHoverPill((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      return;
    }
    setActiveHovered(false);
    setHoverPill({ left: el.offsetLeft, width: el.offsetWidth, opacity: 1 });
  }, []);

  const clearLinkHover = useCallback(() => {
    setActiveHovered(false);
    setHoverPill((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
  }, []);

  return (
    <>
      <AnnouncementBanner />
      <nav
        className={cn(
          "s2e-nav sticky top-0 z-50 border-b backdrop-blur-xl",
          scrollState.scrolled
            ? "s2e-nav--scrolled border-slate-200/90 bg-white/92 dark:border-slate-800/90 dark:bg-slate-950/92"
            : "border-slate-200/80 bg-white/85 shadow-2xs dark:border-slate-800/75 dark:bg-slate-950/85",
        )}
      >
        <div className="s2e-nav-inner mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 lg:px-8">
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              className="inline-flex size-9 sm:size-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 xl:hidden transition-all duration-200 active:scale-95"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4 sm:size-5 transition-transform duration-200 active:rotate-12" />
            </button>
            <Link to="/" className="flex items-center gap-1.5 sm:gap-2 group">
              <div className="relative size-7 sm:size-8 overflow-hidden rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 grid place-items-center text-white font-serif font-bold text-lg sm:text-xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:-rotate-6 group-hover:shadow-md group-hover:shadow-sky-500/40 group-active:scale-95 shadow-sm shadow-sky-500/25">
                <span
                  aria-hidden="true"
                  className="s2e-nav-sheen pointer-events-none absolute inset-0"
                />
                <span className="relative z-10">S</span>
                <ThemeLogoMark />
              </div>
              <span className="font-serif text-base min-[380px]:text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white transition-all duration-200 group-hover:text-sky-600 dark:group-hover:text-sky-300 group-hover:translate-x-0.5">
                Study2Earn
              </span>
            </Link>
          </div>

          {/* Desktop nav with sliding liquid active pill + floating hover highlight */}
          <div className="hidden min-w-0 flex-1 items-center justify-center-safe overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:flex">
            <div
              ref={desktopTrackRef}
              onPointerLeave={clearLinkHover}
              className="relative inline-flex items-center gap-0.5 rounded-2xl border border-slate-200/75 bg-slate-100/70 p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800/80 dark:bg-slate-900/65 min-[1400px]:gap-1"
            >
              {/* Floating luminous liquid-glass hover pill */}
              <span
                aria-hidden="true"
                className="s2e-nav-hover-pill pointer-events-none absolute inset-y-1 left-0 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500/18 via-blue-500/14 to-indigo-500/18 ring-1 ring-sky-400/55 shadow-[0_6px_16px_-4px_rgba(14,165,233,0.32)] dark:from-sky-400/24 dark:via-blue-500/20 dark:to-indigo-400/24 dark:ring-sky-400/45"
                style={{
                  width: `${hoverPill.width}px`,
                  transform: `translate3d(${hoverPill.left}px, 0, 0)`,
                  opacity: hoverPill.opacity,
                }}
              >
                <span className="absolute inset-x-2.5 bottom-0 h-[2.5px] rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 shadow-[0_0_8px_rgba(14,165,233,0.65)]" />
              </span>

              {/* Sliding liquid active pill */}
              {activePill.ready && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "s2e-nav-active-pill pointer-events-none absolute inset-y-1 left-0 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 to-blue-600",
                    activeHovered && "s2e-nav-active-pill--hovered",
                    activePill.instant && "s2e-nav-active-pill--instant",
                  )}
                  style={{
                    width: `${activePill.width}px`,
                    transform: `translate3d(${activePill.left}px, ${activeHovered ? "-1px" : "0px"}, 0) scale(${activeHovered ? 1.03 : 1})`,
                  }}
                />
              )}

              {navItems.map((item) => {
                const active =
                  pathname === item.to ||
                  pathname.startsWith(item.to + "/") ||
                  (item.to === "/blog" &&
                    (pathname === "/past-exams" || pathname.startsWith("/past-exams/")));
                const locked = item.protected && !showLoggedIn;
                const Icon = item.icon;
                const cls = cn(
                  "group/navlink relative z-10 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-1.5 py-1.5 text-[11.5px] font-medium transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 min-[1400px]:px-2.5 min-[1400px]:text-xs",
                  active
                    ? cn(
                        "text-white font-semibold",
                        !activePill.ready &&
                          "bg-gradient-to-r from-sky-500 to-blue-600 shadow-sm shadow-sky-500/25",
                      )
                    : "text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-200",
                );
                if (locked) {
                  return (
                    <Link
                      key={item.to}
                      to="/login"
                      search={{ redirect: item.to, ref: undefined }}
                      data-nav-active={active ? "true" : undefined}
                      onPointerEnter={(e) => handleLinkHover(e.currentTarget, active)}
                      className={cls}
                    >
                      <Icon
                        className={cn(
                          "hidden size-3.5 shrink-0 transition-transform duration-200",
                          active
                            ? "scale-110"
                            : "group-hover/navlink:scale-110 group-hover/navlink:-translate-y-px",
                        )}
                      />
                      <span>{item.label}</span>
                      <Lock className="size-3 text-brand-gold" />
                    </Link>
                  );
                }
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    data-nav-active={active ? "true" : undefined}
                    onPointerEnter={(e) => handleLinkHover(e.currentTarget, active)}
                    className={cls}
                  >
                    <Icon
                      className={cn(
                        "hidden size-3.5 shrink-0 transition-transform duration-200",
                        active
                          ? "scale-110"
                          : "group-hover/navlink:scale-110 group-hover/navlink:-translate-y-px",
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {showAdmin && (
                <Link
                  to="/admin"
                  data-nav-active={pathname.startsWith("/admin") ? "true" : undefined}
                  onPointerEnter={(e) =>
                    handleLinkHover(e.currentTarget, pathname.startsWith("/admin"))
                  }
                  className={cn(
                    "group/navlink relative z-10 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-1.5 py-1.5 text-[11.5px] font-medium transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 min-[1400px]:px-2.5 min-[1400px]:text-xs",
                    pathname.startsWith("/admin")
                      ? cn(
                          "text-white font-semibold",
                          !activePill.ready &&
                            "bg-gradient-to-r from-sky-500 to-blue-600 shadow-sm shadow-sky-500/25",
                        )
                      : "text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-200",
                  )}
                >
                  <Shield
                    className={cn(
                      "hidden size-3.5 shrink-0 transition-transform duration-200",
                      pathname.startsWith("/admin")
                        ? "scale-110"
                        : "group-hover/navlink:scale-110 group-hover/navlink:-translate-y-px",
                    )}
                  />
                  <span>Admin</span>
                </Link>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 min-[380px]:gap-1.5 sm:gap-2">
            {/* Notifications */}
            {showLoggedIn && <UserNotificationBell />}

            {/* Search, language and member shortcuts */}
            <HeaderTools />

            {/* Theme toggle with smooth celestial rotation morph (moves into menu below 400px) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={showDark ? "Switch to light mode" : "Switch to dark mode"}
              className="group/theme relative hidden min-[400px]:inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 transition-all duration-200 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:bg-sky-400/20 dark:hover:text-sky-300 hover:ring-1 hover:ring-sky-400/45 hover:scale-110 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_-4px_rgba(14,165,233,0.3)] active:scale-90"
            >
              <span className="relative size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/theme:rotate-12 group-hover/theme:scale-110">
                <Sun
                  className={cn(
                    "absolute inset-0 size-4 transition-all duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    showDark
                      ? "rotate-0 scale-100 opacity-100 text-amber-400"
                      : "-rotate-90 scale-0 opacity-0",
                  )}
                />
                <Moon
                  className={cn(
                    "absolute inset-0 size-4 transition-all duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    showDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100",
                  )}
                />
              </span>
            </button>

            {/* Appearance & Theme Management picker (moves into menu below 400px) */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Appearance & themes"
                  title="Appearance & themes"
                  className="hidden min-[400px]:inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 transition-all duration-200 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:bg-sky-400/20 dark:hover:text-sky-300 hover:ring-1 hover:ring-sky-400/45 hover:scale-105 active:scale-95 cursor-pointer"
                >
                  <Palette className="size-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-80 max-h-[75vh] overflow-y-auto rounded-2xl border-border bg-popover p-4 shadow-xl"
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                  <span className="text-sm font-bold text-foreground">Appearance</span>
                  {showLoggedIn && (
                    <Link
                      to="/profile"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Profile settings →
                    </Link>
                  )}
                </div>
                <AppearancePreference compact />
              </PopoverContent>
            </Popover>

            {/* Right: wallet / auth */}
            {!mounted ? (
              // Nobody knows yet whether you're signed in: hold the space, show neither state.
              <div aria-hidden="true" className="h-9 w-9 shrink-0 md:w-40" />
            ) : showLoggedIn && showUser ? (
              <Link to="/profile" className="flex shrink-0 items-center gap-2.5 group">
                <div className="hidden sm:flex shrink-0 flex-col items-end leading-tight">
                  {/* XP pill */}
                  <span className="s2e-nav-xp-pill inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-brand-gold/25 bg-brand-gold/10 px-2.5 py-0.5 text-[10px] font-bold text-brand-gold uppercase tracking-wide tabular-nums">
                    <Coins className="size-3 shrink-0 transition-transform duration-300 group-hover:rotate-12" />
                    {animatedXp.toLocaleString()} XP
                  </span>
                  <span className="mt-0.5 hidden 2xl:block max-w-[128px] truncate whitespace-nowrap text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    ≈ {displayEtb.toLocaleString()} ETB · {showUser.name}
                  </span>
                </div>
                {/* Narrow phones have no room for it; the bottom bar's Rewards badge shows the XP. */}
                <div className="hidden min-[430px]:flex sm:hidden shrink-0 flex-col items-end leading-tight">
                  <span className="s2e-nav-xp-pill inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-brand-gold/25 bg-brand-gold/10 px-2 py-0.5 text-[10px] font-bold text-brand-gold tabular-nums">
                    <Coins className="size-3 shrink-0 transition-transform duration-300 group-hover:rotate-12" />
                    {animatedXp.toLocaleString()}
                  </span>
                </div>
                {activeFrame ? (
                  <div className="shrink-0 flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-active:scale-95">
                    <ProfileFrameAvatar
                      initials={showUser.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                      avatarUrl={resolveMediaUrl(showUser.avatarUrl)}
                      frameId={activeFrame}
                      size="xs"
                      equipped
                    />
                  </div>
                ) : (
                  <div
                    className={cn(
                      "size-9 shrink-0 rounded-full bg-gradient-to-br from-brand-navy to-brand-gold ring-2 ring-offset-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-active:scale-95 grid place-items-center text-white font-serif font-bold text-sm overflow-hidden",
                      glow ? cn(glow.ring, glow.shadow) : DEFAULT_AVATAR_RING,
                    )}
                  >
                    {resolveMediaUrl(showUser.avatarUrl) ? (
                      <img
                        src={resolveMediaUrl(showUser.avatarUrl)}
                        alt={showUser.name}
                        className="size-full object-cover"
                      />
                    ) : (
                      <DefaultStudentAvatar
                        initials={showUser.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                        className="size-full"
                      />
                    )}
                  </div>
                )}
              </Link>
            ) : (
              <>
                <div className="hidden items-center gap-2 sm:gap-3 md:flex">
                  <Link
                    to="/login"
                    search={{ redirect: undefined, ref: undefined }}
                    className="whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-300 transition-colors active:scale-95"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    search={{ ref: undefined, redirect: undefined }}
                    className="s2e-nav-cta relative overflow-hidden whitespace-nowrap rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3.5 py-2 sm:px-4 text-sm font-semibold text-white hover:brightness-110 hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-200 shadow-sm shadow-sky-500/25"
                  >
                    <span
                      aria-hidden="true"
                      className="s2e-nav-sheen pointer-events-none absolute inset-0"
                    />
                    <span className="relative z-10">Get started</span>
                  </Link>
                </div>
                {/* Mobile: the top-left hamburger opens the drawer, which already has Sign in / Get started */}
                <Link
                  to="/register"
                  search={{ ref: undefined, redirect: undefined }}
                  className="s2e-nav-cta relative overflow-hidden whitespace-nowrap rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:brightness-110 active:scale-[0.96] transition-all duration-200 shadow-sm shadow-sky-500/20 sm:px-3 sm:py-2 sm:text-sm md:hidden"
                >
                  <span
                    aria-hidden="true"
                    className="s2e-nav-sheen pointer-events-none absolute inset-0"
                  />
                  <span className="relative z-10">Get started</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Hairline scroll-progress beam along bottom navbar edge */}
        <span
          aria-hidden="true"
          className="s2e-nav-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500"
          style={{
            transform: `scaleX(${scrollState.progress})`,
            opacity: scrollState.progress > 0.01 ? 0.92 : 0,
          }}
        />
      </nav>
      <ThemeHeaderDecor />

      {/* Mobile drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[min(100vw-2rem,320px)] overflow-y-auto p-0">
          <SheetHeader className="border-b border-slate-100 p-4 text-left">
            <div className="flex items-center justify-between">
              <SheetTitle className="font-serif text-brand-navy">Study2Earn</SheetTitle>
              <Button variant="ghost" size="icon" onClick={closeMobile} aria-label="Close menu">
                <X className="size-4" />
              </Button>
            </div>
            <SheetDescription className="sr-only">Main navigation</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-1 p-3">
            {navItems.map((item, idx) => (
              <NavLink
                key={item.to}
                item={item}
                pathname={pathname}
                loggedIn={showLoggedIn}
                onNavigate={closeMobile}
                index={idx}
              />
            ))}
            <DrawerExtras onNavigate={closeMobile} />
            {/* Below 400px, keep theme and dark-mode controls reachable inside the drawer */}
            <div className="mt-2 space-y-2 border-t border-slate-100 pt-3 min-[400px]:hidden dark:border-slate-800">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-brand-navy dark:text-slate-300 dark:hover:bg-slate-800/70"
              >
                {showDark ? (
                  <Sun className="size-4 shrink-0 text-amber-400" />
                ) : (
                  <Moon className="size-4 shrink-0" />
                )}
                <span className="flex-1">
                  {showDark ? "Switch to light mode" : "Switch to dark mode"}
                </span>
              </button>
              <details className="rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50">
                <summary className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                  <Palette className="size-4 shrink-0" />
                  <span className="flex-1">Appearance &amp; themes</span>
                </summary>
                <div className="border-t border-slate-200/80 p-3 dark:border-slate-800">
                  <AppearancePreference compact />
                </div>
              </details>
            </div>
            {showAdmin && (
              <Link
                to="/admin"
                style={{ "--s2e-nav-idx": navItems.length + 1 } as CSSProperties}
                className={cn(
                  "s2e-nav-drawer-item flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 hover:translate-x-1",
                  pathname.startsWith("/admin")
                    ? "bg-brand-navy text-white font-semibold shadow-sm shadow-brand-navy/20"
                    : "text-slate-600 hover:bg-slate-100 hover:text-brand-navy",
                )}
                onClick={closeMobile}
              >
                <Shield className="size-4 shrink-0" />
                <span className="flex-1">Admin</span>
              </Link>
            )}
            {!showLoggedIn && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                <Link
                  to="/login"
                  search={{ redirect: undefined, ref: undefined }}
                  className="block rounded-lg border border-slate-200 px-3 py-2.5 text-center text-sm font-semibold transition-colors hover:bg-slate-50"
                  onClick={closeMobile}
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  search={{ ref: undefined, redirect: undefined }}
                  className="block rounded-lg bg-brand-navy px-3 py-2.5 text-center text-sm font-semibold text-white shadow-sm shadow-brand-navy/20"
                  onClick={closeMobile}
                >
                  Get started
                </Link>
              </div>
            )}
            {showLoggedIn && showUser && (
              <div className="mt-4 rounded-xl bg-gradient-to-br from-brand-navy/5 to-brand-gold/5 border border-brand-gold/15 p-4">
                <div className="flex items-center gap-3 mb-3 pb-3 border-b border-slate-200/50">
                  <ProfileFrameAvatar
                    initials={showUser.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                    avatarUrl={resolveMediaUrl(showUser.avatarUrl)}
                    frameId={activeFrame}
                    size="xs"
                    equipped={!!activeFrame}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm text-brand-navy truncate">{showUser.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {showUser.university}
                      {showUser.department ? ` · ${showUser.department}` : ""}
                    </p>
                  </div>
                </div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Your wallet
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-brand-navy tabular-nums">
                  {animatedXp.toLocaleString()}{" "}
                  <span className="text-base text-brand-gold">XP</span>
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  ≈ {displayEtb.toLocaleString()} ETB withdrawable
                </p>
                <Link
                  to="/profile"
                  className="mt-3 block text-sm font-semibold text-brand-navy hover:underline"
                  onClick={closeMobile}
                >
                  View profile →
                </Link>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
      <MobileBottomNav />
    </>
  );
}

export function MobileBottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { loggedIn } = useAuth();
  const wallet = useWallet();
  const { config } = useActiveTheme();
  const hasTibeb = config.decorations.headerStrip.enabled && Boolean(TIBEB_FOR[config.motif]);

  // Hide on full-screen reader or active quiz runner to avoid UI conflicts
  if (
    pathname.startsWith("/library/read") ||
    (pathname.startsWith("/exams/") && pathname.split("/").length > 3)
  ) {
    return null;
  }

  const items = [
    {
      to: loggedIn ? "/dashboard" : "/",
      label: loggedIn ? "Dashboard" : "Home",
      icon: loggedIn ? LayoutDashboard : Sparkles,
      exact: true,
    },
    {
      to: "/library",
      label: "Library",
      icon: BookOpen,
      exact: false,
    },
    {
      to: "/ai-study",
      label: "AI Study",
      icon: Zap,
      exact: false,
      badge: "AI",
    },
    {
      to: "/exams",
      label: "Exams",
      icon: ClipboardList,
      exact: false,
    },
    {
      to: "/rewards",
      label: "Rewards",
      icon: Coins,
      exact: false,
      badge: loggedIn && wallet.balance > 0 ? formatCompact(wallet.balance) : undefined,
    },
  ];

  const activeIndex = items.findIndex((item) =>
    item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/"),
  );

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-border bg-[color:var(--s2e-nav-bg,var(--card))]/95 backdrop-blur-xl shadow-[0_-4px_24px_rgba(0,0,0,0.08)] pb-[max(env(safe-area-inset-bottom),0.35rem)]"
    >
      {hasTibeb && (
        <div className="flex h-[2px] w-full" aria-hidden="true">
          <span className="w-[44%]" style={{ backgroundColor: "var(--s2e-tibeb-1)" }} />
          <span className="w-[24%]" style={{ backgroundColor: "var(--s2e-tibeb-2)" }} />
          <span className="w-[32%]" style={{ backgroundColor: "var(--s2e-tibeb-3)" }} />
        </div>
      )}
      <div className="relative grid grid-cols-5 h-14 items-center px-1">
        {activeIndex >= 0 && (
          <div
            aria-hidden="true"
            className="s2e-mobile-dock-pill pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/5)] px-1"
            style={{ transform: `translate3d(${activeIndex * 100}%, 0, 0)` }}
          >
            <div className="relative h-full w-full rounded-xl bg-primary/10 dark:bg-primary/15">
              <span className="absolute -top-1 inset-x-3 h-[2.5px] rounded-full bg-primary shadow-[0_2px_8px_var(--primary)]" />
            </div>
          </div>
        )}
        {items.map((item, idx) => {
          const active = idx === activeIndex;
          const Icon = item.icon;

          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "relative z-10 flex flex-col items-center justify-center h-full py-1 transition-all duration-200 active:scale-90 text-center group",
                active ? "text-primary font-bold" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <div className="relative">
                <Icon
                  className={cn(
                    "size-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    active && "scale-110 -translate-y-0.5",
                  )}
                />
                {item.badge && (
                  <span className="absolute -top-1.5 -right-3 rounded-full bg-brand-gold px-1 py-px text-[9px] font-bold leading-none text-slate-950 tabular-nums shadow-xs">
                    {item.badge}
                  </span>
                )}
              </div>
              <span
                className={cn(
                  "text-[10px] tracking-tight mt-0.5 transition-opacity duration-200",
                  active ? "opacity-100" : "opacity-80",
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white shadow-lg text-slate-500 transition hover:bg-brand-navy hover:text-white hover:border-brand-navy focus-visible:outline-brand-gold"
    >
      <svg viewBox="0 0 16 16" fill="none" className="size-4" aria-hidden>
        <path
          d="M8 12V4M4 8l4-4 4 4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

// Statements that are true of the app itself: no live figures, rankings or named students.
const FOOTER_TELEMETRY_ITEMS = [
  { icon: "📘", text: "16 freshman courses, each with chapter practice exams" },
  { icon: "🎓", text: "Exit exam practice sets for 6 degree programmes" },
  { icon: "📝", text: "Practice questions only, not official Ministry of Education exam papers" },
  { icon: "⚡", text: "10 XP = 1 ETB • Cash out from 50 ETB to a bank, Telebirr or Binance USDT" },
  { icon: "📚", text: "Earn XP for active reading time in the Library" },
  { icon: "🤖", text: "AI Study turns your own files into notes, flashcards and quizzes" },
];

export function SiteFooter() {
  const rates = useLiveRates();
  const [eatTime, setEatTime] = useState("");
  const [xpClaimed, setXpClaimed] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      setEatTime(
        new Date().toLocaleTimeString("en-US", {
          timeZone: "Africa/Addis_Ababa",
          hour12: false,
        }),
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleScholarClick = () => {
    if (!xpClaimed) {
      setXpClaimed(true);
      toast.success("🎓 Hello, scholar!", {
        description: "Keep studying and mastering your exit exam curriculum.",
        icon: "✨",
      });
      setTimeout(() => setXpClaimed(false), 3000);
    }
  };

  return (
    <footer className="relative w-full bg-gradient-to-b from-white via-sky-50/75 to-blue-100/70 dark:from-[color:var(--s2e-night-bar,#070c18)] dark:via-[color:var(--s2e-night-1,#090e1a)] dark:to-[color:var(--s2e-night-deep,#060a14)] text-slate-600 dark:text-slate-300 font-sans antialiased border-t border-sky-200/80 dark:border-slate-800/90 transition-colors pb-20 md:pb-0 overflow-hidden">
      <ThemeFooterDecor />
      {/* ── Smart Moving Laser Beam across Top Edge ── */}
      <div className="relative w-full h-[2px] overflow-hidden bg-gradient-to-r from-sky-200/40 via-blue-300/60 to-sky-200/40 dark:from-transparent dark:via-slate-800 dark:to-transparent">
        <div className="absolute top-0 h-full w-56 bg-gradient-to-r from-transparent via-sky-500 to-transparent animate-footer-beam" />
      </div>

      {/* ── Live Ethiopian Academic Telemetry Marquee ── */}
      <div className="w-full bg-sky-50/90 dark:bg-[color:var(--s2e-night-bar,#070b15)] border-b border-sky-200/70 dark:border-slate-800/80 overflow-hidden py-2 select-none">
        <div className="max-w-7xl 2xl:max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center">
          <div className="shrink-0 pr-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 border-r border-sky-200 dark:border-white/10 z-10 bg-sky-50/95 dark:bg-[color:var(--s2e-night-bar,#070b15)]">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <span className="hidden sm:inline">Live Pulse</span>
          </div>

          <div className="overflow-hidden min-w-0 flex-1 relative ml-3">
            <div className="animate-footer-marquee flex items-center gap-8 text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
              {FOOTER_TELEMETRY_ITEMS.concat(FOOTER_TELEMETRY_ITEMS).map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-2 hover:text-sky-800 dark:hover:text-white transition-colors cursor-default"
                >
                  <span className="text-xs">{item.icon}</span>
                  <span className="font-medium">{rates.text(item.text)}</span>
                  <span className="text-sky-300 dark:text-slate-700 text-xs">✦</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Structured Multi-Column Footer Body ── */}
      <div className="max-w-7xl 2xl:max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 pb-8 border-b border-sky-200/70 dark:border-slate-800/80">
          {/* Brand & Mission Column (4 cols) */}
          <div className="min-w-0 lg:col-span-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <Link to="/" className="inline-flex items-center gap-2 group">
                <div className="size-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 border border-white/20 grid place-items-center text-white font-serif font-black text-base shadow-sm shadow-sky-500/20 transition-transform group-hover:scale-105">
                  S
                </div>
                <span className="font-serif text-lg font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                  Study2Earn
                </span>
              </Link>

              <button
                type="button"
                onClick={handleScholarClick}
                className="relative group/scholar inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 hover:border-sky-400 transition-all hover:scale-105 cursor-pointer shadow-2xs"
                title="Say hello"
              >
                <div className="relative size-4 flex items-center justify-center">
                  <GraduationCap className="size-3.5 text-sky-600 dark:text-sky-400 animate-footer-float transition-transform group-hover/scholar:rotate-12" />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="absolute size-1 rounded-full bg-amber-400 animate-footer-orbit shadow-xs" />
                  </div>
                </div>
                <span className="text-[10px] font-bold text-sky-800 dark:text-sky-300">
                  {xpClaimed ? "Keep going! ⚡" : "For scholars"}
                </span>
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-footer-radar rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                </span>
              </button>
            </div>

            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
              Ethiopia&apos;s freshman &amp; MoE exit-exam study network. Read verified textbooks,
              practice timed CBT mock exams, master AI study sets, and cash out earned XP with 0%
              withdrawal fees.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Payouts Active · {rates.rate} XP = 1 ETB
              </span>
              <a
                href="https://t.me/Study2EarnEthiopia"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-sky-800 dark:text-slate-200 hover:border-sky-400 hover:bg-sky-50 dark:hover:bg-slate-800 transition"
                aria-label="Telegram channel"
              >
                <Send className="size-3 text-sky-500" />
                <span>Telegram</span>
              </a>
              <PwaInstallButton className="h-7 min-h-[28px] rounded-full border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors" />
            </div>
          </div>

          {/* 3 Organized Navigation Columns (5 cols) */}
          <div className="min-w-0 lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 gap-6">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-3">
                Study &amp; Prep
              </h3>
              <ul className="space-y-2 text-xs">
                {[
                  { to: "/dashboard" as const, label: "Dashboard" },
                  { to: "/library" as const, label: "MoE Library" },
                  {
                    to: "/exams" as const,
                    label: "Mock Exams",
                    badge: "CBT",
                    badgeClass:
                      "bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30",
                  },
                  { to: "/exams/mistakes" as const, label: "Mistakes Bank" },
                  {
                    to: "/ai-study" as const,
                    label: "AI Study",
                    badge: "AI",
                    badgeClass:
                      "bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30",
                  },
                ].map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-300 transition-colors font-medium"
                    >
                      <span>{item.label}</span>
                      {item.badge && (
                        <span
                          className={cn(
                            "rounded border px-1 py-px text-[9px] font-bold",
                            item.badgeClass,
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-3">
                Earn &amp; Honors
              </h3>
              <ul className="space-y-2 text-xs">
                {[
                  {
                    to: "/blog" as const,
                    label: "Blog & Past Papers",
                    badge: "NEW",
                    badgeClass:
                      "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30",
                  },
                  { to: "/rewards" as const, label: "Rewards & Cashout" },
                  { to: "/leaderboard" as const, label: "National League" },
                  { to: "/profile" as const, label: "Scholar Profile" },
                ].map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-300 transition-colors font-medium"
                    >
                      <span>{item.label}</span>
                      {item.badge && (
                        <span
                          className={cn(
                            "rounded border px-1 py-px text-[9px] font-bold",
                            item.badgeClass,
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-3">
                Support &amp; Trust
              </h3>
              <ul className="space-y-2 text-xs">
                {[
                  { to: "/help" as const, label: "Help Center" },
                  {
                    to: "/contact" as const,
                    label: "Contact & Promote",
                    badge: "ADS",
                    badgeClass:
                      "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30",
                  },
                  { to: "/terms" as const, label: "Terms of Service" },
                  { to: "/privacy" as const, label: "Privacy Policy" },
                ].map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-300 transition-colors font-medium"
                    >
                      <span>{item.label}</span>
                      {item.badge && (
                        <span
                          className={cn(
                            "rounded border px-1 py-px text-[9px] font-bold",
                            item.badgeClass,
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right Highlight Card: Live Clock & Payout Rails (3 cols) */}
          <div className="min-w-0 lg:col-span-3">
            <div className="rounded-2xl border border-sky-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  Addis Ababa (EAT)
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {eatTime || "12:00:00"}
                </span>
              </div>

              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Supported Withdrawal Rails
                </p>
                <div className="flex flex-wrap gap-1">
                  {["Telebirr", "CBE", "Awash", "Dashen", "BoA", "USDT"].map((rail) => (
                    <span
                      key={rail}
                      className="rounded-md bg-sky-50 dark:bg-slate-800 border border-sky-200/70 dark:border-slate-700 px-2 py-0.5 text-[10px] font-bold text-sky-900 dark:text-slate-200"
                    >
                      {rail}
                    </span>
                  ))}
                </div>
              </div>

              <Link
                to="/exams"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 transition"
              >
                <ClipboardList className="size-3.5" />
                <span>Take a Mock Exam</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Back to Top Row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              © 2026 Study2Earn Ethiopia
            </span>
            <span className="text-sky-300 dark:text-slate-700 hidden sm:inline">•</span>
            <span>Exit Exam practice &amp; study certificates</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="size-3.5" /> 0% Cashout Fee
            </span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Back to top"
            >
              <ArrowUp className="size-3" />
              <span>Top</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

export { BookCover } from "@/components/book-cover";
