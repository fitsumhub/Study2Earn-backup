import { Check, Lock, Sparkles, Trophy, Zap, Eye } from "lucide-react";

import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { RarityBadge } from "@/components/frames/RarityBadge";
import { FrameProgress } from "@/components/frames/FrameProgress";
import { use3DCardTilt } from "@/hooks/use-3d-card-tilt";
import { triggerClickBurst } from "@/lib/click-burst";
import { frameAudio } from "@/lib/frame-audio";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { getCollectionMeta, RARITY_META, withHexAlpha, type ProfileFrame } from "@/lib/frame-data";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

interface RewardFrameCardProps {
  frame: ProfileFrame;
  userXp: number;
  owned: boolean;
  equipped: boolean;
  initials: string;
  avatarUrl?: string;
  onPreview: () => void;
  onTryOn?: () => void;
}

export function RewardFrameCard({
  frame,
  userXp,
  owned,
  equipped,
  initials,
  avatarUrl,
  onPreview,
  onTryOn,
}: RewardFrameCardProps) {
  const { config: rewardsControl } = useRewardsControl();
  const { ref, tiltHandlers } = use3DCardTilt<HTMLDivElement>({ maxDeg: 6.5 });
  const meta = RARITY_META[frame.rarity];
  const collectionMeta = getCollectionMeta(frame.collection);
  const accentGlow = withHexAlpha(frame.accentHex, 0.85, meta.glowColor);
  const accentAura = withHexAlpha(frame.accentHex, 0.55, meta.auraColor);
  const accentHex = frame.accentHex ?? meta.rimHex;
  const isXpFrame = frame.type === "xp";
  const canAfford = isXpFrame && !!frame.price && userXp >= frame.price;
  const isLocked = !owned;

  // Status badge config
  const statusBadge = equipped
    ? { label: "Equipped", cls: "bg-violet-50 text-violet-700 border-violet-200" }
    : owned
      ? { label: "Owned", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
      : canAfford
        ? { label: "Ready", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
        : { label: "Locked", cls: "bg-slate-100 text-slate-400 border-slate-200" };

  // Distinctive Card Atmosphere per Rarity
  const rarityAtmosphere = {
    SSR: "border-amber-300/80 bg-gradient-to-b from-amber-500/10 via-cyan-500/5 to-white hover:border-amber-400 shadow-amber-500/10",
    MYTHIC:
      "border-cyan-300/80 bg-gradient-to-b from-cyan-500/10 via-purple-500/5 to-white hover:border-cyan-400 shadow-cyan-500/10",
    LEGENDARY:
      "border-amber-200 bg-gradient-to-b from-amber-500/10 via-amber-50/50 to-white hover:border-amber-300 shadow-amber-500/10",
    EPIC: "border-purple-200 bg-gradient-to-b from-purple-500/10 via-purple-50/50 to-white hover:border-purple-300 shadow-purple-500/10",
    RARE: "border-blue-200 bg-gradient-to-b from-blue-500/10 via-blue-50/50 to-white hover:border-blue-300 shadow-blue-500/10",
    COMMON:
      "border-slate-200 bg-gradient-to-b from-emerald-500/10 via-slate-50/50 to-white hover:border-slate-300 shadow-slate-500/5",
  }[frame.rarity];

  // Card border & glow
  const cardBorder = equipped
    ? "border-2 border-brand-gold ring-2 ring-brand-gold/40 shadow-xl"
    : owned || canAfford
      ? "border shadow-sm"
      : "border hover:border-slate-300 shadow-xs";

  const cardGlow = equipped
    ? {
        boxShadow: `0 0 0 2px ${meta.glowColor}, 0 16px 44px ${meta.auraColor}`,
        ["--frame-accent" as string]: accentHex,
      }
    : { ["--frame-accent" as string]: accentHex };

  // ETB value hint for XP frames
  const etbHint = isXpFrame && frame.price ? calcXpToEtb(frame.price, rewardsControl) : null;

  return (
    <div
      ref={ref}
      {...tiltHandlers}
      data-rarity={frame.rarity}
      className={cn(
        "frame-3d-card group relative flex flex-col justify-between overflow-hidden rounded-2xl cursor-pointer",
        rarityAtmosphere,
        cardBorder,
      )}
      style={cardGlow}
      onClick={(e) => {
        const fromAvatar =
          e.target instanceof Element && !!e.target.closest('[aria-label$="frame"]');
        if (!fromAvatar) {
          frameAudio.playChime(frame.rarity);
          triggerClickBurst(e, accentHex, { sparkCount: 8, radius: 60 });
        }
        onPreview();
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onPreview()}
    >
      {/* ── Ambient Background Glow Bloom ── */}
      <div
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(circle, ${accentAura} 0%, transparent 70%)`,
          opacity: equipped ? 0.9 : canAfford ? 0.6 : 0.3,
        }}
      />

      {/* ── Top Rarity Shimmer Ribbon ── */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-1.5 rounded-t-2xl z-10"
        style={{
          background: meta.gradientBar,
        }}
      />

      <div className="p-4 sm:p-5">
        {/* ── Top row: rarity + status badge ── */}
        <div className="relative z-10 mb-3 flex items-center justify-between">
          <RarityBadge rarity={frame.rarity} />
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide backdrop-blur-xs shadow-2xs",
              statusBadge.cls,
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
            ) : canAfford ? (
              <>
                <Zap className="size-2.5 animate-pulse text-amber-500" /> Ready
              </>
            ) : (
              <>
                <Lock className="size-2.5" /> Locked
              </>
            )}
          </span>
        </div>

        {/* ── Frame avatar preview with 3D showcase pedestal ── */}
        <div className="frame-3d-stage relative flex justify-center py-6">
          {/* Subtle theatrical pedestal reflection */}
          <div
            className="pointer-events-none absolute bottom-1 h-3.5 w-24 rounded-full blur-xs opacity-40 transition-all duration-300 group-hover:w-28 group-hover:opacity-80"
            style={{
              background: `radial-gradient(ellipse at center, ${accentGlow} 0%, rgba(15,23,42,0.3) 60%, transparent 100%)`,
            }}
          />
          <span aria-hidden className="frame-3d-orbit-ring" />
          <span aria-hidden className="frame-3d-orbit-ring frame-3d-orbit-ring--secondary" />

          <div className="frame-3d-avatar-lift relative z-10">
            <ProfileFrameAvatar
              initials={initials}
              avatarUrl={avatarUrl}
              frameId={frame.id}
              previewFrame={frame}
              size="md"
              equipped={equipped}
            />

            {/* Small lock pill if locked and cannot afford */}
            {isLocked && !canAfford && (
              <div className="absolute -bottom-1 -right-1 flex size-5.5 items-center justify-center rounded-full bg-slate-900/90 text-white shadow-md border border-white/30 backdrop-blur-xs">
                <Lock className="size-2.5 text-slate-300" />
              </div>
            )}
          </div>
        </div>

        {/* ── 3D Theme Insignia Pill ── */}
        <div className="frame-3d-info-lift">
          <div className="mb-2.5 flex items-center justify-between gap-1.5 rounded-xl bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 border border-slate-200/80 shadow-2xs backdrop-blur-xs">
            <span className="flex min-w-0 items-center gap-1.5">
              <Education3DIcon theme={frame.theme} size={16} className="shrink-0" />
              <span className="truncate">{frame.themeLabel}</span>
            </span>
            {(frame.editionLabel || collectionMeta) && (
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-600">
                {frame.editionLabel || collectionMeta?.shortLabel}
              </span>
            )}
          </div>

          {/* ── Frame Info ── */}
          <div className="space-y-1">
            <h3 className="font-bold leading-snug text-slate-900 text-sm">{frame.name}</h3>
            {frame.tagline && (
              <p className="text-[10px] font-semibold text-slate-600">{frame.tagline}</p>
            )}
            <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-500">
              {frame.description}
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100/80 bg-white/50 p-4 pt-3 backdrop-blur-xs">
        {/* ── Price / requirement ── */}
        <div className="mb-3">
          {isXpFrame && frame.price ? (
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1">
                <span className="font-bold tabular-nums text-slate-900 text-base">
                  {frame.price.toLocaleString()}
                </span>
                <span className="text-xs font-semibold text-slate-400">XP</span>
                {frame.rarity === "SSR" && <Sparkles className="ml-1 size-3 text-amber-500" />}
              </div>
              {etbHint !== null && etbHint > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200/80">
                  ≈ {etbHint} ETB
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-violet-700">
              <Trophy className="size-3.5" />
              Special Milestone Unlock
            </div>
          )}
        </div>

        {/* ── XP progress bar (locked XP frames) ── */}
        {isLocked && isXpFrame && frame.price && !canAfford && (
          <div className="mb-3">
            <FrameProgress current={userXp} required={frame.price} rarity={frame.rarity} />
          </div>
        )}

        {/* ── Achievement requirement ── */}
        {isLocked && !isXpFrame && frame.requirement && (
          <p className="mb-3 rounded-xl bg-violet-50/80 border border-violet-100 px-2.5 py-1.5 text-[11px] font-medium text-violet-700 leading-relaxed">
            {frame.requirement.label}
          </p>
        )}

        {/* ── Action buttons ── */}
        <div className="flex items-center gap-2">
          {onTryOn && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTryOn();
              }}
              className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800 transition-all flex items-center justify-center gap-1.5 shadow-2xs"
              title="Try on this frame in the 3D Virtual Fitting Room"
            >
              <Sparkles className="size-3 text-amber-500" />
              <span>Try On</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreview();
            }}
            className={cn(
              "rounded-xl py-2 text-xs font-bold transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-xs",
              onTryOn ? "flex-1" : "w-full py-2.5",
              equipped
                ? "bg-violet-600 text-white hover:bg-violet-700 shadow-violet-500/20"
                : owned
                  ? "bg-slate-900 text-white hover:bg-slate-800"
                  : canAfford
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-extrabold hover:from-amber-400 hover:to-amber-500 shadow-md shadow-amber-500/25"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
            )}
          >
            {equipped ? (
              <>
                <Check className="size-3.5" /> Equipped
              </>
            ) : owned ? (
              <>
                <Eye className="size-3.5" /> Equip
              </>
            ) : canAfford ? (
              <>
                <Zap className="size-3.5" /> Unlock
              </>
            ) : (
              <>
                <Eye className="size-3.5" /> Details
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
