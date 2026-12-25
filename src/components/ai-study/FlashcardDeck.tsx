import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cardSchedule, previewWaits, readSrsMap, subscribeCoach } from "@/lib/study-coach-store";
import type { FlashcardMastery, StudySetFlashcard } from "@/lib/study-set-store";
import { OfflineChip } from "./OfflineNotice";
import { cn } from "@/lib/utils";
import { releaseFocusAfterClick } from "./focus";
import { MasteryBar, masteryCounts } from "./LibraryInsights";
import { MarkdownRenderer } from "./MarkdownRenderer";
import type { FlashcardSessionProgress } from "./workspace-types";

export interface FlashcardDeckProps {
  cards: StudySetFlashcard[];
  topicTitle: string;
  progress: FlashcardSessionProgress;
  isGenerating: boolean;
  onProgressChange: (next: FlashcardSessionProgress) => void;
  onGradeCard: (cardId: string, mastery: FlashcardMastery) => void;
  onGenerateMoreCards: () => void;
  onAddManualCard: (card: { front: string; back: string; topic?: string }) => void;
  onRegenerateCards?: () => void;
}

/** The four ratings. Each one maps onto a mastery level the spaced-repetition schedule understands. */
const RATINGS = [
  {
    key: "1",
    mastery: "unfamiliar",
    label: "Again",
    style:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-400",
  },
  {
    key: "2",
    mastery: "learning",
    label: "Hard",
    style:
      "border-amber-500/30 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-400",
  },
  {
    key: "3",
    mastery: "familiar",
    label: "Good",
    style: "border-sky-500/30 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
  },
  {
    key: "4",
    mastery: "mastered",
    label: "Easy",
    style:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400",
  },
] as const satisfies ReadonlyArray<{
  key: string;
  mastery: FlashcardMastery;
  label: string;
  style: string;
}>;

type DeckOrder = "due" | "original" | "shuffled";

type DeckState = {
  /** What the deck was built from: when it changes, the deck is rebuilt. */
  modeKey: string;
  /** Which cards exist: when it changes the order is kept and new cards are slotted in. */
  idKey: string;
  ids: string[];
  /** The latest rating each card got in this round. */
  rated: Record<string, FlashcardMastery>;
  recapDismissed: boolean;
  /** The deck was replaced under the learner (cards removed): go back to its first card. */
  resetIndex: boolean;
};

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function matchesFilter(card: StudySetFlashcard, filter: FlashcardSessionProgress["filter"]) {
  if (filter === "mastered") return card.mastery === "mastered";
  if (filter === "learning") return card.mastery !== "mastered";
  return true;
}

function orderCards(
  cards: StudySetFlashcard[],
  order: DeckOrder,
  srs: ReturnType<typeof readSrsMap>,
): StudySetFlashcard[] {
  if (order === "shuffled") {
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  if (order === "due") {
    // Due cards first, then new ones, then the ones the schedule says can wait. Stable within each.
    const rank = { due: 0, new: 1, later: 2 } as const;
    return cards
      .map((card, index) => ({ card, index, rank: rank[cardSchedule(card, srs)] }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((x) => x.card);
  }
  return cards;
}

function masteryBadge(card: StudySetFlashcard): { label: string; style: string } {
  switch (card.mastery) {
    case "mastered":
      return {
        label: "Mastered",
        style: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      };
    case "familiar":
      return {
        label: "Familiar",
        style: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
      };
    case "learning":
      return {
        label: "Learning",
        style: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400",
      };
    default:
      return card.reviewCount > 0
        ? {
            label: "Needs work",
            style: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400",
          }
        : {
            label: "New",
            style: "border-slate-500/20 bg-slate-500/10 text-slate-600 dark:text-slate-300",
          };
  }
}

const TOOL_BUTTON =
  "inline-flex h-8 items-center gap-1 rounded-xl border border-border bg-muted/40 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:rounded-xl";

export function FlashcardDeck({
  cards,
  topicTitle,
  progress,
  isGenerating,
  onProgressChange,
  onGradeCard,
  onGenerateMoreCards,
  onAddManualCard,
  onRegenerateCards,
}: FlashcardDeckProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [frontInput, setFrontInput] = useState("");
  const [backInput, setBackInput] = useState("");
  const [order, setOrder] = useState<DeckOrder>("due");
  const [seed, setSeed] = useState(0);
  /** Set while only the cards missed in the last round are being studied. */
  const [restrictTo, setRestrictTo] = useState<string[] | null>(null);
  // The schedule lives in localStorage, so it is only read once the page is in the browser: the
  // server and the first client render must agree.
  const [ready, setReady] = useState(false);
  useIsoLayoutEffect(() => {
    setReady(true);
    // The deck is rebuilt in schedule order every time it opens, so a saved position would point
    // at a different card: start from the first one (the cards still due).
    if (progress.currentIndex !== 0 || progress.isFlipped) {
      onProgressChange({ ...progress, currentIndex: 0, isFlipped: false });
    }
  }, []);
  const [srsVersion, setSrsVersion] = useState(0);
  useEffect(() => subscribeCoach(() => setSrsVersion((n) => n + 1)), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const srs = useMemo(() => (ready ? readSrsMap() : {}), [ready, srsVersion]);
  const jumpToNewRef = useRef(false);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const counts = useMemo(() => masteryCounts([{ flashcards: cards }]), [cards]);
  const dueCount = useMemo(
    () => cards.filter((c) => cardSchedule(c, srs) !== "later").length,
    [cards, srs],
  );
  const masteryPct = cards.length > 0 ? Math.round((counts.mastered / cards.length) * 100) : 0;

  // ── The deck: its order is fixed for the round, so rating a card never moves the others ──
  const effectiveOrder: DeckOrder = ready ? order : "original";
  const modeKey = [ready, progress.filter, effectiveOrder, seed, restrictTo?.join(",") ?? ""].join(
    "|",
  );
  const idKey = cards.map((c) => c.id).join("|");

  const buildDeck = (): DeckState => {
    const restrict = restrictTo ? new Set(restrictTo) : null;
    const pool = cards.filter(
      (c) => (!restrict || restrict.has(c.id)) && matchesFilter(c, progress.filter),
    );
    return {
      modeKey,
      idKey,
      ids: orderCards(pool, effectiveOrder, srs).map((c) => c.id),
      rated: {},
      recapDismissed: false,
      resetIndex: false,
    };
  };

  const [storedDeck, setStoredDeck] = useState<DeckState>(buildDeck);
  let deck = storedDeck;
  if (storedDeck.modeKey !== modeKey) {
    deck = buildDeck();
    setStoredDeck(deck);
  } else if (storedDeck.idKey !== idKey) {
    const known = new Set(storedDeck.ids);
    const kept = storedDeck.ids.filter((id) => byId.has(id));
    if (kept.length !== storedDeck.ids.length) {
      // Cards disappeared (a chapter filter, a deletion): start the deck again from its first card.
      deck = { ...buildDeck(), resetIndex: true };
    } else {
      // Cards were added: keep the round's order and slot the new ones in.
      const restrict = restrictTo ? new Set(restrictTo) : null;
      const added = cards
        .filter(
          (c) =>
            !known.has(c.id) &&
            (!restrict || restrict.has(c.id)) &&
            matchesFilter(c, progress.filter),
        )
        .map((c) => c.id);
      deck = {
        ...storedDeck,
        idKey,
        ids: jumpToNewRef.current ? [...added, ...kept] : [...kept, ...added],
      };
    }
    setStoredDeck(deck);
  }
  useEffect(() => {
    jumpToNewRef.current = false;
  }, [idKey]);
  useEffect(() => {
    if (!deck.resetIndex) return;
    onProgressChange({ ...progress, currentIndex: 0, isFlipped: false });
    setStoredDeck((d) => ({ ...d, resetIndex: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck.resetIndex]);

  const total = deck.ids.length;
  const safeIndex = total > 0 ? Math.min(progress.currentIndex, total - 1) : 0;
  const activeCard = byId.get(deck.ids[safeIndex] ?? "") ?? null;
  const ratedCount = deck.ids.filter((id) => deck.rated[id]).length;
  const roundComplete = total > 0 && ratedCount === total;
  const showRecap = roundComplete && !deck.recapDismissed;

  const waits = useMemo(
    () => (activeCard ? previewWaits(activeCard.id, Date.now(), srs) : null),
    [activeCard?.id, srs],
  );

  const goTo = (index: number) =>
    onProgressChange({ ...progress, isFlipped: false, currentIndex: index });
  const goNext = () => total > 0 && goTo((safeIndex + 1) % total);
  const goPrev = () => total > 0 && goTo((safeIndex - 1 + total) % total);
  const toggleFlip = () => {
    if (activeCard) onProgressChange({ ...progress, isFlipped: !progress.isFlipped });
  };

  const rate = (mastery: FlashcardMastery) => {
    if (!activeCard) return;
    onGradeCard(activeCard.id, mastery);
    const rated = { ...deck.rated, [activeCard.id]: mastery };
    setStoredDeck({ ...deck, rated });
    // On to the next card that has not been rated yet in this round.
    let next = safeIndex;
    for (let step = 1; step <= total; step++) {
      const i = (safeIndex + step) % total;
      if (!rated[deck.ids[i]]) {
        next = i;
        break;
      }
    }
    goTo(next);
  };

  const restartRound = (nextRestrict: string[] | null) => {
    setRestrictTo(nextRestrict);
    setSeed((s) => s + 1);
    onProgressChange({
      ...progress,
      filter: nextRestrict ? "all" : progress.filter,
      currentIndex: 0,
      isFlipped: false,
    });
  };

  const showAllCards = () => {
    setRestrictTo(null);
    setSeed((s) => s + 1);
    onProgressChange({ ...progress, filter: "all", currentIndex: 0, isFlipped: false });
  };

  const changeOrder = (next: DeckOrder) => {
    setOrder(next);
    setSeed((s) => s + 1);
    onProgressChange({ ...progress, currentIndex: 0, isFlipped: false });
  };

  // Keyboard: Space reveals, ←/→ move, 1–4 rate. The listener is attached once and always calls
  // the latest handler. It stays out of the way of text fields, dialogs and focused controls.
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!activeCard || showRecap) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("input,textarea,select,[contenteditable='true'],[contenteditable='']"))
      return;
    if (document.querySelector("[role='dialog'],[aria-modal='true']")) return;
    const onControl = Boolean(
      target?.closest("button,a,summary,[role='button'],[role='tab'],[role='menuitem']"),
    );
    const inCollection = Boolean(
      target?.closest("[role='tablist'],[role='listbox'],[role='menu'],[role='radiogroup']"),
    );

    if (e.code === "Space") {
      if (onControl) return; // Space presses the focused button, as usual
      e.preventDefault();
      toggleFlip();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      if (inCollection) return;
      e.preventDefault();
      if (e.key === "ArrowRight") goNext();
      else goPrev();
    } else if (/^[1-4]$/.test(e.key)) {
      e.preventDefault();
      // Rating needs the answer on screen: the first press reveals it.
      if (!progress.isFlipped) toggleFlip();
      else rate(RATINGS[Number(e.key) - 1].mastery);
    }
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontInput.trim() || !backInput.trim()) return;
    jumpToNewRef.current = true;
    onAddManualCard({
      front: frontInput.trim(),
      back: backInput.trim(),
      topic: topicTitle,
    });
    setFrontInput("");
    setBackInput("");
    setShowAddForm(false);
    onProgressChange({ ...progress, currentIndex: 0, isFlipped: false });
  };

  const recapCounts = useMemo(() => {
    const tally = { unfamiliar: 0, learning: 0, familiar: 0, mastered: 0 };
    for (const id of deck.ids) {
      const m = deck.rated[id];
      if (m) tally[m] += 1;
    }
    return tally;
  }, [deck.ids, deck.rated]);
  const missedIds = deck.ids.filter(
    (id) => deck.rated[id] === "unfamiliar" || deck.rated[id] === "learning",
  );
  const recallPct =
    total > 0 ? Math.round(((recapCounts.familiar + recapCounts.mastered) / total) * 100) : 0;

  const badge = activeCard ? masteryBadge(activeCard) : null;

  // On a phone the card and its rating bar come first and the controls below them (CSS order);
  // from sm up the toolbar is on top, as in the markup.
  return (
    <div className="flex flex-col gap-3 pb-3">
      {/* One compact toolbar: progress, filters and the deck actions */}
      <div
        className="order-2 rounded-2xl border border-border bg-card p-3 shadow-xs sm:order-none"
        onClick={releaseFocusAfterClick}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="min-w-0 text-xs font-semibold text-foreground">
            Flashcards
            <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">
              {counts.mastered}/{cards.length} mastered · {dueCount} due
              {ratedCount > 0 && ` · ${ratedCount}/${total} rated`}
            </span>
            {roundComplete && !showRecap && (
              <button
                type="button"
                onClick={() => setStoredDeck({ ...deck, recapDismissed: false })}
                className="ml-2 font-semibold text-sky-700 hover:underline dark:text-sky-300"
              >
                View recap
              </button>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={order === "due"}
              onClick={() => changeOrder(order === "due" ? "original" : "due")}
              title="Study the cards that are due for review first"
              className={cn(
                TOOL_BUTTON,
                order === "due" && "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
              )}
            >
              <CalendarClock className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Due first</span>
            </button>
            {cards.length > 1 && (
              <button
                type="button"
                aria-pressed={order === "shuffled"}
                onClick={() => changeOrder("shuffled")}
                title="Shuffle the deck"
                className={cn(
                  TOOL_BUTTON,
                  order === "shuffled" &&
                    "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
                )}
              >
                <Shuffle className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Shuffle</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              aria-expanded={showAddForm}
              className={TOOL_BUTTON}
            >
              <Plus className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Add card</span>
            </button>
            {cards.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const csv = [
                    "Front,Back,Chapter,Mastery",
                    ...cards.map((c) =>
                      [c.front, c.back, c.topic, c.mastery]
                        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
                        .join(","),
                    ),
                  ].join("\n");
                  const url = URL.createObjectURL(
                    new Blob([csv], { type: "text/csv;charset=utf-8" }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${topicTitle || "flashcards"}-deck.csv`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 4000);
                }}
                title="Export flashcards as CSV (Anki / Quizlet compatible)"
                className={TOOL_BUTTON}
              >
                <Download className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Export</span>
              </button>
            )}
            {onRegenerateCards && (
              <button
                type="button"
                onClick={onRegenerateCards}
                title="Regenerate flashcards from the source document"
                className={TOOL_BUTTON}
              >
                <RefreshCw className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Regenerate</span>
              </button>
            )}
            <button
              type="button"
              disabled={isGenerating}
              onClick={onGenerateMoreCards}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 transition hover:brightness-110 disabled:opacity-50 focus-visible:rounded-xl"
            >
              <Sparkles className="size-3.5" aria-hidden />
              <span>{isGenerating ? "Generating..." : "Generate"}</span>
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="inline-flex rounded-xl border border-border bg-muted/50 p-0.5">
            {(
              [
                { id: "all", label: `All ${cards.length}` },
                { id: "learning", label: `Learning ${cards.length - counts.mastered}` },
                { id: "mastered", label: `Mastered ${counts.mastered}` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={progress.filter === tab.id}
                onClick={() =>
                  onProgressChange({
                    ...progress,
                    filter: tab.id,
                    currentIndex: 0,
                    isFlipped: false,
                  })
                }
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-medium tabular-nums transition-colors duration-150 focus-visible:rounded-lg",
                  progress.filter === tab.id
                    ? "bg-card text-foreground shadow-xs"
                    : "text-slate-500 hover:text-foreground dark:text-slate-400",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {restrictTo && (
            <button
              type="button"
              onClick={() => restartRound(null)}
              className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-400"
            >
              Missed cards only <X className="size-3" aria-hidden />
            </button>
          )}

          <div className="flex min-w-24 flex-1 items-center gap-2">
            <MasteryBar counts={counts} className="h-1.5 flex-1" />
            <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
              {masteryPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Inline Manual Card Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCard}
          className="order-3 space-y-3 rounded-2xl border border-sky-500/30 bg-card p-4 shadow-xs sm:order-none"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="flashcard-front"
                className="mb-1 block text-xs font-medium text-foreground"
              >
                Front (Question / Prompt)
              </label>
              <textarea
                id="flashcard-front"
                value={frontInput}
                onChange={(e) => setFrontInput(e.target.value)}
                rows={2}
                placeholder="e.g., State Gauss's Law in integral form."
                className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground placeholder:text-slate-500 focus:border-sky-500 focus:outline-none dark:placeholder:text-slate-400"
              />
            </div>
            <div>
              <label
                htmlFor="flashcard-back"
                className="mb-1 block text-xs font-medium text-foreground"
              >
                Back (Answer / Intuition)
              </label>
              <textarea
                id="flashcard-back"
                value={backInput}
                onChange={(e) => setBackInput(e.target.value)}
                rows={2}
                placeholder="Electric flux through a closed surface equals Q_enc / epsilon_0."
                className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground placeholder:text-slate-500 focus:border-sky-500 focus:outline-none dark:placeholder:text-slate-400"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted focus-visible:rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!frontInput.trim() || !backInput.trim()}
              className="rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 focus-visible:rounded-xl"
            >
              Save Flashcard
            </button>
          </div>
        </form>
      )}

      {showRecap ? (
        <div className="order-1 rounded-2xl border border-border bg-card px-5 py-7 text-center shadow-xs sm:order-none">
          <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Trophy className="size-5" aria-hidden />
          </span>
          <h3 className="mt-3 font-serif text-lg font-bold text-foreground">Round complete</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            You rated {total} card{total === 1 ? "" : "s"} · {recallPct}% recalled well
          </p>
          <dl className="mx-auto mt-4 grid max-w-md grid-cols-4 gap-2">
            {RATINGS.map((r) => (
              <div key={r.mastery} className={cn("rounded-xl border px-2 py-2", r.style)}>
                <dd className="text-lg font-bold tabular-nums">{recapCounts[r.mastery]}</dd>
                <dt className="text-[11px] font-semibold">{r.label}</dt>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {missedIds.length > 0 && (
              <button
                type="button"
                onClick={() => restartRound(missedIds)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 text-xs font-bold text-white shadow-xs hover:brightness-110 focus-visible:rounded-xl"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Review {missedIds.length} missed
              </button>
            )}
            <button
              type="button"
              onClick={() => restartRound(restrictTo)}
              className="inline-flex h-9 items-center rounded-xl border border-border bg-muted/40 px-4 text-xs font-semibold text-foreground hover:bg-muted focus-visible:rounded-xl"
            >
              Study again
            </button>
            <button
              type="button"
              onClick={() => setStoredDeck({ ...deck, recapDismissed: true })}
              className="inline-flex h-9 items-center rounded-xl border border-border px-4 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:rounded-xl"
            >
              Keep browsing
            </button>
          </div>
        </div>
      ) : activeCard ? (
        <>
          {/* The card — a height that follows the window so the rating bar is never pushed away */}
          <div className="relative order-1 sm:order-none">
            <div
              aria-hidden="true"
              className="mx-3 -mb-2 h-3 rounded-t-2xl border border-b-0 border-border/70 bg-muted/50"
            />
            <div
              onClick={toggleFlip}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.code === "Space") {
                  e.preventDefault();
                  toggleFlip();
                }
              }}
              role="button"
              tabIndex={0}
              aria-pressed={progress.isFlipped}
              aria-label={
                progress.isFlipped
                  ? "Flashcard answer — press Space to show the question"
                  : "Flashcard question — press Space to show the answer"
              }
              className="group relative h-[clamp(200px,32vh,340px)] w-full cursor-pointer select-none [perspective:1200px] focus-visible:rounded-2xl"
            >
              <div
                className={cn(
                  "relative size-full transition-transform duration-300 ease-out [transform-style:preserve-3d]",
                  progress.isFlipped ? "[transform:rotateY(180deg)]" : "",
                )}
              >
                {/* Front Face */}
                <div className="absolute inset-0 flex flex-col gap-2 rounded-2xl border border-border bg-card p-5 shadow-xs [backface-visibility:hidden]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex min-w-0 items-center rounded-full border border-slate-500/20 bg-slate-500/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <span className="truncate">{activeCard.topic || topicTitle}</span>
                    </span>
                    {activeCard.offline && <OfflineChip />}
                    {badge && (
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                          badge.style,
                        )}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>

                  <div className="flex min-h-0 flex-1 overflow-y-auto px-2">
                    <div className="m-auto text-center text-base font-semibold leading-snug text-foreground sm:text-lg">
                      <MarkdownRenderer content={activeCard.front} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium tabular-nums">
                      Card {safeIndex + 1} / {total}
                    </span>
                    <span>Click or press Space to show the answer</span>
                  </div>
                </div>

                {/* Back Face */}
                <div className="absolute inset-0 flex flex-col gap-2 rounded-2xl border border-sky-500/35 bg-card p-5 shadow-xs [backface-visibility:hidden] [transform:rotateY(180deg)]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                      Answer & Explanation
                    </span>
                    <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      Card {safeIndex + 1} / {total}
                    </span>
                  </div>

                  <div className="flex min-h-0 flex-1 overflow-y-auto px-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    <div className="m-auto w-full">
                      <MarkdownRenderer content={activeCard.back} />
                    </div>
                  </div>

                  <div className="text-center text-xs text-slate-500 dark:text-slate-400">
                    How well did you recall it?
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Rating bar: stays in view at the bottom of the study area */}
          <div
            className="sticky bottom-1 z-10 order-1 flex items-stretch gap-2 rounded-2xl border border-border bg-card/95 p-2 shadow-md backdrop-blur sm:order-none"
            onClick={releaseFocusAfterClick}
          >
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous flashcard"
              title="Previous (←)"
              className="inline-flex w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-foreground transition-colors hover:bg-muted focus-visible:rounded-xl"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>

            {progress.isFlipped ? (
              <div
                className="grid min-w-0 flex-1 grid-cols-4 gap-1.5 sm:gap-2"
                role="group"
                aria-label="Rate your recall"
              >
                {RATINGS.map((r) => (
                  <button
                    key={r.mastery}
                    type="button"
                    onClick={() => rate(r.mastery)}
                    aria-label={`${r.label}${waits ? `, see again in ${waits[r.mastery]}` : ""}`}
                    className={cn(
                      "relative flex h-11 flex-col items-center justify-center rounded-xl border px-1 leading-tight transition-colors focus-visible:rounded-xl",
                      r.style,
                    )}
                  >
                    <span className="text-xs font-bold">{r.label}</span>
                    <span className="text-[10px] font-medium tabular-nums opacity-80">
                      {waits?.[r.mastery]}
                    </span>
                    <kbd className="absolute right-1 top-0.5 hidden font-mono text-[9px] opacity-60 sm:block">
                      {r.key}
                    </kbd>
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={toggleFlip}
                className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-sm font-bold text-white shadow-xs shadow-sky-600/20 transition hover:brightness-110 focus-visible:rounded-xl"
              >
                Show answer
                <kbd className="hidden rounded border border-white/40 px-1.5 font-mono text-[10px] font-medium sm:inline">
                  Space
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={goNext}
              aria-label="Next flashcard"
              title="Next (→)"
              className="inline-flex w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-foreground transition-colors hover:bg-muted focus-visible:rounded-xl"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </>
      ) : (
        <div className="order-1 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center sm:order-none">
          <span className="mb-3 grid size-10 place-items-center rounded-xl bg-muted text-slate-600 dark:text-slate-300">
            <Layers className="size-5" aria-hidden />
          </span>
          <p className="text-sm font-semibold text-foreground">
            {cards.length > 0 ? "No cards match this filter" : "No flashcards generated yet"}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {cards.length > 0
              ? "Switch back to All cards to continue studying or generate fresh cards."
              : "Generate AI flashcards directly from your loaded notes or add cards manually."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {cards.length > 0 ? (
              <button
                type="button"
                onClick={showAllCards}
                className="rounded-xl border border-border bg-muted/40 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted focus-visible:rounded-xl"
              >
                Show All Cards
              </button>
            ) : (
              <button
                type="button"
                disabled={isGenerating}
                onClick={onGenerateMoreCards}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 hover:brightness-110 focus-visible:rounded-xl"
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span>{isGenerating ? "Generating..." : "Generate Flashcards"}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
