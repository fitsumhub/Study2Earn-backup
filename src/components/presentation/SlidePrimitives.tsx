import type { ReactNode } from "react";

import type { SlideMeta, VerificationStatus } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<VerificationStatus, { dark: string; light: string; label: string }> = {
  LIVE: {
    label: "Live / Implemented",
    dark: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
    light: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  PARTIAL: {
    label: "Partial Rollout",
    dark: "bg-amber-500/15 text-amber-300 border-amber-400/30",
    light: "bg-amber-50 text-amber-700 border-amber-200",
  },
  MANUAL: {
    label: "Manual Workflow",
    dark: "bg-orange-500/15 text-orange-300 border-orange-400/30",
    light: "bg-orange-50 text-orange-700 border-orange-200",
  },
  PLANNED: {
    label: "Planned / Future",
    dark: "bg-blue-500/15 text-blue-300 border-blue-400/30",
    light: "bg-blue-50 text-[#155EEF] border-blue-200",
  },
  CONTEXT: {
    label: "Cited Context",
    dark: "bg-slate-500/20 text-slate-300 border-slate-400/30",
    light: "bg-slate-100 text-slate-700 border-slate-200",
  },
  PROPOSED: {
    label: "Proposed Model",
    dark: "bg-orange-500/15 text-orange-300 border-orange-400/30",
    light: "bg-orange-50 text-orange-700 border-orange-200",
  },
};

export function StatusBadge({
  status,
  theme = "dark",
  label,
  className,
}: {
  status: VerificationStatus;
  theme?: "dark" | "light";
  label?: string;
  className?: string;
}) {
  const s = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap",
        theme === "dark" ? s.dark : s.light,
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          status === "LIVE" && "bg-emerald-400",
          status === "PARTIAL" && "bg-amber-400",
          (status === "MANUAL" || status === "PROPOSED") && "bg-[#FF8A00]",
          status === "PLANNED" && "bg-[#155EEF]",
          status === "CONTEXT" && "bg-slate-400",
        )}
      />
      {label ?? s.label}
    </span>
  );
}

export function DeckBrand({
  theme = "dark",
  compact = false,
}: {
  theme?: "dark" | "light";
  compact?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <img
        src="/brand/png/app-icon-192.png"
        alt="Study2Earn"
        className={cn("rounded-lg object-contain", compact ? "size-6" : "size-8")}
      />
      <span
        className={cn(
          "font-extrabold tracking-tight leading-none",
          compact ? "text-sm" : "text-lg",
          theme === "dark" ? "text-white" : "text-[#080D1D]",
        )}
      >
        Study<span className="text-[#FF8A00]">2</span>
        <span className={theme === "dark" ? "text-[#4D8EFF]" : "text-[#155EEF]"}>Earn</span>
      </span>
    </div>
  );
}

export function SlideShell({
  meta,
  children,
  bgClassName,
  className,
  hideFooter = false,
}: {
  meta: SlideMeta;
  children: ReactNode;
  bgClassName?: string;
  className?: string;
  hideFooter?: boolean;
}) {
  const dark = meta.theme === "dark";
  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col overflow-hidden",
        dark
          ? "bg-[#080D1D] text-white s2e-deck-grid-dark"
          : (bgClassName ?? "bg-[#FFFFFF] text-[#0F172A] s2e-deck-grid-light"),
        className,
      )}
    >
      <div className="relative z-10 flex min-h-0 flex-1 flex-col px-10 pt-8 pb-6 md:px-12">
        {children}
      </div>

      {!hideFooter && (
        <div
          className={cn(
            "relative z-10 flex h-10 shrink-0 items-center justify-between border-t px-10 text-[11px] font-medium md:px-12",
            dark ? "border-white/10 text-[#94A3B8]" : "border-slate-200/90 text-slate-500",
          )}
        >
          <div className="flex items-center gap-3">
            <DeckBrand theme={meta.theme} compact />
            <span className={dark ? "text-white/20" : "text-slate-300"}>|</span>
            <span className="uppercase tracking-[0.14em]">{meta.section}</span>
          </div>
          <div className="flex items-center gap-3 s2e-deck-tabular">
            <span className="hidden sm:inline">study2earn.vercel.app</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-semibold",
                dark ? "bg-white/10 text-white" : "bg-slate-100 text-slate-800",
              )}
            >
              {meta.number} / 25
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function SlideHeader({
  meta,
  eyebrow,
  title,
  subtitle,
  rightSlot,
}: {
  meta: SlideMeta;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
}) {
  const dark = meta.theme === "dark";
  return (
    <div className="mb-5 flex shrink-0 items-start justify-between gap-6">
      <div className="min-w-0 max-w-4xl">
        <div className="mb-2 flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "text-[11px] font-bold uppercase tracking-[0.18em]",
              dark ? "text-[#4D8EFF]" : "text-[#155EEF]",
            )}
          >
            {meta.number} · {eyebrow ?? meta.section}
          </span>
          {meta.statusTag && <StatusBadge status={meta.statusTag} theme={meta.theme} />}
        </div>
        <h2
          className={cn(
            "text-[32px] font-extrabold leading-[1.08] tracking-tight md:text-[36px]",
            dark ? "text-white" : "text-[#080D1D]",
          )}
        >
          {title}
        </h2>
        {subtitle && (
          <p
            className={cn(
              "mt-1.5 text-[15px] leading-snug",
              dark ? "text-[#94A3B8]" : "text-slate-600",
            )}
          >
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
}

export function BrowserFrame({
  src,
  alt,
  url,
  badge,
  theme = "dark",
  className,
  imgClassName,
}: {
  src: string;
  alt: string;
  url: string;
  badge?: string;
  theme?: "dark" | "light";
  className?: string;
  imgClassName?: string;
}) {
  const dark = theme === "dark";
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border shadow-2xl",
        dark
          ? "border-white/15 bg-[#0F172A] shadow-black/50"
          : "border-slate-200 bg-white shadow-slate-900/10",
        className,
      )}
    >
      <div
        className={cn(
          "flex h-8 shrink-0 items-center justify-between border-b px-3",
          dark ? "border-white/10 bg-[#111827]" : "border-slate-200 bg-slate-50",
        )}
      >
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-rose-400/80" />
          <span className="size-2.5 rounded-full bg-amber-400/80" />
          <span className="size-2.5 rounded-full bg-emerald-400/80" />
        </div>
        <div
          className={cn(
            "mx-3 truncate rounded-md px-2.5 py-0.5 font-mono text-[10px]",
            dark ? "bg-white/5 text-slate-300" : "bg-white text-slate-500 border border-slate-200",
          )}
        >
          {url}
        </div>
        {badge ? (
          <span className="shrink-0 rounded bg-[#155EEF]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#4D8EFF]">
            {badge}
          </span>
        ) : (
          <span className="w-8" />
        )}
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden bg-slate-950/10">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className={cn("h-full w-full object-cover object-top", imgClassName)}
        />
      </div>
    </div>
  );
}

export function MetricTile({
  value,
  label,
  sub,
  accent = "blue",
  theme = "dark",
  className,
}: {
  value: string;
  label: string;
  sub?: string;
  accent?: "blue" | "orange" | "emerald" | "slate";
  theme?: "dark" | "light";
  className?: string;
}) {
  const dark = theme === "dark";
  const accentText =
    accent === "orange"
      ? "text-[#FF8A00]"
      : accent === "emerald"
        ? dark
          ? "text-emerald-400"
          : "text-emerald-600"
        : accent === "slate"
          ? dark
            ? "text-slate-200"
            : "text-slate-700"
          : dark
            ? "text-[#4D8EFF]"
            : "text-[#155EEF]";
  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        dark ? "border-white/10 bg-[#111827]/90" : "border-slate-200 bg-white shadow-sm",
        className,
      )}
    >
      <div
        className={cn(
          "text-[28px] font-extrabold leading-none tracking-tight s2e-deck-tabular",
          accentText,
        )}
      >
        {value}
      </div>
      <div
        className={cn("mt-1.5 text-[13px] font-semibold", dark ? "text-white" : "text-[#080D1D]")}
      >
        {label}
      </div>
      {sub && (
        <div
          className={cn(
            "mt-0.5 text-[11px] leading-snug",
            dark ? "text-[#94A3B8]" : "text-slate-500",
          )}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
