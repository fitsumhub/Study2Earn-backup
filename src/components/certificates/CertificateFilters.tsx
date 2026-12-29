import { ArrowUpDown, Search, X } from "lucide-react";

import {
  CATEGORY_ICONS,
  type FilterKey,
  type SortKey,
} from "@/components/certificates/certificate-ui";
import { Input } from "@/components/ui/input";
import type { CertificateCategory } from "@/lib/certificate-data";
import { cn } from "@/lib/utils";

interface CertificateFiltersProps {
  searchQuery: string;
  onSearch: (value: string) => void;
  sortKey: SortKey;
  onSort: (key: SortKey) => void;
  filterKey: FilterKey;
  onFilter: (key: FilterKey) => void;
  shown: number;
  total: number;
  readyCount: number;
  claimedCount: number;
  inProgressCount: number;
}

const SORTS: { id: SortKey; label: string }[] = [
  { id: "closest", label: "Closest" },
  { id: "xp", label: "Highest XP" },
  { id: "default", label: "Curriculum" },
];

const CATEGORIES: { id: CertificateCategory; label: string }[] = [
  { id: "study-time", label: "Study Time" },
  { id: "questions-solved", label: "Question Mastery" },
  { id: "curriculum-mastery", label: "Freshman Core" },
  { id: "national-entrance", label: "Practice Exams" },
  { id: "streak-discipline", label: "Discipline" },
  { id: "applied-finance", label: "Applied Finance" },
];

const ACTIVE = "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs";
const IDLE =
  "border border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white";

export function CertificateFilters({
  searchQuery,
  onSearch,
  sortKey,
  onSort,
  filterKey,
  onFilter,
  shown,
  total,
  readyCount,
  claimedCount,
  inProgressCount,
}: CertificateFiltersProps) {
  const statuses: { id: FilterKey; label: string; count: number; highlight?: boolean }[] = [
    { id: "all", label: "All", count: total },
    { id: "ready", label: "Ready to Claim", count: readyCount, highlight: readyCount > 0 },
    { id: "claimed", label: "Claimed", count: claimedCount },
    { id: "in-progress", label: "In Progress", count: inProgressCount },
  ];

  return (
    <div className="space-y-3">
      {/* Row 1: find · order · status */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <div className="relative w-full @2xl:min-w-64 @2xl:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            id="cert-search-input"
            name="certSearch"
            aria-label="Search certificates, skills, or requirements"
            value={searchQuery}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search certificates, skills, or requirements..."
            className="h-9 rounded-xl border-slate-200 bg-white pl-9 pr-8 text-xs dark:border-slate-800 dark:bg-slate-900"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Sort credentials"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <ArrowUpDown className="ml-1.5 mr-0.5 size-3.5 text-slate-400" />
          {SORTS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={sortKey === opt.id}
              onClick={() => onSort(opt.id)}
              className={cn(
                "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition",
                sortKey === opt.id
                  ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Filter by status"
          className="scrollbar-none -mx-1 flex max-w-full items-center gap-2 overflow-x-auto px-1 py-0.5"
        >
          {statuses.map((tab) => {
            const active = filterKey === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => onFilter(tab.id)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all",
                  active
                    ? ACTIVE
                    : tab.highlight
                      ? "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700"
                      : IDLE,
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[10px] font-black tabular-nums",
                    active ? "bg-white/25 text-white" : "bg-slate-900/[0.06] dark:bg-white/10",
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: category · result count */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div
          role="group"
          aria-label="Filter by category"
          className="scrollbar-none -mx-1 flex max-w-full items-center gap-2 overflow-x-auto px-1 py-0.5"
        >
          {CATEGORIES.map((cat) => {
            const active = filterKey === cat.id;
            const Icon = CATEGORY_ICONS[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => onFilter(cat.id)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all",
                  active ? ACTIVE : IDLE,
                )}
              >
                <Icon className="size-3.5" />
                {cat.label}
              </button>
            );
          })}
        </div>

        <p
          className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400"
          aria-live="polite"
        >
          Showing <strong className="text-slate-800 dark:text-white">{shown}</strong> of {total}{" "}
          credentials
        </p>
      </div>
    </div>
  );
}
