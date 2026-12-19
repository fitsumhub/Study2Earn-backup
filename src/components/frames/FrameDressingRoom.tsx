import { useState, useMemo } from "react";
import {
  Award,
  Check,
  ChevronRight,
  Eye,
  GraduationCap,
  Layers,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";

import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { RarityBadge } from "@/components/frames/RarityBadge";
import { FrameProgress } from "@/components/frames/FrameProgress";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { frameAudio } from "@/lib/frame-audio";
import { RARITY_META, type ProfileFrame, type Rarity } from "@/lib/frame-data";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

type PreviewContext = "stage" | "leaderboard" | "navbar" | "certificate";
type PreviewSize = "xs" | "sm" | "md" | "lg" | "xl";

interface FrameDressingRoomProps {
  activeFrame: ProfileFrame | null;
  equippedFrameId: string | null;
  initials: string;
  avatarUrl?: string;
  userXp: number;
  userName: string;
  userUniversity?: string;
  isOwned: boolean;
  isEquipped: boolean;
  allFrames: ProfileFrame[];
  onEquip: (id: string) => void;
  onUnequip: () => void;
  onUnlock: (frame: ProfileFrame) => void;
  onSelectFrame: (frame: ProfileFrame) => void;
}

export function FrameDressingRoom({
  activeFrame,
  equippedFrameId,
  initials,
  avatarUrl,
  userXp,
  userName,
  userUniversity,
  isOwned,
  isEquipped,
  allFrames,
  onEquip,
  onUnequip,
  onUnlock,
  onSelectFrame,
}: FrameDressingRoomProps) {
  const [context, setContext] = useState<PreviewContext>("stage");
  const [size, setSize] = useState<PreviewSize>("lg");
  const [audioMuted, setAudioMuted] = useState<boolean>(() => frameAudio.isMuted());
  const { config: rewardsControl } = useRewardsControl();

  const meta = activeFrame ? RARITY_META[activeFrame.rarity] : null;
  const isXpFrame = activeFrame?.type === "xp";
  const canAfford = isXpFrame && !!activeFrame?.price && userXp >= activeFrame.price;
  const etbHint =
    isXpFrame && activeFrame?.price ? calcXpToEtb(activeFrame.price, rewardsControl) : null;

  const handleToggleSound = () => {
    const nextMuted = frameAudio.toggleMute();
    setAudioMuted(nextMuted);
    if (!nextMuted && activeFrame) {
      frameAudio.playChime(activeFrame.rarity);
    }
  };

  const handleSelect = (frame: ProfileFrame) => {
    frameAudio.playChime(frame.rarity);
    onSelectFrame(frame);
  };

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 text-white shadow-2xl">
      {/* ── Ambient Background Lighting ── */}
      <div
        className="pointer-events-none absolute -left-20 -top-20 h-96 w-96 rounded-full blur-[100px] transition-all duration-700 opacity-60"
        style={{
          background: meta
            ? `radial-gradient(circle, ${meta.auraColor} 0%, transparent 70%)`
            : "transparent",
        }}
      />
      <div
        className="pointer-events-none absolute -right-20 -bottom-20 h-96 w-96 rounded-full blur-[120px] transition-all duration-700 opacity-40"
        style={{
          background: meta
            ? `radial-gradient(circle, ${meta.glowColor} 0%, transparent 70%)`
            : "transparent",
        }}
      />

      {/* ── Header Bar: Studio Title, Controls & Context Tabs ── */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-400/30">
            <Sparkles className="size-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Interactive 3D Studio
              </span>
              <span className="rounded-md bg-white/10 px-1.5 py-0.2 text-[10px] font-mono text-slate-300">
                Virtual Fitting Room
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-200">
              Live Holographic Avatar Showcase
            </h3>
          </div>
        </div>

        {/* View mode switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 backdrop-blur-xs overflow-x-auto scrollbar-none max-w-full shrink-0">
          {[
            { id: "stage" as const, label: "3D Stage", icon: Sparkles },
            { id: "leaderboard" as const, label: "Leaderboard", icon: Trophy },
            { id: "navbar" as const, label: "Navbar", icon: Layers },
            { id: "certificate" as const, label: "Certificate", icon: Award },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = context === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setContext(tab.id)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-2 sm:px-2.5 py-1 text-xs font-semibold transition-all",
                  isActive
                    ? "bg-amber-400 text-slate-950 shadow-md font-bold"
                    : "text-slate-300 hover:text-white hover:bg-white/10",
                )}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sound FX & Reset buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSound}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all",
              audioMuted
                ? "border-white/10 bg-white/5 text-slate-400 hover:text-slate-200"
                : "border-amber-400/40 bg-amber-400/20 text-amber-300 hover:bg-amber-400/30",
            )}
            title={audioMuted ? "Enable Sound FX" : "Mute Sound FX"}
          >
            {audioMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
            <span className="hidden sm:inline">{audioMuted ? "Muted" : "Sound ON"}</span>
          </button>

          {equippedFrameId && activeFrame?.id !== equippedFrameId && (
            <button
              type="button"
              onClick={() => {
                const eq = allFrames.find((f) => f.id === equippedFrameId);
                if (eq) handleSelect(eq);
              }}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10"
              title="Revert to your currently equipped frame"
            >
              <RotateCcw className="size-3" />
              <span className="hidden sm:inline">Reset to Fitted</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Main Showcase Area ── */}
      <div className="relative z-10 grid grid-cols-1 gap-6 p-6 lg:grid-cols-12 lg:items-center">
        {/* Left Column: Visual Stage / Mockup Preview */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-radial from-slate-800/80 via-slate-900/90 to-slate-950 p-6 min-h-[300px] shadow-inner lg:col-span-7">
          {context === "stage" && (
            <div className="flex flex-col items-center">
              {/* Size switch selector */}
              <div className="mb-5 flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/40 p-1">
                {(["xs", "sm", "md", "lg", "xl"] as PreviewSize[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    className={cn(
                      "rounded-lg px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider transition-all",
                      size === s
                        ? "bg-amber-400 text-slate-950 shadow-sm"
                        : "text-slate-400 hover:text-white",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* 3D Stage Pedestal */}
              <div className="relative flex items-center justify-center py-6">
                {/* Luminous Floor Spotlight Ring */}
                <div
                  className="absolute -bottom-4 h-16 w-48 rounded-full blur-md opacity-80 transition-all duration-700"
                  style={{
                    background: meta
                      ? `radial-gradient(ellipse, ${meta.glowColor} 0%, transparent 75%)`
                      : "transparent",
                    transform: "perspective(300px) rotateX(65deg)",
                  }}
                />

                <ProfileFrameAvatar
                  initials={initials}
                  avatarUrl={avatarUrl}
                  frameId={activeFrame?.id}
                  size={size}
                  equipped={isEquipped}
                />
              </div>

              <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400 font-medium">
                <span className="inline-block size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Hover or drag over the frame to experience 3D parallax tilt & holographic foil
              </div>
            </div>
          )}

          {context === "leaderboard" && (
            <div className="w-full max-w-md">
              <p className="mb-3 text-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                National Leaderboard Preview (Rank #1 Scholar Card)
              </p>
              <div className="flex items-center justify-between rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-slate-900 to-slate-900 p-4 shadow-xl shadow-amber-500/10">
                <div className="flex items-center gap-3.5">
                  <div className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 font-black text-slate-950 text-sm shadow-md">
                    #1
                  </div>
                  <ProfileFrameAvatar
                    initials={initials}
                    avatarUrl={avatarUrl}
                    frameId={activeFrame?.id}
                    size="sm"
                    equipped={isEquipped}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-white text-sm">{userName}</p>
                      {activeFrame && (
                        <RarityBadge rarity={activeFrame.rarity} className="text-[9px]" />
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      {userUniversity || "Addis Ababa University"}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-black text-amber-400">
                    {(userXp || 25400).toLocaleString()} XP
                  </p>
                  <p className="text-[10px] text-slate-400 font-semibold">National Valedictorian</p>
                </div>
              </div>
            </div>
          )}

          {context === "navbar" && (
            <div className="w-full max-w-md">
              <p className="mb-3 text-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Desktop Navigation Header Preview
              </p>
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-2.5 backdrop-blur-md">
                <div className="flex items-center gap-2 font-bold text-white text-sm">
                  <div className="flex size-7 items-center justify-center rounded-lg bg-amber-500 text-slate-950 font-black">
                    S2E
                  </div>
                  <span>Study2Earn</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-400">
                    {(userXp || 1420).toLocaleString()} XP
                  </div>
                  <ProfileFrameAvatar
                    initials={initials}
                    avatarUrl={avatarUrl}
                    frameId={activeFrame?.id}
                    size="xs"
                    equipped={isEquipped}
                  />
                </div>
              </div>
            </div>
          )}

          {context === "certificate" && (
            <div className="w-full max-w-md">
              <p className="mb-3 text-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Ministry of Education Credential Seal
              </p>
              <div className="relative overflow-hidden rounded-2xl border-2 border-amber-400/60 bg-gradient-to-b from-amber-50/10 to-slate-900 p-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      Federal Democratic Republic of Ethiopia
                    </span>
                    <h4 className="font-serif font-bold text-white text-sm">
                      Verified Exit Exam Credential
                    </h4>
                  </div>
                  <Award className="size-6 text-amber-400" />
                </div>
                <div className="mt-4 flex items-center gap-4">
                  <ProfileFrameAvatar
                    initials={initials}
                    avatarUrl={avatarUrl}
                    frameId={activeFrame?.id}
                    size="sm"
                    equipped={isEquipped}
                  />
                  <div>
                    <p className="font-bold text-white text-sm">{userName}</p>
                    <p className="text-xs text-amber-300">
                      {activeFrame?.name || "Standard Scholar"}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Verified MoE Graduate Honor Seal
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Active Frame Spec Sheet & Immediate Actions */}
        <div className="flex flex-col justify-between space-y-4 lg:col-span-5">
          {activeFrame ? (
            <>
              <div>
                <div className="flex items-center gap-2">
                  <RarityBadge rarity={activeFrame.rarity} />
                  {isEquipped && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                      <Check className="size-3" /> Currently Equipped
                    </span>
                  )}
                  {isOwned && !isEquipped && (
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      Unlocked & Owned
                    </span>
                  )}
                </div>

                <h2 className="mt-2 text-2xl font-serif font-bold tracking-tight text-white">
                  {activeFrame.name}
                </h2>

                <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-2 text-xs text-slate-300">
                  <Education3DIcon theme={activeFrame.theme} size={20} className="shrink-0" />
                  <span className="font-semibold text-white">{activeFrame.themeLabel}</span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-300">
                  {activeFrame.description}
                </p>

                {/* Price / Achievement Details */}
                <div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-3.5">
                  {isXpFrame && activeFrame.price ? (
                    <div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-slate-400">XP Unlock Requirement:</span>
                        <div className="flex items-baseline gap-1">
                          <span className="font-mono text-lg font-black text-amber-400">
                            {activeFrame.price.toLocaleString()}
                          </span>
                          <span className="text-xs text-slate-400">XP</span>
                        </div>
                      </div>
                      {etbHint !== null && etbHint > 0 && (
                        <p className="mt-1 text-right text-[11px] font-semibold text-emerald-400">
                          Equivalent value: ≈ {etbHint} ETB
                        </p>
                      )}
                      {!isOwned && !canAfford && (
                        <div className="mt-3">
                          <FrameProgress
                            current={userXp}
                            required={activeFrame.price}
                            rarity={activeFrame.rarity}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-violet-400">
                        <Trophy className="size-4" />
                        <span>Academic Milestone Achievement</span>
                      </div>
                      {activeFrame.requirement && (
                        <p className="mt-1.5 text-xs text-slate-300">
                          {activeFrame.requirement.label}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5 pt-2">
                {isEquipped ? (
                  <button
                    type="button"
                    onClick={onUnequip}
                    className="flex-1 rounded-xl border border-white/15 bg-white/10 py-3 text-xs font-bold text-slate-300 hover:bg-white/15 transition-all"
                  >
                    Unequip to Standard
                  </button>
                ) : isOwned ? (
                  <button
                    type="button"
                    onClick={() => {
                      frameAudio.playEquipFanfare();
                      onEquip(activeFrame.id);
                    }}
                    className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-3 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:from-amber-300 hover:to-amber-400 transition-all active:scale-[0.98]"
                  >
                    Equip to Profile Now
                  </button>
                ) : canAfford ? (
                  <button
                    type="button"
                    onClick={() => onUnlock(activeFrame)}
                    className="flex-1 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 py-3 text-xs font-black text-slate-950 shadow-lg shadow-emerald-500/25 hover:from-emerald-300 hover:to-teal-400 transition-all active:scale-[0.98]"
                  >
                    Unlock for {activeFrame.price?.toLocaleString()} XP
                  </button>
                ) : (
                  <div className="flex-1 rounded-xl border border-white/10 bg-white/5 py-3 text-center text-xs font-bold text-slate-500">
                    <span className="flex items-center justify-center gap-1.5">
                      <Lock className="size-3.5" /> Locked Frame
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
              <Layers className="size-12 text-slate-700" />
              <p className="mt-2 text-sm">Select any frame below to test it on your avatar</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Quick-Select Interactive Frame Ribbon ── */}
      <div className="border-t border-white/10 bg-black/40 px-5 py-3.5 backdrop-blur-md">
        <div className="flex items-center justify-between pb-2 text-[11px] font-semibold text-slate-400">
          <span>Click any collectible frame below to instantly try it on:</span>
          <span className="text-amber-400">{allFrames.length} Collectible Designs</span>
        </div>
        <div className="-mx-2 flex gap-2 overflow-x-auto px-2 pb-1 scrollbar-none touch-scroll">
          {allFrames.map((frame) => {
            const isSelected = activeFrame?.id === frame.id;
            const isFrameEquipped = equippedFrameId === frame.id;
            return (
              <button
                key={frame.id}
                type="button"
                onClick={() => handleSelect(frame)}
                className={cn(
                  "relative flex shrink-0 items-center gap-2 rounded-xl border p-2 text-left transition-all",
                  isSelected
                    ? "border-amber-400 bg-amber-400/20 shadow-md ring-1 ring-amber-400/50"
                    : "border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/10",
                )}
              >
                <ProfileFrameAvatar
                  initials={initials}
                  avatarUrl={avatarUrl}
                  frameId={frame.id}
                  size="xs"
                  equipped={isFrameEquipped}
                />
                <div className="pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white max-w-[100px] truncate">
                      {frame.name}
                    </span>
                    {isFrameEquipped && (
                      <span className="size-1.5 rounded-full bg-violet-400" title="Equipped" />
                    )}
                  </div>
                  <RarityBadge rarity={frame.rarity} className="text-[8px] py-0 px-1" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
