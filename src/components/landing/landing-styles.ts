/**
 * Shared class strings for the landing sections. Colours come from the theme tokens (card, border,
 * primary, muted-foreground), so every section follows the active theme in light and dark mode.
 */

/**
 * Raised card: a soft warm shadow in light mode and a deep one in dark mode. No backdrop blur: the
 * landing sections sit on a solid surface, and many blurred layers would slow scrolling on phones.
 */
export const glassClass =
  "rounded-3xl border border-border/70 bg-card shadow-[0_1px_0_rgba(255,255,255,0.55)_inset,0_24px_60px_-30px_rgba(60,30,10,0.35)] dark:border-white/10 dark:shadow-[0_1px_0_rgba(255,255,255,0.06)_inset,0_24px_60px_-30px_rgba(0,0,0,0.7)]";

/** Inner tile inside a card. */
export const tileClass =
  "rounded-2xl border border-border/60 bg-background/70 shadow-sm dark:border-white/10";

export const primaryButtonClass =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none";

export const secondaryButtonClass =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-card/90 px-5 text-sm font-semibold text-foreground transition hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none";
