/**
 * Real Postgres-backed panels for /admin?section=moderation:
 * - ModerationAnalyticsTab (Recharts daily withheld exams trend + top flagged exams)
 * - ModerationAttemptsTab (server-paginated real withheld exams, persistent Confirm/Pardon, bulk review, CSV export)
 * - ModerationOffendersTab (real Postgres risk radar + Warning / Strike + XP Clawback / Suspend / Unsuspend / Message)
 * - ModerationSyndicateTab (live recycled CBE/bank & Binance UID syndicate detector)
 * - ModerationReportsTab (real Postgres `reports` queue)
 * - ModerationCommentsTab (real Postgres `comments` moderation queue)
 * - ModerationAuditTab (paginated audit_logs trail)
 * - ModerationActionDialog (reusable audited moderation action modal)
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  Flag,
  History,
  Lock,
  Mail,
  MessageSquare,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  VolumeX,
  X,
} from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { adminMessageStudentFn } from "@/lib/api/admin-stats.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  listCommentsAdminFn,
  listReportsFn,
  moderateCommentFn,
  resolveReportFn,
} from "@/lib/api/engagement.functions";
import {
  bulkModerationActionFn,
  exportModerationCsvFn,
  issueModerationActionFn,
  listModerationAttemptsFn,
  listModerationAuditFn,
  listModerationOffendersFn,
  listSyndicateAlertsFn,
  listUserStrikesFn,
  reopenOrRefundAttemptFn,
  reviewModerationAttemptsFn,
  searchModerationStudentsFn,
} from "@/lib/api/moderation.functions";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import type {
  AttemptReviewStatus,
  ModerationActionKind,
  ModerationOverview,
} from "@/lib/moderation-types";
import type { ReportStatus } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";

const violationChartConfig = {
  tooFast: { label: "Too Fast (Rush)", color: "#e11d48" },
  tabSwitches: { label: "Tab Switches", color: "#f59e0b" },
};

const xpWithheldChartConfig = {
  xpWithheld: { label: "XP Withheld", color: "#6366f1" },
};

export type PendingModAction = {
  userId: string;
  userIds?: string[];
  userName: string;
  kind: ModerationActionKind;
  attemptId?: string | null;
  defaultXp?: number;
  /** Optional current balance so single-user XP modals preview Before → After XP live. */
  currentXp?: number;
};

const MAX_BONUS_XP = 5_000_000;
const MAX_WITHDRAWABLE_GRANT_XP = 50_000;
const MINUS_PRESETS = [
  { label: "-50", value: 50 },
  { label: "-500", value: 500 },
  { label: "-1k", value: 1_000 },
  { label: "-5k", value: 5_000 },
  { label: "-25k", value: 25_000 },
  { label: "-100k", value: 100_000 },
  { label: "-500k", value: 500_000 },
];
const PLUS_PRESETS = [
  { label: "+100", value: 100 },
  { label: "+500", value: 500 },
  { label: "+1k", value: 1_000 },
  { label: "+5k", value: 5_000 },
  { label: "+25k", value: 25_000 },
  { label: "+100k", value: 100_000 },
  { label: "+500k", value: 500_000 },
  { label: "+750k", value: 750_000 },
];
const REASON_TEMPLATES: Partial<Record<ModerationActionKind, string[]>> = {
  grant_xp: [
    "Bonus reward",
    "Exam refund",
    "Competition prize",
    "Bug compensation",
    "Support credit",
    "Frame testing",
  ],
  deduct_xp: [
    "Integrity penalty",
    "Duplicate reward clawback",
    "Manual correction",
    "Spam violation",
  ],
  warning: ["Suspicious exam activity", "Community guideline reminder", "First warning"],
  strike: ["Confirmed cheating flag", "Repeated policy violation", "Referral abuse"],
  suspend: ["Severe integrity violation", "Multiple confirmed strikes", "Fraud review"],
  unsuspend: ["Appeal approved", "Review cleared", "Suspension expired"],
  freeze_withdrawals: ["Payout verification review", "Syndicate investigation"],
  unfreeze_withdrawals: ["Identity verified", "Review cleared"],
  mute_comments: ["Spam comments", "Disrespectful behavior"],
  unmute_comments: ["Mute period cleared"],
  ban_exams: ["Repeated anti-cheat flags"],
  unban_exams: ["Exam access restored"],
  hide_leaderboard: ["Manual audit review", "Excluded from season"],
  show_leaderboard: ["Restored to public standings"],
  resolve_strikes: ["Appeal granted", "Clean compliance period"],
};
const DURATION_OPTIONS = [
  { label: "24 hours", value: "24" },
  { label: "3 days", value: "72" },
  { label: "7 days", value: "168" },
  { label: "30 days", value: "720" },
  { label: "Permanent", value: "permanent" },
];

export function ModerationActionDialog({
  action,
  onClose,
  onDone,
}: {
  action: PendingModAction | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { config: rewardsControl } = useRewardsControl();
  const [reason, setReason] = useState("");
  const [xpText, setXpText] = useState("100");
  const [clampToZero, setClampToZero] = useState(true);
  const [withdrawable, setWithdrawable] = useState(false);
  const [duration, setDuration] = useState("168");
  const [submitting, setSubmitting] = useState(false);

  // Always reset modal inputs whenever a new target/action opens (prevents stale state across clicks).
  useEffect(() => {
    if (!action) return;
    setReason("");
    setXpText(
      String(
        action.defaultXp ?? (action.kind === "strike" ? 50 : action.kind === "grant_xp" ? 100 : 50),
      ),
    );
    setClampToZero(true);
    setWithdrawable(false);
    setDuration("168");
  }, [action]);

  const isBulk = Boolean(action?.userIds && action.userIds.length > 0);
  const isXpAction = action?.kind === "deduct_xp" || action?.kind === "grant_xp";
  const isStrike = action?.kind === "strike";
  const hasDuration =
    action?.kind === "suspend" ||
    action?.kind === "freeze_withdrawals" ||
    action?.kind === "mute_comments" ||
    action?.kind === "ban_exams";
  const rawParsedXp = Math.round(Number(xpText.replace(/[^0-9]/g, "")) || 0);
  const exceedsBonusCap = rawParsedXp > MAX_BONUS_XP;
  const exceedsWithdrawableCap =
    action?.kind === "grant_xp" && withdrawable && rawParsedXp > MAX_WITHDRAWABLE_GRANT_XP;
  const previewAmount = Math.max(0, rawParsedXp);
  const etbEquivalent =
    previewAmount > 0 ? calcXpToEtb(Math.min(MAX_BONUS_XP, previewAmount), rewardsControl) : 0;
  const templates = action ? (REASON_TEMPLATES[action.kind] ?? []) : [];
  const hasCurrentXp = !isBulk && typeof action?.currentXp === "number";
  const projectedXp = hasCurrentXp
    ? action!.kind === "grant_xp"
      ? action!.currentXp! + previewAmount
      : clampToZero
        ? Math.max(0, action!.currentXp! - previewAmount)
        : action!.currentXp! - previewAmount
    : null;

  const handleSubmit = async () => {
    if (!action) return;
    if (reason.trim().length < 3) {
      toast.error("Provide a clear reason (at least 3 characters).");
      return;
    }
    if (exceedsBonusCap) {
      toast.error(`Maximum single adjustment is ${MAX_BONUS_XP.toLocaleString()} XP.`);
      return;
    }
    if (isXpAction && rawParsedXp <= 0) {
      toast.error("Enter a positive whole number of XP.");
      return;
    }
    if (exceedsWithdrawableCap) {
      toast.error(
        `Withdrawable grants are capped at ${MAX_WITHDRAWABLE_GRANT_XP.toLocaleString()} XP. Uncheck "Count toward cash withdrawals" for bonus XP.`,
      );
      return;
    }
    const parsedXp = rawParsedXp;
    const durationHours =
      hasDuration && duration !== "permanent" ? Math.max(1, Number(duration) || 24) : null;

    setSubmitting(true);
    try {
      if (isBulk && action.userIds) {
        const res = await unwrap(
          bulkModerationActionFn({
            data: {
              userIds: action.userIds,
              kind: action.kind,
              reason: reason.trim(),
              amountXp: isXpAction || isStrike ? parsedXp : undefined,
              clampToZero,
              durationHours,
            },
          }),
        );
        toast.success(
          `Applied "${action.kind.replace(/_/g, " ")}" to ${res.applied} student(s)${res.skipped ? ` (${res.skipped} skipped)` : ""}.`,
        );
      } else {
        const res = await unwrap(
          issueModerationActionFn({
            data: {
              userId: action.userId,
              kind: action.kind,
              reason: reason.trim(),
              clawbackXp: isStrike ? parsedXp : 0,
              amountXp: isXpAction ? parsedXp : undefined,
              clampToZero,
              withdrawable: action.kind === "grant_xp" ? withdrawable : false,
              durationHours,
              attemptId: action.attemptId ?? null,
            },
          }),
        );
        const xpNote =
          res.xpApplied !== 0 ? ` (${res.xpApplied > 0 ? "+" : ""}${res.xpApplied} XP)` : "";
        toast.success(`Saved: ${action.kind.replace(/_/g, " ")} on ${action.userName}${xpNote}.`);
      }
      setReason("");
      setXpText("50");
      setWithdrawable(false);
      await onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, "Moderation action failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const titleMap: Record<ModerationActionKind, string> = {
    warning: "Issue Academic Integrity Warning",
    strike: "Issue Formal Strike",
    deduct_xp: "Minus Points (Deduct XP)",
    grant_xp: "Grant / Refund XP",
    suspend: "Suspend Account",
    unsuspend: "Reinstate Suspended Account",
    resolve_strikes: "Resolve Active Strikes",
    freeze_withdrawals: "Freeze Student Withdrawals",
    unfreeze_withdrawals: "Unfreeze Withdrawals",
    mute_comments: "Mute Student Comments",
    unmute_comments: "Unmute Comments",
    ban_exams: "Restrict Paid Exams",
    unban_exams: "Restore Paid Exams",
    hide_leaderboard: "Hide From Leaderboard",
    show_leaderboard: "Restore to Leaderboard",
  };

  const destructive =
    action?.kind === "suspend" ||
    action?.kind === "deduct_xp" ||
    action?.kind === "freeze_withdrawals" ||
    action?.kind === "ban_exams";

  const headerAccentClass =
    action?.kind === "grant_xp"
      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/35"
      : destructive
        ? "bg-rose-500/20 text-rose-300 border-rose-400/35"
        : "bg-orange-500/20 text-orange-300 border-orange-400/35";
  const topStripClass =
    action?.kind === "grant_xp"
      ? "from-emerald-400 via-[#ea580c] to-amber-400"
      : destructive
        ? "from-rose-500 via-rose-400 to-[#ea580c]"
        : "from-[#ea580c] via-amber-400 to-[#ea580c]";
  const formattedXpDisplay = xpText.length > 0 ? rawParsedXp.toLocaleString("en-US") : "";
  const reasonValid = reason.trim().length >= 3;
  const saveDisabled =
    submitting ||
    !reasonValid ||
    exceedsBonusCap ||
    exceedsWithdrawableCap ||
    (isXpAction && rawParsedXp <= 0);
  const templateGridClass =
    templates.length === 6
      ? "grid grid-cols-2 sm:grid-cols-3 gap-1.5"
      : templates.length === 4
        ? "grid grid-cols-2 gap-1.5"
        : "flex flex-wrap gap-1.5";

  return (
    <Dialog open={!!action} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !saveDisabled) {
            e.preventDefault();
            void handleSubmit();
          }
        }}
        className="w-[calc(100vw-1rem)] sm:w-full max-w-[520px] max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] flex flex-col gap-0 overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-card p-0 shadow-[0_32px_90px_-18px_rgba(2,6,23,0.68)] [&>button:last-child]:top-3.5 [&>button:last-child]:right-3.5 [&>button:last-child]:size-8 [&>button:last-child]:rounded-full [&>button:last-child]:text-white/80 [&>button:last-child]:hover:bg-white/15 [&>button:last-child]:hover:text-white [&>button:last-child]:focus:ring-white/40"
      >
        {action && (
          <>
            {/* ── Pinned Executive Navy Header ── */}
            <DialogHeader className="relative shrink-0 bg-gradient-to-br from-[#0b1f3f] via-[#132b54] to-[#081730] px-4 py-3.5 sm:px-5 sm:py-4 pr-12 text-left text-white space-y-0">
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-xl border shadow-inner",
                    headerAccentClass,
                  )}
                >
                  {action.kind === "grant_xp" ? (
                    <Plus className="size-4.5 stroke-[2.5]" />
                  ) : action.kind === "deduct_xp" ? (
                    <Minus className="size-4.5 stroke-[2.5]" />
                  ) : (
                    <ShieldAlert className="size-4.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <DialogTitle className="font-serif text-[17px] sm:text-lg font-semibold leading-tight text-white truncate">
                    {isBulk ? "Bulk · " : ""}
                    {titleMap[action.kind]}
                  </DialogTitle>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
                    <DialogDescription className="text-[11px] text-slate-200 truncate">
                      Target:{" "}
                      <strong className="font-semibold text-white">
                        {isBulk
                          ? `${action.userIds?.length ?? 0} selected student(s)`
                          : action.userName}
                      </strong>
                    </DialogDescription>
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-100">
                      <ShieldCheck className="size-3 text-emerald-300" />
                      Audited
                    </span>
                  </div>
                </div>
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r opacity-90",
                  topStripClass,
                )}
              />
            </DialogHeader>

            {/* ── Scrollable Responsive Body ── */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
              {(isXpAction || isStrike) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="mod-action-xp"
                      className="text-xs font-bold tracking-tight text-foreground"
                    >
                      {action.kind === "deduct_xp"
                        ? "Amount to deduct"
                        : action.kind === "grant_xp"
                          ? "Amount to grant"
                          : "Optional XP clawback"}
                    </Label>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {action.kind === "grant_xp"
                        ? "Max 5M bonus · 50k cash-out"
                        : "0 = no XP penalty"}
                    </span>
                  </div>

                  {/* Symmetrical Responsive Preset Grid */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {(action.kind === "grant_xp" ? PLUS_PRESETS : MINUS_PRESETS).map((preset) => {
                      const active = rawParsedXp === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => {
                            setXpText(String(preset.value));
                            if (preset.value > MAX_WITHDRAWABLE_GRANT_XP) setWithdrawable(false);
                          }}
                          className={cn(
                            "h-8 rounded-lg border font-mono text-[11px] font-bold transition-all cursor-pointer active:scale-[0.97]",
                            active
                              ? action.kind === "grant_xp"
                                ? "border-[#0b1f3f] bg-[#0b1f3f] text-white shadow-sm ring-2 ring-[#0b1f3f]/15 dark:border-[#ea580c] dark:bg-[#ea580c] dark:ring-[#ea580c]/25"
                                : "border-rose-600 bg-rose-600 text-white shadow-sm ring-2 ring-rose-500/20"
                              : "border-border bg-background text-foreground/85 hover:border-[#ea580c]/55 hover:bg-orange-500/[0.04]",
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Formatted XP Amount Input with Inline ETB Pill */}
                  <div className="relative">
                    <Input
                      id="mod-action-xp"
                      inputMode="numeric"
                      value={formattedXpDisplay}
                      onChange={(e) => {
                        const next = e.target.value.replace(/[^0-9]/g, "");
                        setXpText(next);
                        if (Number(next) > MAX_WITHDRAWABLE_GRANT_XP) setWithdrawable(false);
                      }}
                      placeholder="e.g. 500,000"
                      className="h-11 rounded-xl border-slate-200 dark:border-slate-700 bg-background pr-32 font-mono text-base font-bold tracking-tight tabular-nums shadow-xs focus-visible:border-[#ea580c] focus-visible:ring-2 focus-visible:ring-[#ea580c]/20"
                    />
                    <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                      {previewAmount > 0 && (
                        <span className="rounded-md border border-orange-500/20 bg-orange-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#c2410c] dark:text-orange-300 tabular-nums">
                          ≈ {etbEquivalent.toLocaleString()} ETB
                        </span>
                      )}
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                        XP
                      </span>
                    </div>
                  </div>

                  {exceedsBonusCap && (
                    <p className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      Maximum single adjustment is {MAX_BONUS_XP.toLocaleString()} XP.
                    </p>
                  )}

                  {/* Fintech Ledger Live Balance Projection */}
                  {hasCurrentXp && (isXpAction || (isStrike && previewAmount > 0)) && (
                    <div
                      className={cn(
                        "grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border px-3.5 py-2.5",
                        action!.kind === "grant_xp"
                          ? "border-emerald-500/20 bg-emerald-500/[0.04]"
                          : "border-rose-500/20 bg-rose-500/[0.04]",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                          Current
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-foreground truncate">
                          {action!.currentXp!.toLocaleString()} XP
                        </p>
                      </div>
                      <div className="flex flex-col items-center gap-0.5 shrink-0">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums",
                            action!.kind === "grant_xp"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300",
                          )}
                        >
                          {action!.kind === "grant_xp" ? "+" : "-"}
                          {previewAmount.toLocaleString()}
                          <ArrowRight className="size-2.5" />
                        </span>
                        {action!.kind === "grant_xp" && !isBulk && (
                          <span className="text-[9px] font-medium text-muted-foreground">
                            {withdrawable ? "cash-out" : "bonus only"}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 text-right">
                        <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                          New Balance
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 font-mono text-sm font-extrabold tabular-nums truncate",
                            action!.kind === "grant_xp"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400",
                          )}
                        >
                          {projectedXp!.toLocaleString()} XP
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Tactile Option Card: Clamp to 0 */}
                  {(action.kind === "deduct_xp" || isStrike) && (
                    <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-xs cursor-pointer transition-colors hover:bg-muted/45">
                      <div className="flex items-center gap-3 min-w-0">
                        <Checkbox
                          checked={clampToZero}
                          onCheckedChange={(v) => setClampToZero(Boolean(v))}
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground leading-tight">
                            Floor balance at 0 XP
                          </p>
                          <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                            Prevents the student wallet from going negative
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        Safe
                      </span>
                    </label>
                  )}

                  {/* Tactile Option Card: Bonus vs Withdrawable */}
                  {action.kind === "grant_xp" && !isBulk && (
                    <div className="space-y-1.5">
                      <label
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-all",
                          rawParsedXp > MAX_WITHDRAWABLE_GRANT_XP
                            ? "border-border bg-muted/35 opacity-80 cursor-not-allowed"
                            : withdrawable
                              ? "border-amber-500/60 bg-amber-500/[0.07] shadow-xs cursor-pointer"
                              : "border-border bg-muted/20 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-muted/40 cursor-pointer",
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Checkbox
                            checked={withdrawable}
                            disabled={rawParsedXp > MAX_WITHDRAWABLE_GRANT_XP}
                            onCheckedChange={(v) => setWithdrawable(Boolean(v))}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground leading-tight">
                              Count toward cash withdrawals
                            </p>
                            <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                              {withdrawable
                                ? "Eligible for ETB / USDT payout requests"
                                : "Off = bonus XP only (frames & testing)"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold",
                            withdrawable
                              ? "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                              : "border-[#0b1f3f]/15 bg-[#0b1f3f]/[0.07] text-[#0b1f3f] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
                          )}
                        >
                          {withdrawable ? "Cash-Out" : "Bonus"}
                        </span>
                      </label>
                      {rawParsedXp > MAX_WITHDRAWABLE_GRANT_XP && (
                        <p className="flex items-center gap-1.5 rounded-lg border border-orange-500/25 bg-orange-500/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-[#c2410c] dark:text-orange-300">
                          <Lock className="size-3.5 shrink-0" />
                          Auto-locked to Bonus XP above {MAX_WITHDRAWABLE_GRANT_XP.toLocaleString()}{" "}
                          XP.
                        </p>
                      )}
                      {withdrawable && rawParsedXp > 5_000 && (
                        <p className="flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                          <AlertTriangle className="size-3.5 shrink-0" />
                          Treasury alert: ≈ {etbEquivalent.toLocaleString()} ETB payout liability.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {hasDuration && (
                <div className="grid gap-1.5">
                  <Label className="text-xs font-bold">Duration</Label>
                  <Select value={duration} onValueChange={setDuration}>
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DURATION_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Reason Selector & Input */}
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="mod-action-reason" className="text-xs font-bold text-foreground">
                    Reason <span className="text-muted-foreground font-normal">(audit log)</span>
                  </Label>
                  <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                    {reason.length}/300
                  </span>
                </div>
                {templates.length > 0 && (
                  <div className={templateGridClass}>
                    {templates.map((tpl) => {
                      const selected = reason === tpl;
                      return (
                        <button
                          key={tpl}
                          type="button"
                          onClick={() => setReason(tpl)}
                          className={cn(
                            "h-8 truncate rounded-lg border px-2.5 text-[11px] font-semibold transition-all cursor-pointer active:scale-[0.98]",
                            selected
                              ? "border-[#0b1f3f] bg-[#0b1f3f] text-white shadow-xs dark:border-[#ea580c] dark:bg-[#ea580c]"
                              : "border-border bg-background text-muted-foreground hover:border-[#ea580c]/50 hover:text-foreground hover:bg-orange-500/[0.03]",
                          )}
                        >
                          {tpl}
                        </button>
                      );
                    })}
                  </div>
                )}
                <Textarea
                  id="mod-action-reason"
                  rows={2}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe the adjustment, reward, or reason…"
                  className="resize-none rounded-xl border-slate-200 dark:border-slate-700 bg-background text-xs shadow-xs focus-visible:border-[#ea580c] focus-visible:ring-2 focus-visible:ring-[#ea580c]/20"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1",
                      reason.trim().length > 0 && !reasonValid
                        ? "font-medium text-rose-600"
                        : reasonValid
                          ? "font-semibold text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground",
                    )}
                  >
                    {reasonValid && <CheckCircle2 className="size-3.5 shrink-0" />}
                    {reasonValid
                      ? "Ready to apply"
                      : reason.trim().length > 0
                        ? "Enter at least 3 characters"
                        : "Pick a quick reason or type 3+ characters"}
                  </span>
                </div>
              </div>
            </div>

            {/* ── Pinned Responsive Footer ── */}
            <DialogFooter className="shrink-0 grid grid-cols-2 sm:flex sm:flex-row sm:items-center sm:justify-between sm:space-x-0 gap-2 border-t border-border bg-muted/40 px-4 py-3 sm:px-5">
              <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] font-semibold text-foreground/80 shadow-2xs">
                  Ctrl
                </kbd>
                <span>+</span>
                <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] font-semibold text-foreground/80 shadow-2xs">
                  Enter
                </kbd>
                <span>to apply</span>
              </div>
              <div className="col-span-2 grid grid-cols-2 sm:flex sm:items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  className="h-9 sm:px-5 rounded-xl font-semibold cursor-pointer bg-background"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant={destructive && !saveDisabled ? "destructive" : "default"}
                  disabled={saveDisabled}
                  onClick={() => void handleSubmit()}
                  className={cn(
                    "h-9 sm:px-5 rounded-xl gap-1.5 font-bold cursor-pointer transition-all",
                    "disabled:border disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 dark:disabled:border-slate-700 dark:disabled:bg-slate-800/80 dark:disabled:text-slate-500",
                    !saveDisabled &&
                      !destructive &&
                      "bg-[#ea580c] hover:bg-[#c2410c] text-white shadow-[0_6px_18px_-6px_rgba(234,88,12,0.55)]",
                  )}
                >
                  <Save className="size-3.5" />
                  {submitting ? "Saving…" : "Save & Apply"}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ModerationAnalyticsTab({ overview }: { overview: ModerationOverview | undefined }) {
  if (!overview) {
    return (
      <Card className="rounded-2xl">
        <CardContent className="py-12 text-center text-xs text-muted-foreground">
          Loading moderation analytics from Postgres…
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="admin-3d-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <BarChart3 className="size-4 text-rose-500" />
              Withheld Exam Violations ({overview.rangeDays}d)
            </CardTitle>
            <CardDescription>
              Daily rushed submissions vs tab-switch violations (Addis Ababa time)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={violationChartConfig} className="h-[250px] w-full">
              <BarChart data={overview.dailyTrends}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  allowDecimals={false}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={32}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="tooFast" stackId="v" fill="#e11d48" radius={[0, 0, 0, 0]} />
                <Bar dataKey="tabSwitches" stackId="v" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="admin-3d-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <ShieldAlert className="size-4 text-indigo-500" />
              XP Protected From Abuse ({overview.rangeDays}d)
            </CardTitle>
            <CardDescription>
              Exam XP withheld per day before entering student wallets
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={xpWithheldChartConfig} className="h-[250px] w-full">
              <AreaChart data={overview.dailyTrends}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} width={44} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area
                  type="monotone"
                  dataKey="xpWithheld"
                  stroke="#6366f1"
                  fill="#6366f1"
                  fillOpacity={0.25}
                />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <Card className="admin-3d-card rounded-2xl">
        <CardHeader>
          <CardTitle className="font-serif text-base">
            Most Flagged Exams ({overview.rangeDays}d)
          </CardTitle>
          <CardDescription>
            Courses and chapters triggering the most rushing or tab-switch blocks
          </CardDescription>
        </CardHeader>
        <CardContent>
          {overview.topExams.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No exam violations recorded in this window.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Exam</TableHead>
                    <TableHead className="text-right">Violations</TableHead>
                    <TableHead className="text-right">Too Fast</TableHead>
                    <TableHead className="text-right">Tab Switch</TableHead>
                    <TableHead className="text-right">XP Withheld</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.topExams.map((ex) => (
                    <TableRow key={`${ex.courseId}:${ex.chapterId}`}>
                      <TableCell className="text-xs font-medium">{ex.exam}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold">
                        {ex.attempts}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-rose-600">
                        {ex.tooFast}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-amber-600">
                        {ex.tabSwitches}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold">
                        {ex.xpWithheld.toLocaleString()} XP
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ModerationAttemptsTab({
  onTriggerAction,
  onChanged,
}: {
  onTriggerAction: (a: PendingModAction) => void;
  onChanged: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState<"all" | "too_fast" | "tab_switches">("all");
  const [reviewStatus, setReviewStatus] = useState<"all" | AttemptReviewStatus>("all");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ["admin", "mod-attempts", reason, reviewStatus, search, page],
    queryFn: () =>
      unwrap(
        listModerationAttemptsFn({
          data: { reason, reviewStatus, search, page, pageSize: 20 },
        }),
      ),
  });
  const items = query.data?.items ?? [];
  const allSelected = items.length > 0 && items.every((i) => selectedIds.has(i.id));

  const handleReview = async (ids: string[], status: "reviewed" | "dismissed") => {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      const res = await unwrap(reviewModerationAttemptsFn({ data: { attemptIds: ids, status } }));
      setSelectedIds(new Set());
      await Promise.all([query.refetch(), onChanged()]);
      toast.success(
        `Marked ${res.updated} attempt(s) as ${status === "reviewed" ? "confirmed" : "pardoned"} in Postgres.`,
      );
    } catch (err) {
      toast.error(errorMessage(err, "Could not save review decision."));
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const res = await unwrap(exportModerationCsvFn({ data: { reason, reviewStatus, search } }));
      const url = URL.createObjectURL(new Blob([res.csv], { type: "text/csv;charset=utf-8;" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${res.rowCount} violation record(s) to CSV.`);
    } catch (err) {
      toast.error(errorMessage(err, "Export failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="admin-3d-card rounded-2xl">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-base">
              Server Withheld Exam Violations (Postgres-Persisted)
            </CardTitle>
            <CardDescription>
              Real exam attempts blocked by rushing or tab-switch proctoring. Review decisions sync
              across all staff devices.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={busy}
            onClick={() => void handleExport()}
          >
            <Download className="size-3.5" />
            Export Filtered CSV
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search student, email, or course…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8 h-9 text-xs"
            />
          </div>
          <Select
            value={reason}
            onValueChange={(v) => {
              setReason(v as typeof reason);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Reasons</SelectItem>
              <SelectItem value="too_fast">Too Fast</SelectItem>
              <SelectItem value="tab_switches">Tab Switches</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={reviewStatus}
            onValueChange={(v) => {
              setReviewStatus(v as typeof reviewStatus);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="auto">Needs Review</SelectItem>
              <SelectItem value="reviewed">Confirmed</SelectItem>
              <SelectItem value="dismissed">Pardoned</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
            <span className="font-semibold">{selectedIds.size} selected</span>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px]"
                disabled={busy}
                onClick={() => void handleReview([...selectedIds], "reviewed")}
              >
                Bulk Confirm
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px]"
                disabled={busy}
                onClick={() => void handleReview([...selectedIds], "dismissed")}
              >
                Bulk Pardon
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
                    checked={allSelected}
                    onCheckedChange={(checked) => {
                      const next = new Set(selectedIds);
                      for (const i of items) {
                        if (checked) next.add(i.id);
                        else next.delete(i.id);
                      }
                      setSelectedIds(next);
                    }}
                  />
                </TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Exam</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Score / XP</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.isPending ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Loading withheld exam attempts…
                  </TableCell>
                </TableRow>
              ) : query.isError ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-xs text-rose-600">
                    {errorMessage(query.error, "Could not load withheld exam attempts.")}
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    <CheckCircle2 className="mx-auto size-7 text-emerald-500 mb-2" />
                    No matching withheld exam attempts.
                  </TableCell>
                </TableRow>
              ) : (
                items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${row.studentName}`}
                        checked={selectedIds.has(row.id)}
                        onCheckedChange={(checked) => {
                          const next = new Set(selectedIds);
                          if (checked) next.add(row.id);
                          else next.delete(row.id);
                          setSelectedIds(next);
                        }}
                      />
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-semibold">{row.studentName}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {row.studentEmail}
                        {row.strikeCount > 0 ? ` · ${row.strikeCount} strike(s)` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs max-w-[240px]">
                      <div className="truncate font-medium">{row.exam}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {new Date(row.submittedAt).toLocaleString()}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] uppercase",
                          row.reason === "too_fast"
                            ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {row.reason === "too_fast" ? "Too Fast" : "Tab Switch"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      <div>{row.score}%</div>
                      <div className="text-[10px] text-rose-600">
                        {row.xpWithheld > 0 ? `-${row.xpWithheld} XP` : "Retake"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-[10px]",
                          row.reviewStatus === "reviewed" &&
                            "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                          row.reviewStatus === "dismissed" && "bg-slate-500/15 text-slate-600",
                          row.reviewStatus === "auto" &&
                            "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {row.reviewStatus === "reviewed"
                          ? "Confirmed"
                          : row.reviewStatus === "dismissed"
                            ? "Pardoned"
                            : "Review"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        {row.reviewStatus === "auto" ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              disabled={busy}
                              title="Confirm violation"
                              onClick={() => void handleReview([row.id], "reviewed")}
                            >
                              <Check className="size-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              disabled={busy}
                              title="Pardon violation"
                              onClick={() => void handleReview([row.id], "dismissed")}
                            >
                              <X className="size-3" />
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-[11px]"
                            disabled={busy}
                            title="Reopen for review"
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await unwrap(
                                  reopenOrRefundAttemptFn({
                                    data: { attemptId: row.id, mode: "reopen" },
                                  }),
                                );
                                await Promise.all([query.refetch(), onChanged()]);
                                toast.success("Attempt reopened for review.");
                              } catch (err) {
                                toast.error(errorMessage(err, "Could not reopen attempt."));
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            <RotateCcw className="size-3" />
                          </Button>
                        )}
                        {row.xpWithheld > 0 && row.reviewStatus !== "reviewed" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-[11px] text-emerald-700"
                            disabled={busy}
                            title="Pardon and refund withheld XP"
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const res = await unwrap(
                                  reopenOrRefundAttemptFn({
                                    data: { attemptId: row.id, mode: "refund_xp" },
                                  }),
                                );
                                await Promise.all([query.refetch(), onChanged()]);
                                toast.success(
                                  res.refundedXp > 0
                                    ? `Refunded +${res.refundedXp} XP to ${row.studentName}.`
                                    : "Pardoned (XP was already paid or refunded).",
                                );
                              } catch (err) {
                                toast.error(errorMessage(err, "Could not refund XP."));
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            +XP
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px] text-rose-700"
                          title="Minus Points (-XP)"
                          onClick={() =>
                            onTriggerAction({
                              userId: row.userId,
                              userName: row.studentName,
                              kind: "deduct_xp",
                              attemptId: row.id,
                            })
                          }
                        >
                          -XP
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            onTriggerAction({
                              userId: row.userId,
                              userName: row.studentName,
                              kind: "strike",
                              attemptId: row.id,
                            })
                          }
                        >
                          Strike
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {query.data && query.data.pageCount > 1 && (
          <div className="flex items-center justify-between pt-2 text-xs">
            <span className="text-muted-foreground">
              Page {query.data.page} of {query.data.pageCount} ({query.data.total} attempts)
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= query.data.pageCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ModerationOffendersTab({
  onTriggerAction,
}: {
  onTriggerAction: (a: PendingModAction) => void;
}) {
  const [search, setSearch] = useState("");
  const [studentQuery, setStudentQuery] = useState("");
  const [selectedOffenders, setSelectedOffenders] = useState<Set<string>>(new Set());
  const [msgTarget, setMsgTarget] = useState<{ id: string; name: string } | null>(null);
  const [msgBody, setMsgBody] = useState("");
  const [sending, setSending] = useState(false);

  const studentsLookupQuery = useQuery({
    queryKey: ["admin", "mod-students", studentQuery],
    queryFn: () =>
      unwrap(searchModerationStudentsFn({ data: { search: studentQuery, limit: 10 } })),
  });
  const offendersQuery = useQuery({
    queryKey: ["admin", "mod-offenders", search],
    queryFn: () => unwrap(listModerationOffendersFn({ data: { search, minIncidents: 1 } })),
  });
  const strikesQuery = useQuery({
    queryKey: ["admin", "mod-strikes"],
    queryFn: () => unwrap(listUserStrikesFn({ data: { onlyOpen: false } })),
  });

  const offenders = offendersQuery.data ?? [];
  const allOffSelected =
    offenders.length > 0 && offenders.every((o) => selectedOffenders.has(o.userId));
  const triggerBulk = (kind: ModerationActionKind) => {
    const ids = [...selectedOffenders];
    if (ids.length === 0) return;
    onTriggerAction({
      userId: ids[0],
      userIds: ids,
      userName: `${ids.length} students`,
      kind,
    });
  };

  const handleSendMessage = async () => {
    if (!msgTarget || !msgBody.trim()) return;
    setSending(true);
    try {
      await unwrap(
        adminMessageStudentFn({ data: { userId: msgTarget.id, message: msgBody.trim() } }),
      );
      setMsgBody("");
      setMsgTarget(null);
      toast.success(`Message delivered to ${msgTarget.name}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to send message."));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Direct Student Points (-XP/+XP) & Restrictions Manager ── */}
      <Card className="admin-3d-card rounded-2xl">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-base flex items-center gap-2">
                <Minus className="size-4 text-rose-500" />
                Points (-XP / +XP) &amp; Account Restrictions Manager
              </CardTitle>
              <CardDescription>
                Search any student in Postgres to deduct XP (minus points), refund/grant XP, freeze
                withdrawals, mute comments, ban paid exams, hide from leaderboard, or suspend.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                placeholder="Search any student or email…"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead className="text-right">XP Balance</TableHead>
                <TableHead>Active Restrictions</TableHead>
                <TableHead className="text-right">Management Methods</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {studentsLookupQuery.isPending ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-xs text-muted-foreground">
                    Searching students…
                  </TableCell>
                </TableRow>
              ) : studentsLookupQuery.isError ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-xs text-rose-600">
                    {errorMessage(studentsLookupQuery.error, "Could not search students.")}
                  </TableCell>
                </TableRow>
              ) : (studentsLookupQuery.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-xs text-muted-foreground">
                    No students matched that search.
                  </TableCell>
                </TableRow>
              ) : (
                (studentsLookupQuery.data ?? []).map((st) => {
                  const now = Date.now();
                  const frozen =
                    !!st.withdrawalFrozenUntil &&
                    new Date(st.withdrawalFrozenUntil).getTime() > now;
                  const muted =
                    !!st.commentMutedUntil && new Date(st.commentMutedUntil).getTime() > now;
                  const examBanned =
                    !!st.examBannedUntil && new Date(st.examBannedUntil).getTime() > now;
                  return (
                    <TableRow key={st.userId}>
                      <TableCell className="text-xs">
                        <div className="font-semibold">{st.name}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {st.email} · {st.activeStrikes}S / {st.warningCount}W
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        <div className="font-bold">{st.xpBalance.toLocaleString()} XP</div>
                        <div className="text-[10px] text-muted-foreground">
                          {st.withdrawableXp.toLocaleString()} withdrawable
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {st.status === "suspended" && (
                            <Badge variant="destructive" className="text-[9px]">
                              Suspended
                            </Badge>
                          )}
                          {frozen && (
                            <Badge
                              variant="outline"
                              className="text-[9px] border-amber-500/40 text-amber-700"
                            >
                              Payouts Frozen
                            </Badge>
                          )}
                          {muted && (
                            <Badge
                              variant="outline"
                              className="text-[9px] border-sky-500/40 text-sky-700"
                            >
                              Muted
                            </Badge>
                          )}
                          {examBanned && (
                            <Badge
                              variant="outline"
                              className="text-[9px] border-rose-500/40 text-rose-700"
                            >
                              Exam Ban
                            </Badge>
                          )}
                          {st.leaderboardExcluded && (
                            <Badge variant="secondary" className="text-[9px]">
                              LB Hidden
                            </Badge>
                          )}
                          {st.status !== "suspended" &&
                            !frozen &&
                            !muted &&
                            !examBanned &&
                            !st.leaderboardExcluded && (
                              <span className="text-[10px] text-muted-foreground">Clean</span>
                            )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] text-rose-700 gap-0.5"
                            onClick={() =>
                              onTriggerAction({
                                userId: st.userId,
                                userName: st.name,
                                kind: "deduct_xp",
                              })
                            }
                          >
                            <Minus className="size-3" />
                            XP
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] text-emerald-700 gap-0.5"
                            onClick={() =>
                              onTriggerAction({
                                userId: st.userId,
                                userName: st.name,
                                kind: "grant_xp",
                              })
                            }
                          >
                            <Plus className="size-3" />
                            XP
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[10px] gap-1"
                            onClick={() =>
                              onTriggerAction({
                                userId: st.userId,
                                userName: st.name,
                                kind: frozen ? "unfreeze_withdrawals" : "freeze_withdrawals",
                              })
                            }
                          >
                            <Lock className="size-3" />
                            {frozen ? "Unfreeze" : "Freeze $"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[10px] gap-1"
                            onClick={() =>
                              onTriggerAction({
                                userId: st.userId,
                                userName: st.name,
                                kind: muted ? "unmute_comments" : "mute_comments",
                              })
                            }
                          >
                            <VolumeX className="size-3" />
                            {muted ? "Unmute" : "Mute"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[10px]"
                            onClick={() =>
                              onTriggerAction({
                                userId: st.userId,
                                userName: st.name,
                                kind: examBanned ? "unban_exams" : "ban_exams",
                              })
                            }
                          >
                            {examBanned ? "Allow Exams" : "Ban Exams"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[10px]"
                            onClick={() =>
                              onTriggerAction({
                                userId: st.userId,
                                userName: st.name,
                                kind: st.leaderboardExcluded
                                  ? "show_leaderboard"
                                  : "hide_leaderboard",
                              })
                            }
                          >
                            {st.leaderboardExcluded ? "Show LB" : "Hide LB"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[10px]"
                            onClick={() =>
                              onTriggerAction({
                                userId: st.userId,
                                userName: st.name,
                                kind: st.status === "suspended" ? "unsuspend" : "suspend",
                              })
                            }
                          >
                            {st.status === "suspended" ? "Restore" : "Suspend"}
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

      <Card className="admin-3d-card rounded-2xl">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-base flex items-center gap-2">
                <UserX className="size-4 text-rose-500" />
                Repeat Offenders &amp; Bulk Enforcement
              </CardTitle>
              <CardDescription>
                Select multiple accounts for bulk minus points, strikes, freezes, mutes, exam bans,
                or suspensions.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                placeholder="Search offenders…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>

          {selectedOffenders.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs">
              <span className="font-semibold">{selectedOffenders.size} offender(s) selected</span>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-7 text-[11px]"
                  onClick={() => triggerBulk("deduct_xp")}
                >
                  Bulk -XP
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => triggerBulk("warning")}
                >
                  Bulk Warn
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => triggerBulk("strike")}
                >
                  Bulk Strike
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => triggerBulk("freeze_withdrawals")}
                >
                  Bulk Freeze $
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => triggerBulk("mute_comments")}
                >
                  Bulk Mute
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => triggerBulk("ban_exams")}
                >
                  Bulk Exam Ban
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => triggerBulk("resolve_strikes")}
                >
                  Bulk Clear
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] text-rose-700"
                  onClick={() => triggerBulk("suspend")}
                >
                  Bulk Suspend
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px]"
                  onClick={() => setSelectedOffenders(new Set())}
                >
                  Clear Selection
                </Button>
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <Checkbox
                    aria-label="Select all offenders"
                    checked={allOffSelected}
                    onCheckedChange={(checked) => {
                      const next = new Set(selectedOffenders);
                      for (const o of offenders) {
                        if (checked) next.add(o.userId);
                        else next.delete(o.userId);
                      }
                      setSelectedOffenders(next);
                    }}
                  />
                </TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Risk</TableHead>
                <TableHead className="text-right">Violations</TableHead>
                <TableHead className="text-right">Strikes</TableHead>
                <TableHead className="text-right">XP Withheld</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {offendersQuery.isPending ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                    Loading offender profiles…
                  </TableCell>
                </TableRow>
              ) : offendersQuery.isError ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-xs text-rose-600">
                    {errorMessage(offendersQuery.error, "Could not load offender profiles.")}
                  </TableCell>
                </TableRow>
              ) : offenders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                    No repeat offenders or suspended accounts found.
                  </TableCell>
                </TableRow>
              ) : (
                offenders.map((o) => (
                  <TableRow key={o.userId}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${o.name}`}
                        checked={selectedOffenders.has(o.userId)}
                        onCheckedChange={(checked) => {
                          const next = new Set(selectedOffenders);
                          if (checked) next.add(o.userId);
                          else next.delete(o.userId);
                          setSelectedOffenders(next);
                        }}
                      />
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-semibold flex items-center gap-1.5">
                        {o.name}
                        {o.status === "suspended" && (
                          <Badge variant="destructive" className="text-[9px]">
                            Suspended
                          </Badge>
                        )}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {o.email} · {o.university || "University not set"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-mono text-[10px]",
                          o.riskScore >= 8
                            ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        Score {o.riskScore}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {o.totalViolations} ({o.tooFastCount}R/{o.tabSwitchCount}T)
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {o.activeStrikes}S / {o.warningCount}W
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold">
                      {o.xpWithheld.toLocaleString()} XP
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px] text-rose-700"
                          onClick={() =>
                            onTriggerAction({
                              userId: o.userId,
                              userName: o.name,
                              kind: "deduct_xp",
                            })
                          }
                        >
                          -XP
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            onTriggerAction({ userId: o.userId, userName: o.name, kind: "warning" })
                          }
                        >
                          Warn
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            onTriggerAction({ userId: o.userId, userName: o.name, kind: "strike" })
                          }
                        >
                          Strike
                        </Button>
                        {o.activeStrikes + o.warningCount > 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() =>
                              onTriggerAction({
                                userId: o.userId,
                                userName: o.name,
                                kind: "resolve_strikes",
                              })
                            }
                          >
                            Clear
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2"
                          onClick={() => setMsgTarget({ id: o.userId, name: o.name })}
                          title="Send notification"
                        >
                          <Mail className="size-3.5" />
                        </Button>
                        {o.status === "suspended" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] text-emerald-700"
                            onClick={() =>
                              onTriggerAction({
                                userId: o.userId,
                                userName: o.name,
                                kind: "unsuspend",
                              })
                            }
                          >
                            <UserCheck className="size-3 mr-1" />
                            Restore
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] text-rose-700"
                            onClick={() =>
                              onTriggerAction({
                                userId: o.userId,
                                userName: o.name,
                                kind: "suspend",
                              })
                            }
                          >
                            <Ban className="size-3 mr-1" />
                            Suspend
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="admin-3d-card rounded-2xl">
        <CardHeader>
          <CardTitle className="font-serif text-base">Recent Strikes &amp; Warnings Log</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {(strikesQuery.data ?? []).length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No formal warnings, strikes, or suspensions issued yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(strikesQuery.data ?? []).slice(0, 30).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="text-[11px] font-mono whitespace-nowrap">
                      {new Date(s.createdAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-xs font-medium">{s.userName}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {s.severity}
                        {s.xpClawback > 0 ? ` (-${s.xpClawback} XP)` : ""}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{s.reason}</TableCell>
                    <TableCell className="text-xs">{s.resolvedAt ? "Resolved" : "Open"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!msgTarget} onOpenChange={(open) => !open && setMsgTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Message {msgTarget?.name}</DialogTitle>
            <DialogDescription>Sent directly to their in-app notification bell.</DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            value={msgBody}
            onChange={(e) => setMsgBody(e.target.value)}
            placeholder="Write a clear message…"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setMsgTarget(null)}>
              Cancel
            </Button>
            <Button disabled={sending || !msgBody.trim()} onClick={() => void handleSendMessage()}>
              {sending ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function ModerationSyndicateTab({
  onTriggerAction,
}: {
  onTriggerAction: (a: PendingModAction) => void;
}) {
  const [minAccounts, setMinAccounts] = useState("2");
  const query = useQuery({
    queryKey: ["admin", "mod-syndicates", minAccounts],
    queryFn: () =>
      unwrap(
        listSyndicateAlertsFn({ data: { minAccounts: Math.max(2, Number(minAccounts) || 2) } }),
      ),
  });

  return (
    <Card className="admin-3d-card rounded-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <Building2 className="size-4 text-rose-500" />
              Recycled Bank / USDT Syndicate Fraud Radar
            </CardTitle>
            <CardDescription>
              Live Postgres scan detecting multiple student accounts withdrawing to the exact same
              bank account number or Binance UID.
            </CardDescription>
          </div>
          <Select value={minAccounts} onValueChange={setMinAccounts}>
            <SelectTrigger className="h-8 w-40 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2">2+ linked accounts</SelectItem>
              <SelectItem value="3">3+ linked accounts</SelectItem>
              <SelectItem value="5">5+ linked accounts</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isPending ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            Scanning withdrawals table…
          </p>
        ) : query.isError ? (
          <p className="py-10 text-center text-xs text-rose-600">
            {errorMessage(query.error, "Could not scan syndicate alerts.")}
          </p>
        ) : (query.data ?? []).length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            <CheckCircle2 className="mx-auto size-7 text-emerald-500 mb-2" />
            No shared payout destinations found at {minAccounts}+ accounts.
          </div>
        ) : (
          (query.data ?? []).map((alert) => (
            <div
              key={`${alert.kind}:${alert.destination}`}
              className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="destructive" className="text-[10px] uppercase">
                    <AlertTriangle className="size-2.5 mr-1" />
                    {alert.accountCount} Accounts
                  </Badge>
                  <span className="font-mono text-xs font-bold">{alert.destination}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {alert.provider}
                  </Badge>
                </div>
                <span className="text-xs font-mono font-semibold">
                  {alert.totalEtb.toLocaleString()} ETB across {alert.payoutCount} payout(s)
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {alert.accounts.map((acc) => (
                  <div
                    key={acc.userId}
                    className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{acc.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {acc.email} · {acc.totalEtb.toLocaleString()} ETB ({acc.status})
                      </p>
                    </div>
                    {acc.status === "suspended" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[10px]"
                        onClick={() =>
                          onTriggerAction({
                            userId: acc.userId,
                            userName: acc.name,
                            kind: "unsuspend",
                          })
                        }
                      >
                        Restore
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[10px] text-rose-700"
                        onClick={() =>
                          onTriggerAction({
                            userId: acc.userId,
                            userName: acc.name,
                            kind: "suspend",
                          })
                        }
                      >
                        Suspend
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export function ModerationReportsTab({ onChanged }: { onChanged: () => Promise<void> }) {
  const [status, setStatus] = useState<"all" | ReportStatus>("open");
  const [entityType, setEntityType] = useState<"all" | "article" | "comment" | "exam">("all");
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["admin", "mod-reports", status, entityType, page],
    queryFn: () =>
      unwrap(
        listReportsFn({
          data: {
            status: status === "all" ? undefined : status,
            entityType: entityType === "all" ? undefined : entityType,
            page,
            pageSize: 20,
          },
        }),
      ),
  });

  const handleResolve = async (id: string, next: ReportStatus) => {
    try {
      await unwrap(resolveReportFn({ data: { id, status: next } }));
      await Promise.all([query.refetch(), onChanged()]);
      toast.success(`Report marked ${next}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not update report."));
    }
  };

  return (
    <Card className="admin-3d-card rounded-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <Flag className="size-4 text-rose-500" />
              Community Reports Queue (Live Postgres)
            </CardTitle>
            <CardDescription>
              Student-submitted reports on articles, comments, and past exam papers.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v as typeof status);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-32 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="reviewing">Reviewing</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="dismissed">Dismissed</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={entityType}
              onValueChange={(v) => {
                setEntityType(v as typeof entityType);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-32 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="article">Articles</SelectItem>
                <SelectItem value="comment">Comments</SelectItem>
                <SelectItem value="exam">Past Exams</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Target</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Reporter</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isPending ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  Loading reports…
                </TableCell>
              </TableRow>
            ) : query.isError ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-rose-600">
                  {errorMessage(query.error, "Could not load reports.")}
                </TableCell>
              </TableRow>
            ) : (query.data?.items ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  No reports match this filter.
                </TableCell>
              </TableRow>
            ) : (
              (query.data?.items ?? []).map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs max-w-[260px]">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {r.entityType}
                      </Badge>
                      {r.entityLink ? (
                        <a
                          href={r.entityLink}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate hover:underline font-medium inline-flex items-center gap-1"
                        >
                          {r.entityTitle || r.entityId}
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="truncate font-medium">{r.entityTitle || r.entityId}</span>
                      )}
                    </div>
                    {r.details && (
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                        {r.details}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-xs capitalize">{r.reason}</TableCell>
                  <TableCell className="text-xs">{r.reporter ?? "Deleted user"}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="text-[10px] uppercase">
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {r.status === "open" || r.status === "reviewing" ? (
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void handleResolve(r.id, "resolved")}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void handleResolve(r.id, "dismissed")}
                        >
                          Dismiss
                        </Button>
                      </div>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {query.data && query.data.pageCount > 1 && (
          <div className="flex items-center justify-between pt-4 text-xs">
            <span className="text-muted-foreground">
              Page {query.data.page} of {query.data.pageCount} ({query.data.total} reports)
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= query.data.pageCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ModerationCommentsTab({ onChanged }: { onChanged: () => Promise<void> }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["admin", "mod-comments", status, search, page],
    queryFn: () =>
      unwrap(
        listCommentsAdminFn({
          data: {
            status: status === "all" ? undefined : status,
            q: search || undefined,
            page,
            pageSize: 20,
          },
        }),
      ),
  });

  const handleModerate = async (id: string, action: "approve" | "hide" | "spam") => {
    try {
      await unwrap(moderateCommentFn({ data: { id, action } }));
      await Promise.all([
        query.refetch(),
        onChanged(),
        queryClient.invalidateQueries({ queryKey: ["admin", "mod-audit"] }),
      ]);
      toast.success(
        `Comment ${action === "approve" ? "approved" : action === "hide" ? "hidden" : "marked as spam"}.`,
      );
    } catch (err) {
      toast.error(errorMessage(err, "Could not moderate comment."));
    }
  };

  return (
    <Card className="admin-3d-card rounded-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <MessageSquare className="size-4 text-sky-500" />
              Comments Moderation Queue (Live Postgres)
            </CardTitle>
            <CardDescription>
              Approve, hide, or mark spam across all blog articles and study discussions.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Search comment or author…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-8 w-52 text-xs"
            />
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-32 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="visible">Visible</SelectItem>
                <SelectItem value="hidden">Hidden</SelectItem>
                <SelectItem value="spam">Spam</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Author</TableHead>
              <TableHead>Comment</TableHead>
              <TableHead>Article</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isPending ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  Loading comments…
                </TableCell>
              </TableRow>
            ) : query.isError ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-rose-600">
                  {errorMessage(query.error, "Could not load comments.")}
                </TableCell>
              </TableRow>
            ) : (query.data?.items ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  No comments match this filter.
                </TableCell>
              </TableRow>
            ) : (
              (query.data?.items ?? []).map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="text-xs">
                    <div className="font-semibold">{c.author}</div>
                    <div className="text-[10px] text-muted-foreground">{c.authorEmail}</div>
                  </TableCell>
                  <TableCell className="text-xs max-w-[300px]">
                    <p className="line-clamp-2">{c.body}</p>
                    {c.reports > 0 && (
                      <Badge variant="destructive" className="text-[9px] mt-1">
                        {c.reports} open report(s)
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs max-w-[180px] truncate">{c.articleTitle}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {c.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {c.status !== "visible" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void handleModerate(c.id, "approve")}
                        >
                          Approve
                        </Button>
                      )}
                      {c.status !== "hidden" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void handleModerate(c.id, "hide")}
                        >
                          Hide
                        </Button>
                      )}
                      {c.status !== "spam" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px] text-rose-600"
                          onClick={() => void handleModerate(c.id, "spam")}
                        >
                          Spam
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {query.data && query.data.pageCount > 1 && (
          <div className="flex items-center justify-between pt-4 text-xs">
            <span className="text-muted-foreground">
              Page {query.data.page} of {query.data.pageCount} ({query.data.total} comments)
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= query.data.pageCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ModerationAuditTab() {
  const [action, setAction] = useState<"all" | "moderation" | "report" | "comment" | "xp">("all");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ["admin", "mod-audit", action, page],
    queryFn: () => unwrap(listModerationAuditFn({ data: { action, page, pageSize: 20 } })),
  });
  const data = query.data;

  return (
    <Card className="admin-3d-card rounded-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <History className="size-4 text-sky-500" />
              Moderation &amp; Integrity Audit Trail
            </CardTitle>
            <CardDescription>
              Append-only Postgres history of rule changes, lockdowns, strikes, suspensions, report
              resolutions, and comment actions.
            </CardDescription>
          </div>
          <Select
            value={action}
            onValueChange={(v) => {
              setAction(v as typeof action);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-40 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Moderation Events</SelectItem>
              <SelectItem value="report">Report Actions</SelectItem>
              <SelectItem value="comment">Comment Actions</SelectItem>
              <SelectItem value="xp">XP Adjustments</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isPending ? (
          <p className="py-10 text-center text-xs text-muted-foreground">Loading audit trail…</p>
        ) : query.isError ? (
          <p className="py-10 text-center text-xs text-rose-600">
            {errorMessage(query.error, "Could not load audit trail.")}
          </p>
        ) : (data?.items.length ?? 0) === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            No audit events recorded for this filter yet.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Summary</TableHead>
                    <TableHead className="text-right">Meta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((item) => {
                    const open = expandedId === item.id;
                    return (
                      <Fragment key={item.id}>
                        <TableRow>
                          <TableCell className="text-[11px] font-mono whitespace-nowrap">
                            {new Date(item.createdAt).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs max-w-[160px] truncate">
                            {item.actorLabel}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {item.action}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">{item.summary}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2"
                              onClick={() => setExpandedId(open ? null : item.id)}
                            >
                              {open ? (
                                <ChevronUp className="size-3.5" />
                              ) : (
                                <ChevronDown className="size-3.5" />
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                        {open && (
                          <TableRow>
                            <TableCell colSpan={5} className="bg-muted/30">
                              <pre className="text-[10px] font-mono whitespace-pre-wrap">
                                {item.metadataJson}
                              </pre>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            {data && data.pageCount > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs">
                <span className="text-muted-foreground">
                  Page {data.page} of {data.pageCount} ({data.total} entries)
                </span>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft className="size-3.5" />
                    Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= data.pageCount}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
