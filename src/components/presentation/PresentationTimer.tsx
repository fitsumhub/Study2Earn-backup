import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PresentationTimer() {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  return (
    <div className="hidden items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs text-slate-200 sm:flex">
      <span className="font-mono font-semibold s2e-deck-tabular min-w-[40px] text-center">
        {formatTime(seconds)}
      </span>
      <button
        type="button"
        onClick={() => setRunning((r) => !r)}
        className="rounded p-0.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
        aria-label={running ? "Pause presentation timer" : "Start presentation timer"}
        title={running ? "Pause timer" : "Start timer"}
      >
        {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </button>
      <button
        type="button"
        onClick={() => {
          setRunning(false);
          setSeconds(0);
        }}
        className="rounded p-0.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
        aria-label="Reset presentation timer"
        title="Reset timer"
      >
        <RotateCcw className="size-3" />
      </button>
    </div>
  );
}
