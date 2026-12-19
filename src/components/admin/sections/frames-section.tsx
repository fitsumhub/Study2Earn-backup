import { useMemo, useState } from "react";
import {
  Crown,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Sparkles,
  Zap,
  Trophy,
  CheckCircle2,
  Clock,
  Coins,
  Search,
  Filter,
  Eye,
  SlidersHorizontal,
  Table as TableIcon,
  LayoutGrid,
  Check,
  Building2,
  DollarSign,
  AlertCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FrameDialog } from "@/components/admin/sections/frame-dialog";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { RarityBadge } from "@/components/frames/RarityBadge";
import { useFramesCatalog } from "@/hooks/use-frames-catalog";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { RARITY_ORDER, rarityRank, type ProfileFrame, type Rarity } from "@/lib/frame-data";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "active" | "paused" | "xp" | "achievement" | Rarity;
type ViewMode = "grid" | "table";

export function FramesSection() {
  const { frames, save, updatePrice, toggleActive, remove, reset } = useFramesCatalog();
  const { config: rewardsControl } = useRewardsControl();
  const toEtb = (xp: number) => calcXpToEtb(xp, rewardsControl);

  // Search, filter & view state
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedFrame, setSelectedFrame] = useState<ProfileFrame | null>(null);

  // Quick inline price editing state: frameId -> price
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [inlinePrice, setInlinePrice] = useState<number>(0);

  // Reset confirmation dialog
  const [resetAlertOpen, setResetAlertOpen] = useState(false);

  // Delete confirmation dialog
  const [pendingDelete, setPendingDelete] = useState<ProfileFrame | null>(null);

  // ── Stats Calculations ────────────────────────────────────────────────────────
  const totalCount = frames.length;
  const activeCount = frames.filter((f) => f.active !== false).length;
  const pausedCount = totalCount - activeCount;

  const xpFrames = frames.filter((f) => f.type === "xp" && typeof f.price === "number");
  const totalCatalogXp = xpFrames.reduce((sum, f) => sum + (f.price || 0), 0);
  const totalCatalogEtb = toEtb(totalCatalogXp);

  const minPrice = xpFrames.length ? Math.min(...xpFrames.map((f) => f.price || 0)) : 0;
  const maxPrice = xpFrames.length ? Math.max(...xpFrames.map((f) => f.price || 0)) : 0;

  // ── Filtering & Sorting ───────────────────────────────────────────────────────
  const filteredFrames = useMemo(() => {
    return frames
      .filter((f) => {
        // Search filter
        if (search.trim()) {
          const q = search.toLowerCase();
          const matchName = f.name.toLowerCase().includes(q);
          const matchId = f.id.toLowerCase().includes(q);
          const matchTheme = f.themeLabel.toLowerCase().includes(q);
          const matchDesc = f.description.toLowerCase().includes(q);
          if (!matchName && !matchId && !matchTheme && !matchDesc) return false;
        }

        // Tab filter
        if (filter === "active") return f.active !== false;
        if (filter === "paused") return f.active === false;
        if (filter === "xp") return f.type === "xp";
        if (filter === "achievement") return f.type === "achievement";
        if (RARITY_ORDER.includes(filter as Rarity)) return f.rarity === filter;
        return true;
      })
      .sort((a, b) => {
        // Sort by rarity rank descending, then price descending
        const diff = rarityRank(b.rarity) - rarityRank(a.rarity);
        if (diff !== 0) return diff;
        return (b.price ?? 0) - (a.price ?? 0);
      });
  }, [frames, search, filter]);

  // ── Handlers ─────────────────────────────────────────────────────────────────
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
    toast.success(`Profile frame "${frame.name}" saved!`, {
      description: "Updated settings are immediately live across the store.",
      icon: <Sparkles className="size-4 text-amber-500" />,
    });
  };

  const handleToggle = (frame: ProfileFrame) => {
    toggleActive(frame.id);
    const willBeActive = frame.active === false;
    toast.info(`Frame "${frame.name}" ${willBeActive ? "activated" : "paused"}`, {
      description: willBeActive ? "Now visible in student store." : "Hidden from student store.",
    });
  };

  const handleStartPriceEdit = (frame: ProfileFrame) => {
    setEditingPriceId(frame.id);
    setInlinePrice(frame.price ?? 1000);
  };

  const handleSavePriceEdit = (frameId: string) => {
    if (inlinePrice < 100) {
      toast.error("Price must be at least 100 XP");
      return;
    }
    updatePrice(frameId, inlinePrice);
    setEditingPriceId(null);
    toast.success("Price updated successfully!", {
      description: `New price: ${inlinePrice.toLocaleString()} XP (≈ ${toEtb(inlinePrice)} ETB).`,
      icon: <Coins className="size-4 text-emerald-500" />,
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    remove(pendingDelete.id);
    toast.success(`Frame "${pendingDelete.name}" deleted.`);
    setPendingDelete(null);
  };

  const handleResetCatalog = () => {
    reset();
    setResetAlertOpen(false);
    toast.success("Frames catalog reset to 10 curated defaults!", {
      description: "Restored all default rarities, themes, and XP prices.",
      icon: <RotateCcw className="size-4 text-blue-500" />,
    });
  };

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Collectibles Studio"
        eyebrowIcon={Crown}
        title="3D Profile Frames & Price Controller"
        description="Manage collectible frames, adjust XP prices with instant ETB conversion, toggle store visibility, or mint new custom frames."
        badges={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
            <Sparkles className="size-3" />
            Live Studio · {activeCount}/{totalCount} Active
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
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
              className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
            >
              <Plus className="size-4" />
              Create New Frame
            </Button>
          </div>
        }
      />

      {/* ── Top KPI Stat Cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Total Profile Frames"
          value={totalCount}
          sub={`${activeCount} live · ${pausedCount} paused`}
          icon={Crown}
          accent="amber"
        />
        <AdminKpiCard
          label="Active in Store"
          value={activeCount}
          sub="Purchasable by scholars"
          icon={CheckCircle2}
          accent="emerald"
          pulseDot={activeCount > 0}
        />
        <AdminKpiCard
          label="XP Price Span"
          value={`${minPrice.toLocaleString()} – ${maxPrice.toLocaleString()}`}
          sub={`≈ ${toEtb(minPrice)} to ${toEtb(maxPrice).toLocaleString()} ETB`}
          icon={Zap}
          accent="blue"
        />
        <AdminKpiCard
          label="Total Catalog Value"
          value={`${totalCatalogEtb.toLocaleString()} ETB`}
          sub={`${totalCatalogXp.toLocaleString()} total XP economy · ${rewardsControl.xpPerEtb} XP = 1 ETB`}
          icon={Building2}
          accent="violet"
        />
      </div>

      {/* ── Toolbar: Search, Filter Tabs & View Toggle ── */}
      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardContent className="p-5 space-y-4">
          {/* Controls bar: Search, Filter Tabs, and View Toggle */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
              <Input
                placeholder="Search frame name, ID, or theme..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-8 text-xs bg-muted/40 border-border"
              />
            </div>

            {/* View Switcher */}
            <div className="flex items-center gap-1 rounded-xl border border-border p-1 bg-muted/40">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "p-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer focus-visible:rounded-lg",
                  viewMode === "grid"
                    ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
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
                  "p-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer focus-visible:rounded-lg",
                  viewMode === "table"
                    ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                )}
                aria-label="Table View"
                title="Table View"
              >
                <TableIcon className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Filter Chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: "all", label: `All (${frames.length})` },
              { id: "active", label: `Active (${activeCount})` },
              { id: "paused", label: `Paused (${pausedCount})` },
              { id: "xp", label: `XP Unlock (${xpFrames.length})` },
              { id: "achievement", label: "Achievement" },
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
                    "shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer focus-visible:rounded-lg",
                    active
                      ? "border-transparent bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                      : "border-border bg-card text-slate-600 dark:text-slate-300 hover:border-sky-500/40",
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
          title="No profile frames found"
          description="Try adjusting your search query or filter chips, or click below to mint a new frame."
          action={
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-white cursor-pointer"
            >
              <Plus className="size-4" /> Create New Frame
            </Button>
          }
        />
      ) : viewMode === "grid" ? (
        /* ── Grid View ── */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4.5">
          {filteredFrames.map((frame) => {
            const isXp = frame.type === "xp";
            const isActive = frame.active !== false;
            const isPriceEditing = editingPriceId === frame.id;
            const currentPrice = frame.price ?? 0;
            const etbVal = isXp ? toEtb(currentPrice) : null;

            return (
              <Card
                key={frame.id}
                className={cn(
                  "admin-3d-card admin-3d-card-hover relative flex flex-col justify-between overflow-hidden bg-card rounded-2xl",
                  !isActive && "opacity-75 border-dashed",
                )}
              >
                {/* Status Bar */}
                <div className="flex items-center justify-between p-3.5 pb-2 border-b border-border bg-muted/40">
                  <RarityBadge rarity={frame.rarity} className="text-[9px]" />

                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                        isActive
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400",
                      )}
                    >
                      {isActive ? "Active" : "Paused"}
                    </span>
                    <Switch
                      checked={isActive}
                      onCheckedChange={() => handleToggle(frame)}
                      aria-label="Toggle active status"
                      className="scale-75"
                    />
                  </div>
                </div>

                {/* 3D Frame Interactive Avatar Preview */}
                <div className="relative flex justify-center py-5 bg-gradient-to-b from-transparent via-slate-50/50 to-transparent dark:via-slate-800/20">
                  <div className="relative">
                    <ProfileFrameAvatar initials="ST" size="md" frameId={frame.id} equipped />
                  </div>
                </div>

                {/* Insignia Pill & Details */}
                <div className="p-4 pt-1 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    {/* Insignia Badge */}
                    <div className="mb-2 flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                      <Education3DIcon theme={frame.theme} size={15} className="shrink-0" />
                      <span className="truncate">{frame.themeLabel}</span>
                    </div>

                    <h4 className="font-serif font-bold text-slate-900 dark:text-white text-base leading-snug">
                      {frame.name}
                    </h4>
                    <p className="line-clamp-2 text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {frame.description}
                    </p>
                  </div>

                  {/* Price Controller Section */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    {isXp ? (
                      <div>
                        {isPriceEditing ? (
                          /* Inline Price Editor */
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min="100"
                              step="500"
                              value={inlinePrice}
                              onChange={(e) => setInlinePrice(parseInt(e.target.value, 10) || 0)}
                              className="h-8 text-xs font-bold"
                              autoFocus
                            />
                            <Button
                              size="sm"
                              className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                              aria-label="Save XP price"
                              onClick={() => handleSavePriceEdit(frame.id)}
                            >
                              <Check className="size-3.5" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 px-2 cursor-pointer"
                              aria-label="Cancel XP price edit"
                              onClick={() => setEditingPriceId(null)}
                            >
                              <X className="size-3.5" />
                            </Button>
                          </div>
                        ) : (
                          /* Read View with Quick Edit Button */
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="flex items-baseline gap-1">
                                <span className="font-serif font-bold text-slate-900 dark:text-white text-base">
                                  {currentPrice.toLocaleString()}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-400">XP</span>
                              </div>
                              {etbVal !== null && (
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                  ≈ {etbVal} ETB
                                </span>
                              )}
                            </div>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleStartPriceEdit(frame)}
                              className="h-7 px-2 text-[11px] font-semibold text-brand-gold hover:text-brand-gold hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            >
                              <Pencil className="size-3 mr-1" /> Edit Price
                            </Button>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Achievement Requirement View */
                      <div className="rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-100 dark:border-violet-900/40 p-2 text-[11px]">
                        <p className="font-bold text-violet-700 dark:text-violet-300 flex items-center gap-1">
                          <Trophy className="size-3" />
                          {frame.requirement?.label || "Achievement Unlock"}
                        </p>
                        <p className="text-[10px] text-violet-600/80 dark:text-violet-400 truncate mt-0.5">
                          {frame.requirement?.description}
                        </p>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 h-7 text-xs font-semibold"
                        onClick={() => handleOpenEdit(frame)}
                      >
                        <SlidersHorizontal className="size-3 mr-1" /> Configure
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-slate-400 hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                        onClick={() => setPendingDelete(frame)}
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
          })}
        </div>
      ) : (
        /* ── Detailed Table View ── */
        <Card className="shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                <TableRow>
                  <TableHead className="w-16">Preview</TableHead>
                  <TableHead>Frame Name</TableHead>
                  <TableHead>Rarity</TableHead>
                  <TableHead>Insignia Theme</TableHead>
                  <TableHead>Unlock Method</TableHead>
                  <TableHead>Price (XP)</TableHead>
                  <TableHead>ETB Equivalent</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredFrames.map((frame) => {
                  const isXp = frame.type === "xp";
                  const isActive = frame.active !== false;
                  const currentPrice = frame.price ?? 0;

                  return (
                    <TableRow
                      key={frame.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <TableCell className="py-2">
                        <ProfileFrameAvatar initials="ST" size="xs" frameId={frame.id} equipped />
                      </TableCell>
                      <TableCell>
                        <p className="font-bold text-sm text-slate-900 dark:text-white">
                          {frame.name}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono">{frame.id}</p>
                      </TableCell>
                      <TableCell>
                        <RarityBadge rarity={frame.rarity} className="text-[9px]" />
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium">
                          <Education3DIcon theme={frame.theme} size={15} />
                          {frame.themeLabel}
                        </span>
                      </TableCell>
                      <TableCell>
                        {isXp ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                            <Zap className="size-3 text-amber-500" /> XP Purchase
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700">
                            <Trophy className="size-3 text-violet-500" /> Milestone
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-serif font-bold text-slate-900 dark:text-white">
                        {isXp ? `${currentPrice.toLocaleString()} XP` : "—"}
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-emerald-600">
                        {isXp ? `≈ ${toEtb(currentPrice)} ETB` : "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={isActive}
                            onCheckedChange={() => handleToggle(frame)}
                            className="scale-75"
                          />
                          <span className="text-xs font-semibold text-slate-600">
                            {isActive ? "Active" : "Paused"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs"
                            onClick={() => handleOpenEdit(frame)}
                          >
                            <Pencil className="size-3.5 mr-1" /> Edit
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

      {/* ── Create / Edit Dialog ── */}
      <FrameDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        frame={selectedFrame}
        onSave={handleSave}
      />

      {/* ── Reset Catalog Confirmation Dialog ── */}
      <AlertDialog open={resetAlertOpen} onOpenChange={setResetAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <RotateCcw className="size-5 text-amber-600" />
              Reset Profile Frames to 10 Defaults?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will reset all custom frames, prices, and status changes back to the curated 10
              best frames (Genesis Scholar through Celestial Phoenix). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleResetCatalog}
              className="bg-red-600 hover:bg-red-700 text-white font-bold"
            >
              Reset to Defaults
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
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="size-5" />
              Delete Profile Frame "{pendingDelete?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this profile frame from the catalog? Students will no
              longer be able to acquire this frame.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-red-600 hover:bg-red-700 text-white font-bold"
            >
              Delete Frame
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
