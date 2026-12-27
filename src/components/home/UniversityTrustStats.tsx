import { Building2, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { findUniversity } from "@/lib/ethiopian-universities";
import { DB_UNIVERSITY_COUNT } from "@/lib/platform-stats";
import { cn } from "@/lib/utils";

export type TrustCohort = {
  id: string;
  short: string;
  name: string;
};

export type TrustStatItem = {
  icon: LucideIcon;
  label: string;
  value: string;
  badge: string;
  badgeColor: string;
  sub: string;
  iconBg: string;
  borderAccent: string;
  topBar: string;
  glowRgba: string;
  dotColor: string;
  ringColor: string;
};

/** Parse leading numeric value so `"43"` or `"50 ETB"` counts up cleanly while keeping units. */
function parseMetricValue(raw: string): { prefix: string; target: number; suffix: string } | null {
  const m = /^([^0-9-]*)(\d+(?:\.\d+)?)(.*)$/.exec(raw.trim());
  if (!m) return null;
  const target = Number(m[2]);
  if (!Number.isFinite(target)) return null;
  return { prefix: m[1], target, suffix: m[3] };
}

function AnimatedCounter({ value, active }: { value: string; active: boolean }) {
  const parsed = useMemo(() => parseMetricValue(value), [value]);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!parsed || !active) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplay(value);
      return;
    }

    const duration = 1050;
    const isFloat = !Number.isInteger(parsed.target);
    let raf = 0;
    const start = performance.now();

    const frame = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      // Smooth easeOutQuint curve
      const eased = 1 - Math.pow(1 - progress, 5);
      const current = parsed.target * eased;
      const formatted = isFloat ? current.toFixed(1) : Math.round(current).toLocaleString();
      setDisplay(progress >= 1 ? value : `${parsed.prefix}${formatted}${parsed.suffix}`);
      if (progress < 1) raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [active, parsed, value]);

  return <span className="tabular-nums">{display}</span>;
}

function UniversityPill({ uni }: { uni: TrustCohort }) {
  const resolved = findUniversity(uni.short) ?? findUniversity(uni.name);
  return (
    <span
      title={resolved?.name ?? uni.name}
      className="group/uni mx-1.5 inline-flex shrink-0 items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 py-1 pl-1.5 pr-3 text-xs font-semibold text-slate-700 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400/70 hover:text-brand-navy hover:shadow-[0_6px_16px_-6px_rgba(2,132,199,0.28)] dark:border-white/[0.08] dark:bg-[#18233B] dark:text-slate-200 dark:hover:border-sky-400/55 dark:hover:text-white cursor-default"
    >
      {resolved?.logo ? (
        <span className="grid size-5.5 shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-slate-200/80 transition-transform duration-200 group-hover/uni:scale-110">
          <img
            src={resolved.logo}
            alt=""
            width={22}
            height={22}
            loading="lazy"
            className="size-4.5 object-contain"
          />
        </span>
      ) : (
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-500/12">
          <span className="size-2 rounded-full bg-emerald-500" />
        </span>
      )}
      <span className="whitespace-nowrap">{uni.short}</span>
    </span>
  );
}

function StatCard3D({
  item,
  index,
  visible,
}: {
  item: TrustStatItem;
  index: number;
  visible: boolean;
}) {
  const [tilt, setTilt] = useState({ sx: 0, sy: 0 });
  const [hovered, setHovered] = useState(false);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const sy = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({ sx, sy });
  };

  const Icon = item.icon;

  return (
    <div
      data-visible={visible ? "true" : "false"}
      style={{ "--rv-d": `${index * 85}ms` } as CSSProperties}
      className="s2et-reveal min-w-0"
    >
      <div
        onPointerEnter={() => setHovered(true)}
        onPointerMove={onMove}
        onPointerLeave={() => {
          setHovered(false);
          setTilt({ sx: 0, sy: 0 });
        }}
        style={
          {
            "--sx": tilt.sx.toFixed(3),
            "--sy": tilt.sy.toFixed(3),
            "--s2et-glow": item.glowRgba,
          } as CSSProperties
        }
        className={cn(
          "s2et-stat-card group relative h-full min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-4 xl:p-5 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.08)] backdrop-blur-md hover:shadow-[0_18px_36px_-10px_rgba(15,23,42,0.16)] dark:border-white/[0.08] dark:bg-[#18233B] dark:shadow-[0_10px_28px_-8px_rgba(0,0,0,0.55)] cursor-default",
          item.borderAccent,
        )}
      >
        {/* Top animated accent ribbon */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-75 transition-all duration-300 group-hover:h-1.5 group-hover:opacity-100",
            item.topBar,
          )}
        />

        {/* Pointer-reactive radial glare */}
        <div
          aria-hidden="true"
          className={cn(
            "s2et-stat-glare pointer-events-none absolute inset-0 transition-opacity duration-300",
            hovered ? "opacity-100" : "opacity-0",
          )}
        />

        {/* Subtle periodic sheen sweep */}
        <div
          aria-hidden="true"
          style={{ "--sd": `${index * 1.4}s` } as CSSProperties}
          className="s2et-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span
              className={cn(
                "mb-2.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[9.5px] sm:text-[10px] font-bold leading-none shadow-2xs",
                item.badgeColor,
              )}
            >
              <span className="relative flex size-1.5">
                <span
                  className={cn(
                    "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                    item.dotColor,
                  )}
                />
                <span className={cn("relative inline-flex size-1.5 rounded-full", item.dotColor)} />
              </span>
              {item.badge}
            </span>

            <p className="font-serif text-2xl sm:text-[1.95rem] font-extrabold leading-none tracking-tight text-brand-navy dark:text-white">
              <AnimatedCounter value={item.value} active={visible} />
            </p>
            <p className="mt-1.5 text-xs sm:text-sm font-bold leading-snug text-slate-800 dark:text-slate-100">
              {item.label}
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500 dark:text-slate-400">
              {item.sub}
            </p>
          </div>

          {/* Floating 3D glossy icon orb */}
          <div className="relative shrink-0">
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute -inset-1.5 rounded-2xl opacity-0 blur-md transition-opacity duration-300 group-hover:opacity-70",
                item.ringColor,
              )}
            />
            <div
              style={
                {
                  "--ift": `${4.8 + index * 0.45}s`,
                  "--ifd": `${index * 0.3}s`,
                } as CSSProperties
              }
              className={cn(
                "s2et-icon-float relative grid size-11 xl:size-12.5 place-items-center overflow-hidden rounded-2xl text-white ring-1 ring-white/40 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6",
                item.iconBg,
              )}
            >
              <span
                aria-hidden="true"
                className="s2e-nav-sheen pointer-events-none absolute inset-0"
              />
              <Icon className="relative size-5 sm:size-5.5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function UniversityTrustStats({
  showCohorts,
  cohortTitle,
  cohortItems,
  stats,
}: {
  showCohorts: boolean;
  cohortTitle: string;
  cohortItems: readonly TrustCohort[];
  stats: readonly TrustStatItem[];
}) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={sectionRef} className="relative">
      {/* ─── Animated Official-Logo University Bar ─────────────────── */}
      {showCohorts && cohortItems.length > 0 && (
        <section className="relative overflow-hidden border-y border-slate-200/80 bg-white/95 py-4 shadow-2xs backdrop-blur-md dark:border-white/[0.08] dark:bg-[#111A2E]/95">
          {/* Subtle animated Ethiopian tricolor hairline */}
          <div
            aria-hidden="true"
            className="s2e-water-bar pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-500 via-amber-400 to-sky-500 opacity-70"
          />

          <div className="mx-auto flex max-w-7xl 2xl:max-w-[1440px] flex-col gap-3 px-4 sm:px-6 lg:flex-row lg:items-center lg:gap-5 lg:px-8">
            <div className="flex shrink-0 items-center gap-2.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-amber-400/30 bg-amber-500/12 text-brand-gold shadow-2xs">
                <Building2 className="size-3.5" />
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {cohortTitle}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
                  </span>
                  {DB_UNIVERSITY_COUNT} Unis
                </span>
              </div>
            </div>

            {/* Smooth infinite official-logo marquee (pauses on hover) */}
            <div className="s2et-marquee-wrap min-w-0 flex-1 overflow-hidden py-1">
              <div className="s2et-marquee-track items-center">
                <div className="flex items-center">
                  {cohortItems.map((uni) => (
                    <UniversityPill key={uni.id} uni={uni} />
                  ))}
                </div>
                <div aria-hidden="true" className="s2et-marquee-clone flex items-center">
                  {cohortItems.map((uni) => (
                    <UniversityPill key={`dup-${uni.id}`} uni={uni} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ─── Platform Stats Bar (3D Animated Metric Dashboard) ──────── */}
      <section className="relative z-10 mx-auto -mt-3 sm:-mt-5 max-w-7xl 2xl:max-w-[1440px] px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:gap-5">
          {stats.map((item, idx) => (
            <StatCard3D key={item.label} item={item} index={idx} visible={visible} />
          ))}
        </div>
      </section>
    </div>
  );
}
