import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  Lock,
  Monitor,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trophy,
  Wallet,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { BookCover } from "@/components/book-cover";
import { UsdtLogo } from "@/components/usdt-logo";
import { landingContent } from "@/content/landingContent";
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { usePwaInstall } from "@/hooks/use-pwa-install";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import type { LibraryBook } from "@/lib/mock-data";
import { calcXpToEtb, calcXpToUsdt, type RewardsControlConfig } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

import { fillText, formatNumber, useLandingText } from "./landing-hooks";
import { landingIcon } from "./landing-icons";
import { GlassCard, LandingSection, Reveal, SampleBadge } from "./landing-primitives";
import { primaryButtonClass, secondaryButtonClass } from "./landing-styles";

const { devices } = landingContent;

type Focus = "both" | "laptop" | "phone";
type SceneId = "reader" | "flashcards" | "wallet";
type DeviceSource = "laptop" | "phone";
type Currency = "ETB" | "USDT";
type Rail = "CBE" | "Telebirr" | "USDT";

/** Exact rank ladder from /rewards (src/routes/rewards.index.tsx). */
const XP_TIERS = [
  { name: "Beginner", min: 0 },
  { name: "Bronze", min: 500 },
  { name: "Silver", min: 1500 },
  { name: "Gold", min: 4000 },
  { name: "Platinum", min: 10000 },
] as const;

function getRank(xp: number) {
  for (let i = XP_TIERS.length - 1; i >= 0; i--) {
    if (xp >= XP_TIERS[i].min) {
      return { tier: XP_TIERS[i], next: XP_TIERS[i + 1] ?? null };
    }
  }
  return { tier: XP_TIERS[0], next: XP_TIERS[1] };
}

type DeviceState = {
  bookIdx: number;
  page: number;
  savedPages: string[];
  cardIdx: number;
  flipped: boolean;
  mastered: number[];
  xp: number;
  currency: Currency;
  rail: Rail;
};

const INITIAL_STATE: DeviceState = {
  bookIdx: 0,
  page: 136,
  savedPages: ["0:136"],
  cardIdx: 0,
  flipped: false,
  mastered: [],
  xp: 1240,
  currency: "ETB",
  rail: "CBE",
};

const SCENE_META: { id: SceneId; icon: typeof BookOpen; route: string }[] = [
  { id: "reader", icon: BookOpen, route: devices.reader.route },
  { id: "flashcards", icon: Layers, route: devices.flashcards.route },
  { id: "wallet", icon: Wallet, route: devices.wallet.route },
];

const RAILS: { id: Rail; logo?: string }[] = [
  { id: "CBE", logo: "/banks/cbe.svg" },
  { id: "Telebirr", logo: "/banks/telebirr.svg" },
  { id: "USDT" },
];

function getBookMeta(idx: number) {
  const list = devices.reader.books;
  return list[Math.max(0, Math.min(list.length - 1, idx))];
}

function formatEvent(
  eventText: string | null,
  direction: "l2p" | "p2l" | null,
  offline: boolean,
  source: DeviceSource | null,
  t: ReturnType<typeof useLandingText>,
) {
  if (!eventText) return t(devices.noEvents);
  if (offline && source) {
    return `${eventText} · ${fillText(t(devices.queuedEvent), {
      src: t(source === "laptop" ? devices.laptopName : devices.phoneName),
    })}`;
  }
  if (direction === "l2p") return `${eventText} · ${t(devices.laptopToPhone)}`;
  if (direction === "p2l") return `${eventText} · ${t(devices.phoneToLaptop)}`;
  return eventText;
}

/** Miniature Study2Earn crest matching BrandCrest in auth-shell.tsx. */
function MiniBrandCrest({ showWordmark = false }: { showWordmark?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <span
        aria-hidden="true"
        className="grid size-4 shrink-0 place-items-center rounded-[5px] bg-linear-to-br from-sky-500 to-blue-600 font-serif text-[8.5px] font-bold text-white shadow-xs"
      >
        S
      </span>
      {showWordmark ? (
        <span className="font-serif text-[10.5px] leading-none font-bold tracking-tight text-foreground">
          Study<span className="text-brand-gold">2</span>Earn
        </span>
      ) : null}
    </span>
  );
}

/** Real bank medallion with inline #FFFFFF backing so dark mode never darkens official logos. */
function MiniRailBadge({ rail }: { rail: (typeof RAILS)[number] }) {
  if (rail.id === "USDT") {
    return <UsdtLogo size="xs" className="size-4 rounded" />;
  }
  return (
    <span
      className="grid h-4 w-5 shrink-0 place-items-center overflow-hidden rounded px-0.5 ring-1 ring-black/10"
      style={{ backgroundColor: "#FFFFFF" }}
    >
      <img
        src={rail.logo}
        alt=""
        aria-hidden="true"
        className="size-full object-contain"
        loading="lazy"
      />
    </span>
  );
}

/** Shared authentic Study2Earn mini-app body rendered inside both Laptop and Phone. */
function DeviceScreenBody({
  device,
  sceneId,
  state,
  compact,
  catalogBooks,
  rewardsConfig,
  onPatch,
}: {
  device: DeviceSource;
  sceneId: SceneId;
  state: DeviceState;
  compact?: boolean;
  catalogBooks: LibraryBook[];
  rewardsConfig: RewardsControlConfig;
  onPatch: (
    device: DeviceSource,
    updater: (prev: DeviceState) => DeviceState,
    label: string,
  ) => void;
}) {
  const t = useLandingText();

  if (sceneId === "reader") {
    const meta = getBookMeta(state.bookIdx);
    const liveBook = catalogBooks.find((b) => b.id === meta.id);
    const totalPages = liveBook?.pages ?? meta.total;
    const clampedPage = Math.max(1, Math.min(totalPages, state.page));
    const pct = Math.round((clampedPage / totalPages) * 100);
    const saveKey = `${state.bookIdx}:${clampedPage}`;
    const isSaved = state.savedPages.includes(saveKey);

    const setBook = (idx: number) => {
      const nextMeta = getBookMeta(idx);
      const nextLive = catalogBooks.find((b) => b.id === nextMeta.id);
      const nextTotal = nextLive?.pages ?? nextMeta.total;
      const nextPage = Math.max(1, Math.min(nextTotal, Math.round(nextTotal * 0.62)));
      onPatch(
        device,
        (s) => ({ ...s, bookIdx: idx, page: nextPage }),
        fillText(t(devices.reader.evBook), { code: nextMeta.code }),
      );
    };

    const goPage = (nextPage: number, addXp = false) => {
      const target = Math.max(1, Math.min(totalPages, nextPage));
      onPatch(
        device,
        (s) => ({
          ...s,
          page: target,
          xp: addXp && target > s.page ? s.xp + 10 : s.xp,
        }),
        fillText(t(devices.reader.evPage), { code: meta.code, page: String(target) }),
      );
    };

    const toggleSave = () => {
      onPatch(
        device,
        (s) => ({
          ...s,
          savedPages: s.savedPages.includes(saveKey)
            ? s.savedPages.filter((k) => k !== saveKey)
            : [...s.savedPages, saveKey],
        }),
        fillText(t(isSaved ? devices.reader.evUnsave : devices.reader.evSave), {
          page: String(clampedPage),
        }),
      );
    };

    return (
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        {!compact ? (
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              {devices.reader.books.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={i === state.bookIdx}
                  onClick={() => setBook(i)}
                  className={cn(
                    "cursor-pointer rounded-full px-2 py-0.5 text-[9.5px] font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    i === state.bookIdx
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {b.code}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={isSaved}
              onClick={toggleSave}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isSaved
                  ? "border-primary/40 bg-primary/12 text-primary"
                  : "border-border bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              <Bookmark aria-hidden="true" className={cn("size-2.5", isSaved && "fill-current")} />
              {t(isSaved ? devices.reader.bookmarked : devices.reader.bookmark)}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[9px] font-bold tracking-wide text-primary uppercase">
              {meta.code}
            </span>
            <button
              type="button"
              aria-pressed={isSaved}
              aria-label={t(isSaved ? devices.reader.bookmarked : devices.reader.bookmark)}
              onClick={toggleSave}
              className={cn(
                "inline-flex cursor-pointer items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[8.5px] font-semibold transition",
                isSaved
                  ? "border-primary/40 bg-primary/12 text-primary"
                  : "border-border bg-background text-muted-foreground",
              )}
            >
              <Bookmark aria-hidden="true" className={cn("size-2.5", isSaved && "fill-current")} />
              {t(isSaved ? devices.reader.bookmarked : devices.reader.bookmark)}
            </button>
          </div>
        )}

        {/* Real 3D MoE BookCover alongside textbook details */}
        <div className="flex items-center gap-2.5">
          <div
            className={cn("pointer-events-none shrink-0", compact ? "w-[2.1rem]" : "w-[2.85rem]")}
          >
            <BookCover
              size="sm"
              id={liveBook?.id ?? meta.id}
              short={liveBook?.short ?? meta.code}
              name={liveBook?.name ?? t(meta.title)}
              category={liveBook?.category}
              coverUrl={liveBook?.coverUrl}
              className="shadow-md hover:translate-y-0"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "font-serif leading-tight font-bold text-foreground",
                compact ? "line-clamp-1 text-[11px]" : "truncate text-[13px]",
              )}
            >
              {liveBook?.name ?? t(meta.title)}
            </p>
            <p
              className={cn(
                "mt-0.5 text-muted-foreground",
                compact
                  ? "line-clamp-2 text-[9px] leading-snug"
                  : "line-clamp-2 text-[10px] leading-snug",
              )}
            >
              {t(meta.excerpt)}
            </p>
          </div>
        </div>

        {/* Live range scrubber */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[9px] font-semibold text-muted-foreground tabular-nums">
            <span>
              {fillText(t(devices.reader.pageOf), {
                page: String(clampedPage),
                total: String(totalPages),
              })}
            </span>
            <span className="text-primary">{pct}%</span>
          </div>
          <input
            type="range"
            min={1}
            max={totalPages}
            value={clampedPage}
            aria-label={t(devices.reader.sliderLabel)}
            onChange={(e) => goPage(Number(e.target.value), false)}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
          />
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            aria-label={t(devices.reader.prevPage)}
            disabled={clampedPage <= 1}
            onClick={() => goPage(clampedPage - 5, false)}
            className="inline-flex h-6 cursor-pointer items-center justify-center rounded-lg border border-border bg-background px-1.5 text-foreground transition hover:bg-muted disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ChevronLeft aria-hidden="true" className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => goPage(clampedPage + 5, true)}
            className={cn(
              "inline-flex h-6 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-primary px-2 font-bold text-primary-foreground shadow-xs transition hover:brightness-110 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              compact ? "text-[9px]" : "text-[10px]",
            )}
          >
            <span className="truncate">{t(devices.reader.nextPage)}</span>
            <ChevronRight aria-hidden="true" className="size-3 shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  if (sceneId === "flashcards") {
    const cards = devices.flashcards.cards;
    const allDone = state.mastered.length >= cards.length;
    const card = cards[state.cardIdx % cards.length];
    const box1Count = cards.length - state.mastered.length;
    const box2Count = state.mastered.length;
    const pct = Math.round((state.mastered.length / cards.length) * 100);

    const flip = () => {
      onPatch(
        device,
        (s) => ({ ...s, flipped: !s.flipped }),
        fillText(t(devices.flashcards.evFlip), { n: String((state.cardIdx % cards.length) + 1) }),
      );
    };

    const grade = (known: boolean) => {
      onPatch(
        device,
        (s) => {
          const mastered =
            known && !s.mastered.includes(s.cardIdx) ? [...s.mastered, s.cardIdx] : s.mastered;
          let nextIdx = (s.cardIdx + 1) % cards.length;
          if (mastered.length < cards.length) {
            for (let step = 0; step < cards.length; step++) {
              const candidate = (s.cardIdx + 1 + step) % cards.length;
              if (!mastered.includes(candidate)) {
                nextIdx = candidate;
                break;
              }
            }
          }
          return {
            ...s,
            flipped: false,
            mastered,
            cardIdx: nextIdx,
            xp: known && !s.mastered.includes(s.cardIdx) ? s.xp + 5 : s.xp,
          };
        },
        known
          ? t(devices.flashcards.evGotIt)
          : fillText(t(devices.flashcards.evAgain), {
              n: String((state.cardIdx % cards.length) + 1),
            }),
      );
    };

    const resetDeck = () => {
      onPatch(
        device,
        (s) => ({ ...s, cardIdx: 0, flipped: false, mastered: [] }),
        t(devices.flashcards.evReset),
      );
    };

    return (
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        {/* Authentic Leitner Box strip from Study2Earn AI Study */}
        <div className="flex items-center justify-between gap-1 text-[8.5px] font-semibold tabular-nums">
          <span className="truncate font-bold text-primary uppercase">{card.course}</span>
          <div className="flex items-center gap-1">
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-800 dark:text-amber-300">
              {fillText(t(devices.flashcards.boxLabel), { n: "1" })}: {box1Count}
            </span>
            <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
              {fillText(t(devices.flashcards.boxLabel), { n: "2" })}: {box2Count}
            </span>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {allDone ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/8 p-3 text-center">
            <CheckCircle2 aria-hidden="true" className="size-5 text-primary" />
            <p className="text-xs font-bold text-foreground">{t(devices.flashcards.complete)}</p>
            <button
              type="button"
              onClick={resetDeck}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-primary px-3 py-1 text-[10px] font-bold text-primary-foreground transition hover:brightness-110"
            >
              <RotateCcw aria-hidden="true" className="size-3" />
              {t(devices.flashcards.reset)}
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={flip}
              className={cn(
                "flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border p-2.5 text-center transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                state.flipped
                  ? "border-primary/40 bg-primary/10"
                  : "border-border bg-background hover:border-primary/35",
              )}
            >
              <span className="text-[8.5px] font-bold tracking-wider text-muted-foreground uppercase">
                {t(state.flipped ? devices.flashcards.backLabel : devices.flashcards.frontLabel)} ·{" "}
                {t(devices.flashcards.tapFlip)}
              </span>
              <span
                className={cn(
                  "mt-1 font-semibold text-foreground",
                  compact ? "line-clamp-3 text-[10px] leading-snug" : "line-clamp-2 text-[11.5px]",
                )}
              >
                {t(state.flipped ? card.back : card.front)}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => grade(false)}
                className="h-6 cursor-pointer rounded-lg border border-border bg-background px-2 text-[9.5px] font-semibold text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {t(devices.flashcards.again)}
              </button>
              <button
                type="button"
                onClick={() => grade(true)}
                className="inline-flex h-6 cursor-pointer items-center justify-center gap-1 rounded-lg bg-primary px-2 text-[9.5px] font-bold text-primary-foreground transition hover:brightness-110 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Check aria-hidden="true" className="size-3" />
                {t(devices.flashcards.gotIt)}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // XP Wallet mode — real rewards peg, real rank tiers (Bronze -> Silver), real bank SVGs!
  const etb = calcXpToEtb(state.xp, rewardsConfig);
  const usdt = calcXpToUsdt(state.xp, rewardsConfig);
  const isEtb = state.currency === "ETB";
  const ready = isEtb
    ? etb >= rewardsConfig.minWithdrawalEtb
    : usdt >= rewardsConfig.minWithdrawalUsdt;
  const { tier, next } = getRank(state.xp);
  const tierPct = next
    ? Math.min(100, Math.round(((state.xp - tier.min) / Math.max(1, next.min - tier.min)) * 100))
    : 100;

  const pickCurrency = (c: Currency) => {
    onPatch(
      device,
      (s) => ({
        ...s,
        currency: c,
        rail: c === "USDT" ? "USDT" : s.rail === "USDT" ? "CBE" : s.rail,
      }),
      fillText(t(devices.wallet.evCurrency), { c }),
    );
  };

  const pickRail = (r: Rail) => {
    onPatch(
      device,
      (s) => ({ ...s, rail: r, currency: r === "USDT" ? "USDT" : "ETB" }),
      fillText(t(devices.wallet.evRail), { r }),
    );
  };

  const earn = (amt: number) => {
    onPatch(
      device,
      (s) => ({ ...s, xp: s.xp + amt }),
      fillText(t(devices.wallet.evEarn), { amt: String(amt) }),
    );
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
      {/* Currency toggle + live Rank Tier from rewards.index.tsx */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="inline-flex rounded-full border border-border bg-background p-0.5">
          {(["ETB", "USDT"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={state.currency === c}
              onClick={() => pickCurrency(c)}
              className={cn(
                "cursor-pointer rounded-full px-2 py-0.5 text-[9px] font-bold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                state.currency === c
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c}
            </button>
          ))}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-800 dark:text-amber-300">
          <Trophy aria-hidden="true" className="size-2.5" />
          {tier.name}
        </span>
      </div>

      {/* Payout readout card */}
      <div className="rounded-xl border border-border/70 bg-background/85 px-2.5 py-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-[8.5px] font-semibold text-muted-foreground">
            {t(devices.wallet.estLabel)}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold whitespace-nowrap",
              ready
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
            )}
          >
            {ready
              ? t(devices.wallet.ready)
              : fillText(t(devices.wallet.belowMin), {
                  min: isEtb
                    ? `${rewardsConfig.minWithdrawalEtb} ETB`
                    : `${rewardsConfig.minWithdrawalUsdt} USDT`,
                })}
          </span>
        </div>
        <p
          className={cn(
            "mt-0.5 font-serif leading-tight font-bold text-foreground tabular-nums",
            compact ? "text-base" : "text-xl",
          )}
        >
          {isEtb ? `${formatNumber(etb)} ETB` : `${usdt.toFixed(2)} USDT`}
        </p>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${tierPct}%` }}
          />
        </div>
        <p className="mt-1 truncate text-[8.5px] font-medium text-muted-foreground tabular-nums">
          {next
            ? fillText(t(devices.wallet.tierNext), {
                xp: formatNumber(next.min - state.xp),
                next: next.name,
              })
            : t(devices.wallet.tierMax)}
        </p>
      </div>

      {/* Real bank SVGs & UsdtLogo rail selector */}
      <div className="grid grid-cols-3 gap-1">
        {RAILS.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-label={r.id}
            title={r.id}
            aria-pressed={state.rail === r.id}
            onClick={() => pickRail(r.id)}
            className={cn(
              "inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[8.5px] font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              state.rail === r.id
                ? "border-primary/50 bg-primary/10 text-foreground ring-1 ring-primary/20"
                : "border-border bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            <MiniRailBadge rail={r} />
            {!compact ? <span className="truncate">{r.id}</span> : null}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => earn(50)}
          className="h-6 cursor-pointer rounded-lg border border-border bg-background px-2 text-[9.5px] font-bold text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          +50 XP
        </button>
        <button
          type="button"
          onClick={() => earn(200)}
          className="h-6 cursor-pointer rounded-lg bg-primary px-2 text-[9.5px] font-bold text-primary-foreground transition hover:brightness-110 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          +200 XP
        </button>
      </div>
    </div>
  );
}

/** Phone and laptop: authentic miniature Study2Earn website screens synced live & offline. */
export function LandingDevices() {
  const t = useLandingText();
  const { books: catalogBooks } = useLibraryProgress();
  const { config: rewardsConfig } = useRewardsControl();
  const { canInstall, isIOS, isInstalled, promptInstall } = usePwaInstall();

  const [focus, setFocus] = useState<Focus>("both");
  const [sceneId, setSceneId] = useState<SceneId>("reader");
  const [offline, setOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [direction, setDirection] = useState<"l2p" | "p2l" | null>(null);
  const [lastSource, setLastSource] = useState<DeviceSource | null>(null);
  const [lastEvent, setLastEvent] = useState<string | null>(null);

  const [laptopState, setLaptopState] = useState<DeviceState>(INITIAL_STATE);
  const [phoneState, setPhoneState] = useState<DeviceState>(INITIAL_STATE);

  const timerRef = useRef<number | null>(null);
  const titleId = `${devices.id}-title`;
  const activeMeta = SCENE_META.find((m) => m.id === sceneId) ?? SCENE_META[0];
  const activeBookMeta = getBookMeta(laptopState.bookIdx);
  const activeCta =
    sceneId === "reader"
      ? fillText(t(devices.reader.cta), { code: activeBookMeta.code })
      : sceneId === "flashcards"
        ? t(devices.flashcards.cta)
        : t(devices.wallet.cta);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flashSync = (dir: "l2p" | "p2l") => {
    setDirection(dir);
    setSyncing(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setSyncing(false), 650);
  };

  const handlePatch = (
    source: DeviceSource,
    updater: (prev: DeviceState) => DeviceState,
    label: string,
  ) => {
    setLastSource(source);
    setLastEvent(label);

    if (offline) {
      if (source === "laptop") setLaptopState((prev) => updater(prev));
      else setPhoneState((prev) => updater(prev));
      setPendingCount((n) => n + 1);
      setDirection(null);
      return;
    }

    const base = source === "laptop" ? laptopState : phoneState;
    const next = updater(base);
    setLaptopState(next);
    setPhoneState(next);
    flashSync(source === "laptop" ? "l2p" : "p2l");
  };

  const toggleOffline = () => {
    if (!offline) {
      setOffline(true);
      return;
    }
    const source = lastSource ?? "laptop";
    const latest = source === "laptop" ? laptopState : phoneState;
    setLaptopState(latest);
    setPhoneState(latest);
    setOffline(false);
    setPendingCount(0);
    flashSync(source === "laptop" ? "l2p" : "p2l");
  };

  const laptopFocused = focus === "laptop";
  const phoneFocused = focus === "phone";

  return (
    <LandingSection id={devices.id} labelledBy={titleId}>
      <Reveal>
        <GlassCard
          tiltDeg={1.5}
          className="grid gap-5 overflow-hidden p-4 sm:p-6 lg:grid-cols-[minmax(0,1.24fr)_minmax(0,0.76fr)] lg:items-center lg:gap-7 lg:p-6"
        >
          {/* Left: Authentic Study2Earn Dual-Device Studio */}
          <div className="relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-linear-to-br from-primary/6 via-background/95 to-accent/20 p-3 sm:p-4 dark:border-white/10">
            {/* Top simulator toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <SampleBadge className="px-2 py-0.5 text-[9.5px]" />
                <button
                  type="button"
                  aria-pressed={offline}
                  onClick={toggleOffline}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    offline
                      ? "border-amber-500/50 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300"
                      : "border-border/80 bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  {offline ? (
                    <>
                      <Wifi aria-hidden="true" className="size-3" />
                      {pendingCount > 0
                        ? fillText(t(devices.reconnectSync), { n: String(pendingCount) })
                        : t(devices.backOnline)}
                    </>
                  ) : (
                    <>
                      <WifiOff aria-hidden="true" className="size-3" />
                      {t(devices.goOffline)}
                    </>
                  )}
                </button>
              </div>

              <div
                role="group"
                aria-label={t(devices.eyebrow)}
                className="inline-flex rounded-full border border-border/70 bg-card p-0.5 shadow-2xs"
              >
                {(["both", "laptop", "phone"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={focus === mode}
                    onClick={() => setFocus(mode)}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      focus === mode
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(devices.focusLabels[mode])}
                  </button>
                ))}
              </div>
            </div>

            {/* Devices stage */}
            <div className="relative my-3 flex flex-col items-center justify-center gap-2.5 sm:flex-row sm:items-stretch sm:gap-2.5">
              {/* Laptop */}
              <div
                className={cn(
                  "flex w-full min-w-0 flex-1 flex-col items-center transition-all duration-300",
                  laptopFocused && "z-20 scale-[1.02]",
                  phoneFocused && "opacity-45 sm:scale-[0.96]",
                )}
              >
                <div
                  className={cn(
                    "w-full flex-1 rounded-t-[0.95rem] bg-slate-900 p-[5px] shadow-[0_20px_36px_-18px_rgba(15,23,42,0.5)] ring-1 ring-white/10 transition-shadow dark:bg-slate-800 dark:ring-white/15",
                    laptopFocused && "ring-2 ring-primary/60",
                  )}
                >
                  <div className="flex h-full min-h-[13rem] flex-col overflow-hidden rounded-[0.65rem] bg-card">
                    {/* Real Study2Earn Browser Chrome + Route URL */}
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-slate-100 px-2.5 py-1.5 dark:bg-slate-900">
                      <div className="flex min-w-0 items-center gap-2">
                        <div aria-hidden="true" className="hidden items-center gap-1 sm:flex">
                          <span className="size-1.5 rounded-full bg-rose-400" />
                          <span className="size-1.5 rounded-full bg-amber-400" />
                          <span className="size-1.5 rounded-full bg-emerald-400" />
                        </div>
                        <MiniBrandCrest showWordmark />
                      </div>
                      <span className="hidden items-center gap-1 truncate rounded-full bg-background px-2 py-0.5 font-mono text-[8px] font-semibold text-muted-foreground ring-1 ring-border/50 md:inline-flex">
                        <Lock aria-hidden="true" className="size-2 text-emerald-600" />
                        {activeMeta.route}
                      </span>
                      <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-amber-800 tabular-nums dark:text-amber-300">
                        {formatNumber(laptopState.xp)} XP
                      </span>
                    </div>

                    {/* App body */}
                    <div className="grid flex-1 grid-cols-[2.7rem_minmax(0,1fr)] gap-2.5 p-2.5 sm:p-3">
                      <div className="flex flex-col gap-1.5 rounded-xl bg-muted/60 p-1">
                        {SCENE_META.map(({ id, icon: Icon }) => (
                          <button
                            key={id}
                            type="button"
                            aria-label={t(devices[id].label)}
                            onClick={() => setSceneId(id)}
                            className={cn(
                              "grid h-7 cursor-pointer place-items-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                              sceneId === id
                                ? "bg-primary text-primary-foreground shadow-xs"
                                : "text-muted-foreground hover:bg-background/80 hover:text-foreground",
                            )}
                          >
                            <Icon aria-hidden="true" className="size-3.5" />
                          </button>
                        ))}
                      </div>
                      <DeviceScreenBody
                        device="laptop"
                        sceneId={sceneId}
                        state={laptopState}
                        catalogBooks={catalogBooks}
                        rewardsConfig={rewardsConfig}
                        onPatch={handlePatch}
                      />
                    </div>
                  </div>
                </div>
                <div
                  aria-hidden="true"
                  className="relative h-2.5 w-[104%] rounded-b-xl bg-linear-to-b from-slate-200 via-slate-300 to-slate-400 shadow-[0_6px_14px_-6px_rgba(15,23,42,0.45)] dark:from-slate-600 dark:via-slate-700 dark:to-slate-900"
                >
                  <span className="absolute top-0 left-1/2 h-1 w-10 -translate-x-1/2 rounded-b-full bg-slate-500/60 dark:bg-slate-950/70" />
                </div>
              </div>

              {/* Bidirectional sync bridge */}
              <div
                aria-hidden="true"
                className="flex shrink-0 items-center justify-center sm:flex-col"
              >
                <span
                  className={cn(
                    "grid size-7 place-items-center rounded-full border bg-card shadow-xs transition-all duration-300",
                    offline
                      ? "border-amber-500/50 text-amber-600 dark:text-amber-400"
                      : syncing
                        ? "scale-110 border-primary bg-primary/12 text-primary"
                        : "border-emerald-500/35 text-emerald-600 dark:text-emerald-400",
                  )}
                >
                  {offline ? (
                    <WifiOff className="size-3.5" />
                  ) : direction === "l2p" && syncing ? (
                    <ArrowRight className="size-3.5" />
                  ) : direction === "p2l" && syncing ? (
                    <ArrowLeft className="size-3.5" />
                  ) : (
                    <ArrowLeftRight className="size-3.5" />
                  )}
                </span>
              </div>

              {/* Companion Phone */}
              <div
                className={cn(
                  "flex w-full max-w-[16.5rem] shrink-0 flex-col rounded-[1.45rem] bg-slate-900 p-[4px] shadow-[0_20px_36px_-14px_rgba(15,23,42,0.5)] ring-1 ring-white/10 transition-all duration-300 sm:w-[11.75rem] sm:max-w-none dark:bg-slate-800 dark:ring-white/15",
                  phoneFocused && "z-30 scale-[1.03] ring-2 ring-primary/60",
                  laptopFocused && "opacity-45 sm:scale-[0.96]",
                )}
              >
                <div className="flex flex-1 flex-col overflow-hidden rounded-[1.18rem] bg-card px-2.5 pt-1.5 pb-2">
                  <span
                    aria-hidden="true"
                    className="mx-auto mb-1.5 block h-1.5 w-9 rounded-full bg-slate-900/90 dark:bg-slate-950"
                  />
                  <div className="mb-2 flex items-center justify-between gap-1 border-b border-border/50 pb-1.5">
                    <MiniBrandCrest showWordmark />
                    <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[8px] font-bold text-amber-800 tabular-nums dark:text-amber-300">
                      {formatNumber(phoneState.xp)} XP
                    </span>
                  </div>

                  <DeviceScreenBody
                    device="phone"
                    sceneId={sceneId}
                    state={phoneState}
                    compact
                    catalogBooks={catalogBooks}
                    rewardsConfig={rewardsConfig}
                    onPatch={handlePatch}
                  />

                  <span
                    aria-hidden="true"
                    className="mx-auto mt-2 block h-1 w-10 rounded-full bg-foreground/20"
                  />
                </div>
              </div>
            </div>

            {/* Bottom bar: mode switcher + live sync event log */}
            <div className="flex flex-col gap-2 border-t border-border/50 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="group"
                aria-label={t(devices.scenesLabel)}
                className="flex flex-wrap items-center gap-1"
              >
                {SCENE_META.map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={sceneId === id}
                    onClick={() => setSceneId(id)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      sceneId === id
                        ? "border-primary/40 bg-primary text-primary-foreground shadow-xs"
                        : "border-border/70 bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground",
                    )}
                  >
                    <Icon aria-hidden="true" className="size-3" />
                    {t(devices[id].label)}
                  </button>
                ))}
              </div>
              <p
                role="status"
                aria-live="polite"
                className={cn(
                  "truncate text-[10.5px] font-medium",
                  offline ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground",
                )}
              >
                {formatEvent(lastEvent, direction, offline, lastSource, t)}
              </p>
            </div>
          </div>

          {/* Right: Editorial hierarchy, single live status pill, contextual deep link + real PWA install */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="flex items-center gap-3 text-[11px] font-semibold tracking-[0.2em] text-primary uppercase">
                <span aria-hidden="true" className="h-px w-8 bg-primary/60" />
                {t(devices.eyebrow)}
              </p>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                  offline
                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                )}
              >
                {syncing ? (
                  <RefreshCw aria-hidden="true" className="size-2.5 animate-spin" />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 rounded-full",
                      offline ? "bg-amber-500" : "animate-pulse bg-emerald-500",
                    )}
                  />
                )}
                {offline
                  ? pendingCount > 0
                    ? `${t(devices.offlineLabel)} · ${fillText(t(devices.pendingLabel), {
                        n: String(pendingCount),
                      })}`
                    : t(devices.offlineLabel)
                  : syncing
                    ? t(devices.syncNowLabel)
                    : t(devices.syncLabel)}
              </span>
            </div>

            <h2
              id={titleId}
              className="mt-2 font-serif text-[1.55rem] leading-[1.12] font-semibold tracking-[-0.02em] text-balance text-foreground sm:text-[1.85rem]"
            >
              {t(devices.title)}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t(devices.subtitle)}
            </p>

            <ul className="mt-3.5 divide-y divide-border/55 border-y border-border/55">
              {devices.points.map((point) => {
                const Icon = landingIcon(point.icon);
                return (
                  <li key={point.icon} className="flex items-start gap-3 py-2.5">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm leading-snug font-semibold text-foreground">
                        {t(point.label)}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {t(point.detail)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {sceneId === "reader" ? (
                <Link
                  to="/library/read/$bookId"
                  params={{ bookId: activeBookMeta.id }}
                  className={cn(primaryButtonClass, "h-9 px-4 text-xs")}
                >
                  {activeCta}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              ) : (
                <Link
                  to={sceneId === "flashcards" ? "/ai-study" : "/rewards"}
                  className={cn(primaryButtonClass, "h-9 px-4 text-xs")}
                >
                  {activeCta}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              )}
              {canInstall ? (
                <button
                  type="button"
                  onClick={() => void promptInstall()}
                  className={cn(secondaryButtonClass, "h-9 px-3.5 text-xs")}
                >
                  <Download aria-hidden="true" className="size-3.5" />
                  {t(devices.installCta)}
                </button>
              ) : isInstalled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 aria-hidden="true" className="size-3" />
                  {t(devices.installedLabel)}
                </span>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {devices.platforms.map((platform) => {
                const Icon =
                  platform === "Desktop" ? Monitor : platform === "PWA" ? Download : Smartphone;
                return (
                  <span
                    key={platform}
                    className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/80 px-2.5 py-0.5 text-[10.5px] font-semibold text-muted-foreground"
                  >
                    <Icon aria-hidden="true" className="size-3 text-primary" />
                    {platform}
                  </span>
                );
              })}
              {isIOS ? (
                <span className="text-[10.5px] font-medium text-muted-foreground">
                  {t(devices.iosHint)}
                </span>
              ) : null}
            </div>
          </div>
        </GlassCard>
      </Reveal>
    </LandingSection>
  );
}
