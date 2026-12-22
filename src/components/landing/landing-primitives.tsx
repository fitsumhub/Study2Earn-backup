import type { ReactNode } from "react";

import { landingContent } from "@/content/landingContent";
import { cn } from "@/lib/utils";

import { useLandingText, useTilt } from "./landing-hooks";
import { glassClass } from "./landing-styles";

/** Section wrapper: same width as the sign-in page, with a compact vertical rhythm. */
export function LandingSection({
  id,
  labelledBy,
  className,
  children,
}: {
  id: string;
  labelledBy: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn(
        "relative z-10 mx-auto w-full max-w-[calc(1160px+5rem)] scroll-mt-24 px-4 py-6 sm:px-6 lg:px-10 lg:py-7",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Eyebrow line, heading and an optional lead paragraph. */
export function SectionHeader({
  id,
  eyebrow,
  title,
  subtitle,
  align = "center",
}: {
  id: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  align?: "center" | "start";
}) {
  const centered = align === "center";
  return (
    <div className={cn("max-w-3xl", centered && "mx-auto text-center")}>
      <p
        className={cn(
          "flex items-center gap-3 text-[11px] font-semibold tracking-[0.2em] text-primary uppercase",
          centered && "justify-center",
        )}
      >
        <span aria-hidden="true" className="h-px w-8 bg-primary/60" />
        {eyebrow}
      </p>
      <h2
        id={id}
        className="mt-2 font-serif text-[1.65rem] leading-[1.15] font-semibold tracking-tight text-balance text-foreground sm:text-3xl"
      >
        {title}
      </h2>
      {subtitle ? (
        <p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground sm:text-base">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

/** Glass card. With `tiltDeg` above zero it tilts toward the pointer and shows a glossy highlight. */
export function GlassCard({
  children,
  className,
  tiltDeg = 0,
}: {
  children: ReactNode;
  className?: string;
  tiltDeg?: number;
}) {
  const ref = useTilt<HTMLDivElement>(tiltDeg);
  return (
    <div
      ref={ref}
      className={cn("relative", glassClass, tiltDeg > 0 && "s2e-tilt s2e-glare", className)}
    >
      {children}
    </div>
  );
}

/** Wraps a block so it rises in 3D as it scrolls into view (CSS only; static without support). */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("s2e-reveal", className)}>{children}</div>;
}

/** The "Sample data" label every illustration carries: none of them show real people or results. */
export function SampleBadge({ className }: { className?: string }) {
  const t = useLandingText();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300",
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-500" />
      {t(landingContent.sampleLabel)}
    </span>
  );
}
