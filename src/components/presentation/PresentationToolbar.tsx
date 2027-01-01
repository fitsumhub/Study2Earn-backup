import { Link } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Home,
  LayoutGrid,
  Maximize2,
  MessageSquareText,
  Minimize2,
} from "lucide-react";

import { TOTAL_SLIDES } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";
import { PresentationTimer } from "./PresentationTimer";
import { DeckBrand } from "./SlidePrimitives";

export function PresentationToolbar({
  currentIndex,
  isFullscreen,
  showNotes,
  showOverview,
  onPrev,
  onNext,
  onToggleOverview,
  onToggleNotes,
  onToggleFullscreen,
  onToggleHelp,
}: {
  currentIndex: number;
  isFullscreen: boolean;
  showNotes: boolean;
  showOverview: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleOverview: () => void;
  onToggleNotes: () => void;
  onToggleFullscreen: () => void;
  onToggleHelp: () => void;
}) {
  const num = String(currentIndex + 1).padStart(2, "0");
  return (
    <header className="s2e-deck-chrome flex h-14 shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-[#080D1D]/95 px-3 backdrop-blur-md sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
          title="Return to Study2Earn home"
        >
          <Home className="size-3.5" />
          <span className="hidden md:inline">Exit</span>
        </Link>
        <div className="hidden lg:block">
          <DeckBrand theme="dark" compact />
        </div>
      </div>

      {/* Center slide navigation */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onPrev}
          disabled={currentIndex === 0}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
          aria-label="Previous slide"
          title="Previous slide (←)"
        >
          <ChevronLeft className="size-4" />
        </button>

        <button
          type="button"
          onClick={onToggleOverview}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-bold text-white transition hover:bg-white/15 s2e-deck-tabular"
          aria-label={`Slide ${currentIndex + 1} of ${TOTAL_SLIDES}. Open overview`}
          title="Open slide overview (O / G)"
        >
          <span>{num}</span>
          <span className="text-slate-400">/</span>
          <span className="text-slate-300">{TOTAL_SLIDES}</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={currentIndex === TOTAL_SLIDES - 1}
          className="inline-flex size-9 items-center justify-center rounded-lg bg-[#155EEF] text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-35"
          aria-label="Next slide"
          title="Next slide (→ / Space)"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-1.5">
        <PresentationTimer />
        <button
          type="button"
          onClick={onToggleNotes}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition",
            showNotes
              ? "border-[#FF8A00]/60 bg-[#FF8A00]/20 text-[#FFB357]"
              : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white",
          )}
          aria-label="Toggle speaker notes"
          aria-pressed={showNotes}
          title="Speaker notes (N)"
        >
          <MessageSquareText className="size-3.5" />
          <span className="hidden xl:inline">Notes</span>
        </button>
        <button
          type="button"
          onClick={onToggleOverview}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition",
            showOverview
              ? "border-[#155EEF]/60 bg-[#155EEF]/25 text-blue-200"
              : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white",
          )}
          aria-label="Toggle slide overview"
          aria-pressed={showOverview}
          title="Slide overview (O / G)"
        >
          <LayoutGrid className="size-3.5" />
          <span className="hidden xl:inline">Grid</span>
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10 hover:text-white"
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          title="Fullscreen (F)"
        >
          {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleHelp}
          className="hidden size-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10 hover:text-white sm:inline-flex"
          aria-label="Keyboard shortcuts help"
          title="Keyboard shortcuts (?)"
        >
          <HelpCircle className="size-4" />
        </button>
      </div>
    </header>
  );
}
