/**
 * Pure shared leaderboard configuration, defaults, XP reason metadata, and admin overview types.
 * Safe to import in both browser and server code (no React, DOM, or database imports).
 */
import type { LeaderboardCadence } from "./leaderboard-period";

export const PRIZE_ICON_KEYS = [
  "smartphone",
  "tablet",
  "headphones",
  "laptop",
  "watch",
  "banknote",
  "coins",
  "backpack",
  "gift",
  "trophy",
  "award",
  "star",
  "graduationCap",
] as const;
export type LeaderboardPrizeIcon = (typeof PRIZE_ICON_KEYS)[number];

export const PRIZE_TINT_KEYS = [
  "blue",
  "slate",
  "amber",
  "emerald",
  "violet",
  "rose",
  "gold",
] as const;
export type LeaderboardPrizeTint = (typeof PRIZE_TINT_KEYS)[number];

export type LeaderboardPrize = {
  id: string;
  rankLabel: string;
  title: string;
  icon: LeaderboardPrizeIcon;
  tint: LeaderboardPrizeTint;
  image?: string;
};

export type LeaderboardRewardsConfig = {
  tagline: string;
  description: string;
  prizes: LeaderboardPrize[];
};

export const DEFAULT_PRIZE_IMAGES: Record<string, string> = {
  "prize-1": "/prizes/iphone-15.jpg",
  "prize-2": "/prizes/galaxy-tab.jpg",
  "prize-3": "/prizes/wireless-earbuds.svg",
  "prize-4": "/prizes/cash-prize.svg",
  smartphone: "/prizes/iphone-15.jpg",
  tablet: "/prizes/galaxy-tab.jpg",
  headphones: "/prizes/wireless-earbuds.svg",
  coins: "/prizes/cash-prize.svg",
  banknote: "/prizes/cash-prize.svg",
};

export const DEFAULT_LEADERBOARD_REWARDS: LeaderboardRewardsConfig = {
  tagline: "Compete all year. Win real rewards.",
  description: "Top 10 scholars of the yearly season take home real prizes when the season closes.",
  prizes: [
    {
      id: "prize-1",
      rankLabel: "#1",
      title: "iPhone 15",
      icon: "smartphone",
      tint: "blue",
      image: "/prizes/iphone-15.jpg",
    },
    {
      id: "prize-2",
      rankLabel: "#2",
      title: "Galaxy Tab A9",
      icon: "tablet",
      tint: "slate",
      image: "/prizes/galaxy-tab.jpg",
    },
    {
      id: "prize-3",
      rankLabel: "#3",
      title: "Wireless Earbuds",
      icon: "headphones",
      tint: "amber",
      image: "/prizes/wireless-earbuds.svg",
    },
    {
      id: "prize-4",
      rankLabel: "#4 – #10",
      title: "200–500 ETB Bonus",
      icon: "coins",
      tint: "emerald",
      image: "/prizes/cash-prize.svg",
    },
  ],
};

export type XpReasonMeta = {
  reason: string;
  label: string;
  description: string;
  defaultCounted: boolean;
  isSpend?: boolean;
};

export const ALL_XP_REASONS: readonly XpReasonMeta[] = [
  {
    reason: "exam_pass",
    label: "Exam Pass Rewards",
    description: "XP earned by passing verified chapter and mock exams.",
    defaultCounted: true,
  },
  {
    reason: "reading",
    label: "Verified Reading Time",
    description: "XP earned while reading study materials tracked by the server.",
    defaultCounted: true,
  },
  {
    reason: "certificate",
    label: "Certificates",
    description: "Milestone XP claimed with official Study2Earn certificates.",
    defaultCounted: true,
  },
  {
    reason: "referral",
    label: "Referral Bonuses",
    description: "XP awarded to referrers when invited friends join and qualify.",
    defaultCounted: true,
  },
  {
    reason: "referral_welcome",
    label: "Referral Welcome Bonus",
    description: "Bonus XP given to newly invited students on signup.",
    defaultCounted: true,
  },
  {
    reason: "referral_tier",
    label: "Referral Tier Rewards",
    description: "Extra milestone XP for reaching ambassador tiers.",
    defaultCounted: true,
  },
  {
    reason: "referral_restore",
    label: "Referral Restore",
    description: "Restored XP when a previously flagged referral is reinstated.",
    defaultCounted: true,
  },
  {
    reason: "referral_revoke",
    label: "Referral Revoke",
    description: "Negative reversal when an invalid referral is removed.",
    defaultCounted: true,
  },
  {
    reason: "welcome",
    label: "Welcome Signup Bonus",
    description: "One-time bonus XP credited when a student registers.",
    defaultCounted: true,
  },
  {
    reason: "admin_adjust",
    label: "Manual Admin Adjustments",
    description: "Non-withdrawable XP granted or deducted manually by staff.",
    defaultCounted: false,
  },
  {
    reason: "withdrawal",
    label: "Cash Withdrawals (spend)",
    description:
      "Negative ledger entry when students cash out XP. Usually excluded so spending never lowers rank.",
    defaultCounted: false,
    isSpend: true,
  },
  {
    reason: "withdrawal_refund",
    label: "Withdrawal Refunds",
    description: "Refunded XP when a withdrawal request is rejected.",
    defaultCounted: false,
  },
  {
    reason: "redemption",
    label: "Reward Redemptions (spend)",
    description: "Negative ledger entry when buying frames or catalog rewards. Usually excluded.",
    defaultCounted: false,
    isSpend: true,
  },
] as const;

export const DEFAULT_COUNTED_XP_REASONS: string[] = ALL_XP_REASONS.filter(
  (r) => r.defaultCounted,
).map((r) => r.reason);

export type LeaderboardVisiblePeriods = {
  weekly: boolean;
  monthly: boolean;
  yearly: boolean;
  university: boolean;
};

export type AnnouncementSeverity = "info" | "promo" | "warning";

export type LeaderboardTrackRule = {
  id: string;
  label: string;
  keywords: string[];
};

export const DEFAULT_LEADERBOARD_TRACKS: LeaderboardTrackRule[] = [
  { id: "tech", label: "Engineering & CS", keywords: ["computer", "software", "eng"] },
  { id: "med", label: "Health & Medicine", keywords: ["med", "health", "pharm", "nurs"] },
  { id: "natural", label: "Natural Science", keywords: ["phys", "chem", "bio", "math"] },
  { id: "business", label: "Business & Econ", keywords: ["econ", "mgmt", "acc", "biz", "finance"] },
];

export function matchDepartmentTrack(
  department: string | undefined | null,
  trackId: string,
  tracks: LeaderboardTrackRule[],
): boolean {
  if (!trackId || trackId === "all") return true;
  const rule = tracks.find((t) => t.id === trackId);
  if (!rule || rule.keywords.length === 0) return true;
  const hay = (department ?? "").trim().toLowerCase();
  return rule.keywords.some((kw) => kw && hay.includes(kw.toLowerCase()));
}

export type LeaderboardConfig = {
  enabled: boolean;
  maintenanceMessage: string;
  seasonTitle: string;
  seasonSubtitle: string;
  announcementBanner: string;
  announcementSeverity: AnnouncementSeverity;
  announcementLinkUrl: string;
  announcementStartsAt: string;
  announcementEndsAt: string;
  hallOfFameEnabled: boolean;
  visiblePeriods: LeaderboardVisiblePeriods;
  showPrizes: boolean;
  showReadingTime: boolean;
  showEtbEstimate: boolean;
  showUniversityFilter: boolean;
  showTrackFilter: boolean;
  maxRows: number;
  minXpToRank: number;
  minReadingSecondsToRank: number;
  minUniversityStudents: number;
  excludeStaff: boolean;
  excludeTestAccounts: boolean;
  countedReasons: string[];
  excludedUserIds: string[];
  tracks: LeaderboardTrackRule[];
  prizes: LeaderboardRewardsConfig;
};

export const DEFAULT_LEADERBOARD_CONFIG: LeaderboardConfig = {
  enabled: true,
  maintenanceMessage:
    "The leaderboard is paused briefly while standings are being reviewed. Check back soon.",
  seasonTitle: "Ethiopian National Scholar Leaderboard",
  seasonSubtitle:
    "See how exam practice, reading hours and earned XP add up, and where you stand as you study.",
  announcementBanner: "",
  announcementSeverity: "info",
  announcementLinkUrl: "",
  announcementStartsAt: "",
  announcementEndsAt: "",
  hallOfFameEnabled: true,
  visiblePeriods: {
    weekly: true,
    monthly: true,
    yearly: true,
    university: true,
  },
  showPrizes: true,
  showReadingTime: true,
  showEtbEstimate: true,
  showUniversityFilter: true,
  showTrackFilter: true,
  maxRows: 100,
  minXpToRank: 0,
  minReadingSecondsToRank: 0,
  minUniversityStudents: 1,
  excludeStaff: true,
  excludeTestAccounts: true,
  countedReasons: [...DEFAULT_COUNTED_XP_REASONS],
  excludedUserIds: [],
  tracks: DEFAULT_LEADERBOARD_TRACKS.map((t) => ({ ...t, keywords: [...t.keywords] })),
  prizes: DEFAULT_LEADERBOARD_REWARDS,
};

/** Safe subset exposed publicly (never leaks excludedUserIds or internal notes). */
export type PublicLeaderboardConfig = Omit<LeaderboardConfig, "excludedUserIds">;

export function toPublicLeaderboardConfig(cfg: LeaderboardConfig): PublicLeaderboardConfig {
  return {
    enabled: cfg.enabled,
    maintenanceMessage: cfg.maintenanceMessage,
    seasonTitle: cfg.seasonTitle,
    seasonSubtitle: cfg.seasonSubtitle,
    announcementBanner: cfg.announcementBanner,
    announcementSeverity: cfg.announcementSeverity,
    announcementLinkUrl: cfg.announcementLinkUrl,
    announcementStartsAt: cfg.announcementStartsAt,
    announcementEndsAt: cfg.announcementEndsAt,
    hallOfFameEnabled: cfg.hallOfFameEnabled,
    visiblePeriods: { ...cfg.visiblePeriods },
    showPrizes: cfg.showPrizes,
    showReadingTime: cfg.showReadingTime,
    showEtbEstimate: cfg.showEtbEstimate,
    showUniversityFilter: cfg.showUniversityFilter,
    showTrackFilter: cfg.showTrackFilter,
    maxRows: cfg.maxRows,
    minXpToRank: cfg.minXpToRank,
    minReadingSecondsToRank: cfg.minReadingSecondsToRank,
    minUniversityStudents: cfg.minUniversityStudents,
    excludeStaff: cfg.excludeStaff,
    excludeTestAccounts: cfg.excludeTestAccounts,
    countedReasons: [...cfg.countedReasons],
    tracks: cfg.tracks.map((t) => ({ ...t, keywords: [...t.keywords] })),
    prizes: cfg.prizes,
  };
}

/**
 * Parse a timestamp honoring Africa/Addis_Ababa (UTC+3) when no timezone offset is supplied
 * (for example, values from `<input type="datetime-local">` like `2026-12-30T09:00`).
 */
export function parseAddisTimestamp(value: string | undefined | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hasZone = /Z$|[+-]\d{2}:\d{2}$/i.test(trimmed);
  const candidate = hasZone
    ? trimmed
    : `${trimmed.length === 16 ? `${trimmed}:00` : trimmed}+03:00`;
  const ms = Date.parse(candidate);
  return Number.isFinite(ms) ? ms : null;
}

export function isAnnouncementActive(
  cfg: Pick<
    LeaderboardConfig,
    "announcementBanner" | "announcementStartsAt" | "announcementEndsAt"
  >,
  now: Date = new Date(),
): boolean {
  if (!cfg.announcementBanner || !cfg.announcementBanner.trim()) return false;
  const nowMs = now.getTime();
  const startMs = parseAddisTimestamp(cfg.announcementStartsAt);
  if (startMs !== null && nowMs < startMs) return false;
  const endMs = parseAddisTimestamp(cfg.announcementEndsAt);
  if (endMs !== null && nowMs > endMs) return false;
  return true;
}

function isPrize(value: unknown): value is LeaderboardPrize {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<LeaderboardPrize>;
  return (
    typeof p.id === "string" &&
    p.id.trim().length > 0 &&
    typeof p.rankLabel === "string" &&
    typeof p.title === "string" &&
    (PRIZE_ICON_KEYS as readonly string[]).includes(String(p.icon)) &&
    (PRIZE_TINT_KEYS as readonly string[]).includes(String(p.tint))
  );
}

export function normalizeLeaderboardRewards(raw: unknown): LeaderboardRewardsConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_LEADERBOARD_REWARDS;
  const value = raw as Partial<LeaderboardRewardsConfig>;
  const parsedPrizes = Array.isArray(value.prizes)
    ? value.prizes.filter(isPrize).map((p) => {
        const image =
          typeof p.image === "string" && p.image.trim()
            ? p.image.trim()
            : DEFAULT_PRIZE_IMAGES[p.id] || DEFAULT_PRIZE_IMAGES[p.icon];
        return {
          id: p.id.trim(),
          rankLabel: p.rankLabel.trim() || "#1",
          title: p.title.trim() || "Prize",
          icon: p.icon,
          tint: p.tint,
          ...(image ? { image } : {}),
        };
      })
    : [];

  return {
    tagline:
      typeof value.tagline === "string" && value.tagline.trim()
        ? value.tagline.trim()
        : DEFAULT_LEADERBOARD_REWARDS.tagline,
    description:
      typeof value.description === "string" && value.description.trim()
        ? value.description.trim()
        : DEFAULT_LEADERBOARD_REWARDS.description,
    prizes: parsedPrizes.length > 0 ? parsedPrizes : DEFAULT_LEADERBOARD_REWARDS.prizes,
  };
}

export function isExamplePrizes(config: LeaderboardRewardsConfig): boolean {
  const names = (c: LeaderboardRewardsConfig) =>
    JSON.stringify(c.prizes.map((p) => [p.rankLabel, p.title]));
  return names(config) === names(DEFAULT_LEADERBOARD_REWARDS);
}

const KNOWN_REASON_SET = new Set(ALL_XP_REASONS.map((r) => r.reason));

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function cleanIsoDate(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  return parseAddisTimestamp(trimmed) !== null ? trimmed : "";
}

function cleanLinkUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim().slice(0, 300);
  if (!trimmed) return "";
  if (trimmed.startsWith("/") || trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return "";
}

export function normalizeLeaderboardConfig(raw: unknown): LeaderboardConfig {
  const r = raw && typeof raw === "object" ? (raw as Partial<LeaderboardConfig>) : {};
  const vp =
    r.visiblePeriods && typeof r.visiblePeriods === "object"
      ? (r.visiblePeriods as Partial<LeaderboardVisiblePeriods>)
      : {};
  const reasons = Array.isArray(r.countedReasons)
    ? [
        ...new Set(
          r.countedReasons.filter(
            (x): x is string =>
              typeof x === "string" &&
              x.trim().length > 0 &&
              (KNOWN_REASON_SET.has(x) || /^[a-z0-9_]+$/.test(x)),
          ),
        ),
      ]
    : [...DEFAULT_COUNTED_XP_REASONS];
  const excluded = Array.isArray(r.excludedUserIds)
    ? [
        ...new Set(
          r.excludedUserIds
            .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
            .map((x) => x.trim()),
        ),
      ]
    : [];
  const sev = r.announcementSeverity;
  const announcementSeverity: AnnouncementSeverity =
    sev === "promo" || sev === "warning" || sev === "info" ? sev : "info";

  const tracks: LeaderboardTrackRule[] = Array.isArray(r.tracks)
    ? r.tracks
        .filter(
          (t): t is LeaderboardTrackRule =>
            !!t &&
            typeof t === "object" &&
            typeof t.id === "string" &&
            t.id.trim().length > 0 &&
            typeof t.label === "string" &&
            t.label.trim().length > 0 &&
            Array.isArray(t.keywords),
        )
        .map((t) => ({
          id:
            t.id
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9_-]/g, "")
              .slice(0, 40) || "track",
          label: t.label.trim().slice(0, 60),
          keywords: [
            ...new Set(
              t.keywords
                .filter((k): k is string => typeof k === "string")
                .map((k) => k.trim().toLowerCase())
                .filter((k) => k.length > 0)
                .slice(0, 20),
            ),
          ],
        }))
        .slice(0, 12)
    : DEFAULT_LEADERBOARD_TRACKS.map((t) => ({ ...t, keywords: [...t.keywords] }));

  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : DEFAULT_LEADERBOARD_CONFIG.enabled,
    maintenanceMessage:
      typeof r.maintenanceMessage === "string" && r.maintenanceMessage.trim()
        ? r.maintenanceMessage.trim().slice(0, 400)
        : DEFAULT_LEADERBOARD_CONFIG.maintenanceMessage,
    seasonTitle:
      typeof r.seasonTitle === "string" && r.seasonTitle.trim()
        ? r.seasonTitle.trim().slice(0, 120)
        : DEFAULT_LEADERBOARD_CONFIG.seasonTitle,
    seasonSubtitle:
      typeof r.seasonSubtitle === "string" && r.seasonSubtitle.trim()
        ? r.seasonSubtitle.trim().slice(0, 260)
        : DEFAULT_LEADERBOARD_CONFIG.seasonSubtitle,
    announcementBanner:
      typeof r.announcementBanner === "string" ? r.announcementBanner.trim().slice(0, 280) : "",
    announcementSeverity,
    announcementLinkUrl: cleanLinkUrl(r.announcementLinkUrl),
    announcementStartsAt: cleanIsoDate(r.announcementStartsAt),
    announcementEndsAt: cleanIsoDate(r.announcementEndsAt),
    hallOfFameEnabled: typeof r.hallOfFameEnabled === "boolean" ? r.hallOfFameEnabled : true,
    visiblePeriods: {
      weekly: typeof vp.weekly === "boolean" ? vp.weekly : true,
      monthly: typeof vp.monthly === "boolean" ? vp.monthly : true,
      yearly: typeof vp.yearly === "boolean" ? vp.yearly : true,
      university: typeof vp.university === "boolean" ? vp.university : true,
    },
    showPrizes: typeof r.showPrizes === "boolean" ? r.showPrizes : true,
    showReadingTime: typeof r.showReadingTime === "boolean" ? r.showReadingTime : true,
    showEtbEstimate: typeof r.showEtbEstimate === "boolean" ? r.showEtbEstimate : true,
    showUniversityFilter:
      typeof r.showUniversityFilter === "boolean" ? r.showUniversityFilter : true,
    showTrackFilter: typeof r.showTrackFilter === "boolean" ? r.showTrackFilter : true,
    maxRows: clampInt(r.maxRows, 10, 500, DEFAULT_LEADERBOARD_CONFIG.maxRows),
    minXpToRank: clampInt(r.minXpToRank, 0, 1_000_000, 0),
    minReadingSecondsToRank: clampInt(r.minReadingSecondsToRank, 0, 3_600_000, 0),
    minUniversityStudents: clampInt(r.minUniversityStudents, 1, 100, 1),
    excludeStaff: typeof r.excludeStaff === "boolean" ? r.excludeStaff : true,
    excludeTestAccounts: typeof r.excludeTestAccounts === "boolean" ? r.excludeTestAccounts : true,
    countedReasons: reasons,
    excludedUserIds: excluded.slice(0, 1000),
    tracks:
      tracks.length > 0
        ? tracks
        : DEFAULT_LEADERBOARD_TRACKS.map((t) => ({ ...t, keywords: [...t.keywords] })),
    prizes: normalizeLeaderboardRewards(r.prizes),
  };
}

export function xpReasonLabel(reason: string): string {
  return ALL_XP_REASONS.find((r) => r.reason === reason)?.label ?? reason.replace(/_/g, " ");
}

/** Matches a human prize rank label like "#1", "#2", or "#4 – #10" against an integer rank. */
export function matchPrizeForRank(
  prizes: LeaderboardPrize[],
  rank: number,
): LeaderboardPrize | null {
  for (const p of prizes) {
    const nums = p.rankLabel.match(/\d+/g)?.map(Number) ?? [];
    if (nums.length === 1 && rank === nums[0]) return p;
    if (
      nums.length >= 2 &&
      rank >= Math.min(nums[0], nums[1]) &&
      rank <= Math.max(nums[0], nums[1])
    )
      return p;
  }
  return null;
}

export type LeaderboardRangeDays = 7 | 30 | 90;

export type LeaderboardTrendPoint = {
  day: string;
  label: string;
  xpEarned: number;
  activeEarners: number;
  readingMinutes: number;
  examPassXp: number;
  readingXp: number;
  referralXp: number;
  otherXp: number;
  debitedXp: number;
};

export type LeaderboardReasonBreakdown = {
  reason: string;
  label: string;
  totalXp: number;
  netXp: number;
  events: number;
  sharePct: number;
  counted: boolean;
};

export type LeaderboardUniversityStat = {
  rank: number;
  name: string;
  city: string;
  students: number;
  totalXp: number;
  avgXp: number;
  readingMinutes: number;
  topStudent: string;
};

export type LeaderboardMover = {
  id: string;
  name: string;
  university: string;
  currentXp: number;
  prevXp: number;
  deltaXp: number;
  totalPeriodXp: number;
};

export type LeaderboardHistogramBucket = {
  label: string;
  count: number;
};

export type LeaderboardAnomaly = {
  kind: "duplicate_name" | "xp_spike" | "missing_university";
  severity: "high" | "medium" | "low";
  userId: string;
  userName: string;
  university: string;
  detail: string;
  value: number;
};

export type LeaderboardAdminStanding = {
  id: string;
  rank: number | null;
  name: string;
  email: string;
  role: string;
  status: string;
  university: string;
  department: string;
  xp: number;
  seconds: number;
  isTest: boolean;
  isExcluded: boolean;
  eligible: boolean;
  ineligibleReason: string | null;
};

export type StandingsStatusFilter =
  | "all"
  | "eligible"
  | "excluded"
  | "test"
  | "ineligible"
  | "missing_uni"
  | "missing_dept";

export type LeaderboardStandingsPage = {
  items: LeaderboardAdminStanding[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type LeaderboardAdminKpis = {
  activeRanked: number;
  totalXpInRange: number;
  prevTotalXpInRange: number;
  xpDeltaPct: number | null;
  activeEarnersInRange: number;
  prevActiveEarnersInRange: number;
  earnersDeltaPct: number | null;
  readingHoursInRange: number;
  prevReadingHoursInRange: number;
  readingDeltaPct: number | null;
  universitiesCount: number;
  avgXp: number;
  medianXp: number;
  excludedCount: number;
  testAccountsCount: number;
  totalAccountsWithActivity: number;
  anomaliesCount: number;
};

export type LeaderboardAdminOverview = {
  period: LeaderboardCadence;
  rangeDays: LeaderboardRangeDays;
  updatedAt: string;
  config: LeaderboardConfig;
  kpis: LeaderboardAdminKpis;
  dailyTrends: LeaderboardTrendPoint[];
  xpHistogram: LeaderboardHistogramBucket[];
  reasonBreakdown: LeaderboardReasonBreakdown[];
  universities: LeaderboardUniversityStat[];
  topMovers: LeaderboardMover[];
  anomalies: LeaderboardAnomaly[];
  availableReasons: XpReasonMeta[];
};

export type LeaderboardStudentDetail = {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
    university: string;
    department: string;
    createdAt: string;
    isTest: boolean;
    isExcluded: boolean;
  };
  balance: number;
  withdrawableBalance: number;
  periodXp: number;
  periodSeconds: number;
  rank: number | null;
  reasons: { reason: string; label: string; netXp: number; events: number; counted: boolean }[];
  withheldExams: {
    id: string;
    courseId: string;
    chapterId: string;
    score: number;
    reason: string;
    at: string;
  }[];
  duplicateAccounts: {
    id: string;
    name: string;
    email: string;
    university: string;
    status: string;
  }[];
  recentDailyXp: { day: string; label: string; xp: number }[];
};

export type LeaderboardRulesPreview = {
  currentCount: number;
  projectedCount: number;
  enteredCount: number;
  droppedCount: number;
  currentTop3: { id: string; name: string; xp: number }[];
  projectedTop3: { id: string; name: string; xp: number }[];
  currentTop10: { id: string; rank: number; name: string; xp: number }[];
  projectedTop10: { id: string; rank: number; prevRank: number | null; name: string; xp: number }[];
  currentUniversitiesCount: number;
  projectedUniversitiesCount: number;
};

export type PrizeAwardStatus = "pending" | "contacted" | "fulfilled" | "forfeited";

export type LeaderboardSnapshotStudent = {
  id: string;
  rank: number;
  name: string;
  university: string;
  department: string;
  xp: number;
  seconds: number;
};

export type LeaderboardSnapshotUniversity = {
  rank: number;
  name: string;
  city: string;
  students: number;
  totalXp: number;
  avgXp: number;
  topStudent: string;
};

export type LeaderboardPrizeAward = {
  id: string;
  snapshotId: string;
  userId: string | null;
  rank: number;
  userName: string;
  university: string;
  xp: number;
  prizeLabel: string;
  prizeTitle: string;
  status: PrizeAwardStatus;
  xpBonus: number;
  xpBonusGrantedAt: string | null;
  reference: string;
  notes: string;
  updatedAt: string;
};

export type LeaderboardSnapshot = {
  id: string;
  period: LeaderboardCadence;
  label: string;
  periodStart: string;
  periodEnd: string;
  totalRanked: number;
  topStudents: LeaderboardSnapshotStudent[];
  topUniversities: LeaderboardSnapshotUniversity[];
  awards: LeaderboardPrizeAward[];
  createdAt: string;
};

export type PublicHallOfFameSnapshot = {
  id: string;
  period: LeaderboardCadence;
  label: string;
  periodStart: string;
  periodEnd: string;
  totalRanked: number;
  topStudents: {
    rank: number;
    name: string;
    university: string;
    xp: number;
    seconds: number;
    prizeTitle: string | null;
  }[];
  topUniversities: {
    rank: number;
    name: string;
    students: number;
    totalXp: number;
  }[];
  createdAt: string;
};

export type LeaderboardAuditEntry = {
  id: number;
  actorLabel: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string;
  metadataJson: string;
  createdAt: string;
};
