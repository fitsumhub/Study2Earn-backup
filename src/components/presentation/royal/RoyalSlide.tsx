import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { SlideMeta } from "@/presentation/data/slides";

import { ROYAL, ROYAL_SIZE } from "./tokens";

/**
 * Shared frame for the royal blue and gold slides: a solid top bar, a header with the kicker
 * and title in fixed positions, the content area, and a footer. Every royal slide uses it, so
 * the margins, title position and footer match from slide to slide.
 */
export function RoyalSlide({
  meta,
  kicker,
  title,
  status,
  titleLead,
  children,
}: {
  meta: SlideMeta;
  kicker: string;
  title: string;
  status?: ReactNode;
  titleLead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden"
      style={{ background: ROYAL.bg, color: ROYAL.text, fontFamily: ROYAL.font }}
    >
      <div
        aria-hidden="true"
        className="shrink-0"
        style={{ height: ROYAL_SIZE.topBar, background: ROYAL.primary }}
      />
      <div className="flex min-h-0 flex-1 flex-col" style={{ padding: ROYAL_SIZE.margin }}>
        <header className="shrink-0" style={{ height: 124 }}>
          <div
            className="flex items-center gap-3"
            style={{
              fontSize: ROYAL_SIZE.label,
              lineHeight: "20px",
              fontWeight: 600,
              color: ROYAL.primary,
            }}
          >
            <span>{kicker}</span>
            {status}
          </div>
          <div className="mt-3 flex items-center gap-4">
            {titleLead}
            <h2
              className="min-w-0"
              style={{
                fontSize: ROYAL_SIZE.title,
                fontWeight: 700,
                lineHeight: 1.15,
                letterSpacing: "-0.01em",
                color: ROYAL.text,
              }}
            >
              {title}
            </h2>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col" style={{ marginTop: 28 }}>
          {children}
        </main>

        <footer
          className="flex shrink-0 items-center justify-between"
          style={{
            marginTop: 24,
            height: 18,
            fontSize: ROYAL_SIZE.label,
            lineHeight: "18px",
            color: ROYAL.textMuted,
          }}
        >
          <div className="flex items-center gap-2">
            <span style={{ color: ROYAL.primary, fontWeight: 700 }}>Study2Earn</span>
            <span aria-hidden="true">·</span>
            <span>{meta.section}</span>
          </div>
          <div className="flex items-center gap-3">
            <span>study2earn.vercel.app</span>
            <span style={{ color: ROYAL.primary, fontWeight: 700 }}>{meta.number} / 25</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

/** "Live" status label: green dot and text, for real product features only. */
export function RoyalLive() {
  return (
    <span
      className="inline-flex items-center gap-2"
      style={{ color: ROYAL.success, fontWeight: 700 }}
    >
      <span
        aria-hidden="true"
        className="inline-block rounded-full"
        style={{ width: 8, height: 8, background: ROYAL.success }}
      />
      Live
    </span>
  );
}

/**
 * A real app screenshot, unchanged, inside a 1px #DCE3F0 border. The caption bar shows the
 * address and an optional badge.
 */
export function RoyalScreenshot({
  src,
  alt,
  url,
  badge,
  className,
}: {
  src: string;
  alt: string;
  url: string;
  badge?: string;
  className?: string;
}) {
  return (
    <figure
      className={cn("m-0 flex min-h-0 flex-col overflow-hidden rounded-lg", className)}
      style={{ border: `1px solid ${ROYAL.line}`, background: ROYAL.bg }}
    >
      <figcaption
        className="flex shrink-0 items-center justify-between gap-3 px-3"
        style={{
          height: 28,
          background: ROYAL.panel,
          borderBottom: `1px solid ${ROYAL.line}`,
          fontSize: ROYAL_SIZE.label,
          color: ROYAL.textMuted,
        }}
      >
        <span className="truncate">{url}</span>
        {badge && <span style={{ color: ROYAL.primary, fontWeight: 600 }}>{badge}</span>}
      </figcaption>
      <div className="relative min-h-0 flex-1">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-contain"
        />
      </div>
    </figure>
  );
}
