import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Layers,
  ShieldCheck,
  Sparkles,
  Timer,
  Trophy,
} from "lucide-react";
import { useId, useState } from "react";

import { UsdtLogo } from "@/components/usdt-logo";
import { landingContent } from "@/content/landingContent";
import { useReferralControl } from "@/hooks/use-referral-control";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { ethiopianBanks } from "@/lib/ethiopian-banks";
import { calcXpToEtb, calcXpToUsdt } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

import { fillText, formatNumber, useLandingText } from "./landing-hooks";
import {
  GlassCard,
  LandingSection,
  Reveal,
  SampleBadge,
  SectionHeader,
} from "./landing-primitives";
import { primaryButtonClass, tileClass } from "./landing-styles";

const { earn } = landingContent;

/** Exact rank ladder from /rewards (src/routes/rewards.index.tsx). */
const XP_TIERS = [
  { name: "Beginner", min: 0 },
  { name: "Bronze", min: 500 },
  { name: "Silver", min: 1500 },
  { name: "Gold", min: 4000 },
  { name: "Platinum", min: 10000 },
] as const;

/** Exact 4-color source palette from /rewards (src/routes/rewards.index.tsx). */
const SOURCE_DOT: Record<string, string> = {
  library: "#2a78d6",
  exam: "#eda100",
  referral: "#1baf7a",
  base: "#4a3aa7",
};

const PERK_ICON: Record<string, typeof Award> = {
  Certificates: GraduationCap,
  Frames: Layers,
  "Avatar Glows": Sparkles,
  "Ad-Free": ShieldCheck,
  Badges: Award,
};

const FEATURED_BANK_IDS = ["cbe", "telebirr", "awash", "dashen", "abyssinia"] as const;
const FEATURED_BANKS = FEATURED_BANK_IDS.map((id) =>
  ethiopianBanks.find((bank) => bank.id === id),
).filter((bank): bank is NonNullable<typeof bank> => Boolean(bank));

const SLIDER_STEP = 100;
const SLIDER_MAX = 12000;
const DEFAULT_XP = 1600;
const PRESET_ETB = [50, 200, 500, 1000];
const PRESET_USDT = [3, 5, 10];

const labelClass = "text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase";

function getRank(xp: number) {
  for (let i = XP_TIERS.length - 1; i >= 0; i--) {
    if (xp >= XP_TIERS[i].min) {
      return { index: i, tier: XP_TIERS[i], next: XP_TIERS[i + 1] ?? null };
    }
  }
  return { index: 0, tier: XP_TIERS[0], next: XP_TIERS[1] };
}

type Currency = "etb" | "usdt";

/**
 * Rewards & Treasury showcase modeled directly after `/rewards`: verified peg header pills, live
 * 4-source XP breakdown & Rank Tier ladder, interactive ETB/USDT cashout calculator, real Ethiopian
 * bank logos + Binance USDT, redeemable Treasury perks, and the 3-step settlement flow.
 */
export function LandingEarn() {
  const t = useLandingText();
  const { config } = useRewardsControl();
  const referral = useReferralControl();
  const sliderId = useId();

  const [xp, setXp] = useState(DEFAULT_XP);
  const [selectedRail, setSelectedRail] = useState<string>("cbe");

  const currency: Currency = selectedRail === "usdt" ? "usdt" : "etb";
  const rate = Math.max(1, config.xpPerEtb);
  const minEtb = config.minWithdrawalEtb;
  const minXp = minEtb * rate;
  const minUsdt = config.minWithdrawalUsdt;
  const xpPerUsdt = rate * config.etbPerUsdt;

  const etb = calcXpToEtb(xp, config);
  const usdt = calcXpToUsdt(xp, config);
  const belowMin = currency === "etb" ? etb < minEtb : usdt < minUsdt;

  const readingHours = (xp / 100).toFixed(1);
  const mockExams = Math.max(0, Math.round(xp / 200));
  const { index: tierIdx, tier, next } = getRank(xp);
  const rankPct = next
    ? Math.min(100, Math.round(((xp - tier.min) / (next.min - tier.min)) * 100))
    : 100;

  const titleId = `${earn.id}-title`;
  const moreBankCount = Math.max(0, ethiopianBanks.length - FEATURED_BANKS.length);
  const refXp = referral.enabled ? referral.referrerXp : 0;

  const visibleSources = earn.sources.filter((src) => src.key !== "referral" || referral.enabled);
  const selectedBank = FEATURED_BANKS.find((b) => b.id === selectedRail);

  return (
    <LandingSection id={earn.id} labelledBy={titleId}>
      {/* Executive Fintech Treasury Header matching /rewards */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <SectionHeader
            id={titleId}
            align="start"
            eyebrow={t(earn.eyebrow)}
            title={t(earn.title)}
            subtitle={t(earn.subtitle)}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-800 dark:text-emerald-300">
              <span
                aria-hidden="true"
                className="size-1.5 animate-pulse rounded-full bg-emerald-500"
              />
              {fillText(t(earn.pegPill), { xp: rate })}
            </span>
            <span className="rounded-full border border-primary/25 bg-primary/8 px-2.5 py-0.5 text-primary tabular-nums">
              {fillText(t(earn.minPill), { min: minEtb, minXp: formatNumber(minXp) })}
            </span>
            <span className="rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-foreground/85 tabular-nums">
              {fillText(t(earn.usdtPill), { minUsdt })}
            </span>
          </div>
        </div>
        <Link to="/rewards" className={cn(primaryButtonClass, "w-fit shrink-0")}>
          {t(earn.cta)}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      {/* 3-Column Equal-Height Treasury Bento */}
      <Reveal>
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)_minmax(0,1fr)] lg:items-stretch">
          {/* Column 1: 4-Color XP Sources + Live Rank Tier Ladder */}
          <div className={cn(tileClass, "flex flex-col p-4")}>
            <p className={labelClass}>{t(earn.sourcesTitle)}</p>
            <ul className="mt-2.5 space-y-1.5">
              {visibleSources.map((source) => (
                <li
                  key={source.key}
                  className="flex items-center justify-between gap-2.5 rounded-xl bg-background/85 px-3 py-1.5"
                >
                  <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: SOURCE_DOT[source.key] ?? "#1baf7a" }}
                    />
                    <span className="truncate">{t(source.label)}</span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-primary tabular-nums">
                    {fillText(t(source.value), { refXp })}
                  </span>
                </li>
              ))}
            </ul>

            {/* Live Rank Tier Ladder reacting directly to the XP slider */}
            <div className="mt-auto pt-3.5">
              <div className="rounded-2xl border border-border/70 bg-card/90 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className={labelClass}>{t(earn.tierTitle)}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                    <Trophy aria-hidden="true" className="size-3" />
                    {tier.name}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300"
                    style={{ width: `${rankPct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
                  {XP_TIERS.map((entry, idx) => (
                    <span
                      key={entry.name}
                      className={cn(
                        idx === tierIdx
                          ? "font-bold text-foreground"
                          : idx < tierIdx
                            ? "font-medium text-primary/80"
                            : "opacity-65",
                      )}
                    >
                      {entry.name === "Beginner"
                        ? "Beg"
                        : entry.name === "Platinum"
                          ? "Plat"
                          : entry.name}
                    </span>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">
                  {next
                    ? fillText(t(earn.tierNext), {
                        xp: formatNumber(next.min - xp),
                        next: next.name,
                      })
                    : t(earn.tierMax)}
                </p>
              </div>
            </div>
          </div>

          {/* Column 2: Centerpiece Live ETB / USDT Cashout Calculator */}
          <div className="md:order-last md:col-span-2 lg:order-none lg:col-span-1">
            <GlassCard tiltDeg={4} className="flex h-full flex-col p-4">
              <div className="flex items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label={t(earn.calculator.title)}
                  className="inline-flex rounded-full border border-border/70 bg-background/85 p-0.5"
                >
                  {(["etb", "usdt"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={currency === mode}
                      onClick={() => setSelectedRail(mode === "usdt" ? "usdt" : "cbe")}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-0.5 text-[11px] font-bold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        currency === mode
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {mode === "etb" ? t(earn.calculator.etbTab) : t(earn.calculator.usdtTab)}
                    </button>
                  ))}
                </div>
                <SampleBadge />
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-3">
                <label htmlFor={sliderId} className="text-xs font-semibold text-muted-foreground">
                  {t(earn.calculator.xpLabel)}
                </label>
                <span className="font-serif text-xl font-semibold text-foreground tabular-nums">
                  {formatNumber(xp)} XP
                </span>
              </div>
              <input
                id={sliderId}
                type="range"
                min={0}
                max={SLIDER_MAX}
                step={SLIDER_STEP}
                value={xp}
                onChange={(event) => setXp(Number(event.target.value))}
                aria-valuetext={`${formatNumber(xp)} XP, ${
                  currency === "etb" ? `${formatNumber(etb)} ETB` : `${usdt.toFixed(2)} USDT`
                }`}
                className="mt-1.5 h-2 w-full cursor-pointer accent-primary"
              />

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {currency === "etb"
                  ? PRESET_ETB.map((value) => {
                      const presetXp = Math.min(SLIDER_MAX, value * rate);
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={xp === presetXp}
                          onClick={() => setXp(presetXp)}
                          className={cn(
                            "cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                            xp === presetXp
                              ? "border-primary/50 bg-primary/10 text-primary"
                              : "border-border bg-background/80 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {fillText(t(earn.calculator.presetLabel), { etb: formatNumber(value) })}
                        </button>
                      );
                    })
                  : PRESET_USDT.map((value) => {
                      const presetXp = Math.min(SLIDER_MAX, Math.round(value * xpPerUsdt));
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={Math.abs(xp - presetXp) < SLIDER_STEP}
                          onClick={() => setXp(presetXp)}
                          className={cn(
                            "cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                            Math.abs(xp - presetXp) < SLIDER_STEP
                              ? "border-primary/50 bg-primary/10 text-primary"
                              : "border-border bg-background/80 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {fillText(t(earn.calculator.presetUsdtLabel), { usdt: value })}
                        </button>
                      );
                    })}
              </div>

              {/* Elevated Fintech Cashout Preview Box */}
              <div
                className={cn(
                  "mt-3.5 rounded-2xl border p-3.5 transition-colors",
                  belowMin
                    ? "border-amber-500/35 bg-amber-500/[0.06]"
                    : "border-primary/25 bg-primary/[0.05]",
                )}
              >
                <div className="flex items-center gap-3">
                  {currency === "usdt" ? (
                    <UsdtLogo size="sm" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-amber-300 to-amber-500 text-[11px] font-black text-amber-950 shadow-sm ring-1 ring-amber-200/70"
                    >
                      ETB
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {t(earn.calculator.result)}
                      {selectedBank ? ` · ${selectedBank.short}` : " · Binance"}
                    </p>
                    <p className="font-serif text-[1.85rem] leading-tight font-bold text-foreground tabular-nums">
                      {currency === "etb" ? `${formatNumber(etb)} ETB` : `${usdt.toFixed(2)} USDT`}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px]">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-semibold",
                      belowMin
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-emerald-700 dark:text-emerald-300",
                    )}
                  >
                    <CheckCircle2 aria-hidden="true" className="size-3.5" />
                    {belowMin
                      ? currency === "etb"
                        ? fillText(t(earn.calculator.belowMin), { min: minEtb })
                        : fillText(t(earn.calculator.belowMinUsdt), { min: minUsdt })
                      : t(earn.calculator.readyLabel)}
                  </span>
                  <span className="inline-flex items-center gap-2 text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen aria-hidden="true" className="size-3 text-primary" />
                      {fillText(t(earn.calculator.readingEquiv), { hrs: readingHours })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Timer aria-hidden="true" className="size-3 text-primary" />
                      {fillText(t(earn.calculator.examEquiv), { exams: mockExams })}
                    </span>
                  </span>
                </div>
              </div>

              <p className="mt-auto pt-2.5 text-[11px] leading-snug text-muted-foreground">
                {t(earn.calculator.note)}
              </p>
            </GlassCard>
          </div>

          {/* Column 3: Real Ethiopian Bank Logos + Redeemable Perks + Settlement Flow */}
          <div className={cn(tileClass, "flex flex-col p-4")}>
            <div className="flex items-center justify-between gap-2">
              <p className={labelClass}>{t(earn.methodsTitle)}</p>
              <span className="text-[10px] font-semibold text-muted-foreground">
                {fillText(t(earn.moreBanks), { count: moreBankCount })}
              </span>
            </div>
            <div
              role="group"
              aria-label={t(earn.methodsTitle)}
              className="mt-2.5 grid grid-cols-3 gap-1.5"
            >
              {FEATURED_BANKS.map((bank) => {
                const active = selectedRail === bank.id;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedRail(bank.id)}
                    className={cn(
                      "flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-1.5 transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      active
                        ? "border-primary/60 bg-primary/10 shadow-xs"
                        : "border-border/60 bg-background/80 hover:border-primary/35",
                    )}
                  >
                    <span
                      className="flex h-8 w-full items-center justify-center overflow-hidden rounded-lg px-1.5 py-0.5 ring-1 ring-black/8"
                      style={{ backgroundColor: "#FFFFFF" }}
                    >
                      <img
                        src={bank.logoUrl || `/banks/${bank.id}.svg`}
                        alt={bank.name}
                        width={64}
                        height={28}
                        loading="lazy"
                        decoding="async"
                        className="max-h-full max-w-full object-contain"
                      />
                    </span>
                    <span className="truncate text-[10px] font-bold text-foreground">
                      {bank.short}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={selectedRail === "usdt"}
                onClick={() => setSelectedRail("usdt")}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-1.5 transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  selectedRail === "usdt"
                    ? "border-primary/60 bg-primary/10 shadow-xs"
                    : "border-border/60 bg-background/80 hover:border-primary/35",
                )}
              >
                <UsdtLogo size="xs" className="size-8 rounded-lg" />
                <span className="truncate text-[10px] font-bold text-foreground">USDT</span>
              </button>
            </div>

            {/* Redeemable Treasury Perks linking directly to /rewards tabs */}
            <p className={cn(labelClass, "mt-3.5")}>{t(earn.perksTitle)}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {earn.perks.map((perk) => {
                const Icon = PERK_ICON[perk.label.en] ?? Sparkles;
                return (
                  <Link
                    key={perk.label.en}
                    to="/rewards"
                    search={{ tab: perk.tab } as never}
                    className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/85 px-2.5 py-1 text-[11px] font-semibold text-foreground/90 transition hover:border-primary/40 hover:text-primary"
                  >
                    <Icon aria-hidden="true" className="size-3 text-primary" />
                    {t(perk.label)}
                  </Link>
                );
              })}
            </div>

            <div className="mt-auto pt-3">
              <p className={labelClass}>{t(earn.flowTitle)}</p>
              <ol className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] font-semibold">
                {earn.flow.map((step, index) => (
                  <li key={index} className="flex items-center gap-1">
                    {index > 0 ? (
                      <ArrowRight aria-hidden="true" className="size-3 text-muted-foreground" />
                    ) : null}
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5",
                        index === 0 && "bg-primary/10 text-primary",
                        index === 1 && "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                        index === 2 && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                      )}
                    >
                      {t(step)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                {t(earn.flowNote)}
              </p>
            </div>
          </div>
        </div>
      </Reveal>
    </LandingSection>
  );
}
