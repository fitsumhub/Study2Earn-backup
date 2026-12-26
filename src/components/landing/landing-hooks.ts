import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { LocalText } from "@/content/landingContent";
import { useLang } from "@/hooks/use-lang";

/** Search params the sign-in page passes on to /register (same as its own tabs do). */
export type RegisterSearch = { redirect: string | undefined; ref: string | undefined };

/** Picks the Amharic text when Amharic is chosen and translated, otherwise the English. */
export function useLandingText() {
  const { text } = useLang();
  return (value: LocalText | undefined | null): string => {
    if (!value) return "";
    return text(value.en, value.am || null);
  };
}

const numberFormat = new Intl.NumberFormat("en-US");

/** 1240 → "1,240", the same grouping on the server and in every browser. */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Replaces `{name}` placeholders in landing copy with live values; unknown names stay as written. */
export function fillText(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/** True while at least `threshold` of the element is on screen. Starts false (also on the server). */
export function useInView<T extends HTMLElement>(threshold = 0.5) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold,
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref, inView] as const;
}

/** Follows a CSS media query. The server assumes it does not match, then the client catches up. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Tilts an element toward the pointer. Only for a fine pointer (mouse, trackpad) and never when the
 * visitor asks for reduced motion. `restX` / `restY` are the angles the element keeps at rest.
 */
export function useTilt<T extends HTMLElement>(maxDeg: number, restX = 0, restY = 0) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || maxDeg <= 0) return;
    const canTilt = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!canTilt || reduced) return;

    // Listen and measure on the parent, which does not move. On the tilted element itself, the tilt
    // can pull an edge out from under a still pointer (a false pointerleave) and shift the box the
    // angles are computed from.
    const host = el.parentElement ?? el;
    let frame = 0;
    const settle = () => {
      window.cancelAnimationFrame(frame);
      el.style.setProperty("--s2e-rx", `${restX}deg`);
      el.style.setProperty("--s2e-ry", `${restY}deg`);
      el.style.setProperty("--s2e-glare", "0");
    };
    const onMove = (event: PointerEvent) => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const box = host.getBoundingClientRect();
        const px = clamp((event.clientX - box.left) / box.width);
        const py = clamp((event.clientY - box.top) / box.height);
        el.style.setProperty("--s2e-ry", `${((px - 0.5) * 2 * maxDeg).toFixed(2)}deg`);
        el.style.setProperty("--s2e-rx", `${((0.5 - py) * 2 * maxDeg).toFixed(2)}deg`);
        el.style.setProperty("--s2e-mx", `${(px * 100).toFixed(1)}%`);
        el.style.setProperty("--s2e-my", `${(py * 100).toFixed(1)}%`);
        el.style.setProperty("--s2e-glare", "1");
      });
    };

    settle();
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", settle);
    return () => {
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", settle);
      settle();
    };
  }, [maxDeg, restX, restY]);

  return ref;
}

function smoothUnlessReduced(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

export function scrollToSection(id: string) {
  const element = document.getElementById(id);
  if (!element) return;
  element.scrollIntoView({ behavior: smoothUnlessReduced(), block: "start" });
}

export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: smoothUnlessReduced() });
}
