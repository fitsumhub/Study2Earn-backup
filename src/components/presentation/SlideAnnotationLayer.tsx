import { Eraser, Undo2, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { cn } from "@/lib/utils";

/** Tallest drawing surface in flow mode, so a long slide cannot ask for an oversized canvas. */
const MAX_INK_HEIGHT = 6000;

const PEN_COLORS = [
  { id: "crimson", label: "Crimson", value: "#DC2626" },
  { id: "gold", label: "Gold", value: "#D97706" },
  { id: "teal", label: "Teal", value: "#0D9488" },
] as const;

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  color: string;
  width: number;
  points: Point[];
}

export function SlideAnnotationLayer({
  slideKey,
  canvasW,
  canvasH,
  followContent,
  laserActive,
  drawActive,
  clearSignal,
  onExitDraw,
}: {
  slideKey: string;
  /** Ink is stored in slide units, so drawings keep their place when the stage is resized. */
  canvasW: number;
  canvasH: number;
  /** In flow mode the ink covers the whole scrolling slide, not just the visible part. */
  followContent: boolean;
  laserActive: boolean;
  drawActive: boolean;
  clearSignal: number;
  onExitDraw: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].value);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ w: canvasW, h: canvasH });
  const inUse = drawActive || strokes.length > 0;

  useLayoutEffect(() => {
    const content = canvasRef.current?.parentElement;
    if (!followContent || !content) {
      setSize({ w: canvasW, h: canvasH });
      return;
    }
    const update = () => {
      const w = content.offsetWidth;
      const h = Math.min(content.offsetHeight, MAX_INK_HEIGHT);
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(content);
    return () => observer.disconnect();
  }, [canvasH, canvasW, followContent]);

  useEffect(() => {
    if (!laserActive || drawActive) {
      setLaserPos(null);
      return;
    }
    const onMove = (e: PointerEvent) => {
      const el = overlayRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside || rect.width <= 0 || rect.height <= 0) {
        setLaserPos(null);
        return;
      }
      setLaserPos({
        x: ((e.clientX - rect.left) / rect.width) * 100,
        y: ((e.clientY - rect.top) / rect.height) * 100,
      });
    };
    const onLeave = () => setLaserPos(null);
    // A finger has no hover, so the dot goes away when the finger is lifted.
    const onTouchEnd = (e: PointerEvent) => {
      if (e.pointerType === "touch") setLaserPos(null);
    };
    window.addEventListener("pointerdown", onMove, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onTouchEnd, { passive: true });
    window.addEventListener("pointercancel", onTouchEnd, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onTouchEnd);
      window.removeEventListener("pointercancel", onTouchEnd);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [laserActive, drawActive]);

  const redraw = useCallback((list: readonly Stroke[], current?: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawOne = (s: Stroke) => {
      if (s.points.length < 2) return;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    };

    for (const s of list) drawOne(s);
    if (current) drawOne(current);
    ctx.globalAlpha = 1;
  }, []);

  // Reset drawings cleanly when moving to a different slide or clearing via shortcut.
  useEffect(() => {
    activeStrokeRef.current = null;
    setStrokes([]);
    redraw([]);
  }, [slideKey, clearSignal, redraw]);

  // Resizing a canvas empties it, so the ink is drawn again when the surface changes.
  useEffect(() => {
    redraw(strokes);
  }, [strokes, redraw, size, inUse]);

  const toCanvasCoords = (e: ReactPointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * size.w,
      y: ((e.clientY - rect.top) / rect.height) * size.h,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawActive || e.button !== 0) return;
    e.stopPropagation();
    const pt = toCanvasCoords(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke: Stroke = { color: penColor, width: 4, points: [pt] };
    activeStrokeRef.current = stroke;
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawActive) return;
    const active = activeStrokeRef.current;
    if (!active) return;
    const pt = toCanvasCoords(e);
    if (!pt) return;
    active.points.push(pt);
    redraw(strokes, active);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture was already released
    }
    if (active.points.length >= 2) {
      setStrokes((prev) => [...prev, active]);
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        width={inUse ? size.w : 1}
        height={inUse ? size.h : 1}
        data-no-advance={drawActive ? "" : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={cn(
          "s2e-deck-chrome absolute inset-0 z-30 h-full w-full touch-none",
          drawActive ? "pointer-events-auto cursor-crosshair" : "pointer-events-none",
        )}
        aria-hidden={!drawActive}
      />

      {laserActive && !drawActive && (
        <div
          ref={overlayRef}
          className="s2e-deck-chrome pointer-events-none absolute inset-0 z-30 overflow-hidden"
          aria-hidden="true"
        >
          {laserPos && (
            <span
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${laserPos.x}%`, top: `${laserPos.y}%` }}
            >
              <span className="block size-3.5 rounded-full bg-[#EF4444] shadow-[0_0_0_5px_rgba(239,68,68,0.28),0_0_18px_rgba(239,68,68,0.9)]" />
            </span>
          )}
        </div>
      )}

      {drawActive && (
        <div
          data-no-advance
          className="s2e-deck-chrome s2e-deck-pen-toolbar fixed right-4 top-5 z-50 flex items-center gap-1.5 rounded-full border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-bg)]/95 px-2.5 py-1.5 text-[var(--deck-chrome-text)] shadow-xl backdrop-blur-md"
          role="toolbar"
          aria-label="Slide drawing tools"
        >
          <span className="px-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--deck-chrome-accent-text)] max-[479px]:hidden">
            Pen
          </span>
          {PEN_COLORS.map((c) => {
            const on = penColor === c.value;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setPenColor(c.value)}
                aria-label={`${c.label} pen`}
                aria-pressed={on}
                className={cn(
                  "size-5 rounded-full border-2 transition",
                  on
                    ? "scale-110 border-white ring-1 ring-black/30"
                    : "border-transparent opacity-75 hover:opacity-100",
                )}
                style={{ backgroundColor: c.value }}
              />
            );
          })}
          <span className="mx-0.5 h-4 w-px bg-[var(--deck-chrome-border)]" />
          <button
            type="button"
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            disabled={strokes.length === 0}
            className="rounded-full p-1 text-[var(--deck-chrome-muted)] transition hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)] disabled:opacity-35"
            aria-label="Undo last stroke"
            title="Undo"
          >
            <Undo2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setStrokes([])}
            disabled={strokes.length === 0}
            className="rounded-full p-1 text-[var(--deck-chrome-muted)] transition hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)] disabled:opacity-35"
            aria-label="Clear annotations"
            title="Clear (C)"
          >
            <Eraser className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onExitDraw}
            className="rounded-full p-1 text-[var(--deck-chrome-muted)] transition hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)]"
            aria-label="Exit draw mode"
            title="Done (D)"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
