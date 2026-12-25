import { CheckCircle2, Loader2, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  ETHIOPIA_EXIT_EXAM_CATALOG,
  EXIT_EXAM_CATEGORIES,
  type ExitProgramCatalogEntry,
} from "@/lib/exit-exam-blueprints";
import { cn } from "@/lib/utils";

/**
 * Complete directory of Ethiopian MoE National Exit Exam undergraduate programs
 * organized by category. Clearly distinguishes the 6 programs with live playable
 * practice banks from planned catalog programs ready to author.
 */
export function ExitProgramsDirectory({
  liveCountsByCourseId,
  onCreateProgramExam,
  onFocusLiveCourse,
}: {
  liveCountsByCourseId: Map<string, number>;
  onCreateProgramExam: (program: ExitProgramCatalogEntry) => void;
  onFocusLiveCourse: (courseId: string) => void;
}) {
  const [category, setCategory] = useState<string>("all");
  const [status, setStatus] = useState<"all" | "live" | "planned">("all");
  const [search, setSearch] = useState("");
  const { debounced: debouncedSearch, pending } = useDebouncedValue(search, 250, {
    immediateEmpty: true,
  });

  const liveTotal = useMemo(
    () => ETHIOPIA_EXIT_EXAM_CATALOG.filter((p) => Boolean(p.liveCourseId)).length,
    [],
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of ETHIOPIA_EXIT_EXAM_CATALOG) {
      map.set(p.category, (map.get(p.category) ?? 0) + 1);
    }
    return map;
  }, []);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return ETHIOPIA_EXIT_EXAM_CATALOG.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (status === "live" && !p.liveCourseId) return false;
      if (status === "planned" && p.liveCourseId) return false;
      if (tokens.length === 0) return true;
      const haystack = [p.code, p.name, p.degree, p.category, p.track, ...p.coreAreas]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [category, status, debouncedSearch]);

  const grouped = useMemo(() => {
    const map = new Map<string, ExitProgramCatalogEntry[]>();
    for (const p of filtered) {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    }
    return EXIT_EXAM_CATEGORIES.filter((c) => map.has(c)).map((c) => ({
      category: c,
      programs: map.get(c)!,
    }));
  }, [filtered]);

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-t border-border pt-6">
        <div>
          <h3 className="font-serif text-lg font-bold text-foreground">
            All Ethiopia Exit Exam Programs ({ETHIOPIA_EXIT_EXAM_CATALOG.length})
          </h3>
          <p className="text-xs text-muted-foreground">
            {liveTotal} live practice banks ·{" "}
            {ETHIOPIA_EXIT_EXAM_CATALOG.length - liveTotal} cataloged MoE programs ready to add
            question banks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            {pending ? (
              <Loader2 className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : (
              <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            )}
            <Input
              type="search"
              aria-busy={pending}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && search) {
                  e.preventDefault();
                  setSearch("");
                }
              }}
              placeholder="Search programs or topics…"
              className="h-8 pl-8 pr-7 text-xs rounded-lg bg-card"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear program search"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex h-8 items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
            {(
              [
                ["all", "All"],
                ["live", `Live (${liveTotal})`],
                ["planned", "Planned"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatus(k)}
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition cursor-pointer",
                  status === k
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category tabs */}
      <div
        role="tablist"
        aria-label="Ethiopia exit exam categories"
        className="flex flex-wrap gap-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={category === "all"}
          onClick={() => setCategory("all")}
          className={cn(
            "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
            category === "all"
              ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
              : "border-border bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          All
          <span className="font-mono text-[10px] opacity-75">
            {ETHIOPIA_EXIT_EXAM_CATALOG.length}
          </span>
        </button>
        {EXIT_EXAM_CATEGORIES.map((cat) => {
          const active = category === cat;
          const cnt = categoryCounts.get(cat) ?? 0;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(cat)}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                active
                  ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {cat}
              <span className="font-mono text-[10px] opacity-75">{cnt}</span>
            </button>
          );
        })}
      </div>

      {/* Grouped Program Grid */}
      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-10 text-center text-xs text-muted-foreground">
          No exit exam programs match your filters.
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((grp) => (
            <section key={grp.category} className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {grp.category}
                </h4>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {grp.programs.length} program{grp.programs.length !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {grp.programs.map((prog) => {
                  const isLive = Boolean(prog.liveCourseId);
                  const sittingCount = prog.liveCourseId
                    ? (liveCountsByCourseId.get(prog.liveCourseId) ?? 0)
                    : 0;
                  return (
                    <div
                      key={prog.code}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-3.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground leading-snug">
                              {prog.degree} {prog.name}
                            </p>
                            <p className="font-mono text-[10px] text-muted-foreground">
                              {prog.code} · {prog.track}
                            </p>
                          </div>
                          {isLive ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                              <CheckCircle2 className="size-2.5" />
                              Live ({sittingCount})
                            </span>
                          ) : (
                            <span className="rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground shrink-0">
                              Planned
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground line-clamp-2">
                          {prog.coreAreas.join(" · ")}
                        </p>
                      </div>

                      <div className="flex items-center justify-end border-t border-border/60 pt-2">
                        {isLive && prog.liveCourseId ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px] rounded-lg cursor-pointer"
                            onClick={() => onFocusLiveCourse(prog.liveCourseId!)}
                          >
                            Manage sittings
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1 text-[11px] rounded-lg cursor-pointer"
                            onClick={() => onCreateProgramExam(prog)}
                          >
                            <Plus className="size-3" />
                            Create exam
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
