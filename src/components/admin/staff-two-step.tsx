import { useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { renderSVG } from "uqr";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { startStaffMfaFn, submitStaffMfaFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { ROLE_LABELS, type Role } from "@/lib/platform/constants";

/** Shown in place of the console until a member of staff completes the second sign-in step. */
export function StaffTwoStep({ role, enrolled }: { role: Role; enrolled: boolean }) {
  const qc = useQueryClient();
  const session = usePlatformSession();
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const openConsole = async () => {
    await session.refresh();
    // Console data asked for before the second step was refused; ask again.
    await qc.invalidateQueries();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      const done = await unwrap(submitStaffMfaFn({ data: { code, setup: !enrolled } }));
      if (done.recoveryCodes) setRecovery(done.recoveryCodes);
      else await openConsole();
    });
  };

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4 dark:bg-slate-950">
      <section className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 text-card-foreground shadow-sm">
        <header className="space-y-1.5">
          <ShieldCheck className="size-7 text-emerald-600" aria-hidden="true" />
          <h1 className="font-serif text-xl font-bold">
            {recovery
              ? "Save your recovery codes"
              : enrolled
                ? "Enter your sign-in code"
                : "Set up two-step sign-in"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {recovery
              ? "Each code works once if you lose your phone. They are not shown again, so keep them somewhere safe."
              : enrolled
                ? "Open your authenticator app and type the 6-digit code for Study2Earn. A recovery code works too."
                : `${ROLE_LABELS[role].en} accounts need a code from your phone as well as a password.`}
          </p>
        </header>

        {recovery ? (
          <>
            <ul className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/50 p-4 font-mono text-sm">
              {recovery.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <Button className="w-full" onClick={() => void openConsole()}>
              I have saved them, open the console
            </Button>
          </>
        ) : !enrolled && !setup ? (
          <Button
            className="w-full"
            disabled={busy}
            onClick={() => void attempt(async () => setSetup(await unwrap(startStaffMfaFn())))}
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            Start setup
          </Button>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {setup && (
              <div className="space-y-3 text-sm">
                <p>
                  Scan this with Google Authenticator, Microsoft Authenticator or a similar app.
                </p>
                <div
                  role="img"
                  aria-label="QR code for your authenticator app"
                  className="mx-auto w-44 rounded-lg bg-white p-2"
                  dangerouslySetInnerHTML={{ __html: renderSVG(setup.uri) }}
                />
                <p className="text-muted-foreground">
                  On this phone?{" "}
                  <a className="font-semibold underline" href={setup.uri}>
                    Open your authenticator app
                  </a>
                  , or type this key:
                </p>
                <code className="block break-all rounded-lg bg-muted p-2 text-xs">
                  {setup.secret}
                </code>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="two-step-code">{setup ? "6-digit code" : "Code"}</Label>
              <Input
                id="two-step-code"
                autoFocus
                autoComplete="one-time-code"
                inputMode={setup ? "numeric" : "text"}
                maxLength={20}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <Button className="w-full" type="submit" disabled={busy || code.trim().length < 6}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              Continue
            </Button>
          </form>
        )}

        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        {!recovery && (
          <button
            type="button"
            className="text-sm text-muted-foreground underline"
            onClick={() => void session.signOut()}
          >
            Sign out
          </button>
        )}
      </section>
    </main>
  );
}
