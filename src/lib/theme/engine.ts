/**
 * Turns a theme config into design tokens. The same functions drive the server-rendered <style>,
 * the client updates and the scoped previews, so a preview can never disagree with the real site.
 *
 * How it recolours the whole app without touching every component: Tailwind v4 compiles utilities
 * to `var(--color-sky-600)` etc., so overriding those variables (plus the semantic tokens in
 * styles.css) restyles every page that uses them.
 */
import { BUILTIN_BY_SLUG, CLASSIC, CLASSIC_SLUG } from "./builtin-themes";
import {
  alpha,
  brandRamp,
  contrast,
  ensureContrastOn,
  ensureContrastWithWhite,
  goldRamp,
  hexToOklch,
  isHexColor,
  mix,
  neutralRamp,
  normalizeHex,
  oklchToHex,
  RAMP_STEPS,
  readableOn,
  relativeLuminance,
  type Ramp,
} from "./color";
import { patternUrl } from "./patterns";
import {
  DECORATION_IDS,
  FONT_KEYS,
  GRADIENT_STYLES,
  INTENSITIES,
  MOTIF_IDS,
  PARTICLE_IDS,
  PATTERN_IDS,
  SHADOW_STYLES,
  type FontKey,
  type ThemeBanner,
  type ThemeColorKey,
  type ThemeConfig,
  type ThemeMode,
  type ThemeOverrides,
} from "./types";

// ── Fonts ───────────────────────────────────────────────────────────────────

const SERIF_FALLBACK = `"Noto Serif Ethiopic", "Noto Sans Ethiopic", ui-serif, Georgia, serif`;
const SANS_FALLBACK = `"Noto Sans Ethiopic", ui-sans-serif, system-ui, sans-serif`;

export const FONTS: Record<
  FontKey,
  { label: string; family: string; serif: boolean; google: string | null }
> = {
  inter: { label: "Inter", family: "Inter", serif: false, google: null }, // already loaded by the site
  jakarta: {
    label: "Plus Jakarta Sans",
    family: "Plus Jakarta Sans",
    serif: false,
    google: "Plus+Jakarta+Sans:wght@400;500;600;700",
  },
  poppins: {
    label: "Poppins",
    family: "Poppins",
    serif: false,
    google: "Poppins:wght@400;500;600;700",
  },
  nunito: {
    label: "Nunito",
    family: "Nunito",
    serif: false,
    google: "Nunito:wght@400;500;600;700",
  },
  dmsans: {
    label: "DM Sans",
    family: "DM Sans",
    serif: false,
    google: "DM+Sans:wght@400;500;600;700",
  },
  fraunces: { label: "Fraunces", family: "Fraunces", serif: true, google: null }, // already loaded
  playfair: {
    label: "Playfair Display",
    family: "Playfair Display",
    serif: true,
    google: "Playfair+Display:wght@600;700",
  },
  lora: { label: "Lora", family: "Lora", serif: true, google: "Lora:wght@400;500;600;700" },
  merriweather: {
    label: "Merriweather",
    family: "Merriweather",
    serif: true,
    google: "Merriweather:wght@400;700",
  },
  cormorant: {
    label: "Cormorant Garamond",
    family: "Cormorant Garamond",
    serif: true,
    google: "Cormorant+Garamond:wght@500;600;700",
  },
  "source-serif": {
    label: "Source Serif",
    family: "Source Serif 4",
    serif: true,
    google: "Source+Serif+4:wght@400;600;700",
  },
};

export function fontStack(key: FontKey): string {
  const f = FONTS[key];
  return `"${f.family}", ${f.serif ? SERIF_FALLBACK : SANS_FALLBACK}`;
}

/** Stylesheet URL for the extra fonts a theme needs, or null. */
export function fontsHref(config: ThemeConfig): string | null {
  const families: (string | null)[] = [...new Set([config.headingFont, config.bodyFont])]
    .map((k) => FONTS[k].google)
    .filter(Boolean);
  // Amharic headlines (bilingual banners) get a proper Ethiopic serif.
  if (config.banner.bilingual) families.push("Noto+Serif+Ethiopic:wght@600;700");
  return families.length
    ? `https://fonts.googleapis.com/css2?${families.map((f) => `family=${f}`).join("&")}&display=swap`
    : null;
}

// ── Merge & validate ────────────────────────────────────────────────────────

const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);
const clamp = (n: unknown, lo: number, hi: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
const text = (v: unknown, max: number, fallback: string) =>
  typeof v === "string" ? v.replace(/[<>]/g, "").slice(0, max) : fallback;

/** Only same-site paths and https links; anything else is dropped. */
export function safeLink(value: unknown): string {
  if (typeof value !== "string") return "";
  const v = value.trim();
  if (v.startsWith("/") && !v.startsWith("//")) return v.slice(0, 300);
  if (/^https:\/\/[^\s"'<>]+$/i.test(v)) return v.slice(0, 300);
  return "";
}

/** Countdown targets: an ISO instant, or a token resolved when it is shown. */
export const COUNTDOWN_TOKENS = ["next-new-year", "next-enkutatash"] as const;
function safeCountdown(value: unknown, fallback: string): string {
  if (value === "") return "";
  if (typeof value !== "string") return fallback;
  if ((COUNTDOWN_TOKENS as readonly string[]).includes(value)) return value;
  return Number.isNaN(Date.parse(value)) ? fallback : value.slice(0, 40);
}

/**
 * `base` with `overrides` applied. Every value is checked on the way in, so a damaged or
 * hand-edited database row can only ever fall back to the base value, never break a page.
 */
export function mergeConfig(
  base: ThemeConfig,
  overrides: ThemeOverrides | null | undefined,
): ThemeConfig {
  // Untrusted input: every field is checked below before it is used.
  type Loose = Partial<Record<keyof ThemeConfig, unknown>> & {
    colors?: Record<string, unknown>;
    decorations?: Record<string, { enabled?: unknown; intensity?: unknown } | undefined>;
    banner?: Partial<ThemeBanner>;
    animation?: { enabled?: unknown; speed?: unknown };
  };
  const o = (overrides && typeof overrides === "object" ? overrides : {}) as unknown as Loose;
  const colors = { ...base.colors };
  for (const key of Object.keys(colors) as ThemeColorKey[]) {
    const v = o.colors?.[key];
    if (isHexColor(v)) colors[key] = normalizeHex(v);
  }
  const decorations = { ...base.decorations };
  for (const id of DECORATION_IDS) {
    const d = o.decorations?.[id];
    if (!d) continue;
    decorations[id] = {
      enabled: typeof d.enabled === "boolean" ? d.enabled : decorations[id].enabled,
      intensity: oneOf(INTENSITIES, d.intensity) ? d.intensity : decorations[id].intensity,
    };
  }
  const b = (o.banner ?? {}) as Partial<ThemeBanner>;
  const banner: ThemeBanner = {
    enabled: typeof b.enabled === "boolean" ? b.enabled : base.banner.enabled,
    title: text(b.title, 80, base.banner.title),
    message: text(b.message, 160, base.banner.message),
    titleAm: text(b.titleAm, 80, base.banner.titleAm),
    messageAm: text(b.messageAm, 160, base.banner.messageAm),
    countdownTo: safeCountdown(b.countdownTo, base.banner.countdownTo),
    linkUrl: b.linkUrl === undefined ? base.banner.linkUrl : safeLink(b.linkUrl),
    linkLabel: text(b.linkLabel, 40, base.banner.linkLabel),
    bilingual: typeof b.bilingual === "boolean" ? b.bilingual : base.banner.bilingual,
  };
  return {
    defaultMode:
      o.defaultMode === "light" || o.defaultMode === "dark" ? o.defaultMode : base.defaultMode,
    colors,
    gradient: oneOf(GRADIENT_STYLES, o.gradient) ? o.gradient : base.gradient,
    headingFont: oneOf(FONT_KEYS, o.headingFont) ? o.headingFont : base.headingFont,
    bodyFont: oneOf(FONT_KEYS, o.bodyFont) ? o.bodyFont : base.bodyFont,
    radius: clamp(o.radius, 0, 24, base.radius),
    shadow: oneOf(SHADOW_STYLES, o.shadow) ? o.shadow : base.shadow,
    pattern: oneOf(PATTERN_IDS, o.pattern) ? o.pattern : base.pattern,
    patternOpacity: clamp(o.patternOpacity, 0, 0.25, base.patternOpacity),
    motif: oneOf(MOTIF_IDS, o.motif) ? o.motif : base.motif,
    particle: oneOf(PARTICLE_IDS, o.particle) ? o.particle : base.particle,
    decorations,
    animation: {
      enabled:
        typeof o.animation?.enabled === "boolean" ? o.animation.enabled : base.animation.enabled,
      speed:
        o.animation?.speed === "slow" || o.animation?.speed === "normal"
          ? o.animation.speed
          : base.animation.speed,
    },
    banner,
  };
}

/** The fields of `config` that differ from `base` (what gets stored for a built-in theme). */
export function diffConfig(base: ThemeConfig, config: ThemeConfig): ThemeOverrides {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(config) as (keyof ThemeConfig)[]) {
    const a = base[key];
    const b = config[key];
    if (b && typeof b === "object") {
      const part: Record<string, unknown> = {};
      for (const k of Object.keys(b)) {
        if (
          JSON.stringify((a as Record<string, unknown>)[k]) !==
          JSON.stringify((b as Record<string, unknown>)[k])
        ) {
          part[k] = (b as Record<string, unknown>)[k];
        }
      }
      if (Object.keys(part).length) out[key] = part;
    } else if (a !== b) {
      out[key] = b;
    }
  }
  return out as ThemeOverrides;
}

export type ContrastCheckItem = {
  id: string;
  label: string;
  ratio: number;
  target: number;
  pass: boolean;
  grade: "AAA" | "AA" | "Low";
};

export function evaluateContrast(config: ThemeConfig): {
  checks: ContrastCheckItem[];
  warnings: string[];
  grade: "AAA" | "AA" | "Needs review";
} {
  const c = config.colors;
  const pair = (
    id: string,
    label: string,
    fg: string,
    bg: string,
    target: number,
  ): ContrastCheckItem => {
    const ratio = contrast(fg, bg);
    return {
      id,
      label,
      ratio,
      target,
      pass: ratio >= target,
      grade: ratio >= 7 ? "AAA" : ratio >= target ? "AA" : "Low",
    };
  };
  const checks = [
    pair("text-card", "Body text on card", c.text, c.surface, 4.5),
    pair("muted-card", "Muted text on card", c.mutedText, c.surface, 3.5),
    pair("dark-card", "Dark text on dark card", c.darkText, c.darkSurface, 4.5),
    pair("button-white", "White text on button", "#ffffff", c.button, 4.5),
    pair("nav-light", "Navigation text", c.navText, c.navBackground, 3),
    pair("nav-dark", "Dark navigation text", c.darkNavText, c.darkNavBackground, 3),
  ];
  const warnings = themeWarnings(config);
  const grade =
    warnings.length > 0 || checks.some((item) => !item.pass)
      ? "Needs review"
      : checks.every((item) => item.ratio >= 4.5)
        ? "AAA"
        : "AA";
  return { checks, warnings, grade };
}

export type CuratedPalette = {
  id: string;
  name: string;
  vibe: string;
  primary: string;
  secondary: string;
  accent: string;
  defaultMode?: ThemeMode;
};

export const CURATED_PALETTES: CuratedPalette[] = [
  {
    id: "habesha",
    name: "Habesha Tibeb",
    vibe: "Green, gold and red of the woven border",
    primary: "#14693a",
    secondary: "#b3212a",
    accent: "#dfa10e",
  },
  {
    id: "classic",
    name: "Azure & Gold",
    vibe: "Original Study2Earn crisp trust",
    primary: "#0284c7",
    secondary: "#4f46e5",
    accent: "#d97706",
  },
  {
    id: "adwa",
    name: "Adwa Crimson & Pine",
    vibe: "Ethiopian royal sovereignty",
    primary: "#8d1c2b",
    secondary: "#19613b",
    accent: "#d49a16",
  },
  {
    id: "coffee",
    name: "Jebena Espresso",
    vibe: "Warm Ethiopian coffee ceremony",
    primary: "#724122",
    secondary: "#2c5f36",
    accent: "#c58e20",
  },
  {
    id: "tana",
    name: "Lake Tana Azure",
    vibe: "Rift sapphire & papyrus teal",
    primary: "#09568d",
    secondary: "#0a736e",
    accent: "#cc8e14",
  },
  {
    id: "obsidian",
    name: "Midnight Scholar",
    vibe: "Deep obsidian dark focus",
    primary: "#5b5bd1",
    secondary: "#7a45d6",
    accent: "#d8a328",
    defaultMode: "dark",
  },
  {
    id: "highland",
    name: "Highland Emerald",
    vibe: "Calm botanical greens",
    primary: "#05714f",
    secondary: "#0f6f68",
    accent: "#9a7f25",
  },
  {
    id: "axum",
    name: "Axum Basalt & Bronze",
    vibe: "Architectural heritage stone",
    primary: "#2a3c54",
    secondary: "#7a4e26",
    accent: "#cb9324",
  },
  {
    id: "sunrise",
    name: "Addis Sunrise",
    vibe: "Energetic terracotta & navy",
    primary: "#b43e25",
    secondary: "#243b6b",
    accent: "#cc8c18",
  },
];

export type FontPairing = {
  id: string;
  name: string;
  vibe: string;
  headingFont: FontKey;
  bodyFont: FontKey;
};

export const FONT_PAIRINGS: FontPairing[] = [
  {
    id: "editorial",
    name: "Study2Earn Signature",
    vibe: "Warm authoritative serif + clean sans",
    headingFont: "fraunces",
    bodyFont: "inter",
  },
  {
    id: "modern",
    name: "Modern Academic SaaS",
    vibe: "Geometric clarity for fast reading",
    headingFont: "jakarta",
    bodyFont: "inter",
  },
  {
    id: "heritage",
    name: "Chronicle Serif",
    vibe: "Bookish literary warmth",
    headingFont: "playfair",
    bodyFont: "source-serif",
  },
  {
    id: "friendly",
    name: "Approachable Study",
    vibe: "Soft rounded rhythm",
    headingFont: "lora",
    bodyFont: "nunito",
  },
  {
    id: "campus",
    name: "Crisp Campus",
    vibe: "Bold geometric headers + readable copy",
    headingFont: "poppins",
    bodyFont: "dmsans",
  },
  {
    id: "minimal",
    name: "Strict Utility",
    vibe: "Ultra-clean uniform UI typography",
    headingFont: "inter",
    bodyFont: "inter",
  },
];

/** Problems an administrator should see before saving (contrast, mostly). Not errors. */
export function themeWarnings(config: ThemeConfig): string[] {
  const c = config.colors;
  const out: string[] = [];
  const check = (fg: string, bg: string, min: number, what: string) => {
    const r = contrast(fg, bg);
    if (r < min)
      out.push(`${what} is hard to read (contrast ${r.toFixed(1)}:1, aim for ${min}:1).`);
  };
  check(c.text, c.surface, 4.5, "Text on cards");
  check(c.text, c.background, 4.5, "Text on the page background");
  check(c.mutedText, c.surface, 3, "Secondary text on cards");
  check(c.darkText, c.darkSurface, 4.5, "Dark mode text on cards");
  check(c.navText, c.navBackground, 3, "Navigation text");
  check(c.darkNavText, c.darkNavBackground, 3, "Dark mode navigation text");
  if (contrast("#ffffff", c.primary) < 3)
    out.push(
      "The primary colour is very light; buttons and links use a darker shade of it so they stay readable.",
    );
  if (contrast("#ffffff", c.button) < 3)
    out.push(
      "The button colour is very light; buttons use a darker shade of it so their labels stay readable.",
    );
  if (relativeLuminance(c.surface) < 0.6)
    out.push(
      "Card colour is dark: use the dark-mode colours for dark surfaces, or set the theme's default to dark.",
    );
  if (relativeLuminance(c.darkSurface) > 0.08) out.push("Dark mode card colour is quite light.");
  return out;
}

// ── Tokens ──────────────────────────────────────────────────────────────────

/** Gold-ish accents also recolour the amber scale; other hues would repaint warnings. */
function isWarm(hex: string) {
  const { h, c } = hexToOklch(hex);
  return c > 0.04 && h >= 45 && h <= 105;
}

function rampVars(prefix: string, ramp: Ramp): Record<string, string> {
  return Object.fromEntries(RAMP_STEPS.map((s) => [`--color-${prefix}-${s}`, ramp[s]]));
}

/** A near-white tint of the card colour, so "white" surfaces join the palette. */
function softWhite(surface: string) {
  const c = hexToOklch(surface);
  return c.l >= 0.98 ? surface : oklchToHex({ l: 0.985, c: Math.min(c.c, 0.012), h: c.h });
}

const SHADOW_COLOR: Record<string, ((primary: string) => string) | null> = {
  none: () => "transparent",
  soft: null, // the Tailwind default
  medium: () => "rgb(0 0 0 / 0.14)",
  deep: () => "rgb(0 0 0 / 0.2)",
  tinted: (primary) => alpha(primary, 0.18),
};

/** Variables that do not depend on light/dark. */
export function sharedVars(config: ThemeConfig): Record<string, string> {
  const c = config.colors;
  const vars: Record<string, string> = {
    "--radius": `${config.radius}px`,
    "--s2e-font-heading": fontStack(config.headingFont),
    "--s2e-font-body": fontStack(config.bodyFont),
    "--s2e-tibeb-1": c.tibeb1,
    "--s2e-tibeb-2": c.tibeb2,
    "--s2e-tibeb-3": c.tibeb3,
  };
  const shadow = SHADOW_COLOR[config.shadow];
  if (shadow) vars["--s2e-shadow-color"] = shadow(c.primary);
  return vars;
}

/**
 * Colours from opposite sides of the wheel (Christmas green and red) blend into mud in a gradient.
 * The scales that gradients run into then stay in the primary family; solid buttons and artwork
 * still use the second colour.
 */
function clashes(a: string, b: string): boolean {
  const x = hexToOklch(a);
  const y = hexToOklch(b);
  if (x.c < 0.06 || y.c < 0.06) return false; // greys go with anything
  const gap = Math.abs(x.h - y.h) % 360;
  return Math.min(gap, 360 - gap) >= 92;
}

/** Every variable for one mode: semantic tokens, colour scales and decoration colours. */
export function modeVars(config: ThemeConfig, mode: ThemeMode): Record<string, string> {
  const c = config.colors;
  const primarySafe = ensureContrastWithWhite(c.primary, 4.5);
  const buttonSafe = ensureContrastWithWhite(c.button, 4.5);
  const primary = brandRamp(c.primary);
  const button = clashes(c.primary, c.button) ? primary : brandRamp(c.button);
  const secondaryTone = brandRamp(c.secondary);
  const secondary = clashes(c.primary, c.secondary) ? primary : secondaryTone;
  const neutral = neutralRamp(c.neutral);
  const dark = mode === "dark";

  const slate: Ramp = dark
    ? {
        50: mix(c.darkText, "#ffffff", 0.5),
        100: c.darkText,
        200: mix(c.darkText, c.darkSurface, 0.09),
        300: mix(c.darkText, c.darkSurface, 0.2),
        400: ensureContrastOn(mix(c.darkText, c.darkSurface, 0.36), c.darkSurface, 4.5),
        500: ensureContrastOn(mix(c.darkText, c.darkSurface, 0.45), c.darkSurface, 3.6),
        600: mix(c.darkSurface, c.darkText, 0.34),
        700: mix(c.darkSurface, c.darkText, 0.2),
        800: mix(c.darkSurface, c.darkText, 0.09),
        900: c.darkSurface,
        950: c.darkBackground,
      }
    : {
        50: c.background,
        100: mix(c.background, c.border, 0.6),
        200: c.border,
        300: neutral[300],
        400: neutral[400],
        500: ensureContrastOn(c.mutedText, c.surface, 4.2),
        600: mix(c.mutedText, c.text, 0.3),
        700: mix(c.mutedText, c.text, 0.62),
        800: mix(c.mutedText, c.text, 0.86),
        900: c.text,
        950: mix(c.text, "#000000", 0.35),
      };

  const vars: Record<string, string> = {
    ...rampVars("slate", slate),
    ...rampVars("sky", primary),
    ...rampVars("cyan", primary),
    ...rampVars("blue", button),
    ...rampVars("indigo", secondary),
    ...rampVars("violet", secondary),
    ...(isWarm(c.accent) ? rampVars("amber", goldRamp(c.accent)) : {}),
  };

  const accent = dark ? ensureContrastOn(c.accent, c.darkSurface, 4.5) : c.accent;
  const surface = dark ? c.darkSurface : c.surface;
  const fg = dark ? c.darkText : c.text;
  const muted = dark ? mix(c.darkSurface, c.darkText, 0.08) : slate[100];
  const border = dark ? alpha(c.darkText, 0.13) : c.border;
  const themePrimary = dark ? ensureContrastOn(primary[300], c.darkSurface, 5) : buttonSafe;

  Object.assign(vars, {
    "--background": dark ? c.darkBackground : c.background,
    "--foreground": fg,
    "--card": surface,
    "--card-foreground": fg,
    "--popover": dark ? mix(c.darkSurface, "#ffffff", 0.035) : c.surface,
    "--popover-foreground": fg,
    "--primary": themePrimary,
    "--primary-foreground": dark ? readableOn(themePrimary, c.darkBackground) : "#ffffff",
    "--secondary": muted,
    "--secondary-foreground": dark ? c.darkText : primarySafe,
    "--muted": muted,
    "--muted-foreground": dark ? slate[400] : slate[500],
    "--accent": accent,
    "--accent-foreground": readableOn(accent),
    "--border": border,
    "--input": dark ? alpha(c.darkText, 0.18) : c.border,
    "--ring": dark ? accent : primarySafe,
    "--brand-navy": primarySafe,
    "--brand-navy-soft": alpha(primarySafe, dark ? 0.18 : 0.1),
    "--brand-gold": accent,
    "--brand-gold-soft": alpha(accent, dark ? 0.16 : 0.13),
    "--sidebar": surface,
    "--sidebar-foreground": fg,
    "--sidebar-primary": primarySafe,
    "--sidebar-primary-foreground": "#ffffff",
    "--sidebar-accent": muted,
    "--sidebar-accent-foreground": dark ? c.darkText : primarySafe,
    "--sidebar-border": border,
    "--sidebar-ring": dark ? accent : primarySafe,
    "--s2e-deco-1": dark ? ensureContrastOn(primary[400], c.darkBackground, 3) : primarySafe,
    "--s2e-deco-2": dark ? secondaryTone[300] : ensureContrastWithWhite(c.secondary, 3),
    "--s2e-deco-3": accent,
    "--s2e-deco-bg": dark ? c.darkBackground : c.background,
    "--s2e-nav-bg": dark ? c.darkNavBackground : c.navBackground,
    "--s2e-nav-text": dark ? c.darkNavText : c.navText,
    "--s2e-pattern": patternUrl(
      config.pattern,
      dark ? mix(c.darkText, primary[300], 0.3) : primarySafe,
      dark ? Math.min(0.18, config.patternOpacity * 0.95) : config.patternOpacity,
    ),
  });

  if (!dark) {
    vars["--color-white"] = softWhite(c.surface);
    return vars;
  }

  // The dark-mode layer in styles.css and the dark hero gradients, expressed in this palette.
  Object.assign(vars, {
    "--s2e-d-surface": c.darkSurface,
    "--s2e-d-bg": mix(c.darkBackground, c.darkSurface, 0.3),
    "--s2e-d-raised": slate[800],
    "--s2e-d-raised-2": slate[700],
    "--s2e-d-raised-3": mix(c.darkSurface, c.darkText, 0.27),
    "--s2e-d-deep": mix(c.darkBackground, c.darkSurface, 0.6),
    "--s2e-d-soft": alpha(slate[800], 0.72),
    "--s2e-d-ink-1": c.darkText,
    "--s2e-d-ink-2": slate[200],
    "--s2e-d-ink-3": slate[300],
    "--s2e-d-ink-4": slate[400],
    "--s2e-d-tint": alpha(primary[500], 0.16),
    "--s2e-d-accent-ink": ensureContrastOn(primary[300], c.darkSurface, 5),
    "--s2e-night-1": c.darkBackground,
    "--s2e-night-2": mix(c.darkBackground, primarySafe, 0.12),
    "--s2e-night-3": mix(c.darkBackground, primarySafe, 0.2),
    "--s2e-night-bar": mix(c.darkBackground, "#000000", 0.18),
    "--s2e-night-deep": mix(c.darkBackground, "#000000", 0.35),
  });
  return vars;
}

/** Variables for a preview box that shows one theme in one mode, independent of the page. */
export function scopedVars(
  config: ThemeConfig,
  mode: ThemeMode = config.defaultMode,
): Record<string, string> {
  return {
    ...sharedVars(config),
    ...modeVars(config, mode),
    "--font-serif": fontStack(config.headingFont),
    "--font-sans": fontStack(config.bodyFont),
  };
}

/** True when the config is exactly the original look, which needs no CSS at all. */
export function isClassicLook(config: ThemeConfig): boolean {
  return JSON.stringify(visualPart(config)) === JSON.stringify(visualPart(CLASSIC.config));
}

function visualPart(c: ThemeConfig) {
  const { colors, gradient, headingFont, bodyFont, radius, shadow, pattern, patternOpacity } = c;
  return { colors, gradient, headingFont, bodyFont, radius, shadow, pattern, patternOpacity };
}

const block = (selector: string, vars: Record<string, string>) =>
  `${selector}{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";")}}`;

/** Navigation colours, scoped to the header so its text classes stay readable on any nav colour. */
function navRules(config: ThemeConfig): string {
  const c = config.colors;
  const lightNavIsDark = relativeLuminance(c.navBackground) < 0.25;
  const light: Record<string, string> = lightNavIsDark
    ? {
        "--color-slate-900": "#ffffff",
        "--color-slate-800": "#ffffff",
        "--color-slate-700": c.navText,
        "--color-slate-600": c.navText,
        "--color-slate-500": alpha(c.navText, 0.8),
        "--color-slate-400": alpha(c.navText, 0.7),
        "--color-slate-200": "rgba(255,255,255,0.18)",
        "--color-slate-100": "rgba(255,255,255,0.12)",
        "--color-slate-50": "rgba(255,255,255,0.1)",
        "--color-sky-50": "rgba(255,255,255,0.13)",
        "--color-sky-700": "#ffffff",
      }
    : {
        "--color-slate-900": mix(c.navText, "#000000", 0.35),
        "--color-slate-800": mix(c.navText, "#000000", 0.2),
        "--color-slate-600": c.navText,
      };
  const darkNav: Record<string, string> = {
    "--color-slate-300": c.darkNavText,
    "--color-slate-200": c.darkNavText,
  };
  return (
    `.s2e-nav{background-color:color-mix(in oklab,var(--s2e-nav-bg) 94%,transparent)}` +
    block("html:not(.dark) .s2e-nav", light) +
    block("html.dark .s2e-nav", darkNav)
  );
}

/** The whole stylesheet for a theme; "" for the untouched classic look. */
export function buildThemeCss(config: ThemeConfig): string {
  if (isClassicLook(config)) return "";
  let css =
    // Lining figures everywhere: some serif themes default to old-style digits ("StudyzEarn").
    block("html:root", { ...sharedVars(config), "font-feature-settings": '"lnum" 1' }) +
    block("html:not(.dark)", modeVars(config, "light")) +
    block("html.dark", modeVars(config, "dark")) +
    navRules(config);
  if (config.pattern !== "none" && config.patternOpacity > 0) {
    css += `body,.min-h-screen.bg-slate-50,.min-h-screen.bg-background,.min-h-screen.bg-white{background-image:var(--s2e-pattern)}`;
  }
  if (config.gradient !== "duo") {
    const from =
      config.gradient === "flat"
        ? ensureContrastWithWhite(config.colors.button)
        : ensureContrastWithWhite(config.colors.primary, 4);
    const to =
      config.gradient === "flat" ? from : ensureContrastWithWhite(config.colors.secondary, 4);
    css += `[class*="from-sky-400"][class*="to-blue-"],[class*="from-sky-500"][class*="to-blue-"],[class*="from-sky-600"][class*="to-blue-"]{--tw-gradient-from:${from};--tw-gradient-to:${to}}`;
  }
  return css;
}

export function themeColorMeta(config: ThemeConfig): string {
  return isClassicLook(config) ? "#1e3a8a" : ensureContrastWithWhite(config.colors.primary, 4.5);
}

/** Small, stable fingerprint so clients can tell when something visible changed. */
export function fingerprint(value: unknown): string {
  const s = JSON.stringify(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** A built-in theme by slug, falling back to classic. */
export function builtinOrClassic(slug: string) {
  return BUILTIN_BY_SLUG.get(slug) ?? BUILTIN_BY_SLUG.get(CLASSIC_SLUG)!;
}
