import { Building2, Check, ChevronsUpDown, GraduationCap } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ETHIOPIAN_UNIVERSITIES,
  POPULAR_UNIVERSITIES,
  PRIVATE_UNIVERSITIES,
  PUBLIC_UNIVERSITIES,
  findUniversity,
  universitySearchValue,
  type EthiopianUniversity,
} from "@/lib/ethiopian-universities";
import { cn } from "@/lib/utils";

/** Small crest image (when available) or short-code monogram pill. */
export function UniversityCrest({
  university,
  size = "sm",
}: {
  university: EthiopianUniversity | null;
  size?: "sm" | "md";
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === "md" ? "size-8" : "size-6";
  if (university?.logo && !imgFailed) {
    return (
      <img
        src={university.logo}
        alt=""
        width={size === "md" ? 32 : 24}
        height={size === "md" ? 32 : 24}
        onError={() => setImgFailed(true)}
        className={cn(
          dim,
          "shrink-0 rounded-full border border-slate-200 bg-white object-contain p-0.5 dark:border-slate-700",
        )}
      />
    );
  }
  const code = (university?.short ?? "ET").slice(0, 3).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={cn(
        dim,
        "grid shrink-0 place-items-center rounded-full border border-sky-200 bg-sky-50 font-bold text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
        size === "md" ? "text-[10px]" : "text-[9px]",
      )}
    >
      {code}
    </span>
  );
}

/** Crisp labeled display for a user's selected university (view mode on Profile / Account). */
export function UniversityBadge({
  value,
  className,
}: {
  value: string | null | undefined;
  className?: string;
}) {
  const uni = useMemo(() => findUniversity(value), [value]);
  if (!value?.trim() && !uni) {
    return <span className={cn("text-sm text-slate-400 italic", className)}>Not set</span>;
  }
  return (
    <div className={cn("flex min-w-0 items-center justify-end gap-2 text-right", className)}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
            {uni ? uni.name : value}
          </span>
          {uni && (
            <span className="shrink-0 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
              {uni.short}
            </span>
          )}
        </div>
        {uni && (
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {uni.city} · {uni.type === "public" ? "Public" : "Private"} · {uni.am}
          </p>
        )}
      </div>
      <UniversityCrest university={uni} size="md" />
    </div>
  );
}

/**
 * Searchable selector listing all 52 Ethiopian universities (46 public + 6 private) as labeled
 * options with short codes, cities, crests, and Amharic names.
 */
export function UniversityPicker({
  id,
  value,
  onChange,
  placeholder = "Choose your Ethiopian university…",
  showQuickChips = false,
  className,
}: {
  id?: string;
  value: string;
  onChange: (name: string) => void;
  placeholder?: string;
  /** Show compact quick-select pills for major cohorts above/below the dropdown. */
  showQuickChips?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = useMemo(() => findUniversity(value), [value]);

  const handleSelect = (name: string) => {
    onChange(name);
    setSearch("");
    setOpen(false);
  };

  const renderItem = (uni: EthiopianUniversity) => {
    const active = selected?.slug === uni.slug || value.trim().toLowerCase() === uni.name.toLowerCase();
    return (
      <CommandItem
        key={uni.slug}
        value={universitySearchValue(uni)}
        onSelect={() => handleSelect(uni.name)}
        className="flex cursor-pointer items-center gap-2.5 px-2.5 py-2"
      >
        <UniversityCrest university={uni} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {uni.name}
            </span>
            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {uni.short}
            </span>
          </div>
          <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
            {uni.city} · {uni.am}
          </p>
        </div>
        <Check
          className={cn(
            "size-4 shrink-0 text-sky-600 transition-opacity dark:text-sky-400",
            active ? "opacity-100" : "opacity-0",
          )}
        />
      </CommandItem>
    );
  };

  return (
    <div className={cn("space-y-2", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Select Ethiopian university"
            className="h-auto min-h-10 w-full justify-between gap-2 rounded-xl border-slate-200 bg-white px-3 py-2 text-left font-normal shadow-2xs hover:border-sky-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/70 dark:hover:border-sky-600"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {selected ? (
                <>
                  <UniversityCrest university={selected} size="sm" />
                  <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {selected.name}
                  </span>
                  <span className="shrink-0 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                    {selected.short}
                  </span>
                </>
              ) : value.trim() ? (
                <>
                  <GraduationCap className="size-4 shrink-0 text-slate-400" />
                  <span className="truncate text-xs font-medium text-slate-900 dark:text-white">
                    {value}
                  </span>
                </>
              ) : (
                <>
                  <Building2 className="size-4 shrink-0 text-slate-400" />
                  <span className="truncate text-xs text-slate-400">{placeholder}</span>
                </>
              )}
            </div>
            <ChevronsUpDown className="size-4 shrink-0 text-slate-400" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] min-w-[290px] max-w-[420px] p-0"
        >
          <Command>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder={`Search ${ETHIOPIAN_UNIVERSITIES.length} Ethiopian universities (name, code, city)…`}
              className="text-xs"
            />
            <CommandList className="max-h-72">
              <CommandEmpty className="space-y-2 px-3 py-4 text-center text-xs text-slate-500">
                <p>No matching Ethiopian university found.</p>
                {search.trim().length >= 2 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleSelect(search.trim())}
                    className="h-8 text-xs"
                  >
                    Use &ldquo;{search.trim()}&rdquo;
                  </Button>
                )}
              </CommandEmpty>
              <CommandGroup heading={`Public Universities (${PUBLIC_UNIVERSITIES.length})`}>
                {PUBLIC_UNIVERSITIES.map(renderItem)}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup heading={`Private Universities (${PRIVATE_UNIVERSITIES.length})`}>
                {PRIVATE_UNIVERSITIES.map(renderItem)}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {showQuickChips && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Popular Ethiopian universities">
          {POPULAR_UNIVERSITIES.map((uni) => {
            const active = selected?.slug === uni.slug;
            return (
              <button
                key={uni.slug}
                type="button"
                onClick={() => onChange(uni.name)}
                title={`${uni.name} — ${uni.city}`}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition",
                  active
                    ? "border-sky-500 bg-sky-600 text-white shadow-2xs"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-500",
                )}
              >
                {uni.short}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
