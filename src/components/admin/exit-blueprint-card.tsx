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
 * Calm, collapsible Ethiopian MoE National Exit Exam blueprint reference for admins.
 * Shows verified exam format parameters alongside program competency domains.
 */
export function ExitBlueprintGuide({ activeCourseId }: { activeCourseId?: string }) {
  const [open, setOpen] = useState(false);
  const programs = Object.values(EXIT_PROGRAM_BLUEPRINTS);
  const focused = activeCourseId ? getExitBlueprint(activeCourseId) : undefined;

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-muted/40 cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {open ? (
            <ChevronDown className="size-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-3.5 text-muted-foreground" />
          )}
          <BookOpenCheck className="size-3.5 text-foreground/75" />
          <span className="font-semibold text-foreground">MoE Blueprint Reference</span>
          <span className="text-muted-foreground">
            {MOE_EXIT_EXAM_STANDARD.standardQuestions} MCQ ·{" "}
            {MOE_EXIT_EXAM_STANDARD.standardDurationRange} ·{" "}
            {MOE_EXIT_EXAM_STANDARD.officialPassPercent}% official pass
          </span>
          <span className="hidden sm:inline rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Reward pass: {RULES.examPassPercent}%
          </span>
        </div>
        <span className="text-[11px] font-medium text-muted-foreground">
          {open ? "Hide" : "View blueprints"}
        </span>
      </button>

      {open && (
        <div className="border-t border-border p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/35 px-3 py-2 text-[11.5px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Info className="size-3.5 shrink-0" />
              {MOE_EXIT_EXAM_STANDARD.disclaimer}
            </span>
            <span className="font-mono text-[10.5px]">
              Bloom: {MOE_EXIT_EXAM_STANDARD.bloomLevels.join(" · ")}
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(focused ? [focused] : programs).map((bp) => (
              <div
                key={bp.courseId}
                className={cn(
                  "rounded-lg border border-border p-3 space-y-2",
                  focused && "md:col-span-2 xl:col-span-3",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">{bp.program}</p>
                    <p className="text-[11px] text-muted-foreground">{bp.stream}</p>
                  </div>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground shrink-0">
                    {bp.officialQuestionCount} Q · {bp.officialPassPct}%
                  </span>
                </div>
                <ul className="space-y-1.5 pt-1 border-t border-border/60">
                  {bp.themes.map((t) => (
                    <li key={t.name} className="text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground">{t.name}</span>
                        {typeof t.approxWeightPct === "number" && (
                          <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                            ~{t.approxWeightPct}%
                          </span>
                        )}
                      </div>
                      <p className="text-muted-foreground leading-snug">
                        {t.courses.join(" · ")}
                      </p>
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
