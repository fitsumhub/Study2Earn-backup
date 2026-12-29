import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { APlusReport, ChunkField, MissingChunkEntry } from "@/lib/aplus/types";

interface MissingChunksNoticeProps {
  report: APlusReport | undefined;
  /** Which tab is showing this banner ("notes" | "cards" | "questions"). */
  field: ChunkField;
  /** Retry only the failed/missing chunk keys for this field. */
  onRetryChunks?: (chunkKeys: string[], field: ChunkField) => void;
}

const FIELD_LABEL: Record<ChunkField, string> = {
  notes: "Notes",
  cards: "Flashcards",
  questions: "Quiz questions",
};

function summarizeRanges(entries: MissingChunkEntry[]): string {
  const ranges = Array.from(new Set(entries.map((e) => e.range.trim()).filter(Boolean)));
  if (ranges.length === 0) return entries.map((e) => e.chapterTitle).join(", ");
  return ranges.join(", ");
}

/**
 * Surfaces exact chunk-level missing ranges (e.g. "Notes missing for pages 51–52") across
 * Notes, Flashcards, and Quiz tabs with a targeted Retry button.
 */
export function MissingChunksNotice({ report, field, onRetryChunks }: MissingChunksNoticeProps) {
  const entries = (report?.missingChunks ?? []).filter((m) => m.fields.includes(field));
  if (entries.length === 0) return null;

  const chunkKeys = entries.map((e) => e.key);
  const label = summarizeRanges(entries);
  const heading = `${FIELD_LABEL[field]} missing for ${label}`;

  return (
    <div
      role="status"
      className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200"
    >
      <div className="flex min-w-0 items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="min-w-0">
          <p className="font-semibold">{heading}</p>
          <p className="text-xs opacity-85">
            {entries.length === 1
              ? "One chunk failed during generation. Retry just that chunk without losing finished pages."
              : `${entries.length} chunks failed during generation. Retry only the failed chunks.`}
          </p>
        </div>
      </div>
      {onRetryChunks && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onRetryChunks(chunkKeys, field)}
          className="h-8 shrink-0 gap-1.5 border-amber-500/45 bg-background text-xs font-semibold text-amber-900 hover:bg-amber-500/15 dark:text-amber-200"
        >
          <RefreshCw className="size-3.5" />
          Retry {entries.length === 1 ? "chunk" : `${entries.length} chunks`}
        </Button>
      )}
    </div>
  );
}
