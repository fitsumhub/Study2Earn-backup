import {
  AlertCircle,
  ArrowUpDown,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Layers,
  PowerOff,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Share2,
  Sparkles,
  TrendingUp,
  UserCheck,
  Wallet,
  WalletCards,
  X,
  XCircle,
} from "lucide-react";
import { useLiveRates } from "@/hooks/use-live-rates";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import React, { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { BankLogo } from "@/components/bank-logo";
import { UsdtRateCard } from "@/components/admin/usdt-rate-card";
import { UsdtLogo } from "@/components/usdt-logo";
import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { RULES } from "@/lib/business-rules";
import { Button } from "@/components/ui/button";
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { ethiopianBanks, getBankById } from "@/lib/ethiopian-banks";
import {
  processedLabel,
  type WithdrawalRequest,
  type WithdrawalStatus,
} from "@/lib/withdrawal-data";
import {
  bankBatchRequests,
  downloadBankBatchFile,
  downloadWithdrawalsCsv,
} from "@/lib/withdrawal-export";
import { cn } from "@/lib/utils";

type Filter = WithdrawalStatus | "all";
type SortOption = "newest" | "oldest" | "amount-desc" | "amount-asc";

const STATUS_FILTERS: { key: Filter; label: string; activeClass: string }[] = [
  {
    key: "all",
    label: "All Requests",
    activeClass: "bg-gradient-to-r from-sky-600 to-blue-600 text-white border-transparent",
  },
  { key: "pending", label: "Pending", activeClass: "bg-amber-500 text-slate-950 border-amber-500" },
  { key: "approved", label: "Approved", activeClass: "bg-sky-600 text-white border-sky-600" },
  { key: "paid", label: "Paid", activeClass: "bg-emerald-600 text-white border-emerald-600" },
  { key: "rejected", label: "Rejected", activeClass: "bg-rose-500 text-white border-rose-500" },
];

const STATUS_CONFIG: Record<
  WithdrawalStatus,
  {
    label: string;
    icon: typeof CheckCircle2;
    badge: string;
    row: string;
    stripe: string;
  }
> = {
  pending: {
    label: "Pending Review",
    icon: Clock,
    badge:
      "bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/30 dark:text-amber-400",
    row: "border-l-amber-500 bg-amber-50/20 dark:bg-amber-950/10",
    stripe: "bg-amber-500",
  },
  approved: {
    label: "Approved (Ready)",
    icon: CheckCircle2,
    badge:
      "bg-blue-50 text-blue-700 border border-blue-200/80 dark:bg-blue-950/30 dark:text-blue-400",
    row: "border-l-blue-500 bg-blue-50/15 dark:bg-blue-950/10",
    stripe: "bg-blue-500",
  },
  paid: {
    label: "Disbursed / Paid",
    icon: Building2,
    badge:
      "bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/30 dark:text-emerald-400",
    row: "border-l-emerald-500 bg-emerald-50/10 dark:bg-emerald-950/5",
    stripe: "bg-emerald-500",
  },
  rejected: {
    label: "Rejected",
    icon: XCircle,
    badge:
      "bg-rose-50 text-rose-600 border border-rose-200/80 dark:bg-rose-950/30 dark:text-rose-400",
    row: "border-l-rose-400 opacity-80",
    stripe: "bg-rose-400",
  },
};

const PRESET_REJECTION_REASONS = [
  "Account number not found or inactive",
  "Name on bank account does not match university student name",
  "Duplicate withdrawal request submitted",
  "Suspicious point velocity / integrity flag triggered",
  "Binance UID format invalid or unregistered",
];

export function WithdrawalsSection({ admin }: { admin: AdminDashboardState }) {
  const rates = useLiveRates();
  const { config: rewardsControl, patch: patchRewardsControl } = useRewardsControl();
  const {
    withdrawals,
    pendingWithdrawals,
    approveWithdrawal,
    rejectWithdrawal,
    markPaid,
    bulkApproveWithdrawals,
    bulkMarkPaidWithdrawals,
    bulkRejectWithdrawals,
    settings,
    setSettings,
  } = admin;

  // Filtering & Sorting State
  const [filter, setFilter] = useState<Filter>("all");
  const [methodFilter, setMethodFilter] = useState<"all" | "bank" | "usdt">("all");
  const [bankFilter, setBankFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [methodsOpen, setMethodsOpen] = useState(false);

  // Multi-Selection State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Modal Dialogs State
  const [payoutTarget, setPayoutTarget] = useState<WithdrawalRequest | null>(null);
  const [payoutTxRef, setPayoutTxRef] = useState("");
  const [payoutNotes, setPayoutNotes] = useState("");

  const [rejectTarget, setRejectTarget] = useState<WithdrawalRequest | null>(null);
  const [isBulkRejectOpen, setIsBulkRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  // Gateway Settings
  const withdrawalsEnabled = settings.withdrawalsEnabled ?? true;
  const enabledBanks: string[] = settings.enabledBanks ?? ethiopianBanks.map((b) => b.id);
  const usdtWithdrawalsEnabled = settings.usdtWithdrawalsEnabled ?? true;

  const toggleWithdrawals = () =>
    setSettings({ ...settings, withdrawalsEnabled: !withdrawalsEnabled });

  const toggleUsdtWithdrawals = () =>
    setSettings({ ...settings, usdtWithdrawalsEnabled: !usdtWithdrawalsEnabled });

  const toggleBank = (bankId: string) => {
    const next = enabledBanks.includes(bankId)
      ? enabledBanks.filter((id) => id !== bankId)
      : [...enabledBanks, bankId];
    setSettings({ ...settings, enabledBanks: next });
  };

  const enableAll = () =>
    setSettings({ ...settings, enabledBanks: ethiopianBanks.map((b) => b.id) });
  const disableAll = () => setSettings({ ...settings, enabledBanks: [] });

  // Counts per status
  const counts: Record<Filter, number> = useMemo(
    () => ({
      all: withdrawals.length,
      pending: withdrawals.filter((w) => w.status === "pending").length,
      approved: withdrawals.filter((w) => w.status === "approved").length,
      paid: withdrawals.filter((w) => w.status === "paid").length,
      rejected: withdrawals.filter((w) => w.status === "rejected").length,
    }),
    [withdrawals],
  );

  // Aggregate amounts
  const totalPendingEtb = useMemo(
    () => withdrawals.filter((w) => w.status === "pending").reduce((s, w) => s + w.amountEtb, 0),
    [withdrawals],
  );

  const totalApprovedEtb = useMemo(
    () => withdrawals.filter((w) => w.status === "approved").reduce((s, w) => s + w.amountEtb, 0),
    [withdrawals],
  );

  const totalPaidEtb = useMemo(
    () => withdrawals.filter((w) => w.status === "paid").reduce((s, w) => s + w.amountEtb, 0),
    [withdrawals],
  );

  const totalAllEtb = useMemo(
    () => withdrawals.reduce((s, w) => s + w.amountEtb, 0),
    [withdrawals],
  );

  // Bank & Provider Volume Breakdown
  const providerStats = useMemo(() => {
    let cbe = 0;
    let awash = 0;
    let dashen = 0;
    let usdt = 0;
    let other = 0;

    for (const w of withdrawals) {
      if (w.method === "usdt") {
        usdt += w.amountEtb;
      } else if (w.bankId === "cbe") {
        cbe += w.amountEtb;
      } else if (w.bankId === "awash") {
        awash += w.amountEtb;
      } else if (w.bankId === "dashen") {
        dashen += w.amountEtb;
      } else {
        other += w.amountEtb;
      }
    }
    const total = totalAllEtb || 1;
    return {
      cbe: { amount: cbe, pct: Math.round((cbe / total) * 100) },
      awash: { amount: awash, pct: Math.round((awash / total) * 100) },
      dashen: { amount: dashen, pct: Math.round((dashen / total) * 100) },
      usdt: { amount: usdt, pct: Math.round((usdt / total) * 100) },
      other: { amount: other, pct: Math.round((other / total) * 100) },
    };
  }, [withdrawals, totalAllEtb]);

  // Filtered & Sorted requests
  const visible = useMemo(() => {
    const list = withdrawals.filter((w) => {
      if (filter !== "all" && w.status !== filter) return false;
      if (methodFilter !== "all" && w.method !== methodFilter) return false;
      if (bankFilter !== "all" && w.bankId !== bankFilter) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          w.userName.toLowerCase().includes(q) ||
          w.userId.toLowerCase().includes(q) ||
          w.university.toLowerCase().includes(q) ||
          (w.bankName?.toLowerCase().includes(q) ?? false) ||
          (w.accountNumber?.toLowerCase().includes(q) ?? false) ||
          (w.binanceUid?.toLowerCase().includes(q) ?? false) ||
          (w.transactionReference?.toLowerCase().includes(q) ?? false) ||
          w.id.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === "amount-desc") return b.amountEtb - a.amountEtb;
      if (sortBy === "amount-asc") return a.amountEtb - b.amountEtb;
      if (sortBy === "oldest") return a.id.localeCompare(b.id, undefined, { numeric: true });
      return b.id.localeCompare(a.id, undefined, { numeric: true }); // newest by default
    });
  }, [withdrawals, filter, methodFilter, bankFilter, search, sortBy]);
  /** Approved bank payouts among the requests on screen: what the bank batch file holds. */
  const batchCount = useMemo(() => bankBatchRequests(visible).length, [visible]);

  // Selection helpers
  const allVisibleSelected = visible.length > 0 && visible.every((w) => selectedIds.has(w.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visible.map((w) => w.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedList = useMemo(
    () => withdrawals.filter((w) => selectedIds.has(w.id)),
    [withdrawals, selectedIds],
  );

  const selectedTotalEtb = useMemo(
    () => selectedList.reduce((s, w) => s + w.amountEtb, 0),
    [selectedList],
  );

  // Copy helper
  const handleCopyAccountNumbers = () => {
    const listToCopy = selectedList.length > 0 ? selectedList : visible;
    const accountNumbers = listToCopy
      .map((w) =>
        w.method === "usdt"
          ? `${w.userName} (Binance: ${w.binanceUid})`
          : `${w.userName} (${w.bankName || "Bank"}: ${w.accountNumber})`,
      )
      .join("\n");

    if (!accountNumbers) {
      toast.error("No account numbers available to copy");
      return;
    }
    navigator.clipboard.writeText(accountNumbers);
    toast.success(`Copied ${listToCopy.length} recipient accounts to clipboard!`, {
      description: "Ready to paste into CBE Birr or online banking portal.",
    });
  };

  // Execution Handlers
  const handleOpenSinglePayout = (req: WithdrawalRequest) => {
    setPayoutTarget(req);
    // The real reference from your bank or Binance: the student sees what is typed here.
    setPayoutTxRef("");
    setPayoutNotes(req.adminNote ?? "");
  };

  // Every payout has its own bank or Binance reference, so they are confirmed one at a time.
  const handleOpenBulkPayout = () => {
    const [only] = selectedIds;
    const request = selectedIds.size === 1 ? withdrawals.find((w) => w.id === only) : undefined;
    if (!request) {
      toast.info("Mark payouts as paid one at a time", {
        description: "Each one needs its own transaction reference.",
      });
      return;
    }
    handleOpenSinglePayout(request);
  };

  const payoutReferenceOk =
    payoutTxRef.trim().length >= 4 &&
    /\d/.test(payoutTxRef) &&
    new Set(payoutTxRef.trim().toLowerCase()).size >= 3;

  const handleConfirmPayout = () => {
    if (!payoutTarget || !payoutReferenceOk) return;
    markPaid(payoutTarget.id, payoutTxRef.trim(), payoutNotes.trim() || undefined);
    setSelectedIds(new Set());
    setPayoutTarget(null);
  };

  const handleOpenSingleReject = (req: WithdrawalRequest) => {
    setRejectTarget(req);
    setIsBulkRejectOpen(false);
    setRejectReason(PRESET_REJECTION_REASONS[0]);
  };

  const handleOpenBulkReject = () => {
    if (selectedIds.size === 0) return;
    setRejectTarget(null);
    setIsBulkRejectOpen(true);
    setRejectReason(PRESET_REJECTION_REASONS[0]);
  };

  const handleConfirmReject = () => {
    if (isBulkRejectOpen) {
      bulkRejectWithdrawals(Array.from(selectedIds), rejectReason.trim());
      setSelectedIds(new Set());
      setIsBulkRejectOpen(false);
    } else if (rejectTarget) {
      rejectWithdrawal(rejectTarget.id, rejectReason.trim());
      setRejectTarget(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-300">
      {/* ── Enterprise Financial Header & Quick Actions ── */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="Ethiopian Student Cash-Out Engine"
        eyebrowIcon={Coins}
        title="Withdrawal & Treasury Management"
        description="Audit, approve, and disburse Ethiopian bank transfers and Binance USDT payouts to university students with transaction reference tracking."
        badges={
          <span className="text-xs text-slate-300 font-mono">
            1 ETB = {rates.rate} XP · 1 USDT = {rates.etbPerUsdt} ETB
          </span>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadWithdrawalsCsv(visible, "study2earn_withdrawals")}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-semibold h-9 rounded-xl backdrop-blur transition cursor-pointer"
            >
              <Download className="size-3.5 mr-1.5 text-emerald-300" />
              Export CSV Report ({visible.length})
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={batchCount === 0}
              onClick={() => {
                const count = downloadBankBatchFile(visible);
                toast.success(
                  `Bank batch file: ${count} approved payout${count !== 1 ? "s" : ""}`,
                  {
                    description: "Mark them as paid here after the bank confirms the transfers.",
                  },
                );
              }}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-semibold h-9 rounded-xl backdrop-blur transition cursor-pointer"
              title={
                batchCount === 0
                  ? "Approve bank requests first: only approved, unpaid requests go in this file"
                  : "Approved bank payouts that are not paid yet, grouped by bank"
              }
            >
              <FileSpreadsheet className="size-3.5 mr-1.5 text-sky-300" />
              Bank Batch File ({batchCount})
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={() => setMethodsOpen(!methodsOpen)}
              className="bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white text-xs font-semibold h-9 rounded-xl shadow-sm transition cursor-pointer"
            >
              <Settings2 className="size-4 mr-1.5" />
              Gateway Settings
            </Button>
          </>
        }
      />

      <UsdtRateCard />

      {/* ── Collapsible Payment Gateway & Bank Kill Switches ── */}
      {methodsOpen && (
        <div className="admin-3d-card rounded-2xl bg-card overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="border-b border-border p-4 bg-muted/40 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <Settings2 className="size-4" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Payment Channels &amp; Bank Acceptance Controls
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Enable or suspend individual banks, student mobile wallets, and USDT crypto
                  payouts.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMethodsOpen(false)}
              className="h-7 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="size-3.5 mr-1" /> Close Settings
            </Button>
          </div>

          <div className="p-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {/* Master Bank Switch */}
              <div className="flex items-center justify-between rounded-xl border border-border p-3.5 bg-muted/30">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Ethiopian Bank Transfers (ETB)
                    </p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] px-1.5 py-0 font-bold",
                        withdrawalsEnabled
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30",
                      )}
                    >
                      {withdrawalsEnabled ? "ACTIVE" : "DISABLED"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {enabledBanks.length} of {ethiopianBanks.length} banks currently active for
                    cash-out.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Toggle Ethiopian bank transfers"
                  onClick={toggleWithdrawals}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors",
                    withdrawalsEnabled ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700",
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none inline-block size-5 rounded-full bg-white shadow-sm transition-transform",
                      withdrawalsEnabled ? "translate-x-5" : "translate-x-0",
                    )}
                  />
                </button>
              </div>

              {/* Master USDT Switch */}
              <div className="flex items-center justify-between rounded-xl border border-border p-3.5 bg-muted/30">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Binance Pay USDT Transfers
                    </p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] px-1.5 py-0 font-bold",
                        usdtWithdrawalsEnabled
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30",
                      )}
                    >
                      {usdtWithdrawalsEnabled ? "ACTIVE" : "DISABLED"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Allows student payouts directly to Binance UID accounts worldwide.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Toggle Binance USDT transfers"
                  onClick={toggleUsdtWithdrawals}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors",
                    usdtWithdrawalsEnabled ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700",
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none inline-block size-5 rounded-full bg-white shadow-sm transition-transform",
                      usdtWithdrawalsEnabled ? "translate-x-5" : "translate-x-0",
                    )}
                  />
                </button>
              </div>
            </div>

            {/* Individual Ethiopian Banks Selector */}
            {withdrawalsEnabled && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Individual Bank Availability ({enabledBanks.length}/{ethiopianBanks.length})
                  </p>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={enableAll}
                      className="text-indigo-600 hover:underline cursor-pointer font-medium"
                    >
                      Enable All
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={disableAll}
                      className="text-rose-500 hover:underline cursor-pointer font-medium"
                    >
                      Disable All
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                  {ethiopianBanks.map((b) => {
                    const active = enabledBanks.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => toggleBank(b.id)}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border p-2 text-left transition text-xs cursor-pointer",
                          active
                            ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-emerald-950/20 text-slate-900 dark:text-white"
                            : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900 text-slate-400 opacity-60",
                        )}
                      >
                        <BankLogo bank={b} size="sm" />
                        <span className="truncate font-semibold text-[11px]">{b.short}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Payout Conversion Rates & Withdrawal Limits */}
            <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Payout Rates &amp; Withdrawal Limits
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Press Save changes in the bottom bar to publish updated rates &amp; bounds to
                    the server.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  1 USDT ≈{" "}
                  {Math.round(rewardsControl.xpPerEtb * rewardsControl.etbPerUsdt).toLocaleString()}{" "}
                  XP
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="pm-xp-per-etb" className="text-[11px] font-semibold">
                    XP per 1 ETB
                  </Label>
                  <Input
                    id="pm-xp-per-etb"
                    type="number"
                    min={1}
                    max={100000}
                    value={rewardsControl.xpPerEtb}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 1) patchRewardsControl({ xpPerEtb: v });
                    }}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pm-min-etb" className="text-[11px] font-semibold">
                    Min Bank (ETB)
                  </Label>
                  <Input
                    id="pm-min-etb"
                    type="number"
                    min={1}
                    max={1000000}
                    value={rewardsControl.minWithdrawalEtb}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 1)
                        patchRewardsControl({ minWithdrawalEtb: v });
                    }}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pm-max-etb" className="text-[11px] font-semibold">
                    Max Bank (ETB)
                  </Label>
                  <Input
                    id="pm-max-etb"
                    type="number"
                    min={rewardsControl.minWithdrawalEtb}
                    max={10000000}
                    value={rewardsControl.maxWithdrawalEtb}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= rewardsControl.minWithdrawalEtb)
                        patchRewardsControl({ maxWithdrawalEtb: v });
                    }}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pm-min-usdt" className="text-[11px] font-semibold">
                    Min USDT
                  </Label>
                  <Input
                    id="pm-min-usdt"
                    type="number"
                    min={1}
                    max={10000}
                    value={rewardsControl.minWithdrawalUsdt}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 1)
                        patchRewardsControl({ minWithdrawalUsdt: v });
                    }}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pm-max-usdt" className="text-[11px] font-semibold">
                    Max USDT
                  </Label>
                  <Input
                    id="pm-max-usdt"
                    type="number"
                    min={rewardsControl.minWithdrawalUsdt}
                    max={RULES.maxWithdrawalUsdt}
                    value={rewardsControl.maxWithdrawalUsdt}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= rewardsControl.minWithdrawalUsdt)
                        patchRewardsControl({
                          maxWithdrawalUsdt: Math.min(v, RULES.maxWithdrawalUsdt),
                        });
                    }}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 4 Fintech Liquidity & Treasury KPI Cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Pending Review"
          value={`${totalPendingEtb.toLocaleString()} ETB`}
          sub={`${counts.pending} student request${counts.pending !== 1 ? "s" : ""} waiting`}
          icon={Clock}
          accent="amber"
          pulseDot={counts.pending > 0}
          active={filter === "pending"}
          onClick={() => setFilter("pending")}
        />
        <AdminKpiCard
          label="Approved (Ready)"
          value={`${totalApprovedEtb.toLocaleString()} ETB`}
          sub={`${counts.approved} liquidity reserve ready`}
          icon={CheckCircle2}
          accent="blue"
          active={filter === "approved"}
          onClick={() => setFilter("approved")}
        />
        <AdminKpiCard
          label="Disbursed to Date"
          value={`${totalPaidEtb.toLocaleString()} ETB`}
          sub={`${counts.paid} completed payouts`}
          icon={Building2}
          accent="emerald"
          active={filter === "paid"}
          onClick={() => setFilter("paid")}
        />
        <AdminKpiCard
          label="Total Platform Volume"
          value={`${totalAllEtb.toLocaleString()} ETB`}
          sub={`${withdrawals.length} all-time requests`}
          icon={Banknote}
          accent="violet"
          active={filter === "all"}
          onClick={() => setFilter("all")}
        />
      </div>

      {/* ── Liquidity & Payment Provider Allocation Gauge ── */}
      <div className="admin-3d-card rounded-2xl bg-card p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-brand-gold" />
            <p className="font-semibold text-slate-900 dark:text-white text-sm">
              Disbursement Channel &amp; Provider Distribution
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Disbursed:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                {totalAllEtb > 0 ? Math.round((totalPaidEtb / totalAllEtb) * 100) : 0}%
              </strong>
            </span>
            <span>·</span>
            <span>
              Pending Liquidity:{" "}
              <strong className="text-amber-600 dark:text-amber-400 font-mono font-bold">
                {(totalPendingEtb + totalApprovedEtb).toLocaleString()} ETB
              </strong>
            </span>
          </div>
        </div>

        {/* Visual Multi-Segment Provider Bar */}
        <div className="h-3 w-full rounded-full bg-muted overflow-hidden flex">
          <div
            title={`CBE: ${providerStats.cbe.amount} ETB (${providerStats.cbe.pct}%)`}
            style={{ width: `${providerStats.cbe.pct}%` }}
            className="bg-purple-600 h-full transition-all"
          />
          <div
            title={`Awash: ${providerStats.awash.amount} ETB (${providerStats.awash.pct}%)`}
            style={{ width: `${providerStats.awash.pct}%` }}
            className="bg-blue-600 h-full transition-all"
          />
          <div
            title={`Dashen: ${providerStats.dashen.amount} ETB (${providerStats.dashen.pct}%)`}
            style={{ width: `${providerStats.dashen.pct}%` }}
            className="bg-indigo-700 h-full transition-all"
          />
          <div
            title={`Binance USDT: ${providerStats.usdt.amount} ETB (${providerStats.usdt.pct}%)`}
            style={{ width: `${providerStats.usdt.pct}%` }}
            className="bg-amber-500 h-full transition-all"
          />
          <div
            title={`Other Ethiopian Banks: ${providerStats.other.amount} ETB (${providerStats.other.pct}%)`}
            style={{ width: `${providerStats.other.pct}%` }}
            className="bg-emerald-500 h-full transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-purple-600" /> Commercial Bank of Ethiopia (
            {providerStats.cbe.pct}%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-blue-600" /> Awash Bank (
            {providerStats.awash.pct}%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-indigo-700" /> Dashen Bank (
            {providerStats.dashen.pct}%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-amber-500" /> Binance USDT (
            {providerStats.usdt.pct}%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-emerald-500" /> Other Banks (
            {providerStats.other.pct}%)
          </span>
        </div>
      </div>

      {/* ── Multi-Select Batch Operations Floating Footer Toolbar (Sticky floating when active) ── */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-sky-500/40 bg-card/95 backdrop-blur-md p-3.5 shadow-2xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-3">
            <Badge className="bg-sky-600 hover:bg-sky-600 text-white font-bold text-xs px-2.5 py-1 shadow-xs tabular-nums">
              {selectedIds.size} Selected
            </Badge>
            <p className="text-xs text-slate-900 dark:text-slate-100 font-semibold">
              Batch value:{" "}
              <strong className="font-mono text-sm text-sky-600 dark:text-sky-400">
                {selectedTotalEtb.toLocaleString()} ETB
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                bulkApproveWithdrawals(Array.from(selectedIds));
                setSelectedIds(new Set());
              }}
              className="h-8 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="size-3.5 mr-1" />
              Approve ({selectedIds.size})
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleOpenBulkPayout}
              className="h-8 text-xs font-bold rounded-lg bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white cursor-pointer shadow-xs"
            >
              <Building2 className="size-3.5 mr-1" />
              Mark Paid ({selectedIds.size})
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleOpenBulkReject}
              className="h-8 text-xs font-bold rounded-lg border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              <XCircle className="size-3.5 mr-1" />
              Reject ({selectedIds.size})
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadWithdrawalsCsv(selectedList, "batch_selected")}
              className="h-8 text-xs rounded-lg border-border bg-card cursor-pointer"
            >
              <Download className="size-3 mr-1" />
              Export
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
              className="h-8 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              Deselect
            </Button>
          </div>
        </div>
      )}

      {/* ── Filters, Search & Bulk Select Controls ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer focus-visible:rounded-full",
                filter === f.key
                  ? f.activeClass
                  : "bg-card border-border text-slate-600 dark:text-slate-300 hover:border-sky-500/40",
              )}
            >
              {f.key === "pending" && counts.pending > 0 && filter !== "pending" && (
                <span className="size-1.5 rounded-full bg-amber-400" />
              )}
              {f.label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                  filter === f.key
                    ? "bg-white/20 text-white"
                    : "bg-muted text-slate-600 dark:text-slate-300",
                )}
              >
                {counts[f.key]}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Method Filter */}
          <Select
            value={methodFilter}
            onValueChange={(v) => setMethodFilter(v as "all" | "bank" | "usdt")}
          >
            <SelectTrigger className="h-9 w-36 bg-card border-border text-xs">
              <SelectValue placeholder="Method" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All Methods
              </SelectItem>
              <SelectItem value="bank" className="text-xs">
                Bank Transfer
              </SelectItem>
              <SelectItem value="usdt" className="text-xs">
                Binance USDT
              </SelectItem>
            </SelectContent>
          </Select>

          {/* Bank Filter */}
          <Select value={bankFilter} onValueChange={setBankFilter}>
            <SelectTrigger className="h-9 w-44 bg-card border-border text-xs">
              <SelectValue placeholder="Bank" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All Banks
              </SelectItem>
              {ethiopianBanks.map((b) => (
                <SelectItem key={b.id} value={b.id} className="text-xs">
                  {b.short}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Sort By */}
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
            <SelectTrigger className="h-9 w-36 bg-card border-border text-xs">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest" className="text-xs">
                Newest First
              </SelectItem>
              <SelectItem value="oldest" className="text-xs">
                Oldest First
              </SelectItem>
              <SelectItem value="amount-desc" className="text-xs">
                Highest Amount
              </SelectItem>
              <SelectItem value="amount-asc" className="text-xs">
                Lowest Amount
              </SelectItem>
            </SelectContent>
          </Select>

          {/* Search Box */}
          <div className="relative min-w-[230px] flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search student, bank, or ID…"
              className="pl-8 h-9 text-xs bg-card border-border"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ── Table Top Bar with Select All & Bulk Copy ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-500">
        <div className="flex items-center gap-2.5">
          <Checkbox
            checked={allVisibleSelected}
            onCheckedChange={toggleSelectAll}
            id="select-all-withdrawals"
          />
          <Label
            htmlFor="select-all-withdrawals"
            className="cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Select All ({visible.length} visible)
          </Label>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopyAccountNumbers}
            className="h-7 text-xs text-sky-600 dark:text-sky-400 hover:text-sky-700 cursor-pointer font-medium"
          >
            <Copy className="size-3 mr-1" />
            Copy Recipient Accounts
          </Button>

          {pendingWithdrawals > 0 && (
            <Button
              size="sm"
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs font-bold rounded-lg cursor-pointer"
              onClick={() => {
                const pendingIds = withdrawals
                  .filter((w) => w.status === "pending")
                  .map((w) => w.id);
                bulkApproveWithdrawals(pendingIds);
              }}
            >
              <CheckCircle2 className="size-3.5" />
              Approve All Pending ({pendingWithdrawals})
            </Button>
          )}
        </div>
      </div>

      {/* ── Requests List ── */}
      {visible.length === 0 ? (
        <AdminEmptyState
          icon={Banknote}
          title="No withdrawal requests match criteria"
          description={
            search
              ? `No requests match "${search}". Try clearing search or filters.`
              : `There are currently no ${filter === "all" ? "" : `${filter} `}requests in the pipeline.`
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((req) => (
            <WithdrawalCard
              key={req.id}
              request={req}
              selected={selectedIds.has(req.id)}
              onToggleSelect={() => toggleSelectOne(req.id)}
              expanded={expandedId === req.id}
              onToggleExpand={() => setExpandedId(expandedId === req.id ? null : req.id)}
              onApprove={() => approveWithdrawal(req.id)}
              onOpenPayoutModal={() => handleOpenSinglePayout(req)}
              onOpenRejectModal={() => handleOpenSingleReject(req)}
            />
          ))}
        </div>
      )}

      {visible.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-5 py-3 text-xs text-slate-500">
          <span>
            Showing <strong className="text-slate-900 dark:text-white">{visible.length}</strong> of{" "}
            {withdrawals.length} total requests
          </span>
          <span>
            Filtered Total Volume:{" "}
            <strong className="text-indigo-600 dark:text-indigo-400 font-mono font-bold text-sm">
              {visible.reduce((s, w) => s + w.amountEtb, 0).toLocaleString()} ETB
            </strong>
          </span>
        </div>
      )}

      {/* ── Payout Confirmation & Reference Modal ── */}
      <Dialog
        open={Boolean(payoutTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPayoutTarget(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600">
                <Building2 className="size-4" />
              </span>
              <DialogTitle className="text-base font-bold">
                Confirm Settlement & Mark Paid
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs">
              {`Confirm that funds have been transferred to ${payoutTarget?.userName} via ${payoutTarget?.method === "usdt" ? "Binance Pay" : payoutTarget?.bankName}.`}
            </DialogDescription>
          </DialogHeader>

          {payoutTarget && (
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Student Recipient:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {payoutTarget.userName} ({payoutTarget.userId})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Account / Destination:</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {payoutTarget.method === "usdt"
                    ? `Binance UID ${payoutTarget.binanceUid}`
                    : `${payoutTarget.bankName} · ${payoutTarget.accountNumber}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payout Amount:</span>
                <span className="font-serif font-bold text-emerald-600 text-sm">
                  {payoutTarget.method === "usdt"
                    ? `${payoutTarget.amountUsdt} USDT (${payoutTarget.amountEtb} ETB)`
                    : `${payoutTarget.amountEtb.toLocaleString()} ETB`}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <Label htmlFor="payout-reference" className="text-xs font-semibold">
                Bank FT / Transaction Reference (required)
              </Label>
              <Input
                id="payout-reference"
                required
                value={payoutTxRef}
                onChange={(e) => setPayoutTxRef(e.target.value)}
                placeholder="e.g. FT26145890 or Binance TxID"
                className="h-9 text-xs font-mono"
              />
              {!payoutReferenceOk && (
                <p className="text-[11px] text-muted-foreground">
                  Enter the reference from the bank, Telebirr or Binance. The student sees it.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Payment Notes / Remarks (Optional)</Label>
              <Textarea
                value={payoutNotes}
                onChange={(e) => setPayoutNotes(e.target.value)}
                placeholder="Confirmed via Commercial Bank of Ethiopia internet banking..."
                rows={2}
                className="text-xs resize-none"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPayoutTarget(null);
              }}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmPayout}
              disabled={!payoutReferenceOk}
              className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <Check className="size-3.5 mr-1" />
              Confirm Payment & Mark Disbursed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Rejection Confirmation Modal ── */}
      <Dialog
        open={Boolean(rejectTarget) || isBulkRejectOpen}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setIsBulkRejectOpen(false);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <span className="flex size-8 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600">
                <XCircle className="size-4" />
              </span>
              <DialogTitle className="text-base font-bold">
                {isBulkRejectOpen ? "Reject Selected Requests" : "Reject Withdrawal Request"}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs">
              Rejecting will automatically release and restore the reserved XP balance back to the
              student.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-1">
            <Label className="text-xs font-semibold">Reason for Rejection</Label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REJECTION_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRejectReason(r)}
                  className={cn(
                    "text-[10px] rounded-lg border px-2 py-1 transition cursor-pointer text-left",
                    rejectReason === r
                      ? "border-rose-300 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 font-semibold"
                      : "border-slate-200 dark:border-slate-800 text-slate-600 hover:border-slate-300",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>

            <Textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="State clear reason for student..."
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRejectTarget(null);
                setIsBulkRejectOpen(false);
              }}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmReject}
              className="text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
            >
              Confirm Rejection & Restore XP
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Individual Withdrawal Card Component ───────────────────────────────────

function WithdrawalCard({
  request,
  selected,
  onToggleSelect,
  expanded,
  onToggleExpand,
  onApprove,
  onOpenPayoutModal,
  onOpenRejectModal,
}: {
  request: WithdrawalRequest;
  selected: boolean;
  onToggleSelect: () => void;
  expanded: boolean;
  onToggleExpand: () => void;
  onApprove: () => void;
  onOpenPayoutModal: () => void;
  onOpenRejectModal: () => void;
}) {
  const bank = request.bankId ? getBankById(request.bankId) : undefined;
  const isUsdt = request.method === "usdt";
  const cfg = STATUS_CONFIG[request.status];
  const StatusIcon = cfg.icon;

  const initials = request.userName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Copied ${label} to clipboard!`, { description: text });
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border bg-white dark:bg-slate-900 shadow-sm transition-all duration-200 hover:shadow-md border-l-4",
        cfg.row,
        selected && "ring-2 ring-indigo-500",
      )}
    >
      <div className={cn("h-0.5 w-full", cfg.stripe)} />

      <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
        {/* Row Checkbox */}
        <div className="shrink-0 flex items-center pr-1">
          <Checkbox checked={selected} onCheckedChange={onToggleSelect} />
        </div>

        {/* Student Profile Info */}
        <div className="flex items-center gap-3 min-w-[200px] flex-1">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/10 to-amber-500/10 font-bold text-slate-900 dark:text-white text-sm border border-slate-200/50">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="font-bold text-slate-900 dark:text-white text-sm leading-tight truncate">
                {request.userName}
              </p>
              <span title="Enrolled Student">
                <UserCheck className="size-3.5 text-emerald-500 shrink-0" />
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">{request.university}</p>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="font-mono text-[10px] text-slate-400">{request.id}</span>
              <button
                type="button"
                onClick={() => handleCopyText(request.id, "Request ID")}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                title="Copy Request ID"
              >
                <Copy className="size-2.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Payment Destination (Bank or Binance) */}
        <div className="flex items-center gap-3 min-w-[200px] flex-1">
          {isUsdt ? <UsdtLogo size="sm" /> : bank && <BankLogo bank={bank} size="sm" />}
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {isUsdt ? "USDT via Binance Pay" : request.bankName}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {isUsdt ? "Binance Account" : request.accountName || request.userName}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isUsdt ? request.binanceUid : request.accountNumber}
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    (isUsdt ? request.binanceUid : request.accountNumber) ?? "",
                    isUsdt ? "Binance UID" : "Account Number",
                  )
                }
                className="text-indigo-600 hover:text-indigo-700 cursor-pointer"
                title="Copy account number"
              >
                <Copy className="size-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Amount & XP */}
        <div className="shrink-0 text-right min-w-[110px]">
          <p className="font-serif text-2xl font-bold text-slate-900 dark:text-white leading-tight">
            {isUsdt ? request.amountUsdt : request.amountEtb.toLocaleString()}
            <span className="ml-1 text-xs font-normal text-slate-400">
              {isUsdt ? "USDT" : "ETB"}
            </span>
          </p>
          <p className="text-[11px] text-slate-400 font-mono">
            −{request.xpDeducted.toLocaleString()} XP
          </p>
        </div>

        {/* Status + Time */}
        <div className="shrink-0 text-right min-w-[130px]">
          <Badge variant="secondary" className={cn("text-xs gap-1 mb-1 font-semibold", cfg.badge)}>
            <StatusIcon className="size-3" />
            {cfg.label}
          </Badge>
          <p className="text-[10px] text-slate-400 leading-tight">{request.requestedAt}</p>
          {request.processedAt && (
            <p className="text-[10px] text-slate-400 mt-0.5">
              {processedLabel(request.status)} {request.processedAt}
            </p>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {request.status === "pending" && (
            <Button
              size="sm"
              onClick={onApprove}
              className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs cursor-pointer"
            >
              <CheckCircle2 className="size-3.5 mr-1" /> Approve
            </Button>
          )}

          {request.status === "approved" && (
            <Button
              size="sm"
              onClick={onOpenPayoutModal}
              className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs cursor-pointer"
            >
              <Building2 className="size-3.5 mr-1" /> Mark Paid
            </Button>
          )}

          {(request.status === "pending" || request.status === "approved") && (
            <Button
              size="sm"
              variant="outline"
              onClick={onOpenRejectModal}
              className="h-8 text-xs text-rose-600 hover:bg-rose-50 border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Reject
            </Button>
          )}

          {request.status === "paid" && request.transactionReference && (
            <button
              type="button"
              onClick={() => handleCopyText(request.transactionReference!, "Transaction Ref")}
              className="flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-1 rounded-lg border border-emerald-200 cursor-pointer"
              title="Click to copy FT transaction reference"
            >
              <span>Ref: {request.transactionReference}</span>
              <Copy className="size-2.5" />
            </button>
          )}

          {/* Details toggle */}
          <button
            type="button"
            onClick={onToggleExpand}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-400 hover:text-slate-700 transition cursor-pointer"
            title="Expand Details"
          >
            {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Audit Details & Notes */}
      {expanded && (
        <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-5 space-y-4 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Student ID
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                {request.userId}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Account Holder
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                {request.accountName || request.userName}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Transaction Reference
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                {request.transactionReference || "Pending Disbursement"}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {processedLabel(request.status)}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                {request.processedAt || "—"}
              </p>
            </div>
          </div>

          {request.adminNote && (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Admin Audit Note
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300">{request.adminNote}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800">
            <span className="text-[11px] text-slate-400">
              Submitted: {request.requestedAt} · Verified University: {request.university}
            </span>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleCopyText(
                    `${request.userName} - ${request.amountEtb} ETB to ${request.bankName || "Binance"} (${request.accountNumber || request.binanceUid})`,
                    "Full Transfer Info",
                  )
                }
                className="h-7 text-xs"
              >
                <Copy className="size-3 mr-1" /> Copy All Details
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
