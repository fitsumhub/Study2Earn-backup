/**
 * Shared calm, CMS-style layout primitives reused across Mock Exams and Exit Exams.
 * Uses only existing UI primitives and Tailwind tokens (light + dark mode).
 */
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// ── URL query parameter helper ────────────────────────────────────────────────

export function readUrlParam(key: string, fallback = ""): string {
  if (typeof window === "undefined") return fallback;
  try {
    return new URL(window.location.href).searchParams.get(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeUrlParams(updates: Record<string, string | null | undefined>) {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === undefined || value === "") {
        url.searchParams.delete(key);
      } else {
        url.searchParams.set(key, value);
      }
    }
    window.history.replaceState({}, "", url.toString());
  } catch {
    // Ignore history write restrictions
  }
}

export function useUrlParamState(
  key: string,
  defaultValue: string,
): [string, (next: string) => void] {
  const [value, setValue] = useState<string>(() => readUrlParam(key, defaultValue) || defaultValue);

  useEffect(() => {
    const current = readUrlParam(key, defaultValue) || defaultValue;
    if (current !== value) setValue(current);
    // Sync only once on mount so browser reloads restore URL state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: string) => {
      const normalized = next || defaultValue;
      setValue(normalized);
      writeUrlParams({ [key]: normalized === defaultValue ? null : normalized });
    },
    [key, defaultValue],
  );

  return [value, update];
}

// ── CMS Page Header ───────────────────────────────────────────────────────────

export function CmsHeader({
  title,
  description,
  action,
  badge,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-4 min-[1200px]:flex-row min-[1200px]:items-center min-[1200px]:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-serif text-2xl font-bold tracking-tight text-foreground">{title}</h2>
          {badge}
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

// ── Clickable 4-Card Stats Row ────────────────────────────────────────────────

export type CmsStatCard = {
  id: string;
  label: string;
  value: number | string;
  hint: string;
  tone?: "default" | "success" | "muted" | "danger" | "warning";
  active?: boolean;
  onClick?: () => void;
};

const STAT_TONE_RING: Record<NonNullable<CmsStatCard["tone"]>, string> = {
  default: "border-sky-600 bg-sky-500/[0.06] ring-1 ring-sky-600/25 dark:border-sky-500",
  success: "border-emerald-600 bg-emerald-500/[0.06] ring-1 ring-emerald-600/25",
  muted: "border-slate-500 bg-muted/60 ring-1 ring-slate-500/20",
  danger: "border-rose-600 bg-rose-500/[0.06] ring-1 ring-rose-600/25",
  warning: "border-amber-500 bg-amber-500/[0.06] ring-1 ring-amber-500/25",
};

export function CmsStatsRow({ items }: { items: CmsStatCard[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => {
        const tone = item.tone ?? "default";
        const Interactive = item.onClick ? "button" : "div";
        return (
          <Interactive
            key={item.id}
            type={item.onClick ? "button" : undefined}
            aria-pressed={item.onClick ? Boolean(item.active) : undefined}
            onClick={item.onClick}
            className={cn(
              "rounded-xl border border-border bg-card px-4 py-3.5 text-left transition-colors",
              item.onClick &&
                "cursor-pointer hover:border-sky-500/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50",
              item.active && STAT_TONE_RING[tone],
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
              {tone === "danger" && Number(item.value) > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-rose-500/12 px-1.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="size-3" />
                  Action
                </span>
              )}
              {tone === "success" && (
                <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
              )}
            </div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {typeof item.value === "number" ? item.value.toLocaleString() : item.value}
            </p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{item.hint}</p>
          </Interactive>
        );
      })}
    </div>
  );
}

// ── Sticky Filter Toolbar ─────────────────────────────────────────────────────

export function CmsStickyToolbar({
  searchId,
  searchValue,
  searchPlaceholder,
  searchLabel,
  onSearchChange,
  hasActiveFilters,
  onClearFilters,
  resultSummary,
  children,
}: {
  searchId: string;
  searchValue: string;
  searchPlaceholder: string;
  searchLabel: string;
  onSearchChange: (next: string) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultSummary?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 -mx-1 space-y-2.5 border-b border-border bg-background/95 px-1 py-2.5 backdrop-blur-sm">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-0 flex-1 lg:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={searchId}
            name={searchId}
            type="search"
            aria-label={searchLabel}
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchValue) {
                e.preventDefault();
                onSearchChange("");
              }
            }}
            className="h-9 rounded-lg border-border bg-card pl-9 pr-8 text-xs"
          />
          {searchValue && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {children}
          {hasActiveFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClearFilters}
              className="h-9 gap-1 px-2.5 text-xs text-sky-700 hover:bg-sky-500/10 hover:text-sky-800 dark:text-sky-400"
            >
              <X className="size-3.5" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {resultSummary && <div className="text-xs text-muted-foreground">{resultSummary}</div>}
    </div>
  );
}

// ── Pagination Bar ────────────────────────────────────────────────────────────

export function CmsPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (next: number) => void;
  onPageSizeChange: (next: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);

  return (
    <div className="flex flex-col gap-2.5 border-t border-border bg-card px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          {total === 0 ? "0 results" : `Showing ${start}–${end} of ${total}`}
        </span>
        <div className="flex items-center gap-1.5">
          <span>Rows:</span>
          <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
            <SelectTrigger aria-label="Rows per page" className="h-7 w-16 rounded-md text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[15, 25, 50].map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 px-2 text-xs"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          <ChevronLeft className="size-3.5" />
          Prev
        </Button>
        <span className="px-2 font-mono text-xs tabular-nums text-foreground">
          {safePage} / {pageCount}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 px-2 text-xs"
          disabled={safePage >= pageCount}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

// ── Loading & Error States ────────────────────────────────────────────────────

export function CmsTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      className="space-y-2 rounded-xl border border-border bg-card p-4"
      aria-busy="true"
      aria-label="Loading exams"
    >
      <Skeleton className="h-8 w-full" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}

export function CmsErrorState({
  title = "Could not load exams",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/5 px-6 py-10 text-center"
    >
      <AlertTriangle className="mb-2 size-6 text-rose-600 dark:text-rose-400" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{message}</p>
      {onRetry && (
        <Button type="button" size="sm" variant="outline" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

// ── Cross-workspace Switcher (Mock Exams ⇄ Exit Exams) ────────────────────────

export function ExamWorkspaceSwitcher({
  active,
  mockDrafts,
  exitDrafts,
  onSwitch,
}: {
  active: "exams" | "exitExams";
  mockDrafts: number;
  exitDrafts: number;
  onSwitch: (section: "exams" | "exitExams") => void;
}) {
  return (
    <div
      role="navigation"
      aria-label="Switch exam workspace"
      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 p-1 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-current={active === "exams" ? "page" : undefined}
        onClick={() => onSwitch("exams")}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer",
          active === "exams"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-white/80 hover:bg-white/10 hover:text-white",
        )}
      >
        <ClipboardList className="size-3.5" />
        <span>Mock Exams</span>
        <span
          className={cn(
            "rounded-full px-1.5 py-px font-mono text-xs tabular-nums",
            active === "exams" ? "bg-slate-900/10 text-slate-700" : "bg-white/15 text-white/90",
          )}
        >
          {mockDrafts}
        </span>
      </button>
      <button
        type="button"
        aria-current={active === "exitExams" ? "page" : undefined}
        onClick={() => onSwitch("exitExams")}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer",
          active === "exitExams"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-white/80 hover:bg-white/10 hover:text-white",
        )}
      >
        <GraduationCap className="size-3.5" />
        <span>Exit Exams</span>
        <span
          className={cn(
            "rounded-full px-1.5 py-px font-mono text-xs tabular-nums",
            active === "exitExams" ? "bg-slate-900/10 text-slate-700" : "bg-white/15 text-white/90",
          )}
        >
          {exitDrafts}
        </span>
      </button>
    </div>
  );
}
