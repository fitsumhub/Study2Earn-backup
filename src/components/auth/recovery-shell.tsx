import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, KeyRound, Lock, Mail, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type RecoveryStep = 1 | 2 | 3;

const STEPS: { num: RecoveryStep; title: string; desc: string; icon: typeof Mail }[] = [
  { num: 1, title: "Request link", desc: "Enter your registered email", icon: Mail },
  { num: 2, title: "Check inbox", desc: "Open the 1-hour single-use link", icon: KeyRound },
  { num: 3, title: "New password", desc: "Update & revoke old sessions", icon: Lock },
];

/**
 * Shared 2026 split-screen layout for /forgot-password and /reset-password.
 * Uses adaptive frosted light/obsidian dark by default, or forces obsidian dark for `?from=admin`
 * to match /admin/login seamlessly.
 */
export function RecoveryShell({
  activeStep,
  completedSteps = [],
  obsidian = false,
  backTo = "login",
  children,
}: {
  activeStep: RecoveryStep;
  completedSteps?: RecoveryStep[];
  obsidian?: boolean;
  backTo?: "login" | "admin";
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative min-h-screen overflow-hidden lg:grid lg:grid-cols-[minmax(420px,44%)_1fr]",
        obsidian
          ? "dark bg-[#050b18] text-white"
          : "bg-slate-50 text-slate-900 dark:bg-[#050b18] dark:text-white",
      )}
    >
      {/* Ambient layered mesh */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-0",
          obsidian
            ? "bg-[radial-gradient(ellipse_at_top_left,rgba(14,165,233,0.14),transparent_46%),radial-gradient(ellipse_at_bottom_right,rgba(99,102,241,0.10),transparent_46%),radial-gradient(ellipse_at_bottom_left,rgba(245,158,11,0.06),transparent_40%)]"
            : "bg-[radial-gradient(ellipse_at_top_left,rgba(14,165,233,0.12),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(99,102,241,0.09),transparent_48%)] dark:bg-[radial-gradient(ellipse_at_top_left,rgba(14,165,233,0.14),transparent_46%),radial-gradient(ellipse_at_bottom_right,rgba(99,102,241,0.10),transparent_46%)]",
        )}
      />

      {/* Left editorial showcase */}
      <aside
        className={cn(
          "relative hidden flex-col justify-between overflow-hidden border-r p-10 xl:p-12 lg:flex",
          obsidian
            ? "border-white/10 bg-gradient-to-b from-[#0b1730]/95 via-[#081225]/95 to-[#050b18]/95"
            : "border-slate-200/80 bg-gradient-to-b from-white/90 via-sky-50/65 to-indigo-50/55 dark:border-white/10 dark:from-[#0b1730]/95 dark:via-[#081225]/95 dark:to-[#050b18]/95",
        )}
      >
        {/* Subtle architectural grid */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0",
            obsidian
              ? "opacity-[0.045] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)]"
              : "opacity-[0.35] [background-image:linear-gradient(rgba(14,165,233,0.14)_1px,transparent_1px),linear-gradient(90deg,rgba(14,165,233,0.14)_1px,transparent_1px)] dark:opacity-[0.045] dark:[background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)]",
          )}
          style={{ backgroundSize: "36px 36px" }}
        />

        {/* Glow orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/3 size-80 rounded-full bg-sky-400/20 blur-3xl dark:bg-sky-500/18"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-20 size-72 rounded-full bg-indigo-400/15 blur-3xl dark:bg-amber-400/10"
        />

        {/* Brand header */}
        <div className="relative flex items-center justify-between gap-4">
          <Link to="/" className="group flex items-center gap-3">
            <div className="relative grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 via-sky-500 to-blue-600 font-serif text-xl font-bold text-white shadow-lg shadow-sky-500/25 ring-1 ring-white/30 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3">
              S
            </div>
            <div className="flex flex-col leading-tight">
              <span className="font-serif text-lg font-bold tracking-tight">Study2Earn</span>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-700 dark:text-amber-300/90">
                Account Recovery
              </span>
            </div>
          </Link>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider",
              obsidian
                ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
                : "border-emerald-300/80 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-300",
            )}
          >
            <ShieldCheck className="size-3" />
            Protected
          </span>
        </div>

        {/* Center heading + 3-step rail */}
        <div className="relative my-10 space-y-8">
          <div>
            <h2 className="font-serif text-3xl xl:text-[2.35rem] font-bold leading-[1.14] tracking-tight">
              Get back into your account,
              <span className="mt-1 block bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-sky-300 dark:via-blue-200 dark:to-amber-200">
                without losing security.
              </span>
            </h2>
            <p
              className={cn(
                "mt-3 max-w-md text-sm leading-relaxed",
                obsidian ? "text-slate-300/80" : "text-slate-600 dark:text-slate-300/80",
              )}
            >
              Reset links are cryptographically random, expire after one hour, and revoke older
              sessions automatically the moment you save a new password.
            </p>
          </div>

          <ol className="space-y-3">
            {STEPS.map(({ num, title, desc, icon: Icon }) => {
              const isDone = completedSteps.includes(num);
              const isActive = activeStep === num && !isDone;
              return (
                <li
                  key={num}
                  className={cn(
                    "flex items-center gap-3.5 rounded-2xl border p-3.5 backdrop-blur-sm transition",
                    isActive
                      ? obsidian
                        ? "border-sky-400/45 bg-sky-500/12 shadow-[0_0_24px_-8px_rgba(14,165,233,0.45)]"
                        : "border-sky-400/70 bg-white shadow-sm dark:border-sky-400/45 dark:bg-sky-500/12"
                      : isDone
                        ? obsidian
                          ? "border-emerald-400/30 bg-emerald-500/8"
                          : "border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/30 dark:bg-emerald-500/8"
                        : obsidian
                          ? "border-white/8 bg-white/[0.025]"
                          : "border-slate-200/70 bg-white/60 dark:border-white/8 dark:bg-white/[0.025]",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-xl border text-xs font-bold",
                      isDone
                        ? "border-emerald-500/40 bg-emerald-500 text-white"
                        : isActive
                          ? "border-sky-500 bg-gradient-to-br from-sky-500 to-blue-600 text-white"
                          : obsidian
                            ? "border-white/15 bg-white/5 text-slate-400"
                            : "border-slate-200 bg-slate-100 text-slate-500 dark:border-white/15 dark:bg-white/5 dark:text-slate-400",
                    )}
                  >
                    {isDone ? <Check className="size-4" /> : <Icon className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-tight">
                      <span className="mr-1.5 font-mono text-[11px] opacity-60">0{num}</span>
                      {title}
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 text-xs",
                        obsidian ? "text-slate-400" : "text-slate-500 dark:text-slate-400",
                      )}
                    >
                      {desc}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="grid grid-cols-3 gap-2.5 text-[11px]">
            {[
              ["1 hour", "Single-use link"],
              ["bcrypt", "Hashed in Postgres"],
              ["All devices", "Signed out on reset"],
            ].map(([k, v]) => (
              <div
                key={k}
                className={cn(
                  "rounded-xl border px-3 py-2.5",
                  obsidian
                    ? "border-white/10 bg-white/[0.03]"
                    : "border-slate-200/80 bg-white/75 dark:border-white/10 dark:bg-white/[0.03]",
                )}
              >
                <p className="font-mono text-xs font-bold">{k}</p>
                <p
                  className={cn(
                    "mt-0.5 text-[10.5px]",
                    obsidian ? "text-slate-400" : "text-slate-500 dark:text-slate-400",
                  )}
                >
                  {v}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div
          className={cn(
            "relative flex items-center justify-between gap-2 border-t pt-5 text-[11px]",
            obsidian
              ? "border-white/10 text-slate-400"
              : "border-slate-200/80 text-slate-500 dark:border-white/10 dark:text-slate-400",
          )}
        >
          <span>© 2026 Study2Earn Ethiopia</span>
          <span>No-leak recovery · Audit logged</span>
        </div>
      </aside>

      {/* Right recovery surface */}
      <main className="relative flex min-h-screen flex-col items-center justify-between px-4 py-6 sm:px-8 sm:py-8">
        {/* Top bar */}
        <div className="flex w-full max-w-md items-center justify-between gap-3">
          <Link
            to={backTo === "admin" ? "/admin/login" : "/login"}
            search={backTo === "login" ? { redirect: undefined, ref: undefined } : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition",
              obsidian
                ? "text-slate-300 hover:bg-white/5 hover:text-white"
                : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white",
            )}
          >
            <ArrowLeft className="size-3.5" />
            {backTo === "admin" ? "Staff Sign In" : "Sign In"}
          </Link>

          <Link to="/" className="flex items-center gap-2 lg:hidden">
            <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 font-serif text-base font-bold text-white shadow-sm">
              S
            </span>
            <span className="font-serif text-base font-bold">Study2Earn</span>
          </Link>

          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider",
              obsidian
                ? "border-sky-400/25 bg-sky-500/10 text-sky-200"
                : "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-400/25 dark:bg-sky-500/10 dark:text-sky-200",
            )}
          >
            Step {activeStep}/3
          </span>
        </div>

        {/* Center frosted card */}
        <div className="my-6 w-full max-w-md space-y-5">
          {/* Compact mobile step bar */}
          <div className="grid grid-cols-3 gap-1.5 lg:hidden" aria-hidden="true">
            {STEPS.map((s) => {
              const isDone = completedSteps.includes(s.num);
              const isActive = activeStep === s.num && !isDone;
              return (
                <div
                  key={s.num}
                  className={cn(
                    "h-1.5 rounded-full transition-colors",
                    isDone
                      ? "bg-emerald-500"
                      : isActive
                        ? "bg-sky-500"
                        : obsidian
                          ? "bg-white/10"
                          : "bg-slate-200 dark:bg-white/10",
                  )}
                />
              );
            })}
          </div>

          <div
            className={cn(
              "relative overflow-hidden rounded-3xl border p-6 sm:p-8 backdrop-blur-xl",
              obsidian
                ? "border-white/12 bg-[#0c162b]/90 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.8)]"
                : "border-slate-200/90 bg-white/90 shadow-[0_20px_60px_-20px_rgba(15,23,42,0.12)] dark:border-white/12 dark:bg-[#0c162b]/90 dark:shadow-[0_24px_80px_-20px_rgba(0,0,0,0.8)]",
            )}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/70 to-transparent"
            />
            {children}
          </div>
        </div>

        {/* Bottom utility links */}
        <div
          className={cn(
            "flex w-full max-w-md flex-col items-center gap-2 text-center text-[11px]",
            obsidian ? "text-slate-300" : "text-slate-500 dark:text-slate-300",
          )}
        >
          <div className="flex w-full items-center justify-between px-1">
            <Link to="/admin/login" className="transition hover:text-sky-600 dark:hover:text-white">
              Staff &amp; Admin Portal
            </Link>
            <Link
              to="/contact"
              search={{ topic: "support", placement: undefined }}
              className="transition hover:text-sky-600 dark:hover:text-white"
            >
              Contact Support
            </Link>
          </div>
          <p
            className={cn(
              "text-[10.5px]",
              obsidian ? "text-slate-400" : "text-slate-400 dark:text-slate-400",
            )}
          >
            no-store · same-origin · Single-use SHA-256 hashed tokens
          </p>
        </div>
      </main>
    </div>
  );
}
