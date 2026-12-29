import { useMemo, useState } from "react";
import {
  Building2,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  Download,
  LayoutGrid,
  Loader2,
  PauseCircle,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Table as TableIcon,
  Trash2,
  Trophy,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { FrameDialog } from "@/components/admin/sections/frame-dialog";
import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { RarityBadge } from "@/components/frames/RarityBadge";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { use3DCardTilt } from "@/hooks/use-3d-card-tilt";
import { useFramesCatalog } from "@/hooks/use-frames-catalog";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { errorMessage } from "@/lib/api/client";
import { triggerClickBurst } from "@/lib/click-burst";
import { frameAudio } from "@/lib/frame-audio";
import {
  FRAME_COLLECTIONS,
  RARITY_META,
  RARITY_ORDER,
  getCollectionMeta,
  rarityRank,
  type FrameCollectionId,
  type ProfileFrame,
  type Rarity,
} from "@/lib/frame-data";
import {
  canDiscard,
  discard,
  refresh as refreshPublishState,
  saveChanges,
  usePublishState,
} from "@/lib/publish-client";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "active" | "paused" | "featured" | "xp" | "achievement" | Rarity;
type SortMode = "rarity" | "featured" | "price_desc" | "price_asc" | "name_asc";
type ViewMode = "grid" | "table";

function FrameStudioCard({
  frame,
  isSelected,
  isPriceEditing,
  inlinePriceDraft,
  toEtb,
  onToggleSelect,
  onToggleFeatured,
  onToggleActive,
  onStartPriceEdit,
  onPriceDraftChange,
  onSavePriceEdit,
  onCancelPriceEdit,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  frame: ProfileFrame;
  isSelected: boolean;
  isPriceEditing: boolean;
  inlinePriceDraft: string;
  toEtb: (xp: number) => number;
  onToggleSelect: (id: string) => void;
  onToggleFeatured: (frame: ProfileFrame) => void;
  onToggleActive: (frame: ProfileFrame) => void;
  onStartPriceEdit: (frame: ProfileFrame) => void;
  onPriceDraftChange: (v: string) => void;
  onSavePriceEdit: (id: string) => void;
  onCancelPriceEdit: () => void;
  onEdit: (frame: ProfileFrame) => void;
  onDuplicate: (frame: ProfileFrame) => void;
  onDelete: (frame: ProfileFrame) => void;
}) {
  const { ref, tiltHandlers } = use3DCardTilt<HTMLDivElement>({ maxDeg: 7 });
  const meta = RARITY_META[frame.rarity];
  const colMeta = getCollectionMeta(frame.collection);
  const isXp = frame.type === "xp";
  const isActive = frame.active !== false;
  const currentPrice = frame.price ?? 0;
  const etbVal = isXp ? toEtb(currentPrice) : null;
  const accent = frame.accentHex ?? meta.rimHex;

  return (
    <Card
      ref={ref}
      {...tiltHandlers}
      data-rarity={frame.rarity}
      style={{ ["--frame-accent" as string]: accent }}
      className={cn(
        "frame-3d-card group relative flex flex-col justify-between overflow-hidden bg-card rounded-2xl border border-border",
        !isActive && "opacity-80 border-dashed",
        isSelected && "ring-2 ring-[#ea580c] border-[#ea580c]",
      )}
    >
      {/* Signature Rarity Metallic Top Ribbon */}
      <div
        className="relative z-10 h-1.5 w-full shrink-0"
        style={{ background: meta.gradientBar }}
      />

      {/* Status Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border bg-muted/35">
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect(frame.id)}
            aria-label={`Select ${frame.name}`}
            className="size-3.5 rounded border-slate-300 accent-[#ea580c] cursor-pointer shrink-0"
          />
          <RarityBadge rarity={frame.rarity} showTier className="text-[9px]" />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFeatured(frame)}
            aria-label={frame.featured ? `Unfeature ${frame.name}` : `Feature ${frame.name}`}
            title={frame.featured ? "Featured frame" : "Mark as featured"}
            className={cn(
              "grid size-6 place-items-center rounded-md transition-colors cursor-pointer",
              frame.featured
                ? "text-[#ea580c] bg-orange-500/12"
                : "text-slate-400 hover:text-[#ea580c]",
            )}
          >
            <Star className={cn("size-3.5", frame.featured && "fill-current")} />
          </button>
          <Switch
            checked={isActive}
            onCheckedChange={() => onToggleActive(frame)}
            aria-label={`Toggle ${frame.name} active status`}
            className="scale-75"
          />
        </div>
      </div>

      {/* Interactive 3D Hover Stage with Spinning Orbital Pedestal (click to inspect!) */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Inspect and configure ${frame.name}`}
        onClick={(e) => {
          const fromAvatar =
            e.target instanceof Element && !!e.target.closest('[aria-label$="frame"]');
          if (!fromAvatar) {
            frameAudio.playChime(frame.rarity);
            triggerClickBurst(e, accent, { sparkCount: 8, radius: 62 });
          }
          onEdit(frame);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onEdit(frame);
          }
        }}
        className="frame-3d-stage relative z-10 flex justify-center py-7 overflow-visible cursor-pointer bg-[radial-gradient(circle_at_center,rgba(11,31,63,0.06)_0%,transparent_72%)] dark:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.04)_0%,transparent_75%)]"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-24 rounded-full blur-2xl opacity-25 group-hover:opacity-60 group-hover:scale-125 transition-all duration-500"
          style={{ background: accent }}
        />
        <span aria-hidden className="frame-3d-orbit-ring" />
        <span aria-hidden className="frame-3d-orbit-ring frame-3d-orbit-ring--secondary" />

        <div className="frame-3d-avatar-lift relative z-10">
          <ProfileFrameAvatar initials="S2" size="md" previewFrame={frame} equipped={isActive} />
        </div>

        {!isActive && (
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-600 shadow-xs dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300">
            <PauseCircle className="size-2.5" /> Paused
          </span>
        )}
      </div>

      {/* Details (subtle Z-lift on hover) */}
      <div className="frame-3d-info-lift relative z-10 p-4 pt-1 space-y-2.5 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          {/* Insignia + Edition */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5 rounded-lg bg-muted/70 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-300 border border-border/70">
              <Education3DIcon theme={frame.theme} size={14} className="shrink-0" />
              <span className="truncate">{frame.themeLabel}</span>
            </div>
            {(frame.editionLabel || colMeta) && (
              <span
                className={cn(
                  "shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                  colMeta?.badgeClass ??
                    "border-border bg-muted text-slate-600 dark:text-slate-300",
                )}
              >
                {frame.editionLabel || colMeta?.shortLabel}
              </span>
            )}
          </div>

          <div>
            <h4 className="font-serif font-bold text-slate-900 dark:text-white text-base leading-snug">
              {frame.name}
            </h4>
            {frame.tagline && (
              <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                {frame.tagline}
              </p>
            )}
          </div>
          <p className="line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {frame.description}
          </p>
        </div>

        {/* Price / Milestone Controller */}
        <div className="pt-3 border-t border-border space-y-2.5">
          {isXp ? (
            isPriceEditing ? (
              <div className="flex items-center gap-1.5">
                <Input
                  inputMode="numeric"
                  value={inlinePriceDraft}
                  onChange={(e) => onPriceDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onSavePriceEdit(frame.id);
                    if (e.key === "Escape") onCancelPriceEdit();
                  }}
                  aria-label={`New XP price for ${frame.name}`}
                  className="h-8 text-xs font-bold tabular-nums"
                  autoFocus
                />
                <Button
                  size="sm"
                  className="h-8 px-2.5 bg-[#ea580c] hover:bg-[#c2410c] text-white cursor-pointer"
                  aria-label="Save XP price"
                  onClick={() => onSavePriceEdit(frame.id)}
                >
                  <Check className="size-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2 cursor-pointer"
                  aria-label="Cancel XP price edit"
                  onClick={onCancelPriceEdit}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-serif font-bold text-slate-900 dark:text-white text-base tabular-nums">
                      {currentPrice.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">XP</span>
                  </div>
                  {etbVal !== null && (
                    <span className="text-[10px] font-bold text-[#c2410c] dark:text-orange-400 tabular-nums">
                      ≈ {etbVal.toLocaleString()} ETB
                    </span>
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onStartPriceEdit(frame)}
                  className="h-7 px-2 text-[11px] font-semibold text-[#0b1f3f] hover:text-[#ea580c] hover:bg-orange-500/10 dark:text-slate-200 cursor-pointer"
                >
                  <Pencil className="size-3 mr-1" /> Price
                </Button>
              </div>
            )
          ) : (
            <div className="rounded-xl bg-[#0b1f3f]/[0.04] dark:bg-slate-800/60 border border-[#0b1f3f]/12 dark:border-slate-700 p-2 text-[11px]">
              <p className="font-bold text-[#0b1f3f] dark:text-slate-100 flex items-center gap-1">
                <Trophy className="size-3 text-[#ea580c] shrink-0" />
                <span className="truncate">{frame.requirement?.label || "Achievement Unlock"}</span>
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {frame.requirement?.description}
              </p>
            </div>
          )}

          {/* Card Action Bar */}
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 h-8 text-xs font-semibold cursor-pointer"
              onClick={() => onEdit(frame)}
            >
              <SlidersHorizontal className="size-3 mr-1" /> Configure
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-slate-500 hover:text-[#0b1f3f] dark:hover:text-white cursor-pointer"
              onClick={() => onDuplicate(frame)}
              aria-label={`Duplicate ${frame.name}`}
              title="Duplicate as draft"
            >
              <Copy className="size-3.5" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
              onClick={() => onDelete(frame)}
              aria-label={`Delete ${frame.name}`}
              title="Delete frame"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function FramesSection() {
  const {
    frames,
    missingDefaults,
    save,
    updatePrice,
    toggleActive,
    toggleFeatured,
    duplicate,
    bulkSetActive,
    importMissingDefaults,
    remove,
    reset,
  } = useFramesCatalog();
  const { config: rewardsControl } = useRewardsControl();
  const { can } = usePlatformSession();
  const { changed, saving } = usePublishState();
  const canPublishFrames = can("settings.manage");
  const framesDirty = changed.includes("frames");
  const onlyFramesDirty = changed.length === 1 && framesDirty;

  const toEtb = (xp: number) => calcXpToEtb(xp, rewardsControl);

  // Search, filter, collection, sort & view state
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");
  const [collectionFilter, setCollectionFilter] = useState<"all" | FrameCollectionId>("all");
  const [sortMode, setSortMode] = useState<SortMode>("rarity");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // Selection state for bulk moderation
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedFrame, setSelectedFrame] = useState<ProfileFrame | null>(null);

  // Inline XP price editing state (string draft — validated on save/enter)
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [inlinePriceDraft, setInlinePriceDraft] = useState("");

  // Reset & Delete confirmation dialogs
  const [resetAlertOpen, setResetAlertOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProfileFrame | null>(null);

  // ── Stats Calculations ─────────────────────────────────────────────────────
  const totalCount = frames.length;
  const activeCount = frames.filter((f) => f.active !== false).length;
  const pausedCount = totalCount - activeCount;
  const featuredCount = frames.filter((f) => f.featured).length;
  const achievementCount = frames.filter((f) => f.type === "achievement").length;

  const xpFrames = frames.filter((f) => f.type === "xp" && typeof f.price === "number");
  const totalCatalogXp = xpFrames.reduce((sum, f) => sum + (f.price || 0), 0);
  const totalCatalogEtb = toEtb(totalCatalogXp);

  const minPrice = xpFrames.length ? Math.min(...xpFrames.map((f) => f.price || 0)) : 0;
  const maxPrice = xpFrames.length ? Math.max(...xpFrames.map((f) => f.price || 0)) : 0;

  const collectionCounts = useMemo(() => {
    const map = new Map<FrameCollectionId, number>();
    for (const f of frames) {
      if (f.collection) map.set(f.collection, (map.get(f.collection) ?? 0) + 1);
    }
    return map;
  }, [frames]);

  // ── Filtering & Sorting ────────────────────────────────────────────────────
  const filteredFrames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return frames
      .filter((f) => {
        if (q) {
          const colMeta = getCollectionMeta(f.collection);
          const hay = [
            f.name,
            f.id,
            f.themeLabel,
            f.description,
            f.tagline ?? "",
            f.editionLabel ?? "",
            colMeta?.label ?? "",
            f.requirement?.label ?? "",
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (collectionFilter !== "all" && f.collection !== collectionFilter) return false;
        if (filter === "active") return f.active !== false;
        if (filter === "paused") return f.active === false;
        if (filter === "featured") return !!f.featured;
        if (filter === "xp") return f.type === "xp";
        if (filter === "achievement") return f.type === "achievement";
        if (RARITY_ORDER.includes(filter as Rarity)) return f.rarity === filter;
        return true;
      })
      .sort((a, b) => {
        if (sortMode === "featured") {
          const featDiff = Number(!!b.featured) - Number(!!a.featured);
          if (featDiff !== 0) return featDiff;
        }
        if (sortMode === "price_desc") return (b.price ?? -1) - (a.price ?? -1);
        if (sortMode === "price_asc") return (a.price ?? 99_999_999) - (b.price ?? 99_999_999);
        if (sortMode === "name_asc") return a.name.localeCompare(b.name);
        const rarityDiff = rarityRank(b.rarity) - rarityRank(a.rarity);
        if (rarityDiff !== 0) return rarityDiff;
        const orderDiff = (b.sortOrder ?? 0) - (a.sortOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return (b.price ?? 0) - (a.price ?? 0);
      });
  }, [frames, search, filter, collectionFilter, sortMode]);

  const hasActiveFilters =
    search.trim().length > 0 || filter !== "all" || collectionFilter !== "all";
  const allVisibleSelected =
    filteredFrames.length > 0 && filteredFrames.every((f) => selectedIds.has(f.id));

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handlePublishFrames = async () => {
    try {
      await saveChanges(["frames"]);
      toast.success("Profile frames published to PostgreSQL!", {
        description: "Every student now sees the updated catalog.",
        icon: <Sparkles className="size-4 text-[#ea580c]" />,
      });
    } catch (e) {
      toast.error("Could not publish frames", { description: errorMessage(e) });
    }
  };

  const handleDiscardFrames = () => {
    if (!onlyFramesDirty || !canDiscard()) return;
    if (window.confirm("Discard all unpublished frame changes and restore the server copy?")) {
      discard();
      setSelectedIds(new Set());
      toast.info("Reverted to last published frames catalog.");
    }
  };

  const handleOpenCreate = () => {
    setSelectedFrame(null);
    setDialogOpen(true);
  };

  const handleOpenEdit = (frame: ProfileFrame) => {
    setSelectedFrame(frame);
    setDialogOpen(true);
  };

  const handleSave = (frame: ProfileFrame) => {
    save(frame);
    refreshPublishState();
    toast.success(`Profile frame "${frame.name}" updated in draft.`, {
      description: "Click Publish to sync changes live to PostgreSQL.",
      icon: <Sparkles className="size-4 text-[#ea580c]" />,
    });
  };

  const handleToggle = (frame: ProfileFrame) => {
    toggleActive(frame.id);
    refreshPublishState();
    const willBeActive = frame.active === false;
    toast.info(`"${frame.name}" ${willBeActive ? "activated" : "paused"}`, {
      description: "Remember to publish changes when ready.",
    });
  };

  const handleToggleFeatured = (frame: ProfileFrame) => {
    toggleFeatured(frame.id);
    refreshPublishState();
    toast.success(
      frame.featured ? `Removed "${frame.name}" from Featured` : `Featured "${frame.name}"!`,
    );
  };

  const handleDuplicate = (frame: ProfileFrame) => {
    const { created } = duplicate(frame.id);
    if (!created) return;
    refreshPublishState();
    toast.success(`Duplicated "${frame.name}" as paused draft`, {
      description: `Created "${created.id}". Customize and activate when ready.`,
    });
  };

  const handleImportMissing = () => {
    const { added } = importMissingDefaults();
    refreshPublishState();
    if (added > 0) {
      toast.success(`Imported ${added} exclusive default frame${added === 1 ? "" : "s"}!`, {
        description: "Your existing prices and edits were kept untouched. Publish to go live.",
      });
    }
  };

  const handleStartPriceEdit = (frame: ProfileFrame) => {
    setEditingPriceId(frame.id);
    setInlinePriceDraft(String(frame.price ?? 1000));
  };

  const handleSavePriceEdit = (frameId: string) => {
    const cleaned = inlinePriceDraft.replace(/[^0-9]/g, "");
    const value = parseInt(cleaned, 10);
    if (!Number.isFinite(value) || value < 100 || value > 5_000_000) {
      toast.error("Enter a valid XP price between 100 and 5,000,000.");
      return;
    }
    updatePrice(frameId, value);
    refreshPublishState();
    setEditingPriceId(null);
    toast.success("XP price updated in draft", {
      description: `${value.toLocaleString()} XP (≈ ${toEtb(value).toLocaleString()} ETB).`,
      icon: <Coins className="size-4 text-[#ea580c]" />,
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    remove(pendingDelete.id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(pendingDelete.id);
      return next;
    });
    refreshPublishState();
    toast.success(`Frame "${pendingDelete.name}" deleted from draft.`);
    setPendingDelete(null);
  };

  const handleResetCatalog = () => {
    reset();
    setResetAlertOpen(false);
    setSelectedIds(new Set());
    refreshPublishState();
    toast.success("Frames catalog reset to 16 curated defaults!", {
      description: "Includes all 6 rarities and all 16 3D insignia artworks. Publish to sync.",
      icon: <RotateCcw className="size-4 text-[#ea580c]" />,
    });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filteredFrames.forEach((f) => next.delete(f.id));
      } else {
        filteredFrames.forEach((f) => next.add(f.id));
      }
      return next;
    });
  };

  const handleBulkStatus = (active: boolean) => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    bulkSetActive(ids, active);
    refreshPublishState();
    toast.success(
      `${ids.length} frame${ids.length === 1 ? "" : "s"} ${active ? "activated" : "paused"}`,
    );
    setSelectedIds(new Set());
  };

  const resetFilters = () => {
    setSearch("");
    setFilter("all");
    setCollectionFilter("all");
    setSortMode("rarity");
  };

  return (
    <div className="space-y-5 animate-admin-enter">
      {/* ── Hero Banner (60/30/10 Deep Navy + Electric Orange CTA) ── */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="Collectibles Vault & Studio"
        eyebrowIcon={Crown}
        title="3D Profile Frames & Gamification Studio"
        description="Curate collectible metallic frames across 6 rarities, inspect live 3D lighting, manage achievement exclusives, and publish validated changes directly to PostgreSQL."
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/35 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-orange-200">
              <Sparkles className="size-3" />
              {activeCount}/{totalCount} Active · {featuredCount} Featured
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
              {FRAME_COLLECTIONS.length} Collections
            </span>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setResetAlertOpen(true)}
              className="h-9 gap-1.5 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white text-xs cursor-pointer"
            >
              <RotateCcw className="size-3.5" />
              Reset Defaults
            </Button>

            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="admin-sheen-btn h-9 gap-2 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold shadow-md shadow-orange-950/30 cursor-pointer"
            >
              <Plus className="size-4" />
              Mint New Frame
            </Button>
          </div>
        }
      />

      {/* ── Unsaved PostgreSQL Publish Banner ── */}
      {framesDirty && (
        <div
          role="region"
          aria-label="Unpublished frame changes"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/35 bg-orange-500/[0.07] px-4 py-3 text-sm"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-orange-500/15 text-[#ea580c]">
              <Save className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                Unpublished profile frame changes in this browser
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {canPublishFrames
                  ? "Validated server-side with Zod and persisted to PostgreSQL published_state."
                  : "Requires settings.manage permission to publish frame catalog edits."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onlyFramesDirty && canDiscard() && (
              <Button
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={handleDiscardFrames}
                className="h-8 gap-1.5 text-xs cursor-pointer"
              >
                <Undo2 className="size-3.5" /> Discard
              </Button>
            )}
            <Button
              size="sm"
              disabled={saving || !canPublishFrames}
              onClick={() => void handlePublishFrames()}
              className="admin-sheen-btn h-8 gap-1.5 bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold text-xs cursor-pointer"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="size-3.5" />
              )}
              {saving ? "Publishing…" : "Publish Frames"}
            </Button>
          </div>
        </div>
      )}

      {/* ── Non-Destructive Import Banner for Legacy 10-Frame Catalogs ── */}
      {missingDefaults.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0b1f3f]/20 bg-[#0b1f3f]/[0.04] dark:border-slate-700 dark:bg-slate-800/50 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#0b1f3f] text-white dark:bg-orange-500/20 dark:text-orange-300">
              <Download className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {missingDefaults.length} curated exclusive frame
                {missingDefaults.length === 1 ? "" : "s"} available to import
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                {missingDefaults.map((f) => f.name).join(" · ")} — keeps all existing edits intact.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleImportMissing}
            className="h-8 gap-1.5 border-[#0b1f3f]/30 text-[#0b1f3f] hover:bg-[#0b1f3f] hover:text-white dark:border-slate-600 dark:text-slate-100 text-xs font-bold cursor-pointer shrink-0"
          >
            <Plus className="size-3.5" />
            Import {missingDefaults.length} New
          </Button>
        </div>
      )}

      {/* ── Top KPI Stat Cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Total Vault Frames"
          value={totalCount}
          sub={`${featuredCount} featured · ${pausedCount} paused`}
          icon={Crown}
          accent="amber"
        />
        <AdminKpiCard
          label="Active in Store"
          value={activeCount}
          sub={`${xpFrames.length} XP · ${achievementCount} Achievement`}
          icon={CheckCircle2}
          accent="blue"
          pulseDot={activeCount > 0}
        />
        <AdminKpiCard
          label="XP Price Span"
          value={`${minPrice.toLocaleString()} – ${maxPrice.toLocaleString()}`}
          sub={`≈ ${toEtb(minPrice).toLocaleString()} to ${toEtb(maxPrice).toLocaleString()} ETB`}
          icon={Zap}
          accent="violet"
        />
        <AdminKpiCard
          label="Total Vault Value"
          value={`${totalCatalogEtb.toLocaleString()} ETB`}
          sub={`${totalCatalogXp.toLocaleString()} XP · ${rewardsControl.xpPerEtb} XP = 1 ETB`}
          icon={Building2}
          accent="emerald"
        />
      </div>

      {/* ── Collection Quick Filter Strip ── */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setCollectionFilter("all")}
          className={cn(
            "shrink-0 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer",
            collectionFilter === "all"
              ? "border-[#0b1f3f] bg-[#0b1f3f] text-white shadow-xs dark:border-orange-500/60 dark:bg-orange-500/15 dark:text-orange-200"
              : "border-border bg-card text-slate-700 dark:text-slate-300 hover:border-[#0b1f3f]/40",
          )}
        >
          <p className="text-[11px] font-bold leading-tight">All Collections</p>
          <p
            className={cn(
              "text-[10px] mt-0.5 tabular-nums",
              collectionFilter === "all"
                ? "text-slate-200 dark:text-orange-200/80"
                : "text-slate-500",
            )}
          >
            {frames.length} frames
          </p>
        </button>
        {FRAME_COLLECTIONS.map((col) => {
          const count = collectionCounts.get(col.id) ?? 0;
          const active = collectionFilter === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setCollectionFilter(active ? "all" : col.id)}
              className={cn(
                "shrink-0 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer",
                active
                  ? "border-[#0b1f3f] bg-[#0b1f3f] text-white shadow-xs dark:border-orange-500/60 dark:bg-orange-500/15 dark:text-orange-200"
                  : "border-border bg-card text-slate-700 dark:text-slate-300 hover:border-[#0b1f3f]/40",
              )}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ background: col.accentHex }}
                />
                <span className="text-[11px] font-bold leading-tight whitespace-nowrap">
                  {col.shortLabel}
                </span>
              </div>
              <p
                className={cn(
                  "text-[10px] mt-0.5 tabular-nums",
                  active ? "text-slate-200 dark:text-orange-200/80" : "text-slate-500",
                )}
              >
                {count} frame{count === 1 ? "" : "s"}
              </p>
            </button>
          );
        })}
      </div>

      {/* ── Toolbar: Search, Sort, View Switcher & Rarity Chips ── */}
      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardContent className="p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 md:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
              <Input
                placeholder="Search name, ID, insignia, collection, milestone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-8 text-xs bg-muted/40 border-border"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Sort selector */}
              <Select value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
                <SelectTrigger className="h-9 w-[160px] text-xs">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rarity" className="text-xs">
                    Rarity (High → Low)
                  </SelectItem>
                  <SelectItem value="featured" className="text-xs">
                    Featured First
                  </SelectItem>
                  <SelectItem value="price_desc" className="text-xs">
                    Price (High → Low)
                  </SelectItem>
                  <SelectItem value="price_asc" className="text-xs">
                    Price (Low → High)
                  </SelectItem>
                  <SelectItem value="name_asc" className="text-xs">
                    Name (A → Z)
                  </SelectItem>
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="h-9 px-2.5 text-xs text-slate-600 hover:text-[#ea580c] cursor-pointer"
                >
                  <X className="size-3.5 mr-1" /> Reset
                </Button>
              )}

              {/* View Switcher */}
              <div className="flex items-center gap-1 rounded-xl border border-border p-1 bg-muted/40">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={cn(
                    "p-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    viewMode === "grid"
                      ? "bg-[#0b1f3f] text-white shadow-xs dark:bg-[#ea580c]"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                  )}
                  aria-label="Card Grid View"
                  title="Card Grid View"
                >
                  <LayoutGrid className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={cn(
                    "p-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    viewMode === "table"
                      ? "bg-[#0b1f3f] text-white shadow-xs dark:bg-[#ea580c]"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                  )}
                  aria-label="Table View"
                  title="Table View"
                >
                  <TableIcon className="size-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Filter Chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: "all", label: `All (${frames.length})` },
              { id: "active", label: `Active (${activeCount})` },
              { id: "paused", label: `Paused (${pausedCount})` },
              { id: "featured", label: `Featured (${featuredCount})` },
              { id: "xp", label: `XP (${xpFrames.length})` },
              { id: "achievement", label: `Achievement (${achievementCount})` },
              ...RARITY_ORDER.map((r) => ({
                id: r,
                label: `${r} (${frames.filter((f) => f.rarity === r).length})`,
              })),
            ].map((t) => {
              const active = filter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id as FilterTab)}
                  className={cn(
                    "shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer",
                    active
                      ? "border-transparent bg-[#0b1f3f] text-white shadow-xs dark:bg-[#ea580c]"
                      : "border-border bg-card text-slate-600 dark:text-slate-300 hover:border-[#ea580c]/40",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* ── Main Frames View: Grid or Table ── */}
      {filteredFrames.length === 0 ? (
        <AdminEmptyState
          icon={Crown}
          title="No profile frames match your filters"
          description="Clear your search or collection filter, or mint a brand-new custom frame."
          action={
            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                  className="cursor-pointer"
                >
                  Reset Filters
                </Button>
              )}
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="gap-2 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white cursor-pointer"
              >
                <Plus className="size-4" /> Mint New Frame
              </Button>
            </div>
          }
        />
      ) : viewMode === "grid" ? (
        /* ── Card Grid View (3D Interactive Hover Cards) ── */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 [perspective:1400px]">
          {filteredFrames.map((frame) => (
            <FrameStudioCard
              key={frame.id}
              frame={frame}
              isSelected={selectedIds.has(frame.id)}
              isPriceEditing={editingPriceId === frame.id}
              inlinePriceDraft={inlinePriceDraft}
              toEtb={toEtb}
              onToggleSelect={toggleSelect}
              onToggleFeatured={handleToggleFeatured}
              onToggleActive={handleToggle}
              onStartPriceEdit={handleStartPriceEdit}
              onPriceDraftChange={setInlinePriceDraft}
              onSavePriceEdit={handleSavePriceEdit}
              onCancelPriceEdit={() => setEditingPriceId(null)}
              onEdit={handleOpenEdit}
              onDuplicate={handleDuplicate}
              onDelete={setPendingDelete}
            />
          ))}
        </div>
      ) : (
        /* ── Detailed Responsive Table View ── */
        <Card className="admin-3d-card overflow-hidden bg-card rounded-2xl">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all visible frames"
                      className="size-3.5 rounded accent-[#ea580c] cursor-pointer"
                    />
                  </TableHead>
                  <TableHead className="w-16">Preview</TableHead>
                  <TableHead>Frame</TableHead>
                  <TableHead>Collection</TableHead>
                  <TableHead>Rarity</TableHead>
                  <TableHead>Insignia</TableHead>
                  <TableHead>Unlock</TableHead>
                  <TableHead>Price (XP)</TableHead>
                  <TableHead>ETB</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredFrames.map((frame) => {
                  const isXp = frame.type === "xp";
                  const isActive = frame.active !== false;
                  const isSelected = selectedIds.has(frame.id);
                  const colMeta = getCollectionMeta(frame.collection);
                  const currentPrice = frame.price ?? 0;

                  return (
                    <TableRow
                      key={frame.id}
                      className={cn(
                        "hover:bg-muted/40 transition-colors",
                        isSelected && "bg-orange-500/[0.06]",
                      )}
                    >
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(frame.id)}
                          aria-label={`Select ${frame.name}`}
                          className="size-3.5 rounded accent-[#ea580c] cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="py-2">
                        <ProfileFrameAvatar
                          initials="S2"
                          size="xs"
                          previewFrame={frame}
                          equipped={isActive}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <p className="font-bold text-sm text-slate-900 dark:text-white whitespace-nowrap">
                            {frame.name}
                          </p>
                          {frame.featured && (
                            <Star className="size-3 text-[#ea580c] fill-[#ea580c] shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono">{frame.id}</p>
                      </TableCell>
                      <TableCell>
                        {colMeta ? (
                          <span
                            className={cn(
                              "inline-flex rounded-md border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap",
                              colMeta.badgeClass,
                            )}
                          >
                            {colMeta.shortLabel}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <RarityBadge rarity={frame.rarity} showTier className="text-[9px]" />
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                          <Education3DIcon theme={frame.theme} size={15} />
                          <span className="max-w-[180px] truncate">{frame.themeLabel}</span>
                        </span>
                      </TableCell>
                      <TableCell>
                        {isXp ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#c2410c] dark:text-orange-400 whitespace-nowrap">
                            <Zap className="size-3" /> XP
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b1f3f] dark:text-slate-200 whitespace-nowrap">
                            <Trophy className="size-3 text-[#ea580c]" /> Milestone
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-serif font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                        {isXp ? `${currentPrice.toLocaleString()} XP` : "—"}
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 tabular-nums whitespace-nowrap">
                        {isXp ? `≈ ${toEtb(currentPrice).toLocaleString()} ETB` : "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={isActive}
                            onCheckedChange={() => handleToggle(frame)}
                            aria-label={`Toggle ${frame.name}`}
                            className="scale-75"
                          />
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {isActive ? "Active" : "Paused"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs cursor-pointer"
                            onClick={() => handleToggleFeatured(frame)}
                            aria-label={`Toggle featured for ${frame.name}`}
                          >
                            <Star
                              className={cn(
                                "size-3.5",
                                frame.featured ? "text-[#ea580c] fill-[#ea580c]" : "text-slate-400",
                              )}
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs cursor-pointer"
                            onClick={() => handleOpenEdit(frame)}
                          >
                            <Pencil className="size-3.5 mr-1" /> Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-slate-500 hover:text-[#0b1f3f] cursor-pointer"
                            aria-label={`Duplicate ${frame.name}`}
                            onClick={() => handleDuplicate(frame)}
                          >
                            <Copy className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            aria-label={`Delete ${frame.name}`}
                            onClick={() => setPendingDelete(frame)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* ── Mobile-Safe Sticky Bulk Actions Bar ── */}
      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Bulk frame actions"
          className={cn(
            "fixed inset-x-3 z-40 mx-auto max-w-2xl flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#0b1f3f]/25 bg-[#0b1f3f] px-4 py-3 text-white shadow-2xl transition-all",
            framesDirty ? "bottom-40 md:bottom-24" : "bottom-20 md:bottom-4",
          )}
        >
          <p className="text-xs font-bold tabular-nums">
            {selectedIds.size} frame{selectedIds.size === 1 ? "" : "s"} selected
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => handleBulkStatus(true)}
              className="h-8 gap-1.5 bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-bold cursor-pointer"
            >
              <CheckCircle2 className="size-3.5" /> Activate
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkStatus(false)}
              className="h-8 gap-1.5 border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white text-xs cursor-pointer"
            >
              <PauseCircle className="size-3.5" /> Pause
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds(new Set())}
              className="h-8 px-2 text-slate-300 hover:text-white hover:bg-white/10 text-xs cursor-pointer"
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* ── Create / Edit Dialog ── */}
      <FrameDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        frame={selectedFrame}
        existingIds={frames.map((f) => f.id)}
        onSave={handleSave}
      />

      {/* ── Reset Catalog Confirmation Dialog ── */}
      <AlertDialog open={resetAlertOpen} onOpenChange={setResetAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <RotateCcw className="size-5 text-[#ea580c]" />
              Reset Profile Frames to 16 Defaults?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This replaces your draft catalog with the 16 curated default frames across all 6
              rarities and all 16 3D insignia artworks (Genesis Scholar through Celestial Phoenix).
              Publish afterwards to update PostgreSQL.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleResetCatalog}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              Reset to 16 Defaults
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Delete Frame Confirmation Dialog ── */}
      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(o) => {
          if (!o) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-600">
              <Trash2 className="size-5" />
              Delete Profile Frame &quot;{pendingDelete?.name}&quot;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the frame from the draft catalog. Existing student ownership records stay
              intact, and students will no longer be able to acquire this frame once published.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              Delete Frame
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
