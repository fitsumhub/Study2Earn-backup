import { useState, type MouseEvent } from "react";

import { SLIDES_META, TOTAL_SLIDES } from "@/presentation/data/slides";
import { useDeckTheme } from "./deck-theme";

export function SlideProgress({
  currentIndex,
  onSelect,
}: {
  currentIndex: number;
  onSelect: (index: number) => void;
}) {
  const { bookmarks } = useDeckTheme();
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState(0);

  const pct = ((currentIndex + 1) / TOTAL_SLIDES) * 100;
  const previewSlide = hoverIndex !== null ? SLIDES_META[hoverIndex] : null;
  const previewPinned = hoverIndex !== null && bookmarks.includes(hoverIndex);

  const indexFromEvent = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return { idx: currentIndex, pct: 0 };
    const ratio = Math.min(0.9999, Math.max(0, (e.clientX - rect.left) / rect.width));
    return {
      idx: Math.floor(ratio * TOTAL_SLIDES),
      pct: Math.min(92, Math.max(8, ratio * 100)),
    };
  };

  return (
    <div
      className="s2e-deck-chrome group relative h-2 w-full shrink-0 cursor-pointer bg-[var(--deck-progress-track)] transition-all hover:h-2.5"
      role="progressbar"
      aria-label="Presentation progress"
      aria-valuemin={1}
      aria-valuemax={TOTAL_SLIDES}
      aria-valuenow={currentIndex + 1}
      onMouseMove={(e) => {
        const { idx, pct: nextPct } = indexFromEvent(e);
        setHoverIndex(idx);
        setHoverPct(nextPct);
      }}
      onMouseLeave={() => setHoverIndex(null)}
      onClick={(e) => {
        const { idx } = indexFromEvent(e);
        onSelect(idx);
      }}
    >
      {/* Active progress fill matched to selected deck theme */}
      <div
        className="h-full origin-left transition-transform duration-300 ease-out"
        style={{
          transform: `scaleX(${pct / 100})`,
          background: "var(--deck-progress-fill)",
        }}
      />

      {/* Subtle hairline dividers & bookmark markers */}
      <div className="pointer-events-none absolute inset-0 flex">
        {SLIDES_META.map((s, idx) => {
          const prevSection = idx > 0 ? SLIDES_META[idx - 1].section : s.section;
          const isSectionStart = idx > 0 && prevSection !== s.section;
          const pinned = bookmarks.includes(idx);
          return (
            <div
              key={s.slug}
              className="relative h-full flex-1 border-r"
              style={{
                borderColor: isSectionStart
                  ? "rgba(148, 163, 184, 0.45)"
                  : "rgba(148, 163, 184, 0.14)",
              }}
            >
              {pinned && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[var(--deck-chrome-pin)]"
                  aria-hidden="true"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Hover slide title & section tooltip */}
      {previewSlide && (
        <div
          className="pointer-events-none absolute top-3.5 z-50 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-bg)] px-2.5 py-1 text-[11px] text-[var(--deck-chrome-text)] shadow-xl backdrop-blur-md"
          style={{ left: `${hoverPct}%` }}
        >
          <span className="font-mono font-bold text-[var(--deck-chrome-accent-text)] s2e-deck-tabular">
            {previewSlide.number}
          </span>
          <span className="mx-1.5 opacity-35">·</span>
          <span className="font-semibold">{previewSlide.title}</span>
          {previewPinned && (
            <span className="ml-1.5 text-[10px] font-bold text-[var(--deck-chrome-pin)]">★</span>
          )}
          <span className="ml-2 rounded bg-[var(--deck-chrome-chip)] px-1.5 py-0.5 text-[9.5px] uppercase tracking-wider text-[var(--deck-chrome-sub)]">
            {previewSlide.section}
          </span>
        </div>
      )}
    </div>
  );
}
