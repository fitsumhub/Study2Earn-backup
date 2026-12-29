import { useState } from "react";
import {
  Check,
  Copy,
  Crown,
  Gift,
  Link2,
  Lock,
  Share2,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useReferral, useReferralBoard } from "@/hooks/use-referral";
import { useReferralTiers } from "@/hooks/use-referral-tiers";
import { useReferralControl } from "@/hooks/use-referral-control";
import { type ReferralRecord } from "@/lib/referral-data";
import type { ReferralPeriod } from "@/lib/referral-control-store";
import { cn } from "@/lib/utils";

const statusStyles: Record<ReferralRecord["status"], string> = {
  pending: "bg-amber-50 text-amber-700",
  signed_up: "bg-blue-50 text-blue-700",
  completed: "bg-emerald-50 text-emerald-700",
};

const statusLabels: Record<ReferralRecord["status"], string> = {
  pending: "Invited",
  signed_up: "Not counted",
  completed: "Counted",
};

export function ReferralPanel() {
  const {
    referrals,
    code,
    referralLink,
    canRefer,
    enabled: serverEnabled,
    leaderboardVisible: serverLeaderboardVisible,
    referrerXp: serverReferrerXp,
    friendBonusXp: serverFriendBonusXp,
    rankRewards: serverRankRewards,
    tiers: serverTiers,
    completed,
    signedUp,
    totalReferralXp,
    nextTier,
    progressToNext,
    copyToClipboard,
  } = useReferral();
  const { tiers: fallbackTiers } = useReferralTiers();
  const control = useReferralControl();
  const programEnabled = serverEnabled ?? control.enabled;
  const leaderboardVisible = serverLeaderboardVisible ?? control.leaderboardVisible;
  const referrerXp = serverReferrerXp ?? control.referrerXp;
  const REFERRAL_FRIEND_BONUS = serverFriendBonusXp ?? control.friendBonusXp;
  const rankRewards = serverRankRewards ?? control.rankRewards;
  const referralTiers = serverTiers.length > 0 ? serverTiers : fallbackTiers;
  const [period, setPeriod] = useState<ReferralPeriod>("all");
  const board = useReferralBoard(period);
  const myRow = board.find((r) => r.mine);

  const copyCode = async () => {
    await copyToClipboard(code);
    toast.success("Referral code copied!");
  };

  const copyLink = async () => {
    await copyToClipboard(referralLink);
    toast.success("Referral link copied — share with classmates!");
  };

  const shareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join Study2Earn",
          text: `Use my referral code ${code} to get ${REFERRAL_FRIEND_BONUS} bonus XP when you sign up!`,
          url: referralLink,
        });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    await copyLink();
  };

  return (
    <section>
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Refer & earn
          </p>
          <h2 className="text-xl font-bold text-slate-900">Referral program</h2>
          <p className="mt-1 max-w-xl text-sm text-slate-500">
            Invite classmates to Study2Earn. Earn XP the moment they sign up with your code.
          </p>
        </div>
        <Badge className="w-fit bg-brand-gold/15 text-brand-gold">
          +{totalReferralXp.toLocaleString()} XP earned
        </Badge>
      </div>

      {!canRefer && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <Lock className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">
              {programEnabled
                ? "Referrals aren't enabled for your account"
                : "Referrals are paused"}
            </p>
            <p className="text-sm text-amber-800/80">
              {programEnabled
                ? leaderboardVisible
                  ? "An admin chooses which students can refer. You can still follow the leaderboard below."
                  : "An admin chooses which students can refer. Existing history stays visible."
                : leaderboardVisible
                  ? "The referral program is switched off right now. Existing history and the leaderboard stay visible."
                  : "The referral program is switched off right now. Existing history stays visible."}
            </p>
          </div>
        </div>
      )}

      {/* Hero referral card */}
      <div
        className={cn(
          "mb-6 overflow-hidden rounded-xl bg-gradient-to-br from-brand-navy via-brand-navy to-[#1a2f5c] p-6 text-white md:p-8",
          !canRefer && "pointer-events-none opacity-50 grayscale",
        )}
      >
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-brand-gold/20">
              <Share2 className="size-6 text-brand-gold" />
            </div>
            <h3 className="font-serif text-2xl font-bold">Your referral code</h3>
            <p className="mt-2 text-sm text-white/70">
              Friends get <strong className="text-brand-gold">{REFERRAL_FRIEND_BONUS} XP</strong> on
              signup. You earn <strong className="text-brand-gold">{referrerXp} XP</strong>{" "}
              instantly for every friend who registers with your code.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Input
                  readOnly
                  value={code}
                  className="border-white/20 bg-white/10 pr-12 font-mono text-lg font-bold tracking-widest text-white placeholder:text-white/40"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="absolute right-1 top-1/2 size-8 -translate-y-1/2 text-white hover:bg-white/10"
                  onClick={copyCode}
                  aria-label="Copy referral code"
                >
                  <Copy className="size-4" />
                </Button>
              </div>
              <Button
                type="button"
                className="gap-2 bg-brand-gold text-[color:var(--accent-foreground,#0f172a)] font-semibold hover:bg-brand-gold/90"
                onClick={shareNative}
              >
                <Share2 className="size-4" />
                Share link
              </Button>
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-white/50">
              <Link2 className="size-3.5 shrink-0" />
              <span className="truncate">{referralLink}</span>
              <button
                type="button"
                onClick={copyLink}
                className="shrink-0 font-semibold text-brand-gold hover:underline"
              >
                Copy
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Invited", value: referrals.length, icon: UserPlus },
              { label: "Signed up", value: signedUp, icon: Users },
              { label: "Completed", value: completed, icon: Check },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/10 bg-white/5 p-4 text-center"
              >
                <stat.icon className="mx-auto size-5 text-brand-gold" />
                <p className="mt-2 font-serif text-2xl font-bold">{stat.value}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">
                  {stat.label}
                </p>
              </div>
            ))}
            <div className="col-span-3 rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/70">
                  {nextTier
                    ? `Next milestone: ${nextTier.count} referrals`
                    : "All milestones unlocked!"}
                </span>
                <span className="font-mono font-bold text-brand-gold">
                  {completed}/{nextTier?.count ?? completed}
                </span>
              </div>
              <Progress value={progressToNext} className="mt-3 h-2 bg-white/10" />
              {nextTier && (
                <p className="mt-2 text-xs text-white/50">
                  Unlock: {nextTier.reward}
                  {nextTier.xpBonus > 0 && ` · +${nextTier.xpBonus} XP bonus`}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* How it works */}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {[
          {
            step: "01",
            title: "Share your code",
            desc: "Send your link or code to friends via Telegram, WhatsApp, or campus groups.",
            icon: Share2,
          },
          {
            step: "02",
            title: "They sign up",
            desc: `Your friend registers with your code and gets ${REFERRAL_FRIEND_BONUS} bonus XP instantly.`,
            icon: UserPlus,
          },
          {
            step: "03",
            title: "You both earn",
            desc: `You earn ${referrerXp} XP instantly for every friend who joins with your code.`,
            icon: Gift,
          },
        ].map((item) => (
          <div key={item.step} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-brand-gold">{item.step}</span>
              <item.icon className="size-4 text-slate-500" />
            </div>
            <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
            <p className="mt-1 text-xs text-slate-500">{item.desc}</p>
          </div>
        ))}
      </div>

      {leaderboardVisible && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Crown className="size-4 text-brand-gold" />
              <h3 className="text-sm font-semibold text-slate-900">Top referrers</h3>
            </div>
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              {(
                [
                  ["week", "This week"],
                  ["month", "This month"],
                  ["all", "All time"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPeriod(key)}
                  className={cn(
                    "rounded-md px-2.5 py-1 transition",
                    period === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {rankRewards.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">
              Rank rewards:{" "}
              {rankRewards
                .slice()
                .sort((a, b) => a.rank - b.rank)
                .map((r) => `#${r.rank} ${r.label} +${r.xp.toLocaleString()} XP`)
                .join(" · ")}
            </p>
          )}
          <div className="mt-4 space-y-2">
            {board.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                No referrals in this period yet — be the first!
              </p>
            ) : (
              board.slice(0, 10).map((row) => (
                <div
                  key={row.userId}
                  className={cn(
                    "flex items-center gap-3 rounded-lg border p-3",
                    row.mine ? "border-brand-gold/50 bg-brand-gold/10" : "border-slate-100",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                      row.rank === 1
                        ? "bg-amber-100 text-amber-700"
                        : row.rank === 2
                          ? "bg-slate-200 text-slate-700"
                          : row.rank === 3
                            ? "bg-orange-100 text-orange-700"
                            : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {row.rank}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                    {row.name}
                    {row.mine && (
                      <span className="ml-2 text-[10px] font-bold uppercase text-brand-gold">
                        You
                      </span>
                    )}
                  </p>
                  <span className="text-xs text-slate-500">
                    {row.count} referral{row.count !== 1 ? "s" : ""}
                  </span>
                </div>
              ))
            )}
            {!myRow && board.length > 0 && (
              <p className="pt-1 text-center text-xs text-slate-400">
                You have no referrals in this period yet.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Referral history */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Your referrals</h3>
          <p className="mt-1 text-sm text-slate-500">Track friends you&apos;ve invited</p>
          <div className="mt-5 space-y-3">
            {referrals.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No referrals yet — share your code to get started!
              </p>
            ) : (
              referrals.map((ref) => (
                <div
                  key={ref.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{ref.name}</p>
                    <p className="truncate text-xs text-slate-500">{ref.university}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{ref.date}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge
                      variant="secondary"
                      className={cn("capitalize", statusStyles[ref.status])}
                    >
                      {statusLabels[ref.status]}
                    </Badge>
                    {ref.xpEarned > 0 && (
                      <p className="mt-2 font-mono text-sm font-bold text-brand-gold">
                        +{ref.xpEarned} XP
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Milestone tiers */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Trophy className="size-4 text-brand-gold" />
            <h3 className="text-sm font-semibold text-slate-900">Referral milestones</h3>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Hit referral targets to unlock bonus XP and badges
          </p>
          <div className="mt-5 space-y-3">
            {referralTiers.map((tier) => {
              const unlocked = completed >= tier.count;
              return (
                <div
                  key={tier.id ?? tier.count}
                  className={cn(
                    "flex items-center gap-4 rounded-lg border p-4 transition",
                    unlocked
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-100 bg-slate-50/50",
                  )}
                >
                  <div
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full font-bold",
                      unlocked ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500",
                    )}
                  >
                    {unlocked ? <Check className="size-5" /> : tier.count}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">
                      {tier.count} referral{tier.count !== 1 ? "s" : ""}
                    </p>
                    <p className="text-sm text-slate-500">{tier.reward}</p>
                  </div>
                  {tier.xpBonus > 0 && (
                    <span
                      className={cn(
                        "shrink-0 font-mono text-sm font-bold",
                        unlocked ? "text-emerald-700" : "text-slate-400",
                      )}
                    >
                      +{tier.xpBonus} XP
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
