import { READING_REWARD_ETB, READING_REWARD_HOURS } from "@/lib/reading-time-data";
import {
  ETB_PER_USDT,
  MAX_WITHDRAWAL_ETB,
  MAX_WITHDRAWAL_USDT,
  MIN_WITHDRAWAL_ETB,
  MIN_WITHDRAWAL_USDT,
  XP_PER_ETB,
} from "@/lib/withdrawal-data";

export type RewardSectionKey =
  | "certificates"
  | "frames"
  | "catalog"
  | "referrals"
  | "withdraw"
  | "badges"
  | "history";

export type BadgeMetricKey =
  | "attempts"
  | "streak"
  | "late-night"
  | "best-score"
  | "exams-passed"
  | "reading-hours"
  | "lifetime-xp";

export type ManagedBadgeConfig = {
  id: string;
  name: string;
  desc: string;
  thresholdLabel: string;
  target: number;
  metric: BadgeMetricKey;
  xpAward: number;
  enabled: boolean;
};

export type RewardsControlConfig = {
  /** Master switch for /rewards. When false, shows pausedMessage. */
  hubEnabled: boolean;
  pausedMessage: string;
  eyebrowLabel: string;
  heroTitle: string;
  heroDescription: string;
  payoutNotice: string;
  /** Per-tab visibility toggles for /rewards. */
  sections: Record<RewardSectionKey, boolean>;
  /** Overview widget visibility toggles. */
  showAccelerateCards: boolean;
  showReadingCard: boolean;
  showCertificatesShowcase: boolean;
  /** Live XP conversion & withdrawal bounds. */
  xpPerEtb: number;
  etbPerUsdt: number;
  minWithdrawalEtb: number;
  maxWithdrawalEtb: number;
  minWithdrawalUsdt: number;
  maxWithdrawalUsdt: number;
  /** Reading milestone target & ETB reward. */
  readingRewardHours: number;
  readingRewardEtb: number;
  /** Configurable achievement badges displayed on /rewards?tab=badges. */
  badges: ManagedBadgeConfig[];
};

export const DEFAULT_REWARDS_BADGES: ManagedBadgeConfig[] = [
  {
    id: "first-steps",
    name: "First Steps",
    desc: "Complete your first mock exam",
    thresholdLabel: "1 exam completed",
    target: 1,
    metric: "attempts",
    xpAward: 50,
    enabled: true,
  },
  {
    id: "7-day-streak",
    name: "7-Day Streak",
    desc: "Study every day for 7 consecutive days",
    thresholdLabel: "7-day reading streak",
    target: 7,
    metric: "streak",
    xpAward: 200,
    enabled: true,
  },
  {
    id: "night-owl",
    name: "Night Owl",
    desc: "Log at least 3 late-night study sessions",
    thresholdLabel: "3 sessions past midnight",
    target: 3,
    metric: "late-night",
    xpAward: 100,
    enabled: true,
  },
  {
    id: "exam-ace",
    name: "Exam Ace",
    desc: "Score 90% or above on any mock exam",
    thresholdLabel: "One 90%+ exam score",
    target: 90,
    metric: "best-score",
    xpAward: 300,
    enabled: true,
  },
  {
    id: "eagle-eye",
    name: "Eagle Eye",
    desc: "Pass 5 or more mock exam modules",
    thresholdLabel: "5 exams passed",
    target: 5,
    metric: "exams-passed",
    xpAward: 150,
    enabled: true,
  },
  {
    id: "marathon-reader",
    name: "Marathon Reader",
    desc: "Complete 10 hours of verified reading time",
    thresholdLabel: "10 verified reading hours",
    target: 10,
    metric: "reading-hours",
    xpAward: 500,
    enabled: true,
  },
];

export const DEFAULT_REWARDS_CONTROL: RewardsControlConfig = {
  hubEnabled: true,
  pausedMessage:
    "The Rewards & Treasury hub is temporarily paused for maintenance. Your XP balance is safe — please check back shortly.",
  eyebrowLabel: "Study2Earn Treasury & Rewards",
  heroTitle: "Scholar Rewards & Cashouts",
  heroDescription:
    "Monetize study hours, practice tests, and campus referrals into Telebirr, CBE Birr, crypto disbursements, and VIP collector frames.",
  payoutNotice: "Ethiopian Telebirr & CBE Payouts Active",
  sections: {
    certificates: true,
    frames: true,
    catalog: true,
    referrals: true,
    withdraw: true,
    badges: true,
    history: true,
  },
  showAccelerateCards: true,
  showReadingCard: true,
  showCertificatesShowcase: true,
  xpPerEtb: XP_PER_ETB,
  etbPerUsdt: ETB_PER_USDT,
  minWithdrawalEtb: MIN_WITHDRAWAL_ETB,
  maxWithdrawalEtb: MAX_WITHDRAWAL_ETB,
  minWithdrawalUsdt: MIN_WITHDRAWAL_USDT,
  maxWithdrawalUsdt: MAX_WITHDRAWAL_USDT,
  readingRewardHours: READING_REWARD_HOURS,
  readingRewardEtb: READING_REWARD_ETB,
  badges: DEFAULT_REWARDS_BADGES,
};

const STORAGE_KEY = "study2earn-rewards-control";
export const REWARDS_CONTROL_EVENT = "rewards-control-change";

function positiveNumber(val: unknown, fallback: number, min = 1): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

function sanitizeConfig(
  raw: Partial<RewardsControlConfig> | null | undefined,
): RewardsControlConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_REWARDS_CONTROL;
  const minEtb = positiveNumber(raw.minWithdrawalEtb, DEFAULT_REWARDS_CONTROL.minWithdrawalEtb);
  const maxEtb = Math.max(
    minEtb,
    positiveNumber(raw.maxWithdrawalEtb, DEFAULT_REWARDS_CONTROL.maxWithdrawalEtb),
  );
  const minUsdt = positiveNumber(raw.minWithdrawalUsdt, DEFAULT_REWARDS_CONTROL.minWithdrawalUsdt);
  const maxUsdt = Math.max(
    minUsdt,
    // A hard ceiling: an older saved setting cannot raise it.
    Math.min(
      MAX_WITHDRAWAL_USDT,
      positiveNumber(raw.maxWithdrawalUsdt, DEFAULT_REWARDS_CONTROL.maxWithdrawalUsdt),
    ),
  );

  return {
    hubEnabled: raw.hubEnabled ?? DEFAULT_REWARDS_CONTROL.hubEnabled,
    pausedMessage:
      typeof raw.pausedMessage === "string" && raw.pausedMessage.trim()
        ? raw.pausedMessage
        : DEFAULT_REWARDS_CONTROL.pausedMessage,
    eyebrowLabel:
      typeof raw.eyebrowLabel === "string" && raw.eyebrowLabel.trim()
        ? raw.eyebrowLabel
        : DEFAULT_REWARDS_CONTROL.eyebrowLabel,
    heroTitle:
      typeof raw.heroTitle === "string" && raw.heroTitle.trim()
        ? raw.heroTitle
        : DEFAULT_REWARDS_CONTROL.heroTitle,
    heroDescription:
      typeof raw.heroDescription === "string" && raw.heroDescription.trim()
        ? raw.heroDescription
        : DEFAULT_REWARDS_CONTROL.heroDescription,
    payoutNotice:
      typeof raw.payoutNotice === "string" && raw.payoutNotice.trim()
        ? raw.payoutNotice
        : DEFAULT_REWARDS_CONTROL.payoutNotice,
    sections: {
      ...DEFAULT_REWARDS_CONTROL.sections,
      ...(raw.sections && typeof raw.sections === "object" ? raw.sections : {}),
    },
    showAccelerateCards: raw.showAccelerateCards ?? DEFAULT_REWARDS_CONTROL.showAccelerateCards,
    showReadingCard: raw.showReadingCard ?? DEFAULT_REWARDS_CONTROL.showReadingCard,
    showCertificatesShowcase:
      raw.showCertificatesShowcase ?? DEFAULT_REWARDS_CONTROL.showCertificatesShowcase,
    xpPerEtb: positiveNumber(raw.xpPerEtb, DEFAULT_REWARDS_CONTROL.xpPerEtb),
    etbPerUsdt: positiveNumber(raw.etbPerUsdt, DEFAULT_REWARDS_CONTROL.etbPerUsdt),
    minWithdrawalEtb: minEtb,
    maxWithdrawalEtb: maxEtb,
    minWithdrawalUsdt: minUsdt,
    maxWithdrawalUsdt: maxUsdt,
    readingRewardHours: positiveNumber(
      raw.readingRewardHours,
      DEFAULT_REWARDS_CONTROL.readingRewardHours,
    ),
    readingRewardEtb: positiveNumber(
      raw.readingRewardEtb,
      DEFAULT_REWARDS_CONTROL.readingRewardEtb,
    ),
    badges:
      Array.isArray(raw.badges) && raw.badges.length > 0
        ? raw.badges.filter((b) => b?.id && b?.name)
        : DEFAULT_REWARDS_BADGES,
  };
}

export function readRewardsControl(): RewardsControlConfig {
  if (typeof window === "undefined") return DEFAULT_REWARDS_CONTROL;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REWARDS_CONTROL;
    return sanitizeConfig(JSON.parse(raw) as Partial<RewardsControlConfig>);
  } catch {
    return DEFAULT_REWARDS_CONTROL;
  }
}

export function writeRewardsControl(next: RewardsControlConfig) {
  if (typeof window === "undefined") return;
  const sanitized = sanitizeConfig(next);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  window.dispatchEvent(new Event(REWARDS_CONTROL_EVENT));
}

export function patchRewardsControl(partial: Partial<RewardsControlConfig>) {
  const current = readRewardsControl();
  writeRewardsControl({
    ...current,
    ...partial,
    sections: partial.sections ? { ...current.sections, ...partial.sections } : current.sections,
    badges: partial.badges ?? current.badges,
  });
}

export function resetRewardsControl() {
  writeRewardsControl(DEFAULT_REWARDS_CONTROL);
}

export function subscribeRewardsControl(cb: () => void) {
  window.addEventListener(REWARDS_CONTROL_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(REWARDS_CONTROL_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

// ── Dynamic calculation helpers ─────────────────────────────────────────
export function calcXpToEtb(
  xp: number,
  cfg: Pick<RewardsControlConfig, "xpPerEtb"> = DEFAULT_REWARDS_CONTROL,
) {
  const rate = Math.max(1, cfg.xpPerEtb);
  return Math.floor(xp / rate);
}

export function calcEtbToXp(
  etb: number,
  cfg: Pick<RewardsControlConfig, "xpPerEtb"> = DEFAULT_REWARDS_CONTROL,
) {
  const rate = Math.max(1, cfg.xpPerEtb);
  return Math.round(etb * rate);
}

export function calcXpPerUsdt(
  cfg: Pick<RewardsControlConfig, "xpPerEtb" | "etbPerUsdt"> = DEFAULT_REWARDS_CONTROL,
) {
  return Math.max(1, cfg.xpPerEtb) * Math.max(1, cfg.etbPerUsdt);
}

export function calcXpToUsdt(
  xp: number,
  cfg: Pick<RewardsControlConfig, "xpPerEtb" | "etbPerUsdt"> = DEFAULT_REWARDS_CONTROL,
) {
  return Math.floor((xp / calcXpPerUsdt(cfg)) * 100) / 100;
}

export function calcUsdtToXp(
  usdt: number,
  cfg: Pick<RewardsControlConfig, "xpPerEtb" | "etbPerUsdt"> = DEFAULT_REWARDS_CONTROL,
) {
  return Math.round(usdt * calcXpPerUsdt(cfg));
}

export function calcReadingTargetSeconds(
  cfg: Pick<RewardsControlConfig, "readingRewardHours"> = DEFAULT_REWARDS_CONTROL,
) {
  return Math.max(1, cfg.readingRewardHours) * 3600;
}

export function calcReadingRewardXp(
  cfg: Pick<RewardsControlConfig, "readingRewardEtb" | "xpPerEtb"> = DEFAULT_REWARDS_CONTROL,
) {
  return Math.max(1, cfg.readingRewardEtb) * Math.max(1, cfg.xpPerEtb);
}
