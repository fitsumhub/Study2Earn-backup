import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Landmark,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState, type CSSProperties, type PointerEvent } from "react";

import { BankLogo } from "@/components/bank-logo";
import { UsdtLogo } from "@/components/usdt-logo";
import { useLiveRates } from "@/hooks/use-live-rates";
import { getBankById } from "@/lib/ethiopian-banks";
import { cn } from "@/lib/utils";

const MINI_BANK_IDS = ["cbe", "telebirr", "awash", "dashen", "abyssinia"] as const;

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
  const clampedPct = Math.max(0, Math.min(100, ((xp - minVal) / Math.max(1, maxVal - minVal)) * 100));

  const minThresholdXp = isEtb ? rates.minXp : rates.usdtXp * rates.minUsdt;
  const thresholdPct = Math.min(100, Math.round((xp / Math.max(1, minThresholdXp)) * 100));
  const unlocked = xp >= minThresholdXp;
  const remainingXp = Math.max(0, minThresholdXp - xp);

  const hoursStudied = (xp / 100).toFixed(1);
  const examsPassed = Math.max(1, Math.round(xp / 180));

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

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 p-5 sm:p-6 shadow-[0_24px_60px_-14px_rgba(15,23,42,0.14)] backdrop-blur-xl dark:border-white/12 dark:bg-[#0c1526]/95 dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.72)]">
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
          isEtb ? "bg-sky-400/18 dark:bg-sky-500/16" : "bg-amber-400/22 dark:bg-amber-500/16",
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
              isEtb ? "text-white" : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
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
              !isEtb ? "text-slate-950" : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
            )}
          >
            <UsdtLogo size="xs" className="size-3.5" />
            <span>USDT</span>
          </button>
        </div>
      </div>

      {/* ── 3D Interactive Virtual Payout Card ── */}
      <div
        className="relative py-4"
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
        <div className="s2ec-card-tilt relative overflow-hidden rounded-2xl border border-slate-700/70 bg-gradient-to-br from-[#0b1528] via-[#0e1b33] to-[#08101f] p-4 sm:p-5 text-white shadow-[0_22px_48px_-14px_rgba(2,132,199,0.38)]">
          {/* Metallic corner mesh + reactive pointer glare */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute -top-16 -right-16 size-48 rounded-full blur-2xl transition-colors duration-500",
              isEtb ? "bg-sky-500/20" : "bg-amber-400/22",
            )}
          />
          <div
            aria-hidden="true"
            className={cn(
              "s2ec-glare pointer-events-none absolute inset-0 transition-opacity duration-300",
              hovered ? "opacity-100" : "opacity-40",
            )}
          />

          {/* Card top strip: status + chip + rate */}
          <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              {/* Embossed virtual card chip */}
              <span
                aria-hidden="true"
                className="relative grid h-5 w-7 place-items-center overflow-hidden rounded-[5px] border border-amber-300/60 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 shadow-inner"
              >
                <span className="h-px w-full bg-amber-900/35" />
                <span className="absolute inset-y-0 w-px bg-amber-900/30" />
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
                </span>
                {isEtb ? "Bank Payout Card" : "Binance Pay Card"}
              </span>
            </div>

            <span className="rounded-md border border-amber-400/30 bg-amber-500/12 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-300 whitespace-nowrap">
              {isEtb
                ? `${rates.rate} XP = 1.00 ETB`
                : `${rates.usdtXp.toLocaleString()} XP ≈ 1 USDT`}
            </span>
          </div>

          {/* Study metrics row */}
          <div className="relative my-3.5 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-white/10 bg-white/[0.045] p-3 backdrop-blur-xs">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                  MoE Study Time
                </p>
                <Clock className="size-3 text-emerald-400 shrink-0" />
              </div>
              <p
                key={`h-${hoursStudied}`}
                className="s2ec-pop mt-1 font-serif text-xl sm:text-2xl font-bold text-white tabular-nums"
              >
                ~{hoursStudied}{" "}
                <span className="font-sans text-[11px] font-normal text-slate-400">hrs</span>
              </p>
              <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-emerald-300">
                <CheckCircle2 className="size-3 shrink-0" /> Verified Reading
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.045] p-3 backdrop-blur-xs">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                  Mocks Passed
                </p>
                <Award className="size-3 text-amber-300 shrink-0" />
              </div>
              <p
                key={`e-${examsPassed}`}
                className="s2ec-pop mt-1 font-serif text-xl sm:text-2xl font-bold text-white tabular-nums"
              >
                {examsPassed}{" "}
                <span className="font-sans text-[11px] font-normal text-slate-400">tests</span>
              </p>
              <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-amber-300">
                <Sparkles className="size-3 shrink-0" /> 80%+ Pass Score
              </p>
            </div>
          </div>

          {/* Highlighted Payout Value + Dual Currency Equivalent */}
          <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-gradient-to-r from-amber-500/18 via-amber-500/8 to-sky-500/10 p-3.5 sm:p-4">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                {isEtb ? "Estimated Bank Withdrawal" : "Estimated USDT Withdrawal"}
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <p
                  key={`v-${currency}-${xp}`}
                  className="s2ec-pop font-serif text-3xl sm:text-[2.15rem] font-black leading-none text-white tabular-nums"
                >
                  {isEtb ? calculatedEtb.toLocaleString() : calculatedUsdt.toFixed(2)}
                </p>
                <span className="font-sans text-sm font-bold text-amber-300">
                  {isEtb ? "ETB" : "USDT"}
                </span>
              </div>
              <p className="mt-1 font-mono text-[10.5px] text-slate-300/90 tabular-nums">
                {isEtb
                  ? `≈ ${calculatedUsdt.toFixed(2)} USDT equivalent`
                  : `≈ ${calculatedEtb.toLocaleString()} ETB equivalent`}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1 text-right">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                <ShieldCheck className="size-3" /> 0% Fee
              </span>
              <span className="text-[10px] font-medium text-slate-300">
                {isEtb ? "3–5 business days" : "Zero Gas Transfer"}
              </span>
            </div>
          </div>

          {/* Minimum Withdrawal Progress Meter */}
          <div className="relative mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span className={unlocked ? "text-emerald-300" : "text-amber-300"}>
                {unlocked
                  ? `✓ Minimum ${isEtb ? `${rates.minEtb} ETB` : `${rates.minUsdt} USDT`} unlocked`
                  : `${remainingXp.toLocaleString()} XP more to reach min payout`}
              </span>
              <span className="font-mono text-slate-400">{thresholdPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                style={{ width: `${thresholdPct}%` }}
                className={cn(
                  "h-full rounded-full transition-all duration-500 ease-out",
                  unlocked
                    ? "bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400"
                    : "bg-gradient-to-r from-amber-400 to-orange-500",
                )}
              />
            </div>
          </div>

          {/* Real Bank Mini Logos / Binance Badge */}
          <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            {isEtb ? (
              <div className="flex items-center gap-1.5">
                <div className="flex -space-x-1.5">
                  {miniBanks.map((bank) =>
                    bank ? (
                      <div
                        key={bank.id}
                        className="rounded-full bg-white p-0.5 ring-2 ring-[#0b1528] transition-transform hover:z-10 hover:-translate-y-0.5"
                      >
                        <BankLogo
                          bank={bank}
                          size="sm"
                          className="size-5 rounded-full border-0 p-0 shadow-none hover:scale-100"
                        />
                      </div>
                    ) : null,
                  )}
                </div>
                <span className="text-[10.5px] font-medium text-slate-300">
                  +10 Ethiopian banks
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
                <UsdtLogo size="xs" className="size-4" />
                <span>Binance Pay · Tether USDT</span>
              </div>
            )}

            <span className="rounded border border-emerald-400/25 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {isEtb ? `Min: ${rates.minEtb} ETB` : `Min: ${rates.minUsdt} USDT`}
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
                  ? "border-amber-400 bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/25 -translate-y-0.5"
                  : "border-slate-200/90 bg-slate-50/90 text-slate-700 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-white dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-sky-400/45 dark:hover:bg-slate-800",
              )}
            >
              <span
                className={cn(
                  "text-[9px] font-extrabold uppercase tracking-wider leading-none",
                  active
                    ? "text-amber-950"
                    : p.popular
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-slate-400 dark:text-slate-500",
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
      <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50/95 via-white to-blue-50/90 p-3.5 sm:p-4 shadow-sm dark:border-sky-500/25 dark:from-sky-950/40 dark:via-slate-900/90 dark:to-blue-950/40">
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
          <span
            aria-hidden="true"
            className="s2e-nav-sheen pointer-events-none absolute inset-0"
          />
          <span className="relative">Withdraw Now</span>
          <ArrowRight className="relative size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}
