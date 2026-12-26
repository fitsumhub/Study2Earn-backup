import { useRouter } from "@tanstack/react-router";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  Loader2,
  RotateCw,
} from "lucide-react";
import {
  useId,
  useState,
  type AnchorHTMLAttributes,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { useLang } from "@/hooks/use-lang";
import type { Lang } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";

/**
 * A normal <a href> (so crawlers, middle-click and "copy link" all work) that navigates inside the
 * app without a full reload. Query strings are kept exactly as written — "/blog?page=2".
 */
export function AppLink({
  href,
  children,
  onClick,
  target,
  keepScroll,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  /** Change what is on screen without jumping to the top (filters). */ keepScroll?: boolean;
}) {
  const router = useRouter();
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0 ||
      target === "_blank"
    )
      return;
    if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/")) return;
    e.preventDefault();
    if (keepScroll) void router.navigate({ href, resetScroll: false });
    else router.history.push(href);
  };
  return (
    <a href={href} target={target} onClick={handle} {...rest}>
      {children}
    </a>
  );
}

/** Header + footer + page background shared by every public platform page. */
export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <SiteHeader />
      <main id="main" className={cn("flex-1", className)}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

export function Container({
  children,
  className,
  narrow,
}: {
  children: ReactNode;
  className?: string;
  narrow?: boolean;
}) {
  return (
    <div
      className={cn("mx-auto w-full px-4 sm:px-6", narrow ? "max-w-3xl" : "max-w-6xl", className)}
    >
      {children}
    </div>
  );
}

// ── Formatting ──────────────────────────────────────────────────────────────

export function formatDate(
  iso: string | null | undefined,
  lang: Lang = "en",
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(lang === "am" ? "am-ET" : "en-GB", opts).format(d);
  } catch {
    return d.toDateString();
  }
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

export function formatBytes(n: number | null | undefined): string {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** "5 days ago" style label for recent dates, falling back to the date. */
export function timeAgo(iso: string, lang: Lang = "en"): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff)) return "";
  const min = Math.round(diff / 60_000);
  if (min < 1) return lang === "am" ? "አሁን" : "just now";
  if (min < 60) return lang === "am" ? `ከ${min} ደቂቃ በፊት` : `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return lang === "am" ? `ከ${h} ሰዓት በፊት` : `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 14) return lang === "am" ? `ከ${d} ቀን በፊት` : `${d}d ago`;
  return formatDate(iso, lang);
}

// ── Category colours (static class names so Tailwind keeps them) ────────────

const CAT: Record<string, { chip: string; gradient: string; dot: string }> = {
  sky: {
    chip: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    gradient: "from-sky-600 via-blue-700 to-indigo-900",
    dot: "bg-sky-500",
  },
  emerald: {
    chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    gradient: "from-emerald-600 via-teal-700 to-emerald-950",
    dot: "bg-emerald-500",
  },
  amber: {
    chip: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
    gradient: "from-amber-700 via-orange-700 to-amber-950",
    dot: "bg-amber-500",
  },
  indigo: {
    chip: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
    gradient: "from-indigo-600 via-blue-800 to-slate-900",
    dot: "bg-indigo-500",
  },
  teal: {
    chip: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-cyan-300",
    gradient: "from-teal-600 via-cyan-700 to-teal-950",
    dot: "bg-teal-500",
  },
  pink: {
    chip: "bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-300",
    gradient: "from-rose-600 via-pink-700 to-rose-950",
    dot: "bg-pink-500",
  },
  violet: {
    chip: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
    gradient: "from-violet-600 via-purple-700 to-indigo-950",
    dot: "bg-violet-500",
  },
  rose: {
    chip: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    gradient: "from-rose-600 via-red-700 to-rose-950",
    dot: "bg-rose-500",
  },
  slate: {
    chip: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
    gradient: "from-slate-600 via-slate-700 to-slate-950",
    dot: "bg-slate-500",
  },
};
export const catStyle = (color?: string | null) => CAT[color ?? ""] ?? CAT.sky;

export function Chip({
  children,
  className,
  color,
}: {
  children: ReactNode;
  className?: string;
  color?: string | null;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        catStyle(color).chip,
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Category-aligned geometric watermark art for articles without an uploaded photo. */
function CoverArtwork({
  categorySlug,
  kind,
}: {
  categorySlug?: string | null;
  kind?: string | null;
}) {
  const uid = useId();
  const variant =
    categorySlug === "exit-exam-tips"
      ? "target"
      : categorySlug === "study-skills" || categorySlug === "course-notes"
        ? "cards"
        : categorySlug === "platform-news"
          ? "rewards"
          : categorySlug === "scholarships-careers" || kind === "scholarship"
            ? "career"
            : "campus";
  const patId = `grid-${variant}-${uid}`;

  return (
    <svg
      viewBox="0 0 360 180"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-white"
      fill="none"
    >
      {/* Subtle Ethiopian cross / tilet dot lattice */}
      <defs>
        <pattern id={patId} width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1.2" fill="currentColor" fillOpacity="0.14" />
        </pattern>
      </defs>
      <rect width="360" height="180" fill={`url(#${patId})`} />
      <circle
        cx="305"
        cy="24"
        r="76"
        stroke="currentColor"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />
      <circle
        cx="305"
        cy="24"
        r="48"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeDasharray="4 4"
        strokeWidth="1.5"
      />

      {variant === "target" && (
        <g transform="translate(215 32)" stroke="currentColor" strokeWidth="2.2">
          <circle
            cx="58"
            cy="58"
            r="44"
            fill="currentColor"
            fillOpacity="0.08"
            strokeOpacity="0.32"
          />
          <circle cx="58" cy="58" r="28" strokeOpacity="0.45" />
          <circle
            cx="58"
            cy="58"
            r="12"
            fill="currentColor"
            fillOpacity="0.22"
            strokeOpacity="0.8"
          />
          <path d="M58 58 L98 18" strokeOpacity="0.85" strokeLinecap="round" />
          <path
            d="M84 18 H98 V32"
            strokeOpacity="0.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="-120"
            y="72"
            width="110"
            height="18"
            rx="9"
            fill="currentColor"
            fillOpacity="0.1"
            strokeOpacity="0.22"
          />
          <path
            d="M-108 81 H-26"
            strokeOpacity="0.45"
            strokeDasharray="16 8"
            strokeLinecap="round"
          />
        </g>
      )}

      {variant === "cards" && (
        <g transform="translate(212 36)" stroke="currentColor" strokeWidth="2">
          <rect
            x="6"
            y="16"
            width="84"
            height="62"
            rx="10"
            transform="rotate(-7 48 47)"
            fill="currentColor"
            fillOpacity="0.08"
            strokeOpacity="0.28"
          />
          <rect
            x="26"
            y="10"
            width="84"
            height="62"
            rx="10"
            transform="rotate(6 68 41)"
            fill="currentColor"
            fillOpacity="0.14"
            strokeOpacity="0.55"
          />
          <path d="M44 33 H92 M44 45 H82 M44 57 H70" strokeOpacity="0.7" strokeLinecap="round" />
          <circle
            cx="90"
            cy="56"
            r="10"
            fill="currentColor"
            fillOpacity="0.22"
            strokeOpacity="0.7"
          />
          <path
            d="M86 56 L89 59 L95 53"
            strokeOpacity="0.95"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {variant === "rewards" && (
        <g transform="translate(216 32)" stroke="currentColor" strokeWidth="2">
          <path
            d="M12 88 L40 62 L62 70 L98 28"
            strokeOpacity="0.8"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M84 28 H98 V42"
            strokeOpacity="0.8"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="92"
            cy="76"
            r="24"
            fill="currentColor"
            fillOpacity="0.16"
            strokeOpacity="0.6"
          />
          <text
            x="92"
            y="83"
            textAnchor="middle"
            fill="currentColor"
            fillOpacity="0.9"
            stroke="none"
            fontSize="16"
            fontWeight="700"
          >
            XP
          </text>
          <rect
            x="12"
            y="96"
            width="38"
            height="10"
            rx="5"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="none"
          />
        </g>
      )}

      {variant === "career" && (
        <g transform="translate(216 36)" stroke="currentColor" strokeWidth="2">
          <path
            d="M62 18 L112 40 L62 62 L12 40 Z"
            fill="currentColor"
            fillOpacity="0.15"
            strokeOpacity="0.7"
            strokeLinejoin="round"
          />
          <path
            d="M32 50 V74 C32 82 92 82 92 74 V50"
            fill="currentColor"
            fillOpacity="0.08"
            strokeOpacity="0.55"
          />
          <path d="M104 45 V72" strokeOpacity="0.75" strokeLinecap="round" />
          <circle cx="104" cy="76" r="4" fill="currentColor" fillOpacity="0.85" stroke="none" />
          <path d="M14 96 H112" strokeOpacity="0.28" strokeDasharray="6 6" strokeLinecap="round" />
        </g>
      )}

      {variant === "campus" && (
        <g transform="translate(216 34)" stroke="currentColor" strokeWidth="2">
          <path
            d="M26 92 V50 A34 34 0 0 1 94 50 V92 Z"
            fill="currentColor"
            fillOpacity="0.12"
            strokeOpacity="0.55"
          />
          <path d="M14 92 H106" strokeOpacity="0.65" strokeLinecap="round" />
          <path
            d="M44 92 V64 A16 16 0 0 1 76 64 V92"
            fill="currentColor"
            fillOpacity="0.14"
            strokeOpacity="0.45"
          />
          <circle
            cx="60"
            cy="40"
            r="8"
            fill="currentColor"
            fillOpacity="0.25"
            strokeOpacity="0.8"
          />
        </g>
      )}
    </svg>
  );
}

/** Image with an editorial illustrated fallback (also used when the image fails to load). */
export function Cover({
  src,
  alt,
  title,
  color,
  categorySlug,
  kind,
  showTitle = true,
  eyebrow,
  className,
  priority,
  width,
  height,
}: {
  src?: string | null;
  alt?: string | null;
  title: string;
  color?: string | null;
  categorySlug?: string | null;
  kind?: string | null;
  showTitle?: boolean;
  eyebrow?: string | null;
  className?: string;
  priority?: boolean;
  width?: number | null;
  height?: number | null;
}) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt ?? ""}
        width={width ?? undefined}
        height={height ?? undefined}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
        onError={() => setFailed(true)}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }
  return (
    <div
      className={cn(
        "relative flex h-full w-full items-end overflow-hidden bg-gradient-to-br p-4 sm:p-5",
        catStyle(color).gradient,
        className,
      )}
      aria-hidden="true"
    >
      <CoverArtwork categorySlug={categorySlug} kind={kind} />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" />
      {showTitle ? (
        <div className="relative space-y-1">
          {eyebrow && (
            <span className="inline-block rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/95 backdrop-blur-xs">
              {eyebrow}
            </span>
          )}
          <span className="block line-clamp-3 font-serif text-base font-bold leading-tight text-white drop-shadow-xs">
            {title}
          </span>
        </div>
      ) : (
        eyebrow && (
          <span className="relative inline-flex items-center rounded-full border border-white/25 bg-black/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-xs">
            {eyebrow}
          </span>
        )
      )}
    </div>
  );
}

// ── States ──────────────────────────────────────────────────────────────────

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2 className={cn("size-5 animate-spin text-sky-600", className)} aria-label="Loading" />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-800", className)}
      aria-hidden="true"
    />
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          <Skeleton className="aspect-[16/9] rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-5 w-11/12" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon = FileSearch,
  title,
  body,
  action,
  className,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/40",
        className,
      )}
    >
      <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300">
        <Icon className="size-6" />
      </div>
      <h3 className="font-serif text-lg font-bold">{title}</h3>
      {body && (
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{body}</p>
      )}
      {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useLang();
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center dark:border-red-900/50 dark:bg-red-950/30"
    >
      <AlertTriangle className="mx-auto mb-2 size-8 text-red-500" />
      <p className="text-sm font-medium text-red-800 dark:text-red-200">
        {message ?? t("common.somethingWrong")}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4 gap-2" onClick={onRetry}>
          <RotateCw className="size-3.5" /> {t("common.retry")}
        </Button>
      )}
    </div>
  );
}

// ── Pagination (real links so crawlers can follow them) ─────────────────────

function pageWindow(page: number, count: number): Array<number | "…"> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const set = new Set([1, 2, page - 1, page, page + 1, count - 1, count]);
  const nums = [...set].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out: Array<number | "…"> = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}

export function Pager({
  page,
  pageCount,
  hrefFor,
  className,
}: {
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
  className?: string;
}) {
  const { t } = useLang();
  if (pageCount <= 1) return null;
  const toTop = () => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const base =
    "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-3 text-sm font-medium transition";
  return (
    <nav
      aria-label="Pagination"
      className={cn("flex flex-wrap items-center justify-center gap-1.5", className)}
    >
      {page > 1 ? (
        <AppLink
          href={hrefFor(page - 1)}
          rel="prev"
          onClick={toTop}
          className={cn(
            base,
            "border-slate-200 bg-white hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900",
          )}
        >
          <ChevronLeft className="mr-1 size-4" /> {t("common.previous")}
        </AppLink>
      ) : null}
      {pageWindow(page, pageCount).map((n, i) =>
        n === "…" ? (
          <span key={`gap-${i}`} className="px-1 text-slate-400">
            …
          </span>
        ) : (
          <AppLink
            key={n}
            href={hrefFor(n)}
            onClick={toTop}
            aria-current={n === page ? "page" : undefined}
            className={cn(
              base,
              n === page
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-slate-200 bg-white hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900",
            )}
          >
            {n}
          </AppLink>
        ),
      )}
      {page < pageCount ? (
        <AppLink
          href={hrefFor(page + 1)}
          rel="next"
          onClick={toTop}
          className={cn(
            base,
            "border-slate-200 bg-white hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900",
          )}
        >
          {t("common.next")} <ChevronRight className="ml-1 size-4" />
        </AppLink>
      ) : null}
    </nav>
  );
}

export function SectionHeading({
  id,
  title,
  action,
  className,
}: {
  id?: string;
  title: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-end justify-between gap-3", className)}>
      <h2 id={id} className="font-serif text-xl font-bold tracking-tight sm:text-2xl">
        {title}
      </h2>
      {action}
    </div>
  );
}

/** Build a query string from defined, non-default values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
