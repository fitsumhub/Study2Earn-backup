import { useCallback, useSyncExternalStore } from "react";

import type { Lang } from "@/lib/platform/constants";
import { pick, translate, type I18nKey } from "@/lib/platform/i18n";

/**
 * The reader's language for the blog / past-exam pages. Stored in the browser (so it works signed
 * out), applied to <html lang>, and always "en" during server rendering — the choice is applied
 * right after hydration so server and client markup agree.
 */
const KEY = "study2earn-lang";
const listeners = new Set<() => void>();
let current: Lang = "en";
let ready = false;

function apply() {
  if (typeof document !== "undefined") document.documentElement.lang = current;
}

function init() {
  if (ready || typeof window === "undefined") return;
  ready = true;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "am" || saved === "en") current = saved;
    else if (navigator.language?.toLowerCase().startsWith("am")) current = "am";
  } catch {
    /* private mode: keep the default */
  }
  apply();
}

export function setLang(next: Lang) {
  init();
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* ignore */
  }
  apply();
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  init();
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY && (e.newValue === "am" || e.newValue === "en")) {
      current = e.newValue;
      apply();
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLang() {
  const lang = useSyncExternalStore(
    subscribe,
    () => {
      init();
      return current;
    },
    () => "en" as Lang,
  );
  const t = useCallback(
    (key: I18nKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );
  /** Amharic text when the reader chose Amharic and it exists, else the English one. */
  const text = useCallback(
    (english: string | null | undefined, amharic: string | null | undefined) =>
      pick(lang, english, amharic),
    [lang],
  );
  return { lang, setLang, t, text, isAmharic: lang === "am" };
}
