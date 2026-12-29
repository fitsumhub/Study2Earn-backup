import {
  Award,
  Backpack,
  Banknote,
  Coins,
  Gift,
  GraduationCap,
  Headphones,
  Laptop,
  Smartphone,
  Star,
  Tablet,
  Trophy,
  Watch,
  type LucideIcon,
} from "lucide-react";

import type { LeaderboardPrizeIcon, LeaderboardPrizeTint } from "./leaderboard-config";

export {
  DEFAULT_LEADERBOARD_REWARDS,
  DEFAULT_PRIZE_IMAGES,
  isExamplePrizes,
  normalizeLeaderboardRewards,
  type LeaderboardPrize,
  type LeaderboardPrizeIcon,
  type LeaderboardPrizeTint,
  type LeaderboardRewardsConfig,
} from "./leaderboard-config";

/**
 * UI icon/gradient mappings for Leaderboard grand prizes.
 * Prize data itself lives exclusively in Supabase Postgres (`site_settings` key
 * `leaderboard.config`), never in `localStorage`.
 */

export const PRIZE_ICON_OPTIONS: {
  value: LeaderboardPrizeIcon;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "smartphone", label: "Smartphone", icon: Smartphone },
  { value: "tablet", label: "Tablet", icon: Tablet },
  { value: "headphones", label: "Headphones", icon: Headphones },
  { value: "laptop", label: "Laptop", icon: Laptop },
  { value: "watch", label: "Watch", icon: Watch },
  { value: "banknote", label: "Cash", icon: Banknote },
  { value: "coins", label: "Coins", icon: Coins },
  { value: "backpack", label: "Backpack", icon: Backpack },
  { value: "gift", label: "Gift", icon: Gift },
  { value: "trophy", label: "Trophy", icon: Trophy },
  { value: "award", label: "Award", icon: Award },
  { value: "star", label: "Star", icon: Star },
  { value: "graduationCap", label: "Scholarship", icon: GraduationCap },
];

export const PRIZE_ICON_MAP: Record<LeaderboardPrizeIcon, LucideIcon> = Object.fromEntries(
  PRIZE_ICON_OPTIONS.map((o) => [o.value, o.icon]),
) as Record<LeaderboardPrizeIcon, LucideIcon>;

export const PRIZE_TINT_OPTIONS: {
  value: LeaderboardPrizeTint;
  label: string;
  gradient: string;
}[] = [
  { value: "blue", label: "Blue", gradient: "from-cyan-400 to-blue-500" },
  { value: "slate", label: "Slate", gradient: "from-slate-300 to-slate-400" },
  { value: "amber", label: "Amber", gradient: "from-amber-300 to-amber-500" },
  { value: "emerald", label: "Emerald", gradient: "from-emerald-400 to-emerald-600" },
  { value: "violet", label: "Violet", gradient: "from-violet-400 to-purple-500" },
  { value: "rose", label: "Rose", gradient: "from-rose-400 to-pink-500" },
  { value: "gold", label: "Gold", gradient: "from-brand-gold to-amber-500" },
];

export const PRIZE_TINT_MAP: Record<LeaderboardPrizeTint, string> = Object.fromEntries(
  PRIZE_TINT_OPTIONS.map((o) => [o.value, o.gradient]),
) as Record<LeaderboardPrizeTint, string>;
