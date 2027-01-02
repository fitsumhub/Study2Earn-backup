import { createContext, useContext } from "react";

import type { SlideTheme } from "@/presentation/data/slides";
import { ROYAL } from "./royal/tokens";

export type DeckThemeId = "signature" | "dark" | "white" | "classic" | "royal";
export type DeckFontId = "editorial" | "classic" | "modern";
export type DeckBgId = "grid" | "clean" | "frame";

export const DECK_THEME_STORAGE_KEY = "s2e-deck-theme";
export const DECK_FONT_STORAGE_KEY = "s2e-deck-font";
export const DECK_BG_STORAGE_KEY = "s2e-deck-bg";
export const DECK_STRIPE_STORAGE_KEY = "s2e-deck-stripe";
export const DECK_BOOKMARKS_STORAGE_KEY = "s2e-deck-bookmarks";

export interface DeckThemeOption {
  id: DeckThemeId;
  name: string;
  tagline: string;
  modeLabel: string;
  swatch: {
    canvas: string;
    surface: string;
    accent: string;
    secondary: string;
    ink: string;
    stripe: string;
  };
}

export const DECK_THEMES: readonly DeckThemeOption[] = [
  {
    id: "signature",
    name: "Rift Valley",
    tagline: "Original alternating dark & warm slides",
    modeLabel: "Mixed",
    swatch: {
      canvas: "#130B0A",
      surface: "#FCF7F5",
      accent: "#9E3B2E",
      secondary: "#DBA01E",
      ink: "#261715",
      stripe: "linear-gradient(90deg, #873226 0 34%, #DBA01E 34% 67%, #0F6973 67% 100%)",
    },
  },
  {
    id: "dark",
    name: "Dark Mode",
    tagline: "Unified deep espresso obsidian deck",
    modeLabel: "Dark",
    swatch: {
      canvas: "#0E0908",
      surface: "#1C1311",
      accent: "#DE7A6A",
      secondary: "#DBA01E",
      ink: "#FAF0EE",
      stripe: "linear-gradient(90deg, #873226 0 34%, #DBA01E 34% 67%, #0F6973 67% 100%)",
    },
  },
  {
    id: "white",
    name: "Pure White",
    tagline: "Crisp minimalist light canvas & slate ink",
    modeLabel: "White",
    swatch: {
      canvas: "#FFFFFF",
      surface: "#F8FAFC",
      accent: "#0F172A",
      secondary: "#2563EB",
      ink: "#0F172A",
      stripe: "linear-gradient(90deg, #0F172A 0 40%, #2563EB 40% 75%, #0EA5E9 75% 100%)",
    },
  },
  {
    id: "classic",
    name: "Classic",
    tagline: "Warm ivory parchment, burgundy & gold",
    modeLabel: "Editorial",
    swatch: {
      canvas: "#FAF6EE",
      surface: "#FFFDF8",
      accent: "#7A2021",
      secondary: "#A67C2E",
      ink: "#221B15",
      stripe: "linear-gradient(90deg, #7A2021 0 42%, #A67C2E 42% 76%, #2C4A43 76% 100%)",
    },
  },
  {
    id: "royal",
    name: "Royal",
    tagline: "Academic white, royal blue & gold",
    modeLabel: "Formal",
    swatch: {
      canvas: ROYAL.bg,
      surface: ROYAL.panel,
      accent: ROYAL.primary,
      secondary: ROYAL.accent,
      ink: ROYAL.text,
      stripe: `linear-gradient(90deg, ${ROYAL.primary} 0 65%, ${ROYAL.accent} 65% 100%)`,
    },
  },
] as const;

export const DECK_FONTS: readonly { id: DeckFontId; label: string; sample: string }[] = [
  { id: "editorial", label: "Editorial", sample: "Fraunces" },
  { id: "classic", label: "Classic", sample: "Georgia" },
  { id: "modern", label: "Modern", sample: "Inter" },
] as const;

export const DECK_BGS: readonly { id: DeckBgId; label: string }[] = [
  { id: "grid", label: "Subtle Grid" },
  { id: "clean", label: "Solid Clean" },
  { id: "frame", label: "Classic Frame" },
] as const;

export function resolveEffectiveTheme(deckTheme: DeckThemeId, slideTheme: SlideTheme): SlideTheme {
  if (deckTheme === "signature") return slideTheme;
  if (deckTheme === "dark") return "dark";
  return "light";
}

export function isLightChromeTheme(deckTheme: DeckThemeId): boolean {
  return deckTheme === "white" || deckTheme === "classic";
}

export function isValidDeckTheme(v: unknown): v is DeckThemeId {
  return v === "signature" || v === "dark" || v === "white" || v === "classic" || v === "royal";
}

export function isValidDeckFont(v: unknown): v is DeckFontId {
  return v === "editorial" || v === "classic" || v === "modern";
}

export function isValidDeckBg(v: unknown): v is DeckBgId {
  return v === "grid" || v === "clean" || v === "frame";
}

export interface DeckThemeContextValue {
  themeId: DeckThemeId;
  fontId: DeckFontId;
  bgId: DeckBgId;
  showStripe: boolean;
  bookmarks: readonly number[];
  setThemeId: (next: DeckThemeId) => void;
  setFontId: (next: DeckFontId) => void;
  setBgId: (next: DeckBgId) => void;
  setShowStripe: (next: boolean) => void;
  toggleBookmark: (slideIndex: number) => void;
  resetAppearance: () => void;
}

const DEFAULT_CONTEXT: DeckThemeContextValue = {
  themeId: "signature",
  fontId: "editorial",
  bgId: "grid",
  showStripe: true,
  bookmarks: [],
  setThemeId: () => {},
  setFontId: () => {},
  setBgId: () => {},
  setShowStripe: () => {},
  toggleBookmark: () => {},
  resetAppearance: () => {},
};

const DeckThemeContext = createContext<DeckThemeContextValue>(DEFAULT_CONTEXT);

export const DeckThemeProvider = DeckThemeContext.Provider;

export function useDeckTheme(): DeckThemeContextValue {
  return useContext(DeckThemeContext);
}
