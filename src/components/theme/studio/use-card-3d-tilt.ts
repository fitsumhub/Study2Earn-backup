/**
 * Pointer-driven 3D tilt hook that writes CSS custom properties directly to the target element
 * inside `requestAnimationFrame` so gallery cards and hero previews tilt at 60fps with zero
 * React re-renders. Respects `prefers-reduced-motion` and ignores touch pointers.
 */
import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

export interface Card3DTiltOptions {
  /** Maximum X/Y rotation in degrees at the card edges. Defaults to `6`. */
  maxTilt?: number;
}

const DEFAULT_VARS: Record<string, string> = {
  "--s2e-rx": "0deg",
  "--s2e-ry": "0deg",
  "--s2e-px": "0",
  "--s2e-py": "0",
  "--s2e-mx": "50%",
  "--s2e-my": "32%",
};

export function useCard3DTilt<T extends HTMLElement>({ maxTilt = 6 }: Card3DTiltOptions = {}) {
  const ref = useRef<T | null>(null);
  const rafId = useRef<number | null>(null);
  const reducedMotion = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotion.current = e.matches;
      if (e.matches && ref.current) {
        for (const [k, v] of Object.entries(DEFAULT_VARS)) {
          ref.current.style.setProperty(k, v);
        }
        ref.current.removeAttribute("data-tilting");
      }
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
      if (rafId.current !== null) {
        cancelAnimationFrame(rafId.current);
        rafId.current = null;
      }
    };
  }, []);

  const updateTilt = useCallback(
    (clientX: number, clientY: number) => {
      if (reducedMotion.current || !ref.current) return;
      if (rafId.current !== null) cancelAnimationFrame(rafId.current);
      rafId.current = requestAnimationFrame(() => {
        rafId.current = null;
        const el = ref.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
        const rx = -ny * maxTilt;
        const ry = nx * maxTilt;

        el.setAttribute("data-tilting", "true");
        el.style.setProperty("--s2e-rx", `${rx.toFixed(2)}deg`);
        el.style.setProperty("--s2e-ry", `${ry.toFixed(2)}deg`);
        el.style.setProperty("--s2e-px", nx.toFixed(3));
        el.style.setProperty("--s2e-py", ny.toFixed(3));
        el.style.setProperty("--s2e-mx", `${((nx + 1) * 50).toFixed(1)}%`);
        el.style.setProperty("--s2e-my", `${((ny + 1) * 50).toFixed(1)}%`);
      });
    },
    [maxTilt],
  );

  const resetTilt = useCallback(() => {
    if (rafId.current !== null) {
      cancelAnimationFrame(rafId.current);
      rafId.current = null;
    }
    const el = ref.current;
    if (!el) return;
    el.removeAttribute("data-tilting");
    for (const [k, v] of Object.entries(DEFAULT_VARS)) {
      el.style.setProperty(k, v);
    }
  }, []);

  const tiltHandlers = {
    onPointerEnter: (e: ReactPointerEvent<T>) => {
      if (e.pointerType === "touch") return;
      updateTilt(e.clientX, e.clientY);
    },
    onPointerMove: (e: ReactPointerEvent<T>) => {
      if (e.pointerType === "touch") return;
      updateTilt(e.clientX, e.clientY);
    },
    onPointerLeave: resetTilt,
    onPointerCancel: resetTilt,
  };

  return { ref, tiltHandlers };
}
