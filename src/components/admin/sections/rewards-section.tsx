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
  Gift,
  Globe,
  GraduationCap,
  Landmark,
  Layers,
  Palette,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Trophy,
  Users2,
  Wallet,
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
import { useRedemptions } from "@/hooks/use-redemptions";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { getBankById } from "@/lib/ethiopian-banks";
import {
  PRIZE_ICON_MAP,
  PRIZE_ICON_OPTIONS,
  PRIZE_TINT_MAP,
  PRIZE_TINT_OPTIONS,
} from "@/lib/leaderboard-prizes-store";
import { resolveMediaUrl } from "@/lib/media-store";
import {
  calcReadingRewardXp,
  calcXpPerUsdt,
  calcXpToEtb,
  calcXpToUsdt,
  DEFAULT_REWARDS_BADGES,
  DEFAULT_REWARDS_CONTROL,
  type BadgeMetricKey,
  type ManagedBadgeConfig,
  type RewardSectionKey,
} from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";
import type { WithdrawalRequest } from "@/lib/withdrawal-data";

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
  const { allRecords: redemptions, remove: removeRedemption } = useRedemptions();

  const [activeTab, setActiveTab] = useState<AdminRewardsTab>("hub");
  const [withdrawalFilter, setWithdrawalFilter] = useState<"all" | "pending" | "approved">(
    "pending",
  );
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>("all");
  const [catalogSort, setCatalogSort] = useState<CatalogSort>("default");
  const [claimsSearch, setClaimsSearch] = useState("");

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
    };
    patchControl({ badges: [...control.badges, next] });
    toast.success("Custom badge added to /rewards");
  };

  const handleDeleteBadge = (id: string) => {
    if (control.badges.length <= 1) {
      toast.error("Keep at least one badge in the achievements tab");
      return;
    }
    patchControl({ badges: control.badges.filter((b) => b.id !== id) });
    toast.success("Badge removed");
  };

  const readingRewardXp = calcReadingRewardXp(control);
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

        <Button
          size="sm"
          variant="ghost"
          className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          onClick={() => {
            resetControl();
            toast.success("Rewards hub & economy restored to defaults");
          }}
        >
          <RotateCcw className="size-3.5" />
          Reset Hub Controls
        </Button>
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
                  <div className="grid gap-1.5">
                    <Label htmlFor="etb-per-usdt">ETB equivalent per 1 USDT</Label>
                    <Input
                      id="etb-per-usdt"
                      type="number"
                      min={1}
                      value={control.etbPerUsdt}
                      onChange={(e) =>
                        patchControl({ etbPerUsdt: Math.max(1, Number(e.target.value) || 1) })
                      }
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Min cashout cost:{" "}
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
                </div>
              </CardContent>
            </Card>

            <Card className="admin-3d-card bg-card rounded-2xl">
              <CardHeader>
                <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="size-5 text-blue-500" />
                  10h Reading Milestone &amp; Overview Widgets
                </CardTitle>
                <CardDescription>
                  Adjust verified reading reward targets and toggle widgets on the Overview tab.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="reading-hours">Target Reading Hours</Label>
                    <Input
                      id="reading-hours"
                      type="number"
                      min={1}
                      value={control.readingRewardHours}
                      onChange={(e) =>
                        patchControl({
                          readingRewardHours: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="reading-etb">Milestone Payout (ETB)</Label>
                    <Input
                      id="reading-etb"
                      type="number"
                      min={1}
                      value={control.readingRewardEtb}
                      onChange={(e) =>
                        patchControl({
                          readingRewardEtb: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-muted/40 border border-border px-3.5 py-2.5 text-xs flex items-center justify-between">
                  <span className="text-muted-foreground">
                    XP granted when student claims milestone:
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +{readingRewardXp.toLocaleString()} XP ({control.readingRewardEtb} ETB)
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
                    onClick={resetRewardsToDefaults}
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
                const liveEtb = calcXpToEtb(reward.xp, control);
                const liveUsdt = calcXpToUsdt(reward.xp, control);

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
                        {reward.xp.toLocaleString()} XP · ≈ {liveEtb} ETB (${liveUsdt} USDT)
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
                        onClick={() => deleteReward(reward.id)}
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
                  onClick={() => {
                    patchControl({ badges: DEFAULT_REWARDS_BADGES });
                    toast.success("Default achievement badges restored");
                  }}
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

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="grid gap-1">
                    <Label className="text-[11px]">Badge Name</Label>
                    <Input
                      value={badge.name}
                      onChange={(e) => handleUpdateBadge(badge.id, { name: e.target.value })}
                    />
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
                        <TableHead>Student ID</TableHead>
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
                            {rec.userId || "legacy"}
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
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7 text-rose-500 hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                                aria-label={`Remove claim ${rec.voucherCode}`}
                                onClick={() => {
                                  removeRedemption(rec.id);
                                  toast.success(`Removed claim ${rec.voucherCode}`);
                                }}
                              >
                                <Trash2 className="size-3.5" />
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
    </div>
  );
}

function LeaderboardPrizesCard() {
  const { config, updateMeta, addPrize, updatePrize, removePrize, movePrize, resetToDefaults } =
    useLeaderboardPrizes();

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
              What Yearly leaderboard winners actually receive — shown on the public Leaderboard
              page's Yearly tab
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={resetToDefaults}>
            <RotateCcw className="size-3.5" />
            Reset to defaults
          </Button>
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

        <Button variant="outline" className="gap-2" onClick={addPrize}>
          <Plus className="size-4" />
          Add prize tier
        </Button>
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
          <span className="text-[10px] text-slate-400">{request.processedAt ?? "—"}</span>
        )}
      </TableCell>
    </TableRow>
  );
}
