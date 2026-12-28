import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  LifeBuoy,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { RecoveryShell } from "@/components/auth/recovery-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { buildSeoHead } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";

const RESEND_COOLDOWN_SEC = 60;

export const Route = createFileRoute("/forgot-password")({
  validateSearch: (raw: Record<string, unknown>): { from?: "admin"; email?: string } => ({
    from: raw.from === "admin" ? "admin" : undefined,
    email:
      typeof raw.email === "string" && raw.email.length <= 254 ? raw.email.trim() : undefined,
  }),
  head: () =>
    buildSeoHead({
      title: "Forgot Password — Study2Earn",
      description: "Request a secure, one-time link to reset your Study2Earn password.",
      path: "/forgot-password",
      noindex: true,
    }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { from, email: initialEmail } = Route.useSearch();
  const [email, setEmail] = useState(initialEmail ?? "");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [sent, setSent] = useState<{ email: string; devLink?: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const emailError =
    touched && email.trim().length > 0 && !emailValid
      ? "Enter a valid email address."
      : undefined;

  const sendRequest = async (targetEmail: string) => {
    setError(null);
    setUnavailable(false);
    setBusy(true);
    try {
      const res = await unwrap(forgotPasswordFn({ data: { email: targetEmail } }));
      if (res.unavailable) {
        setUnavailable(true);
        return;
      }
      setSent({ email: targetEmail, devLink: res.devLink });
      setCooldown(RESEND_COOLDOWN_SEC);
      toast.success("Password reset requested", {
        description: res.devLink
          ? "Development reset link is ready below."
          : "If an account exists, check your inbox.",
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || cooldown > 0) return;
    setTouched(true);
    const clean = email.trim().toLowerCase();
    if (!emailValid) {
      setError("Enter the email address registered with your account.");
      return;
    }
    await sendRequest(clean);
  };

  return (
    <RecoveryShell
      activeStep={sent ? 2 : 1}
      completedSteps={sent ? [1] : []}
      obsidian={from === "admin"}
      backTo={from === "admin" ? "admin" : "login"}
    >
      {sent ? (
        <div className="space-y-5">
          <div className="flex flex-col items-center text-center">
            <div className="grid size-14 place-items-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-600 shadow-sm dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="size-7" />
            </div>
            <h1 className="mt-4 font-serif text-2xl sm:text-[1.75rem] font-bold tracking-tight">
              Check your inbox
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              If an active account matches{" "}
              <strong className="break-all text-slate-900 dark:text-white">{sent.email}</strong>,
              we&apos;ve sent a one-time password reset link.
            </p>
          </div>

          <ul className="space-y-2 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-4 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.035] dark:text-slate-300">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-sky-500" />
              <span>
                Link expires in <strong>1 hour</strong> and works once.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-sky-500" />
              <span>
                Check <strong>Spam / Junk</strong> if you don&apos;t see it within 2 minutes.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>Saving a new password signs out all other devices automatically.</span>
            </li>
          </ul>

          {sent.devLink && (
            <a
              href={sent.devLink}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-bold text-sky-800 transition hover:bg-sky-100 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200"
            >
              Open dev reset link
              <ExternalLink className="size-3.5" />
            </a>
          )}

          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={busy || cooldown > 0}
              onClick={() => void sendRequest(sent.email)}
              className="h-11 w-full gap-2 rounded-xl dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {cooldown > 0 ? `Resend available in ${cooldown}s` : "Send another link"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSent(null);
                setError(null);
              }}
              className="w-full text-xs text-slate-500 dark:text-slate-300"
            >
              Use a different email address
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-indigo-50 text-sky-600 shadow-inner dark:border-sky-400/25 dark:from-sky-500/20 dark:to-indigo-500/15 dark:text-sky-300">
              <Mail className="size-5" />
            </div>
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
                Forgot password?
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                We&apos;ll email you a secure, one-time reset link.
              </p>
            </div>
          </div>

          {unavailable && (
            <div
              role="alert"
              className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
                <div>
                  <p className="font-bold">Automated email reset isn&apos;t active yet</p>
                  <p className="mt-1 opacity-90">
                    If you use Google sign-in, go back and choose{" "}
                    <strong>Continue with Google</strong>. Otherwise contact our team to recover
                    your account.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                asChild
                className="h-9 w-full gap-1.5 rounded-xl bg-white dark:border-amber-300/30 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
              >
                <Link to="/contact" search={{ topic: "support", placement: undefined }}>
                  <LifeBuoy className="size-3.5" />
                  Contact Support
                </Link>
              </Button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form method="post" onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="fp-email"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Registered email
              </Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <Input
                  id="fp-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched(true)}
                  aria-invalid={Boolean(emailError)}
                  className={cn(
                    "h-12 rounded-xl pl-10 pr-10 text-sm dark:border-white/15 dark:bg-[#071124]/90 dark:text-white dark:placeholder:text-slate-500",
                    emailError && "border-rose-400 dark:border-rose-500/60",
                  )}
                />
                {email.trim().length > 0 && emailValid && (
                  <CheckCircle2
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-emerald-500 dark:text-emerald-400"
                  />
                )}
              </div>
              {emailError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {emailError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={!mounted || busy || cooldown > 0}
              className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Sending reset link…
                </>
              ) : cooldown > 0 ? (
                `Please wait ${cooldown}s`
              ) : (
                <>
                  Send reset link
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500 dark:border-white/8 dark:bg-white/[0.03] dark:text-slate-400">
            <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Identical reply for every address — accounts stay private.</span>
          </div>
        </div>
      )}
    </RecoveryShell>
  );
}
