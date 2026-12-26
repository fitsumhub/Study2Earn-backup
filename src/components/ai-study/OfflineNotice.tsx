import { AlertTriangle, Sparkles } from "lucide-react";

/** On one card or question the offline engine wrote. */
export function OfflineChip() {
  return (
    <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
      Offline-built · needs review
    </span>
  );
}

/** Above a deck or an exam that holds content built without AI. */
export function OfflineNotice({
  share,
  what,
  onRetry,
}: {
  share: "all" | "some" | null;
  what: string;
  /** Asks before anything is replaced. */
  onRetry?: () => void;
}) {
  if (!share) return null;
  return (
    <div
      role="status"
      className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300"
    >
      <AlertTriangle className="size-4 shrink-0" />
      <p className="min-w-0 flex-1">
        <strong>Needs review (offline-built).</strong>{" "}
        {share === "all" ? `These ${what} were` : `Some of these ${what} were`} built from your
        document without AI. No XP is awarded from offline-built sets until rebuilt with AI.
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white hover:bg-sky-700"
        >
          <Sparkles className="size-3.5" /> Retry with AI
        </button>
      )}
    </div>
  );
}
