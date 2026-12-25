import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { useState } from "react";

import { resetPasswordFn, verifyResetTokenFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { LIMITS } from "@/lib/platform/constants";
import { buildSeoHead } from "@/lib/seo-metadata";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Target of the "Reset your password" email (valid for one hour, single use, or Supabase recovery). */
export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): { token?: string; recovery?: boolean } => ({
    token:
      typeof s.token === "string" && /^[A-Za-z0-9_-]{10,200}$/.test(s.token) ? s.token : undefined,
    recovery: s.recovery === "1" || s.recovery === 1 || s.recovery === true ? true : undefined,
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
  const { token, recovery } = Route.useSearch();
  const tokenCheck = useQuery({
    queryKey: ["reset-token-check", token],
    queryFn: () => unwrap(verifyResetTokenFn({ data: { token: token! } })),
    enabled: Boolean(token && !recovery),
    staleTime: 0,
    retry: false,
  });
  const canReset = Boolean(recovery || (token && tokenCheck.data?.valid));
  const checkingToken = Boolean(token && !recovery && tokenCheck.isPending);
  const invalidToken = Boolean(token && !recovery && (tokenCheck.isError || (tokenCheck.isSuccess && !tokenCheck.data.valid)));
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const tooShort = password.length > 0 && password.length < LIMITS.passwordMin;
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async () => {
    if (!canReset) return;
    setError(null);
    setBusy(true);
    try {
      await unwrap(resetPasswordFn({ data: { token, password } }));
      setDone(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-12 sm:py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          {done ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
              <h1 className="mt-3 font-serif text-2xl font-bold">Password changed</h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                For your security you've been signed out on every device. Sign in with your new
                password.
              </p>
              <Button className="mt-6" asChild>
                <Link to="/login" search={{ redirect: undefined, ref: undefined }}>
                  Sign in
                </Link>
              </Button>
            </div>
          ) : checkingToken ? (
            <div className="py-8 text-center">
              <Loader2 className="mx-auto size-8 animate-spin text-sky-600" />
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                Checking your reset link…
              </p>
            </div>
          ) : !canReset || invalidToken ? (
            <div className="text-center">
              <KeyRound className="mx-auto size-10 text-slate-400" />
              <h1 className="mt-3 font-serif text-2xl font-bold">
                This link is invalid or has expired
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Open the link from the email exactly as it was sent, or request a new one from the
                sign-in page (“Forgot password?”).
              </p>
              <Button className="mt-6" asChild>
                <Link to="/login" search={{ redirect: undefined, ref: undefined }}>
                  Request a new link
                </Link>
              </Button>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <h1 className="font-serif text-2xl font-bold">Choose a new password</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Use at least {LIMITS.passwordMin} characters. This link works once, within an hour
                of the email.
              </p>
              <div className="mt-6 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="rp-new">New password</Label>
                  <div className="relative">
                    <Input
                      id="rp-new"
                      type={showPwd ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10"
                      aria-invalid={tooShort || undefined}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label={showPwd ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showPwd ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  {tooShort && (
                    <p className="text-xs font-medium text-rose-600">
                      Use at least {LIMITS.passwordMin} characters.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rp-confirm">Repeat it</Label>
                  <div className="relative">
                    <Input
                      id="rp-confirm"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      className="pr-10"
                      aria-invalid={mismatch || undefined}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  {mismatch && (
                    <p className="text-xs font-medium text-rose-600">
                      The two passwords are different.
                    </p>
                  )}
                </div>
              </div>
              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                >
                  {error}
                </p>
              )}
              <Button
                type="submit"
                className="mt-6 w-full"
                disabled={busy || password.length < LIMITS.passwordMin || confirm !== password}
              >
                {busy && <Loader2 className="mr-1 size-4 animate-spin" />}
                Save new password
              </Button>
              <p className="mt-4 text-center text-xs text-slate-500">
                Remembered it?{" "}
                <Link
                  to="/"
                  className="font-semibold text-sky-700 hover:underline dark:text-sky-300"
                >
                  Back to Study2Earn
                </Link>
              </p>
            </form>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
