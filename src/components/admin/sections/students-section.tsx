/**
 * Students Directory & Category Management Hub (`/admin?section=students`).
 * 100% Postgres-backed via `adminStudentsDirectoryFn` (zero localStorage).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  Ban,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Crown,
  Download,
  Eye,
  EyeOff,
  FlaskConical,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  Megaphone,
  Minus,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserCog,
  UserMinus,
  Users,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import {
  ModerationActionDialog,
  type PendingModAction,
} from "@/components/admin/sections/moderation-panels";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { adminMessageStudentFn } from "@/lib/api/admin-stats.functions";
import { adminUpdateUserFn } from "@/lib/api/auth.functions";
import { sendBroadcastFn } from "@/lib/api/broadcasts.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  adminBulkLeaderboardUsersFn,
  adminLeaderboardStudentDetailFn,
  adminToggleLeaderboardUserFn,
} from "@/lib/api/leaderboard.functions";
import { issueModerationActionFn } from "@/lib/api/moderation.functions";
import {
  adminStudentsDirectoryFn,
  exportStudentsDirectoryCsvFn,
} from "@/lib/api/students-admin.functions";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/platform/constants";
import type {
  StudentCategory,
  StudentDirectoryRow,
  StudentSortKey,
  StudentXpTier,
} from "@/lib/students-directory-types";
import { cn } from "@/lib/utils";

type CategoryGroup = {
  label: string;
  items: { key: StudentCategory; label: string; tone?: "emerald" | "amber" | "rose" | "sky" }[];
};

const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    label: "Lifecycle",
    items: [
      { key: "all", label: "All" },
      { key: "active", label: "Active", tone: "emerald" },
      { key: "new_7d", label: "New (7d)", tone: "sky" },
      { key: "suspended", label: "Suspended", tone: "rose" },
    ],
  },
  {
    label: "Learning & Rewards",
    items: [
      { key: "top_earners", label: "Top Earners (500+)" },
      { key: "cashout_ready", label: "Cash-Out Ready", tone: "emerald" },
      { key: "exam_takers", label: "Exam Takers" },
      { key: "readers", label: "Active Readers" },
      { key: "zero_xp", label: "Zero XP" },
    ],
  },
  {
    label: "Trust & Roles",
    items: [
      { key: "verified", label: "Verified" },
      { key: "unverified", label: "Unverified" },
      { key: "premium", label: "Premium", tone: "amber" },
      { key: "staff", label: "Staff" },
      { key: "missing_profile", label: "Missing Profile" },
      { key: "test_accounts", label: "Test Accounts" },
    ],
  },
  {
    label: "Moderation",
    items: [
      { key: "restricted", label: "Restricted", tone: "amber" },
      { key: "flagged", label: "Flagged / Strikes", tone: "rose" },
      { key: "leaderboard_hidden", label: "LB Hidden" },
    ],
  },
];

const avatarTones = [
  "bg-[#0b1f3f]/8 text-[#0b1f3f] dark:bg-slate-800 dark:text-slate-200",
  "bg-orange-500/12 text-[#c2410c] dark:bg-orange-500/20 dark:text-orange-300",
  "bg-[#132b54]/10 text-[#132b54] dark:bg-slate-700 dark:text-slate-100",
  "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
];

const EXPRESS_XP_PRESETS = [
  { label: "100", value: 100 },
  { label: "1k", value: 1_000 },
  { label: "5k", value: 5_000 },
  { label: "25k", value: 25_000 },
  { label: "100k", value: 100_000 },
  { label: "500k", value: 500_000 },
  { label: "750k", value: 750_000 },
];
const MAX_BONUS_XP = 5_000_000;
const MAX_WITHDRAWABLE_GRANT_XP = 50_000;
const EXPRESS_REASONS_PLUS = ["Bonus reward", "Frame test credit", "Exam refund", "Prize credit"];
const EXPRESS_REASONS_MINUS = ["Integrity penalty", "Duplicate clawback", "Manual correction"];

function initials(name: string) {
  return (
    name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "ST"
  );
}

function fmtReading(seconds: number) {
  if (seconds <= 0) return "0m";
  if (seconds < 60) return "<1m";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function isActiveFuture(iso: string | null) {
  return Boolean(iso && new Date(iso).getTime() > Date.now());
}

/** Express inline controls rendered inside the live Student Profile Sheet. */
function StudentExpressDrawer({
  student,
  busy,
  onRefresh,
  onGrantPremium,
  onToggleLbFlag,
  onOpenModAction,
  onOpenMessage,
}: {
  student: StudentDirectoryRow;
  busy: boolean;
  onRefresh: () => Promise<void>;
  onGrantPremium: (userId: string, days: number | null) => Promise<void>;
  onToggleLbFlag: (
    userId: string,
    action: "exclude" | "include" | "mark_test" | "unmark_test",
  ) => Promise<void>;
  onOpenModAction: (action: PendingModAction) => void;
  onOpenMessage: (userId: string, label: string) => void;
}) {
  const [drawerTab, setDrawerTab] = useState<"xp" | "profile" | "safety">("xp");
  const [xpMode, setXpMode] = useState<"grant_xp" | "deduct_xp">("grant_xp");
  const [xpAmount, setXpAmount] = useState("100");
  const [xpReason, setXpReason] = useState("Bonus reward");
  const [xpWithdrawable, setXpWithdrawable] = useState(false);
  const [savingXp, setSavingXp] = useState(false);
  const [roleDraft, setRoleDraft] = useState<Role>(student.role as Role);
  const [savingRole, setSavingRole] = useState(false);

  useEffect(() => {
    setRoleDraft(student.role as Role);
  }, [student.id, student.role]);

  useEffect(() => {
    setXpReason(xpMode === "grant_xp" ? "Bonus reward" : "Integrity penalty");
  }, [xpMode]);

  const detailQuery = useQuery({
    queryKey: ["admin", "student-xp-detail", student.id],
    queryFn: () =>
      unwrap(adminLeaderboardStudentDetailFn({ data: { userId: student.id, period: "yearly" } })),
    staleTime: 15_000,
  });

  const parsedXp = Math.max(0, Math.round(Number(xpAmount.replace(/[^0-9]/g, "")) || 0));
  const exceedsBonusCap = parsedXp > MAX_BONUS_XP;
  const exceedsWithdrawableCap =
    xpMode === "grant_xp" && xpWithdrawable && parsedXp > MAX_WITHDRAWABLE_GRANT_XP;
  const projectedBalance =
    xpMode === "grant_xp"
      ? student.xpBalance + Math.min(MAX_BONUS_XP, parsedXp)
      : Math.max(0, student.xpBalance - Math.min(MAX_BONUS_XP, parsedXp));

  const handleApplyExpressXp = async () => {
    if (parsedXp <= 0) {
      toast.error("Enter a positive XP amount.");
      return;
    }
    if (exceedsBonusCap) {
      toast.error(`Maximum single adjustment is ${MAX_BONUS_XP.toLocaleString()} XP.`);
      return;
    }
    if (exceedsWithdrawableCap) {
      toast.error(
        `Withdrawable grants are capped at ${MAX_WITHDRAWABLE_GRANT_XP.toLocaleString()} XP. Uncheck withdrawable for bonus XP.`,
      );
      return;
    }
    if (xpReason.trim().length < 3) {
      toast.error("Enter a short reason (at least 3 characters).");
      return;
    }
    setSavingXp(true);
    try {
      const res = await unwrap(
        issueModerationActionFn({
          data: {
            userId: student.id,
            kind: xpMode,
            amountXp: parsedXp,
            reason: xpReason.trim(),
            clampToZero: true,
            withdrawable: xpMode === "grant_xp" ? xpWithdrawable : false,
          },
        }),
      );
      toast.success(
        `${res.xpApplied > 0 ? "+" : ""}${res.xpApplied.toLocaleString()} XP applied to ${student.name}`,
        { description: `New balance: ${res.balance.toLocaleString()} XP` },
      );
      await Promise.all([onRefresh(), detailQuery.refetch()]);
    } catch (err) {
      toast.error(errorMessage(err, "Could not adjust XP."));
    } finally {
      setSavingXp(false);
    }
  };

  const handleSaveRole = async () => {
    if (roleDraft === student.role) return;
    setSavingRole(true);
    try {
      await unwrap(adminUpdateUserFn({ data: { userId: student.id, role: roleDraft } }));
      toast.success(`Role updated to ${ROLE_LABELS[roleDraft]?.en ?? roleDraft}.`);
      await onRefresh();
    } catch (err) {
      toast.error(errorMessage(err, "Could not update role."));
      setRoleDraft(student.role as Role);
    } finally {
      setSavingRole(false);
    }
  };

  const frozen = isActiveFuture(student.withdrawalFrozenUntil);
  const muted = isActiveFuture(student.commentMutedUntil);
  const examBanned = isActiveFuture(student.examBannedUntil);
  const premium = isActiveFuture(student.premiumUntil);

  return (
    <div className="space-y-4">
      {/* Executive Deep Navy Header */}
      <div className="relative -mx-6 -mt-6 bg-gradient-to-br from-[#0b1f3f] via-[#132b54] to-[#0b1f3f] px-6 pb-5 pt-6 text-white border-b border-white/10">
        <SheetClose
          aria-label="Close student drawer"
          className="absolute right-4 top-4 grid size-8 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 cursor-pointer"
        >
          <X className="size-4" />
        </SheetClose>
        <SheetHeader className="text-left space-y-2 pr-8">
          <div className="flex items-center gap-3">
            <Avatar className="size-11 border-2 border-orange-400/50 shadow-md">
              <AvatarFallback className="bg-orange-500/20 text-orange-200 font-bold text-sm">
                {initials(student.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <SheetTitle className="font-serif text-lg text-white flex items-center gap-1.5 truncate">
                <span className="truncate">{student.name}</span>
                {premium && <Crown className="size-4 text-amber-400 shrink-0" />}
              </SheetTitle>
              <SheetDescription className="font-mono text-[11px] text-slate-300 truncate">
                {student.email}
              </SheetDescription>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <Badge className="bg-white/10 text-white border border-white/20 text-[10px] uppercase">
              {ROLE_LABELS[student.role as keyof typeof ROLE_LABELS]?.en ?? student.role}
            </Badge>
            <Badge
              className={cn(
                "text-[10px] uppercase border",
                student.status === "suspended"
                  ? "bg-rose-500/25 text-rose-100 border-rose-400/50"
                  : "bg-emerald-500/20 text-emerald-100 border-emerald-400/40",
              )}
            >
              {student.status}
            </Badge>
            {student.emailVerified && (
              <Badge className="bg-sky-500/20 text-sky-100 border border-sky-400/35 text-[10px]">
                Verified
              </Badge>
            )}
            {student.isTest && (
              <Badge className="bg-amber-500/20 text-amber-100 border border-amber-400/40 text-[10px]">
                Test
              </Badge>
            )}
            {student.leaderboardExcluded && (
              <Badge className="bg-slate-500/30 text-slate-200 border border-white/20 text-[10px]">
                LB Hidden
              </Badge>
            )}
          </div>
        </SheetHeader>
      </div>

      {/* Live Telemetry Summary Grid */}
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
            <Coins className="size-3 text-[#ea580c]" /> XP Balance
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums">
            {student.xpBalance.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground tabular-nums">
            {student.withdrawableXp.toLocaleString()} withdrawable
          </div>
        </div>
        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
            <Award className="size-3" /> Exams
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums">
            {student.passedExamCount}/{student.examCount}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {student.withheldExamCount} withheld
          </div>
        </div>
        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
            <Clock className="size-3" /> Reading
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums">
            {fmtReading(student.readingSeconds)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {student.referralCount} referral(s)
          </div>
        </div>
        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
            <Wallet className="size-3" /> Payouts
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums">
            {student.payoutTotalEtb.toLocaleString()} ETB
          </div>
          <div className="text-[10px] text-muted-foreground">
            {student.activeStrikes}S / {student.warningCount}W
          </div>
        </div>
      </div>

      {/* Active Restriction Alert Strip */}
      {(frozen || muted || examBanned) && (
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
          {frozen && <span>• Payouts frozen</span>}
          {muted && <span>• Comments muted</span>}
          {examBanned && <span>• Paid exams restricted</span>}
        </div>
      )}

      {/* Segmented Executive Drawer Tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/40 p-1">
        {(
          [
            { id: "xp", label: "XP & Adjust" },
            { id: "profile", label: "Profile & Role" },
            { id: "safety", label: "Flags & Safety" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDrawerTab(tab.id)}
            className={cn(
              "rounded-lg py-1.5 text-[11px] font-bold transition cursor-pointer",
              drawerTab === tab.id
                ? "bg-[#0b1f3f] text-white shadow-xs dark:bg-[#ea580c]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── TAB 1: XP & Adjust ── */}
      {drawerTab === "xp" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-orange-500/30 bg-orange-500/[0.04] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Coins className="size-3.5 text-[#ea580c]" />
                Adjust XP Points
              </p>
              <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
                {student.xpBalance.toLocaleString()} →{" "}
                <strong
                  className={
                    xpMode === "grant_xp"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }
                >
                  {projectedBalance.toLocaleString()}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setXpMode("grant_xp")}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-bold transition cursor-pointer",
                  xpMode === "grant_xp"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-card text-foreground/75 hover:border-emerald-500/50",
                )}
              >
                <Plus className="size-3.5" /> Add +XP
              </button>
              <button
                type="button"
                onClick={() => setXpMode("deduct_xp")}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-bold transition cursor-pointer",
                  xpMode === "deduct_xp"
                    ? "border-rose-600 bg-rose-600 text-white"
                    : "border-border bg-card text-foreground/75 hover:border-rose-500/50",
                )}
              >
                <Minus className="size-3.5" /> Minus -XP
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {EXPRESS_XP_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setXpAmount(String(preset.value));
                    if (preset.value > MAX_WITHDRAWABLE_GRANT_XP) setXpWithdrawable(false);
                  }}
                  className={cn(
                    "rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold transition cursor-pointer",
                    parsedXp === preset.value
                      ? "border-[#0b1f3f] bg-[#0b1f3f] text-white dark:border-[#ea580c] dark:bg-[#ea580c]"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {xpMode === "grant_xp" ? `+${preset.label}` : `-${preset.label}`}
                </button>
              ))}
            </div>

            <div className="grid gap-2">
              <Input
                inputMode="numeric"
                value={xpAmount}
                onChange={(e) => {
                  const next = e.target.value.replace(/[^0-9]/g, "");
                  setXpAmount(next);
                  if (Number(next) > MAX_WITHDRAWABLE_GRANT_XP) setXpWithdrawable(false);
                }}
                placeholder="e.g. 500000"
                aria-label="XP points amount"
                className="h-9 bg-card font-mono text-sm font-bold tabular-nums"
              />
              {exceedsBonusCap && (
                <p className="text-[10px] font-semibold text-rose-600">
                  Max single adjustment is {MAX_BONUS_XP.toLocaleString()} XP.
                </p>
              )}
              <div className="flex flex-wrap gap-1">
                {(xpMode === "grant_xp" ? EXPRESS_REASONS_PLUS : EXPRESS_REASONS_MINUS).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setXpReason(r)}
                    className={cn(
                      "rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer",
                      xpReason === r
                        ? "border-[#ea580c] bg-[#ea580c]/15 text-[#c2410c] dark:text-orange-300"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <Input
                value={xpReason}
                onChange={(e) => setXpReason(e.target.value)}
                placeholder="Reason (recorded in audit & student bell)"
                aria-label="XP adjustment reason"
                className="h-8 bg-card text-xs"
              />
              {xpMode === "grant_xp" && (
                <label className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer">
                  <Checkbox
                    checked={xpWithdrawable}
                    disabled={parsedXp > MAX_WITHDRAWABLE_GRANT_XP}
                    onCheckedChange={(v) => setXpWithdrawable(Boolean(v))}
                  />
                  Count toward cash withdrawals (off = bonus XP, up to 5M)
                </label>
              )}
              <Button
                size="sm"
                disabled={
                  savingXp ||
                  parsedXp <= 0 ||
                  exceedsBonusCap ||
                  exceedsWithdrawableCap ||
                  xpReason.trim().length < 3
                }
                onClick={() => void handleApplyExpressXp()}
                className={cn(
                  "h-9 w-full gap-1.5 font-bold text-xs cursor-pointer",
                  xpMode === "grant_xp"
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-rose-600 hover:bg-rose-700 text-white",
                )}
              >
                {savingXp ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                {savingXp
                  ? "Applying…"
                  : xpMode === "grant_xp"
                    ? `Add +${parsedXp.toLocaleString()} XP`
                    : `Minus -${parsedXp.toLocaleString()} XP`}
              </Button>
            </div>
          </div>

          {detailQuery.data && detailQuery.data.reasons.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  XP Ledger Breakdown (Yearly)
                </p>
                {detailQuery.data.rank !== null && (
                  <Badge variant="outline" className="text-[10px] font-mono">
                    Rank #{detailQuery.data.rank}
                  </Badge>
                )}
              </div>
              <div className="space-y-1.5 text-xs">
                {detailQuery.data.reasons.map((row) => (
                  <div
                    key={row.reason}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/25 px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-foreground">{row.label}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">
                        ({row.events}×{row.counted ? "" : " · excl."})
                      </span>
                    </div>
                    <span
                      className={cn(
                        "font-mono font-bold tabular-nums shrink-0",
                        row.netXp >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400",
                      )}
                    >
                      {row.netXp >= 0 ? "+" : ""}
                      {row.netXp.toLocaleString()} XP
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: Profile & Role ── */}
      {drawerTab === "profile" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-1.5 text-xs">
            <p>
              <strong className="text-muted-foreground">University:</strong>{" "}
              {student.university || "Not set"}
            </p>
            <p>
              <strong className="text-muted-foreground">Department:</strong>{" "}
              {student.program || "Not set"}
            </p>
            <p>
              <strong className="text-muted-foreground">Joined:</strong>{" "}
              {new Date(student.createdAt).toLocaleString()}
            </p>
            <p>
              <strong className="text-muted-foreground">Last login:</strong>{" "}
              {student.lastLoginAt ? new Date(student.lastLoginAt).toLocaleString() : "Never"}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <UserCog className="size-3.5" /> Account Role
            </p>
            <div className="flex items-center gap-2">
              <Select value={roleDraft} onValueChange={(v) => setRoleDraft(v as Role)}>
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r} className="text-xs">
                      {ROLE_LABELS[r].en}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="outline"
                disabled={savingRole || roleDraft === student.role}
                onClick={() => void handleSaveRole()}
                className="h-9 px-3 text-xs font-semibold cursor-pointer"
              >
                {savingRole ? "Saving…" : "Save Role"}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Crown className="size-3.5 text-amber-500" /> Premium Membership
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                onClick={() => void onGrantPremium(student.id, 7)}
              >
                +7d Pro
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                onClick={() => void onGrantPremium(student.id, 30)}
              >
                +30d Pro
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                onClick={() => void onGrantPremium(student.id, 90)}
              >
                +90d Pro
              </Button>
              {premium && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  className="h-8 px-2.5 text-xs text-rose-600 cursor-pointer"
                  onClick={() => void onGrantPremium(student.id, null)}
                >
                  Remove Pro
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t">
            <Button
              size="sm"
              variant="outline"
              className="h-9 gap-1.5 text-xs cursor-pointer"
              onClick={() => onOpenMessage(student.id, student.name)}
            >
              <Mail className="size-3.5" /> Message
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-9 gap-1.5 text-xs cursor-pointer"
              disabled={busy}
              onClick={() =>
                void onToggleLbFlag(student.id, student.isTest ? "unmark_test" : "mark_test")
              }
            >
              <FlaskConical className="size-3.5" />
              {student.isTest ? "Unmark Test" : "Mark Test"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="col-span-2 h-9 gap-1.5 text-xs cursor-pointer"
              disabled={busy}
              onClick={() =>
                void onToggleLbFlag(student.id, student.leaderboardExcluded ? "include" : "exclude")
              }
            >
              {student.leaderboardExcluded ? (
                <>
                  <Eye className="size-3.5" /> Restore to Public Leaderboard
                </>
              ) : (
                <>
                  <EyeOff className="size-3.5" /> Hide from Public Leaderboard
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* ── TAB 3: Flags & Safety ── */}
      {drawerTab === "safety" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-xs cursor-pointer"
              onClick={() =>
                onOpenModAction({
                  userId: student.id,
                  userName: student.name,
                  kind: frozen ? "unfreeze_withdrawals" : "freeze_withdrawals",
                })
              }
            >
              {frozen ? "Unfreeze $" : "Freeze $"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-xs cursor-pointer"
              onClick={() =>
                onOpenModAction({
                  userId: student.id,
                  userName: student.name,
                  kind: muted ? "unmute_comments" : "mute_comments",
                })
              }
            >
              {muted ? "Unmute" : "Mute"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-xs cursor-pointer"
              onClick={() =>
                onOpenModAction({
                  userId: student.id,
                  userName: student.name,
                  kind: examBanned ? "unban_exams" : "ban_exams",
                })
              }
            >
              {examBanned ? "Allow Exams" : "Ban Exams"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-xs cursor-pointer"
              onClick={() =>
                onOpenModAction({
                  userId: student.id,
                  userName: student.name,
                  kind: "warning",
                })
              }
            >
              Issue Warning
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="col-span-2 h-9 text-xs cursor-pointer"
              onClick={() =>
                onOpenModAction({
                  userId: student.id,
                  userName: student.name,
                  kind: student.activeStrikes > 0 ? "resolve_strikes" : "strike",
                  currentXp: student.xpBalance,
                })
              }
            >
              {student.activeStrikes > 0
                ? `Clear Active Strikes (${student.activeStrikes})`
                : "Issue Formal Strike"}
            </Button>
            <Button
              size="sm"
              className="col-span-2 h-9 text-xs font-bold cursor-pointer"
              variant={student.status === "suspended" ? "outline" : "destructive"}
              onClick={() =>
                onOpenModAction({
                  userId: student.id,
                  userName: student.name,
                  kind: student.status === "suspended" ? "unsuspend" : "suspend",
                })
              }
            >
              {student.status === "suspended" ? "Reactivate Account" : "Suspend Account"}
            </Button>
          </div>

          {detailQuery.data && detailQuery.data.withheldExams.length > 0 && (
            <div className="space-y-2 border-t pt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Withheld Exams ({detailQuery.data.withheldExams.length})
              </p>
              <div className="space-y-1.5 text-xs">
                {detailQuery.data.withheldExams.slice(0, 6).map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/25 bg-rose-500/[0.06] px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        {ex.courseId} · {ex.chapterId}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">{ex.reason}</p>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-mono shrink-0">
                      {ex.score}%
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function StudentsSection({ admin: _admin }: { admin: AdminDashboardState; full?: boolean }) {
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<StudentCategory>("all");
  const [search, setSearch] = useState("");
  const [university, setUniversity] = useState("all");
  const [program, setProgram] = useState("all");
  const [role, setRole] = useState("all");
  const [xpTier, setXpTier] = useState<StudentXpTier>("all");
  const [sort, setSort] = useState<StudentSortKey>("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [showUniversities, setShowUniversities] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pendingAction, setPendingAction] = useState<PendingModAction | null>(null);
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  const [detailFallback, setDetailFallback] = useState<StudentDirectoryRow | null>(null);
  const [msgTarget, setMsgTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const [msgTitle, setMsgTitle] = useState("Notice from Study2Earn");
  const [msgBody, setMsgBody] = useState("");
  const [busy, setBusy] = useState(false);

  const queryParams = useMemo(
    () => ({
      category,
      search: search.trim() || undefined,
      university: university !== "all" ? university : undefined,
      program: program !== "all" ? program : undefined,
      role: role !== "all" ? role : undefined,
      xpTier: xpTier !== "all" ? xpTier : undefined,
      sort,
      page,
      pageSize,
    }),
    [category, search, university, program, role, xpTier, sort, page, pageSize],
  );

  const dirQuery = useQuery({
    queryKey: ["admin", "students-directory", queryParams],
    queryFn: () => unwrap(adminStudentsDirectoryFn({ data: queryParams })),
    staleTime: 20_000,
  });

  const data = dirQuery.data;
  const rows = useMemo(() => data?.items ?? [], [data?.items]);
  const counts = data?.counts;
  const allPageSelected = rows.length > 0 && rows.every((r) => selectedIds.has(r.id));

  // Always derive the open drawer row from fresh Postgres data so actions reflect immediately.
  const detailStudent = detailStudentId
    ? (rows.find((r) => r.id === detailStudentId) ?? detailFallback)
    : null;

  const openStudentDrawer = (st: StudentDirectoryRow) => {
    setDetailFallback(st);
    setDetailStudentId(st.id);
  };

  const hasFilters =
    category !== "all" ||
    search.trim() !== "" ||
    university !== "all" ||
    program !== "all" ||
    role !== "all" ||
    xpTier !== "all" ||
    sort !== "newest";

  const clearFilters = () => {
    setCategory("all");
    setSearch("");
    setUniversity("all");
    setProgram("all");
    setRole("all");
    setXpTier("all");
    setSort("newest");
    setPage(1);
    setSelectedIds(new Set());
  };

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "students-directory"] });
  };

  const handleExportCsv = async (onlySelected = false) => {
    setBusy(true);
    try {
      const res = await unwrap(
        exportStudentsDirectoryCsvFn({
          data: {
            ...queryParams,
            selectedIds: onlySelected ? [...selectedIds] : undefined,
          },
        }),
      );
      const url = URL.createObjectURL(new Blob([res.csv], { type: "text/csv;charset=utf-8;" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${res.rowCount} student record(s) to CSV.`);
    } catch (err) {
      toast.error(errorMessage(err, "Export failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleSingleLbFlag = async (
    userId: string,
    action: "exclude" | "include" | "mark_test" | "unmark_test",
  ) => {
    setBusy(true);
    try {
      await unwrap(adminToggleLeaderboardUserFn({ data: { userId, action } }));
      await refresh();
      toast.success(`Updated account (${action.replace("_", " ")}).`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not update account flag."));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkFlag = async (action: "exclude" | "include" | "mark_test" | "unmark_test") => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBusy(true);
    try {
      await unwrap(adminBulkLeaderboardUsersFn({ data: { userIds: ids, action } }));
      setSelectedIds(new Set());
      await refresh();
      toast.success(`Updated ${ids.length} account(s) (${action.replace("_", " ")}).`);
    } catch (err) {
      toast.error(errorMessage(err, "Bulk update failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleGrantPremium = async (userId: string, days: number | null) => {
    setBusy(true);
    try {
      await unwrap(adminUpdateUserFn({ data: { userId, premiumDays: days } }));
      await refresh();
      toast.success(days ? `Granted ${days} days of Premium.` : "Premium removed.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not update Premium status."));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkPremium = async (days: number | null) => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBusy(true);
    let ok = 0;
    let skipped = 0;
    try {
      for (const id of ids) {
        try {
          await unwrap(adminUpdateUserFn({ data: { userId: id, premiumDays: days } }));
          ok++;
        } catch {
          skipped++;
        }
      }
      setSelectedIds(new Set());
      await refresh();
      toast.success(
        days
          ? `Granted ${days}d Premium to ${ok} account(s)${skipped ? ` (${skipped} skipped)` : ""}.`
          : `Removed Premium from ${ok} account(s).`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async () => {
    if (!msgTarget || !msgBody.trim()) return;
    setBusy(true);
    try {
      if (msgTarget.ids.length === 1) {
        await unwrap(
          adminMessageStudentFn({
            data: { userId: msgTarget.ids[0], message: msgBody.trim() },
          }),
        );
      } else {
        await unwrap(
          sendBroadcastFn({
            data: {
              title: msgTitle.trim() || "Notice from Study2Earn",
              body: msgBody.trim(),
              category: "announcement",
              audience: "user_ids",
              targetUserIds: msgTarget.ids,
            },
          }),
        );
      }
      toast.success(`Message sent to ${msgTarget.label}.`);
      setMsgTarget(null);
      setMsgBody("");
      setSelectedIds(new Set());
    } catch (err) {
      toast.error(errorMessage(err, "Could not send message."));
    } finally {
      setBusy(false);
    }
  };

  const triggerBulk = (kind: PendingModAction["kind"]) => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setPendingAction({
      userId: ids[0],
      userIds: ids,
      userName: `${ids.length} student(s)`,
      kind,
    });
  };

  return (
    <div className="space-y-5 animate-admin-enter">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Scholar Directory & Segments"
        eyebrowIcon={Users}
        title="Students"
        description="Browse, filter, and manage real Postgres student accounts across 18 categories — instant +XP/-XP adjustments, roles, Premium, restrictions, messaging, and CSV exports."
        badges={
          <>
            <Badge className="bg-white/10 text-slate-100 border border-white/20 gap-1.5 font-semibold text-xs">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {counts?.active ?? 0} Active
            </Badge>
            {(counts?.cashout_ready ?? 0) > 0 && (
              <Badge className="bg-orange-500/20 text-orange-200 border border-orange-400/35 text-xs">
                {counts?.cashout_ready} Cash-Out Ready
              </Badge>
            )}
            {(counts?.flagged ?? 0) > 0 && (
              <Badge className="bg-rose-500/20 text-rose-200 border border-rose-400/40 text-xs">
                {counts?.flagged} Flagged
              </Badge>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5 text-xs cursor-pointer"
              onClick={() => setShowUniversities((v) => !v)}
            >
              <Building2 className="size-3.5" />
              {showUniversities ? "Hide Universities" : "Universities"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5 text-xs cursor-pointer"
              disabled={busy}
              onClick={() => void handleExportCsv(false)}
            >
              <Download className="size-3.5" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5 text-xs cursor-pointer"
              disabled={dirQuery.isFetching}
              onClick={() => void refresh()}
            >
              <RefreshCw className={cn("size-3.5", dirQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* ── Quick Headline KPIs ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="All Accounts"
          value={(counts?.all ?? 0).toLocaleString()}
          sub={`${counts?.new_7d ?? 0} joined last 7 days`}
          icon={Users}
          accent="blue"
          active={category === "all"}
          onClick={() => {
            setCategory("all");
            setPage(1);
          }}
        />
        <AdminKpiCard
          label="Active & Verified"
          value={`${counts?.active ?? 0} / ${counts?.verified ?? 0}`}
          sub={`${counts?.premium ?? 0} premium accounts`}
          icon={CheckCircle2}
          accent="emerald"
          active={category === "active"}
          onClick={() => {
            setCategory("active");
            setPage(1);
          }}
        />
        <AdminKpiCard
          label="Cash-Out Ready"
          value={(counts?.cashout_ready ?? 0).toLocaleString()}
          sub="Withdrawable XP ≥ 500 (50 ETB)"
          icon={Wallet}
          accent="amber"
          active={category === "cashout_ready"}
          onClick={() => {
            setCategory("cashout_ready");
            setPage(1);
          }}
        />
        <AdminKpiCard
          label="Flagged / Restricted"
          value={`${counts?.flagged ?? 0} / ${counts?.restricted ?? 0}`}
          sub={`${counts?.suspended ?? 0} suspended`}
          icon={ShieldAlert}
          accent="rose"
          pulseDot={(counts?.flagged ?? 0) > 0}
          active={category === "flagged"}
          onClick={() => {
            setCategory("flagged");
            setPage(1);
          }}
        />
      </div>

      {/* ── Collapsible University Cohort Breakdown ── */}
      {showUniversities && data && (
        <Card className="admin-3d-card rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <GraduationCap className="size-4 text-[#ea580c]" />
              University Cohorts (Click to Filter)
            </CardTitle>
            <CardDescription>
              Top universities by account count and average XP balance
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {data.topUniversities.map((u) => {
              const target = u.name === "University not set" ? "__missing__" : u.name;
              const isActive = university === target;
              return (
                <button
                  key={u.name}
                  type="button"
                  onClick={() => {
                    setUniversity(isActive ? "all" : target);
                    setPage(1);
                  }}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition cursor-pointer",
                    isActive
                      ? "border-[#0b1f3f] bg-[#0b1f3f]/10 dark:border-[#ea580c] dark:bg-orange-500/12"
                      : "border-border bg-muted/30 hover:border-[#ea580c]/40",
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{u.name}</p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {u.students} student{u.students === 1 ? "" : "s"} · Avg {u.avgXp} XP
                    </p>
                  </div>
                  <Badge variant="secondary" className="font-mono text-[10px] shrink-0">
                    {u.totalXp.toLocaleString()}
                  </Badge>
                </button>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* ── 18 Categories Grouped Clearly ── */}
      <Card className="admin-3d-card rounded-2xl">
        <CardContent className="p-4 space-y-3">
          {CATEGORY_GROUPS.map((group) => (
            <div
              key={group.label}
              className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:w-28 shrink-0">
                {group.label}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {group.items.map((item) => {
                  const count = counts?.[item.key] ?? 0;
                  const active = category === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setCategory(item.key);
                        setPage(1);
                        setSelectedIds(new Set());
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap",
                        active
                          ? "border-[#0b1f3f] bg-[#0b1f3f] text-white shadow-xs dark:border-[#ea580c] dark:bg-[#ea580c]"
                          : "border-border bg-background hover:border-[#ea580c]/40 text-foreground/85",
                      )}
                    >
                      <span>{item.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums",
                          active
                            ? "bg-white/20 text-white"
                            : item.tone === "rose" && count > 0
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : item.tone === "emerald" && count > 0
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : item.tone === "amber" && count > 0
                                  ? "bg-orange-500/15 text-[#c2410c] dark:text-orange-300"
                                  : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* ── Main Directory Card ── */}
      <Card className="admin-3d-card rounded-2xl">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-base">
                Student Directory ({data?.total ?? 0})
              </CardTitle>
              <CardDescription>
                Server-filtered &amp; paginated across live Postgres records. Use quick +XP / -XP
                buttons or click any name to manage full profile controls.
              </CardDescription>
            </div>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs gap-1 cursor-pointer"
                onClick={clearFilters}
              >
                <X className="size-3.5" />
                Clear Filters
              </Button>
            )}
          </div>

          {/* Search + Multi-Facet Dropdown Toolbar */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <div className="relative col-span-2 sm:col-span-1 w-full sm:flex-1 sm:min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                placeholder="Search name, email, university, department…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>

            <Select
              value={university}
              onValueChange={(v) => {
                setUniversity(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-44 text-xs">
                <SelectValue placeholder="University" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Universities</SelectItem>
                <SelectItem value="__missing__">University not set</SelectItem>
                {(data?.universities ?? []).map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={program}
              onValueChange={(v) => {
                setProgram(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-40 text-xs">
                <SelectValue placeholder="Program" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Programs</SelectItem>
                <SelectItem value="__missing__">Program not set</SelectItem>
                {(data?.programs ?? []).map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={role}
              onValueChange={(v) => {
                setRole(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-32 text-xs">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r].en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={xpTier}
              onValueChange={(v) => {
                setXpTier(v as StudentXpTier);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-32 text-xs">
                <SelectValue placeholder="XP Tier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All XP</SelectItem>
                <SelectItem value="zero">0 XP</SelectItem>
                <SelectItem value="low">1–499 XP</SelectItem>
                <SelectItem value="mid">500–1,999 XP</SelectItem>
                <SelectItem value="high">2,000+ XP</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={sort}
              onValueChange={(v) => {
                setSort(v as StudentSortKey);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 col-span-2 sm:col-span-1 w-full sm:w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest Joined</SelectItem>
                <SelectItem value="oldest">Oldest Joined</SelectItem>
                <SelectItem value="xp_desc">Highest XP</SelectItem>
                <SelectItem value="xp_asc">Lowest XP</SelectItem>
                <SelectItem value="reading_desc">Most Reading</SelectItem>
                <SelectItem value="exams_desc">Most Exams</SelectItem>
                <SelectItem value="last_login_desc">Recently Active</SelectItem>
                <SelectItem value="name_asc">Name A–Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-border">
            <Table className="min-w-[920px]">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-10 text-center">
                    <Checkbox
                      checked={allPageSelected}
                      onCheckedChange={(checked) => {
                        const next = new Set(selectedIds);
                        for (const r of rows) {
                          if (checked) next.add(r.id);
                          else next.delete(r.id);
                        }
                        setSelectedIds(next);
                      }}
                      aria-label="Select page"
                    />
                  </TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>University / Dept</TableHead>
                  <TableHead className="text-right">Learning</TableHead>
                  <TableHead className="text-right">XP / Withdrawable</TableHead>
                  <TableHead>Flags &amp; Status</TableHead>
                  <TableHead className="text-right">Quick Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dirQuery.isPending ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      Loading student directory from Postgres…
                    </TableCell>
                  </TableRow>
                ) : dirQuery.isError ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-12 text-center text-xs text-rose-600">
                      {errorMessage(dirQuery.error, "Could not load student directory.")}
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      No students match this category and filter combination.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((st, idx) => {
                    const checked = selectedIds.has(st.id);
                    const frozen = isActiveFuture(st.withdrawalFrozenUntil);
                    const muted = isActiveFuture(st.commentMutedUntil);
                    const examBanned = isActiveFuture(st.examBannedUntil);
                    const premium = isActiveFuture(st.premiumUntil);
                    return (
                      <TableRow
                        key={st.id}
                        data-state={checked ? "selected" : undefined}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <TableCell className="text-center">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) => {
                              const next = new Set(selectedIds);
                              if (v) next.add(st.id);
                              else next.delete(st.id);
                              setSelectedIds(next);
                            }}
                            aria-label={`Select ${st.name}`}
                          />
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => openStudentDrawer(st)}
                            className="flex items-center gap-2.5 text-left hover:text-[#ea580c] cursor-pointer transition-colors"
                          >
                            <Avatar className="size-8 shrink-0 border border-border">
                              <AvatarFallback
                                className={cn(
                                  "text-[11px] font-bold",
                                  avatarTones[idx % avatarTones.length],
                                )}
                              >
                                {initials(st.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold truncate">{st.name}</span>
                                {st.emailVerified && (
                                  <span
                                    title="Email verified"
                                    className="text-emerald-600 text-[10px]"
                                  >
                                    ✓
                                  </span>
                                )}
                                {premium && <Crown className="size-3 text-amber-500 shrink-0" />}
                              </div>
                              <p className="text-[10px] font-mono text-muted-foreground truncate">
                                {st.email}
                              </p>
                            </div>
                          </button>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium truncate max-w-[190px]">
                            {st.university || (
                              <span className="text-muted-foreground italic">
                                University not set
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate max-w-[190px]">
                            {st.program || "Department not set"} ·{" "}
                            {ROLE_LABELS[st.role as keyof typeof ROLE_LABELS]?.en ?? st.role}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          <div>
                            {st.passedExamCount}/{st.examCount} exams
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {fmtReading(st.readingSeconds)} · {st.referralCount} ref
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          <div className="font-bold">{st.xpBalance.toLocaleString()} XP</div>
                          <div className="text-[10px] text-muted-foreground">
                            {st.withdrawableXp.toLocaleString()} cash-out
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            <Badge
                              variant={st.status === "suspended" ? "destructive" : "secondary"}
                              className={cn(
                                "text-[9px] uppercase",
                                st.status === "active" &&
                                  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                              )}
                            >
                              {st.status}
                            </Badge>
                            {st.isTest && (
                              <Badge variant="outline" className="text-[9px]">
                                Test
                              </Badge>
                            )}
                            {st.leaderboardExcluded && (
                              <Badge variant="outline" className="text-[9px]">
                                LB Hidden
                              </Badge>
                            )}
                            {frozen && (
                              <Badge
                                variant="outline"
                                className="text-[9px] border-amber-500/40 text-amber-700"
                              >
                                Frozen $
                              </Badge>
                            )}
                            {muted && (
                              <Badge
                                variant="outline"
                                className="text-[9px] border-slate-400/50 text-slate-600 dark:text-slate-300"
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
                            {(st.activeStrikes > 0 || st.withheldExamCount > 0) && (
                              <Badge
                                variant="outline"
                                className="text-[9px] border-rose-500/40 text-rose-700"
                              >
                                {st.activeStrikes}S/{st.withheldExamCount}W
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              title={`Add XP to ${st.name}`}
                              aria-label={`Add XP to ${st.name}`}
                              onClick={() =>
                                setPendingAction({
                                  userId: st.id,
                                  userName: st.name,
                                  kind: "grant_xp",
                                  currentXp: st.xpBalance,
                                  defaultXp: 100,
                                })
                              }
                              className="h-7 px-2 text-[11px] font-bold text-emerald-700 hover:bg-emerald-500/10 hover:border-emerald-500/40 dark:text-emerald-400 cursor-pointer"
                            >
                              +XP
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              title={`Minus XP from ${st.name}`}
                              aria-label={`Minus XP from ${st.name}`}
                              onClick={() =>
                                setPendingAction({
                                  userId: st.id,
                                  userName: st.name,
                                  kind: "deduct_xp",
                                  currentXp: st.xpBalance,
                                  defaultXp: 50,
                                })
                              }
                              className="h-7 px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-500/10 hover:border-rose-500/40 dark:text-rose-400 cursor-pointer"
                            >
                              -XP
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              title={`Message ${st.name}`}
                              aria-label={`Message ${st.name}`}
                              onClick={() => setMsgTarget({ ids: [st.id], label: st.name })}
                              className="size-7 cursor-pointer"
                            >
                              <Mail className="size-3.5" />
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-7 cursor-pointer"
                                  aria-label={`More actions for ${st.name}`}
                                >
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52">
                                <DropdownMenuItem onClick={() => openStudentDrawer(st)}>
                                  <Users className="mr-2 size-3.5" />
                                  Open full details &amp; role
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setMsgTarget({ ids: [st.id], label: st.name })}
                                >
                                  <Mail className="mr-2 size-3.5" />
                                  Send message
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: "grant_xp",
                                      currentXp: st.xpBalance,
                                      defaultXp: 100,
                                    })
                                  }
                                >
                                  <Plus className="mr-2 size-3.5 text-emerald-600" />
                                  Grant +XP
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: "deduct_xp",
                                      currentXp: st.xpBalance,
                                      defaultXp: 50,
                                    })
                                  }
                                >
                                  <Minus className="mr-2 size-3.5 text-rose-600" />
                                  Minus -XP
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    void handleSingleLbFlag(
                                      st.id,
                                      st.isTest ? "unmark_test" : "mark_test",
                                    )
                                  }
                                >
                                  <FlaskConical className="mr-2 size-3.5" />
                                  {st.isTest ? "Unmark test account" : "Mark as test account"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: frozen ? "unfreeze_withdrawals" : "freeze_withdrawals",
                                    })
                                  }
                                >
                                  <Lock className="mr-2 size-3.5" />
                                  {frozen ? "Unfreeze payouts" : "Freeze payouts"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: muted ? "unmute_comments" : "mute_comments",
                                    })
                                  }
                                >
                                  <VolumeX className="mr-2 size-3.5" />
                                  {muted ? "Unmute comments" : "Mute comments"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: examBanned ? "unban_exams" : "ban_exams",
                                    })
                                  }
                                >
                                  <AlertTriangle className="mr-2 size-3.5" />
                                  {examBanned ? "Allow paid exams" : "Ban paid exams"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    void handleSingleLbFlag(
                                      st.id,
                                      st.leaderboardExcluded ? "include" : "exclude",
                                    )
                                  }
                                >
                                  {st.leaderboardExcluded ? (
                                    <>
                                      <Eye className="mr-2 size-3.5" /> Show on leaderboard
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="mr-2 size-3.5" /> Hide from LB
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: "warning",
                                    })
                                  }
                                >
                                  <AlertTriangle className="mr-2 size-3.5 text-amber-600" />
                                  Issue warning
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: st.activeStrikes > 0 ? "resolve_strikes" : "strike",
                                      currentXp: st.xpBalance,
                                    })
                                  }
                                >
                                  <Shield className="mr-2 size-3.5" />
                                  {st.activeStrikes > 0
                                    ? `Resolve strikes (${st.activeStrikes})`
                                    : "Issue strike"}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() =>
                                    void handleGrantPremium(st.id, premium ? null : 30)
                                  }
                                >
                                  <Crown className="mr-2 size-3.5 text-amber-500" />
                                  {premium ? "Remove Premium" : "Grant 30d Premium"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className={
                                    st.status === "suspended"
                                      ? "text-emerald-700"
                                      : "text-destructive"
                                  }
                                  onClick={() =>
                                    setPendingAction({
                                      userId: st.id,
                                      userName: st.name,
                                      kind: st.status === "suspended" ? "unsuspend" : "suspend",
                                    })
                                  }
                                >
                                  {st.status === "suspended" ? (
                                    <>
                                      <UserCheck className="mr-2 size-3.5" />
                                      Reactivate account
                                    </>
                                  ) : (
                                    <>
                                      <Ban className="mr-2 size-3.5" />
                                      Suspend account
                                    </>
                                  )}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination + Page Size */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>
                Page <strong className="text-foreground">{data?.page ?? 1}</strong> of{" "}
                <strong className="text-foreground">{data?.pageCount ?? 1}</strong> (
                {data?.total ?? 0} accounts)
              </span>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-7 w-24 text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 / page</SelectItem>
                  <SelectItem value="25">25 / page</SelectItem>
                  <SelectItem value="50">50 / page</SelectItem>
                  <SelectItem value="100">100 / page</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs cursor-pointer"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs cursor-pointer"
                disabled={!data || page >= data.pageCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Fixed Mobile-Safe Bulk Actions Bar ── */}
      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Bulk student actions"
          className="fixed inset-x-3 bottom-20 md:bottom-4 z-40 mx-auto flex max-w-5xl flex-wrap items-center gap-1.5 rounded-2xl border border-orange-500/35 bg-[#0b1f3f]/95 p-3 text-white shadow-2xl backdrop-blur"
        >
          <span className="px-2 text-xs font-bold tabular-nums">{selectedIds.size} selected</span>
          <Button
            size="sm"
            className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            onClick={() => triggerBulk("grant_xp")}
          >
            +XP
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="h-7 text-[11px] cursor-pointer"
            onClick={() => triggerBulk("deduct_xp")}
          >
            -XP
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1 cursor-pointer"
            onClick={() =>
              setMsgTarget({ ids: [...selectedIds], label: `${selectedIds.size} student(s)` })
            }
          >
            <Megaphone className="size-3" />
            Message
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1 cursor-pointer"
            disabled={busy}
            onClick={() => void handleBulkPremium(30)}
          >
            <Crown className="size-3 text-amber-400" />
            +30d Pro
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 cursor-pointer"
            onClick={() => triggerBulk("freeze_withdrawals")}
          >
            Freeze $
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 cursor-pointer"
            onClick={() => triggerBulk("mute_comments")}
          >
            Mute
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 cursor-pointer"
            onClick={() => triggerBulk("warning")}
          >
            Warn
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1 cursor-pointer"
            disabled={busy}
            onClick={() => void handleBulkFlag("mark_test")}
          >
            <FlaskConical className="size-3" />
            Test
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 cursor-pointer"
            disabled={busy}
            onClick={() => void handleBulkFlag("unmark_test")}
          >
            Unmark Test
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1 cursor-pointer"
            disabled={busy}
            onClick={() => void handleBulkFlag("exclude")}
          >
            <UserMinus className="size-3" />
            Hide LB
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 cursor-pointer"
            disabled={busy}
            onClick={() => void handleBulkFlag("include")}
          >
            Show LB
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 cursor-pointer"
            onClick={() => triggerBulk("unsuspend")}
          >
            Restore
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] border-rose-400/50 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30 cursor-pointer"
            onClick={() => triggerBulk("suspend")}
          >
            Suspend
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1 cursor-pointer"
            disabled={busy}
            onClick={() => void handleExportCsv(true)}
          >
            <Download className="size-3" />
            CSV
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="ml-auto h-7 w-7 text-slate-300 hover:text-white cursor-pointer"
            onClick={() => setSelectedIds(new Set())}
            aria-label="Clear selection"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {/* ── Live Student Profile & Express Controls Drawer ── */}
      <Sheet
        open={!!detailStudent}
        onOpenChange={(open) => {
          if (!open) {
            setDetailStudentId(null);
            setDetailFallback(null);
          }
        }}
      >
        <SheetContent hideCloseButton className="w-full sm:max-w-md overflow-y-auto">
          {detailStudent && (
            <StudentExpressDrawer
              student={detailStudent}
              busy={busy}
              onRefresh={refresh}
              onGrantPremium={handleGrantPremium}
              onToggleLbFlag={handleSingleLbFlag}
              onOpenModAction={setPendingAction}
              onOpenMessage={(id, label) => setMsgTarget({ ids: [id], label })}
            />
          )}
        </SheetContent>
      </Sheet>

      {/* ── Reusable 15-Action Moderation Modal (Single + Bulk) ── */}
      <ModerationActionDialog
        action={pendingAction}
        onClose={() => setPendingAction(null)}
        onDone={async () => {
          setSelectedIds(new Set());
          await refresh();
          if (detailStudentId) {
            await queryClient.invalidateQueries({
              queryKey: ["admin", "student-xp-detail", detailStudentId],
            });
          }
        }}
      />

      {/* ── Message / Bulk Broadcast Modal ── */}
      <Dialog open={!!msgTarget} onOpenChange={(open) => !open && setMsgTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Message {msgTarget?.label}</DialogTitle>
            <DialogDescription>
              {msgTarget && msgTarget.ids.length > 1
                ? "Sends a targeted in-app broadcast notification to every selected student."
                : "Sent directly to their in-app notification bell."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            {msgTarget && msgTarget.ids.length > 1 && (
              <div className="grid gap-1.5">
                <Label htmlFor="stu-msg-title">Notification Title</Label>
                <Input
                  id="stu-msg-title"
                  value={msgTitle}
                  onChange={(e) => setMsgTitle(e.target.value)}
                />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="stu-msg-body">Message</Label>
              <Textarea
                id="stu-msg-body"
                rows={4}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write a clear notice…"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMsgTarget(null)} className="cursor-pointer">
              Cancel
            </Button>
            <Button
              disabled={busy || !msgBody.trim()}
              onClick={() => void handleSendMessage()}
              className="bg-[#ea580c] hover:bg-[#c2410c] text-white cursor-pointer"
            >
              {busy ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
