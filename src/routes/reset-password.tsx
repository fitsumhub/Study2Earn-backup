import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";

import { RecoveryShell } from "@/components/auth/recovery-shell";
import { PasswordStrength } from "@/components/password-strength";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPasswordFn, verifyResetTokenFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { LIMITS } from "@/lib/platform/constants";
import { buildSeoHead } from "@/lib/seo-metadata";

/** Target of the "Reset your password" email (valid for one hour, single use). */
export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): { token?: string } => ({
    token:
      typeof s.token === "string" && /^[A-Za-z0-9_-]{10,200}$/.test(s.token) ? s.token : undefined,
  }),
  head: () =>
    buildSeoHead({
      title: "Choose a new password | Study2Earn",
      description: "Set a new password for your Study2Earn account.",
      path: "/reset-password",
      noindex: true,
    }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  const [tokenState, setTokenState] = useState<"checking" | "valid" | "invalid">(
    token ? "checking" : "invalid",
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!token) {
      setTokenState("invalid");
      return;
    }
    let cancelled = false;
    setTokenState("checking");
    void unwrap(verifyResetTokenFn({ data: { token } }))
      .then((res) => {
        if (!cancelled) setTokenState(res.valid ? "valid" : "invalid");
      })
      .catch(() => {
        if (!cancelled) setTokenState("valid");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const tooShort = password.length > 0 && password.length < LIMITS.passwordMin;
  const mismatch = confirm.length > 0 && confirm !== password;
  const matched =
    confirm.length > 0 && confirm === password && password.length >= LIMITS.passwordMin;

  const submit = async () => {
    if (!token || busy) return;
    setError(null);
    setBusy(true);
    try {
      await unwrap(resetPasswordFn({ data: { token, password } }));
      setDone(true);
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      if (/invalid|expired/i.test(msg)) setTokenState("invalid");
    } finally {
      setBusy(false);
    }
  };

  return (
    <RecoveryShell activeStep={3} completedSteps={done ? [1, 2, 3] : [1, 2]} backTo="login">
      {done ? (
        <div className="space-y-5 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-600 shadow-sm dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CheckCircle2 className="size-7" />
          </div>
          <div>
            <h1 className="font-serif text-2xl sm:text-[1.75rem] font-bold tracking-tight">
              Password updated
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              All previous sessions across every device have been signed out. Sign in again with
              your new password.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <Link
              to="/login"
              search={{ redirect: undefined, ref: undefined }}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:brightness-110"
            >
              Sign in now
              <ArrowRight className="size-4" />
            </Link>
            <Button
              variant="outline"
              className="h-11 w-full rounded-xl dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
              asChild
            >
              <Link to="/admin/login">Staff &amp; Admin Sign In</Link>
            </Button>
          </div>
        </div>
      ) : tokenState === "checking" ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <div className="grid size-12 place-items-center rounded-2xl border border-sky-200 bg-sky-50 dark:border-sky-400/25 dark:bg-sky-500/15">
            <Loader2 className="size-5 animate-spin text-sky-600 dark:text-sky-300" />
          </div>
          <div>
            <p className="text-sm font-semibold">Verifying reset link…</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Checking validity without consuming it.
            </p>
          </div>
        </div>
      ) : !token || tokenState === "invalid" ? (
        <div className="space-y-5 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300">
            <KeyRound className="size-7" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-tight">
              {!token ? "This link is incomplete" : "Reset link expired"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Password reset links expire after 1 hour and can only be used once. Request a fresh
              link to continue.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <Link
              to="/forgot-password"
              search={{ from: undefined, email: undefined }}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:brightness-110"
            >
              Request a new link
              <ArrowRight className="size-4" />
            </Link>
            <Button variant="ghost" className="w-full text-xs" asChild>
              <Link to="/login" search={{ redirect: undefined, ref: undefined }}>
                Back to Sign In
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <form
          method="post"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="space-y-5"
        >
          <div className="flex items-center gap-3.5">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-indigo-50 text-sky-600 shadow-inner dark:border-sky-400/25 dark:from-sky-500/20 dark:to-indigo-500/15 dark:text-sky-300">
              <Lock className="size-5" />
            </div>
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
                Choose a new password
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Link verified · use a strong, unique password.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="rp-new"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                New password
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <Input
                  id="rp-new"
                  name="new-password"
                  type={showPwd ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  onBlur={() => setCapsLock(false)}
                  className="h-12 rounded-xl pl-10 pr-11 text-sm dark:border-white/15 dark:bg-[#071124]/90 dark:text-white"
                  aria-invalid={tooShort || undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
                >
                  {showPwd ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <PasswordStrength password={password} />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="rp-confirm"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Confirm new password
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <Input
                  id="rp-confirm"
                  name="confirm-password"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  onBlur={() => setCapsLock(false)}
                  className="h-12 rounded-xl pl-10 pr-11 text-sm dark:border-white/15 dark:bg-[#071124]/90 dark:text-white"
                  aria-invalid={mismatch || undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {mismatch && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  The two passwords do not match.
                </p>
              )}
              {matched && (
                <p className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" /> Passwords match
                </p>
              )}
            </div>

            {capsLock && (
              <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-300">
                <AlertTriangle className="size-3.5" /> Caps Lock is on
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              !mounted || busy || password.length < LIMITS.passwordMin || confirm !== password
            }
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving password…
              </>
            ) : (
              <>
                Save new password
                <ArrowRight className="size-4" />
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500 dark:border-white/8 dark:bg-white/[0.03] dark:text-slate-400">
            <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Hashed with bcrypt · older sessions revoked instantly.</span>
          </div>
        </form>
      )}
    </RecoveryShell>
  );
}
