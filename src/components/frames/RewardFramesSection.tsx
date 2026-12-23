import { useState, useMemo } from "react";
import { Layers, ChevronRight, Sparkles, Trophy } from "lucide-react";
import { toast } from "sonner";

import { RewardFrameCard } from "@/components/frames/RewardFrameCard";
import { RewardFrameModal } from "@/components/frames/RewardFrameModal";
import { FrameDressingRoom } from "@/components/frames/FrameDressingRoom";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { RarityBadge } from "@/components/frames/RarityBadge";
import { useFrames } from "@/hooks/use-frames";
import { useAuth } from "@/hooks/use-auth";
import { useRedemptions } from "@/hooks/use-redemptions";
import { useWallet } from "@/hooks/use-wallet";
import { useFramesCatalog } from "@/hooks/use-frames-catalog";
import { resolveMediaUrl } from "@/lib/media-store";
import { RARITY_ORDER, type ProfileFrame, type Rarity } from "@/lib/frame-data";
import { cn } from "@/lib/utils";

// ─── Filter types ─────────────────────────────────────────────────────────────

type FrameFilter =
  | "all"
  | Rarity
  | "unlocked"
  | "locked"
  | "equipped"
  | "affordable"
  | "achievement";

const FILTER_LABELS: Record<FrameFilter, string> = {
  all: "All",
  COMMON: "Common",
  RARE: "Rare",
  EPIC: "Epic",
  LEGENDARY: "Legendary",
  MYTHIC: "Mythic",
  SSR: "SSR",
  affordable: "Affordable",
  achievement: "Achievement",
  unlocked: "Unlocked",
  locked: "Locked",
  equipped: "Equipped",
};

const FILTER_ORDER: FrameFilter[] = [
  "all",
  ...RARITY_ORDER,
  "affordable",
  "achievement",
  "unlocked",
  "locked",
  "equipped",
];

// ─── Component ────────────────────────────────────────────────────────────────

interface RewardFramesSectionProps {
  /** Called when user wants to earn more XP — navigates away from frames */
  onEarnXp?: () => void;
}

export function RewardFramesSection({ onEarnXp }: RewardFramesSectionProps) {
  const { user } = useAuth();
  const wallet = useWallet();
  const frames = useFrames();
  const { redeem } = useRedemptions();
  const { activeFrames } = useFramesCatalog();

  const [filter, setFilter] = useState<FrameFilter>("all");
  const [selectedFrame, setSelectedFrame] = useState<ProfileFrame | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const initials = useMemo(
    () =>
      (user?.name ?? "ST")
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
    [user?.name],
  );

  const equippedFrame = frames.equipped
    ? (activeFrames.find((f) => f.id === frames.equipped) ?? null)
    : null;

  const [dressingRoomFrame, setDressingRoomFrame] = useState<ProfileFrame | null>(
    () => equippedFrame ?? activeFrames[0] ?? null,
  );

  const activeDressingFrame = dressingRoomFrame ?? equippedFrame ?? activeFrames[0] ?? null;

  const handleTryOn = (frame: ProfileFrame) => {
    setDressingRoomFrame(frame);
    const studioEl = document.getElementById("frame-dressing-room");
    if (studioEl) {
      studioEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // ── Filtering ───────────────────────────────────────────────────────────────

  const filteredFrames = useMemo(() => {
    const all = activeFrames.slice().sort((a, b) => {
      // Equipped first, then owned, then affordable, then by rarity/price
      if (frames.isEquipped(a.id)) return -1;
      if (frames.isEquipped(b.id)) return 1;
      if (frames.isOwned(a.id) && !frames.isOwned(b.id)) return -1;
      if (frames.isOwned(b.id) && !frames.isOwned(a.id)) return 1;
      return 0;
    });

    switch (filter) {
      case "all":
        return all;
      case "affordable":
        return all.filter(
          (f) => !frames.isOwned(f.id) && f.type === "xp" && !!f.price && wallet.balance >= f.price,
        );
      case "achievement":
        return all.filter((f) => f.type === "achievement");
      case "unlocked":
        return all.filter((f) => frames.isOwned(f.id));
      case "locked":
        return all.filter((f) => !frames.isOwned(f.id));
      case "equipped":
        return all.filter((f) => frames.isEquipped(f.id));
      default:
        // rarity filter
        return all.filter((f) => f.rarity === filter);
    }
  }, [filter, frames, wallet.balance, activeFrames]);

  // ── Badge counts for filters ─────────────────────────────────────────────────

  const filterCounts = useMemo(
    () => ({
      all: activeFrames.length,
      affordable: activeFrames.filter(
        (f) => !frames.isOwned(f.id) && f.type === "xp" && !!f.price && wallet.balance >= f.price,
      ).length,
      achievement: activeFrames.filter((f) => f.type === "achievement").length,
      unlocked: frames.owned.length,
      locked: activeFrames.length - frames.owned.length,
      equipped: frames.equipped ? 1 : 0,
      ...Object.fromEntries(
        RARITY_ORDER.map((r) => [r, activeFrames.filter((f) => f.rarity === r).length]),
      ),
    }),
    [frames, wallet.balance, activeFrames],
  );

  // ── Handlers ─────────────────────────────────────────────────────────────────

  const handlePreview = (frame: ProfileFrame) => {
    setSelectedFrame(frame);
    setModalOpen(true);
  };

  const handleUnlock = async (frame: ProfileFrame): Promise<boolean> => {
    if (!frame.price) return false;
    const result = await redeem({ kind: "frame", itemId: frame.id });
    // "Already redeemed" means the server has this purchase from another device: unlock it here.
    if (!result.ok && result.code !== "already_redeemed") {
      toast.error(result.error);
      return false;
    }
    frames.unlock(frame.id);
    return true;
    // Modal drives the animation; no toast here — the animation IS the feedback
  };

  const handleEquip = (frameId: string) => {
    frames.equip(frameId);
    const frame = activeFrames.find((f) => f.id === frameId);
    toast.success(`${frame?.name ?? "Frame"} equipped!`, {
      description: "Your profile frame is now active across Study2Earn.",
    });
    setModalOpen(false);
  };

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="animate-in fade-in-0 duration-300 space-y-6">
      {/* ── Section header ── */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/20 via-brand-gold/15 to-amber-200/50 shadow-xs border border-amber-300/40">
            <Layers className="size-5.5 text-amber-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                <Sparkles className="size-3 text-amber-500" /> Curated 10 Best
              </span>
              <span className="text-xs text-slate-400 font-medium">Authentic 3D Studio</span>
            </div>
            <h2 className="mt-1 font-serif text-2xl font-bold tracking-tight text-slate-900">
              The Elite 10: 3D Profile Frames
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 max-w-xl">
              Curated academic insignias with multi-layer metallic bevels, rotating energy auras,
              and floating 3D crests.
            </p>
          </div>
        </div>

        {/* Currently equipped preview & View Collection action */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-2.5 pr-4 shadow-xs">
            <ProfileFrameAvatar
              initials={initials}
              avatarUrl={resolveMediaUrl(user?.avatarUrl)}
              frameId={equippedFrame?.id}
              size="sm"
              equipped={!!equippedFrame}
            />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                {equippedFrame ? "Active Frame" : "Default Border"}
              </p>
              <p className="text-sm font-bold text-slate-900 truncate max-w-[140px]">
                {equippedFrame ? equippedFrame.name : "Standard Ring"}
              </p>
              {equippedFrame ? (
                <div className="mt-0.5 flex items-center gap-2">
                  <RarityBadge rarity={equippedFrame.rarity} className="text-[9px]" />
                  <button
                    type="button"
                    onClick={() => {
                      frames.equip(null);
                      toast.info("Frame unequipped", {
                        description: "Your standard avatar border is now active.",
                      });
                    }}
                    className="text-[10px] font-semibold text-slate-400 hover:text-red-500 transition-colors underline"
                  >
                    Unequip
                  </button>
                </div>
              ) : (
                <span className="text-[10px] text-slate-400">None equipped</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Stats row ── */}
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {[
          {
            label: "Collected",
            value: `${frames.owned.length}/${activeFrames.length}`,
            icon: Layers,
          },
          {
            label: "XP Frames",
            value: String(activeFrames.filter((f) => f.type === "xp").length),
            icon: Sparkles,
          },
          {
            label: "Achievement",
            value: String(activeFrames.filter((f) => f.type === "achievement").length),
            icon: Trophy,
          },
          {
            label: "Affordable",
            value: String(
              activeFrames.filter(
                (f) =>
                  !frames.isOwned(f.id) &&
                  f.type === "xp" &&
                  !!f.price &&
                  wallet.balance >= f.price,
              ).length,
            ),
            icon: Sparkles,
            highlight: true,
          },
        ].map((s) => (
          <div
            key={s.label}
            className={cn(
              "rounded-xl border bg-white p-3 text-center",
              s.highlight && Number(s.value) > 0
                ? "border-emerald-200 bg-emerald-50/50"
                : "border-slate-200",
            )}
          >
            <s.icon
              className={cn(
                "mx-auto mb-1 size-4",
                s.highlight && Number(s.value) > 0 ? "text-emerald-500" : "text-slate-400",
              )}
            />
            <p className="text-lg font-bold tabular-nums text-slate-900">{s.value}</p>
            <p className="text-[10px] text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>

      {/* ── Virtual 3D Fitting Room & Hologram Chamber ── */}
      <div id="frame-dressing-room" className="scroll-mt-24">
        <FrameDressingRoom
          activeFrame={activeDressingFrame}
          equippedFrameId={equippedFrame?.id ?? null}
          initials={initials}
          avatarUrl={resolveMediaUrl(user?.avatarUrl)}
          userXp={wallet.balance}
          userName={user?.name || "Distinguished Scholar"}
          userUniversity={user?.university}
          isOwned={activeDressingFrame ? frames.isOwned(activeDressingFrame.id) : false}
          isEquipped={activeDressingFrame ? frames.isEquipped(activeDressingFrame.id) : false}
          allFrames={activeFrames}
          onEquip={handleEquip}
          onUnequip={() => {
            frames.equip(null);
            toast.info("Frame unequipped", {
              description: "Your standard avatar border is now active.",
            });
          }}
          onUnlock={(frame) => handlePreview(frame)}
          onSelectFrame={(frame) => setDressingRoomFrame(frame)}
        />
      </div>

      {/* ── Filter chips ── */}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-1.5 pb-1">
          {FILTER_ORDER.map((f) => {
            const count = (filterCounts as Record<string, number>)[f] ?? 0;
            const isActive = filter === f;
            if (count === 0 && f !== "all") return null;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all",
                  isActive
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                )}
              >
                {FILTER_LABELS[f]}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[10px] font-bold",
                    isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Frame grid ── */}
      {filteredFrames.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-200 bg-white py-14 text-center">
          <Layers className="mx-auto mb-3 size-10 text-slate-300" />
          <p className="font-semibold text-slate-900">No frames match this filter</p>
          <p className="mt-1 text-sm text-slate-500">Keep earning XP to unlock more</p>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="mt-4 text-sm font-semibold text-brand-gold underline"
          >
            View all frames
          </button>
        </div>
      ) : (
        <div
          id="profile-frames-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4.5 sm:gap-5 scroll-mt-24"
        >
          {filteredFrames.map((frame) => (
            <RewardFrameCard
              key={frame.id}
              frame={frame}
              userXp={wallet.balance}
              owned={frames.isOwned(frame.id)}
              equipped={frames.isEquipped(frame.id)}
              initials={initials}
              avatarUrl={resolveMediaUrl(user?.avatarUrl)}
              onPreview={() => handlePreview(frame)}
              onTryOn={() => handleTryOn(frame)}
            />
          ))}
        </div>
      )}

      {/* ── Earn XP prompt ── */}
      {onEarnXp && (
        <button
          type="button"
          onClick={onEarnXp}
          className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 transition hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-gold/10 text-brand-gold">
              <Sparkles className="size-4" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-slate-900">Earn more XP</p>
              <p className="text-xs text-slate-400">
                Read books, take exams, and invite classmates to unlock frames faster
              </p>
            </div>
          </div>
          <ChevronRight className="size-4 shrink-0 text-slate-300" />
        </button>
      )}

      {/* ── Frame modal ── */}
      <RewardFrameModal
        frame={selectedFrame}
        open={modalOpen}
        userXp={wallet.balance}
        owned={selectedFrame ? frames.isOwned(selectedFrame.id) : false}
        equipped={selectedFrame ? frames.isEquipped(selectedFrame.id) : false}
        initials={initials}
        avatarUrl={resolveMediaUrl(user?.avatarUrl)}
        onClose={() => setModalOpen(false)}
        onUnlock={handleUnlock}
        onEquip={handleEquip}
        onUnequip={() => {
          frames.equip(null);
          toast.info("Frame unequipped", {
            description: "Your standard avatar border is now active.",
          });
        }}
      />
    </div>
  );
}
