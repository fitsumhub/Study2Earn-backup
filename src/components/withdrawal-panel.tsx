import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clipboard,
  ClipboardCheck,
  Clock,
  Coins,
  Copy,
  Hash,
  History,
  IdCard,
  Info,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { BankLogo } from "@/components/bank-logo";
import { BinanceLogo, UsdtTokenGlyph } from "@/components/binance-logo";
import { UsdtLogo } from "@/components/usdt-logo";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { useWithdrawals } from "@/hooks/use-withdrawals";
import { buildDefaultAdminData, readAdminData, subscribeAdminData } from "@/lib/admin-store";
import type { AdminSettings } from "@/lib/admin-types";
import { ethiopianBanks, getBankById, type EthiopianBank } from "@/lib/ethiopian-banks";
import {
  calcEtbToXp,
  calcUsdtToXp,
  calcXpPerUsdt,
  calcXpToEtb,
  calcXpToUsdt,
} from "@/lib/rewards-control-store";
import {
  isValidBinanceUid,
  type WithdrawalMethod,
  type WithdrawalRequest,
  type WithdrawalStatus,
} from "@/lib/withdrawal-data";
import { cn } from "@/lib/utils";

// Distinct channel tabs for seamless Ethiopian student UX
export type PayoutChannel = "telebirr" | "bank" | "usdt";

const statusStyles: Record<WithdrawalRequest["status"], string> = {
  pending:
    "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60 ring-1 ring-amber-300/40",
  approved:
    "bg-blue-50 text-blue-800 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60",
  rejected:
    "bg-red-50 text-red-800 border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 font-semibold",
};

const statusLabels: Record<WithdrawalRequest["status"], string> = {
  pending: "Pending Review",
  approved: "Approved & Queueing",
  rejected: "Rejected",
  paid: "Paid & Disbursed",
};

// Preset quick amounts
const ETB_PRESETS = [50, 100, 250, 500, 1000];
const USDT_PRESETS = [3, 5, 10, 25];

// Verified student payout notifications matching verified NBE & Binance disbursements
const VERIFIED_SETTLEMENTS = [
  {
    id: "vs-1",
    channel: "bank" as const,
    bankId: "awash",
    student: "Kidus Yohannes",
    campus: "Jimma University (Technology)",
    amount: "350 ETB",
    destination: "Awash Bank Ac...",
    timeAgo: "3M AGO",
    feeLabel: "0% Fee",
    feeSub: "Instant Switch",
    network: "NBE REAL-TIME NETWORK",
  },
  {
    id: "vs-2",
    channel: "usdt" as const,
    bankId: "binance",
    student: "Meron Tadesse",
    campus: "Addis Ababa University (Health Sciences)",
    amount: "30 USDT",
    destination: "Binance UID (1342454674)",
    timeAgo: "11M AGO",
    feeLabel: "Zero Gas",
    feeSub: "Binance Pay",
    network: "BINANCE PAY INTERNAL NETWORK",
  },
  {
    id: "vs-3",
    channel: "telebirr" as const,
    bankId: "telebirr",
    student: "Abel Bekele",
    campus: "Hawassa University (Economics)",
    amount: "500 ETB",
    destination: "Telebirr Mobile (0911••••89)",
    timeAgo: "24M AGO",
    feeLabel: "0% Fee",
    feeSub: "Instant Switch",
    network: "ETHIO TELECOM MOBILE MONEY",
  },
  {
    id: "vs-4",
    channel: "bank" as const,
    bankId: "cbe",
    student: "Selamawit Desta",
    campus: "Bahir Dar University (Engineering)",
    amount: "1,000 ETB",
    destination: "Commercial Bank of Ethiopia (1000••••345)",
    timeAgo: "48M AGO",
    feeLabel: "0% Fee",
    feeSub: "Instant Switch",
    network: "NBE REAL-TIME NETWORK",
  },
  {
    id: "vs-5",
    channel: "bank" as const,
    bankId: "dashen",
    student: "Yared Haile",
    campus: "Mekelle University (Informatics)",
    amount: "250 ETB",
    destination: "Dashen Bank Ac...",
    timeAgo: "1H AGO",
    feeLabel: "0% Fee",
    feeSub: "Instant Switch",
    network: "NBE REAL-TIME NETWORK",
  },
];

function VerifiedSettlementTicker() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % VERIFIED_SETTLEMENTS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const current = VERIFIED_SETTLEMENTS[index];
  const bankObj =
    current.bankId && current.bankId !== "binance" ? getBankById(current.bankId) : null;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-gradient-to-r from-slate-50/90 via-white to-slate-50/90 dark:from-slate-900/90 dark:via-slate-950 dark:to-slate-900/90 p-4 sm:p-5 shadow-xs transition-all duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left Side: Real-time Settlement Notification */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="size-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 grid place-items-center shadow-xs shrink-0 overflow-hidden">
            {current.channel === "usdt" ? (
              <BinanceLogo size="md" />
            ) : bankObj ? (
              <BankLogo bank={bankObj} size="md" />
            ) : (
              <Building2 className="size-5 text-slate-500" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                {current.channel === "usdt"
                  ? "VERIFIED USDT SETTLEMENT"
                  : "VERIFIED BANK SETTLEMENT"}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                {current.timeAgo}
              </span>
            </div>

            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
              <strong className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                {current.amount}
              </strong>{" "}
              transferred to {current.destination}
            </p>

            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {current.student}
              </span>{" "}
              • {current.campus}
            </p>
          </div>
        </div>

        {/* Right Side: Fee Badge & Network Pagination */}
        <div className="flex items-center sm:flex-col sm:items-end justify-between shrink-0 gap-2 sm:gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="size-3.5" />
              {current.feeLabel}
            </span>
            <span className="text-[11px] text-slate-400 hidden sm:inline">{current.feeSub}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[10px] font-mono font-medium text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Building2 className="size-3" />
              {current.network}
            </span>

            {/* Pagination Dots */}
            <div className="flex items-center gap-1">
              {VERIFIED_SETTLEMENTS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setIndex(idx)}
                  title={`View settlement ${idx + 1}`}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    index === idx
                      ? "w-5 bg-emerald-500 dark:bg-emerald-400"
                      : "w-1.5 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400",
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export type WithdrawalPrefill = {
  method: WithdrawalMethod;
  amountEtb?: number;
  amountUsdt?: number;
};

// Top prominent banks for rapid selection
const TOP_BANK_IDS = ["cbe", "awash", "dashen", "abyssinia"];

const DEFAULT_ADMIN_SETTINGS: AdminSettings = buildDefaultAdminData().settings;
let cachedAdminSettings: AdminSettings = DEFAULT_ADMIN_SETTINGS;

function refreshAdminSettingsCache() {
  cachedAdminSettings = readAdminData().settings;
}

function subscribeAdminSettings(cb: () => void) {
  refreshAdminSettingsCache();
  return subscribeAdminData(() => {
    refreshAdminSettingsCache();
    cb();
  });
}

function getAdminSettingsSnapshot(): AdminSettings {
  return cachedAdminSettings;
}

function getAdminSettingsServerSnapshot(): AdminSettings {
  return DEFAULT_ADMIN_SETTINGS;
}

export function WithdrawalPanel({
  availableXp,
  prefill,
}: {
  availableXp: number;
  /** Set by a catalog "redeem" shortcut to jump straight to a pre-filled request. */
  prefill?: WithdrawalPrefill | null;
}) {
  const { user } = useAuth();
  const { myRequests, pendingXp, submitWithdrawal } = useWithdrawals();
  const { config: rewardsControl } = useRewardsControl();
  const adminSettings = useSyncExternalStore(
    subscribeAdminSettings,
    getAdminSettingsSnapshot,
    getAdminSettingsServerSnapshot,
  );

  const xpPerEtb = rewardsControl.xpPerEtb;
  const etbPerUsdt = rewardsControl.etbPerUsdt;
  const xpPerUsdt = calcXpPerUsdt(rewardsControl);
  const minEtb = rewardsControl.minWithdrawalEtb;
  const maxCapEtb = rewardsControl.maxWithdrawalEtb;
  const minUsdt = rewardsControl.minWithdrawalUsdt;
  const maxCapUsdt = rewardsControl.maxWithdrawalUsdt;

  const bankChannelEnabled = adminSettings.withdrawalsEnabled ?? true;
  const enabledBankIds = useMemo(
    () => adminSettings.enabledBanks ?? ethiopianBanks.map((b) => b.id),
    [adminSettings.enabledBanks],
  );
  const telebirrEnabled = bankChannelEnabled && enabledBankIds.includes("telebirr");
  const availableCommercialBanks = useMemo(
    () =>
      bankChannelEnabled
        ? ethiopianBanks.filter((b) => b.id !== "telebirr" && enabledBankIds.includes(b.id))
        : [],
    [bankChannelEnabled, enabledBankIds],
  );
  const bankTransferEnabled = bankChannelEnabled && availableCommercialBanks.length > 0;
  const usdtEnabled = adminSettings.usdtWithdrawalsEnabled ?? true;

  // Active channel: Telebirr, Commercial Bank, or Binance USDT
  const [channel, setChannel] = useState<PayoutChannel>(() =>
    telebirrEnabled ? "telebirr" : bankTransferEnabled ? "bank" : "usdt",
  );

  // Bank transfer states
  const [selectedBankId, setSelectedBankId] = useState<string>(
    () => availableCommercialBanks[0]?.id ?? "cbe",
  );
  const [accountName, setAccountName] = useState(user?.name ?? "");
  const [accountNumber, setAccountNumber] = useState("");
  const [amountEtb, setAmountEtb] = useState(minEtb);

  // Telebirr specific phone number
  const [telebirrPhone, setTelebirrPhone] = useState("");

  // USDT / Binance form state
  const [binanceUid, setBinanceUid] = useState("");
  const [amountUsdt, setAmountUsdt] = useState(minUsdt);

  // Search filter for the extended bank list
  const [bankSearch, setBankSearch] = useState("");

  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (channel === "telebirr" && !telebirrEnabled) {
      if (bankTransferEnabled) setChannel("bank");
      else if (usdtEnabled) setChannel("usdt");
    } else if (channel === "bank" && !bankTransferEnabled) {
      if (telebirrEnabled) setChannel("telebirr");
      else if (usdtEnabled) setChannel("usdt");
    } else if (channel === "usdt" && !usdtEnabled) {
      if (telebirrEnabled) setChannel("telebirr");
      else if (bankTransferEnabled) setChannel("bank");
    }
  }, [channel, telebirrEnabled, bankTransferEnabled, usdtEnabled]);

  useEffect(() => {
    if (
      availableCommercialBanks.length > 0 &&
      !availableCommercialBanks.some((b) => b.id === selectedBankId)
    ) {
      setSelectedBankId(availableCommercialBanks[0].id);
    }
  }, [availableCommercialBanks, selectedBankId]);

  useEffect(() => {
    setAmountEtb((prev) => Math.max(minEtb, Math.min(maxCapEtb, prev)));
  }, [minEtb, maxCapEtb]);

  useEffect(() => {
    setAmountUsdt((prev) => Math.max(minUsdt, Math.min(maxCapUsdt, prev)));
  }, [minUsdt, maxCapUsdt]);

  useEffect(() => {
    if (user?.name && !accountName) {
      setAccountName(user.name);
    }
  }, [user?.name, accountName]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.method === "usdt") {
      if (usdtEnabled) setChannel("usdt");
      if (prefill.amountUsdt) setAmountUsdt(Math.max(minUsdt, prefill.amountUsdt));
    } else {
      if (bankTransferEnabled) setChannel("bank");
      else if (telebirrEnabled) setChannel("telebirr");
      if (prefill.amountEtb) setAmountEtb(Math.max(minEtb, prefill.amountEtb));
    }
  }, [prefill, usdtEnabled, bankTransferEnabled, telebirrEnabled, minEtb, minUsdt]);

  // Balance calculations
  const spendableXp = Math.max(0, availableXp - pendingXp);
  const maxEtb = Math.max(0, Math.min(maxCapEtb, calcXpToEtb(spendableXp, rewardsControl)));
  const maxUsdt = Math.max(0, Math.min(maxCapUsdt, calcXpToUsdt(spendableXp, rewardsControl)));

  const xpCostBank = calcEtbToXp(amountEtb, rewardsControl);
  const xpCostUsdt = calcUsdtToXp(amountUsdt, rewardsControl);

  // Active bank object
  const activeBank = useMemo(() => {
    if (channel === "telebirr") return getBankById("telebirr")!;
    return (
      availableCommercialBanks.find((b) => b.id === selectedBankId) ??
      availableCommercialBanks[0] ??
      getBankById("cbe")!
    );
  }, [channel, selectedBankId, availableCommercialBanks]);

  // Phone validation for Telebirr: 09... or 07... or +251... (minimum 9 digits)
  const isValidTelebirrPhone = useMemo(() => {
    const clean = telebirrPhone.trim().replace(/[\s-]/g, "");
    return /^(09|07|\+2519|\+2517)\d{8}$/.test(clean);
  }, [telebirrPhone]);

  // Submission validation
  const canSubmitTelebirr =
    telebirrEnabled &&
    amountEtb >= minEtb &&
    amountEtb <= maxEtb &&
    accountName.trim().length >= 2 &&
    isValidTelebirrPhone;

  const canSubmitBank =
    bankTransferEnabled &&
    amountEtb >= minEtb &&
    amountEtb <= maxEtb &&
    accountNumber.trim().length >= 8 &&
    accountName.trim().length >= 2;

  const canSubmitUsdt =
    usdtEnabled && amountUsdt >= minUsdt && amountUsdt <= maxUsdt && isValidBinanceUid(binanceUid);

  const canSubmit =
    channel === "telebirr" ? canSubmitTelebirr : channel === "bank" ? canSubmitBank : canSubmitUsdt;

  const handlePasteUid = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.replace(/[^\d]/g, "");
      if (cleaned) {
        setBinanceUid(cleaned);
        toast.success("Pasted Binance UID from clipboard!");
      } else {
        toast.error("No numeric UID found in clipboard");
      }
    } catch {
      toast.error("Please paste your UID manually");
    }
  };

  const handleCopyUid = () => {
    if (binanceUid) {
      navigator.clipboard.writeText(binanceUid);
      toast.success("Binance UID copied to clipboard");
    }
  };

  const handleConfirmedSubmit = () => {
    let result;

    if (channel === "telebirr") {
      result = submitWithdrawal(
        {
          method: "bank",
          bankId: "telebirr",
          accountNumber: telebirrPhone.trim(),
          accountName: accountName.trim(),
          amountEtb,
        },
        spendableXp,
      );
    } else if (channel === "bank") {
      result = submitWithdrawal(
        {
          method: "bank",
          bankId: selectedBankId,
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
          amountEtb,
        },
        spendableXp,
      );
    } else {
      result = submitWithdrawal(
        {
          method: "usdt",
          binanceUid: binanceUid.trim(),
          amountUsdt,
        },
        spendableXp,
      );
    }

    setConfirmOpen(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    if (channel === "telebirr") {
      toast.success("Telebirr payout request submitted!", {
        description: `${amountEtb} ETB to Telebirr (${telebirrPhone.trim()}) · Estimated 15–30 min.`,
      });
      setTelebirrPhone("");
      setAmountEtb(minEtb);
    } else if (channel === "bank") {
      toast.success("Bank withdrawal submitted!", {
        description: `${amountEtb} ETB to ${activeBank.name} · Pending admin verification.`,
      });
      setAccountNumber("");
      setAmountEtb(minEtb);
    } else {
      toast.success("USDT Binance request submitted!", {
        description: `${amountUsdt} USDT to Binance UID ${binanceUid.trim()}.`,
      });
      setBinanceUid("");
      setAmountUsdt(minUsdt);
    }
  };

  // Filtered banks for extended selection
  const filteredBanks = useMemo(() => {
    const q = bankSearch.toLowerCase().trim();
    return availableCommercialBanks.filter(
      (b) => !q || b.name.toLowerCase().includes(q) || b.short.toLowerCase().includes(q),
    );
  }, [availableCommercialBanks, bankSearch]);

  const topBanks = useMemo(
    () => availableCommercialBanks.filter((b) => TOP_BANK_IDS.includes(b.id)),
    [availableCommercialBanks],
  );

  const etbPresets = useMemo(
    () =>
      Array.from(new Set([minEtb, ...ETB_PRESETS]))
        .filter((v) => v >= minEtb && v <= maxCapEtb)
        .sort((a, b) => a - b),
    [minEtb, maxCapEtb],
  );

  const usdtPresets = useMemo(
    () =>
      Array.from(new Set([minUsdt, ...USDT_PRESETS]))
        .filter((v) => v >= minUsdt && v <= maxCapUsdt)
        .sort((a, b) => a - b),
    [minUsdt, maxCapUsdt],
  );

  const allChannelsPaused = !telebirrEnabled && !bankTransferEnabled && !usdtEnabled;

  return (
    <section className="space-y-8 animate-in fade-in-0 duration-300">
      {/* ─── Header & Conversion Index HUD ───────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              <ShieldCheck className="size-3.5" />
              Verified NBE Payout Settlement
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-400 border border-blue-500/20">
              <Zap className="size-3" />
              0% Platform Fee
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Withdraw Study Earnings
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-xl">
            Convert your earned XP into real Ethiopian Birr via Telebirr and Commercial Banks, or
            Binance USDT. Guaranteed {xpPerEtb} XP = 1.00 ETB.
          </p>
        </div>

        {/* Live Treasury Rate Pill */}
        <div className="flex flex-col sm:items-end gap-1 shrink-0 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
              1 ETB = {xpPerEtb} XP
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
              1 USDT = {etbPerUsdt} ETB
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Min. Cashout:{" "}
            <strong className="text-slate-700 dark:text-slate-300">
              {minEtb} ETB ({minEtb * xpPerEtb} XP)
            </strong>
          </p>
        </div>
      </div>

      {allChannelsPaused && (
        <div className="rounded-2xl border border-amber-300/80 bg-amber-50/90 dark:border-amber-800/70 dark:bg-amber-950/30 px-5 py-4 flex items-start gap-3">
          <AlertCircle className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
              Withdrawals Temporarily Paused by Admin
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300/90 mt-0.5">
              All cashout channels are currently undergoing scheduled treasury maintenance. You can
              still track your existing payout requests below.
            </p>
          </div>
        </div>
      )}

      {prefill && (
        <div className="rounded-2xl border border-brand-gold/40 bg-brand-gold/10 dark:bg-amber-500/10 dark:border-amber-500/30 px-5 py-3.5 text-sm text-slate-800 dark:text-slate-200 flex items-center gap-3">
          <Sparkles className="size-5 text-brand-gold shrink-0" />
          <p>
            Completing your redemption for{" "}
            <strong className="font-bold text-slate-900 dark:text-white">
              {prefill.method === "bank"
                ? `${prefill.amountEtb} ETB`
                : `${prefill.amountUsdt} USDT`}
            </strong>{" "}
            — confirm your delivery channel below to dispatch funds.
          </p>
        </div>
      )}

      {/* ─── Wallet Balance Overview Cards ───────────────────────────── */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Available Spendable XP
            </span>
            <Wallet className="size-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {spendableXp.toLocaleString()}{" "}
            <span className="text-xs font-semibold text-slate-400">XP</span>
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            ≈ {calcXpToEtb(spendableXp, rewardsControl).toLocaleString()} ETB (
            {calcXpToUsdt(spendableXp, rewardsControl).toFixed(2)} USDT)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Reserved in Review
            </span>
            <Clock className="size-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {pendingXp.toLocaleString()}{" "}
            <span className="text-xs font-semibold text-slate-400">XP</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {pendingXp > 0
              ? `≈ ${calcXpToEtb(pendingXp, rewardsControl)} ETB in transit`
              : "No pending withdrawals"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Settlement Speed
            </span>
            <Zap className="size-4 text-blue-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            15m – 24h
          </p>
          <p className="mt-1 text-xs text-blue-600 dark:text-blue-400 font-medium">
            Telebirr (Instant) · CBE (Daily) · Binance (Instant)
          </p>
        </div>
      </div>

      {/* ─── Verified Student Settlement Proof Ticker ──────────────────── */}
      <VerifiedSettlementTicker />

      {/* ─── Primary Channel Switcher ─────────────────────────────────── */}
      <div className="space-y-3">
        <Label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Choose Disbursement Channel
        </Label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Telebirr Button */}
          <button
            type="button"
            disabled={!telebirrEnabled}
            onClick={() => setChannel("telebirr")}
            className={cn(
              "flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all duration-150 relative overflow-hidden",
              !telebirrEnabled
                ? "opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                : channel === "telebirr"
                  ? "border-[#0082cb] bg-[#0082cb]/5 ring-2 ring-[#0082cb]/20 dark:bg-[#0082cb]/10 cursor-pointer"
                  : "border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 cursor-pointer",
            )}
          >
            <div className="size-11 rounded-xl bg-[#0082cb]/10 grid place-items-center shrink-0 border border-[#0082cb]/20">
              <Smartphone className="size-5 text-[#0082cb]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">Telebirr</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[10px] font-bold",
                    telebirrEnabled
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-500",
                  )}
                >
                  {telebirrEnabled ? "⚡ 15–30m" : "Paused"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Direct to mobile phone number
              </p>
            </div>
          </button>

          {/* Commercial Bank Button */}
          <button
            type="button"
            disabled={!bankTransferEnabled}
            onClick={() => setChannel("bank")}
            className={cn(
              "flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all duration-150 relative overflow-hidden",
              !bankTransferEnabled
                ? "opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                : channel === "bank"
                  ? "border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy/20 dark:border-indigo-500 dark:bg-indigo-500/10 cursor-pointer"
                  : "border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 cursor-pointer",
            )}
          >
            <div className="size-11 rounded-xl bg-slate-100 dark:bg-slate-800 grid place-items-center shrink-0 border border-slate-200 dark:border-slate-700">
              <Building2 className="size-5 text-brand-navy dark:text-indigo-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  Bank Transfer
                </span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[10px] font-bold",
                    bankTransferEnabled
                      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-500",
                  )}
                >
                  {bankTransferEnabled ? "CBE / Awash" : "Paused"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {availableCommercialBanks.length} licensed Ethiopian bank
                {availableCommercialBanks.length === 1 ? "" : "s"}
              </p>
            </div>
          </button>

          {/* Binance USDT Button */}
          <button
            type="button"
            disabled={!usdtEnabled}
            onClick={() => setChannel("usdt")}
            className={cn(
              "flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all duration-150 relative overflow-hidden",
              !usdtEnabled
                ? "opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                : channel === "usdt"
                  ? "border-[#F0B90B] bg-[#F0B90B]/5 ring-2 ring-[#F0B90B]/20 dark:bg-[#F0B90B]/10 cursor-pointer"
                  : "border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 cursor-pointer",
            )}
          >
            <BinanceLogo size="md" className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  Binance USDT
                </span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[10px] font-bold",
                    usdtEnabled
                      ? "bg-amber-500/10 text-amber-600 dark:text-[#F0B90B]"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-500",
                  )}
                >
                  {usdtEnabled ? "0% Gas" : "Paused"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Direct to Binance UID · Crypto
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* ─── Form Workspace Grid ──────────────────────────────────────── */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Column: Channel Details & Selection (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {channel === "telebirr" && (
            <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 sm:p-7 shadow-xs space-y-6">
              <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-[#0082cb]/10 via-[#0082cb]/5 to-transparent p-4 border border-[#0082cb]/20">
                <BankLogo bank={getBankById("telebirr")!} size="lg" />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Telebirr Instant Mobile Money
                    </h3>
                    <Badge
                      variant="outline"
                      className="border-[#0082cb]/40 text-[#0082cb] bg-[#0082cb]/5 text-[10px]"
                    >
                      Ethio Telecom
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Funds land directly in your Telebirr wallet within 15–30 minutes after review.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label
                    htmlFor="telebirr-name"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Full Registered Name (on Telebirr)
                  </Label>
                  <Input
                    id="telebirr-name"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="e.g. Abebe Balcha"
                    className="mt-1.5 bg-white dark:bg-slate-950 dark:border-slate-800 dark:text-white"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Must match your official Ethio Telecom subscriber account name.
                  </p>
                </div>

                <div>
                  <Label
                    htmlFor="telebirr-phone"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Telebirr Phone Number
                  </Label>
                  <div className="relative mt-1.5">
                    <Phone className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="telebirr-phone"
                      type="tel"
                      value={telebirrPhone}
                      onChange={(e) => setTelebirrPhone(e.target.value)}
                      placeholder="0912345678 or 0712345678"
                      className="pl-9 font-mono bg-white dark:bg-slate-950 dark:border-slate-800 dark:text-white"
                    />
                  </div>
                  {telebirrPhone.length > 0 && !isValidTelebirrPhone && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <AlertCircle className="size-3.5 shrink-0" />
                      Enter a valid Ethiopian phone number (e.g. 0911223344 or 0711223344)
                    </p>
                  )}
                  {isValidTelebirrPhone && (
                    <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="size-3.5 shrink-0" />
                      Valid Telebirr mobile number format
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {channel === "bank" && (
            <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 sm:p-7 shadow-xs space-y-6">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Select Commercial Bank
                </Label>
                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {topBanks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBankId(b.id)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-2.5 transition-all",
                        selectedBankId === b.id
                          ? "border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy/20 dark:border-indigo-400 dark:bg-indigo-500/10"
                          : "border-slate-200/80 bg-slate-50/60 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-slate-800",
                      )}
                    >
                      <BankLogo bank={b} size="sm" />
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                        {b.short}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Extended Bank Search or Grid */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Other Ethiopian Licensed Banks:
                  </span>
                  <input
                    type="text"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search bank name..."
                    className="text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-slate-700 dark:text-slate-300 placeholder:text-slate-400 focus:outline-hidden"
                  />
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                  {filteredBanks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBankId(b.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center transition-all",
                        selectedBankId === b.id
                          ? "border-brand-navy bg-brand-navy/5 ring-1 ring-brand-navy/20 dark:border-indigo-400 dark:bg-indigo-500/10"
                          : "border-slate-100 hover:border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-950/40",
                      )}
                    >
                      <BankLogo bank={b} size="sm" />
                      <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-300 truncate w-full">
                        {b.short}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Selected Bank Preview */}
              <div className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <BankLogo bank={activeBank} size="md" />
                <div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">
                    {activeBank.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Cleared through NBE Real-Time Gross Settlement (RTGS)
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label
                    htmlFor="bank-acc-name"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Account Holder Full Name
                  </Label>
                  <Input
                    id="bank-acc-name"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Full name as appears on your bank book / app"
                    className="mt-1.5 bg-white dark:bg-slate-950 dark:border-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <Label
                    htmlFor="bank-acc-num"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Account Number
                  </Label>
                  <Input
                    id="bank-acc-num"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="e.g. 1000123456789"
                    className="mt-1.5 font-mono bg-white dark:bg-slate-950 dark:border-slate-800 dark:text-white"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Minimum 8 characters. Must match the account holder name above.
                  </p>
                </div>
              </div>
            </div>
          )}

          {channel === "usdt" && (
            <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 sm:p-7 shadow-xs space-y-6">
              {/* Binance Brand Header Card */}
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1E2329] via-[#181A20] to-[#0E1013] p-5 border border-[#F0B90B]/30 text-white shadow-md">
                <div className="pointer-events-none absolute -right-6 -top-6 size-36 rounded-full bg-[#F0B90B]/10 blur-2xl" />
                <div className="flex items-center gap-4 relative z-10">
                  <BinanceLogo size="lg" className="shadow-lg shadow-[#F0B90B]/25 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-1.5">
                        Binance Pay
                        <span className="text-xs font-normal text-slate-400">(Zero Gas Fees)</span>
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F0B90B]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#F0B90B] border border-[#F0B90B]/30 shadow-xs">
                        <Zap className="size-3 fill-[#F0B90B]" />
                        Instant Internal Transfer
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Disbursed directly to your numeric Binance User ID (UID). Safe, private, and
                      instant.
                    </p>
                  </div>
                </div>

                {/* Network Status Pill */}
                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-2 text-emerald-400 font-medium">
                    <span className="relative flex size-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full size-2 bg-emerald-500" />
                    </span>
                    Binance Pay Network: Operational
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#F0B90B] font-semibold bg-[#F0B90B]/10 px-2 py-0.5 rounded-full border border-[#F0B90B]/20">
                    <CheckCircle2 className="size-3" />
                    0% Gas Fee
                  </span>
                </div>
              </div>

              {/* Your Numeric Binance UID Input Area */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="binance-uid-input"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                  >
                    <Hash className="size-3.5 text-amber-500" />
                    Your Numeric Binance UID
                  </Label>
                  <button
                    type="button"
                    onClick={handlePasteUid}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-[#F0B90B] transition-colors"
                  >
                    <Clipboard className="size-3.5" />
                    Paste UID
                  </button>
                </div>

                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                    <IdCard className="size-4 text-slate-400 dark:text-slate-500" />
                  </div>
                  <Input
                    id="binance-uid-input"
                    value={binanceUid}
                    onChange={(e) => setBinanceUid(e.target.value.replace(/[^\d]/g, ""))}
                    placeholder="e.g. 1342454674"
                    inputMode="numeric"
                    className="pl-10 font-mono text-base tracking-wider bg-white dark:bg-slate-950 dark:border-slate-800 dark:text-white pr-20"
                  />
                  {binanceUid && (
                    <button
                      type="button"
                      onClick={() => setBinanceUid("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Validation and Feedback Message */}
                {binanceUid.length > 0 && !isValidBinanceUid(binanceUid) && (
                  <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5 font-medium">
                    <AlertCircle className="size-3.5 shrink-0" />
                    Binance UID must be between 6 and 12 numeric digits ({binanceUid.length} digits
                    entered).
                  </p>
                )}
                {binanceUid.length > 0 && isValidBinanceUid(binanceUid) && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    Valid Binance UID format ({binanceUid.length} digits)
                  </p>
                )}

                {/* Interactive Live Binance Profile Card Mockup */}
                {binanceUid.length >= 6 && (
                  <div className="rounded-2xl bg-[#1E2329] border border-[#F0B90B]/30 p-4 text-white shadow-xs animate-in fade-in-0 duration-200">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <BinanceLogo size="sm" />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-sm text-white">
                              {user?.name ?? "Binance Scholar"}
                            </span>
                            <span
                              className="size-4 rounded-full bg-[#F0B90B] text-[#1E2329] grid place-items-center text-[10px] font-black"
                              title="Verified Account"
                            >
                              ✓
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-xs font-mono text-[#F0B90B]">
                              UID: <strong className="tracking-wider">{binanceUid}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={handleCopyUid}
                              title="Copy UID"
                              className="text-slate-400 hover:text-white transition-colors"
                            >
                              <Copy className="size-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                      <span className="rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold px-2.5 py-1">
                        Pay Ready
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Step-by-step visual explainer on how to find Binance UID */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    <Info className="size-4 text-[#F0B90B]" /> How to find your Binance UID
                  </p>
                  <span className="text-[11px] font-semibold text-slate-400">3 Quick Steps</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-2.5 shadow-xs relative overflow-hidden group hover:border-[#F0B90B]/50 transition-all">
                    <div className="flex items-center justify-between">
                      <div className="size-9 rounded-xl bg-gradient-to-br from-[#F0B90B]/20 via-[#F0B90B]/10 to-transparent text-[#F0B90B] grid place-items-center border border-[#F0B90B]/30 shadow-xs">
                        <Smartphone className="size-4.5" />
                      </div>
                      <span className="font-mono text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#F0B90B]/15 text-amber-700 dark:text-[#F0B90B] border border-[#F0B90B]/30">
                        Step 01
                      </span>
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white">
                        Open Profile
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed mt-1">
                        Open the Binance App on your phone and tap your Profile icon (top-left).
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-2.5 shadow-xs relative overflow-hidden group hover:border-blue-400/50 transition-all">
                    <div className="flex items-center justify-between">
                      <div className="size-9 rounded-xl bg-gradient-to-br from-blue-500/20 via-blue-500/10 to-transparent text-blue-500 grid place-items-center border border-blue-500/30 shadow-xs">
                        <IdCard className="size-4.5" />
                      </div>
                      <span className="font-mono text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                        Step 02
                      </span>
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white">Locate UID</p>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed mt-1">
                        Your numeric UID is listed right next to your avatar / username.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-2.5 shadow-xs relative overflow-hidden group hover:border-emerald-400/50 transition-all">
                    <div className="flex items-center justify-between">
                      <div className="size-9 rounded-xl bg-gradient-to-br from-emerald-500/20 via-emerald-500/10 to-transparent text-emerald-500 grid place-items-center border border-emerald-500/30 shadow-xs">
                        <ClipboardCheck className="size-4.5" />
                      </div>
                      <span className="font-mono text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        Step 03
                      </span>
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white">
                        Copy & Paste
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed mt-1">
                        Copy and paste it into the form above. Verify carefully before requesting.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20 p-3 text-[11px] text-amber-900 dark:text-amber-300 flex items-center gap-2.5">
                  <div className="size-7 rounded-lg bg-[#F0B90B]/20 text-[#F0B90B] grid place-items-center shrink-0">
                    <ShieldCheck className="size-4" />
                  </div>
                  <p className="leading-snug">
                    <strong>Public UID Only:</strong> Only your public numeric Binance UID is needed
                    for payout. Never share your password, seed phrase, or 2FA codes.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Amount Selection, Calculator & Payout Dispatcher (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 sm:p-7 shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <div className="size-7 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 grid place-items-center text-emerald-600 dark:text-emerald-400">
                  <Coins className="size-4" />
                </div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Withdrawal Amount
                </h3>
              </div>
              {channel === "usdt" ? (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/25 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 shadow-xs">
                  <UsdtTokenGlyph />
                  <span>USDT (Tether)</span>
                </div>
              ) : (
                <span className="text-xs font-semibold text-brand-gold">ETB (Birr)</span>
              )}
            </div>

            {/* Threshold check alert */}
            {channel !== "usdt" && spendableXp < minEtb * xpPerEtb && (
              <div className="rounded-2xl border border-amber-200/90 bg-amber-50/80 dark:border-amber-900/50 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Info className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  Minimum Threshold Not Met
                </p>
                <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                  You need{" "}
                  <strong>{(minEtb * xpPerEtb - spendableXp).toLocaleString()} more XP</strong> to
                  reach the minimum {minEtb} ETB withdrawal payout.
                </p>
              </div>
            )}

            {channel === "usdt" && spendableXp < minUsdt * xpPerUsdt && (
              <div className="rounded-2xl border border-amber-200/90 bg-amber-50/80 dark:border-amber-900/50 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Info className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  Minimum Threshold Not Met
                </p>
                <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                  You need{" "}
                  <strong>{(minUsdt * xpPerUsdt - spendableXp).toLocaleString()} more XP</strong> to
                  reach the minimum {minUsdt} USDT withdrawal payout.
                </p>
              </div>
            )}

            {/* Quick Amount Presets */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Quick Selection Presets
                </Label>
                {channel === "usdt" && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-600 dark:text-[#F0B90B] font-semibold">
                    <span className="size-1.5 rounded-full bg-[#F0B90B]" />1 USDT = {etbPerUsdt} ETB
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {channel !== "usdt"
                  ? etbPresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountEtb(preset)}
                        className={cn(
                          "rounded-xl px-3 py-1.5 text-xs font-bold transition-all border",
                          amountEtb === preset
                            ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800",
                        )}
                      >
                        {preset} ETB
                      </button>
                    ))
                  : usdtPresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountUsdt(preset)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all border",
                          amountUsdt === preset
                            ? "border-[#F0B90B] bg-[#F0B90B] text-[#1E2329] shadow-sm font-extrabold ring-2 ring-[#F0B90B]/30"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800",
                        )}
                      >
                        <UsdtTokenGlyph />
                        <span>{preset} USDT</span>
                      </button>
                    ))}

                {/* Max available button */}
                <button
                  type="button"
                  onClick={() => {
                    if (channel === "usdt") {
                      setAmountUsdt(maxUsdt > 0 ? maxUsdt : minUsdt);
                    } else {
                      setAmountEtb(maxEtb > 0 ? maxEtb : minEtb);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border border-brand-gold/60 bg-brand-gold/10 text-brand-navy dark:text-amber-300 hover:bg-brand-gold/20 transition-all"
                >
                  <Sparkles className="size-3 text-brand-gold shrink-0" />
                  <span>Max Available</span>
                </button>
              </div>
            </div>

            {/* Custom Amount Input */}
            <div>
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="custom-amount-field"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {channel === "usdt" ? "Amount (USDT)" : "Amount (ETB)"}
                </Label>
                <span className="text-xs text-slate-400 font-mono">
                  {channel === "usdt"
                    ? `Min ${minUsdt} · Cap ${maxCapUsdt} USDT`
                    : `Min ${minEtb} · Cap ${maxCapEtb.toLocaleString()} ETB`}
                </span>
              </div>
              <div className="relative mt-1.5">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                  {channel === "usdt" ? (
                    <Coins className="size-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Building2 className="size-4 text-slate-400" />
                  )}
                </div>
                <Input
                  id="custom-amount-field"
                  type="number"
                  min={channel === "usdt" ? minUsdt : minEtb}
                  max={channel === "usdt" ? Math.max(minUsdt, maxUsdt) : Math.max(minEtb, maxEtb)}
                  step="1"
                  value={channel === "usdt" ? amountUsdt : amountEtb}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    if (channel === "usdt") setAmountUsdt(val);
                    else setAmountEtb(val);
                  }}
                  className="pl-10 text-lg font-bold font-mono pr-24 bg-white dark:bg-slate-950 dark:border-slate-800 dark:text-white"
                />
                {channel === "usdt" ? (
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 px-2 py-1 border border-emerald-500/25">
                    <UsdtTokenGlyph />
                    <span className="font-extrabold text-xs text-emerald-700 dark:text-emerald-300">
                      USDT
                    </span>
                  </div>
                ) : (
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-bold text-xs text-slate-400">
                    ETB
                  </span>
                )}
              </div>
              {channel === "usdt" && (
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>≈ {(amountUsdt * etbPerUsdt).toLocaleString()} ETB equivalent</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                    <CheckCircle2 className="size-3" />
                    0% Gas Fee
                  </span>
                </div>
              )}
            </div>

            {/* Live Settlement Math Breakdown */}
            <div className="rounded-2xl border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60 p-4 text-xs space-y-2.5">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-2">
                  <Coins className="size-3.5 text-red-500 shrink-0" />
                  <span>XP to Deduct</span>
                </span>
                <span className="font-mono font-bold text-red-600 dark:text-red-400">
                  −{(channel === "usdt" ? xpCostUsdt : xpCostBank).toLocaleString()} XP
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="size-3.5 text-emerald-500 shrink-0" />
                  <span>Platform Processing Fee</span>
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  0.00 ETB (Free)
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-2">
                  <Clock className="size-3.5 text-blue-500 shrink-0" />
                  <span>Estimated Turnaround</span>
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {channel === "telebirr"
                    ? "15–30 Minutes"
                    : channel === "bank"
                      ? "24–48 Hours"
                      : "Instant (<1h)"}
                </span>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Wallet className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Net You Receive
                  </span>
                </span>
                <div className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    {channel === "usdt" && <UsdtTokenGlyph className="size-4 text-[9px]" />}
                    <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                      {channel === "usdt"
                        ? `${amountUsdt} USDT`
                        : `${amountEtb.toLocaleString()} ETB`}
                    </span>
                  </div>
                  {channel === "usdt" && amountUsdt > 0 && (
                    <p className="text-[10px] text-slate-400 font-mono">
                      ≈ {(amountUsdt * etbPerUsdt).toLocaleString()} ETB
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Submit Action */}
            <Button
              type="button"
              size="lg"
              className="w-full font-bold bg-brand-navy hover:bg-brand-navy/90 dark:bg-indigo-600 dark:hover:bg-indigo-500 shadow-md group transition-all"
              disabled={!canSubmit}
              onClick={() => setConfirmOpen(true)}
            >
              <span>Request Withdrawal</span>
              <ArrowRight className="size-4 ml-2 transition-transform duration-200 group-hover:translate-x-1" />
            </Button>
            <p className="text-center text-[10px] text-slate-400">
              Encrypted transaction review · Powered by Study2Earn Treasury
            </p>
          </div>
        </div>
      </div>

      {/* ─── Confirmation Modal ──────────────────────────────────────── */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="dark:bg-slate-900 dark:border-slate-800 dark:text-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold dark:text-white">
              Confirm Withdrawal Request
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 dark:text-slate-400">
              Please double check your payout destination details. The required XP will be reserved
              from your wallet.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="rounded-2xl border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950 p-4 text-xs space-y-3">
            <div className="flex items-center gap-3">
              {channel === "usdt" ? (
                <BinanceLogo size="md" />
              ) : (
                <BankLogo bank={activeBank} size="sm" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm text-slate-900 dark:text-white">
                  {channel === "telebirr"
                    ? "Ethio Telecom Telebirr"
                    : channel === "bank"
                      ? activeBank.name
                      : "Binance USDT Pay"}
                </p>
                <p className="text-slate-500 dark:text-slate-400 font-mono text-xs">
                  {channel === "telebirr"
                    ? `${accountName} · ${telebirrPhone}`
                    : channel === "bank"
                      ? `${accountName} · ${accountNumber}`
                      : `Binance UID: ${binanceUid}`}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Payout Amount</span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                  {channel === "usdt" ? `${amountUsdt} USDT` : `${amountEtb.toLocaleString()} ETB`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">XP Deduction</span>
                <span className="font-mono text-red-600 dark:text-red-400 font-bold">
                  −{channel === "usdt" ? xpCostUsdt.toLocaleString() : xpCostBank.toLocaleString()}{" "}
                  XP
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Remaining Balance</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                  {channel === "usdt"
                    ? (spendableXp - xpCostUsdt).toLocaleString()
                    : (spendableXp - xpCostBank).toLocaleString()}{" "}
                  XP
                </span>
              </div>
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel className="dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-brand-navy hover:bg-brand-navy/90 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              onClick={handleConfirmedSubmit}
            >
              Confirm & Dispatch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ─── Withdrawal History & Status Tracker ──────────────────────── */}
      <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 sm:p-7 shadow-xs">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-slate-100 dark:bg-slate-800 grid place-items-center text-slate-700 dark:text-slate-300">
              <History className="size-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Withdrawal History & Live Status
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track pending reviews and verified bank disbursements
              </p>
            </div>
          </div>
          {myRequests.length > 0 && (
            <Badge variant="outline" className="border-slate-200 dark:border-slate-800 text-xs">
              {myRequests.length} Total {myRequests.length === 1 ? "Request" : "Requests"}
            </Badge>
          )}
        </div>

        {myRequests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <Coins className="size-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">
              No withdrawal requests yet
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Once you reach {minEtb} ETB ({minEtb * xpPerEtb} XP) by reading curriculum modules and
              passing mock exams, you can request an instant Telebirr or bank payout.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {myRequests.map((req) => {
              const reqBank = req.bankId ? getBankById(req.bankId) : null;
              const isUsdt = req.method === "usdt";

              return (
                <div
                  key={req.id}
                  className="rounded-2xl border border-slate-100 dark:border-slate-800/80 p-5 bg-slate-50/50 dark:bg-slate-950/40 space-y-4 transition-all"
                >
                  <div className="flex flex-wrap items-center gap-4">
                    {isUsdt ? (
                      <BinanceLogo size="md" />
                    ) : reqBank ? (
                      <BankLogo bank={reqBank} size="md" />
                    ) : (
                      <div className="size-10 rounded-xl bg-slate-200 dark:bg-slate-800 grid place-items-center">
                        <Building2 className="size-5 text-slate-500" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-sm text-slate-900 dark:text-white">
                          {isUsdt
                            ? `${req.amountUsdt} USDT via Binance`
                            : `${req.amountEtb} ETB to ${req.bankName}`}
                        </p>
                        <span className="font-mono text-[10px] text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-1.5 py-0.5 rounded">
                          {req.id}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {isUsdt
                          ? `UID: ${maskAccount(req.binanceUid ?? "")}`
                          : `${req.accountName} · ${maskAccount(req.accountNumber ?? "")}`}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Clock className="size-3" />
                        Requested on {req.requestedAt}
                      </p>
                    </div>

                    <div className="text-right">
                      <Badge variant="secondary" className={statusStyles[req.status]}>
                        {req.status === "pending" && (
                          <span className="size-1.5 rounded-full bg-amber-500 animate-pulse mr-1.5" />
                        )}
                        {statusLabels[req.status]}
                      </Badge>
                      <p className="mt-1 font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                        −{req.xpDeducted.toLocaleString()} XP
                      </p>
                    </div>
                  </div>

                  {/* Stepper Status Line */}
                  <StatusTracker req={req} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function maskAccount(num: string) {
  if (num.length <= 4) return num;
  return `${num.slice(0, 4)}••••${num.slice(-4)}`;
}

const TRACKER_HINTS: Record<WithdrawalStatus, string> = {
  pending: "Under review by Study2Earn Treasury — usually takes 15m to 24h",
  approved: "Approved by Treasury — payment order dispatched to banking network",
  paid: "Funds successfully delivered to your account / wallet",
  rejected: "Request rejected by admin — reserved XP has been 100% refunded to your balance",
};

function StatusTracker({ req }: { req: WithdrawalRequest }) {
  const rejected = req.status === "rejected";
  const paidLabel = req.method === "usdt" ? "Sent" : "Paid";

  const steps: { label: string; state: "done" | "current" | "todo" | "failed" }[] = rejected
    ? [
        { label: "Requested", state: "done" },
        { label: "Rejected", state: "failed" },
      ]
    : [
        { label: "Requested", state: "done" },
        {
          label: "Approved",
          state: req.status === "pending" ? "current" : "done",
        },
        {
          label: paidLabel,
          state: req.status === "paid" ? "done" : req.status === "approved" ? "current" : "todo",
        },
      ];

  return (
    <div className="border-t border-slate-200/70 dark:border-slate-800/80 pt-3">
      <div className="flex items-center">
        {steps.map((step, i) => (
          <div key={step.label} className={cn("flex items-center", i > 0 && "flex-1")}>
            {i > 0 && (
              <div
                className={cn(
                  "mx-2 h-0.5 flex-1 rounded-full",
                  step.state === "done"
                    ? "bg-emerald-500 dark:bg-emerald-400"
                    : step.state === "failed"
                      ? "bg-red-400 dark:bg-red-500"
                      : "bg-slate-200 dark:bg-slate-800",
                )}
              />
            )}
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={cn(
                  "grid size-5 place-items-center rounded-full text-xs",
                  step.state === "done"
                    ? "bg-emerald-500 text-white"
                    : step.state === "failed"
                      ? "bg-red-500 text-white"
                      : step.state === "current"
                        ? "border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/60"
                        : "border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900",
                )}
              >
                {step.state === "done" && <Check className="size-3 stroke-[3]" />}
                {step.state === "failed" && <X className="size-3 stroke-[3]" />}
                {step.state === "current" && (
                  <span className="size-1.5 animate-pulse rounded-full bg-amber-500" />
                )}
              </span>
              <span
                className={cn(
                  "text-[11px] font-semibold",
                  step.state === "done"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : step.state === "failed"
                      ? "text-red-600 dark:text-red-400"
                      : step.state === "current"
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-slate-400 dark:text-slate-600",
                )}
              >
                {step.label}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
        {TRACKER_HINTS[req.status]}
        {req.processedAt && req.status !== "pending" && (
          <span className="text-slate-400"> · {req.processedAt}</span>
        )}
      </p>
      {req.adminNote && (
        <p className="mt-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/40 px-3 py-1.5 text-[11px] text-red-700 dark:text-red-300">
          Admin note: {req.adminNote}
        </p>
      )}
    </div>
  );
}
