import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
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
 * Searchable catalog of all 69 Ethiopian MoE National Exit Exam undergraduate programs.
 * Clearly distinguishes programs with published sittings, programs with drafts only, and
 * planned programs ready to author (never calling draft-only programs "Live").
 */
export function ExitProgramsDirectory({
  liveCountsByCourseId,
  publishedCountsByCourseId,
  onCreateProgramExam,
  onFocusLiveCourse,
}: {
  /** Total sittings seeded/authored per liveCourseId (including drafts). */
  liveCountsByCourseId: Map<string, number>;
  /** Published sittings per liveCourseId (actually live to students). */
  publishedCountsByCourseId?: Map<string, number>;
  onCreateProgramExam: (program: ExitProgramCatalogEntry) => void;
  onFocusLiveCourse: (courseId: string) => void;
}) {
  const [category, setCategory] = useState<string>("all");
  const [status, setStatus] = useState<"all" | "with_sittings" | "published" | "planned">("all");
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () => new Set(["Computing", "Business", "Health", "Law"]),
  );
  const { debounced: debouncedSearch, pending } = useDebouncedValue(search, 200, {
    immediateEmpty: true,
  });

  const withSittingsTotal = useMemo(
    () => ETHIOPIA_EXIT_EXAM_CATALOG.filter((p) => Boolean(p.liveCourseId)).length,
    [],
  );

  const publishedProgramsTotal = useMemo(
    () =>
      ETHIOPIA_EXIT_EXAM_CATALOG.filter(
        (p) => p.liveCourseId && (publishedCountsByCourseId?.get(p.liveCourseId) ?? 0) > 0,
      ).length,
    [publishedCountsByCourseId],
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
      const pubCount = p.liveCourseId ? (publishedCountsByCourseId?.get(p.liveCourseId) ?? 0) : 0;
      if (category !== "all" && p.category !== category) return false;
      if (status === "with_sittings" && !p.liveCourseId) return false;
      if (status === "published" && pubCount === 0) return false;
      if (status === "planned" && p.liveCourseId) return false;
      if (tokens.length === 0) return true;
      const haystack = [p.code, p.name, p.degree, p.category, p.track, ...p.coreAreas]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [category, status, debouncedSearch, publishedCountsByCourseId]);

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

  const allExpanded = grouped.length > 0 && grouped.every((g) => expandedGroups.has(g.category));
  const autoExpand = Boolean(debouncedSearch.trim()) || category !== "all";

  const toggleGroup = (name: string) =>
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <div className="space-y-4">
      {/* Header & Search */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            MoE Undergraduate Program Catalog ({ETHIOPIA_EXIT_EXAM_CATALOG.length})
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {withSittingsTotal} with authored sittings ({publishedProgramsTotal} published) ·{" "}
            {ETHIOPIA_EXIT_EXAM_CATALOG.length - withSittingsTotal} planned programs ready to add.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-60">
            {pending ? (
              <Loader2 className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : (
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            )}
            <Input
              id="exit-programs-search"
              name="exit-programs-search"
              type="search"
              aria-label="Search MoE exit exam programs or topics"
              aria-busy={pending}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && search) {
                  e.preventDefault();
                  setSearch("");
                }
              }}
              placeholder="Search programs, codes, topics…"
              className="h-8.5 rounded-lg bg-background pl-8 pr-7 text-xs"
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

          <div
            role="group"
            aria-label="Filter programs by readiness"
            className="inline-flex h-8.5 items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]"
          >
            {(
              [
                ["all", "All"],
                ["with_sittings", `With sittings (${withSittingsTotal})`],
                ["published", `Published (${publishedProgramsTotal})`],
                ["planned", "Planned"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={status === k}
                onClick={() => setStatus(k)}
                className={cn(
                  "rounded-md px-2 py-1 font-medium whitespace-nowrap transition cursor-pointer",
                  status === k
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {!autoExpand && grouped.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8.5 gap-1 px-2.5 text-xs"
              onClick={() =>
                setExpandedGroups(allExpanded ? new Set() : new Set(grouped.map((g) => g.category)))
              }
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="size-3.5" /> Collapse
                </>
              ) : (
                <>
                  <ChevronsUpDown className="size-3.5" /> Expand
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Field Filter Pills */}
      <div role="tablist" aria-label="MoE academic fields" className="flex flex-wrap gap-1.5">
        <button
          type="button"
          role="tab"
          aria-selected={category === "all"}
          onClick={() => setCategory("all")}
          className={cn(
            "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
            category === "all"
              ? "border-sky-600 bg-sky-600 text-white"
              : "border-border bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          All
          <span className="font-mono text-[10px] opacity-80">
            {ETHIOPIA_EXIT_EXAM_CATALOG.length}
          </span>
        </button>
        {EXIT_EXAM_CATEGORIES.map((cat) => {
          const active = category === cat;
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
                  ? "border-sky-600 bg-sky-600 text-white"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {cat}
              <span className="font-mono text-[10px] opacity-80">
                {categoryCounts.get(cat) ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Collapsible Field Groups */}
      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-12 text-center text-xs text-muted-foreground">
          No MoE exit exam programs match your filters.
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map((grp) => {
            const isOpen = autoExpand || expandedGroups.has(grp.category);
            const authoredCount = grp.programs.filter((p) => Boolean(p.liveCourseId)).length;
            return (
              <section
                key={grp.category}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <button
                  type="button"
                  onClick={() => !autoExpand && toggleGroup(grp.category)}
                  aria-expanded={isOpen}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition",
                    !autoExpand && "cursor-pointer hover:bg-muted/35",
                    isOpen && "border-b border-border bg-muted/20",
                  )}
                >
                  <div className="flex items-center gap-2">
                    {!autoExpand &&
                      (isOpen ? (
                        <ChevronDown className="size-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="size-4 text-muted-foreground" />
                      ))}
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      {grp.category}
                    </h4>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {grp.programs.length} program{grp.programs.length !== 1 ? "s" : ""}
                    </span>
                    {authoredCount > 0 && (
                      <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                        {authoredCount} with sittings
                      </span>
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="grid gap-3 p-3.5 sm:grid-cols-2 xl:grid-cols-3">
                    {grp.programs.map((prog) => {
                      const hasCourse = Boolean(prog.liveCourseId);
                      const sittingCount = prog.liveCourseId
                        ? (liveCountsByCourseId.get(prog.liveCourseId) ?? 0)
                        : 0;
                      const publishedCount = prog.liveCourseId
                        ? (publishedCountsByCourseId?.get(prog.liveCourseId) ?? 0)
                        : 0;

                      return (
                        <div
                          key={prog.code}
                          className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background p-3.5"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold leading-snug text-foreground">
                                  {prog.degree} {prog.name}
                                </p>
                                <p className="font-mono text-[10px] text-muted-foreground">
                                  {prog.code} · {prog.track}
                                </p>
                              </div>
                              {!hasCourse ? (
                                <span className="shrink-0 rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                  Planned
                                </span>
                              ) : publishedCount > 0 ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="size-2.5" />
                                  {publishedCount}/{sittingCount} published
                                </span>
                              ) : (
                                <span className="shrink-0 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                  {sittingCount} draft{sittingCount !== 1 ? "s" : ""}
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 text-[11px] text-muted-foreground">
                              {prog.coreAreas.join(" · ")}
                            </p>
                          </div>

                          <div className="flex items-center justify-end border-t border-border/70 pt-2">
                            {hasCourse && prog.liveCourseId ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 rounded-md text-[11px]"
                                onClick={() => onFocusLiveCourse(prog.liveCourseId!)}
                              >
                                Manage sittings
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 gap-1 rounded-md text-[11px]"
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
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
