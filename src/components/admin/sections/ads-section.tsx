import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Cloud,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Megaphone,
  Moon,
  MousePointerClick,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Sun,
  Table2,
  Trash2,
  TrendingUp,
  X,
  Loader2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { ImageUploadField } from "@/components/admin/forms/media-upload";
import { SponsorAdCard } from "@/components/sponsor-ad";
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
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useAds, type AdInput } from "@/hooks/use-ads";
import {
  AD_FORMATS,
  AD_PLACEMENTS,
  AD_STATUS_META,
  DRAFT_AD_TEMPLATES,
  ROTATE_UNITS,
  adCtr,
  adStatus,
  dailyPerformance,
  formatLabel,
  isDraftTemplate,
  placementLabel,
  rotateLabel,
  withUtm,
  type AdFormat,
  type AdPlacement,
  type RotateUnit,
  type SponsorAd,
} from "@/lib/ad-store";
import {
  processDocumentFile,
  processImageFile,
  resolveMediaUrl,
  saveLocalFile,
  saveLocalFileDurable,
} from "@/lib/media-store";
import { DropZone } from "@/components/studio/drop-zone";
import { getSponsorAdStatsFn, resetSponsorAdStatsFn } from "@/lib/api/ads.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { saveChanges, usePublishState } from "@/lib/publish-client";
import type { SponsorAdStatsMap } from "@/server/services/ad-analytics.server";
import { cn, safeHref } from "@/lib/utils";

type EditState =
  | { mode: "create"; draft?: Partial<AdInput> }
  | { mode: "edit"; ad: SponsorAd }
  | null;
type StatusFilter = "all" | "live" | "scheduled" | "paused" | "attention" | "ended";
type SortKey = "newest" | "impressions" | "ctr" | "sponsor";
type ViewMode = "cards" | "table";

const perfChartConfig = {
  impressions: { label: "Impressions", color: "#2563eb" },
  clicks: { label: "Clicks", color: "#f59e0b" },
} as const;

const statusTone: Record<string, string> = {
  emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
  slate: "bg-muted text-slate-600 dark:text-slate-400 border border-border",
  sky: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25",
  rose: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25",
  amber: "bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25",
};

const formatIcon: Record<AdFormat, typeof Megaphone> = {
  banner: Megaphone,
  image: ImageIcon,
  video: Clapperboard,
  interstitial: Clapperboard,
  google: Code2,
};

const emptyForm: AdInput = {
  sponsor: "",
  title: "",
  body: "",
  format: "banner",
  imageUrl: "",
  videoUrl: "",
  adCode: "",
  ctaLabel: "Learn more",
  ctaUrl: "",
  placement: "library",
  active: true,
  rotateEvery: 15,
  rotateUnit: "seconds",
  startDate: "",
  endDate: "",
  maxImpressions: 0,
  notes: "",
};

function isValidOptionalUrl(raw: string | undefined): boolean {
  const value = raw?.trim();
  if (!value || value === "#") return true;
  if (value.startsWith("/")) return true;
  return Boolean(safeHref(value));
}

async function storeVideo(file: File) {
  const { dataUrl, kind } = await processDocumentFile(file);
  if (kind !== "vid") throw new Error("Choose an MP4 or WebM video.");
  const saved = await saveLocalFileDurable(kind, dataUrl);
  if (!saved.ok) throw new Error(saved.error);
  return saved.pointer;
}

/** Turns a picture or video from the admin's computer into the start of a new ad. */
async function draftFromFile(file: File): Promise<Partial<AdInput>> {
  if (file.type.startsWith("video/")) return { format: "video", videoUrl: await storeVideo(file) };
  const saved = saveLocalFile("img", await processImageFile(file, { maxDim: 1400 }));
  if (!saved.ok) throw new Error(saved.error);
  return { format: "image", imageUrl: saved.pointer };
}

function UploadAd({ onReady }: { onReady: (draft: Partial<AdInput>) => void }) {
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function handle(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onReady(await draftFromFile(file));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload the file");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropZone onFile={(file) => void handle(file)} disabled={busy}>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-sky-500/40 bg-card px-4 py-7 text-center transition hover:border-sky-500 hover:bg-sky-500/5"
      >
        {busy ? (
          <Loader2 className="size-7 animate-spin text-sky-600" />
        ) : (
          <Upload className="size-7 text-sky-600" />
        )}
        <span className="text-sm font-bold">Upload your ad</span>
        <span className="text-xs text-muted-foreground">
          Drag a picture or video here, or click to choose. JPG, PNG, WebP, MP4 or WebM.
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
        aria-label="Upload an ad file"
        className="hidden"
        onChange={(e) => {
          void handle(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </DropZone>
  );
}

export function AdsSection() {
  const {
    ads,
    addAd,
    updateAd,
    deleteAd,
    duplicateAd,
    toggleActive,
    resetStats,
    resetToDefaults,
    loadDraftTemplates,
    removeDraftTemplates,
  } = useAds();
  const [editState, setEditState] = useState<EditState>(null);
  const [previewAd, setPreviewAd] = useState<SponsorAd | null>(null);
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark">("light");
  const [pendingDelete, setPendingDelete] = useState<SponsorAd | null>(null);
  const [pendingResetStats, setPendingResetStats] = useState<SponsorAd | "all" | null>(null);
  const [confirmResetDefaults, setConfirmResetDefaults] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templateFormat, setTemplateFormat] = useState<AdFormat | "all">("all");
  const [confirmClearDrafts, setConfirmClearDrafts] = useState(false);
  const { changed: publishChanged, saving: publishing } = usePublishState();
  const adsUnsaved = publishChanged.includes("ads");

  // Server-backed cross-student delivery stats from Postgres (`sponsor_ad_daily_stats`)
  const [serverStats, setServerStats] = useState<SponsorAdStatsMap | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  const loadServerStats = useCallback(async (showToast = false) => {
    setStatsLoading(true);
    try {
      const res = await unwrap(getSponsorAdStatsFn({ data: { days: 14 } }));
      setServerStats(res.byAd);
      if (showToast) toast.success("Refreshed server-verified ad stats");
    } catch {
      // Keep local fallback counts if stats table/API isn't reachable yet
      if (showToast) toast.error("Could not load server ad stats");
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServerStats(false);
  }, [loadServerStats]);

  /** Overlay server-verified Postgres stats onto the campaign list when available. */
  const displayAds = useMemo(() => {
    if (!serverStats) return ads;
    return ads.map((ad) => {
      const s = serverStats[ad.id];
      return {
        ...ad,
        impressions: s?.impressions ?? 0,
        clicks: s?.clicks ?? 0,
        daily: s?.daily ?? {},
      };
    });
  }, [ads, serverStats]);

  async function handlePublishAds() {
    try {
      await saveChanges();
      toast.success("Sponsor Ads published to Cloudflare DB — live for all students");
    } catch (err) {
      toast.error("Could not publish to Cloudflare DB", { description: errorMessage(err) });
    }
  }

  const [search, setSearch] = useState("");
  const [placementFilter, setPlacementFilter] = useState<AdPlacement | "all">("all");
  const [formatFilter, setFormatFilter] = useState<AdFormat | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");

  const statusCounts = useMemo(() => {
    const counts = { live: 0, scheduled: 0, paused: 0, ended: 0, needsCreative: 0 };
    for (const ad of displayAds) {
      const st = adStatus(ad);
      if (st === "live") counts.live += 1;
      else if (st === "scheduled") counts.scheduled += 1;
      else if (st === "paused") counts.paused += 1;
      else if (st === "expired" || st === "capped") counts.ended += 1;
      else if (st === "needs-creative") counts.needsCreative += 1;
    }
    return counts;
  }, [displayAds]);

  const totalImpressions = useMemo(
    () => displayAds.reduce((sum, a) => sum + a.impressions, 0),
    [displayAds],
  );
  const totalClicks = useMemo(() => displayAds.reduce((sum, a) => sum + a.clicks, 0), [displayAds]);
  const overallCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
  const perf = useMemo(() => dailyPerformance(displayAds, 14), [displayAds]);
  const hasPerf = perf.some((d) => d.impressions > 0 || d.clicks > 0);
  const attention = useMemo(
    () => displayAds.filter((a) => ["capped", "expired", "needs-creative"].includes(adStatus(a))),
    [displayAds],
  );
  const loadedDraftIds = useMemo(
    () => new Set(ads.filter(isDraftTemplate).map((a) => a.id)),
    [ads],
  );
  const missingDraftCount = useMemo(
    () => DRAFT_AD_TEMPLATES.filter((t) => !loadedDraftIds.has(t.id)).length,
    [loadedDraftIds],
  );
  const pausedDraftCount = useMemo(
    () => ads.filter((a) => isDraftTemplate(a) && !a.active).length,
    [ads],
  );
  const visibleTemplates = useMemo(
    () =>
      templateFormat === "all"
        ? DRAFT_AD_TEMPLATES
        : DRAFT_AD_TEMPLATES.filter((t) => t.format === templateFormat),
    [templateFormat],
  );

  function handleLoadAllDrafts() {
    const { added } = loadDraftTemplates();
    if (added > 0) {
      toast.success(
        `Loaded ${added} draft sponsor ad${added !== 1 ? "s" : ""} (paused — safe to customize)`,
      );
    } else {
      toast.info("All 13 draft templates are already in your campaigns list");
    }
  }

  function handleLoadOneDraft(template: SponsorAd) {
    const { added } = loadDraftTemplates(template.id);
    if (added > 0) {
      toast.success(`Added "${template.sponsor}" as a paused draft`);
    } else {
      toast.info(`"${template.sponsor}" is already loaded in your list`);
    }
  }

  function handleCustomizeTemplate(template: SponsorAd) {
    setShowTemplates(false);
    setEditState({
      mode: "create",
      draft: {
        sponsor: template.sponsor,
        title: template.title,
        body: template.body,
        format: template.format,
        imageUrl: template.imageUrl ?? "",
        videoUrl: template.videoUrl ?? "",
        adCode: template.adCode ?? "",
        ctaLabel: template.ctaLabel,
        ctaUrl: template.ctaUrl,
        placement: template.placement,
        active: false,
        rotateEvery: template.rotateEvery,
        rotateUnit: template.rotateUnit,
        notes: template.notes ?? "",
      },
    });
  }

  const placementStats = useMemo(
    () =>
      AD_PLACEMENTS.map((p) => {
        const slotAds = displayAds.filter((a) => a.placement === p.value);
        const live = slotAds.filter((a) => adStatus(a) === "live").length;
        const impressions = slotAds.reduce((s, a) => s + a.impressions, 0);
        const clicks = slotAds.reduce((s, a) => s + a.clicks, 0);
        return { ...p, total: slotAds.length, live, impressions, clicks };
      }),
    [displayAds],
  );

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      [
        "ID",
        "Sponsor",
        "Headline",
        "Format",
        "Placement",
        "Status",
        "Rotation",
        "Start",
        "End",
        "Impressions",
        "Clicks",
        "CTR %",
        "Cap",
        "CTA URL",
        "Notes",
      ],
      ...displayAds.map((a) => [
        a.id,
        a.sponsor,
        a.title,
        formatLabel(a.format),
        placementLabel(a.placement),
        AD_STATUS_META[adStatus(a)].label,
        rotateLabel(a),
        a.startDate ?? "",
        a.endDate ?? "",
        a.impressions,
        a.clicks,
        adCtr(a).toFixed(2),
        a.maxImpressions ?? "",
        a.ctaUrl,
        a.notes ?? "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }),
    );
    const el = document.createElement("a");
    el.href = url;
    el.download = `sponsor-ads-${new Date().toISOString().slice(0, 10)}.csv`;
    el.click();
    URL.revokeObjectURL(url);
    toast.success("Campaign report exported (CSV)");
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = displayAds.filter((ad) => {
      const st = adStatus(ad);
      if (placementFilter !== "all" && ad.placement !== placementFilter) return false;
      if (formatFilter !== "all" && ad.format !== formatFilter) return false;
      if (statusFilter === "live" && st !== "live") return false;
      if (statusFilter === "scheduled" && st !== "scheduled") return false;
      if (statusFilter === "paused" && st !== "paused") return false;
      if (statusFilter === "ended" && !["expired", "capped"].includes(st)) return false;
      if (statusFilter === "attention" && !["capped", "expired", "needs-creative"].includes(st))
        return false;
      if (!q) return true;
      return (
        ad.sponsor.toLowerCase().includes(q) ||
        ad.title.toLowerCase().includes(q) ||
        ad.body.toLowerCase().includes(q) ||
        (ad.notes ?? "").toLowerCase().includes(q)
      );
    });
    if (sortKey === "impressions") list.sort((a, b) => b.impressions - a.impressions);
    else if (sortKey === "ctr") list.sort((a, b) => adCtr(b) - adCtr(a));
    else if (sortKey === "sponsor") list.sort((a, b) => a.sponsor.localeCompare(b.sponsor));
    return list;
  }, [displayAds, search, placementFilter, formatFilter, statusFilter, sortKey]);

  const hasFilters =
    search.trim() !== "" ||
    placementFilter !== "all" ||
    formatFilter !== "all" ||
    statusFilter !== "all";

  function clearFilters() {
    setSearch("");
    setPlacementFilter("all");
    setFormatFilter("all");
    setStatusFilter("all");
  }

  function handleDelete() {
    if (!pendingDelete) return;
    deleteAd(pendingDelete.id);
    toast.success(`Ad from "${pendingDelete.sponsor}" removed`);
    setPendingDelete(null);
  }

  function handleDuplicate(ad: SponsorAd) {
    const res = duplicateAd(ad.id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Duplicated "${ad.sponsor}" ad (paused)`);
    setEditState({ mode: "edit", ad: res.ad });
  }

  return (
    <div className="space-y-6">
      {/* Executive Banner (single primary toolbar — no duplicated rows) */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="Sponsor Monetization"
        eyebrowIcon={Megaphone}
        title="Sponsor Ads & Placement Engine"
        description="Manage banner, image, video, and sandboxed embed campaigns across student workflows with flight dates, impression caps, and UTM tracking."
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {statusCounts.live}/{ads.length} Live
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200 tabular-nums">
              {overallCtr.toFixed(2)}% Overall CTR
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                adsUnsaved
                  ? "border-amber-300/40 bg-amber-400/20 text-amber-100"
                  : "border-emerald-400/30 bg-emerald-400/15 text-emerald-200",
              )}
            >
              <Cloud className="size-3" />
              {adsUnsaved ? "Unsaved changes" : "Synced to Cloudflare DB"}
            </span>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-amber-300/40 bg-amber-400/20 text-amber-50 hover:bg-amber-400/30 hover:text-white cursor-pointer"
              onClick={() => setShowTemplates(true)}
            >
              <Sparkles className="size-3.5" />
              Draft Templates ({DRAFT_AD_TEMPLATES.length})
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={exportCsv}
              disabled={ads.length === 0}
            >
              <Download className="size-3.5" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={() => setConfirmResetDefaults(true)}
            >
              <RotateCcw className="size-3.5" />
              Reset defaults
            </Button>
            <Button
              size="sm"
              className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
              onClick={() => setEditState({ mode: "create" })}
            >
              <Plus className="size-4" />
              New campaign
            </Button>
          </div>
        }
      />

      <UploadAd onReady={(draft) => setEditState({ mode: "create", draft })} />

      {adsUnsaved && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/35 bg-sky-500/10 px-4 py-3 text-sm text-sky-950 dark:text-sky-100">
          <div className="flex items-start gap-2.5">
            <Cloud className="size-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-300" />
            <div className="text-xs">
              <p className="font-bold">Sponsor Ad edits are staged in this browser</p>
              <p className="text-muted-foreground">
                Publish to Cloudflare DB so every student sees your updated campaigns and drafts.
                View/click counts remain local browser telemetry.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            className="h-8 gap-1.5 rounded-lg bg-sky-600 text-white hover:bg-sky-500 text-xs font-semibold cursor-pointer"
            disabled={publishing}
            onClick={() => void handlePublishAds()}
          >
            {publishing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            {publishing ? "Publishing…" : "Publish to Cloudflare"}
          </Button>
        </div>
      )}

      {/* Draft Templates Library Strip */}
      <div className="admin-3d-card flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-sky-500/5 to-transparent px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <FileText className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-foreground">
                {DRAFT_AD_TEMPLATES.length} customizable draft sponsor templates
              </p>
              <Badge className={cn("text-[10px]", statusTone.amber)}>
                {missingDraftCount === 0
                  ? "All loaded"
                  : `${DRAFT_AD_TEMPLATES.length - missingDraftCount}/${DRAFT_AD_TEMPLATES.length} loaded`}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Covers all 5 formats (Banner, Image, Video, Full screen, Google) across Library,
              Dashboard, and Home — all paused with placeholder names so nothing fake goes live.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pausedDraftCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-destructive cursor-pointer"
              onClick={() => setConfirmClearDrafts(true)}
            >
              <Trash2 className="size-3.5" />
              Clear paused ({pausedDraftCount})
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-lg text-xs cursor-pointer"
            onClick={() => setShowTemplates(true)}
          >
            <Eye className="size-3.5" />
            Browse library
          </Button>
          {missingDraftCount > 0 && (
            <Button
              size="sm"
              className="h-8 gap-1.5 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-xs cursor-pointer"
              onClick={handleLoadAllDrafts}
            >
              <Plus className="size-3.5" />
              Load {missingDraftCount === DRAFT_AD_TEMPLATES.length
                ? "all 13"
                : missingDraftCount}{" "}
              as drafts
            </Button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="Live campaigns"
          value={`${statusCounts.live}/${ads.length}`}
          sub={`${statusCounts.scheduled} scheduled · ${statusCounts.paused} paused`}
          icon={Megaphone}
          accent="emerald"
        />
        <AdminKpiCard
          label="Impressions"
          value={totalImpressions.toLocaleString()}
          sub={serverStats ? "Cross-student server count" : "1s+ visible on screen (local)"}
          icon={Eye}
          accent="violet"
        />
        <AdminKpiCard
          label="Clicks"
          value={totalClicks.toLocaleString()}
          sub="Attributed with UTM params"
          icon={MousePointerClick}
          accent="amber"
        />
        <AdminKpiCard
          label="Overall CTR"
          value={`${overallCtr.toFixed(2)}%`}
          sub="Clicks ÷ impressions"
          icon={TrendingUp}
          accent="blue"
        />
      </div>

      {/* Placement Inventory Strip (shows real mounted vs reserved slots) */}
      <div className="grid gap-3 md:grid-cols-3">
        {placementStats.map((slot) => {
          const isSelected = placementFilter === slot.value;
          return (
            <button
              key={slot.value}
              type="button"
              onClick={() => setPlacementFilter(isSelected ? "all" : slot.value)}
              className={cn(
                "admin-3d-card flex flex-col gap-2 rounded-2xl bg-card p-4 text-left transition cursor-pointer",
                isSelected ? "ring-2 ring-sky-500/60 border-sky-500/50" : "hover:border-sky-500/40",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  {slot.label}
                </span>
                <Badge
                  className={cn(
                    "text-[10px]",
                    slot.mounted ? statusTone.emerald : statusTone.amber,
                  )}
                >
                  {slot.mounted ? "Active slot" : "Not mounted"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">{slot.hint}</p>
              <div className="mt-auto flex items-center justify-between pt-2 border-t border-border text-[11px] tabular-nums">
                <span className="font-semibold text-foreground">
                  {slot.live}/{slot.total} live
                </span>
                <span className="text-muted-foreground">
                  {slot.impressions.toLocaleString()} views · {slot.clicks.toLocaleString()} clicks
                </span>
                {slot.mounted && (
                  <a
                    href={slot.route}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-0.5 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                  >
                    Open <ArrowUpRight className="size-3" />
                  </a>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Attention Alert */}
      {attention.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-200">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="font-semibold">
              {attention.length} campaign{attention.length !== 1 ? "s" : ""} need
              {attention.length === 1 ? "s" : ""} attention:
            </span>
            <span className="text-xs">
              {attention
                .map((a) => `${a.sponsor} (${AD_STATUS_META[adStatus(a)].label.toLowerCase()})`)
                .join(" · ")}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 border-amber-400/50 bg-background/80 text-xs font-semibold cursor-pointer"
            onClick={() => setStatusFilter("attention")}
          >
            Review
          </Button>
        </div>
      )}

      {/* 14-day Performance Chart */}
      <Card className="admin-3d-card rounded-2xl bg-card">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="font-serif flex flex-wrap items-center gap-2 text-slate-900 dark:text-white">
                <span>14-day delivery &amp; engagement</span>
                <Badge
                  className={cn("text-[10px]", serverStats ? statusTone.emerald : statusTone.amber)}
                >
                  {serverStats ? "Server-verified (Postgres)" : "Local fallback"}
                </Badge>
              </CardTitle>
              <CardDescription>
                {serverStats
                  ? "Bot-filtered, rate-limited impressions and clicks aggregated across all students in Cloudflare DB."
                  : "Showing local browser counts until server analytics table is reachable."}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs cursor-pointer"
                disabled={statsLoading}
                onClick={() => void loadServerStats(true)}
              >
                <RefreshCw className={cn("size-3", statsLoading && "animate-spin")} />
                Refresh stats
              </Button>
              {hasPerf && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs cursor-pointer"
                  onClick={() => setPendingResetStats("all")}
                >
                  <RotateCcw className="size-3" />
                  Reset all stats
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {hasPerf ? (
            <ChartContainer config={perfChartConfig} className="h-[220px] w-full min-w-0">
              <AreaChart data={perf} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="adImpFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="adClkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  className="stroke-border/50"
                />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Area
                  type="monotone"
                  dataKey="impressions"
                  stroke="#2563eb"
                  fill="url(#adImpFill)"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="clicks"
                  stroke="#f59e0b"
                  fill="url(#adClkFill)"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ChartContainer>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center">
              <TrendingUp className="size-6 text-muted-foreground/60" />
              <p className="text-sm font-semibold text-foreground">No delivery recorded yet</p>
              <p className="max-w-md text-xs text-muted-foreground">
                Once students view live placements on /library or /dashboard for at least 1 second,
                daily impressions and clicks appear here automatically.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filters & View Switcher */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="overflow-x-auto pb-1">
            <AdminSegmentedControl
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { key: "all", label: "All", count: ads.length },
                { key: "live", label: "Live", count: statusCounts.live },
                { key: "scheduled", label: "Scheduled", count: statusCounts.scheduled },
                { key: "paused", label: "Paused", count: statusCounts.paused },
                { key: "attention", label: "Needs review", count: attention.length },
                { key: "ended", label: "Ended", count: statusCounts.ended },
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex h-9 rounded-xl border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition cursor-pointer",
                  viewMode === "cards"
                    ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                <LayoutGrid className="size-3.5" /> Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition cursor-pointer",
                  viewMode === "table"
                    ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                <Table2 className="size-3.5" /> Table
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative max-w-xs flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search sponsor, headline, notes…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-card border-border pl-9 pr-8 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear ad search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Select
            value={placementFilter}
            onValueChange={(v) => setPlacementFilter(v as AdPlacement | "all")}
          >
            <SelectTrigger className="h-9 w-full bg-card border-border text-xs sm:w-40">
              <SelectValue placeholder="Placement" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All placements</SelectItem>
              {AD_PLACEMENTS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                  {!p.mounted ? " (reserved)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={formatFilter}
            onValueChange={(v) => setFormatFilter(v as AdFormat | "all")}
          >
            <SelectTrigger className="h-9 w-full bg-card border-border text-xs sm:w-36">
              <SelectValue placeholder="Format" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All formats</SelectItem>
              {AD_FORMATS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
            <SelectTrigger className="h-9 w-full bg-card border-border text-xs sm:w-36">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Default order</SelectItem>
              <SelectItem value="impressions">Most views</SelectItem>
              <SelectItem value="ctr">Best CTR</SelectItem>
              <SelectItem value="sponsor">Sponsor A–Z</SelectItem>
            </SelectContent>
          </Select>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="h-9 shrink-0 text-xs cursor-pointer"
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {/* Campaign List (Cards or Table) */}
      {ads.length === 0 ? (
        <AdminEmptyState
          icon={Megaphone}
          title="No sponsor campaigns yet"
          description="Create your first placement to promote partner banks, telcos, or student offers."
          action={
            <Button
              className="gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-white cursor-pointer"
              onClick={() => setEditState({ mode: "create" })}
            >
              <Plus className="size-4" />
              New campaign
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={Search}
          title="No campaigns match your filters"
          description="Try clearing your search or switching placement/status filters."
          action={
            <Button variant="outline" className="cursor-pointer" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : viewMode === "table" ? (
        <div className="admin-3d-card overflow-hidden rounded-2xl bg-card">
          <Table>
            <TableHeader className="bg-muted/50 text-xs">
              <TableRow>
                <TableHead className="min-w-[240px]">Campaign</TableHead>
                <TableHead>Placement</TableHead>
                <TableHead>Format</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-center">Active</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {filtered.map((ad) => {
                const status = adStatus(ad);
                const statusMeta = AD_STATUS_META[status];
                const slotMeta = AD_PLACEMENTS.find((p) => p.value === ad.placement);
                const FormatIcon = formatIcon[ad.format];
                return (
                  <TableRow key={ad.id} className="hover:bg-muted/40">
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setEditState({ mode: "edit", ad })}
                        className="text-left hover:underline cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-foreground">{ad.sponsor}</p>
                          {isDraftTemplate(ad) && (
                            <Badge className={cn("text-[9px] px-1.5 py-0", statusTone.amber)}>
                              Draft template
                            </Badge>
                          )}
                        </div>
                        <p className="max-w-xs truncate text-[11px] text-muted-foreground">
                          {ad.title || "Untitled"}
                        </p>
                      </button>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span>{placementLabel(ad.placement)}</span>
                        {slotMeta && !slotMeta.mounted && (
                          <Badge className={cn("text-[9px] px-1 py-0", statusTone.amber)}>
                            Reserved
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <FormatIcon className="size-3.5" />
                        {formatLabel(ad.format)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge className={cn("text-[10px]", statusTone[statusMeta.tone])}>
                        {statusMeta.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {ad.impressions.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {ad.clicks.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {adCtr(ad).toFixed(2)}%
                    </TableCell>
                    <TableCell className="text-center">
                      <Switch
                        checked={ad.active}
                        onCheckedChange={() => toggleActive(ad.id)}
                        aria-label={ad.active ? `Pause ${ad.sponsor}` : `Activate ${ad.sponsor}`}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 cursor-pointer"
                          aria-label={`Preview ${ad.sponsor} ad`}
                          onClick={() => setPreviewAd(ad)}
                        >
                          <Eye className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 cursor-pointer"
                          aria-label={`Edit ${ad.sponsor} ad`}
                          onClick={() => setEditState({ mode: "edit", ad })}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 cursor-pointer"
                          aria-label={`Duplicate ${ad.sponsor} ad`}
                          onClick={() => handleDuplicate(ad)}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-destructive cursor-pointer"
                          aria-label={`Delete ${ad.sponsor} ad`}
                          onClick={() => setPendingDelete(ad)}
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
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((ad) => {
            const ctr = adCtr(ad);
            const status = adStatus(ad);
            const statusMeta = AD_STATUS_META[status];
            const slotMeta = AD_PLACEMENTS.find((p) => p.value === ad.placement);
            const capPct =
              ad.maxImpressions && ad.maxImpressions > 0
                ? Math.min(100, Math.round((ad.impressions / ad.maxImpressions) * 100))
                : null;
            const FormatIcon = formatIcon[ad.format];
            const thumb = resolveMediaUrl(ad.imageUrl);
            return (
              <Card
                key={ad.id}
                className="admin-3d-card admin-3d-card-hover group rounded-2xl bg-card"
              >
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div className="flex items-start gap-4">
                    {/* Thumb */}
                    <button
                      type="button"
                      onClick={() => setPreviewAd(ad)}
                      title="Open full preview"
                      className="relative size-14 shrink-0 overflow-hidden rounded-xl cursor-pointer ring-1 ring-border transition hover:ring-sky-500/60"
                    >
                      {thumb ? (
                        <img src={thumb} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0e1d38] to-sky-600 text-white">
                          <FormatIcon className="size-5" />
                        </div>
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-semibold text-muted-foreground">
                          {ad.sponsor}
                        </p>
                        {isDraftTemplate(ad) && (
                          <Badge
                            title="Draft template — customize sponsor name, link, and creative before switching ON."
                            className={cn("shrink-0 text-[10px]", statusTone.amber)}
                          >
                            Draft template
                          </Badge>
                        )}
                        <Badge
                          title={statusMeta.hint}
                          className={cn("shrink-0 text-[10px]", statusTone[statusMeta.tone])}
                        >
                          {statusMeta.label}
                        </Badge>
                        {slotMeta && !slotMeta.mounted && (
                          <Badge
                            title={slotMeta.hint}
                            className={cn("shrink-0 text-[10px]", statusTone.amber)}
                          >
                            Slot unmounted
                          </Badge>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditState({ mode: "edit", ad })}
                        className="mt-0.5 block max-w-full truncate text-left font-bold text-foreground hover:underline cursor-pointer"
                      >
                        {ad.title || <span className="text-muted-foreground">Untitled</span>}
                      </button>
                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{ad.body}</p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary" className="shrink-0 gap-1 text-[10px]">
                          <FormatIcon className="size-3" />
                          {formatLabel(ad.format)}
                        </Badge>
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          {placementLabel(ad.placement)}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="shrink-0 gap-1 text-[10px] text-indigo-700 dark:text-indigo-300 border-indigo-500/25 bg-indigo-500/10"
                        >
                          <Repeat className="size-2.5" />
                          {rotateLabel(ad)}
                        </Badge>
                      </div>

                      {(ad.startDate || ad.endDate) && (
                        <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <CalendarClock className="size-3.5" />
                          {ad.startDate || "now"} → {ad.endDate || "no end date"}
                        </p>
                      )}
                      {capPct !== null && (
                        <div className="mt-2">
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                capPct >= 100 ? "bg-amber-500" : "bg-sky-500",
                              )}
                              style={{ width: `${capPct}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[10px] text-muted-foreground tabular-nums">
                            {ad.impressions.toLocaleString()} /{" "}
                            {ad.maxImpressions?.toLocaleString()} cap ({capPct}%)
                          </p>
                        </div>
                      )}
                      {ad.notes && (
                        <p className="mt-2 line-clamp-1 text-[11px] italic text-muted-foreground">
                          Note: {ad.notes}
                        </p>
                      )}
                    </div>

                    <Switch
                      checked={ad.active}
                      onCheckedChange={() => toggleActive(ad.id)}
                      aria-label={ad.active ? "Pause ad" : "Activate ad"}
                    />
                  </div>

                  {/* Always-accessible footer metrics + actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3.5" />
                        {ad.impressions.toLocaleString()}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MousePointerClick className="size-3.5" />
                        {ad.clicks.toLocaleString()}
                      </span>
                      <span className="font-mono font-semibold text-foreground">
                        {ctr.toFixed(2)}% CTR
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 cursor-pointer"
                        aria-label={`Preview ${ad.sponsor} ad`}
                        title="Full preview"
                        onClick={() => setPreviewAd(ad)}
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 cursor-pointer"
                        aria-label={`Edit ${ad.sponsor} ad`}
                        title="Edit ad"
                        onClick={() => setEditState({ mode: "edit", ad })}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 cursor-pointer"
                        aria-label={`Duplicate ${ad.sponsor} ad`}
                        title="Duplicate ad"
                        onClick={() => handleDuplicate(ad)}
                      >
                        <Copy className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 cursor-pointer"
                        aria-label={`Reset stats for ${ad.sponsor} ad`}
                        title="Reset stats"
                        onClick={() => setPendingResetStats(ad)}
                      >
                        <RotateCcw className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive cursor-pointer"
                        aria-label={`Delete ${ad.sponsor} ad`}
                        title="Delete ad"
                        onClick={() => setPendingDelete(ad)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Full Creative Preview Modal */}
      <Dialog open={!!previewAd} onOpenChange={(o) => !o && setPreviewAd(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div>
                <DialogTitle>Creative preview — {previewAd?.sponsor}</DialogTitle>
                <DialogDescription>
                  {previewAd
                    ? `${formatLabel(previewAd.format)} · ${placementLabel(previewAd.placement)}`
                    : ""}
                </DialogDescription>
              </div>
              <div className="flex rounded-lg border border-border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewTheme("light")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium cursor-pointer",
                    previewTheme === "light" ? "bg-background shadow-xs" : "text-muted-foreground",
                  )}
                >
                  <Sun className="size-3" /> Light
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTheme("dark")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium cursor-pointer",
                    previewTheme === "dark" ? "bg-background shadow-xs" : "text-muted-foreground",
                  )}
                >
                  <Moon className="size-3" /> Dark
                </button>
              </div>
            </div>
          </DialogHeader>
          {previewAd && (
            <div className="space-y-3">
              <div
                className={cn(
                  "rounded-2xl border border-border p-4 sm:p-6 transition-colors",
                  previewTheme === "dark" ? "dark bg-slate-950" : "bg-slate-50",
                )}
              >
                <SponsorAdCard preview ad={previewAd} />
              </div>
              {previewAd.format !== "google" && previewAd.ctaUrl && previewAd.ctaUrl !== "#" && (
                <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs">
                  <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                    {withUtm(previewAd.ctaUrl, previewAd.id)}
                  </span>
                  <a
                    href={safeHref(withUtm(previewAd.ctaUrl, previewAd.id))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                  >
                    Test link <ExternalLink className="size-3" />
                  </a>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit / Create Dialog (2-column desktop with sticky live preview) */}
      <AdDialog
        state={editState}
        onClose={() => setEditState(null)}
        onCreate={(data) => {
          const res = addAd(data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Campaign from "${data.sponsor}" created`);
          return true;
        }}
        onUpdate={(id, data) => {
          const res = updateAd(id, data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Campaign from "${data.sponsor}" updated`);
          return true;
        }}
      />

      {/* Delete Ad Confirmation */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this campaign?</AlertDialogTitle>
            <AlertDialogDescription>
              The ad from &ldquo;{pendingDelete?.sponsor}&rdquo; will be removed from{" "}
              {pendingDelete ? placementLabel(pendingDelete.placement) : "its placement"}. This
              can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Stats Confirmation */}
      <AlertDialog
        open={!!pendingResetStats}
        onOpenChange={(open) => !open && setPendingResetStats(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingResetStats === "all"
                ? "Reset stats for all campaigns?"
                : `Reset stats for "${pendingResetStats?.sponsor}"?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Impressions, clicks, and daily history will be cleared back to zero. The ad creatives
              themselves will not be affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = pendingResetStats;
                setPendingResetStats(null);
                if (target === "all") {
                  resetStats();
                  void unwrap(resetSponsorAdStatsFn({ data: { adId: null } }))
                    .then(() => loadServerStats(false))
                    .catch(() => {});
                  toast.success("All campaign stats reset");
                } else if (target) {
                  resetStats(target.id);
                  void unwrap(resetSponsorAdStatsFn({ data: { adId: target.id } }))
                    .then(() => loadServerStats(false))
                    .catch(() => {});
                  toast.success(`Stats reset for ${target.sponsor}`);
                }
              }}
            >
              Reset stats
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Defaults Confirmation */}
      <AlertDialog open={confirmResetDefaults} onOpenChange={setConfirmResetDefaults}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset all sponsor ads to defaults?</AlertDialogTitle>
            <AlertDialogDescription>
              Custom campaigns, uploaded creatives, and recorded stats will be replaced by the
              sample seed ads. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                resetToDefaults();
                setConfirmResetDefaults(false);
                toast.success("Ads reset to defaults");
              }}
            >
              Reset defaults
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Clear Paused Draft Templates Confirmation */}
      <AlertDialog open={confirmClearDrafts} onOpenChange={setConfirmClearDrafts}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {pausedDraftCount} paused draft template{pausedDraftCount !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Only paused draft templates will be removed. Any campaign you switched ON or created
              from scratch stays untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                const removed = removeDraftTemplates();
                setConfirmClearDrafts(false);
                toast.success(
                  `Removed ${removed} paused draft template${removed !== 1 ? "s" : ""}`,
                );
              }}
            >
              Remove paused drafts
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Draft Templates Library Dialog */}
      <Dialog open={showTemplates} onOpenChange={setShowTemplates}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2">
                  <Sparkles className="size-4.5 text-amber-500" />
                  Draft Sponsor Ad Templates ({DRAFT_AD_TEMPLATES.length})
                </DialogTitle>
                <DialogDescription className="mt-1">
                  Pick any starter template to customize immediately, or load all 13 into your
                  campaigns list as paused drafts. Replace placeholder names, links, and media
                  before switching any ad Live.
                </DialogDescription>
              </div>
              <Button
                size="sm"
                className="h-9 gap-1.5 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold cursor-pointer"
                onClick={handleLoadAllDrafts}
                disabled={missingDraftCount === 0}
              >
                {missingDraftCount === 0 ? (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    All 13 loaded
                  </>
                ) : (
                  <>
                    <Plus className="size-3.5" />
                    Load All {DRAFT_AD_TEMPLATES.length} as Drafts
                    {missingDraftCount < DRAFT_AD_TEMPLATES.length
                      ? ` (${missingDraftCount} new)`
                      : ""}
                  </>
                )}
              </Button>
            </div>
          </DialogHeader>

          {/* Format filter chips */}
          <div className="flex flex-wrap items-center gap-1.5 border-y border-border py-2.5">
            {(
              [
                { value: "all", label: `All (${DRAFT_AD_TEMPLATES.length})` },
                ...AD_FORMATS.map((f) => ({
                  value: f.value,
                  label: `${f.label} (${DRAFT_AD_TEMPLATES.filter((t) => t.format === f.value).length})`,
                })),
              ] as { value: AdFormat | "all"; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTemplateFormat(opt.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer",
                  templateFormat === opt.value
                    ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                    : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 py-1 md:grid-cols-2">
            {visibleTemplates.map((template) => {
              const Icon = formatIcon[template.format];
              const slotMeta = AD_PLACEMENTS.find((p) => p.value === template.placement);
              const isLoaded = loadedDraftIds.has(template.id);
              return (
                <div
                  key={template.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-sky-500/40"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0e1d38] to-sky-600 text-white">
                          <Icon className="size-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-foreground">
                            {template.sponsor}
                          </p>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                              {formatLabel(template.format)}
                            </Badge>
                            <Badge
                              className={cn(
                                "text-[9px] px-1.5 py-0",
                                slotMeta?.mounted ? statusTone.emerald : statusTone.amber,
                              )}
                            >
                              {placementLabel(template.placement)}
                              {slotMeta && !slotMeta.mounted ? " (reserved)" : ""}
                            </Badge>
                            <Badge className={cn("text-[9px] px-1.5 py-0", statusTone.slate)}>
                              {rotateLabel(template)}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <Badge className={cn("shrink-0 text-[9px] px-1.5 py-0", statusTone.amber)}>
                        {isLoaded ? "Added" : "DRAFT"}
                      </Badge>
                    </div>

                    <div>
                      <p className="text-sm font-bold leading-snug text-foreground">
                        {template.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {template.body}
                      </p>
                    </div>

                    {template.ctaLabel && (
                      <p className="text-[10px] text-muted-foreground">
                        CTA button:{" "}
                        <span className="font-semibold text-foreground">{template.ctaLabel}</span> ·{" "}
                        <span className="font-mono">{template.ctaUrl}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 px-2 text-xs cursor-pointer"
                      onClick={() => setPreviewAd(template)}
                    >
                      <Eye className="size-3.5" />
                      Preview
                    </Button>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 rounded-lg px-2.5 text-xs cursor-pointer"
                        disabled={isLoaded}
                        onClick={() => handleLoadOneDraft(template)}
                      >
                        {isLoaded ? (
                          <>
                            <CheckCircle2 className="size-3" />
                            Added
                          </>
                        ) : (
                          <>
                            <Plus className="size-3" />
                            Add Draft
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 gap-1 rounded-lg px-2.5 text-xs bg-sky-600 text-white hover:bg-sky-500 cursor-pointer"
                        onClick={() => handleCustomizeTemplate(template)}
                      >
                        Use &amp; Customize
                        <ArrowUpRight className="size-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowTemplates(false)}>
              Close
            </Button>
            {missingDraftCount > 0 && (
              <Button
                className="bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold"
                onClick={() => {
                  handleLoadAllDrafts();
                  setShowTemplates(false);
                }}
              >
                <Plus className="size-4 mr-1" />
                Load{" "}
                {missingDraftCount === DRAFT_AD_TEMPLATES.length ? "All 13" : missingDraftCount} as
                Drafts
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdDialog({
  state,
  onClose,
  onCreate,
  onUpdate,
}: {
  state: EditState;
  onClose: () => void;
  onCreate: (data: AdInput) => boolean;
  onUpdate: (id: string, data: AdInput) => boolean;
}) {
  const editing = state?.mode === "edit" ? state.ad : null;
  const [form, setForm] = useState<AdInput>(emptyForm);
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark">("light");

  const draft = state?.mode === "create" ? state.draft : undefined;
  const key =
    state?.mode === "edit"
      ? state.ad.id
      : `${state?.mode ?? "closed"}:${draft?.sponsor ?? ""}:${draft?.title ?? ""}:${draft?.videoUrl ?? draft?.imageUrl ?? ""}`;
  useEffect(() => {
    if (editing) {
      setForm({
        sponsor: editing.sponsor,
        title: editing.title,
        body: editing.body,
        format: editing.format,
        imageUrl: editing.imageUrl ?? "",
        videoUrl: editing.videoUrl ?? "",
        adCode: editing.adCode ?? "",
        ctaLabel: editing.ctaLabel,
        ctaUrl: editing.ctaUrl,
        placement: editing.placement,
        active: editing.active,
        rotateEvery: editing.rotateEvery,
        rotateUnit: editing.rotateUnit,
        startDate: editing.startDate ?? "",
        endDate: editing.endDate ?? "",
        maxImpressions: editing.maxImpressions ?? 0,
        notes: editing.notes ?? "",
      });
    } else {
      setForm({ ...emptyForm, ...draft });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const open = state !== null;
  const isGoogle = form.format === "google";
  const showCta = !isGoogle;
  const badDates = Boolean(form.startDate && form.endDate && form.endDate < form.startDate);
  const badCtaUrl = showCta && !isValidOptionalUrl(form.ctaUrl);
  const isVideo = form.format === "video" || form.format === "interstitial";
  const badVideoUrl =
    isVideo && !form.videoUrl?.startsWith("local:") && !isValidOptionalUrl(form.videoUrl);
  const placementMeta = AD_PLACEMENTS.find((p) => p.value === form.placement);
  const canSave =
    form.sponsor.trim() !== "" &&
    (isGoogle || form.title.trim() !== "") &&
    !badDates &&
    !badCtaUrl &&
    !badVideoUrl;

  function set<K extends keyof AdInput>(field: K, value: AdInput[K]) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function uploadVideo(file: File | undefined) {
    if (!file) return;
    try {
      set("videoUrl", await storeVideo(file));
      toast.success(`"${file.name}" added`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add the video");
    }
  }

  function submit() {
    if (!canSave) return;
    const ok = editing ? onUpdate(editing.id, form) : onCreate(form);
    if (ok) onClose();
  }

  const utmPreview =
    showCta && form.ctaUrl.trim() && form.ctaUrl.trim() !== "#" && !badCtaUrl
      ? withUtm(form.ctaUrl.trim(), editing?.id ?? "ad-new-campaign")
      : "";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit sponsor campaign" : "New sponsor campaign"}</DialogTitle>
          <DialogDescription>
            Choose a creative format, target placement, rotation interval, and optional flight
            schedule. Changes sync live to /library and /dashboard.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 py-2 lg:grid-cols-12">
          {/* Left column: Form controls */}
          <div className="space-y-4 lg:col-span-7">
            {/* Format picker */}
            <div className="grid gap-2">
              <Label>Ad format</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {AD_FORMATS.map((f) => {
                  const Icon = formatIcon[f.value];
                  const selected = form.format === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      title={f.hint}
                      onClick={() => set("format", f.value)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition cursor-pointer",
                        selected
                          ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          : "border-border text-muted-foreground hover:border-sky-500/40",
                      )}
                    >
                      <Icon className="size-4.5" />
                      <span className="text-xs font-semibold">{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="ad-sponsor">Sponsor name</Label>
                <Input
                  id="ad-sponsor"
                  value={form.sponsor}
                  onChange={(e) => set("sponsor", e.target.value)}
                  placeholder="e.g. Ethio Telecom"
                  autoFocus
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ad-placement">Placement</Label>
                <Select
                  value={form.placement}
                  onValueChange={(v) => set("placement", v as AdInput["placement"])}
                >
                  <SelectTrigger id="ad-placement">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AD_PLACEMENTS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                        {!p.mounted ? " (reserved)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {placementMeta && !placementMeta.mounted && (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                Note: The <strong>Home page</strong> slot is currently reserved and not mounted on
                /. Choose <strong>Library</strong> or <strong>Dashboard</strong> for immediate
                delivery.
              </p>
            )}

            {!isGoogle && (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-title">Headline</Label>
                  <Input
                    id="ad-title"
                    value={form.title}
                    onChange={(e) => set("title", e.target.value)}
                    placeholder="e.g. Study data bundle — 2GB for 25 ETB"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-body">Body copy</Label>
                  <Textarea
                    id="ad-body"
                    value={form.body}
                    onChange={(e) => set("body", e.target.value)}
                    placeholder="Short value proposition for students"
                    rows={2}
                  />
                </div>
              </>
            )}

            {/* Format-specific media */}
            {form.format === "banner" && (
              <ImageUploadField
                label="Logo / thumbnail (optional)"
                value={form.imageUrl ?? ""}
                onChange={(v) => set("imageUrl", v)}
                hint="A branded monogram tile renders automatically if left blank."
              />
            )}

            {form.format === "image" && (
              <ImageUploadField
                label="Creative image"
                value={form.imageUrl ?? ""}
                onChange={(v) => set("imageUrl", v)}
                maxDim={1400}
                previewClassName="aspect-video h-auto w-24"
                hint="Full-width image creative. Paste a URL or upload from device."
              />
            )}

            {isVideo && (
              <div className="grid gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-video">Video URL (mp4/webm)</Label>
                  <Input
                    id="ad-video"
                    value={form.videoUrl}
                    onChange={(e) => set("videoUrl", e.target.value)}
                    placeholder="https://…/ad.mp4"
                  />
                  {badVideoUrl ? (
                    <p className="text-[11px] font-medium text-destructive">
                      Enter a valid http(s) or relative video URL.
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Paste a link or choose a file. Leave empty for an animated card made from the
                      logo and text.
                    </p>
                  )}
                  <Input
                    type="file"
                    accept="video/mp4,video/webm"
                    aria-label="Upload a video file"
                    onChange={(e) => {
                      void uploadVideo(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
                <ImageUploadField
                  label="Poster image (optional)"
                  value={form.imageUrl ?? ""}
                  onChange={(v) => set("imageUrl", v)}
                  hint="Displayed while the video buffers."
                />
              </div>
            )}

            {isGoogle && (
              <div className="grid gap-1.5">
                <Label htmlFor="ad-code">Ad code / embed snippet</Label>
                <Textarea
                  id="ad-code"
                  value={form.adCode}
                  onChange={(e) => set("adCode", e.target.value)}
                  placeholder={
                    '<ins class="adsbygoogle" data-ad-client="ca-pub-…" data-ad-slot="…"></ins>'
                  }
                  rows={4}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Runs inside a sandboxed iframe (`allow-scripts allow-popups`) isolated from
                  student cookies and storage. Leave blank to hold as &ldquo;Needs creative&rdquo;.
                </p>
              </div>
            )}

            {showCta && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-cta-label">Button label</Label>
                  <Input
                    id="ad-cta-label"
                    value={form.ctaLabel}
                    onChange={(e) => set("ctaLabel", e.target.value)}
                    placeholder="Learn more"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-cta-url">Destination URL</Label>
                  <Input
                    id="ad-cta-url"
                    value={form.ctaUrl}
                    onChange={(e) => set("ctaUrl", e.target.value)}
                    placeholder="https://sponsor.example"
                  />
                  {badCtaUrl && (
                    <p className="text-[11px] font-medium text-destructive">
                      Enter a valid http(s) URL.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Rotation & Schedule */}
            <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
              <Label className="flex items-center gap-1.5 text-sm">
                <Repeat className="size-3.5" />
                Rotation interval
              </Label>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs text-muted-foreground">Show for</span>
                <Input
                  id="ad-rotate"
                  type="number"
                  min={1}
                  value={form.rotateEvery}
                  onChange={(e) => set("rotateEvery", Number(e.target.value))}
                  className="h-9 w-24"
                />
                <Select
                  value={form.rotateUnit}
                  onValueChange={(v) => set("rotateUnit", v as RotateUnit)}
                >
                  <SelectTrigger className="h-9 w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROTATE_UNITS.map((u) => (
                      <SelectItem key={u.value} value={u.value}>
                        {u.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
              <Label className="flex items-center gap-1.5 text-sm">
                <CalendarClock className="size-3.5" />
                Schedule &amp; impression cap
              </Label>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-start" className="text-xs">
                    Start date
                  </Label>
                  <Input
                    id="ad-start"
                    type="date"
                    value={form.startDate ?? ""}
                    onChange={(e) => set("startDate", e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-end" className="text-xs">
                    End date
                  </Label>
                  <Input
                    id="ad-end"
                    type="date"
                    value={form.endDate ?? ""}
                    min={form.startDate || undefined}
                    onChange={(e) => set("endDate", e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ad-cap" className="text-xs">
                    Impression cap
                  </Label>
                  <Input
                    id="ad-cap"
                    type="number"
                    min={0}
                    value={form.maxImpressions ?? 0}
                    onChange={(e) => set("maxImpressions", Number(e.target.value))}
                    placeholder="0 = unlimited"
                  />
                </div>
              </div>
              {badDates && (
                <p className="text-[11px] font-medium text-destructive">
                  End date must be on or after the start date.
                </p>
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="ad-notes" className="text-xs">
                  Internal notes (private)
                </Label>
                <Input
                  id="ad-notes"
                  value={form.notes ?? ""}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="Invoice #, contact email, renewal reminder…"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
              <div>
                <Label htmlFor="ad-active" className="text-sm">
                  Active
                </Label>
                <p className="text-xs text-muted-foreground">
                  Serve when inside schedule &amp; cap
                </p>
              </div>
              <Switch
                id="ad-active"
                checked={form.active}
                onCheckedChange={(v) => set("active", v)}
              />
            </div>
          </div>

          {/* Right column: Sticky Live Preview */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Live preview
                </p>
                <div className="flex rounded-lg border border-border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewTheme("light")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer",
                      previewTheme === "light"
                        ? "bg-background shadow-xs"
                        : "text-muted-foreground",
                    )}
                  >
                    <Sun className="size-3" /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTheme("dark")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer",
                      previewTheme === "dark" ? "bg-background shadow-xs" : "text-muted-foreground",
                    )}
                  >
                    <Moon className="size-3" /> Dark
                  </button>
                </div>
              </div>

              <div
                className={cn(
                  "rounded-2xl border border-border p-4 transition-colors",
                  previewTheme === "dark" ? "dark bg-slate-950" : "bg-slate-50",
                )}
              >
                <SponsorAdCard
                  preview
                  ad={{
                    sponsor: form.sponsor.trim() || "Sponsor name",
                    title: form.title,
                    body: form.body,
                    format: form.format,
                    imageUrl: form.imageUrl?.trim() || undefined,
                    videoUrl: form.videoUrl?.trim() || undefined,
                    adCode: form.adCode?.trim() || undefined,
                    ctaLabel: form.ctaLabel,
                    ctaUrl: form.ctaUrl,
                  }}
                />
              </div>

              {utmPreview && (
                <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Link2 className="size-3" />
                    Tracked destination (auto-UTM)
                  </p>
                  <p className="break-all font-mono text-[10px] text-muted-foreground">
                    {utmPreview}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">
                Placement: <strong>{placementLabel(form.placement)}</strong> · Rotates every{" "}
                <strong>
                  {Math.max(Math.round(form.rotateEvery) || 1, 1)} {form.rotateUnit}
                </strong>
                .
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!canSave}>
            {editing ? "Save changes" : "Create campaign"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
