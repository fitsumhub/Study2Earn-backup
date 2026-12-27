import { BookOpenCheck, ChevronDown, ChevronRight, Info } from "lucide-react";
import { useState } from "react";

import {
  EXIT_PROGRAM_BLUEPRINTS,
  MOE_EXIT_EXAM_STANDARD,
  getExitBlueprint,
} from "@/lib/exit-exam-blueprints";
import { RULES } from "@/lib/business-rules";
import { cn } from "@/lib/utils";

/**
 * Ethiopian MoE National Exit Exam blueprint reference for admins.
 * Can render collapsible (inline banner) or always-open (inside its dedicated sub-tab).
 */
export function ExitBlueprintGuide({
  activeCourseId,
  alwaysOpen = false,
}: {
  activeCourseId?: string;
  alwaysOpen?: boolean;
}) {
  const [open, setOpen] = useState(alwaysOpen);
  const isOpen = alwaysOpen || open;
  const programs = Object.values(EXIT_PROGRAM_BLUEPRINTS);
  const focused = activeCourseId ? getExitBlueprint(activeCourseId) : undefined;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {!alwaysOpen ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={isOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-muted/40 cursor-pointer"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {isOpen ? (
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <BookOpenCheck className="size-3.5 shrink-0 text-foreground/75" />
            <span className="font-semibold text-foreground">MoE Blueprint Reference</span>
            <span className="text-muted-foreground">
              {MOE_EXIT_EXAM_STANDARD.standardQuestions} MCQ ·{" "}
              {MOE_EXIT_EXAM_STANDARD.standardDurationRange} ·{" "}
              {MOE_EXIT_EXAM_STANDARD.officialPassPercent}% official pass
            </span>
            <span className="hidden rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
              Reward pass: {RULES.examPassPercent}%
            </span>
          </div>
          <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-sky-600 dark:text-sky-400">
            {isOpen ? "Hide" : "View blueprints"}
          </span>
        </button>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="size-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm font-semibold text-foreground">
              MoE Exit Exam Blueprint Reference
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <span>
              {MOE_EXIT_EXAM_STANDARD.standardQuestions} MCQ ·{" "}
              {MOE_EXIT_EXAM_STANDARD.standardDurationRange} ·{" "}
              {MOE_EXIT_EXAM_STANDARD.officialPassPercent}% official pass
            </span>
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground">
              Reward pass: {RULES.examPassPercent}%
            </span>
          </div>
        </div>
      )}

      {isOpen && (
        <div className={cn("space-y-4 p-4", !alwaysOpen && "border-t border-border")}>
          <div className="flex flex-col gap-2 rounded-lg bg-muted/35 px-3 py-2.5 text-[11.5px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-start gap-1.5">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>{MOE_EXIT_EXAM_STANDARD.disclaimer}</span>
            </span>
            <span className="shrink-0 font-mono text-[10.5px]">
              Bloom: {MOE_EXIT_EXAM_STANDARD.bloomLevels.join(" · ")}
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(focused ? [focused] : programs).map((bp) => (
              <div
                key={bp.courseId}
                className={cn(
                  "space-y-2.5 rounded-lg border border-border bg-background p-3.5",
                  focused && "md:col-span-2 xl:col-span-3",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">{bp.program}</p>
                    <p className="text-[11px] text-muted-foreground">{bp.stream}</p>
                  </div>
                  <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {bp.officialQuestionCount} Q · {bp.officialPassPct}% pass
                  </span>
                </div>
                <ul className="space-y-2 border-t border-border/60 pt-2">
                  {bp.themes.map((t) => (
                    <li key={t.name} className="text-[11px]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-foreground">{t.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {typeof t.approxWeightPct === "number"
                            ? `~${t.approxWeightPct}%`
                            : "Weight N/A"}
                        </span>
                      </div>
                      <p className="leading-snug text-muted-foreground">{t.courses.join(" · ")}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
