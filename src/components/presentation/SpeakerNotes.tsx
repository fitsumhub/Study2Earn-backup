import { MessageSquareText, X } from "lucide-react";

import type { SlideMeta } from "@/presentation/data/slides";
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
  if (!open) return null;

  return (
    <aside
      className="s2e-deck-chrome shrink-0 border-t border-white/15 bg-[#0C1328]/98 px-5 py-3.5 text-white shadow-2xl"
      aria-label="Speaker notes"
    >
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <MessageSquareText className="size-4 text-[#FF8A00]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#FF8A00]">
              Speaker Notes · Slide {slide.number}
            </span>
            <span className="text-xs font-semibold text-white">{slide.title}</span>
            {slide.statusTag && <StatusBadge status={slide.statusTag} theme="dark" />}
          </div>
          <p className="text-[13px] leading-relaxed text-slate-200">{slide.speakerNotes}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          aria-label="Close speaker notes"
          title="Close notes (N)"
        >
          <X className="size-4" />
        </button>
      </div>
    </aside>
  );
}
