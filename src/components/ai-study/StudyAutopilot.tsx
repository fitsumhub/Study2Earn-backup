import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Flame,
  Layers,
  ListChecks,
  Rocket,
  Target,
  Timer,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  buildCoachPlan,
  getDailyGoal,
  getExamDates,
  getStreak,
  setDailyGoal,
  setExamDate,
  subscribeCoach,
  type CoachTask,
} from "@/lib/study-coach-store";
import { subscribeStudySets, type StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

const KIND_STYLE: Record<CoachTask["kind"], { icon: typeof Layers; cls: string }> = {
  review: { icon: Layers, cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  weak: { icon: Target, cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
  new: { icon: Rocket, cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  exam: { icon: Timer, cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  start: { icon: ListChecks, cls: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
};

/**
 * Automatic study coach: streak, daily goal, spaced-repetition queue and a
 * prioritised "today" plan — all derived from what the learner already did.
 */
export function StudyAutopilot({
  studySets,
  onOpen,
}: {
  studySets: StudySet[];
  onOpen: (setId: string, mode: CoachTask["mode"]) => void;
}) {
  const [, force] = useState(0);
  useEffect(() => {
    const bump = () => force((n) => n + 1);
    const a = subscribeCoach(bump);
    const b = subscribeStudySets(bump);
    return () => {
      a();
      b();
    };
  }, []);

  const plan = buildCoachPlan(studySets);
  const streak = getStreak();
  const goal = getDailyGoal();
  const exams = getExamDates();
  const pct = Math.min(100, Math.round((streak.today / Math.max(1, goal)) * 100));
  const done = streak.today >= goal;
  const examSets = useMemo(() => studySets.filter((s) => !s.isArchived), [studySets]);
  const [examSetId, setExamSetId] = useState("");
  const activeExamSet = examSetId || plan.nextExam?.setId || examSets[0]?.id || "";

  if (studySets.length === 0) return null;

  const R = 26;
  const C = 2 * Math.PI * R;

  return (
    <section
      aria-label="Study autopilot"
      className="mb-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-4 border-b border-border bg-gradient-to-r from-sky-500/10 via-transparent to-violet-500/10 px-4 py-3">
        <div className="relative size-16 shrink-0">
          <svg viewBox="0 0 64 64" className="size-16 -rotate-90">
            <circle cx="32" cy="32" r={R} fill="none" strokeWidth="6" className="stroke-muted" />
            <circle
              cx="32"
              cy="32"
              r={R}
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C - (C * pct) / 100}
              className={cn(
                "transition-all duration-700",
                done ? "stroke-emerald-500" : "stroke-sky-500",
              )}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-xs font-bold tabular-nums">
            {done ? <CheckCircle2 className="size-5 text-emerald-500" /> : `${pct}%`}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-bold">
            Study Autopilot
            <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
              auto
            </span>
          </p>
          <p className="text-xs text-muted-foreground">
            {done
              ? "Daily goal reached — anything more is a bonus."
              : `${streak.today}/${goal} study actions today · ${plan.dueTotal} card${plan.dueTotal === 1 ? "" : "s"} due`}
          </p>
          <div className="mt-1.5 flex items-center gap-1" aria-label="Last 7 days">
            {streak.week.map((d) => (
              <span
                key={d.key}
                title={`${d.key}: ${d.count} actions`}
                className={cn(
                  "h-1.5 w-6 rounded-full",
                  d.hit ? "bg-emerald-500" : d.count > 0 ? "bg-sky-400/60" : "bg-muted",
                )}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-center">
          <div>
            <p className="flex items-center justify-center gap-1 text-xl font-bold tabular-nums">
              <Flame
                className={cn(
                  "size-5",
                  streak.current > 0 ? "text-orange-500" : "text-muted-foreground",
                )}
              />
              {streak.current}
            </p>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">day streak</p>
          </div>
          <label
            htmlFor="autopilot-daily-goal"
            className="text-left text-[10px] uppercase tracking-wide text-muted-foreground"
          >
            Daily goal
            <select
              id="autopilot-daily-goal"
              name="dailyGoal"
              value={goal}
              onChange={(e) => setDailyGoal(Number(e.target.value))}
              className="mt-0.5 block rounded-md border border-border bg-background px-1.5 py-1 text-xs font-medium normal-case text-foreground"
            >
              {[10, 20, 30, 50, 80].map((n) => (
                <option key={n} value={n}>
                  {n} actions
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <ul className="divide-y divide-border">
        {plan.tasks.map((t) => {
          const k = KIND_STYLE[t.kind];
          const Icon = k.icon;
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onOpen(t.setId, t.mode)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/50"
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg",
                    k.cls,
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{t.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.detail}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
        <CalendarDays className="size-3.5" />
        {plan.nextExam ? (
          <span>
            Next exam: <strong className="text-foreground">{plan.nextExam.setTitle}</strong> in{" "}
            {plan.nextExam.daysLeft} day{plan.nextExam.daysLeft === 1 ? "" : "s"} — aim for about{" "}
            <strong className="text-foreground">{plan.suggestedToday}</strong> cards a day.
          </span>
        ) : (
          <span>Set an exam date and the plan sizes your daily workload automatically.</span>
        )}
        <span className="ml-auto flex items-center gap-1.5">
          <select
            id="autopilot-exam-course"
            name="examCourse"
            aria-label="Course for exam date"
            value={activeExamSet}
            onChange={(e) => setExamSetId(e.target.value)}
            className="max-w-[140px] rounded-md border border-border bg-background px-1.5 py-1 text-xs text-foreground"
          >
            {examSets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <input
            id="autopilot-exam-date"
            name="examDate"
            type="date"
            aria-label="Exam date"
            value={exams[activeExamSet] ?? ""}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => activeExamSet && setExamDate(activeExamSet, e.target.value || null)}
            className="rounded-md border border-border bg-background px-1.5 py-1 text-xs text-foreground"
          />
        </span>
      </div>
    </section>
  );
}
