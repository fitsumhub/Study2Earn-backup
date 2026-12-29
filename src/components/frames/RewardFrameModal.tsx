import { BookOpen, Moon, Sparkles, Sun, Trophy, X, Zap } from "lucide-react";
import { useState } from "react";

import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { FrameProgress } from "@/components/frames/FrameProgress";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { RarityBadge } from "@/components/frames/RarityBadge";
import { RewardFrameUnlock } from "@/components/frames/RewardFrameUnlock";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { use3DCardTilt } from "@/hooks/use-3d-card-tilt";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { triggerClickBurst } from "@/lib/click-burst";
import { frameAudio } from "@/lib/frame-audio";
import { RARITY_META, getCollectionMeta, type ProfileFrame } from "@/lib/frame-data";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

interface RewardFrameModalProps {
  frame: ProfileFrame | null;
  open: boolean;
  userXp: number;
  owned: boolean;
  equipped: boolean;
  initials: string;
  avatarUrl?: string;
  onClose: () => void;
  onUnlock: (frame: ProfileFrame) => boolean | Promise<boolean>;
  onEquip: (frameId: string) => void;
  onUnequip?: () => void;
}

type StageSize = "md" | "lg" | "xl";

export function RewardFrameModal({
  frame,
  open,
  userXp,
  owned,
  equipped,
  initials,
  avatarUrl,
  onClose,
  onUnlock,
  onEquip,
  onUnequip,
}: RewardFrameModalProps) {
  const [unlocking, setUnlocking] = useState(false);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [backdrop, setBackdrop] = useState<"dark" | "light">("dark");
  const [stageSize, setStageSize] = useState<StageSize>("xl");
  const { ref: stageRef, tiltHandlers: stageTilt } = use3DCardTilt<HTMLDivElement>({ maxDeg: 5 });
  const { config: rewardsControl } = useRewardsControl();

  if (!frame) return null;

  const meta = RARITY_META[frame.rarity];
  const colMeta = getCollectionMeta(frame.collection);
  const accent = frame.accentHex ?? meta.rimHex;
  const isXpFrame = frame.type === "xp";
  const canAfford = isXpFrame && !!frame.price && userXp >= frame.price;
  const etbHint = isXpFrame && frame.price ? calcXpToEtb(frame.price, rewardsControl) : null;

  const handleUnlock = async (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickBurst(e, accent, { sparkCount: 10, radius: 74 });
    const success = await onUnlock(frame);
    if (success) {
      frameAudio.playEquipFanfare();
      setUnlocking(true);
    }
  };

  const handleSkip = () => {
    setUnlocking(false);
    setJustUnlocked(true);
  };

  const handleEquip = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (e) triggerClickBurst(e, accent, { sparkCount: 8, radius: 64 });
    onEquip(frame.id);
    setUnlocking(false);
    setJustUnlocked(false);
    onClose();
  };

  const handleClose = () => {
    setUnlocking(false);
    setJustUnlocked(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent
        className="max-w-lg sm:max-w-xl overflow-hidden p-0 rounded-3xl border border-white/25 bg-card"
        style={{
          boxShadow: `0 0 70px -10px ${meta.auraColor}, 0 32px 90px -16px rgba(2,6,23,0.72)`,
        }}
      >
        <DialogTitle className="sr-only">{frame.name} Profile Frame</DialogTitle>
        <DialogDescription className="sr-only">
          {frame.rarity} frame: {frame.description}
        </DialogDescription>

        {/* Top Metallic Rarity Ribbon */}
        <div
          className="relative z-20 h-1.5 w-full shrink-0"
          style={{ background: meta.gradientBar }}
        />

        {/* Custom Close Button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close frame showcase"
          className="s2e-lux-press absolute right-4 top-5 z-30 flex size-9 items-center justify-center rounded-full border border-white/20 bg-slate-950/60 text-white backdrop-blur-md transition hover:bg-slate-900 cursor-pointer"
        >
          <X className="size-4" />
        </button>

        {/* ── Unlock animation sequence ── */}
        {unlocking && (
          <div className="p-6">
            <RewardFrameUnlock
              frame={frame}
              initials={initials}
              avatarUrl={avatarUrl}
              onEquip={() => handleEquip()}
              onSkip={handleSkip}
            />
          </div>
        )}

        {/* ── Post-skip equip prompt ── */}
        {!unlocking && justUnlocked && (
          <div className="flex flex-col items-center gap-5 p-8 text-center">
            <ProfileFrameAvatar
              initials={initials}
              avatarUrl={avatarUrl}
              frameId={frame.id}
              previewFrame={frame}
              size="xl"
              equipped
            />
            <div>
              <RarityBadge rarity={frame.rarity} showTier />
              <p className="mt-2 font-serif text-2xl font-bold text-slate-900 dark:text-white">
                {frame.name} unlocked!
              </p>
              <p className="mt-1 text-sm text-slate-500">Ready to showcase on your profile</p>
            </div>
            <button
              type="button"
              onClick={handleEquip}
              className="s2e-lux-press admin-sheen-btn rounded-xl bg-[#0b1f3f] px-8 py-3.5 text-sm font-bold text-white transition hover:bg-[#132b54] shadow-xl cursor-pointer"
            >
              Equip Frame
            </button>
          </div>
        )}

        {/* ── Expanded Luxury 3D Vault Showcase ── */}
        {!unlocking && !justUnlocked && (
          <>
            {/* Interactive 3D Pedestal Stage */}
            <div
              ref={stageRef}
              {...stageTilt}
              data-rarity={frame.rarity}
              style={{ ["--frame-accent" as string]: accent }}
              className={cn(
                "frame-3d-card frame-3d-stage group relative flex flex-col items-center gap-4 px-6 pb-6 pt-7 overflow-hidden transition-colors duration-300",
                backdrop === "dark"
                  ? "bg-[radial-gradient(circle_at_50%_38%,#163261_0%,#091224_62%,#050911_100%)] text-white"
                  : "bg-[radial-gradient(circle_at_50%_38%,#ffffff_0%,#f1f5f9_85%)] text-slate-900",
              )}
            >
              {/* Stage Controls: Size & Backdrop */}
              <div className="relative z-20 flex w-full items-center gap-1.5 pr-10">
                <div
                  className={cn(
                    "inline-flex items-center rounded-lg border p-0.5 backdrop-blur-md",
                    backdrop === "dark"
                      ? "border-white/15 bg-white/10"
                      : "border-slate-300/70 bg-white/80",
                  )}
                >
                  {(["md", "lg", "xl"] as StageSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setStageSize(sz)}
                      className={cn(
                        "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer transition-colors",
                        stageSize === sz
                          ? "bg-[#ea580c] text-white"
                          : backdrop === "dark"
                            ? "text-slate-300 hover:text-white"
                            : "text-slate-500 hover:text-slate-900",
                      )}
                    >
                      {sz}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setBackdrop((b) => (b === "dark" ? "light" : "dark"))}
                  aria-label={
                    backdrop === "dark" ? "Switch to light stage" : "Switch to dark stage"
                  }
                  className={cn(
                    "grid size-7 place-items-center rounded-lg border backdrop-blur-md cursor-pointer transition-colors",
                    backdrop === "dark"
                      ? "border-white/15 bg-white/10 text-slate-200 hover:text-white"
                      : "border-slate-300/70 bg-white/80 text-slate-600 hover:text-slate-900",
                  )}
                >
                  {backdrop === "dark" ? (
                    <Sun className="size-3.5" />
                  ) : (
                    <Moon className="size-3.5" />
                  )}
                </button>
              </div>

              {/* Ambient glow blooms */}
              <div
                aria-hidden
                className="pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[72px] opacity-45 group-hover:opacity-70 transition-opacity duration-500"
                style={{ backgroundColor: accent }}
              />
              <span aria-hidden className="frame-3d-orbit-ring" />
              <span aria-hidden className="frame-3d-orbit-ring frame-3d-orbit-ring--secondary" />

              {/* Hero 3D Frame Avatar */}
              <div className="frame-3d-avatar-lift relative z-10 my-2">
                <ProfileFrameAvatar
                  initials={initials}
                  avatarUrl={avatarUrl}
                  frameId={frame.id}
                  previewFrame={frame}
                  size={stageSize}
                  equipped={equipped}
                />
              </div>

              {/* Title & Metadata Badges */}
              <div className="frame-3d-info-lift relative z-10 text-center space-y-1.5">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <RarityBadge rarity={frame.rarity} showTier />
                  {(frame.editionLabel || colMeta) && (
                    <span
                      className={cn(
                        "rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide backdrop-blur-sm",
                        backdrop === "dark"
                          ? "border-white/20 bg-white/10 text-slate-100"
                          : "border-slate-200 bg-white/90 text-slate-700",
                      )}
                    >
                      {frame.editionLabel || colMeta?.shortLabel}
                    </span>
                  )}
                </div>
                <h2
                  className={cn(
                    "font-serif text-2xl sm:text-3xl font-bold tracking-tight",
                    backdrop === "dark" ? "text-white" : "text-slate-900",
                  )}
                >
                  {frame.name}
                </h2>
                {frame.tagline && (
                  <p
                    className={cn(
                      "text-xs font-medium",
                      backdrop === "dark" ? "text-slate-300" : "text-slate-600",
                    )}
                  >
                    {frame.tagline}
                  </p>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="space-y-4 p-6">
              <p className="text-center text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {frame.description}
              </p>

              {/* 3D Insignia & Material Finish Spotlight */}
              <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-muted/40 p-3.5">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-card shadow-xs border border-border">
                  <Education3DIcon theme={frame.theme} size={30} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {meta.materialFinish} · 3D Insignia
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {frame.themeLabel}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click the frame above to play its harmonic chime & shockwave.
                  </p>
                </div>
              </div>

              {/* Price / Requirement */}
              <div
                className="rounded-2xl border p-4 bg-card shadow-xs"
                style={{ borderColor: `${accent}44` }}
              >
                {isXpFrame && frame.price ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        XP Required
                      </span>
                      <div className="text-right">
                        <span className="font-bold tabular-nums text-slate-900 dark:text-white text-base">
                          {frame.price.toLocaleString()}{" "}
                          <span className="text-xs font-medium text-slate-400">XP</span>
                        </span>
                        {etbHint !== null && etbHint > 0 && (
                          <span className="ml-2 rounded-md bg-orange-500/12 px-1.5 py-0.5 text-[10px] font-bold text-[#c2410c] dark:text-orange-300">
                            ≈ {etbHint.toLocaleString()} ETB
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Your Balance
                      </span>
                      <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                        {userXp.toLocaleString()}{" "}
                        <span className="text-xs font-medium text-slate-400">XP</span>
                      </span>
                    </div>

                    {!owned && (
                      <FrameProgress
                        current={userXp}
                        required={frame.price}
                        rarity={frame.rarity}
                      />
                    )}
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/12 text-[#ea580c]">
                      <Trophy className="size-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#ea580c]">
                        Achievement Requirement
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {frame.requirement?.label}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {frame.requirement?.description}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* CTA */}
              <div className="space-y-2">
                {owned ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleEquip}
                      disabled={equipped}
                      className={cn(
                        "s2e-lux-press admin-sheen-btn w-full rounded-xl py-3 text-sm font-bold transition cursor-pointer",
                        equipped
                          ? "cursor-default bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-[#0b1f3f] text-white hover:bg-[#132b54] shadow-lg",
                      )}
                    >
                      {equipped ? "✓ Currently Equipped" : "Equip Frame"}
                    </button>
                    {equipped && onUnequip && (
                      <button
                        type="button"
                        onClick={() => {
                          onUnequip();
                          onClose();
                        }}
                        className="s2e-lux-press w-full rounded-xl border border-border py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-muted hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        Unequip this frame
                      </button>
                    )}
                  </div>
                ) : isXpFrame ? (
                  <>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={(e) => void handleUnlock(e)}
                      className={cn(
                        "s2e-lux-press admin-sheen-btn flex items-center justify-center gap-2 w-full rounded-xl py-3.5 text-sm font-bold transition cursor-pointer",
                        canAfford
                          ? "bg-[#ea580c] text-white hover:bg-[#c2410c] shadow-lg shadow-orange-950/30"
                          : "cursor-not-allowed bg-muted text-slate-400",
                      )}
                    >
                      {canAfford ? (
                        <>
                          <Sparkles className="size-4" />
                          Unlock Frame ({frame.price?.toLocaleString()} XP)
                        </>
                      ) : (
                        "Not Enough XP to Unlock"
                      )}
                    </button>
                    {!canAfford && (
                      <button
                        type="button"
                        onClick={handleClose}
                        className="s2e-lux-press flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:border-slate-400 transition cursor-pointer"
                      >
                        <Zap className="size-3.5 text-[#ea580c]" />
                        Earn More XP →
                      </button>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl bg-[#0b1f3f]/[0.05] dark:bg-slate-800/70 px-4 py-3 text-center border border-[#0b1f3f]/15 dark:border-slate-700">
                    <p className="flex items-center justify-center gap-2 text-sm font-semibold text-[#0b1f3f] dark:text-slate-100">
                      <BookOpen className="size-4 text-[#ea580c]" />
                      Complete the academic achievement to unlock
                    </p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
