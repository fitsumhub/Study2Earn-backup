/**
 * Shared pieces of the theme artwork. Colours come from the active theme's tokens, so a
 * recoloured theme recolours its artwork too.
 */
import type { ReactNode, SVGProps } from "react";

export const D1 = "var(--s2e-deco-1, var(--brand-navy))";
export const D2 = "var(--s2e-deco-2, var(--brand-navy))";
export const D3 = "var(--s2e-deco-3, var(--brand-gold))";
export const DBG = "var(--s2e-deco-bg, var(--background))";
/** The three thread colours of the theme's woven tibeb borders. */
export const T1 = "var(--s2e-tibeb-1, var(--brand-navy))";
export const T2 = "var(--s2e-tibeb-2, var(--brand-gold))";
export const T3 = "var(--s2e-tibeb-3, var(--brand-navy))";

export type ArtProps = SVGProps<SVGSVGElement>;

export const Art = ({ children, viewBox = "0 0 160 160", ...rest }: ArtProps) => (
  <svg viewBox={viewBox} fill="none" aria-hidden="true" focusable="false" {...rest}>
    {children}
  </svg>
);

export const ring = (n: number, render: (angle: number, i: number) => ReactNode) =>
  Array.from({ length: n }, (_, i) => render((360 / n) * i, i));

export const starPoints = (cx: number, cy: number, outer: number, inner: number, points: number) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = (Math.PI / points) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");

/** Adey Abeba: the yellow Meskel daisy. */
export function Daisy({
  x,
  y,
  r,
  petal = D3,
  centre = D2,
}: {
  x: number;
  y: number;
  r: number;
  petal?: string;
  centre?: string;
}) {
  return (
    <g>
      {ring(10, (a, i) => (
        <ellipse
          key={i}
          cx={x}
          cy={y - r * 0.62}
          rx={r * 0.19}
          ry={r * 0.42}
          fill={petal}
          transform={`rotate(${a} ${x} ${y})`}
        />
      ))}
      <circle cx={x} cy={y} r={r * 0.27} fill={centre} />
      <circle
        cx={x}
        cy={y}
        r={r * 0.27}
        fill="none"
        stroke={petal}
        strokeWidth={Math.max(1, r * 0.06)}
      />
    </g>
  );
}

export function Leaf({
  x,
  y,
  angle,
  size = 26,
  fill = D1,
}: {
  x: number;
  y: number;
  angle: number;
  size?: number;
  fill?: string;
}) {
  const s = size / 26;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${s})`}>
      <path d="M0 0C7-11 19-11 26 0C19 11 7 11 0 0Z" fill={fill} />
      <path d="M2 0H23" stroke={DBG} strokeWidth="1.1" strokeOpacity=".75" />
    </g>
  );
}

/**
 * A small processional-style Ethiopian cross: equal arms ending in diamonds, a woven centre.
 * Used for hanging ornaments, the logo mark and artwork details.
 */
export function EthiopianCross({
  x,
  y,
  s = 1,
  fill = D3,
}: {
  x: number;
  y: number;
  s?: number;
  fill?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {ring(4, (a, i) => (
        <g key={i} transform={`rotate(${a})`}>
          <path d="M-2.6-3H2.6V-12H-2.6Z" fill={fill} />
          <path d="M0-20L5.5-14.5L0-9L-5.5-14.5Z" fill={fill} />
          <circle cx="-6.4" cy="-10" r="2.1" fill={fill} />
          <circle cx="6.4" cy="-10" r="2.1" fill={fill} />
        </g>
      ))}
      <path d="M0-7L7 0L0 7L-7 0Z" fill={fill} />
      <path d="M0-3.4L3.4 0L0 3.4L-3.4 0Z" fill={DBG} />
    </g>
  );
}
