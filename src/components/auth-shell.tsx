import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  FlaskConical,
  Gift,
  Globe,
  GraduationCap,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Mail,
  Moon,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Zap,
} from "lucide-react";
import React, { useEffect, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import ethiopianLibraryImg from "@/assets/ethiopian-campus-library.jpg";
import { BankLogo } from "@/components/bank-logo";
import { useAnimatedNumber, useFluidSurface } from "@/components/dashboard/use-fluid-surface";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { GoogleAuthModal, type GoogleAccountInfo } from "@/components/google-auth-modal";
import { GoogleLogo } from "@/components/google-logo";
import { UsdtLogo } from "@/components/usdt-logo";
import { useAuth } from "@/hooks/use-auth";
import { useReferralControl } from "@/hooks/use-referral-control";
import { useTheme } from "@/hooks/use-theme";
import { forgotPasswordFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import type { StudyTrack } from "@/lib/auth-data";
import { getRedirectContext } from "@/lib/auth-redirect";
import { getRememberedEmail, setRememberedEmail } from "@/lib/auth-store";
import { ethiopianBanks, getBankById } from "@/lib/ethiopian-banks";
import { leaderboard } from "@/lib/mock-data";
import { linkServerLogin } from "@/lib/platform/legacy-bridge";
import { cn } from "@/lib/utils";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const AUTH_PAYOUT_FEED = [
  {
    bankId: "cbe",
    destination: "CBE Account",
    amount: "250 ETB",
    student: "Abebe B. · AAU",
    time: "Just now",
  },
  {
    bankId: "telebirr",
    destination: "Telebirr Instant",
    amount: "480 ETB",
    student: "Selamawit T. · ASTU",
    time: "1m ago",
  },
  {
    bankId: "awash",
    destination: "Awash Bank",
    amount: "350 ETB",
    student: "Kidus Y. · Jimma",
    time: "3m ago",
  },
  {
    bankId: "dashen",
    destination: "Dashen Bank",
    amount: "600 ETB",
    student: "Bethlehem H. · BDU",
    time: "5m ago",
  },
  {
    bankId: "usdt",
    destination: "Binance USDT",
    amount: "15 USDT",
    student: "Dawit M. · Hawassa",
    time: "7m ago",
  },
] as const;

const CAMPUS_PULSE_FEED = [
  {
    student: "Kidus Y.",
    uni: "Addis Ababa University",
    detail: "Scored 92% on Phys 1011 Mock",
    badge: "+185 XP",
  },
  {
    student: "Bethlehem H.",
    uni: "ASTU Adama",
    detail: "Withdrew 575 ETB via Awash (0% Fee)",
    badge: "575 ETB Paid",
  },
  {
    student: "Hanna D.",
    uni: "Bahir Dar University",
    detail: "Finished MoE Biology Ch. 4",
    badge: "+200 XP",
  },
  {
    student: "Selamawit T.",
    uni: "AAU 4 Kilo",
    detail: "14-Day Exit Exam Study Streak",
    badge: "+250 XP",
  },
] as const;

const BANK_STRIP = ethiopianBanks.slice(0, 6);

const ETHIOPIAN_UNIVERSITIES = [
  "Addis Ababa University (AAU)",
  "Addis Ababa Science and Technology University (AASTU)",
  "Bahir Dar University (BDU)",
  "Jimma University (JU)",
  "Hawassa University (HU)",
  "Mekelle University (MU)",
  "Gondar University (University of Gondar)",
  "Haramaya University",
  "Arba Minch University",
  "Adama Science and Technology University (ASTU)",
  "Dire Dawa University",
  "Wollo University",
  "Debre Markos University",
  "Wolkite University",
  "Aksum University",
  "Dilla University",
  "Ambo University",
  "Wollega University",
  "Debre Berhan University",
  "Bule Hora University",
  "Assosa University",
  "Gambella University",
  "Woldia University",
  "Injibara University",
  "Mettu University",
  "Mizan-Tepi University",
  "Semera University",
  "Kebri Dehar University",
];

function BrandCrest({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5 focus:outline-none">
      <div
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 font-serif font-bold text-white shadow-md shadow-sky-500/30 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3",
          compact ? "size-8 text-base" : "size-9.5 text-lg",
        )}
      >
        <span aria-hidden="true" className="s2e-nav-sheen pointer-events-none absolute inset-0" />
        <span className="relative z-10">S</span>
      </div>
      <div>
        <span
          className={cn(
            "block font-serif font-bold tracking-tight text-slate-900 dark:text-white leading-none transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-300",
            compact ? "text-base" : "text-xl",
          )}
        >
          Study<span className="text-brand-gold">2</span>Earn
        </span>
        <span className="mt-0.5 block text-[9.5px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          Ethiopia · MoE Exit Prep
        </span>
      </div>
    </Link>
  );
}

/**
 * 2029 Spatial Hero Deck synced with Study2Earn's homepage product showcase & liquid-glass motion.
 * Combines 3D damped tilt (`useFluidSurface`), orbiting scholar + accuracy satellites, framed Ethiopian
 * university library visual, rotating CBE/Telebirr/Awash/Dashen/USDT live payouts, and bank rail strip.
 */
function SpatialHeroShowcase({
  payoutIndex,
  onSelectPayout,
}: {
  payoutIndex: number;
  onSelectPayout: (idx: number) => void;
}) {
  const { ref, surfaceHandlers } = useFluidSurface<HTMLDivElement>({
    maxTilt: 3.4,
    damping: 10,
  });
  const animatedXp = useAnimatedNumber(1240, 860);
  const animatedEtb = useAnimatedNumber(155, 860);
  const activePayout = AUTH_PAYOUT_FEED[payoutIndex];
  const activeBank = activePayout.bankId === "usdt" ? undefined : getBankById(activePayout.bankId);

  return (
    <div
      className="s2e-fluid-enter relative space-y-4"
      style={{ "--s2e-stagger": 2 } as CSSProperties}
    >
      {/* Interactive 3D Showcase Frame */}
      <div className="s2e-fluid-stage relative">
        {/* Ambient multi-spectrum illumination halo behind 3D deck */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-4 rounded-[32px] bg-gradient-to-tr from-brand-gold/20 via-sky-500/18 to-emerald-500/20 blur-2xl opacity-75 dark:opacity-50"
        />

        {/* Floating Top-Left Satellite Pill: Live Scholar XP */}
        <div className="s2e-auth-float-a pointer-events-none absolute -left-3 -top-4 z-30 hidden xl:flex items-center gap-2.5 rounded-2xl border border-white/95 bg-white/92 px-3 py-2 shadow-[0_14px_32px_-8px_rgba(15,23,42,0.18)] backdrop-blur-xl ring-1 ring-slate-900/5 dark:border-slate-700/90 dark:bg-slate-900/92 dark:ring-white/10">
          <ProfileFrameAvatar initials="AB" frameId="exam-master" size="xs" equipped />
          <div className="leading-tight">
            <p className="text-[11px] font-bold text-slate-900 dark:text-white">Abebe B. · AAU</p>
            <p className="font-mono text-[10.5px] font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
              {animatedXp.toLocaleString()} XP{" "}
              <span className="text-slate-400 font-normal">≈ {animatedEtb} ETB</span>
            </p>
          </div>
        </div>

        {/* Floating Top-Right Satellite Pill: Readiness & Streak */}
        <div className="s2e-auth-float-b pointer-events-none absolute -right-3 top-6 z-30 hidden xl:flex items-center gap-2 rounded-2xl border border-white/95 bg-white/92 px-3 py-2 shadow-[0_14px_32px_-8px_rgba(15,23,42,0.18)] backdrop-blur-xl ring-1 ring-slate-900/5 dark:border-slate-700/90 dark:bg-slate-900/92 dark:ring-white/10">
          <span className="grid size-7 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
            <Flame className="size-4 fill-amber-400 text-amber-500" />
          </span>
          <div className="leading-tight">
            <p className="text-[11px] font-bold text-slate-900 dark:text-white">14-Day Streak</p>
            <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              94.2% Mock Mastery
            </p>
          </div>
        </div>

        {/* Main 3D Tilt Liquid Card */}
        <div
          ref={ref}
          {...surfaceHandlers}
          style={{ "--s2e-card-glow": "#0ea5e9" } as CSSProperties}
          className="s2e-fluid-card group relative overflow-hidden rounded-3xl border border-white/95 bg-white/95 shadow-[0_24px_60px_-14px_rgba(15,23,42,0.16)] ring-1 ring-slate-900/8 dark:border-slate-800/90 dark:bg-slate-900/92 dark:ring-white/10"
        >
          {/* Cursor spotlight rim, internal glare & water ripple */}
          <span aria-hidden="true" className="s2e-fluid-border-glow absolute inset-0 z-30" />
          <span
            aria-hidden="true"
            className="s2e-fluid-glare pointer-events-none absolute inset-0 z-20"
          />
          <span aria-hidden="true" className="s2e-fluid-ripple pointer-events-none absolute z-20" />

          {/* Signature Ethiopian Tricolor Top Ribbon matching index.tsx hero */}
          <div
            aria-hidden="true"
            className="s2e-water-bar relative z-30 h-1.5 w-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
          />

          {/* Framed Ethiopian Campus Library Viewport */}
          <div className="relative aspect-[16/9] w-full overflow-hidden">
            <img
              src={ethiopianLibraryImg}
              alt="Ethiopian university library desk with open textbooks and woven Habesha bookmark"
              className="s2e-auth-ken-burns size-full object-cover object-[52%_38%] select-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-slate-950/15"
            />

            {/* Floating Live Settlement Voucher (mirrors Study2Earn homepage hero) */}
            <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-white/90 bg-white/95 p-3 shadow-2xl backdrop-blur-xl ring-1 ring-slate-900/8 dark:border-slate-700/80 dark:bg-slate-900/94 dark:ring-white/10">
              <div className="flex items-center justify-between gap-2.5">
                <div
                  key={activePayout.bankId}
                  className="s2e-auth-ticker-enter flex min-w-0 flex-1 items-center gap-2.5"
                >
                  <div className="relative shrink-0">
                    {activePayout.bankId === "usdt" ? (
                      <UsdtLogo size="sm" className="size-10 rounded-xl shadow-xs" />
                    ) : activeBank ? (
                      <BankLogo
                        bank={activeBank}
                        size="sm"
                        className="size-10 rounded-xl border border-slate-200/90 bg-[#ffffff] p-1 shadow-xs hover:scale-100 dark:border-slate-700 dark:bg-[#ffffff]"
                      />
                    ) : null}
                    <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-slate-900">
                      <CheckCircle2 className="size-2.5 stroke-[3]" />
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="relative flex size-1.5">
                        <span className="s2e-live-beacon absolute inline-flex size-full rounded-full bg-emerald-500 opacity-75" />
                        <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
                      </span>
                      <p className="truncate text-[9.5px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Verified Settlement · {activePayout.time}
                      </p>
                    </div>
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                        {activePayout.amount}
                      </span>{" "}
                      <span className="font-normal text-slate-500 dark:text-slate-400">to</span>{" "}
                      {activePayout.destination}
                    </p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {activePayout.student} · 0% Withdrawal Fee
                    </p>
                  </div>
                </div>

                <span className="hidden sm:inline-flex shrink-0 items-center rounded-lg border border-amber-300/60 bg-amber-50 px-2 py-1 font-mono text-[10px] font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                  8 XP = 1 ETB
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Payout Bank Selector Strip */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/85 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {BANK_STRIP.map((bank) => {
                const isActive = activePayout.bankId === bank.id;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => {
                      const found = AUTH_PAYOUT_FEED.findIndex((p) => p.bankId === bank.id);
                      if (found >= 0) onSelectPayout(found);
                    }}
                    title={`${bank.name} (${bank.short})`}
                    className={cn(
                      "rounded-lg border px-1.5 py-0.5 transition-all duration-200 cursor-pointer",
                      isActive
                        ? "border-sky-400 bg-white shadow-sm ring-2 ring-sky-500/20 -translate-y-0.5 dark:border-sky-400 dark:bg-[#ffffff]"
                        : "border-slate-200/80 bg-[#ffffff] opacity-75 hover:opacity-100 hover:-translate-y-0.5 dark:border-slate-700",
                    )}
                  >
                    <BankLogo
                      bank={bank}
                      size="sm"
                      className="h-4.5 w-7 border-0 bg-transparent p-0 shadow-none hover:scale-100 dark:bg-transparent"
                    />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onSelectPayout(4)}
                title="Binance USDT"
                className={cn(
                  "rounded-lg border p-0.5 transition-all duration-200 cursor-pointer",
                  activePayout.bankId === "usdt"
                    ? "border-amber-400 ring-2 ring-amber-400/25 -translate-y-0.5"
                    : "border-transparent opacity-80 hover:opacity-100 hover:-translate-y-0.5",
                )}
              >
                <UsdtLogo size="xs" className="size-5 rounded-md shadow-none hover:scale-100" />
              </button>
            </div>

            <div
              className="flex shrink-0 items-center gap-1"
              role="tablist"
              aria-label="Payout rails"
            >
              {AUTH_PAYOUT_FEED.map((item, idx) => (
                <button
                  key={item.bankId}
                  type="button"
                  role="tab"
                  aria-selected={idx === payoutIndex}
                  aria-label={`Preview ${item.destination} settlement`}
                  onClick={() => onSelectPayout(idx)}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300 cursor-pointer",
                    idx === payoutIndex
                      ? "w-4 bg-gradient-to-r from-sky-500 to-blue-600"
                      : "w-1.5 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700",
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Liquid Readiness Bar + Metric Pills */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="s2e-3d-pill rounded-2xl border border-white/95 bg-white/88 p-2.5 text-center shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
          <p className="font-serif text-base font-extrabold text-slate-900 dark:text-white">
            12,500+
          </p>
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            MoE Questions
          </p>
        </div>
        <div className="s2e-3d-pill rounded-2xl border border-white/95 bg-white/88 p-2.5 text-center shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
          <p className="font-serif text-base font-extrabold text-sky-600 dark:text-sky-400">
            15+ Banks
          </p>
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            &amp; Binance USDT
          </p>
        </div>
        <div className="s2e-3d-pill rounded-2xl border border-white/95 bg-white/88 p-2.5 text-center shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
          <p className="font-serif text-base font-extrabold text-emerald-600 dark:text-emerald-400">
            100% Free
          </p>
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            0% Cashout Fee
          </p>
        </div>
      </div>
    </div>
  );
}

export function AuthShell({
  mode,
  referralCode,
  redirectTo,
}: {
  mode: "login" | "register";
  referralCode?: string;
  redirectTo?: string;
}) {
  const isLogin = mode === "login";
  const navigate = useNavigate();
  const router = useRouter();
  const { signIn, signInWithGoogle, authenticate } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const redirectContext = getRedirectContext(redirectTo);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const showDark = mounted && isDark;

  const [payoutIndex, setPayoutIndex] = useState(0);
  const [campusIdx, setCampusIdx] = useState(0);
  useEffect(() => {
    const payoutTimer = setInterval(() => {
      setPayoutIndex((prev) => (prev + 1) % AUTH_PAYOUT_FEED.length);
    }, 3600);
    const campusTimer = setInterval(() => {
      setCampusIdx((prev) => (prev + 1) % CAMPUS_PULSE_FEED.length);
    }, 4400);
    return () => {
      clearInterval(payoutTimer);
      clearInterval(campusTimer);
    };
  }, []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [forgotView, setForgotView] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSentInfo, setForgotSentInfo] = useState<{
    message: string;
    devLink?: string;
  } | null>(null);

  useEffect(() => {
    setForgotView(false);
    setForgotError(null);
    setForgotSentInfo(null);
    setFormError(null);
    setAuthSuccess(false);
    setSubmitting(false);
  }, [mode]);

  useEffect(() => {
    const remembered = getRememberedEmail();
    if (remembered) {
      setEmail(remembered);
      setRememberMe(true);
    }
  }, []);

  const navigateToDestination = () => {
    const destination =
      redirectTo &&
      redirectTo.startsWith("/") &&
      !redirectTo.startsWith("//") &&
      !redirectTo.startsWith("/login") &&
      !redirectTo.startsWith("/register")
        ? redirectTo
        : "/dashboard";

    setTimeout(() => {
      if (destination === "/dashboard") {
        void navigate({ to: "/dashboard" });
      } else {
        router.history.push(destination);
      }
    }, 240);
  };

  const handleGoogleAccountSelect = (acc: GoogleAccountInfo) => {
    setGoogleLoading(true);
    try {
      const res = signInWithGoogle({
        email: acc.email,
        name: acc.name,
        university: acc.university,
        avatarUrl: acc.avatarUrl,
        referralCode,
      });

      setAuthSuccess(true);
      if (res.isNewAccount) {
        toast.success(`Welcome to Study2Earn, ${res.user.name}!`, {
          description: "Google account connected with +50 welcome XP.",
          icon: "🎉",
        });
      } else {
        toast.success(
          redirectContext
            ? `Welcome back, ${res.user.name} — opening ${redirectContext.label}`
            : `Welcome back, ${res.user.name}!`,
          {
            description: "Signed in with Google.",
            icon: "✨",
          },
        );
      }
      navigateToDestination();
    } finally {
      setGoogleLoading(false);
    }
  };

  const emailError =
    emailTouched && email.length > 0 && !EMAIL_REGEX.test(email)
      ? "Enter a valid email address"
      : undefined;
  const passwordError =
    passwordTouched && password.length > 0 && password.length < 6
      ? "Password must be at least 6 characters"
      : undefined;

  const handleDemoLogin = () => {
    signIn();
    setAuthSuccess(true);
    toast.success(
      redirectContext ? `Welcome back — opening ${redirectContext.label}` : "Welcome back, Abebe!",
      {
        description: "Authenticated with student demo account (1,240 XP).",
        icon: "⚡",
      },
    );
    navigateToDestination();
  };

  const handleQuickLogin = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setEmailTouched(false);
    setPasswordTouched(false);
    setFormError(null);

    const res = authenticate(demoEmail, demoPass);
    if (res.success && res.user) {
      if (rememberMe) {
        setRememberedEmail(demoEmail);
      }
      setAuthSuccess(true);
      toast.success(`Welcome back, ${res.user.name}!`, {
        description: `Signed in to ${res.user.university || "Study2Earn"}.`,
        icon: "🎓",
      });
      navigateToDestination();
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting || authSuccess) return;

    setFormError(null);
    setEmailTouched(true);
    setPasswordTouched(true);

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      const msg = "Please enter a valid email address.";
      setFormError(msg);
      toast.error("Invalid email address", { description: msg });
      return;
    }
    if (password.length < 6) {
      const msg = "Password must be at least 6 characters.";
      setFormError(msg);
      toast.error("Invalid password", { description: msg });
      return;
    }

    setSubmitting(true);

    try {
      const res = authenticate(trimmedEmail, password);

      if (!res.success) {
        const serverUser = await linkServerLogin(trimmedEmail, password);
        if (serverUser) {
          if (rememberMe) setRememberedEmail(trimmedEmail);
          else setRememberedEmail("");
          setAuthSuccess(true);
          toast.success(`Welcome back, ${serverUser.name}!`, {
            description: "Ready to study and earn XP.",
            icon: "✨",
          });
          navigateToDestination();
          return;
        }

        setSubmitting(false);
        const msg = res.error || "Please verify your credentials and try again.";
        setFormError(msg);
        toast.error("Sign in failed", { description: msg });
        return;
      }

      if (rememberMe) {
        setRememberedEmail(trimmedEmail);
      } else {
        setRememberedEmail("");
      }

      setAuthSuccess(true);
      const userName = res.user?.name || "Student";
      if (res.isNewAccount) {
        toast.success(`Welcome to Study2Earn, ${userName}!`, {
          description: "Your student profile is active with +50 welcome XP.",
          icon: "🎉",
        });
      } else {
        toast.success(
          redirectContext
            ? `Welcome back, ${userName} — opening ${redirectContext.label}`
            : `Welcome back, ${userName}!`,
          {
            description: "Ready to study and earn XP.",
            icon: "✨",
          },
        );
      }

      navigateToDestination();
    } catch {
      setSubmitting(false);
      const msg = "An unexpected error occurred. Please try again.";
      setFormError(msg);
      toast.error("Unable to sign in", { description: msg });
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (forgotBusy) return;
    setForgotError(null);
    setForgotSentInfo(null);

    const clean = forgotEmail.trim();
    if (!EMAIL_REGEX.test(clean)) {
      setForgotError("Enter the email address associated with your account.");
      return;
    }

    setForgotBusy(true);
    try {
      const res = await unwrap(forgotPasswordFn({ data: { email: clean } }));
      setForgotSentInfo({
        message: res.devLink
          ? "Recovery link generated for development testing."
          : "If an account matches that email, a one-hour reset link has been sent to your inbox.",
        devLink: res.devLink,
      });
      toast.success("Password reset requested", {
        description: res.devLink
          ? "Development reset link is ready below."
          : "Check your email inbox for reset instructions.",
      });
    } catch (err) {
      setForgotError(errorMessage(err));
    } finally {
      setForgotBusy(false);
    }
  };

  const openForgotView = () => {
    setFormError(null);
    setForgotEmail(email.trim());
    setForgotError(null);
    setForgotSentInfo(null);
    setForgotView(true);
  };

  const topThree = leaderboard.slice(0, 3);
  const isLeaderboardRedirect = redirectContext?.path === "/leaderboard";
  const isRewardsRedirect = redirectContext?.path === "/rewards";
  const activeCampus = CAMPUS_PULSE_FEED[campusIdx];
  const compactPayout = AUTH_PAYOUT_FEED[payoutIndex];

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-clip bg-gradient-to-b from-white via-sky-50/85 to-blue-100/55 text-slate-900 dark:from-[#070d1a] dark:via-[#0b1528] dark:to-[#0d1d38] dark:text-slate-100">
      {/* Study2Earn Native Pattern + Drifting 2029 Liquid Aurora Canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-75 dark:opacity-35"
        style={{ backgroundImage: "var(--s2e-pattern)" }}
      />
      <div
        aria-hidden="true"
        className="s2e-auth-aurora pointer-events-none fixed -right-32 -top-32 size-[520px] rounded-full bg-gradient-to-br from-sky-300/25 via-blue-400/15 to-emerald-400/15 blur-3xl dark:from-sky-500/15 dark:to-blue-600/10"
      />
      <div
        aria-hidden="true"
        className="s2e-auth-aurora pointer-events-none fixed -bottom-32 -left-32 size-[460px] rounded-full bg-gradient-to-tr from-emerald-300/20 via-amber-300/15 to-sky-300/20 blur-3xl dark:from-emerald-500/10 dark:to-amber-500/10"
        style={{ animationDelay: "-8s" }}
      />

      {/* Unified Top Spatial Navigation Bar */}
      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 pt-3.5 pb-1.5 sm:px-6 lg:px-10 lg:pt-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <BrandCrest />

          <Link
            to="/"
            className="s2e-3d-pill group hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-2xs backdrop-blur-md hover:border-sky-300 hover:text-sky-700 dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-300 dark:hover:border-sky-500/40 dark:hover:text-sky-300"
          >
            <ArrowLeft className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
            <span>Back to home</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {/* Live Campus Pulse Strip (desktop) */}
          <div className="hidden xl:inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/90 px-3 py-1 text-[11px] shadow-2xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
            <span
              key={activeCampus.student}
              className="s2e-auth-ticker-enter flex items-center gap-1.5"
            >
              <strong className="font-semibold text-slate-800 dark:text-white">
                {activeCampus.student}
              </strong>
              <span className="text-slate-500 dark:text-slate-400">{activeCampus.detail}</span>
              <span className="font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300">
                {activeCampus.badge}
              </span>
            </span>
          </div>

          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-3 py-1 text-[11px] font-bold text-emerald-700 shadow-2xs backdrop-blur-md sm:inline-flex dark:border-emerald-700/40 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Landmark className="size-3" /> 8 XP = 1 ETB · 0% Fee
          </span>

          <Link
            to="/"
            aria-label="Back to home"
            className="s2e-3d-pill inline-flex size-8.5 items-center justify-center rounded-xl border border-slate-200/90 bg-white/90 text-slate-600 shadow-2xs backdrop-blur-md sm:hidden dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-300"
          >
            <ArrowLeft className="size-4" />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={showDark ? "Switch to light mode" : "Switch to dark mode"}
            className="group/theme inline-flex size-8.5 items-center justify-center rounded-xl border border-slate-200/90 bg-white/90 text-slate-600 shadow-2xs backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:text-sky-600 active:scale-95 dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-300 dark:hover:text-sky-300 cursor-pointer"
          >
            <span className="relative size-4 transition-transform duration-300 group-hover/theme:rotate-12">
              <Sun
                className={cn(
                  "absolute inset-0 size-4 transition-all duration-300",
                  showDark
                    ? "rotate-0 scale-100 opacity-100 text-amber-400"
                    : "-rotate-90 scale-0 opacity-0",
                )}
              />
              <Moon
                className={cn(
                  "absolute inset-0 size-4 transition-all duration-300",
                  showDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100",
                )}
              />
            </span>
          </button>
        </div>
      </header>

      {/* Main Unified Spatial Grid */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-3 sm:px-6 lg:px-10 lg:py-3">
        <div className="grid w-full items-center gap-7 lg:grid-cols-12 lg:gap-10 xl:gap-14">
          {/* ── Left Column: Spatial Showcase Deck & Brand Story ── */}
          <section className="hidden lg:block lg:col-span-6 space-y-4">
            <div
              className="s2e-fluid-enter space-y-2.5"
              style={{ "--s2e-stagger": 1 } as CSSProperties}
            >
              {/* Heritage & Blueprint Pill */}
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-sky-200/90 bg-white/95 p-1 pr-3.5 shadow-2xs backdrop-blur-md dark:border-sky-500/30 dark:bg-slate-900/85">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white">
                  <span className="relative flex size-1.5">
                    <span className="s2e-live-beacon absolute inline-flex size-full rounded-full bg-emerald-300 opacity-75" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
                  </span>
                  2017 E.C. MoE Blueprint
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-2.5 w-3.5 overflow-hidden rounded-[2px] ring-1 ring-black/10"
                  >
                    <span className="flex-1 bg-emerald-600" />
                    <span className="flex-1 bg-amber-400" />
                    <span className="flex-1 bg-rose-600" />
                  </span>
                  ተምረህ ሽልማት አግኝ! · Learn, Excel &amp; Earn
                </span>
              </div>

              {redirectContext ? (
                <>
                  <h2 className="font-serif text-4xl font-black leading-[1.08] tracking-tight text-slate-900 dark:text-white xl:text-[44px]">
                    {redirectContext.title}
                  </h2>
                  <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {redirectContext.subtitle}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="font-serif text-4xl font-black leading-[1.08] tracking-tight text-slate-900 dark:text-white xl:text-[44px]">
                    {forgotView ? (
                      <>
                        Recover Scholar Access.{" "}
                        <span className="block bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 bg-clip-text text-transparent italic dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200">
                          Resume Your Streak.
                        </span>
                      </>
                    ) : isLogin ? (
                      <>
                        Master Exit Exams.{" "}
                        <span className="block bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 bg-clip-text text-transparent italic dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200">
                          Earn Real Ethiopian Birr.
                        </span>
                      </>
                    ) : (
                      <>
                        Study With Precision.{" "}
                        <span className="block bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 bg-clip-text text-transparent italic dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200">
                          Claim +50 Welcome XP.
                        </span>
                      </>
                    )}
                  </h2>
                  <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Verified Ministry of Education textbooks, timed mock CBT exams, active recall AI
                    flashcards, and instant 0%-fee cashouts to Ethiopian banks or Binance USDT.
                  </p>
                </>
              )}
            </div>

            {redirectContext ? (
              <div className="space-y-4">
                {isLeaderboardRedirect && (
                  <div className="space-y-2 rounded-3xl border border-white/95 bg-white/92 p-5 shadow-lg backdrop-blur-xl ring-1 ring-slate-900/5 dark:border-slate-800 dark:bg-slate-900/90">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Top Scholars This Week
                    </p>
                    {topThree.map((st) => (
                      <div
                        key={st.rank}
                        className="flex items-center justify-between border-b border-slate-100 py-2 text-xs last:border-0 dark:border-slate-800"
                      >
                        <span className="font-semibold text-slate-900 dark:text-white">
                          #{st.rank} {st.name}
                        </span>
                        <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          {st.xp.toLocaleString()} XP
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {isRewardsRedirect && (
                  <div className="rounded-3xl border border-amber-300/60 bg-white/92 p-5 shadow-lg backdrop-blur-xl dark:border-amber-500/30 dark:bg-slate-900/90">
                    <div className="flex items-center justify-between">
                      <p className="font-serif text-2xl font-extrabold text-slate-900 dark:text-white">
                        8 XP = 1 ETB
                      </p>
                      <span className="rounded-full bg-emerald-500/15 px-3 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                        0% Fee
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                      Direct withdrawal to CBE, Telebirr, Awash, Dashen &amp; 12+ Ethiopian banks
                    </p>
                  </div>
                )}

                <ul className="space-y-2">
                  {redirectContext.perks.map((perk) => (
                    <li
                      key={perk}
                      className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <SpatialHeroShowcase payoutIndex={payoutIndex} onSelectPayout={setPayoutIndex} />
            )}

            {/* Trust Security Line */}
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Trusted by 14,800+ Ethiopian university scholars</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                <ShieldCheck className="size-3.5" /> Scrypt &amp; HttpOnly Protected
              </span>
            </div>
          </section>

          {/* ── Right Column: 2029 Tactile Glass Authentication Card ── */}
          <section className="mx-auto w-full max-w-[476px] space-y-4 lg:col-span-6 lg:max-w-[492px]">
            {/* Compact Mobile & Tablet Adapted Brand Banner (syncs with homepage hero) */}
            <div className="s2e-fluid-enter relative overflow-hidden rounded-2xl border border-white/90 bg-white/92 shadow-md backdrop-blur-xl ring-1 ring-slate-900/5 lg:hidden dark:border-slate-800 dark:bg-slate-900/90 dark:ring-white/10">
              <div
                aria-hidden="true"
                className="s2e-water-bar h-1 w-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
              />
              <div className="grid sm:grid-cols-[1fr_148px] sm:items-stretch">
                <div className="flex flex-col justify-between gap-2 p-3.5 sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-2 w-3 overflow-hidden rounded-[2px] ring-1 ring-black/10"
                      >
                        <span className="flex-1 bg-emerald-600" />
                        <span className="flex-1 bg-amber-400" />
                        <span className="flex-1 bg-rose-600" />
                      </span>
                      2017 E.C. MoE Prep
                    </span>
                    <span className="rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300">
                      +50 XP Free
                    </span>
                  </div>
                  <p className="hidden sm:block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Study MoE textbooks, simulate mocks &amp; cash out instant Birr.
                  </p>
                  <div
                    key={compactPayout.bankId}
                    className="s2e-auth-ticker-enter flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {compactPayout.amount}
                      </strong>{" "}
                      → {compactPayout.destination}
                    </span>
                    <span className="shrink-0 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      15+ Banks
                    </span>
                  </div>
                </div>
                <div className="relative hidden sm:block sm:h-[108px] overflow-hidden">
                  <img
                    src={ethiopianLibraryImg}
                    alt="Ethiopian university library desk"
                    className="size-full object-cover object-[58%_45%]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/80 via-transparent to-transparent dark:from-slate-900/80"
                  />
                </div>
              </div>
            </div>

            {/* Animated Magnetic Mode Switcher */}
            {!forgotView && (
              <div
                className="s2e-fluid-enter relative grid grid-cols-2 rounded-2xl border border-slate-200/90 bg-white/80 p-1 shadow-xs backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85"
                style={{ "--s2e-stagger": 1 } as CSSProperties}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 shadow-sm shadow-sky-500/25 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    isLogin ? "translate-x-0" : "translate-x-full",
                  )}
                />
                <Link
                  to="/login"
                  search={{ redirect: redirectTo, ref: referralCode }}
                  className={cn(
                    "relative z-10 rounded-xl py-2.5 text-center text-xs font-bold transition-colors duration-200",
                    isLogin
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
                  )}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  search={{ redirect: redirectTo, ref: referralCode }}
                  className={cn(
                    "relative z-10 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-center text-xs font-bold transition-colors duration-200",
                    !isLogin
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
                  )}
                >
                  <span>Create Account</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[9.5px] font-bold transition-colors",
                      !isLogin
                        ? "bg-white/20 text-amber-200"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
                    )}
                  >
                    +50 XP
                  </span>
                </Link>
              </div>
            )}

            {/* Elevated 2029 Frosted Glass Auth Card */}
            <div
              className="s2e-fluid-enter relative overflow-hidden rounded-[28px] border border-white/95 bg-white/94 p-6 shadow-[0_28px_72px_-18px_rgba(14,116,204,0.16)] ring-1 ring-slate-900/5 backdrop-blur-2xl transition-[box-shadow,border-color] duration-300 focus-within:ring-2 focus-within:ring-sky-500/25 sm:p-8 dark:border-slate-800/90 dark:bg-slate-900/92 dark:ring-white/10 dark:shadow-[0_32px_80px_-20px_rgba(0,0,0,0.72)]"
              style={{ "--s2e-stagger": 2 } as CSSProperties}
            >
              {/* Flowing Kinetic Water Bar Header Accent */}
              <span
                aria-hidden="true"
                className="s2e-water-bar pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sky-400 via-blue-500 to-amber-400"
              />

              {forgotView ? (
                /* ── FORGOT PASSWORD VIEW (Real Backend Request) ── */
                <div className="space-y-5 animate-in fade-in slide-in-from-bottom-1 duration-200">
                  <div className="space-y-1.5">
                    <div className="inline-flex size-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30">
                      <KeyRound className="size-5" />
                    </div>
                    <h1 className="pt-1 font-serif text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Reset your password
                    </h1>
                    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      Enter your registered email address and we&apos;ll prepare a one-hour recovery
                      link.
                    </p>
                  </div>

                  <form className="space-y-4" onSubmit={handleForgotSubmit}>
                    <AuthField
                      label="Account email"
                      name="forgot-email"
                      type="email"
                      placeholder="you@university.edu.et"
                      icon={Mail}
                      autoComplete="email"
                      autoFocus
                      required
                      value={forgotEmail}
                      onChange={setForgotEmail}
                    />

                    {forgotError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 animate-in fade-in duration-150 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{forgotError}</span>
                      </div>
                    )}

                    {forgotSentInfo && (
                      <div
                        role="status"
                        className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-3 text-xs text-emerald-800 animate-in fade-in duration-200 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200"
                      >
                        <div className="flex items-start gap-2 font-medium">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{forgotSentInfo.message}</span>
                        </div>
                        {forgotSentInfo.devLink && (
                          <a
                            href={forgotSentInfo.devLink}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700"
                          >
                            <span>Open Reset Password Page</span>
                            <ArrowRight className="size-3" />
                          </a>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={forgotBusy}
                      className="s2e-nav-cta relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-sky-500/25 transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.99] disabled:opacity-70 cursor-pointer"
                    >
                      <span
                        aria-hidden="true"
                        className="s2e-nav-sheen pointer-events-none absolute inset-0"
                      />
                      <span className="relative z-10 inline-flex items-center gap-2">
                        {forgotBusy ? (
                          <>
                            <Loader2 className="size-4 animate-spin" />
                            <span>Sending recovery link…</span>
                          </>
                        ) : (
                          <>
                            <span>Send reset link</span>
                            <ArrowRight className="size-4" />
                          </>
                        )}
                      </span>
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => setForgotView(false)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/70 cursor-pointer"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Back to Sign in</span>
                  </button>
                </div>
              ) : isLogin ? (
                /* ── LOGIN FORM ── */
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-1 duration-200">
                  <div>
                    <h1 className="font-serif text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
                      Welcome back
                    </h1>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {redirectContext
                        ? `Sign in to unlock ${redirectContext.label}.`
                        : "Enter your credentials to resume your study streak and XP wallet."}
                    </p>
                  </div>

                  {redirectContext && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50/85 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                      <Lock className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>Authentication required to open {redirectContext.label}.</span>
                    </div>
                  )}

                  {/* Google Sign-In */}
                  <button
                    type="button"
                    onClick={() => setGoogleModalOpen(true)}
                    disabled={submitting || googleLoading || authSuccess}
                    className="s2e-3d-pill flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200/95 bg-white py-2.5 px-4 text-sm font-semibold text-slate-700 shadow-2xs hover:border-sky-300 hover:bg-slate-50 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {googleLoading ? (
                      <Loader2 className="size-4.5 animate-spin text-sky-600" />
                    ) : (
                      <GoogleLogo className="size-4.5 shrink-0" />
                    )}
                    <span>Continue with Google</span>
                  </button>

                  {/* Divider */}
                  <div className="relative flex items-center justify-center py-0.5">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200/90 dark:border-slate-800" />
                    </div>
                    <span className="relative bg-[#ffffff] px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:bg-slate-900">
                      or continue with email
                    </span>
                  </div>

                  {/* Form */}
                  <form className="space-y-3.5" onSubmit={handleSubmit} noValidate>
                    <AuthField
                      label="Email address"
                      name="email"
                      type="email"
                      placeholder="you@university.edu.et or personal email"
                      icon={Mail}
                      autoComplete="email"
                      autoFocus={!email}
                      required
                      value={email}
                      onChange={(v) => {
                        setEmail(v);
                        if (formError) setFormError(null);
                      }}
                      onBlur={() => setEmailTouched(true)}
                      valid={EMAIL_REGEX.test(email)}
                      error={emailError}
                    />

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={openForgotView}
                          className="text-[11.5px] font-semibold text-sky-600 transition hover:text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <PasswordInput
                        id="login-password"
                        label={null}
                        name="password"
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(v) => {
                          setPassword(v);
                          if (formError) setFormError(null);
                        }}
                        onBlur={() => setPasswordTouched(true)}
                        error={passwordError}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-0.5">
                      <label
                        htmlFor="login-remember"
                        className="flex cursor-pointer select-none items-center gap-2"
                      >
                        <input
                          id="login-remember"
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="size-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus:ring-sky-500/20 cursor-pointer"
                        />
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Remember me on this device
                        </span>
                      </label>
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 animate-in fade-in slide-in-from-top-1 duration-150 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || authSuccess}
                      className={cn(
                        "s2e-nav-cta relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl py-3 text-sm font-bold text-white transition-all duration-200 active:scale-[0.99] disabled:opacity-90 cursor-pointer",
                        authSuccess
                          ? "bg-emerald-600 shadow-lg shadow-emerald-500/25"
                          : "bg-gradient-to-r from-sky-500 to-blue-600 shadow-lg shadow-sky-500/25 hover:-translate-y-0.5 hover:brightness-110",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="s2e-nav-sheen pointer-events-none absolute inset-0"
                      />
                      <span className="relative z-10 inline-flex items-center gap-2">
                        {authSuccess ? (
                          <>
                            <CheckCircle2 className="size-4" />
                            <span>Signed in — opening workspace…</span>
                          </>
                        ) : submitting ? (
                          <>
                            <Loader2 className="size-4 animate-spin" />
                            <span>Signing in…</span>
                          </>
                        ) : (
                          <>
                            <span>{redirectContext?.cta ?? "Sign in"}</span>
                            <ArrowRight className="size-4" />
                          </>
                        )}
                      </span>
                    </button>
                  </form>

                  {/* Discreet Quick Access & Demo Student Bar */}
                  <div className="space-y-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-slate-50/90 px-2.5 py-2 dark:bg-slate-950/50">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Quick demo:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickLogin("aplusethiopia1@gmail.com", "demo123")}
                          className="s2e-3d-pill rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          Abebe (1,240 XP)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickLogin("selamawit@aau.edu.et", "student123")}
                          className="s2e-3d-pill rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          Selamawit (AAU)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickLogin("admin@study2earn.et", "admin123")}
                          className="s2e-3d-pill rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-amber-400 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          Admin
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleDemoLogin}
                      className="s2e-3d-pill inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/70 py-2 px-3 text-xs font-semibold text-slate-600 hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300 dark:hover:border-sky-500/40 dark:hover:text-sky-300 cursor-pointer"
                    >
                      <Zap className="size-3.5 text-amber-500" />
                      <span>Or enter demo student workspace without an account</span>
                    </button>

                    <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                      New to Study2Earn?{" "}
                      <Link
                        to="/register"
                        search={{ redirect: redirectTo, ref: referralCode }}
                        className="font-bold text-sky-600 hover:underline dark:text-sky-400"
                      >
                        Create an account (+50 XP)
                      </Link>
                    </p>
                  </div>
                </div>
              ) : (
                /* ── REGISTRATION FLOW ── */
                <SimpleRegisterFlow
                  referralCode={referralCode}
                  redirectTo={redirectTo}
                  onGoogleSignUp={() => setGoogleModalOpen(true)}
                />
              )}

              {/* Admin Portal Link */}
              <div className="mt-4 border-t border-slate-100 pt-3 text-center dark:border-slate-800">
                <Link
                  to="/admin/login"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 transition-colors hover:text-sky-700 dark:hover:text-sky-300"
                >
                  <Shield className="size-3" />
                  <span>Admin &amp; Academic Developer Console</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Clean Legal Footer */}
      <footer className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-5 pt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
        By continuing, you agree to Study2Earn&apos;s{" "}
        <Link to="/terms" className="underline hover:text-sky-600 dark:hover:text-sky-300">
          Terms
        </Link>{" "}
        and{" "}
        <Link to="/privacy" className="underline hover:text-sky-600 dark:hover:text-sky-300">
          Privacy Policy
        </Link>
        .
      </footer>

      {/* Google Sign-In / OAuth Account Chooser Modal */}
      <GoogleAuthModal
        open={googleModalOpen}
        onOpenChange={setGoogleModalOpen}
        onSelectAccount={handleGoogleAccountSelect}
      />
    </div>
  );
}

// ─── Streamlined 2-Step Student Registration ─────────────────────────────────

function SimpleRegisterFlow({
  referralCode,
  redirectTo,
  onGoogleSignUp,
}: {
  referralCode?: string;
  redirectTo?: string;
  onGoogleSignUp?: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [studyTrack, setStudyTrack] = useState<StudyTrack | "none">("natural");
  const [university, setUniversity] = useState("");
  const [department, setDepartment] = useState("");
  const [referral, setReferral] = useState(referralCode ?? "");
  const [termsChecked, setTermsChecked] = useState(false);
  const [step1Error, setStep1Error] = useState<string | null>(null);
  const [step2Error, setStep2Error] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdSuccess, setCreatedSuccess] = useState(false);

  const { signUp } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();

  const emailValid = EMAIL_REGEX.test(email.trim());
  const isEduEt = email.trim().toLowerCase().endsWith(".edu.et");
  const pwdStrength = getStrength(pwd);
  const pwdMatch = confirmPwd.length > 0 && pwd === confirmPwd;
  const referralControl = useReferralControl();
  const bonusXp =
    50 + (referral.trim() && referralControl.enabled ? referralControl.friendBonusXp : 0);

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setStep1Error(null);

    if (!name.trim() || name.trim().length < 3) {
      const msg = "Please enter your full name (minimum 3 characters).";
      setStep1Error(msg);
      toast.error(msg);
      return;
    }
    if (!emailValid) {
      const msg = "Please enter a valid email address.";
      setStep1Error(msg);
      toast.error(msg);
      return;
    }
    if (pwdStrength.level < 2) {
      const msg = "Password too weak. Use at least 6 characters combining letters and numbers.";
      setStep1Error(msg);
      toast.error(msg);
      return;
    }
    if (!pwdMatch) {
      const msg = "Passwords do not match.";
      setStep1Error(msg);
      toast.error(msg);
      return;
    }
    setStep(2);
  };

  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || createdSuccess) return;
    setStep2Error(null);

    if (!termsChecked) {
      const msg = "Please agree to the Terms of Service and Privacy Policy to continue.";
      setStep2Error(msg);
      toast.error(msg);
      return;
    }
    setSubmitting(true);
    const createdUser = signUp({
      name,
      email,
      university,
      department,
      studyTrack: studyTrack === "natural" || studyTrack === "social" ? studyTrack : undefined,
      referralCode: referral.trim(),
      password: pwd,
    });
    setCreatedSuccess(true);
    toast.success("Account created — Welcome to Study2Earn!", {
      description: `Starting balance of ${createdUser.xp} XP credited to your profile.`,
      icon: "🎉",
    });
    const dest =
      redirectTo &&
      redirectTo.startsWith("/") &&
      !redirectTo.startsWith("//") &&
      !redirectTo.startsWith("/login") &&
      !redirectTo.startsWith("/register")
        ? redirectTo
        : "/dashboard";
    setTimeout(() => {
      if (dest === "/dashboard") void navigate({ to: "/dashboard" });
      else router.history.push(dest);
    }, 240);
  };

  return (
    <div className="space-y-4">
      {/* 2-Step Progress Stepper */}
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="font-serif text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
              {step === 1 ? "Create student account" : "Choose your study track"}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {step === 1
                ? "Step 1 · Credentials and password security"
                : "Step 2 · Curriculum track & +50 XP reward"}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300">
            <Sparkles className="size-3" /> +{bonusXp} XP
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => {
              if (step === 2) {
                setStep2Error(null);
                setStep(1);
              }
            }}
            className={cn(
              "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all duration-200",
              step === 1
                ? "border-sky-300 bg-sky-50/80 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/40 dark:text-sky-200"
                : "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:border-emerald-300 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300 cursor-pointer",
            )}
          >
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white",
                step === 2 ? "bg-emerald-600" : "bg-gradient-to-r from-sky-500 to-blue-600",
              )}
            >
              {step === 2 ? <Check className="size-3" /> : "1"}
            </span>
            <span className="truncate text-[11px] font-bold">Credentials</span>
          </button>

          <div
            className={cn(
              "flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-all duration-200",
              step === 2
                ? "border-sky-300 bg-sky-50/80 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/40 dark:text-sky-200"
                : "border-slate-200 bg-slate-50/70 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50",
            )}
          >
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold",
                step === 2
                  ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white"
                  : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
              )}
            >
              2
            </span>
            <span className="truncate text-[11px] font-bold">Study Track</span>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="s2e-water-bar h-full rounded-full bg-gradient-to-r from-sky-500 via-blue-500 to-amber-400"
            style={{ width: step === 1 ? "50%" : "100%" }}
          />
        </div>
      </div>

      {step === 1 ? (
        <div
          key="register-step-1"
          className="space-y-3.5 animate-in fade-in slide-in-from-left-2 duration-200"
        >
          {onGoogleSignUp && (
            <>
              <button
                type="button"
                onClick={onGoogleSignUp}
                className="s2e-3d-pill flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200/95 bg-white py-2.5 px-4 text-sm font-semibold text-slate-700 shadow-2xs hover:border-sky-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer"
              >
                <GoogleLogo className="size-4.5 shrink-0" />
                <div className="flex items-center gap-2">
                  <span>Sign up with Google</span>
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                    +50 XP
                  </span>
                </div>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200/90 dark:border-slate-800" />
                </div>
                <span className="relative bg-[#ffffff] px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:bg-slate-900">
                  or register with email
                </span>
              </div>
            </>
          )}

          <form className="space-y-3" onSubmit={handleStep1Submit} noValidate>
            <AuthField
              label="Full Name"
              name="full-name"
              type="text"
              placeholder="Abebe Balcha"
              icon={User}
              autoComplete="name"
              autoFocus
              required
              value={name}
              valid={name.trim().length >= 3}
              onChange={(v) => {
                setName(v);
                if (step1Error) setStep1Error(null);
              }}
            />

            <div className="space-y-1">
              <AuthField
                label="Email Address"
                name="register-email"
                type="email"
                placeholder="you@university.edu.et or personal email"
                icon={Mail}
                autoComplete="email"
                required
                value={email}
                valid={emailValid}
                onChange={(v) => {
                  setEmail(v);
                  if (step1Error) setStep1Error(null);
                }}
              />
              {emailValid && isEduEt && (
                <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 animate-in fade-in duration-150 dark:text-emerald-400">
                  <BadgeCheck className="size-3.5" /> Ethiopian university email recognized
                  (.edu.et)
                </p>
              )}
            </div>

            <PasswordInput
              label="Password"
              name="register-password"
              placeholder="Create a strong password (8+ recommended)"
              autoComplete="new-password"
              showStrength
              required
              value={pwd}
              onChange={(v) => {
                setPwd(v);
                if (step1Error) setStep1Error(null);
              }}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="reg-confirm-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Confirm Password
              </label>
              <ConfirmPasswordInput
                id="reg-confirm-password"
                password={pwd}
                value={confirmPwd}
                onChange={(v) => {
                  setConfirmPwd(v);
                  if (step1Error) setStep1Error(null);
                }}
              />
            </div>

            {step1Error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 animate-in fade-in slide-in-from-top-1 duration-150 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{step1Error}</span>
              </div>
            )}

            <button
              type="submit"
              className="s2e-nav-cta relative mt-1 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-sky-500/25 transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.99] cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="s2e-nav-sheen pointer-events-none absolute inset-0"
              />
              <span className="relative z-10 inline-flex items-center gap-2">
                <span>Next: Choose Study Track</span>
                <ArrowRight className="size-4" />
              </span>
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            Already have an account?{" "}
            <Link
              to="/login"
              search={{ redirect: redirectTo, ref: referralCode }}
              className="font-bold text-sky-600 hover:underline dark:text-sky-400"
            >
              Sign in
            </Link>
          </p>
        </div>
      ) : (
        <form
          key="register-step-2"
          className="space-y-3.5 animate-in fade-in slide-in-from-right-2 duration-200"
          onSubmit={handleFinalSubmit}
          noValidate
        >
          <div className="space-y-2">
            <span
              id="reg-track-label"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Select Your Curriculum Track
            </span>
            <div role="group" aria-labelledby="reg-track-label" className="grid grid-cols-1 gap-2">
              {[
                {
                  id: "natural" as const,
                  title: "Natural Science Track",
                  desc: "Engineering, Medicine, Comp Sci, Agriculture",
                  icon: FlaskConical,
                  color: "text-sky-600 dark:text-sky-400",
                  bg: "bg-sky-50 dark:bg-sky-950/60",
                },
                {
                  id: "social" as const,
                  title: "Social Science Track",
                  desc: "Law, Business, Economics, Humanities",
                  icon: Globe,
                  color: "text-purple-600 dark:text-purple-400",
                  bg: "bg-purple-50 dark:bg-purple-950/60",
                },
                {
                  id: "none" as const,
                  title: "General Scholar & Reader",
                  desc: "Free reading, self-paced, no exam requirements",
                  icon: BookOpen,
                  color: "text-emerald-600 dark:text-emerald-400",
                  bg: "bg-emerald-50 dark:bg-emerald-950/60",
                },
              ].map((t) => {
                const sel = studyTrack === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStudyTrack(t.id)}
                    className={cn(
                      "s2e-3d-pill flex items-center gap-3 rounded-xl border p-2.5 sm:p-3 text-left cursor-pointer",
                      sel
                        ? "border-sky-500 bg-sky-50/75 ring-2 ring-sky-500/20 dark:border-sky-500/70 dark:bg-sky-950/35"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700",
                    )}
                  >
                    <div className={cn("grid size-9 shrink-0 place-items-center rounded-lg", t.bg)}>
                      <t.icon className={cn("size-4.5", t.color)} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{t.title}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {t.desc}
                      </p>
                    </div>
                    {sel ? (
                      <CheckCircle2 className="size-4 shrink-0 text-sky-600 animate-in zoom-in-75 duration-150 dark:text-sky-400" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="size-4 shrink-0 rounded-full border border-slate-300 dark:border-slate-700"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="reg-university"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                University <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <GraduationCap className="size-4" />
                </div>
                <input
                  id="reg-university"
                  type="text"
                  list="reg-uni-list"
                  placeholder="e.g. AAU, ASTU, JU"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-800 dark:bg-slate-950/60 dark:text-white"
                />
                <datalist id="reg-uni-list">
                  {ETHIOPIAN_UNIVERSITIES.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-department"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Department <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <BookOpen className="size-4" />
                </div>
                <input
                  id="reg-department"
                  type="text"
                  placeholder="e.g. Software Eng."
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-800 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reg-referral"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Referral Code <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <Gift className="size-4" />
              </div>
              <input
                id="reg-referral"
                type="text"
                placeholder="e.g. ABEBE-7X2K"
                value={referral}
                onChange={(e) => setReferral(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 font-mono text-xs uppercase text-slate-900 placeholder:text-slate-400 transition focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-800 dark:bg-slate-950/60 dark:text-white"
              />
            </div>
          </div>

          {/* Starting Welcome Reward Ticket */}
          <div className="flex items-center justify-between rounded-xl border border-amber-300/80 bg-amber-50/75 p-3 text-xs dark:border-amber-500/30 dark:bg-amber-950/25">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  Starting Welcome Bonus
                </p>
                <p className="text-[10.5px] text-amber-900/70 dark:text-slate-400">
                  Redeemable toward Birr &amp; rewards (8 XP = 1 ETB)
                </p>
              </div>
            </div>
            <span className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              +{bonusXp} XP
            </span>
          </div>

          {/* Terms checkbox */}
          <label
            htmlFor="reg-terms"
            className="flex cursor-pointer select-none items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400"
          >
            <input
              id="reg-terms"
              type="checkbox"
              checked={termsChecked}
              onChange={(e) => {
                setTermsChecked(e.target.checked);
                if (step2Error) setStep2Error(null);
              }}
              className="mt-0.5 size-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus:ring-sky-500/20 cursor-pointer"
            />
            <span>
              I agree to the{" "}
              <Link
                to="/terms"
                className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                to="/privacy"
                className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          {step2Error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 animate-in fade-in duration-150 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{step2Error}</span>
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting || createdSuccess}
              onClick={() => {
                setStep2Error(null);
                setStep(1);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back</span>
            </button>
            <button
              type="submit"
              disabled={submitting || createdSuccess}
              className={cn(
                "s2e-nav-cta relative flex-1 overflow-hidden rounded-xl py-2.5 text-xs font-bold text-white transition-all duration-200 active:scale-[0.99] disabled:opacity-90 cursor-pointer",
                createdSuccess
                  ? "bg-emerald-600 shadow-lg shadow-emerald-500/25"
                  : "bg-gradient-to-r from-sky-500 to-blue-600 shadow-lg shadow-sky-500/25 hover:-translate-y-0.5 hover:brightness-110",
              )}
            >
              <span
                aria-hidden="true"
                className="s2e-nav-sheen pointer-events-none absolute inset-0"
              />
              <span className="relative z-10 inline-flex items-center justify-center gap-2">
                {createdSuccess ? (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    <span>Account ready — redirecting…</span>
                  </>
                ) : submitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Creating Account…</span>
                  </>
                ) : (
                  <>
                    <span>Create Account (+{bonusXp} XP)</span>
                    <ArrowRight className="size-3.5" />
                  </>
                )}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

// ─── Input Helpers ────────────────────────────────────────────────────────────

function AuthField({
  label,
  name,
  type,
  placeholder,
  value,
  onChange,
  onBlur,
  error,
  valid,
  icon: Icon,
  autoComplete,
  required,
  autoFocus,
}: {
  label: string;
  name?: string;
  type: string;
  placeholder: string;
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  valid?: boolean;
  icon?: React.ElementType;
  autoComplete?: string;
  required?: boolean;
  autoFocus?: boolean;
}) {
  const id = `field-${name ?? label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
      >
        {label}
      </label>
      <div className="group/input relative">
        {Icon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 transition-all duration-200 group-focus-within/input:scale-110 group-focus-within/input:text-sky-600 dark:group-focus-within/input:text-sky-400">
            <Icon className="size-4" />
          </div>
        )}
        <input
          id={id}
          name={name}
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          required={required}
          autoFocus={autoFocus}
          aria-invalid={error ? "true" : undefined}
          className={cn(
            "w-full rounded-xl border bg-white py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 focus:outline-none focus:ring-4 dark:bg-slate-950/60 dark:text-white",
            Icon ? "pl-10 pr-9" : "px-4 pr-9",
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15"
              : valid
                ? "border-emerald-300 focus:border-sky-500 focus:ring-sky-500/15 dark:border-emerald-700/70"
                : "border-slate-200 focus:border-sky-500 focus:ring-sky-500/15 dark:border-slate-800 dark:focus:border-sky-500",
          )}
        />
        {valid && !error && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-emerald-500 animate-in zoom-in-75 duration-150"
          >
            <Check className="size-4" />
          </span>
        )}
      </div>
      {error && <p className="text-[11px] font-medium text-rose-500">{error}</p>}
    </div>
  );
}

function PasswordInput({
  label,
  name,
  id,
  placeholder = "••••••••",
  showStrength = false,
  value,
  onChange,
  onBlur,
  autoComplete,
  required,
  error,
}: {
  label: string | null;
  name: string;
  id?: string;
  placeholder?: string;
  showStrength?: boolean;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  autoComplete?: string;
  required?: boolean;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const strength = getStrength(value);
  const fieldId = id ?? `field-${name}`;

  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState("CapsLock"));
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={fieldId}
          className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          {label}
        </label>
      )}
      <div className="group/input relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 transition-all duration-200 group-focus-within/input:scale-110 group-focus-within/input:text-sky-600 dark:group-focus-within/input:text-sky-400">
          <Lock className="size-4" />
        </div>
        <input
          id={fieldId}
          name={name}
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            setCapsLock(false);
            onBlur?.();
          }}
          onKeyUp={checkCaps}
          onKeyDown={checkCaps}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={error ? "true" : undefined}
          className={cn(
            "w-full rounded-xl border bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 focus:outline-none focus:ring-4 dark:bg-slate-950/60 dark:text-white",
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15"
              : "border-slate-200 focus:border-sky-500 focus:ring-sky-500/15 dark:border-slate-800 dark:focus:border-sky-500",
          )}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>

      {capsLock && (
        <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
          Caps Lock is turned on
        </p>
      )}
      {error && <p className="text-[11px] font-medium text-rose-500">{error}</p>}

      {showStrength && value.length > 0 && (
        <div className="space-y-1.5 pt-0.5">
          <div className="flex gap-1.5">
            {([1, 2, 3] as const).map((n) => (
              <div
                key={n}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-all duration-300",
                  strength.level >= n ? strength.color : "bg-slate-200 dark:bg-slate-800",
                )}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span
              className={cn(
                "font-bold",
                strength.level === 1
                  ? "text-rose-500"
                  : strength.level === 2
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {strength.label} password
            </span>
            <div className="flex items-center gap-2 text-slate-400">
              <span
                className={cn(
                  value.length >= 8 && "font-semibold text-emerald-600 dark:text-emerald-400",
                )}
              >
                8+ chars
              </span>
              <span
                className={cn(
                  /[A-Za-z]/.test(value) &&
                    /\d/.test(value) &&
                    "font-semibold text-emerald-600 dark:text-emerald-400",
                )}
              >
                Letters &amp; digits
              </span>
              <span
                className={cn(
                  /[^A-Za-z0-9]/.test(value) &&
                    "font-semibold text-emerald-600 dark:text-emerald-400",
                )}
              >
                Symbol
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ConfirmPasswordInput({
  id,
  password,
  value,
  onChange,
}: {
  id?: string;
  password: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const matches = value.length > 0 && value === password;
  const mismatch = value.length > 0 && value !== password;

  return (
    <div className="space-y-1">
      <div className="group/input relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 transition-all duration-200 group-focus-within/input:scale-110 group-focus-within/input:text-sky-600 dark:group-focus-within/input:text-sky-400">
          <Lock className="size-4" />
        </div>
        <input
          id={id}
          autoComplete="new-password"
          type={visible ? "text" : "password"}
          placeholder="Repeat your password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "w-full rounded-xl border bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 focus:outline-none focus:ring-4 dark:bg-slate-950/60 dark:text-white",
            matches
              ? "border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/15"
              : mismatch
                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15"
                : "border-slate-200 focus:border-sky-500 focus:ring-sky-500/15 dark:border-slate-800 dark:focus:border-sky-500",
          )}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {matches && (
        <p className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 animate-in fade-in duration-150 dark:text-emerald-400">
          <Check className="size-3" /> Passwords match
        </p>
      )}
      {mismatch && (
        <p className="text-[10.5px] font-medium text-rose-500">Passwords do not match</p>
      )}
    </div>
  );
}

function getStrength(password: string): { level: 0 | 1 | 2 | 3; label: string; color: string } {
  if (password.length === 0) return { level: 0, label: "", color: "" };
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const long = password.length >= 8;

  if (password.length < 6) return { level: 1, label: "Weak", color: "bg-rose-400" };
  if (hasLetter && hasNumber && hasSpecial && long)
    return { level: 3, label: "Strong", color: "bg-emerald-500" };
  if (hasLetter && hasNumber) return { level: 2, label: "Good", color: "bg-amber-500" };
  return { level: 1, label: "Weak", color: "bg-rose-400" };
}
