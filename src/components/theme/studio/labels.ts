/**
 * Shared human labels and JSON import/export helpers for the Theme Studio components.
 */
import { CLASSIC } from "@/lib/theme/builtin-themes";
import { mergeConfig } from "@/lib/theme/engine";
import type {
  DecorationId,
  GradientStyle,
  ParticleId,
  PatternId,
  ShadowStyle,
  ThemeConfig,
} from "@/lib/theme/types";

export const DECORATION_LABELS: Record<DecorationId, [string, string]> = {
  headerStrip: ["Header border", "A woven strip under the navigation"],
  hanging: ["Hanging ornaments", "Wide screens only, in the side margins"],
  heroMotif: ["Hero illustration", "In the banner and beside wide pages"],
  corners: ["Corner artwork", "Bottom corners on very wide screens"],
  footerBorder: ["Footer border", "A matching band above the footer"],
  logoMark: ["Logo mark", "A tiny symbol on the logo"],
  particles: ["Falling particles", "Gentle motion; never on exams or study pages"],
  skyline: ["Ethiopian landscape", "Mountains, Axum, Gondar and tukuls above the footer"],
};

export const PATTERN_LABELS: Record<PatternId, string> = {
  none: "None",
  tibeb: "Tibeb",
  weave: "Weave",
  lattice: "Cross lattice",
  obelisk: "Axum obelisk",
  daisy: "Daisies",
  waves: "Water",
  coffee: "Coffee beans",
  basket: "Basket",
  snow: "Snow",
  pine: "Pine",
  sparks: "Fireworks",
  crescent: "Crescents",
  geometry: "Stars",
  starfield: "Starfield",
  hearts: "Hearts",
  laurel: "Laurel",
  leaves: "Leaves",
  dots: "Dots",
  fidel: "Ge'ez letters",
  cross: "Ethiopian cross",
};

export const PARTICLE_LABELS: Record<ParticleId, string> = {
  none: "None",
  snow: "Snow",
  petals: "Petals",
  daisies: "Daisies",
  confetti: "Confetti",
  hearts: "Hearts",
  sparks: "Sparkles",
  leaves: "Leaves",
  beans: "Coffee beans",
  drops: "Water drops",
  embers: "Rising embers",
};

export const GRADIENT_LABELS: Record<GradientStyle, { title: string; hint: string }> = {
  duo: { title: "Two tones", hint: "Primary to button" },
  flat: { title: "Flat solid", hint: "No gradient" },
  vivid: { title: "Vivid sweep", hint: "Primary to secondary" },
};

export const SHADOW_LABELS: Record<ShadowStyle, string> = {
  none: "None (flat)",
  soft: "Soft",
  medium: "Medium",
  deep: "Deep",
  tinted: "Brand tinted",
};

export type ThemeTransferPayload = {
  format: "study2earn-theme-v1";
  name: string;
  nameAm?: string;
  description?: string;
  baseSlug?: string;
  config: ThemeConfig;
};

export function serializeThemeExport(theme: {
  slug: string;
  name: string;
  nameAm?: string;
  description?: string;
  sourceSlug?: string | null;
  config: ThemeConfig;
}): string {
  const payload: ThemeTransferPayload = {
    format: "study2earn-theme-v1",
    name: theme.name,
    nameAm: theme.nameAm ?? "",
    description: theme.description ?? "",
    baseSlug: theme.sourceSlug ?? theme.slug,
    config: theme.config,
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadThemeFile(theme: {
  slug: string;
  name: string;
  nameAm?: string;
  description?: string;
  sourceSlug?: string | null;
  config: ThemeConfig;
}) {
  const json = serializeThemeExport(theme);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${theme.slug}.s2e-theme.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export type ParsedImportedTheme = {
  name: string;
  nameAm: string;
  description: string;
  baseSlug: string;
  config: ThemeConfig;
};

export function parseThemeImportJson(rawText: string): ParsedImportedTheme {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error("Paste theme JSON or choose a .json file first.");
  if (trimmed.length > 16000) throw new Error("Theme JSON is too large (max 16 KB).");

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("Invalid JSON syntax. Check brackets and quotes.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Theme JSON must be an object.");
  }

  const rec = parsed as Record<string, unknown>;
  const rawConfig =
    rec.config && typeof rec.config === "object" && !Array.isArray(rec.config)
      ? (rec.config as Record<string, unknown>)
      : rec;

  const hasColorShape =
    rawConfig.colors && typeof rawConfig.colors === "object" && !Array.isArray(rawConfig.colors);
  const hasKnownKey =
    hasColorShape ||
    "defaultMode" in rawConfig ||
    "headingFont" in rawConfig ||
    "pattern" in rawConfig ||
    "radius" in rawConfig;
  if (!hasKnownKey) {
    throw new Error("Could not find theme colors, typography, or layout tokens in that JSON.");
  }

  const config = mergeConfig(CLASSIC.config, rawConfig as Parameters<typeof mergeConfig>[1]);
  const rawName = typeof rec.name === "string" ? rec.name.replace(/[<>]/g, "").trim() : "";
  const rawNameAm = typeof rec.nameAm === "string" ? rec.nameAm.replace(/[<>]/g, "").trim() : "";
  const rawDesc =
    typeof rec.description === "string" ? rec.description.replace(/[<>]/g, "").trim() : "";
  const baseSlug =
    typeof rec.baseSlug === "string" && rec.baseSlug.trim() ? rec.baseSlug.trim() : CLASSIC.slug;

  return {
    name: (rawName || "Imported Theme").slice(0, 60),
    nameAm: rawNameAm.slice(0, 60),
    description: (rawDesc || "Imported custom platform theme.").slice(0, 240),
    baseSlug,
    config,
  };
}
