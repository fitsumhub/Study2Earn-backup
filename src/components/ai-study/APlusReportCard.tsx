import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import type { APlusReport, APlusTaskKey } from "@/lib/aplus/types";
import { cn } from "@/lib/utils";

/** Quality report: coverage, verification and warnings from the A+ pipeline. */
export function APlusReportCard({
  report,
  compact = false,
  onUpgrade,
  onRetryChapter,
  onRetryPart,
  onVerifyAnswers,
  verifying = false,
}: {
  report: APlusReport;
  compact?: boolean;
  /** Re-run the sections the offline fallback wrote with the AI provider. */
  onUpgrade?: () => void;
  /** Retry an individual incomplete/failed chapter. */
  onRetryChapter?: (chapterId: string) => void;
  /** Retry an individual task type (notes / flashcards / exam). */
  onRetryPart?: (target: APlusTaskKey) => void;
  /** Independently verify unverified MCQ/scenario/true-false questions against the source. */
  onVerifyAnswers?: () => void;
  verifying?: boolean;
}) {
  const d = report.difficulty;
  const total = d.easy + d.medium + d.hard || 1;
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <ShieldCheck className="size-4 text-emerald-500" />
          Source coverage {report.sourcePct}%
          <span className="font-normal text-muted-foreground">
            ({report.unitsCovered}/{report.unitsTotal} pages/slides)
          </span>
        </span>
        {!!report.ocrPages && (
          <span className="text-muted-foreground">
            Read by OCR: <strong className="text-foreground">{report.ocrPages}</strong> page(s)
          </span>
        )}
        <span className="text-muted-foreground">
          Engine:{" "}
          <strong className={cn(report.engine === "ai" ? "text-emerald-600" : "text-amber-600")}>
            {report.engine === "ai"
              ? "AI"
              : report.engine === "mixed"
                ? "AI + offline fallback"
                : "Offline (extractive)"}
          </strong>
        </span>
        {report.verified.questions > 0 && (
          <span className="text-muted-foreground">
            Answer keys verified:{" "}
            <strong className="text-foreground">
              {report.verified.confirmed}/{report.verified.questions}
            </strong>
            {report.verified.flagged > 0 && ` · ${report.verified.flagged} need review`}
          </span>
        )}
        {!!report.verified.unverified && (
          <span className="inline-flex flex-wrap items-center gap-2 text-muted-foreground">
            <span>
              Not verified: <strong className="text-amber-600">{report.verified.unverified}</strong>
            </span>
            {onVerifyAnswers && (
              <button
                type="button"
                disabled={verifying}
                onClick={onVerifyAnswers}
                className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20 disabled:opacity-60 dark:text-amber-300"
              >
                {verifying ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <ShieldCheck className="size-3" />
                )}
                {verifying ? "Verifying…" : "Verify answers"}
              </button>
            )}
          </span>
        )}
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold text-muted-foreground">
          Exam difficulty mix (target 30/40/30)
        </p>
        <div className="flex h-2 overflow-hidden rounded-full bg-muted">
          <span className="bg-emerald-500" style={{ width: `${(d.easy / total) * 100}%` }} />
          <span className="bg-sky-500" style={{ width: `${(d.medium / total) * 100}%` }} />
          <span className="bg-rose-500" style={{ width: `${(d.hard / total) * 100}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {d.easy} easy · {d.medium} medium · {d.hard} hard
        </p>
      </div>

      {!compact && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-semibold">Chapter</th>
                <th className="py-1 pr-3 font-semibold">Source</th>
                <th className="py-1 pr-3 font-semibold">Notes</th>
                <th className="py-1 pr-3 font-semibold">Cards</th>
                <th className="py-1 pr-3 font-semibold">Questions</th>
                {onRetryChapter && <th className="py-1 font-semibold text-right">Retry</th>}
              </tr>
            </thead>
            <tbody>
              {report.coverage.map((c) => (
                <tr key={c.chapterId} className="border-t border-border">
                  <td className="max-w-[220px] truncate py-1 pr-3 font-medium">{c.title}</td>
                  <td className="py-1 pr-3 text-muted-foreground">{c.range}</td>
                  <td className="py-1 pr-3">
                    {c.notes ? (
                      <CheckCircle2 className="size-3.5 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="size-3.5 text-amber-500" />
                    )}
                  </td>
                  <td className="py-1 pr-3 tabular-nums">{c.cards}</td>
                  <td className="py-1 pr-3 tabular-nums">{c.questions}</td>
                  {onRetryChapter && (
                    <td className="py-1 text-right">
                      {(!c.notes || c.cards === 0 || c.questions === 0) && (
                        <button
                          type="button"
                          onClick={() => onRetryChapter(c.chapterId)}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] font-semibold hover:bg-muted"
                        >
                          <RotateCcw className="size-3" /> Retry
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {onRetryPart && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-muted-foreground">Individual retry:</span>
          {(
            [
              ["notes", "Retry Notes"],
              ["flashcards", "Retry Flashcards"],
              ["exam", "Retry Exam"],
            ] as const
          ).map(([part, label]) => (
            <button
              key={part}
              type="button"
              onClick={() => onRetryPart(part)}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold hover:bg-muted"
            >
              <RotateCcw className="size-3" /> {label}
            </button>
          ))}
        </div>
      )}

      {report.warnings.length > 0 && (
        <ul className="space-y-1">
          {report.warnings.map((w) => (
            <li
              key={w}
              className="flex gap-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {w}
            </li>
          ))}
        </ul>
      )}
      {onUpgrade && report.engine !== "ai" && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-500/30 bg-sky-500/5 px-3 py-2">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            Some sections were written by the offline fallback (the AI provider was busy or
            unavailable). Re-run just those sections — everything the AI already wrote, and your
            flashcard progress, is kept.
          </p>
          <button
            type="button"
            onClick={onUpgrade}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
          >
            <Sparkles className="size-3.5" /> Improve with AI
          </button>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">
        {report.removed.cards + report.removed.questions > 0 &&
          `Quality control removed ${report.removed.cards} weak card(s) and ${report.removed.questions} weak/duplicate question(s). `}
        Estimated AI usage ≈ {Math.round(report.tokensEstimated / 1000)}k tokens.
        {report.timings &&
          ` · Timings: extract ${(report.timings.extractionMs / 1000).toFixed(2)}s, first notes ${report.timings.firstVisibleMs === null ? "—" : (report.timings.firstVisibleMs / 1000).toFixed(1) + "s"}, AI ${(report.timings.aiMs / 1000).toFixed(1)}s, save ${(report.timings.savingMs / 1000).toFixed(2)}s, total ${(report.timings.totalMs / 1000).toFixed(1)}s.`}
      </p>
    </div>
  );
}
