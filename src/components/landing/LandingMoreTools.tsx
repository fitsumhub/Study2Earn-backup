import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Landmark,
  Newspaper,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useState } from "react";

import { landingContent } from "@/content/landingContent";
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { ethiopianBanks } from "@/lib/ethiopian-banks";
import { isBookAvailable } from "@/lib/library-store";
import { DB_UNIVERSITY_COUNT } from "@/lib/platform-stats";
import { cn } from "@/lib/utils";

import { formatNumber, useLandingText } from "./landing-hooks";
import {
  GlassCard,
  LandingSection,
  Reveal,
  SampleBadge,
  SectionHeader,
} from "./landing-primitives";
import { primaryButtonClass, secondaryButtonClass, tileClass } from "./landing-styles";

const { moreTools, aiStudy } = landingContent;

const STAT_META = {
  books: {
    icon: BookOpen,
    accent: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    bar: "bg-sky-500/60",
  },
  unis: {
    icon: Landmark,
    accent: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    bar: "bg-emerald-500/60",
  },
  aiTools: {
    icon: Sparkles,
    accent: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
    bar: "bg-violet-500/60",
  },
  rails: {
    icon: Wallet,
    accent: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    bar: "bg-amber-500/60",
  },
} as const;

const CARD_META = {
  "past-exams": {
    icon: FileText,
    accent: "bg-sky-500/12 text-sky-600 ring-sky-500/20 dark:text-sky-400",
    glow: "from-sky-500/10 via-transparent to-transparent",
  },
  certificates: {
    icon: GraduationCap,
    accent: "bg-amber-500/15 text-amber-600 ring-amber-500/25 dark:text-amber-400",
    glow: "from-amber-500/12 via-transparent to-transparent",
  },
  blog: {
    icon: Newspaper,
    accent: "bg-emerald-500/12 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400",
    glow: "from-emerald-500/10 via-transparent to-transparent",
  },
} as const;

const previewBoxClass =
  "flex min-h-[10.5rem] flex-col rounded-2xl border border-border/70 bg-background/75 p-3 shadow-inner dark:border-white/10 dark:bg-background/45";

function FilterChip({
  active,
  onClick,
  label,
  tone = "primary",
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  tone?: "primary" | "amber";
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        active
          ? tone === "amber"
            ? "bg-amber-500/20 text-amber-900 ring-1 ring-amber-500/35 dark:text-amber-200"
            : "bg-primary text-primary-foreground shadow-xs"
          : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

function PastExamsPreview() {
  const t = useLandingText();
  const [filter, setFilter] = useState<"all" | "final" | "midterm">("all");
  const { filters, items } = moreTools.previews.pastExams;
  const visible = filter === "all" ? items : items.filter((item) => item.type === filter);

  return (
    <div className={previewBoxClass}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t(moreTools.cards[0].title)}
          className="inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-card/85 p-0.5"
        >
          {filters.map((f) => (
            <FilterChip
              key={f.id}
              active={filter === f.id}
              onClick={() => setFilter(f.id as "all" | "final" | "midterm")}
              label={t(f.label)}
            />
          ))}
        </div>
        <span className="font-mono text-[10px] font-semibold text-muted-foreground uppercase">
          {visible.length} PDF
        </span>
      </div>

      <ul className="flex flex-1 flex-col justify-center gap-1.5">
        {visible.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-border/65 bg-card px-2.5 py-2 shadow-2xs transition hover:border-sky-500/35"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-sky-700 dark:text-sky-300">
                  {item.uni}
                </span>
                <span className="truncate text-xs font-semibold text-foreground">
                  {item.course}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">{t(item.meta)}</p>
            </div>
            <span className="shrink-0 rounded-md border border-border/70 bg-background/80 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-foreground/80">
              {item.tag}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CertificatesPreview() {
  const t = useLandingText();
  const [tierId, setTierId] = useState<"gold" | "emerald">("gold");
  const { holder, verified, tiers } = moreTools.previews.certificates;
  const active = tiers.find((item) => item.id === tierId) ?? tiers[0];
  const isGold = active.id === "gold";

  return (
    <div className={previewBoxClass}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t(moreTools.cards[1].title)}
          className="inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-card/85 p-0.5"
        >
          {tiers.map((tier) => (
            <FilterChip
              key={tier.id}
              active={tierId === tier.id}
              onClick={() => setTierId(tier.id as "gold" | "emerald")}
              label={t(tier.label)}
              tone={tier.id === "gold" ? "amber" : "primary"}
            />
          ))}
        </div>
        <span
          className={cn(
            "font-mono text-[10px] font-bold",
            isGold
              ? "text-amber-700 dark:text-amber-300"
              : "text-emerald-700 dark:text-emerald-300",
          )}
        >
          {active.xp}
        </span>
      </div>

      {/* Micro academic diploma grounded in CERTIFICATE_TEMPLATES */}
      <div
        className={cn(
          "relative flex flex-1 flex-col justify-between overflow-hidden rounded-xl border p-3 shadow-xs transition-colors",
          isGold
            ? "border-amber-400/55 bg-linear-to-br from-amber-50/95 via-card to-amber-100/45 dark:border-amber-500/35 dark:from-amber-950/35 dark:via-card dark:to-amber-900/20"
            : "border-emerald-400/55 bg-linear-to-br from-emerald-50/95 via-card to-emerald-100/40 dark:border-emerald-500/35 dark:from-emerald-950/35 dark:via-card dark:to-emerald-900/20",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9.5px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              {t(active.label)} · {t(active.req)}
            </p>
            <p className="mt-1 font-serif text-[13px] leading-snug font-bold text-foreground">
              {t(active.title)}
            </p>
            <p className="mt-0.5 text-[10.5px] font-medium text-muted-foreground">{t(holder)}</p>
          </div>
          <span
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-full ring-2",
              isGold
                ? "bg-amber-500/18 text-amber-700 ring-amber-500/40 dark:text-amber-300"
                : "bg-emerald-500/18 text-emerald-700 ring-emerald-500/40 dark:text-emerald-300",
            )}
          >
            <Award aria-hidden="true" className="size-4" />
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/50 pt-2">
          <span className="truncate font-mono text-[9.5px] font-semibold text-muted-foreground">
            {active.code}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 aria-hidden="true" className="size-3" />
            {t(verified)}
          </span>
        </div>
      </div>
    </div>
  );
}

function BlogPreview() {
  const t = useLandingText();
  const [langFilter, setLangFilter] = useState<"all" | "en" | "am">("all");
  const { filters, posts } = moreTools.previews.blog;
  const visible = langFilter === "all" ? posts : posts.filter((post) => post.lang === langFilter);

  return (
    <div className={previewBoxClass}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t(moreTools.cards[2].title)}
          className="inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-card/85 p-0.5"
        >
          {filters.map((f) => (
            <FilterChip
              key={f.id}
              active={langFilter === f.id}
              onClick={() => setLangFilter(f.id as "all" | "en" | "am")}
              label={t(f.label)}
            />
          ))}
        </div>
        <span className="text-[10px] font-semibold text-muted-foreground">EN · አማ</span>
      </div>

      <ul className="flex flex-1 flex-col justify-center gap-2">
        {visible.map((post) => (
          <li
            key={post.id}
            className="rounded-xl border border-border/65 bg-card p-2.5 shadow-2xs transition hover:border-emerald-500/35"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[9.5px] font-bold text-emerald-700 dark:text-emerald-300">
                {t(post.category)}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold text-muted-foreground">
                <span className="rounded bg-muted px-1 py-0.5 text-foreground/80">
                  {post.badge}
                </span>
                <Clock aria-hidden="true" className="size-2.5" />
                {t(post.readTime)}
              </span>
            </div>
            <p className="mt-1.5 line-clamp-2 text-xs leading-snug font-semibold text-foreground">
              {t(post.title)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Highlights verifiable platform breadth (books, universities, AI Study Set tools, payout rails)
 * plus three interactive mini-product showcase cards: Past Exams, Certificates, and Blog.
 */
export function LandingMoreTools() {
  const t = useLandingText();
  const { books } = useLibraryProgress();
  const titleId = `${moreTools.id}-title`;

  const counts: Record<string, number> = {
    books: books.filter(isBookAvailable).length,
    unis: DB_UNIVERSITY_COUNT,
    aiTools: aiStudy.tabs.filter((tab) => tab.id !== "upload").length,
    rails: ethiopianBanks.length + 1,
  };

  return (
    <LandingSection id={moreTools.id} labelledBy={titleId}>
      <SectionHeader
        id={titleId}
        eyebrow={t(moreTools.eyebrow)}
        title={t(moreTools.title)}
        subtitle={t(moreTools.subtitle)}
      />

      <Reveal className="mt-5 space-y-4">
        {/* Live verifiable stats bar */}
        <GlassCard className="p-3 sm:p-4">
          <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {moreTools.stats.map((stat) => {
              const meta = STAT_META[stat.id as keyof typeof STAT_META] ?? STAT_META.books;
              const Icon = meta.icon;
              const value = counts[stat.id] ?? 0;

              return (
                <li
                  key={stat.id}
                  className={cn(
                    tileClass,
                    "relative flex items-center gap-3 overflow-hidden px-3 py-2.5 transition hover:border-primary/30",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("absolute inset-x-0 top-0 h-[2px]", meta.bar)}
                  />
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-xl",
                      meta.accent,
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-serif text-xl leading-none font-bold text-foreground tabular-nums sm:text-2xl">
                      {formatNumber(value)}
                    </p>
                    <p className="mt-1 text-[11px] leading-tight font-medium text-muted-foreground sm:text-xs">
                      {t(stat.label)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </GlassCard>

        {/* Three interactive mini-product showcase cards */}
        <div className="grid gap-4 lg:grid-cols-3">
          {moreTools.cards.map((card) => {
            const meta = CARD_META[card.id as keyof typeof CARD_META] ?? CARD_META["past-exams"];
            const Icon = meta.icon;

            return (
              <GlassCard
                key={card.id}
                tiltDeg={3}
                className="group flex h-full flex-col overflow-hidden p-4 sm:p-5"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b opacity-85 transition-opacity duration-300 group-hover:opacity-100",
                    meta.glow,
                  )}
                />
                <div className="relative flex flex-1 flex-col">
                  {/* Card heading bar */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-xl ring-1 transition-transform duration-300 group-hover:scale-105",
                          meta.accent,
                        )}
                      >
                        <Icon aria-hidden="true" className="size-4.5" />
                      </span>
                      <h3 className="font-serif text-lg leading-tight font-semibold text-foreground">
                        {t(card.title)}
                      </h3>
                    </div>
                    <SampleBadge className="shrink-0 px-2 py-0.5 text-[9px]" />
                  </div>

                  {/* Interactive mini-UI preview */}
                  <div className="mt-3">
                    {card.id === "past-exams" ? (
                      <PastExamsPreview />
                    ) : card.id === "certificates" ? (
                      <CertificatesPreview />
                    ) : (
                      <BlogPreview />
                    )}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                    {t(card.body)}
                  </p>

                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-3.5">
                    {card.id === "past-exams" ? (
                      <Link
                        to="/blog"
                        search={{ tab: "papers" }}
                        className={cn(primaryButtonClass, "h-9 px-3.5 text-xs")}
                      >
                        {t(card.primary.label)}
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </Link>
                    ) : (
                      <Link
                        to={card.primary.href}
                        className={cn(primaryButtonClass, "h-9 px-3.5 text-xs")}
                      >
                        {t(card.primary.label)}
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </Link>
                    )}
                    <Link
                      to={card.secondary.href}
                      className={cn(secondaryButtonClass, "h-9 px-3.5 text-xs")}
                    >
                      {t(card.secondary.label)}
                    </Link>
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      </Reveal>
    </LandingSection>
  );
}
