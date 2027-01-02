import { MessageSquareText, X } from "lucide-react";

import type { SlideMeta } from "@/presentation/data/slides";
import { isLightChromeTheme, useDeckTheme } from "./deck-theme";
import { StatusBadge } from "./SlidePrimitives";

export function SpeakerNotes({
  open,
  slide,
  onClose,
}: {
  open: boolean;
  slide: SlideMeta;
  onClose: () => void;
}) {
  const { themeId } = useDeckTheme();
  const chromeTone = isLightChromeTheme(themeId) ? "light" : "dark";

  if (!open) return null;

  return (
    <aside
      className="s2e-deck-chrome s2e-deck-notes max-h-[38dvh] shrink-0 overflow-y-auto overscroll-contain border-t border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel-alt)] px-5 py-3.5 text-[var(--deck-chrome-text)] shadow-2xl s2e-deck-scroll"
      aria-label="Speaker notes"
    >
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <MessageSquareText className="size-4 text-[var(--deck-chrome-accent-text)]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--deck-chrome-accent-text)]">
              Speaker Notes · Slide {slide.number}
            </span>
            <span className="text-xs font-semibold text-[var(--deck-chrome-text)]">
              {slide.title}
            </span>
            {slide.statusTag && <StatusBadge status={slide.statusTag} theme={chromeTone} />}
          </div>
          <p className="text-[13px] leading-relaxed text-[var(--deck-chrome-sub)]">
            {slide.speakerNotes}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[var(--deck-chrome-muted)] transition hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)]"
          aria-label="Close speaker notes"
          title="Close notes (N)"
        >
          <X className="size-4" />
        </button>
      </div>
    </aside>
  );
}
