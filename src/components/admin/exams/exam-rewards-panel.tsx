import { useMemo, useState } from "react";
import { AlertTriangle, Coins, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminExam } from "@/lib/admin-types";
import { clampExamXp, summarizeExamXp } from "@/lib/exam-rewards";
import { cn } from "@/lib/utils";

type Props = {
  /** Exams in this workspace only (Mock or Exit). */
  exams: AdminExam[];
  maxXp: number;
  /** Sets XP on the given exams; returns how many changed. */
  onSetXp: (ids: string[], xp: number) => number;
  /** Caps every over-limit exam in the list to the maximum. */
  onCapXp: (ids: string[]) => void;
  /** Label used in the copy, e.g. "mock exams" or "exit exams". */
  noun: string;
};

const tile =
  "rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900";

/** Reward management for one exam workspace: what XP is live, what drafts would add, and bulk fixes. */
export function ExamRewardsPanel({ exams, maxXp, onSetXp, onCapXp, noun }: Props) {
  const summary = useMemo(() => summarizeExamXp(exams, maxXp), [exams, maxXp]);
  const [draftXp, setDraftXp] = useState(String(maxXp));
  const [confirming, setConfirming] = useState(false);

  const parsed = Number(draftXp);
  const valid = draftXp.trim() !== "" && Number.isInteger(parsed) && parsed >= 0 && parsed <= maxXp;
  const targetCount = summary.draftIds.length;

  const apply = () => {
    if (!valid) return;
    onSetXp(summary.draftIds, clampExamXp(parsed, maxXp));
    setConfirming(false);
  };

  return (
    <section
      aria-label="Exam rewards"
      className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Coins className="size-4 text-amber-600 dark:text-amber-400" />
        <p className="text-sm font-bold text-slate-900 dark:text-white">Reward management</p>
        <span className="text-xs text-muted-foreground">
          XP per {noun.replace(/s$/, "")} is capped at {maxXp}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className={tile}>
          <p className="text-xs text-muted-foreground">Live XP students can earn</p>
          <p className="mt-1 text-xl font-black tabular-nums text-slate-900 dark:text-white">
            {summary.liveXp.toLocaleString()}
          </p>
          <p className="text-xs text-muted-foreground">{summary.liveCount} published</p>
        </div>
        <div className={tile}>
          <p className="text-xs text-muted-foreground">Draft XP once published</p>
          <p className="mt-1 text-xl font-black tabular-nums text-slate-900 dark:text-white">
            {summary.draftXp.toLocaleString()}
          </p>
          <p className="text-xs text-muted-foreground">{summary.draftCount} drafts</p>
        </div>
        <div
          className={cn(
            tile,
            summary.overIds.length > 0 && "border-amber-300 dark:border-amber-800",
          )}
        >
          <p className="text-xs text-muted-foreground">Above the {maxXp} XP limit</p>
          <p className="mt-1 text-xl font-black tabular-nums text-slate-900 dark:text-white">
            {summary.overIds.length}
          </p>
          {summary.overIds.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              className="mt-2 h-7 gap-1 px-2 text-xs"
              onClick={() => onCapXp(summary.overIds)}
            >
              <AlertTriangle className="size-3" />
              Cap them to {maxXp}
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">Nothing to fix</p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-900">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Set every draft's XP
          </p>
          <p className="text-xs text-muted-foreground">
            Changes {targetCount} draft{targetCount === 1 ? "" : "s"} only. Live exams are not
            touched.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            aria-label="XP for drafts"
            inputMode="numeric"
            value={draftXp}
            onChange={(e) => {
              setDraftXp(e.target.value);
              setConfirming(false);
            }}
            className="h-9 w-24 text-right tabular-nums"
          />
          <span className="text-xs text-muted-foreground">of {maxXp}</span>
          {confirming ? (
            <>
              <Button
                size="sm"
                className="h-9 gap-1 px-3 text-xs"
                onClick={apply}
                disabled={!valid || targetCount === 0}
              >
                <Zap className="size-3" />
                Confirm: {targetCount} → {valid ? parsed : "?"} XP
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-9 px-2 text-xs"
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="h-9 px-3 text-xs"
              disabled={!valid || targetCount === 0}
              onClick={() => setConfirming(true)}
            >
              Apply to drafts
            </Button>
          )}
        </div>
      </div>
      {!valid && draftXp.trim() !== "" && (
        <p className="text-xs text-rose-600 dark:text-rose-400">
          Enter a whole number from 0 to {maxXp}.
        </p>
      )}
    </section>
  );
}
