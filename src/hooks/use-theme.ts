/**
 * Light / dark for this visitor. The stored choice is "light", "dark" or nothing at all, which
 * means "follow the platform theme" (each theme has its own default mode).
 */
import { useCallback, useSyncExternalStore } from "react";

import { isThemePreview } from "@/lib/theme/preview";
import type { ModePreference, ThemeMode } from "@/lib/theme/types";

const STORAGE_KEY = "study2earn-theme";
export const MODE_CHANGE_EVENT = "study2earn-theme-change";

export function readModePreference(): ModePreference {
  if (typeof window === "undefined") return "platform";
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "platform";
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
