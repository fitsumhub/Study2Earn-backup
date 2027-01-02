import { Link } from "@tanstack/react-router";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Home,
  LayoutGrid,
  Maximize2,
  MessageSquareText,
  Minimize2,
  MoreHorizontal,
  Palette,
  PenTool,
  Pointer,
  Printer,
  Sparkles,
} from "lucide-react";

import { TOTAL_SLIDES, type SlideMeta } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";
import type { DeckToolbarKind } from "./deck-layout";
import { DECK_THEMES, isLightChromeTheme, useDeckTheme } from "./deck-theme";
import { DeckMoreSheet, type DeckTool } from "./DeckMoreSheet";
import { PresentationTimer } from "./PresentationTimer";
import { DeckBrand } from "./SlidePrimitives";

const ICON_BUTTON =
  "inline-flex size-8 items-center justify-center rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] text-[var(--deck-chrome-text)] transition hover:border-[var(--deck-chrome-accent)]/50 hover:bg-[var(--deck-chrome-hover)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:size-9";
const CHIP =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition active:scale-95 sm:h-9 sm:px-2.5";
const IDLE =
  "border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] text-[var(--deck-chrome-sub)] hover:border-[var(--deck-chrome-accent)]/50 hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)]";
const ACTIVE =
  "border-[var(--deck-chrome-accent-border)] bg-[var(--deck-chrome-accent,#873226)] text-white shadow-sm hover:bg-[var(--deck-chrome-accent-strong)]";
/** The bar itself. The fallbacks keep it readable if the deck's stylesheet is late or missing. */
const BAR_TONE = {
  dark: "bg-[var(--deck-chrome-bg,#0f0908)] text-[var(--deck-chrome-text,#faf0ee)]",
  light: "bg-[var(--deck-chrome-bg,#ffffff)] text-[var(--deck-chrome-text,#0f172a)]",
};
/** Small screens: every target is at least 44px. */
const TOUCH_BUTTON =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] text-[var(--deck-chrome-text)] transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35";
const TOUCH_NEXT =
  "inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-[var(--deck-chrome-accent-border)] bg-[var(--deck-chrome-accent,#873226)] text-white shadow-sm transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35";

export function PresentationToolbar({
  kind,
  sheetContainer,
  moreOpen,
  onMoreOpenChange,
  currentIndex,
  slide,
  step = 0,
  maxStep = 0,
  isFullscreen,
  showNotes,
  showOverview,
  showThemes,
  laserActive,
  drawActive,
  canPrev,
  canNext,
  motionOn,
  motionLocked,
  onPrev,
  onNext,
  onToggleOverview,
  onToggleNotes,
  onToggleThemes,
  onToggleLaser,
  onToggleDraw,
  onPrint,
  onToggleFullscreen,
  onToggleHelp,
  onToggleMotion,
}: {
  kind: DeckToolbarKind;
  /** Element that holds the "More" sheet, so it stays inside the deck (and its fullscreen). */
  sheetContainer: HTMLElement | null;
  moreOpen: boolean;
  onMoreOpenChange: (open: boolean) => void;
  currentIndex: number;
  slide?: SlideMeta;
  step?: number;
  maxStep?: number;
  isFullscreen: boolean;
  showNotes: boolean;
  showOverview: boolean;
  showThemes: boolean;
  laserActive: boolean;
  drawActive: boolean;
  canPrev: boolean;
  canNext: boolean;
  motionOn: boolean;
  /** True when the system asks for reduced motion: animations stay off and the button is locked. */
  motionLocked: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleOverview: () => void;
  onToggleNotes: () => void;
  onToggleThemes: () => void;
  onToggleLaser: () => void;
  onToggleDraw: () => void;
  onPrint: () => void;
  onToggleFullscreen: () => void;
  onToggleHelp: () => void;
  onToggleMotion: () => void;
}) {
  const { themeId, bookmarks, toggleBookmark } = useDeckTheme();
  const chromeTone = isLightChromeTheme(themeId) ? "light" : "dark";
  const activeTheme = DECK_THEMES.find((t) => t.id === themeId) ?? DECK_THEMES[0];
  const isBookmarked = bookmarks.includes(currentIndex);
  const num = String(currentIndex + 1).padStart(2, "0");
  const showBeatPips = motionOn && maxStep > 0 && maxStep <= 8;

  if (kind !== "full") {
    const tools: DeckTool[] = [
      { id: "themes", label: "Theme studio", icon: Palette, onSelect: onToggleThemes },
      {
        id: "bookmark",
        label: isBookmarked ? "Bookmarked" : "Bookmark",
        icon: Bookmark,
        active: isBookmarked,
        staysOpen: true,
        onSelect: () => toggleBookmark(currentIndex),
      },
      {
        id: "laser",
        label: "Laser pointer",
        icon: Pointer,
        active: laserActive,
        onSelect: onToggleLaser,
      },
      { id: "draw", label: "Draw", icon: PenTool, active: drawActive, onSelect: onToggleDraw },
      {
        id: "motion",
        label: motionOn ? "Motion on" : "Motion off",
        icon: Sparkles,
        active: motionOn,
        disabled: motionLocked,
        staysOpen: true,
        onSelect: onToggleMotion,
      },
      {
        id: "notes",
        label: "Notes",
        icon: MessageSquareText,
        active: showNotes,
        onSelect: onToggleNotes,
      },
      { id: "grid", label: "Slide grid", icon: LayoutGrid, onSelect: onToggleOverview },
      { id: "print", label: "Print / PDF", icon: Printer, onSelect: onPrint },
      {
        id: "fullscreen",
        label: isFullscreen ? "Exit fullscreen" : "Fullscreen",
        icon: isFullscreen ? Minimize2 : Maximize2,
        active: isFullscreen,
        onSelect: onToggleFullscreen,
      },
      { id: "help", label: "Shortcuts", icon: HelpCircle, onSelect: onToggleHelp },
    ];
    const rail = kind === "rail";

    return (
      <header
        className={cn(
          "s2e-deck-chrome s2e-deck-toolbar flex shrink-0 items-center border-[var(--deck-chrome-border)]",
          BAR_TONE[chromeTone],
          rail
            ? "s2e-deck-toolbar-rail flex-col justify-between border-l"
            : "s2e-deck-toolbar-bar justify-center gap-2 border-t",
        )}
      >
        <button
          type="button"
          onClick={onPrev}
          disabled={!canPrev}
          className={cn(TOUCH_BUTTON, rail && "order-3")}
          aria-label="Previous slide"
        >
          <ChevronLeft className="size-5" />
        </button>

        <button
          type="button"
          onClick={onToggleOverview}
          className={cn(
            "flex min-h-11 min-w-0 flex-col items-center justify-center rounded-xl transition active:scale-[0.98]",
            rail
              ? "order-2 w-11 leading-tight"
              : "flex-1 border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] px-3 sm:max-w-sm",
          )}
          aria-label={`Slide ${currentIndex + 1} of ${TOTAL_SLIDES}. Open overview`}
        >
          <span
            className={cn(
              "font-mono font-bold s2e-deck-tabular",
              rail ? "text-[13px]" : "text-[15px] leading-tight",
            )}
          >
            <span className="text-[var(--deck-chrome-accent-text)]">{num}</span>
            <span className={cn("text-[var(--deck-chrome-sub)]", rail && "block text-center")}>
              {rail ? `/${TOTAL_SLIDES}` : ` / ${TOTAL_SLIDES}`}
            </span>
          </span>
          {!rail && slide && (
            <span className="max-w-full truncate text-xs font-medium text-[var(--deck-chrome-sub)]">
              {slide.title}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          className={cn(TOUCH_NEXT, rail ? "order-4 w-11" : "w-16")}
          aria-label="Next slide"
        >
          <ChevronRight className="size-5" />
        </button>

        <button
          type="button"
          onClick={() => onMoreOpenChange(true)}
          className={cn(TOUCH_BUTTON, rail && "order-1")}
          aria-label="More presentation tools"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
        >
          <MoreHorizontal className="size-5" />
        </button>

        <DeckMoreSheet
          open={moreOpen}
          onOpenChange={onMoreOpenChange}
          container={sheetContainer}
          tools={tools}
        />
      </header>
    );
  }

  return (
    <header
      className={cn(
        "s2e-deck-chrome flex h-14 shrink-0 items-center justify-between gap-2 border-t border-[var(--deck-chrome-border)] px-2.5 backdrop-blur-md sm:px-4",
        BAR_TONE[chromeTone],
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          to="/"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] px-2 text-xs font-semibold text-[var(--deck-chrome-sub)] transition hover:border-[var(--deck-chrome-accent)]/50 hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)] sm:h-9 sm:px-2.5"
          title="Return to Study2Earn home"
        >
          <Home className="size-3.5" />
          <span className="hidden md:inline">Exit</span>
        </Link>

        <div className="hidden lg:flex">
          <DeckBrand theme={chromeTone} compact />
        </div>
      </div>

      {/* Center slide & reveal-beat navigation */}
      <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onPrev}
          disabled={!canPrev}
          className={ICON_BUTTON}
          aria-label="Previous step or slide"
          title="Back (←): hide the last point, or previous slide"
        >
          <ChevronLeft className="size-4" />
        </button>

        <button
          type="button"
          onClick={onToggleOverview}
          className="inline-flex h-8 max-w-[270px] items-center gap-2 rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel)] px-2.5 text-xs transition hover:border-[var(--deck-chrome-accent)]/60 sm:h-9 sm:px-3"
          aria-label={`Slide ${currentIndex + 1} of ${TOTAL_SLIDES}. Open overview`}
          title="Open slide overview (O / G)"
        >
          <span className="font-mono font-bold text-[var(--deck-chrome-accent-text)] s2e-deck-tabular">
            {num}
            <span className="mx-0.5 opacity-40">/</span>
            <span className="text-[var(--deck-chrome-muted)]">{TOTAL_SLIDES}</span>
          </span>
          {slide && (
            <>
              <span className="hidden opacity-25 sm:inline">·</span>
              <span className="hidden truncate font-semibold text-[var(--deck-chrome-text)] sm:inline">
                {slide.title}
              </span>
            </>
          )}
          {showBeatPips && (
            <span
              className="hidden items-center gap-1 border-l border-[var(--deck-chrome-border)] pl-2 md:inline-flex"
              aria-label={`Reveal step ${Math.min(step, maxStep)} of ${maxStep}`}
              title={`Reveal step ${Math.min(step, maxStep)} / ${maxStep}`}
            >
              {Array.from({ length: maxStep }, (_, i) => {
                const active = i < step;
                return (
                  <span
                    key={i}
                    className={cn(
                      "size-1.5 rounded-full transition-colors",
                      active ? "bg-[var(--deck-chrome-accent-text)]" : "bg-current opacity-20",
                    )}
                  />
                );
              })}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-[var(--deck-chrome-accent-border)] bg-[var(--deck-chrome-accent,#873226)] text-white shadow-sm transition hover:bg-[var(--deck-chrome-accent-strong)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:size-9"
          aria-label="Next step or slide"
          title="Next (→ / Space / click): reveal the next point, or next slide"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      {/* Right controls: Theme Studio + presenter tools + deck actions */}
      <div className="flex items-center gap-1 sm:gap-1.5">
        <PresentationTimer />

        {/* Theme Studio trigger */}
        <button
          type="button"
          onClick={onToggleThemes}
          className={cn(CHIP, showThemes ? ACTIVE : IDLE)}
          aria-label="Open theme studio"
          aria-pressed={showThemes}
          title="Theme Studio: Dark, White, Classic, Royal (T)"
        >
          <Palette className="size-3.5" />
          <span
            className="hidden size-2.5 rounded-full border border-black/15 sm:inline-block"
            style={{ background: activeTheme.swatch.accent }}
            aria-hidden="true"
          />
          <span className="hidden xl:inline">{activeTheme.name}</span>
        </button>

        {/* Bookmark current slide */}
        <button
          type="button"
          onClick={() => toggleBookmark(currentIndex)}
          className={cn(
            ICON_BUTTON,
            "hidden md:inline-flex",
            isBookmarked &&
              "border-[var(--deck-chrome-pin)]/65 bg-[var(--deck-chrome-pin)]/18 text-[var(--deck-chrome-pin)] hover:bg-[var(--deck-chrome-pin)]/25",
          )}
          aria-label={isBookmarked ? "Remove bookmark from slide" : "Bookmark this slide"}
          aria-pressed={isBookmarked}
          title={isBookmarked ? "Unpin slide (B)" : "Pin / bookmark slide (B)"}
        >
          <Bookmark className={cn("size-3.5", isBookmarked && "fill-current")} />
        </button>

        {/* Laser pointer */}
        <button
          type="button"
          onClick={onToggleLaser}
          className={cn(
            ICON_BUTTON,
            "hidden md:inline-flex",
            laserActive && "border-red-400/65 bg-red-600 text-white hover:bg-red-700",
          )}
          aria-label={laserActive ? "Turn off laser pointer" : "Turn on laser pointer"}
          aria-pressed={laserActive}
          title="Laser pointer (L)"
        >
          <Pointer className="size-3.5" />
        </button>

        {/* Draw / Annotate */}
        <button
          type="button"
          onClick={onToggleDraw}
          className={cn(ICON_BUTTON, "hidden md:inline-flex", drawActive && ACTIVE)}
          aria-label={drawActive ? "Exit draw mode" : "Draw annotations on slide"}
          aria-pressed={drawActive}
          title="Draw / annotate slide (D)"
        >
          <PenTool className="size-3.5" />
        </button>

        {/* Animations */}
        <button
          type="button"
          onClick={onToggleMotion}
          disabled={motionLocked}
          className={cn(
            CHIP,
            "hidden disabled:cursor-not-allowed sm:inline-flex",
            motionOn ? ACTIVE : IDLE,
          )}
          aria-label={
            motionOn ? "Animations on. Turn animations off" : "Animations off. Turn animations on"
          }
          aria-pressed={motionOn}
          title={
            motionLocked
              ? "Reduced motion is on in your system settings, so animations stay off"
              : "Animations on / off (A)"
          }
        >
          <Sparkles className="size-3.5" />
          <span className="hidden 2xl:inline">{motionOn ? "Motion" : "Static"}</span>
        </button>

        {/* Speaker notes */}
        <button
          type="button"
          onClick={onToggleNotes}
          className={cn(CHIP, showNotes ? ACTIVE : IDLE)}
          aria-label="Toggle speaker notes"
          aria-pressed={showNotes}
          title="Speaker notes (N)"
        >
          <MessageSquareText className="size-3.5" />
          <span className="hidden 2xl:inline">Notes</span>
        </button>

        {/* Overview Grid */}
        <button
          type="button"
          onClick={onToggleOverview}
          className={cn(CHIP, showOverview ? ACTIVE : IDLE)}
          aria-label="Toggle slide overview"
          aria-pressed={showOverview}
          title="Slide overview (O / G)"
        >
          <LayoutGrid className="size-3.5" />
          <span className="hidden 2xl:inline">Grid</span>
        </button>

        {/* Print / PDF */}
        <button
          type="button"
          onClick={onPrint}
          className={cn(ICON_BUTTON, "hidden lg:inline-flex")}
          aria-label="Print or export slide as PDF"
          title="Print / Export PDF (P)"
        >
          <Printer className="size-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          className={ICON_BUTTON}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          title="Fullscreen (F)"
        >
          {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleHelp}
          className={cn(ICON_BUTTON, "hidden sm:inline-flex")}
          aria-label="Keyboard shortcuts help"
          title="Keyboard shortcuts (?)"
        >
          <HelpCircle className="size-4" />
        </button>
      </div>
    </header>
  );
}
