import type { AdminExam } from "@/lib/admin-types";

/** Clamps a typed XP value to a whole number between 0 and the per-chapter maximum. */
export function clampExamXp(value: number, maxXp: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(maxXp, Math.max(0, Math.round(value)));
}

export type ExamXpSummary = {
  /** Non-archived exams that are published. */
  liveCount: number;
  /** Sum of xpReward across live exams: what students can earn today. */
  liveXp: number;
  /** Non-archived, unpublished exams. */
  draftCount: number;
  /** Sum of xpReward across drafts: what they will add once published. */
  draftXp: number;
  /** Non-archived exams whose xpReward is above the per-chapter maximum. */
  overIds: string[];
  /** Drafts whose xpReward is above the maximum. */
  overDraftIds: string[];
  /** Drafts only, the ids a bulk XP change would touch. */
  draftIds: string[];
};

export function summarizeExamXp(exams: AdminExam[], maxXp: number): ExamXpSummary {
  const summary: ExamXpSummary = {
    liveCount: 0,
    liveXp: 0,
    draftCount: 0,
    draftXp: 0,
    overIds: [],
    overDraftIds: [],
    draftIds: [],
  };
  for (const exam of exams) {
    if (exam.archived) continue;
    const stored = exam.xpReward ?? 0;
    // Students never earn more than the cap, so totals count min(stored XP, cap). The stored value is
    // left as it is; only the sums and the over-limit list use the capped figure.
    const xp = Math.min(stored, maxXp);
    if (stored > maxXp) summary.overIds.push(exam.id);
    if (exam.published) {
      summary.liveCount += 1;
      summary.liveXp += xp;
    } else {
      summary.draftCount += 1;
      summary.draftXp += xp;
      summary.draftIds.push(exam.id);
      if (stored > maxXp) summary.overDraftIds.push(exam.id);
    }
  }
  return summary;
}
