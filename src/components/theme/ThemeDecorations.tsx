/**
 * The seasonal layers: header strip and hanging ornaments, the celebration banner, the footer
 * border, the logo mark, corner pieces and falling particles. All of them are decorative, never
 * take pointer events away from content, hide on narrow screens where they would crowd it, and
 * stop moving when the visitor prefers reduced motion.
 */
import { useRouterState } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import { useEffect, useId, useMemo, useState, type CSSProperties } from "react";

import { useLang } from "@/hooks/use-lang";
import {
  DEFAULT_TIMEZONE,
  ethiopianToJdn,
  jdnToEthiopian,
  jdnToGregorian,
  wallClock,
  zonedToUtc,
  gregorianToJdn,
} from "@/lib/theme/calendar";
import type { Intensity, MotifId, ParticleId, ThemeBanner } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { EthiopianCross, T1, T2, T3 } from "./art-primitives";
import { EthiopianSkyline, SKYLINE_FOR, TIBEB_FOR, TibebBand } from "./ethiopian-art";
import { D1, D2, D3, Daisy, Lantern, Motif, heartPath } from "./motifs";
import { useActiveTheme } from "./ThemeProvider";

// ── Repeating strips ────────────────────────────────────────────────────────

type StripKind = "daisy" | "waves" | "stars" | "scallop" | "beans";

const STRIP_FOR: Partial<Record<MotifId, StripKind>> = {
  daisy: "daisy",
  water: "waves",
  khatam: "stars",
  lantern: "stars",
  fireworks: "stars",
  moon: "stars",
};

const STRIPS: Record<StripKind, { w: number; body: React.ReactNode }> = {
  daisy: {
    w: 40,
    body: (
      <>
        <path d="M0 6q10 5 20 0t20 0" stroke={D1} strokeWidth="1.2" fill="none" />
        <Daisy x={10} y={6} r={5.5} />
        <Daisy x={30} y={6} r={3.6} />
      </>
    ),
  },
  waves: {
    w: 32,
    body: (
      <>
        <path d="M0 5q8-6 16 0t16 0" stroke={D1} strokeWidth="2" fill="none" />
        <path d="M0 10q8-5 16 0t16 0" stroke={D3} strokeWidth="1.2" fill="none" />
      </>
    ),
  },
  stars: {
    w: 44,
    body: (
      <>
        <path d="M11 1.5l1.4 3.1 3.1 1.4-3.1 1.4L11 10.5 9.6 7.4 6.5 6l3.1-1.4Z" fill={D3} />
        <circle cx="33" cy="6" r="1.6" fill={D1} />
        <path d="M18 6h8M38 6h6M0 6h4" stroke={D3} strokeWidth=".8" />
      </>
    ),
  },
  scallop: {
    w: 24,
    body: (
      <>
        <path d="M0 0q12 14 24 0" stroke={D1} strokeWidth="1.6" fill="none" />
        <circle cx="12" cy="9" r="2.2" fill={D2} />
        <circle cx="0" cy="2" r="1.6" fill={D3} />
        <circle cx="24" cy="2" r="1.6" fill={D3} />
      </>
    ),
  },
  beans: {
    w: 28,
    body: (
      <>
        <ellipse cx="9" cy="6" rx="3.4" ry="5" fill={D1} transform="rotate(28 9 6)" />
        <ellipse cx="22" cy="6" rx="2.6" ry="4" fill={D3} transform="rotate(-30 22 6)" />
      </>
    ),
  },
};

function Strip({
  kind,
  height = 12,
  className,
}: {
  kind: StripKind;
  height?: number;
  className?: string;
}) {
  const id = `s2e-strip-${useId().replace(/:/g, "")}`;
  const { w, body } = STRIPS[kind];
  return (
    <svg
      className={cn("block w-full", className)}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={id}
          width={w}
          height="12"
          patternUnits="userSpaceOnUse"
          patternTransform={`scale(${height / 12})`}
        >
          {body}
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}

/** The band under the header and above the footer. Tibeb is taller, so the weave can be seen. */
function Border({
  motif,
  place,
  intensity,
}: {
  motif: MotifId;
  place: "header" | "footer";
  intensity: Intensity;
}) {
  const step = intensity === "subtle" ? 0 : intensity === "rich" ? 2 : 1;
  const tibeb = TIBEB_FOR[motif];
  if (tibeb) {
    const height = (place === "header" ? [10, 16, 22] : [14, 22, 30])[step];
    return <TibebBand variant={tibeb} height={height} className="print:hidden" />;
  }
  const height = (place === "header" ? [7, 10, 14] : [9, 14, 20])[step];
  return <Strip kind={STRIP_FOR[motif] ?? "scallop"} height={height} className="print:hidden" />;
}

// ── Hanging ornaments ───────────────────────────────────────────────────────

type OrnamentKind = "bauble" | "lantern" | "flag" | "tassel" | "garland" | "coffee" | "water";

function ornamentFor(motif: MotifId): OrnamentKind {
  if (motif === "lantern" || motif === "khatam") return "lantern";
  if (motif === "holly") return "bauble";
  if (motif === "coffee") return "coffee";
  if (motif === "tankwa" || motif === "water") return "water";
  if (motif === "bouquet" || motif === "odaa" || motif === "daisy") return "garland";
  return TIBEB_FOR[motif] ? "tassel" : "flag";
}

function Ornament({ kind, i }: { kind: OrnamentKind; i: number }) {
  const fill = [D1, D3, D2][i % 3];
  const drop = [16, 30, 8, 22][i % 4];
  return (
    <svg width="26" height={drop + 44} viewBox={`0 0 26 ${drop + 44}`} aria-hidden="true">
      <path d={`M13 0v${drop}`} stroke={D3} strokeWidth="1" />
      {kind === "tassel" &&
        (i % 2 === 0 ? (
          // A woven medallion with a fringe, in the theme's three threads.
          <g transform={`translate(13 ${drop})`}>
            <path d="M0 0L10 11L0 22L-10 11Z" fill={T1} />
            <path d="M0 4.5L6 11L0 17.5L-6 11Z" fill={T2} />
            <path d="M0 8L3 11L0 14L-3 11Z" fill={T3} />
            <path
              d="M-4.5 23v14M-2.2 23v16M0 23v18M2.2 23v16M4.5 23v14"
              stroke={T1}
              strokeWidth="1.1"
            />
            <rect x="-4.5" y="21" width="9" height="3" rx="1" fill={T2} />
          </g>
        ) : (
          <EthiopianCross x={13} y={drop + 15} s={0.64} />
        ))}
      {kind === "coffee" && (
        <g transform={`translate(13 ${drop})`}>
          <circle cx="0" cy="4" r="3" fill={T2} />
          <path
            d="M-7 8h14l-2.4 10c-1.4 3.4-7.8 3.4-9.2 0Z"
            fill="#fbf4ea"
            stroke={T1}
            strokeWidth="1.1"
          />
          <path d="M-5.5 12h11" stroke={T2} strokeWidth="1.6" />
          <path d="M-3 20v12M0 20v15M3 20v12" stroke={T3} strokeWidth="1.1" />
        </g>
      )}
      {kind === "water" && (
        <g transform={`translate(13 ${drop})`}>
          <circle cx="0" cy="9" r="7" fill={T1} stroke={T2} strokeWidth="1.5" />
          <circle cx="0" cy="9" r="2.8" fill={T2} />
          <path d="M0 19c2.5 3.6 4.5 6 4.5 8.8a4.5 4.5 0 0 1-9 0c0-2.8 2-5.2 4.5-8.8Z" fill={T3} />
        </g>
      )}
      {kind === "garland" && (
        <g>
          <Daisy x={13} y={drop + 8} r={9} petal="#f2c318" centre="#c27400" />
          <Daisy x={13} y={drop + 25} r={7} petal="#f2c318" centre="#c27400" />
          <Daisy x={13} y={drop + 39} r={5} petal="#f2c318" centre="#c27400" />
        </g>
      )}
      {kind === "bauble" && (
        <g transform={`translate(13 ${drop})`}>
          <rect x="-3.5" y="0" width="7" height="4" rx="1" fill={D3} />
          <circle cx="0" cy="13" r="9.5" fill={fill} />
          <path d="M-9 12q9 5 18 0" stroke={D3} strokeWidth="1.6" fill="none" />
          <circle cx="-3" cy="9" r="1.8" fill="#fff" fillOpacity=".75" />
        </g>
      )}
      {kind === "lantern" && <Lantern x={13} y={drop} s={0.55} />}
      {kind === "flag" && <path d={`M3 ${drop}h20L13 ${drop + 22}Z`} fill={fill} />}
    </svg>
  );
}

function Hanging({
  motif,
  animate,
  intensity,
}: {
  motif: MotifId;
  animate: boolean;
  intensity: Intensity;
}) {
  const kind = ornamentFor(motif);
  const count = intensity === "subtle" ? 2 : intensity === "rich" ? 4 : 3;
  const side = (flip: boolean) => (
    <div
      className={cn(
        "absolute top-0 flex items-start gap-1",
        flip ? "right-2 flex-row-reverse" : "left-2",
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn("origin-top", animate && "s2e-sway")}
          style={{ animationDelay: `${i * 0.7}s` }}
        >
          <Ornament kind={kind} i={i + (flip ? 1 : 0)} />
        </span>
      ))}
    </div>
  );
  // Only where there is a free margin beside the page content.
  return (
    <div
      className="pointer-events-none relative z-10 hidden h-0 min-[1460px]:block print:hidden"
      aria-hidden="true"
    >
      {side(false)}
      {side(true)}
    </div>
  );
}

// ── Countdown & banner ──────────────────────────────────────────────────────

/**
 * The instant a countdown runs to, or null. The two tokens follow the calendar so they never go
 * stale, and stay quiet during the first week of the new year (the celebration itself).
 */
export function countdownTarget(value: string, now = Date.now()): number | null {
  if (!value) return null;
  const today = wallClock(now, DEFAULT_TIMEZONE);
  if (value === "next-new-year") {
    if (today.month === 1 && today.day <= 7) return null;
    return zonedToUtc(
      { year: today.year + 1, month: 1, day: 1, hour: 0, minute: 0 },
      DEFAULT_TIMEZONE,
    );
  }
  if (value === "next-enkutatash") {
    const e = jdnToEthiopian(gregorianToJdn(today.year, today.month, today.day));
    if (e.month === 1 && e.day <= 7) return null;
    const g = jdnToGregorian(ethiopianToJdn(e.year + 1, 1, 1));
    return zonedToUtc({ ...g, hour: 0, minute: 0 }, DEFAULT_TIMEZONE);
  }
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

export function Countdown({ to, am }: { to: number; am: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (now === null || to <= now) return null;
  const s = Math.floor((to - now) / 1000);
  const parts: [number, string][] = [
    [Math.floor(s / 86400), am ? "ቀን" : "days"],
    [Math.floor((s % 86400) / 3600), am ? "ሰዓት" : "hrs"],
    [Math.floor((s % 3600) / 60), am ? "ደቂቃ" : "min"],
    [s % 60, am ? "ሰከንድ" : "sec"],
  ];
  return (
    <div
      className="flex shrink-0 items-center gap-1.5"
      role="timer"
      aria-label={`${parts[0][0]} ${parts[0][1]} ${parts[1][0]} ${parts[1][1]}`}
    >
      {parts.map(([v, label]) => (
        <span
          key={label}
          className="min-w-11 rounded-lg border border-border bg-card px-1.5 py-1 text-center leading-none"
        >
          <span className="block font-mono text-sm font-bold tabular-nums text-foreground">
            {String(v).padStart(2, "0")}
          </span>
          <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </span>
        </span>
      ))}
    </div>
  );
}

const DISMISS_KEY = "study2earn-season-banner-dismissed";

export function SeasonBanner({
  banner,
  motif,
  showMotif,
  slug,
  dismissible = true,
}: {
  banner: ThemeBanner;
  motif: MotifId;
  showMotif: boolean;
  slug: string;
  dismissible?: boolean;
}) {
  const { lang } = useLang();
  const am = lang === "am";
  // A greeting in both scripts: Amharic large, English beneath, whatever the reader's language.
  const bilingual = banner.bilingual && !am && !!banner.titleAm;
  const id = `${slug}|${banner.title}|${banner.message}|${banner.countdownTo}`;
  const [dismissed, setDismissed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY));
    } catch {
      setDismissed(null);
    }
  }, []);
  // Computed after mount so the server and browser never disagree about "now".
  const target = useMemo(
    () => (dismissed === undefined ? null : countdownTarget(banner.countdownTo)),
    [banner.countdownTo, dismissed],
  );
  if (
    !banner.enabled ||
    !banner.title ||
    dismissed === undefined ||
    (dismissible && dismissed === id)
  )
    return null;

  const dismiss = () => {
    setDismissed(id);
    try {
      localStorage.setItem(DISMISS_KEY, id);
    } catch {
      /* private mode: it stays closed for this visit */
    }
  };

  return (
    <section
      aria-label={banner.title}
      className="s2e-banner relative overflow-hidden border-b border-border print:hidden"
    >
      {/* The close button lives inside the content column, clear of ornaments hanging in the margins. */}
      <div
        className={cn(
          "relative mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-2.5 px-4 py-3 sm:justify-between sm:py-3.5 sm:px-6",
          dismissible && "pr-11 sm:pr-14",
        )}
      >
        <div className="flex min-w-0 flex-col items-center gap-2.5 sm:flex-row sm:gap-3.5">
          {showMotif && (
            <div className="relative grid size-12 shrink-0 place-items-center rounded-xl border border-border/60 bg-card/75 p-1 shadow-2xs sm:size-15">
              <Motif id={motif} className="size-full" />
            </div>
          )}
          <div className="min-w-0 text-center sm:text-left">
            {bilingual && (
              <p
                lang="am"
                className="s2e-am text-lg font-bold leading-snug text-foreground sm:text-2xl"
              >
                {banner.titleAm}
              </p>
            )}
            <p
              className={cn(
                "font-serif font-bold leading-snug text-foreground",
                bilingual ? "text-sm sm:text-base" : "text-base sm:text-lg",
              )}
            >
              {am && banner.titleAm ? banner.titleAm : banner.title}
            </p>
            {banner.message && (
              <p className="text-xs text-muted-foreground sm:text-sm">
                {am && banner.messageAm ? banner.messageAm : banner.message}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {target !== null && <Countdown to={target} am={am} />}
          {banner.linkUrl && banner.linkLabel && (
            <a
              href={banner.linkUrl}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              {banner.linkLabel}
              <ArrowRight className="size-3" aria-hidden="true" />
            </a>
          )}
        </div>
        {dismissible && (
          <button
            type="button"
            onClick={dismiss}
            aria-label={am ? "ዝጋ" : "Dismiss"}
            className="absolute right-2 top-2 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground sm:right-4"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
    </section>
  );
}

// ── Placed layers ───────────────────────────────────────────────────────────

/** Goes right under the site header. */
export function ThemeHeaderDecor() {
  const { theme, config } = useActiveTheme();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (!theme) return null;
  const d = config.decorations;
  const animate = config.animation.enabled;
  // Exams, the reader and study work keep only the quiet header border.
  const calm = isFocusRoute(pathname);
  return (
    <>
      {d.headerStrip.enabled && (
        <Border motif={config.motif} place="header" intensity={d.headerStrip.intensity} />
      )}
      {!calm && d.hanging.enabled && (
        <Hanging motif={config.motif} animate={animate} intensity={d.hanging.intensity} />
      )}
      {!calm && (
        <SeasonBanner
          banner={config.banner}
          motif={config.motif}
          showMotif={d.heroMotif.enabled}
          slug={theme.slug}
        />
      )}
      {!calm && d.heroMotif.enabled && config.motif !== "none" && (
        <div
          className="pointer-events-none relative z-0 hidden h-0 min-[1480px]:block print:hidden"
          aria-hidden="true"
        >
          <Motif
            id={config.motif}
            className={cn(
              "absolute right-2 top-16",
              d.heroMotif.intensity === "subtle"
                ? "w-20 opacity-60"
                : d.heroMotif.intensity === "rich"
                  ? "w-28"
                  : "w-24 opacity-85",
            )}
          />
        </div>
      )}
    </>
  );
}

/** Goes at the very top of the site footer. */
export function ThemeFooterDecor() {
  const { config } = useActiveTheme();
  const { footerBorder, skyline } = config.decorations;
  if (!footerBorder.enabled && !skyline.enabled) return null;
  return (
    <>
      {skyline.enabled && (
        <div
          className="relative bg-background print:hidden"
          style={{ backgroundImage: "var(--s2e-pattern)" }}
        >
          <EthiopianSkyline
            height={skyline.intensity === "rich" ? 120 : skyline.intensity === "subtle" ? 64 : 96}
            variant={SKYLINE_FOR[config.motif] ?? "highlands"}
            className="pointer-events-none"
          />
        </div>
      )}
      {footerBorder.enabled && (
        <Border motif={config.motif} place="footer" intensity={footerBorder.intensity} />
      )}
    </>
  );
}

function LogoSymbol({ motif }: { motif: MotifId }) {
  if (motif === "genna" || motif === "meskel-cross" || motif === "umbrellas")
    return <EthiopianCross x={12} y={12} s={0.56} />;
  if (motif === "daisy" || motif === "bouquet" || motif === "odaa" || motif === "easter")
    return <Daisy x={12} y={12} r={11} />;
  if (motif === "axum")
    return (
      <>
        <path d="M8 21V8c0-3 2-5 4-5s4 2 4 5v13Z" fill={T1} />
        <circle cx="12" cy="7.5" r="1.8" fill={T2} />
        <path d="M9.5 12h5M9.5 15.5h5" stroke={T2} strokeWidth="1.2" />
      </>
    );
  if (motif === "coffee")
    return (
      <g transform="rotate(20 12 12)">
        <ellipse cx="12" cy="12" rx="6.2" ry="8.8" fill={T1} />
        <path d="M12 4c-2.6 4.5 2.6 11 0 16" stroke={T2} strokeWidth="1.5" fill="none" />
      </g>
    );
  if (motif === "tankwa")
    return (
      <>
        <circle cx="12" cy="9" r="5" fill={T2} />
        <path d="M2 16q5-4 10 0t10 0M4 20q4-3 8 0t8 0" stroke={T1} strokeWidth="1.8" fill="none" />
      </>
    );
  if (motif === "adwa")
    return (
      <>
        <circle cx="12" cy="12" r="9.5" fill={T1} stroke={T2} strokeWidth="2" />
        <circle cx="12" cy="12" r="3.6" fill={T3} />
        <circle cx="12" cy="12" r="1.6" fill={T2} />
      </>
    );
  if (motif === "stem")
    return (
      <>
        <circle cx="12" cy="12" r="9" stroke={D1} strokeWidth="1.6" fill="none" />
        <circle cx="12" cy="12" r="3" fill={D3} />
      </>
    );
  if (motif === "medical")
    return (
      <>
        <path d="M12 2l8 3.5v6c0 5.5-3.4 9-8 10.5-4.6-1.5-8-5-8-10.5v-6Z" fill={D1} />
        <path d="M10.5 7.5h3v3h3v3h-3v3h-3v-3h-3v-3h3Z" fill="#fff" />
      </>
    );
  if (TIBEB_FOR[motif])
    return (
      <>
        <path d="M12 1L23 12L12 23L1 12Z" fill={T1} />
        <path d="M12 5.5L18.5 12L12 18.5L5.5 12Z" fill={T2} />
        <path d="M12 9L15 12L12 15L9 12Z" fill={T3} />
      </>
    );
  if (motif === "heart")
    return <path d={heartPath} transform="translate(12 1) scale(.82)" fill={D1} />;
  if (motif === "lantern" || motif === "moon")
    return <path d="M14 2a10 10 0 1 0 8 16A8.4 8.4 0 1 1 14 2Z" fill={D3} />;
  return <path d="M12 1l3 7.4 8 .6-6.1 5.2 1.9 7.8-6.8-4.2-6.8 4.2 1.9-7.8L1 9l8-.6Z" fill={D3} />;
}

/** A small mark pinned to the corner of the logo. Place inside a `relative` wrapper. */
export function ThemeLogoMark() {
  const { config } = useActiveTheme();
  if (!config.decorations.logoMark.enabled || config.motif === "none") return null;
  return (
    <span
      className="pointer-events-none absolute -right-2 -top-2 grid size-4 place-items-center rounded-full bg-card shadow-sm ring-1 ring-border"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-3">
        <LogoSymbol motif={config.motif} />
      </svg>
    </span>
  );
}

// ── Corners & particles ─────────────────────────────────────────────────────

/** Deterministic "random" numbers, so every render places particles the same way. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function Particle({ kind, i }: { kind: ParticleId; i: number }) {
  const fill = [D3, D1, D2][i % 3];
  switch (kind) {
    case "snow":
      return (
        <svg viewBox="0 0 12 12" className="size-full">
          <circle
            cx="6"
            cy="6"
            r="4.6"
            style={{
              fill: "color-mix(in oklab, var(--s2e-deco-2, #64748b) 22%, white)",
              stroke: "color-mix(in oklab, var(--s2e-deco-1, #64748b) 35%, white)",
            }}
          />
        </svg>
      );
    case "petals":
      return (
        <svg viewBox="0 0 12 12" className="size-full">
          <ellipse cx="6" cy="6" rx="3" ry="5.4" fill={i % 2 ? D3 : D2} />
        </svg>
      );
    case "daisies":
      return (
        <svg viewBox="0 0 24 24" className="size-full">
          <Daisy x={12} y={12} r={11} />
        </svg>
      );
    case "confetti":
      return (
        <svg viewBox="0 0 12 12" className="size-full">
          <rect x="3" y="1" width="5" height="10" rx="1" fill={fill} />
        </svg>
      );
    case "hearts":
      return (
        <svg viewBox="-15 -3 30 29" className="size-full">
          <path d={heartPath} fill={i % 2 ? D1 : D2} />
        </svg>
      );
    case "sparks":
      return (
        <svg viewBox="0 0 12 12" className="size-full">
          <path d="M6 0l1.4 4.6L12 6 7.4 7.4 6 12 4.6 7.4 0 6l4.6-1.4Z" fill={D3} />
        </svg>
      );
    case "leaves":
      return (
        <svg viewBox="0 0 26 26" className="size-full">
          <path d="M2 13C9 2 19 2 24 13C19 24 9 24 2 13Z" fill={i % 2 ? D1 : D2} />
        </svg>
      );
    case "beans":
      return (
        <svg viewBox="0 0 12 16" className="size-full">
          <ellipse cx="6" cy="8" rx="5" ry="7.4" fill={D1} />
          <path
            d="M6 1c-3 4 3 10 0 14"
            stroke="#fff"
            strokeOpacity=".7"
            strokeWidth="1.3"
            fill="none"
          />
        </svg>
      );
    case "drops":
      return (
        <svg viewBox="0 0 12 18" className="size-full">
          <path d="M6 0c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12Z" fill={D1} />
        </svg>
      );
    case "embers":
      // Sparks off the Meskel demera: a hot core inside a soft glow.
      return (
        <svg viewBox="0 0 12 12" className="size-full">
          <circle cx="6" cy="6" r="6" fill="#ff7a00" fillOpacity=".28" />
          <circle cx="6" cy="6" r="2.8" fill={i % 3 ? "#ff9d2e" : "#ffc53d"} />
        </svg>
      );
    default:
      return null;
  }
}

export function Particles({
  kind,
  intensity,
  speed,
  contained = false,
}: {
  kind: ParticleId;
  intensity: Intensity;
  speed: "slow" | "normal";
  contained?: boolean;
}) {
  if (kind === "none") return null;
  const count = intensity === "subtle" ? 9 : intensity === "rich" ? 24 : 15;
  const twinkle = kind === "sparks";
  const rising = kind === "embers";
  return (
    <div
      className={cn(
        "pointer-events-none overflow-hidden motion-reduce:hidden print:hidden",
        contained ? "absolute inset-0 z-10" : "fixed inset-0 z-0 opacity-75",
      )}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => {
        const size = 7 + Math.round(rand(i, 2) * 7);
        const duration =
          (twinkle ? 4 + rand(i, 3) * 5 : 14 + rand(i, 3) * 14) * (speed === "slow" ? 1.25 : 0.85);
        const style = {
          left: `${(i + rand(i, 1) * 0.8) * (100 / count)}%`,
          top: twinkle ? `${6 + rand(i, 6) * 60}%` : undefined,
          width: size,
          height: size,
          animationDuration: `${duration}s`,
          animationDelay: `${-rand(i, 4) * duration}s`,
          "--s2e-drift": `${Math.round((rand(i, 5) - 0.5) * 140)}px`,
          "--s2e-spin": `${Math.round((rand(i, 7) - 0.5) * 540)}deg`,
        } as CSSProperties;
        // Every other particle is skipped on phones: fewer moving things on small screens.
        return (
          <span
            key={i}
            style={style}
            className={cn(
              "absolute",
              twinkle ? "s2e-twinkle" : rising ? "s2e-rise bottom-0" : "s2e-fall top-0",
              i % 2 === 1 && "hidden sm:block",
            )}
          >
            <Particle kind={kind} i={i} />
          </span>
        );
      })}
    </div>
  );
}

/** Pages where nothing should move or distract: exams, the reader, study work and staff tools. */
export function isFocusRoute(pathname: string) {
  return (
    /^\/exams\/[^/]+\/[^/]+/.test(pathname) ||
    pathname.startsWith("/library/read") ||
    pathname.startsWith("/ai-study") ||
    pathname.startsWith("/certificates") ||
    pathname.startsWith("/admin")
  );
}

/** Mounted once for the whole app. */
export function ThemeGlobalDecor() {
  const { theme, config } = useActiveTheme();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !theme || isFocusRoute(pathname)) return null;
  const d = config.decorations;
  return (
    <>
      {d.corners.enabled && config.motif !== "none" && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none hidden min-[1440px]:block print:hidden",
            d.corners.intensity === "subtle"
              ? "opacity-35"
              : d.corners.intensity === "rich"
                ? "opacity-90"
                : "opacity-60",
          )}
        >
          <Motif id={config.motif} className="fixed bottom-2 left-1 z-0 w-[52px] opacity-65 sm:w-[72px]" />
          <Motif id={config.motif} className="fixed bottom-14 right-1 z-0 w-[52px] -scale-x-100 opacity-65 sm:w-[72px]" />
        </div>
      )}
      {d.particles.enabled && config.animation.enabled && (
        <Particles
          kind={config.particle}
          intensity={d.particles.intensity}
          speed={config.animation.speed}
        />
      )}
    </>
  );
}
