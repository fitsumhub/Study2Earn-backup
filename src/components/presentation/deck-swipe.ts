import { useEffect, useRef, type RefObject } from "react";

/** Touches that start this close to the side belong to the browser's own back gesture. */
const EDGE_PX = 18;
/** Movement before a touch is read as a horizontal swipe or a vertical scroll. */
const AXIS_LOCK_PX = 10;
/** How much more horizontal than vertical a swipe must be. */
const AXIS_RATIO = 1.4;
const FLICK_SPEED = 0.45;
const FLICK_MIN_PX = 32;

function isEditable(target: Element | null) {
  return Boolean(target?.closest("input, textarea, select, [contenteditable='true']"));
}

/** True when the touch starts in something that scrolls sideways itself. */
function scrollsSideways(target: Element | null, root: HTMLElement) {
  for (let el = target; el && el !== root; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const overflow = window.getComputedStyle(el).overflowX;
      if (overflow === "auto" || overflow === "scroll") return true;
    }
  }
  return false;
}

/**
 * Left and right swipes on the slide. A touch counts only when it is a single finger that moves
 * clearly sideways, so vertical scrolling and pinch zoom keep working. Turn it off while the laser
 * pointer or the pen is in use.
 */
export function useSwipeNavigation(
  ref: RefObject<HTMLElement | null>,
  { enabled, onNext, onPrev }: { enabled: boolean; onNext: () => void; onPrev: () => void },
) {
  const handlers = useRef({ onNext, onPrev });
  useEffect(() => {
    handlers.current = { onNext, onPrev };
  }, [onNext, onPrev]);

  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled) return;

    let start: { x: number; y: number; time: number } | null = null;
    let sideways = false;
    const reset = () => {
      start = null;
      sideways = false;
    };

    const onStart = (e: TouchEvent) => {
      reset();
      if (e.touches.length !== 1) return;
      if ((window.visualViewport?.scale ?? 1) > 1.02) return;
      const touch = e.touches[0];
      if (touch.clientX < EDGE_PX || touch.clientX > window.innerWidth - EDGE_PX) return;
      const target = e.target instanceof Element ? e.target : null;
      if (isEditable(target) || scrollsSideways(target, root)) return;
      start = { x: touch.clientX, y: touch.clientY, time: e.timeStamp };
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) {
        reset();
        return;
      }
      if (sideways) return;
      const dx = Math.abs(e.touches[0].clientX - start.x);
      const dy = Math.abs(e.touches[0].clientY - start.y);
      if (Math.max(dx, dy) < AXIS_LOCK_PX) return;
      if (dx > dy * AXIS_RATIO) sideways = true;
      else reset();
    };

    const onEnd = (e: TouchEvent) => {
      const from = start;
      const wasSideways = sideways;
      reset();
      const touch = e.changedTouches[0];
      if (!from || !wasSideways || !touch) return;
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      const flick = Math.abs(dx) / Math.max(1, e.timeStamp - from.time) > FLICK_SPEED;
      const needed = flick ? FLICK_MIN_PX : Math.min(90, Math.max(48, window.innerWidth * 0.16));
      if (Math.abs(dx) < needed || Math.abs(dx) < Math.abs(dy) * AXIS_RATIO) return;
      if (dx < 0) handlers.current.onNext();
      else handlers.current.onPrev();
    };

    root.addEventListener("touchstart", onStart, { passive: true });
    root.addEventListener("touchmove", onMove, { passive: true });
    root.addEventListener("touchend", onEnd, { passive: true });
    root.addEventListener("touchcancel", reset, { passive: true });
    return () => {
      root.removeEventListener("touchstart", onStart);
      root.removeEventListener("touchmove", onMove);
      root.removeEventListener("touchend", onEnd);
      root.removeEventListener("touchcancel", reset);
    };
  }, [enabled, ref]);
}
