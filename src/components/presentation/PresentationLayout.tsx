import { Keyboard, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { SLIDES_META, TOTAL_SLIDES } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";
import "./presentation.css";
import { PresentationToolbar } from "./PresentationToolbar";
import { SlideOverview } from "./SlideOverview";
import { SlideProgress } from "./SlideProgress";
import { SlideRenderer } from "./SlideRenderer";
import { SpeakerNotes } from "./SpeakerNotes";

const CANVAS_W = 1280;
const CANVAS_H = 720;
const SESSION_KEY = "s2e-presentation-slide";

function parseInitialSlide(): number {
  if (typeof window === "undefined") return 0;
  const hashMatch = /^#slide-(\d+)$/.exec(window.location.hash);
  if (hashMatch) {
    const n = Number(hashMatch[1]) - 1;
    if (n >= 0 && n < TOTAL_SLIDES) return n;
  }
  try {
    const saved = Number(sessionStorage.getItem(SESSION_KEY));
    if (Number.isInteger(saved) && saved >= 0 && saved < TOTAL_SLIDES) return saved;
  } catch {
    // ignore storage errors
  }
  return 0;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

const SHORTCUTS = [
  { keys: "→ / Space", desc: "Next slide" },
  { keys: "← / PageUp", desc: "Previous slide" },
  { keys: "Home", desc: "First slide" },
  { keys: "End", desc: "Last slide" },
  { keys: "F", desc: "Toggle fullscreen" },
  { keys: "O / G", desc: "Toggle slide overview" },
  { keys: "N", desc: "Toggle speaker notes" },
  { keys: "Esc", desc: "Close overlays / exit fullscreen" },
  { keys: "?", desc: "Show / hide shortcuts" },
];

export function PresentationLayout() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const [hydrated, setHydrated] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scale, setScale] = useState(1);
  const [isCompact, setIsCompact] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setCurrentIndex(parseInitialSlide());
    setHydrated(true);
    const onHashChange = () => {
      const m = /^#slide-(\d+)$/.exec(window.location.hash);
      if (m) {
        const n = Number(m[1]) - 1;
        if (n >= 0 && n < TOTAL_SLIDES) {
          setCurrentIndex((prev) => {
            setDirection(n >= prev ? "next" : "prev");
            return n;
          });
        }
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(SESSION_KEY, String(currentIndex));
      window.history.replaceState(null, "", `#slide-${currentIndex + 1}`);
    } catch {
      // ignore
    }
  }, [currentIndex, hydrated]);

  useEffect(() => {
    const updateScale = () => {
      const el = stageRef.current;
      if (!el) return;
      const vw = window.innerWidth;
      setIsCompact(vw < 768);
      const padX = vw < 1024 ? 12 : 28;
      const padY = vw < 1024 ? 12 : 20;
      const availW = Math.max(320, el.clientWidth - padX * 2);
      const availH = Math.max(240, el.clientHeight - padY * 2);
      setScale(Math.min(availW / CANVAS_W, availH / CANVAS_H, 1.35));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener("resize", updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, [showNotes]);

  const goTo = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, next));
      setDirection(clamped >= currentIndex ? "next" : "prev");
      setCurrentIndex(clamped);
    },
    [currentIndex],
  );

  const goNext = useCallback(() => goTo(currentIndex + 1), [currentIndex, goTo]);
  const goPrev = useCallback(() => goTo(currentIndex - 1), [currentIndex, goTo]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (rootRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by browser policy
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Escape") {
        if (showHelp) {
          setShowHelp(false);
          return;
        }
        if (showOverview) {
          setShowOverview(false);
          return;
        }
        if (showNotes) {
          setShowNotes(false);
          return;
        }
        return;
      }

      if (showOverview && (e.key === "o" || e.key === "O" || e.key === "g" || e.key === "G")) {
        e.preventDefault();
        setShowOverview(false);
        return;
      }
      if (showOverview) return;

      switch (e.key) {
        case "ArrowRight":
        case "PageDown":
          e.preventDefault();
          goNext();
          break;
        case " ":
          if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)
            return;
          e.preventDefault();
          goNext();
          break;
        case "ArrowLeft":
        case "PageUp":
          e.preventDefault();
          goPrev();
          break;
        case "Home":
          e.preventDefault();
          goTo(0);
          break;
        case "End":
          e.preventDefault();
          goTo(TOTAL_SLIDES - 1);
          break;
        case "f":
        case "F":
          e.preventDefault();
          void toggleFullscreen();
          break;
        case "o":
        case "O":
        case "g":
        case "G":
          e.preventDefault();
          setShowOverview((v) => !v);
          break;
        case "n":
        case "N":
          e.preventDefault();
          setShowNotes((v) => !v);
          break;
        case "?":
          e.preventDefault();
          setShowHelp((v) => !v);
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, goTo, showHelp, showNotes, showOverview, toggleFullscreen]);

  const activeSlide = SLIDES_META[currentIndex] ?? SLIDES_META[0];

  return (
    <div
      ref={rootRef}
      className="s2e-deck fixed inset-0 flex flex-col overflow-hidden bg-[#050914] text-white"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || isEditableTarget(e.target)) return;
        const endX = e.changedTouches[0]?.clientX;
        if (typeof endX !== "number") return;
        const dx = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) > 55) {
          if (dx < 0) goNext();
          else goPrev();
        }
      }}
    >
      <SlideProgress currentIndex={currentIndex} onSelect={goTo} />

      <main
        ref={stageRef}
        className={cn(
          "relative flex min-h-0 flex-1 items-center justify-center bg-radial from-[#0D1631] via-[#070B18] to-[#04070F]",
          isCompact ? "justify-start overflow-x-auto overflow-y-auto px-2 py-3" : "overflow-hidden",
        )}
      >
        {isCompact ? (
          <div className="mx-auto my-auto flex w-full flex-col items-center gap-2">
            <div className="rounded-md bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
              Swipe left/right to navigate · Scroll slide horizontally if zoomed
            </div>
            <div className="w-full overflow-x-auto rounded-xl border border-white/15 shadow-2xl s2e-deck-scroll">
              <div
                style={{ width: CANVAS_W * 0.72, height: CANVAS_H * 0.72 }}
                className="overflow-hidden"
              >
                <div
                  style={{
                    width: CANVAS_W,
                    height: CANVAS_H,
                    transform: "scale(0.72)",
                    transformOrigin: "top left",
                  }}
                >
                  <div
                    key={activeSlide.slug}
                    className={cn(
                      "h-full w-full",
                      direction === "next" ? "s2e-slide-enter-next" : "s2e-slide-enter-prev",
                    )}
                  >
                    <SlideRenderer meta={activeSlide} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="relative shrink-0 overflow-hidden rounded-2xl border border-white/10 shadow-[0_30px_100px_rgba(0,0,0,0.7)]"
            style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}
          >
            <div
              style={{
                width: CANVAS_W,
                height: CANVAS_H,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
              }}
            >
              <div
                key={activeSlide.slug}
                className={cn(
                  "h-full w-full",
                  direction === "next" ? "s2e-slide-enter-next" : "s2e-slide-enter-prev",
                )}
              >
                <SlideRenderer meta={activeSlide} />
              </div>
            </div>
          </div>
        )}
      </main>

      <SpeakerNotes open={showNotes} slide={activeSlide} onClose={() => setShowNotes(false)} />

      <PresentationToolbar
        currentIndex={currentIndex}
        isFullscreen={isFullscreen}
        showNotes={showNotes}
        showOverview={showOverview}
        onPrev={goPrev}
        onNext={goNext}
        onToggleOverview={() => setShowOverview((v) => !v)}
        onToggleNotes={() => setShowNotes((v) => !v)}
        onToggleFullscreen={() => void toggleFullscreen()}
        onToggleHelp={() => setShowHelp((v) => !v)}
      />

      <SlideOverview
        open={showOverview}
        currentIndex={currentIndex}
        onSelect={goTo}
        onClose={() => setShowOverview(false)}
      />

      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0F172A] p-6 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Keyboard className="size-5 text-[#4D8EFF]" />
                <h2 className="text-base font-bold">Keyboard Shortcuts</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close keyboard shortcuts"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="divide-y divide-white/10">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-slate-300">{s.desc}</span>
                  <kbd className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
