import { READING_REWARD_ETB, READING_REWARD_HOURS } from "@/lib/reading-time-data";
import { RULES } from "@/lib/business-rules";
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

export type BadgeIconKey =
  | "footprints"
  | "flame"
  | "moon"
  | "award"
  | "eye"
  | "book"
  | "trophy"
  | "sparkles"
  | "zap"
  | "shield"
  | "star"
  | "target";

export type RankTintKey = "slate" | "amber" | "sky" | "gold" | "violet" | "emerald" | "rose";

export type RewardRankTier = {
  id: string;
  name: string;
  minXp: number;
  tint: RankTintKey;
};

export type ManagedBadgeConfig = {
  id: string;
  name: string;
  desc: string;
  thresholdLabel: string;
  target: number;
  metric: BadgeMetricKey;
  xpAward: number;
  enabled: boolean;
  icon?: BadgeIconKey;
};

export type RewardsControlConfig = {
  /** Master switch for /rewards. When false, shows pausedMessage (and blocks redemptions/withdrawals on server). */
  hubEnabled: boolean;
  pausedMessage: string;
  eyebrowLabel: string;
  heroTitle: string;
  heroDescription: string;
  payoutNotice: string;
  /** Per-tab visibility toggles for /rewards (also enforced on server for catalog/frames/withdraw). */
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
  /** Monthly payout cap across all approved/paid/pending withdrawals (ETB). */
  monthlyBudgetEtb: number;
  /** Human-readable payout turnaround text shown on Withdraw & Catalog cards. */
  payoutTimeLabel: string;
  /** Quick preset amounts displayed on the Withdraw panel. */
  etbPresets: number[];
  usdtPresets: number[];
  /** Dynamic server-enforced earning rules. */
  welcomeXp: number;
  readingXpPerBlock: number;
  readingBlockMinutes: number;
  examPassPercent: number;
  examXpPerTenPercent: number;
  firstPassBonusXp: number;
  /** Configurable rank tiers displayed on /rewards. */
  xpTiers: RewardRankTier[];
  /** Reading milestone target & ETB reward. */
  readingRewardHours: number;
  readingRewardEtb: number;
  /** Configurable achievement badges displayed on /rewards?tab=badges. */
  badges: ManagedBadgeConfig[];
};

export const DEFAULT_ETB_PRESETS = [50, 100, 250, 500, 1000];
export const DEFAULT_USDT_PRESETS = [3, 5, 10, 25];

export const DEFAULT_XP_TIERS: RewardRankTier[] = [
  { id: "tier-beginner", name: "Beginner", minXp: 0, tint: "slate" },
  { id: "tier-bronze", name: "Bronze", minXp: 500, tint: "amber" },
  { id: "tier-silver", name: "Silver", minXp: 1500, tint: "sky" },
  { id: "tier-gold", name: "Gold", minXp: 4000, tint: "gold" },
  { id: "tier-platinum", name: "Platinum", minXp: 10000, tint: "violet" },
];

export const RANK_TINT_STYLES: Record<RankTintKey, { label: string; color: string; bg: string }> = {
  slate: {
    label: "Slate",
    color: "text-slate-600 dark:text-slate-300",
    bg: "bg-slate-100 dark:bg-slate-800",
  },
  amber: {
    label: "Bronze",
    color: "text-amber-700 dark:text-amber-300",
    bg: "bg-amber-100 dark:bg-amber-950/60",
  },
  sky: {
    label: "Sky",
    color: "text-sky-700 dark:text-sky-300",
    bg: "bg-sky-100 dark:bg-sky-950/60",
  },
  gold: {
    label: "Gold",
    color: "text-brand-gold",
    bg: "bg-brand-gold/15",
  },
  violet: {
    label: "Violet",
    color: "text-violet-700 dark:text-violet-300",
    bg: "bg-violet-100 dark:bg-violet-950/60",
  },
  emerald: {
    label: "Emerald",
    color: "text-emerald-700 dark:text-emerald-300",
    bg: "bg-emerald-100 dark:bg-emerald-950/60",
  },
  rose: {
    label: "Rose",
    color: "text-rose-700 dark:text-rose-300",
    bg: "bg-rose-100 dark:bg-rose-950/60",
  },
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
    icon: "footprints",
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
    icon: "flame",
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
    icon: "moon",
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
    icon: "award",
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
    icon: "eye",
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
    icon: "book",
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
  monthlyBudgetEtb: RULES.monthlyPayoutBudgetEtb,
  payoutTimeLabel: RULES.payoutTime,
  etbPresets: DEFAULT_ETB_PRESETS,
  usdtPresets: DEFAULT_USDT_PRESETS,
  welcomeXp: RULES.welcomeXp,
  readingXpPerBlock: RULES.readingXpPerBlock,
  readingBlockMinutes: RULES.readingBlockMinutes,
  examPassPercent: RULES.examPassPercent,
  examXpPerTenPercent: RULES.examXpPerTenPercent,
  firstPassBonusXp: RULES.firstPassBonusXp,
  xpTiers: DEFAULT_XP_TIERS,
  readingRewardHours: READING_REWARD_HOURS,
  readingRewardEtb: READING_REWARD_ETB,
  badges: DEFAULT_REWARDS_BADGES,
};

const STORAGE_KEY = "study2earn-rewards-control";
export const REWARDS_CONTROL_EVENT = "rewards-control-change";

const VALID_TINTS = new Set<RankTintKey>([
  "slate",
  "amber",
  "sky",
  "gold",
  "violet",
  "emerald",
  "rose",
]);

function boundedNumber(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function positiveNumber(val: unknown, fallback: number, min = 1): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

function sanitizePresets(raw: unknown, fallback: number[], min = 1): number[] {
  if (!Array.isArray(raw)) return fallback;
  const nums = Array.from(
    new Set(
      raw
        .map((x) => Number(x))
        .filter((n) => Number.isFinite(n) && n >= min)
        .map((n) => Math.round(n * 100) / 100),
    ),
  )
    .sort((a, b) => a - b)
    .slice(0, 10);
  return nums.length > 0 ? nums : fallback;
}

function sanitizeTiers(raw: unknown): RewardRankTier[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_XP_TIERS;
  const out: RewardRankTier[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const t = item as Partial<RewardRankTier>;
    const name = typeof t.name === "string" ? t.name.trim() : "";
    if (!name) continue;
    const id = typeof t.id === "string" && t.id.trim() ? t.id.trim() : `tier-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      minXp: Math.max(0, Math.round(Number(t.minXp) || 0)),
      tint: t.tint && VALID_TINTS.has(t.tint) ? t.tint : "sky",
    });
  }
  if (out.length === 0) return DEFAULT_XP_TIERS;
  return out.sort((a, b) => a.minXp - b.minXp);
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
    positiveNumber(raw.maxWithdrawalUsdt, DEFAULT_REWARDS_CONTROL.maxWithdrawalUsdt),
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
    monthlyBudgetEtb: positiveNumber(
      raw.monthlyBudgetEtb,
      DEFAULT_REWARDS_CONTROL.monthlyBudgetEtb,
    ),
    payoutTimeLabel:
      typeof raw.payoutTimeLabel === "string" && raw.payoutTimeLabel.trim()
        ? raw.payoutTimeLabel.trim()
        : DEFAULT_REWARDS_CONTROL.payoutTimeLabel,
    etbPresets: sanitizePresets(raw.etbPresets, DEFAULT_ETB_PRESETS, 1),
    usdtPresets: sanitizePresets(raw.usdtPresets, DEFAULT_USDT_PRESETS, 1),
    welcomeXp: Math.round(
      boundedNumber(raw.welcomeXp, DEFAULT_REWARDS_CONTROL.welcomeXp, 0, 10_000),
    ),
    readingXpPerBlock: Math.round(
      boundedNumber(raw.readingXpPerBlock, DEFAULT_REWARDS_CONTROL.readingXpPerBlock, 0, 5_000),
    ),
    readingBlockMinutes: Math.round(
      boundedNumber(raw.readingBlockMinutes, DEFAULT_REWARDS_CONTROL.readingBlockMinutes, 1, 240),
    ),
    examPassPercent: Math.round(
      boundedNumber(raw.examPassPercent, DEFAULT_REWARDS_CONTROL.examPassPercent, 1, 100),
    ),
    examXpPerTenPercent: Math.round(
      boundedNumber(raw.examXpPerTenPercent, DEFAULT_REWARDS_CONTROL.examXpPerTenPercent, 0, 100),
    ),
    firstPassBonusXp: Math.round(
      boundedNumber(raw.firstPassBonusXp, DEFAULT_REWARDS_CONTROL.firstPassBonusXp, 0, 5_000),
    ),
    xpTiers: sanitizeTiers(raw.xpTiers),
    readingRewardHours: positiveNumber(
      raw.readingRewardHours,
      DEFAULT_REWARDS_CONTROL.readingRewardHours,
    ),
    readingRewardEtb: positiveNumber(
      raw.readingRewardEtb,
      DEFAULT_REWARDS_CONTROL.readingRewardEtb,
    ),
    badges: Array.isArray(raw.badges)
      ? raw.badges.filter((b) => b?.id && typeof b.name === "string" && b.name.trim())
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
    xpTiers: partial.xpTiers ?? current.xpTiers,
    etbPresets: partial.etbPresets ?? current.etbPresets,
    usdtPresets: partial.usdtPresets ?? current.usdtPresets,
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

export function calcExamPassXp(
  scorePercent: number,
  cfg: Pick<
    RewardsControlConfig,
    "examXpPerTenPercent" | "firstPassBonusXp"
  > = DEFAULT_REWARDS_CONTROL,
) {
  return Math.round(scorePercent / 10) * cfg.examXpPerTenPercent + cfg.firstPassBonusXp;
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
