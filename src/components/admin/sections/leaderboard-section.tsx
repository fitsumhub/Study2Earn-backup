/**
 * Admin Leaderboard Management console: real Postgres-backed analytics & trends, live standings
 * moderation (exclude/restore, mark/unmark test accounts), full visibility & threshold controls,
 * XP scoring rules, and grand prize management. Zero localStorage.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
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
import { useEffect, useMemo, useState } from "react";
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
  adminLeaderboardOverviewFn,
  adminSaveLeaderboardConfigFn,
  adminToggleLeaderboardUserFn,
} from "@/lib/api/leaderboard.functions";
import { csvRow } from "@/lib/csv";
import {
  DEFAULT_LEADERBOARD_REWARDS,
  type LeaderboardConfig,
  type LeaderboardPrize,
  type LeaderboardRangeDays,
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

  const [userSearch, setUserSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "eligible" | "excluded" | "test" | "ineligible"
  >("all");

  const queryKey = ["admin", "leaderboard-overview", period, rangeDays] as const;
  const overviewQuery = useQuery({
    queryKey,
    queryFn: () => unwrap(adminLeaderboardOverviewFn({ data: { period, rangeDays } })),
    staleTime: 30_000,
  });

  const data = overviewQuery.data;

  useEffect(() => {
    if (data?.config && !dirty) {
      setDraft(data.config);
    }
  }, [data?.config, dirty]);

  const cfg = draft ?? data?.config ?? null;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "leaderboard-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["platform", "leaderboard"] }),
      queryClient.invalidateQueries({ queryKey: LEADERBOARD_CONFIG_QUERY_KEY }),
    ]);
  };

  const patchDraft = (patch: Partial<LeaderboardConfig>) => {
    if (!cfg) return;
    setDirty(true);
    setDraft({ ...cfg, ...patch });
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const saved = await unwrap(adminSaveLeaderboardConfigFn({ data: draft }));
      setDraft(saved);
      setDirty(false);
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
      setDirty(false);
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
      if (!dirty) {
        setDraft(res.config);
      } else if (draft) {
        setDraft({ ...draft, excludedUserIds: res.config.excludedUserIds });
      }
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

  const filteredStandings = useMemo(() => {
    const list = data?.standings ?? [];
    const q = userSearch.trim().toLowerCase();
    return list.filter((s) => {
      if (statusFilter === "eligible" && !s.eligible) return false;
      if (statusFilter === "excluded" && !s.isExcluded) return false;
      if (statusFilter === "test" && !s.isTest) return false;
      if (statusFilter === "ineligible" && s.eligible) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.university.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      );
    });
  }, [data?.standings, userSearch, statusFilter]);

  const handleExportCsv = () => {
    if (!data) return;
    const header = csvRow([
      "Rank",
      "Name",
      "Email",
      "University",
      "Department",
      "Role",
      "Status",
      "XP",
      "Reading Seconds",
      "Reading Time",
      "Test Account",
      "Hidden By Admin",
      "Eligible",
      "Note",
    ]);
    const rows = filteredStandings.map((s) =>
      csvRow([
        s.rank ?? "",
        s.name,
        s.email,
        s.university,
        s.department,
        s.role,
        s.status,
        s.xp,
        s.seconds,
        formatStudyTime(s.seconds),
        s.isTest ? "yes" : "no",
        s.isExcluded ? "yes" : "no",
        s.eligible ? "yes" : "no",
        s.ineligibleReason ?? "",
      ]),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study2earn-leaderboard-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredStandings.length} rows to CSV.`);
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

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Leaderboard Control Center"
        eyebrowIcon={Trophy}
        title="Rankings, Controls & Analytics"
        description="Control every visibility rule, XP scoring source, exclusion, and prize directly in Postgres — and track real trends across Ethiopia."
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
            {dirty && (
              <Badge
                variant="outline"
                className="border-amber-400/40 bg-amber-500/20 text-amber-200 text-[11px]"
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
              onClick={() => void overviewQuery.refetch()}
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
              Standings & Users ({data?.standings.length ?? 0})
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
              XP Scoring Rules ({cfg?.countedReasons.length ?? 0})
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

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="admin-3d-card rounded-2xl">
                <CardHeader>
                  <CardTitle className="font-serif text-base flex items-center gap-2">
                    <Sparkles className="size-4 text-amber-500" />
                    Daily XP Trend by Source ({rangeDays}d)
                  </CardTitle>
                  <CardDescription>
                    Counted leaderboard XP earned per day (Addis Ababa time)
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
                    Daily unique students earning XP alongside verified reading minutes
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
                      <ChartContainer config={uniChartConfig} className="h-[220px] w-full">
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

              <div className="space-y-6">
                <Card className="admin-3d-card rounded-2xl">
                  <CardHeader>
                    <CardTitle className="font-serif text-base flex items-center gap-2">
                      <TrendingUp className="size-4 text-emerald-500" />
                      Top Gainers (Last 7d vs Prior 7d)
                    </CardTitle>
                    <CardDescription>Fastest-climbing students by counted XP</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {(data?.topMovers.length ?? 0) === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No XP gains recorded in the last 7 days.
                      </p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Student</TableHead>
                            <TableHead className="text-right">Last 7d</TableHead>
                            <TableHead className="text-right">Prior 7d</TableHead>
                            <TableHead className="text-right">Delta</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(data?.topMovers ?? []).map((m) => (
                            <TableRow key={m.id}>
                              <TableCell className="text-xs">
                                <div className="font-medium">{m.name}</div>
                                <div className="text-[10px] text-muted-foreground">
                                  {m.university || "University not set"}
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs font-semibold">
                                +{m.last7dXp.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-muted-foreground">
                                +{m.prev7dXp.toLocaleString()}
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
                      Every ledger reason, showing whether it counts toward rankings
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

          {/* ════════════════════ TAB 2: STANDINGS & USERS ════════════════════ */}
          <TabsContent value="users" className="space-y-4">
            <Card className="admin-3d-card rounded-2xl">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="font-serif text-base">
                      Standings & Account Moderation
                    </CardTitle>
                    <CardDescription>
                      Hide/restore duplicate or flagged accounts, or mark test accounts — changes
                      take effect immediately in Postgres.
                    </CardDescription>
                  </div>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={handleExportCsv}>
                    <Download className="size-3.5" />
                    Export CSV
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <Input
                      id="admin-lb-search"
                      name="adminLbSearch"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by name, email, university, or department…"
                      className="pl-8 h-9 text-xs"
                    />
                  </div>
                  <Select
                    value={statusFilter}
                    onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
                  >
                    <SelectTrigger className="h-9 w-40 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Accounts</SelectItem>
                      <SelectItem value="eligible">Currently Ranked</SelectItem>
                      <SelectItem value="excluded">Hidden by Admin</SelectItem>
                      <SelectItem value="test">Test Accounts</SelectItem>
                      <SelectItem value="ineligible">Other Ineligible</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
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
                      {filteredStandings.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={7}
                            className="py-10 text-center text-xs text-muted-foreground"
                          >
                            No accounts match your search or filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredStandings.map((s) => {
                          const busy = busyUserId === s.id;
                          return (
                            <TableRow key={s.id}>
                              <TableCell className="font-mono text-xs font-bold">
                                {s.rank !== null ? `#${s.rank}` : "—"}
                              </TableCell>
                              <TableCell className="text-xs">
                                <div className="font-semibold">{s.name}</div>
                                <div className="text-[10px] text-muted-foreground">{s.email}</div>
                              </TableCell>
                              <TableCell className="text-xs">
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
                                    {s.isTest ? "Unmark Test" : "Mark Test"}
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
                      <CardTitle className="font-serif text-base">Availability & Copy</CardTitle>
                      <CardDescription>
                        Pause the public leaderboard, customize the hero, or broadcast a banner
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

                      <div className="grid gap-1.5">
                        <Label htmlFor="lb-banner">Announcement Banner (optional)</Label>
                        <Input
                          id="lb-banner"
                          value={cfg.announcementBanner}
                          onChange={(e) => patchDraft({ announcementBanner: e.target.value })}
                          placeholder="e.g. Finals Sprint ends Sunday at midnight — double verify your reading!"
                        />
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
                        <CardTitle className="font-serif text-base">Eligibility & Limits</CardTitle>
                        <CardDescription>
                          Control who qualifies for public rankings and how many rows are returned
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="grid gap-1.5">
                            <Label htmlFor="lb-max-rows">Max Rows</Label>
                            <Input
                              id="lb-max-rows"
                              type="number"
                              min={10}
                              max={500}
                              value={cfg.maxRows}
                              onChange={(e) =>
                                patchDraft({
                                  maxRows: Math.max(
                                    10,
                                    Math.min(500, Number(e.target.value) || 100),
                                  ),
                                })
                              }
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="lb-min-xp">Min XP</Label>
                            <Input
                              id="lb-min-xp"
                              type="number"
                              min={0}
                              value={cfg.minXpToRank}
                              onChange={(e) =>
                                patchDraft({
                                  minXpToRank: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="lb-min-mins">Min Reading (min)</Label>
                            <Input
                              id="lb-min-mins"
                              type="number"
                              min={0}
                              value={Math.round(cfg.minReadingSecondsToRank / 60)}
                              onChange={(e) =>
                                patchDraft({
                                  minReadingSecondsToRank:
                                    Math.max(0, Number(e.target.value) || 0) * 60,
                                })
                              }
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

          {/* ════════════════════ TAB 4: GRAND PRIZES ════════════════════ */}
          <TabsContent value="prizes" className="space-y-4">
            {cfg && (
              <Card className="admin-3d-card rounded-2xl">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle className="font-serif text-base flex items-center gap-2">
                        <Trophy className="size-4 text-amber-500" />
                        Grand Prizes (Postgres-backed)
                      </CardTitle>
                      <CardDescription>
                        Shown on /leaderboard — synced across every student device via Supabase
                        Postgres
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
                            className="min-w-[10rem] flex-1 text-xs"
                            placeholder="Prize name"
                          />
                          <Input
                            value={prize.image ?? ""}
                            onChange={(e) =>
                              updatePrize(prize.id, { image: e.target.value.trim() || undefined })
                            }
                            className="w-44 text-xs font-mono"
                            placeholder="/prizes/... or https://"
                          />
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
                        Choose which XP ledger events count toward leaderboard rank and trends. Keep
                        spend reasons off so withdrawing XP never lowers a student&apos;s rank.
                      </CardDescription>
                    </div>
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
                </CardHeader>
                <CardContent className="space-y-2.5">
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
        </Tabs>
      )}
    </div>
  );
}
