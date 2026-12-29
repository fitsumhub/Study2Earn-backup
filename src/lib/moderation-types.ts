/**
 * Pure shared types for the Admin Moderation, Anti-Cheating & Proctoring Control Center.
 * Safe to import in both browser and server code.
 */
import type { IntegrityRuleId, IntegrityRules } from "./integrity-store";

export type ModerationRangeDays = 7 | 30 | 90;
export type AttemptReviewStatus = "auto" | "reviewed" | "dismissed";
export type StrikeSeverity = "warning" | "strike" | "suspension";

export type ModerationTrendPoint = {
  day: string;
  label: string;
  tooFast: number;
  tabSwitches: number;
  xpWithheld: number;
};

export type ModerationTopExam = {
  courseId: string;
  chapterId: string;
  exam: string;
  attempts: number;
  tooFast: number;
  tabSwitches: number;
  xpWithheld: number;
};

export type ModerationKpis = {
  openWithheld: number;
  totalWithheldInRange: number;
  tooFastInRange: number;
  tabSwitchesInRange: number;
  xpWithheldInRange: number;
  openReports: number;
  pendingComments: number;
  syndicateAlerts: number;
  activeStrikes: number;
  suspendedUsers: number;
  lockdownActive: boolean;
  enforcedRulesCount: number;
};

export type ModerationOverview = {
  rangeDays: ModerationRangeDays;
  updatedAt: string;
  kpis: ModerationKpis;
  dailyTrends: ModerationTrendPoint[];
  topExams: ModerationTopExam[];
  rules: IntegrityRules;
  effectiveRules: {
    minExamSeconds: number;
    maxTabSwitches: number | null;
    dailyReadingXpCap: number | null;
    examCooldownSeconds: number;
    minWithdrawalReadingHours: number;
    bankSyndicateMaxAccounts: number | null;
    withdrawalCooldownHours: number;
    dailyPayoutCapEtb: number | null;
    referralFarmMaxPerDay: number | null;
    aiRateLimitPerMinute: number | null;
    commentSpamMaxLinks: number;
    commentSpamCooldownSeconds: number;
    reportAutoHideThreshold: number | null;
    newAccountCommentDelayMinutes: number;
    copyPasteBlock: boolean;
    devtoolsBlock: boolean;
    fullscreenGuard: boolean;
    watermarkShield: boolean;
  };
};

export type ModerationAttemptRow = {
  id: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  studentStatus: string;
  university: string;
  courseId: string;
  chapterId: string;
  exam: string;
  score: number;
  reason: "too_fast" | "tab_switches";
  xpWithheld: number;
  submittedAt: string;
  reviewStatus: AttemptReviewStatus;
  reviewNote: string;
  reviewedAt: string | null;
  strikeCount: number;
};

export type ModerationAttemptsPage = {
  items: ModerationAttemptRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type ModerationOffender = {
  userId: string;
  name: string;
  email: string;
  university: string;
  status: string;
  isTest: boolean;
  totalViolations: number;
  tooFastCount: number;
  tabSwitchCount: number;
  xpWithheld: number;
  activeStrikes: number;
  warningCount: number;
  riskScore: number;
  lastViolationAt: string | null;
};

export type SyndicateAlert = {
  kind: "bank" | "usdt";
  destination: string;
  provider: string;
  accountCount: number;
  totalEtb: number;
  payoutCount: number;
  accounts: {
    userId: string;
    name: string;
    email: string;
    status: string;
    university: string;
    totalEtb: number;
    payouts: number;
  }[];
};

export type ModerationStrikeRecord = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  severity: StrikeSeverity;
  reason: string;
  sourceAttemptId: string | null;
  xpClawback: number;
  resolvedAt: string | null;
  createdAt: string;
};

export type ModerationAuditItem = {
  id: number;
  actorLabel: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string;
  metadataJson: string;
  createdAt: string;
};

export type ModerationActionKind =
  | "warning"
  | "strike"
  | "deduct_xp"
  | "grant_xp"
  | "suspend"
  | "unsuspend"
  | "resolve_strikes"
  | "freeze_withdrawals"
  | "unfreeze_withdrawals"
  | "mute_comments"
  | "unmute_comments"
  | "ban_exams"
  | "unban_exams"
  | "hide_leaderboard"
  | "show_leaderboard";

export type ModerationStudentLookup = {
  userId: string;
  name: string;
  email: string;
  university: string;
  role: string;
  status: string;
  xpBalance: number;
  withdrawableXp: number;
  activeStrikes: number;
  warningCount: number;
  withdrawalFrozenUntil: string | null;
  examBannedUntil: string | null;
  commentMutedUntil: string | null;
  suspendedUntil: string | null;
  leaderboardExcluded: boolean;
};

export type ModerationRulePatch = Partial<
  Record<IntegrityRuleId, { enabled?: boolean; threshold?: number; penalty?: number }>
>;
