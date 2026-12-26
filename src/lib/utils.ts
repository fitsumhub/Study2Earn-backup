import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Guards against `javascript:`/`data:` URI injection in admin-authored links
 * (announcement banner, sponsor ad CTAs) that render for every visitor.
 * Only http(s), relative paths, anchors, and mailto are allowed through.
 */
export function safeHref(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return trimmed;
  return undefined;
}

/**
 * Short count for tight spaces (badges): exact below 1,000, then "1.4k", "15k", "1.2M".
 * Always rounds down, so a balance is never shown as more than it is.
 */
export function formatCompact(value: number): string {
  const n = Math.max(0, Math.floor(value));
  if (n < 1000) return String(n);
  const [unit, size] = n >= 1_000_000 ? ["M", 1_000_000] : ["k", 1000];
  const scaled = n / size;
  const shown = scaled < 10 ? Math.floor(scaled * 10) / 10 : Math.floor(scaled);
  return `${shown}${unit}`;
}
