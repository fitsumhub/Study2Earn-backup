import {
  ArrowRight,
  ArrowUpDown,
  Banknote,
  Check,
  CheckCircle2,
  ChevronRight,
  Coins,
  Eye,
  Gift,
  Info,
  Landmark,
  Layers,
  Lock,
  Palette,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { UsdtLogo } from "@/components/usdt-logo";
import type { CatalogReward } from "@/hooks/use-rewards-catalog";
import { GLOW_STYLES, glowFromRewardTitle, type GlowTheme } from "@/lib/cosmetics-store";
import type { ProfileFrame } from "@/lib/frame-data";
import { resolveMediaUrl } from "@/lib/media-store";
import { adFreeDaysFromTitle, kindMeta, kindOf, type Kind } from "@/lib/reward-kind";
import { calcXpToEtb, calcXpToUsdt } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";
import { ETB_PER_USDT, XP_PER_ETB } from "@/lib/withdrawal-data";

type CatalogFilter = "all" | "affordable" | "etb" | "usdt" | "theme" | "adfree" | "frame";
type CatalogSort = "recommended" | "xp-asc" | "xp-desc" | "payouts" | "cosmetics";

const VIP_GLOW_IDS: GlowTheme[] = ["cherry", "cosmic", "midnight", "cyberpunk", "ice"];

const KIND_CARD_STYLES: Record<
  Kind,
  {
    headerBg: string;
    chip: string;
    badge: string;
    accentText: string;
  }
> = {
  etb: {
    headerBg:
      "bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white dark:from-emerald-950/50 dark:via-slate-900 dark:to-slate-900",
    chip: "bg-emerald-100/80 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    badge:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/80",
    accentText: "text-emerald-700 dark:text-emerald-400",
  },
  usdt: {
    headerBg:
      "bg-gradient-to-br from-teal-50 via-cyan-50/70 to-white dark:from-teal-950/50 dark:via-slate-900 dark:to-slate-900",
    chip: "bg-teal-100/80 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
    badge:
      "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/80",
    accentText: "text-teal-700 dark:text-teal-400",
  },
  theme: {
    headerBg:
      "bg-gradient-to-br from-violet-50 via-fuchsia-50/50 to-white dark:from-violet-950/45 dark:via-slate-900 dark:to-slate-900",
    chip: "bg-violet-100/80 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
    badge:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800/80",
    accentText: "text-violet-700 dark:text-violet-400",
  },
  frame: {
    headerBg:
      "bg-gradient-to-br from-amber-50 via-orange-50/60 to-white dark:from-amber-950/45 dark:via-slate-900 dark:to-slate-900",
    chip: "bg-amber-100/80 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/80",
    accentText: "text-amber-700 dark:text-amber-400",
  },
  adfree: {
    headerBg:
      "bg-gradient-to-br from-sky-50 via-indigo-50/60 to-white dark:from-sky-950/50 dark:via-slate-900 dark:to-slate-900",
    chip: "bg-sky-100/80 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
    badge:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800/80",
    accentText: "text-sky-700 dark:text-sky-400",
  },
};

function parseDisplayEtb(title: string, xp: number, xpPerEtb: number): number {
  const m = title.match(/(\d+(?:,\d+)*)\s*etb/i);
  if (m) {
    const parsed = parseInt(m[1].replace(/,/g, ""), 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return calcXpToEtb(xp, { xpPerEtb });
}

function parseDisplayUsdt(title: string, xp: number, xpPerEtb: number, etbPerUsdt: number): number {
  const m = title.match(/(\d+(?:\.\d+)?)\s*usdt/i);
  if (m) {
    const parsed = parseFloat(m[1]);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return calcXpToUsdt(xp, { xpPerEtb, etbPerUsdt });
}

function isVipCustomReward(kind: Kind, title: string): boolean {
  const lower = title.toLowerCase();
  return kind === "theme" && (lower.includes("custom") || lower.includes("vip"));
}

export interface RewardCatalogSectionProps {
  catalog: CatalogReward[];
  balance: number;
  initials: string;
  avatarUrl?: string;
  equippedFrame: ProfileFrame | null;
  activeFrames: ProfileFrame[];
  ownedFramesCount: number;
  isFrameOwned: (frameId: string) => boolean;
  isFrameEquipped: (frameId: string) => boolean;
  ownedGlows: GlowTheme[];
  activeGlow: GlowTheme | null;
  adFreeActive: boolean;
  adFreeUntil: number | null;
  unlockableCount: number;
  xpPerEtb?: number;
  etbPerUsdt?: number;
  payoutTimeLabel?: string;
  onRedeem: (reward: { id: string; title: string; xp: number; tag: string }) => void;
  onUnequipGlow: () => void;
  onOpenFrames: () => void;
  onOpenWithdraw: () => void;
  onOpenHistory: () => void;
}

export function RewardCatalogSection({
  catalog,
  balance,
  initials,
  avatarUrl,
  equippedFrame,
  activeFrames,
  ownedFramesCount,
  isFrameOwned,
  isFrameEquipped,
  ownedGlows,
  activeGlow,
  adFreeActive,
  adFreeUntil,
  unlockableCount,
  xpPerEtb = XP_PER_ETB,
  etbPerUsdt = ETB_PER_USDT,
  payoutTimeLabel = "3–5 business days after approval",
  onRedeem,
  onUnequipGlow,
  onOpenFrames,
  onOpenWithdraw,
  onOpenHistory,
}: RewardCatalogSectionProps) {
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [sortBy, setSortBy] = useState<CatalogSort>("recommended");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [previewGlow, setPreviewGlow] = useState<GlowTheme | null>(null);

  const isThemeOwned = (title: string) => ownedGlows.includes(glowFromRewardTitle(title));
  const anyVipOwned = VIP_GLOW_IDS.some((t) => ownedGlows.includes(t));
  const adFreeDaysLeft = adFreeUntil
    ? Math.max(0, Math.ceil((adFreeUntil - Date.now()) / 86_400_000))
    : 0;

  const displayedGlow = previewGlow ?? activeGlow;
  const displayedGlowStyle = displayedGlow ? GLOW_STYLES[displayedGlow] : null;

  // Closest locked reward above current balance
  const nextUnlock = useMemo(() => {
    const locked = catalog
      .filter((r) => {
        const k = kindOf(r.tag, r.title);
        if (k === "theme" && !isVipCustomReward(k, r.title) && isThemeOwned(r.title)) return false;
        return balance < r.xp;
      })
      .sort((a, b) => a.xp - b.xp);
    return locked[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, balance, ownedGlows]);

  const frameCatalogCount = useMemo(
    () => catalog.filter((r) => kindOf(r.tag, r.title) === "frame").length,
    [catalog],
  );

  const filterChips = useMemo(() => {
    const base: { key: CatalogFilter; label: string; icon: LucideIcon | null }[] = [
      { key: "all", label: "All rewards", icon: null },
      { key: "affordable", label: "Ready to claim", icon: Zap },
      { key: "etb", label: "Cash · ETB", icon: Landmark },
      { key: "usdt", label: "Crypto · USDT", icon: Coins },
      { key: "theme", label: "Avatar Glows", icon: Palette },
      { key: "adfree", label: "Ad-Free", icon: ShieldCheck },
    ];
    if (frameCatalogCount > 0) {
      base.splice(4, 0, { key: "frame", label: "Frames", icon: Layers });
    }
    return base.map((chip) => {
      const count =
        chip.key === "all"
          ? catalog.length
          : chip.key === "affordable"
            ? catalog.filter((r) => balance >= r.xp).length
            : catalog.filter((r) => {
                const k = kindOf(r.tag, r.title);
                return k === chip.key || r.tag.toLowerCase() === chip.key;
              }).length;
      return { ...chip, count };
    });
  }, [catalog, balance, frameCatalogCount]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matches = catalog.filter((r) => {
      const k = kindOf(r.tag, r.title);
      const matchesFilter =
        filter === "all"
          ? true
          : filter === "affordable"
            ? balance >= r.xp
            : k === filter || r.tag.toLowerCase() === filter;

      if (!matchesFilter) return false;
      if (!q) return true;

      const meta = kindMeta[k];
      return (
        r.title.toLowerCase().includes(q) ||
        (r.description ?? "").toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        r.tag.toLowerCase().includes(q)
      );
    });

    const priorityScore = (r: CatalogReward): number => {
      const k = kindOf(r.tag, r.title);
      const isVip = isVipCustomReward(k, r.title);
      const owned = !isVip && k === "theme" && isThemeOwned(r.title);
      if (owned) return 2;
      if (balance >= r.xp) return 3;
      return 1;
    };

    const sorted = [...matches];
    if (sortBy === "xp-asc") {
      sorted.sort((a, b) => a.xp - b.xp);
    } else if (sortBy === "xp-desc") {
      sorted.sort((a, b) => b.xp - a.xp);
    } else if (sortBy === "payouts") {
      const rank = (r: CatalogReward) => {
        const k = kindOf(r.tag, r.title);
        return k === "etb" ? 0 : k === "usdt" ? 1 : 2;
      };
      sorted.sort((a, b) => rank(a) - rank(b) || a.xp - b.xp);
    } else if (sortBy === "cosmetics") {
      const rank = (r: CatalogReward) => {
        const k = kindOf(r.tag, r.title);
        return k === "theme" || k === "frame" ? 0 : k === "adfree" ? 1 : 2;
      };
      sorted.sort((a, b) => rank(a) - rank(b) || a.xp - b.xp);
    } else {
      sorted.sort((a, b) => priorityScore(b) - priorityScore(a) || a.xp - b.xp);
    }
    return sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, filter, sortBy, query, balance, ownedGlows]);

  // Showcase up to 4 frames in the Frames Studio banner (diverse rarities)
  const spotlightFrames = useMemo(() => {
    const picked: ProfileFrame[] = [];
    const seen = new Set<string>();
    for (const r of ["SSR", "MYTHIC", "LEGENDARY", "EPIC", "RARE"]) {
      const match = activeFrames.find((f) => f.rarity === r && !seen.has(f.id));
      if (match) {
        picked.push(match);
        seen.add(match.id);
      }
      if (picked.length >= 4) break;
    }
    return picked;
  }, [activeFrames]);

  const hasActiveControls = filter !== "all" || query.trim().length > 0 || sortBy !== "recommended";
  const frameProgressPct = activeFrames.length
    ? Math.round((ownedFramesCount / activeFrames.length) * 100)
    : 0;

  return (
    <div className="animate-in fade-in-0 duration-300 space-y-6">
      {/* ── 1. Luminous Marketplace Hero & Live Avatar Try-On ── */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/90 dark:border-slate-800/90 bg-gradient-to-br from-white via-sky-50/90 to-blue-100/75 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] p-5 sm:p-7 shadow-sm">
        <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-sky-300/25 dark:bg-sky-400/12 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 size-64 rounded-full bg-emerald-300/15 dark:bg-blue-500/12 blur-3xl" />

        <div className="relative z-10 grid gap-6 lg:grid-cols-12 lg:items-center">
          {/* Left: Balance, Ready Status & Claim Rules */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/80 dark:border-sky-400/30 bg-white/90 dark:bg-sky-400/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                <Gift className="size-3" />
                Scholar Marketplace
              </span>

              {unlockableCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Zap className="size-3" />
                  {unlockableCount} Ready to Claim
                </span>
              )}

              {adFreeActive && (
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 dark:border-indigo-700/60 bg-indigo-50 dark:bg-indigo-950/70 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  <ShieldCheck className="size-3" />
                  Ad-Free · {adFreeDaysLeft}d left
                </span>
              )}
            </div>

            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Reward Catalog
              </h2>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-2xl sm:text-3xl font-black tabular-nums text-slate-900 dark:text-white">
                  {balance.toLocaleString()}{" "}
                  <span className="text-base font-bold text-sky-600 dark:text-sky-400">XP</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  ≈ {calcXpToEtb(balance, { xpPerEtb })} ETB
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  (≈ ${calcXpToUsdt(balance, { xpPerEtb, etbPerUsdt })} USDT · {xpPerEtb} XP = 1
                  ETB)
                </span>
              </div>
            </div>

            {/* Concise 2-pillar redemption guide */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 bg-white/85 dark:bg-white/[0.04] p-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400">
                  <Banknote className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Real Cash &amp; Crypto
                  </p>
                  <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    Pre-fills Withdraw for Telebirr, CBE, or Binance delivery ({payoutTimeLabel}).
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200/80 dark:border-sky-800/50 bg-white/85 dark:bg-white/[0.04] p-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/80 text-sky-600 dark:text-sky-400">
                  <Sparkles className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Instant Perks &amp; Glows
                  </p>
                  <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    Avatar glows, frames, and Ad-Free activate immediately with zero wait.
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Treasury Links */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onOpenWithdraw}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 transition cursor-pointer"
              >
                <Wallet className="size-3.5" />
                Custom Payout
              </button>
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Claim History
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Live Avatar Try-On Studio + Next Unlock Progress */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-sky-200/80 dark:border-white/12 bg-white/95 dark:bg-slate-900/90 p-4 sm:p-5 shadow-md shadow-sky-900/5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  <Eye className="size-3.5" />
                  {previewGlow ? "Live Glow Preview" : "Your Avatar Loadout"}
                </span>
                {previewGlow ? (
                  <button
                    type="button"
                    onClick={() => setPreviewGlow(null)}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    <RotateCcw className="size-2.5" />
                    Reset
                  </button>
                ) : activeGlow ? (
                  <button
                    type="button"
                    onClick={onUnequipGlow}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer"
                  >
                    Unequip glow
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-4">
                <div
                  className={cn(
                    "relative flex shrink-0 items-center justify-center rounded-full p-1 transition-all duration-300",
                    displayedGlowStyle &&
                      cn("ring-4", displayedGlowStyle.ring, displayedGlowStyle.shadow),
                  )}
                >
                  <ProfileFrameAvatar
                    initials={initials}
                    avatarUrl={avatarUrl}
                    frameId={equippedFrame?.id}
                    size="sm"
                    equipped={!!equippedFrame}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {displayedGlowStyle
                      ? displayedGlowStyle.label
                      : equippedFrame
                        ? equippedFrame.name
                        : "Standard Avatar"}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {previewGlow
                      ? "Previewing aura — click any glow card below to compare."
                      : equippedFrame && displayedGlowStyle
                        ? `${equippedFrame.name} + ${displayedGlowStyle.label}`
                        : "Click Try on any Avatar Glow below to preview it live here."}
                  </p>
                  {displayedGlowStyle && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                      <span className={cn("size-2 rounded-full", displayedGlowStyle.dot)} />
                      {previewGlow ? "Preview mode" : "Equipped"}
                    </span>
                  )}
                </div>
              </div>

              {/* Next unlock milestone */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                {nextUnlock ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-600 dark:text-slate-300 truncate">
                        Next unlock:{" "}
                        <strong className="text-slate-900 dark:text-white">
                          {nextUnlock.title}
                        </strong>
                      </span>
                      <span className="shrink-0 font-mono font-bold text-sky-600 dark:text-sky-400">
                        {(nextUnlock.xp - balance).toLocaleString()} XP left
                      </span>
                    </div>
                    <Progress
                      value={Math.min(100, Math.round((balance / nextUnlock.xp) * 100))}
                      className="h-1.5 bg-slate-100 dark:bg-slate-800 [&>div]:bg-gradient-to-r [&>div]:from-sky-500 [&>div]:to-blue-600"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>Your XP covers every reward tier in the catalog!</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. Profile Frames Studio Spotlight Banner ── */}
      <section className="overflow-hidden rounded-2xl border border-amber-200/80 dark:border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-amber-50/40 to-white dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-950 p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="shrink-0 self-start sm:self-center">
              <ProfileFrameAvatar
                initials={initials}
                avatarUrl={avatarUrl}
                frameId={equippedFrame?.id}
                size="md"
                equipped={!!equippedFrame}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  <Sparkles className="size-3" /> Collectible Studio
                </span>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {ownedFramesCount}/{activeFrames.length} Unlocked ({frameProgressPct}%)
                </span>
              </div>

              <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                {equippedFrame ? equippedFrame.name : "Exclusive 3D Profile Frames"}
              </h3>

              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-lg">
                {equippedFrame
                  ? `Active on your avatar (${equippedFrame.rarity}). Browse SSR, Mythic, and Legendary holographic frames in the Studio.`
                  : "Stand out on the leaderboard and header with animated holographic bezels, orbital particles, and 3D crests."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
            {spotlightFrames.length > 0 && (
              <div className="hidden sm:flex items-center -space-x-2">
                {spotlightFrames.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-full bg-white/80 dark:bg-slate-900/90 p-0.5 ring-2 ring-white dark:ring-slate-900 shadow-xs"
                    title={`${f.name} (${f.rarity})`}
                  >
                    <ProfileFrameAvatar
                      initials={initials}
                      frameId={f.id}
                      size="xs"
                      equipped={equippedFrame?.id === f.id}
                      onActivate={onOpenFrames}
                    />
                  </div>
                ))}
              </div>
            )}

            <Button
              type="button"
              onClick={onOpenFrames}
              className="gap-2 rounded-xl bg-brand-navy hover:bg-brand-navy/90 dark:bg-gradient-to-r dark:from-amber-500 dark:to-orange-500 dark:text-slate-950 dark:font-bold text-white shadow-sm cursor-pointer"
            >
              <Layers className="size-4" />
              Explore Frames Studio
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </section>

      {/* ── 3. Command Filter, Search & Sort Bar ── */}
      <section className="space-y-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                Digital Rewards &amp; Payouts
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing {filteredAndSorted.length} of {catalog.length} catalog items
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative flex-1 min-w-[200px] sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search payouts, glows, perks…"
                  aria-label="Search rewards catalog"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 py-1.5 pl-8 pr-7 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-sky-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 transition"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear reward search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Sort dropdown */}
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="size-3.5 text-sky-500 shrink-0" />
                <select
                  aria-label="Sort rewards"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as CatalogSort)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:border-sky-500 focus:outline-none cursor-pointer"
                >
                  <option value="recommended">Recommended</option>
                  <option value="xp-asc">Lowest XP first</option>
                  <option value="xp-desc">Highest XP first</option>
                  <option value="payouts">Cash &amp; Crypto first</option>
                  <option value="cosmetics">Cosmetics &amp; Perks first</option>
                </select>
              </div>
            </div>
          </div>

          {/* Filter Chips */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            {filterChips.map((f) => {
              const isActive = filter === f.key;
              const Icon = f.icon;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                    isActive
                      ? "border-sky-500 bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs"
                      : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:border-sky-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white",
                  )}
                >
                  {Icon && <Icon className="size-3.5" />}
                  <span>{f.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums",
                      isActive
                        ? "bg-white/25 text-white"
                        : "bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 border border-slate-200/70 dark:border-transparent",
                    )}
                  >
                    {f.count}
                  </span>
                </button>
              );
            })}

            {hasActiveControls && (
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                  setSortBy("recommended");
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <RotateCcw className="size-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* ── Empty State ── */}
        {filteredAndSorted.length === 0 && (
          <div className="rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 px-6 text-center">
            <Target className="mx-auto mb-3 size-10 text-slate-300 dark:text-slate-600" />
            <p className="font-serif text-lg font-bold text-slate-900 dark:text-white">
              No rewards match your filter
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {filter === "affordable"
                ? "Keep reading textbooks and taking mock exams to unlock more rewards."
                : "Try clearing your search or switching reward categories."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
                className="rounded-xl text-xs"
              >
                View all rewards
              </Button>
              {query.toLowerCase().includes("frame") && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onOpenFrames}
                  className="rounded-xl text-xs bg-brand-navy text-white"
                >
                  Open Frames Studio
                </Button>
              )}
            </div>
          </div>
        )}

        {/* ── 4. Enhanced Reward Cards Grid ── */}
        {filteredAndSorted.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredAndSorted.map((r) => {
              const kind = kindOf(r.tag, r.title);
              const meta = kindMeta[kind];
              const cardStyle = KIND_CARD_STYLES[kind];
              const Icon = meta.icon;
              const canAfford = balance >= r.xp;
              const isVipCustom = isVipCustomReward(kind, r.title);
              const glowId = glowFromRewardTitle(r.title);
              const glowStyle = kind === "theme" && !isVipCustom ? GLOW_STYLES[glowId] : null;

              const matchedFrame =
                kind === "frame"
                  ? activeFrames.find(
                      (f) =>
                        r.title.toLowerCase().includes(f.name.toLowerCase()) ||
                        f.name.toLowerCase().includes(r.title.toLowerCase()) ||
                        r.title.toLowerCase().includes(f.id.toLowerCase()),
                    )
                  : null;
              const frameOwned = matchedFrame ? isFrameOwned(matchedFrame.id) : false;
              const frameEquipped = matchedFrame ? isFrameEquipped(matchedFrame.id) : false;

              const owned =
                (!isVipCustom && kind === "theme" && isThemeOwned(r.title)) || frameOwned;
              const equipped =
                (!isVipCustom && kind === "theme" && activeGlow === glowId) || frameEquipped;
              const isAdFree = kind === "adfree";
              const adFreeDays = isAdFree ? adFreeDaysFromTitle(r.title) : 0;
              const progressPct = Math.min(100, Math.round((balance / Math.max(1, r.xp)) * 100));
              const xpShortfall = Math.max(0, r.xp - balance);
              const isExpanded = expandedId === r.id;
              const photo = resolveMediaUrl(r.imageUrl);
              const isPreviewing = glowStyle && previewGlow === glowId;

              const etbValue = parseDisplayEtb(r.title, r.xp, xpPerEtb);
              const usdtValue = parseDisplayUsdt(r.title, r.xp, xpPerEtb, etbPerUsdt);

              const canOpenVipSwitcher = isVipCustom && (canAfford || anyVipOwned);
              const ctaDisabled = isVipCustom
                ? !canOpenVipSwitcher
                : equipped || (!owned && !canAfford);

              const ctaLabel = isVipCustom
                ? canAfford
                  ? anyVipOwned
                    ? "Manage / Unlock VIP Glow"
                    : "Choose VIP Glow"
                  : anyVipOwned
                    ? "Switch Owned VIP Glow"
                    : `Need ${xpShortfall.toLocaleString()} XP`
                : owned
                  ? equipped
                    ? "Equipped"
                    : "Equip Now"
                  : canAfford
                    ? isAdFree
                      ? adFreeActive
                        ? `Extend +${adFreeDays}d`
                        : `Activate ${adFreeDays}d`
                      : kind === "theme" || kind === "frame"
                        ? "Unlock & Equip"
                        : kind === "etb"
                          ? `Claim ${etbValue} ETB`
                          : `Claim $${usdtValue} USDT`
                    : `Need ${xpShortfall.toLocaleString()} XP`;

              return (
                <article
                  key={r.id}
                  className={cn(
                    "group flex flex-col overflow-hidden rounded-2xl border bg-white dark:bg-slate-900/95 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg",
                    equipped
                      ? "border-violet-400/80 dark:border-violet-500/70 ring-1 ring-violet-400/20"
                      : owned || canAfford
                        ? "border-sky-300/80 dark:border-sky-700/70"
                        : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700",
                  )}
                >
                  {/* Kind-aware Visual Preview Header */}
                  {photo ? (
                    <div className="relative h-36 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
                        src={photo}
                        alt={r.title}
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span
                        className={cn(
                          "absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md",
                          cardStyle.badge,
                        )}
                      >
                        <Icon className="size-3" />
                        {meta.label}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={cn(
                        "relative flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 px-5 py-4",
                        cardStyle.headerBg,
                      )}
                    >
                      {/* Left Visual */}
                      <div className="flex items-center gap-3 min-w-0">
                        {kind === "usdt" ? (
                          <UsdtLogo size="sm" />
                        ) : kind === "frame" && matchedFrame ? (
                          <ProfileFrameAvatar
                            initials={initials}
                            avatarUrl={avatarUrl}
                            frameId={matchedFrame.id}
                            size="xs"
                            equipped={frameEquipped}
                          />
                        ) : glowStyle ? (
                          <div
                            className={cn(
                              "flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white ring-4 transition-transform group-hover:scale-105",
                              glowStyle.ring,
                              glowStyle.shadow,
                            )}
                          >
                            {initials}
                          </div>
                        ) : (
                          <div
                            className={cn(
                              "flex size-10 shrink-0 items-center justify-center rounded-xl",
                              cardStyle.chip,
                            )}
                          >
                            <Icon className="size-5" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {meta.label}
                          </span>
                          {kind === "etb" ? (
                            <p
                              className={cn(
                                "font-serif text-lg font-black leading-tight",
                                cardStyle.accentText,
                              )}
                            >
                              {etbValue.toLocaleString()} ETB
                            </p>
                          ) : kind === "usdt" ? (
                            <p
                              className={cn(
                                "font-serif text-lg font-black leading-tight",
                                cardStyle.accentText,
                              )}
                            >
                              ${usdtValue} USDT
                            </p>
                          ) : isVipCustom ? (
                            <div className="mt-1 flex items-center gap-1.5">
                              {VIP_GLOW_IDS.map((id) => (
                                <span
                                  key={id}
                                  title={GLOW_STYLES[id].label}
                                  className={cn(
                                    "size-3 rounded-full ring-2 ring-white dark:ring-slate-900",
                                    GLOW_STYLES[id].dot,
                                  )}
                                />
                              ))}
                              <span className="ml-1 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                5 VIP Auras
                              </span>
                            </div>
                          ) : isAdFree ? (
                            <p
                              className={cn(
                                "text-sm font-black leading-tight",
                                cardStyle.accentText,
                              )}
                            >
                              {adFreeDays} Days Clean
                            </p>
                          ) : (
                            <p
                              className={cn(
                                "text-sm font-bold leading-tight truncate",
                                cardStyle.accentText,
                              )}
                            >
                              {glowStyle?.label ?? matchedFrame?.rarity ?? meta.label}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right Status Pill */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide border",
                            equipped
                              ? "border-violet-300 dark:border-violet-700 bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300"
                              : owned || (isAdFree && adFreeActive)
                                ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
                                : canAfford
                                  ? "border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
                                  : "border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400",
                          )}
                        >
                          {equipped ? (
                            <>
                              <Check className="size-2.5" /> Equipped
                            </>
                          ) : owned ? (
                            <>
                              <Check className="size-2.5" /> Owned
                            </>
                          ) : isAdFree && adFreeActive ? (
                            <>
                              <Check className="size-2.5" /> Active
                            </>
                          ) : canAfford ? (
                            <>
                              <Zap className="size-2.5" /> Ready
                            </>
                          ) : (
                            <>
                              <Lock className="size-2.5" /> Locked
                            </>
                          )}
                        </span>

                        {glowStyle && (
                          <button
                            type="button"
                            onClick={() => setPreviewGlow(isPreviewing ? null : glowId)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer",
                              isPreviewing
                                ? "border-sky-400 bg-sky-500 text-white"
                                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-300",
                            )}
                          >
                            <Eye className="size-2.5" />
                            {isPreviewing ? "Previewing" : "Try glow"}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Card Body */}
                  <div className="flex flex-1 flex-col p-5">
                    <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {r.title}
                    </h4>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {r.description || meta.desc}
                    </p>

                    {isAdFree && adFreeActive && (
                      <p className="mt-2 inline-flex items-center gap-1.5 self-start rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/70 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                        <ShieldCheck className="size-3.5" />
                        {adFreeDaysLeft}d remaining · +30d stacks on top
                      </p>
                    )}

                    {/* Price + Value */}
                    <div className="mt-4 flex items-baseline justify-between gap-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3.5 py-2.5">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Cost
                        </p>
                        <p className="text-lg font-black tabular-nums text-slate-900 dark:text-white leading-tight">
                          {r.xp.toLocaleString()}{" "}
                          <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
                            XP
                          </span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Delivery
                        </p>
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {kind === "etb"
                            ? `Telebirr / Bank · ${payoutTimeLabel}`
                            : kind === "usdt"
                              ? `Binance UID · ${payoutTimeLabel}`
                              : "Instant apply"}
                        </p>
                      </div>
                    </div>

                    {/* Progress bar for locked items */}
                    {!owned && !canAfford && (
                      <div className="mt-3 space-y-1.5">
                        <div className="flex justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <span>
                            {balance.toLocaleString()} / {r.xp.toLocaleString()} XP
                          </span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                            {progressPct}%
                          </span>
                        </div>
                        <Progress
                          value={progressPct}
                          className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 [&>div]:bg-gradient-to-r [&>div]:from-sky-500 [&>div]:to-blue-600"
                        />
                      </div>
                    )}

                    {/* Expandable How it Works */}
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : r.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      >
                        <Info className="size-3" />
                        <span>How it works</span>
                        <ChevronRight
                          className={cn("size-3 transition-transform", isExpanded && "rotate-90")}
                        />
                      </button>
                      {isExpanded && (
                        <div className="mt-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/80 px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed animate-in fade-in-0 slide-in-from-top-1 duration-150">
                          {kind === "etb"
                            ? `You'll enter your bank or Telebirr details on the Withdraw page. An admin reviews and sends the ETB (${payoutTimeLabel}) — track its status under History.`
                            : kind === "usdt"
                              ? `You'll enter your Binance UID on the Withdraw page. An admin reviews and sends the USDT (${payoutTimeLabel}) — track its status under History.`
                              : meta.claimNote}
                        </div>
                      )}
                    </div>

                    {/* Action CTA Row */}
                    <div className="mt-auto pt-4 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={ctaDisabled}
                        onClick={() => !ctaDisabled && onRedeem(r)}
                        className={cn(
                          "flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-4 text-xs font-bold transition-all",
                          ctaDisabled
                            ? "cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200/80 dark:border-slate-700/60"
                            : owned && !equipped
                              ? "bg-violet-600 text-white hover:bg-violet-700 shadow-xs active:scale-[0.98] cursor-pointer"
                              : kind === "etb" || kind === "usdt"
                                ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-sm hover:brightness-110 active:scale-[0.98] cursor-pointer"
                                : "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm hover:brightness-110 active:scale-[0.98] cursor-pointer",
                        )}
                      >
                        {equipped && <Check className="size-3.5" />}
                        {!ctaDisabled && !owned && <Sparkles className="size-3.5" />}
                        <span>{ctaLabel}</span>
                      </button>

                      {equipped && kind === "theme" && !isVipCustom && (
                        <button
                          type="button"
                          onClick={onUnequipGlow}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
                        >
                          Unequip
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
