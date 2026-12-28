/**
 * Quality inspector, answer-distribution visualizers, safe bulk option shuffling,
 * and CSV/JSON readiness export helpers for the Exit Exams admin workspace.
 *
 * Uses only existing server read functions (`adminCuratedBankFn`), shared quality rules
 * (`evaluateExamQuality`, `shuffleQuestionOptions`), and CMS draft updates (`updateExam`).
 * Never writes directly to the database, never changes XP rules, and never changes publish status.
 */
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  Loader2,
  Send,
  ShieldCheck,
  Shuffle,
  Wrench,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminExam, AdminExamQuestion } from "@/lib/admin-types";
import { errorMessage, unwrap } from "@/lib/api/client";
import { adminCuratedBankFn } from "@/lib/api/money.functions";
import type { ExamCourse } from "@/lib/exam-data";
import {
  ANSWER_SKEW_BLOCK_RATIO,
  ANSWER_SKEW_WARN_RATIO,
  getAnswerDistribution,
  isTemplateQuestion,
  shuffleQuestionOptions,
  summarizeBlockingReasons,
  type AnswerDistribution,
  type ExamQualityReport,
} from "@/lib/exam-quality";
import { cn } from "@/lib/utils";

export type ExitSittingExportRow = {
  exam: AdminExam;
  course: ExamCourse;
  title: string;
  yearEc: number | null;
  sitting?: "Mock" | "Regular" | "Re-exam";
  report: ExamQualityReport;
  bankCount: number;
  bankSource: "server" | "custom";
  hasAnswerSkew: boolean;
};

// ── Export helpers ────────────────────────────────────────────────────────────

function csvCell(value: string | number | boolean | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportExitExamsCsv(
  rows: ExitSittingExportRow[],
  serverMaxXp: number,
  filename = "exit-exams-readiness.csv",
) {
  const headers = [
    "ID",
    "Program",
    "Code",
    "Department",
    "Sitting",
    "E.C. Year",
    "Type",
    "Status",
    "Bank Source",
    "Bank Questions",
    "Drawn Questions",
    "Duration (min)",
    "Pass %",
    "Displayed XP",
    "Server Cap XP",
    "Can Publish",
    "Top Answer Letter",
    "Top Answer %",
    "Answer Skew",
    "Blocking Count",
    "Warning Count",
    "Updated At",
  ];
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((r) => {
      const dist = r.report.distribution;
      const topPct = dist.total > 0 ? Math.round(dist.topRatio * 100) : 0;
      const status = r.exam.archived ? "Archived" : r.exam.published ? "Live" : "Draft";
      return [
        r.exam.id,
        r.course.name.replace(/\s*\(Exit Exam\)\s*$/i, "").trim(),
        r.course.courseCode ?? "",
        r.course.department ?? "",
        r.title,
        r.yearEc ?? "",
        r.sitting ?? "",
        status,
        r.bankSource,
        r.bankCount,
        r.exam.questions,
        r.exam.duration,
        r.exam.passScore,
        r.exam.xpReward,
        serverMaxXp,
        r.report.canPublish ? "Yes" : "No",
        dist.total > 0 ? dist.topLetter : "",
        dist.total > 0 ? `${topPct}%` : "",
        r.hasAnswerSkew ? "Yes" : "No",
        r.report.blocking.length,
        r.report.warnings.length,
        r.exam.updatedAt ?? "",
      ]
        .map(csvCell)
        .join(",");
    }),
  ];
  downloadText(filename, lines.join("\r\n"), "text/csv;charset=utf-8");
  toast.success(`Exported ${rows.length} sitting${rows.length !== 1 ? "s" : ""} to CSV`);
}

export function exportExitExamsJson(
  rows: ExitSittingExportRow[],
  serverMaxXp: number,
  filename = "exit-exams-readiness.json",
) {
  const payload = {
    exportedAt: new Date().toISOString(),
    serverMaxXp,
    total: rows.length,
    sittings: rows.map((r) => ({
      id: r.exam.id,
      courseId: r.course.id,
      courseCode: r.course.courseCode ?? null,
      program: r.course.name.replace(/\s*\(Exit Exam\)\s*$/i, "").trim(),
      department: r.course.department ?? null,
      title: r.title,
      yearEc: r.yearEc,
      sitting: r.sitting ?? null,
      status: r.exam.archived ? "archived" : r.exam.published ? "live" : "draft",
      bankSource: r.bankSource,
      bankCount: r.bankCount,
      drawnQuestions: r.exam.questions,
      durationMinutes: r.exam.duration,
      passScore: r.exam.passScore,
      displayedXp: r.exam.xpReward,
      serverMaxXp,
      canPublish: r.report.canPublish,
      distribution: r.report.distribution,
      blockingIssues: summarizeBlockingReasons(r.report),
      warningMessages: r.report.warnings.map((w) => w.message),
      updatedAt: r.exam.updatedAt ?? null,
    })),
  };
  downloadText(filename, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  toast.success(`Exported ${rows.length} sitting${rows.length !== 1 ? "s" : ""} to JSON`);
}

export function exportExitProgramCatalogCsv(
  rows: {
    code: string;
    degree: string;
    name: string;
    category: string;
    track: string;
    status: string;
    sittings: number;
    publishedSittings: number;
    coreAreas: string[];
  }[],
  filename = "exit-exam-programs-catalog.csv",
) {
  const headers = [
    "Code",
    "Degree",
    "Program",
    "Category",
    "Track",
    "Status",
    "Total Sittings",
    "Live Sittings",
    "Core Competency Areas",
  ];
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((r) =>
      [
        r.code,
        r.degree,
        r.name,
        r.category,
        r.track,
        r.status,
        r.sittings,
        r.publishedSittings,
        r.coreAreas.join("; "),
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  downloadText(filename, lines.join("\r\n"), "text/csv;charset=utf-8");
  toast.success(`Exported ${rows.length} program${rows.length !== 1 ? "s" : ""} to CSV`);
}

// ── Answer Distribution Visualizers ───────────────────────────────────────────

/** Compact 4-bar answer distribution preview for flagged sitting cards. */
export function MiniDistributionSpark({ distribution }: { distribution: AnswerDistribution }) {
  if (distribution.total === 0) return null;
  const max = Math.max(1, ...distribution.counts);
  const items = distribution.letters.slice(0, 4).map((letter, idx) => ({
    letter,
    count: distribution.counts[idx] ?? 0,
    ratio: (distribution.counts[idx] ?? 0) / distribution.total,
  }));

  return (
    <div
      className="inline-flex items-end gap-0.5 rounded-md border border-amber-200/80 bg-amber-50/70 px-1.5 py-1 dark:border-amber-800/70 dark:bg-amber-950/40"
      title={`Answer split: ${items.map((x) => `${x.letter} ${Math.round(x.ratio * 100)}%`).join(" · ")}`}
    >
      {items.map((item) => {
        const skewed = item.ratio >= ANSWER_SKEW_WARN_RATIO;
        const blocked = item.ratio >= ANSWER_SKEW_BLOCK_RATIO;
        const h = Math.max(3, Math.round((item.count / max) * 14));
        return (
          <span
            key={item.letter}
            className={cn(
              "w-1.5 rounded-xs",
              blocked ? "bg-rose-500" : skewed ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-600",
            )}
            style={{ height: `${h}px` }}
          />
        );
      })}
      <span className="ml-1 font-mono text-xs font-bold leading-none text-amber-800 dark:text-amber-300">
        {distribution.topLetter}:{Math.round(distribution.topRatio * 100)}%
      </span>
    </div>
  );
}

/** Full A/B/C/D horizontal bar chart inside the Quality Inspector dialog. */
export function AnswerDistributionBars({ distribution }: { distribution: AnswerDistribution }) {
  if (distribution.total === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
        No graded answer-key positions reported for this sitting.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {distribution.letters.map((letter, idx) => {
        const count = distribution.counts[idx] ?? 0;
        const ratio = count / distribution.total;
        const pct = Math.round(ratio * 100);
        const blocked = ratio >= ANSWER_SKEW_BLOCK_RATIO;
        const skewed = ratio >= ANSWER_SKEW_WARN_RATIO;
        return (
          <div key={letter} className="grid grid-cols-[1.75rem_1fr_4.5rem] items-center gap-2.5">
            <span
              className={cn(
                "grid size-6 place-items-center rounded-md font-mono text-xs font-bold",
                blocked
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                  : skewed
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
              )}
            >
              {letter}
            </span>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  blocked ? "bg-rose-500" : skewed ? "bg-amber-500" : "bg-sky-500",
                )}
                style={{ width: `${Math.max(count > 0 ? 4 : 0, pct)}%` }}
              />
            </div>
            <span className="text-right font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              {count} ({pct}%)
            </span>
          </div>
        );
      })}
      <p className="pt-1 text-xs text-slate-500 dark:text-slate-400">
        Warning threshold: {Math.round(ANSWER_SKEW_WARN_RATIO * 100)}% · Publish block:{" "}
        {Math.round(ANSWER_SKEW_BLOCK_RATIO * 100)}% (banks of 5+ questions).
      </p>
    </div>
  );
}

// ── Sitting Quality Inspector Dialog ──────────────────────────────────────────

export function SittingQualityDialog({
  row,
  serverMaxXp,
  onClose,
  onOpenQuestions,
  onPreview,
  onRequestPublish,
  onOpenShuffle,
}: {
  row: ExitSittingExportRow | null;
  serverMaxXp: number;
  onClose: () => void;
  onOpenQuestions: (exam: AdminExam) => void;
  onPreview: (exam: AdminExam) => void;
  onRequestPublish: (exam: AdminExam) => void;
  onOpenShuffle: (rows: ExitSittingExportRow[]) => void;
}) {
  if (!row) return null;

  const { exam, report } = row;
  const blockingReasons = summarizeBlockingReasons(report);
  const contentWarnings = report.warnings.filter((w) => w.code !== "xp_above_server_max");
  const xpOverCap = exam.xpReward > serverMaxXp;
  const isLive = exam.published && !exam.archived;
  const isArchived = Boolean(exam.archived);

  return (
    <Dialog open={Boolean(row)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg rounded-2xl p-5 sm:p-6">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {exam.id}
            </span>
            {row.yearEc && (
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                {row.yearEc} E.C.
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300">
              <Database className="size-3" />
              {row.bankSource === "server" ? "Server curated bank" : "Custom CMS bank"}
            </span>
          </div>
          <DialogTitle className="font-serif text-xl font-bold text-slate-900 dark:text-white">
            {row.title}
          </DialogTitle>
          <DialogDescription>
            {row.course.name.replace(/\s*\(Exit Exam\)\s*$/i, "")} · Quality &amp; answer-key
            readiness report.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Answer Distribution Chart */}
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Answer distribution ({report.distribution.total} Qs)
              </p>
              {report.cycle ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                  <Shuffle className="size-2.5" />
                  Repeating key: {report.cycle.pattern}
                </span>
              ) : row.hasAnswerSkew ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                  <Shuffle className="size-2.5" />
                  Skewed ({report.distribution.topLetter}:{" "}
                  {Math.round(report.distribution.topRatio * 100)}%)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                  <ShieldCheck className="size-2.5" />
                  Balanced
                </span>
              )}
            </div>
            <AnswerDistributionBars distribution={report.distribution} />
          </div>

          {/* Checklist */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-slate-500 dark:text-slate-400">Question pool</span>
              <p className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-white">
                {row.bankCount} curated · {exam.questions} drawn
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-slate-500 dark:text-slate-400">Duplicates / templates</span>
              <p className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-white">
                {report.duplicateCount} dup · {report.templateCount} tpl
              </p>
            </div>
          </div>

          {blockingReasons.length > 0 && (
            <div className="space-y-1 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200">
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="size-3.5" />
                Blocking publish issues
              </p>
              <ul className="space-y-0.5 pl-5 list-disc">
                {blockingReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          {contentWarnings.length > 0 && (
            <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-bold">Quality notes</p>
              <ul className="space-y-0.5 pl-5 list-disc">
                {contentWarnings.slice(0, 4).map((w, idx) => (
                  <li key={`${w.code}-${idx}`}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

          {xpOverCap && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Note: Displayed XP is {exam.xpReward}, while server rewards cap at{" "}
              <strong className="text-slate-700 dark:text-slate-200">{serverMaxXp} XP</strong>.
            </p>
          )}

          {blockingReasons.length === 0 && contentWarnings.length === 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="size-4 shrink-0" />
              All readiness checks pass with balanced answers.
            </div>
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                onClose();
                onPreview(exam);
              }}
              className="h-9 gap-1.5 rounded-xl text-xs cursor-pointer"
            >
              <Eye className="size-3.5" />
              Preview
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                onClose();
                onOpenQuestions(exam);
              }}
              className="h-9 gap-1.5 rounded-xl text-xs cursor-pointer"
            >
              <Wrench className="size-3.5" />
              Edit Qs
            </Button>
          </div>

          <div className="flex flex-wrap justify-end gap-1.5">
            {row.hasAnswerSkew && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  onClose();
                  onOpenShuffle([row]);
                }}
                className="h-9 gap-1.5 rounded-xl border-amber-300 bg-amber-50 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
              >
                <Shuffle className="size-3.5" />
                Shuffle answers
              </Button>
            )}
            {!isArchived && !isLive && report.canPublish && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onClose();
                  onRequestPublish(exam);
                }}
                className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-xs font-bold text-white hover:from-sky-700 hover:to-blue-700 cursor-pointer"
              >
                <Send className="size-3.5" />
                Publish
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Safe Bulk Answer Shuffle Dialog ───────────────────────────────────────────

type ShuffleSummaryItem = {
  id: string;
  title: string;
  shuffledCount: number;
  skippedCount: number;
  beforeLabel: string;
  afterLabel: string;
  error?: string;
};

export function SafeShuffleDialog({
  targets,
  onClose,
  onApplyBank,
}: {
  targets: ExitSittingExportRow[] | null;
  onClose: () => void;
  onApplyBank: (exam: AdminExam, shuffledBank: AdminExamQuestion[]) => void;
}) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<ShuffleSummaryItem[] | null>(null);

  useEffect(() => {
    setRunning(false);
    setResults(null);
  }, [targets]);

  if (!targets || targets.length === 0) return null;

  const runShuffle = async () => {
    setRunning(true);
    const out: ShuffleSummaryItem[] = [];
    let successCount = 0;

    for (const row of targets) {
      const { exam } = row;
      const beforeDist = row.report.distribution;
      const beforeLabel =
        beforeDist.total > 0
          ? `${beforeDist.topLetter}: ${Math.round(beforeDist.topRatio * 100)}%`
          : "—";
      try {
        const localBank = exam.questionBank ?? [];
        const placeholderOnly =
          localBank.length === 0 || localBank.every((q) => isTemplateQuestion(q));
        let sourceBank: AdminExamQuestion[] = localBank;

        if (placeholderOnly && exam.courseId && exam.chapterId) {
          sourceBank = await unwrap(
            adminCuratedBankFn({ data: { courseId: exam.courseId, chapterId: exam.chapterId } }),
          );
        }

        if (sourceBank.length === 0) {
          out.push({
            id: exam.id,
            title: row.title,
            shuffledCount: 0,
            skippedCount: 0,
            beforeLabel,
            afterLabel: "—",
            error: "No questions available to shuffle.",
          });
          continue;
        }

        const result = shuffleQuestionOptions(sourceBank);
        onApplyBank(exam, result.questions);
        const afterDist = getAnswerDistribution(result.questions);
        const afterLabel =
          afterDist.total > 0
            ? `${afterDist.topLetter}: ${Math.round(afterDist.topRatio * 100)}%`
            : "—";
        successCount += 1;
        out.push({
          id: exam.id,
          title: row.title,
          shuffledCount: result.shuffledCount,
          skippedCount: result.skipped.length,
          beforeLabel,
          afterLabel,
        });
      } catch (e) {
        out.push({
          id: exam.id,
          title: row.title,
          shuffledCount: 0,
          skippedCount: 0,
          beforeLabel,
          afterLabel: "—",
          error: errorMessage(e),
        });
      }
    }

    setResults(out);
    setRunning(false);
    if (successCount > 0) {
      toast.success(
        `Shuffled answers in ${successCount} draft sitting${successCount !== 1 ? "s" : ""}`,
        { description: "Publish status was not changed." },
      );
    } else {
      toast.error("Could not shuffle any selected sittings");
    }
  };

  return (
    <Dialog open={Boolean(targets)} onOpenChange={(open) => !open && !running && onClose()}>
      <DialogContent className="max-w-lg rounded-2xl p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-xl font-bold text-slate-900 dark:text-white">
            <Shuffle className="size-5 text-amber-600 dark:text-amber-400" />
            {results
              ? "Answer shuffle complete"
              : `Shuffle answers in ${targets.length} sitting${targets.length !== 1 ? "s" : ""}?`}
          </DialogTitle>
          <DialogDescription>
            {results
              ? "Draft question banks were updated locally. Review below before publishing."
              : "Options are shuffled safely in your CMS draft only. Publish status and XP rules stay unchanged. Questions citing option letters or “All of the above” are automatically skipped."}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {!results
            ? targets.map((row) => {
                const dist = row.report.distribution;
                return (
                  <div
                    key={row.exam.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">
                        {row.title}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {row.exam.id} · {row.bankCount} Qs
                      </p>
                    </div>
                    {dist.total > 0 && <MiniDistributionSpark distribution={dist} />}
                  </div>
                );
              })
            : results.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs",
                    item.error
                      ? "border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                      : "border-emerald-200 bg-emerald-50/60 text-slate-800 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-slate-100",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{item.title}</span>
                    {!item.error && (
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                        {item.beforeLabel} →{" "}
                        <span className="text-emerald-700 dark:text-emerald-300">
                          {item.afterLabel}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs opacity-80">
                    {item.error
                      ? item.error
                      : `${item.shuffledCount} shuffled · ${item.skippedCount} skipped for safety`}
                  </p>
                </div>
              ))}
        </div>

        <DialogFooter>
          {results ? (
            <Button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-xs font-bold text-white hover:from-sky-700 hover:to-blue-700 cursor-pointer"
            >
              Done
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={running}
                onClick={onClose}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={running}
                onClick={() => void runShuffle()}
                className="gap-1.5 rounded-xl bg-amber-600 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
              >
                {running ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Shuffling…
                  </>
                ) : (
                  <>
                    <Shuffle className="size-3.5" />
                    Shuffle {targets.length} sitting{targets.length !== 1 ? "s" : ""}
                  </>
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
