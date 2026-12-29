import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

// Not in the standard DOM lib typings yet — this is the real shape Chromium
// browsers send.
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export type PwaPlatform = "ios" | "android" | "desktop";
export type PwaBrowser = "safari" | "chrome" | "edge" | "firefox" | "samsung" | "inapp" | "other";

function detectIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIOSDevice = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isIOSDevice || isIPadOS;
}

function detectPlatform(): PwaPlatform {
  if (typeof navigator === "undefined") return "desktop";
  if (detectIOS()) return "ios";
  if (/Android/i.test(navigator.userAgent)) return "android";
  return "desktop";
}

function detectBrowser(): PwaBrowser {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/Telegram|FBAN|FBAV|Instagram|Line\/|TikTok/i.test(ua)) return "inapp";
  if (/Edg\//i.test(ua)) return "edge";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/Firefox|FxiOS/i.test(ua)) return "firefox";
  if (/Chrome|CriOS/i.test(ua) && !/Edg\//i.test(ua)) return "chrome";
  if (/Safari/i.test(ua)) return "safari";
  return "other";
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mql = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = (navigator as { standalone?: boolean }).standalone === true;
  return mql || iosStandalone;
}

// ── Shared module-level store so multiple buttons never miss the browser event ──
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
let initialized = false;
const listeners = new Set<() => void>();

type Snapshot = {
  hasPrompt: boolean;
  installed: boolean;
};

let snapshot: Snapshot = { hasPrompt: false, installed: false };

function emit() {
  snapshot = { hasPrompt: deferredPrompt !== null, installed: installedFlag };
  listeners.forEach((cb) => cb());
}

function initListenersOnce() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  installedFlag = detectStandalone();
  snapshot = { hasPrompt: deferredPrompt !== null, installed: installedFlag };

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener("appinstalled", () => {
    installedFlag = true;
    deferredPrompt = null;
    emit();
  });

  const mql = window.matchMedia("(display-mode: standalone)");
  const onDisplayChange = (ev: MediaQueryListEvent) => {
    if (ev.matches) {
      installedFlag = true;
      deferredPrompt = null;
      emit();
    }
  };
  mql.addEventListener?.("change", onDisplayChange);
}

function subscribe(cb: () => void) {
  initListenersOnce();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot(): Snapshot {
  return snapshot;
}

const SERVER_SNAPSHOT: Snapshot = { hasPrompt: false, installed: false };

/**
 * Shared SSR-safe PWA install hook.
 * - Captures `beforeinstallprompt` once globally so Footer, Landing, and modals stay in sync.
 * - Detects platform & browser client-side only (zero hydration mismatch).
 */
export function usePwaInstall() {
  const store = useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
  const [platform, setPlatform] = useState<PwaPlatform>("desktop");
  const [browser, setBrowser] = useState<PwaBrowser>("other");
  const [isIOS, setIsIOS] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    initListenersOnce();
    setIsIOS(detectIOS());
    setPlatform(detectPlatform());
    setBrowser(detectBrowser());
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return null;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (choice.outcome === "accepted") {
        installedFlag = true;
        setJustInstalled(true);
      }
      emit();
      return choice.outcome;
    } finally {
      setInstalling(false);
    }
  }, []);

  return {
    canInstall: !store.installed && store.hasPrompt,
    isIOS: !store.installed && isIOS,
    isInstalled: store.installed,
    justInstalled,
    installing,
    platform,
    browser,
    promptInstall,
  };
}
