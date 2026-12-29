import { useCallback, useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

interface Use3DCardTiltOptions {
  /** Maximum X/Y tilt rotation in degrees (default 7). */
  maxDeg?: number;
}

/**
 * Zero-re-render 60fps pointer-tracking 3D tilt & spotlight hook.
 * Updates CSS custom properties (--rx, --ry, --mx, --my, --gx, --gy) directly on the
 * element via requestAnimationFrame and gracefully no-ops under prefers-reduced-motion.
 */
export function use3DCardTilt<T extends HTMLElement = HTMLDivElement>({
  maxDeg = 7,
}: Use3DCardTiltOptions = {}) {
  const ref = useRef<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const reducedRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedRef.current = e.matches;
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const resetVars = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "50%");
    el.style.setProperty("--gx", "50%");
    el.style.setProperty("--gy", "50%");
    el.removeAttribute("data-tilting");
  }, []);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<T>) => {
      if (reducedRef.current || e.pointerType === "touch") return;
      const el = ref.current;
      if (!el) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
        const nx = px * 2 - 1;
        const ny = py * 2 - 1;
        const rx = (-ny * maxDeg).toFixed(2);
        const ry = (nx * maxDeg).toFixed(2);
        el.style.setProperty("--rx", `${rx}deg`);
        el.style.setProperty("--ry", `${ry}deg`);
        el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        el.style.setProperty("--gx", `${((1 - px) * 100).toFixed(1)}%`);
        el.style.setProperty("--gy", `${((1 - py) * 100).toFixed(1)}%`);
        el.setAttribute("data-tilting", "true");
      });
    },
    [maxDeg],
  );

  const onPointerLeave = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    resetVars();
  }, [resetVars]);

  return {
    ref,
    tiltHandlers: {
      onPointerMove,
      onPointerLeave,
      onPointerCancel: onPointerLeave,
    },
  };
}
