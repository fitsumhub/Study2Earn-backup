import { useState, type CSSProperties } from "react";

import { BankLogo } from "@/components/bank-logo";
import { useFluidSurface } from "@/components/dashboard/use-fluid-surface";
import type { EthiopianBank } from "@/lib/ethiopian-banks";
import { cn } from "@/lib/utils";

function BankPartnerTile({
  bank,
  index,
  total,
  onHoverChange,
}: {
  bank: EthiopianBank;
  index: number;
  total: number;
  onHoverChange: (bank: EthiopianBank | null) => void;
}) {
  const { ref, surfaceHandlers } = useFluidSurface<HTMLDivElement>({
    maxTilt: 10,
    damping: 12,
  });

  // Align outer tooltips inside the 4-column desktop / 2-column mobile grid
  const colSm = index % 4;
  const tooltipAlign =
    colSm === 0
      ? "left-0"
      : colSm === total - 1 || colSm === 3
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <div
      className="s2e-bank-stage group"
      style={{ "--s2e-card-glow": bank.color } as CSSProperties}
      onMouseEnter={() => onHoverChange(bank)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {/* Floating full-institution badge rising smoothly above tile on hover */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-9 z-40 hidden whitespace-nowrap rounded-full border border-white/20 bg-slate-900/95 px-2.5 py-1 text-[10.5px] font-bold text-white shadow-xl backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:flex sm:items-center sm:gap-1.5",
          "translate-y-2 scale-90 opacity-0 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100",
          "dark:border-slate-700 dark:bg-slate-800/95",
          tooltipAlign,
        )}
      >
        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: bank.color }} />
        <span>{bank.name}</span>
      </div>

      <div
        ref={ref}
        {...surfaceHandlers}
        tabIndex={0}
        aria-label={`${bank.name} — 0% fee instant payout`}
        onFocus={() => onHoverChange(bank)}
        onBlur={() => onHoverChange(null)}
        className="s2e-bank-card relative flex cursor-pointer flex-col items-center justify-between gap-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-2.5 sm:p-3 backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold dark:border-slate-700/80 dark:bg-slate-900/90"
      >
        {/* Top expanding brand accent bar */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-0 h-[2.5px] origin-center scale-x-0 rounded-b-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100"
          style={{ backgroundColor: bank.color }}
        />

        {/* Cursor-tracking 2px brand-colored spotlight border */}
        <span aria-hidden="true" className="s2e-fluid-border-glow absolute inset-0" />

        {/* Submerged brand-colored radial liquid aura */}
        <span aria-hidden="true" className="s2e-bank-aura pointer-events-none absolute inset-0" />

        {/* Diagonal water-light sweep across card on hover */}
        <span aria-hidden="true" className="s2e-bank-sheen pointer-events-none absolute inset-0" />

        {/* Expanding click ripple */}
        <span aria-hidden="true" className="s2e-fluid-ripple pointer-events-none absolute" />

        {/* Crisp ceramic white HD logo pedestal so dark & light logos stay 100% sharp in both modes */}
        <div className="s2e-bank-logo-float relative z-10 flex w-full items-center justify-center rounded-xl bg-white px-2.5 py-2 ring-1 ring-slate-200/75 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-300 group-hover:ring-slate-300/90 dark:bg-white dark:ring-white/25">
          <BankLogo
            bank={bank}
            size="wide"
            className="h-9 sm:h-10 border-0 bg-transparent p-0 shadow-none hover:scale-100 dark:bg-transparent"
          />
        </div>

        {/* Crisp bottom label + instant fee spark */}
        <div className="relative z-10 flex w-full items-center justify-between gap-1 px-0.5">
          <span className="truncate text-[11px] font-bold tracking-tight text-slate-700 transition-colors duration-200 group-hover:text-slate-950 dark:text-slate-200 dark:group-hover:text-white">
            {bank.short}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 ring-1 ring-emerald-200/80 transition-all duration-200 group-hover:bg-emerald-500 group-hover:text-white group-hover:ring-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
            <span className="size-1 rounded-full bg-emerald-500 transition-colors group-hover:bg-white" />
            0%
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive 3D Ethiopian financial institution grid with spacious HD logo stages,
 * brand-colored neon halos, inertial cursor tilt, and sibling depth dimming.
 */
export function BankPartnerShowcase({ banks }: { banks: EthiopianBank[] }) {
  const [activeBank, setActiveBank] = useState<EthiopianBank | null>(null);

  return (
    <div className="pt-2">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
          Supported Ethiopian Financial Institutions:
        </p>

        <div
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold transition-all duration-300",
            activeBank
              ? "border-slate-200/90 bg-white/95 text-slate-800 shadow-xs dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100"
              : "border-transparent bg-slate-100/75 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400",
          )}
        >
          <span
            className={cn(
              "size-1.5 rounded-full transition-colors duration-300",
              activeBank ? "animate-pulse" : "bg-emerald-500",
            )}
            style={activeBank ? { backgroundColor: activeBank.color } : undefined}
          />
          <span>{activeBank ? `${activeBank.name} · 0% Fee` : "Instant 0% Fee Payouts"}</span>
        </div>
      </div>

      <div className="s2e-bank-grid grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:grid-cols-2 min-[1140px]:grid-cols-4">
        {banks.map((bank, idx) => (
          <BankPartnerTile
            key={bank.id}
            bank={bank}
            index={idx}
            total={banks.length}
            onHoverChange={setActiveBank}
          />
        ))}
      </div>
    </div>
  );
}
