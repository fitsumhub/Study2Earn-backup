import { ChevronLeft, ChevronRight, Pause, Play, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { useFluidSurface } from "@/components/dashboard/use-fluid-surface";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import {
  DEFAULT_PROFILE_FRAMES,
  RARITY_META,
  type ProfileFrame,
  type Rarity,
} from "@/lib/frame-data";
import { cn } from "@/lib/utils";

type ShowcaseInsigniaItem = {
  frame: ProfileFrame;
  initials: string;
  student: string;
  uni: string;
};

const RARITY_CARD_STYLES: Record<
  Rarity,
  {
    glowHex: string;
    badgeClass: string;
    topRimClass: string;
    orbTintClass: string;
  }
> = {
  SSR: {
    glowHex: "#f59e0b",
    badgeClass:
      "border-amber-300 bg-gradient-to-r from-amber-500/15 via-yellow-400/15 to-cyan-400/15 text-amber-700 dark:border-amber-400/45 dark:text-amber-300",
    topRimClass: "bg-gradient-to-r from-amber-400 via-yellow-400 to-cyan-400",
    orbTintClass: "bg-amber-300/35",
  },
  MYTHIC: {
    glowHex: "#06b6d4",
    badgeClass:
      "border-cyan-300 bg-cyan-500/10 text-cyan-700 dark:border-cyan-500/40 dark:bg-cyan-500/15 dark:text-cyan-300",
    topRimClass: "bg-gradient-to-r from-cyan-400 via-sky-500 to-purple-500",
    orbTintClass: "bg-cyan-300/35",
  },
  LEGENDARY: {
    glowHex: "#f59e0b",
    badgeClass:
      "border-amber-300 bg-amber-500/10 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300",
    topRimClass: "bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-400",
    orbTintClass: "bg-amber-200/40",
  },
  EPIC: {
    glowHex: "#a855f7",
    badgeClass:
      "border-purple-300 bg-purple-500/10 text-purple-700 dark:border-purple-500/40 dark:bg-purple-500/15 dark:text-purple-300",
    topRimClass: "bg-gradient-to-r from-purple-400 via-fuchsia-500 to-violet-500",
    orbTintClass: "bg-purple-300/35",
  },
  RARE: {
    glowHex: "#3b82f6",
    badgeClass:
      "border-blue-300 bg-blue-500/10 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300",
    topRimClass: "bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500",
    orbTintClass: "bg-sky-300/35",
  },
  COMMON: {
    glowHex: "#64748b",
    badgeClass:
      "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
    topRimClass: "bg-gradient-to-r from-slate-400 via-slate-500 to-slate-400",
    orbTintClass: "bg-slate-300/30",
  },
};

const SHOWCASE_SCHOLARS: { frameId: string; initials: string; student: string; uni: string }[] = [
  { frameId: "xp-legend", initials: "ST", student: "Selamawit T.", uni: "Addis Ababa University" },
  {
    frameId: "graduation-legend",
    initials: "DH",
    student: "Dawit Haile",
    uni: "Mekelle University",
  },
  { frameId: "future-leader", initials: "YB", student: "Yonas Bekele", uni: "Jimma University" },
  {
    frameId: "book-master",
    initials: "HD",
    student: "Hanna Demissie",
    uni: "Bahir Dar University",
  },
  { frameId: "exam-master", initials: "KY", student: "Kidus Yohannes", uni: "Hawassa University" },
  { frameId: "streak-master", initials: "BH", student: "Bethlehem Haile", uni: "ASTU (Adama)" },
  {
    frameId: "quiz-champion",
    initials: "AT",
    student: "Abinet Tadesse",
    uni: "Arba Minch University",
  },
  { frameId: "top-student", initials: "MT", student: "Meron Tesfaye", uni: "University of Gondar" },
  {
    frameId: "knowledge-seeker",
    initials: "BA",
    student: "Bereket Alemu",
    uni: "Haramaya University",
  },
  { frameId: "new-learner", initials: "TG", student: "Tsion Girma", uni: "AASTU (Addis Ababa)" },
];

function buildShowcaseInsignias(): ShowcaseInsigniaItem[] {
  const byId = new Map(DEFAULT_PROFILE_FRAMES.map((f) => [f.id, f]));
  const list: ShowcaseInsigniaItem[] = [];
  for (const s of SHOWCASE_SCHOLARS) {
    const frame = byId.get(s.frameId);
    if (frame) list.push({ frame, initials: s.initials, student: s.student, uni: s.uni });
  }
  return list;
}

function InsigniaCard({
  item,
  suppressClickRef,
}: {
  item: ShowcaseInsigniaItem;
  suppressClickRef: React.MutableRefObject<boolean>;
}) {
  const { frame } = item;
  const styleCfg = RARITY_CARD_STYLES[frame.rarity];
  const rarityMeta = RARITY_META[frame.rarity];
  const { ref, surfaceHandlers } = useFluidSurface<HTMLDivElement>({
    maxTilt: 6,
    damping: 11,
  });

  const unlockText =
    frame.type === "xp" && typeof frame.price === "number"
      ? `${frame.price.toLocaleString()} XP`
      : (frame.requirement?.label ?? "Achievement Unlock");

  return (
    <div className="s2e-fluid-stage w-[248px] shrink-0 sm:w-[264px]">
      <div
        ref={ref}
        {...surfaceHandlers}
        onClick={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        style={{ "--s2e-card-glow": styleCfg.glowHex } as CSSProperties}
        className="s2e-fluid-card group relative flex h-full flex-col items-center overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 p-5 text-center backdrop-blur-xl dark:border-slate-800/90 dark:bg-slate-900/90"
      >
        {/* Top expanding rarity rim */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-4 top-0 h-[2.5px] rounded-b-full opacity-80 transition-all duration-300 group-hover:inset-x-0 group-hover:opacity-100",
            styleCfg.topRimClass,
          )}
        />

        {/* Cursor-tracking 2px spotlight border */}
        <span aria-hidden="true" className="s2e-fluid-border-glow absolute inset-0" />

        {/* Ambient rarity caustic */}
        <span
          aria-hidden="true"
          className={cn(
            "s2e-fluid-caustic pointer-events-none absolute -right-10 -top-10 size-36 rounded-full opacity-35 blur-2xl transition-opacity duration-500 group-hover:opacity-75",
            styleCfg.orbTintClass,
          )}
        />

        {/* Cursor liquid glare */}
        <span aria-hidden="true" className="s2e-fluid-glare pointer-events-none absolute inset-0" />

        {/* Click ripple */}
        <span aria-hidden="true" className="s2e-fluid-ripple pointer-events-none absolute" />

        {/* Rarity badge */}
        <div className="relative z-10 mb-3">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
              styleCfg.badgeClass,
            )}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: styleCfg.glowHex }} />
            {rarityMeta.label}
          </span>
        </div>

        {/* Live 3D Collectible Frame Avatar */}
        <div className="relative z-10 my-2.5 flex items-center justify-center">
          <div
            className={cn(
              "absolute size-24 rounded-full opacity-35 blur-xl transition-transform duration-300 group-hover:scale-125 group-hover:opacity-65",
              styleCfg.orbTintClass,
            )}
          />
          <div className="relative z-10 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105">
            <ProfileFrameAvatar initials={item.initials} frameId={frame.id} size="md" equipped />
          </div>
        </div>

        <h3 className="relative z-10 mt-3 font-serif text-base font-bold text-brand-navy dark:text-white">
          {frame.name}
        </h3>
        <p className="relative z-10 mt-0.5 line-clamp-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {frame.themeLabel}
        </p>

        <div className="relative z-10 mt-2.5 text-[11px]">
          <p className="font-semibold text-slate-600 dark:text-slate-300">{item.student}</p>
          <p className="text-[10.5px] text-slate-400 dark:text-slate-400">{item.uni}</p>
        </div>

        <div className="relative z-10 mt-4 flex w-full items-center justify-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] font-bold text-brand-gold dark:border-slate-800/80">
          <Sparkles className="size-3 shrink-0" />
          <span className="truncate tabular-nums">{unlockText}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Water-smooth horizontal movable carousel for collectible profile frames.
 * Continuously glides horizontally at 60/120fps, smoothly decelerates to rest on hover,
 * supports drag-to-scroll with inertial momentum, and provides Prev/Next + Play/Pause controls.
 */
export function InsigniaCarousel() {
  const items = useMemo(() => buildShowcaseInsignias(), []);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const firstSetRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef(0);
  const setWidthRef = useRef(0);
  const speedRef = useRef(46); // current px/sec
  const momentumRef = useRef(0); // extra inertial velocity from drag flick
  const nudgeRef = useRef(0); // pending smooth step offset from arrow buttons
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const lastDragXRef = useRef(0);
  const lastDragTimeRef = useRef(0);
  const dragVelocityRef = useRef(0);
  const suppressClickRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const [isDragging, setIsDragging] = useState(false);

  const wrapOffset = useCallback((val: number) => {
    const w = setWidthRef.current;
    if (w <= 0) return val;
    return ((val % w) + w) % w;
  }, []);

  const applyTransform = useCallback(() => {
    if (!trackRef.current) return;
    trackRef.current.style.transform = `translate3d(-${offsetRef.current.toFixed(2)}px, 0, 0)`;
  }, []);

  // Measure the exact pixel width of one full card set (cards + gap)
  useEffect(() => {
    const measure = () => {
      if (!firstSetRef.current) return;
      // Add the 20px (gap-5) spacing between the last item of set 1 and first item of set 2
      setWidthRef.current = firstSetRef.current.offsetWidth + 20;
      offsetRef.current = wrapOffset(offsetRef.current);
      applyTransform();
    };
    measure();
    if (typeof ResizeObserver === "undefined" || !firstSetRef.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(firstSetRef.current);
    return () => ro.disconnect();
  }, [applyTransform, wrapOffset]);

  // Continuous water-smooth animation loop
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = Boolean(mq?.matches);
    const onMqChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq?.addEventListener("change", onMqChange);

    let raf = 0;
    let lastTime = performance.now();
    const BASE_SPEED = 46; // px/sec smooth drift

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!draggingRef.current) {
        const shouldAutoMove =
          !reducedMotionRef.current && !pausedRef.current && !hoveredRef.current;
        const targetSpeed = shouldAutoMove ? BASE_SPEED : 0;

        // Smoothly damp velocity toward target (water-like acceleration & deceleration)
        const dampAlpha = 1 - Math.exp(-6.5 * dt);
        speedRef.current += (targetSpeed - speedRef.current) * dampAlpha;

        // Apply decaying drag momentum
        let delta = speedRef.current * dt + momentumRef.current * dt;
        momentumRef.current *= Math.exp(-4.5 * dt);
        if (Math.abs(momentumRef.current) < 2) momentumRef.current = 0;

        // Apply smooth button nudge step
        if (Math.abs(nudgeRef.current) > 0.25) {
          const step = nudgeRef.current * (1 - Math.exp(-9 * dt));
          delta += step;
          nudgeRef.current -= step;
        } else {
          nudgeRef.current = 0;
        }

        if (Math.abs(delta) > 0.001) {
          offsetRef.current = wrapOffset(offsetRef.current + delta);
          applyTransform();
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      mq?.removeEventListener("change", onMqChange);
    };
  }, [applyTransform, wrapOffset]);

  const pointerIdRef = useRef<number | null>(null);
  const capturedRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow button clicks inside controls without starting a drag
    if ((e.target as HTMLElement).closest("button")) return;
    draggingRef.current = true;
    capturedRef.current = false;
    pointerIdRef.current = e.pointerId;
    setIsDragging(true);
    suppressClickRef.current = false;
    momentumRef.current = 0;
    nudgeRef.current = 0;
    dragStartXRef.current = e.clientX;
    dragStartOffsetRef.current = offsetRef.current;
    lastDragXRef.current = e.clientX;
    lastDragTimeRef.current = performance.now();
    dragVelocityRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dxTotal = e.clientX - dragStartXRef.current;
    if (Math.abs(dxTotal) > 6) {
      suppressClickRef.current = true;
      if (!capturedRef.current && pointerIdRef.current !== null) {
        capturedRef.current = true;
        e.currentTarget.setPointerCapture(pointerIdRef.current);
      }
    }

    const now = performance.now();
    const dt = Math.max(0.004, (now - lastDragTimeRef.current) / 1000);
    const dxStep = e.clientX - lastDragXRef.current;
    const instVel = -dxStep / dt;
    // Smooth instantaneous velocity estimate
    dragVelocityRef.current = dragVelocityRef.current * 0.4 + instVel * 0.6;
    lastDragXRef.current = e.clientX;
    lastDragTimeRef.current = now;

    offsetRef.current = wrapOffset(dragStartOffsetRef.current - dxTotal);
    applyTransform();
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    capturedRef.current = false;
    pointerIdRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    // Clamp flick momentum so fast swipes feel silky without spinning out
    momentumRef.current = Math.max(-950, Math.min(950, dragVelocityRef.current));
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 60);
  };

  const nudgeBy = (px: number) => {
    nudgeRef.current += px;
  };

  return (
    <div className="relative w-full min-w-0">
      {/* Carousel viewport with soft water-fade side masks */}
      <div
        onMouseEnter={() => {
          hoveredRef.current = true;
        }}
        onMouseLeave={() => {
          hoveredRef.current = false;
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className={cn(
          "relative overflow-hidden py-7 select-none touch-pan-y [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]",
          isDragging ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        <div ref={trackRef} className="flex w-max items-stretch gap-5 will-change-transform">
          <div ref={firstSetRef} className="flex shrink-0 items-stretch gap-5">
            {items.map((item) => (
              <InsigniaCard
                key={`a-${item.frame.id}`}
                item={item}
                suppressClickRef={suppressClickRef}
              />
            ))}
          </div>
          <div aria-hidden="true" className="flex shrink-0 items-stretch gap-5">
            {items.map((item) => (
              <InsigniaCard
                key={`b-${item.frame.id}`}
                item={item}
                suppressClickRef={suppressClickRef}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Interactive horizontal movement controls */}
      <div className="mt-1 flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => nudgeBy(-284)}
          aria-label="Scroll insignias left"
          className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200/90 bg-white/90 text-slate-600 shadow-xs transition-all duration-200 hover:-translate-x-0.5 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 hover:shadow-md active:scale-90 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:bg-slate-800 dark:hover:text-sky-300"
        >
          <ChevronLeft className="size-4" />
        </button>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Resume auto-glide" : "Pause auto-glide"}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-3.5 py-1.5 text-[11px] font-semibold text-slate-600 shadow-xs transition-all duration-200 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 active:scale-95 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:bg-slate-800 dark:hover:text-sky-300"
        >
          {paused ? (
            <>
              <Play className="size-3 fill-current" />
              <span>Play Motion</span>
            </>
          ) : (
            <>
              <Pause className="size-3 fill-current" />
              <span>Drag or Hover</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => nudgeBy(284)}
          aria-label="Scroll insignias right"
          className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200/90 bg-white/90 text-slate-600 shadow-xs transition-all duration-200 hover:translate-x-0.5 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 hover:shadow-md active:scale-90 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:bg-slate-800 dark:hover:text-sky-300"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
