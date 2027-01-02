import { Bookmark, LayoutGrid, Palette, Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { SLIDES_META, type SlideSection } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";
import { usePanelFocus } from "./deck-focus";
import { DECK_THEMES, resolveEffectiveTheme, useDeckTheme } from "./deck-theme";
import { StatusBadge } from "./SlidePrimitives";

type FilterValue = "All" | "Pinned" | SlideSection;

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
  const { themeId, setThemeId, bookmarks, showStripe } = useDeckTheme();
  const [filter, setFilter] = useState<FilterValue>("All");
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  usePanelFocus(panelRef, open, { modal: true });

  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = {
      All: SLIDES_META.length,
      Pinned: bookmarks.length,
    };
    for (const slide of SLIDES_META) {
      counts[slide.section] = (counts[slide.section] ?? 0) + 1;
    }
    return counts;
  }, [bookmarks.length]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();
  const visible = SLIDES_META.filter((slide) => {
    if (filter === "Pinned" && !bookmarks.includes(slide.index)) return false;
    if (filter !== "All" && filter !== "Pinned" && slide.section !== filter) return false;
    if (!trimmed) return true;
    return (
      slide.title.toLowerCase().includes(trimmed) ||
      slide.keyMessage.toLowerCase().includes(trimmed) ||
      slide.section.toLowerCase().includes(trimmed) ||
      slide.number.includes(trimmed)
    );
  });

  const filterTabs: readonly FilterValue[] =
    bookmarks.length > 0 ? ["All", "Pinned", ...SECTIONS.slice(1)] : SECTIONS;

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--deck-chrome-bg)] text-[var(--deck-chrome-text)] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Slide overview"
    >
      {showStripe && (
        <div className="s2e-tibeb-stripe h-[3px] w-full shrink-0" aria-hidden="true" />
      )}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--deck-chrome-border)] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--deck-chrome-accent)] text-white shadow-md">
            <LayoutGrid className="size-5" />
          </div>
          <div>
            <h2 className="font-serif text-xl font-bold text-[var(--deck-chrome-text)]">
              Slide overview
            </h2>
            <p className="text-xs text-[var(--deck-chrome-muted)]">
              Jump to any of the {SLIDES_META.length} slides · Esc to close
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Quick Theme Switcher right inside Overview */}
          <div className="hidden items-center gap-1 rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] p-1 lg:flex">
            <Palette className="ml-1.5 mr-0.5 size-3.5 text-[var(--deck-chrome-muted)]" />
            {DECK_THEMES.map((t) => {
              const on = themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  aria-pressed={on}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-semibold transition",
                    on
                      ? "bg-[var(--deck-chrome-accent)] text-white shadow-xs"
                      : "text-[var(--deck-chrome-muted)] hover:text-[var(--deck-chrome-text)]",
                  )}
                >
                  {t.name}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--deck-chrome-muted)]" />
            <input
              id="s2e-overview-search"
              name="slideFilter"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  onClose();
                }
              }}
              placeholder="Filter slides, topic, number..."
              aria-label="Filter slides by title or topic"
              className="h-9 w-56 rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel)] pl-8 pr-3 text-xs text-[var(--deck-chrome-text)] placeholder:text-[var(--deck-chrome-muted)] focus:border-[var(--deck-chrome-accent)] focus:outline-none sm:w-64"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel)] px-3 text-xs font-semibold text-[var(--deck-chrome-text)] transition hover:border-[var(--deck-chrome-accent)]/60"
            aria-label="Close slide overview"
          >
            <X className="size-4" />
            Close
          </button>
        </div>
      </div>

      <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel-alt)] px-6 py-2.5 s2e-deck-scroll">
        {filterTabs.map((sec) => {
          const on = filter === sec;
          const count = sectionCounts[sec] ?? 0;
          return (
            <button
              key={sec}
              type="button"
              onClick={() => setFilter(sec)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap transition",
                on
                  ? "border-[var(--deck-chrome-accent-border)] bg-[var(--deck-chrome-accent)] text-white shadow-sm"
                  : "border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel)] text-[var(--deck-chrome-sub)] hover:border-[var(--deck-chrome-accent)]/50 hover:text-[var(--deck-chrome-text)]",
              )}
            >
              {sec === "Pinned" && <Bookmark className="size-3 fill-current" />}
              <span>{sec}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0 text-[10px] s2e-deck-tabular",
                  on ? "bg-black/20 text-white" : "bg-black/10 text-[var(--deck-chrome-sub)]",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6 s2e-deck-scroll">
        {visible.length === 0 ? (
          <div className="mx-auto mt-16 max-w-md rounded-2xl border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel)] p-6 text-center">
            <p className="font-serif text-lg font-bold text-[var(--deck-chrome-text)]">
              No matching slides
            </p>
            <p className="mt-1 text-xs text-[var(--deck-chrome-muted)]">
              Clear the search box or switch back to All sections.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("All");
              }}
              className="mt-4 rounded-lg bg-[var(--deck-chrome-accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--deck-chrome-accent-strong)]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((slide) => {
              const active = slide.index === currentIndex;
              const pinned = bookmarks.includes(slide.index);
              const effectiveTheme = resolveEffectiveTheme(themeId, slide.theme);
              const darkSlide = effectiveTheme === "dark";
              const cardPalette =
                themeId === "classic"
                  ? "border-[#D6C8B0] bg-[#FAF6EE] text-[#221B15]"
                  : themeId === "white"
                    ? "border-[#CBD5E1] bg-white text-[#0F172A]"
                    : themeId === "royal"
                      ? "border-[#DCE3F0] bg-white text-[#14213D]"
                      : darkSlide
                        ? "border-[#FAF0EE]/14 bg-[#201311] text-[#FAF0EE]"
                        : "border-[#ECDCD8] bg-[#FCF7F5] text-[#261715]";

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
                    cardPalette,
                    active &&
                      "ring-2 ring-[var(--deck-chrome-accent)] ring-offset-2 ring-offset-[var(--deck-chrome-bg)] shadow-lg",
                  )}
                >
                  {showStripe && (
                    <div
                      className="s2e-tibeb-stripe absolute inset-x-0 top-0 h-[2.5px] opacity-90"
                      aria-hidden="true"
                    />
                  )}

                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-mono text-[11px] font-bold s2e-deck-tabular",
                          active
                            ? "bg-[var(--deck-chrome-accent)] text-white"
                            : darkSlide
                              ? "bg-[#FAF0EE]/10 text-[#DBA01E]"
                              : themeId === "royal"
                                ? "bg-[#F1F5FD] text-[#1D4ED8]"
                                : themeId === "white"
                                  ? "bg-[#EFF6FF] text-[#2563EB]"
                                  : "bg-[#F2E7E3] text-[#7A2021]",
                        )}
                      >
                        {slide.number}
                      </span>
                      {pinned && <Bookmark className="size-3 fill-[#F5B301] text-[#B45309]" />}
                    </div>
                    {slide.statusTag && (
                      <StatusBadge
                        status={slide.statusTag}
                        theme={effectiveTheme}
                        label={slide.statusTag}
                        className="px-1.5 py-0 text-[9px]"
                      />
                    )}
                  </div>

                  <div className="my-auto py-1">
                    <p className="font-serif text-[14.5px] leading-tight font-bold line-clamp-2">
                      {slide.title}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-snug opacity-70 line-clamp-2">
                      {slide.keyMessage}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-current/10 pt-1.5">
                    <span
                      className={cn(
                        "text-[10.5px] font-bold uppercase tracking-wider",
                        darkSlide
                          ? "text-[#93C3CA]"
                          : themeId === "classic"
                            ? "text-[#264B47]"
                            : themeId === "royal"
                              ? "text-[#1D4ED8]"
                              : themeId === "white"
                                ? "text-[#2563EB]"
                                : "text-[#0F6973]",
                      )}
                    >
                      {slide.section}
                    </span>
                    {active && (
                      <span className="rounded bg-[var(--deck-chrome-accent)] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white">
                        Current
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
