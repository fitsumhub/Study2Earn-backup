/**
 * Admin Leaderboard Management console: real Postgres-backed analytics & trends, XP distribution
 * histogram, anomaly & duplicate detection, server-paginated standings with bulk moderation and
 * student investigation drawer, scheduled rich announcements, dry-run rules simulator, prize editor
 * with image uploads, season snapshots & fulfillment tracking, and audit log. Zero localStorage.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  History,
  ImagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import {
  AnomalySeverityBadge,
  LeaderboardAuditTab,
  LeaderboardSnapshotsTab,
  StudentInvestigationDrawer,
} from "@/components/admin/sections/leaderboard-panels";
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
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { LEADERBOARD_CONFIG_QUERY_KEY } from "@/hooks/use-leaderboard-prizes";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  adminBulkLeaderboardUsersFn,
  adminExportLeaderboardCsvFn,
  adminLeaderboardOverviewFn,
  adminLeaderboardStandingsFn,
  adminPreviewLeaderboardRulesFn,
  adminSaveLeaderboardConfigFn,
  adminToggleLeaderboardUserFn,
} from "@/lib/api/leaderboard.functions";
import { uploadFile } from "@/lib/api/upload-client";
import {
  DEFAULT_LEADERBOARD_REWARDS,
  type AnnouncementSeverity,
  type LeaderboardConfig,
  type LeaderboardPrize,
  type LeaderboardRangeDays,
  type LeaderboardRulesPreview,
  type StandingsStatusFilter,
} from "@/lib/leaderboard-config";
import type { LeaderboardCadence } from "@/lib/leaderboard-period";
import {
  PRIZE_ICON_MAP,
  PRIZE_ICON_OPTIONS,
  PRIZE_TINT_MAP,
  PRIZE_TINT_OPTIONS,
} from "@/lib/leaderboard-prizes-store";
import { formatStudyTime } from "@/lib/leaderboard-store";
import { cn } from "@/lib/utils";

const xpTrendChartConfig = {
  examPassXp: { label: "Exams XP", color: "#f59e0b" },
  readingXp: { label: "Reading XP", color: "#0ea5e9" },
  referralXp: { label: "Referrals XP", color: "#10b981" },
  otherXp: { label: "Other XP", color: "#8b5cf6" },
};

const engagementTrendConfig = {
  activeEarners: { label: "Active Earners", color: "#0284c7" },
  readingMinutes: { label: "Reading Minutes", color: "#d97706" },
};

const uniChartConfig = {
  totalXp: { label: "Total XP", color: "#f59e0b" },
};

const histChartConfig = {
  count: { label: "Scholars", color: "#6366f1" },
};

function deltaBadge(pct: number | null): { change: string; trend: "up" | "down" | "neutral" } {
  if (pct === null) return { change: "New", trend: "up" };
  if (pct > 0) return { change: `+${pct}%`, trend: "up" };
  if (pct < 0) return { change: `${pct}%`, trend: "down" };
  return { change: "0%", trend: "neutral" };
}

function nextPrizeId() {
  return `prize-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function LeaderboardSection() {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState<LeaderboardCadence>("weekly");
  const [rangeDays, setRangeDays] = useState<LeaderboardRangeDays>(30);
  const [activeTab, setActiveTab] = useState("analytics");

  const [draft, setDraft] = useState<LeaderboardConfig | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [uploadingPrizeId, setUploadingPrizeId] = useState<string | null>(null);

  // String states for numeric inputs so admins can clear & retype freely without mid-typing jumps.
  const [maxRowsText, setMaxRowsText] = useState("100");
  const [minXpText, setMinXpText] = useState("0");
  const [minMinsText, setMinMinsText] = useState("0");
  const [minUniText, setMinUniText] = useState("1");

  // Standings server-side pagination & bulk selection.
  const [userSearch, setUserSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StandingsStatusFilter>("all");
  const [standingsPage, setStandingsPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);

  // Dry-run rules preview.
  const [preview, setPreview] = useState<LeaderboardRulesPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ["admin", "leaderboard-overview", period, rangeDays],
    queryFn: () => unwrap(adminLeaderboardOverviewFn({ data: { period, rangeDays } })),
    staleTime: 30_000,
  });

  const standingsQuery = useQuery({
    queryKey: ["admin", "leaderboard-standings", period, userSearch, statusFilter, standingsPage],
    queryFn: () =>
      unwrap(
        adminLeaderboardStandingsFn({
          data: {
            period,
            search: userSearch,
            status: statusFilter,
            page: standingsPage,
            pageSize: 25,
            sortBy: "rank",
            sortDir: "asc",
          },
        }),
      ),
    enabled: activeTab === "users",
    staleTime: 15_000,
  });

  const data = overviewQuery.data;

  const syncNumericText = (cfg: LeaderboardConfig) => {
    setMaxRowsText(String(cfg.maxRows));
    setMinXpText(String(cfg.minXpToRank));
    setMinMinsText(String(Math.round(cfg.minReadingSecondsToRank / 60)));
    setMinUniText(String(cfg.minUniversityStudents));
  };

  useEffect(() => {
    if (data?.config && !dirty) {
      setDraft(data.config);
      syncNumericText(data.config);
    }
  }, [data?.config, dirty]);

  const cfg = draft ?? data?.config ?? null;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "leaderboard-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "leaderboard-standings"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "leaderboard-audit"] }),
      queryClient.invalidateQueries({ queryKey: ["platform", "leaderboard"] }),
      queryClient.invalidateQueries({ queryKey: LEADERBOARD_CONFIG_QUERY_KEY }),
    ]);
  };

  const patchDraft = (patch: Partial<LeaderboardConfig>) => {
    if (!cfg) return;
    setDirty(true);
    setDraft({ ...cfg, ...patch });
  };

  const resolvedDraft = (): LeaderboardConfig | null => {
    if (!cfg) return null;
    const maxRows = Math.max(10, Math.min(500, Math.round(Number(maxRowsText) || 100)));
    const minXpToRank = Math.max(0, Math.min(1_000_000, Math.round(Number(minXpText) || 0)));
    const minReadingSecondsToRank =
      Math.max(0, Math.min(60_000, Math.round(Number(minMinsText) || 0))) * 60;
    const minUniversityStudents = Math.max(1, Math.min(100, Math.round(Number(minUniText) || 1)));
    return { ...cfg, maxRows, minXpToRank, minReadingSecondsToRank, minUniversityStudents };
  };

  const handleSave = async () => {
    const payload = resolvedDraft();
    if (!payload) return;
    setSaving(true);
    try {
      const saved = await unwrap(adminSaveLeaderboardConfigFn({ data: payload }));
      setDraft(saved);
      syncNumericText(saved);
      setDirty(false);
      setPreview(null);
      await invalidateAll();
      toast.success("Leaderboard settings saved to database.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not save leaderboard settings."));
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (data?.config) {
      setDraft(data.config);
      syncNumericText(data.config);
      setDirty(false);
      setPreview(null);
    }
  };

  const handlePreviewRules = async () => {
    const payload = resolvedDraft();
    if (!payload) return;
    setPreviewing(true);
    try {
      const res = await unwrap(
        adminPreviewLeaderboardRulesFn({ data: { period, patch: payload } }),
      );
      setPreview(res);
    } catch (err) {
      toast.error(errorMessage(err, "Could not simulate rules impact."));
    } finally {
      setPreviewing(false);
    }
  };

  const handleToggleUser = async (
    userId: string,
    userName: string,
    action: "exclude" | "include" | "mark_test" | "unmark_test",
  ) => {
    setBusyUserId(userId);
    try {
      const res = await unwrap(adminToggleLeaderboardUserFn({ data: { userId, action } }));
      if (!dirty) setDraft(res.config);
      else if (draft) setDraft({ ...draft, excludedUserIds: res.config.excludedUserIds });
      await invalidateAll();
      const labels: Record<typeof action, string> = {
        exclude: `${userName} hidden from leaderboard`,
        include: `${userName} restored to leaderboard`,
        mark_test: `${userName} marked as test account`,
        unmark_test: `${userName} unmarked as test account`,
      };
      toast.success(labels[action]);
    } catch (err) {
      toast.error(errorMessage(err, "Could not update user visibility."));
    } finally {
      setBusyUserId(null);
    }
  };

  const handleBulk = async (action: "exclude" | "include" | "mark_test" | "unmark_test") => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await unwrap(adminBulkLeaderboardUsersFn({ data: { userIds: ids, action } }));
      if (!dirty) setDraft(res.config);
      else if (draft) setDraft({ ...draft, excludedUserIds: res.config.excludedUserIds });
      setSelectedIds(new Set());
      await invalidateAll();
      toast.success(`Updated ${res.updated} account(s) (${action.replace("_", " ")}).`);
    } catch (err) {
      toast.error(errorMessage(err, "Bulk action failed."));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const res = await unwrap(
        adminExportLeaderboardCsvFn({
          data: { period, search: userSearch, status: statusFilter },
        }),
      );
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported all ${res.rowCount} matching row(s) to CSV.`);
    } catch (err) {
      toast.error(errorMessage(err, "CSV export failed."));
    } finally {
      setExporting(false);
    }
  };

  const handleToggleReason = (reason: string, checked: boolean) => {
    if (!cfg) return;
    const set = new Set(cfg.countedReasons);
    if (checked) set.add(reason);
    else set.delete(reason);
    patchDraft({ countedReasons: [...set] });
  };

  const addPrize = () => {
    if (!cfg) return;
    const prize: LeaderboardPrize = {
      id: nextPrizeId(),
      rankLabel: `#${cfg.prizes.prizes.length + 1}`,
      title: "New prize",
      icon: "gift",
      tint: "slate",
    };
    patchDraft({ prizes: { ...cfg.prizes, prizes: [...cfg.prizes.prizes, prize] } });
  };

  const updatePrize = (id: string, patch: Partial<Omit<LeaderboardPrize, "id">>) => {
    if (!cfg) return;
    patchDraft({
      prizes: {
        ...cfg.prizes,
        prizes: cfg.prizes.prizes.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      },
    });
  };

  const handlePrizeImageUpload = async (prizeId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingPrizeId(prizeId);
    try {
      const done = await uploadFile(file, "media-image", { alt: "Leaderboard prize" });
      updatePrize(prizeId, { image: done.url });
      toast.success("Prize image uploaded. Click Save Prizes to publish.");
    } catch (err) {
      toast.error(errorMessage(err, "Image upload failed."));
    } finally {
      setUploadingPrizeId(null);
    }
  };

  const removePrize = (id: string) => {
    if (!cfg || cfg.prizes.prizes.length <= 1) {
      toast.error("Keep at least one prize tier.");
      return;
    }
    patchDraft({
      prizes: {
        ...cfg.prizes,
        prizes: cfg.prizes.prizes.filter((p) => p.id !== id),
      },
    });
  };

  const movePrize = (id: string, direction: "up" | "down") => {
    if (!cfg) return;
    const prizes = [...cfg.prizes.prizes];
    const index = prizes.findIndex((p) => p.id === id);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= prizes.length) return;
    [prizes[index], prizes[target]] = [prizes[target], prizes[index]];
    patchDraft({ prizes: { ...cfg.prizes, prizes } });
  };

  const kpis = data?.kpis;
  const xpDelta = deltaBadge(kpis?.xpDeltaPct ?? 0);
  const earnersDelta = deltaBadge(kpis?.earnersDeltaPct ?? 0);
  const readDelta = deltaBadge(kpis?.readingDeltaPct ?? 0);
  const pageItems = standingsQuery.data?.items ?? [];
  const allPageSelected = pageItems.length > 0 && pageItems.every((s) => selectedIds.has(s.id));

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Leaderboard Control Center"
        eyebrowIcon={Trophy}
        title="Rankings, Operations & Analytics"
        description="Full Postgres-backed control: analytics, anomalies, bulk moderation, student investigation, dry-run rules simulation, scheduled banners, prizes, snapshots, and audit history."
        badges={
          <>
            <Badge
              variant="outline"
              className={cn(
                "text-[11px]",
                cfg?.enabled
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-400/40 bg-rose-500/15 text-rose-200",
              )}
            >
              {cfg?.enabled ? "Live" : "Paused"}
            </Badge>
            {(kpis?.anomaliesCount ?? 0) > 0 && (
              <Badge
                variant="outline"
                className="border-amber-400/40 bg-amber-500/20 text-amber-200 text-[11px]"
              >
                {kpis?.anomaliesCount} flag{kpis?.anomaliesCount === 1 ? "" : "s"}
              </Badge>
            )}
            {dirty && (
              <Badge
                variant="outline"
                className="border-sky-400/40 bg-sky-500/20 text-sky-200 text-[11px]"
              >
                Unsaved changes
              </Badge>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={period} onValueChange={(v) => setPeriod(v as LeaderboardCadence)}>
              <SelectTrigger className="h-9 w-36 bg-white/10 border-white/20 text-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="weekly">Weekly Sprint</SelectItem>
                <SelectItem value="monthly">Monthly Season</SelectItem>
                <SelectItem value="yearly">Annual Scholars</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={String(rangeDays)}
              onValueChange={(v) => setRangeDays(Number(v) as LeaderboardRangeDays)}
            >
              <SelectTrigger className="h-9 w-28 bg-white/10 border-white/20 text-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7d</SelectItem>
                <SelectItem value="30">Last 30d</SelectItem>
                <SelectItem value="90">Last 90d</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              size="sm"
              onClick={() => void invalidateAll()}
              disabled={overviewQuery.isFetching}
              className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5"
            >
              <RefreshCw className={cn("size-3.5", overviewQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>

            <a href="/leaderboard" target="_blank" rel="noreferrer">
              <Button
                variant="outline"
                size="sm"
                className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5"
              >
                <ExternalLink className="size-3.5" />
                View Live
              </Button>
            </a>

            {dirty && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDiscard}
                  className="h-9 text-slate-200 hover:bg-white/10"
                >
                  Discard
                </Button>
                <Button
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="h-9 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold gap-1.5"
                >
                  <Save className="size-3.5" />
                  {saving ? "Saving…" : "Save Changes"}
                </Button>
              </>
            )}
          </div>
        }
      />

      {overviewQuery.isError && (
        <Card className="border-rose-500/40 bg-rose-500/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
              <ShieldAlert className="size-4" />
              <span>Failed to load leaderboard analytics from Postgres.</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => void overviewQuery.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {overviewQuery.isPending && !data ? (
        <Card className="rounded-2xl">
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            Loading live leaderboard analytics & settings…
          </CardContent>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
          <TabsList className="flex flex-wrap h-auto gap-1 p-1">
            <TabsTrigger value="analytics" className="gap-1.5 text-xs">
              <BarChart3 className="size-3.5" />
              Analytics & Trends
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-1.5 text-xs">
              <Users className="size-3.5" />
              Standings & Users
            </TabsTrigger>
            <TabsTrigger value="controls" className="gap-1.5 text-xs">
              <Settings className="size-3.5" />
              Settings & Controls
            </TabsTrigger>
            <TabsTrigger value="prizes" className="gap-1.5 text-xs">
              <Trophy className="size-3.5" />
              Grand Prizes ({cfg?.prizes.prizes.length ?? 0})
            </TabsTrigger>
            <TabsTrigger value="rules" className="gap-1.5 text-xs">
              <Zap className="size-3.5" />
              XP Rules ({cfg?.countedReasons.length ?? 0})
            </TabsTrigger>
            <TabsTrigger value="snapshots" className="gap-1.5 text-xs">
              <Archive className="size-3.5" />
              Seasons & Prizes
            </TabsTrigger>
            <TabsTrigger value="audit" className="gap-1.5 text-xs">
              <History className="size-3.5" />
              Audit Log
            </TabsTrigger>
          </TabsList>

          {/* ════════════════════ TAB 1: ANALYTICS & TRENDS ════════════════════ */}
          <TabsContent value="analytics" className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <AdminKpiCard
                label="Ranked Scholars"
                value={(kpis?.activeRanked ?? 0).toLocaleString()}
                icon={Trophy}
                accent="amber"
                sub={`${kpis?.totalAccountsWithActivity ?? 0} total active · ${kpis?.excludedCount ?? 0} hidden · ${kpis?.testAccountsCount ?? 0} test`}
              />
              <AdminKpiCard
                label={`XP Earned (${rangeDays}d)`}
                value={(kpis?.totalXpInRange ?? 0).toLocaleString()}
                icon={Zap}
                accent="emerald"
                change={xpDelta.change}
                trend={xpDelta.trend}
                sparkline={data?.dailyTrends.map((d) => d.xpEarned)}
                sub={`Prior ${rangeDays}d: ${(kpis?.prevTotalXpInRange ?? 0).toLocaleString()} XP`}
              />
              <AdminKpiCard
                label={`Active Earners (${rangeDays}d)`}
                value={(kpis?.activeEarnersInRange ?? 0).toLocaleString()}
                icon={Activity}
                accent="blue"
                change={earnersDelta.change}
                trend={earnersDelta.trend}
                sparkline={data?.dailyTrends.map((d) => d.activeEarners)}
                sub={`Prior ${rangeDays}d: ${(kpis?.prevActiveEarnersInRange ?? 0).toLocaleString()} students`}
              />
              <AdminKpiCard
                label={`Verified Reading (${rangeDays}d)`}
                value={`${(kpis?.readingHoursInRange ?? 0).toLocaleString()}h`}
                icon={BookOpen}
                accent="violet"
                change={readDelta.change}
                trend={readDelta.trend}
                sparkline={data?.dailyTrends.map((d) => d.readingMinutes)}
                sub={`Prior ${rangeDays}d: ${(kpis?.prevReadingHoursInRange ?? 0).toLocaleString()}h`}
              />
              <AdminKpiCard
                label="Active Universities"
                value={(kpis?.universitiesCount ?? 0).toLocaleString()}
                icon={Building2}
                accent="blue"
                sub={`Campuses with ranked students (${period})`}
              />
              <AdminKpiCard
                label="Avg / Median XP"
                value={`${(kpis?.avgXp ?? 0).toLocaleString()} / ${(kpis?.medianXp ?? 0).toLocaleString()}`}
                icon={TrendingUp}
                accent="slate"
                sub={`Distribution across ranked students (${period})`}
              />
            </div>

            {(data?.anomalies.length ?? 0) > 0 && (
              <Card className="admin-3d-card rounded-2xl border-amber-500/35">
                <CardHeader>
                  <CardTitle className="font-serif text-base flex items-center gap-2">
                    <AlertTriangle className="size-4 text-amber-500" />
                    Anomaly & Duplicate Account Flags ({data?.anomalies.length})
                  </CardTitle>
                  <CardDescription>
                    Auto-detected duplicate display names, unusual 24h XP spikes, and missing
                    universities among top scholars.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 max-h-72 overflow-y-auto">
                  {(data?.anomalies ?? []).map((a, idx) => (
                    <div
                      key={`${a.kind}-${a.userId}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <AnomalySeverityBadge severity={a.severity} />
                        <span className="font-semibold">{a.userName}</span>
                        <span className="text-muted-foreground">{a.detail}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => setInspectedUserId(a.userId)}
                        >
                          Investigate
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          disabled={busyUserId === a.userId}
                          onClick={() => void handleToggleUser(a.userId, a.userName, "exclude")}
                        >
                          <EyeOff className="size-3 mr-1" />
                          Hide
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="admin-3d-card rounded-2xl">
                <CardHeader>
                  <CardTitle className="font-serif text-base flex items-center gap-2">
                    <Sparkles className="size-4 text-amber-500" />
                    Daily XP Trend by Source ({rangeDays}d)
                  </CardTitle>
                  <CardDescription>
                    Positive counted XP earned per day (active, non-excluded students, EAT). Debits
                    tracked separately so stacked areas never distort.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={xpTrendChartConfig} className="h-[260px] w-full">
                    <AreaChart data={data?.dailyTrends ?? []}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                      <YAxis tickLine={false} axisLine={false} fontSize={11} width={44} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Area
                        type="monotone"
                        dataKey="examPassXp"
                        stackId="1"
                        stroke="#f59e0b"
                        fill="#f59e0b"
                        fillOpacity={0.35}
                      />
                      <Area
                        type="monotone"
                        dataKey="readingXp"
                        stackId="1"
                        stroke="#0ea5e9"
                        fill="#0ea5e9"
                        fillOpacity={0.35}
                      />
                      <Area
                        type="monotone"
                        dataKey="referralXp"
                        stackId="1"
                        stroke="#10b981"
                        fill="#10b981"
                        fillOpacity={0.35}
                      />
                      <Area
                        type="monotone"
                        dataKey="otherXp"
                        stackId="1"
                        stroke="#8b5cf6"
                        fill="#8b5cf6"
                        fillOpacity={0.3}
                      />
                    </AreaChart>
                  </ChartContainer>
                </CardContent>
              </Card>

              <Card className="admin-3d-card rounded-2xl">
                <CardHeader>
                  <CardTitle className="font-serif text-base flex items-center gap-2">
                    <Activity className="size-4 text-sky-500" />
                    Active Earners & Reading Time ({rangeDays}d)
                  </CardTitle>
                  <CardDescription>
                    Daily unique active students earning XP alongside verified reading minutes
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={engagementTrendConfig} className="h-[260px] w-full">
                    <LineChart data={data?.dailyTrends ?? []}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                      <YAxis
                        yAxisId="left"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        width={36}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        width={42}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="activeEarners"
                        stroke="#0284c7"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="readingMinutes"
                        stroke="#d97706"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ChartContainer>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-6">
                <Card className="admin-3d-card rounded-2xl">
                  <CardHeader>
                    <CardTitle className="font-serif text-base flex items-center gap-2">
                      <BarChart3 className="size-4 text-indigo-500" />
                      XP Distribution Histogram ({period})
                    </CardTitle>
                    <CardDescription>
                      How ranked scholars are distributed across XP brackets
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={histChartConfig} className="h-[190px] w-full">
                      <BarChart data={data?.xpHistogram ?? []}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis
                          allowDecimals={false}
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                          width={34}
                        />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ChartContainer>
                  </CardContent>
                </Card>

                <Card className="admin-3d-card rounded-2xl">
                  <CardHeader>
                    <CardTitle className="font-serif text-base flex items-center gap-2">
                      <Building2 className="size-4 text-indigo-500" />
                      Top Universities ({period})
                    </CardTitle>
                    <CardDescription>Total XP earned by ranked students per campus</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {(data?.universities.length ?? 0) === 0 ? (
                      <p className="py-10 text-center text-xs text-muted-foreground">
                        No ranked university data in this period yet.
                      </p>
                    ) : (
                      <>
                        <ChartContainer config={uniChartConfig} className="h-[200px] w-full">
                          <BarChart
                            data={(data?.universities ?? []).slice(0, 8).map((u) => ({
                              ...u,
                              shortName: u.name.replace(" University", ""),
                            }))}
                            layout="vertical"
                            margin={{ left: 10, right: 16 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" fontSize={11} tickLine={false} axisLine={false} />
                            <YAxis
                              type="category"
                              dataKey="shortName"
                              width={130}
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                            />
                            <ChartTooltip content={<ChartTooltipContent />} />
                            <Bar dataKey="totalXp" fill="#f59e0b" radius={[0, 6, 6, 0]} />
                          </BarChart>
                        </ChartContainer>

                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>#</TableHead>
                                <TableHead>University</TableHead>
                                <TableHead className="text-right">Students</TableHead>
                                <TableHead className="text-right">Total XP</TableHead>
                                <TableHead className="text-right">Avg XP</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {(data?.universities ?? []).slice(0, 10).map((u) => (
                                <TableRow key={u.name}>
                                  <TableCell className="font-mono text-xs">{u.rank}</TableCell>
                                  <TableCell className="text-xs font-medium">
                                    <div>{u.name}</div>
                                    <div className="text-[10px] text-muted-foreground">
                                      {u.city ? `${u.city} · ` : ""}Top: {u.topStudent}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs">
                                    {u.students}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs font-semibold">
                                    {u.totalXp.toLocaleString()}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs">
                                    {u.avgXp.toLocaleString()}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                <Card className="admin-3d-card rounded-2xl">
                  <CardHeader>
                    <CardTitle className="font-serif text-base flex items-center gap-2">
                      <TrendingUp className="size-4 text-emerald-500" />
                      Top Gainers ({rangeDays}d vs Prior {rangeDays}d)
                    </CardTitle>
                    <CardDescription>Fastest-climbing students by counted XP</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {(data?.topMovers.length ?? 0) === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No XP gains recorded in the last {rangeDays} days.
                      </p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Student</TableHead>
                            <TableHead className="text-right">Last {rangeDays}d</TableHead>
                            <TableHead className="text-right">Prior</TableHead>
                            <TableHead className="text-right">Delta</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(data?.topMovers ?? []).map((m) => (
                            <TableRow
                              key={m.id}
                              className="cursor-pointer hover:bg-muted/40"
                              onClick={() => setInspectedUserId(m.id)}
                            >
                              <TableCell className="text-xs">
                                <div className="font-medium">{m.name}</div>
                                <div className="text-[10px] text-muted-foreground">
                                  {m.university || "University not set"}
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs font-semibold">
                                +{m.currentXp.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-muted-foreground">
                                +{m.prevXp.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "font-mono text-[10px]",
                                    m.deltaXp >= 0
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                      : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                                  )}
                                >
                                  {m.deltaXp >= 0 ? "+" : ""}
                                  {m.deltaXp.toLocaleString()}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>

                <Card className="admin-3d-card rounded-2xl">
                  <CardHeader>
                    <CardTitle className="font-serif text-base flex items-center gap-2">
                      <Award className="size-4 text-amber-500" />
                      XP Source Breakdown ({rangeDays}d)
                    </CardTitle>
                    <CardDescription>
                      Filtered identically to rankings (active, non-excluded students)
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {(data?.reasonBreakdown.length ?? 0) === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No XP ledger entries found in this window.
                      </p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Source</TableHead>
                            <TableHead className="text-right">Events</TableHead>
                            <TableHead className="text-right">Net XP</TableHead>
                            <TableHead className="text-right">Share</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(data?.reasonBreakdown ?? []).map((r) => (
                            <TableRow key={r.reason}>
                              <TableCell className="text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{r.label}</span>
                                  <Badge
                                    variant="secondary"
                                    className={cn(
                                      "text-[10px]",
                                      r.counted
                                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                        : "bg-slate-500/10 text-slate-600 dark:text-slate-400",
                                    )}
                                  >
                                    {r.counted ? "Counted" : "Excluded"}
                                  </Badge>
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs">
                                {r.events.toLocaleString()}
                              </TableCell>
                              <TableCell
                                className={cn(
                                  "text-right font-mono text-xs font-semibold",
                                  r.netXp < 0 && "text-rose-600 dark:text-rose-400",
                                )}
                              >
                                {r.netXp > 0 ? "+" : ""}
                                {r.netXp.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-muted-foreground">
                                {r.counted && r.netXp > 0 ? `${r.sharePct}%` : "—"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* ════════════════════ TAB 2: STANDINGS & USERS (PAGINATED + BULK) ════════════════════ */}
          <TabsContent value="users" className="space-y-4">
            <Card className="admin-3d-card rounded-2xl">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="font-serif text-base">
                      Standings, Investigation & Bulk Moderation
                    </CardTitle>
                    <CardDescription>
                      Server-paginated (no 500-row cap). Click any student row to investigate XP
                      ledger, anti-cheat signals, adjust XP, or send a direct notification.
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    disabled={exporting}
                    onClick={() => void handleExportCsv()}
                  >
                    <Download className="size-3.5" />
                    {exporting ? "Exporting…" : "Export All Filtered CSV"}
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3">
                  <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <Input
                      id="admin-lb-search"
                      name="adminLbSearch"
                      value={userSearch}
                      onChange={(e) => {
                        setUserSearch(e.target.value);
                        setStandingsPage(1);
                      }}
                      placeholder="Search by name, email, university, or department…"
                      className="pl-8 h-9 text-xs"
                    />
                  </div>
                  <Select
                    value={statusFilter}
                    onValueChange={(v) => {
                      setStatusFilter(v as StandingsStatusFilter);
                      setStandingsPage(1);
                    }}
                  >
                    <SelectTrigger className="h-9 w-44 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Accounts</SelectItem>
                      <SelectItem value="eligible">Currently Ranked</SelectItem>
                      <SelectItem value="excluded">Hidden by Admin</SelectItem>
                      <SelectItem value="test">Test Accounts</SelectItem>
                      <SelectItem value="ineligible">Other Ineligible</SelectItem>
                      <SelectItem value="missing_uni">Missing University</SelectItem>
                      <SelectItem value="missing_dept">Missing Department</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {selectedIds.size > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
                    <span className="font-semibold">
                      {selectedIds.size} account{selectedIds.size === 1 ? "" : "s"} selected
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        disabled={bulkBusy}
                        onClick={() => void handleBulk("exclude")}
                      >
                        Bulk Hide
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        disabled={bulkBusy}
                        onClick={() => void handleBulk("include")}
                      >
                        Bulk Restore
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        disabled={bulkBusy}
                        onClick={() => void handleBulk("mark_test")}
                      >
                        Bulk Mark Test
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        disabled={bulkBusy}
                        onClick={() => void handleBulk("unmark_test")}
                      >
                        Bulk Unmark Test
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-[11px]"
                        onClick={() => setSelectedIds(new Set())}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-8">
                          <Checkbox
                            aria-label="Select page"
                            checked={allPageSelected}
                            onCheckedChange={(checked) => {
                              const next = new Set(selectedIds);
                              for (const s of pageItems) {
                                if (checked) next.add(s.id);
                                else next.delete(s.id);
                              }
                              setSelectedIds(next);
                            }}
                          />
                        </TableHead>
                        <TableHead>Rank</TableHead>
                        <TableHead>Student</TableHead>
                        <TableHead>University</TableHead>
                        <TableHead className="text-right">XP</TableHead>
                        <TableHead className="text-right">Reading</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {standingsQuery.isPending ? (
                        <TableRow>
                          <TableCell
                            colSpan={8}
                            className="py-10 text-center text-xs text-muted-foreground"
                          >
                            Loading standings from Postgres…
                          </TableCell>
                        </TableRow>
                      ) : pageItems.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={8}
                            className="py-10 text-center text-xs text-muted-foreground"
                          >
                            No accounts match your search or filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        pageItems.map((s) => {
                          const busy = busyUserId === s.id;
                          const checked = selectedIds.has(s.id);
                          return (
                            <TableRow key={s.id} className="hover:bg-muted/30">
                              <TableCell onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  aria-label={`Select ${s.name}`}
                                  checked={checked}
                                  onCheckedChange={(val) => {
                                    const next = new Set(selectedIds);
                                    if (val) next.add(s.id);
                                    else next.delete(s.id);
                                    setSelectedIds(next);
                                  }}
                                />
                              </TableCell>
                              <TableCell
                                className="font-mono text-xs font-bold cursor-pointer"
                                onClick={() => setInspectedUserId(s.id)}
                              >
                                {s.rank !== null ? `#${s.rank}` : "—"}
                              </TableCell>
                              <TableCell
                                className="text-xs cursor-pointer"
                                onClick={() => setInspectedUserId(s.id)}
                              >
                                <div className="font-semibold hover:underline">{s.name}</div>
                                <div className="text-[10px] text-muted-foreground">{s.email}</div>
                              </TableCell>
                              <TableCell
                                className="text-xs cursor-pointer"
                                onClick={() => setInspectedUserId(s.id)}
                              >
                                <div>{s.university || "University not set"}</div>
                                {s.department && (
                                  <div className="text-[10px] text-muted-foreground">
                                    {s.department}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs font-semibold">
                                {s.xp.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs">
                                {formatStudyTime(s.seconds)}
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-wrap gap-1">
                                  {s.eligible ? (
                                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                      Ranked
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-[10px]">
                                      {s.ineligibleReason}
                                    </Badge>
                                  )}
                                  {s.isTest && (
                                    <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[10px]">
                                      Test
                                    </Badge>
                                  )}
                                  {s.isExcluded && (
                                    <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 text-[10px]">
                                      Hidden
                                    </Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-1.5">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2 text-[11px]"
                                    onClick={() => setInspectedUserId(s.id)}
                                  >
                                    Inspect
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleToggleUser(
                                        s.id,
                                        s.name,
                                        s.isExcluded ? "include" : "exclude",
                                      )
                                    }
                                    className="h-7 px-2 text-[11px] gap-1"
                                  >
                                    {s.isExcluded ? (
                                      <>
                                        <Eye className="size-3" />
                                        Restore
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="size-3" />
                                        Hide
                                      </>
                                    )}
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleToggleUser(
                                        s.id,
                                        s.name,
                                        s.isTest ? "unmark_test" : "mark_test",
                                      )
                                    }
                                    className="h-7 px-2 text-[11px] gap-1"
                                  >
                                    <FlaskConical className="size-3" />
                                    {s.isTest ? "Unmark" : "Test"}
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {standingsQuery.data && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                    <span className="text-muted-foreground">
                      Showing page {standingsQuery.data.page} of {standingsQuery.data.pageCount} (
                      {standingsQuery.data.total.toLocaleString()} matching accounts)
                    </span>
                    <div className="flex gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={standingsPage <= 1}
                        onClick={() => setStandingsPage((p) => p - 1)}
                      >
                        <ChevronLeft className="size-3.5" />
                        Prev
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={standingsPage >= standingsQuery.data.pageCount}
                        onClick={() => setStandingsPage((p) => p + 1)}
                      >
                        Next
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ════════════════════ TAB 3: SETTINGS & CONTROLS ════════════════════ */}
          <TabsContent value="controls" className="space-y-6">
            {cfg && (
              <>
                <div className="grid gap-6 lg:grid-cols-2">
                  <Card className="admin-3d-card rounded-2xl">
                    <CardHeader>
                      <CardTitle className="font-serif text-base">
                        Availability & Scheduled Banner
                      </CardTitle>
                      <CardDescription>
                        Pause the public leaderboard, edit hero copy, or schedule a timed banner
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
                        <div>
                          <Label htmlFor="lb-enabled" className="font-semibold">
                            Leaderboard Enabled
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Turn off to show the maintenance message to students
                          </p>
                        </div>
                        <Switch
                          id="lb-enabled"
                          checked={cfg.enabled}
                          onCheckedChange={(v) => patchDraft({ enabled: v })}
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="lb-maintenance">Maintenance Message</Label>
                        <Textarea
                          id="lb-maintenance"
                          value={cfg.maintenanceMessage}
                          onChange={(e) => patchDraft({ maintenanceMessage: e.target.value })}
                          rows={2}
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="lb-title">Hero Season Title</Label>
                        <Input
                          id="lb-title"
                          value={cfg.seasonTitle}
                          onChange={(e) => patchDraft({ seasonTitle: e.target.value })}
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="lb-subtitle">Hero Subtitle</Label>
                        <Textarea
                          id="lb-subtitle"
                          value={cfg.seasonSubtitle}
                          onChange={(e) => patchDraft({ seasonSubtitle: e.target.value })}
                          rows={2}
                        />
                      </div>

                      <div className="rounded-xl border border-border p-3 space-y-3">
                        <p className="text-xs font-semibold">Announcement Banner (optional)</p>
                        <Input
                          id="lb-banner"
                          value={cfg.announcementBanner}
                          onChange={(e) => patchDraft({ announcementBanner: e.target.value })}
                          placeholder="e.g. Finals Sprint ends Monday 00:00 EAT!"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="grid gap-1">
                            <Label className="text-[11px]">Style</Label>
                            <Select
                              value={cfg.announcementSeverity}
                              onValueChange={(v) =>
                                patchDraft({ announcementSeverity: v as AnnouncementSeverity })
                              }
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="info">Info (Blue)</SelectItem>
                                <SelectItem value="promo">Promo (Gold)</SelectItem>
                                <SelectItem value="warning">Warning (Amber/Rose)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid gap-1">
                            <Label htmlFor="lb-banner-link" className="text-[11px]">
                              Link URL (optional)
                            </Label>
                            <Input
                              id="lb-banner-link"
                              value={cfg.announcementLinkUrl}
                              onChange={(e) => patchDraft({ announcementLinkUrl: e.target.value })}
                              placeholder="/exams or https://..."
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="grid gap-1">
                            <Label htmlFor="lb-banner-start" className="text-[11px]">
                              Starts At (EAT / UTC+3, or ISO)
                            </Label>
                            <Input
                              id="lb-banner-start"
                              value={cfg.announcementStartsAt}
                              onChange={(e) => patchDraft({ announcementStartsAt: e.target.value })}
                              placeholder="2026-12-30T09:00"
                              className="h-8 text-xs font-mono"
                            />
                          </div>
                          <div className="grid gap-1">
                            <Label htmlFor="lb-banner-end" className="text-[11px]">
                              Ends At (EAT / UTC+3, or ISO)
                            </Label>
                            <Input
                              id="lb-banner-end"
                              value={cfg.announcementEndsAt}
                              onChange={(e) => patchDraft({ announcementEndsAt: e.target.value })}
                              placeholder="2027-01-05T23:59"
                              className="h-8 text-xs font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="space-y-6">
                    <Card className="admin-3d-card rounded-2xl">
                      <CardHeader>
                        <CardTitle className="font-serif text-base">
                          Tabs & Display Toggles
                        </CardTitle>
                        <CardDescription>
                          Choose which tabs, metrics, and filters appear on /leaderboard
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2.5">
                        {(
                          [
                            ["weekly", "Weekly Sprint Tab"],
                            ["monthly", "Monthly Season Tab"],
                            ["yearly", "Annual Scholars Tab"],
                            ["university", "By University Tab"],
                          ] as const
                        ).map(([k, label]) => (
                          <div key={k} className="flex items-center justify-between text-sm">
                            <Label htmlFor={`lb-tab-${k}`}>{label}</Label>
                            <Switch
                              id={`lb-tab-${k}`}
                              checked={cfg.visiblePeriods[k]}
                              onCheckedChange={(v) =>
                                patchDraft({ visiblePeriods: { ...cfg.visiblePeriods, [k]: v } })
                              }
                            />
                          </div>
                        ))}
                        <div className="my-3 border-t border-border" />
                        {(
                          [
                            ["hallOfFameEnabled", "Show Past Season Hall of Fame"],
                            ["showPrizes", "Show Grand Prizes Showcase"],
                            ["showReadingTime", "Show Verified Reading Time"],
                            ["showEtbEstimate", "Show Approximate ETB Value"],
                            ["showUniversityFilter", "Show University Filter Dropdown"],
                            ["showTrackFilter", "Show Academic Track Filter"],
                          ] as const
                        ).map(([k, label]) => (
                          <div key={k} className="flex items-center justify-between text-sm">
                            <Label htmlFor={`lb-disp-${k}`}>{label}</Label>
                            <Switch
                              id={`lb-disp-${k}`}
                              checked={cfg[k]}
                              onCheckedChange={(v) => patchDraft({ [k]: v })}
                            />
                          </div>
                        ))}
                      </CardContent>
                    </Card>

                    <Card className="admin-3d-card rounded-2xl">
                      <CardHeader>
                        <CardTitle className="font-serif text-base">
                          Eligibility, Limits & Rules Simulator
                        </CardTitle>
                        <CardDescription>
                          Edit freely and preview exact impact before saving to production
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="grid gap-1.5">
                            <Label htmlFor="lb-max-rows">Max Rows</Label>
                            <Input
                              id="lb-max-rows"
                              type="number"
                              value={maxRowsText}
                              onChange={(e) => {
                                setMaxRowsText(e.target.value);
                                setDirty(true);
                              }}
                              onBlur={() => {
                                const clamped = Math.max(
                                  10,
                                  Math.min(500, Math.round(Number(maxRowsText) || 100)),
                                );
                                setMaxRowsText(String(clamped));
                              }}
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="lb-min-xp">Min XP</Label>
                            <Input
                              id="lb-min-xp"
                              type="number"
                              value={minXpText}
                              onChange={(e) => {
                                setMinXpText(e.target.value);
                                setDirty(true);
                              }}
                              onBlur={() => {
                                const clamped = Math.max(
                                  0,
                                  Math.min(1_000_000, Math.round(Number(minXpText) || 0)),
                                );
                                setMinXpText(String(clamped));
                              }}
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="lb-min-mins">Min Read (m)</Label>
                            <Input
                              id="lb-min-mins"
                              type="number"
                              value={minMinsText}
                              onChange={(e) => {
                                setMinMinsText(e.target.value);
                                setDirty(true);
                              }}
                              onBlur={() => {
                                const clamped = Math.max(
                                  0,
                                  Math.min(60_000, Math.round(Number(minMinsText) || 0)),
                                );
                                setMinMinsText(String(clamped));
                              }}
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="lb-min-uni">Min Uni Size</Label>
                            <Input
                              id="lb-min-uni"
                              type="number"
                              value={minUniText}
                              onChange={(e) => {
                                setMinUniText(e.target.value);
                                setDirty(true);
                              }}
                              onBlur={() => {
                                const clamped = Math.max(
                                  1,
                                  Math.min(100, Math.round(Number(minUniText) || 1)),
                                );
                                setMinUniText(String(clamped));
                              }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <Label htmlFor="lb-excl-staff">Exclude Staff & Admin Accounts</Label>
                          <Switch
                            id="lb-excl-staff"
                            checked={cfg.excludeStaff}
                            onCheckedChange={(v) => patchDraft({ excludeStaff: v })}
                          />
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <Label htmlFor="lb-excl-test">Exclude Test Accounts</Label>
                          <Switch
                            id="lb-excl-test"
                            checked={cfg.excludeTestAccounts}
                            onCheckedChange={(v) => patchDraft({ excludeTestAccounts: v })}
                          />
                        </div>

                        <div className="pt-2 flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={previewing}
                            onClick={() => void handlePreviewRules()}
                            className="gap-1.5"
                          >
                            <Sparkles className="size-3.5" />
                            {previewing ? "Simulating…" : "Preview Impact (Dry Run)"}
                          </Button>
                        </div>

                        {preview && (
                          <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs space-y-2">
                            <div className="flex flex-wrap gap-3 font-mono">
                              <span>
                                Ranked: {preview.currentCount} →{" "}
                                <strong>{preview.projectedCount}</strong>
                              </span>
                              <span className="text-emerald-600">
                                +{preview.enteredCount} enter
                              </span>
                              <span className="text-rose-600">-{preview.droppedCount} drop</span>
                              <span>
                                Unis: {preview.currentUniversitiesCount} →{" "}
                                <strong>{preview.projectedUniversitiesCount}</strong>
                              </span>
                            </div>
                            <div className="grid sm:grid-cols-2 gap-2 text-[11px]">
                              <div>
                                <p className="text-muted-foreground font-semibold">
                                  Current Top 10
                                </p>
                                <div className="space-y-0.5 mt-1">
                                  {preview.currentTop10.length
                                    ? preview.currentTop10.map((s) => (
                                        <p key={s.id} className="truncate font-mono">
                                          #{s.rank} {s.name} ({s.xp})
                                        </p>
                                      ))
                                    : "None"}
                                </div>
                              </div>
                              <div>
                                <p className="text-muted-foreground font-semibold">
                                  Projected Top 10
                                </p>
                                <div className="space-y-0.5 mt-1">
                                  {preview.projectedTop10.length
                                    ? preview.projectedTop10.map((s) => (
                                        <p key={s.id} className="truncate font-mono">
                                          #{s.rank} {s.name} ({s.xp}){" "}
                                          <span className="text-muted-foreground">
                                            {s.prevRank === null
                                              ? "[NEW]"
                                              : s.prevRank !== s.rank
                                                ? `[was #${s.prevRank}]`
                                                : ""}
                                          </span>
                                        </p>
                                      ))
                                    : "None"}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className="admin-3d-card rounded-2xl">
                      <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <CardTitle className="font-serif text-base">
                              Configurable Academic Tracks
                            </CardTitle>
                            <CardDescription>
                              Department keyword mappings powering the Track filter on /leaderboard
                            </CardDescription>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs gap-1"
                            onClick={() =>
                              patchDraft({
                                tracks: [
                                  ...cfg.tracks,
                                  {
                                    id: `track-${Date.now().toString(36)}`,
                                    label: "New Track",
                                    keywords: [],
                                  },
                                ],
                              })
                            }
                          >
                            <Plus className="size-3" />
                            Add
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2.5">
                        {cfg.tracks.map((track) => (
                          <div
                            key={track.id}
                            className="flex flex-wrap items-center gap-2 rounded-lg border p-2"
                          >
                            <Input
                              value={track.label}
                              onChange={(e) =>
                                patchDraft({
                                  tracks: cfg.tracks.map((t) =>
                                    t.id === track.id ? { ...t, label: e.target.value } : t,
                                  ),
                                })
                              }
                              className="h-8 w-40 text-xs font-medium"
                              placeholder="Track name"
                            />
                            <Input
                              value={track.keywords.join(", ")}
                              onChange={(e) =>
                                patchDraft({
                                  tracks: cfg.tracks.map((t) =>
                                    t.id === track.id
                                      ? {
                                          ...t,
                                          keywords: e.target.value
                                            .split(",")
                                            .map((k) => k.trim().toLowerCase())
                                            .filter(Boolean),
                                        }
                                      : t,
                                  ),
                                })
                              }
                              className="h-8 flex-1 min-w-[160px] text-xs font-mono"
                              placeholder="computer, software, eng"
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-destructive"
                              onClick={() =>
                                patchDraft({ tracks: cfg.tracks.filter((t) => t.id !== track.id) })
                              }
                              title="Remove track"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" disabled={!dirty || saving} onClick={handleDiscard}>
                    Discard
                  </Button>
                  <Button
                    disabled={!dirty || saving}
                    onClick={() => void handleSave()}
                    className="gap-1.5"
                  >
                    <Save className="size-4" />
                    {saving ? "Saving…" : dirty ? "Save Settings" : "All Changes Saved"}
                  </Button>
                </div>
              </>
            )}
          </TabsContent>

          {/* ════════════════════ TAB 4: GRAND PRIZES (UPLOAD + URL) ════════════════════ */}
          <TabsContent value="prizes" className="space-y-4">
            {cfg && (
              <Card className="admin-3d-card rounded-2xl">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle className="font-serif text-base flex items-center gap-2">
                        <Trophy className="size-4 text-amber-500" />
                        Grand Prizes (Single Source of Truth)
                      </CardTitle>
                      <CardDescription>
                        Upload real prize photos or paste a URL. Stored exclusively in Supabase
                        Postgres.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => patchDraft({ prizes: DEFAULT_LEADERBOARD_REWARDS })}
                      >
                        <RotateCcw className="size-3.5" />
                        Reset defaults
                      </Button>
                      <Button
                        size="sm"
                        disabled={!dirty || saving}
                        onClick={() => void handleSave()}
                        className="gap-1.5"
                      >
                        <Save className="size-3.5" />
                        {saving ? "Saving…" : "Save Prizes"}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="admin-prizes-tagline">Banner tagline</Label>
                      <Input
                        id="admin-prizes-tagline"
                        value={cfg.prizes.tagline}
                        onChange={(e) =>
                          patchDraft({ prizes: { ...cfg.prizes, tagline: e.target.value } })
                        }
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="admin-prizes-desc">Banner description</Label>
                      <Textarea
                        id="admin-prizes-desc"
                        value={cfg.prizes.description}
                        onChange={(e) =>
                          patchDraft({ prizes: { ...cfg.prizes, description: e.target.value } })
                        }
                        rows={1}
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    {cfg.prizes.prizes.map((prize, index) => {
                      const Icon = PRIZE_ICON_MAP[prize.icon];
                      const uploading = uploadingPrizeId === prize.id;
                      return (
                        <div
                          key={prize.id}
                          className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/20 p-3"
                        >
                          <div
                            className={cn(
                              "flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white overflow-hidden p-1",
                              PRIZE_TINT_MAP[prize.tint],
                            )}
                          >
                            {prize.image ? (
                              <img
                                src={prize.image}
                                alt={prize.title}
                                className="size-8 object-contain"
                              />
                            ) : (
                              <Icon className="size-5" />
                            )}
                          </div>
                          <Input
                            value={prize.rankLabel}
                            onChange={(e) => updatePrize(prize.id, { rankLabel: e.target.value })}
                            className="w-24 shrink-0 font-mono text-xs"
                            placeholder="#1"
                          />
                          <Input
                            value={prize.title}
                            onChange={(e) => updatePrize(prize.id, { title: e.target.value })}
                            className="min-w-[9rem] flex-1 text-xs"
                            placeholder="Prize name"
                          />
                          <Input
                            value={prize.image ?? ""}
                            onChange={(e) =>
                              updatePrize(prize.id, { image: e.target.value.trim() || undefined })
                            }
                            className="w-40 text-xs font-mono"
                            placeholder="/prizes/... or https://"
                          />
                          <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md border border-input bg-background px-2.5 text-xs font-medium hover:bg-muted">
                            <ImagePlus className="size-3.5" />
                            {uploading ? "Uploading…" : "Upload"}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              className="sr-only"
                              disabled={uploading}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = "";
                                void handlePrizeImageUpload(prize.id, file);
                              }}
                            />
                          </label>
                          <Select
                            value={prize.icon}
                            onValueChange={(v) =>
                              updatePrize(prize.id, { icon: v as LeaderboardPrize["icon"] })
                            }
                          >
                            <SelectTrigger className="w-32 shrink-0 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PRIZE_ICON_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  <div className="flex items-center gap-2">
                                    <opt.icon className="size-3.5" />
                                    {opt.label}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="flex shrink-0 items-center gap-1">
                            {PRIZE_TINT_OPTIONS.map((tint) => (
                              <button
                                key={tint.value}
                                type="button"
                                title={tint.label}
                                onClick={() => updatePrize(prize.id, { tint: tint.value })}
                                className={cn(
                                  "size-4.5 rounded-full bg-gradient-to-br transition",
                                  tint.gradient,
                                  prize.tint === tint.value
                                    ? "ring-2 ring-offset-2 ring-brand-navy"
                                    : "opacity-60 hover:opacity-100",
                                )}
                              />
                            ))}
                          </div>
                          <div className="ml-auto flex shrink-0 items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              disabled={index === 0}
                              aria-label={`Move ${prize.title} up`}
                              onClick={() => movePrize(prize.id, "up")}
                            >
                              <ArrowUp className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              disabled={index === cfg.prizes.prizes.length - 1}
                              aria-label={`Move ${prize.title} down`}
                              onClick={() => movePrize(prize.id, "down")}
                            >
                              <ArrowDown className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-destructive hover:bg-destructive/10"
                              aria-label={`Delete ${prize.title}`}
                              onClick={() => removePrize(prize.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <Button variant="outline" size="sm" className="gap-1.5" onClick={addPrize}>
                    <Plus className="size-4" />
                    Add prize tier
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ════════════════════ TAB 5: XP SCORING RULES ════════════════════ */}
          <TabsContent value="rules" className="space-y-4">
            {cfg && (
              <Card className="admin-3d-card rounded-2xl">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle className="font-serif text-base">
                        Counted XP Ledger Reasons
                      </CardTitle>
                      <CardDescription>
                        Choose which XP ledger events count toward rankings and trends. Keep spend
                        reasons off so withdrawing XP never lowers rank.
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={previewing}
                        onClick={() => void handlePreviewRules()}
                        className="gap-1.5"
                      >
                        <Sparkles className="size-3.5" />
                        {previewing ? "Simulating…" : "Preview Impact"}
                      </Button>
                      <Button
                        size="sm"
                        disabled={!dirty || saving}
                        onClick={() => void handleSave()}
                        className="gap-1.5"
                      >
                        <Save className="size-3.5" />
                        {saving ? "Saving…" : "Save Rules"}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {preview && (
                    <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs font-mono flex flex-wrap gap-3">
                      <span>
                        Ranked: {preview.currentCount} → <strong>{preview.projectedCount}</strong>
                      </span>
                      <span className="text-emerald-600">+{preview.enteredCount} enter</span>
                      <span className="text-rose-600">-{preview.droppedCount} drop</span>
                    </div>
                  )}
                  {(data?.availableReasons ?? []).map((meta) => {
                    const checked = cfg.countedReasons.includes(meta.reason);
                    return (
                      <div
                        key={meta.reason}
                        className="flex items-start justify-between gap-4 rounded-xl border border-border p-3"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Label htmlFor={`lb-reason-${meta.reason}`} className="font-semibold">
                              {meta.label}
                            </Label>
                            <code className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono">
                              {meta.reason}
                            </code>
                            {meta.isSpend && (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 text-amber-700 dark:text-amber-300 text-[10px]"
                              >
                                Spend / debit
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{meta.description}</p>
                        </div>
                        <Switch
                          id={`lb-reason-${meta.reason}`}
                          checked={checked}
                          onCheckedChange={(v) => handleToggleReason(meta.reason, v)}
                        />
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ════════════════════ TAB 6: SEASONS & PRIZES ════════════════════ */}
          <TabsContent value="snapshots">
            <LeaderboardSnapshotsTab
              period={period}
              topUniversity={data?.universities[0] ?? null}
              onConfigRestored={invalidateAll}
            />
          </TabsContent>

          {/* ════════════════════ TAB 7: AUDIT LOG ════════════════════ */}
          <TabsContent value="audit">
            <LeaderboardAuditTab />
          </TabsContent>
        </Tabs>
      )}

      <StudentInvestigationDrawer
        userId={inspectedUserId}
        period={period}
        onClose={() => setInspectedUserId(null)}
        onToggleUser={handleToggleUser}
        onInvalidate={invalidateAll}
      />
    </div>
  );
}
