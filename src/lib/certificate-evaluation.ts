import {
  CERTIFICATE_TEMPLATES,
  type CertificateCriterion,
  type CertificateTemplate,
} from "@/lib/certificate-data";
import { getCourseById } from "@/lib/exam-data";
import type { ExamAttemptRecord } from "@/hooks/use-exam-progress";

export interface CertificateMetricsInput {
  totalStudySeconds: number;
  attempts: ExamAttemptRecord[];
  completedChapters: number;
  /** Map of courseId -> number of passed chapters */
  completedByCourse?: Record<string, number>;
  /** Total distinct active study days (reading + exams) */
  activeStudyDays: number;
  /** Consecutive day study streak */
  currentStreak: number;
  /** Lifetime earned XP */
  lifetimeXp: number;
  /** Current spendable XP balance */
  walletBalance: number;
}

export interface EvaluatedCriterion extends CertificateCriterion {
  current: number;
  percent: number;
  met: boolean;
  currentDisplay: string;
  targetDisplay: string;
}

export interface EvaluatedCertificate<T extends CertificateTemplate = CertificateTemplate> {
  template: T;
  criteria: EvaluatedCriterion[];
  metCount: number;
  totalCriteria: number;
  percent: number;
  unlocked: boolean;
  claimed: boolean;
  metricDisplay: string;
  nextMissingCriterion: EvaluatedCriterion | null;
}

function formatHours(seconds: number): string {
  if (seconds <= 0) return "0h";
  const hours = seconds / 3600;
  if (hours < 1) {
    const mins = Math.max(1, Math.round(seconds / 60));
    return `${mins}m`;
  }
  return `${parseFloat(hours.toFixed(1))}h`;
}

function synthesizeCriteriaFromRequirement(template: CertificateTemplate): CertificateCriterion[] {
  const { requirement } = template;
  switch (requirement.type) {
    case "study-seconds":
      return [
        {
          id: `${template.id}-primary`,
          kind: "study-seconds",
          label: requirement.label,
          target: requirement.target,
          unit: requirement.unit || "Hours",
          actionLabel: "Read in Library",
          actionTo: "/library",
          source: "Verified Reading Timer",
        },
      ];
    case "questions-count":
      return [
        {
          id: `${template.id}-primary`,
          kind: "questions-solved",
          label: requirement.label,
          target: requirement.target,
          unit: requirement.unit || "Questions",
          actionLabel: "Practice Exams",
          actionTo: "/exams",
          source: "Exam Engine Telemetry",
        },
      ];
    case "courses-completed":
      return [
        {
          id: `${template.id}-primary`,
          kind: "chapters-completed",
          label: requirement.label,
          target: requirement.target,
          unit: requirement.unit || "Chapters",
          actionLabel: "Take Chapter Exam",
          actionTo: "/exams",
          source: "Chapter Completion Ledger",
        },
      ];
    case "entrance-exam":
      return [
        {
          id: `${template.id}-primary`,
          kind: "high-score-exams",
          label: requirement.label,
          target: requirement.target,
          unit: requirement.unit || "Exams",
          minScore: 80,
          actionLabel: "Take Honor Exam",
          actionTo: "/exams",
          source: "MoE High-Distinction Audit",
        },
      ];
    case "streak-xp":
      return [
        {
          id: `${template.id}-primary`,
          kind: "total-xp",
          label: requirement.label,
          target: requirement.target,
          unit: requirement.unit || "XP",
          actionLabel: "Earn XP",
          actionTo: "/exams",
          source: "Verified XP Wallet Ledger",
        },
      ];
  }
}

export function resolveCertificateCriteria(template: CertificateTemplate): CertificateCriterion[] {
  const defaultTemplate = CERTIFICATE_TEMPLATES.find((t) => t.id === template.id);
  const baseCriteria =
    template.criteria && template.criteria.length > 0
      ? template.criteria
      : defaultTemplate?.criteria && defaultTemplate.criteria.length > 0
        ? defaultTemplate.criteria
        : synthesizeCriteriaFromRequirement(template);

  // If an admin edited the primary requirement target in CertificateDialog,
  // keep the primary criterion aligned with the stored requirement target.
  if (
    defaultTemplate &&
    template.requirement.target !== defaultTemplate.requirement.target &&
    baseCriteria.length > 0
  ) {
    return baseCriteria.map((c, idx) =>
      idx === 0
        ? { ...c, target: template.requirement.target, label: template.requirement.label }
        : c,
    );
  }

  return baseCriteria;
}

export function deriveStudyMetricsSummary(metrics: CertificateMetricsInput) {
  const attempts = metrics.attempts ?? [];
  const totalQuestionsFromAttempts = attempts.reduce((sum, attempt) => {
    const course = getCourseById(attempt.courseId);
    return sum + (course?.questionsPerExam ?? 10);
  }, 0);
  const questionsSolved = Math.max(totalQuestionsFromAttempts, metrics.completedChapters * 10);

  const avgScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + a.score, 0) / attempts.length)
      : 0;

  return {
    questionsSolved,
    avgScore,
    studyHoursNum: parseFloat((metrics.totalStudySeconds / 3600).toFixed(1)),
    studyFormatted: formatHours(metrics.totalStudySeconds),
  };
}

function evaluateSingleCriterion(
  criterion: CertificateCriterion,
  metrics: CertificateMetricsInput,
  derived: ReturnType<typeof deriveStudyMetricsSummary>,
): EvaluatedCriterion {
  const target = Math.max(1, criterion.target);
  let current = 0;
  let currentDisplay = "";
  let targetDisplay = "";

  switch (criterion.kind) {
    case "study-seconds": {
      current = Math.max(0, metrics.totalStudySeconds);
      currentDisplay = formatHours(current);
      targetDisplay = formatHours(target);
      break;
    }
    case "questions-solved": {
      current = derived.questionsSolved;
      currentDisplay = `${current} Qs`;
      targetDisplay = `${target} Qs`;
      break;
    }
    case "chapters-completed": {
      current = Math.max(0, metrics.completedChapters);
      currentDisplay = `${current} Ch`;
      targetDisplay = `${target} Ch`;
      break;
    }
    case "min-avg-score": {
      current = metrics.attempts.length > 0 ? derived.avgScore : 0;
      currentDisplay = metrics.attempts.length > 0 ? `${current}% avg` : "No exams yet";
      targetDisplay = `${target}% avg`;
      break;
    }
    case "high-score-exams": {
      const minScore = criterion.minScore ?? 80;
      const distinctHighScoreChapters = new Set(
        metrics.attempts
          .filter((a) => a.passed && a.score >= minScore)
          .map((a) => `${a.courseId}:${a.chapterId}`),
      );
      current = distinctHighScoreChapters.size;
      currentDisplay = `${current} Exams`;
      targetDisplay = `${target} ≥${minScore}%`;
      break;
    }
    case "course-chapters": {
      const ids = criterion.courseIds ?? [];
      if (metrics.completedByCourse && ids.length > 0) {
        current = ids.reduce((sum, id) => sum + (metrics.completedByCourse?.[id] ?? 0), 0);
      } else {
        const passedInCourses = new Set(
          metrics.attempts
            .filter((a) => a.passed && (ids.length === 0 || ids.includes(a.courseId)))
            .map((a) => `${a.courseId}:${a.chapterId}`),
        );
        current = passedInCourses.size;
      }
      currentDisplay = `${current} Ch`;
      targetDisplay = `${target} Ch`;
      break;
    }
    case "streak-days": {
      current = Math.max(metrics.activeStudyDays, metrics.currentStreak);
      currentDisplay = `${current} ${current === 1 ? "Day" : "Days"}`;
      targetDisplay = `${target} Days`;
      break;
    }
    case "total-xp": {
      current = Math.max(metrics.lifetimeXp, metrics.walletBalance);
      currentDisplay = `${current.toLocaleString()} XP`;
      targetDisplay = `${target.toLocaleString()} XP`;
      break;
    }
  }

  const met =
    criterion.kind === "min-avg-score"
      ? metrics.attempts.length > 0 && current >= target
      : current >= target;
  const percent = met ? 100 : Math.min(99, Math.max(0, Math.round((current / target) * 100)));

  return {
    ...criterion,
    current,
    percent,
    met,
    currentDisplay,
    targetDisplay,
  };
}

export function evaluateCertificate<T extends CertificateTemplate>(
  template: T,
  metrics: CertificateMetricsInput,
  claimed: boolean,
): EvaluatedCertificate<T> {
  const derived = deriveStudyMetricsSummary(metrics);
  const rawCriteria = resolveCertificateCriteria(template);
  const criteria = rawCriteria.map((c) => evaluateSingleCriterion(c, metrics, derived));

  const metCount = criteria.filter((c) => c.met).length;
  const totalCriteria = criteria.length;
  const allMet = totalCriteria > 0 && metCount === totalCriteria;

  const rawAvgPercent =
    totalCriteria > 0
      ? Math.round(criteria.reduce((sum, c) => sum + c.percent, 0) / totalCriteria)
      : 0;
  const percent = allMet ? 100 : Math.min(99, rawAvgPercent);

  const primary = criteria[0];
  const metricDisplay = primary
    ? `${primary.currentDisplay} · ${metCount}/${totalCriteria} criteria`
    : `${derived.studyFormatted}`;

  const nextMissingCriterion = criteria.find((c) => !c.met) ?? null;

  return {
    template,
    criteria,
    metCount,
    totalCriteria,
    percent,
    unlocked: allMet,
    claimed,
    metricDisplay,
    nextMissingCriterion,
  };
}

export function calcStudyStreakAndDays(activeDates: string[]): {
  activeDays: number;
  currentStreak: number;
  studiedToday: boolean;
} {
  if (activeDates.length === 0) {
    return { activeDays: 0, currentStreak: 0, studiedToday: false };
  }
  const days = new Set(activeDates.map((d) => d.slice(0, 10)).filter(Boolean));
  const today = new Date().toISOString().slice(0, 10);
  const studiedToday = days.has(today);
  let currentStreak = studiedToday ? 1 : 0;
  const check = new Date(today);
  check.setDate(check.getDate() - 1);
  while (days.has(check.toISOString().slice(0, 10))) {
    currentStreak++;
    check.setDate(check.getDate() - 1);
  }
  return {
    activeDays: days.size,
    currentStreak,
    studiedToday,
  };
}
