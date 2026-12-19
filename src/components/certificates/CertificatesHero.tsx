import { useId, type FormEvent } from "react";
import { ArrowRight, GraduationCap, ShieldCheck, Sparkles } from "lucide-react";

import { CertificateArtwork } from "@/components/certificates/CertificateArtwork";
import {
  CATEGORY_ICONS,
  paperForTier,
  todayLong,
  type ModalTab,
} from "@/components/certificates/certificate-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EvaluatedCertificate } from "@/lib/certificate-evaluation";
import { cn } from "@/lib/utils";

interface CertificatesHeroProps {
  overallPct: number;
  claimedCount: number;
  total: number;
  readyCount: number;
  availableXp: number;
  /** Unclaimed credential with the highest progress. */
  closest: EvaluatedCertificate | null;
  /** Credential shown as the specimen on the right. */
  featured: EvaluatedCertificate | null;
  /** Second sheet peeking out behind the featured one. */
  backdrop: EvaluatedCertificate | null;
  studentName: string;
  university: string;
  verifyLabel: string;
  serialFor: (certId: string) => string;
  issueDateFor: (certId: string) => string | undefined;
  verifyValue: string;
  onVerifyChange: (value: string) => void;
  onVerifySubmit: (e: FormEvent) => void;
  onOpen: (item: EvaluatedCertificate, tab?: ModalTab) => void;
  onFilter: (key: "ready" | "claimed") => void;
}

function Rosette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="-100 -100 200 200"
      className={className}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.6"
    >
      {Array.from({ length: 24 }, (_, i) => (
        <ellipse key={i} rx="92" ry="34" transform={`rotate(${i * 7.5})`} />
      ))}
      <circle r="96" />
      <circle r="60" />
      <circle r="18" />
    </svg>
  );
}

function ReadinessRing({
  percent,
  claimed,
  total,
}: {
  percent: number;
  claimed: number;
  total: number;
}) {
  const gradId = `ring${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, percent)) / 100);

  return (
    <div
      className="relative flex size-[92px] shrink-0 items-center justify-center"
      role="img"
      aria-label={`Overall honor readiness ${percent}%, ${claimed} of ${total} claimed`}
    >
      <svg viewBox="0 0 84 84" className="size-full -rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          strokeWidth="7"
          className="stroke-sky-100 dark:stroke-white/15"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-serif text-xl font-black leading-none tabular-nums text-slate-900 dark:text-white">
          {percent}%
        </span>
        <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
          ready
        </span>
      </div>
    </div>
  );
}

function KpiDivider() {
  return (
    <span
      aria-hidden="true"
      className="my-1.5 hidden w-px bg-sky-200/80 @md:block dark:bg-white/10"
    />
  );
}

function Kpi({
  label,
  value,
  suffix,
  gold,
  onClick,
}: {
  label: string;
  value: string;
  suffix?: string;
  gold?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 font-serif text-2xl font-black tabular-nums leading-none",
          gold ? "text-amber-600 dark:text-amber-300" : "text-slate-900 dark:text-white",
        )}
      >
        {value}
        {suffix && (
          <span className="ml-0.5 text-sm font-bold text-slate-400 dark:text-slate-400">
            {suffix}
          </span>
        )}
      </p>
    </>
  );

  const base = "min-w-0 px-2 py-1.5 text-left @md:px-4";
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        base,
        "cursor-pointer rounded-xl transition-colors hover:bg-sky-50/80 dark:hover:bg-white/10",
      )}
    >
      {body}
    </button>
  );
}

export function CertificatesHero({
  overallPct,
  claimedCount,
  total,
  readyCount,
  availableXp,
  closest,
  featured,
  backdrop,
  studentName,
  university,
  verifyLabel,
  serialFor,
  issueDateFor,
  verifyValue,
  onVerifyChange,
  onVerifySubmit,
  onOpen,
  onFilter,
}: CertificatesHeroProps) {
  const ClosestIcon = closest ? CATEGORY_ICONS[closest.template.category] : Sparkles;
  const closestAccent = closest?.template.themeColor.accent ?? "#0ea5e9";

  const sheet = (item: EvaluatedCertificate) => (
    <CertificateArtwork
      template={item.template}
      paper={paperForTier(item.template.tier)}
      studentName={studentName}
      university={university}
      issueDate={issueDateFor(item.template.id) ?? todayLong()}
      metricValue={item.metricDisplay}
      serialCode={serialFor(item.template.id)}
      verifyLabel={verifyLabel}
      isClaimed={item.claimed}
    />
  );

  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-sky-200/90 bg-gradient-to-br from-white via-sky-50/95 to-blue-100/85 p-6 text-slate-900 shadow-lg shadow-sky-900/5 sm:p-8 dark:border-slate-800 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] dark:text-white">
      <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />
      <div className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-sky-300/25 blur-3xl dark:bg-sky-400/10" />
      <Rosette className="pointer-events-none absolute -bottom-[260px] -right-[260px] -z-10 size-[520px] text-sky-900/[0.07] dark:text-white/[0.06]" />

      <div className="relative grid grid-cols-1 gap-8 @3xl:grid-cols-12 @3xl:items-center">
        {/* ── Copy, progress, spotlight, verification ── */}
        <div className="space-y-5 @3xl:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-300/80 bg-white/90 px-3.5 py-1 text-[11px] font-bold tracking-wide text-sky-700 backdrop-blur-md dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300">
            <GraduationCap className="size-3.5" />
            <span>Ministry Curriculum Alliance · Verified Academic Registry</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="font-serif text-3xl font-black tracking-tight text-slate-900 sm:text-[2.6rem] sm:leading-[1.08] dark:text-white">
              Academic Certificates{" "}
              <span className="whitespace-nowrap bg-gradient-to-r from-amber-500 to-orange-500 bg-clip-text text-transparent dark:from-amber-300 dark:to-orange-300">
                &amp; Honors
              </span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Each credential is earned through verified reading time, graded mock exams, chapter
              mastery and consistent study days. Meet every requirement to unlock your official
              seal, serial ID and bonus XP.
            </p>
          </div>

          <div className="flex max-w-xl items-center gap-4 rounded-2xl border border-sky-200/90 bg-white/85 p-3.5 shadow-2xs backdrop-blur-md dark:border-white/10 dark:bg-white/[0.05]">
            <ReadinessRing percent={overallPct} claimed={claimedCount} total={total} />
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-y-2 @md:grid-cols-[1fr_auto_1fr_auto_1fr] @md:gap-y-0">
              <Kpi
                label="Claimed"
                value={String(claimedCount)}
                suffix={`/${total}`}
                onClick={() => onFilter("claimed")}
              />
              <KpiDivider />
              <Kpi
                label="Ready to claim"
                value={String(readyCount)}
                gold={readyCount > 0}
                onClick={() => onFilter("ready")}
              />
              <KpiDivider />
              <Kpi label="XP available" value={`+${availableXp.toLocaleString()}`} />
            </div>
          </div>

          {closest && (
            <div className="max-w-xl rounded-2xl border border-sky-200/90 bg-white/90 p-3.5 shadow-2xs backdrop-blur-md dark:border-white/10 dark:bg-white/[0.06]">
              <div className="flex items-center gap-3">
                <div
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${closestAccent}22`, color: closestAccent }}
                >
                  <ClosestIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-300">
                    {closest.unlocked ? "Ready to claim now" : "Closest to unlocking"}
                  </p>
                  <p className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                    {closest.template.title}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div
                      role="progressbar"
                      aria-label={`${closest.template.title} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={closest.percent}
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10"
                    >
                      <div
                        className={cn(
                          "h-full rounded-full transition-[width] duration-700",
                          closest.unlocked
                            ? "bg-amber-500"
                            : "bg-gradient-to-r from-sky-500 to-blue-600",
                        )}
                        style={{ width: `${closest.percent}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
                      {closest.metCount}/{closest.totalCriteria} · {closest.percent}%
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpen(closest)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3.5 py-2 text-[11px] font-bold text-white shadow-xs transition hover:brightness-110"
                >
                  <span>{closest.unlocked ? "Claim Now" : "View Steps"}</span>
                  <ArrowRight className="size-3" />
                </button>
              </div>
            </div>
          )}

          <form
            onSubmit={onVerifySubmit}
            className="flex max-w-xl flex-col items-stretch gap-2 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-sky-600 dark:text-sky-400" />
              <Input
                id="verify-cert-code"
                name="verifyCertCode"
                aria-label="Verify credential ID"
                value={verifyValue}
                onChange={(e) => onVerifyChange(e.target.value)}
                placeholder="Verify credential ID (e.g. S2E-ETH-...)"
                className="h-9 rounded-xl border-sky-200 bg-white pl-9 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus-visible:ring-sky-500 dark:border-white/15 dark:bg-white/10 dark:text-white"
              />
            </div>
            <Button
              type="submit"
              size="sm"
              className="h-9 shrink-0 rounded-xl border-0 bg-gradient-to-r from-sky-500 to-blue-600 px-4 text-xs font-bold text-white shadow-xs hover:brightness-110"
            >
              Verify ID
            </Button>
          </form>
        </div>

        {/* ── Featured specimen ── */}
        {featured && (
          <div className="@3xl:col-span-5">
            <div className="relative mx-auto w-full max-w-[460px] px-2 pb-2 pt-3">
              {backdrop && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-4 top-1 hidden opacity-75 shadow-xl @lg:block"
                  style={{ transform: "translate(18px, 14px) rotate(5deg) scale(0.96)" }}
                >
                  {sheet(backdrop)}
                </div>
              )}
              <button
                type="button"
                onClick={() => onOpen(featured, "diploma")}
                aria-label={`Preview the ${featured.template.title} diploma`}
                className="relative block w-full -rotate-2 cursor-pointer rounded-[3px] shadow-[0_24px_48px_-16px_rgba(15,23,42,0.55)] ring-1 ring-black/10 transition-transform duration-500 hover:-translate-y-1 hover:rotate-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-500 motion-reduce:transition-none"
              >
                {sheet(featured)}
              </button>
              <p className="mt-5 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                {featured.claimed ? "Your credential" : "Specimen"} ·{" "}
                <span className="text-slate-700 dark:text-white">{featured.template.title}</span>
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
