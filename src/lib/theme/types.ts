/**
 * Shared types of the theme system (client + server). Nothing here may import server code.
 */
import type { Bilingual } from "../platform/constants";

export const THEME_CATEGORIES = [
  "ethiopian",
  "campuses",
  "regions",
  "academic",
  "seasonal",
  "everyday",
  "custom",
] as const;
export type ThemeCategory = (typeof THEME_CATEGORIES)[number];

export const THEME_CATEGORY_LABELS: Record<ThemeCategory, string> = {
  ethiopian: "Ethiopian culture",
  campuses: "Ethiopian campuses",
  regions: "Ethiopian regions",
  academic: "Academic & focus",
  seasonal: "International seasons",
  everyday: "Professional everyday",
  custom: "Your themes",
};

export type ThemeMode = "light" | "dark";
/** What a visitor asked for: the platform theme's own choice, or a fixed mode. */
export type ModePreference = "platform" | ThemeMode;

// ── Colours ─────────────────────────────────────────────────────────────────

export type ThemeColors = {
  /** Brand colour: links, focus rings, brand text, the "sky" ramp. */
  primary: string;
  /** Second brand colour: the "indigo / violet" ramp and two-colour gradients. */
  secondary: string;
  /** Highlight: XP, badges, gold details. */
  accent: string;
  /** Solid buttons and the end of button gradients. */
  button: string;
  /** Tints the greys so surfaces belong to the palette. */
  neutral: string;
  background: string;
  surface: string;
  text: string;
  mutedText: string;
  border: string;
  darkBackground: string;
  darkSurface: string;
  darkText: string;
  navBackground: string;
  navText: string;
  darkNavBackground: string;
  darkNavText: string;
  /** The three thread colours of the woven tibeb borders. */
  tibeb1: string;
  tibeb2: string;
  tibeb3: string;
};

export type ThemeColorKey = keyof ThemeColors;

export const GRADIENT_STYLES = ["duo", "flat", "vivid"] as const;
export type GradientStyle = (typeof GRADIENT_STYLES)[number];

export const SHADOW_STYLES = ["none", "soft", "medium", "deep", "tinted"] as const;
export type ShadowStyle = (typeof SHADOW_STYLES)[number];

export const FONT_KEYS = [
  "inter",
  "jakarta",
  "poppins",
  "nunito",
  "dmsans",
  "fraunces",
  "playfair",
  "lora",
  "merriweather",
  "cormorant",
  "source-serif",
] as const;
export type FontKey = (typeof FONT_KEYS)[number];

export const PATTERN_IDS = [
  "none",
  "tibeb",
  "weave",
  "lattice",
  "obelisk",
  "daisy",
  "waves",
  "coffee",
  "basket",
  "snow",
  "pine",
  "sparks",
  "crescent",
  "geometry",
  "starfield",
  "hearts",
  "laurel",
  "leaves",
  "dots",
  "fidel",
  "cross",
] as const;
export type PatternId = (typeof PATTERN_IDS)[number];

export const MOTIF_IDS = [
  "none",
  "daisy",
  "meskel-cross",
  "genna",
  "water",
  "easter",
  "coffee",
  "heritage",
  "holly",
  "fireworks",
  "lantern",
  "khatam",
  "heart",
  "laurel",
  "leaf",
  "moon",
  "umbrellas",
  "mesob",
  "bouquet",
  "tibeb",
  "odaa",
  "adwa",
  "axum",
  "tankwa",
  "entoto",
  "campus",
  "simien",
  "stem",
  "medical",
] as const;
export type MotifId = (typeof MOTIF_IDS)[number];

export const PARTICLE_IDS = [
  "none",
  "snow",
  "petals",
  "daisies",
  "confetti",
  "hearts",
  "sparks",
  "leaves",
  "beans",
  "drops",
  "embers",
] as const;
export type ParticleId = (typeof PARTICLE_IDS)[number];

export const DECORATION_IDS = [
  "headerStrip",
  "hanging",
  "heroMotif",
  "corners",
  "footerBorder",
  "logoMark",
  "particles",
  "skyline",
] as const;
export type DecorationId = (typeof DECORATION_IDS)[number];

export const INTENSITIES = ["subtle", "normal", "rich"] as const;
export type Intensity = (typeof INTENSITIES)[number];

export type DecorationSetting = { enabled: boolean; intensity: Intensity };

export type ThemeBanner = {
  enabled: boolean;
  title: string;
  message: string;
  titleAm: string;
  messageAm: string;
  /** ISO date-time the countdown runs to, or "" for no countdown. */
  countdownTo: string;
  linkUrl: string;
  linkLabel: string;
  /** Show the Amharic greeting as the headline, with the English under it. */
  bilingual: boolean;
};

/** Everything an administrator can customise. Built-in themes ship a complete one. */
export type ThemeConfig = {
  defaultMode: ThemeMode;
  colors: ThemeColors;
  gradient: GradientStyle;
  headingFont: FontKey;
  bodyFont: FontKey;
  /** Base corner radius in px (cards use a few px more). */
  radius: number;
  shadow: ShadowStyle;
  pattern: PatternId;
  /** 0–1: how visible the background pattern is. */
  patternOpacity: number;
  motif: MotifId;
  particle: ParticleId;
  decorations: Record<DecorationId, DecorationSetting>;
  animation: { enabled: boolean; speed: "slow" | "normal" };
  banner: ThemeBanner;
};

/** Stored customisations: any subset of the config. */
export type ThemeOverrides = {
  [K in keyof ThemeConfig]?: ThemeConfig[K] extends Record<string, unknown>
    ? Partial<ThemeConfig[K]>
    : ThemeConfig[K];
} & { decorations?: Partial<Record<DecorationId, Partial<DecorationSetting>>> };

export type ThemeMeta = {
  slug: string;
  name: string;
  nameAm: string;
  category: ThemeCategory;
  description: string;
  /** A suggested yearly rule the scheduler can start from. Never applied on its own. */
  suggestedRule?: ScheduleRule | null;
};

export type ThemeDefinition = ThemeMeta & { config: ThemeConfig };

/** A theme as the admin sees it: built-in definition + stored customisations. */
export type ThemeRecord = ThemeDefinition & {
  builtin: boolean;
  enabled: boolean;
  customized: boolean;
  /** Which theme a duplicate started from. */
  sourceSlug: string | null;
  updatedAt: string | null;
};

// ── Scheduling ──────────────────────────────────────────────────────────────

export const RECURRENCES = ["once", "gregorian", "ethiopian", "fasika", "hijri"] as const;
export type Recurrence = (typeof RECURRENCES)[number];

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  once: "One time",
  gregorian: "Every year (Gregorian date)",
  ethiopian: "Every year (Ethiopian date)",
  fasika: "Every year (around Fasika / Ethiopian Easter)",
  hijri: "Every year (Islamic calendar, approximate)",
};

/**
 * When a schedule runs, in the schedule's own timezone. Only the fields of its recurrence are
 * used: `once` uses start/end date-times; the others repeat a start day and a length.
 */
export type ScheduleRule = {
  recurrence: Recurrence;
  /** once: "YYYY-MM-DDTHH:mm" local wall-clock time. */
  startsAt?: string;
  endsAt?: string;
  /** gregorian / ethiopian / hijri: start month (1–13) and day. */
  month?: number;
  day?: number;
  /** fasika: days before (negative) or after Easter Sunday that the theme starts. */
  offsetDays?: number;
  /** How many days a repeating occurrence lasts. */
  durationDays?: number;
  /** hijri: move every occurrence by this many days (moon sighting). */
  adjustDays?: number;
};

export type ThemeSchedule = {
  id: string;
  themeSlug: string;
  title: string;
  rule: ScheduleRule;
  timezone: string;
  /** Higher wins when two schedules overlap. */
  priority: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Occurrence = {
  scheduleId: string;
  themeSlug: string;
  title: string;
  priority: number;
  /** UTC instants. */
  start: string;
  end: string;
};

export type ActivationState = {
  /** The theme shown when no schedule is running. */
  slug: string;
  activatedAt: string | null;
  activatedBy: string | null;
};

export type ResolvedTheme = {
  slug: string;
  source: "default" | "schedule";
  occurrence: Occurrence | null;
  /** Next instant the effective theme may change (ISO), if any. */
  nextChangeAt: string | null;
};

/** The cookie holding the theme a user picked from those the administrator offers. */
export const USER_THEME_COOKIE = "s2e_user_theme";

/** The administrator's rules for user-picked themes. */
export type ThemeChoiceSettings = {
  /** Themes users may pick. Empty means everyone sees the platform theme. */
  slugs: string[];
  /** While a scheduled theme runs, show it to everyone instead of their pick. */
  scheduleOverrides: boolean;
};

export type ThemeChoice = {
  slug: string;
  name: string;
  nameAm: string;
  /** Background, primary and accent, for the picker. */
  swatches: [string, string, string];
};

/** What every visitor receives. */
export type PublicTheme = {
  slug: string;
  name: string;
  nameAm: string;
  config: ThemeConfig;
  source: ResolvedTheme["source"] | "personal";
  until: string | null;
  nextChangeAt: string | null;
  /** Name of the platform theme, which may differ from the one this visitor picked. */
  platformName: string;
  /** Themes this visitor may pick from. */
  choices: ThemeChoice[];
  /** A scheduled theme is running and picks are paused. */
  locked: boolean;
  /** Changes whenever anything visible changes. */
  version: string;
};

export type ThemeEventKind =
  | "activate"
  | "reset"
  | "schedule_start"
  | "schedule_end"
  | "schedule_saved"
  | "schedule_deleted"
  | "customize"
  | "customize_reset"
  | "duplicate"
  | "delete"
  | "enable"
  | "disable";

export type ThemeEvent = {
  id: number;
  themeSlug: string;
  themeName: string;
  kind: ThemeEventKind;
  actorLabel: string;
  note: string;
  at: string;
};

export type BilingualText = Bilingual;
