import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Coins,
  Eye,
  Flame,
  Footprints,
  Gift,
  GraduationCap,
  Info,
  Landmark,
  Layers,
  Lock,
  Moon,
  Receipt as ReceiptIcon,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Users2,
  XCircle,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";

import { ComingSoonGate } from "@/components/coming-soon-gate";
import { useReferralControl } from "@/hooks/use-referral-control";
import { ReferralPanel } from "@/components/referral-panel";
import { ReadingRewardCard } from "@/components/reading-reward-card";
import { RequireAuthClient } from "@/components/require-auth-client";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { buildSeoHead, buildBreadcrumbSchema, JsonLd } from "@/lib/seo-metadata";
import { WithdrawalPanel, type WithdrawalPrefill } from "@/components/withdrawal-panel";
import { RewardFramesSection } from "@/components/frames/RewardFramesSection";
import { RewardCatalogSection } from "@/components/rewards/RewardCatalogSection";
import { CertificatesSection } from "@/components/certificates/CertificatesSection";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/use-auth";
import { useCosmetics } from "@/hooks/use-cosmetics";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useFrames } from "@/hooks/use-frames";
import { usePerks } from "@/hooks/use-perks";
import { useRedemptions } from "@/hooks/use-redemptions";
import { useReadingTime } from "@/hooks/use-reading-time";
import { useRewardsCatalog } from "@/hooks/use-rewards-catalog";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { useWallet } from "@/hooks/use-wallet";
import { useWithdrawals } from "@/hooks/use-withdrawals";
import { glowFromRewardTitle, type GlowTheme } from "@/lib/cosmetics-store";
import { getFrameById } from "@/lib/frame-data";
import { useFramesCatalog } from "@/hooks/use-frames-catalog";
import { useCertificatesCatalog, useEvaluatedCertificates } from "@/hooks/use-certificates-catalog";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { resolveMediaUrl } from "@/lib/media-store";
import { adFreeDaysFromTitle, kindMeta, kindOf, type Kind } from "@/lib/reward-kind";
import {
  calcExamPassXp,
  calcXpToEtb,
  calcXpToUsdt,
  DEFAULT_XP_TIERS,
  RANK_TINT_STYLES,
  type BadgeIconKey,
  type ManagedBadgeConfig,
  type RewardRankTier,
  type RewardSectionKey,
} from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

// ─── Rank / level system (driven dynamically by Admin → Rewards) ─────────────
function getRank(xp: number, tiers: RewardRankTier[] = DEFAULT_XP_TIERS) {
  const sorted = [...(tiers.length > 0 ? tiers : DEFAULT_XP_TIERS)].sort(
    (a, b) => a.minXp - b.minXp,
  );
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (xp >= sorted[i].minXp) {
      const style = RANK_TINT_STYLES[sorted[i].tint] ?? RANK_TINT_STYLES.slate;
      return {
        tier: { ...sorted[i], min: sorted[i].minXp, color: style.color, bg: style.bg },
        next: sorted[i + 1] ? { ...sorted[i + 1], min: sorted[i + 1].minXp } : null,
      };
    }
  }
  const firstStyle = RANK_TINT_STYLES[sorted[0].tint] ?? RANK_TINT_STYLES.slate;
  return {
    tier: { ...sorted[0], min: sorted[0].minXp, color: firstStyle.color, bg: firstStyle.bg },
    next: sorted[1] ? { ...sorted[1], min: sorted[1].minXp } : null,
  };
}

const BADGE_ICON_MAP: Record<BadgeIconKey, { icon: LucideIcon; chip: string }> = {
  footprints: { icon: Footprints, chip: "bg-blue-50 text-blue-600" },
  flame: { icon: Flame, chip: "bg-orange-50 text-orange-500" },
  moon: { icon: Moon, chip: "bg-violet-50 text-violet-600" },
  award: { icon: Award, chip: "bg-amber-50 text-brand-gold" },
  eye: { icon: Eye, chip: "bg-teal-50 text-teal-600" },
  book: { icon: BookOpen, chip: "bg-emerald-50 text-emerald-600" },
  trophy: { icon: Trophy, chip: "bg-amber-50 text-amber-600" },
  sparkles: { icon: Sparkles, chip: "bg-sky-50 text-sky-600" },
  zap: { icon: Zap, chip: "bg-yellow-50 text-amber-600" },
  shield: { icon: ShieldCheck, chip: "bg-emerald-50 text-emerald-700" },
  star: { icon: Star, chip: "bg-amber-50 text-amber-500" },
  target: { icon: Target, chip: "bg-rose-50 text-rose-600" },
};

// XP source categories — a validated 4-color categorical set (dataviz skill:
// scripts/validate_palette.js, light mode, all checks pass; contrast WARN on
// two steps is mitigated by never using them as text, only dots + fills paired
// with slate-ink labels).
const XP_SOURCES = [
  { key: "library" as const, label: "Reading", hex: "#2a78d6" },
  { key: "exam" as const, label: "Exams", hex: "#eda100" },
  { key: "referral" as const, label: "Referrals", hex: "#1baf7a" },
  { key: "base" as const, label: "Bonuses", hex: "#4a3aa7" },
];

// ─── Badge metadata ────────────────────────────────────────────────────────────
const badgeMeta: Record<
  string,
  { icon: LucideIcon; chip: string; desc: string; threshold: string }
> = {
  "First Steps": {
    icon: Footprints,
    chip: "bg-blue-50 text-blue-600",
    desc: "Complete your first mock exam",
    threshold: "1 exam completed",
  },
  "7-Day Streak": {
    icon: Flame,
    chip: "bg-orange-50 text-orange-500",
    desc: "Study every day for 7 consecutive days",
    threshold: "7-day reading streak",
  },
  "Night Owl": {
    icon: Moon,
    chip: "bg-violet-50 text-violet-600",
    desc: "Log at least 3 late-night study sessions",
    threshold: "3 sessions past midnight",
  },
  "Exam Ace": {
    icon: Award,
    chip: "bg-amber-50 text-brand-gold",
    desc: "Score 90% or above on any mock exam",
    threshold: "One 90%+ exam score",
  },
  "Eagle Eye": {
    icon: Eye,
    chip: "bg-teal-50 text-teal-600",
    desc: "Read 5 full chapters without skipping",
    threshold: "5 chapters in one sitting",
  },
  "Marathon Reader": {
    icon: BookOpen,
    chip: "bg-emerald-50 text-emerald-600",
    desc: "Complete 10 hours of verified reading time",
    threshold: "10 verified reading hours",
  },
};

// ─── Route ────────────────────────────────────────────────────────────────────
type Section =
  | "overview"
  | "certificates"
  | "frames"
  | "catalog"
  | "referrals"
  | "withdraw"
  | "badges"
  | "history";

export const Route = createFileRoute("/rewards/")({
  head: () =>
    buildSeoHead({
      title: "Student Cash Rewards & Bank Withdrawals — Study2Earn",
      description:
        "Convert your study XP into real ETB cash withdrawable to Telebirr, CBE, Awash, Dashen, or Binance USDT. Track academic badges and achievements.",
      path: "/rewards",
      keywords:
        "telebirr student payout, cbe student cash rewards, earn money studying ethiopia, study2earn withdrawal, ethiopian university student cash",
    }),
  component: RewardsPage,
});

const VALID_SECTIONS: Section[] = [
  "overview",
  "certificates",
  "frames",
  "catalog",
  "referrals",
  "withdraw",
  "badges",
  "history",
];

function RewardsPage() {
  const currentPath = useRouterState({
    select: (s) => `${s.location.pathname}${s.location.searchStr || ""}`,
  });

  return (
    <ComingSoonGate pageKey="rewards">
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
        <JsonLd
          data={buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Rewards & Treasury", path: "/rewards" },
          ])}
        />
        <SiteHeader />
        <RequireAuthClient redirectTo={currentPath || "/rewards"}>
          <RewardsContent />
        </RequireAuthClient>
        <SiteFooter />
      </div>
    </ComingSoonGate>
  );
}

function RewardsContent() {
  const navigate = useNavigate();
  const queryTab = useRouterState({
    select: (s) => {
      const q = s.location.search as Record<string, string | undefined> | undefined;
      return (q?.tab ?? q?.section) as Section | undefined;
    },
  });
  const queryCert = useRouterState({
    select: (s) => (s.location.search as Record<string, string | undefined> | undefined)?.cert,
  });

  const validQueryTab = queryTab && VALID_SECTIONS.includes(queryTab) ? queryTab : undefined;
  const initialTab: Section = validQueryTab ?? (queryCert ? "certificates" : "overview");
  const { user } = useAuth();
  const referral = useReferralControl();
  const wallet = useWallet();
  const reading = useReadingTime();
  const { getRecentAttempts } = useExamProgress();
  const catalog = useRewardsCatalog();
  const { records = [], redeem, redemptionCount = 0 } = useRedemptions();
  const { myRequests = [] } = useWithdrawals();
  const {
    owned: ownedGlows = [],
    active: activeGlow = null,
    unlock: unlockGlow,
    setActive: setActiveGlow,
  } = useCosmetics();
  const { adFreeUntil = null, adFreeActive = false, extendAdFree } = usePerks();
  const frames = useFrames();

  const [section, setSectionState] = useState<Section>(initialTab);
  const [withdrawPrefill, setWithdrawPrefill] = useState<WithdrawalPrefill | null>(null);
  const [vipDialogReward, setVipDialogReward] = useState<{
    id: string;
    title: string;
    xp: number;
    tag: string;
  } | null>(null);
  const [confirmReward, setConfirmReward] = useState<{
    id: string;
    title: string;
    xp: number;
    tag: string;
    kind: "theme" | "adfree" | "frame";
  } | null>(null);

  useEffect(() => {
    if (validQueryTab && validQueryTab !== section) {
      setSectionState(validQueryTab);
    }
  }, [validQueryTab, section]);

  const setSection = (next: Section) => {
    setSectionState(next);
    void navigate({
      to: "/rewards",
      search: ((prev: Record<string, unknown>) => ({ ...prev, tab: next })) as never,
      replace: true,
    });
  };

  const { config: rewardsControl } = useRewardsControl();
  const xpPerEtb = rewardsControl.xpPerEtb;
  const minWithdrawalEtb = rewardsControl.minWithdrawalEtb;
  const toEtb = (xp: number) => calcXpToEtb(xp, rewardsControl);
  const toUsdt = (xp: number) => calcXpToUsdt(xp, rewardsControl);

  const { activeFrames = [] } = useFramesCatalog();
  const { globalEnabled: certificatesGlobalEnabled = true } = useCertificatesCatalog();
  const {
    evaluatedCertificates,
    total: certTotal,
    claimedCount: certClaimedCount,
    readyToClaimCount: certReadyCount,
  } = useEvaluatedCertificates();
  const unclaimedCertXp = evaluatedCertificates
    .filter((c) => !c.claimed)
    .reduce((sum, c) => sum + c.template.rewardXp, 0);
  const featuredCerts = evaluatedCertificates.slice(0, 3);

  // Equipped frame & Initials
  const equippedFrame = frames?.equipped ? (getFrameById(frames.equipped) ?? null) : null;
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "ST";

  // Dynamic Badges based on real student performance
  const recentAttempts =
    typeof getRecentAttempts === "function" ? (getRecentAttempts(100) ?? []) : [];
  const bestExamScore =
    recentAttempts.length > 0
      ? Math.max(0, ...recentAttempts.map((a) => (typeof a?.score === "number" ? a.score : 0)))
      : 0;
  const lateNightAttempts = recentAttempts.filter((a) => {
    if (!a?.date) return false;
    const d = new Date(a.date);
    const hour = d.getHours();
    return !isNaN(hour) && hour >= 0 && hour < 5;
  }).length;
  const streakDays = reading?.streakDays ?? 0;
  const totalSeconds = reading?.totalSeconds ?? 0;
  const examStats = wallet?.examStats ?? {
    completed: 0,
    totalAttempts: 0,
    totalXp: 0,
    total: 0,
    percent: 0,
  };

  const dynamicBadges = rewardsControl.badges
    .filter((b) => b.enabled)
    .map((cfg: ManagedBadgeConfig) => {
      const target = Math.max(1, cfg.target);
      switch (cfg.metric) {
        case "attempts": {
          const earned = (examStats.totalAttempts ?? 0) >= target || (user?.xp ?? 0) > 0;
          return {
            ...cfg,
            earned,
            pct: earned ? 100 : 0,
            current:
              (examStats.totalAttempts ?? 0) >= 1
                ? `${examStats.totalAttempts} mock exam${examStats.totalAttempts === 1 ? "" : "s"} completed`
                : cfg.thresholdLabel,
          };
        }
        case "streak": {
          const earned = streakDays >= target;
          return {
            ...cfg,
            earned,
            pct: Math.min(100, Math.round((streakDays / target) * 100)),
            current: `${streakDays} of ${target} study streak days logged`,
          };
        }
        case "late-night": {
          const earned = lateNightAttempts >= target;
          return {
            ...cfg,
            earned,
            pct: Math.min(100, Math.round((lateNightAttempts / target) * 100)),
            current: `${lateNightAttempts} of ${target} late-night study sessions logged`,
          };
        }
        case "best-score": {
          const earned = bestExamScore >= target;
          return {
            ...cfg,
            earned,
            pct: Math.min(100, Math.round((bestExamScore / target) * 100)),
            current:
              bestExamScore > 0
                ? `Best score: ${bestExamScore}% — need ${target}%+`
                : `Best score: 0% — need ${target}%+`,
          };
        }
        case "exams-passed": {
          const done = examStats.completed ?? 0;
          return {
            ...cfg,
            earned: done >= target,
            pct: Math.min(100, Math.round((done / target) * 100)),
            current: `${done} of ${target} courses completed`,
          };
        }
        case "reading-hours": {
          const hoursRead = totalSeconds / 3600;
          return {
            ...cfg,
            earned: hoursRead >= target,
            pct: Math.min(100, Math.round((hoursRead / target) * 100)),
            current: `${hoursRead.toFixed(1)} of ${target} verified reading hours`,
          };
        }
        case "lifetime-xp":
        default: {
          const earned = wallet.lifetimeEarned >= target;
          return {
            ...cfg,
            earned,
            pct: Math.min(100, Math.round((wallet.lifetimeEarned / target) * 100)),
            current: `${wallet.lifetimeEarned.toLocaleString()} of ${target.toLocaleString()} lifetime XP`,
          };
        }
      }
    });

  const earnedBadges = dynamicBadges.filter((b) => b.earned).length;
  const nextBadge = dynamicBadges.find((b) => !b.earned);

  // Derived rank & balance
  const { tier, next } = getRank(wallet.lifetimeEarned, rewardsControl.xpTiers);
  const rankPct = next
    ? Math.min(
        100,
        Math.round(((wallet.lifetimeEarned - tier.min) / Math.max(1, next.min - tier.min)) * 100),
      )
    : 100;
  const xpToNext = next ? next.min - wallet.lifetimeEarned : 0;

  const MIN_XP = minWithdrawalEtb * xpPerEtb;
  const wdPct = MIN_XP > 0 ? Math.min(100, Math.round((wallet.balance / MIN_XP) * 100)) : 100;
  const xpNeeded = Math.max(0, MIN_XP - wallet.balance);

  // Owned if this browser unlocked it, or the server has a purchase for it (made on another device).
  const bought = (...titles: string[]) =>
    records.some((r) => titles.some((t) => t.toLowerCase() === r.title.toLowerCase()));
  const isThemeOwned = (title: string) =>
    ownedGlows.includes(glowFromRewardTitle(title)) || bought(title);
  const unlockableCount = catalog.filter((r) => {
    const kind = kindOf(r.tag, r.title);
    if (kind === "theme") {
      return !isThemeOwned(r.title) && wallet.balance >= r.xp;
    }
    return wallet.balance >= r.xp;
  }).length;

  const sourceBreakdown = XP_SOURCES.map((s) => ({
    ...s,
    xp:
      s.key === "library"
        ? wallet.libraryXp
        : s.key === "exam"
          ? wallet.examXp
          : s.key === "referral"
            ? wallet.referralXp
            : wallet.baseXp,
  })).filter((s) => s.xp > 0);

  // Unified feed: instant cosmetic redemptions + real cash withdrawal requests,
  // newest first. This is the one place a user (and admin, on their side) can
  // see the true state of everything ever redeemed.
  const activity = [
    ...records.map((r) => ({
      id: r.id,
      title: r.title,
      xp: r.xp,
      date: r.redeemedAt,
      kind: kindOf(r.tag, r.title),
      status: "delivered" as const,
      adminNote: undefined as string | undefined,
    })),
    ...myRequests.map((w) => ({
      id: w.id,
      title: w.method === "usdt" ? `${w.amountUsdt} USDT Payout` : `${w.amountEtb} ETB Cash Payout`,
      xp: w.xpDeducted,
      date: w.requestedAt,
      kind: (w.method === "usdt" ? "usdt" : "etb") as Kind,
      status: w.status,
      adminNote: w.adminNote,
    })),
  ].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));

  const viewReceipt = (redemptionId: string) => ({
    label: "View receipt",
    onClick: () => navigate({ to: "/rewards/claim/$redemptionId", params: { redemptionId } }),
  });

  const handleRedeemTheme = async (reward: {
    id?: string;
    title: string;
    xp: number;
    tag: string;
  }) => {
    const theme = glowFromRewardTitle(reward.title);
    if (isThemeOwned(reward.title)) {
      unlockGlow(theme);
      setActiveGlow(theme);
      toast.success(`${reward.title} equipped`);
      return;
    }
    const result = await redeem({ itemId: reward.id || reward.title });
    if (!result.ok && result.code !== "already_redeemed") {
      toast.error(result.error);
      return;
    }
    unlockGlow(theme);
    setActiveGlow(theme); // Equip immediately upon unlock!
    toast.success(`${reward.title} unlocked & equipped!`, {
      description: "Now glowing on your avatar — check the header or your profile.",
      action: result.ok ? viewReceipt(result.record.id) : undefined,
    });
  };

  const handleRedeemFrame = async (reward: {
    id?: string;
    title: string;
    xp: number;
    tag: string;
  }) => {
    const matchedFrame = activeFrames.find(
      (f) =>
        reward.title.toLowerCase().includes(f.name.toLowerCase()) ||
        f.name.toLowerCase().includes(reward.title.toLowerCase()) ||
        reward.title.toLowerCase().includes(f.id.toLowerCase()),
    );

    if (
      matchedFrame &&
      (frames.isOwned(matchedFrame.id) || bought(reward.title, matchedFrame.name))
    ) {
      frames.unlock(matchedFrame.id);
      frames.equip(matchedFrame.id);
      toast.success(`${matchedFrame.name} equipped!`);
      return;
    }

    const result = await redeem({ itemId: reward.id || reward.title });
    if (!result.ok && result.code !== "already_redeemed") {
      toast.error(result.error);
      return;
    }

    if (matchedFrame) {
      frames.unlock(matchedFrame.id);
      frames.equip(matchedFrame.id);
    }

    toast.success(`${reward.title} unlocked & equipped!`, {
      description: "Now active on your avatar across the platform.",
      action: result.ok ? viewReceipt(result.record.id) : undefined,
    });
  };

  const handleRedeemPayout = (reward: { id?: string; title: string; xp: number; tag: string }) => {
    if (wallet.balance < reward.xp) {
      toast.error("Not enough XP");
      return;
    }
    const kind = kindOf(reward.tag, reward.title);
    setWithdrawPrefill(
      kind === "usdt"
        ? { method: "usdt", amountUsdt: toUsdt(reward.xp) }
        : { method: "bank", amountEtb: toEtb(reward.xp) },
    );
    toast.info(`Pre-filled ${reward.title}`, {
      description: "Specify your payout account and submit for admin review.",
    });
    setSection("withdraw");
  };

  const handleRedeemPerk = async (reward: {
    id?: string;
    title: string;
    xp: number;
    tag: string;
  }) => {
    const wasActive = adFreeActive;
    const result = await redeem({ itemId: reward.id || reward.title });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const days = adFreeDaysFromTitle(reward.title);
    extendAdFree(days);
    toast.success(`${reward.title} activated!`, {
      description: wasActive
        ? `+${days} days stacked on top of your remaining time.`
        : `Ads are off across the site for the next ${days} days.`,
      action: viewReceipt(result.record.id),
    });
  };

  const handleRedeem = (reward: { id: string; title: string; xp: number; tag: string }) => {
    const kind = kindOf(reward.tag, reward.title);
    if (kind === "theme") {
      const isCustomTheme =
        reward.title.toLowerCase().includes("custom") || reward.title.toLowerCase().includes("vip");
      if (isCustomTheme) {
        setVipDialogReward(reward);
        return;
      }

      if (isThemeOwned(reward.title)) {
        void handleRedeemTheme(reward);
        return;
      }
      setConfirmReward({ ...reward, kind: "theme" });
    } else if (kind === "frame") {
      const matchedFrame = activeFrames.find(
        (f) =>
          reward.title.toLowerCase().includes(f.name.toLowerCase()) ||
          f.name.toLowerCase().includes(reward.title.toLowerCase()) ||
          reward.title.toLowerCase().includes(f.id.toLowerCase()),
      );

      if (
        matchedFrame &&
        (frames.isOwned(matchedFrame.id) || bought(reward.title, matchedFrame.name))
      ) {
        frames.unlock(matchedFrame.id);
        frames.equip(matchedFrame.id);
        toast.success(`${matchedFrame.name} equipped!`);
        return;
      }
      setConfirmReward({ ...reward, kind: "frame" });
    } else if (kind === "adfree") {
      setConfirmReward({ ...reward, kind: "adfree" });
    } else {
      handleRedeemPayout(reward);
    }
  };

  const confirmSpend = () => {
    if (!confirmReward) return;
    if (confirmReward.kind === "theme") void handleRedeemTheme(confirmReward);
    else if (confirmReward.kind === "frame") void handleRedeemFrame(confirmReward);
    else void handleRedeemPerk(confirmReward);
    setConfirmReward(null);
  };

  const ALL_NAV: { id: Section; label: string; icon: LucideIcon; badge?: string }[] = [
    { id: "overview", label: "Overview", icon: Coins },
    {
      id: "certificates",
      label: "Certificates",
      icon: GraduationCap,
      badge: !certificatesGlobalEnabled
        ? "Paused"
        : certReadyCount > 0
          ? `${certReadyCount} Ready`
          : `${certClaimedCount}/${certTotal}`,
    },
    {
      id: "frames",
      label: "Frames",
      icon: Layers,
      badge: `${frames.owned.length}/${activeFrames.length}`,
    },
    {
      id: "catalog",
      label: "Redeem",
      icon: Gift,
      badge: unlockableCount > 0 ? String(unlockableCount) : undefined,
    },
    { id: "referrals", label: "Referrals", icon: Users2 },
    { id: "withdraw", label: "Withdraw", icon: Landmark },
    {
      id: "badges",
      label: "Badges",
      icon: Award,
      badge: `${earnedBadges}/${dynamicBadges.length}`,
    },
    {
      id: "history",
      label: "History",
      icon: ReceiptIcon,
      badge: activity.length > 0 ? String(activity.length) : undefined,
    },
  ];

  const NAV = ALL_NAV.filter(
    (n) => n.id === "overview" || rewardsControl.sections[n.id as RewardSectionKey] !== false,
  );
  const isSectionEnabled =
    section === "overview" || rewardsControl.sections[section as RewardSectionKey] !== false;

  if (!rewardsControl.hubEnabled) {
    return (
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-3xl border border-amber-200/90 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-8 text-center shadow-lg space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
            <Lock className="size-6" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-950/70 px-3 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              Rewards Hub Maintenance
            </span>
            <h1 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
              {rewardsControl.heroTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {rewardsControl.pausedMessage}
            </p>
          </div>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            <Button asChild variant="outline" className="rounded-xl">
              <Link to="/library">Study in Library</Link>
            </Button>
            <Button asChild className="rounded-xl bg-brand-navy text-white hover:bg-brand-navy/90">
              <Link to="/exams">Practice Mock Exams</Link>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Executive Fintech Treasury Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 dark:border-sky-800/70 bg-sky-50/80 dark:bg-sky-950/60 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                <Sparkles className="size-3 text-sky-600 dark:text-sky-400" />
                {rewardsControl.eyebrowLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Rate: {xpPerEtb} XP = 1.00 ETB
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/90 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                <span className="size-1.5 rounded-full bg-blue-500" />
                Min Cashout: {minWithdrawalEtb} ETB ({MIN_XP.toLocaleString()} XP)
              </span>
            </div>
            <h1 className="font-serif text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {rewardsControl.heroTitle}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {rewardsControl.heroDescription}
            </p>
          </div>

          {/* Scholar Profile & Wealth Pill */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-2.5 pr-4 shadow-xs">
            <ProfileFrameAvatar
              initials={initials}
              avatarUrl={resolveMediaUrl(user?.avatarUrl)}
              frameId={equippedFrame?.id}
              size="xs"
              equipped={!!equippedFrame}
            />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-tight",
                    tier.bg,
                    tier.color,
                  )}
                >
                  <Trophy className="size-2.5" />
                  {tier.name}
                </span>
                <span className="text-xs font-bold tabular-nums text-slate-900">
                  {wallet.balance.toLocaleString()} XP
                </span>
              </div>
              <span className="text-[11px] font-medium text-slate-400 truncate max-w-[170px]">
                {user?.name ?? "Student"} ·{" "}
                <span className="font-semibold text-emerald-600">
                  ≈ {toEtb(wallet.balance)} ETB
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Mobile section tabs */}
        <div className="mb-6 -mx-4 overflow-x-auto px-4 lg:hidden scrollbar-none touch-scroll">
          <div className="flex gap-2 border-b border-slate-200 pb-3">
            {NAV.map((n) => {
              const Icon = n.icon;
              const active = section === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSection(n.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all shadow-xs",
                    active
                      ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-sky-50 dark:hover:bg-slate-800",
                  )}
                >
                  <Icon className="size-3.5" />
                  {n.label}
                  {n.badge && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                        active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600",
                      )}
                    >
                      {n.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:grid lg:grid-cols-[230px_1fr] lg:items-start lg:gap-8">
          {/* Desktop sidebar */}
          <aside className="hidden lg:block">
            <nav className="sticky top-24 space-y-1.5 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs">
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Treasury Navigation
              </div>
              {NAV.map((n) => {
                const Icon = n.icon;
                const active = section === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setSection(n.id)}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all duration-150 cursor-pointer",
                      active
                        ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/20"
                        : "text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800/60 hover:text-sky-900 dark:hover:text-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex size-7 items-center justify-center rounded-lg transition-colors",
                        active
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-500 group-hover:bg-slate-200/80 group-hover:text-slate-900",
                      )}
                    >
                      <Icon className="size-3.5 shrink-0" />
                    </div>
                    <span className="flex-1 text-left">{n.label}</span>
                    {n.badge && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold tracking-tight",
                          active
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-600 group-hover:bg-slate-200",
                        )}
                      >
                        {n.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="mt-4 pt-3 border-t border-slate-100 px-2.5">
                <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                  <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
                  <span>{rewardsControl.payoutNotice}</span>
                </div>
              </div>
            </nav>
          </aside>

          {/* Content */}
          <div className="min-w-0">
            {!isSectionEnabled && (
              <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center shadow-xs space-y-3">
                <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500">
                  <Lock className="size-5" />
                </div>
                <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                  Section Temporarily Unavailable
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  This rewards section has been paused by an administrator. Check back soon or
                  explore other active sections from your Treasury Overview.
                </p>
                <Button
                  type="button"
                  onClick={() => setSection("overview")}
                  className="rounded-xl bg-brand-navy text-white hover:bg-brand-navy/90"
                >
                  Return to Overview
                </Button>
              </div>
            )}

            {/* ─────────── OVERVIEW ─────────── */}
            {isSectionEnabled && section === "overview" && (
              <div className="space-y-6 animate-in fade-in-0 duration-300">
                {/* Grand Treasury Balance Card (White-Blue / Midnight) */}
                <div className="relative overflow-hidden rounded-3xl border border-sky-200/90 dark:border-slate-800/90 bg-gradient-to-br from-white via-sky-50/95 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] text-slate-900 dark:text-white p-6 sm:p-8 shadow-lg shadow-sky-900/5">
                  {/* Subtle ambient lighting effects */}
                  <div className="pointer-events-none absolute -right-20 -top-20 size-80 rounded-full bg-sky-300/25 dark:bg-sky-400/12 blur-3xl" />
                  <div className="pointer-events-none absolute -left-20 -bottom-20 size-80 rounded-full bg-blue-300/20 dark:bg-blue-500/15 blur-3xl" />

                  <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-start">
                    {/* Left balance block */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/80 dark:border-sky-400/30 bg-white/90 dark:bg-sky-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                          <Coins className="size-3" /> Spendable Scholar Capital
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          <ShieldCheck className="size-3 text-emerald-500 dark:text-emerald-400" />{" "}
                          Liquid &amp; Protected
                        </span>
                      </div>

                      <div className="pt-1 flex items-baseline gap-3">
                        <span className="font-serif text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
                          {wallet.balance.toLocaleString()}
                        </span>
                        <span className="text-xl font-bold text-sky-600 dark:text-sky-400 tracking-wide">
                          XP
                        </span>
                      </div>

                      {/* Currency conversion chips */}
                      <div className="flex flex-wrap items-center gap-2.5 pt-1 text-sm">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-white/10 border border-emerald-200 dark:border-transparent px-3 py-1 font-semibold text-emerald-700 dark:text-emerald-300 backdrop-blur-xs">
                          <span className="size-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                          ≈ {toEtb(wallet.balance)} ETB
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          (≈ ${toUsdt(wallet.balance)} USDT)
                        </span>
                        <span className="text-slate-300 dark:text-slate-500">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Rate:{" "}
                          <span className="text-slate-700 dark:text-slate-300 font-medium">
                            {xpPerEtb} XP = 1.00 ETB
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Quick Action CTA Buttons */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSection("withdraw")}
                        className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:brightness-110 transition-all active:scale-[0.98] cursor-pointer"
                      >
                        <Landmark className="size-4" />
                        Withdraw ETB
                        <ArrowUpRight className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection("catalog")}
                        className="flex items-center gap-2 rounded-xl border border-sky-200 dark:border-white/20 bg-white dark:bg-white/10 px-4 py-2.5 text-xs font-bold text-sky-900 dark:text-white backdrop-blur-xs hover:bg-sky-50 dark:hover:bg-white/20 transition-all active:scale-[0.98] cursor-pointer"
                      >
                        <Gift className="size-4 text-sky-600 dark:text-pink-300" />
                        Redeem Perks
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection("certificates")}
                        className="flex items-center gap-2 rounded-xl border border-sky-200 dark:border-white/20 bg-white dark:bg-white/10 px-3.5 py-2.5 text-xs font-bold text-sky-900 dark:text-white backdrop-blur-xs hover:bg-sky-50 dark:hover:bg-white/20 transition-all active:scale-[0.98] cursor-pointer"
                        title="Study certificates"
                      >
                        <GraduationCap className="size-4 text-emerald-600 dark:text-emerald-300" />
                        Certificates
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection("frames")}
                        className="flex items-center gap-2 rounded-xl border border-sky-200 dark:border-white/20 bg-white dark:bg-white/10 px-3.5 py-2.5 text-xs font-bold text-sky-900 dark:text-white backdrop-blur-xs hover:bg-sky-50 dark:hover:bg-white/20 transition-all active:scale-[0.98] cursor-pointer"
                        title="Profile Frames Studio"
                      >
                        <Sparkles className="size-4 text-amber-500 dark:text-amber-300" />
                        Frames
                      </button>
                    </div>
                  </div>

                  {/* Segmented XP breakdown bar */}
                  {sourceBreakdown.length > 0 && (
                    <div className="relative z-10 mt-6 border-t border-sky-200/70 dark:border-white/10 pt-5">
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 font-medium">
                        <span>Earnings Portfolio Distribution</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Lifetime: {wallet.lifetimeEarned.toLocaleString()} XP
                        </span>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-sky-100 dark:bg-white/10 p-0.5">
                        {sourceBreakdown.map((s) => (
                          <div
                            key={s.key}
                            className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300"
                            style={{
                              width: `${Math.max(3, (s.xp / Math.max(1, wallet.lifetimeEarned)) * 100)}%`,
                              backgroundColor: s.hex,
                              marginRight: 2,
                            }}
                            title={`${s.label}: ${s.xp.toLocaleString()} XP`}
                          />
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                        {sourceBreakdown.map((s) => {
                          const pct = Math.round((s.xp / Math.max(1, wallet.lifetimeEarned)) * 100);
                          return (
                            <div key={s.key} className="flex items-center gap-2 text-xs">
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: s.hex }}
                              />
                              <span className="text-slate-500 dark:text-slate-400">{s.label}:</span>
                              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {s.xp.toLocaleString()} XP
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                ({pct}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Rank milestone progress */}
                  {next && (
                    <div className="relative z-10 mt-5 border-t border-sky-200/70 dark:border-white/10 pt-4">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                          <Trophy className="size-3.5 text-sky-600 dark:text-sky-400" />
                          Tier {tier.name} Earner
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          <span className="text-sky-700 dark:text-sky-300 font-bold">
                            {xpToNext.toLocaleString()} XP
                          </span>{" "}
                          until {next.name}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100 dark:bg-white/10">
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all duration-500 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(5, rankPct))}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 4 Core Fintech Stat Tiles */}
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                  {[
                    {
                      label: "Lifetime Earned",
                      value: `${wallet.lifetimeEarned.toLocaleString()} XP`,
                      sub: `≈ ${toEtb(wallet.lifetimeEarned)} ETB all-time`,
                      icon: TrendingUp,
                      color: "text-blue-600 bg-blue-50 border-blue-100",
                    },
                    {
                      label: "Claims Delivered",
                      value: String(redemptionCount),
                      sub: "Rewards disbursed",
                      icon: Gift,
                      color: "text-amber-600 bg-amber-50 border-amber-100",
                    },
                    {
                      label: "Badges Mastered",
                      value: `${earnedBadges} / ${dynamicBadges.length}`,
                      sub: `${Math.round((earnedBadges / Math.max(1, dynamicBadges.length)) * 100)}% achievements`,
                      icon: Award,
                      color: "text-purple-600 bg-purple-50 border-purple-100",
                    },
                    {
                      label: "Pending in Escrow",
                      value: `${wallet.pendingXp.toLocaleString()} XP`,
                      sub: "In verification stage",
                      icon: Landmark,
                      color: "text-emerald-600 bg-emerald-50 border-emerald-100",
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="group relative rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs transition hover:border-slate-300 hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          {s.label}
                        </span>
                        <div
                          className={cn(
                            "flex size-8 items-center justify-center rounded-xl border",
                            s.color,
                          )}
                        >
                          <s.icon className="size-4" />
                        </div>
                      </div>
                      <p className="mt-2 text-xl sm:text-2xl font-bold tabular-nums text-slate-900">
                        {s.value}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 font-medium">{s.sub}</p>
                    </div>
                  ))}
                </div>

                {/* Withdrawal Readiness Banner */}
                <div
                  className={cn(
                    "relative overflow-hidden rounded-2xl border p-5 sm:p-6 shadow-xs transition-all",
                    wdPct >= 100
                      ? "border-emerald-300 dark:border-emerald-500/40 bg-gradient-to-br from-emerald-50/90 via-emerald-50/40 to-white dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-950"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900",
                  )}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex-1 min-w-[240px]">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-xl",
                            wdPct >= 100
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-slate-100 text-slate-500",
                          )}
                        >
                          <Landmark className="size-4.5" />
                        </div>
                        <div>
                          <p className="text-base font-bold text-slate-900">
                            {wdPct >= 100
                              ? `🎉 Withdrawal Target Met · ${toEtb(wallet.balance)} ETB Ready`
                              : `Cashout Milestone: ${xpNeeded.toLocaleString()} XP Remaining`}
                          </p>
                          <p className="text-xs text-slate-500">
                            {wdPct >= 100
                              ? "Your balance exceeds the minimum threshold. Disburse immediately to Telebirr, CBE Birr, or Bank Transfer."
                              : `Minimum cashout threshold is ${minWithdrawalEtb} ETB (${MIN_XP.toLocaleString()} XP). Read or take exams to unlock.`}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5 max-w-md">
                        <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5 font-medium">
                          <span>{wallet.balance.toLocaleString()} XP earned</span>
                          <span className="font-bold text-slate-700">
                            {Math.round(wdPct)}% reached
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-500",
                              wdPct >= 100
                                ? "bg-emerald-500"
                                : "bg-gradient-to-r from-amber-400 to-amber-500",
                            )}
                            style={{ width: `${Math.min(100, Math.max(3, wdPct))}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSection("withdraw")}
                      className={cn(
                        "shrink-0 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-bold transition-all shadow-xs",
                        wdPct >= 100
                          ? "bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.98]"
                          : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                      )}
                    >
                      {wdPct >= 100 ? "Initiate Cashout" : "View Cashout Rules"}
                      <ArrowRight className="size-4" />
                    </button>
                  </div>
                </div>

                {/* Accelerate Your Earnings Action Hub */}
                {rewardsControl.showAccelerateCards && (
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          Accelerate Your Earnings
                        </h3>
                        <p className="text-xs text-slate-500">
                          Verified study methods to rapidly accumulate spendable XP
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        {
                          label: "Curriculum Reading",
                          reward: `+${rewardsControl.readingXpPerBlock} XP / ${rewardsControl.readingBlockMinutes}m`,
                          badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
                          icon: BookOpen,
                          desc: "Academic notes, university exit syllabus & guides",
                          to: "/library" as const,
                        },
                        {
                          label: "Exit Mock Exams",
                          reward: `Up to +${calcExamPassXp(100, rewardsControl)} XP`,
                          badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
                          icon: ClipboardList,
                          desc: "Simulate exit exams under real timed pressure",
                          to: "/exams" as const,
                        },
                        {
                          label: "Campus Referrals",
                          reward: `+${referral.referrerXp} XP / peer`,
                          badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
                          icon: Users2,
                          desc: "Give your ambassador link to university classmates",
                          to: "/rewards" as const,
                          onClick: () => setSection("referrals"),
                        },
                        {
                          label: "AI Study Sets",
                          reward: "Study Practice",
                          badgeColor: "bg-purple-50 text-purple-700 border-purple-200",
                          icon: Zap,
                          desc: "Flashcards, quizzes, AI tutor drills & cheat sheets",
                          to: "/ai-study" as const,
                        },
                      ].map((a) => (
                        <Link
                          key={a.label}
                          to={a.to}
                          onClick={(e) => {
                            if (a.onClick) {
                              e.preventDefault();
                              a.onClick();
                            }
                          }}
                          className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-slate-300 hover:shadow-sm"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <div className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-slate-200/80 transition-colors">
                                <a.icon className="size-4.5" />
                              </div>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                  a.badgeColor,
                                )}
                              >
                                {a.reward}
                              </span>
                            </div>
                            <p className="mt-3 text-sm font-bold text-slate-900 group-hover:text-brand-gold transition-colors">
                              {a.label}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 leading-relaxed">{a.desc}</p>
                          </div>
                          <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-slate-700 group-hover:text-slate-900">
                            Start earning
                            <ChevronRight className="size-3.5 transition group-hover:translate-x-0.5" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Reading milestone */}
                {rewardsControl.showReadingCard && <ReadingRewardCard reading={reading} />}

                {/* Academic Certificates & Honors Embedded Showcase */}
                {rewardsControl.showCertificatesShowcase && (
                  <div className="rounded-3xl border border-sky-200/90 dark:border-slate-800 bg-gradient-to-br from-white via-sky-50/90 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] p-6 shadow-sm">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 dark:border-sky-500/30 bg-white dark:bg-sky-500/15 px-3 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                            <GraduationCap className="size-3.5" />
                            Academic Certificates &amp; Honors
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            {certClaimedCount} / {certTotal} Claimed
                          </span>
                          {certReadyCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 animate-pulse">
                              <Sparkles className="size-3" /> {certReadyCount} Ready to Claim
                            </span>
                          )}
                        </div>
                        <h4 className="font-serif text-lg sm:text-xl font-bold text-slate-900 dark:text-white pt-1">
                          Study &amp; Exam Certificates
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl">
                          Unlock certificates and claim up to{" "}
                          <strong className="text-sky-700 dark:text-sky-300">
                            +{unclaimedCertXp.toLocaleString()} XP
                          </strong>{" "}
                          in bonus rewards directly inside the Rewards Hub.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSection("certificates")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:brightness-110 transition cursor-pointer"
                        >
                          <GraduationCap className="size-4" />
                          <span>Open Certificates Page</span>
                          <ArrowRight className="size-3.5" />
                        </button>
                        <Link
                          to="/certificates"
                          className="inline-flex items-center gap-1 rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-sky-900 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition"
                        >
                          <span>Full View</span>
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </div>
                    </div>

                    {featuredCerts.length > 0 && (
                      <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        {featuredCerts.map((item) => (
                          <button
                            key={item.template.id}
                            type="button"
                            onClick={() => setSection("certificates")}
                            className="group text-left rounded-2xl border border-sky-200/80 dark:border-white/10 bg-white/95 dark:bg-white/[0.05] p-3.5 hover:border-sky-400 dark:hover:border-sky-400/50 transition cursor-pointer shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                                {item.template.tier}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-bold",
                                  item.claimed
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                    : item.unlocked
                                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                                      : "bg-sky-50 dark:bg-slate-800 text-sky-700 dark:text-sky-300",
                                )}
                              >
                                {item.claimed
                                  ? "✓ Claimed"
                                  : item.unlocked
                                    ? `Ready (+${item.template.rewardXp} XP)`
                                    : `${item.percent}%`}
                              </span>
                            </div>
                            <p className="font-serif text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                              {item.template.title}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              {item.metCount}/{item.totalCriteria} requirements met · +
                              {item.template.rewardXp} XP
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Recent Activity Ledger */}
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <ReceiptIcon className="size-4 text-slate-500" />
                      <h4 className="text-sm font-bold text-slate-900">Financial & Perk Ledger</h4>
                      {activity.length > 0 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          {activity.length} records
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection("history")}
                      className="text-xs font-bold text-slate-600 hover:text-slate-900 transition flex items-center gap-1"
                    >
                      View Full Ledger <ArrowRight className="size-3" />
                    </button>
                  </div>

                  {activity.length === 0 ? (
                    <div className="px-5 py-10 text-center">
                      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <Gift className="size-6" />
                      </div>
                      <p className="text-sm font-bold text-slate-800">
                        No redemptions or payouts yet
                      </p>
                      <p className="mt-1 text-xs text-slate-400 max-w-sm mx-auto">
                        Once you withdraw cash or claim VIP profile items, your encrypted
                        transaction ledger will appear here.
                      </p>
                      <button
                        type="button"
                        onClick={() => setSection("catalog")}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
                      >
                        Explore Catalog <ArrowRight className="size-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {activity.slice(0, 4).map((item) => {
                        const meta = kindMeta[item.kind];
                        const Icon = meta.icon;
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/50 transition"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className={cn(
                                  "flex size-9 shrink-0 items-center justify-center rounded-xl",
                                  meta.chip,
                                )}
                              >
                                <Icon className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-slate-900">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-slate-400 font-medium">
                                  {item.date}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-xs font-bold tabular-nums text-slate-700">
                                -{item.xp.toLocaleString()} XP
                              </span>
                              <StatusPill status={item.status} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ─────────── CERTIFICATES ─────────── */}
            {isSectionEnabled && section === "certificates" && (
              <div className="space-y-5 animate-in fade-in-0 duration-300">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-2xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSection("overview")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition cursor-pointer"
                    >
                      <ArrowLeft className="size-3.5" />
                      <span>Rewards Overview</span>
                    </button>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
                      {certClaimedCount} of {certTotal} Certificates Claimed
                    </span>
                  </div>

                  <Link
                    to="/certificates"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition"
                  >
                    <span>Standalone Certificates Page</span>
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                </div>

                <CertificatesSection
                  onNavigateToExams={() => navigate({ to: "/exams" })}
                  initialCertCode={queryCert}
                />
              </div>
            )}

            {/* ─────────── FRAMES ─────────── */}
            {isSectionEnabled && section === "frames" && (
              <RewardFramesSection onEarnXp={() => setSection("overview")} />
            )}

            {/* ─────────── CATALOG ─────────── */}
            {isSectionEnabled && section === "catalog" && (
              <RewardCatalogSection
                catalog={catalog}
                balance={wallet.balance}
                initials={initials}
                avatarUrl={resolveMediaUrl(user?.avatarUrl)}
                equippedFrame={equippedFrame}
                activeFrames={activeFrames}
                ownedFramesCount={frames.owned.length}
                isFrameOwned={frames.isOwned}
                isFrameEquipped={frames.isEquipped}
                ownedGlows={ownedGlows}
                activeGlow={activeGlow}
                adFreeActive={adFreeActive}
                adFreeUntil={adFreeUntil}
                unlockableCount={unlockableCount}
                xpPerEtb={rewardsControl.xpPerEtb}
                etbPerUsdt={rewardsControl.etbPerUsdt}
                payoutTimeLabel={rewardsControl.payoutTimeLabel}
                onRedeem={handleRedeem}
                onUnequipGlow={() => {
                  setActiveGlow(null);
                  toast.info("Avatar glow removed");
                }}
                onOpenFrames={() => setSection("frames")}
                onOpenWithdraw={() => setSection("withdraw")}
                onOpenHistory={() => setSection("history")}
              />
            )}

            {/* ─────────── REFERRALS ─────────── */}
            {isSectionEnabled && section === "referrals" && (
              <div className="animate-in fade-in-0 duration-300">
                <ReferralPanel />
              </div>
            )}

            {/* ─────────── WITHDRAW ─────────── */}
            {isSectionEnabled && section === "withdraw" && (
              <div className="animate-in fade-in-0 duration-300">
                <WithdrawalPanel availableXp={wallet.balance} prefill={withdrawPrefill} />
              </div>
            )}

            {/* ─────────── BADGES ─────────── */}
            {isSectionEnabled && section === "badges" && (
              <div className="animate-in fade-in-0 duration-300 space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Achievement badges</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {earnedBadges} of {dynamicBadges.length} earned · each badge gives a bonus XP
                      award
                    </p>
                  </div>
                </div>

                {/* Overall progress */}
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900">Collection progress</p>
                    <p className="text-xs font-semibold text-brand-gold">
                      {Math.round((earnedBadges / Math.max(1, dynamicBadges.length)) * 100)}%
                      complete
                    </p>
                  </div>
                  <Progress
                    value={(earnedBadges / Math.max(1, dynamicBadges.length)) * 100}
                    className="h-2 [&>div]:bg-brand-gold"
                  />
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Badges award bonus XP — earn all {dynamicBadges.length} for{" "}
                      <span className="font-semibold text-slate-900">
                        +{dynamicBadges.reduce((s, b) => s + b.xpAward, 0).toLocaleString()} XP
                      </span>{" "}
                      total
                    </span>
                    {nextBadge && (
                      <span>
                        Next: <span className="font-semibold text-slate-900">{nextBadge.name}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* "Next to earn" spotlight */}
                {nextBadge &&
                  (() => {
                    const meta =
                      (nextBadge.icon && BADGE_ICON_MAP[nextBadge.icon]) ||
                      badgeMeta[nextBadge.name] ||
                      BADGE_ICON_MAP.award;
                    const Icon = meta.icon;
                    return (
                      <div className="rounded-xl border border-brand-gold/30 bg-brand-gold/5 p-5">
                        <div className="flex items-start gap-4">
                          <div
                            className={cn(
                              "flex size-12 shrink-0 items-center justify-center rounded-xl",
                              meta.chip,
                            )}
                          >
                            <Icon className="size-6" />
                          </div>
                          <div className="flex-1">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-brand-gold mb-1">
                              Next to earn
                            </p>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-semibold text-slate-900">{nextBadge.name}</h3>
                              <span className="flex shrink-0 items-center gap-1 rounded-full bg-brand-gold/10 px-2.5 py-0.5 text-xs font-bold text-brand-gold">
                                +{nextBadge.xpAward} XP
                              </span>
                            </div>
                            <p className="mt-0.5 text-sm text-slate-600">{nextBadge.desc}</p>
                            <div className="mt-3 space-y-1">
                              <div className="flex justify-between text-xs text-slate-500">
                                <span>{nextBadge.current}</span>
                                <span className="font-semibold text-slate-900">
                                  {nextBadge.pct}%
                                </span>
                              </div>
                              <Progress
                                value={nextBadge.pct}
                                className="h-1.5 [&>div]:bg-brand-gold"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {/* Badge grid */}
                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {dynamicBadges.map((b) => {
                    const meta =
                      (b.icon && BADGE_ICON_MAP[b.icon]) ||
                      badgeMeta[b.name] ||
                      BADGE_ICON_MAP.award;
                    const Icon = meta.icon;
                    const isNext = b.name === nextBadge?.name;

                    return (
                      <div
                        key={b.id}
                        className={cn(
                          "flex flex-col rounded-xl border p-4",
                          b.earned
                            ? "border-emerald-200 bg-white"
                            : isNext
                              ? "border-brand-gold/30 bg-white"
                              : "border-slate-200 bg-slate-50",
                        )}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={cn(
                              "flex size-11 shrink-0 items-center justify-center rounded-xl",
                              b.earned || isNext ? meta.chip : "bg-slate-200 text-slate-400",
                            )}
                          >
                            <Icon className="size-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={cn(
                                  "text-sm font-semibold leading-tight",
                                  b.earned ? "text-slate-900" : "text-slate-600",
                                )}
                              >
                                {b.name}
                              </p>
                              {b.earned ? (
                                <span className="shrink-0 flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                  <CheckCircle2 className="size-2.5" />
                                </span>
                              ) : (
                                <Lock className="size-3 shrink-0 text-slate-300 mt-0.5" />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                              {b.desc}
                            </p>
                          </div>
                        </div>

                        <div
                          className={cn(
                            "mt-3 flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs",
                            b.earned
                              ? "bg-brand-gold/8 text-brand-gold"
                              : "bg-slate-100 text-slate-400",
                          )}
                        >
                          <span className="font-medium">
                            {b.earned ? "XP awarded" : "XP reward"}
                          </span>
                          <span className="font-bold">+{b.xpAward} XP</span>
                        </div>

                        {!b.earned && (
                          <div className="mt-2.5 space-y-1">
                            <div className="flex justify-between text-[10px] font-medium text-slate-400">
                              <span>{b.current}</span>
                              <span className="font-semibold text-slate-500">{b.pct}%</span>
                            </div>
                            <Progress
                              value={b.pct}
                              className={cn(
                                "h-1 rounded-full",
                                isNext ? "[&>div]:bg-brand-gold" : "[&>div]:bg-slate-300",
                              )}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ─────────── HISTORY ─────────── */}
            {isSectionEnabled && section === "history" && (
              <div className="animate-in fade-in-0 duration-300 space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Redemption history</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Every glow, ETB payout, and USDT payout you've redeemed
                  </p>
                </div>

                {activity.length > 0 &&
                  (() => {
                    const totalSpent = activity.reduce((s, r) => s + r.xp, 0);
                    const pendingCount = activity.filter(
                      (a) => a.status === "pending" || a.status === "approved",
                    ).length;
                    return (
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          {
                            label: "Total XP spent",
                            value: `${totalSpent.toLocaleString()} XP`,
                            sub: `≈ ${toEtb(totalSpent)} ETB`,
                          },
                          {
                            label: "Items redeemed",
                            value: String(activity.length),
                            sub: "total claims",
                          },
                          {
                            label: "Awaiting admin",
                            value: String(pendingCount),
                            sub: "pending / approved",
                          },
                        ].map((s) => (
                          <div
                            key={s.label}
                            className="rounded-xl border border-slate-200 bg-white p-4"
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {s.label}
                            </p>
                            <p className="mt-1 text-sm font-bold text-slate-900">{s.value}</p>
                            <p className="text-[10px] text-slate-400">{s.sub}</p>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                {activity.length === 0 ? (
                  <div className="rounded-xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
                    <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                      <Gift className="size-7" />
                    </div>
                    <p className="text-lg font-semibold text-slate-900">No redemptions yet</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Head to Redeem to spend your XP on ETB, USDT, a profile glow, or ad-free
                      browsing
                    </p>
                    <button
                      type="button"
                      onClick={() => setSection("catalog")}
                      className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition"
                    >
                      Browse catalog <ArrowRight className="size-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activity.map((item) => {
                      const meta = kindMeta[item.kind];
                      const Icon = meta.icon;
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-start gap-3.5">
                            <div
                              className={cn(
                                "flex size-10 shrink-0 items-center justify-center rounded-lg",
                                meta.chip,
                              )}
                            >
                              <Icon className="size-5" />
                            </div>
                            <div>
                              <div className="mb-0.5 flex items-center gap-2">
                                <span
                                  className={cn(
                                    "text-[10px] font-bold uppercase tracking-wider",
                                    meta.badge,
                                  )}
                                >
                                  {meta.label}
                                </span>
                                <StatusPill status={item.status} />
                              </div>
                              <h3 className="font-semibold text-slate-900">{item.title}</h3>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {item.date}
                                <span className="mx-1 text-slate-300">·</span>
                                <span className="font-semibold text-slate-700">
                                  {item.xp.toLocaleString()} XP
                                </span>
                              </p>
                              {item.adminNote && (
                                <p className="mt-1 rounded bg-red-50 px-2 py-1 text-[11px] text-red-700">
                                  Admin note: {item.adminNote}
                                </p>
                              )}
                            </div>
                          </div>
                          {(item.kind === "theme" ||
                            item.kind === "adfree" ||
                            item.kind === "frame") && (
                            <Link
                              to="/rewards/claim/$redemptionId"
                              params={{ redemptionId: item.id }}
                              className="flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-900 sm:self-center"
                            >
                              <ReceiptIcon className="size-3.5" />
                              View receipt
                            </Link>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirm before an instant, irreversible XP spend (theme unlock / ad-free activation) */}
      <AlertDialog open={!!confirmReward} onOpenChange={(open) => !open && setConfirmReward(null)}>
        <AlertDialogContent>
          {confirmReward &&
            (() => {
              const meta = kindMeta[confirmReward.kind];
              const Icon = meta.icon;
              const balanceAfter = wallet.balance - confirmReward.xp;
              return (
                <>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Confirm redemption</AlertDialogTitle>
                    <AlertDialogDescription>
                      This spends XP immediately and can't be undone — double-check before
                      confirming.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 text-sm">
                    <div className="mb-3 flex items-center gap-3">
                      <div
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-lg",
                          meta.chip,
                        )}
                      >
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-navy dark:text-white">
                          {confirmReward.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{meta.label}</p>
                      </div>
                    </div>
                    <dl className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <dt className="text-slate-600 dark:text-slate-300">XP cost</dt>
                        <dd className="font-semibold text-red-600 dark:text-red-400">
                          −{confirmReward.xp.toLocaleString()} XP
                        </dd>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-1.5">
                        <dt className="text-slate-600 dark:text-slate-300">Balance after</dt>
                        <dd className="font-semibold text-slate-700 dark:text-slate-200">
                          {balanceAfter.toLocaleString()} XP
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      {confirmReward.kind === "theme"
                        ? "Unlocked permanently — yours to equip any time from Redeem."
                        : confirmReward.kind === "frame"
                          ? "Unlocked permanently and equipped to your avatar immediately."
                          : adFreeActive
                            ? `Stacks on top of your current ad-free time instead of replacing it.`
                            : "Ads turn off across the site the moment you confirm."}
                    </p>
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-brand-gold text-[color:var(--accent-foreground,#0f172a)] font-semibold hover:brightness-110"
                      onClick={confirmSpend}
                    >
                      Confirm redemption
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </>
              );
            })()}
        </AlertDialogContent>
      </AlertDialog>

      {/* VIP Themes Selector Dialog */}
      <AlertDialog
        open={!!vipDialogReward}
        onOpenChange={(open) => !open && setVipDialogReward(null)}
      >
        <AlertDialogContent className="max-w-xl">
          {vipDialogReward && (
            <VIPThemesSelector
              cost={vipDialogReward.xp}
              balance={wallet.balance}
              ownedGlows={ownedGlows}
              activeGlow={activeGlow}
              onEquip={(themeId, label) => {
                setActiveGlow(themeId);
                toast.success(`${label} equipped`);
                setVipDialogReward(null);
              }}
              onUnlock={async (themeId, label) => {
                const result = await redeem({ itemId: vipDialogReward.title, label });
                if (!result.ok && result.code !== "already_redeemed") {
                  toast.error(result.error);
                  return;
                }
                unlockGlow(themeId);
                setActiveGlow(themeId);
                toast.success(`${label} unlocked & equipped!`, {
                  description: "Now glowing on your avatar — check the header or your profile.",
                });
                setVipDialogReward(null);
              }}
              onClose={() => setVipDialogReward(null)}
            />
          )}
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function StatusPill({
  status,
}: {
  status: "delivered" | "pending" | "approved" | "rejected" | "paid";
}) {
  const config: Record<typeof status, { label: string; cls: string; icon: LucideIcon }> = {
    delivered: { label: "Delivered", cls: "bg-emerald-50 text-emerald-700", icon: CheckCircle2 },
    pending: { label: "Pending review", cls: "bg-amber-50 text-amber-700", icon: Info },
    approved: { label: "Approved", cls: "bg-blue-50 text-blue-700", icon: CheckCircle2 },
    paid: { label: "Sent", cls: "bg-emerald-50 text-emerald-700", icon: CheckCircle2 },
    rejected: { label: "Rejected", cls: "bg-red-50 text-red-600", icon: XCircle },
  };
  const c = config[status] ?? config.pending;
  const Icon = c.icon;
  return (
    <span
      className={cn(
        "shrink-0 flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
        c.cls,
      )}
    >
      <Icon className="size-2.5" /> {c.label}
    </span>
  );
}

function VIPThemesSelector({
  cost,
  balance,
  ownedGlows,
  activeGlow,
  onEquip,
  onUnlock,
  onClose,
}: {
  cost: number;
  balance: number;
  ownedGlows: string[];
  activeGlow: string | null;
  onEquip: (themeId: GlowTheme, label: string) => void;
  onUnlock: (themeId: GlowTheme, label: string) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "ST";

  const vipThemes: {
    id: GlowTheme;
    label: string;
    ring: string;
    shadow: string;
    dot: string;
    desc: string;
  }[] = [
    {
      id: "cherry",
      label: "Cherry VIP Glow",
      ring: "ring-rose-500/70",
      shadow: "shadow-[0_0_18px_rgba(244,63,94,0.6)]",
      dot: "bg-rose-500",
      desc: "Vibrant and energetic rose aura",
    },
    {
      id: "cosmic",
      label: "Cosmic VIP Glow",
      ring: "ring-fuchsia-500/70",
      shadow: "shadow-[0_0_18px_rgba(217,70,239,0.6)]",
      dot: "bg-fuchsia-500",
      desc: "Galactic magenta star-field glow",
    },
    {
      id: "midnight",
      label: "Midnight VIP Glow",
      ring: "ring-slate-900/80",
      shadow: "shadow-[0_0_18px_rgba(15,23,42,0.85)]",
      dot: "bg-slate-900",
      desc: "Deep mysterious dark-matter shadow",
    },
    {
      id: "cyberpunk",
      label: "Cyberpunk VIP Glow",
      ring: "ring-yellow-400/80",
      shadow: "shadow-[0_0_18px_rgba(234,179,8,0.8)]",
      dot: "bg-yellow-400",
      desc: "Electric high-contrast neon yellow",
    },
    {
      id: "ice",
      label: "Ice VIP Glow",
      ring: "ring-cyan-300/70",
      shadow: "shadow-[0_0_18px_rgba(103,232,249,0.65)]",
      dot: "bg-cyan-300",
      desc: "Frosted crystal light-blue aura",
    },
  ];

  const [selected, setSelected] = useState<GlowTheme>(() => {
    const activeVip = vipThemes.find((t) => t.id === activeGlow);
    if (activeVip) return activeVip.id;
    const ownedVip = vipThemes.find((t) => ownedGlows.includes(t.id));
    return ownedVip ? ownedVip.id : "cherry";
  });

  const selectedTheme = vipThemes.find((t) => t.id === selected)!;
  const isOwned = ownedGlows.includes(selected);
  const isEquipped = activeGlow === selected;
  const canAfford = balance >= cost;

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="font-serif text-brand-navy dark:text-white text-xl">
          Choose VIP Profile Theme
        </AlertDialogTitle>
        <AlertDialogDescription>
          Unlock exclusive VIP glow effects to make your avatar stand out on the leaderboard and
          header.
        </AlertDialogDescription>
      </AlertDialogHeader>

      <div className="my-4 grid gap-6 md:grid-cols-2">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/70 p-6 text-center relative overflow-hidden">
          <p className="z-10 mb-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Selected theme preview
          </p>
          <div className="relative my-2 flex h-28 w-28 items-center justify-center">
            <span
              className={cn(
                "flex size-24 items-center justify-center rounded-full bg-brand-navy text-2xl font-bold text-white ring-8",
                selectedTheme.ring,
                selectedTheme.shadow,
              )}
            >
              {initials}
            </span>
          </div>
          <p className="mt-4 text-sm font-semibold text-brand-navy dark:text-white">
            {selectedTheme.label}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{selectedTheme.desc}</p>
        </div>

        <div className="space-y-2">
          {vipThemes.map((theme) => {
            const owned = ownedGlows.includes(theme.id);
            const equipped = activeGlow === theme.id;

            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => setSelected(theme.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer",
                  selected === theme.id
                    ? "border-brand-gold bg-brand-gold/5 dark:bg-brand-gold/10 shadow-sm"
                    : "border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-200 dark:hover:border-slate-700",
                )}
              >
                <span className={cn("size-3 shrink-0 rounded-full", theme.dot)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-brand-navy dark:text-white">
                    {theme.label}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {theme.desc}
                  </p>
                </div>
                {equipped ? (
                  <Badge className="bg-violet-100 dark:bg-violet-950 text-[10px] text-violet-700 dark:text-violet-300 hover:bg-violet-100">
                    Equipped
                  </Badge>
                ) : owned ? (
                  <Badge className="bg-emerald-100 dark:bg-emerald-950 text-[10px] text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100">
                    Owned
                  </Badge>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
        <div>
          {!isOwned && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Price to unlock
              </p>
              <p className="text-lg font-bold text-slate-900 dark:text-white">
                {cost.toLocaleString()}{" "}
                <span className="text-xs font-semibold text-slate-400">XP</span>
              </p>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {isOwned ? (
            <Button
              className="bg-brand-navy text-white hover:bg-brand-navy/90"
              disabled={isEquipped}
              onClick={() => onEquip(selected, selectedTheme.label)}
            >
              {isEquipped ? "Equipped" : "Equip"}
            </Button>
          ) : (
            <Button
              className="bg-brand-gold text-[color:var(--accent-foreground,#0f172a)] font-semibold hover:brightness-110"
              disabled={!canAfford}
              onClick={() => onUnlock(selected, selectedTheme.label)}
            >
              {canAfford ? "Unlock VIP Theme" : "Not enough XP"}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
