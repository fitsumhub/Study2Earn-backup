import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Info,
  Landmark,
  ShieldCheck,
  Star,
  TrendingUp,
} from "lucide-react";
import { useState, type CSSProperties, type PointerEvent } from "react";

import { BankLogo } from "@/components/bank-logo";
import { UsdtLogo } from "@/components/usdt-logo";
import { useLiveRates } from "@/hooks/use-live-rates";
import { fullScoreExamsForXp, readingHoursForXp } from "@/lib/business-rules";
import { ethiopianBanks, getBankById } from "@/lib/ethiopian-banks";
import { cn } from "@/lib/utils";

const MINI_BANK_IDS = ["cbe", "dashen", "awash", "abay"] as const;

/**
 * Interactive 2026 Fintech XP → Birr & USDT Simulator Card.
 * Fixed edge-to-edge tricolor bar, single-line sliding currency toggle, 3D tilted virtual payout
 * card with dual-currency equivalent + real mini bank logos, symmetrical 2×2 presets, custom
 * gradient-filled slider, and unlock progress indicator.
 */
export function EarningsSimulatorCard({
  currency,
  onCurrencyChange,
  xp,
  onXpChange,
  calculatedEtb,
  calculatedUsdt,
}: {
  currency: "etb" | "usdt";
  onCurrencyChange: (next: "etb" | "usdt") => void;
  xp: number;
  onXpChange: (next: number) => void;
  calculatedEtb: number;
  calculatedUsdt: number;
}) {
  const rates = useLiveRates();
  const [tilt, setTilt] = useState({ cx: 0, cy: 0 });
  const [hovered, setHovered] = useState(false);

  const isEtb = currency === "etb";
  const minVal = isEtb ? rates.minXp : rates.usdtXp;
  const maxVal = isEtb ? rates.toXp(1000) : rates.usdtXp * 20;
  const stepVal = isEtb ? rates.toXp(25) : Math.max(1, Math.round(rates.usdtXp / 2));
  const clampedPct = Math.max(
    0,
    Math.min(100, ((xp - minVal) / Math.max(1, maxVal - minVal)) * 100),
  );

  const minThresholdXp = isEtb ? rates.minXp : rates.usdtXp * rates.minUsdt;
  const thresholdPct = Math.min(100, Math.round((xp / Math.max(1, minThresholdXp)) * 100));
  const unlocked = xp >= minThresholdXp;
  const remainingXp = Math.max(0, minThresholdXp - xp);

  const hoursStudied = readingHoursForXp(xp).toFixed(1);
  const examsPassed = fullScoreExamsForXp(xp);

  const presets = isEtb
    ? [
        { xp: rates.minXp, label: `${rates.minEtb} ETB`, tag: "Min" },
        { xp: rates.toXp(200), label: "200 ETB", tag: "Popular", popular: true },
        { xp: rates.toXp(500), label: "500 ETB", tag: "Goal" },
        { xp: rates.toXp(1000), label: "1,000 ETB", tag: "Max" },
      ]
    : [
        { xp: rates.usdtXp * rates.minUsdt, label: `${rates.minUsdt} USDT`, tag: "Min" },
        { xp: rates.usdtXp * 5, label: "5 USDT", tag: "Starter" },
        { xp: rates.usdtXp * 10, label: "10 USDT", tag: "Popular", popular: true },
        { xp: rates.usdtXp * 20, label: "20 USDT", tag: "Max" },
      ];

  const handleCardMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const cx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const cy = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({ cx, cy });
  };

  const trackBg = isEtb
    ? `linear-gradient(90deg, #0284c7 0%, #38bdf8 ${clampedPct}%, rgba(148,163,184,0.22) ${clampedPct}%, rgba(148,163,184,0.22) 100%)`
    : `linear-gradient(90deg, #d97706 0%, #fbbf24 ${clampedPct}%, rgba(148,163,184,0.22) ${clampedPct}%, rgba(148,163,184,0.22) 100%)`;

  const miniBanks = MINI_BANK_IDS.map((id) => getBankById(id)).filter((b) => Boolean(b));
  // Real banks only: exclude the Telebirr mobile wallet from the count.
  const otherBankCount = Math.max(
    0,
    ethiopianBanks.filter((b) => b.id !== "telebirr").length - miniBanks.length,
  );

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 p-5 sm:p-6 shadow-[0_24px_60px_-14px_rgba(15,23,42,0.14)] backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#18233B] dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.72)]">
      {/* Edge-to-edge animated Ethiopian Tricolor Ribbon */}
      <div
        aria-hidden="true"
        className="s2e-water-bar pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
      />

      {/* Ambient corner glow */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-20 -right-20 size-52 rounded-full blur-3xl transition-colors duration-500",
          isEtb ? "bg-sky-400/18 dark:bg-sky-500/8" : "bg-amber-400/22 dark:bg-amber-500/8",
        )}
      />

      {/* ── Header + Single-Line Sliding Currency Toggle ── */}
      <div className="relative flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-1.5">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
            </span>
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-brand-gold">
              Conversion Calculator
            </p>
          </div>
          <h3 className="font-serif text-lg sm:text-[1.28rem] font-extrabold leading-tight tracking-tight text-brand-navy dark:text-white">
            Study XP → Birr &amp; USDT Simulator
          </h3>
        </div>

        {/* Sliding segmented toggle — strictly single line */}
        <div
          role="tablist"
          aria-label="Payout currency"
          className="relative inline-grid shrink-0 grid-cols-2 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-inner self-start sm:self-center dark:border-white/10 dark:bg-slate-900/90"
        >
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
              isEtb
                ? "translate-x-0 bg-gradient-to-r from-sky-600 to-blue-700"
                : "translate-x-full bg-gradient-to-r from-amber-400 to-amber-500",
            )}
          />
          <button
            type="button"
            role="tab"
            aria-selected={isEtb}
            onClick={() => onCurrencyChange("etb")}
            className={cn(
              "relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer",
              isEtb
                ? "text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
            )}
          >
            <Landmark className="size-3.5 shrink-0" />
            <span>ETB</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isEtb}
            onClick={() => onCurrencyChange("usdt")}
            className={cn(
              "relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer",
              !isEtb
                ? "text-slate-950"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
            )}
          >
            <UsdtLogo size="xs" className="size-3.5" />
            <span>USDT</span>
          </button>
        </div>
      </div>

      {/* ── 3D Interactive Virtual Payout Card ── */}
      <div
        className="s2ec-card-stage relative py-4"
        onPointerEnter={() => setHovered(true)}
        onPointerMove={handleCardMove}
        onPointerLeave={() => {
          setHovered(false);
          setTilt({ cx: 0, cy: 0 });
        }}
        style={
          {
            "--cx": tilt.cx.toFixed(3),
            "--cy": tilt.cy.toFixed(3),
          } as CSSProperties
        }
      >
        <div className="s2ec-card-tilt s2ec-metal-card relative overflow-hidden rounded-[22px] border border-sky-400/30 bg-gradient-to-br from-[#091529] via-[#0e2242] to-[#071122] p-4 sm:p-5 text-white">
          {/* Constant website navy/sky/gold foil + halftone dots + animated light sweep */}
          <div aria-hidden="true" className="s2ec-foil pointer-events-none absolute inset-0" />
          <div
            aria-hidden="true"
            className="s2ec-card-sweep pointer-events-none absolute inset-y-0 -left-1/2 w-1/2"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 h-32 w-40 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle, rgba(56,189,248,0.65) 1.5px, transparent 1.5px)",
              backgroundSize: "10px 10px",
              maskImage: "radial-gradient(ellipse at top left, black 20%, transparent 75%)",
              WebkitMaskImage: "radial-gradient(ellipse at top left, black 20%, transparent 75%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-4 h-80 w-44 -rotate-35 bg-gradient-to-b from-sky-400/20 via-blue-500/10 to-transparent blur-xl dark:from-sky-400/10 dark:via-blue-500/5"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-12 h-64 w-56 rotate-12 rounded-full bg-sky-400/20 blur-3xl dark:bg-sky-400/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 -left-12 size-48 rounded-full bg-amber-400/16 blur-2xl dark:bg-amber-400/8"
          />
          <div
            aria-hidden="true"
            className={cn(
              "s2ec-glare pointer-events-none absolute inset-0 transition-opacity duration-300",
              hovered ? "opacity-100" : "opacity-50",
            )}
          />

          {/* Card top strip: EMV chip + Bank Payout Card + live rate pill */}
          <div className="s2ec-layer-1 relative flex flex-wrap items-center justify-between gap-2 pb-3.5">
            <div className="flex items-center gap-3">
              {/* Realistic multi-pad metallic gold EMV chip */}
              <span
                aria-hidden="true"
                className="relative grid h-8 w-11 grid-cols-3 grid-rows-3 overflow-hidden rounded-[7px] border border-amber-200/80 bg-gradient-to-br from-amber-100 via-amber-400 to-amber-600 p-[2px] shadow-[inset_0_1px_1px_rgba(255,255,255,0.8),0_3px_8px_rgba(0,0,0,0.4)]"
              >
                <span className="border-r border-b border-amber-950/35" />
                <span className="border-r border-b border-amber-950/35" />
                <span className="border-b border-amber-950/35" />
                <span className="border-r border-b border-amber-950/35" />
                <span className="rounded-[2px] border border-amber-950/45 bg-amber-300/45" />
                <span className="border-b border-amber-950/35" />
                <span className="border-r border-amber-950/35" />
                <span className="border-r border-amber-950/35" />
                <span />
              </span>
              <div>
                <p className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-tight text-white">
                  <span>{isEtb ? "Bank Payout Card" : "Binance Pay Card"}</span>
                  <CheckCircle2 className="size-4 fill-emerald-400 text-[#043d22]" />
                </p>
                <p className="text-[11px] font-medium text-emerald-100/75">
                  Your earnings and withdrawal status
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/55 bg-black/25 px-3 py-1 font-mono text-[11px] font-bold text-amber-200 shadow-inner backdrop-blur-xs whitespace-nowrap">
              <Star className="size-3.5 fill-amber-400 text-amber-400" />
              {isEtb
                ? `${rates.rate} XP = 1.00 ETB`
                : `${rates.usdtXp.toLocaleString()} XP ≈ 1 USDT`}
            </span>
          </div>

          {/* Light frosted 3D metric cards (MoE Study Time & Mocks Passed) */}
          <div className="s2ec-layer-1 relative mb-3 grid grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-white/85 bg-gradient-to-br from-[#f0f9ff] to-[#e0f2fe] p-2.5 sm:p-3 text-slate-900 shadow-[0_10px_22px_-8px_rgba(2,132,199,0.35)] transition-transform duration-200 hover:-translate-y-0.5 dark:border-sky-400/20 dark:from-sky-950/90 dark:to-slate-900/95 dark:text-slate-100 dark:shadow-[0_10px_22px_-8px_rgba(2,132,199,0.2)]">
              <div className="hidden size-9 shrink-0 sm:grid place-items-center rounded-full bg-sky-500/15 text-sky-600 ring-1 ring-sky-500/25 dark:bg-sky-400/15 dark:text-sky-300 dark:ring-sky-400/30">
                <Clock className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-sky-200/80">
                  MoE Study Time
                </p>
                <p
                  key={`h-${hoursStudied}`}
                  className="s2ec-pop font-serif text-lg sm:text-2xl font-black leading-tight text-slate-900 dark:text-white tabular-nums"
                >
                  ~{hoursStudied}{" "}
                  <span className="font-sans text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    hrs
                  </span>
                </p>
                <p className="mt-0.5 flex items-center justify-between gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <span className="inline-flex items-center gap-1 truncate">
                    <CheckCircle2 className="size-3 shrink-0 fill-emerald-600 text-white dark:fill-emerald-500" />
                    <span className="truncate">Verified Reading</span>
                  </span>
                  <ChevronRight className="hidden size-3 sm:block shrink-0 text-slate-400 dark:text-slate-400" />
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-white/85 bg-gradient-to-br from-[#fffaf0] to-[#fef3dc] p-2.5 sm:p-3 text-slate-900 shadow-[0_10px_22px_-8px_rgba(245,158,11,0.3)] transition-transform duration-200 hover:-translate-y-0.5 dark:border-amber-400/20 dark:from-amber-950/80 dark:to-slate-900/95 dark:text-slate-100 dark:shadow-[0_10px_22px_-8px_rgba(245,158,11,0.18)]">
              <div className="hidden size-9 shrink-0 sm:grid place-items-center rounded-full bg-amber-500/18 text-amber-600 ring-1 ring-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:ring-amber-400/30">
                <ClipboardCheck className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-amber-200/80">
                  Or Mocks Passed
                </p>
                <p
                  key={`e-${examsPassed}`}
                  className="s2ec-pop font-serif text-lg sm:text-2xl font-black leading-tight text-slate-900 dark:text-white tabular-nums"
                >
                  {examsPassed}{" "}
                  <span className="font-sans text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    tests
                  </span>
                </p>
                <p className="mt-0.5 flex items-center justify-between gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <span className="inline-flex items-center gap-1 truncate">
                    <TrendingUp className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="truncate">At 100% score</span>
                  </span>
                  <ChevronRight className="hidden size-3 sm:block shrink-0 text-slate-400 dark:text-slate-400" />
                </p>
              </div>
            </div>
          </div>

          {/* Highlighted Payout Vault + Floating 3D Golden Coin Stack (single-row compact layout) */}
          <div className="s2ec-layer-2 relative flex items-center justify-between gap-2.5 overflow-hidden rounded-2xl border border-amber-400/55 bg-gradient-to-r from-[#071427]/95 via-[#0d2142]/90 to-[#0c2d54]/85 p-3.5 sm:p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_32px_-12px_rgba(0,0,0,0.65)]">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[9.5px] font-extrabold uppercase tracking-wider text-amber-200 whitespace-nowrap">
                <Landmark className="size-3.5 shrink-0 text-amber-400" />
                {isEtb ? "Estimated Bank Withdrawal" : "Estimated USDT Withdrawal"}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <p
                  key={`v-${currency}-${xp}`}
                  className="s2ec-pop font-serif text-3xl sm:text-[2.2rem] font-black leading-none text-white tabular-nums"
                >
                  {isEtb ? calculatedEtb.toLocaleString() : calculatedUsdt.toFixed(2)}
                </p>
                <span className="rounded-lg bg-gradient-to-b from-amber-300 to-amber-500 px-2 py-0.5 font-sans text-[11px] font-black tracking-wide text-slate-950 shadow-sm">
                  {isEtb ? "ETB" : "USDT"}
                </span>
              </div>
              <p className="mt-1.5 flex items-center gap-1 font-mono text-[10px] text-sky-100/80 tabular-nums whitespace-nowrap">
                {isEtb
                  ? `≈ ${calculatedUsdt.toFixed(2)} USDT equivalent`
                  : `≈ ${calculatedEtb.toLocaleString()} ETB equivalent`}
                <Info className="size-3 shrink-0 text-sky-200/70" />
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="flex flex-col items-end gap-1 text-right">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200 shadow-inner whitespace-nowrap">
                  <ShieldCheck className="size-3 text-emerald-300" /> 0% Fee
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-100/80 whitespace-nowrap">
                  <Calendar className="size-3 text-amber-300" />
                  {isEtb ? "3–5 business days" : "Zero Gas"}
                </span>
              </div>

              {/* 3D Floating Glossy Golden Birr Coin Stack SVG with Orbital Glow */}
              <svg
                aria-hidden="true"
                viewBox="0 0 112 88"
                className="s2ec-coin-float hidden h-[60px] w-[76px] shrink-0 drop-shadow-[0_10px_20px_rgba(245,158,11,0.5)] sm:block"
              >
                <defs>
                  <radialGradient id="s2e-coin-face" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#fef9c3" />
                    <stop offset="35%" stopColor="#fde047" />
                    <stop offset="75%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#b45309" />
                  </radialGradient>
                  <linearGradient id="s2e-coin-edge" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#92400e" />
                    <stop offset="35%" stopColor="#fbbf24" />
                    <stop offset="70%" stopColor="#d97706" />
                    <stop offset="100%" stopColor="#78350f" />
                  </linearGradient>
                  <radialGradient id="s2e-coin-aura" cx="50%" cy="65%" r="50%">
                    <stop offset="0%" stopColor="#4ade80" stopOpacity="0.45" />
                    <stop offset="60%" stopColor="#facc15" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="#043d22" stopOpacity="0" />
                  </radialGradient>
                  <filter id="s2e-trail-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="1.6" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <ellipse cx="56" cy="64" rx="50" ry="20" fill="url(#s2e-coin-aura)" />
                {/* Glowing golden orbital trails */}
                <path
                  d="M 10 56 C 14 70, 96 72, 102 52"
                  fill="none"
                  stroke="#fef08a"
                  strokeOpacity="0.7"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  filter="url(#s2e-trail-glow)"
                />
                <path
                  d="M 16 64 C 28 76, 90 74, 98 60"
                  fill="none"
                  stroke="#fbbf24"
                  strokeOpacity="0.55"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                {/* Stacked 3D coins */}
                {[62, 56, 50, 44, 38, 32, 26, 20].map((y) => (
                  <g key={y}>
                    <path
                      d={`M 56 ${y} L 56 ${y + 4.5} A 20 6 0 0 0 96 ${y + 4.5} L 96 ${y} Z`}
                      fill="url(#s2e-coin-edge)"
                    />
                    <ellipse
                      cx="76"
                      cy={y}
                      rx="20"
                      ry="6"
                      fill="url(#s2e-coin-face)"
                      stroke="#fef9c3"
                      strokeOpacity="0.65"
                      strokeWidth="0.7"
                    />
                  </g>
                ))}
                {/* Front 3D Birr hero coin */}
                <ellipse cx="40" cy="48" rx="25" ry="25" fill="url(#s2e-coin-edge)" />
                <circle
                  cx="38"
                  cy="46"
                  r="24"
                  fill="url(#s2e-coin-face)"
                  stroke="#fef9c3"
                  strokeWidth="1.6"
                />
                <circle
                  cx="38"
                  cy="46"
                  r="19"
                  fill="none"
                  stroke="#92400e"
                  strokeOpacity="0.38"
                  strokeWidth="1.3"
                />
                <text
                  x="38"
                  y="54"
                  textAnchor="middle"
                  fill="#78350f"
                  fontSize="21"
                  fontWeight="900"
                  fontFamily="serif"
                >
                  ብር
                </text>
              </svg>
            </div>
          </div>

          {/* Minimum Withdrawal Progress Meter */}
          <div className="relative mt-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5",
                  unlocked ? "text-emerald-200" : "text-amber-200",
                )}
              >
                <CheckCircle2 className="size-3.5 fill-emerald-400 text-[#091529]" />
                {unlocked
                  ? `Minimum ${isEtb ? `${rates.minEtb} ETB` : `${rates.minUsdt} USDT`} unlocked`
                  : `${remainingXp.toLocaleString()} XP more to reach min payout`}
              </span>
              <span className="font-mono text-white/90">{thresholdPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/35 p-[1px]">
              <div
                style={{ width: `${thresholdPct}%` }}
                className={cn(
                  "s2e-water-bar h-full rounded-full transition-all duration-500 ease-out",
                  unlocked
                    ? "bg-gradient-to-r from-sky-400 via-emerald-300 to-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.7)]"
                    : "bg-gradient-to-r from-amber-400 to-orange-500",
                )}
              />
            </div>
          </div>

          {/* Real Bank Mini Logos / Binance Badge (single line) */}
          <div className="relative mt-3 flex items-center justify-between gap-2 border-t border-white/12 pt-3">
            {isEtb ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <div className="flex shrink-0 items-center gap-1">
                  {miniBanks.slice(0, 4).map((bank) =>
                    bank ? (
                      <div
                        key={bank.id}
                        className="rounded-full bg-[#ffffff] p-0.5 shadow-sm ring-1 ring-white/40 transition-transform hover:-translate-y-0.5 dark:bg-[#ffffff]"
                      >
                        <BankLogo
                          bank={bank}
                          size="sm"
                          className="size-5 rounded-full border-0 bg-[#ffffff] p-0 shadow-none hover:scale-100 dark:bg-[#ffffff]"
                        />
                      </div>
                    ) : null,
                  )}
                  <span className="grid size-6 place-items-center rounded-full bg-[#ffffff] text-[9px] font-black text-slate-700 shadow-sm dark:bg-[#ffffff] dark:text-slate-800">
                    •••
                  </span>
                </div>
                <span className="truncate text-[10.5px] font-semibold text-sky-50">
                  +{otherBankCount} Ethiopian banks
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-100">
                <UsdtLogo size="xs" className="size-4" />
                <span>Binance Pay · Tether USDT</span>
              </div>
            )}

            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/18 px-2.5 py-1 font-mono text-[10.5px] font-bold text-sky-100 shadow-inner whitespace-nowrap">
              <Landmark className="size-3 text-sky-300" />
              {isEtb ? `Min: ${rates.minEtb} ETB` : `Min: ${rates.minUsdt} USDT`}
              <ChevronRight className="size-3 text-sky-300" />
            </span>
          </div>
        </div>
      </div>

      {/* ── Symmetrical 2×2 Preset Cards (Zero Orphan Wrap) ── */}
      <div className="relative grid grid-cols-2 gap-2 pb-4 sm:grid-cols-4">
        {presets.map((p) => {
          const active = xp === p.xp;
          return (
            <button
              key={`${currency}-${p.xp}`}
              type="button"
              onClick={() => onXpChange(p.xp)}
              className={cn(
                "group relative flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-all duration-200 cursor-pointer",
                active
                  ? "s2ec-keycap-active border-amber-400 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-slate-950 -translate-y-0.5"
                  : "s2ec-keycap border-slate-200/90 bg-slate-50/95 text-slate-700 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-white dark:border-white/[0.08] dark:bg-[#111A2E] dark:text-slate-200 dark:hover:border-sky-400/45 dark:hover:bg-[#1e2c4a]",
              )}
            >
              <span
                className={cn(
                  "text-[9px] font-extrabold uppercase tracking-wider leading-none",
                  active
                    ? "text-amber-950"
                    : p.popular
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-slate-400 dark:text-slate-400",
                )}
              >
                {p.tag}
              </span>
              <span className="mt-1 whitespace-nowrap text-xs font-extrabold leading-none tabular-nums">
                {p.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Tactile Gradient-Filled Range Slider ── */}
      <div className="relative space-y-2.5 pb-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Simulated Study Balance
          </span>
          <span
            key={`xp-${xp}`}
            className="s2ec-pop font-serif text-2xl sm:text-[1.85rem] font-black text-brand-navy dark:text-white tabular-nums leading-none"
          >
            {xp.toLocaleString()}{" "}
            <span className="font-sans text-xs font-bold text-brand-gold">XP</span>
          </span>
        </div>

        <input
          id="calc-xp-range"
          name="calcXpRange"
          aria-label="XP amount slider"
          type="range"
          min={minVal}
          max={maxVal}
          step={stepVal}
          value={xp}
          onChange={(e) => onXpChange(Number(e.target.value))}
          style={{ background: trackBg }}
          className={cn("s2ec-slider w-full cursor-pointer", isEtb && "s2ec-slider-sky")}
        />

        <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            {minVal.toLocaleString()} XP ({isEtb ? `${rates.minEtb} ETB` : "~1 USDT"})
          </span>
          <span className="hidden sm:inline">
            {Math.round((minVal + maxVal) / 2).toLocaleString()} XP
          </span>
          <span>
            {maxVal.toLocaleString()} XP ({isEtb ? "1,000 ETB" : "20 USDT"})
          </span>
        </div>
      </div>

      {/* ── Bottom Action Strip ── */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50/95 via-white to-blue-50/90 p-3.5 sm:p-4 shadow-sm dark:border-white/[0.08] dark:from-[#111A2E] dark:via-[#111A2E] dark:to-[#111A2E]">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
            {isEtb ? "Direct Ethiopian Bank Payout" : "Direct Binance USDT Payout"}
          </p>
          <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
            50 XP / 30 min reading · up to 75 XP a chapter
          </p>
        </div>

        <Link
          to="/rewards"
          className="group relative inline-flex shrink-0 items-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 px-4.5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-sky-500/25 transition-all hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0"
        >
          <span aria-hidden="true" className="s2e-nav-sheen pointer-events-none absolute inset-0" />
          <span className="relative">Withdraw Now</span>
          <ArrowRight className="relative size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}
