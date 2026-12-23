import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Rocket,
  Shield,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useAdminAccess } from "@/hooks/use-admin-access";
import { useAuth } from "@/hooks/use-auth";
import {
  endMirroredSession,
  endServerSession,
  linkServerLogin,
} from "@/lib/platform/legacy-bridge";
import { safeRedirect } from "@/lib/platform/session-expiry";
import { cn } from "@/lib/utils";

// One-click test sign-in needs BOTH a dev server and VITE_ENABLE_DEMO="true". A production build
// folds this to `false`, so the buttons and the test passwords are not in the bundle at all.
const ENABLE_DEMO = import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === "true";

export const Route = createFileRoute("/admin/login")({
  // Where to return to inside the admin console after signing in (a session that ended, say).
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const to = safeRedirect(search.redirect);
    return to && /^\/admin($|[/?#])/.test(to) ? { redirect: to } : {};
  },
  head: () => ({
    meta: [
      { title: "Admin & Developer Sign In — Study2Earn" },
      {
        name: "description",
        content: "Authorised Study2Earn platform administrators and developers only.",
      },
    ],
  }),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const { updateProfile } = useAuth();
  const admin = useAdminAccess();
  const navigate = useNavigate();
  const router = useRouter();
  const { redirect } = Route.useSearch();

  // Already signed in as admin/dev → go straight to dashboard
  useEffect(() => {
    if (!admin.ready || !admin.allowed) return;
    if (redirect) router.history.push(redirect);
    else void navigate({ to: "/admin" });
  }, [admin.ready, admin.allowed, navigate, router, redirect]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const emailError =
    emailTouched && email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? "Enter a valid email address"
      : undefined;
  const passwordError =
    passwordTouched && password.length === 0 ? "Enter your password" : undefined;

  // Only the server decides who is an administrator.
  const signInAsStaff = async (staffEmail: string, staffPassword: string) => {
    setFormError(null);
    setSubmitting(true);
    try {
      const user = await linkServerLogin(staffEmail, staffPassword);
      if (!user) {
        const msg = "Invalid administrator email or password.";
        setFormError(msg);
        toast.error(msg);
        return;
      }
      if (user.role !== "admin" && user.role !== "editor") {
        endMirroredSession();
        await endServerSession();
        const msg = "This account does not have administrator permissions.";
        setFormError(msg);
        toast.error(msg);
        return;
      }
      const isDeveloper = user.email.toLowerCase().startsWith("developer@");
      if (isDeveloper) updateProfile({ role: "developer" });
      toast.success(`Welcome back, ${user.name}!`, {
        description: "Opening the admin console…",
        icon: isDeveloper ? (
          <Rocket className="size-4 text-purple-400" />
        ) : (
          <ShieldCheck className="size-4 text-emerald-400" />
        ),
      });
      if (redirect) router.history.push(redirect);
      else void navigate({ to: "/admin" });
    } finally {
      setSubmitting(false);
    }
  };

  // Test sign-in (development with the demo flag only).
  const handleDeveloperLogin = () => {
    if (ENABLE_DEMO) void signInAsStaff("developer@study2earn.et", "dev123");
  };
  const handleAdminLogin = () => {
    if (ENABLE_DEMO) void signInAsStaff("admin@study2earn.et", "admin123");
  };

  const handleAutofill = (demoEmail: string, pass: string) => {
    setFormError(null);
    setEmail(demoEmail);
    setPassword(pass);
    setEmailTouched(false);
    setPasswordTouched(false);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    setFormError(null);
    setEmailTouched(true);
    setPasswordTouched(true);

    const trimmedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      const msg = "Invalid email address format";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (!password) {
      const msg = "Enter your password";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    await signInAsStaff(trimmedEmail, password);
  };

  return (
    <div className="min-h-screen bg-[#071020] text-white lg:grid lg:grid-cols-[440px_1fr]">
      {/* ── Left panel ── */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-white/10 bg-gradient-to-b from-[#0e1d38] via-[#0c1a33] to-[#081224] p-10 lg:flex">
        {/* Subtle grid background */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
        {/* Glow */}
        <div className="absolute -top-40 left-1/2 size-96 -translate-x-1/2 rounded-full bg-sky-500/15 blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 -right-20 size-64 rounded-full bg-brand-gold/10 blur-3xl pointer-events-none" />

        {/* Logo */}
        <Link to="/" className="relative flex items-center gap-3 group">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 font-serif text-xl font-bold text-white shadow-lg shadow-sky-500/25 transition-transform group-hover:scale-105">
            S
          </div>
          <div className="flex flex-col leading-tight">
            <span className="font-serif text-lg font-bold text-white tracking-wide">
              Study2Earn
            </span>
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-brand-gold">
              <Terminal className="size-2.5" />
              Admin &amp; Dev Portal
            </span>
          </div>
        </Link>

        {/* Middle content */}
        <div className="relative space-y-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-sky-300">
              <Code2 className="size-3 text-sky-400" />
              Developer &amp; Admin Environment
            </div>
            <h2 className="mt-4 font-serif text-3xl font-bold leading-tight text-white">
              Platform Control
              <span className="block text-slate-300">&amp; Operations Console</span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300/80">
              Sign in to manage students, books, mock exams and rewards.
            </p>
          </div>

          {/* Trust / Capability indicators */}
          <ul className="space-y-3.5">
            {[
              {
                icon: ShieldCheck,
                label: "Admin Management Suite",
                desc: "Real-time control over students, textbooks, exams, rewards & cashouts",
                color: "text-emerald-400",
                bg: "bg-emerald-500/15",
              },
              {
                icon: Activity,
                label: "System Diagnostics",
                desc: "Audit logs, automated test suite runners, and integrity monitoring",
                color: "text-amber-400",
                bg: "bg-amber-500/15",
              },
            ].map(({ icon: Icon, label, desc, color, bg }) => (
              <li key={label} className="flex items-start gap-3">
                <div
                  className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", bg)}
                >
                  <Icon className={cn("size-4", color)} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{label}</p>
                  <p className="text-[11px] leading-relaxed text-slate-300/75">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <p className="relative text-[10px] text-slate-400/70">
          © 2026 Study2Earn Ethiopia · Internal Dev &amp; Management Portal
        </p>
      </div>

      {/* ── Right panel ── */}
      <div className="flex min-h-screen items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg space-y-6">
          {/* Mobile logo */}
          <div className="flex items-center justify-between lg:hidden">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 font-serif text-base font-bold text-white shadow-md">
                S
              </div>
              <span className="font-serif text-lg font-bold text-white">Study2Earn</span>
            </Link>
            <span className="flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-300">
              <Terminal className="size-3" />
              Dev &amp; Admin
            </span>
          </div>

          {/* ══════════════════════════════════════════════════
              ONE-CLICK TEST & DEMO ACCESS BUTTONS
              ══════════════════════════════════════════════════ */}
          {ENABLE_DEMO && (
            <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-[#0e1d38] via-[#0c182e] to-slate-900 p-5 shadow-xl relative overflow-hidden">
              <div className="absolute -right-8 -top-8 size-32 rounded-full bg-sky-500/10 blur-2xl pointer-events-none" />

              <div className="flex items-center gap-2 mb-3">
                <span className="flex size-2 rounded-full bg-emerald-400" />
                <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Instant One-Click Test Sign-In
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {/* Dev button */}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDeveloperLogin}
                  className="group flex flex-col items-start rounded-xl border border-sky-400/40 bg-gradient-to-br from-sky-600 to-blue-700 p-3.5 text-left text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full mb-1.5">
                    <div className="flex size-7 items-center justify-center rounded-lg bg-white/20">
                      <Terminal className="size-4 text-white" />
                    </div>
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-bold text-slate-950 uppercase tracking-wider">
                      Full Privileges
                    </span>
                  </div>
                  <p className="font-bold text-sm text-white group-hover:text-sky-100 transition-colors">
                    Demo Developer
                  </p>
                  <p className="text-[10px] text-sky-100/90 mt-0.5 leading-snug">
                    Sign in as Fitsum (Lead Dev) with admin rights
                  </p>
                </button>

                {/* Admin button */}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleAdminLogin}
                  className="group flex flex-col items-start rounded-xl border border-white/15 bg-slate-900/80 p-3.5 text-left text-white shadow-lg transition-all hover:border-sky-400/40 hover:bg-slate-800/80 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full mb-1.5">
                    <div className="flex size-7 items-center justify-center rounded-lg bg-white/10">
                      <Shield className="size-4 text-brand-gold" />
                    </div>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-slate-200 uppercase tracking-wider">
                      Director
                    </span>
                  </div>
                  <p className="font-bold text-sm text-white group-hover:text-brand-gold transition-colors">
                    Demo Admin
                  </p>
                  <p className="text-[10px] text-slate-300/80 mt-0.5 leading-snug">
                    Sign in as Abebe Balcha (Admin) to manage students &amp; content
                  </p>
                </button>
              </div>

              {/* Quick autofill pills */}
              <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[10px] font-semibold text-slate-300/75">
                  Autofill credentials:
                </span>
                <button
                  type="button"
                  onClick={() => handleAutofill("developer@study2earn.et", "dev123")}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-mono text-sky-200 hover:bg-sky-500/20 transition-colors cursor-pointer"
                >
                  <Copy className="size-2.5" /> developer@study2earn.et
                </button>
                <button
                  type="button"
                  onClick={() => handleAutofill("admin@study2earn.et", "admin123")}
                  className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-mono text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Copy className="size-2.5" /> admin@study2earn.et
                </button>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════
              CREDENTIALS FORM CARD
              ══════════════════════════════════════════════════ */}
          <div className="rounded-2xl border border-white/10 bg-[#0e1d38]/90 p-7 shadow-2xl shadow-black/50">
            {/* Header */}
            <div className="mb-6 flex items-center gap-3.5">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-700 to-slate-800 ring-1 ring-white/10 shadow-lg">
                <KeyRound className="size-6 text-brand-gold" />
              </div>
              <div>
                <h1 className="font-serif text-xl font-bold text-white">Manual Sign In</h1>
                <p className="mt-0.5 text-xs text-slate-400">
                  Enter registered administrator or developer credentials
                </p>
              </div>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              {/* Email */}
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-email"
                  className="block text-[10px] font-bold uppercase tracking-wider text-slate-400"
                >
                  Admin / Developer Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="admin-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setEmailTouched(true)}
                    className={cn(
                      "w-full rounded-xl border bg-slate-800/60 py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 transition",
                      emailError
                        ? "border-red-500/50 focus:border-red-500/70 focus:ring-red-500/20"
                        : "border-white/15 focus:border-sky-500/60 focus:ring-sky-500/20",
                    )}
                  />
                </div>
                {emailError && <p className="text-[11px] font-medium text-red-400">{emailError}</p>}
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="admin-password"
                    className="block text-[10px] font-bold uppercase tracking-wider text-slate-400"
                  >
                    Password
                  </label>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => setPasswordTouched(true)}
                    className={cn(
                      "w-full rounded-xl border bg-slate-800/60 py-3 pl-10 pr-12 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 transition",
                      passwordError
                        ? "border-red-500/50 focus:border-red-500/70 focus:ring-red-500/20"
                        : "border-white/15 focus:border-sky-500/60 focus:ring-sky-500/20",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-slate-300"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {passwordError && (
                  <p className="text-[11px] font-medium text-red-400">{passwordError}</p>
                )}
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs font-medium text-red-200"
                >
                  {formError}
                </p>
              )}

              {/* Submit */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-sky-900/30 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Authenticating…
                    </>
                  ) : (
                    <>
                      <Shield className="size-4 text-brand-gold" />
                      Sign in with Credentials
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Links */}
          <div className="flex items-center justify-between text-xs text-slate-500 px-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 transition hover:text-slate-300"
            >
              <ArrowLeft className="size-3.5" />
              Back to Study2Earn Home
            </Link>
            <Link
              to="/login"
              search={{ redirect: undefined, ref: undefined }}
              className="inline-flex items-center gap-1.5 transition hover:text-slate-300"
            >
              Student Portal Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
