/**
 * Small colour toolkit for the theme engine: hex ↔ OKLCH, contrast, and Tailwind-style 50–950
 * ramps generated from one colour. Pure functions, no runtime dependencies.
 */
import type { ThemeColors } from "./types";

export type Oklch = { l: number; c: number; h: number };

const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_RE.test(value.trim());
}

export function normalizeHex(value: string): string {
  let v = value.trim().toLowerCase();
  if (v.length === 4) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return v;
}

function hexToRgb(hex: string): [number, number, number] {
  const v = normalizeHex(hex);
  return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as [number, number, number];
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.sqrt(a * a + bb * bb);
  let h = (Math.atan2(bb, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h };
}

function oklchToLinearRgb({ l, c, h }: Oklch): [number, number, number] {
  const hr = (h * Math.PI) / 180;
  const a = c * Math.cos(hr);
  const b = c * Math.sin(hr);
  const lc = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mc = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sc = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
    -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
    -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
  ];
}

/** OKLCH → hex, reducing chroma until the colour fits in sRGB (keeps hue and lightness). */
export function oklchToHex(color: Oklch): string {
  const l = Math.min(1, Math.max(0, color.l));
  let c = Math.max(0, color.c);
  let rgb = oklchToLinearRgb({ l, c, h: color.h });
  for (let i = 0; i < 40 && rgb.some((v) => v < -0.0005 || v > 1.0005); i++) {
    c *= 0.92;
    rgb = oklchToLinearRgb({ l, c, h: color.h });
  }
  const hex = rgb
    .map((v) => Math.round(Math.min(1, Math.max(0, fromLinear(Math.min(1, Math.max(0, v))))) * 255))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
  return `#${hex}`;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1–21. */
export function contrast(a: string, b: string): number {
  const x = relativeLuminance(a);
  const y = relativeLuminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** White or near-black, whichever reads better on `bg`. */
export function readableOn(bg: string, dark = "#0f172a", light = "#ffffff"): string {
  return contrast(bg, light) >= contrast(bg, dark) ? light : dark;
}

/** Darken (keeping hue and chroma) until white text reaches `ratio` on it. */
export function ensureContrastWithWhite(hex: string, ratio = 4.5): string {
  let color = hexToOklch(hex);
  let out = normalizeHex(hex);
  for (let i = 0; i < 40 && contrast(out, "#ffffff") < ratio; i++) {
    color = { ...color, l: color.l - 0.012 };
    out = oklchToHex(color);
  }
  return out;
}

/** Lighten until the colour reads on a dark background. */
export function ensureContrastOn(hex: string, bg: string, ratio = 4.5): string {
  let color = hexToOklch(hex);
  let out = normalizeHex(hex);
  const towardsLight = relativeLuminance(bg) < 0.4;
  for (let i = 0; i < 60 && contrast(out, bg) < ratio; i++) {
    color = { ...color, l: color.l + (towardsLight ? 0.012 : -0.012) };
    out = oklchToHex(color);
  }
  return out;
}

export function mix(a: string, b: string, t: number): string {
  const x = hexToOklch(a);
  const y = hexToOklch(b);
  // Take the short way round the hue circle; a grey has no meaningful hue of its own.
  const hx = x.c < 0.002 ? y.h : x.h;
  const hy = y.c < 0.002 ? x.h : y.h;
  let dh = hy - hx;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  return oklchToHex({
    l: x.l + (y.l - x.l) * t,
    c: x.c + (y.c - x.c) * t,
    h: (hx + dh * t + 360) % 360,
  });
}

export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.round(v * 255));
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, a))})`;
}

export const RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type RampStep = (typeof RAMP_STEPS)[number];
export type Ramp = Record<RampStep, string>;

// Lightness and relative chroma of Tailwind's own "sky" and "slate" scales, used as the shape.
const BRAND_L: Record<RampStep, number> = {
  50: 0.977,
  100: 0.951,
  200: 0.901,
  300: 0.828,
  400: 0.746,
  500: 0.66,
  600: 0.588,
  700: 0.5,
  800: 0.443,
  900: 0.391,
  950: 0.293,
};
const BRAND_C: Record<RampStep, number> = {
  50: 0.1,
  100: 0.19,
  200: 0.37,
  300: 0.66,
  400: 0.95,
  500: 1.07,
  600: 1,
  700: 0.85,
  800: 0.7,
  900: 0.57,
  950: 0.42,
};
const GREY_L: Record<RampStep, number> = {
  50: 0.984,
  100: 0.968,
  200: 0.929,
  300: 0.869,
  400: 0.704,
  500: 0.554,
  600: 0.446,
  700: 0.372,
  800: 0.279,
  900: 0.208,
  950: 0.129,
};
const GREY_C: Record<RampStep, number> = {
  50: 0.07,
  100: 0.16,
  200: 0.3,
  300: 0.5,
  400: 0.95,
  500: 1.1,
  600: 1.02,
  700: 1.05,
  800: 0.98,
  900: 1,
  950: 1,
};

/**
 * A brand ramp anchored so that step 600 is `seed` (darkened only if white text could not be read
 * on it). Lighter and darker steps follow Tailwind's curve in the seed's hue.
 */
export function brandRamp(seed: string): Ramp {
  const anchor = ensureContrastWithWhite(seed, 4.2);
  const a = hexToOklch(anchor);
  const out = {} as Ramp;
  for (const step of RAMP_STEPS) {
    let l = BRAND_L[step];
    if (step === 600) {
      out[step] = anchor;
      continue;
    }
    // Keep the scale monotonic around a dark or light anchor.
    if (step > 600) l = a.l - (BRAND_L[600] - BRAND_L[step]) * Math.max(0.35, a.l / BRAND_L[600]);
    else l = a.l + ((BRAND_L[step] - BRAND_L[600]) / (0.977 - BRAND_L[600])) * (0.977 - a.l);
    out[step] = oklchToHex({ l, c: a.c * BRAND_C[step], h: a.h });
  }
  return out;
}

// Tailwind's own "amber" scale: lightness, chroma and hue offset from its 500 step.
const AMBER: Record<RampStep, [number, number, number]> = {
  50: [0.987, 0.022, 25.2],
  100: [0.962, 0.059, 25.5],
  200: [0.924, 0.12, 25.7],
  300: [0.879, 0.169, 21.5],
  400: [0.828, 0.189, 14.3],
  500: [0.769, 0.188, 0],
  600: [0.666, 0.179, -11.8],
  700: [0.555, 0.163, -21.1],
  800: [0.473, 0.137, -23.9],
  900: [0.414, 0.112, -24.2],
  950: [0.279, 0.077, -24.4],
};

/**
 * The gold/amber scale in the accent's hue. Lightness is exactly Tailwind's, so every amber text
 * and badge keeps the contrast it was designed with; only the colour changes.
 */
export function goldRamp(accent: string): Ramp {
  const a = hexToOklch(accent);
  const strength = Math.min(1.1, a.c / AMBER[500][1]);
  const out = {} as Ramp;
  for (const step of RAMP_STEPS) {
    const [l, c, dh] = AMBER[step];
    out[step] = oklchToHex({ l, c: c * strength, h: (a.h + dh + 360) % 360 });
  }
  return out;
}

/** A tinted grey scale: Tailwind's slate lightness in the neutral colour's hue and strength. */
export function neutralRamp(neutral: string): Ramp {
  const n = hexToOklch(neutral);
  const strength = Math.min(0.055, n.c);
  const out = {} as Ramp;
  for (const step of RAMP_STEPS)
    out[step] = oklchToHex({ l: GREY_L[step], c: strength * GREY_C[step], h: n.h });
  return out;
}

/**
 * Derive a harmonious, high-contrast 17-colour palette (light + dark surfaces, borders,
 * navigation bars and button tokens) from one primary colour and an optional accent/secondary.
 */
export function harmonizePalette(
  primarySeed: string,
  accentSeed?: string,
  secondarySeed?: string,
): ThemeColors {
  const pRaw = isHexColor(primarySeed) ? normalizeHex(primarySeed) : "#0284c7";
  const p = hexToOklch(ensureContrastWithWhite(pRaw, 4.5));
  const hue = p.h;
  const secondaryRaw =
    secondarySeed && isHexColor(secondarySeed)
      ? ensureContrastWithWhite(normalizeHex(secondarySeed), 4.5)
      : oklchToHex({ l: Math.min(0.52, p.l), c: Math.max(0.11, p.c * 0.9), h: (hue + 28) % 360 });
  const accentRaw =
    accentSeed && isHexColor(accentSeed)
      ? normalizeHex(accentSeed)
      : oklchToHex({ l: 0.69, c: 0.16, h: hue >= 45 && hue <= 105 ? (hue + 145) % 360 : 62 });

  const button = ensureContrastWithWhite(
    oklchToHex({ l: Math.max(0.32, p.l - 0.04), c: p.c, h: hue }),
    4.5,
  );
  const primary = ensureContrastWithWhite(oklchToHex(p), 4.5);
  const neutral = oklchToHex({ l: 0.54, c: Math.min(0.032, p.c * 0.25), h: hue });
  const surface = "#ffffff";
  const background = oklchToHex({ l: 0.982, c: Math.min(0.012, p.c * 0.1), h: hue });
  const border = oklchToHex({ l: 0.915, c: Math.min(0.02, p.c * 0.14), h: hue });
  const text = ensureContrastOn(
    oklchToHex({ l: 0.21, c: Math.min(0.03, p.c * 0.2), h: hue }),
    surface,
    9,
  );
  const mutedText = ensureContrastOn(
    oklchToHex({ l: 0.5, c: Math.min(0.028, p.c * 0.18), h: hue }),
    surface,
    4.5,
  );
  const darkBackground = oklchToHex({ l: 0.135, c: Math.min(0.025, p.c * 0.22), h: hue });
  const darkSurface = oklchToHex({ l: 0.185, c: Math.min(0.03, p.c * 0.24), h: hue });
  const darkText = ensureContrastOn(
    oklchToHex({ l: 0.955, c: Math.min(0.014, p.c * 0.1), h: hue }),
    darkSurface,
    9,
  );
  const navBackground = "#ffffff";
  const navText = ensureContrastOn(
    oklchToHex({ l: 0.34, c: Math.min(0.035, p.c * 0.25), h: hue }),
    navBackground,
    6,
  );
  const darkNavBackground = oklchToHex({ l: 0.125, c: Math.min(0.024, p.c * 0.22), h: hue });
  const darkNavText = ensureContrastOn(
    oklchToHex({ l: 0.89, c: Math.min(0.02, p.c * 0.15), h: hue }),
    darkNavBackground,
    6,
  );

  return {
    primary,
    secondary: secondaryRaw,
    accent: accentRaw,
    button,
    neutral,
    background,
    surface,
    text,
    mutedText,
    border,
    darkBackground,
    darkSurface,
    darkText,
    navBackground,
    navText,
    darkNavBackground,
    darkNavText,
    tibeb1: primary,
    tibeb2: accentRaw,
    tibeb3: secondaryRaw,
  };
}

/** Auto-nudge colour tokens so text, surfaces, nav bars and buttons meet accessible contrast. */
export function autoFixColors(colors: ThemeColors): ThemeColors {
  const next = { ...colors };
  next.primary = ensureContrastWithWhite(next.primary, 4.5);
  next.button = ensureContrastWithWhite(next.button, 4.5);
  if (relativeLuminance(next.surface) < 0.6) {
    const s = hexToOklch(next.surface);
    next.surface = oklchToHex({ ...s, l: 0.985 });
  }
  if (relativeLuminance(next.darkSurface) > 0.08) {
    const ds = hexToOklch(next.darkSurface);
    next.darkSurface = oklchToHex({ ...ds, l: 0.19 });
  }
  next.text = ensureContrastOn(next.text, next.surface, 7);
  next.text = ensureContrastOn(next.text, next.background, 7);
  next.mutedText = ensureContrastOn(next.mutedText, next.surface, 4.5);
  next.darkText = ensureContrastOn(next.darkText, next.darkSurface, 7);
  next.darkText = ensureContrastOn(next.darkText, next.darkBackground, 7);
  next.navText = ensureContrastOn(next.navText, next.navBackground, 4.5);
  next.darkNavText = ensureContrastOn(next.darkNavText, next.darkNavBackground, 4.5);
  return next;
}
