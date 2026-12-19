/**
 * Light / dark for this visitor. The stored choice is "light", "dark" or nothing at all, which
 * means "follow the platform theme" (each theme has its own default mode).
 */
import { useCallback, useSyncExternalStore } from "react";

import { isThemePreview } from "@/lib/theme/preview";
import {
  STUDY_THEME_SLUGS,
  type ModePreference,
  type StudyThemePreference,
  type StudyThemeSlug,
  type ThemeMode,
} from "@/lib/theme/types";

const STORAGE_KEY = "study2earn-theme";
export const MODE_CHANGE_EVENT = "study2earn-theme-change";

export const STUDY_THEME_KEY = "study2earn-study-theme";
export const STUDY_THEME_EVENT = "study2earn-study-theme-change";

const STUDY_SLUG_SET: ReadonlySet<string> = new Set<StudyThemeSlug>(STUDY_THEME_SLUGS);

export function readModePreference(): ModePreference {
  if (typeof window === "undefined") return "platform";
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "platform";
  } catch {
    return "platform";
  }
}

export function readStudyThemePreference(): StudyThemePreference {
  if (typeof window === "undefined") return "platform";
  try {
    const v = localStorage.getItem(STUDY_THEME_KEY);
    return v && STUDY_SLUG_SET.has(v) ? (v as StudyThemeSlug) : "platform";
  } catch {
    return "platform";
  }
}

export function platformDefaultMode(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-s2e-default-mode") === "dark"
    ? "dark"
    : "light";
}

export function applyMode(mode: ThemeMode) {
  document.documentElement.classList.toggle("dark", mode === "dark");
}

/** Re-apply the right mode (after the platform theme or the preference changed). */
export function syncMode() {
  const pref = readModePreference();
  applyMode(pref === "platform" ? platformDefaultMode() : pref);
  window.dispatchEvent(new Event(MODE_CHANGE_EVENT));
}

// The <html> class is the source of truth: the inline script in __root.tsx sets it before first
// paint, and every change afterwards goes through applyMode.
function currentMode(): ThemeMode {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

// The server can't see the visitor's choice, so it renders the light variant; React re-renders
// with the real one after hydration, so server and client HTML always match.
const serverMode = (): ThemeMode => "light";
const serverPreference = (): ModePreference => "platform";
const serverStudyPreference = (): StudyThemePreference => "platform";

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    syncMode();
    onChange();
  };
  window.addEventListener(MODE_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MODE_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribeStudyTheme(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STUDY_THEME_KEY) return;
    onChange();
  };
  window.addEventListener(STUDY_THEME_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(STUDY_THEME_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function writePreference(pref: ModePreference) {
  // Inside a studio preview the choice must not leak into the administrator's own browser.
  if (isThemePreview()) return;
  try {
    if (pref === "platform") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Storage can be unavailable (private mode); the switch still applies to this visit.
  }
}

export function setModePreference(pref: ModePreference) {
  writePreference(pref);
  applyMode(pref === "platform" ? platformDefaultMode() : pref);
  window.dispatchEvent(new Event(MODE_CHANGE_EVENT));
}

export function setStudyThemePreference(pref: StudyThemePreference) {
  if (!isThemePreview()) {
    try {
      if (pref === "platform") localStorage.removeItem(STUDY_THEME_KEY);
      else localStorage.setItem(STUDY_THEME_KEY, pref);
      // Follow the newly selected study palette's own signature light/dark polarity.
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore private-browsing storage errors.
    }
  }
  window.dispatchEvent(new Event(STUDY_THEME_EVENT));
  window.dispatchEvent(new Event(MODE_CHANGE_EVENT));
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, currentMode, serverMode);
  const preference = useSyncExternalStore(subscribe, readModePreference, serverPreference);

  const toggleTheme = useCallback(() => {
    setModePreference(currentMode() === "dark" ? "light" : "dark");
  }, []);

  return {
    theme,
    isDark: theme === "dark",
    toggleTheme,
    preference,
    setPreference: setModePreference,
  };
}

export function useStudyTheme() {
  const studyTheme = useSyncExternalStore(
    subscribeStudyTheme,
    readStudyThemePreference,
    serverStudyPreference,
  );
  return {
    studyTheme,
    setStudyTheme: setStudyThemePreference,
  };
}
