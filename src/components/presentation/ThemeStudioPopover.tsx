import { Check, Palette, RotateCcw, Sparkles, Type, X } from "lucide-react";
import { useRef } from "react";

import { cn } from "@/lib/utils";
import { usePanelFocus } from "./deck-focus";
import { DECK_BGS, DECK_FONTS, DECK_THEMES, useDeckTheme } from "./deck-theme";

export function ThemeStudioPopover({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    themeId,
    fontId,
    bgId,
    showStripe,
    setThemeId,
    setFontId,
    setBgId,
    setShowStripe,
    resetAppearance,
  } = useDeckTheme();
  const panelRef = useRef<HTMLDivElement>(null);
  usePanelFocus(panelRef, open);

  if (!open) return null;

  const isDefault =
    themeId === "signature" && fontId === "editorial" && bgId === "grid" && showStripe;

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      data-no-advance
      className="s2e-deck-chrome s2e-deck-popover s2e-deck-themes fixed bottom-16 right-3 z-50 flex w-[348px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl sm:right-5"
      role="dialog"
      aria-label="Presentation theme and style settings"
    >
      {/* Top accent line */}
      <div className="s2e-tibeb-stripe h-[3px] w-full shrink-0" aria-hidden="true" />

      <div className="flex shrink-0 items-center justify-between border-b border-[var(--deck-chrome-border)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-[var(--deck-chrome-accent)] text-white shadow-xs">
            <Palette className="size-3.5" />
          </span>
          <div>
            <h3 className="text-[13px] font-bold leading-tight text-[var(--deck-chrome-text)]">
              Theme Studio
            </h3>
            <p className="text-[10.5px] leading-tight text-[var(--deck-chrome-muted)]">
              Apply across all 30 slides · Press <kbd className="font-mono">T</kbd>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[var(--deck-chrome-muted)] transition hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)]"
          aria-label="Close theme studio"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 s2e-deck-scroll">
        {/* Theme Preset Swatches */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--deck-chrome-muted)]">
              Color Style
            </span>
            <span className="text-[10.5px] font-semibold text-[var(--deck-chrome-accent-text)]">
              {DECK_THEMES.find((t) => t.id === themeId)?.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DECK_THEMES.map((t, idx) => {
              const active = themeId === t.id;
              const isWide = idx === 0;
              const check = active && (
                <Check className="size-3.5 shrink-0 text-[var(--deck-chrome-accent-text)]" />
              );
              const mode = (
                <span className="shrink-0 rounded bg-black/10 px-1 py-0 text-[9px] font-semibold uppercase tracking-wide text-[var(--deck-chrome-sub)]">
                  {t.modeLabel}
                </span>
              );
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  aria-pressed={active}
                  title={t.tagline}
                  className={cn(
                    "group relative flex items-center overflow-hidden rounded-xl border p-2 text-left transition",
                    isWide ? "col-span-2 gap-2.5" : "gap-2",
                    active
                      ? "border-[var(--deck-chrome-accent)] bg-[var(--deck-chrome-accent-soft)] ring-1 ring-[var(--deck-chrome-accent)]"
                      : "border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] hover:border-[var(--deck-chrome-accent)]/60 hover:bg-[var(--deck-chrome-hover)]",
                  )}
                >
                  {/* Mini Slide Preview */}
                  <div
                    className={cn(
                      "relative h-10 shrink-0 overflow-hidden rounded-md border border-black/15 shadow-inner",
                      isWide ? "w-14" : "w-12",
                    )}
                    style={{
                      background:
                        t.id === "signature"
                          ? `linear-gradient(135deg, ${t.swatch.canvas} 50%, ${t.swatch.surface} 50%)`
                          : t.swatch.canvas,
                    }}
                  >
                    <div
                      className="h-[3px] w-full"
                      style={{ background: t.swatch.stripe }}
                      aria-hidden="true"
                    />
                    <div
                      className="mx-1.5 mt-1.5 h-1.5 w-1/2 rounded-full opacity-90"
                      style={{ backgroundColor: t.swatch.accent }}
                    />
                    <div
                      className="mx-1.5 mt-1 h-3 rounded-xs border border-black/10"
                      style={{ backgroundColor: t.swatch.surface }}
                    >
                      <div
                        className="m-1 h-1 w-4 rounded-full opacity-75"
                        style={{ backgroundColor: t.swatch.secondary }}
                      />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[12px] font-bold text-[var(--deck-chrome-text)]">
                        {t.name}
                      </span>
                      {isWide && (check || mode)}
                    </div>
                    {/* A half-width card has room for the name or the tagline, not for both. */}
                    {isWide ? (
                      <div className="truncate text-[10px] leading-tight text-[var(--deck-chrome-muted)]">
                        {t.tagline}
                      </div>
                    ) : (
                      <div className="mt-0.5 flex items-center justify-between gap-1">
                        {mode}
                        {check}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Font Pairing */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--deck-chrome-muted)]">
            <Type className="size-3" />
            Typography
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] p-1">
            {DECK_FONTS.map((f) => {
              const active = fontId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFontId(f.id)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-lg px-2 py-1.5 text-center transition",
                    active
                      ? "bg-[var(--deck-chrome-accent)] text-white shadow-xs"
                      : "text-[var(--deck-chrome-muted)] hover:text-[var(--deck-chrome-text)]",
                  )}
                >
                  <div className="text-[11px] font-bold leading-tight">{f.label}</div>
                  <div className="text-[10px]">{f.sample}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Background Texture */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--deck-chrome-muted)]">
            <Sparkles className="size-3" />
            Canvas Texture
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] p-1">
            {DECK_BGS.map((b) => {
              const active = bgId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBgId(b.id)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-lg px-2 py-1.5 text-[11px] font-semibold transition",
                    active
                      ? "bg-[var(--deck-chrome-accent)] text-white shadow-xs"
                      : "text-[var(--deck-chrome-muted)] hover:text-[var(--deck-chrome-text)]",
                  )}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggle + Reset */}
        <div className="flex items-center justify-between border-t border-[var(--deck-chrome-border)] pt-3">
          <button
            type="button"
            onClick={() => setShowStripe(!showStripe)}
            aria-pressed={showStripe}
            className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-[var(--deck-chrome-text)]"
          >
            <span
              className={cn(
                "relative inline-flex h-4.5 w-8 items-center rounded-full border transition",
                showStripe
                  ? "border-transparent bg-[var(--deck-chrome-accent)]"
                  : "border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)]",
              )}
            >
              <span
                className={cn(
                  "inline-block size-3.5 rounded-full bg-white shadow transition-transform",
                  showStripe ? "translate-x-4" : "translate-x-0.5",
                )}
              />
            </span>
            Top Accent Bar
          </button>

          <button
            type="button"
            onClick={resetAppearance}
            disabled={isDefault}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--deck-chrome-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--deck-chrome-muted)] transition hover:border-[var(--deck-chrome-accent)]/50 hover:text-[var(--deck-chrome-text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="size-3" />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
