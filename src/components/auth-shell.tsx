import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  Gift,
  Globe,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
  User,
  Zap,
} from "lucide-react";
import React, { useEffect, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import loginCampusBg from "@/assets/login-campus-bg.jpg";
import { HowPayoutsModal } from "@/components/auth/HowPayoutsModal";
import { SignInHero } from "@/components/auth/sign-in-hero";
import { LandingPage } from "@/components/landing/LandingPage";
import { GoogleAuthModal, type GoogleAccountInfo } from "@/components/google-auth-modal";
import { GoogleLogo } from "@/components/google-logo";
import { formatLoginText, getLoginCopy } from "@/content/loginI18n";
import { useAuth } from "@/hooks/use-auth";
import { useLang } from "@/hooks/use-lang";
import { useReferralControl } from "@/hooks/use-referral-control";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { useTheme } from "@/hooks/use-theme";
import { forgotPasswordFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import type { StudyTrack } from "@/lib/auth-data";
import { getRedirectContext } from "@/lib/auth-redirect";
import { getRememberedEmail, setRememberedEmail } from "@/lib/auth-store";
import { getEthiopianYear } from "@/lib/ethiopian-calendar";
import { leaderboard } from "@/lib/mock-data";
import { linkServerLogin } from "@/lib/platform/legacy-bridge";
import { cn } from "@/lib/utils";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Vite / TanStack Start equivalent of NODE_ENV !== "production" || NEXT_PUBLIC_ENABLE_DEMO === "true"
const ENABLE_DEMO = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO === "true";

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
    <Link
      to="/"
      className="group inline-flex min-h-11 items-center gap-2 rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:gap-2.5"
    >
      <div
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 font-serif font-bold text-white shadow-md shadow-sky-500/30 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3",
          compact ? "size-8 text-base" : "size-8.5 text-base sm:size-9.5 sm:text-lg",
        )}
      >
        <span aria-hidden="true" className="s2e-nav-sheen pointer-events-none absolute inset-0" />
        <span className="relative z-10">S</span>
      </div>
      <div>
        <span
          className={cn(
            "block font-serif font-bold tracking-tight text-slate-900 dark:text-white leading-none transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-300",
            compact ? "text-base" : "text-[15px] sm:text-xl",
          )}
        >
          Study<span className="text-brand-gold">2</span>Earn
        </span>
        <span className="mt-0.5 hidden text-[9.5px] font-bold uppercase tracking-[0.14em] text-slate-600 sm:block dark:text-slate-300">
          Ethiopia · MoE Exit Prep
        </span>
      </div>
    </Link>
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
  const { lang, setLang } = useLang();
  const { isDark, toggleTheme } = useTheme();
  const redirectContext = getRedirectContext(redirectTo);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const showDark = mounted && isDark;
  const showLang = mounted ? lang : "en";
  const c = getLoginCopy(showLang);
  const ecYear = getEthiopianYear();

  // Live rate and minimum, the same values the Rewards page uses.
  const { config: rewardsConfig } = useRewardsControl();

  const emailInputRef = useRef<HTMLInputElement>(null);
  const [payoutsOpen, setPayoutsOpen] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [rememberedEmailLoaded, setRememberedEmailLoaded] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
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
    setSubmitAttempted(false);
    setAuthSuccess(false);
    setSubmitting(false);
  }, [mode]);

  // Autofocus email on desktop only, without scrolling past the top of the page.
  useEffect(() => {
    if (!isLogin || forgotView) return;
    if (window.matchMedia("(min-width: 1024px)").matches && window.scrollY === 0) {
      emailInputRef.current?.focus({ preventScroll: true });
    }
  }, [isLogin, forgotView]);

  useEffect(() => {
    const remembered = getRememberedEmail();
    if (remembered) {
      setEmail(remembered);
      setRememberMe(true);
      setRememberedEmailLoaded(true);
    }
  }, []);

  const handleClearRememberedEmail = () => {
    setEmail("");
    setEmailTouched(false);
    setRememberMe(false);
    setRememberedEmailLoaded(false);
    setRememberedEmail("");
    setFormError(null);
  };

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

  const trimmedEmailVal = email.trim();
  const emailError =
    emailTouched || submitAttempted
      ? trimmedEmailVal.length === 0
        ? c.emailEmptyError
        : !EMAIL_REGEX.test(trimmedEmailVal)
          ? c.emailInvalidError
          : undefined
      : undefined;
  const passwordError =
    passwordTouched || submitAttempted
      ? password.length === 0
        ? c.passwordEmptyError
        : password.length < 6
          ? c.passwordShortError
          : undefined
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

  const handleQuickLogin = async (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setEmailTouched(false);
    setPasswordTouched(false);
    setFormError(null);

    const res = authenticate(demoEmail, demoPass);
    if (res.success && res.user) {
      if (ENABLE_DEMO) {
        await linkServerLogin(demoEmail, demoPass);
      }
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
    setSubmitAttempted(true);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail) || password.length < 6) {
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
        const msg = c.wrongCredentials;
        setFormError(msg);
        toast.error(msg);
        return;
      }

      // Also open the real server-side HttpOnly session cookie (powers /blog, /past-exams, /cms).
      await linkServerLogin(trimmedEmail, password);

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
      const msg = c.unexpectedError;
      setFormError(msg);
      toast.error(msg);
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
  const safeRedirectTarget =
    !redirectContext &&
    redirectTo &&
    redirectTo.startsWith("/") &&
    !redirectTo.startsWith("//") &&
    !redirectTo.startsWith("/login") &&
    !redirectTo.startsWith("/register")
      ? redirectTo
      : null;
  const redirectTargetLabel =
    safeRedirectTarget === "/profile"
      ? "your Student Profile"
      : safeRedirectTarget === "/dashboard"
        ? "your Dashboard"
        : safeRedirectTarget === "/ai-study"
          ? "AI Study Workspace"
          : safeRedirectTarget === "/exams"
            ? "Mock Exams"
            : safeRedirectTarget === "/library"
              ? "Study Library"
              : safeRedirectTarget;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#F6F8F4] text-slate-900 dark:bg-[#0B1218] dark:text-slate-100">
      {/* Full-Viewport Architectural Ethiopian Campus Study Background */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={loginCampusBg}
          alt=""
          width={1344}
          height={756}
          fetchPriority="high"
          decoding="async"
          className="s2e-auth-bg-image size-full object-cover object-center select-none"
        />
        {/* Calibrated daylight & nocturnal scrims: architecture stays rich while frosted cards stay razor-sharp */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#F6F8F4]/72 via-[#F2F7FB]/54 to-sky-100/62 dark:from-[#070d16]/82 dark:via-[#0b1523]/72 dark:to-[#08121a]/84" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 85% 75% at 50% 45%, transparent 28%, rgba(15, 23, 42, 0.16) 100%)",
          }}
        />
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#F6F8F4]/75 to-transparent dark:from-[#070d16]/80" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#F6F8F4]/80 to-transparent dark:from-[#070d16]/85" />
        <div
          className="absolute inset-0 opacity-30 dark:opacity-20"
          style={{ backgroundImage: "var(--s2e-pattern)" }}
        />
      </div>

      {/* Unified Top Spatial Navigation Bar (generous top padding prevents header pill clipping) */}
      <header className="relative z-20 mx-auto flex w-full max-w-[calc(1160px+5rem)] items-center justify-between gap-2 px-3 pt-5 pb-2 sm:gap-3 sm:px-6 sm:pt-6 lg:px-10">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="shrink-0 rounded-2xl border border-white/90 bg-white/92 px-2 py-0.5 shadow-xs backdrop-blur-xl sm:px-3 sm:py-1 dark:border-white/15 dark:bg-slate-900/88">
            <BrandCrest />
          </div>

          <Link
            to="/"
            className="s2e-3d-pill group hidden min-h-11 items-center gap-1.5 rounded-full border border-white/90 bg-white/92 px-3.5 text-xs font-semibold text-slate-800 shadow-xs backdrop-blur-xl hover:border-sky-300 hover:text-sky-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none sm:inline-flex dark:border-white/15 dark:bg-slate-900/88 dark:text-slate-100 dark:hover:border-sky-500/40 dark:hover:text-sky-300"
          >
            <ArrowLeft className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
            <span>{c.backToHome}</span>
          </Link>

          {isLogin ? (
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById("universities")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="s2e-3d-pill group hidden min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/90 bg-white/92 px-3.5 text-xs font-semibold text-slate-800 shadow-xs backdrop-blur-xl hover:border-sky-300 hover:text-sky-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none lg:inline-flex dark:border-white/15 dark:bg-slate-900/88 dark:text-slate-100 dark:hover:border-sky-500/40 dark:hover:text-sky-300"
            >
              <span>{c.exploreFeatures}</span>
              <ArrowDown className="size-3.5 transition-transform duration-200 group-hover:translate-y-0.5" />
            </button>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center gap-1 rounded-full border border-emerald-300/90 bg-emerald-50/95 px-2.5 text-[11px] font-bold text-emerald-900 shadow-xs backdrop-blur-md xl:inline-flex dark:border-emerald-600/50 dark:bg-emerald-950/85 dark:text-emerald-200">
            <Landmark aria-hidden="true" className="size-3.5 shrink-0" />
            <span>{rewardsConfig.xpPerEtb} XP = 1 ETB</span>
            <button
              type="button"
              onClick={() => setPayoutsOpen(true)}
              className="ml-1 inline-flex min-h-11 cursor-pointer items-center gap-1 border-l border-emerald-300/80 pl-2 text-[11px] font-bold underline decoration-emerald-700/40 underline-offset-2 hover:decoration-emerald-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-emerald-700/60"
            >
              <HelpCircle aria-hidden="true" className="size-3.5 shrink-0" />
              <span>{c.howPayoutsWork}</span>
            </button>
          </div>

          <div
            role="group"
            aria-label={c.langGroupLabel}
            className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-slate-200/95 bg-white/95 p-0.5 text-[11px] font-bold shadow-xs backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/92"
          >
            {(["en", "am"] as const).map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={showLang === code}
                onClick={() => setLang(code)}
                className={cn(
                  "min-h-11 min-w-11 cursor-pointer rounded-lg px-2 transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  showLang === code
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
                )}
              >
                {code === "en" ? "EN" : "አማ"}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={showDark ? c.switchToLight : c.switchToDark}
            className="group/theme inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200/95 bg-white/95 text-slate-700 shadow-xs backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:text-sky-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-95 dark:border-slate-700 dark:bg-slate-900/92 dark:text-slate-200 dark:hover:text-sky-300"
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

      {/* Hero on the left, sign-in card on the right; below 1024px the card comes first */}
      <main className="relative z-10 mx-auto flex w-full max-w-[calc(1160px+5rem)] flex-1 items-start px-4 pb-8 pt-3 sm:px-6 lg:px-10 lg:pt-5">
        <div className="grid w-full grid-cols-[minmax(0,1fr)] items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,492px)] lg:gap-14">
          {/* Leaderboard and Rewards sign-ins keep their own panel (desktop only, as before) */}
          {redirectContext ? (
            <section
              data-auth="redirect-panel"
              className="order-2 hidden space-y-4 rounded-[28px] border border-white/85 bg-white/80 p-7 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur-2xl sm:p-8 lg:order-1 lg:block dark:border-white/12 dark:bg-[#0b141d]/80 dark:ring-white/10"
            >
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
                    {formatLoginText(c.ecBadge, { year: ecYear })}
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
                <h2 className="font-serif text-4xl font-black leading-[1.08] tracking-tight text-slate-900 dark:text-white xl:text-[44px]">
                  {redirectContext.title}
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {redirectContext.subtitle}
                </p>
              </div>
              <div className="space-y-4">
                {isLeaderboardRedirect && (
                  <div className="space-y-2 rounded-3xl border border-white/95 bg-white/92 p-5 shadow-lg backdrop-blur-xl ring-1 ring-slate-900/5 dark:border-slate-800 dark:bg-slate-900/90">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Leaderboard preview · Sample data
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
                    <p className="font-serif text-2xl font-extrabold text-slate-900 dark:text-white">
                      {rewardsConfig.xpPerEtb} XP = 1 ETB
                    </p>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                      Withdraw to CBE, Telebirr, other Ethiopian banks or Binance USDT. Minimum{" "}
                      {rewardsConfig.minWithdrawalEtb} ETB.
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
            </section>
          ) : (
            <div className="order-2 mx-auto w-full max-w-[476px] lg:order-1 lg:mx-0 lg:max-w-none">
              <SignInHero onOpenPayouts={() => setPayoutsOpen(true)} />
            </div>
          )}

          {/* ── Right column: sign-in card ── */}
          <section
            data-auth="form-column"
            className="order-1 mx-auto w-full max-w-[476px] space-y-4 lg:order-2 lg:max-w-[492px]"
          >
            {/* Animated Magnetic Mode Switcher */}
            {!forgotView && (
              <div
                className="s2e-fluid-enter relative grid grid-cols-2 rounded-2xl border border-white/85 bg-white/78 p-1 shadow-sm backdrop-blur-2xl dark:border-white/12 dark:bg-slate-900/78"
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
                    "relative z-10 flex min-h-11 items-center justify-center rounded-xl py-2.5 text-center text-xs font-bold transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
                    isLogin
                      ? "text-white"
                      : "text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white",
                  )}
                >
                  {c.tabSignIn}
                </Link>
                <Link
                  to="/register"
                  search={{ redirect: redirectTo, ref: referralCode }}
                  className={cn(
                    "relative z-10 flex min-h-11 items-center justify-center gap-1.5 rounded-xl py-2.5 text-center text-xs font-bold transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
                    !isLogin
                      ? "text-white"
                      : "text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white",
                  )}
                >
                  <span>{c.tabCreateAccount}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold transition-colors",
                      !isLogin
                        ? "bg-white/20 text-amber-100"
                        : "bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200",
                    )}
                  >
                    +50 XP
                  </span>
                </Link>
              </div>
            )}

            {/* Elevated 2029 Frosted Glass Auth Card (high opacity for WCAG AA readability) */}
            <div
              className="s2e-fluid-enter relative overflow-hidden rounded-[28px] border border-white/95 bg-white/94 p-5 shadow-[0_28px_72px_-16px_rgba(15,23,42,0.24)] ring-1 ring-slate-900/6 backdrop-blur-2xl transition-[box-shadow,border-color] duration-300 focus-within:ring-2 focus-within:ring-sky-500/30 sm:p-6 dark:border-white/15 dark:bg-slate-900/92 dark:ring-white/10 dark:shadow-[0_32px_80px_-18px_rgba(0,0,0,0.82)]"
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
                <div className="space-y-3 animate-in fade-in slide-in-from-bottom-1 duration-200">
                  <div>
                    <h1 className="font-serif text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
                      {c.welcomeBack}
                    </h1>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {redirectContext
                        ? formatLoginText(c.welcomeContext, { target: redirectContext.label })
                        : redirectTargetLabel
                          ? formatLoginText(c.welcomeRedirect, { target: redirectTargetLabel })
                          : c.welcomeSubtitle}
                    </p>
                  </div>

                  {redirectContext ? (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50/85 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                      <Lock className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>Authentication required to open {redirectContext.label}.</span>
                    </div>
                  ) : (
                    redirectTargetLabel && (
                      <div className="space-y-2 rounded-xl border border-sky-200/90 bg-sky-50/85 px-3 py-2 text-xs font-medium text-sky-900 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-200">
                        <div className="flex items-center gap-2">
                          <User className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                          <span>Destination after sign in: {redirectTargetLabel}</span>
                        </div>
                        {safeRedirectTarget === "/profile" && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/80 bg-white/85 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 dark:border-sky-500/30 dark:bg-slate-900/70 dark:text-sky-200">
                              <Sparkles className="size-3 text-sky-600 dark:text-sky-400" />
                              Equipped Frame
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/80 bg-white/85 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 dark:border-sky-500/30 dark:bg-slate-900/70 dark:text-sky-200">
                              <Zap className="size-3 text-amber-500" />
                              XP &amp; Streak
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/80 bg-white/85 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 dark:border-sky-500/30 dark:bg-slate-900/70 dark:text-sky-200">
                              <BadgeCheck className="size-3 text-emerald-600 dark:text-emerald-400" />
                              Certificates
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* Google Sign-In */}
                  <button
                    type="button"
                    onClick={() => setGoogleModalOpen(true)}
                    disabled={submitting || googleLoading || authSuccess}
                    className="s2e-3d-pill flex min-h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white py-2.5 px-4 text-sm font-semibold text-slate-800 shadow-2xs hover:border-sky-400 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800/95 dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-slate-800"
                  >
                    {googleLoading ? (
                      <Loader2 className="size-4.5 animate-spin text-sky-600" />
                    ) : (
                      <GoogleLogo className="size-4.5 shrink-0" />
                    )}
                    <span>{c.continueGoogle}</span>
                  </button>

                  {/* Divider */}
                  <div className="flex items-center gap-3 py-0.5">
                    <span className="h-px flex-1 bg-slate-300/90 dark:bg-slate-700" />
                    <span className="text-[11px] font-semibold tracking-[0.1em] text-slate-700 uppercase dark:text-slate-200">
                      {c.orEmail}
                    </span>
                    <span className="h-px flex-1 bg-slate-300/90 dark:bg-slate-700" />
                  </div>

                  {/* Form */}
                  <form className="space-y-3" onSubmit={handleSubmit} noValidate>
                    <AuthField
                      inputRef={emailInputRef}
                      label={c.emailLabel}
                      name="email"
                      type="email"
                      placeholder={c.emailPlaceholder}
                      icon={Mail}
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(v) => {
                        setEmail(v);
                        if (formError) setFormError(null);
                      }}
                      onBlur={() => setEmailTouched(true)}
                      valid={EMAIL_REGEX.test(email.trim())}
                      error={emailError}
                    />

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
                        >
                          {c.passwordLabel}
                        </label>
                        <button
                          type="button"
                          onClick={openForgotView}
                          className="inline-flex min-h-11 cursor-pointer items-center rounded-md px-1 text-xs font-semibold text-sky-700 transition hover:text-sky-800 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-sky-300"
                        >
                          {c.forgotPassword}
                        </button>
                      </div>
                      <PasswordInput
                        id="login-password"
                        label={null}
                        name="password"
                        placeholder={c.passwordPlaceholder}
                        autoComplete="current-password"
                        showLabel={c.showPassword}
                        hideLabel={c.hidePassword}
                        capsLockText={c.capsLockOn}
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

                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="login-remember"
                        className="flex min-h-11 cursor-pointer select-none items-center gap-2.5"
                      >
                        <input
                          id="login-remember"
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="size-4.5 cursor-pointer rounded border-slate-400 text-sky-600 accent-sky-600 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                        />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          {c.rememberMe}
                        </span>
                      </label>
                      {rememberedEmailLoaded && email.length > 0 ? (
                        <button
                          type="button"
                          onClick={handleClearRememberedEmail}
                          aria-label={c.clearSavedAria}
                          className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <span aria-hidden="true">×</span>
                          <span>{c.clearSaved}</span>
                        </button>
                      ) : null}
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 animate-in fade-in slide-in-from-top-1 duration-150 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || authSuccess}
                      className={cn(
                        "s2e-nav-cta relative flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl py-3 text-sm font-bold text-white transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-80",
                        authSuccess
                          ? "bg-emerald-700 shadow-lg shadow-emerald-600/25"
                          : "bg-gradient-to-r from-sky-600 to-blue-700 shadow-lg shadow-sky-600/25 hover:-translate-y-0.5 hover:brightness-110",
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
                            <span>{c.signedIn}</span>
                          </>
                        ) : submitting ? (
                          <>
                            <Loader2 className="size-4 animate-spin" />
                            <span>{c.signingIn}</span>
                          </>
                        ) : (
                          <>
                            <span>
                              {redirectContext?.cta ??
                                (safeRedirectTarget === "/profile" ? c.signInToProfile : c.signIn)}
                            </span>
                            <ArrowRight className="size-4" />
                          </>
                        )}
                      </span>
                    </button>

                    <p className="text-center text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {c.agreePrefix}{" "}
                      <Link
                        to="/terms"
                        className="inline-flex min-h-11 items-center font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {c.termsLink}
                      </Link>{" "}
                      {c.andWord}{" "}
                      <Link
                        to="/privacy"
                        className="inline-flex min-h-11 items-center font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {c.privacyLink}
                      </Link>
                      .
                    </p>
                  </form>

                  {/* Demo shortcuts: strictly disabled in production unless VITE_ENABLE_DEMO="true". Admin demo removed. */}
                  {ENABLE_DEMO ? (
                    <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/90 px-3 py-2 dark:bg-slate-950/60">
                        <span className="text-[11px] font-bold tracking-wider text-slate-700 uppercase dark:text-slate-200">
                          {c.quickDemoLabel}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickLogin("aplusethiopia1@gmail.com", "demo123")}
                            className="s2e-3d-pill inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-sky-400 hover:text-sky-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          >
                            Abebe (1,240 XP)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickLogin("selamawit@aau.edu.et", "student123")}
                            className="s2e-3d-pill inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-sky-400 hover:text-sky-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          >
                            Selamawit (AAU)
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleDemoLogin}
                        className="s2e-3d-pill inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 py-2 px-3 text-xs font-semibold text-slate-700 hover:border-sky-400 hover:bg-sky-50 hover:text-sky-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:border-sky-500/40 dark:hover:text-sky-200"
                      >
                        <Zap
                          aria-hidden="true"
                          className="size-3.5 text-amber-600 dark:text-amber-400"
                        />
                        <span>{c.demoWorkspaceBtn}</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : (
                /* ── REGISTRATION FLOW ── */
                <SimpleRegisterFlow
                  referralCode={referralCode}
                  redirectTo={redirectTo}
                  onGoogleSignUp={() => setGoogleModalOpen(true)}
                />
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Landing sections below the sign-in hero (sign-in page only; the register page is unchanged) */}
      {isLogin ? (
        <LandingPage
          logo={<BrandCrest compact />}
          registerSearch={{ redirect: redirectTo, ref: referralCode }}
          onDemoLogin={handleDemoLogin}
          legalNote={
            <>
              By continuing, you agree to Study2Earn&apos;s{" "}
              <Link
                to="/terms"
                className="font-semibold underline hover:text-sky-600 dark:hover:text-sky-300"
              >
                Terms
              </Link>{" "}
              and{" "}
              <Link
                to="/privacy"
                className="font-semibold underline hover:text-sky-600 dark:hover:text-sky-300"
              >
                Privacy Policy
              </Link>
              .
            </>
          }
        />
      ) : (
        /* Clean Legal Footer (on /login the note lives inside LandingFooter) */
        <footer className="relative z-10 mx-auto w-full max-w-[calc(1160px+5rem)] px-4 pb-5 pt-2 text-center">
          <p className="inline-block rounded-full border border-white/75 bg-white/75 px-4 py-1.5 text-[11px] font-medium text-slate-600 shadow-2xs backdrop-blur-md dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-300">
            By continuing, you agree to Study2Earn&apos;s{" "}
            <Link
              to="/terms"
              className="font-semibold underline hover:text-sky-600 dark:hover:text-sky-300"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              to="/privacy"
              className="font-semibold underline hover:text-sky-600 dark:hover:text-sky-300"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </footer>
      )}

      {/* Google Sign-In / OAuth Account Chooser Modal */}
      <GoogleAuthModal
        open={googleModalOpen}
        onOpenChange={setGoogleModalOpen}
        onSelectAccount={handleGoogleAccountSelect}
      />

      {/* Payout rules, timing, rails & anti-cheat transparency modal */}
      <HowPayoutsModal open={payoutsOpen} onOpenChange={setPayoutsOpen} lang={showLang} />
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
  const { config: rewardsConfig } = useRewardsControl();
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

              <div className="flex items-center gap-3 py-0.5">
                <span className="h-px flex-1 bg-slate-200/85 dark:bg-slate-700/75" />
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                  or register with email
                </span>
                <span className="h-px flex-1 bg-slate-200/85 dark:bg-slate-700/75" />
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
                  Redeemable toward Birr &amp; rewards ({rewardsConfig.xpPerEtb} XP = 1 ETB)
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
  inputRef,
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
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const id = `field-${name ?? label.toLowerCase().replace(/\s+/g, "-")}`;
  const errorId = `${id}-error`;
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
      >
        {label}
      </label>
      <div className="group/input relative">
        {Icon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500 transition-all duration-200 group-focus-within/input:scale-110 group-focus-within/input:text-sky-700 dark:text-slate-400 dark:group-focus-within/input:text-sky-400">
            <Icon className="size-4" />
          </div>
        )}
        <input
          ref={inputRef}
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
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "min-h-11 w-full rounded-xl border bg-white py-2.5 text-sm text-slate-900 placeholder:text-slate-500 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none dark:bg-slate-950/70 dark:text-white dark:placeholder:text-slate-400",
            Icon ? "pl-10 pr-9" : "px-4 pr-9",
            error
              ? "border-rose-500 focus-visible:ring-rose-500"
              : valid
                ? "border-emerald-400 dark:border-emerald-600"
                : "border-slate-300 dark:border-slate-700",
          )}
        />
        {valid && !error && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-emerald-600 animate-in zoom-in-75 duration-150 dark:text-emerald-400"
          >
            <Check className="size-4" />
          </span>
        )}
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function PasswordInput({
  label,
  name,
  id,
  placeholder = "Enter your password",
  showStrength = false,
  value,
  onChange,
  onBlur,
  autoComplete,
  required,
  error,
  showLabel = "Show password",
  hideLabel = "Hide password",
  capsLockText = "Caps Lock is turned on",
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
  showLabel?: string;
  hideLabel?: string;
  capsLockText?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const strength = getStrength(value);
  const fieldId = id ?? `field-${name}`;
  const errorId = `${fieldId}-error`;

  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState("CapsLock"));
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={fieldId}
          className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
        >
          {label}
        </label>
      )}
      <div className="group/input relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500 transition-all duration-200 group-focus-within/input:scale-110 group-focus-within/input:text-sky-700 dark:text-slate-400 dark:group-focus-within/input:text-sky-400">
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
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "min-h-11 w-full rounded-xl border bg-white py-2.5 pl-10 pr-12 text-sm text-slate-900 placeholder:text-slate-500 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none dark:bg-slate-950/70 dark:text-white dark:placeholder:text-slate-400",
            error
              ? "border-rose-500 focus-visible:ring-rose-500"
              : "border-slate-300 dark:border-slate-700",
          )}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-r-xl text-slate-600 transition-colors hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-slate-300 dark:hover:text-white"
          aria-label={visible ? hideLabel : showLabel}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>

      {capsLock && (
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">{capsLockText}</p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      )}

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
