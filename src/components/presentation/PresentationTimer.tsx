import { Pause, Play, RotateCcw } from "lucide-react";

import { cn } from "@/lib/utils";
import { presentationTimer, usePresentationTimer } from "./presentation-timer-store";

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** `large` is the touch version used in the "More" sheet. */
export function PresentationTimer({ large = false }: { large?: boolean }) {
  const { seconds, running } = usePresentationTimer();

  const button = cn(
    "inline-flex items-center justify-center rounded transition hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)]",
    large ? "size-11 rounded-lg" : "p-0.5",
  );

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] text-[var(--deck-chrome-text)]",
        large ? "px-2 text-base" : "px-2 py-1 text-xs",
      )}
    >
      <span className="min-w-[40px] text-center font-mono font-semibold s2e-deck-tabular">
        {formatTime(seconds)}
      </span>
      <button
        type="button"
        onClick={presentationTimer.toggle}
        className={cn(button, "text-[var(--deck-chrome-sub)]")}
        aria-label={running ? "Pause presentation timer" : "Start presentation timer"}
        title={running ? "Pause timer" : "Start timer"}
      >
        {running ? (
          <Pause className={large ? "size-5" : "size-3.5"} />
        ) : (
          <Play className={large ? "size-5" : "size-3.5"} />
        )}
      </button>
      <button
        type="button"
        onClick={presentationTimer.reset}
        className={cn(button, "text-[var(--deck-chrome-muted)]")}
        aria-label="Reset presentation timer"
        title="Reset timer"
      >
        <RotateCcw className={large ? "size-4.5" : "size-3"} />
      </button>
    </div>
  );
}
