/**
 * A thumbnail drawn by the real theme engine: the same tokens the live site uses, scoped to this
 * box. It is not a screenshot, so customisations show up in it immediately.
 */
import type { CSSProperties } from "react";

import { scopedVars } from "@/lib/theme/engine";
import type { ThemeConfig, ThemeMode } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { EthiopianSkyline, SKYLINE_FOR, TIBEB_FOR, TibebBand } from "../ethiopian-art";
import { Motif } from "../motifs";

const MINI_CARDS = [
  { label: "Courses", tone: "var(--s2e-deco-1)", pct: 68 },
  { label: "Mock CBT", tone: "var(--s2e-deco-2)", pct: 84 },
  { label: "Earn XP", tone: "var(--s2e-deco-3)", pct: 92 },
] as const;

export function MiniPreview({
  config,
  mode,
  titleAm,
  className,
}: {
  config: ThemeConfig;
  mode?: ThemeMode;
  titleAm?: string;
  className?: string;
}) {
  const shown = mode ?? config.defaultMode;
  const vars = scopedVars(config, shown) as CSSProperties;
  const d = config.decorations;
  const tibeb = TIBEB_FOR[config.motif];
  const skylineVariant = SKYLINE_FOR[config.motif] ?? "highlands";
  const { banner } = config;
  const amharic = banner.enabled && banner.bilingual && !!banner.titleAm;
  const displayTitleAm = amharic ? banner.titleAm : !banner.enabled && titleAm ? titleAm : null;

  const ctaBackground =
    config.gradient === "flat"
      ? "var(--primary)"
      : config.gradient === "vivid"
        ? "linear-gradient(90deg, var(--s2e-deco-1), var(--s2e-deco-2))"
        : "linear-gradient(90deg, var(--color-sky-600), var(--color-blue-600))";

  return (
    <div
      style={{
        ...vars,
        backgroundColor: "var(--background)",
        backgroundImage: "var(--s2e-pattern)",
        color: "var(--foreground)",
        fontFeatureSettings: '"lnum" 1',
      }}
      className={cn("relative select-none overflow-hidden", className)}
      aria-hidden="true"
    >
      {/* Dynamic specular glare & diagonal sheen sweep (opacity 0 at rest, active on hover) */}
      <div className="s2e-3d-glare pointer-events-none absolute inset-0 z-20" />
      <div className="s2e-3d-sheen pointer-events-none absolute inset-0 z-20" />

      {/* Miniature top navigation bar */}
      <div
        className="s2e-3d-nav flex items-center gap-1.5 border-b px-3 py-2"
        style={{
          backgroundColor: "var(--s2e-nav-bg)",
          borderColor: "var(--border)",
        }}
      >
        <span
          className="relative grid size-4 shrink-0 place-items-center rounded-[5px] text-[9px] font-bold text-white shadow-2xs"
          style={{
            background: "linear-gradient(135deg, var(--color-sky-500), var(--color-blue-600))",
          }}
        >
          S
          {tibeb && (
            <span
              className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full ring-1 ring-white/80"
              style={{ backgroundColor: "var(--s2e-tibeb-2)" }}
            />
          )}
        </span>
        <span
          className="text-[8.5px] font-bold tracking-tight"
          style={{ color: "var(--s2e-nav-text)", fontFamily: "var(--font-serif)" }}
        >
          Study2Earn
        </span>
        <span
          className="ml-1 h-2.5 w-6 rounded-full"
          style={{
            background: ctaBackground,
            opacity: 0.9,
          }}
        />
        <span
          className="h-1.5 w-4 rounded-full"
          style={{ backgroundColor: "var(--s2e-nav-text)", opacity: 0.35 }}
        />
        <span
          className="ml-auto inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5"
          style={{
            borderColor: "color-mix(in oklab, var(--brand-gold) 35%, transparent)",
            backgroundColor: "color-mix(in oklab, var(--brand-gold) 14%, transparent)",
          }}
        >
          <span
            className="size-1.5 rounded-full"
            style={{ backgroundColor: "var(--brand-gold)" }}
          />
          <span
            className="h-1 w-4 rounded-full"
            style={{ backgroundColor: "var(--s2e-nav-text)", opacity: 0.7 }}
          />
        </span>
      </div>

      {d.headerStrip.enabled &&
        (tibeb ? (
          <TibebBand variant={tibeb} height={8} />
        ) : (
          <div
            className="h-[3px]"
            style={{
              background:
                "repeating-linear-gradient(90deg, var(--s2e-deco-1) 0 8px, var(--s2e-deco-3) 8px 12px)",
            }}
          />
        ))}

      {/* Editorial hero preview */}
      <div
        className="relative flex items-center justify-between gap-2 px-3 py-2.5"
        style={{
          background:
            "linear-gradient(108deg, color-mix(in oklab, var(--s2e-deco-1) 11%, var(--card)) 0%, var(--card) 52%, color-mix(in oklab, var(--s2e-deco-3) 14%, var(--card)) 100%)",
        }}
      >
        <div className="s2e-3d-hero-text min-w-0">
          <p
            className={cn(
              "truncate text-[13px] font-bold leading-tight",
              displayTitleAm && "s2e-am",
            )}
            style={displayTitleAm ? undefined : { fontFamily: "var(--font-serif)" }}
          >
            {displayTitleAm
              ? displayTitleAm
              : banner.enabled && banner.title
                ? banner.title
                : "Master your exams"}
          </p>
          <p className="mt-0.5 text-[9px]" style={{ color: "var(--muted-foreground)" }}>
            Study verified MoE exams · earn XP
          </p>
          <div className="mt-1.5 flex items-center gap-1">
            <span
              className="s2e-3d-cta px-2 py-0.5 text-[9px] font-semibold shadow-2xs"
              style={{
                background: ctaBackground,
                color: config.gradient === "flat" ? "var(--primary-foreground)" : "#ffffff",
                borderRadius: "calc(var(--radius) - 2px)",
              }}
            >
              Start
            </span>
            <span
              className="border px-2 py-0.5 text-[9px] font-semibold"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--card)",
                borderRadius: "calc(var(--radius) - 2px)",
              }}
            >
              Library
            </span>
          </div>
        </div>
        {config.motif !== "none" && (
          <div className="s2e-3d-motif relative grid size-14 shrink-0 place-items-center">
            <span
              className="pointer-events-none absolute -inset-1.5 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, color-mix(in oklab, var(--s2e-deco-3) 24%, transparent) 0%, transparent 72%)",
              }}
            />
            <Motif id={config.motif} className="relative size-14 shrink-0" />
          </div>
        )}
      </div>

      {/* Miniature Study2Earn product feature cards */}
      <div className="grid grid-cols-3 gap-1.5 p-2.5">
        {MINI_CARDS.map((item) => (
          <div
            key={item.label}
            className="s2e-3d-mini-card border p-1.5"
            style={{
              backgroundColor: "var(--card)",
              borderColor: "var(--border)",
              borderRadius: "var(--radius)",
              boxShadow: "0 2px 6px -2px var(--s2e-shadow-color, rgb(0 0 0 / 0.08))",
            }}
          >
            <div className="flex items-center gap-1">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.tone }}
              />
              <span
                className="truncate text-[7.5px] font-bold leading-none"
                style={{ color: "var(--foreground)" }}
              >
                {item.label}
              </span>
            </div>
            <span
              className="mt-1.5 block h-1 w-4/5 rounded-full"
              style={{ backgroundColor: "var(--foreground)", opacity: 0.25 }}
            />
            <span
              className="mt-1 block h-1 overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--muted)" }}
            >
              <span
                className="block h-full rounded-full"
                style={{ width: `${item.pct}%`, backgroundColor: item.tone }}
              />
            </span>
          </div>
        ))}
      </div>
      {d.skyline.enabled && (
        <div className="s2e-3d-skyline">
          <EthiopianSkyline height={22} variant={skylineVariant} />
        </div>
      )}
    </div>
  );
}
