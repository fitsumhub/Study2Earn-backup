import { Bookmark } from "lucide-react";
import type { ReactNode } from "react";

import { TOTAL_SLIDES, type SlideMeta, type VerificationStatus } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";
import { resolveEffectiveTheme, useDeckTheme } from "./deck-theme";
import { DeckStage3D } from "./DeckStage3D";

const STATUS_STYLES: Record<VerificationStatus, { dark: string; light: string; label: string }> = {
  LIVE: {
    label: "Live / Implemented",
    dark: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
    light: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  PARTIAL: {
    label: "Partial Rollout",
    dark: "bg-[#DBA01E]/15 text-[#ECD96E] border-[#DBA01E]/35",
    light: "bg-[#FDFCEF] text-[#884918] border-[#ECD96E]",
  },
  MANUAL: {
    label: "Manual Workflow",
    dark: "bg-[#C05343]/20 text-[#F7CDC5] border-[#DE7A6A]/35",
    light: "bg-[#FEF5F3] text-[#9E3B2E] border-[#F7CDC5]",
  },
  PLANNED: {
    label: "Planned / Future",
    dark: "bg-[#0F6973]/28 text-[#93C3CA] border-[#93C3CA]/35",
    light: "bg-[#EFF7F8] text-[#0F6973] border-[#CBE1E4]",
  },
  CONTEXT: {
    label: "Cited Context",
    dark: "bg-[#FAF0EE]/10 text-[#E4D9D7] border-[#FAF0EE]/20",
    light: "bg-[#F2E7E3] text-[#544542] border-[#ECDCD8]",
  },
  PROPOSED: {
    label: "Proposed Model",
    dark: "bg-[#DBA01E]/15 text-[#ECD96E] border-[#DBA01E]/35",
    light: "bg-[#FDFCEF] text-[#884918] border-[#ECD96E]",
  },
};

export function StatusBadge({
  status,
  theme = "dark",
  label,
  className,
}: {
  status: VerificationStatus;
  theme?: "dark" | "light";
  label?: string;
  className?: string;
}) {
  const { themeId } = useDeckTheme();
  const effectiveTheme = resolveEffectiveTheme(themeId, theme);
  const s = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap",
        effectiveTheme === "dark" ? s.dark : s.light,
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          status === "LIVE" && "bg-emerald-400",
          status === "PARTIAL" && "bg-[#DBA01E]",
          (status === "MANUAL" || status === "PROPOSED") && "bg-[#DE7A6A]",
          status === "PLANNED" && "bg-[#0F6973]",
          status === "CONTEXT" && "bg-[#A49896]",
        )}
      />
      {label ?? s.label}
    </span>
  );
}

export function DeckBrand({
  theme = "dark",
  compact = false,
  respectDeckTheme = false,
}: {
  theme?: "dark" | "light";
  compact?: boolean;
  respectDeckTheme?: boolean;
}) {
  const { themeId } = useDeckTheme();
  const effectiveTheme = respectDeckTheme ? resolveEffectiveTheme(themeId, theme) : theme;
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <img
        src="/brand/png/app-icon-192.png"
        alt="Study2Earn"
        className={cn("rounded-lg object-contain", compact ? "size-6" : "size-8")}
      />
      <span
        className={cn(
          "font-serif font-bold tracking-tight leading-none",
          compact ? "text-[15px]" : "text-lg",
          effectiveTheme === "dark" ? "text-[#FAF0EE]" : "text-[#261715]",
        )}
      >
        Study
        <span className={effectiveTheme === "dark" ? "text-[#DBA01E]" : "text-[#D4961A]"}>2</span>
        <span className={effectiveTheme === "dark" ? "text-[#EEA599]" : "text-[#9E3B2E]"}>
          Earn
        </span>
      </span>
    </div>
  );
}

export function SlideShell({
  meta,
  children,
  bgClassName,
  className,
  hideFooter = false,
}: {
  meta: SlideMeta;
  children: ReactNode;
  bgClassName?: string;
  className?: string;
  hideFooter?: boolean;
}) {
  const { themeId, showStripe, bookmarks } = useDeckTheme();
  const effectiveTheme = resolveEffectiveTheme(themeId, meta.theme);
  const dark = effectiveTheme === "dark";
  const isPinned = bookmarks.includes(meta.index);

  return (
    <div
      className={cn(
        "s2e-slide-shell s2e-slide-canvas relative flex h-full w-full flex-col overflow-hidden",
        dark
          ? "bg-[#130B0A] text-[#FAF0EE] s2e-deck-grid-dark"
          : (bgClassName ?? "bg-[#FCF7F5] text-[#261715] s2e-deck-grid-light"),
        className,
      )}
    >
      <DeckStage3D slug={meta.slug} />

      {/* Signature live website Rift Valley 3-strand Tibeb stripe */}
      {showStripe && (
        <div
          className="s2e-tibeb-stripe relative z-20 h-[3px] w-full shrink-0"
          aria-hidden="true"
        />
      )}

      <div className="s2e-slide-body relative z-10 flex min-h-0 flex-1 flex-col px-12 pt-7 pb-5">
        {children}
      </div>

      {!hideFooter && (
        <div
          className={cn(
            "s2e-slide-footer relative z-10 flex h-10 shrink-0 items-center justify-between border-t px-12 text-[11px] font-medium backdrop-blur-sm",
            dark
              ? "border-[#FAF0EE]/10 bg-[#0F0908]/85 text-[#A49896]"
              : "border-[#ECDCD8] bg-[#FFFAF8]/90 text-[#695B58]",
          )}
        >
          <div className="flex items-center gap-3">
            <DeckBrand theme={effectiveTheme} compact />
            <span className="text-[#A49896]" aria-hidden="true">
              /
            </span>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]",
                dark
                  ? "border-[#93C3CA]/25 bg-[#0F6973]/25 text-[#93C3CA]"
                  : "border-[#CBE1E4] bg-[#EFF7F8] text-[#0F6973]",
              )}
            >
              {meta.section}
            </span>
            {isPinned && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  dark
                    ? "border-[#DBA01E]/35 bg-[#DBA01E]/15 text-[#ECD96E]"
                    : "border-[#ECD96E] bg-[#FDFCEF] text-[#884918]",
                )}
              >
                <Bookmark className="size-2.5 fill-current" />
                Pinned
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 s2e-deck-tabular">
            <span className="hidden sm:inline">study2earn.vercel.app</span>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 font-semibold",
                dark
                  ? "border border-[#FAF0EE]/12 bg-[#201311] text-[#FAF0EE]"
                  : "border border-[#ECDCD8] bg-[#F2E7E3] text-[#261715]",
              )}
            >
              {meta.number} / {TOTAL_SLIDES}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function SlideHeader({
  meta,
  eyebrow,
  title,
  subtitle,
  rightSlot,
}: {
  meta: SlideMeta;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
}) {
  const { themeId } = useDeckTheme();
  const effectiveTheme = resolveEffectiveTheme(themeId, meta.theme);
  const dark = effectiveTheme === "dark";
  return (
    <div className="mb-4 flex shrink-0 items-start justify-between gap-6">
      <div className={cn("min-w-0", rightSlot && "flex-[1_1_440px]")}>
        <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.16em]",
              dark
                ? "border-[#DE7A6A]/30 bg-[#C05343]/16 text-[#EEA599]"
                : "border-[#F7CDC5] bg-[#FEF5F3] text-[#9E3B2E]",
            )}
          >
            <span
              className={cn(
                "inline-block size-1.5 shrink-0 rounded-full",
                dark ? "bg-[#DBA01E]" : "bg-[#D4961A]",
              )}
            />
            {meta.number} · {eyebrow ?? meta.section}
          </span>
          {meta.statusTag && <StatusBadge status={meta.statusTag} theme={meta.theme} />}
        </div>
        <h2
          className={cn(
            "font-serif text-[34px] font-bold leading-[1.1] tracking-tight",
            dark ? "text-[#FAF0EE]" : "text-[#261715]",
          )}
        >
          {title}
        </h2>
        {subtitle && (
          <p
            className={cn(
              "mt-1.5 max-w-4xl text-[14.5px] leading-snug",
              dark ? "text-[#CABEBC]" : "text-[#544542]",
            )}
          >
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
}

/**
 * A screenshot in a browser window. The window takes the picture's own shape, so there are no bands
 * around it. Where the slide has less height, the window is shorter and shows the top of the page,
 * as a real browser does.
 */
export function BrowserFrame({
  src,
  width,
  height,
  alt,
  url,
  badge,
  theme = "dark",
  className,
}: {
  src: string;
  /** Size of the picture file. It keeps the space free while the picture loads. */
  width: number;
  height: number;
  alt: string;
  url: string;
  badge?: string;
  theme?: "dark" | "light";
  className?: string;
}) {
  const { themeId } = useDeckTheme();
  const dark = resolveEffectiveTheme(themeId, theme) === "dark";
  return (
    <div
      className={cn(
        "flex max-h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl border shadow-2xl",
        dark
          ? "border-[#FAF0EE]/15 bg-[#201311] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.72)] ring-1 ring-inset ring-white/5"
          : "border-[#ECDCD8] bg-white shadow-[0_20px_50px_-14px_rgba(38,23,21,0.14)]",
        className,
      )}
    >
      <div
        className={cn(
          "s2e-browser-bar flex h-8 shrink-0 items-center justify-between border-b px-3.5",
          dark ? "border-[#FAF0EE]/10 bg-[#271917]" : "border-[#ECDCD8] bg-[#FFFAF8]",
        )}
      >
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#DE7A6A]/90" />
          <span className="size-2.5 rounded-full bg-[#DBA01E]/90" />
          <span className="size-2.5 rounded-full bg-[#0F6973]/90" />
        </div>
        <div
          className={cn(
            "mx-3 flex max-w-[260px] items-center gap-1.5 truncate rounded-md px-2.5 py-0.5 font-mono text-[10px]",
            dark
              ? "border border-[#FAF0EE]/10 bg-[#130B0A]/85 text-[#E4D9D7]"
              : "border border-[#ECDCD8] bg-white text-[#544542]",
          )}
        >
          <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" />
          <span className="truncate">{url}</span>
        </div>
        {badge ? (
          <span
            className={cn(
              "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider",
              dark ? "bg-[#C05343]/22 text-[#EEA599]" : "bg-[#FDE7E3] text-[#9E3B2E]",
            )}
          >
            {badge}
          </span>
        ) : (
          <span className="w-8" />
        )}
      </div>
      <div className={cn("min-h-0 flex-1 overflow-hidden", dark ? "bg-[#130B0A]" : "bg-[#FCF7F5]")}>
        <img
          src={src}
          width={width}
          height={height}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full"
        />
      </div>
    </div>
  );
}

export function MetricTile({
  value,
  label,
  sub,
  accent = "terracotta",
  theme = "dark",
  className,
}: {
  value: string;
  label: string;
  sub?: string;
  accent?: "terracotta" | "gold" | "navy" | "teal" | "emerald" | "slate" | "blue" | "orange";
  theme?: "dark" | "light";
  className?: string;
}) {
  const { themeId } = useDeckTheme();
  const dark = resolveEffectiveTheme(themeId, theme) === "dark";
  const accentText =
    accent === "gold" || accent === "orange"
      ? dark
        ? "text-[#DBA01E]"
        : "text-[#D4961A]"
      : accent === "emerald"
        ? dark
          ? "text-emerald-400"
          : "text-emerald-700"
        : accent === "navy" || accent === "teal" || accent === "blue"
          ? dark
            ? "text-[#93C3CA]"
            : "text-[#0F6973]"
          : accent === "slate"
            ? dark
              ? "text-[#E4D9D7]"
              : "text-[#544542]"
            : dark
              ? "text-[#EEA599]"
              : "text-[#9E3B2E]";
  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        dark ? "border-[#FAF0EE]/12 bg-[#201311]/95" : "border-[#ECDCD8] bg-white shadow-sm",
        className,
      )}
    >
      <div
        className={cn(
          "font-serif text-[28px] font-bold leading-none tracking-tight s2e-deck-tabular",
          accentText,
        )}
      >
        {value}
      </div>
      <div
        className={cn(
          "mt-1.5 text-[13px] font-semibold",
          dark ? "text-[#FAF0EE]" : "text-[#261715]",
        )}
      >
        {label}
      </div>
      {sub && (
        <div
          className={cn(
            "mt-0.5 text-[11px] leading-snug",
            dark ? "text-[#A49896]" : "text-[#695B58]",
          )}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
