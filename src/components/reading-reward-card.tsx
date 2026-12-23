import { Clock } from "lucide-react";

import { Progress } from "@/components/ui/progress";
import type { useReadingTime } from "@/hooks/use-reading-time";
import { cn } from "@/lib/utils";

type ReadingTimeState = ReturnType<typeof useReadingTime>;

export function ReadingRewardCard({
  reading,
  className,
  compact,
}: {
  reading: ReadingTimeState;
  className?: string;
  compact?: boolean;
}) {
  const rule = `${reading.xpPerBlock} XP for every ${reading.blockMinutes} verified minutes`;

  if (!reading.loggedIn) {
    return (
      <div
        className={cn("min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5", className)}
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Reading reward
        </p>
        <p className="mt-2 text-sm text-slate-600">Sign in to earn {rule} of reading.</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-brand-gold/40 bg-white p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            Reading reward
          </p>
          <h3 className="mt-1 text-lg font-bold text-slate-900 break-words">
            +{reading.xpPerBlock} XP every {reading.blockMinutes} minutes
          </h3>
          {!compact && (
            <p className="mt-1 text-sm text-slate-500">
              Only time with a course PDF open and in view counts. The server keeps the clock.
            </p>
          )}
        </div>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-gold/10 text-brand-gold">
          <Clock className="size-5" />
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-600 truncate">
            {reading.formatted} read · {reading.xpEarned.toLocaleString()} XP earned
          </span>
          <span className="shrink-0 font-medium tabular-nums text-slate-500 dark:text-slate-400">
            {reading.progressPercent}%
          </span>
        </div>
        <div className="relative overflow-hidden rounded-full">
          <Progress
            value={reading.progressPercent}
            aria-label="Progress to the next reading XP"
            className="h-2 bg-amber-100 [&>div]:bg-brand-gold"
          />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          <Clock className="size-3.5 shrink-0" />
          {reading.minutesToNextXp} min to the next +{reading.xpPerBlock} XP
        </p>
      </div>
    </div>
  );
}
