import { Eye, EyeOff, Loader2, LogIn, UserPlus } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";

import { GoogleButton } from "@/components/auth/google-button";
import { forgotPasswordFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import type { SessionUser } from "@/lib/platform/constants";
import { LIMITS } from "@/lib/platform/constants";

/**
 * One sign-in / create-account dialog for every feature that needs a real account (save, comment,
 * submit a paper, write). Call `requestAuth("why")` from anywhere; it resolves with the signed-in
 * user, or null if the person closes the dialog. Mount <AuthDialogHost /> once, in the root.
 */
type Req = { reason?: string; resolve: (u: SessionUser | null) => void };
let pending: Req | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function requestAuth(reason?: string): Promise<SessionUser | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    pending?.resolve(null);
    pending = { reason, resolve };
    emit();
  });
}

function settle(user: SessionUser | null) {
  const p = pending;
  pending = null;
  emit();
  p?.resolve(user);
}

export function AuthDialogHost() {
  const req = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => pending,
    () => null,
  );
  const { t } = useLang();
  const session = usePlatformSession();
  const legacy = useAuth();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [university, setUniversity] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Start fresh each time it opens; pre-fill from the browser-only account when there is one.
  useEffect(() => {
    if (!req) return;
    setMode("signin");
    setPassword("");
    setError(null);
    setInfo(null);
    setShow(false);
    setEmail(legacy.loggedIn && legacy.user?.email ? legacy.user.email : "");
    setName(legacy.loggedIn && legacy.user?.name ? legacy.user.name : "");
    setUniversity(legacy.loggedIn && legacy.user?.university ? legacy.user.university : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === "forgot") {
        const res = await unwrap(forgotPasswordFn({ data: { email } }));
        if (res.unavailable)
          setError(
            "Password reset by email isn't set up on this site yet. Please contact support.",
          );
        else
          setInfo(
            res.devLink
              ? `Development mode — no email is sent. Open this link to reset: ${res.devLink}`
              : "If that email has an account, a reset link is on its way. Check your inbox.",
          );
      } else if (mode === "signin") {
        settle(await session.signIn(email, password));
      } else {
        settle(
          await session.signUp({
            name,
            email,
            password,
            university: university || null,
            legacyId: legacy.loggedIn ? (legacy.user?.id ?? null) : null,
          }),
        );
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!req} onOpenChange={(o) => !o && settle(null)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">
            {mode === "signup"
              ? t("common.signUp")
              : mode === "forgot"
                ? t("auth.forgot")
                : t("common.signIn")}
          </DialogTitle>
          <DialogDescription>{req?.reason ?? t("auth.signInReason")}</DialogDescription>
        </DialogHeader>

        {mode !== "forgot" && (
          <div className="space-y-3 empty:hidden">
            <GoogleButton
              label="Continue with Google"
              useCurrentPath
              dividerLabel="or continue with email"
            />
          </div>
        )}
        <form method="post" onSubmit={submit} className="space-y-3" noValidate>
          {mode === "signup" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-name">{t("auth.name")}</Label>
              <Input
                id="auth-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="auth-email">{t("auth.email")}</Label>
            <Input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
              required
            />
          </div>
          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-password">{t("auth.password")}</Label>
              <div className="relative">
                <Input
                  id="auth-password"
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {mode === "signup" && (
                <p className="text-xs text-muted-foreground">
                  At least {LIMITS.passwordMin} characters.
                </p>
              )}
            </div>
          )}
          {mode === "signup" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-uni">
                {t("auth.university")} <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="auth-uni"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                autoComplete="organization"
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}
          {info && (
            <p
              role="status"
              className="break-words rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              {info}
            </p>
          )}

          <Button type="submit" disabled={busy} className="w-full gap-2">
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : mode === "signup" ? (
              <UserPlus className="size-4" />
            ) : (
              <LogIn className="size-4" />
            )}
            {mode === "signup"
              ? t("common.signUp")
              : mode === "forgot"
                ? "Send reset link"
                : t("common.signIn")}
          </Button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {mode === "signin" ? (
            <>
              <button
                type="button"
                className="font-medium text-sky-700 hover:underline dark:text-sky-300"
                onClick={() => setMode("forgot")}
              >
                {t("auth.forgot")}
              </button>
              <span className="text-muted-foreground">
                {t("auth.noAccount")}{" "}
                <button
                  type="button"
                  className="font-semibold text-sky-700 hover:underline dark:text-sky-300"
                  onClick={() => setMode("signup")}
                >
                  {t("common.signUp")}
                </button>
              </span>
            </>
          ) : (
            <button
              type="button"
              className="font-medium text-sky-700 hover:underline dark:text-sky-300"
              onClick={() => setMode("signin")}
            >
              {t("auth.haveAccount")} {t("common.signIn")}
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
