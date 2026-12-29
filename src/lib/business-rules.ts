/**
 * The money rules of the platform, in one place. The server applies them; screens only quote them.
 *
 * Admins may change the conversion rate and withdrawal limits in Admin → Rewards and press
 * "Save changes"; the server then uses the saved values and falls back to these.
 *
 * Pure data and pure functions, so it can be imported by the browser, the server and tests.
 */
export const RULES = {
  xpPerEtb: 10,
  minWithdrawalEtb: 50,
  maxWithdrawalEtb: 5000,
  /** Default monthly cap across all cash payouts (ETB). Overridable via rewards-control.monthlyBudgetEtb. */
  monthlyPayoutBudgetEtb: 10_000,
  /** Maximum single manual XP adjustment by staff (add or remove). */
  maxAdminAdjustXp: 5_000,
  etbPerUsdt: 135,
  minWithdrawalUsdt: 3,
  /** A hard ceiling: a published setting can lower it, never raise it. */
  maxWithdrawalUsdt: 25,
  /** Given once, when an account is created. */
  welcomeXp: 50,
  /** Reading that shows an invited student is real (they can also pass an exam). */
  referralReadingMinutes: 30,
  /** Most rewarded invites per student, when the admin has not set a limit. */
  referralMaxPerUser: 20,
  /** Invites by one student from one address before staff must look at them. */
  referralSameAddressLimit: 3,
  /** Paid papers of one chapter a student may start in 24 hours; after that it is practice. */
  paidExamTriesPerDay: 5,
  examPassPercent: 60,
  examXpPerTenPercent: 5,
  firstPassBonusXp: 25,
  /** A faster submission is graded but pays nothing. */
  examMinSeconds: 60,
  /** Extra seconds after the deadline for a submission already on its way. */
  examGraceSeconds: 20,
  readingXpPerBlock: 50,
  readingBlockMinutes: 30,
  payoutTime: "3–5 business days after approval",
} as const;

/**
 * XP for a chapter's one paid pass: 5 per 10% of the score plus the first-pass bonus.
 * A chapter pays once; failed attempts, rushed attempts and retakes pay nothing.
 */
export function examPassXp(scorePercent: number): number {
  return Math.round(scorePercent / 10) * RULES.examXpPerTenPercent + RULES.firstPassBonusXp;
}

/** Hours of verified reading that earn this much XP. */
export function readingHoursForXp(xp: number): number {
  return (xp / RULES.readingXpPerBlock) * (RULES.readingBlockMinutes / 60);
}

/** Fewest chapter exams that earn this much XP: every one passed for the first time with 100%. */
export function fullScoreExamsForXp(xp: number): number {
  return Math.ceil(xp / examPassXp(100));
}
