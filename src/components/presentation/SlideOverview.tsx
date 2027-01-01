import { LayoutGrid, X } from "lucide-react";
import { useState } from "react";

import { SLIDES_META, type SlideSection } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./SlidePrimitives";

const SECTIONS: readonly ("All" | SlideSection)[] = [
  "All",
  "Opening",
  "Context",
  "Product",
  "Economy",
  "Platform",
  "Engineering",
  "Strategy",
  "Closing",
];

export function SlideOverview({
  open,
  currentIndex,
  onSelect,
  onClose,
}: {
  open: boolean;
  currentIndex: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<"All" | SlideSection>("All");
  if (!open) return null;

  const visible = filter === "All" ? SLIDES_META : SLIDES_META.filter((s) => s.section === filter);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#080D1D]/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Slide overview"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-[#155EEF]/20 text-[#4D8EFF]">
            <LayoutGrid className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Slide Overview</h2>
            <p className="text-xs text-[#94A3B8]">
              Jump to any of the {SLIDES_META.length} slides · Press Esc to close
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
          aria-label="Close slide overview"
        >
          <X className="size-4" />
          Close
        </button>
      </div>

      <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-white/10 px-6 py-2.5 s2e-deck-scroll">
        {SECTIONS.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => setFilter(sec)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold transition whitespace-nowrap",
              filter === sec
                ? "bg-[#155EEF] text-white"
                : "bg-white/5 text-[#94A3B8] hover:bg-white/10 hover:text-white",
            )}
          >
            {sec}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6 s2e-deck-scroll">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((slide) => {
            const active = slide.index === currentIndex;
            const dark = slide.theme === "dark";
            return (
              <button
                key={slide.slug}
                type="button"
                onClick={() => {
                  onSelect(slide.index);
                  onClose();
                }}
                className={cn(
                  "group relative flex aspect-[16/10] flex-col justify-between overflow-hidden rounded-xl border p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-xl",
                  dark
                    ? "bg-[#111827] text-white border-white/15"
                    : "bg-[#F8FAFC] text-[#080D1D] border-slate-200",
                  active && "ring-2 ring-[#155EEF] ring-offset-2 ring-offset-[#080D1D]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold s2e-deck-tabular",
                      active
                        ? "bg-[#155EEF] text-white"
                        : dark
                          ? "bg-white/10 text-slate-300"
                          : "bg-slate-200 text-slate-700",
                    )}
                  >
                    {slide.number}
                  </span>
                  {slide.statusTag && (
                    <StatusBadge
                      status={slide.statusTag}
                      theme={slide.theme}
                      label={slide.statusTag}
                      className="px-1.5 py-0 text-[9px]"
                    />
                  )}
                </div>

                <div className="my-auto py-1">
                  <p
                    className={cn(
                      "text-sm font-extrabold leading-tight line-clamp-2",
                      dark ? "text-white" : "text-[#080D1D]",
                    )}
                  >
                    {slide.title}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-[10px] leading-snug line-clamp-2",
                      dark ? "text-[#94A3B8]" : "text-slate-600",
                    )}
                  >
                    {slide.keyMessage}
                  </p>
                </div>

                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-wider",
                      dark ? "text-[#4D8EFF]" : "text-[#155EEF]",
                    )}
                  >
                    {slide.section}
                  </span>
                  {active && <span className="text-[10px] font-bold text-[#FF8A00]">Current</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
