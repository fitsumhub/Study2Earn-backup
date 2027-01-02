import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Award,
  Banknote,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Coins,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  Flame,
  Footprints,
  Gift,
  Globe,
  GraduationCap,
  Landmark,
  Layers,
  Loader2,
  Moon,
  Palette,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Target,
  Trash2,
  Trophy,
  Undo2,
  Users2,
  Wallet,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { BankLogo } from "@/components/bank-logo";
import { UsdtLogo } from "@/components/usdt-logo";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useLeaderboardPrizes } from "@/hooks/use-leaderboard-prizes";
import { useAdminRedemptions } from "@/hooks/use-redemptions";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { errorMessage } from "@/lib/api/client";
import { getBankById } from "@/lib/ethiopian-banks";
import {
  PRIZE_ICON_MAP,
  PRIZE_ICON_OPTIONS,
  PRIZE_TINT_MAP,
  PRIZE_TINT_OPTIONS,
} from "@/lib/leaderboard-prizes-store";
import { cashRewardXp } from "@/lib/live-rates";
import { resolveMediaUrl } from "@/lib/media-store";
import { canDiscard, discard, saveChanges, usePublishState } from "@/lib/publish-client";
import {
  calcExamPassXp,
  calcXpPerUsdt,
  calcXpToEtb,
  calcXpToUsdt,
  DEFAULT_ETB_PRESETS,
  DEFAULT_REWARDS_BADGES,
  DEFAULT_REWARDS_CONTROL,
  DEFAULT_USDT_PRESETS,
  DEFAULT_XP_TIERS,
  RANK_TINT_STYLES,
  type BadgeIconKey,
  type BadgeMetricKey,
  type ManagedBadgeConfig,
  type RankTintKey,
  type RewardRankTier,
  type RewardSectionKey,
} from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";
import { processedLabel, type WithdrawalRequest } from "@/lib/withdrawal-data";

type AdminRewardsTab = "hub" | "catalog" | "badges" | "claims" | "prizes";
type CatalogFilter = "all" | "etb" | "usdt" | "theme" | "frame" | "adfree" | "paused";
type CatalogSort = "default" | "xp-asc" | "xp-desc";

const SECTION_CONTROLS: {
  key: RewardSectionKey;
  label: string;
  desc: string;
}[] = [
  {
    key: "certificates",
    label: "Certificates Tab",
    desc: "Academic milestones & verified credentials showcase",
  },
  {
    key: "frames",
    label: "Frames Studio Tab",
    desc: "3D collector avatar frames marketplace",
  },
  {
    key: "catalog",
    label: "Reward Catalog Tab",
    desc: "Cash packs, Avatar Glows, Frames & Ad-Free perks",
  },
  {
    key: "referrals",
    label: "Referrals Tab",
    desc: "Campus ambassador invite tracking & payouts",
  },
  {
    key: "withdraw",
    label: "Withdraw Tab",
    desc: "Telebirr, Ethiopian Bank & Binance USDT cashouts",
  },
  {
    key: "badges",
    label: "Badges Tab",
    desc: "Achievement milestones & bonus XP tracker",
  },
  {
    key: "history",
    label: "History Tab",
    desc: "Student redemption & payout ledger",
  },
];

const BADGE_METRIC_OPTIONS: { value: BadgeMetricKey; label: string }[] = [
  { value: "attempts", label: "Exams completed or XP earned" },
  { value: "streak", label: "Consecutive study streak days" },
  { value: "late-night", label: "Late-night study sessions" },
  { value: "best-score", label: "Best mock exam score (%)" },
  { value: "exams-passed", label: "Passed mock courses" },
  { value: "reading-hours", label: "Verified reading hours" },
  { value: "lifetime-xp", label: "Lifetime XP milestone" },
];

const BADGE_ICON_OPTIONS: { value: BadgeIconKey; label: string; icon: typeof Award }[] = [
  { value: "award", label: "Award", icon: Award },
  { value: "footprints", label: "First Steps", icon: Footprints },
  { value: "flame", label: "Streak Flame", icon: Flame },
  { value: "moon", label: "Night Owl", icon: Moon },
  { value: "eye", label: "Eagle Eye", icon: Eye },
  { value: "book", label: "Book Reader", icon: BookOpen },
  { value: "trophy", label: "Trophy", icon: Trophy },
  { value: "sparkles", label: "Sparkles", icon: Sparkles },
  { value: "zap", label: "Lightning", icon: Zap },
  { value: "shield", label: "Shield", icon: ShieldCheck },
  { value: "star", label: "Star", icon: Star },
  { value: "target", label: "Target", icon: Target },
];

const RANK_TINT_OPTIONS = (Object.keys(RANK_TINT_STYLES) as RankTintKey[]).map((key) => ({
  value: key,
  label: RANK_TINT_STYLES[key].label,
}));

const REWARDS_SLICE_IDS = ["rewards-control", "admin.rewards"] as const;

function parsePresetCsv(raw: string): number[] {
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 1)
        .map((n) => Math.round(n * 100) / 100),
    ),
  )
    .sort((a, b) => a - b)
    .slice(0, 10);
}

const REWARD_TAG_STYLES: Record<
  string,
  {
    icon: typeof Banknote;
    gradient: string;
    badge: string;
  }
> = {
  etb: {
    icon: Banknote,
    gradient: "from-emerald-600 to-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
  },
  usdt: {
    icon: CircleDollarSign,
    gradient: "from-[#26A17B] to-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
  },
  theme: {
    icon: Palette,
    gradient: "from-indigo-600 to-violet-500",
    badge: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25",
  },
  frame: {
    icon: Crown,
    gradient: "from-amber-600 to-yellow-500",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25",
  },
  adfree: {
    icon: ShieldCheck,
    gradient: "from-sky-600 to-blue-500",
    badge: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25",
  },
};

export function RewardsSection({ admin }: { admin: AdminDashboardState }) {
  const {
    rewards,
    withdrawals,
    pendingWithdrawals,
    toggleRewardActive,
    openQuickAction,
    approveWithdrawal,
    rejectWithdrawal,
    markPaid,
    openEdit,
    deleteReward,
    duplicateReward,
    bulkSetRewardsActive,
    resetRewardsToDefaults,
  } = admin;

  const { config: control, patch: patchControl, reset: resetControl } = useRewardsControl();
  const redemptions = useAdminRedemptions();
  const publishState = usePublishState();
  const dirtyRewardSlices = publishState.changed.filter((id) =>
    (REWARDS_SLICE_IDS as readonly string[]).includes(id),
  );
  const hasUnsavedRewards = dirtyRewardSlices.length > 0;

  const [activeTab, setActiveTab] = useState<AdminRewardsTab>("hub");
  const [withdrawalFilter, setWithdrawalFilter] = useState<"all" | "pending" | "approved">(
    "pending",
  );
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>("all");
  const [catalogSort, setCatalogSort] = useState<CatalogSort>("default");
  const [claimsSearch, setClaimsSearch] = useState("");
  const [etbPresetDraft, setEtbPresetDraft] = useState(() => control.etbPresets.join(", "));
  const [usdtPresetDraft, setUsdtPresetDraft] = useState(() => control.usdtPresets.join(", "));
  const [confirmResetHub, setConfirmResetHub] = useState(false);
  const [confirmResetCatalog, setConfirmResetCatalog] = useState(false);
  const [confirmResetBadges, setConfirmResetBadges] = useState(false);
  const [confirmDeleteRewardId, setConfirmDeleteRewardId] = useState<string | null>(null);

  const handlePublishRewards = async () => {
    if (dirtyRewardSlices.length === 0) return;
    try {
      await saveChanges(dirtyRewardSlices);
      toast.success("Rewards changes published live to students and server rules.");
    } catch (err) {
      toast.error("Could not publish rewards changes", { description: errorMessage(err) });
    }
  };

  const handleAddTier = () => {
    const highest = Math.max(0, ...control.xpTiers.map((t) => t.minXp));
    const next: RewardRankTier = {
      id: `tier-${Date.now()}`,
      name: "New Rank",
      minXp: highest + 2500,
      tint: "emerald",
    };
    patchControl({ xpTiers: [...control.xpTiers, next] });
    toast.success("Rank tier added — remember to Save & Publish.");
  };

  const handleUpdateTier = (id: string, changes: Partial<RewardRankTier>) => {
    patchControl({
      xpTiers: control.xpTiers.map((t) => (t.id === id ? { ...t, ...changes } : t)),
    });
  };

  const handleDeleteTier = (id: string) => {
    if (control.xpTiers.length <= 1) {
      toast.error("Keep at least one rank tier.");
      return;
    }
    patchControl({ xpTiers: control.xpTiers.filter((t) => t.id !== id) });
  };

  const confirmDeleteTarget = confirmDeleteRewardId
    ? (rewards.find((r) => r.id === confirmDeleteRewardId) ?? null)
    : null;

  const activeCount = rewards.filter((r) => r.active).length;
  const enabledSectionsCount = Object.values(control.sections).filter(Boolean).length;
  const enabledBadgesCount = control.badges.filter((b) => b.enabled).length;
  const totalRedeemedXp = redemptions.reduce((sum, r) => sum + r.xp, 0);
  const totalWithdrawnEtb = withdrawals
    .filter((w) => w.status === "paid" || w.status === "approved")
    .reduce((sum, w) => sum + w.amountEtb, 0);

  const filteredWithdrawals = withdrawals.filter((w) => {
    if (withdrawalFilter === "pending") return w.status === "pending";
    if (withdrawalFilter === "approved") return w.status === "approved";
    return true;
  });

  const filteredRewards = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list = rewards.filter((r) => {
      if (catalogFilter === "paused") return !r.active;
      if (catalogFilter !== "all" && r.tag.toLowerCase() !== catalogFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.tag.toLowerCase().includes(q) ||
        (r.description ?? "").toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
    if (catalogSort === "xp-asc") return [...list].sort((a, b) => a.xp - b.xp);
    if (catalogSort === "xp-desc") return [...list].sort((a, b) => b.xp - a.xp);
    return list;
  }, [rewards, catalogSearch, catalogFilter, catalogSort]);

  const filteredRedemptions = useMemo(() => {
    const q = claimsSearch.trim().toLowerCase();
    if (!q) return redemptions;
    return redemptions.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.voucherCode.toLowerCase().includes(q) ||
        r.userId.toLowerCase().includes(q) ||
        (r.userName ?? "").toLowerCase().includes(q) ||
        r.tag.toLowerCase().includes(q),
    );
  }, [redemptions, claimsSearch]);

  const handleToggleSection = (key: RewardSectionKey, enabled: boolean) => {
    patchControl({
      sections: {
        ...control.sections,
        [key]: enabled,
      },
    });
    toast.success(`${key} tab ${enabled ? "enabled" : "hidden"} on /rewards`);
  };

  const handleUpdateBadge = (id: string, changes: Partial<ManagedBadgeConfig>) => {
    patchControl({
      badges: control.badges.map((b) => (b.id === id ? { ...b, ...changes } : b)),
    });
  };

  const handleAddBadge = () => {
    const next: ManagedBadgeConfig = {
      id: `badge-${Date.now()}`,
      name: "New Achievement",
      desc: "Reach the milestone target to unlock bonus XP",
      thresholdLabel: "Custom goal",
      metric: "lifetime-xp",
      target: 1000,
      xpAward: 150,
      enabled: true,
      icon: "trophy",
    };
    patchControl({ badges: [...control.badges, next] });
    toast.success("Custom badge added — remember to Save & Publish.");
  };

  const handleDeleteBadge = (id: string) => {
    patchControl({ badges: control.badges.filter((b) => b.id !== id) });
    toast.success("Badge removed — remember to Save & Publish.");
  };

  const xpPerUsdt = calcXpPerUsdt(control);

  return (
    <div className="space-y-6">
      {/* ── Top KPIs ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="/rewards Hub"
          value={control.hubEnabled ? "LIVE" : "PAUSED"}
          sub={`${enabledSectionsCount}/7 tabs active · ${control.xpPerEtb} XP = 1 ETB`}
          icon={Globe}
          accent={control.hubEnabled ? "emerald" : "amber"}
          pulseDot={!control.hubEnabled}
        />
        <AdminKpiCard
          label="Reward Catalog"
          value={`${activeCount} / ${rewards.length}`}
          sub={`${rewards.length - activeCount} paused offers`}
          icon={Gift}
          accent="violet"
        />
        <AdminKpiCard
          label="Perk Claims Ledger"
          value={redemptions.length}
          sub={`${totalRedeemedXp.toLocaleString()} XP spent`}
          icon={Receipt}
          accent="blue"
        />
        <AdminKpiCard
          label="Pending Withdrawals"
          value={pendingWithdrawals}
          sub={`${totalWithdrawnEtb.toLocaleString()} ETB disbursed`}
          icon={Building2}
          accent="amber"
          pulseDot={pendingWithdrawals > 0}
        />
      </div>

      {/* ── Connected Rewards Hub Quick Control Banner ── */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="Rewards Control Suite"
        eyebrowIcon={Sliders}
        title="Manage Every Module Behind /rewards"
        description="Jump straight to Payout Channels, 3D Frames, Academic Certificates, Ambassador Referrals, or inspect the live student Treasury view."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white gap-1.5 text-xs cursor-pointer"
              onClick={() => admin.setSection("withdrawals")}
            >
              <Landmark className="size-3.5" />
              Withdrawals
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white gap-1.5 text-xs cursor-pointer"
              onClick={() => admin.setSection("frames")}
            >
              <Layers className="size-3.5" />
              Frames Studio
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white gap-1.5 text-xs cursor-pointer"
              onClick={() => admin.setSection("certificates")}
            >
              <GraduationCap className="size-3.5" />
              Certificates
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white gap-1.5 text-xs cursor-pointer"
              onClick={() => admin.setSection("referrals")}
            >
              <Users2 className="size-3.5" />
              Referrals
            </Button>
            <Button
              asChild
              size="sm"
              className="h-8 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold gap-1.5 text-xs"
            >
              <Link to="/rewards">
                Open /rewards
                <ExternalLink className="size-3" />
              </Link>
            </Button>
          </div>
        }
      />

      {/* ── Control Center Tab Bar ── */}
      <div className="admin-3d-card flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "hub" as const, label: "Hub & Economy", icon: Sliders },
            { id: "catalog" as const, label: "Catalog", count: rewards.length, icon: Gift },
            {
              id: "badges" as const,
              label: "Badges",
              count: enabledBadgesCount,
              icon: Award,
            },
            {
              id: "claims" as const,
              label: "Claims & Payouts",
              count: redemptions.length + withdrawals.length,
              icon: Receipt,
            },
            { id: "prizes" as const, label: "Grand Prizes", icon: Trophy },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                  active
                    ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums",
                      active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedRewards && canDiscard() && (
            <Button
              size="sm"
              variant="outline"
              disabled={publishState.saving}
              className="h-8 gap-1.5 text-xs cursor-pointer"
              onClick={() => {
                discard();
                setEtbPresetDraft(DEFAULT_REWARDS_CONTROL.etbPresets.join(", "));
                setUsdtPresetDraft(DEFAULT_REWARDS_CONTROL.usdtPresets.join(", "));
                toast.info("Unsaved rewards changes discarded");
              }}
            >
              <Undo2 className="size-3.5" />
              Discard
            </Button>
          )}
          <Button
            size="sm"
            disabled={!hasUnsavedRewards || publishState.saving}
            className={cn(
              "h-8 gap-1.5 rounded-xl text-xs font-semibold cursor-pointer",
              hasUnsavedRewards
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "bg-muted text-muted-foreground",
            )}
            onClick={() => void handlePublishRewards()}
          >
            {publishState.saving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            {publishState.saving
              ? "Publishing…"
              : hasUnsavedRewards
                ? "Save & Publish"
                : "Published"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={() => setConfirmResetHub(true)}
          >
            <RotateCcw className="size-3.5" />
            Reset Hub Controls
          </Button>
        </div>
      </div>

      {/* ════════════════════ TAB 1: HUB & ECONOMY ════════════════════ */}
      {activeTab === "hub" && (
        <div className="space-y-6">
          {/* Live Student View Preview */}
          <div className="admin-3d-card overflow-hidden rounded-2xl bg-gradient-to-br from-white via-sky-50/75 to-indigo-50/70 dark:from-[color:var(--s2e-night-1,#0b1326)] dark:via-[color:var(--s2e-night-2,#101c38)] dark:to-[color:var(--s2e-night-3,#0f2447)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    control.hubEnabled ? "bg-emerald-500 animate-pulse" : "bg-amber-500",
                  )}
                />
                Live /rewards Student Header Preview
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {enabledSectionsCount}/7 tabs visible · {control.xpPerEtb} XP = 1 ETB
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 border border-sky-500/25 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    <Sparkles className="size-2.5" />
                    {control.eyebrowLabel || DEFAULT_REWARDS_CONTROL.eyebrowLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Peg: {control.xpPerEtb} XP = 1 ETB
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/12 border border-blue-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                    Min Cashout: {control.minWithdrawalEtb} ETB
                  </span>
                </div>
                <h3 className="font-serif text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                  {control.heroTitle || DEFAULT_REWARDS_CONTROL.heroTitle}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 max-w-2xl">
                  {control.hubEnabled ? control.heroDescription : control.pausedMessage}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5 shrink-0">
                {SECTION_CONTROLS.map((sec) => {
                  const active = control.sections[sec.key];
                  return (
                    <span
                      key={sec.key}
                      className={cn(
                        "rounded-lg px-2 py-1 text-[10px] font-semibold border",
                        active
                          ? "bg-white/90 dark:bg-white/10 border-sky-200 dark:border-white/15 text-slate-700 dark:text-slate-200"
                          : "bg-slate-100/70 dark:bg-white/5 border-dashed border-slate-300 dark:border-white/10 text-slate-400 line-through",
                      )}
                    >
                      {sec.key}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Availability & Hero Copy */}
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="size-5 text-sky-500" />
                    /rewards Hub Availability &amp; Hero Copy
                  </CardTitle>
                  <CardDescription>
                    Control whether students can access /rewards and customize the Treasury banner
                    copy synced live across the page.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 px-3.5 py-2">
                  <span className="text-xs font-semibold">
                    {control.hubEnabled ? "Hub Active" : "Hub Paused"}
                  </span>
                  <Switch
                    aria-label="Toggle Rewards Hub availability"
                    checked={control.hubEnabled}
                    onCheckedChange={(checked) => {
                      patchControl({ hubEnabled: checked });
                      toast.success(
                        checked ? "/rewards hub is now LIVE" : "/rewards hub set to maintenance",
                      );
                    }}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!control.hubEnabled && (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 dark:border-amber-800/60 dark:bg-amber-950/30 p-3.5 space-y-2">
                  <Label
                    htmlFor="hub-paused-msg"
                    className="text-xs font-bold text-amber-800 dark:text-amber-300"
                  >
                    Maintenance message shown to students while hub is paused
                  </Label>
                  <Textarea
                    id="hub-paused-msg"
                    rows={2}
                    value={control.pausedMessage}
                    onChange={(e) => patchControl({ pausedMessage: e.target.value })}
                  />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="hub-eyebrow">Header eyebrow badge</Label>
                  <Input
                    id="hub-eyebrow"
                    value={control.eyebrowLabel}
                    onChange={(e) => patchControl({ eyebrowLabel: e.target.value })}
                    placeholder={DEFAULT_REWARDS_CONTROL.eyebrowLabel}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="hub-title">Main hero title</Label>
                  <Input
                    id="hub-title"
                    value={control.heroTitle}
                    onChange={(e) => patchControl({ heroTitle: e.target.value })}
                    placeholder={DEFAULT_REWARDS_CONTROL.heroTitle}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="hub-description">Hero subtitle</Label>
                  <Textarea
                    id="hub-description"
                    rows={2}
                    value={control.heroDescription}
                    onChange={(e) => patchControl({ heroDescription: e.target.value })}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="hub-payout-notice">Sidebar payout guarantee notice</Label>
                  <Textarea
                    id="hub-payout-notice"
                    rows={2}
                    value={control.payoutNotice}
                    onChange={(e) => patchControl({ payoutNotice: e.target.value })}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* XP Economy, Limits & Reading Milestone */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="admin-3d-card bg-card rounded-2xl">
              <CardHeader>
                <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                  <Coins className="size-5 text-emerald-500" />
                  XP Economy &amp; Payout Limits
                </CardTitle>
                <CardDescription>
                  Updates live calculations in /rewards Overview, Catalog, and Withdraw validation.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="xp-per-etb">XP required per 1 ETB</Label>
                    <Input
                      id="xp-per-etb"
                      type="number"
                      min={1}
                      value={control.xpPerEtb}
                      onChange={(e) =>
                        patchControl({ xpPerEtb: Math.max(1, Number(e.target.value) || 1) })
                      }
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Current USDT peg: {xpPerUsdt.toLocaleString()} XP = 1 USDT
                    </p>
                  </div>
                  <div className="grid content-start gap-1.5">
                    <p className="text-sm font-medium">ETB equivalent per 1 USDT</p>
                    <p className="font-mono text-sm">{control.etbPerUsdt.toLocaleString()} ETB</p>
                    <p className="text-[11px] text-muted-foreground">
                      Change it in the USDT rate card under Withdrawals. Min cashout cost:{" "}
                      {(control.minWithdrawalEtb * control.xpPerEtb).toLocaleString()} XP
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 border-t border-border pt-4">
                  <div className="grid gap-1.5">
                    <Label htmlFor="min-etb">Min Bank / Telebirr (ETB)</Label>
                    <Input
                      id="min-etb"
                      type="number"
                      min={1}
                      value={control.minWithdrawalEtb}
                      onChange={(e) =>
                        patchControl({
                          minWithdrawalEtb: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="max-etb">Max Bank / Telebirr (ETB)</Label>
                    <Input
                      id="max-etb"
                      type="number"
                      min={1}
                      value={control.maxWithdrawalEtb}
                      onChange={(e) =>
                        patchControl({
                          maxWithdrawalEtb: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="min-usdt">Min Binance Payout (USDT)</Label>
                    <Input
                      id="min-usdt"
                      type="number"
                      min={1}
                      value={control.minWithdrawalUsdt}
                      onChange={(e) =>
                        patchControl({
                          minWithdrawalUsdt: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="max-usdt">Max Binance Payout (USDT)</Label>
                    <Input
                      id="max-usdt"
                      type="number"
                      min={1}
                      value={control.maxWithdrawalUsdt}
                      onChange={(e) =>
                        patchControl({
                          maxWithdrawalUsdt: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="monthly-budget-etb">Monthly Payout Budget (ETB)</Label>
                    <Input
                      id="monthly-budget-etb"
                      type="number"
                      min={1}
                      value={control.monthlyBudgetEtb}
                      onChange={(e) =>
                        patchControl({
                          monthlyBudgetEtb: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Server cap across pending, approved &amp; paid requests this month.
                    </p>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="payout-time-label">Payout Timeline Text</Label>
                    <Input
                      id="payout-time-label"
                      value={control.payoutTimeLabel}
                      onChange={(e) => patchControl({ payoutTimeLabel: e.target.value })}
                      placeholder={DEFAULT_REWARDS_CONTROL.payoutTimeLabel}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Shown on Withdraw panel &amp; Catalog cards.
                    </p>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="etb-presets">Quick ETB Preset Buttons</Label>
                    <Input
                      id="etb-presets"
                      value={etbPresetDraft}
                      onChange={(e) => {
                        setEtbPresetDraft(e.target.value);
                        const parsed = parsePresetCsv(e.target.value);
                        if (parsed.length > 0) patchControl({ etbPresets: parsed });
                      }}
                      onBlur={() => setEtbPresetDraft(control.etbPresets.join(", "))}
                      placeholder={DEFAULT_ETB_PRESETS.join(", ")}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="usdt-presets">Quick USDT Preset Buttons</Label>
                    <Input
                      id="usdt-presets"
                      value={usdtPresetDraft}
                      onChange={(e) => {
                        setUsdtPresetDraft(e.target.value);
                        const parsed = parsePresetCsv(e.target.value);
                        if (parsed.length > 0) patchControl({ usdtPresets: parsed });
                      }}
                      onBlur={() => setUsdtPresetDraft(control.usdtPresets.join(", "))}
                      placeholder={DEFAULT_USDT_PRESETS.join(", ")}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="admin-3d-card bg-card rounded-2xl">
              <CardHeader>
                <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="size-5 text-blue-500" />
                  Dynamic Earning Rules &amp; Overview Widgets
                </CardTitle>
                <CardDescription>
                  Server-enforced XP rewards for sign-up, verified reading, and mock exams — publish
                  to apply live.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="welcome-xp" className="text-xs">
                      Welcome XP
                    </Label>
                    <Input
                      id="welcome-xp"
                      type="number"
                      min={0}
                      max={10000}
                      value={control.welcomeXp}
                      onChange={(e) =>
                        patchControl({
                          welcomeXp: Math.max(0, Math.min(10000, Number(e.target.value) || 0)),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="reading-xp-block" className="text-xs">
                      Reading XP / block
                    </Label>
                    <Input
                      id="reading-xp-block"
                      type="number"
                      min={0}
                      max={5000}
                      value={control.readingXpPerBlock}
                      onChange={(e) =>
                        patchControl({
                          readingXpPerBlock: Math.max(
                            0,
                            Math.min(5000, Number(e.target.value) || 0),
                          ),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="reading-block-min" className="text-xs">
                      Minutes / block
                    </Label>
                    <Input
                      id="reading-block-min"
                      type="number"
                      min={1}
                      max={240}
                      value={control.readingBlockMinutes}
                      onChange={(e) =>
                        patchControl({
                          readingBlockMinutes: Math.max(
                            1,
                            Math.min(240, Number(e.target.value) || 1),
                          ),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3 border-t border-border pt-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="exam-pass-pct" className="text-xs">
                      Exam pass %
                    </Label>
                    <Input
                      id="exam-pass-pct"
                      type="number"
                      min={1}
                      max={100}
                      value={control.examPassPercent}
                      onChange={(e) =>
                        patchControl({
                          examPassPercent: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="exam-xp-ten" className="text-xs">
                      XP per 10% score
                    </Label>
                    <Input
                      id="exam-xp-ten"
                      type="number"
                      min={0}
                      max={100}
                      value={control.examXpPerTenPercent}
                      onChange={(e) =>
                        patchControl({
                          examXpPerTenPercent: Math.max(
                            0,
                            Math.min(100, Number(e.target.value) || 0),
                          ),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="exam-first-bonus" className="text-xs">
                      First-pass bonus XP
                    </Label>
                    <Input
                      id="exam-first-bonus"
                      type="number"
                      min={0}
                      max={5000}
                      value={control.firstPassBonusXp}
                      onChange={(e) =>
                        patchControl({
                          firstPassBonusXp: Math.max(
                            0,
                            Math.min(5000, Number(e.target.value) || 0),
                          ),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-muted/40 border border-border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">Live server preview:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +{control.readingXpPerBlock} XP / {control.readingBlockMinutes}m ·{" "}
                    {control.examPassPercent}% pass →{" "}
                    {calcExamPassXp(control.examPassPercent, control)} XP · 100% →{" "}
                    {calcExamPassXp(100, control)} XP
                  </span>
                </div>

                <div className="space-y-2.5 border-t border-border pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Overview Page Modules
                  </p>
                  {[
                    {
                      key: "showAccelerateCards" as const,
                      label: "Accelerate Your Earnings Cards",
                      value: control.showAccelerateCards,
                    },
                    {
                      key: "showReadingCard" as const,
                      label: "Verified Reading Milestone Card",
                      value: control.showReadingCard,
                    },
                    {
                      key: "showCertificatesShowcase" as const,
                      label: "Certificates Embedded Showcase",
                      value: control.showCertificatesShowcase,
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2.5"
                    >
                      <span className="text-xs font-semibold">{item.label}</span>
                      <Switch
                        checked={item.value}
                        onCheckedChange={(v) => patchControl({ [item.key]: v })}
                      />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Dynamic XP Rank Tiers */}
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                    <Trophy className="size-5 text-brand-gold" />
                    Scholar Rank Tiers
                  </CardTitle>
                  <CardDescription>
                    Customize student rank badges and lifetime XP thresholds shown on /rewards.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs cursor-pointer"
                    onClick={() => {
                      patchControl({ xpTiers: DEFAULT_XP_TIERS });
                      toast.success("Rank tiers restored to defaults");
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset Tiers
                  </Button>
                  <Button
                    size="sm"
                    className="gap-1.5 text-xs cursor-pointer"
                    onClick={handleAddTier}
                  >
                    <Plus className="size-3.5" />
                    Add Tier
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {control.xpTiers.map((tier) => {
                const style = RANK_TINT_STYLES[tier.tint] ?? RANK_TINT_STYLES.slate;
                return (
                  <div
                    key={tier.id}
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/20 p-3"
                  >
                    <span
                      className={cn(
                        "inline-flex min-w-24 items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-bold",
                        style.bg,
                        style.color,
                      )}
                    >
                      <Trophy className="size-3" />
                      {tier.name}
                    </span>
                    <Input
                      value={tier.name}
                      onChange={(e) => handleUpdateTier(tier.id, { name: e.target.value })}
                      className="min-w-[8rem] flex-1 h-9 text-xs"
                      aria-label={`Tier name ${tier.name}`}
                      placeholder="Tier name"
                    />
                    <div className="flex items-center gap-1.5">
                      <Label className="text-[11px] text-muted-foreground whitespace-nowrap">
                        Min XP
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        value={tier.minXp}
                        onChange={(e) =>
                          handleUpdateTier(tier.id, {
                            minXp: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className="w-28 h-9 text-xs font-mono"
                      />
                    </div>
                    <Select
                      value={tier.tint}
                      onValueChange={(v) => handleUpdateTier(tier.id, { tint: v as RankTintKey })}
                    >
                      <SelectTrigger className="w-28 h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RANK_TINT_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-rose-500 hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove tier ${tier.name}`}
                      onClick={() => handleDeleteTier(tier.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Section Visibility Toggles */}
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <CardTitle className="font-serif text-slate-900 dark:text-white">
                /rewards Sidebar &amp; Tab Visibility
              </CardTitle>
              <CardDescription>
                Show or hide individual tabs inside /rewards. Deep links to paused tabs display a
                temporary unavailable screen.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {SECTION_CONTROLS.map((sec) => {
                  const enabled = control.sections[sec.key];
                  return (
                    <div
                      key={sec.key}
                      className={cn(
                        "flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                        enabled
                          ? "border-border bg-card"
                          : "border-border/60 bg-muted/40 opacity-75",
                      )}
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-foreground">{sec.label}</p>
                        <p className="text-[11px] text-muted-foreground leading-snug">{sec.desc}</p>
                      </div>
                      <Switch
                        aria-label={`Toggle ${sec.label}`}
                        checked={enabled}
                        onCheckedChange={(v) => handleToggleSection(sec.key, v)}
                      />
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ════════════════════ TAB 2: CATALOG MANAGER ════════════════════ */}
      {activeTab === "catalog" && (
        <div className="space-y-5">
          {/* Toolbar */}
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardContent className="pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search rewards, tags, descriptions..."
                    className="pl-9 h-9"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={catalogSort}
                    onValueChange={(v) => setCatalogSort(v as CatalogSort)}
                  >
                    <SelectTrigger className="w-36 h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">Default order</SelectItem>
                      <SelectItem value="xp-asc">Lowest XP first</SelectItem>
                      <SelectItem value="xp-desc">Highest XP first</SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 gap-1.5 text-xs cursor-pointer"
                    onClick={() => bulkSetRewardsActive(true)}
                  >
                    <PlayCircle className="size-3.5 text-emerald-600" />
                    Activate All
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 gap-1.5 text-xs cursor-pointer"
                    onClick={() => bulkSetRewardsActive(false)}
                  >
                    <PauseCircle className="size-3.5 text-amber-600" />
                    Pause All
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 gap-1.5 text-xs cursor-pointer"
                    onClick={() => setConfirmResetCatalog(true)}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset Catalog
                  </Button>
                  <Button
                    size="sm"
                    className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold shadow-sm cursor-pointer"
                    onClick={() => openQuickAction("createReward")}
                  >
                    <Plus className="size-4" />
                    Create reward
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                {[
                  { id: "all" as const, label: "All", count: rewards.length },
                  {
                    id: "etb" as const,
                    label: "ETB",
                    count: rewards.filter((r) => r.tag.toLowerCase() === "etb").length,
                  },
                  {
                    id: "usdt" as const,
                    label: "USDT",
                    count: rewards.filter((r) => r.tag.toLowerCase() === "usdt").length,
                  },
                  {
                    id: "theme" as const,
                    label: "Theme",
                    count: rewards.filter((r) => r.tag.toLowerCase() === "theme").length,
                  },
                  {
                    id: "frame" as const,
                    label: "Frame",
                    count: rewards.filter((r) => r.tag.toLowerCase() === "frame").length,
                  },
                  {
                    id: "adfree" as const,
                    label: "AdFree",
                    count: rewards.filter((r) => r.tag.toLowerCase() === "adfree").length,
                  },
                  {
                    id: "paused" as const,
                    label: "Paused",
                    count: rewards.length - activeCount,
                  },
                ].map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setCatalogFilter(chip.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer",
                      catalogFilter === chip.id
                        ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{chip.label}</span>
                    <span className="rounded-full bg-background px-1.5 text-[10px] font-bold">
                      {chip.count}
                    </span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Catalog Cards */}
          {filteredRewards.length === 0 ? (
            <AdminEmptyState
              icon={Gift}
              title="No catalog rewards match your filter"
              description="Try clearing the search query or creating a new reward item."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRewards.map((reward) => {
                const tagLower = reward.tag.toLowerCase();
                const tagMeta = REWARD_TAG_STYLES[tagLower] ?? {
                  icon: Gift,
                  gradient: "from-slate-600 to-slate-500",
                  badge: "bg-muted text-slate-700 dark:text-slate-300",
                };
                const TagIcon = tagMeta.icon;
                const photo = resolveMediaUrl(reward.imageUrl);
                const liveXp = cashRewardXp(reward, control);
                const liveEtb = calcXpToEtb(liveXp, control);
                const liveUsdt = calcXpToUsdt(liveXp, control);
                const isCash = tagLower === "etb" || tagLower === "usdt";
                const priceDrifted = isCash && liveXp !== reward.xp;

                return (
                  <Card
                    key={reward.id}
                    className={cn(
                      "admin-3d-card admin-3d-card-hover bg-card rounded-2xl overflow-hidden flex flex-col",
                      !reward.active && "opacity-65",
                    )}
                  >
                    <div
                      className={cn(
                        "relative flex items-center justify-between px-4 py-3",
                        photo ? "h-24 bg-cover bg-center" : "bg-gradient-to-br",
                        !photo && tagMeta.gradient,
                      )}
                      style={photo ? { backgroundImage: `url(${photo})` } : undefined}
                    >
                      {photo && <div className="absolute inset-0 bg-black/30" />}
                      <div className="relative flex size-8 items-center justify-center rounded-lg bg-white/20 text-white">
                        <TagIcon className="size-4" />
                      </div>
                      <div className="relative flex items-center gap-2">
                        <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-mono text-white/90">
                          {reward.id}
                        </span>
                        {reward.active ? (
                          <span className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white">
                            <CheckCircle2 className="size-3" /> Active
                          </span>
                        ) : (
                          <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold text-white/80">
                            Paused
                          </span>
                        )}
                      </div>
                    </div>

                    <CardHeader className="pb-2 pt-4 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          className="text-left text-sm font-bold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 hover:underline leading-snug cursor-pointer"
                          onClick={() => openEdit({ type: "reward", item: reward })}
                        >
                          {reward.title}
                        </button>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                            tagMeta.badge,
                          )}
                        >
                          {reward.tag}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                        {liveXp.toLocaleString()} XP · ≈ {liveEtb} ETB (${liveUsdt} USDT)
                        {priceDrifted && (
                          <span className="ml-1.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                            (live rate)
                          </span>
                        )}
                      </p>
                      {reward.description && (
                        <p className="text-[11px] text-muted-foreground line-clamp-2 pt-0.5">
                          {reward.description}
                        </p>
                      )}
                    </CardHeader>

                    <CardContent className="flex items-center gap-1.5 pt-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 gap-1 text-xs border-border bg-card cursor-pointer"
                        onClick={() => openEdit({ type: "reward", item: reward })}
                      >
                        <Pencil className="size-3" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-8 border-border bg-card cursor-pointer"
                        aria-label={`Duplicate ${reward.title}`}
                        title="Duplicate reward"
                        onClick={() => duplicateReward(reward.id)}
                      >
                        <Copy className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-rose-500 hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${reward.title}`}
                        onClick={() => setConfirmDeleteRewardId(reward.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        className={cn(
                          "flex-1 text-xs cursor-pointer",
                          reward.active
                            ? "bg-muted text-slate-700 dark:text-slate-200 hover:bg-muted/80"
                            : "bg-emerald-600 text-white hover:bg-emerald-700",
                        )}
                        onClick={() => toggleRewardActive(reward.id)}
                      >
                        {reward.active ? "Pause" : "Activate"}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════ TAB 3: BADGES CONTROLLER ════════════════════ */}
      {activeTab === "badges" && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="size-5 text-brand-gold" />
                  Achievement Badges (/rewards?tab=badges)
                </CardTitle>
                <CardDescription>
                  Edit badge targets, XP awards, descriptions, and metric triggers or add new
                  student achievement badges.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-xs cursor-pointer"
                  onClick={() => setConfirmResetBadges(true)}
                >
                  <RotateCcw className="size-3.5" />
                  Reset Badges
                </Button>
                <Button
                  size="sm"
                  className="gap-1.5 bg-brand-navy hover:bg-brand-navy/90 text-white text-xs cursor-pointer"
                  onClick={handleAddBadge}
                >
                  <Plus className="size-3.5" />
                  Add Badge
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {control.badges.map((badge) => (
              <div
                key={badge.id}
                className={cn(
                  "rounded-2xl border p-4 space-y-3 transition-opacity",
                  badge.enabled ? "border-border bg-muted/20" : "border-border/60 opacity-65",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Switch
                      aria-label={`Toggle badge ${badge.name}`}
                      checked={badge.enabled}
                      onCheckedChange={(v) => handleUpdateBadge(badge.id, { enabled: v })}
                    />
                    <span className="text-xs font-bold text-foreground">
                      {badge.enabled ? "Visible to students" : "Hidden"}
                    </span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      +{badge.xpAward} XP
                    </Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-rose-500 hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                    aria-label={`Remove ${badge.name}`}
                    onClick={() => handleDeleteBadge(badge.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Badge Name</Label>
                    <Input
                      value={badge.name}
                      onChange={(e) => handleUpdateBadge(badge.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Icon</Label>
                    <Select
                      value={badge.icon ?? "award"}
                      onValueChange={(v) =>
                        handleUpdateBadge(badge.id, { icon: v as BadgeIconKey })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BADGE_ICON_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            <span className="flex items-center gap-2">
                              <opt.icon className="size-3.5" />
                              {opt.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Evaluation Metric</Label>
                    <Select
                      value={badge.metric}
                      onValueChange={(v) =>
                        handleUpdateBadge(badge.id, { metric: v as BadgeMetricKey })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BADGE_METRIC_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Target Threshold</Label>
                    <Input
                      type="number"
                      min={1}
                      value={badge.target}
                      onChange={(e) =>
                        handleUpdateBadge(badge.id, {
                          target: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Bonus XP Award</Label>
                    <Input
                      type="number"
                      min={1}
                      value={badge.xpAward}
                      onChange={(e) =>
                        handleUpdateBadge(badge.id, {
                          xpAward: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Description</Label>
                    <Input
                      value={badge.desc}
                      onChange={(e) => handleUpdateBadge(badge.id, { desc: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Requirement Hint</Label>
                    <Input
                      value={badge.thresholdLabel}
                      onChange={(e) =>
                        handleUpdateBadge(badge.id, { thresholdLabel: e.target.value })
                      }
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* ════════════════════ TAB 4: CLAIMS & PAYOUTS ════════════════════ */}
      {activeTab === "claims" && (
        <div className="space-y-6">
          {/* Student Perk & Cosmetic Redemptions Ledger */}
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                    <Receipt className="size-5 text-sky-500" />
                    Student Perk &amp; Cosmetic Claims Ledger
                  </CardTitle>
                  <CardDescription>
                    Instant Avatar Glow, Frame, and Ad-Free voucher claims synced from student
                    wallets ({redemptions.length} total)
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={claimsSearch}
                    onChange={(e) => setClaimsSearch(e.target.value)}
                    placeholder="Filter by voucher, user ID, title..."
                    className="pl-9 h-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredRedemptions.length === 0 ? (
                <AdminEmptyState
                  icon={Receipt}
                  title="No perk or cosmetic claims recorded"
                  description="When students redeem Avatar Glows, Frames, or Ad-Free perks on /rewards, voucher records appear here."
                  dashed={false}
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table className="min-w-[680px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Voucher</TableHead>
                        <TableHead>Reward Item</TableHead>
                        <TableHead>Student</TableHead>
                        <TableHead>XP Cost</TableHead>
                        <TableHead>Claimed At</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRedemptions.map((rec) => (
                        <TableRow key={rec.id}>
                          <TableCell className="font-mono text-xs font-bold text-sky-700 dark:text-sky-300">
                            {rec.voucherCode}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-foreground">
                                {rec.title}
                              </span>
                              <Badge variant="outline" className="text-[10px]">
                                {rec.tag}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {rec.userName ?? rec.userId}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-semibold tabular-nums">
                            -{rec.xp.toLocaleString()} XP
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {rec.redeemedAt}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs px-2.5 gap-1"
                              >
                                <Link
                                  to="/rewards/claim/$redemptionId"
                                  params={{ redemptionId: rec.id }}
                                >
                                  Receipt
                                  <ArrowUpRight className="size-3" />
                                </Link>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Bank & USDT Withdrawals Table */}
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle className="font-serif text-slate-900 dark:text-white">
                    Bank &amp; USDT Withdrawal Requests
                  </CardTitle>
                  <CardDescription>
                    Approve or dispatch cash-out requests, or open the full Withdrawals Controller
                    for bank/USDT channel toggles.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <AdminSegmentedControl
                    value={withdrawalFilter}
                    onChange={setWithdrawalFilter}
                    options={[
                      { key: "pending", label: "Pending", count: pendingWithdrawals },
                      { key: "approved", label: "Approved" },
                      { key: "all", label: "All" },
                    ]}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs cursor-pointer"
                    onClick={() => admin.setSection("withdrawals")}
                  >
                    Full Withdrawals Center
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredWithdrawals.length === 0 ? (
                <AdminEmptyState
                  icon={Wallet}
                  title={`No ${withdrawalFilter === "all" ? "" : `${withdrawalFilter} `}withdrawal requests`}
                  description="Student payout claims will appear here once submitted."
                  dashed={false}
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table className="min-w-[640px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Student</TableHead>
                        <TableHead>Channel / Bank</TableHead>
                        <TableHead>Destination</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredWithdrawals.map((req) => (
                        <WithdrawalRow
                          key={req.id}
                          request={req}
                          onApprove={() => approveWithdrawal(req.id)}
                          onReject={() => rejectWithdrawal(req.id)}
                          onMarkPaid={() => markPaid(req.id)}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ════════════════════ TAB 5: GRAND PRIZES ════════════════════ */}
      {activeTab === "prizes" && <LeaderboardPrizesCard />}

      {/* ── Confirmations for Destructive Actions ── */}
      <AlertDialog open={confirmResetHub} onOpenChange={setConfirmResetHub}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset all Rewards Hub controls to defaults?</AlertDialogTitle>
            <AlertDialogDescription>
              This restores hub copy, rates, limits, earning rules, rank tiers, presets, and badges
              to platform defaults in your draft. Publish to apply live.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                resetControl();
                setEtbPresetDraft(DEFAULT_ETB_PRESETS.join(", "));
                setUsdtPresetDraft(DEFAULT_USDT_PRESETS.join(", "));
                toast.success("Rewards hub & economy restored to defaults — publish to apply");
                setConfirmResetHub(false);
              }}
            >
              Reset controls
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmResetCatalog} onOpenChange={setConfirmResetCatalog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset Reward Catalog to defaults?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces your current reward items with the built-in catalog in your draft.
              Publish to apply live.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                resetRewardsToDefaults();
                setConfirmResetCatalog(false);
              }}
            >
              Reset catalog
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmResetBadges} onOpenChange={setConfirmResetBadges}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset Achievement Badges to defaults?</AlertDialogTitle>
            <AlertDialogDescription>
              Custom badges and modified thresholds will be replaced by the 6 default badges in your
              draft. Publish to apply live.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                patchControl({ badges: DEFAULT_REWARDS_BADGES });
                toast.success("Default achievement badges restored — publish to apply");
                setConfirmResetBadges(false);
              }}
            >
              Reset badges
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(confirmDeleteTarget)}
        onOpenChange={(open) => !open && setConfirmDeleteRewardId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{confirmDeleteTarget?.title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the reward ({confirmDeleteTarget?.id}) from your catalog draft. Existing
              student redemptions remain safe in history. Publish to apply live.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (confirmDeleteTarget) deleteReward(confirmDeleteTarget.id);
                setConfirmDeleteRewardId(null);
              }}
            >
              Delete reward
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LeaderboardPrizesCard() {
  const {
    config,
    dirty,
    saving,
    updateMeta,
    addPrize,
    updatePrize,
    removePrize,
    movePrize,
    resetToDefaults,
    save,
  } = useLeaderboardPrizes();

  const handleSave = async () => {
    try {
      await save();
      toast.success("Grand prizes saved to database.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save grand prizes.");
    }
  };

  return (
    <Card className="admin-3d-card bg-card rounded-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="size-5 text-brand-gold" />
              Leaderboard grand prizes
            </CardTitle>
            <CardDescription>
              Stored in Supabase Postgres — updates the public Leaderboard page immediately after
              saving
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={resetToDefaults}>
              <RotateCcw className="size-3.5" />
              Reset to defaults
            </Button>
            <Button size="sm" className="gap-1.5" disabled={!dirty || saving} onClick={handleSave}>
              {saving ? "Saving…" : dirty ? "Save prizes" : "Saved"}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="prizes-tagline">Banner tagline</Label>
            <Input
              id="prizes-tagline"
              value={config.tagline}
              onChange={(e) => updateMeta({ tagline: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="prizes-description">Banner description</Label>
            <Textarea
              id="prizes-description"
              value={config.description}
              onChange={(e) => updateMeta({ description: e.target.value })}
              rows={1}
            />
          </div>
        </div>

        <div className="space-y-3">
          {config.prizes.map((prize, index) => {
            const Icon = PRIZE_ICON_MAP[prize.icon];
            return (
              <div
                key={prize.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/20 p-3"
              >
                <div
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white overflow-hidden p-1",
                    PRIZE_TINT_MAP[prize.tint],
                  )}
                >
                  {prize.image ? (
                    <img src={prize.image} alt={prize.title} className="size-8 object-contain" />
                  ) : (
                    <Icon className="size-5" />
                  )}
                </div>
                <Input
                  value={prize.rankLabel}
                  onChange={(e) => updatePrize(prize.id, { rankLabel: e.target.value })}
                  className="w-24 shrink-0 font-mono text-xs"
                  placeholder="#1"
                />
                <Input
                  value={prize.title}
                  onChange={(e) => updatePrize(prize.id, { title: e.target.value })}
                  className="min-w-[10rem] flex-1"
                  placeholder="Prize name"
                />
                <Select
                  value={prize.icon}
                  onValueChange={(v) => updatePrize(prize.id, { icon: v as typeof prize.icon })}
                >
                  <SelectTrigger className="w-36 shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIZE_ICON_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        <div className="flex items-center gap-2">
                          <opt.icon className="size-3.5" />
                          {opt.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex shrink-0 items-center gap-1">
                  {PRIZE_TINT_OPTIONS.map((tint) => (
                    <button
                      key={tint.value}
                      type="button"
                      title={tint.label}
                      onClick={() => updatePrize(prize.id, { tint: tint.value })}
                      className={cn(
                        "size-5 rounded-full bg-gradient-to-br transition",
                        tint.gradient,
                        prize.tint === tint.value
                          ? "ring-2 ring-offset-2 ring-brand-navy"
                          : "opacity-60 hover:opacity-100",
                      )}
                    />
                  ))}
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 cursor-pointer"
                    disabled={index === 0}
                    aria-label={`Move ${prize.title} up`}
                    onClick={() => movePrize(prize.id, "up")}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 cursor-pointer"
                    disabled={index === config.prizes.length - 1}
                    aria-label={`Move ${prize.title} down`}
                    onClick={() => movePrize(prize.id, "down")}
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-destructive hover:bg-destructive/10 cursor-pointer"
                    aria-label={`Delete ${prize.title}`}
                    onClick={() => removePrize(prize.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" className="gap-2" onClick={addPrize}>
            <Plus className="size-4" />
            Add prize tier
          </Button>
          {dirty && (
            <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
              Unsaved changes — click &ldquo;Save prizes&rdquo; to publish.
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

const withdrawalRowStyles: Record<WithdrawalRequest["status"], string> = {
  pending: "bg-amber-500/5 hover:bg-amber-500/10",
  approved: "bg-sky-500/5 hover:bg-sky-500/10",
  rejected: "bg-rose-500/5 hover:bg-rose-500/10",
  paid: "hover:bg-muted/40",
};

const withdrawalStatusRich: Record<WithdrawalRequest["status"], string> = {
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25",
  approved: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25",
  paid: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
};

function WithdrawalRow({
  request,
  onApprove,
  onReject,
  onMarkPaid,
}: {
  request: WithdrawalRequest;
  onApprove: () => void;
  onReject: () => void;
  onMarkPaid: () => void;
}) {
  const bank = request.bankId ? getBankById(request.bankId) : undefined;
  const isUsdt = request.method === "usdt";

  return (
    <TableRow className={cn("transition-colors", withdrawalRowStyles[request.status])}>
      <TableCell>
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-xs font-bold text-sky-700 dark:text-sky-300">
            {request.userName
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white text-sm">
              {request.userName}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{request.university}</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{request.requestedAt}</p>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          {isUsdt ? <UsdtLogo size="sm" /> : bank && <BankLogo bank={bank} size="sm" />}
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              {isUsdt ? "USDT via Binance" : request.bankName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUsdt ? "Binance UID" : request.accountName}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-300">
        {isUsdt ? request.binanceUid : request.accountNumber}
      </TableCell>
      <TableCell>
        <p className="font-bold text-slate-900 dark:text-white tabular-nums">
          {isUsdt ? `${request.amountUsdt} USDT` : `${request.amountEtb} ETB`}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          -{request.xpDeducted.toLocaleString()} XP
        </p>
      </TableCell>
      <TableCell>
        <Badge variant="secondary" className={withdrawalStatusRich[request.status]}>
          {request.status === "paid" && <CheckCircle2 className="size-3 mr-1" />}
          {request.status === "pending" && <AlertCircle className="size-3 mr-1" />}
          {request.status}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        {request.status === "pending" && (
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 h-7 text-xs px-3"
              onClick={onApprove}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-red-600 hover:bg-red-50 hover:border-red-200 h-7 text-xs px-3"
              onClick={onReject}
            >
              Reject
            </Button>
          </div>
        )}
        {request.status === "approved" && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-3 text-blue-600 hover:bg-blue-50"
            onClick={onMarkPaid}
          >
            Mark paid
          </Button>
        )}
        {(request.status === "paid" || request.status === "rejected") && (
          <span className="text-[10px] text-slate-400">
            {request.processedAt ? `${processedLabel(request.status)} ${request.processedAt}` : "—"}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}
