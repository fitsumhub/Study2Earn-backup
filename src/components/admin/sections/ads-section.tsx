import {
  Clapperboard,
  CalendarClock,
  Code2,
  Copy,
  Download,
  Eye,
  Image as ImageIcon,
  Megaphone,
  MousePointerClick,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { ImageUploadField } from "@/components/admin/forms/media-upload";
import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { SponsorAdCard } from "@/components/sponsor-ad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { useAds, type AdInput } from "@/hooks/use-ads";
import {
  AD_FORMATS,
  AD_PLACEMENTS,
  AD_STATUS_META,
  ROTATE_UNITS,
  adCtr,
  adStatus,
  dailyPerformance,
  formatLabel,
  placementLabel,
  rotateLabel,
  type AdFormat,
  type AdPlacement,
  type RotateUnit,
  type SponsorAd,
} from "@/lib/ad-store";
import { resolveMediaUrl } from "@/lib/media-store";
import { cn } from "@/lib/utils";

type EditState = { mode: "create" } | { mode: "edit"; ad: SponsorAd } | null;
type StatusFilter = "all" | "live" | "paused" | "scheduled" | "ended";
type SortKey = "newest" | "impressions" | "ctr" | "sponsor";

const perfChartConfig = {
  impressions: { label: "Impressions", color: "#2563eb" },
  clicks: { label: "Clicks", color: "#f59e0b" },
} satisfies ChartConfig;

const statusTone: Record<string, string> = {
  emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
  slate: "bg-muted text-slate-500 dark:text-slate-400",
  sky: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25",
  rose: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25",
  amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25",
};

const formatIcon: Record<AdFormat, typeof Megaphone> = {
  banner: Megaphone,
  image: ImageIcon,
  video: Clapperboard,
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
  rotateEvery: 30,
  rotateUnit: "seconds",
  startDate: "",
  endDate: "",
  maxImpressions: 0,
  notes: "",
};

export function AdsSection() {
  const { ads, addAd, updateAd, deleteAd, duplicateAd, toggleActive, resetStats, resetToDefaults } =
    useAds();
  const [editState, setEditState] = useState<EditState>(null);
  const [pendingDelete, setPendingDelete] = useState<SponsorAd | null>(null);
  const [search, setSearch] = useState("");
  const [placementFilter, setPlacementFilter] = useState<AdPlacement | "all">("all");
  const [formatFilter, setFormatFilter] = useState<AdFormat | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("newest");

  const liveCount = ads.filter((a) => adStatus(a) === "live").length;
  const totalImpressions = ads.reduce((sum, a) => sum + a.impressions, 0);
  const totalClicks = ads.reduce((sum, a) => sum + a.clicks, 0);
  const overallCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
  const perf = useMemo(() => dailyPerformance(ads, 14), [ads]);
  const hasPerf = perf.some((d) => d.impressions > 0 || d.clicks > 0);
  const attention = ads.filter((a) =>
    ["capped", "expired", "needs-creative"].includes(adStatus(a)),
  );

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      [
        "Sponsor",
        "Headline",
        "Format",
        "Placement",
        "Status",
        "Start",
        "End",
        "Impressions",
        "Clicks",
        "CTR %",
        "Cap",
        "Notes",
      ],
      ...ads.map((a) => [
        a.sponsor,
        a.title,
        formatLabel(a.format),
        placementLabel(a.placement),
        AD_STATUS_META[adStatus(a)].label,
        a.startDate ?? "",
        a.endDate ?? "",
        a.impressions,
        a.clicks,
        adCtr(a).toFixed(2),
        a.maxImpressions ?? "",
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
    toast.success("Ad report exported (CSV)");
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = ads.filter((ad) => {
      const st = adStatus(ad);
      if (placementFilter !== "all" && ad.placement !== placementFilter) return false;
      if (formatFilter !== "all" && ad.format !== formatFilter) return false;
      if (statusFilter === "live" && st !== "live") return false;
      if (statusFilter === "paused" && st !== "paused") return false;
      if (statusFilter === "scheduled" && st !== "scheduled") return false;
      if (statusFilter === "ended" && !["expired", "capped"].includes(st)) return false;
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
  }, [ads, search, placementFilter, formatFilter, statusFilter, sortKey]);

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
    toast.success(`Duplicated "${ad.sponsor}" ad — paused, ready to edit`);
    setEditState({ mode: "edit", ad: res.ad });
  }

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Sponsor Monetization"
        eyebrowIcon={Megaphone}
        title="Sponsor Ads & Placement Engine"
        description="Manage banner, image, video, and embed placements across student workflows with automatic rotation intervals."
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {liveCount}/{ads.length} Live
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
              {overallCtr.toFixed(2)}% Overall CTR
            </span>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={exportCsv}
              disabled={ads.length === 0}
            >
              <Download className="size-3.5" />
              Export
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={() => {
                resetToDefaults();
                toast.success("Ads reset to defaults");
              }}
            >
              <RotateCcw className="size-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
              onClick={() => setEditState({ mode: "create" })}
            >
              <Plus className="size-4" />
              Add ad
            </Button>
          </div>
        }
      />

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Live now"
          value={`${liveCount}/${ads.length}`}
          sub="Serving in placements"
          icon={Megaphone}
          accent="emerald"
        />
        <AdminKpiCard
          label="Impressions"
          value={totalImpressions.toLocaleString()}
          sub="Views that were on screen"
          icon={Eye}
          accent="violet"
        />
        <AdminKpiCard
          label="Clicks"
          value={totalClicks.toLocaleString()}
          sub="Student clickthroughs"
          icon={MousePointerClick}
          accent="amber"
        />
        <AdminKpiCard
          label="Click-through rate"
          value={`${overallCtr.toFixed(2)}%`}
          sub="Clicks ÷ impressions"
          icon={Repeat}
          accent="blue"
        />
      </div>

      {attention.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-900 dark:text-amber-200">
          <CalendarClock className="size-4 shrink-0" />
          <span className="font-semibold">
            {attention.length} ad{attention.length !== 1 ? "s" : ""} need attention:
          </span>
          <span className="text-xs">
            {attention
              .map((a) => `${a.sponsor} (${AD_STATUS_META[adStatus(a)].label.toLowerCase()})`)
              .join(" · ")}
          </span>
        </div>
      )}

      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            14-day performance
          </CardTitle>
          <CardDescription>Impressions and clicks across all ads, per day.</CardDescription>
        </CardHeader>
        <CardContent>
          {hasPerf ? (
            <ChartContainer config={perfChartConfig} className="h-[220px] w-full min-w-0">
              <LineChart data={perf} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  className="stroke-border/50"
                />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Line
                  type="monotone"
                  dataKey="impressions"
                  stroke="var(--color-impressions)"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="clicks"
                  stroke="var(--color-clicks)"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ChartContainer>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No traffic recorded yet — daily performance appears once students see your ads.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Sponsor ads
            {hasFilters && (
              <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">
                {filtered.length} of {ads.length}
              </span>
            )}
          </h2>
          <p className="text-sm text-muted-foreground">
            Banner, image, video, or Google/embed ads. When several share a spot they rotate on each
            ad&apos;s interval.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 rounded-xl border-border bg-card cursor-pointer"
            onClick={exportCsv}
            disabled={ads.length === 0}
          >
            <Download className="size-3.5" />
            Export
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 rounded-xl border-border bg-card cursor-pointer"
            onClick={() => {
              resetToDefaults();
              toast.success("Ads reset to defaults");
            }}
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
          <Button
            className="h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold shadow-sm cursor-pointer"
            onClick={() => setEditState({ mode: "create" })}
          >
            <Plus className="size-4" />
            Add ad
          </Button>
        </div>
      </div>

      {/* Search + filters */}
      {ads.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative max-w-xs flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search sponsor, headline, or body…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-card border-border pl-9"
            />
          </div>
          <Select
            value={placementFilter}
            onValueChange={(v) => setPlacementFilter(v as AdPlacement | "all")}
          >
            <SelectTrigger className="w-full bg-card border-border sm:w-40">
              <SelectValue placeholder="Placement" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All placements</SelectItem>
              {AD_PLACEMENTS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={formatFilter}
            onValueChange={(v) => setFormatFilter(v as AdFormat | "all")}
          >
            <SelectTrigger className="w-full bg-card border-border sm:w-36">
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
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="w-full bg-card border-border sm:w-32">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="live">Live</SelectItem>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="paused">Paused</SelectItem>
              <SelectItem value="ended">Ended / capped</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
            <SelectTrigger className="w-full bg-card border-border sm:w-36">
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
              className="shrink-0 cursor-pointer"
            >
              Clear
            </Button>
          )}
        </div>
      )}

      {/* List */}
      {ads.length === 0 ? (
        <AdminEmptyState
          icon={Megaphone}
          title="No sponsor ads yet"
          description="Add your first ad to start monetizing Study2Earn."
          action={
            <Button
              className="gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-white cursor-pointer"
              onClick={() => setEditState({ mode: "create" })}
            >
              <Plus className="size-4" />
              Add ad
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={Search}
          title="No ads match your filters"
          description="Try a different search term or placement filter."
          action={
            <Button variant="outline" className="cursor-pointer" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((ad) => {
            const ctr = adCtr(ad);
            const status = adStatus(ad);
            const statusMeta = AD_STATUS_META[status];
            const capPct =
              ad.maxImpressions && ad.maxImpressions > 0
                ? Math.min(100, Math.round((ad.impressions / ad.maxImpressions) * 100))
                : null;
            const FormatIcon = formatIcon[ad.format];
            const thumb = resolveMediaUrl(ad.imageUrl);
            return (
              <Card
                key={ad.id}
                className="admin-3d-card admin-3d-card-hover group bg-card rounded-2xl"
              >
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    {/* Thumb */}
                    <div className="relative size-14 shrink-0 overflow-hidden rounded-xl">
                      {thumb ? (
                        <img src={thumb} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0e1d38] to-sky-600 text-white">
                          <FormatIcon className="size-5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {ad.sponsor}
                        </p>
                        <Badge variant="secondary" className="shrink-0 gap-1 text-[10px]">
                          <FormatIcon className="size-3" />
                          {formatLabel(ad.format)}
                        </Badge>
                        <Badge variant="secondary" className="shrink-0 text-[10px]">
                          {placementLabel(ad.placement)}
                        </Badge>
                        <Badge className="shrink-0 gap-1 bg-indigo-500/10 text-[10px] text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                          <Repeat className="size-3" />
                          {rotateLabel(ad)}
                        </Badge>
                        <Badge
                          title={statusMeta.hint}
                          className={cn("shrink-0 text-[10px]", statusTone[statusMeta.tone])}
                        >
                          {statusMeta.label}
                        </Badge>
                      </div>
                      <p className="mt-0.5 truncate font-bold text-slate-900 dark:text-white">
                        {ad.title || <span className="text-muted-foreground">Untitled</span>}
                      </p>
                      <p className="mt-1 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                        {ad.body}
                      </p>

                      <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="size-3.5" />
                          {ad.impressions.toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MousePointerClick className="size-3.5" />
                          {ad.clicks.toLocaleString()}
                        </span>
                        <span className="font-mono text-muted-foreground">
                          {ctr.toFixed(2)}% CTR
                        </span>
                      </div>
                      {(ad.startDate || ad.endDate) && (
                        <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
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
                          <p className="mt-1 text-[10px] text-slate-500">
                            {ad.impressions.toLocaleString()} /{" "}
                            {ad.maxImpressions?.toLocaleString()} impressions
                          </p>
                        </div>
                      )}
                      {ad.notes && (
                        <p className="mt-2 line-clamp-1 text-[11px] italic text-slate-400">
                          Note: {ad.notes}
                        </p>
                      )}
                    </div>

                    {/* Controls */}
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <Switch
                        checked={ad.active}
                        onCheckedChange={() => toggleActive(ad.id)}
                        aria-label={ad.active ? "Pause ad" : "Activate ad"}
                      />
                      <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 cursor-pointer"
                          aria-label={`Edit ${ad.sponsor} ad`}
                          title="Edit ad"
                          onClick={() => setEditState({ mode: "edit", ad })}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 cursor-pointer"
                          aria-label={`Duplicate ${ad.sponsor} ad`}
                          title="Duplicate ad"
                          onClick={() => handleDuplicate(ad)}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 cursor-pointer"
                          aria-label={`Reset stats for ${ad.sponsor} ad`}
                          title="Reset this ad's stats"
                          onClick={() => {
                            resetStats(ad.id);
                            toast.success(`Stats reset for ${ad.sponsor}`);
                          }}
                        >
                          <RotateCcw className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive cursor-pointer"
                          aria-label={`Delete ${ad.sponsor} ad`}
                          title="Delete ad"
                          onClick={() => setPendingDelete(ad)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AdDialog
        state={editState}
        onClose={() => setEditState(null)}
        onCreate={(data) => {
          const res = addAd(data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Ad from "${data.sponsor}" added`);
          return true;
        }}
        onUpdate={(id, data) => {
          const res = updateAd(id, data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Ad from "${data.sponsor}" updated`);
          return true;
        }}
      />

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this ad?</AlertDialogTitle>
            <AlertDialogDescription>
              The ad from "{pendingDelete?.sponsor}" will be removed from every placement. This
              can't be undone.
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

  const key = state?.mode === "edit" ? state.ad.id : (state?.mode ?? "closed");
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
      setForm(emptyForm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const open = state !== null;
  const isGoogle = form.format === "google";
  const showCta = form.format !== "google";
  const badDates = !!form.startDate && !!form.endDate && form.endDate < form.startDate;
  const canSave = form.sponsor.trim() !== "" && (isGoogle || form.title.trim() !== "") && !badDates;

  function set<K extends keyof AdInput>(field: K, value: AdInput[K]) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function submit() {
    if (!canSave) return;
    const ok = editing ? onUpdate(editing.id, form) : onCreate(form);
    if (ok) onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit ad" : "New sponsor ad"}</DialogTitle>
          <DialogDescription>
            Pick a format and where it appears. Turn on the timed pop-up for a full-screen
            interstitial.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          {/* Format picker */}
          <div className="grid gap-2">
            <Label>Ad type</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                      "flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition",
                      selected
                        ? "border-brand-navy bg-brand-navy/5 text-brand-navy"
                        : "border-slate-200 text-slate-500 hover:border-brand-navy/40",
                    )}
                  >
                    <Icon className="size-5" />
                    <span className="text-xs font-semibold">{f.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="ad-sponsor">Sponsor name</Label>
              <Input
                id="ad-sponsor"
                value={form.sponsor}
                onChange={(e) => set("sponsor", e.target.value)}
                placeholder="e.g. Ethio Telecom"
                autoFocus
              />
            </div>
            <div className="grid gap-2">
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
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!isGoogle && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="ad-title">Headline</Label>
                <Input
                  id="ad-title"
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="e.g. Study data bundle — 2GB for 25 ETB"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ad-body">Body</Label>
                <Textarea
                  id="ad-body"
                  value={form.body}
                  onChange={(e) => set("body", e.target.value)}
                  placeholder="One or two lines about the offer"
                  rows={2}
                />
              </div>
            </>
          )}

          {/* Format-specific media */}
          {form.format === "banner" && (
            <ImageUploadField
              label="Logo / image"
              value={form.imageUrl ?? ""}
              onChange={(v) => set("imageUrl", v)}
              hint="Optional — a branded tile is shown if empty. Paste a URL or upload."
            />
          )}

          {form.format === "image" && (
            <ImageUploadField
              label="Creative image"
              value={form.imageUrl ?? ""}
              onChange={(v) => set("imageUrl", v)}
              maxDim={1400}
              previewClassName="aspect-video h-auto w-24"
              hint="Full-width image creative. Paste a URL or upload."
            />
          )}

          {form.format === "video" && (
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="ad-video">Video URL (mp4/webm)</Label>
                <Input
                  id="ad-video"
                  value={form.videoUrl}
                  onChange={(e) => set("videoUrl", e.target.value)}
                  placeholder="https://…/ad.mp4"
                />
                <p className="text-[11px] text-muted-foreground">
                  Host the video file and paste its URL — clips are too large to upload directly.
                </p>
              </div>
              <ImageUploadField
                label="Poster image (optional)"
                value={form.imageUrl ?? ""}
                onChange={(v) => set("imageUrl", v)}
                hint="Shown before the video plays. Paste a URL or upload."
              />
            </div>
          )}

          {isGoogle && (
            <div className="grid gap-2">
              <Label htmlFor="ad-code">Ad code / embed</Label>
              <Textarea
                id="ad-code"
                value={form.adCode}
                onChange={(e) => set("adCode", e.target.value)}
                placeholder={
                  'Paste your AdSense / ad-network snippet, e.g.\n<ins class="adsbygoogle" data-ad-client="ca-pub-…" data-ad-slot="…"></ins>'
                }
                rows={4}
                className="font-mono text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Leave empty to show a placeholder slot. Pasted code runs on the live site.
              </p>
            </div>
          )}

          {showCta && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="ad-cta-label">Button label</Label>
                <Input
                  id="ad-cta-label"
                  value={form.ctaLabel}
                  onChange={(e) => set("ctaLabel", e.target.value)}
                  placeholder="Learn more"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ad-cta-url">Button link</Label>
                <Input
                  id="ad-cta-url"
                  value={form.ctaUrl}
                  onChange={(e) => set("ctaUrl", e.target.value)}
                  placeholder="https://sponsor.example"
                />
              </div>
            </div>
          )}

          {/* Rotation interval */}
          <div className="rounded-lg border bg-slate-50 px-3 py-2.5">
            <Label className="flex items-center gap-1.5 text-sm">
              <Repeat className="size-3.5" />
              Rotation interval
            </Label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              How long this ad shows before the slot rotates to the next ad in the same spot.
            </p>
            <div className="mt-3 flex items-center gap-3 border-t border-slate-200 pt-3">
              <Label htmlFor="ad-rotate" className="text-sm">
                Show for
              </Label>
              <Input
                id="ad-rotate"
                type="number"
                min={1}
                value={form.rotateEvery}
                onChange={(e) => set("rotateEvery", Number(e.target.value))}
                className="w-24"
              />
              <Select
                value={form.rotateUnit}
                onValueChange={(v) => set("rotateUnit", v as RotateUnit)}
              >
                <SelectTrigger className="w-32">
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

          {/* Schedule & budget */}
          <div className="rounded-lg border bg-slate-50 px-3 py-2.5">
            <Label className="flex items-center gap-1.5 text-sm">
              <CalendarClock className="size-3.5" />
              Schedule &amp; budget
            </Label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Optional. The ad only serves between these dates and stops at the impression cap.
            </p>
            <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-3">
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
            <div className="mt-3 grid gap-1.5">
              <Label htmlFor="ad-notes" className="text-xs">
                Internal notes (never shown to students)
              </Label>
              <Input
                id="ad-notes"
                value={form.notes ?? ""}
                onChange={(e) => set("notes", e.target.value)}
                placeholder="e.g. Invoice #123 · contact: sales@sponsor.com"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-slate-50 px-3 py-2.5">
            <div>
              <Label htmlFor="ad-active" className="text-sm">
                Active
              </Label>
              <p className="text-xs text-muted-foreground">Show this ad on the live site</p>
            </div>
            <Switch
              id="ad-active"
              checked={form.active}
              onCheckedChange={(v) => set("active", v)}
            />
          </div>

          {/* Live preview */}
          <div className="rounded-lg border bg-slate-50 p-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Preview
            </p>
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
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!canSave}>
            {editing ? "Save changes" : "Add ad"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
