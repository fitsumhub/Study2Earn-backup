/**
 * Ethiopian artwork drawn for the themes: woven tibeb borders, bespoke Ethiopian landscapes,
 * and hero illustrations (Lalibela, Meskel Demera, Timkat umbrellas, Fasika mesob, the coffee
 * ceremony, Axum & Gondar heritage, the Great Stele of Axum, the Odaa tree, Victory of Adwa,
 * Lake Tana tankwa, Habesha medallion, and Entoto sunrise). Materials use sculpted highlights
 * and subtle glow halos so they read crisply in both light and dark modes. Decorative only.
 */
import { useId, type CSSProperties } from "react";

import type { MotifId } from "@/lib/theme/types";

import {
  Art,
  D1,
  D2,
  D3,
  DBG,
  Daisy,
  EthiopianCross,
  Leaf,
  T1,
  T2,
  T3,
  ring,
  starPoints,
  type ArtProps,
} from "./art-primitives";

const STONE = {
  top: "#de9573",
  light: "#c47454",
  dark: "#9a523b",
  carve: "#733928",
  hole: "#472117",
  rim: "#f0b496",
};
const WOOD = "#8e5528";
const WOOD_LIGHT = "#b97a45";
const WOOD_DARK = "#5e3617";
const STRAW = "#e0b860";
const STRAW_LIGHT = "#f2d488";
const STRAW_DARK = "#ac8131";
const CLAY = "#4e2e1e";
const CLAY_LIGHT = "#8a5438";
const CLAY_RIM = "#c58560";
const ADEY = "#f5c400";
const ADEY_BRIGHT = "#ffd93b";
const ADEY_CENTRE = "#b86800";
const GOLD = "#dfb028";
const GOLD_BRIGHT = "#f8d463";

// ── Tibeb borders ───────────────────────────────────────────────────────────

export const TIBEB_VARIANTS = ["diamond", "cross", "flower", "weave", "royal", "axum"] as const;
export type TibebVariant = (typeof TIBEB_VARIANTS)[number];

/** Which themes are edged with woven tibeb (by their illustration), and in which weave. */
export const TIBEB_FOR: Partial<Record<MotifId, TibebVariant>> = {
  genna: "diamond",
  tankwa: "diamond",
  entoto: "diamond",
  "meskel-cross": "cross",
  umbrellas: "cross",
  bouquet: "flower",
  odaa: "flower",
  mesob: "weave",
  coffee: "weave",
  heritage: "royal",
  tibeb: "royal",
  adwa: "royal",
  axum: "axum",
  campus: "royal",
  simien: "diamond",
};

/** The 40×10 centre band of each weave, drawn between the thread stripes. */
function TibebMotif({ variant }: { variant: TibebVariant }) {
  switch (variant) {
    case "diamond":
      return (
        <>
          <rect y="5" width="40" height="10" fill={DBG} />
          <path d="M20 5.2L25.4 10L20 14.8L14.6 10Z" fill={T1} />
          <path d="M20 7.4L22.8 10L20 12.6L17.2 10Z" fill={T2} />
          <circle cx="20" cy="10" r="0.9" fill={T3} />
          <path d="M0 6.8L3.2 10L0 13.2ZM40 6.8L36.8 10L40 13.2Z" fill={T3} />
          <path
            d="M6.8 5.4L10 8.6L13.2 5.4ZM26.8 5.4L30 8.6L33.2 5.4ZM6.8 14.6L10 11.4L13.2 14.6ZM26.8 14.6L30 11.4L33.2 14.6Z"
            fill={T2}
          />
          <circle cx="10" cy="10" r="1.2" fill={T1} />
          <circle cx="30" cy="10" r="1.2" fill={T1} />
        </>
      );
    case "cross":
      return (
        <>
          <rect y="5" width="40" height="10" fill={T1} />
          <path d="M18.6 6.1h2.8v2.5h2.5v2.8h-2.5v2.5h-2.8v-2.5h-2.5V8.6h2.5Z" fill={T2} />
          <circle cx="20" cy="10" r="1" fill={T1} />
          <path
            d="M20 4.9l1.3 1.2-1.3 1.2-1.3-1.2ZM20 12.7l1.3 1.2-1.3 1.2-1.3-1.2ZM13.5 10l1.2-1.3 1.2 1.3-1.2 1.3ZM24.1 10l1.2-1.3 1.2 1.3-1.2 1.3Z"
            fill={T2}
          />
          <path d="M0 6.5L3.5 10L0 13.5ZM40 6.5L36.5 10L40 13.5Z" fill={T3} />
          <path d="M5.5 10l2.5-2.5 2.5 2.5-2.5 2.5ZM29.5 10l2.5-2.5 2.5 2.5-2.5 2.5Z" fill={T3} />
          <circle cx="8" cy="10" r="0.8" fill={T2} />
          <circle cx="32" cy="10" r="0.8" fill={T2} />
        </>
      );
    case "flower":
      return (
        <>
          <rect y="5" width="40" height="10" fill={DBG} />
          {ring(8, (a, i) => (
            <ellipse
              key={i}
              cx="20"
              cy="7.1"
              rx="1.05"
              ry="2.3"
              fill={T2}
              transform={`rotate(${a} 20 10)`}
            />
          ))}
          <circle cx="20" cy="10" r="1.6" fill={T3} />
          <path
            d="M5.2 10c2-2.9 5-2.9 7 0c-2 2.9-5 2.9-7 0ZM27.8 10c2-2.9 5-2.9 7 0c-2 2.9-5 2.9-7 0Z"
            fill={T1}
          />
          <circle cx="0" cy="10" r="1.7" fill={T2} />
          <circle cx="40" cy="10" r="1.7" fill={T2} />
          <circle cx="0" cy="10" r="0.8" fill={T3} />
          <circle cx="40" cy="10" r="0.8" fill={T3} />
        </>
      );
    case "weave":
      return (
        <>
          <rect y="5" width="40" height="10" fill={T1} />
          <path
            d="M0 10L5 5.6L10 10L5 14.4ZM10 10L15 5.6L20 10L15 14.4ZM20 10L25 5.6L30 10L25 14.4ZM30 10L35 5.6L40 10L35 14.4Z"
            fill={T2}
          />
          <path
            d="M5 7.5L7.6 10L5 12.5L2.4 10ZM15 7.5L17.6 10L15 12.5L12.4 10ZM25 7.5L27.6 10L25 12.5L22.4 10ZM35 7.5L37.6 10L35 12.5L32.4 10Z"
            fill={T3}
          />
          <circle cx="10" cy="10" r="0.9" fill={DBG} />
          <circle cx="20" cy="10" r="0.9" fill={DBG} />
          <circle cx="30" cy="10" r="0.9" fill={DBG} />
        </>
      );
    case "royal":
      return (
        <>
          <rect y="5" width="40" height="10" fill={T3} />
          <path
            d="M0 7.8l5-2.6 5 2.6 5-2.6 5 2.6 5-2.6 5 2.6 5-2.6 5 2.6M0 14.8l5-2.6 5 2.6 5-2.6 5 2.6 5-2.6 5 2.6 5-2.6 5 2.6"
            stroke={T2}
            strokeWidth="1.25"
            fill="none"
          />
          <path d="M10 7.4L13.2 10L10 12.6L6.8 10ZM30 7.4L33.2 10L30 12.6L26.8 10Z" fill={DBG} />
          <path d="M20 6.8L23.6 10L20 13.2L16.4 10Z" fill={T2} />
          <circle cx="20" cy="10" r="1.1" fill={T1} />
          <circle cx="0" cy="10" r="1.2" fill={T2} />
          <circle cx="40" cy="10" r="1.2" fill={T2} />
        </>
      );
    case "axum":
      return (
        <>
          <rect y="5" width="40" height="10" fill={T1} />
          <path d="M3 13V8.2h2.2V6.6h3.6v1.6H11V13ZM23 13V8.2h2.2V6.6h3.6v1.6H31V13Z" fill={T2} />
          <rect x="6.1" y="9.3" width="1.8" height="3.7" fill={T1} />
          <rect x="26.1" y="9.3" width="1.8" height="3.7" fill={T1} />
          <path d="M17 6.8L20.2 10L17 13.2L13.8 10ZM37 6.8L40 9.8v.4L37 13.2L33.8 10Z" fill={T3} />
          <circle cx="17" cy="10" r="1" fill={T2} />
          <circle cx="37" cy="10" r="1" fill={T2} />
        </>
      );
  }
}

/** A woven border: stripes, a patterned centre and a fine thread texture, like habesha cloth. */
export function TibebBand({
  variant,
  height,
  className,
  style,
}: {
  variant: TibebVariant;
  height: number;
  className?: string;
  style?: CSSProperties;
}) {
  const id = `s2e-tibeb-${useId().replace(/:/g, "")}`;
  const scale = height / 20;
  return (
    <svg
      className={className}
      style={{ display: "block", width: "100%", ...style }}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={id}
          width="40"
          height="20"
          patternUnits="userSpaceOnUse"
          patternTransform={`scale(${scale})`}
        >
          <rect width="40" height="20" fill={DBG} />
          <rect width="40" height="2.4" fill={T1} />
          <rect y="3.1" width="40" height="1.2" fill={T3} />
          <TibebMotif variant={variant} />
          <rect y="15.7" width="40" height="1.2" fill={T3} />
          <rect y="17.6" width="40" height="2.4" fill={T1} />
          <path
            d="M2.5 0v20M6.5 0v20M10.5 0v20M14.5 0v20M18.5 0v20M22.5 0v20M26.5 0v20M30.5 0v20M34.5 0v20M38.5 0v20"
            stroke="#fff"
            strokeOpacity=".14"
            strokeWidth=".8"
          />
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}

// ── Cultural Ethiopian skylines ─────────────────────────────────────────────

export const SKYLINE_VARIANTS = [
  "highlands",
  "lakeside",
  "aksumbasalt",
  "coffee",
  "irreecha",
  "meskel",
] as const;
export type SkylineVariant = (typeof SKYLINE_VARIANTS)[number];

export const SKYLINE_FOR: Partial<Record<MotifId, SkylineVariant>> = {
  tankwa: "lakeside",
  umbrellas: "lakeside",
  axum: "aksumbasalt",
  heritage: "aksumbasalt",
  coffee: "coffee",
  odaa: "irreecha",
  "meskel-cross": "meskel",
  bouquet: "meskel",
};

const layer = (amount: number) => `color-mix(in oklab, ${D1} ${amount}%, transparent)`;
const goldLayer = (amount: number) => `color-mix(in oklab, ${D3} ${amount}%, transparent)`;
const secondaryLayer = (amount: number) => `color-mix(in oklab, ${D2} ${amount}%, transparent)`;

/** Umbrella-thorn acacia. */
function Acacia({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M-2 0L-1-18L-12-28M1-14L11-28M0-18L1-30"
        stroke={layer(58)}
        strokeWidth="2.6"
        fill="none"
      />
      <path
        d="M-30-28Q-24-40-6-38Q4-46 18-39Q32-38 32-28Q14-31 0-30Q-16-31-30-28Z"
        fill={layer(50)}
      />
    </g>
  );
}

/** A round house with a conical thatched roof (tukul). */
function Tukul({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-15" y="-16" width="30" height="16" fill={layer(36)} />
      <path d="M-22-15L0-38L22-15Z" fill={layer(54)} />
      <path d="M-4 0v-10h8V0Z" fill={layer(64)} />
      <path d="M0-38v-5" stroke={goldLayer(72)} strokeWidth="2" />
    </g>
  );
}

/** Bespoke Ethiopian horizons: highlands, Lake Tana shores, Aksum monoliths, Kaffa hills, Odaa lakeside, and Adey meadow. */
export function EthiopianSkyline({
  height = 96,
  variant = "highlands",
  className,
}: {
  height?: number;
  variant?: SkylineVariant;
  className?: string;
}) {
  return (
    <svg
      className={className}
      style={{ display: "block", width: "100%", height }}
      viewBox="0 0 1440 120"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      {/* Distant flat-topped ambas / Rift ridge */}
      <path
        d="M0 120V72L58 72L82 50L150 50L172 72L232 82L300 44L348 44L378 78L452 86L520 56L560 34L636 34L668 68L742 80L800 58L884 58L908 82L980 68L1040 38L1122 38L1152 74L1222 84L1292 54L1370 54L1400 74L1440 70V120Z"
        fill={layer(12)}
      />
      <path
        d="M0 120V92Q120 70 240 90T480 92T720 88T960 94T1200 86T1440 94V120Z"
        fill={layer(19)}
      />

      {variant === "lakeside" && (
        <>
          {/* Sun orb & Lake Tana island monastery + tankwa + papyrus reeds */}
          <circle cx="1160" cy="48" r="24" fill={goldLayer(28)} />
          <path d="M520 112q140-44 280 0Z" fill={layer(34)} />
          <g transform="translate(660 100)">
            <rect x="-24" y="-22" width="48" height="22" fill={layer(48)} />
            <path d="M-34-21L0-50L34-21Z" fill={layer(60)} />
            <path d="M0-50v-9M-4-55h8" stroke={goldLayer(80)} strokeWidth="2" />
            <rect x="-6" y="-14" width="12" height="14" fill={DBG} />
          </g>
          {/* Distant tankwa boat */}
          <path d="M920 104q36 16 74 0q-12 10-37 12q-26-2-37-12Z" fill={goldLayer(58)} />
          {/* Papyrus stalks left & right */}
          {[74, 96, 118, 1320, 1344, 1368].map((x, idx) => (
            <g key={x} transform={`translate(${x} 114)`}>
              <path
                d={`M0 0V${-34 - (idx % 2) * 8}`}
                stroke={secondaryLayer(62)}
                strokeWidth="2.4"
              />
              <circle cx="0" cy={-36 - (idx % 2) * 8} r="7" fill={layer(52)} />
            </g>
          ))}
          {[104, 110].map((y, idx) => (
            <path
              key={y}
              d={`M0 ${y}q45-6 90 0t90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0`}
              stroke={idx ? goldLayer(40) : secondaryLayer(55)}
              strokeWidth="1.8"
              fill="none"
            />
          ))}
        </>
      )}

      {variant === "aksumbasalt" && (
        <>
          {/* Three Axum stelae of ascending height + Gondar Royal Enclosure */}
          {[
            [170, 0.72],
            [220, 1.05],
            [274, 0.62],
          ].map(([x, s]) => (
            <g key={x} transform={`translate(${x} 112) scale(${s})`}>
              <path d="M-11 0V-74Q-11-92 0-92Q11-92 11-74V0Z" fill={layer(58)} />
              <path d="M-6-70h12M-6-56h12M-6-42h12M-6-28h12" stroke={DBG} strokeWidth="2.2" />
              <circle cx="0" cy="-80" r="4" fill={goldLayer(78)} />
              <path d="M-5 0v-12h10V0Z" fill={DBG} />
            </g>
          ))}
          {/* Gondar crenellated castle */}
          <g transform="translate(650 112)">
            <path
              d="M-74 0v-32h10v-7h10v7h10v-7h10v7h10v-7h10v7h10v-7h10v7h10V0Z"
              fill={layer(42)}
            />
            <path d="M-86 0v-58h24V0ZM24 0v-52h24V0Z" fill={layer(56)} />
            <path d="M-88-58q14-22 28 0ZM22-52q14-22 28 0Z" fill={layer(56)} />
            <path d="M-74-74v-9M36-68v-9" stroke={goldLayer(78)} strokeWidth="2.2" />
            <path
              d="M-78-44q4-8 8 0v10h-8ZM32-40q4-8 8 0v10h-8ZM-26-12q7-12 14 0v12h-14Z"
              fill={DBG}
            />
          </g>
          <Tukul x={1010} y={112} s={0.9} />
          <Acacia x={1190} y={114} s={1.1} />
          <Acacia x={410} y={114} s={0.9} />
        </>
      )}

      {variant === "coffee" && (
        <>
          {/* Kaffa / Yirgacheffe terraced hillsides + coffee shrubs + hearth tukuls */}
          <path d="M0 112Q180 78 360 104T720 96T1080 104T1440 94V112Z" fill={secondaryLayer(24)} />
          <Tukul x={240} y={112} s={1.1} />
          <Tukul x={294} y={114} s={0.78} />
          <Tukul x={1090} y={112} s={1.05} />
          {/* Coffee shrubs dotted with crimson cherries */}
          {[460, 520, 580, 810, 870, 930, 1260].map((x, i) => (
            <g key={x} transform={`translate(${x} 112)`}>
              <path d="M0 0v-22" stroke={layer(58)} strokeWidth="2.6" />
              <circle cx="-6" cy="-22" r="10" fill={secondaryLayer(50)} />
              <circle cx="7" cy="-20" r="9" fill={secondaryLayer(46)} />
              <circle cx="0" cy="-30" r="11" fill={secondaryLayer(56)} />
              <circle cx="-4" cy="-25" r="2" fill={goldLayer(85)} />
              <circle cx="5" cy="-22" r="2" fill={goldLayer(85)} />
              {i % 2 === 0 && <circle cx="1" cy="-34" r="2" fill={goldLayer(85)} />}
            </g>
          ))}
          <Acacia x={110} y={114} s={1} />
          <Acacia x={1350} y={114} s={1} />
        </>
      )}

      {variant === "irreecha" && (
        <>
          {/* Sacred Odaa grove beside calm Hora waters + yellow blossoms */}
          <g transform="translate(360 112)">
            <path d="M-10 0c4-18 2-32-12-40h24c-12 8-14 22-10 40Z" fill={layer(62)} />
            <ellipse cx="0" cy="-46" rx="46" ry="20" fill={layer(52)} />
            <ellipse cx="-24" cy="-36" rx="22" ry="14" fill={layer(48)} />
            <ellipse cx="24" cy="-36" rx="22" ry="14" fill={layer(48)} />
          </g>
          <g transform="translate(1060 112) scale(0.85)">
            <path d="M-10 0c4-18 2-32-12-40h24c-12 8-14 22-10 40Z" fill={layer(58)} />
            <ellipse cx="0" cy="-46" rx="46" ry="20" fill={layer(48)} />
          </g>
          {[140, 210, 520, 620, 780, 910, 1220, 1310].map((x) => (
            <circle key={x} cx={x} cy="107" r="3.2" fill={goldLayer(80)} />
          ))}
          <path
            d="M580 109q140-8 280 0"
            stroke={secondaryLayer(50)}
            strokeWidth="2.2"
            fill="none"
          />
          <Tukul x={820} y={112} s={0.95} />
          <Acacia x={130} y={114} s={1.05} />
        </>
      )}

      {variant === "meskel" && (
        <>
          {/* Highland meadow with Adey Abeba dotted foothills, Lalibela & tukuls */}
          <Tukul x={200} y={112} s={1} />
          <Tukul x={240} y={114} s={0.74} />
          {/* Ceremonial Demera silhouette center */}
          <g transform="translate(720 112)">
            <path d="M-24 0L0-64L24 0Z" fill={layer(56)} />
            <path d="M0-64v-14M-6-72h12" stroke={goldLayer(85)} strokeWidth="2.4" />
            <circle cx="0" cy="-38" r="10" fill={goldLayer(45)} />
          </g>
          <Tukul x={1120} y={112} s={1} />
          <Acacia x={430} y={114} s={1.05} />
          <Acacia x={980} y={114} s={1.1} />
          {[120, 310, 530, 660, 780, 890, 1240, 1360].map((x, idx) => (
            <circle key={x} cx={x} cy={idx % 2 ? 106 : 109} r="3.4" fill={goldLayer(84)} />
          ))}
        </>
      )}

      {variant === "highlands" && (
        <>
          {/* Axum stele */}
          <g transform="translate(196 112)">
            <path d="M-9 0V-70Q-9-86 0-86Q9-86 9-70V0Z" fill={layer(56)} />
            <path d="M-5-66h10M-5-52h10M-5-38h10M-5-24h10" stroke={DBG} strokeWidth="2" />
            <path d="M-4 0v-10h8V0Z" fill={DBG} />
          </g>

          {/* Gondar: Fasil Ghebbi turrets and wall */}
          <g transform="translate(470 112)">
            <path d="M-60 0v-28h8v-6h8v6h8v-6h8v6h8v-6h8v6h8V0Z" fill={layer(42)} />
            <path d="M-72 0v-52h22V0ZM6 0v-46h22V0Z" fill={layer(54)} />
            <path d="M-74-52q13-20 26 0ZM4-46q13-20 26 0Z" fill={layer(54)} />
            <path d="M-61-66v-7M17-60v-7" stroke={goldLayer(76)} strokeWidth="2" />
            <path
              d="M-65-38q4-7 8 0v9h-8ZM13-34q4-7 8 0v9h-8ZM-30-10q6-10 12 0v10h-12Z"
              fill={DBG}
            />
          </g>

          {/* Lalibela: Bete Giyorgis, seen from the rim */}
          <g transform="translate(790 112)">
            <ellipse cx="0" cy="-1" rx="46" ry="6" fill={layer(26)} />
            <path d="M-12-44h24v10h16v18H12v14h-24v-14h-16v-18h16Z" fill={layer(54)} />
            <path
              d="M-7-40h14v10h15v8H7v14H-7v-14h-15v-8H-7Z"
              stroke={DBG}
              strokeWidth="1.6"
              fill="none"
            />
          </g>

          <Tukul x={300} y={112} />
          <Tukul x={336} y={114} s={0.7} />
          <Tukul x={1180} y={112} s={1.05} />
          <Tukul x={1218} y={114} s={0.72} />

          {/* Timkat umbrellas in procession */}
          <g transform="translate(960 112)">
            {[-22, 0, 22].map((x, i) => (
              <g key={x} transform={`translate(${x} ${i === 1 ? -6 : 0})`}>
                <path d="M0 0v-30" stroke={layer(58)} strokeWidth="2" />
                <path
                  d="M-13-28q13-18 26 0q-3 4-6 0q-3 4-7 0q-4 4-7 0q-3 4-6 0Z"
                  fill={layer(52)}
                />
                <path d="M0-41v-6M-3-44h6" stroke={goldLayer(76)} strokeWidth="1.5" />
              </g>
            ))}
          </g>

          <Acacia x={96} y={114} s={1.15} />
          <Acacia x={392} y={114} s={0.8} />
          <Acacia x={650} y={114} s={1.05} />
          <Acacia x={1062} y={114} s={1.2} />
          <Acacia x={1352} y={114} s={0.95} />
        </>
      )}

      {/* Highland birds & subtle horizon ground */}
      <path
        d="M588 30q5-5 9 0q5-5 9 0M616 40q4-4 7 0q4-4 7 0M1086 22q5-5 9 0q5-5 9 0"
        stroke={layer(45)}
        strokeWidth="1.6"
        fill="none"
      />
      <rect y="112" width="1440" height="8" fill={layer(32)} />
      <rect y="111.5" width="1440" height="1" fill={goldLayer(30)} />
    </svg>
  );
}

// ── Hero illustrations ──────────────────────────────────────────────────────

/** Genna: the rock-hewn church of Bete Giyorgis at Lalibela under the guiding star. */
export function LalibelaArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  const A = 13;
  const B = 40;
  const depth = 44;
  const P: [number, number][] = [
    [-A, -B],
    [A, -B],
    [A, -A],
    [B, -A],
    [B, A],
    [A, A],
    [A, B],
    [-A, B],
    [-A, A],
    [-B, A],
    [-B, -A],
    [-A, -A],
  ];
  const iso = ([u, v]: [number, number], k = 1, down = 0): [number, number] => [
    80 + (u - v) * 0.866 * k,
    60 + (u + v) * 0.5 * k + down,
  ];
  const pts = (list: [number, number][]) =>
    list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const walls: [number, number][] = [
    [1, 2],
    [8, 9],
    [4, 5],
    [5, 6],
    [3, 4],
    [6, 7],
  ];
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-star`} cx="28" cy="24" r="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.42" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${gid}-tuff`} cx="80" cy="90" r="68" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={STONE.top} stopOpacity="0.22" />
          <stop offset="100%" stopColor={STONE.top} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="88" r="68" fill={`url(#${gid}-tuff)`} />
      <circle cx="28" cy="24" r="52" fill={`url(#${gid}-star)`} />
      {/* Sunken volcanic rock courtyard rim */}
      <ellipse cx="80" cy="126" rx="72" ry="24" fill={STONE.dark} opacity=".28" />
      <ellipse
        cx="80"
        cy="126"
        rx="68"
        ry="21"
        stroke={STONE.rim}
        strokeOpacity=".45"
        strokeWidth="1.2"
      />
      {walls.map(([i, j]) => {
        const facingLeft = i === 4 || i === 6 || i === 8;
        const a = iso(P[i]);
        const b = iso(P[j]);
        const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        return (
          <g key={i}>
            <polygon
              points={pts([a, b, [b[0], b[1] + depth], [a[0], a[1] + depth]])}
              fill={facingLeft ? STONE.light : STONE.dark}
              stroke={STONE.rim}
              strokeOpacity=".35"
              strokeWidth="0.7"
            />
            {/* Candlelit sanctuary window & aksumite lintel */}
            <path d={`M${mid[0] - 3.2} ${mid[1] + 27}v-9q3.2-6 6.4 0v9Z`} fill={STONE.hole} />
            <path
              d={`M${mid[0] - 1.6} ${mid[1] + 26}v-6q1.6-3.4 3.2 0v6Z`}
              fill="#ffbe4f"
              opacity=".85"
            />
            <path d={`M${mid[0] - 3.4} ${mid[1] + 11}h6.8`} stroke={STONE.hole} strokeWidth="2.4" />
            <path
              d={`M${a[0]} ${a[1] + depth - 6}L${b[0]} ${b[1] + depth - 6}`}
              stroke={STONE.carve}
              strokeWidth="1.5"
            />
          </g>
        );
      })}
      <polygon
        points={pts(P.map((p) => iso(p)))}
        fill={STONE.top}
        stroke={STONE.rim}
        strokeOpacity=".75"
        strokeWidth="1.1"
      />
      <polygon
        points={pts(P.map((p) => iso(p, 0.68)))}
        fill="none"
        stroke={STONE.carve}
        strokeWidth="1.9"
      />
      <polygon
        points={pts(P.map((p) => iso(p, 0.36)))}
        fill="none"
        stroke={STONE.carve}
        strokeWidth="1.9"
      />
      {/* Star of Bethlehem & blessing rays */}
      <path
        d="M28 45L54 70M28 45v15M28 45L14 60"
        stroke={GOLD_BRIGHT}
        strokeOpacity=".55"
        strokeWidth="1.3"
        strokeDasharray="2 3"
      />
      <polygon points={starPoints(28, 24, 17, 6.5, 8)} fill={GOLD_BRIGHT} />
      <circle cx="28" cy="24" r="3.4" fill={DBG} />
      <polygon points={starPoints(134, 18, 5.5, 2.2, 4)} fill={GOLD_BRIGHT} />
      <polygon points={starPoints(146, 44, 3.6, 1.5, 4)} fill={GOLD} />
      <circle cx="122" cy="30" r="1.4" fill={GOLD_BRIGHT} />
    </Art>
  );
}

/** Meskel: the Demera bonfire crowned with a cross, ringed with Adey Abeba. */
export function DemeraArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-fire`} cx="80" cy="94" r="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffaa2b" stopOpacity="0.48" />
          <stop offset="65%" stopColor="#d94a1c" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#d94a1c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="92" r="64" fill={`url(#${gid}-fire)`} />
      {[34, 48, 62, 98, 112, 126].map((x, i) => (
        <path
          key={x}
          d={`M${x} 142L${80 + (80 - x) * 0.14} 29`}
          stroke={i % 2 ? WOOD_LIGHT : WOOD}
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      ))}
      <path d="M80 142V29" stroke={WOOD_LIGHT} strokeWidth="5" />
      <path d="M49 102q31 9 62 0M61 68q19 6 38 0" stroke={STRAW_LIGHT} strokeWidth="3.2" />
      {/* Flames */}
      <path
        d="M80 50c19 25 32 42 25 63-4 14-14 23-25 23s-23-7-26-22c-4-20 13-28 17-44 3 12 9 15 13 12 3-10-1-22-4-32Z"
        fill="#df4a19"
      />
      <path
        d="M80 80c11 15 18 25 13 38-3 8-7 11-13 11s-13-5-14-14c-1-12 7-16 10-25 2 8 6 9 8 7 1-5-1-11-4-17Z"
        fill="#f79f1f"
      />
      <ellipse cx="80" cy="117" rx="8" ry="12" fill="#ffe055" />
      {/* Ornate Meskel Cross with floral crown */}
      <EthiopianCross x={80} y={18} s={0.88} fill={GOLD_BRIGHT} />
      <circle cx="71" cy="29" r="3" fill={ADEY} />
      <circle cx="89" cy="29" r="3" fill={ADEY} />
      {/* Rising glowing embers */}
      <circle cx="54" cy="44" r="2.4" fill="#ffa733" />
      <circle cx="109" cy="36" r="2" fill="#ffe055" />
      <circle cx="118" cy="60" r="2.1" fill="#df4a19" />
      <circle cx="42" cy="68" r="1.7" fill="#ffe055" />
      <circle cx="62" cy="28" r="1.4" fill="#ffe055" />
      <circle cx="99" cy="48" r="1.5" fill="#ffa733" />
      <path d="M12 146h136" stroke={D1} strokeWidth="3" strokeLinecap="round" />
      <Daisy x={25} y={136} r={13} petal={ADEY_BRIGHT} centre={ADEY_CENTRE} />
      <Daisy x={48} y={145} r={9.5} petal={ADEY} centre={ADEY_CENTRE} />
      <Daisy x={112} y={145} r={10} petal={ADEY} centre={ADEY_CENTRE} />
      <Daisy x={135} y={134} r={14} petal={ADEY_BRIGHT} centre={ADEY_CENTRE} />
    </Art>
  );
}

function Umbrella({
  x,
  y,
  r,
  velvet,
  velvetLight,
}: {
  x: number;
  y: number;
  r: number;
  velvet: string;
  velvetLight: string;
}) {
  const scallops = 6;
  const w = (2 * r) / scallops;
  const edge = Array.from({ length: scallops }, (_, i) => {
    const from = x + r - i * w;
    return `Q${from - w / 2} ${y + w * 0.56} ${from - w} ${y}`;
  }).join(" ");
  const top = y - r * 0.84;
  return (
    <g>
      <path
        d={`M${x} ${y}V${y + r * 1.85}`}
        stroke={GOLD}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d={`M${x - r} ${y}C${x - r} ${y - r * 0.55} ${x - r * 0.55} ${top} ${x} ${top}C${x + r * 0.55} ${top} ${x + r} ${y - r * 0.55} ${x + r} ${y} ${edge}Z`}
        fill={velvet}
      />
      {/* Highlight velvet panel */}
      <path
        d={`M${x} ${top}C${x - r * 0.4} ${top} ${x - r * 0.65} ${y - r * 0.45} ${x - r * 0.65} ${y}Q${x - r * 0.32} ${y + w * 0.3} ${x} ${y}Z`}
        fill={velvetLight}
        opacity=".45"
      />
      {Array.from({ length: scallops - 1 }, (_, i) => (
        <path
          key={i}
          d={`M${x} ${top}Q${x - r + (i + 1) * w} ${y - r * 0.55} ${x - r + (i + 1) * w} ${y}`}
          stroke={GOLD_BRIGHT}
          strokeWidth="1.2"
          fill="none"
        />
      ))}
      <path d={`M${x + r} ${y} ${edge}`} stroke={GOLD_BRIGHT} strokeWidth="2.7" fill="none" />
      {/* Gold embroidery arc */}
      <path
        d={`M${x - r * 0.72} ${y - r * 0.44}q${r * 0.72} ${r * 0.2} ${r * 1.44} 0`}
        stroke={GOLD_BRIGHT}
        strokeWidth="2"
        fill="none"
      />
      {/* Hanging bullion fringe */}
      {Array.from({ length: scallops + 1 }, (_, i) => (
        <g key={i}>
          <path d={`M${x - r + i * w} ${y + 1}v4.5`} stroke={GOLD} strokeWidth="1.1" />
          <circle cx={x - r + i * w} cy={y + 6} r="1.9" fill={GOLD_BRIGHT} />
        </g>
      ))}
      <EthiopianCross x={x} y={top - r * 0.2} s={r / 88} fill={GOLD_BRIGHT} />
    </g>
  );
}

/** Timkat: the procession's velvet umbrellas with gold trim, over blessed water. */
export function UmbrellasArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-halo`} cx="80" cy="64" r="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.28" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="64" r="62" fill={`url(#${gid}-halo)`} />
      <Umbrella x={38} y={82} r={30} velvet="#a8162e" velvetLight="#e03c56" />
      <Umbrella x={122} y={76} r={30} velvet="#176b42" velvetLight="#36a66c" />
      <Umbrella x={80} y={64} r={42} velvet="#1b439e" velvetLight="#4d79de" />
      {[136, 146].map((y, i) => (
        <path
          key={y}
          d={`M6 ${y}q9-7 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0`}
          stroke={i ? D2 : D1}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      ))}
      <path d="M28 153q26-5 52 0t52 0" stroke={GOLD_BRIGHT} strokeOpacity=".6" strokeWidth="1.4" />
      <polygon points={starPoints(16, 28, 6.5, 2.6, 4)} fill={GOLD_BRIGHT} />
      <polygon points={starPoints(146, 24, 5, 2, 4)} fill={GOLD_BRIGHT} />
    </Art>
  );
}

/** A woven zigzag row in three straw dyes. */
function Zigzag({
  x,
  y,
  width,
  n,
  colors,
}: {
  x: number;
  y: number;
  width: number;
  n: number;
  colors: string[];
}) {
  const w = width / n;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <path
          key={i}
          d={`M${x + i * w} ${y}l${w / 2} ${-w * 0.8}l${w / 2} ${w * 0.8}Z`}
          fill={colors[i % colors.length]}
        />
      ))}
    </g>
  );
}

/** Fasika: the woven mesob, the holiday table, with a beeswax candle and blossoms. */
export function MesobArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  const dyes = [T3, T1, T2];
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-candle`} cx="137" cy="74" r="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffcf4a" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#ffcf4a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="137" cy="74" r="36" fill={`url(#${gid}-candle)`} />
      {/* Conical mesob lid with woven coil lines & finial */}
      <path d="M43 72C50 48 66 34 80 30C94 34 110 48 117 72Z" fill={STRAW} />
      <path d="M43 72C50 48 66 34 80 30C74 44 68 58 66 72Z" fill={STRAW_LIGHT} opacity=".55" />
      <Zigzag x={62} y={46} width={36} n={5} colors={dyes} />
      <Zigzag x={52} y={58} width={56} n={7} colors={[T1, T2, T3]} />
      <Zigzag x={46} y={70} width={68} n={9} colors={dyes} />
      <path d="M76 31q4-10 8 0" fill={STRAW_DARK} />
      <circle cx="80" cy="21" r="5.5" fill={T3} />
      <EthiopianCross x={80} y={12} s={0.34} fill={GOLD_BRIGHT} />
      <ellipse cx="80" cy="73" rx="42" ry="5.5" fill={STRAW_DARK} />
      {/* Bowl & woven pedestal */}
      <path d="M40 75Q46 98 66 104H94Q114 98 120 75Q80 86 40 75Z" fill={STRAW} />
      <Zigzag x={52} y={94} width={56} n={7} colors={dyes} />
      <path d="M66 104L63 116H97L94 104Z" fill={STRAW_DARK} />
      <path d="M63 116Q52 132 46 142H114Q108 132 97 116Z" fill={STRAW} />
      <Zigzag x={52} y={138} width={56} n={7} colors={[T1, T2, T3]} />
      <path d="M66 110h28" stroke={T2} strokeWidth="2.4" />
      {/* Beeswax tuaf candle */}
      <path d="M133 88h8v52h-8Z" fill="#f6da92" />
      <path d="M133 88h3v52h-3Z" fill="#fff3ca" opacity=".6" />
      <path d="M137 68c7 8 7 16 0 19c-7-3-7-11 0-19Z" fill="#f79a1e" />
      <path d="M137 77c2.8 3.6 2.8 7 0 8.4c-2.8-1.4-2.8-4.8 0-8.4Z" fill="#ffe45e" />
      <ellipse cx="137" cy="142" rx="11" ry="3.2" fill={GOLD} />
      {/* Blossoms */}
      {[
        [20, 128, 9],
        [34, 142, 6.5],
        [18, 106, 5.5],
      ].map(([x, y, r]) => (
        <g key={`${x}-${y}`}>
          {ring(5, (a, i) => (
            <circle
              key={i}
              cx={x}
              cy={y - r * 0.6}
              r={r * 0.5}
              fill={D2}
              transform={`rotate(${a} ${x} ${y})`}
            />
          ))}
          <circle cx={x} cy={y} r={r * 0.34} fill={D3} />
        </g>
      ))}
      <path d="M8 148h144" stroke={D1} strokeWidth="2.6" strokeLinecap="round" />
    </Art>
  );
}

/** Enkutatash: a bouquet of Adey Abeba tied with a tibeb ribbon. */
export function BouquetArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  const blooms: [number, number, number][] = [
    [80, 34, 22],
    [48, 48, 17],
    [112, 46, 18],
    [31, 75, 13.5],
    [129, 76, 14],
    [62, 72, 14.5],
    [100, 74, 13.5],
    [80, 90, 10.5],
  ];
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-sun`} cx="80" cy="60" r="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={ADEY_BRIGHT} stopOpacity="0.28" />
          <stop offset="100%" stopColor={ADEY_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="60" r="64" fill={`url(#${gid}-sun)`} />
      {blooms.map(([x, y]) => (
        <path
          key={`s${x}-${y}`}
          d={`M${x} ${y}Q${(x + 80) / 2} ${(y + 122) / 2 + 8} 80 122`}
          stroke="#468b2e"
          strokeWidth="2.7"
          fill="none"
        />
      ))}
      <path d="M80 122L65 154M80 122L78 156M80 122L95 152" stroke="#468b2e" strokeWidth="3.3" />
      <Leaf x={64} y={106} angle={-150} size={30} fill="#468b2e" />
      <Leaf x={96} y={106} angle={-32} size={30} fill="#468b2e" />
      <Leaf x={74} y={116} angle={172} size={25} fill="#5ca43c" />
      <Leaf x={88} y={116} angle={8} size={25} fill="#5ca43c" />
      {blooms.map(([x, y, r], i) => (
        <Daisy
          key={`${x}-${y}`}
          x={x}
          y={y}
          r={r}
          petal={i % 2 ? ADEY_BRIGHT : ADEY}
          centre={ADEY_CENTRE}
        />
      ))}
      <path
        d="M72 124Q62 134 54 148l10-3 4 9q6-16 14-26ZM88 124Q98 134 108 146l-11-1-2 10q-8-18-15-27Z"
        fill={T3}
      />
      <rect x="63" y="114" width="34" height="13" rx="3" fill={T1} />
      <path d="M66 120.5l4-4 4 4-4 4ZM76 120.5l4-4 4 4-4 4ZM86 120.5l4-4 4 4-4 4Z" fill={T2} />
      <path d="M65 115.6h30M65 125.4h30" stroke={T3} strokeWidth="1.4" />
      <polygon points={starPoints(22, 34, 4.5, 1.8, 4)} fill={ADEY_BRIGHT} />
      <polygon points={starPoints(138, 30, 4, 1.6, 4)} fill={ADEY_BRIGHT} />
    </Art>
  );
}

/** Habesha tibeb: a woven medallion for the year-round look. */
export function TibebMedallionArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-glow`} cx="80" cy="80" r="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.24" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="80" r="72" fill={`url(#${gid}-glow)`} />
      {ring(24, (a, i) => (
        <path
          key={i}
          d="M80 6l7 12H73Z"
          fill={[T1, T2, T3][i % 3]}
          transform={`rotate(${a} 80 80)`}
        />
      ))}
      <circle cx="80" cy="80" r="59" stroke={T1} strokeWidth="4.2" />
      <circle cx="80" cy="80" r="53" stroke={T2} strokeWidth="2.2" />
      <circle cx="80" cy="80" r="49" stroke={T3} strokeWidth="1" strokeDasharray="3 3" />
      {ring(12, (a, i) => (
        <path
          key={i}
          d="M80 33l6 8-6 8-6-8Z"
          fill={i % 2 ? T3 : T2}
          transform={`rotate(${a} 80 80)`}
        />
      ))}
      <circle cx="80" cy="80" r="30" fill={T1} />
      <path d="M80 53l27 27-27 27-27-27Z" stroke={T2} strokeWidth="2.4" />
      <EthiopianCross x={80} y={80} s={1.08} fill={GOLD_BRIGHT} />
    </Art>
  );
}

/** Coffee ceremony: jebena, sini cups on the rekebot, incense and ketema grass. */
export function CoffeeCeremonyArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-hearth`} cx="82" cy="108" r="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d9893d" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#d9893d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="82" cy="108" r="66" fill={`url(#${gid}-hearth)`} />
      {/* Aromatic etane incense smoke */}
      <path
        d="M34 94c-10-11 8-17-2-30s6-17 2-27"
        stroke="#f5e6cc"
        strokeOpacity=".58"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M44 96c-6-9 6-13 0-24"
        stroke={GOLD_BRIGHT}
        strokeOpacity=".45"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Sculpted clay jebena with warm rim highlights for dark mode */}
      <path
        d="M126 54h9l-1 30c12 6 18 16 18 26c0 13-10 20-22 20s-22-7-22-20c0-12 7-21 18-26Z"
        fill={CLAY}
        stroke={CLAY_RIM}
        strokeWidth="1.2"
      />
      <path
        d="M127 56h4v29c-8 5-13 13-13 24c0 9 5 16 12 19c-10-1-17-8-17-19c0-11 6-19 14-24Z"
        fill={CLAY_LIGHT}
        opacity=".6"
      />
      <rect x="123" y="48" width="15" height="8" rx="2.5" fill={GOLD_BRIGHT} />
      <path d="M112 98l-20-22 6-5 22 20Z" fill={CLAY} stroke={CLAY_RIM} strokeWidth="1" />
      <path
        d="M135 63c18 2 20 26 4 34"
        stroke={CLAY_LIGHT}
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path
        d="M118 106q6-7 13-7"
        stroke="#fff3dc"
        strokeOpacity=".55"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Matot woven straw ring under jebena */}
      <ellipse cx="130" cy="133" rx="22" ry="7" fill={STRAW} />
      <path d="M110 133l5-4 5 4 5-4 5 4 5-4 5 4 5-4 5 4" stroke={T3} strokeWidth="1.7" />
      {/* Rekebot carved wood tray */}
      <rect x="10" y="112" width="86" height="8" rx="2" fill={WOOD_LIGHT} />
      <path
        d="M12 120l5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6Z"
        fill={WOOD}
      />
      <path d="M18 122v22M88 122v22M18 134h70" stroke={WOOD_LIGHT} strokeWidth="3.8" />
      {/* Four white porcelain sini cups */}
      {[16, 36, 56, 76].map((x) => (
        <g key={x}>
          <path d={`M${x} 98h15l-2.4 11c-1.4 4-8.8 4-10.2 0Z`} fill="#fdf7ed" />
          <path d={`M${x + 1} 102h13`} stroke={T1} strokeWidth="2.1" />
          <path d={`M${x + 1.8} 106h11.4`} stroke={T2} strokeWidth="1.3" />
          <ellipse cx={x + 7.5} cy="98.4" rx="6" ry="1.6" fill="#4e2b16" />
        </g>
      ))}
      {/* Clay etane burner with glowing ember */}
      <path d="M26 96h18l-4 8h-10Z" fill={CLAY_LIGHT} stroke={CLAY_RIM} strokeWidth="0.9" />
      <path d="M31 104h8v8h-8Z" fill={CLAY_LIGHT} />
      <circle cx="35" cy="94" r="3" fill="#ff7d26" opacity=".65" />
      <circle cx="35" cy="94" r="1.8" fill="#ffd84d" />
      {/* Ketema fresh green grass */}
      {Array.from({ length: 26 }, (_, i) => (
        <path
          key={i}
          d={`M${8 + i * 5.6} 154q${i % 2 ? 4 : -4}-7 ${i % 3 === 0 ? 9 : -6}-11`}
          stroke={i % 3 ? "#559933" : "#87bd44"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      ))}
      <circle cx="52" cy="148" r="2.2" fill={ADEY_BRIGHT} />
      <circle cx="102" cy="149" r="2" fill={ADEY_BRIGHT} />
    </Art>
  );
}

/** Heritage: Fasil Ghebbi castle of Gondar beside an Axum stele and highland olive tree. */
export function HeritageSkylineArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  const stone = "#c4ab8c";
  const stoneHighlight = "#dec8aa";
  const stoneDark = "#91775c";
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-aura`} cx="82" cy="76" r="68" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.28" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="82" cy="76" r="68" fill={`url(#${gid}-aura)`} />
      {/* Axum stele */}
      <path d="M36 150V44C36 24 44 14 54 14s18 10 18 30v106Z" fill={stone} />
      <path d="M54 14c10 0 18 10 18 30v106H54Z" fill={stoneDark} />
      <path d="M36 150V44C36 24 44 14 54 14" stroke={stoneHighlight} strokeWidth="1.4" />
      {[46, 66, 86, 106].map((y) => (
        <g key={y}>
          <path d={`M40 ${y + 14}h28`} stroke={WOOD_DARK} strokeWidth="1.7" />
          <path d={`M44 ${y}h7v9h-7ZM57 ${y}h7v9h-7Z`} fill={WOOD_DARK} />
        </g>
      ))}
      <path d="M46 150v-19h16v19Z" fill={WOOD_DARK} />
      <circle cx="54" cy="28" r="6" stroke={GOLD_BRIGHT} strokeWidth="1.8" />
      {/* Gondar Fasil Ghebbi castle tower */}
      <path d="M94 150V76h46v74Z" fill={stoneHighlight} />
      <path d="M117 76h23v74h-23Z" fill={stone} />
      <path d="M90 76q27-42 54 0Z" fill={stoneDark} stroke={stoneHighlight} strokeWidth="1" />
      <path d="M117 40V30" stroke={GOLD_BRIGHT} strokeWidth="2" />
      <EthiopianCross x={117} y={24} s={0.44} fill={GOLD_BRIGHT} />
      <path d="M92 76h50M94 88h46" stroke={stoneDark} strokeWidth="3" />
      <path
        d="M102 110q5-12 10 0v12h-10ZM122 110q5-12 10 0v12h-10ZM108 150v-14q9-14 18 0v14Z"
        fill={WOOD_DARK}
      />
      {/* Crenellated connecting wall */}
      <path d="M72 150v-22h6v-5h6v5h6v-5h4v27Z" fill={stoneDark} />
      {/* Olive tree left */}
      <path d="M14 150v-24M14 136l-8-8M14 132l8-8" stroke={WOOD_LIGHT} strokeWidth="3" />
      <path d="M2 126q6-12 16-10q12-4 20 8q-18-3-36 2Z" fill="#5b8e3e" />
      <path d="M6 150h150" stroke={D1} strokeWidth="3" strokeLinecap="round" />
      <polygon points={starPoints(20, 34, 7, 3, 8)} fill={GOLD_BRIGHT} />
      <polygon points={starPoints(146, 32, 5, 2, 4)} fill={GOLD_BRIGHT} />
    </Art>
  );
}

/** Axum Obelisk Stone: the Great Stele of Axum with Aksumite timber reliefs, false door & stepped plinth. */
export function AxumObeliskArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  const basaltLight = "#cbbda9";
  const basaltMid = "#9b8e7e";
  const basaltDark = "#6d645c";
  const carve = "#38322e";
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-sun`} cx="80" cy="48" r="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.34" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="48" r="64" fill={`url(#${gid}-sun)`} />
      {/* Flanking background monoliths for depth */}
      <path d="M20 142V68c0-11 4-16 9-16s9 5 9 16v74Z" fill={basaltDark} opacity=".52" />
      <path d="M124 142V76c0-10 4-15 8.5-15s8.5 5 8.5 15v66Z" fill={basaltDark} opacity=".45" />
      {/* Great Stele main shaft */}
      <path
        d="M58 140L61 36C61 18 69 10 80 10C91 10 99 18 99 36L102 140Z"
        fill={basaltMid}
        stroke={basaltLight}
        strokeWidth="1.2"
      />
      <path d="M80 10C91 10 99 18 99 36L102 140H80Z" fill={basaltDark} />
      {/* Notched Aksumite apex crescent & bronze solar medallion */}
      <path d="M68 23a12 12 0 0 1 24 0" stroke={GOLD_BRIGHT} strokeWidth="2.2" fill="none" />
      <circle cx="80" cy="24" r="6.2" fill={GOLD} stroke={GOLD_BRIGHT} strokeWidth="1.3" />
      <circle cx="80" cy="24" r="2.2" fill={carve} />
      {/* Carved multi-storey Aksumite stringcourses, monkey-heads & windows */}
      {[40, 56, 72, 88, 104].map((y, idx) => {
        const inset = (4 - idx) * 0.8;
        return (
          <g key={y}>
            <path
              d={`M${61 + inset} ${y + 11}h${38 - inset * 2}`}
              stroke={carve}
              strokeWidth="1.6"
            />
            <circle cx={62.5 + inset} cy={y + 11} r="1.4" fill={basaltLight} />
            <circle cx={97.5 - inset} cy={y + 11} r="1.4" fill={basaltLight} />
            <rect x={67 + inset} y={y + 1} width="9" height="7" rx="0.6" fill={carve} />
            <rect x={84 - inset} y={y + 1} width="9" height="7" rx="0.6" fill={carve} />
            <path
              d={`M${71.5 + inset} ${y + 1}v7M${88.5 - inset} ${y + 1}v7`}
              stroke={basaltMid}
              strokeWidth="0.8"
            />
          </g>
        );
      })}
      {/* Aksumite false door at base */}
      <rect x="69" y="119" width="22" height="21" rx="1" fill={carve} />
      <rect x="73" y="122" width="14" height="18" fill={basaltDark} stroke={GOLD} strokeWidth="1" />
      <circle cx="80" cy="131" r="2" fill={GOLD_BRIGHT} />
      {/* Stepped stone plinth & libation altar */}
      <rect x="44" y="140" width="72" height="6" rx="1.5" fill={basaltLight} />
      <rect x="34" y="146" width="92" height="6" rx="1.5" fill={basaltMid} />
      <path d="M12 152h136" stroke={GOLD} strokeWidth="2" strokeLinecap="round" />
      <polygon points={starPoints(28, 32, 6, 2.4, 4)} fill={GOLD_BRIGHT} />
      <polygon points={starPoints(134, 38, 4.5, 1.8, 4)} fill={GOLD_BRIGHT} />
    </Art>
  );
}

/** Irreecha: the sacred Odaa tree by Lake Hora, fresh coqorsa grass and golden keello flowers. */
export function OdaaArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-glow`} cx="80" cy="54" r="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={ADEY_BRIGHT} stopOpacity="0.22" />
          <stop offset="100%" stopColor={ADEY_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="54" r="66" fill={`url(#${gid}-glow)`} />
      {/* Sculpted Odaa trunk & spreading boughs */}
      <path
        d="M68 134c5-20 3-34-8-44l15 9 5-25 6 25 17-10c-11 10-13 27-8 45l14 6H54Z"
        fill="#7c5330"
        stroke="#a87549"
        strokeWidth="1"
      />
      {/* Layered lush sycamore canopy */}
      {[
        [80, 46, 30, "#296928"],
        [48, 66, 22, "#3a8032"],
        [113, 62, 24, "#3a8032"],
        [62, 38, 19, "#539b3d"],
        [100, 36, 20, "#296928"],
        [30, 76, 14.5, "#539b3d"],
        [130, 76, 15, "#296928"],
        [82, 26, 18.5, "#539b3d"],
        [82, 68, 20, "#3a8032"],
      ].map(([x, y, r, fill]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={fill as string} />
      ))}
      <circle cx="64" cy="48" r="4" fill="#90c858" />
      <circle cx="104" cy="52" r="3.6" fill="#90c858" />
      <circle cx="86" cy="30" r="3.2" fill="#90c858" />
      {/* Ceremonial Siinqee peace staff & tri-band offering beside trunk */}
      <path d="M97 136V96" stroke={GOLD_BRIGHT} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M93 110l8-2M93 114l8-2" stroke="#c93224" strokeWidth="1.8" />
      {/* Lake Hora shimmering water ripples */}
      <path d="M8 142q36-9 72 0t72 0" stroke={D2} strokeWidth="2.6" strokeLinecap="round" />
      <path
        d="M22 151q29-7 58 0t58 0"
        stroke={GOLD_BRIGHT}
        strokeOpacity=".7"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Coqorsa fresh green grass */}
      {[20, 34, 46, 114, 128, 140].map((x, i) => (
        <path
          key={x}
          d={`M${x} 138q-2-10-7-13M${x} 138q1-12 1-16M${x} 138q3-10 8-12`}
          stroke={i % 2 ? "#67ac39" : "#448a34"}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      ))}
      <Daisy x={28} y={124} r={8.5} petal={ADEY_BRIGHT} centre={ADEY_CENTRE} />
      <Daisy x={42} y={134} r={6.5} petal={ADEY} centre={ADEY_CENTRE} />
      <Daisy x={124} y={125} r={9.5} petal={ADEY_BRIGHT} centre={ADEY_CENTRE} />
      <Daisy x={141} y={134} r={6.5} petal={ADEY} centre={ADEY_CENTRE} />
    </Art>
  );
}

/** Adwa: a warrior's shield and crossed spears before the Soloda mountains. */
export function AdwaArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-shield`} cx="80" cy="88" r="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.34" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="88" r="66" fill={`url(#${gid}-shield)`} />
      {/* Soloda highland mountain silhouette */}
      <path
        d="M4 150L32 96L48 115L70 76L92 110L106 88L130 118L140 106L156 150Z"
        fill={D1}
        opacity=".26"
      />
      {/* Crossed spears */}
      <path
        d="M26 150L122 30M134 150L38 30"
        stroke={WOOD_LIGHT}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <path
        d="M118 34c2-12 10-22 22-28c-2 14-8 24-18 31ZM42 34C40 22 32 12 20 6c2 14 8 24 18 31Z"
        fill="#d1d6de"
      />
      <path d="M116 38l8 6M44 38l-8 6" stroke={T1} strokeWidth="5" strokeLinecap="round" />
      {/* Hide Gasha shield with sculpted rim & brass medallions */}
      <circle cx="80" cy="92" r="41" fill="#7c4221" stroke="#b37146" strokeWidth="1.5" />
      <circle cx="80" cy="92" r="35.5" stroke={GOLD_BRIGHT} strokeWidth="3" />
      <circle cx="80" cy="92" r="24" stroke={GOLD} strokeWidth="1.6" />
      {ring(8, (a, i) => (
        <path
          key={i}
          d="M80 59c5 7 5 14 0 21c-5-7-5-14 0-21Z"
          fill={GOLD_BRIGHT}
          transform={`rotate(${a} 80 92)`}
        />
      ))}
      {ring(16, (a, i) => (
        <circle
          key={i}
          cx="80"
          cy="54.2"
          r="1.7"
          fill={GOLD_BRIGHT}
          transform={`rotate(${a + 11} 80 92)`}
        />
      ))}
      <circle cx="80" cy="92" r="11.5" fill={T1} stroke={GOLD_BRIGHT} strokeWidth="1.5" />
      <circle cx="80" cy="92" r="5.5" fill={GOLD_BRIGHT} />
      <path d="M46 142h68" stroke={T3} strokeWidth="4.8" />
      <path d="M46 147h68" stroke={T2} strokeWidth="3" />
      <path d="M46 151h68" stroke={T1} strokeWidth="3" />
    </Art>
  );
}

/** Lake Tana: a papyrus tankwa boat, an island monastery and papyrus reeds. */
export function TankwaArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-sun`} cx="128" cy="30" r="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.62" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="128" cy="30" r="38" fill={`url(#${gid}-sun)`} />
      <circle cx="128" cy="30" r="14" fill={GOLD_BRIGHT} />
      {/* Distant pelicans */}
      <path d="M88 30q4-4 8 0q4-4 8 0M102 40q3-3 6 0q3-3 6 0" stroke={D1} strokeWidth="1.4" />
      {/* Island monastery */}
      <path d="M20 92q32-20 64 0Z" fill="#4f8838" />
      <path d="M40 80v-12h26v12Z" fill="#cda070" />
      <path d="M34 68l19-19 19 19Z" fill="#986634" />
      <EthiopianCross x={53} y={42} s={0.38} fill={GOLD_BRIGHT} />
      <path d="M50 80v-7h6v7Z" fill={WOOD_DARK} />
      <path d="M8 94h144" stroke={D2} strokeOpacity=".7" strokeWidth="1.8" />
      {/* Woven papyrus tankwa boat & rower */}
      <path
        d="M25 104Q44 132 86 134Q122 132 146 92Q128 116 92 118Q56 120 25 104Z"
        fill={STRAW}
        stroke={STRAW_LIGHT}
        strokeWidth="1"
      />
      <path d="M38 114q40 14 92-4M52 124q34 6 66-6" stroke={STRAW_DARK} strokeWidth="2" />
      <circle cx="84" cy="88" r="7" fill={CLAY} />
      <path d="M78 96q8-4 13 2l3 20H75Z" fill="#f7f2e8" />
      <path d="M75 112h19" stroke={T2} strokeWidth="2.4" />
      <path d="M66 92l34 46" stroke={WOOD_LIGHT} strokeWidth="3" strokeLinecap="round" />
      {[140, 148].map((y, i) => (
        <path
          key={y}
          d={`M4 ${y}q12-7 24 0t24 0 24 0 24 0 24 0 24 0`}
          stroke={i ? D2 : D1}
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      ))}
      <path d="M12 140V96M20 142v-38" stroke="#59983d" strokeWidth="2.5" />
      {[
        [12, 96],
        [20, 104],
      ].map(([x, y]) => (
        <g key={x}>
          {ring(9, (a, i) => (
            <path
              key={i}
              d={`M${x} ${y}v-10`}
              stroke="#7cb34c"
              strokeWidth="1.3"
              transform={`rotate(${a * 0.55 - 88} ${x} ${y})`}
            />
          ))}
        </g>
      ))}
    </Art>
  );
}

/** Addis morning: the sun rising over Entoto, eucalyptus and a tukul. */
export function EntotoArt(props: ArtProps) {
  return (
    <Art {...props}>
      {ring(13, (a, i) => (
        <path
          key={i}
          d="M80 26v14"
          stroke={D3}
          strokeWidth="2.6"
          strokeLinecap="round"
          transform={`rotate(${-90 + i * 15} 80 96)`}
        />
      ))}
      <path d="M36 96a44 44 0 0 1 88 0Z" fill={D3} />
      <path d="M2 128Q34 76 66 110Q90 70 118 106Q138 86 158 108V150H2Z" fill={D1} opacity=".55" />
      <path d="M2 150v-22q40-18 76-4t80-2v28Z" fill={D1} />
      {[
        [18, 126],
        [30, 132],
        [134, 128],
        [146, 122],
      ].map(([x, y]) => (
        <g key={x}>
          <path d={`M${x} ${y + 16}V${y - 14}`} stroke={WOOD_LIGHT} strokeWidth="2" />
          <ellipse cx={x} cy={y - 18} rx="6" ry="14" fill="#5d8a63" />
          <ellipse cx={x + 3} cy={y - 8} rx="4.4" ry="9" fill="#4f7d55" />
        </g>
      ))}
      <path d="M70 138v-12h24v12Z" fill="#c79767" />
      <path d="M64 126l18-18 18 18Z" fill={STRAW} />
      <path d="M79 138v-7h6v7Z" fill={WOOD_DARK} />
    </Art>
  );
}

/** Ethiopian campus gateway: Sidist Kilo-inspired arch, open scholar book and sun crest. */
export function CampusGateArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-glow`} cx="80" cy="64" r="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.28" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="64" r="64" fill={`url(#${gid}-glow)`} />
      {/* Flanking classical campus piers */}
      <rect x="26" y="54" width="16" height="90" rx="2" fill={D1} />
      <rect x="118" y="54" width="16" height="90" rx="2" fill={D1} />
      <rect x="22" y="48" width="24" height="7" rx="1.5" fill={D2} />
      <rect x="114" y="48" width="24" height="7" rx="1.5" fill={D2} />
      {/* Central archway & sunlit pediment */}
      <path d="M42 64a38 38 0 0 1 76 0v80H98V90a18 18 0 0 0-36 0v54H42Z" fill={D1} opacity=".88" />
      <path d="M50 64a30 30 0 0 1 60 0" stroke={GOLD_BRIGHT} strokeWidth="2.4" fill="none" />
      {/* Crown emblem & star */}
      <circle cx="80" cy="36" r="10" fill={GOLD} stroke={GOLD_BRIGHT} strokeWidth="1.4" />
      <EthiopianCross x={80} y={36} s={0.4} fill={DBG} />
      {/* Open scholarly book inside gateway */}
      <path d="M56 122q12-7 24 0q12-7 24 0v14q-12-7-24 0q-12-7-24 0Z" fill="#fbf6ec" />
      <path d="M80 122v14" stroke={D1} strokeWidth="1.6" />
      <path d="M16 144h128" stroke={GOLD} strokeWidth="2.4" strokeLinecap="round" />
      <polygon points={starPoints(24, 28, 5, 2, 4)} fill={GOLD_BRIGHT} />
      <polygon points={starPoints(136, 28, 5, 2, 4)} fill={GOLD_BRIGHT} />
    </Art>
  );
}

/** Simien Peaks: jagged Ethiopian highland escarpments, Walia ibex horn arc and alpine sun. */
export function SimienPeaksArt(props: ArtProps) {
  const gid = useId().replace(/:/g, "");
  return (
    <Art {...props}>
      <defs>
        <radialGradient id={`${gid}-sun`} cx="114" cy="38" r="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={GOLD_BRIGHT} stopOpacity="0.48" />
          <stop offset="100%" stopColor={GOLD_BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="114" cy="38" r="46" fill={`url(#${gid}-sun)`} />
      <circle cx="114" cy="38" r="14" fill={GOLD_BRIGHT} />
      {/* Distant sheer mesa (amba) */}
      <path d="M8 144V92l22-36h18l16 28 24-44h14l26 48 24-22v78Z" fill={D1} opacity=".38" />
      {/* Main dramatic Simien ridges */}
      <path d="M6 144L46 66L70 102L98 50L128 106L142 84L156 144Z" fill={D1} />
      <path d="M98 50L114 78L102 88L92 70Z" fill={GOLD_BRIGHT} opacity=".6" />
      <path d="M46 66L58 84L48 92L40 78Z" fill={GOLD_BRIGHT} opacity=".45" />
      {/*Foreground mist band & highland ridge */}
      <path d="M6 144v-16q38-14 74-2t76-4v22Z" fill={D2} />
      <path d="M18 118q32-8 64 0t62 0" stroke="#fff" strokeOpacity=".42" strokeWidth="2.4" />
      <path d="M10 144h140" stroke={GOLD} strokeWidth="2.2" strokeLinecap="round" />
    </Art>
  );
}
