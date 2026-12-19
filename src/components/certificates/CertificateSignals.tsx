import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BookOpen,
  Flame,
  GraduationCap,
  Target,
  type LucideIcon,
} from "lucide-react";

import type { CertificateCriterionKind } from "@/lib/certificate-data";
import type {
  CertificateMetricsInput,
  EvaluatedCertificate,
  EvaluatedCriterion,
  deriveStudyMetricsSummary,
} from "@/lib/certificate-evaluation";
import { cn } from "@/lib/utils";

interface CertificateSignalsProps {
  evaluated: EvaluatedCertificate[];
  summary: ReturnType<typeof deriveStudyMetricsSummary>;
  metrics: CertificateMetricsInput;
  activeDays: number;
}

interface Milestone {
  crit: EvaluatedCriterion;
  cert: EvaluatedCertificate;
}

interface Signal {
  key: string;
  icon: LucideIcon;
  label: string;
  value: string;
  sub: string;
  to: string;
  cta: string;
  tile: string;
  bar: string;
  kinds: CertificateCriterionKind[];
}

/** The open requirement of these kinds that is closest to done, across unclaimed credentials. */
function nextMilestone(
  evaluated: EvaluatedCertificate[],
  kinds: CertificateCriterionKind[],
): Milestone | null {
  let best: Milestone | null = null;
  for (const cert of evaluated) {
    if (cert.claimed) continue;
    for (const crit of cert.criteria) {
      if (crit.met || !kinds.includes(crit.kind)) continue;
      if (!best || crit.percent > best.crit.percent) best = { crit, cert };
    }
  }
  return best;
}

export function CertificateSignals({
  evaluated,
  summary,
  metrics,
  activeDays,
}: CertificateSignalsProps) {
  const signals: Signal[] = [
    {
      key: "reading",
      icon: BookOpen,
      label: "Reading Time",
      value: summary.studyFormatted,
      sub: `${metrics.activeStudyDays} active study ${metrics.activeStudyDays === 1 ? "day" : "days"} logged`,
      to: "/library",
      cta: "Open Library",
      tile: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50",
      bar: "bg-blue-500",
      kinds: ["study-seconds"],
    },
    {
      key: "questions",
      icon: Target,
      label: "Questions & Accuracy",
      value: `${summary.questionsSolved} Qs`,
      sub:
        metrics.attempts.length > 0
          ? `${summary.avgScore}% average exam score`
          : "Take a mock exam to score",
      to: "/exams",
      cta: "Mock Exams",
      tile: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50",
      bar: "bg-emerald-500",
      kinds: ["questions-solved", "min-avg-score"],
    },
    {
      key: "chapters",
      icon: GraduationCap,
      label: "Chapters Mastered",
      value: `${metrics.completedChapters} Passed`,
      sub: "Pass threshold: ≥ 60% score",
      to: "/exams",
      cta: "Courses",
      tile: "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/50",
      bar: "bg-violet-500",
      kinds: ["chapters-completed", "course-chapters"],
    },
    {
      key: "consistency",
      icon: Flame,
      label: "Study Consistency",
      value: `${activeDays} Active ${activeDays === 1 ? "Day" : "Days"}`,
      sub: `${metrics.lifetimeXp.toLocaleString()} lifetime XP earned`,
      to: "/dashboard",
      cta: "Dashboard",
      tile: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50",
      bar: "bg-amber-500",
      kinds: ["streak-days"],
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @6xl:grid-cols-4">
      {signals.map((signal) => {
        const Icon = signal.icon;
        const milestone = nextMilestone(evaluated, signal.kinds);
        return (
          <div
            key={signal.key}
            className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl",
                    signal.tile,
                  )}
                >
                  <Icon className="size-[18px]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold leading-tight text-slate-500 dark:text-slate-400">
                    {signal.label}
                  </p>
                  <p className="mt-0.5 font-serif text-xl font-black leading-tight text-slate-900 dark:text-white">
                    {signal.value}
                  </p>
                </div>
              </div>
              <Link
                to={signal.to as "/library"}
                className="inline-flex shrink-0 items-center gap-0.5 pt-0.5 text-[10px] font-bold text-sky-700 hover:underline"
              >
                <span>{signal.cta}</span>
                <ArrowUpRight className="size-3" />
              </Link>
            </div>

            <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">
              {signal.sub}
            </p>

            <div className="mt-auto space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              {milestone ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
                    <span className="uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Next milestone
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {milestone.crit.currentDisplay} / {milestone.crit.targetDisplay}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${signal.label}: progress to the next milestone`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={milestone.crit.percent}
                    className="h-1.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
                  >
                    <div
                      className={cn(
                        "h-full rounded-full transition-[width] duration-700",
                        signal.bar,
                      )}
                      style={{ width: `${milestone.crit.percent}%` }}
                    />
                  </div>
                  <p
                    className="truncate text-[10px] text-slate-500 dark:text-slate-400"
                    title={milestone.cert.template.title}
                  >
                    Counts toward {milestone.cert.template.title}
                  </p>
                </>
              ) : (
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  No open milestone for this metric.
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
