import { CalendarDays, CalendarPlus, Flame, Layers, Play, Timer } from "lucide-react";
import { useEffect, useState } from "react";

import {
  buildCoachPlan,
  getExamDates,
  getStreak,
  setExamDate,
  subscribeCoach,
} from "@/lib/study-coach-store";
import type { StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

export const MASTERY_META = [
  { key: "mastered", label: "Mastered", bar: "bg-emerald-500", dot: "bg-emerald-500" },
  { key: "familiar", label: "Familiar", bar: "bg-sky-500", dot: "bg-sky-500" },
  { key: "learning", label: "Learning", bar: "bg-amber-500", dot: "bg-amber-500" },
  {
    key: "unfamiliar",
    label: "Unfamiliar",
    bar: "bg-slate-300 dark:bg-slate-600",
    dot: "bg-slate-400",
  },
] as const;

export function masteryCounts(sets: Pick<StudySet, "flashcards">[]) {
  const c = { mastered: 0, familiar: 0, learning: 0, unfamiliar: 0 };
  for (const s of sets) for (const f of s.flashcards) c[f.mastery] += 1;
  return c;
}

function useCoachTick() {
  const [, force] = useState(0);
  useEffect(() => subscribeCoach(() => force((n) => n + 1)), []);
}

export function MasteryBar({
  counts,
  className,
}: {
  counts: ReturnType<typeof masteryCounts>;
  className?: string;
}) {
  const total = counts.mastered + counts.familiar + counts.learning + counts.unfamiliar;
  return (
    <div
      className={cn("flex h-2 overflow-hidden rounded-full bg-muted", className)}
      role="img"
      aria-label={MASTERY_META.map((m) => `${counts[m.key]} ${m.label}`).join(", ")}
    >
      {total > 0 &&
        MASTERY_META.map((m) => (
          <span
            key={m.key}
            className={m.bar}
            style={{ width: `${(counts[m.key] / total) * 100}%` }}
          />
        ))}
    </div>
  );
}

/** Library-wide dashboard: totals, mastery split, due cards, streak and exam countdowns. */
export function LibraryInsights({
  sets,
  onOpen,
}: {
  sets: StudySet[];
  onOpen: (setId: string, tab?: string) => void;
}) {
  useCoachTick();
  const live = sets.filter((s) => !s.isArchived);
  if (live.length === 0) return null;

  const counts = masteryCounts(live);
  const cards = counts.mastered + counts.familiar + counts.learning + counts.unfamiliar;
  const plan = buildCoachPlan(live);
  const streak = getStreak();
  const exams = getExamDates();
  const upcoming = live
    .map((s) => ({
      set: s,
      days: exams[s.id]
        ? Math.ceil((new Date(`${exams[s.id]}T00:00:00`).getTime() - Date.now()) / 86_400_000)
        : null,
    }))
    .filter((x): x is { set: StudySet; days: number } => x.days !== null && x.days >= 0)
    .sort((a, b) => a.days - b.days)
    .slice(0, 3);
  const reviewTask = plan.tasks.find((t) => t.kind === "review");
  const masteredPct = cards > 0 ? Math.round((counts.mastered / cards) * 100) : 0;

  return (
    <section
      aria-label="Library overview"
      className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Study sets" value={live.length} />
        <Tile label="Flashcards" value={cards} icon={<Layers className="size-4 text-sky-500" />} />
        <Tile
          label="Due to review"
          value={plan.dueTotal}
          accent={plan.dueTotal > 0 ? "text-sky-600 dark:text-sky-400" : undefined}
        />
        <Tile
          label="Day streak"
          value={streak.current}
          icon={
            <Flame
              className={cn("size-4", streak.current ? "text-orange-500" : "text-muted-foreground")}
            />
          }
        />
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold">Mastery · {masteredPct}% mastered</span>
          {reviewTask && (
            <button
              type="button"
              onClick={() => onOpen(reviewTask.setId, "flashcards")}
              className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
            >
              <Play className="size-3 fill-current" /> Review {plan.dueTotal} due
            </button>
          )}
        </div>
        <MasteryBar counts={counts} className="h-2.5" />
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {MASTERY_META.map((m) => (
            <li key={m.key} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", m.dot)} />
              {m.label} <strong className="tabular-nums text-foreground">{counts[m.key]}</strong>
            </li>
          ))}
        </ul>
      </div>

      {upcoming.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {upcoming.map(({ set, days }) => (
            <div
              key={set.id}
              className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2"
            >
              <Timer className="size-4 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{set.title}</p>
                <p className="text-[11px] text-muted-foreground">
                  Exam {days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpen(set.id, "quiz")}
                className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-[11px] font-bold text-white hover:bg-amber-600"
              >
                Mock exam
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Tile({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: number;
  icon?: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-background px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={cn("mt-0.5 flex items-center gap-1.5 text-2xl font-bold tabular-nums", accent)}>
        {icon}
        {value}
      </p>
    </div>
  );
}

/** Per-set strip shown under a card: mastery split + exam date. */
export function SetStrip({ set }: { set: StudySet }) {
  useCoachTick();
  const counts = masteryCounts([set]);
  const total = set.flashcards.length;
  const iso = getExamDates()[set.id];
  const days = iso
    ? Math.ceil((new Date(`${iso}T00:00:00`).getTime() - Date.now()) / 86_400_000)
    : null;
  const [editing, setEditing] = useState(false);

  return (
    <div className="mt-1.5 space-y-1.5 rounded-xl border border-border bg-card/60 px-3 py-2">
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>
          {total === 0
            ? "No flashcards yet"
            : `${counts.mastered}/${total} mastered · ${counts.learning + counts.unfamiliar} to learn`}
        </span>
        {editing ? (
          <input
            type="date"
            autoFocus
            aria-label={`Exam date for ${set.title}`}
            defaultValue={iso ?? ""}
            min={new Date().toISOString().slice(0, 10)}
            onBlur={() => setEditing(false)}
            onChange={(e) => {
              setExamDate(set.id, e.target.value || null);
              setEditing(false);
            }}
            className="rounded border border-border bg-background px-1 text-[10px] text-foreground"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold hover:bg-muted",
              days !== null && days >= 0 && days <= 7 ? "text-amber-600" : "text-muted-foreground",
            )}
          >
            {days !== null && days >= 0 ? (
              <>
                <CalendarDays className="size-3" /> {days === 0 ? "Exam today" : `${days}d to exam`}
              </>
            ) : (
              <>
                <CalendarPlus className="size-3" /> Exam date
              </>
            )}
          </button>
        )}
      </div>
      <MasteryBar counts={counts} className="h-1.5" />
    </div>
  );
}
