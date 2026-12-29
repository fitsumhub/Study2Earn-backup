import { ArrowDownRight, ArrowUpRight, TrendingUp, type LucideIcon } from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

/**
 * 60-30-10 Admin Palette:
 * - 60% neutral card/canvas surface (white / obsidian)
 * - 30% Study2Earn Deep Navy structural chrome (#0b1f3f / #1d3b66)
 * - 10% Study2Earn Electric Orange accent (#ea580c / #f97316) reserved for focal items
 * Semantic rose is reserved strictly for critical alert/incident states.
 */
export const adminAccentStyles = {
  blue: {
    topBar: "bg-gradient-to-r from-[#0b1f3f] to-[#1e3a5f] dark:from-[#334f7a] dark:to-[#6082b6]",
    orbGlow: "bg-[#0b1f3f]/6 dark:bg-[#6082b6]/12",
    iconBox:
      "bg-[#0b1f3f]/6 text-[#0b1f3f] border border-[#0b1f3f]/12 dark:bg-slate-800/90 dark:text-slate-200 dark:border-slate-700/80",
    activeRing: "ring-2 ring-[#0b1f3f]/30 border-[#0b1f3f]/40 dark:ring-orange-500/40",
    sparkTone: "text-[#0b1f3f] dark:text-slate-300",
    stroke: "#0b1f3f",
    fill: "rgba(11, 31, 63, 0.12)",
    progress: "bg-gradient-to-r from-[#0b1f3f] to-[#234572] dark:from-slate-400 dark:to-slate-200",
    cue: "text-[#0b1f3f] dark:text-slate-200 group-hover:text-[#ea580c] dark:group-hover:text-orange-400",
  },
  violet: {
    topBar: "bg-gradient-to-r from-[#132b54] to-[#254578] dark:from-[#385380] dark:to-[#6b8fc2]",
    orbGlow: "bg-[#132b54]/6 dark:bg-[#6b8fc2]/12",
    iconBox:
      "bg-[#0b1f3f]/6 text-[#132b54] border border-[#0b1f3f]/12 dark:bg-slate-800/90 dark:text-slate-200 dark:border-slate-700/80",
    activeRing: "ring-2 ring-[#132b54]/30 border-[#132b54]/40 dark:ring-orange-500/40",
    sparkTone: "text-[#1d3b66] dark:text-slate-300",
    stroke: "#1d3b66",
    fill: "rgba(29, 59, 102, 0.12)",
    progress: "bg-gradient-to-r from-[#132b54] to-[#2d5187] dark:from-slate-400 dark:to-slate-200",
    cue: "text-[#132b54] dark:text-slate-200 group-hover:text-[#ea580c] dark:group-hover:text-orange-400",
  },
  amber: {
    topBar: "bg-gradient-to-r from-[#ea580c] to-[#f97316]",
    orbGlow: "bg-orange-500/10 dark:bg-orange-400/14",
    iconBox:
      "bg-orange-500/10 text-[#c2410c] border border-orange-500/20 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/25",
    activeRing: "ring-2 ring-orange-500/45 border-orange-500/45",
    sparkTone: "text-[#ea580c] dark:text-orange-400",
    stroke: "#ea580c",
    fill: "rgba(234, 88, 12, 0.13)",
    progress: "bg-gradient-to-r from-[#ea580c] to-[#f97316]",
    cue: "text-[#c2410c] dark:text-orange-400",
  },
  emerald: {
    topBar: "bg-gradient-to-r from-[#0f294a] to-[#1d456b] dark:from-[#2d4e73] dark:to-[#5b86b0]",
    orbGlow: "bg-[#0f294a]/6 dark:bg-[#5b86b0]/12",
    iconBox:
      "bg-[#0b1f3f]/6 text-[#0f294a] border border-[#0b1f3f]/12 dark:bg-slate-800/90 dark:text-slate-200 dark:border-slate-700/80",
    activeRing: "ring-2 ring-[#0f294a]/30 border-[#0f294a]/40 dark:ring-orange-500/40",
    sparkTone: "text-[#1b3b5f] dark:text-slate-300",
    stroke: "#1b3b5f",
    fill: "rgba(27, 59, 95, 0.12)",
    progress: "bg-gradient-to-r from-[#0f294a] to-[#26507d] dark:from-slate-400 dark:to-slate-200",
    cue: "text-[#0f294a] dark:text-slate-200 group-hover:text-[#ea580c] dark:group-hover:text-orange-400",
  },
  rose: {
    topBar: "bg-gradient-to-r from-rose-600 to-rose-500",
    orbGlow: "bg-rose-500/10 dark:bg-rose-400/14",
    iconBox:
      "bg-rose-500/10 text-rose-700 border border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25",
    activeRing: "ring-2 ring-rose-500/45 border-rose-500/45",
    sparkTone: "text-rose-600 dark:text-rose-400",
    stroke: "#e11d48",
    fill: "rgba(225, 29, 72, 0.14)",
    progress: "bg-gradient-to-r from-rose-600 to-rose-500",
    cue: "text-rose-700 dark:text-rose-300",
  },
  slate: {
    topBar: "bg-gradient-to-r from-slate-400 to-slate-600 dark:from-slate-500 dark:to-slate-400",
    orbGlow: "bg-slate-500/8 dark:bg-slate-400/10",
    iconBox:
      "bg-slate-100 text-slate-700 border border-slate-200/80 dark:bg-slate-800/90 dark:text-slate-300 dark:border-slate-700/80",
    activeRing: "ring-2 ring-slate-400/40 border-slate-400/40",
    sparkTone: "text-slate-600 dark:text-slate-400",
    stroke: "#475569",
    fill: "rgba(71, 85, 105, 0.12)",
    progress: "bg-slate-500 dark:bg-slate-400",
    cue: "text-slate-700 dark:text-slate-300 group-hover:text-[#ea580c] dark:group-hover:text-orange-400",
  },
} as const;

export type AdminAccent = keyof typeof adminAccentStyles;

function buildSparklineGeometry(values: number[], width = 56, height = 24) {
  if (values.length < 2) return { line: "", area: "", lastX: 0, lastY: 0 };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const coords = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 6) - 3;
    return { x, y };
  });
  const line = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `0,${height} ${line} ${width},${height}`;
  const last = coords[coords.length - 1];
  return { line, area, lastX: last.x, lastY: last.y };
}

function parseNumericDisplay(raw: string): {
  prefix: string;
  target: number;
  decimals: number;
  suffix: string;
  hasGrouping: boolean;
} | null {
  const match = raw.match(/^([^\d-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const [, prefix, numToken, suffix] = match;
  const normalized = numToken.replace(/,/g, "");
  const target = Number(normalized);
  if (!Number.isFinite(target)) return null;
  const dotIdx = normalized.indexOf(".");
  const decimals = dotIdx >= 0 ? normalized.length - dotIdx - 1 : 0;
  const hasGrouping = numToken.includes(",") || Math.abs(target) >= 1000;
  return { prefix, target, decimals, suffix, hasGrouping };
}

function formatNumericDisplay(
  val: number,
  meta: NonNullable<ReturnType<typeof parseNumericDisplay>>,
) {
  const formatted =
    meta.decimals > 0
      ? val.toLocaleString("en-US", {
          minimumFractionDigits: meta.decimals,
          maximumFractionDigits: meta.decimals,
          useGrouping: meta.hasGrouping,
        })
      : Math.round(val).toLocaleString("en-US", {
          useGrouping: meta.hasGrouping,
        });
  return `${meta.prefix}${formatted}${meta.suffix}`;
}

function useAnimatedMetricValue(raw: string, refreshNonce = 0) {
  const [display, setDisplay] = useState(raw);
  const lastNumericRef = useRef<number | null>(null);
  const prevNonceRef = useRef<number>(refreshNonce);
  const hasMountedRef = useRef(false);

  // Skip count-up animation for compound ratios like "9/10" or "0 / 1" so suffixes never go stale.
  const parsed = useMemo(() => (raw.includes("/") ? null : parseNumericDisplay(raw)), [raw]);

  useEffect(() => {
    if (!parsed) {
      setDisplay(raw);
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      lastNumericRef.current = parsed.target;
      setDisplay(raw);
      return;
    }

    const explicitRefresh = prevNonceRef.current !== refreshNonce || !hasMountedRef.current;
    hasMountedRef.current = true;
    prevNonceRef.current = refreshNonce;

    const fromVal = explicitRefresh ? 0 : (lastNumericRef.current ?? 0);
    const toVal = parsed.target;

    if (fromVal === toVal && !explicitRefresh) {
      setDisplay(raw);
      return;
    }

    const durationMs = explicitRefresh ? 620 : 450;
    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = fromVal + (toVal - fromVal) * eased;
      lastNumericRef.current = current;
      setDisplay(t >= 1 ? raw : formatNumericDisplay(current, parsed));
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        lastNumericRef.current = toVal;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [raw, parsed, refreshNonce]);

  return parsed ? display : raw;
}

/**
 * Unified KPI card used across the Admin Console. Supports optional sparklines,
 * progress bars, interactive selection (`active`), and clickable drilldown.
 */
export function AdminKpiCard({
  label,
  value,
  change,
  trend = "up",
  sub,
  accent = "blue",
  icon: Icon = TrendingUp,
  sparkline,
  progress,
  delayMs = 0,
  animateKey = 0,
  active = false,
  pulseDot = false,
  actionLabel = "Open",
  onClick,
  className,
}: {
  label: string;
  value: string | number;
  change?: string;
  trend?: "up" | "down" | "neutral";
  sub?: string;
  accent?: AdminAccent;
  icon?: LucideIcon;
  sparkline?: number[];
  progress?: number;
  delayMs?: number;
  animateKey?: string | number;
  active?: boolean;
  pulseDot?: boolean;
  actionLabel?: string;
  onClick?: () => void;
  className?: string;
}) {
  const Wrapper = onClick ? "button" : "div";
  const style = adminAccentStyles[accent];
  const gradId = `kpi-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const rawDisplay = typeof value === "number" ? value.toLocaleString() : value;
  const geom = sparkline
    ? buildSparklineGeometry(sparkline)
    : { line: "", area: "", lastX: 0, lastY: 0 };
  const numericNonce = typeof animateKey === "number" ? animateKey : 0;
  const animatedValue = useAnimatedMetricValue(rawDisplay, numericNonce);

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const px = rect.width > 0 ? x / rect.width : 0.5;
    const py = rect.height > 0 ? y / rect.height : 0.5;
    e.currentTarget.style.setProperty("--mx", `${x.toFixed(1)}px`);
    e.currentTarget.style.setProperty("--my", `${y.toFixed(1)}px`);
    e.currentTarget.style.setProperty("--ry", `${((px - 0.5) * 4.4).toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--rx", `${((0.5 - py) * 3.8).toFixed(2)}deg`);
  };

  const handlePointerLeave = (e: ReactPointerEvent<HTMLElement>) => {
    e.currentTarget.style.removeProperty("--rx");
    e.currentTarget.style.removeProperty("--ry");
  };

  const cardVars = {
    animationDelay: delayMs ? `${delayMs}ms` : undefined,
    "--spot-color": style.fill,
    "--beam-delay": `${delayMs + 400}ms`,
  } as CSSProperties;

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={cardVars}
      className={cn(
        "admin-3d-card admin-spotlight-card admin-card-sheen group relative overflow-hidden rounded-2xl bg-card p-4 sm:p-5 text-left animate-admin-enter",
        onClick && "admin-3d-card-hover admin-press cursor-pointer focus-visible:rounded-2xl",
        active && style.activeRing,
        className,
      )}
    >
      <div className={cn("admin-top-bar-shimmer absolute inset-x-0 top-0 h-[3px]", style.topBar)} />
      <div
        className={cn(
          "pointer-events-none absolute -right-10 -top-10 size-28 rounded-full blur-2xl opacity-75 transition-all duration-500 group-hover:opacity-100 group-hover:scale-125",
          style.orbGlow,
        )}
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-start justify-between gap-2.5 pt-0.5">
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3",
            style.iconBox,
          )}
        >
          <Icon className="size-4" />
        </div>

        <div className="flex items-center gap-1.5">
          {pulseDot && (
            <span className="relative flex size-2" aria-hidden="true">
              <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
            </span>
          )}
          {change && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5",
                trend === "up" &&
                  "border-slate-200/90 bg-slate-50 text-[#0b1f3f] dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200",
                trend === "down" &&
                  "border-orange-500/25 bg-orange-500/10 text-[#c2410c] dark:text-orange-300",
                trend === "neutral" &&
                  "border-slate-500/20 bg-slate-500/10 text-slate-600 dark:text-slate-300",
              )}
            >
              {trend === "up" && <ArrowUpRight className="size-3" />}
              {trend === "down" && <ArrowDownRight className="size-3" />}
              {change}
            </span>
          )}
        </div>
      </div>

      <div className="relative z-10 mt-3.5 flex items-end justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
            {label}
          </p>
          <p className="mt-1 font-sans text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white whitespace-nowrap transition-transform duration-200 origin-left group-hover:scale-[1.02]">
            {animatedValue}
          </p>
        </div>

        {geom.line && (
          <svg
            key={`spark-${animateKey}`}
            width="56"
            height="24"
            viewBox="0 0 56 24"
            fill="none"
            className={cn("shrink-0 mb-0.5 overflow-visible", style.sparkTone)}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <polygon points={geom.area} fill={`url(#${gradId})`} className="admin-area-reveal" />
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={geom.line}
              className="animate-admin-spark"
            />
            <circle
              cx={geom.lastX}
              cy={geom.lastY}
              r="3.2"
              fill="currentColor"
              fillOpacity="0.35"
              className="admin-spark-beacon"
            />
            <circle cx={geom.lastX} cy={geom.lastY} r="2.4" fill="currentColor" />
          </svg>
        )}
      </div>

      {typeof progress === "number" && (
        <div className="relative z-10 mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/90">
          <div
            key={`bar-${animateKey}`}
            className={cn("h-full rounded-full animate-admin-progress", style.progress)}
            style={{
              width: `${Math.max(4, Math.min(100, progress))}%`,
              animationDelay: `${delayMs + 80}ms`,
            }}
          />
        </div>
      )}

      {(sub || onClick) && (
        <div className="relative z-10 mt-2.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate text-slate-500 dark:text-slate-400">{sub ?? ""}</span>
          {onClick && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-semibold shrink-0 opacity-70 group-hover:opacity-100 transition-opacity",
                style.cue,
              )}
            >
              {actionLabel}
              <ArrowUpRight className="size-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          )}
        </div>
      )}
    </Wrapper>
  );
}

/**
 * Cohesive section banner/toolbar used across admin sub-modules so every view
 * shares the Study2Earn Executive Navy / Surface visual grammar.
 */
export function AdminSectionBanner({
  eyebrow,
  eyebrowIcon: EyebrowIcon,
  title,
  description,
  badges,
  actions,
  variant = "surface",
  children,
}: {
  eyebrow?: string;
  eyebrowIcon?: LucideIcon;
  title: string;
  description?: string;
  badges?: ReactNode;
  actions?: ReactNode;
  variant?: "navy" | "surface";
  children?: ReactNode;
}) {
  const isNavy = variant === "navy";
  return (
    <div
      className={cn(
        "animate-admin-enter relative overflow-hidden rounded-2xl p-5 sm:p-6",
        isNavy ? "admin-hero-panel text-white" : "admin-3d-card bg-card text-card-foreground",
      )}
    >
      <div
        aria-hidden="true"
        className="admin-shimmer-line pointer-events-none absolute top-0 left-0 h-[2px] w-1/3 bg-gradient-to-r from-transparent via-[#ea580c]/55 to-transparent"
      />
      {isNavy && (
        <>
          <div className="pointer-events-none absolute inset-0 admin-grid-overlay opacity-75" />
          <div className="admin-aurora-a pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/8 blur-3xl" />
          <div className="admin-aurora-b pointer-events-none absolute -left-16 -bottom-16 size-56 rounded-full bg-orange-500/12 blur-3xl" />
        </>
      )}
      {!isNavy && (
        <>
          <div className="admin-aurora-a pointer-events-none absolute -right-16 -top-16 size-52 rounded-full bg-[#0b1f3f]/6 dark:bg-slate-400/8 blur-3xl" />
          <div className="admin-aurora-b pointer-events-none absolute left-1/3 -bottom-20 size-44 rounded-full bg-orange-500/5 dark:bg-orange-400/6 blur-3xl" />
        </>
      )}

      <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          {(eyebrow || badges) && (
            <div className="flex flex-wrap items-center gap-2">
              {eyebrow && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider",
                    isNavy
                      ? "border-orange-400/35 bg-orange-500/15 text-orange-200"
                      : "border-[#0b1f3f]/15 bg-[#0b1f3f]/6 text-[#0b1f3f] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200",
                  )}
                >
                  {EyebrowIcon && <EyebrowIcon className="size-3" />}
                  {eyebrow}
                </span>
              )}
              {badges}
            </div>
          )}

          <h2
            className={cn(
              "font-serif text-xl sm:text-2xl font-bold tracking-tight",
              isNavy ? "text-white" : "text-slate-900 dark:text-white",
            )}
          >
            {title}
          </h2>

          {description && (
            <p
              className={cn(
                "text-xs sm:text-sm max-w-2xl leading-relaxed",
                isNavy ? "text-slate-300" : "text-slate-500 dark:text-slate-400",
              )}
            >
              {description}
            </p>
          )}
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      {children && <div className="relative z-10 mt-4">{children}</div>}
    </div>
  );
}

/**
 * Crisp segmented control for filters & timeframe switches.
 */
export function AdminSegmentedControl<T extends string>({
  value,
  onChange,
  options,
  tone = "surface",
  size = "sm",
  className,
}: {
  value: T;
  onChange: (next: T) => void;
  options: readonly { key: T; label: string; count?: number | string }[];
  tone?: "surface" | "navy";
  size?: "xs" | "sm";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex flex-wrap items-center gap-0.5 rounded-xl p-1 text-xs font-semibold",
        tone === "navy"
          ? "border border-white/15 bg-slate-950/50"
          : "border border-slate-200/80 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-900/90",
        className,
      )}
    >
      {options.map((opt) => {
        const isActive = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer focus-visible:rounded-lg",
              size === "xs" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs",
              tone === "navy"
                ? isActive
                  ? "bg-white text-slate-950 dark:bg-sky-500 dark:text-white shadow-xs font-bold"
                  : "text-slate-300 hover:text-white hover:bg-white/10"
                : isActive
                  ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white",
            )}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.2 text-[10px] font-mono tabular-nums",
                  isActive
                    ? tone === "navy"
                      ? "bg-slate-900/10 dark:bg-white/20"
                      : "bg-white/20 text-white"
                    : "bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Consistent empty state block matching Study2Earn guidelines.
 */
export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
  dashed = true,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  dashed?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl px-6 py-10 text-center",
        dashed && "border border-dashed border-slate-200 dark:border-slate-800 bg-card/50",
      )}
    >
      <span className="mb-3 grid size-10 place-items-center rounded-xl bg-muted text-slate-500 dark:text-slate-400">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
      <p className="mt-1 max-w-sm text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
