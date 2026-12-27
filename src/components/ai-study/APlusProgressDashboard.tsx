import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Circle,
  Layers,
  ListChecks,
  Loader2,
  Pause,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react";

import type { ChapterProgress, EngineProgress } from "@/lib/aplus/engine";
import { PIPELINE_STAGES, type APlusTaskKey } from "@/lib/aplus/types";
import { cn } from "@/lib/utils";

const TASKS: Array<{ key: APlusTaskKey; label: string; icon: typeof BookOpen }> = [
  { key: "notes", label: "Smart Notes", icon: BookOpen },
  { key: "flashcards", label: "Flashcards", icon: Layers },
  { key: "exam", label: "Exam Quiz", icon: ListChecks },
];

const CHAPTER_STATE: Record<ChapterProgress["state"], { label: string; className: string }> = {
  waiting: { label: "Waiting", className: "text-muted-foreground" },
  working: { label: "Working", className: "text-sky-600 dark:text-sky-400" },
  done: { label: "Done", className: "text-emerald-600 dark:text-emerald-400" },
  fallback: { label: "Needs AI retry", className: "text-amber-600 dark:text-amber-400" },
  failed: { label: "Failed", className: "text-rose-600 dark:text-rose-400" },
};

function ChapterIcon({ state }: { state: ChapterProgress["state"] }) {
  if (state === "done") return <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />;
  if (state === "working") return <Loader2 className="size-4 shrink-0 animate-spin text-sky-500" />;
  if (state === "fallback") return <TriangleAlert className="size-4 shrink-0 text-amber-500" />;
  if (state === "failed") return <AlertTriangle className="size-4 shrink-0 text-rose-500" />;
  return <Circle className="size-4 shrink-0 text-muted-foreground/40" />;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border px-3 py-2">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="text-lg font-bold tabular-nums leading-tight">{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** What the generation is doing right now — every number comes from finished requests. */
export function APlusProgressDashboard({
  progress,
  stopping,
  onReadNotes,
  onPause,
  onCancel,
  onRetryTask,
  onRetryChapter,
}: {
  progress: EngineProgress | null;
  /** Pause was pressed; the requests already sent are still finishing. */
  stopping: boolean;
  onReadNotes: (setId: string) => void;
  onPause: () => void;
  onCancel: () => void;
  onRetryTask?: (target: APlusTaskKey) => void;
  onRetryChapter?: (chapterId: string) => void;
}) {
  const pct = progress?.percent ?? 2;
  const chapters = progress?.chapterList ?? [];
  const done = chapters.filter((c) => c.state === "done" || c.state === "fallback").length;
  const working = chapters.filter((c) => c.state === "working").length;
  const retry = chapters.filter((c) => c.state === "fallback").length;
  const info = progress?.info;
  const v = progress?.verification;

  return (
    <div className="space-y-4">
      <div>
        {progress?.fileName && (
          <p className="truncate text-sm font-bold" title={progress.fileName}>
            {progress.fileName}
          </p>
        )}
        {info && (
          <p className="text-xs text-muted-foreground">
            {info.units} {info.unitKind}
            {info.units === 1 ? "" : "s"}
            {info.ocrPages > 0 && ` · ${info.ocrPages} read with OCR`}
            {info.language === "am" && " · Amharic"}
            {progress?.provider && progress.engine === "ai" && ` · AI: ${progress.provider}`}
            {progress?.engine === "offline" && " · Offline engine"}
          </p>
        )}
        <div className="mb-1.5 mt-3 flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2 font-semibold" role="status">
            <Loader2 className="size-4 shrink-0 animate-spin text-sky-500" />
            {stopping
              ? "Pausing — finishing the requests already sent"
              : (progress?.message ?? "Starting…")}
          </span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{pct}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {progress?.aiIssue && (
        <p className="flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>
            <strong>AI is unavailable:</strong> {progress.aiIssue} The offline engine is filling in;
            you can improve those sections with AI later.
          </span>
        </p>
      )}

      {progress?.streamingPreview && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-sky-600 dark:text-sky-400">
            Streaming first Smart Notes…
          </p>
          <p className="max-h-24 overflow-hidden whitespace-pre-wrap text-xs text-muted-foreground">
            {progress.streamingPreview}
          </p>
        </div>
      )}

      {progress?.previewSetId && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2">
          <p className="min-w-0 flex-1 text-sm font-semibold">
            Your Smart Notes are ready to read
            {progress.timings?.firstVisibleMs != null &&
              ` (${(progress.timings.firstVisibleMs / 1000).toFixed(1)}s)`}
            .
          </p>
          <button
            type="button"
            onClick={() => onReadNotes(progress.previewSetId!)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <BookOpen className="size-3.5" /> Read notes now
          </button>
        </div>
      )}

      {chapters.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            label="Chapters done"
            value={`${done}/${chapters.length}`}
            hint={retry ? `${retry} need AI retry` : working ? `${working} in progress` : undefined}
          />
          <Stat label="Source covered" value={`${progress?.sourcePct ?? 0}%`} hint="by notes" />
          <Stat label="Answers verified" value={String(v?.confirmed ?? 0)} hint="second AI pass" />
          <Stat label="Needs review" value={String(v?.review ?? 0)} hint="kept apart" />
        </div>
      )}

      <ul className="space-y-2">
        {TASKS.map(({ key, label, icon: Icon }) => {
          const t = progress?.tasks[key];
          const share = t?.total ? (t.done / t.total) * 100 : 0;
          return (
            <li key={key} className="flex items-center gap-3 text-sm">
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="w-24 shrink-0 font-medium">{label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-sky-500 transition-all duration-500"
                  style={{ width: `${share}%` }}
                />
              </span>
              <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                {t?.total ? `${t.done}/${t.total} parts` : "—"}
              </span>
              {onRetryTask && (t?.state === "failed" || t?.state === "partial") && (
                <button
                  type="button"
                  onClick={() => onRetryTask(key)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] font-semibold hover:bg-muted"
                >
                  <RotateCcw className="size-3" /> Retry
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <details className="rounded-xl border border-border">
        <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
          Pipeline stages (
          {PIPELINE_STAGES.filter((s) => progress?.stages?.[s.id] === "done").length}/
          {PIPELINE_STAGES.length})
        </summary>
        <ol className="grid gap-1 border-t border-border px-3 py-2 sm:grid-cols-2">
          {PIPELINE_STAGES.map((st, idx) => {
            const state =
              progress?.stages?.[st.id] ?? (progress?.stage === st.id ? "running" : "pending");
            return (
              <li key={st.id} className="flex items-center gap-2 text-xs">
                {state === "done" ? (
                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />
                ) : state === "running" ? (
                  <Loader2 className="size-3.5 shrink-0 animate-spin text-sky-500" />
                ) : state === "failed" ? (
                  <TriangleAlert className="size-3.5 shrink-0 text-rose-500" />
                ) : (
                  <Circle className="size-3.5 shrink-0 text-muted-foreground/40" />
                )}
                <span
                  className={cn(
                    "truncate",
                    state === "running"
                      ? "font-semibold text-foreground"
                      : state === "done"
                        ? "text-muted-foreground"
                        : state === "failed"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-muted-foreground/70",
                  )}
                >
                  {idx + 1}. {st.label}
                </span>
              </li>
            );
          })}
        </ol>
      </details>

      {chapters.length > 0 && (
        <details open={chapters.length <= 6} className="rounded-xl border border-border">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
            Chapters ({chapters.length})
          </summary>
          <ul className="max-h-48 space-y-1 overflow-y-auto border-t border-border px-3 py-2">
            {chapters.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-xs">
                <ChapterIcon state={c.state} />
                <span className="min-w-0 flex-1 truncate" title={c.title}>
                  {c.title}
                </span>
                <span className={cn("shrink-0", CHAPTER_STATE[c.state].className)}>
                  {CHAPTER_STATE[c.state].label}
                </span>
                {onRetryChapter && (c.state === "fallback" || c.state === "failed") && (
                  <button
                    type="button"
                    onClick={() => onRetryChapter(c.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[11px] font-semibold hover:bg-muted"
                  >
                    <RotateCcw className="size-3" /> Retry
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      {!!progress?.warnings.length && (
        <ul className="space-y-1">
          {progress.warnings.slice(0, 3).map((w) => (
            <li
              key={w}
              className="flex gap-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {w}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
          You can close this window — it keeps working in this tab. Finished sections are saved, so
          a refresh continues where it stopped.
        </p>
        <button
          type="button"
          onClick={onPause}
          disabled={stopping}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-50"
        >
          <Pause className="size-3.5" /> Pause
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
        >
          <X className="size-3.5" /> Cancel
        </button>
      </div>
    </div>
  );
}
