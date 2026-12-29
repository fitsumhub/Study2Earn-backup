/**
 * Anti-Cheating, Proctoring, Anti-Fraud & Moderation Control Center (`/admin?section=moderation`).
 * All rules, emergency lockdown state, exam violation reviews, strikes, suspensions, syndicate
 * fraud detection, community reports, comment moderation, and audit logs live in Supabase Postgres.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Building2,
  Coffee,
  Copy,
  EyeOff,
  FastForward,
  Flag,
  Gauge,
  History,
  Lock,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Terminal,
  TrendingDown,
  UserX,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import {
  ModerationActionDialog,
  ModerationAnalyticsTab,
  ModerationAttemptsTab,
  ModerationAuditTab,
  ModerationCommentsTab,
  ModerationOffendersTab,
  ModerationReportsTab,
  ModerationSyndicateTab,
  type PendingModAction,
} from "@/components/admin/sections/moderation-panels";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useIntegrity } from "@/hooks/use-integrity";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  moderationOverviewFn,
  saveServerIntegrityRulesFn,
  toggleServerLockdownFn,
} from "@/lib/api/moderation.functions";
import {
  DEFAULT_RULES,
  INTEGRITY_RULE_META,
  type IntegrityRuleId,
  type IntegrityRules,
  type IntegritySeverity,
} from "@/lib/integrity-store";
import type { ModerationRangeDays } from "@/lib/moderation-types";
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

interface IntegritySectionProps {
  admin?: AdminDashboardState;
}

export function IntegritySection({ admin: _admin }: IntegritySectionProps) {
  const queryClient = useQueryClient();
  const { recordEvent } = useIntegrity();

  const [rangeDays, setRangeDays] = useState<ModerationRangeDays>(30);
  const [activeTab, setActiveTab] = useState<
    | "analytics"
    | "shields"
    | "incidents"
    | "offenders"
    | "syndicates"
    | "reports"
    | "comments"
    | "audit"
  >("analytics");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | "exam" | "reading" | "fraud" | "account"
  >("all");
  const [confirmLockdown, setConfirmLockdown] = useState(false);
  const [applyingLockdown, setApplyingLockdown] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingModAction | null>(null);

  // Server rules draft (saved directly to Postgres `published_state` key `integrity-rules`).
  const [draftRules, setDraftRules] = useState<IntegrityRules | null>(null);
  const [rulesDirty, setRulesDirty] = useState(false);
  const [savingRules, setSavingRules] = useState(false);

  // Sandbox simulation state (kept strictly client-only for testing rule UX).
  const [simRule, setSimRule] = useState<IntegrityRuleId>("tabSwitchProctor");
  const [simStudent, setSimStudent] = useState("Demo Student");
  const [simDetail, setSimDetail] = useState("Simulated 4x tab switch during mock exam");
  const [simPenalty, setSimPenalty] = useState(50);
  const [simSeverity, setSimSeverity] = useState<IntegritySeverity>("high");
  const [showSandbox, setShowSandbox] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ["admin", "mod-overview", rangeDays],
    queryFn: () => unwrap(moderationOverviewFn({ data: { rangeDays } })),
    staleTime: 30_000,
  });
  const overview = overviewQuery.data;

  useEffect(() => {
    if (overview?.rules && !rulesDirty) {
      setDraftRules(overview.rules);
    }
  }, [overview?.rules, rulesDirty]);

  const rules = draftRules ?? overview?.rules ?? DEFAULT_RULES;
  const kpis = overview?.kpis;
  const lockdownActive = kpis?.lockdownActive ?? false;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-attempts"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-offenders"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-strikes"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-syndicates"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-reports"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-comments"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "mod-audit"] }),
    ]);
  };

  const filteredShields = useMemo(() => {
    if (categoryFilter === "all") return INTEGRITY_RULE_META;
    return INTEGRITY_RULE_META.filter((m) => m.category === categoryFilter);
  }, [categoryFilter]);

  const patchRule = (
    id: IntegrityRuleId,
    patch: Partial<{ enabled: boolean; threshold: number; penalty: number }>,
  ) => {
    setRulesDirty(true);
    setDraftRules({
      ...rules,
      [id]: { ...rules[id], ...patch },
    });
  };

  const handleSaveRules = async () => {
    setSavingRules(true);
    try {
      const saved = await unwrap(saveServerIntegrityRulesFn({ data: { rules } }));
      setDraftRules(saved);
      setRulesDirty(false);
      await invalidateAll();
      toast.success("Anti-cheat rules saved & enforced live on the server.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not save server anti-cheat rules."));
    } finally {
      setSavingRules(false);
    }
  };

  const applyLockdown = async (engage: boolean) => {
    setConfirmLockdown(false);
    setApplyingLockdown(true);
    try {
      const res = await unwrap(toggleServerLockdownFn({ data: { engage } }));
      setDraftRules(res.rules);
      setRulesDirty(false);
      await invalidateAll();
      if (engage) {
        toast.warning("Emergency exam lockdown is LIVE on the server", {
          description: "1 tab switch or finishing in under 120s now withholds exam XP.",
        });
      } else {
        toast.success("Exam lockdown lifted. Previous server thresholds restored.");
      }
    } catch (err) {
      toast.error(errorMessage(err, "Could not change emergency lockdown state."));
    } finally {
      setApplyingLockdown(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Proctoring & Anti-Fraud"
        eyebrowIcon={ShieldAlert}
        title="Anti-Cheating, Moderation & Fraud Control Center"
        description="Real Postgres-backed enforcement: live server rules, emergency exam lockdown, persistent exam triage, strikes & suspensions, bank/USDT syndicate radar, reports, comments, and audit history."
        badges={
          <>
            <Badge className="bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 gap-1.5 font-semibold text-xs">
              <span className="size-2 rounded-full bg-emerald-400" />
              Server Shields ({kpis?.enforcedRulesCount ?? 0}/{INTEGRITY_RULE_META.length})
            </Badge>
            {lockdownActive && (
              <Badge className="bg-rose-500/20 text-rose-200 border border-rose-400/40 gap-1 font-bold text-xs">
                <AlertTriangle className="size-3" />
                EMERGENCY LOCKDOWN ACTIVE
              </Badge>
            )}
            {rulesDirty && (
              <Badge className="bg-amber-500/20 text-amber-200 border border-amber-400/40 text-xs">
                Unsaved Rules
              </Badge>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={String(rangeDays)}
              onValueChange={(v) => setRangeDays(Number(v) as ModerationRangeDays)}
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

            <Button
              type="button"
              variant={lockdownActive ? "destructive" : "outline"}
              size="sm"
              disabled={applyingLockdown}
              onClick={() =>
                lockdownActive ? void applyLockdown(false) : setConfirmLockdown(true)
              }
              className={cn(
                "h-9 rounded-xl gap-1.5 text-xs font-semibold",
                lockdownActive
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "border-rose-400/40 text-rose-100 bg-rose-500/15 hover:bg-rose-500/25",
              )}
            >
              <AlertTriangle className="size-3.5" />
              {lockdownActive ? "Lift Exam Lockdown" : "Emergency Lockdown"}
            </Button>
          </div>
        }
      >
        {lockdownActive && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/40 bg-rose-500/20 p-3 text-xs text-rose-100">
            <p className="font-semibold">
              Server exam lockdown is LIVE for all students: 1 tab switch or under 120s submission
              withholds exam XP.
            </p>
            <button
              type="button"
              disabled={applyingLockdown}
              onClick={() => void applyLockdown(false)}
              className="font-bold underline shrink-0 cursor-pointer"
            >
              Deactivate
            </button>
          </div>
        )}
      </AdminSectionBanner>

      {/* ── Live Postgres Telemetry KPIs ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Open Exam Reviews"
          value={(kpis?.openWithheld ?? 0).toLocaleString()}
          sub={`${kpis?.tooFastInRange ?? 0} rushed · ${kpis?.tabSwitchesInRange ?? 0} tab-switch (${rangeDays}d)`}
          icon={AlertTriangle}
          accent="amber"
          pulseDot={(kpis?.openWithheld ?? 0) > 0}
        />
        <AdminKpiCard
          label={`XP Withheld (${rangeDays}d)`}
          value={`${(kpis?.xpWithheldInRange ?? 0).toLocaleString()} XP`}
          sub={`${kpis?.totalWithheldInRange ?? 0} blocked attempts`}
          icon={TrendingDown}
          accent="rose"
        />
        <AdminKpiCard
          label="Reports & Comments"
          value={`${kpis?.openReports ?? 0} / ${kpis?.pendingComments ?? 0}`}
          sub="Open reports / pending & spam comments"
          icon={Flag}
          accent="blue"
          pulseDot={(kpis?.openReports ?? 0) + (kpis?.pendingComments ?? 0) > 0}
        />
        <AdminKpiCard
          label="Syndicates & Strikes"
          value={`${kpis?.syndicateAlerts ?? 0} / ${kpis?.activeStrikes ?? 0}`}
          sub={`${kpis?.suspendedUsers ?? 0} suspended accounts`}
          icon={ShieldCheck}
          accent="violet"
          pulseDot={(kpis?.syndicateAlerts ?? 0) > 0}
        />
      </div>

      {/* ── 8 Integrated Tabs ── */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <div className="rounded-2xl border border-border bg-card p-1.5 shadow-xs">
          <TabsList className="flex flex-wrap w-full h-auto gap-1 bg-transparent p-0 justify-start">
            <TabsTrigger value="analytics" className="rounded-xl gap-1.5 text-xs font-semibold">
              <BarChart3 className="size-3.5" />
              Analytics
            </TabsTrigger>
            <TabsTrigger value="shields" className="rounded-xl gap-1.5 text-xs font-semibold">
              <Shield className="size-3.5" />
              Shields ({INTEGRITY_RULE_META.length})
            </TabsTrigger>
            <TabsTrigger value="incidents" className="rounded-xl gap-1.5 text-xs font-semibold">
              <AlertTriangle className="size-3.5" />
              Exam Violations
              {(kpis?.openWithheld ?? 0) > 0 && (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-slate-950">
                  {kpis?.openWithheld}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="offenders" className="rounded-xl gap-1.5 text-xs font-semibold">
              <UserX className="size-3.5" />
              Offenders &amp; Actions
            </TabsTrigger>
            <TabsTrigger value="syndicates" className="rounded-xl gap-1.5 text-xs font-semibold">
              <Building2 className="size-3.5" />
              Syndicate Radar
              {(kpis?.syndicateAlerts ?? 0) > 0 && (
                <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                  {kpis?.syndicateAlerts}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="reports" className="rounded-xl gap-1.5 text-xs font-semibold">
              <Flag className="size-3.5" />
              Reports ({kpis?.openReports ?? 0})
            </TabsTrigger>
            <TabsTrigger value="comments" className="rounded-xl gap-1.5 text-xs font-semibold">
              <MessageSquare className="size-3.5" />
              Comments ({kpis?.pendingComments ?? 0})
            </TabsTrigger>
            <TabsTrigger value="audit" className="rounded-xl gap-1.5 text-xs font-semibold">
              <History className="size-3.5" />
              Audit Log
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="analytics" className="mt-4">
          <ModerationAnalyticsTab overview={overview} />
        </TabsContent>

        <TabsContent value="shields" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <AdminSegmentedControl
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { key: "all", label: `All (${INTEGRITY_RULE_META.length})` },
                { key: "exam", label: "Exam (5)" },
                { key: "reading", label: "Reading (2)" },
                { key: "fraud", label: "Fraud (2)" },
                { key: "account", label: "Account (3)" },
              ]}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => setShowSandbox((s) => !s)}
              >
                <Play className="size-3.5" />
                {showSandbox ? "Hide Sandbox" : "Simulation Sandbox"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => {
                  setDraftRules(DEFAULT_RULES);
                  setRulesDirty(true);
                }}
              >
                <RotateCcw className="size-3.5" />
                Reset Defaults
              </Button>
              <Button
                size="sm"
                className="gap-1.5 text-xs"
                disabled={!rulesDirty || savingRules}
                onClick={() => void handleSaveRules()}
              >
                <Save className="size-3.5" />
                {savingRules ? "Saving…" : rulesDirty ? "Save & Enforce Live" : "Saved Live"}
              </Button>
            </div>
          </div>

          {overview?.effectiveRules && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-2.5 text-xs flex flex-wrap gap-4 font-mono">
              <span>
                Effective Min Exam Time: <strong>{overview.effectiveRules.minExamSeconds}s</strong>
              </span>
              <span>
                Max Tab Switches:{" "}
                <strong>{overview.effectiveRules.maxTabSwitches ?? "Unlimited"}</strong>
              </span>
              <span>
                Daily Reading Cap:{" "}
                <strong>
                  {overview.effectiveRules.dailyReadingXpCap !== null
                    ? `${overview.effectiveRules.dailyReadingXpCap} XP`
                    : "Unlimited"}
                </strong>
              </span>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {filteredShields.map((meta) => {
              const rule = rules[meta.id] ?? { enabled: true, threshold: 0, penalty: 0 };
              const Icon = ruleIcon[meta.id] ?? Shield;
              return (
                <Card
                  key={meta.id}
                  className={cn(
                    "admin-3d-card rounded-2xl bg-card",
                    !rule.enabled && "opacity-70 border-dashed",
                  )}
                >
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start gap-3">
                      <div
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-xl",
                          rule.enabled
                            ? "bg-[#0e1d38] text-brand-gold dark:bg-sky-500/15 dark:text-sky-300"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold font-serif text-sm">{meta.title}</p>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-[10px]",
                              meta.live
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            {meta.live ? "Server-Enforced" : "Policy Only"}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {meta.description}
                        </p>
                      </div>
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(v) => patchRule(meta.id, { enabled: v })}
                        aria-label={`Toggle ${meta.title}`}
                      />
                    </div>
                    <div className="flex flex-wrap gap-4 border-t border-border pt-3">
                      <ParamField
                        label={meta.thresholdLabel}
                        unit={meta.thresholdUnit}
                        value={rule.threshold}
                        disabled={!rule.enabled}
                        onChange={(v) => patchRule(meta.id, { threshold: v })}
                      />
                      {meta.penaltyLabel && (
                        <ParamField
                          label={meta.penaltyLabel}
                          unit={meta.penaltyUnit ?? ""}
                          value={rule.penalty}
                          disabled={!rule.enabled}
                          onChange={(v) => patchRule(meta.id, { penalty: v })}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {showSandbox && (
            <Card className="rounded-2xl border-dashed">
              <CardHeader>
                <CardTitle className="font-serif text-base flex items-center gap-2">
                  <Sliders className="size-4 text-emerald-500" />
                  Client Simulation Sandbox (local preview only)
                </CardTitle>
                <CardDescription>
                  Test toast/event payloads locally without polluting production Postgres logs.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-5 items-end">
                <div className="grid gap-1">
                  <Label className="text-xs">Rule</Label>
                  <select
                    value={simRule}
                    onChange={(e) => setSimRule(e.target.value as IntegrityRuleId)}
                    className="h-9 rounded-md border bg-background px-2 text-xs"
                  >
                    {INTEGRITY_RULE_META.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs">Demo Student</Label>
                  <Input
                    value={simStudent}
                    onChange={(e) => setSimStudent(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs">Detail</Label>
                  <Input
                    value={simDetail}
                    onChange={(e) => setSimDetail(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    value={simPenalty}
                    onChange={(e) => setSimPenalty(Number(e.target.value))}
                    className="h-9 text-xs"
                  />
                  <select
                    value={simSeverity}
                    onChange={(e) => setSimSeverity(e.target.value as IntegritySeverity)}
                    className="h-9 rounded-md border bg-background px-2 text-xs"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <Button
                  size="sm"
                  className="h-9 gap-1.5"
                  onClick={() => {
                    recordEvent({
                      rule: simRule,
                      student: simStudent,
                      detail: simDetail,
                      penalty: simPenalty,
                      severity: simSeverity,
                      status: "auto",
                    });
                    toast.error(`Simulated Shield Alert: ${simStudent}`, {
                      description: simDetail,
                    });
                  }}
                >
                  <Zap className="size-3.5" />
                  Trigger
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="incidents" className="mt-4">
          <ModerationAttemptsTab onTriggerAction={setPendingAction} onChanged={invalidateAll} />
        </TabsContent>

        <TabsContent value="offenders" className="mt-4">
          <ModerationOffendersTab onTriggerAction={setPendingAction} />
        </TabsContent>

        <TabsContent value="syndicates" className="mt-4">
          <ModerationSyndicateTab onTriggerAction={setPendingAction} />
        </TabsContent>

        <TabsContent value="reports" className="mt-4">
          <ModerationReportsTab onChanged={invalidateAll} />
        </TabsContent>

        <TabsContent value="comments" className="mt-4">
          <ModerationCommentsTab onChanged={invalidateAll} />
        </TabsContent>

        <TabsContent value="audit" className="mt-4">
          <ModerationAuditTab />
        </TabsContent>
      </Tabs>

      <ModerationActionDialog
        action={pendingAction}
        onClose={() => setPendingAction(null)}
        onDone={invalidateAll}
      />

      <AlertDialog open={confirmLockdown} onOpenChange={setConfirmLockdown}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Engage server-wide emergency exam lockdown?</AlertDialogTitle>
            <AlertDialogDescription>
              Saved directly in Postgres and enforced immediately for every student: 1 tab switch,
              or finishing an exam in under 120 seconds, withholds exam XP. Your prior thresholds
              are backed up in Postgres and restored when you lift lockdown.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => void applyLockdown(true)}
            >
              Start Lockdown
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
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText(String(value));
  }, [value]);
  return (
    <div className="grid gap-1">
      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          min={0}
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const parsed = Math.max(0, Math.round(Number(text) || 0));
            setText(String(parsed));
            onChange(parsed);
          }}
          className="h-8 w-24 text-xs font-mono rounded-xl"
        />
        <span className="text-[11px] font-medium text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}
