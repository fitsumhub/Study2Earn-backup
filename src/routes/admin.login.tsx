import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Moon,
  PenLine,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCog,
} from "lucide-react";
import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";
import { toast } from "sonner";

import loginCampusBg from "@/assets/login-campus-bg.jpg";
import { GoogleButton } from "@/components/auth/google-button";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { useTheme } from "@/hooks/use-theme";
import { forgotPasswordFn, staffLoginFn } from "@/lib/api/auth.functions";
import { getEthiopianYear } from "@/lib/ethiopian-calendar";
import { ROLE_LABELS } from "@/lib/platform/constants";
import {
  endMirroredSession,
  endServerSession,
  mirrorToLegacy,
  notifyServerSessionChanged,
} from "@/lib/platform/legacy-bridge";
import { safeRedirect } from "@/lib/platform/session-expiry";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const to = safeRedirect(search.redirect);
    return to && /^\/admin($|[/?#])/.test(to) ? { redirect: to } : {};
  },
  head: () => ({
    meta: [
      { title: "Staff & Admin Sign In — Study2Earn" },
      {
        name: "description",
        content:
          "Role-based portal for Study2Earn administrators, editors, payment and content managers, and authors.",
      },
    ],
  }),
  component: AdminLoginPage,
});

const rise = (index: number) => ({ "--rise-i": index }) as CSSProperties;

const ROLE_TIERS = [
  {
    id: "admin",
    label: "Administrator",
    desc: "Full control over users, role approvals, payouts, themes, and system settings.",
    icon: ShieldAlert,
    badge: "Full access",
    iconClass:
      "bg-rose-500/12 text-rose-600 border-rose-500/25 dark:bg-rose-500/18 dark:text-rose-300 dark:border-rose-400/30",
    badgeClass:
      "bg-rose-500/10 text-rose-700 border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-400/30",
    glowClass: "from-rose-500/15 via-sky-500/10 to-transparent",
  },
  {
    id: "editor",
    label: "Editor",
    desc: "Review past papers & articles, manage sponsor ads, inquiries, and moderation.",
    icon: UserCog,
    badge: "Content & Ops",
    iconClass:
      "bg-indigo-500/12 text-indigo-600 border-indigo-500/25 dark:bg-indigo-500/18 dark:text-indigo-300 dark:border-indigo-400/30",
    badgeClass:
      "bg-indigo-500/10 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-400/30",
    glowClass: "from-indigo-500/15 via-sky-500/10 to-transparent",
  },
  {
    id: "payment_manager",
    label: "Payment Manager",
    desc: "Approve, disburse, and reject withdrawals and manage payout channels & limits only.",
    icon: Banknote,
    badge: "Payouts Only",
    iconClass:
      "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:bg-amber-500/18 dark:text-amber-300 dark:border-amber-400/30",
    badgeClass:
      "bg-amber-500/12 text-amber-800 border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/30",
    glowClass: "from-amber-400/20 via-emerald-500/10 to-transparent",
  },
  {
    id: "content_manager",
    label: "Academics & Content Manager",
    desc: "Manage content, categories, exams, AI study, site content, articles and past papers.",
    icon: BookOpen,
    badge: "Academics",
    iconClass:
      "bg-violet-500/12 text-violet-600 border-violet-500/25 dark:bg-violet-500/18 dark:text-violet-300 dark:border-violet-400/30",
    badgeClass:
      "bg-violet-500/10 text-violet-700 border-violet-500/25 dark:bg-violet-500/15 dark:text-violet-200 dark:border-violet-400/30",
    glowClass: "from-violet-500/15 via-sky-500/10 to-transparent",
  },
  {
    id: "author",
    label: "Author",
    desc: "Write, illustrate, and publish articles directly inside the staff studio.",
    icon: PenLine,
    badge: "Publishing",
    iconClass:
      "bg-sky-500/12 text-sky-600 border-sky-500/25 dark:bg-sky-500/18 dark:text-sky-300 dark:border-sky-400/30",
    badgeClass:
      "bg-sky-500/10 text-sky-700 border-sky-500/25 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/30",
    glowClass: "from-sky-500/18 via-blue-500/10 to-transparent",
  },
] as const;

type FloatingPropKind = "cap" | "book" | "shield" | "coin";

function Floating3DProp({ kind }: { kind: FloatingPropKind }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className="size-full drop-shadow-[0_10px_14px_rgba(2,132,199,0.28)]"
      aria-hidden="true"
    >
      {kind === "cap" && (
        <>
          <path d="M24 8 46 18 24 28 2 18Z" fill="#0284c7" />
          <path d="M12 23v10c0 3 5 6 12 6s12-3 12-6V23l-12 5.5Z" fill="#1d4ed8" />
          <path d="M39 21v13" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="39" cy="36" r="3" fill="#facc15" />
        </>
      )}
      {kind === "book" && (
        <>
          <path d="M8 9h28a4 4 0 0 1 4 4v26H12a4 4 0 0 1-4-4Z" fill="#2563eb" />
          <path d="M12 35h28v6H12a3 3 0 0 1 0-6Z" fill="#fef3c7" />
          <path d="M16 16h16M16 22h11" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {kind === "shield" && (
        <>
          <path
            d="M24 4 8 10v13c0 10.2 6.8 18.6 16 21 9.2-2.4 16-10.8 16-21V10L24 4Z"
            fill="#10b981"
          />
          <path
            d="m16 24 5.5 5.5L32.5 18.5"
            stroke="#fff"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {kind === "coin" && (
        <>
          <circle cx="24" cy="24" r="18" fill="#f59e0b" />
          <circle cx="24" cy="24" r="13.5" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.5" />
          <path
            d="M24 14v20M19.5 19c0-2 2-3.5 4.5-3.5s4.5 1.3 4.5 3.3-1.8 2.8-4.5 3.2-4.5 1.3-4.5 3.4 2 3.3 4.5 3.3 4.5-1.5 4.5-3.5"
            stroke="#92400e"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )}
    </svg>
  );
}

/** Brand emblem matching AuthShell's real-website BrandCrest. */
function PortalBrandCrest() {
  return (
    <Link
      to="/"
      className="group inline-flex min-h-10 items-center gap-2.5 rounded-xl focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:outline-none"
    >
      <div className="relative grid size-9.5 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-sky-500 via-sky-600 to-blue-700 font-serif text-lg font-bold text-white shadow-lg shadow-sky-500/30 ring-1 ring-white/40 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3">
        <span aria-hidden="true" className="s2e-nav-sheen pointer-events-none absolute inset-0" />
        <span className="relative z-10">S</span>
        <span className="absolute right-1 bottom-1 size-1.5 rounded-full bg-emerald-300 ring-1 ring-sky-700" />
      </div>
      <div className="leading-none">
        <span className="flex items-center gap-1.5 font-serif text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          <span>
            Study<span className="text-brand-gold">2</span>Earn
          </span>
          <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-300">
            OS
          </span>
        </span>
        <span className="mt-0.5 hidden sm:block text-[9.5px] font-bold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300">
          Ethiopia · Staff &amp; Admin Console
        </span>
      </div>
    </Link>
  );
}

/** Interactive 3D isometric stacked Study2Earn cube with orbiting security rings & drifting props. */
function IsometricPortalStage() {
  return (
    <div className="s2ea-preserve relative mx-auto flex h-44 w-full max-w-md items-center justify-center">
      {/* Radial core glow */}
      <div
        aria-hidden="true"
        className="s2ea-parallax absolute size-44 rounded-full bg-[radial-gradient(circle,rgba(14,165,233,0.35),rgba(245,158,11,0.14)_45%,transparent_72%)] blur-xl dark:bg-[radial-gradient(circle,rgba(56,189,248,0.42),rgba(251,191,36,0.16)_45%,transparent_72%)]"
        style={{ "--d": -10, "--z": -20 } as CSSProperties}
      />

      {/* Tilted Orbiting 3D Security Rings */}
      <div
        aria-hidden="true"
        className="s2ea-orbit-a pointer-events-none absolute size-52 rounded-full border-2 border-dashed border-sky-500/35 dark:border-sky-400/40"
      >
        <span className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-gradient-to-br from-sky-400 to-blue-600 shadow-[0_0_14px_rgba(14,165,233,0.85)]" />
      </div>
      <div
        aria-hidden="true"
        className="s2ea-orbit-b pointer-events-none absolute size-64 rounded-full border border-amber-500/35 dark:border-amber-300/35"
      >
        <span className="absolute -bottom-1.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.85)]" />
      </div>

      {/* Floating 3D micro-props at layered parallax depths */}
      {(
        [
          { kind: "cap", left: "4%", top: "6%", size: 42, depth: 26, time: 6.4, turn: -12 },
          { kind: "shield", right: "6%", top: "8%", size: 40, depth: 30, time: 7.2, turn: 10 },
          { kind: "book", left: "8%", bottom: "6%", size: 38, depth: 20, time: 5.8, turn: 9 },
          { kind: "coin", right: "8%", bottom: "10%", size: 38, depth: 24, time: 6.9, turn: -14 },
        ] as const
      ).map((p) => (
        <div
          key={p.kind}
          className="s2ea-parallax pointer-events-none absolute"
          style={
            {
              "--d": p.depth,
              "--z": 28,
              width: p.size,
              height: p.size,
              left: "left" in p ? p.left : undefined,
              right: "right" in p ? p.right : undefined,
              top: "top" in p ? p.top : undefined,
              bottom: "bottom" in p ? p.bottom : undefined,
            } as CSSProperties
          }
        >
          <div
            className="s2ea-float size-full"
            style={{ "--ft": `${p.time}s`, "--fr": `${p.turn}deg` } as CSSProperties}
          >
            <Floating3DProp kind={p.kind} />
          </div>
        </div>
      ))}

      {/* Central floating 3D isometric stacked slab emblem (from AdminPanel hero) */}
      <div
        className="s2ea-parallax relative z-10"
        style={{ "--d": 14, "--z": 40 } as CSSProperties}
      >
        <div className="s2ea-cube-float relative grid size-32 place-items-center rounded-[28px] border border-white/80 bg-white/85 shadow-[0_28px_50px_-14px_rgba(2,132,199,0.42),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl dark:border-white/20 dark:bg-slate-900/75 dark:shadow-[0_30px_56px_-14px_rgba(2,132,199,0.5)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[28px] bg-gradient-to-br from-sky-400/18 via-transparent to-amber-400/18"
          />
          <svg
            width="86"
            height="78"
            viewBox="0 0 116 104"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="relative drop-shadow-[0_14px_18px_rgba(2,132,199,0.32)]"
          >
            <defs>
              <linearGradient
                id="al-top"
                x1="22"
                y1="8"
                x2="94"
                y2="48"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#7dd3fc" />
                <stop offset="100%" stopColor="#2563eb" />
              </linearGradient>
              <linearGradient
                id="al-mid"
                x1="24"
                y1="36"
                x2="92"
                y2="66"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
              <linearGradient
                id="al-gold"
                x1="40"
                y1="10"
                x2="76"
                y2="34"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
            {/* Bottom foundation slab */}
            <path
              d="M58 56L100 72L58 88L16 72L58 56Z"
              fill="#0f172a"
              fillOpacity="0.9"
              stroke="rgba(125,211,252,0.5)"
              strokeWidth="1.2"
            />
            <path d="M16 72L58 88V97L16 81V72Z" fill="#091122" />
            <path d="M58 88L100 72V81L58 97V88Z" fill="#1e3a8a" />
            {/* Middle Azure slab */}
            <path
              d="M58 34L94 49L58 64L22 49L58 34Z"
              fill="url(#al-mid)"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="1.2"
            />
            <path d="M22 49L58 64V73L22 58V49Z" fill="#1d4ed8" />
            <path d="M58 64L94 49V58L58 73V64Z" fill="#0c4a6e" />
            {/* Top radiant slab */}
            <path
              d="M58 10L86 22L58 34L30 22L58 10Z"
              fill="url(#al-top)"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1.2"
            />
            <path d="M30 22L58 34V44L30 32V22Z" fill="#2563eb" />
            <path d="M58 34L86 22V32L58 44V34Z" fill="#1e3a8a" />
            {/* Gold diamond crest */}
            <path
              d="M58 14L70 20L58 26L46 20L58 14Z"
              fill="url(#al-gold)"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

function AdminLoginPage() {
  const admin = useAdminAccess();
  const platform = usePlatformSession();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const router = useRouter();
  const { redirect } = Route.useSearch();
  const ecYear = getEthiopianYear();

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const showDark = mounted && isDark;

  // Already signed in as admin / editor / payment_manager / author → go straight to console.
  useEffect(() => {
    if (!admin.ready || !(admin.allowed || admin.mfa)) return;
    if (redirect) router.history.push(redirect);
    else void navigate({ to: "/admin" });
  }, [admin.ready, admin.allowed, admin.mfa, navigate, router, redirect]);

  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [activeTier, setActiveTier] = useState<(typeof ROLE_TIERS)[number]["id"]>("admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [eatTime, setEatTime] = useState("");

  // Smooth pointer-driven 3D parallax state
  const [stageTilt, setStageTilt] = useState({ mx: 0, my: 0 });
  const [cardTilt, setCardTilt] = useState({ cx: 0, cy: 0 });

  const handleStageMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const mx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const my = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setStageTilt({ mx, my });
  };

  const handleCardMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const cx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const cy = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setCardTilt({ cx, cy });
  };

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  useEffect(() => {
    const tick = () => {
      try {
        setEatTime(
          new Date().toLocaleTimeString("en-GB", {
            timeZone: "Africa/Addis_Ababa",
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        );
      } catch {
        setEatTime("");
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const emailError =
    emailTouched && email.trim().length > 0 && !emailValid
      ? "Enter a valid email address."
      : undefined;
  const passwordError =
    passwordTouched && password.length === 0 ? "Enter your password." : undefined;

  const signInAsStaff = async (staffEmail: string, staffPassword: string) => {
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await staffLoginFn({ data: { email: staffEmail, password: staffPassword } });
      if (!res.ok) {
        if (res.error.code === "locked" || res.error.code === "rate_limited") {
          setCooldownSec(15);
        }
        setFormError(res.error.message);
        toast.error(res.error.message);
        return;
      }
      const user = res.data.user;
      mirrorToLegacy(user);
      notifyServerSessionChanged();
      toast.success(`Welcome back, ${user.name}!`, {
        description: `Opening ${ROLE_LABELS[user.role].en} console…`,
        icon: <ShieldCheck className="size-4 text-emerald-500" />,
      });
      if (redirect) router.history.push(redirect);
      else void navigate({ to: "/admin" });
    } catch {
      const msg = "Could not reach the server. Check your connection and try again.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setEmailTouched(true);
    setPasswordTouched(true);

    const trimmedEmail = email.trim().toLowerCase();
    if (!emailValid) {
      setFormError("Enter a valid staff email address.");
      return;
    }
    if (!password) {
      setFormError("Enter your password.");
      return;
    }
    await signInAsStaff(trimmedEmail, password);
  };

  const handleForgotSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setResetMessage(null);
    setEmailTouched(true);
    if (!emailValid) {
      setFormError("Enter your registered email address.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await forgotPasswordFn({ data: { email: email.trim().toLowerCase() } });
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      if (res.data.unavailable) {
        setFormError(
          "Email delivery isn't configured on this environment yet. Contact a platform administrator to reset your password.",
        );
        return;
      }
      setResetMessage(
        "If an active account matches that address, a password reset link has been sent.",
      );
      if (res.data.devLink) {
        setResetMessage(`Development reset link generated: ${res.data.devLink}`);
      }
    } catch {
      setFormError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    setSwitchingAccount(true);
    try {
      endMirroredSession();
      await endServerSession();
      toast.success("Signed out. You can sign in with a staff account now.");
    } finally {
      setSwitchingAccount(false);
    }
  };

  const wrongRoleSignedIn = admin.ready && admin.signedIn && !admin.allowed && !admin.mfa;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-[#060c18] dark:text-white">
      {/* ── Real-website Campus Backdrop + Soft Animated Atmosphere ── */}
      <img
        src={loginCampusBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-32 blur-[1.5px] dark:opacity-26 dark:saturate-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-sky-50/88 via-white/84 to-amber-50/76 dark:from-[#050c19]/90 dark:via-[#081326]/86 dark:to-[#0c1528]/90"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45 dark:opacity-20"
        style={{ backgroundImage: "var(--s2e-pattern)" }}
      />

      {/* Animated drifting aurora orbs */}
      <div
        aria-hidden="true"
        className="s2ea-orb-drift pointer-events-none absolute -top-24 -left-24 size-[420px] rounded-full bg-sky-400/25 blur-3xl dark:bg-sky-500/20"
        style={{ "--ot": "15s" } as CSSProperties}
      />
      <div
        aria-hidden="true"
        className="s2ea-orb-drift pointer-events-none absolute -right-28 bottom-0 size-[380px] rounded-full bg-amber-300/28 blur-3xl dark:bg-amber-500/14"
        style={{ "--ot": "19s" } as CSSProperties}
      />
      <div
        aria-hidden="true"
        className="s2ea-orb-drift pointer-events-none absolute bottom-1/4 left-1/3 size-[300px] rounded-full bg-emerald-300/18 blur-3xl dark:bg-indigo-500/16"
        style={{ "--ot": "22s" } as CSSProperties}
      />

      {/* Signature Ethiopian Tricolor Top Accent Strip */}
      <div
        aria-hidden="true"
        className="s2e-water-bar absolute inset-x-0 top-0 z-30 h-1 bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
      />

      {/* ── Real-Website Frosted Top Navigation Header ── */}
      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-6 lg:px-8">
        <PortalBrandCrest />

        <div className="flex items-center gap-2">
          {eatTime && (
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/85 px-3 py-1.5 font-mono text-[11px] font-semibold text-slate-700 shadow-2xs backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
              </span>
              <span>{eatTime}</span>
              <span className="text-[10px] text-slate-400">EAT</span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={showDark ? "Switch to light mode" : "Switch to dark mode"}
            className="grid size-9 place-items-center rounded-xl border border-slate-200/90 bg-white/85 text-slate-700 shadow-2xs backdrop-blur-md transition hover:border-sky-400 hover:text-sky-600 dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:border-sky-400/60 dark:hover:text-sky-300 cursor-pointer"
          >
            {showDark ? <Sun className="size-4 text-amber-400" /> : <Moon className="size-4" />}
          </button>

          <Link
            to="/"
            aria-label="Home"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/85 px-3 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition hover:border-sky-400 hover:text-sky-700 dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:border-sky-400/60 dark:hover:text-white"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Home</span>
          </Link>

          <Link
            to="/login"
            search={{ redirect: undefined, ref: undefined }}
            className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/90 px-3 text-xs font-bold text-sky-700 transition hover:border-sky-400 hover:bg-sky-100 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25"
          >
            Student Sign In
          </Link>
        </div>
      </header>

      {/* ── Main Split 3D Hero + Frosted Auth Card ── */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-4 pt-3 pb-10 sm:px-6 lg:min-h-[calc(100vh-88px)] lg:grid-cols-[1.15fr_minmax(400px,460px)] lg:gap-10 lg:px-8 xl:gap-14">
        {/* ── Left Interactive 3D Showcase Stage ── */}
        <section
          aria-label="Study2Earn Staff Roles"
          onPointerMove={handleStageMove}
          onPointerLeave={() => setStageTilt({ mx: 0, my: 0 })}
          style={
            {
              "--mx": stageTilt.mx.toFixed(3),
              "--my": stageTilt.my.toFixed(3),
            } as CSSProperties
          }
          className="s2ea-perspective hidden lg:block"
        >
          <div className="s2ea-tilt-stage s2ea-preserve relative overflow-hidden rounded-[32px] border border-white/95 bg-white/80 p-8 xl:p-9 shadow-[0_30px_70px_-20px_rgba(2,132,199,0.22)] ring-1 ring-slate-900/6 backdrop-blur-2xl dark:border-white/15 dark:bg-[#0b1529]/82 dark:ring-white/10 dark:shadow-[0_32px_80px_-20px_rgba(0,0,0,0.75)]">
            <div
              aria-hidden="true"
              className="s2e-water-bar pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sky-500 via-blue-600 to-amber-400"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-gradient-to-br from-sky-400/20 via-blue-500/12 to-amber-300/18 blur-3xl"
            />

            <div className="relative space-y-6">
              {/* Eyebrow badge matching SignInHero */}
              <div
                style={rise(0)}
                className="s2e-hero-rise inline-flex flex-wrap items-center gap-2 rounded-full border border-sky-200/90 bg-white/95 p-1 pr-3.5 shadow-2xs dark:border-sky-400/35 dark:bg-slate-900/90"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-600 to-blue-700 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-white">
                  <span className="size-1.5 rounded-full bg-emerald-300 animate-pulse" />
                  EC {ecYear} · RBAC Portal
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Sparkles className="size-3 text-amber-500" />
                  Server-verified permissions
                </span>
              </div>

              {/* Headline */}
              <div style={rise(1)} className="s2e-hero-rise space-y-2">
                <h2 className="font-serif text-[2.2rem] xl:text-[2.65rem] font-black leading-[1.08] tracking-tight text-slate-900 dark:text-white">
                  One Study<span className="text-brand-gold">2</span>Earn console,
                  <span className="mt-1 block bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 bg-clip-text text-transparent italic dark:from-sky-300 dark:via-blue-300 dark:to-amber-200">
                    built for every role.
                  </span>
                </h2>
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <span
                    lang="am"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/12 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/18 dark:text-amber-200"
                  >
                    <span className="rounded-sm bg-emerald-700 px-1 text-[9px] leading-4 font-extrabold text-white">
                      ET
                    </span>
                    ለአስተዳዳሪዎች፣ ክፍያ አስተዳዳሪዎች እና ሰራተኞች
                  </span>
                </div>
              </div>

              {/* Live 3D Isometric Stage */}
              <div style={rise(2)} className="s2e-hero-rise py-1">
                <IsometricPortalStage />
              </div>

              {/* Interactive 3D RBAC Role Cards (2×2 grid) */}
              <div style={rise(3)} className="s2e-hero-rise grid grid-cols-2 gap-3">
                {ROLE_TIERS.map((tier) => {
                  const Icon = tier.icon;
                  const active = activeTier === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onMouseEnter={() => setActiveTier(tier.id)}
                      onFocus={() => setActiveTier(tier.id)}
                      onClick={() => setActiveTier(tier.id)}
                      className={cn(
                        "s2ea-role-card last:odd:col-span-2 group relative overflow-hidden rounded-2xl border p-3.5 text-left cursor-pointer",
                        active
                          ? "border-sky-400/75 bg-white shadow-[0_14px_30px_-14px_rgba(2,132,199,0.4)] dark:border-sky-400/55 dark:bg-slate-900/95"
                          : "border-slate-200/80 bg-white/75 hover:border-sky-300 dark:border-white/10 dark:bg-slate-900/55 dark:hover:border-white/25",
                      )}
                    >
                      <div
                        aria-hidden="true"
                        className={cn(
                          "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-0 transition-opacity duration-300",
                          tier.glowClass,
                          active && "opacity-100",
                        )}
                      />
                      {active && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-500 via-amber-400 to-sky-500"
                        />
                      )}
                      <div className="relative flex items-start gap-2.5">
                        <span
                          className={cn(
                            "grid size-8.5 shrink-0 place-items-center rounded-xl border transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3",
                            tier.iconClass,
                          )}
                        >
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              {tier.label}
                            </p>
                            <span
                              className={cn(
                                "rounded-full border px-1.5 py-px text-[9px] font-bold whitespace-nowrap",
                                tier.badgeClass,
                              )}
                            >
                              {tier.badge}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                            {tier.desc}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Trust Strip */}
              <div
                style={rise(4)}
                className="s2e-hero-rise flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-[11px] font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  HttpOnly · Audit Logged · 5-Try Lockout
                </span>
                <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                  24h Admin / Payment · 7d Staff
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Right 3D Frosted-Glass Authentication Column ── */}
        <section
          aria-label="Staff Sign-In Form"
          className="s2ea-perspective mx-auto w-full max-w-md space-y-5 lg:max-w-none"
        >
          {/* Compact mobile 3D emblem */}
          <div className="flex flex-col items-center gap-2 text-center lg:hidden">
            <div className="s2ea-cube-float relative grid size-16 place-items-center rounded-2xl border border-white/90 bg-white/90 shadow-[0_18px_36px_-10px_rgba(2,132,199,0.4)] dark:border-white/20 dark:bg-slate-900/90">
              <svg width="46" height="42" viewBox="0 0 116 104" fill="none" aria-hidden="true">
                <path d="M58 56L100 72L58 88L16 72L58 56Z" fill="#0f172a" />
                <path d="M58 34L94 49L58 64L22 49L58 34Z" fill="#0284c7" />
                <path d="M58 10L86 22L58 34L30 22L58 10Z" fill="#38bdf8" />
                <path d="M58 14L70 20L58 26L46 20L58 14Z" fill="#fbbf24" />
              </svg>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-700 shadow-2xs dark:border-sky-400/30 dark:bg-slate-900/80 dark:text-sky-300">
              <Shield className="size-3" />
              EC {ecYear} · Staff &amp; Admin RBAC
            </span>
          </div>

          <div
            onPointerMove={handleCardMove}
            onPointerLeave={() => setCardTilt({ cx: 0, cy: 0 })}
            style={
              {
                "--cx": cardTilt.cx.toFixed(3),
                "--cy": cardTilt.cy.toFixed(3),
              } as CSSProperties
            }
            className="admin-3d-card s2ea-tilt-card relative overflow-hidden rounded-[28px] border border-white/95 bg-white/92 p-6 sm:p-8 shadow-[0_28px_72px_-20px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/6 backdrop-blur-2xl dark:border-white/15 dark:bg-[#0c162b]/90 dark:ring-white/10 dark:shadow-[0_32px_80px_-20px_rgba(0,0,0,0.82)]"
          >
            {/* Signature Ethiopian tricolor top bar */}
            <div
              aria-hidden="true"
              className="s2e-water-bar pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
            />
            {/* Dynamic pointer-reactive glare */}
            <div
              aria-hidden="true"
              className="s2ea-glare pointer-events-none absolute inset-0 opacity-70 dark:opacity-55"
            />

            <div className="relative">
              {wrongRoleSignedIn ? (
                /* Signed in with a non-staff account (student / contributor) */
                <div key="wrong-role" className="s2ea-card-flip-in space-y-5">
                  <div className="flex items-center gap-3.5">
                    <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-100 to-amber-50 text-amber-700 shadow-md shadow-amber-500/15 dark:border-amber-400/30 dark:from-amber-500/20 dark:to-amber-500/10 dark:text-amber-300">
                      <ShieldAlert className="size-6" />
                    </div>
                    <div>
                      <h1 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                        Staff access required
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Your current session cannot open /admin.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200/90 bg-slate-50/90 p-4 space-y-1.5 text-xs dark:border-white/10 dark:bg-white/[0.04]">
                    <p className="text-slate-500 dark:text-slate-400">Signed in as</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {platform.user?.name}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 break-all">
                      {platform.user?.email}
                    </p>
                    <div className="pt-1.5">
                      <span className="inline-flex rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
                        Current role:{" "}
                        {platform.user ? ROLE_LABELS[platform.user.role].en : "Student"}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Need Contributor, Author, Manager, Editor, or Administrator access? Request a
                    role upgrade from your Profile page, or sign out to switch accounts.
                  </p>

                  <div className="space-y-2.5">
                    <Link
                      to="/profile"
                      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/30 transition hover:brightness-110"
                    >
                      <span
                        aria-hidden="true"
                        className="s2e-nav-sheen pointer-events-none absolute inset-0"
                      />
                      <span className="relative">Request Role Upgrade</span>
                      <ArrowRight className="relative size-4 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                    <button
                      type="button"
                      disabled={switchingAccount}
                      onClick={() => void handleSwitchAccount()}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      {switchingAccount ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <LogOut className="size-4" />
                      )}
                      Sign out &amp; switch account
                    </button>
                  </div>
                </div>
              ) : mode === "forgot" ? (
                /* Inline password reset request */
                <div key="forgot" className="s2ea-card-flip-in space-y-5">
                  <div className="flex items-center gap-3.5">
                    <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-sky-300/60 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-lg shadow-sky-500/25">
                      <Mail className="size-5" />
                    </div>
                    <div>
                      <h1 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                        Reset staff password
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        We&apos;ll send a one-time reset link if an account exists.
                      </p>
                    </div>
                  </div>

                  <form
                    method="post"
                    className="space-y-4"
                    onSubmit={handleForgotSubmit}
                    noValidate
                  >
                    <div className="space-y-1.5">
                      <label
                        htmlFor="reset-email"
                        className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                      >
                        Registered email
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="reset-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          required
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          onBlur={() => setEmailTouched(true)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/90 py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-white/15 dark:bg-[#071124]/90 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-sky-400/70"
                        />
                      </div>
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-200"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-500 dark:text-rose-400" />
                          <span>{formError}</span>
                        </div>
                        {/isn't configured/i.test(formError) && (
                          <Link
                            to="/contact"
                            search={{ topic: "support", placement: undefined }}
                            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                          >
                            Contact Support to recover access
                            <ArrowRight className="size-3" />
                          </Link>
                        )}
                      </div>
                    )}
                    {resetMessage && (
                      <div
                        role="status"
                        className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 break-all dark:border-emerald-500/35 dark:bg-emerald-950/45 dark:text-emerald-200"
                      >
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{resetMessage}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={!mounted || submitting}
                      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/30 transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      <span
                        aria-hidden="true"
                        className="s2e-nav-sheen pointer-events-none absolute inset-0"
                      />
                      {submitting ? (
                        <>
                          <Loader2 className="relative size-4 animate-spin" />
                          <span className="relative">Sending link…</span>
                        </>
                      ) : (
                        <span className="relative">Send reset link</span>
                      )}
                    </button>
                  </form>

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setMode("signin");
                        setFormError(null);
                        setResetMessage(null);
                      }}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                    >
                      <ArrowLeft className="size-3.5" />
                      Back to sign in
                    </button>
                    <Link
                      to="/forgot-password"
                      search={{ from: "admin", email: email.trim() || undefined }}
                      className="font-semibold text-sky-600 transition hover:underline dark:text-sky-400"
                    >
                      Open full page
                    </Link>
                  </div>
                </div>
              ) : (
                /* Main Staff & Admin Sign-In Form */
                <div key="signin" className="s2ea-card-flip-in space-y-5">
                  <div className="flex items-center gap-3.5">
                    <div className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 shadow-lg shadow-sky-500/30 ring-1 ring-white/40">
                      <span
                        aria-hidden="true"
                        className="s2e-nav-sheen pointer-events-none absolute inset-0"
                      />
                      <KeyRound className="relative size-5 text-amber-200" />
                    </div>
                    <div>
                      <h1 className="font-serif text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                        Staff &amp; Admin Sign In
                      </h1>
                      <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        Administrators, Editors, Managers &amp; Authors
                      </p>
                    </div>
                  </div>

                  {/* Optional Google Sign-In (only rendered when server credentials are set) */}
                  <div className="space-y-3">
                    <GoogleButton
                      label="Continue with Google"
                      redirectTo={redirect ?? "/admin"}
                      dividerLabel="or continue with email"
                    />
                  </div>

                  <form method="post" className="space-y-4" onSubmit={handleSubmit} noValidate>
                    {/* Email */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="admin-email"
                        className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                      >
                        Work / Account email
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="admin-email"
                          type="email"
                          name="email"
                          autoComplete="email"
                          required
                          aria-invalid={Boolean(emailError)}
                          aria-describedby={emailError ? "admin-email-err" : undefined}
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          onBlur={() => setEmailTouched(true)}
                          className={cn(
                            "w-full rounded-xl border bg-slate-50/90 py-3 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#071124]/90 dark:text-white dark:placeholder:text-slate-500",
                            emailError
                              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                              : "border-slate-200 focus:border-sky-500 focus:ring-sky-500/20 dark:border-white/15 dark:focus:border-sky-400/70 dark:focus:ring-sky-500/25",
                          )}
                        />
                        {email.trim().length > 0 && emailValid && (
                          <CheckCircle2
                            aria-hidden="true"
                            className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-emerald-500"
                          />
                        )}
                      </div>
                      {emailError && (
                        <p
                          id="admin-email-err"
                          className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                        >
                          {emailError}
                        </p>
                      )}
                    </div>

                    {/* Password */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="admin-password"
                          className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setMode("forgot");
                            setFormError(null);
                            setResetMessage(null);
                          }}
                          className="text-[11px] font-semibold text-sky-600 transition hover:text-sky-700 hover:underline dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="admin-password"
                          type={showPassword ? "text" : "password"}
                          name="password"
                          autoComplete="current-password"
                          required
                          aria-invalid={Boolean(passwordError)}
                          aria-describedby={passwordError ? "admin-password-err" : undefined}
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          onBlur={() => {
                            setPasswordTouched(true);
                            setCapsLock(false);
                          }}
                          onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                          onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                          className={cn(
                            "w-full rounded-xl border bg-slate-50/90 py-3 pl-10 pr-12 text-sm text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#071124]/90 dark:text-white dark:placeholder:text-slate-500",
                            passwordError
                              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                              : "border-slate-200 focus:border-sky-500 focus:ring-sky-500/20 dark:border-white/15 dark:focus:border-sky-400/70 dark:focus:ring-sky-500/25",
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/5 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                      {capsLock && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="size-3" />
                          Caps Lock is on
                        </p>
                      )}
                      {passwordError && (
                        <p
                          id="admin-password-err"
                          className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                        >
                          {passwordError}
                        </p>
                      )}
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-200"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-500 dark:text-rose-400" />
                          <span>{formError}</span>
                        </div>
                        {/isn't configured/i.test(formError) && (
                          <Link
                            to="/contact"
                            search={{ topic: "support", placement: undefined }}
                            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                          >
                            Contact Support to recover access
                            <ArrowRight className="size-3" />
                          </Link>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={!mounted || submitting || cooldownSec > 0}
                      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-sky-600/30 transition hover:-translate-y-0.5 hover:brightness-110 hover:shadow-xl hover:shadow-sky-600/35 active:translate-y-0 active:scale-[0.99] disabled:opacity-60 disabled:hover:translate-y-0 cursor-pointer"
                    >
                      <span
                        aria-hidden="true"
                        className="s2e-nav-sheen pointer-events-none absolute inset-0"
                      />
                      {submitting ? (
                        <>
                          <Loader2 className="relative size-4 animate-spin" />
                          <span className="relative">Verifying credentials…</span>
                        </>
                      ) : cooldownSec > 0 ? (
                        <>
                          <Lock className="relative size-4 text-amber-200" />
                          <span className="relative">Please wait {cooldownSec}s…</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="relative size-4 text-amber-200 transition-transform group-hover:scale-110" />
                          <span className="relative">Sign in to Console</span>
                          <ArrowRight className="relative size-4 transition-transform group-hover:translate-x-0.5" />
                        </>
                      )}
                    </button>
                  </form>

                  {/* Role request prompt */}
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/85 px-4 py-3 text-center text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.035] dark:text-slate-300">
                    <p>Need Author, Manager, Editor, or Admin access?</p>
                    <Link
                      to="/profile"
                      className="mt-1 inline-flex items-center gap-1 whitespace-nowrap font-bold text-sky-600 transition hover:text-sky-700 hover:underline dark:text-sky-300 dark:hover:text-sky-200"
                    >
                      Request a role on your profile
                      <ArrowRight className="size-3" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Mobile role pills */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 lg:hidden">
            {ROLE_TIERS.map(({ id, label, badgeClass }) => (
              <span
                key={id}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm",
                  badgeClass,
                )}
              >
                {label}
              </span>
            ))}
          </div>

          {/* Footer links & security posture */}
          <div className="flex flex-col items-center gap-2 text-center text-[11px] text-slate-600 dark:text-slate-300">
            <div className="flex w-full items-center justify-between px-1 font-medium">
              <Link
                to="/login"
                search={{ redirect: undefined, ref: undefined }}
                className="transition hover:text-sky-700 dark:hover:text-white"
              >
                Student Portal Sign In
              </Link>
              <Link to="/contact" className="transition hover:text-sky-700 dark:hover:text-white">
                Contact Support
              </Link>
            </div>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              24h admin &amp; payment / 7d staff session · 5-try lockout · Server RBAC · Audit
              logged
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
