import { Link } from "@tanstack/react-router";
import { ArrowRight, Trophy } from "lucide-react";
import { useState } from "react";

import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { landingContent } from "@/content/landingContent";
import { getFrameById, RARITY_META } from "@/lib/frame-data";
import { cn } from "@/lib/utils";

import { fillText, formatNumber, useLandingText } from "./landing-hooks";
import {
  GlassCard,
  LandingSection,
  Reveal,
  SampleBadge,
  SectionHeader,
} from "./landing-primitives";
import { primaryButtonClass, secondaryButtonClass } from "./landing-styles";

const { leaderboard } = landingContent;
type ViewId = keyof typeof leaderboard.rows;

const medalClass = [
  "bg-linear-to-br from-amber-300 to-amber-500 text-amber-950",
  "bg-linear-to-br from-slate-200 to-slate-400 text-slate-900",
  "bg-linear-to-br from-orange-300 to-orange-500 text-orange-950",
];

function parseXp(value: string) {
  return Number(value.replace(/,/g, "")) || 0;
}

/** Rewards & Leaderboard: proportional XP bars and interactive collectible insignia inspector. */
export function LandingLeaderboard() {
  const t = useLandingText();
  const [view, setView] = useState<ViewId>("national");
  const [selectedFrameId, setSelectedFrameId] = useState<string>(leaderboard.insignias[0]);
  const titleId = `${leaderboard.id}-title`;
  const rows = leaderboard.rows[view];
  const topXp = Math.max(1, ...rows.map((r) => parseXp(r.xp)));
  const selectedFrame = getFrameById(selectedFrameId);

  return (
    <LandingSection id={leaderboard.id} labelledBy={titleId}>
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-10">
        <div>
          <SectionHeader
            id={titleId}
            align="start"
            eyebrow={t(leaderboard.eyebrow)}
            title={t(leaderboard.title)}
            subtitle={t(leaderboard.subtitle)}
          />

          <p className="mt-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t(leaderboard.insigniaTitle)}
          </p>
          <ul className="mt-2 grid grid-cols-4 gap-2 sm:gap-3">
            {leaderboard.insignias.map((frameId) => {
              const frame = getFrameById(frameId);
              if (!frame) return null;
              const active = selectedFrameId === frameId;
              return (
                <li key={frameId} className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedFrameId(frameId)}
                    className={cn(
                      "flex w-full cursor-pointer flex-col items-center rounded-2xl border p-2 text-center transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      active
                        ? "border-primary/45 bg-primary/8 shadow-sm"
                        : "border-transparent hover:bg-card/80",
                    )}
                  >
                    <ProfileFrameAvatar initials="ST" frameId={frameId} size="xs" equipped />
                    <p className="mt-1.5 w-full text-[11px] leading-tight font-semibold text-foreground sm:text-xs">
                      {frame.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {RARITY_META[frame.rarity].label}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>

          {selectedFrame ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-card px-3.5 py-2 text-xs shadow-xs">
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-foreground">{selectedFrame.name}</span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="text-muted-foreground">{selectedFrame.description}</span>
              </div>
              {selectedFrame.type === "xp" && selectedFrame.price !== undefined ? (
                <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary tabular-nums">
                  {fillText(t(leaderboard.insigniaXpCost), {
                    xp: formatNumber(selectedFrame.price),
                  })}
                </span>
              ) : selectedFrame.requirement ? (
                <span className="shrink-0 rounded-full bg-amber-500/12 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                  {selectedFrame.requirement.label}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/leaderboard" className={primaryButtonClass}>
              {t(leaderboard.view)}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link to="/rewards" className={secondaryButtonClass}>
              {t(leaderboard.insigniaLink)}
            </Link>
          </div>
        </div>

        <Reveal>
          <GlassCard tiltDeg={5} className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label={t(leaderboard.eyebrow)}
                className="inline-flex rounded-full border border-border/70 bg-background/80 p-1"
              >
                {leaderboard.views.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={view === item.id}
                    onClick={() => setView(item.id as ViewId)}
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      view === item.id
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(item.label)}
                  </button>
                ))}
              </div>
              <SampleBadge />
            </div>

            <ol key={view} className="mt-3 space-y-1.5 animate-in fade-in duration-200">
              {rows.map((row, index) => {
                const ratio = Math.round((parseXp(row.xp) / topXp) * 100);
                return (
                  <li
                    key={row.rank}
                    className={cn(
                      "relative flex items-center gap-3 overflow-hidden rounded-2xl border bg-background/70 px-3 py-2",
                      index === 0
                        ? "border-amber-400/40 bg-background/95 shadow-sm"
                        : "border-border/60",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute inset-y-0 left-0 transition-all duration-500",
                        index === 0 ? "bg-amber-400/10" : "bg-primary/6",
                      )}
                      style={{ width: `${ratio}%` }}
                    />
                    <span
                      className={cn(
                        "relative z-10 grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold shadow-sm",
                        medalClass[index],
                      )}
                    >
                      {row.rank}
                    </span>
                    <span className="relative z-10 min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                      {t(row.name)}
                    </span>
                    <span className="relative z-10 shrink-0 text-sm font-semibold text-primary tabular-nums">
                      {row.xp} XP
                    </span>
                  </li>
                );
              })}
            </ol>

            {/* Your own place shows on the student board only: the university board ranks schools. */}
            <div
              className={cn(view !== "national" && "invisible")}
              aria-hidden={view !== "national"}
            >
              <div
                aria-hidden="true"
                className="my-1.5 text-center text-xs tracking-[0.4em] text-muted-foreground"
              >
                ···
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/8 px-3 py-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {leaderboard.you.rank}
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Trophy aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  {t(leaderboard.you.name)}
                </span>
                <span className="shrink-0 text-sm font-semibold text-primary tabular-nums">
                  {leaderboard.you.xp} XP
                </span>
              </div>
            </div>
          </GlassCard>
        </Reveal>
      </div>
    </LandingSection>
  );
}
