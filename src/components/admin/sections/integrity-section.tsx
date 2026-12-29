import {
  AlertTriangle,
  Ban,
  BarChart3,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Copy,
  Download,
  Eye,
  EyeOff,
  FastForward,
  Flame,
  Gauge,
  GraduationCap,
  Lock,
  Play,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Terminal,
  TrendingDown,
  UserCheck,
  UserX,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIntegrity } from "@/hooks/use-integrity";
import { hasUnsavedChanges, saveChanges } from "@/lib/publish-client";
import { errorMessage } from "@/lib/api/client";
import {
  engageLockdown,
  INTEGRITY_RULE_META,
  isLockedDown,
  liftLockdown,
  type IntegrityEvent,
  type IntegrityRuleId,
  type IntegritySeverity,
} from "@/lib/integrity-store";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { cn } from "@/lib/utils";

const ruleIcon: Record<IntegrityRuleId, typeof Coffee> = {
  tabSwitchProctor: EyeOff,
  copyPasteBlock: Copy,
  devtoolsBlock: Terminal,
  examRush: FastForward,
  aiPlagiarism: Bot,
  idleReading: Coffee,
  speedReading: Gauge,
  dailyCap: BarChart3,
  multiDevice: Smartphone,
  withdrawalHold: Lock,
  bankSyndicate: Building2,
  inactivityDecay: TrendingDown,
};

const severityBadge: Record<IntegritySeverity, string> = {
  low: "bg-muted text-slate-700 dark:text-slate-300 border-border",
  medium: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  high: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
};

interface IntegritySectionProps {
  admin?: AdminDashboardState;
}

export function IntegritySection({ admin }: IntegritySectionProps) {
  const {
    rules,
    events,
    updateRule,
    toggleRule,
    resetRules,
    setEventStatus,
    resolveAll,
    dismissAll,
    clearAll,
    recordEvent,
    exportCsv,
  } = useIntegrity();
  const enforcedRuleCount = INTEGRITY_RULE_META.filter(
    (m) => m.live && rules[m.id]?.enabled,
  ).length;

  const [activeTab, setActiveTab] = useState<
    "shields" | "incidents" | "sandbox" | "offenders" | "moderation"
  >("shields");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | "exam" | "reading" | "fraud" | "account"
  >("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "auto" | "reviewed" | "dismissed">(
    "all",
  );
  const [severityFilter, setSeverityFilter] = useState<"all" | "high" | "medium" | "low">("all");
  const [ruleFilter, setRuleFilter] = useState<IntegrityRuleId | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const emergencyLockdown = isLockedDown(rules);
  const [confirmLockdown, setConfirmLockdown] = useState(false);
  const [applyingLockdown, setApplyingLockdown] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);

  // Custom simulation draft state
  const [simRule, setSimRule] = useState<IntegrityRuleId>("tabSwitchProctor");
  const [simStudent, setSimStudent] = useState("Dawit Kebede");
  const [simDetail, setSimDetail] = useState(
    "Simulated 4x tab switch during Engineering mock exam",
  );
  const [simPenalty, setSimPenalty] = useState(50);
  const [simSeverity, setSimSeverity] = useState<IntegritySeverity>("high");

  // Metrics calculation
  const openCount = useMemo(() => events.filter((e) => e.status === "auto").length, [events]);
  const highSeverityCount = useMemo(
    () => events.filter((e) => e.severity === "high" && e.status === "auto").length,
    [events],
  );
  const totalPenaltyXp = useMemo(
    () => events.reduce((sum, e) => sum + (e.status !== "dismissed" ? e.penalty : 0), 0),
    [events],
  );

  // Filtered shields
  const filteredShields = useMemo(() => {
    if (categoryFilter === "all") return INTEGRITY_RULE_META;
    return INTEGRITY_RULE_META.filter((m) => m.category === categoryFilter);
  }, [categoryFilter]);

  // Filtered incident audit events
  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      if (severityFilter !== "all" && e.severity !== severityFilter) return false;
      if (ruleFilter !== "all" && e.rule !== ruleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const studentMatch = e.student.toLowerCase().includes(q);
        const detailMatch = e.detail.toLowerCase().includes(q);
        const ruleMatch = e.rule.toLowerCase().includes(q);
        if (!studentMatch && !detailMatch && !ruleMatch) return false;
      }
      return true;
    });
  }, [events, statusFilter, severityFilter, ruleFilter, searchQuery]);

  // Repeat offenders analysis
  const repeatOffenders = useMemo(() => {
    const studentMap: Record<
      string,
      {
        student: string;
        count: number;
        highCount: number;
        totalPenalty: number;
        lastIncident: string;
        worstRule: string;
      }
    > = {};

    for (const e of events) {
      if (!studentMap[e.student]) {
        studentMap[e.student] = {
          student: e.student,
          count: 0,
          highCount: 0,
          totalPenalty: 0,
          lastIncident: e.at,
          worstRule: e.rule,
        };
      }
      studentMap[e.student].count += 1;
      if (e.severity === "high") studentMap[e.student].highCount += 1;
      studentMap[e.student].totalPenalty += e.penalty;
    }

    return Object.values(studentMap)
      .filter((s) => s.count >= 1)
      .sort((a, b) => b.count * 2 + b.highCount * 3 - (a.count * 2 + a.highCount * 3));
  }, [events]);

  // 1-Click Simulation Trigger
  const triggerSimulation = (
    ruleId: IntegrityRuleId,
    studentName: string,
    detailText: string,
    penaltyPoints: number,
    severityLevel: IntegritySeverity,
  ) => {
    setIsSimulating(true);
    setTimeout(() => {
      recordEvent({
        rule: ruleId,
        student: studentName,
        detail: detailText,
        penalty: penaltyPoints,
        severity: severityLevel,
        status: "auto",
      });
      setIsSimulating(false);
      toast.error(`Anti-Cheat Shield Triggered: ${studentName}`, {
        description: detailText,
      });
    }, 400);
  };

  // An emergency can't wait for "Save changes": these rules, and only these, go live at once.
  const applyLockdown = async (engage: boolean) => {
    setConfirmLockdown(false);
    setApplyingLockdown(true);
    if (engage) engageLockdown();
    else liftLockdown();
    try {
      if (hasUnsavedChanges(["integrity-rules"])) await saveChanges(["integrity-rules"]);
      if (engage)
        toast.warning("Emergency exam lockdown is live", {
          description: "One tab switch, or finishing in under 2 minutes, now withholds exam XP.",
        });
      else toast.success("Exam lockdown lifted. The earlier limits are live again.");
    } catch (e) {
      toast.error(engage ? "The lockdown is not live yet" : "The lockdown is not lifted yet", {
        description: `${errorMessage(e)} Press Save changes to try again.`,
      });
    } finally {
      setApplyingLockdown(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      {/* ── Top Visual Command Hero ── */}
      <AdminSectionBanner
        variant="surface"
        eyebrow="Proctoring & Anti-Fraud"
        eyebrowIcon={ShieldAlert}
        title="Anti-Cheating &amp; Exam Proctoring Control Center"
        description="Real-time browser focus surveillance, tab-switch interception, clipboard protection, speed checks, and duplicate bank syndicate prevention across Study2Earn."
        badges={
          <>
            <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 gap-1.5 font-semibold text-xs">
              <span className="size-2 rounded-full bg-emerald-500" />
              Server-Enforced Shields ({enforcedRuleCount}/{INTEGRITY_RULE_META.length} Active)
            </Badge>
            {emergencyLockdown && (
              <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 gap-1 font-bold text-xs">
                <AlertTriangle className="size-3 text-rose-600 dark:text-rose-400" />
                EMERGENCY LOCKDOWN ACTIVE
              </Badge>
            )}
          </>
        }
        actions={
          <>
            <Button
              type="button"
              variant={emergencyLockdown ? "destructive" : "outline"}
              size="sm"
              disabled={applyingLockdown}
              onClick={() =>
                emergencyLockdown ? void applyLockdown(false) : setConfirmLockdown(true)
              }
              className={cn(
                "h-9 rounded-xl gap-1.5 text-xs font-semibold transition cursor-pointer",
                emergencyLockdown
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "border-rose-500/30 text-rose-700 dark:text-rose-300 bg-rose-500/5 hover:bg-rose-500/15",
              )}
            >
              <AlertTriangle className="size-3.5" />
              {emergencyLockdown ? "Lift Exam Lockdown" : "Emergency Exam Lockdown"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={exportCsv}
              className="h-9 rounded-xl border-border bg-card gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="size-3.5 text-sky-600 dark:text-sky-400" />
              Export Audit CSV
            </Button>
          </>
        }
      >
        {emergencyLockdown && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200 animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <p className="font-semibold">
                Exam lockdown is on: one tab switch, or finishing an exam in under 2 minutes,
                withholds the XP of that attempt.
              </p>
            </div>
            <button
              type="button"
              disabled={applyingLockdown}
              onClick={() => void applyLockdown(false)}
              className="font-bold underline text-rose-700 dark:text-rose-300 hover:text-rose-900 cursor-pointer shrink-0"
            >
              Deactivate
            </button>
          </div>
        )}
      </AdminSectionBanner>

      {/* ── Key Financial & Integrity Telemetry KPIs ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <AdminKpiCard
          label="Server-Enforced Shields"
          value={`${enforcedRuleCount} / ${INTEGRITY_RULE_META.length}`}
          sub="Backed by server checks"
          icon={ShieldCheck}
          accent="emerald"
        />
        <AdminKpiCard
          label="Needs Review"
          value={openCount}
          sub={highSeverityCount > 0 ? `${highSeverityCount} critical alerts` : "Triage queue"}
          icon={AlertTriangle}
          accent="amber"
          pulseDot={openCount > 0}
        />
        <AdminKpiCard
          label="XP Saved"
          value={`${totalPenaltyXp.toLocaleString()} XP`}
          sub="Reclaimed from abuse"
          icon={TrendingDown}
          accent="rose"
        />
        <AdminKpiCard
          label="Flagged Scholars"
          value={repeatOffenders.length}
          sub="Repeat trigger watch"
          icon={Users}
          accent="blue"
        />
        <AdminKpiCard
          label="Incident Logs"
          value={events.length}
          sub="Total audit trail"
          icon={Zap}
          accent="violet"
        />
      </div>

      {/* ── Sub-Modules / Navigation Tabs ── */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as typeof activeTab)}
        className="w-full"
      >
        <div className="rounded-2xl border border-border bg-card p-1.5 shadow-xs">
          <TabsList className="flex flex-wrap w-full h-auto gap-1 bg-transparent p-0 justify-start">
            <TabsTrigger
              value="shields"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Shield className="size-3.5" />
              1. Anti-Cheat Shields ({INTEGRITY_RULE_META.length})
            </TabsTrigger>
            <TabsTrigger
              value="incidents"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <AlertTriangle className="size-3.5" />
              2. Incident Audit Log ({events.length})
              {openCount > 0 && (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">
                  {openCount}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger
              value="sandbox"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Play className="size-3.5" />
              3. Cheat Simulation Sandbox
            </TabsTrigger>
            <TabsTrigger
              value="offenders"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <UserX className="size-3.5" />
              4. Repeat Offenders &amp; Risk Radar
            </TabsTrigger>
            {admin && (
              <TabsTrigger
                value="moderation"
                className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
              >
                <Sliders className="size-3.5" />
                5. Community Reports ({admin.flags.length})
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 1: 12 CONFIGURABLE ANTI-CHEAT SHIELDS
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="shields"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          {/* Category Filter Pills & Reset Action */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <AdminSegmentedControl
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { key: "all", label: `All Shields (${INTEGRITY_RULE_META.length})` },
                { key: "exam", label: "Exam Proctoring (5)" },
                { key: "reading", label: "Reading & Timer (2)" },
                { key: "fraud", label: "Financial Fraud (2)" },
                { key: "account", label: "Account Defense (3)" },
              ]}
            />

            <Button
              variant="outline"
              size="sm"
              className="rounded-xl gap-1.5 text-xs font-semibold border-border bg-card cursor-pointer"
              onClick={() => {
                resetRules();
                toast.success("All anti-cheat rules reset to default calibrated thresholds.");
              }}
            >
              <RotateCcw className="size-3.5 text-slate-500" />
              Reset All Rules to Defaults
            </Button>
          </div>

          {/* Shield Grid */}
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredShields.map((meta) => {
              const rule = rules[meta.id] ?? { enabled: true, threshold: 0, penalty: 0 };
              const Icon = ruleIcon[meta.id] ?? Shield;

              return (
                <Card
                  key={meta.id}
                  className={cn(
                    "admin-3d-card admin-3d-card-hover group relative overflow-hidden rounded-2xl bg-card",
                    !rule.enabled && "opacity-70 border-dashed",
                  )}
                >
                  <div
                    className={cn(
                      "h-1 w-full bg-gradient-to-r",
                      rule.enabled
                        ? meta.category === "exam"
                          ? "from-sky-500 to-blue-600"
                          : meta.category === "fraud"
                            ? "from-rose-500 to-amber-500"
                            : "from-amber-400 to-amber-500"
                        : "from-slate-300 to-slate-200 dark:from-slate-800 dark:to-slate-700",
                    )}
                  />
                  <CardContent className="p-5">
                    <div className="flex items-start gap-4">
                      <div
                        className={cn(
                          "flex size-11 shrink-0 items-center justify-center rounded-2xl shadow-2xs transition-transform duration-300 group-hover:scale-105",
                          rule.enabled
                            ? "bg-[#0e1d38] text-brand-gold dark:bg-sky-500/15 dark:text-sky-300"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="size-5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold font-serif text-sm text-slate-900 dark:text-white">
                            {meta.title}
                          </p>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-[10px] font-bold uppercase",
                              meta.live
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                                : "bg-muted text-slate-600 dark:text-slate-400",
                            )}
                          >
                            {meta.live ? "Server-Enforced" : "Not Server-Enforced"}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="text-[9px] font-mono uppercase text-muted-foreground"
                          >
                            {meta.category}
                          </Badge>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {meta.description}
                        </p>
                      </div>

                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={() => {
                          toggleRule(meta.id);
                          toast.success(
                            `${meta.title}: ${!rule.enabled ? "Shield Armed" : "Shield Disabled"}`,
                          );
                        }}
                        className="cursor-pointer"
                        aria-label={`Toggle ${meta.title}`}
                      />
                    </div>

                    {/* Parameters row */}
                    <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-border pt-3.5">
                      <ParamField
                        label={meta.thresholdLabel}
                        unit={meta.thresholdUnit}
                        value={rule.threshold}
                        disabled={!rule.enabled}
                        onChange={(v) => updateRule(meta.id, { threshold: v })}
                      />

                      {meta.penaltyLabel && (
                        <ParamField
                          label={meta.penaltyLabel}
                          unit={meta.penaltyUnit ?? ""}
                          value={rule.penalty}
                          disabled={!rule.enabled}
                          onChange={(v) => updateRule(meta.id, { penalty: v })}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 2: INCIDENT AUDIT LOG & REVIEW QUEUE
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="incidents"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          {/* Filters Bar */}
          <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
            <CardContent className="p-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[200px] flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    placeholder="Search by student name or details…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-8 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60"
                  />
                </div>

                {/* Status Filter */}
                <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                  {(
                    [
                      { key: "all", label: "All" },
                      { key: "auto", label: `Review (${openCount})` },
                      { key: "reviewed", label: "Confirmed" },
                      { key: "dismissed", label: "Dismissed" },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setStatusFilter(s.key)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 transition-all cursor-pointer",
                        statusFilter === s.key
                          ? "bg-white text-brand-navy dark:bg-slate-900 dark:text-brand-gold shadow-2xs font-bold"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400",
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                {/* Severity Filter */}
                <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                  {(
                    [
                      { key: "all", label: "All Levels" },
                      { key: "high", label: "High / Critical" },
                      { key: "medium", label: "Medium" },
                      { key: "low", label: "Low" },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setSeverityFilter(s.key)}
                      className={cn(
                        "rounded-lg px-2 py-1 transition-all cursor-pointer text-[11px]",
                        severityFilter === s.key
                          ? "bg-white text-brand-navy dark:bg-slate-900 dark:text-brand-gold shadow-2xs font-bold"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400",
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {openCount > 0 && (
                  <Button
                    size="sm"
                    className="h-8 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl shadow-2xs cursor-pointer"
                    onClick={() => {
                      resolveAll();
                      toast.success(`Confirmed all ${openCount} open anti-cheat violations.`);
                    }}
                  >
                    <Check className="size-3.5 mr-1" />
                    Confirm All ({openCount})
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs text-slate-500 hover:text-red-500 cursor-pointer"
                  onClick={() => setConfirmClearLogs(true)}
                >
                  Clear Log
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Incidents Table */}
          <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                    <TableHead className="font-bold">Student</TableHead>
                    <TableHead className="font-bold">Anti-Cheat Rule</TableHead>
                    <TableHead className="font-bold min-w-[280px]">
                      Incident Evidence & Detail
                    </TableHead>
                    <TableHead className="font-bold">Severity</TableHead>
                    <TableHead className="font-bold">Penalty</TableHead>
                    <TableHead className="font-bold">When</TableHead>
                    <TableHead className="font-bold text-right">Administrative Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEvents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-12 text-center text-slate-400">
                        <CheckCircle2 className="size-8 mx-auto text-emerald-500 mb-2 opacity-80" />
                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                          No matching anti-cheat violations recorded.
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Students are respecting exam proctoring and study integrity.
                        </p>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredEvents.map((e) => {
                      const meta = INTEGRITY_RULE_META.find((m) => m.id === e.rule);
                      const Icon = ruleIcon[e.rule] ?? Shield;

                      return (
                        <TableRow
                          key={e.id}
                          className="border-slate-100 dark:border-slate-800/60 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <TableCell className="font-medium text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <div className="size-7 rounded-full bg-brand-navy/10 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-brand-navy dark:text-brand-gold">
                                {e.student.slice(0, 2).toUpperCase()}
                              </div>
                              <span className="font-semibold text-xs">{e.student}</span>
                            </div>
                          </TableCell>

                          <TableCell>
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <Icon className="size-3 text-brand-gold" />
                              {meta?.title ?? e.rule}
                            </span>
                          </TableCell>

                          <TableCell className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                            {e.detail}
                          </TableCell>

                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-bold uppercase",
                                severityBadge[e.severity],
                              )}
                            >
                              {e.severity}
                            </Badge>
                          </TableCell>

                          <TableCell className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                            {e.penalty > 0 ? `-${e.penalty} XP` : "Flagged"}
                          </TableCell>

                          <TableCell className="whitespace-nowrap font-mono text-[11px] text-slate-400">
                            {e.at}
                          </TableCell>

                          <TableCell className="text-right">
                            {e.status === "auto" ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs font-semibold border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 cursor-pointer"
                                  onClick={() => {
                                    setEventStatus(e.id, "reviewed");
                                    toast.success(`Penalty confirmed for ${e.student}.`);
                                  }}
                                >
                                  <Check className="size-3 mr-1" />
                                  Confirm
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                                  onClick={() => {
                                    setEventStatus(e.id, "dismissed");
                                    toast.info(`Flag dismissed for ${e.student}.`);
                                  }}
                                >
                                  <X className="size-3 mr-1" />
                                  Pardon
                                </Button>
                              </div>
                            ) : (
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "text-[10px] font-semibold",
                                  e.status === "reviewed"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : "bg-slate-100 text-slate-500",
                                )}
                              >
                                {e.status === "reviewed" ? "Penalty Confirmed" : "Pardoned"}
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 3: ANTI-CHEAT ATTACK SIMULATION SANDBOX
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="sandbox"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <div className="grid gap-4 lg:grid-cols-3">
            {/* 1-Click Quick Attack Scenarios */}
            <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs lg:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="font-serif text-lg text-brand-navy dark:text-white flex items-center gap-2">
                  <Play className="size-5 text-brand-gold" />
                  1-Click Anti-Cheat Attack Scenarios
                </CardTitle>
                <CardDescription className="text-xs">
                  Simulate common cheating attempts to verify automated rule triggers, student XP
                  withholding, and proctoring notification delivery.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                {[
                  {
                    title: "Simulate 6x Tab-Switching on Final Mock Exam",
                    desc: "Student alt-tabs to Google & ChatGPT 6 times during an active 40-question Physics exam.",
                    rule: "tabSwitchProctor" as const,
                    student: "Binyam Tadesse",
                    detail:
                      'Switched tabs 6 times during "General Physics (Phys 1011)" — XP withheld',
                    penalty: 50,
                    severity: "high" as const,
                    badge: "Exam Proctor",
                    icon: EyeOff,
                  },
                  {
                    title: "Simulate 12-Second 40-Question Exam Rush",
                    desc: "Script answer bot submits 40 questions in under 12 seconds with random guessing patterns.",
                    rule: "examRush" as const,
                    student: "Kidus Solomon",
                    detail: 'Submitted 40-question "Economics Exit Mock" in 11s — XP withheld',
                    penalty: 120,
                    severity: "high" as const,
                    badge: "Speed Bot",
                    icon: FastForward,
                  },
                  {
                    title: "Simulate 35-Minute Ghost Reader Inactivity",
                    desc: "Student opens Civil Engineering textbook PDF and leaves tab unattended to farm daily reading XP.",
                    rule: "idleReading" as const,
                    student: "Ruth Assefa",
                    detail: "Idle for 35m on PDF viewer — accrual auto-paused & 10m clawed back",
                    penalty: 10,
                    severity: "medium" as const,
                    badge: "Ghost Timer",
                    icon: Coffee,
                  },
                  {
                    title: "Simulate F12 DevTools Inspection Trap",
                    desc: "Student opens browser inspect console during timed exam to extract answer indices.",
                    rule: "devtoolsBlock" as const,
                    student: "Nebiyu Girma",
                    detail: "F12 Developer Tools / Inspector detected during timed exam session",
                    penalty: 100,
                    severity: "high" as const,
                    badge: "DOM Inspection",
                    icon: Terminal,
                  },
                  {
                    title: "Simulate 96% AI Written Test Plagiarism",
                    desc: "Student pastes verbatim ChatGPT essay response into Descriptive Assessment answer editor.",
                    rule: "aiPlagiarism" as const,
                    student: "Tigist Mengistu",
                    detail:
                      "Descriptive Assessment submitted with 96% AI match & zero perplexity variation",
                    penalty: 40,
                    severity: "medium" as const,
                    badge: "AI Plagiarism",
                    icon: Bot,
                  },
                  {
                    title: "Simulate Recycled CBE Account Syndicate Link",
                    desc: "New student account attempts withdrawal to a CBE bank account already linked to 3 accounts.",
                    rule: "bankSyndicate" as const,
                    student: "Henok Belay",
                    detail:
                      "Attempted cash-out to CBE account #100019284719 linked to 3 prior students",
                    penalty: 0,
                    severity: "high" as const,
                    badge: "Syndicate Fraud",
                    icon: Building2,
                  },
                ].map((scenario) => {
                  const SIcon = scenario.icon;
                  return (
                    <div
                      key={scenario.title}
                      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 p-3.5 hover:bg-white dark:hover:bg-slate-800 hover:shadow-xs transition-all"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-slate-700 text-brand-navy dark:text-brand-gold shadow-2xs group-hover:scale-110 transition-transform">
                          <SIcon className="size-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-xs text-brand-navy dark:text-white">
                              {scenario.title}
                            </p>
                            <Badge variant="outline" className="text-[9px] font-mono">
                              {scenario.badge}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {scenario.desc}
                          </p>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        disabled={isSimulating}
                        className="h-8 shrink-0 text-xs font-bold bg-brand-navy dark:bg-slate-700 text-white hover:bg-brand-gold hover:text-slate-950 transition-colors rounded-xl cursor-pointer"
                        onClick={() =>
                          triggerSimulation(
                            scenario.rule,
                            scenario.student,
                            scenario.detail,
                            scenario.penalty,
                            scenario.severity,
                          )
                        }
                      >
                        <Zap className="size-3 mr-1 text-brand-gold" />
                        Simulate Attack
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Custom Attack Generator Form */}
            <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
              <CardHeader className="pb-3">
                <CardTitle className="font-serif text-lg text-brand-navy dark:text-white flex items-center gap-2">
                  <Sliders className="size-5 text-emerald-500" />
                  Custom Attack Generator
                </CardTitle>
                <CardDescription className="text-xs">
                  Generate a customized violation to test boundary thresholds.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Target Rule</Label>
                  <select
                    value={simRule}
                    onChange={(e) => setSimRule(e.target.value as IntegrityRuleId)}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 font-medium"
                  >
                    {INTEGRITY_RULE_META.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Student Name</Label>
                  <Input
                    value={simStudent}
                    onChange={(e) => setSimStudent(e.target.value)}
                    className="h-8 text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Violation Detail</Label>
                  <Input
                    value={simDetail}
                    onChange={(e) => setSimDetail(e.target.value)}
                    className="h-8 text-xs rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Penalty (XP)</Label>
                    <Input
                      type="number"
                      value={simPenalty}
                      onChange={(e) => setSimPenalty(Number(e.target.value))}
                      className="h-8 text-xs rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Severity</Label>
                    <select
                      value={simSeverity}
                      onChange={(e) => setSimSeverity(e.target.value as IntegritySeverity)}
                      className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 font-medium h-8"
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                </div>

                <Button
                  className="w-full text-xs font-bold bg-brand-navy hover:bg-brand-navy/90 text-white rounded-xl h-9 mt-2 cursor-pointer shadow-2xs"
                  onClick={() =>
                    triggerSimulation(simRule, simStudent, simDetail, simPenalty, simSeverity)
                  }
                >
                  <Play className="size-3.5 mr-1.5 text-brand-gold" />
                  Fire Custom Simulation Event
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 4: REPEAT OFFENDERS & HIGH-RISK RADAR
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="offenders"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-lg text-brand-navy dark:text-white flex items-center gap-2">
                <UserX className="size-5 text-rose-500" />
                Repeat Offenders & Suspicious Account Radar
              </CardTitle>
              <CardDescription className="text-xs">
                Accounts automatically ranked by composite integrity risk based on repeat
                violations, tab-switching frequency, and fraud alerts.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                    <TableHead className="font-bold">Student Name</TableHead>
                    <TableHead className="font-bold">Risk Level</TableHead>
                    <TableHead className="font-bold">Total Violations</TableHead>
                    <TableHead className="font-bold">Critical Strikes</TableHead>
                    <TableHead className="font-bold">Withheld XP</TableHead>
                    <TableHead className="font-bold">Last Flagged</TableHead>
                    <TableHead className="font-bold text-right">Quick Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {repeatOffenders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-slate-400">
                        No suspicious accounts detected.
                      </TableCell>
                    </TableRow>
                  ) : (
                    repeatOffenders.map((offender) => {
                      const isHighRisk = offender.count >= 2 || offender.highCount >= 1;
                      return (
                        <TableRow
                          key={offender.student}
                          className="border-slate-100 dark:border-slate-800/60"
                        >
                          <TableCell className="font-semibold text-xs text-brand-navy dark:text-white">
                            {offender.student}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-bold uppercase",
                                isHighRisk
                                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border-rose-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border-amber-300",
                              )}
                            >
                              {isHighRisk ? "⚠️ Critical Risk" : "Monitored"}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold">
                            {offender.count} Incident{offender.count !== 1 ? "s" : ""}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold text-rose-600">
                            {offender.highCount}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold text-brand-gold">
                            {offender.totalPenalty.toLocaleString()} XP
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-slate-400">
                            {offender.lastIncident}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 cursor-pointer"
                                onClick={() =>
                                  toast.info(
                                    `Formal Academic Warning issued to ${offender.student}.`,
                                  )
                                }
                              >
                                Issue Strike
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 cursor-pointer"
                                onClick={() =>
                                  toast.error(
                                    `Account ${offender.student} suspended from examinations.`,
                                  )
                                }
                              >
                                <Ban className="size-3 mr-1" />
                                Suspend
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 5: COMMUNITY REPORTS & MODERATION QUEUE (INTEGRATED)
        ═══════════════════════════════════════════════════════════════ */}
        {admin && (
          <TabsContent
            value="moderation"
            className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
          >
            <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
                <div>
                  <CardTitle className="font-serif text-slate-900 dark:text-white">
                    Community & Peer Reports
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Reports submitted by students regarding leaked test materials, offensive forum
                    comments, or duplicate profile impersonation.
                  </CardDescription>
                </div>
                {admin.flags.filter((f) => f.status === "open").length > 0 && (
                  <Button
                    size="sm"
                    className="h-8 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-2xs cursor-pointer"
                    onClick={admin.resolveAllFlags}
                  >
                    Resolve All ({admin.flags.filter((f) => f.status === "open").length})
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                      <TableHead className="font-bold">Flag ID</TableHead>
                      <TableHead className="font-bold">Reported Reason</TableHead>
                      <TableHead className="font-bold">Target Student</TableHead>
                      <TableHead className="font-bold">Status</TableHead>
                      <TableHead className="font-bold text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {admin.flags.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-slate-400">
                          No open community flags.
                        </TableCell>
                      </TableRow>
                    ) : (
                      admin.flags.map((flag) => {
                        const targetUser = admin.users.find((u) => u.id === flag.user);
                        return (
                          <TableRow
                            key={flag.id}
                            className="border-slate-100 dark:border-slate-800/60"
                          >
                            <TableCell className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                              {flag.id}
                            </TableCell>
                            <TableCell className="font-medium text-xs text-slate-800 dark:text-slate-200">
                              {flag.report}
                            </TableCell>
                            <TableCell>
                              {targetUser ? (
                                <button
                                  type="button"
                                  onClick={() => admin.setProfileUser(targetUser)}
                                  className="font-mono text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  {targetUser.name} ({flag.user})
                                </button>
                              ) : (
                                <span className="font-mono text-xs text-slate-500">
                                  {flag.user}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={flag.status === "open" ? "destructive" : "secondary"}
                                className="text-[10px] font-bold uppercase"
                              >
                                {flag.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              {flag.status === "open" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 cursor-pointer"
                                  onClick={() => admin.resolveFlag(flag.id)}
                                >
                                  <Check className="size-3 mr-1" />
                                  Resolve
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <AlertDialog open={confirmLockdown} onOpenChange={setConfirmLockdown}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start an emergency exam lockdown?</AlertDialogTitle>
            <AlertDialogDescription>
              It applies to every student at once, including exams in progress: one tab switch, or
              finishing in under 2 minutes, withholds the exam&apos;s XP. Your current limits are
              kept and come back when you lift the lockdown.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => void applyLockdown(true)}
            >
              Start lockdown
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmClearLogs} onOpenChange={setConfirmClearLogs}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all anti-cheat incident logs?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the events recorded in this browser. Exam passes the server refused XP
              for are kept on record and marked dismissed here. Shields and thresholds stay as they
              are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                clearAll();
                toast.success("Incident audit log cleared.");
                setConfirmClearLogs(false);
              }}
            >
              Clear Incident Log
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ParamField({
  label,
  unit,
  value,
  disabled,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div className="grid gap-1">
      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          min={0}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-8 w-24 text-xs font-mono rounded-xl bg-slate-50/70 dark:bg-slate-800/60"
        />
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{unit}</span>
      </div>
    </div>
  );
}
