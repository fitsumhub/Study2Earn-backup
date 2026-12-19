import { CalendarClock, Layers, TrendingDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cardSchedule, readSrsMap, subscribeCoach } from "@/lib/study-coach-store";
import type { StudySet, StudySetFlashcard } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { releaseFocusAfterClick } from "./focus";

/** Filter applied to the flashcard deck of an A+ study set. */
export interface APlusCardFilter {
  /** Chapter title (flashcard `topic`) or "all". */
  chapter: string;
  /** Only cards the spaced-repetition schedule says are due (or never seen). */
  dueOnly: boolean;
  /** Only cards that are still weak (unfamiliar/learning after at least one review) or starred. */
  weakOnly: boolean;
}

export const DEFAULT_APLUS_FILTER: APlusCardFilter = {
  chapter: "all",
  dueOnly: false,
  weakOnly: false,
};

function isWeak(card: StudySetFlashcard): boolean {
  return (
    Boolean(card.starred) ||
    (card.reviewCount > 0 && (card.mastery === "unfamiliar" || card.mastery === "learning"))
  );
}

/** Pure filter shared by the bar (for counts) and the workspace (for the deck). */
export function filterAplusCards(
  cards: StudySetFlashcard[],
  filter: APlusCardFilter,
  srs = readSrsMap(),
): StudySetFlashcard[] {
  return cards.filter(
    (card) =>
      (filter.chapter === "all" || card.topic === filter.chapter) &&
      (!filter.dueOnly || cardSchedule(card, srs) !== "later") &&
      (!filter.weakOnly || isWeak(card)),
  );
}

interface APlusFlashcardsBarProps {
  studySet: StudySet;
  filter: APlusCardFilter;
  onChange: (next: APlusCardFilter) => void;
  /** How many cards the deck currently shows (after the filter and any custom cards). */
  shownCount: number;
}

/**
 * Control strip above the flashcard deck for A+ study sets: mastery progress, chapter filter,
 * "due today" (spaced repetition) and "weak cards" quick filters.
 */
export function APlusFlashcardsBar({
  studySet,
  filter,
  onChange,
  shownCount,
}: APlusFlashcardsBarProps) {
  const [, force] = useState(0);
  useEffect(() => subscribeCoach(() => force((n) => n + 1)), []);

  const cards = studySet.flashcards;
  const srs = readSrsMap();

  const filtered = filter.chapter !== "all" || filter.dueOnly || filter.weakOnly;
  const dueCount = cards.filter((c) => cardSchedule(c, srs) !== "later").length;
  const weakCount = cards.filter(isWeak).length;

  // Chapters in reading order, limited to chapters that actually have cards.
  const chapters = useMemo(() => {
    const withCards = new Map<string, number>();
    for (const c of cards) withCards.set(c.topic, (withCards.get(c.topic) ?? 0) + 1);
    const ordered: { title: string; count: number }[] = [];
    for (const ch of studySet.aplus?.chapters ?? []) {
      const count = withCards.get(ch.title);
      if (count && !ordered.some((o) => o.title === ch.title)) {
        ordered.push({ title: ch.title, count });
      }
    }
    for (const [title, count] of withCards) {
      if (!ordered.some((o) => o.title === title)) ordered.push({ title, count });
    }
    return ordered;
  }, [cards, studySet.aplus?.chapters]);

  const chip = (active: boolean) =>
    cn(
      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
    );

  return (
    <div
      className="mb-3 space-y-2 rounded-2xl border border-border bg-card p-2.5"
      onClick={releaseFocusAfterClick}
    >
      {/* One scrolling row: quick filters, then the chapters */}
      <div className="relative">
        <div className="flex items-center gap-2 overflow-x-auto pr-8 scrollbar-none">
          <div
            className="flex shrink-0 items-center gap-1.5"
            role="group"
            aria-label="Flashcard filters"
          >
            <button
              type="button"
              className={chip(filter.dueOnly)}
              aria-pressed={filter.dueOnly}
              onClick={() => onChange({ ...filter, dueOnly: !filter.dueOnly })}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Due ({dueCount})
            </button>
            <button
              type="button"
              className={chip(filter.weakOnly)}
              aria-pressed={filter.weakOnly}
              onClick={() => onChange({ ...filter, weakOnly: !filter.weakOnly })}
            >
              <TrendingDown className="h-3.5 w-3.5" />
              Weak &amp; starred ({weakCount})
            </button>
          </div>

          {chapters.length > 1 && (
            <>
              <span aria-hidden className="h-5 w-px shrink-0 bg-border" />
              <div
                className="flex shrink-0 items-center gap-1.5"
                role="group"
                aria-label="Chapter filter"
              >
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground">
                  <Layers className="h-3.5 w-3.5" />
                  Chapter
                </span>
                <button
                  type="button"
                  className={chip(filter.chapter === "all")}
                  aria-pressed={filter.chapter === "all"}
                  onClick={() => onChange({ ...filter, chapter: "all" })}
                >
                  All
                </button>
                {chapters.map((ch) => (
                  <button
                    key={ch.title}
                    type="button"
                    className={chip(filter.chapter === ch.title)}
                    aria-pressed={filter.chapter === ch.title}
                    onClick={() => onChange({ ...filter, chapter: ch.title })}
                    title={ch.title}
                  >
                    <span className="max-w-[160px] truncate">{ch.title}</span>
                    <span className="opacity-70">{ch.count}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {filtered && (
            <>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                Showing {shownCount} of {cards.length}
              </span>
              <button
                type="button"
                className={chip(false)}
                onClick={() => onChange(DEFAULT_APLUS_FILTER)}
              >
                Clear filters
              </button>
            </>
          )}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-card to-transparent"
        />
      </div>

      {shownCount === 0 && cards.length > 0 && (
        <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          No cards match these filters. Nothing is due right now, or no cards are weak yet — clear
          the filters to keep practising.
        </p>
      )}
    </div>
  );
}
