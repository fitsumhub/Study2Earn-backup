import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { useAnimatedNumber, useFluidSurface } from "@/components/dashboard/use-fluid-surface";
import { cn } from "@/lib/utils";

export type FormattedStatValue = {
  prefix?: string;
  primary: string;
  unit?: string;
};

export type StatCardSpec = {
  to: string;
  label: string;
  /** Numeric value that smoothly rolls up on mount and live updates. */
  animatedTarget?: number;
  /** Formats the animated integer into prefix / primary / unit segments. */
  formatValue?: (val: number) => FormattedStatValue;
  /** Static display fallback when animatedTarget is not applicable (e.g. unranked "—"). */
  fallbackValue?: FormattedStatValue;
  /** Secondary caption line (can react to the animated number for synced counters). */
  sub: string | ((animatedVal: number) => string);
  /** Bottom status badge text. */
  pill: string;
  pillColor: string;
  /** Hover action hint in card footer (e.g. "Cashout", "Open", "Practice", "Rankings"). */
  actionLabel: string;
  /** Optional 0–100 progress percentage for the SVG icon halo and liquid progress track. */
  progressPct?: number;
  /** Label shown beside the progress bar (left / right). */
  progressLabel?: string;
  progressValueLabel?: string;
  /** Optional decorative status bar mode when card does not represent a percentage (e.g. Leaderboard). */
  shimmerAccent?: boolean;
  /** Gradient fill class for the liquid progress bar. */
  progressFillClass: string;
  /** Track background class for the liquid progress bar. */
  progressTrackClass: string;
  /** Optional pulsing dot color class inside status pill. */
  liveDotClass?: string;
  livePulse?: boolean;
  icon: LucideIcon;
  iconBg: string;
  topEdgeGradient: string;
  glowHex: string;
  cornerTint: string;
  unitColorClass: string;
  ringStrokeClass: string;
};

export type QuickActionTileSpec = {
  to: string;
  icon: LucideIcon;
  label: string;
  sub: string;
  /** Live dynamic status pill in top-right corner of tile. */
  statusPill?: string;
  statusPillClass?: string;
  statusDotClass?: string;
  statusPulse?: boolean;
  surfaceClass: string;
  borderClass: string;
  iconWellClass: string;
  iconColorClass: string;
  titleColorClass: string;
  subColorClass: string;
  accentBarClass: string;
  glowHex: string;
};

/**
 * Crisp circular progress halo surrounding the card's icon orb.
 */
function IconProgressRing({ percent, strokeClass }: { percent: number; strokeClass: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const animatedPct = useAnimatedNumber(clamped, 900);
  const size = 46;
  const strokeWidth = 2.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animatedPct / 100) * circumference;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="pointer-events-none absolute inset-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="text-slate-200/75 dark:text-slate-700/60"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className={cn("transition-[stroke-dashoffset] duration-700 ease-out", strokeClass)}
      />
    </svg>
  );
}

/**
 * Executive liquid-glass KPI card with inertial water-smooth 3D tilt,
 * cursor-following spotlight border, animated roll-up numbers, circular progress halo,
 * flowing liquid progress bar, and interactive click ripple.
 */
export function DashboardStatCard({ stat, index = 0 }: { stat: StatCardSpec; index?: number }) {
  const { ref, surfaceHandlers } = useFluidSurface<HTMLAnchorElement>({
    maxTilt: 3.6,
    damping: 11,
  });
  const Icon = stat.icon;

  const hasAnimated = typeof stat.animatedTarget === "number";
  const animatedValue = useAnimatedNumber(stat.animatedTarget ?? 0, 860);
  const animatedProgress = useAnimatedNumber(
    typeof stat.progressPct === "number" ? stat.progressPct : 0,
    920,
  );

  const formatted: FormattedStatValue =
    hasAnimated && stat.formatValue
      ? stat.formatValue(animatedValue)
      : (stat.fallbackValue ?? { primary: "—" });

  const subText = typeof stat.sub === "function" ? stat.sub(animatedValue) : stat.sub;

  return (
    <div
      className="s2e-fluid-stage s2e-fluid-enter h-full min-w-0"
      style={{ "--s2e-stagger": index } as CSSProperties}
    >
      <Link
        ref={ref}
        to={stat.to}
        {...surfaceHandlers}
        style={{ "--s2e-card-glow": stat.glowHex } as CSSProperties}
        className="s2e-fluid-card group relative flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white/92 p-3.5 sm:p-5 backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold dark:border-slate-800/90 dark:bg-slate-900/88"
      >
        {/* Top razor-thin luminous liquid rim */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-4 top-0 h-[2.5px] rounded-b-full opacity-80 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:inset-x-0 group-hover:opacity-100",
            stat.topEdgeGradient,
          )}
        />

        {/* Cursor-tracking 1px spotlight border ring */}
        <span aria-hidden="true" className="s2e-fluid-border-glow absolute inset-0" />

        {/* Submerged drifting caustic bloom */}
        <span
          aria-hidden="true"
          className={cn(
            "s2e-fluid-caustic pointer-events-none absolute -right-10 -top-10 size-36 rounded-full opacity-40 blur-2xl transition-opacity duration-500 group-hover:opacity-75 dark:opacity-22 dark:group-hover:opacity-45",
            stat.cornerTint,
          )}
        />

        {/* Silky internal liquid glare */}
        <span aria-hidden="true" className="s2e-fluid-glare pointer-events-none absolute inset-0" />

        {/* Expanding water click ripple */}
        <span aria-hidden="true" className="s2e-fluid-ripple pointer-events-none absolute" />

        {/* Top header + Hero KPI */}
        <div className="relative z-10 min-w-0">
          <div className="mb-3 flex items-start justify-between gap-1.5 sm:gap-2">
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.04em] sm:tracking-[0.11em] text-slate-500/90 dark:text-slate-400 break-words">
                {stat.label}
              </p>
            </div>

            <div className="relative grid size-[46px] shrink-0 place-items-center">
              {typeof stat.progressPct === "number" && (
                <IconProgressRing percent={stat.progressPct} strokeClass={stat.ringStrokeClass} />
              )}
              <div
                className={cn(
                  "s2e-fluid-icon-orb grid size-9 place-items-center rounded-full border border-white/85 dark:border-white/10",
                  stat.iconBg,
                )}
              >
                <Icon className="size-[17px]" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Crisp numeric figure + subordinate unit */}
          <div className="flex items-baseline gap-1.5 flex-wrap">
            {formatted.prefix && (
              <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-400 dark:text-slate-400">
                {formatted.prefix}
              </span>
            )}
            <span className="text-[26px] sm:text-[30px] xl:text-[32px] font-extrabold leading-none tracking-[-0.035em] tabular-nums text-slate-900 dark:text-white">
              {formatted.primary}
            </span>
            {formatted.unit && (
              <span
                className={cn("text-xs sm:text-sm font-bold tracking-tight", stat.unitColorClass)}
              >
                {formatted.unit}
              </span>
            )}
          </div>

          <p className="mt-1.5 truncate text-[11.5px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            {subText}
          </p>
        </div>

        {/* Dynamic fluid progress bar + footer status */}
        <div className="relative z-10 mt-4 space-y-3">
          {typeof stat.progressPct === "number" ? (
            <div className="space-y-1">
              {(stat.progressLabel || stat.progressValueLabel) && (
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="truncate">{stat.progressLabel}</span>
                  <span className="tabular-nums font-bold text-slate-700 dark:text-slate-200">
                    {stat.progressValueLabel ?? `${animatedProgress}%`}
                  </span>
                </div>
              )}
              <div
                className={cn(
                  "relative h-1.5 w-full overflow-hidden rounded-full",
                  stat.progressTrackClass,
                )}
              >
                <div
                  style={{ width: `${Math.max(animatedProgress, animatedProgress > 0 ? 4 : 0)}%` }}
                  className={cn("s2e-water-bar h-full rounded-full", stat.progressFillClass)}
                />
                {animatedProgress === 0 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-0 top-0 h-full w-2 rounded-full opacity-55",
                      stat.progressFillClass,
                    )}
                  />
                )}
              </div>
            </div>
          ) : stat.shimmerAccent ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="truncate">{stat.progressLabel ?? "Weekly standing"}</span>
                <span className="font-bold text-amber-700 dark:text-amber-300">
                  {stat.progressValueLabel ?? "Live"}
                </span>
              </div>
              <div
                className={cn(
                  "relative h-1.5 w-full overflow-hidden rounded-full",
                  stat.progressTrackClass,
                )}
              >
                <div
                  className={cn(
                    "s2e-water-bar h-full w-full rounded-full opacity-85",
                    stat.progressFillClass,
                  )}
                />
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2 border-t border-slate-200/65 pt-2.5 dark:border-slate-800/80">
            <span
              className={cn(
                "inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none",
                stat.pillColor,
              )}
            >
              {stat.liveDotClass && (
                <span className="relative flex size-1.5 shrink-0">
                  {stat.livePulse && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "s2e-live-beacon absolute inline-flex h-full w-full rounded-full opacity-75",
                        stat.liveDotClass,
                      )}
                    />
                  )}
                  <span
                    className={cn("relative inline-flex size-1.5 rounded-full", stat.liveDotClass)}
                  />
                </span>
              )}
              <span className="truncate">{stat.pill}</span>
            </span>

            <span className="hidden sm:inline-flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-slate-400 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-slate-700 dark:text-slate-400 dark:group-hover:text-slate-200">
              <span>{stat.actionLabel}</span>
              <ArrowUpRight className="size-3 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </div>
        </div>
      </Link>
    </div>
  );
}

/**
 * Water-smooth liquid-glass quick-action launchpad tile with spotlight border,
 * floating icon orb, live telemetry status badge, and expanding accent underline.
 */
export function DashboardActionTile({
  action,
  index = 0,
}: {
  action: QuickActionTileSpec;
  index?: number;
}) {
  const { ref, surfaceHandlers } = useFluidSurface<HTMLAnchorElement>({
    maxTilt: 4.4,
    damping: 11.5,
  });
  const Icon = action.icon;

  return (
    <div
      className="s2e-fluid-stage s2e-fluid-enter h-full min-w-0"
      style={{ "--s2e-stagger": index + 4 } as CSSProperties}
    >
      <Link
        ref={ref}
        to={action.to}
        {...surfaceHandlers}
        style={{ "--s2e-card-glow": action.glowHex } as CSSProperties}
        className={cn(
          "s2e-fluid-tile group relative flex h-full min-w-0 flex-col justify-between gap-3.5 overflow-hidden rounded-2xl border bg-gradient-to-br p-3.5 sm:p-4 backdrop-blur-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold",
          action.surfaceClass,
          action.borderClass,
        )}
      >
        {/* Cursor-tracking 1px spotlight border ring */}
        <span aria-hidden="true" className="s2e-fluid-border-glow absolute inset-0" />

        {/* Subtle ambient corner glow */}
        <span
          aria-hidden="true"
          className="s2e-fluid-caustic pointer-events-none -right-8 -top-8 absolute size-24 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-60"
          style={{ backgroundColor: action.glowHex }}
        />

        {/* Cursor-tracking specular sheen */}
        <span aria-hidden="true" className="s2e-fluid-glare pointer-events-none absolute inset-0" />

        {/* Expanding water click ripple */}
        <span aria-hidden="true" className="s2e-fluid-ripple pointer-events-none absolute" />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span
            className={cn(
              "s2e-fluid-icon-orb grid size-10 shrink-0 place-items-center rounded-xl border border-white/90 dark:border-white/10",
              action.iconWellClass,
              action.iconColorClass,
            )}
          >
            <Icon className="size-[18px]" aria-hidden="true" />
          </span>

          <div className="flex items-center gap-1 min-w-0">
            {action.statusPill && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 truncate rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-tight transition-transform duration-300 group-hover:-translate-x-0.5",
                  action.statusPillClass,
                )}
              >
                {action.statusDotClass && (
                  <span className="relative flex size-1.5 shrink-0">
                    {action.statusPulse && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "s2e-live-beacon absolute inline-flex h-full w-full rounded-full opacity-75",
                          action.statusDotClass,
                        )}
                      />
                    )}
                    <span
                      className={cn(
                        "relative inline-flex size-1.5 rounded-full",
                        action.statusDotClass,
                      )}
                    />
                  </span>
                )}
                <span className="truncate">{action.statusPill}</span>
              </span>
            )}
            <ArrowRight
              className={cn(
                "hidden sm:block size-3.5 shrink-0 -translate-x-1 opacity-0 transition-all duration-300 ease-out group-hover:translate-x-0 group-hover:opacity-90",
                action.iconColorClass,
              )}
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="relative z-10 min-w-0">
          <p
            className={cn(
              "text-[13.5px] sm:text-sm font-bold leading-tight tracking-tight transition-colors duration-200",
              action.titleColorClass,
            )}
          >
            {action.label}
          </p>
          <p className={cn("mt-0.5 truncate text-[11px] font-medium", action.subColorClass)}>
            {action.sub}
          </p>
        </div>

        {/* Bottom expanding liquid accent line on hover */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-3 bottom-0 h-[2px] origin-left scale-x-0 rounded-t-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100",
            action.accentBarClass,
          )}
        />
      </Link>
    </div>
  );
}
