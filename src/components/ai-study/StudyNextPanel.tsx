import { FileText, GraduationCap, Layers } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cardSchedule, readSrsMap, subscribeCoach } from "@/lib/study-coach-store";
import type { StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

type Mode = "notes" | "flashcards" | "quiz";

/** Same storage key the A+ notes viewer keeps its reading progress under. */
const readChaptersOf = (setId: string): string[] => {
  try {
    const view = JSON.parse(localStorage.getItem(`study2earn-aplus-view:${setId}`) ?? "{}");
    return Array.isArray(view.read) ? view.read : [];
  } catch {
    return [];
  }
};

/**
 * "Pick up where you left off": where the student stands in this study set (notes read, cards due,
 * exam questions and weak topics) with one button into each, and the most useful one marked.
 */
export function StudyNextPanel({
  studySet,
  onOpenMode,
}: {
  studySet: StudySet;
  onOpenMode: (mode: Mode) => void;
}) {
  // Progress lives in localStorage: read it in the browser only, so the server and the first
  // client render agree.
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setReady(true);
    return subscribeCoach(() => setTick((n) => n + 1));
  }, []);

  const stats = useMemo(() => {
    const cards = studySet.flashcards;
    const srs = ready ? readSrsMap() : {};
    const due = ready ? cards.filter((c) => cardSchedule(c, srs) !== "later").length : 0;
    const mastered = cards.filter((c) => c.mastery === "mastered").length;

    const chapters = studySet.aplus?.chapters?.length ?? 0;
    const readCount = ready && chapters > 0 ? readChaptersOf(studySet.id).length : 0;

    const questions = studySet.aplus
      ? studySet.aplus.report.coverage.reduce((n, c) => n + c.questions, 0)
      : studySet.quizzes.length;
    return {
      cards: cards.length,
      due,
      mastered,
      chapters,
      readCount: Math.min(readCount, chapters),
      concepts: studySet.notes?.keyConcepts?.length ?? 0,
      questions,
      weak: studySet.weakTopics.slice(0, 2),
      accuracy: studySet.progress.quizAccuracyPct,
    };
    // `tick` re-reads the review schedule after a card was rated elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studySet, ready, tick]);

  const next: Mode =
    stats.due > 0 && stats.cards > 0
      ? "flashcards"
      : stats.weak.length > 0 && stats.questions > 0
        ? "quiz"
        : "notes";

  const readPct = stats.chapters > 0 ? Math.round((stats.readCount / stats.chapters) * 100) : 0;
  const masteredPct = stats.cards > 0 ? Math.round((stats.mastered / stats.cards) * 100) : 0;

  const tiles = [
    {
      mode: "notes" as const,
      icon: FileText,
      title: "Read your notes",
      big: stats.chapters > 0 ? `${readPct}%` : String(stats.concepts),
      unit: stats.chapters > 0 ? "read" : "key concepts",
      detail:
        stats.chapters > 0
          ? `${stats.readCount} of ${stats.chapters} chapters`
          : "Structured summary",
      pct: stats.chapters > 0 ? readPct : 0,
      tone: {
        icon: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
        bar: "bg-sky-500",
        ring: "hover:border-sky-500/50",
      },
    },
    {
      mode: "flashcards" as const,
      icon: Layers,
      title: "Review flashcards",
      big: stats.cards === 0 ? "0" : stats.due > 0 ? String(stats.due) : "✓",
      unit: stats.cards === 0 ? "cards" : stats.due > 0 ? "due now" : "all caught up",
      detail: `${stats.mastered} of ${stats.cards} mastered`,
      pct: masteredPct,
      tone: {
        icon: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
        bar: "bg-violet-500",
        ring: "hover:border-violet-500/50",
      },
    },
    {
      mode: "quiz" as const,
      icon: GraduationCap,
      title: "Practice exam",
      big: String(stats.questions),
      unit: "questions",
      detail: stats.weak.length > 0 ? `Weak: ${stats.weak.join(", ")}` : "Mixed difficulty",
      pct: stats.accuracy,
      tone: {
        icon: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        bar: "bg-emerald-500",
        ring: "hover:border-emerald-500/50",
      },
    },
  ];

  return (
    <section aria-label="Pick up where you left off" className="mt-5">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Pick up where you left off
      </p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {tiles.map(({ mode, icon: Icon, title, big, unit, detail, pct, tone }) => (
          <button
            key={mode}
            type="button"
            onClick={() => onOpenMode(mode)}
            aria-label={`${title}: ${big} ${unit}. ${detail}`}
            className={cn(
              // Phones: icon beside the text (compact rows). sm and up: three stacked tiles.
              "group relative grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 rounded-xl border bg-muted/30 p-3 text-left transition-colors hover:bg-muted/60 focus-visible:rounded-xl sm:flex sm:flex-col sm:items-stretch sm:gap-x-0 sm:p-3.5",
              mode === next ? "border-sky-500/50 ring-1 ring-sky-500/20" : "border-border",
              tone.ring,
            )}
          >
            {mode === next && (
              <span className="absolute right-2.5 top-2.5 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                Up next
              </span>
            )}
            <span
              className={cn(
                "row-span-4 flex size-8 items-center justify-center rounded-lg sm:row-span-1",
                tone.icon,
              )}
            >
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="col-start-2 text-xs font-semibold text-foreground sm:mt-2.5">
              {title}
            </span>
            <span className="col-start-2 mt-0.5 flex items-baseline gap-1.5">
              <span className="font-serif text-2xl font-bold tabular-nums text-foreground">
                {big}
              </span>
              <span className="text-xs text-muted-foreground">{unit}</span>
            </span>
            <span className="col-start-2 mt-0.5 truncate text-[11px] text-muted-foreground">
              {detail}
            </span>
            <span
              aria-hidden
              className="col-start-2 mt-2 h-1 overflow-hidden rounded-full bg-muted sm:mt-3"
            >
              <span
                className={cn("block h-full rounded-full transition-all", tone.bar)}
                style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
              />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
