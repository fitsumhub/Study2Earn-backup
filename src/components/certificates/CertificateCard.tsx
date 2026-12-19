import type { MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileCheck2,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";

import { CertificateArtwork } from "@/components/certificates/CertificateArtwork";
import {
  CATEGORY_ICONS,
  certificateStatus,
  paperForTier,
  remainingLabel,
  todayLong,
  type CertificateStatus,
  type ModalTab,
} from "@/components/certificates/certificate-ui";
import { Button } from "@/components/ui/button";
import type { EvaluatedCertificate, EvaluatedCriterion } from "@/lib/certificate-evaluation";
import { cn } from "@/lib/utils";

interface CertificateCardProps {
  item: EvaluatedCertificate;
  index: number;
  serialCode: string;
  studentName: string;
  university: string;
  /** Long-form claim date; only passed for claimed credentials. */
  issueDate?: string;
  verifyLabel: string;
  copied: boolean;
  onOpen: (tab?: ModalTab) => void;
  onClaim: (e: MouseEvent) => void;
  onCopy: (e: MouseEvent) => void;
}

const FRAME: Record<CertificateStatus, string> = {
  claimed:
    "border-emerald-300/80 dark:border-emerald-700/60 shadow-[0_1px_0_0_rgba(16,185,129,0.12)]",
  ready:
    "border-amber-400/90 dark:border-amber-500/70 shadow-[0_0_0_3px_rgba(245,158,11,0.12),0_18px_40px_-18px_rgba(245,158,11,0.55)]",
  progress:
    "border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700",
};

function StatusPill({ item, className }: { item: EvaluatedCertificate; className?: string }) {
  const status = certificateStatus(item);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold shadow-md ring-1",
        status === "claimed" && "bg-emerald-600 text-white ring-emerald-800/30",
        status === "ready" && "bg-amber-400 text-slate-950 ring-amber-600/30",
        status === "progress" && "bg-slate-900/85 text-white ring-white/15 backdrop-blur-sm",
        className,
      )}
    >
      {status === "claimed" && (
        <>
          <ShieldCheck className="size-3" />
          Verified
        </>
      )}
      {status === "ready" && (
        <>
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-700/60 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2 rounded-full bg-amber-700" />
          </span>
          Ready · +{item.template.rewardXp} XP
        </>
      )}
      {status === "progress" && (
        <>
          <Lock className="size-3 opacity-80" />
          {item.metCount}/{item.totalCriteria} met
        </>
      )}
    </span>
  );
}

function MiniRing({ percent, met }: { percent: number; met: boolean }) {
  if (met) {
    return (
      <CheckCircle2
        className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-label="Requirement met"
      />
    );
  }
  const r = 6;
  const c = 2 * Math.PI * r;
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4 shrink-0 -rotate-90"
      role="img"
      aria-label={`${percent}% complete`}
    >
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        strokeWidth="2"
        className="stroke-slate-200 dark:stroke-slate-700"
      />
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - percent / 100)}
        className="stroke-sky-500"
      />
    </svg>
  );
}

function SegmentMeter({
  criteria,
  status,
  percent,
}: {
  criteria: EvaluatedCriterion[];
  status: CertificateStatus;
  percent: number;
}) {
  return (
    <div
      role="progressbar"
      aria-label="Requirements progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="flex gap-1.5"
    >
      {criteria.map((c) => (
        <div
          key={c.id}
          className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-700 ease-out",
              c.met ? (status === "ready" ? "bg-amber-500" : "bg-emerald-500") : "bg-sky-500",
            )}
            style={{ width: `${c.percent}%` }}
          />
        </div>
      ))}
    </div>
  );
}

export function CertificateCard({
  item,
  index,
  serialCode,
  studentName,
  university,
  issueDate,
  verifyLabel,
  copied,
  onOpen,
  onClaim,
  onCopy,
}: CertificateCardProps) {
  const { template: cert, criteria, metCount, totalCriteria, percent, nextMissingCriterion } = item;
  const status = certificateStatus(item);
  const accent = cert.themeColor.accent;
  const Emblem = CATEGORY_ICONS[cert.category] ?? Award;
  const remaining = nextMissingCriterion ? remainingLabel(nextMissingCriterion) : null;

  const stop = (fn: () => void) => (e: MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <article
      onClick={() => onOpen()}
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms`, animationFillMode: "both" }}
      className={cn(
        "group relative flex cursor-pointer flex-col overflow-hidden rounded-3xl border bg-white shadow-xs transition-all duration-300 dark:bg-slate-900",
        "animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-both duration-500 motion-reduce:animate-none",
        "hover:-translate-y-1 hover:shadow-xl",
        FRAME[status],
      )}
    >
      {/* ── Specimen stage: the real diploma, scaled to the card ── */}
      <div
        className="relative px-4 pt-4"
        style={{
          backgroundImage: `radial-gradient(120% 85% at 50% 0%, ${accent}26, transparent 65%)`,
        }}
      >
        <div className="relative pb-4 pt-1">
          <button
            type="button"
            onClick={stop(() => onOpen("diploma"))}
            aria-label={`Preview the ${cert.title} diploma`}
            className="block w-full rounded-[3px] shadow-[0_14px_30px_-14px_rgba(15,23,42,0.55)] ring-1 ring-black/10 transition-all duration-500 group-hover:-translate-y-0.5 group-hover:shadow-[0_20px_36px_-14px_rgba(15,23,42,0.6)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <CertificateArtwork
              template={cert}
              paper={paperForTier(cert.tier)}
              studentName={studentName}
              university={university}
              issueDate={issueDate ?? todayLong()}
              metricValue={item.metricDisplay}
              serialCode={serialCode}
              verifyLabel={verifyLabel}
              isClaimed={item.claimed}
            />
          </button>
          <StatusPill item={item} className="absolute -right-1 top-0" />
        </div>
      </div>

      {/* ── Identity ── */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold text-slate-700"
            style={{ borderColor: `${accent}66`, backgroundColor: `${accent}14` }}
          >
            <Emblem className="size-3 shrink-0" style={{ color: accent }} />
            <span className="truncate">{cert.tier}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
            <Sparkles className="size-3" />+{cert.rewardXp} XP bonus
          </span>
        </div>

        <div className="space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
            {cert.categoryLabel}
          </p>
          <h3 className="font-serif text-[17px] font-bold leading-snug text-slate-900 dark:text-white">
            <button
              type="button"
              onClick={stop(() => onOpen())}
              className="text-left transition-colors hover:text-sky-700 focus-visible:underline focus-visible:outline-none"
            >
              {cert.title}
            </button>
          </h3>
          <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {cert.subtitle}
          </p>
        </div>

        {/* ── Requirements ── */}
        <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
            <span className="text-slate-600 dark:text-slate-300">
              Requirements · {metCount}/{totalCriteria}
            </span>
            <span
              className={cn(
                "font-mono tabular-nums",
                status === "claimed"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : status === "ready"
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-600 dark:text-slate-300",
              )}
            >
              {percent}%
            </span>
          </div>
          <SegmentMeter criteria={criteria} status={status} percent={percent} />
          <ul className="space-y-2 pt-0.5">
            {criteria.map((crit) => (
              <li key={crit.id} className="flex items-center gap-2.5 text-[11px]">
                <MiniRing percent={crit.percent} met={crit.met} />
                <span
                  className={cn(
                    "min-w-0 flex-1 font-medium leading-tight",
                    crit.met
                      ? "text-slate-800 dark:text-slate-100"
                      : "text-slate-600 dark:text-slate-300",
                  )}
                >
                  {crit.label}
                </span>
                <span
                  className={cn(
                    "shrink-0 whitespace-nowrap font-mono text-[10px] font-bold tabular-nums",
                    crit.met
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-500 dark:text-slate-400",
                  )}
                >
                  {crit.currentDisplay} / {crit.targetDisplay}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* ── Next step / issue record ── */}
        {status === "claimed" ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50 px-3 py-2 text-[11px] dark:border-emerald-800/60">
            <span className="flex min-w-0 items-center gap-1.5 font-semibold text-emerald-800">
              <ShieldCheck className="size-3.5 shrink-0" />
              <span className="truncate">
                {issueDate ? `Issued ${issueDate}` : "Verified credential"}
              </span>
            </span>
            <code className="shrink-0 font-mono text-[10px] font-bold text-emerald-700">
              {serialCode}
            </code>
          </div>
        ) : status === "ready" ? (
          <div className="flex items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900 dark:border-amber-700/60">
            <Sparkles className="size-3.5 shrink-0" />
            <span>All requirements verified. Claim to stamp your seal.</span>
          </div>
        ) : nextMissingCriterion ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-2 text-[11px]">
            <div className="min-w-0">
              <p className="truncate text-slate-500 dark:text-slate-400">
                Next:{" "}
                <strong className="font-bold text-slate-800 dark:text-slate-100">
                  {nextMissingCriterion.actionLabel}
                </strong>
              </p>
              {remaining && (
                <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                  {remaining}
                </p>
              )}
            </div>
            <Link
              to={nextMissingCriterion.actionTo as "/library"}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex shrink-0 items-center gap-0.5 font-bold text-sky-700 hover:underline"
            >
              <span>Start</span>
              <ArrowUpRight className="size-3" />
            </Link>
          </div>
        ) : null}

        {/* ── Actions ── */}
        <div className="mt-auto flex items-center gap-2 pt-0.5">
          {status === "claimed" ? (
            <>
              <Button
                type="button"
                className="flex-1 gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-xs font-bold text-white shadow-sm hover:brightness-105"
                onClick={stop(() => onOpen("diploma"))}
              >
                <FileCheck2 className="size-4" />
                View &amp; Print Credential
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="shrink-0 rounded-xl border-slate-200 dark:border-slate-700"
                title={`Copy ID: ${serialCode}`}
                aria-label={`Copy credential ID ${serialCode}`}
                onClick={onCopy}
              >
                {copied ? (
                  <Check className="size-4 text-emerald-600" />
                ) : (
                  <Copy className="size-4 text-slate-500" />
                )}
              </Button>
            </>
          ) : status === "ready" ? (
            <>
              <Button
                type="button"
                className="flex-1 gap-2 rounded-xl bg-gradient-to-r from-brand-gold to-amber-500 text-xs font-bold text-slate-950 shadow-sm hover:brightness-105"
                onClick={onClaim}
              >
                <Sparkles className="size-4" />
                Claim (+{cert.rewardXp} XP)
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="shrink-0 rounded-xl border-slate-200 dark:border-slate-700"
                title="Preview Diploma"
                aria-label="Preview Diploma"
                onClick={stop(() => onOpen("diploma"))}
              >
                <Eye className="size-4 text-slate-600 dark:text-slate-300" />
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="flex-1 gap-2 rounded-xl border-slate-200 text-xs font-bold text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-white"
                onClick={stop(() => onOpen("requirements"))}
              >
                <Target className="size-4" />
                Requirements ({metCount}/{totalCriteria})
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="shrink-0 rounded-xl border-slate-200 dark:border-slate-700"
                title="Preview Diploma Specimen"
                aria-label="Preview Diploma Specimen"
                onClick={stop(() => onOpen("diploma"))}
              >
                <Eye className="size-4 text-slate-600 dark:text-slate-300" />
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
