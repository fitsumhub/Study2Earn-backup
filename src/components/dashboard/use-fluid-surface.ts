import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

export interface FluidSurfaceOptions {
  /** Maximum X/Y tilt in degrees at card edges. Keep subtle (2-3.5deg) for executive feel. */
  maxTilt?: number;
  /** Exponential damping stiffness per second. Higher = snappier, lower = more viscous/watery. */
  damping?: number;
}

const REST_VARS: Record<string, string> = {
  "--s2e-rx": "0deg",
  "--s2e-ry": "0deg",
  "--s2e-px": "0",
  "--s2e-py": "0",
  "--s2e-mx": "50%",
  "--s2e-my": "32%",
  "--s2e-hover": "0",
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Water-smooth inertial pointer-tracking hook.
 * Uses frame-rate-independent exponential damping inside requestAnimationFrame so tilt,
 * border spotlight, caustic glow, and inner depth parallax glide smoothly across 60/120/144Hz
 * displays and settle back to rest without snapping.
 */
export function useFluidSurface<T extends HTMLElement>({
  maxTilt = 2.6,
  damping = 11,
}: FluidSurfaceOptions = {}) {
  const ref = useRef<T | null>(null);
  const rafId = useRef<number | null>(null);
  const lastTime = useRef<number>(0);
  const reducedMotion = useRef(false);

  const target = useRef({ nx: 0, ny: 0, mx: 50, my: 32, hover: 0 });
  const current = useRef({ nx: 0, ny: 0, mx: 50, my: 32, hover: 0 });

  const applyVars = useCallback(
    (el: T, state: typeof current.current) => {
      const rx = -state.ny * maxTilt;
      const ry = state.nx * maxTilt;
      el.style.setProperty("--s2e-rx", `${rx.toFixed(3)}deg`);
      el.style.setProperty("--s2e-ry", `${ry.toFixed(3)}deg`);
      el.style.setProperty("--s2e-px", state.nx.toFixed(4));
      el.style.setProperty("--s2e-py", state.ny.toFixed(4));
      el.style.setProperty("--s2e-mx", `${state.mx.toFixed(2)}%`);
      el.style.setProperty("--s2e-my", `${state.my.toFixed(2)}%`);
      el.style.setProperty("--s2e-hover", state.hover.toFixed(3));
    },
    [maxTilt],
  );

  const stopLoop = useCallback(() => {
    if (rafId.current !== null) {
      cancelAnimationFrame(rafId.current);
      rafId.current = null;
    }
    lastTime.current = 0;
  }, []);

  const tick = useCallback(
    (now: number) => {
      const el = ref.current;
      if (!el) {
        stopLoop();
        return;
      }

      const prev = lastTime.current || now;
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      lastTime.current = now;

      // Frame-rate-independent exponential smoothing ("smooth like water")
      const alpha = 1 - Math.exp(-damping * dt);
      const t = target.current;
      const c = current.current;

      c.nx += (t.nx - c.nx) * alpha;
      c.ny += (t.ny - c.ny) * alpha;
      c.mx += (t.mx - c.mx) * alpha;
      c.my += (t.my - c.my) * alpha;
      c.hover += (t.hover - c.hover) * alpha;

      applyVars(el, c);

      const settled =
        Math.abs(t.nx - c.nx) < 0.001 &&
        Math.abs(t.ny - c.ny) < 0.001 &&
        Math.abs(t.mx - c.mx) < 0.05 &&
        Math.abs(t.my - c.my) < 0.05 &&
        Math.abs(t.hover - c.hover) < 0.004;

      if (settled) {
        c.nx = t.nx;
        c.ny = t.ny;
        c.mx = t.mx;
        c.my = t.my;
        c.hover = t.hover;
        applyVars(el, c);
        if (t.hover === 0) {
          el.removeAttribute("data-fluid-active");
        }
        stopLoop();
        return;
      }

      rafId.current = requestAnimationFrame(tick);
    },
    [applyVars, damping, stopLoop],
  );

  const ensureLoop = useCallback(() => {
    if (reducedMotion.current || rafId.current !== null) return;
    lastTime.current = 0;
    rafId.current = requestAnimationFrame(tick);
  }, [tick]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion.current = mq.matches;

    const onChange = (e: MediaQueryListEvent) => {
      reducedMotion.current = e.matches;
      if (e.matches && ref.current) {
        stopLoop();
        target.current = { nx: 0, ny: 0, mx: 50, my: 32, hover: 0 };
        current.current = { nx: 0, ny: 0, mx: 50, my: 32, hover: 0 };
        for (const [k, v] of Object.entries(REST_VARS)) {
          ref.current.style.setProperty(k, v);
        }
        ref.current.removeAttribute("data-fluid-active");
      }
    };

    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
      stopLoop();
    };
  }, [stopLoop]);

  const updatePointer = useCallback(
    (clientX: number, clientY: number) => {
      if (reducedMotion.current || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));

      target.current = {
        nx,
        ny,
        mx: (nx + 1) * 50,
        my: (ny + 1) * 50,
        hover: 1,
      };
      ref.current.setAttribute("data-fluid-active", "true");
      ensureLoop();
    },
    [ensureLoop],
  );

  const resetPointer = useCallback(() => {
    target.current = { nx: 0, ny: 0, mx: 50, my: 32, hover: 0 };
    if (!reducedMotion.current && ref.current) {
      ensureLoop();
    }
  }, [ensureLoop]);

  const triggerRipple = useCallback((clientX: number, clientY: number) => {
    if (reducedMotion.current || !ref.current) return;
    const el = ref.current;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rx = ((clientX - rect.left) / rect.width) * 100;
    const ry = ((clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--s2e-ripple-x", `${rx.toFixed(1)}%`);
    el.style.setProperty("--s2e-ripple-y", `${ry.toFixed(1)}%`);
    el.removeAttribute("data-fluid-ripple");
    // Force style recalc so consecutive clicks re-trigger the ripple cleanly
    void el.offsetWidth;
    el.setAttribute("data-fluid-ripple", "true");
  }, []);

  const surfaceHandlers = {
    onPointerEnter: (e: ReactPointerEvent<T>) => {
      if (e.pointerType === "touch") return;
      updatePointer(e.clientX, e.clientY);
    },
    onPointerMove: (e: ReactPointerEvent<T>) => {
      if (e.pointerType === "touch") return;
      updatePointer(e.clientX, e.clientY);
    },
    onPointerDown: (e: ReactPointerEvent<T>) => {
      triggerRipple(e.clientX, e.clientY);
    },
    onPointerLeave: resetPointer,
    onPointerCancel: resetPointer,
  };

  return { ref, surfaceHandlers };
}

/**
 * Smoothly interpolates a numeric KPI value on mount and whenever `target` changes,
 * using an ease-out-quartic curve so counters roll smoothly like water.
 */
export function useAnimatedNumber(target: number, durationMs = 820): number {
  const safeTarget = Number.isFinite(target) ? target : 0;
  const [display, setDisplay] = useState<number>(() => (prefersReducedMotion() ? safeTarget : 0));
  const currentRef = useRef<number>(prefersReducedMotion() ? safeTarget : 0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    const from = currentRef.current;
    const to = safeTarget;
    if (from === to) return;

    let raf = 0;
    const start = performance.now();

    const step = (now: number) => {
      // The first frame can carry a time from before `start`; without the floor it shows a negative.
      const elapsed = Math.max(0, now - start);
      const t = Math.min(1, elapsed / durationMs);
      // Ease-out quintic for an effortless liquid deceleration at the end
      const eased = 1 - Math.pow(1 - t, 5);
      const val = Math.round(from + (to - from) * eased);

      if (val !== currentRef.current) {
        currentRef.current = val;
        setDisplay(val);
      }

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplay(to);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [safeTarget, durationMs]);

  return display;
}
