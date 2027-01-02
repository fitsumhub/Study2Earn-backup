import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  Loader2,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

import { exportExitProgramCatalogCsv } from "@/components/admin/exams/exit-quality-dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getCourseById } from "@/lib/exam-data";
import {
  ETHIOPIA_EXIT_EXAM_CATALOG,
  EXIT_EXAM_CATEGORIES,
  getExitBlueprint,
  type ExitProgramCatalogEntry,
} from "@/lib/exit-exam-blueprints";
import { customProgramToCatalogEntry, type CustomExitProgram } from "@/lib/exit-programs-store";
import { resolveMediaUrl } from "@/lib/media-store";
import { cn } from "@/lib/utils";

/**
 * Searchable catalog of all 69 Ethiopian MoE National Exit Exam undergraduate programs
 * plus any custom programs staged by the admin. Clearly distinguishes programs with published
 * sittings, drafts only, staged/added programs, and planned programs ready to add.
 */
export function ExitProgramsDirectory({
  liveCountsByCourseId,
  publishedCountsByCourseId,
  customPrograms = [],
  archivedCustomPrograms = [],
  onAddProgram,
  onEditCustomProgram,
  onDuplicateCustomProgram,
  onArchiveCustomProgram,
  onRestoreCustomProgram,
  onViewBlueprint,
  onPromoteProgram,
  onCreateProgramExam,
  onFocusLiveCourse,
}: {
  /** Total sittings seeded/authored per liveCourseId (including drafts). */
  liveCountsByCourseId: Map<string, number>;
  /** Published sittings per liveCourseId (actually live to students). */
  publishedCountsByCourseId?: Map<string, number>;
  /** Admin-added custom or promoted MoE programs staged in the database as drafts. */
  customPrograms?: CustomExitProgram[];
  /** Archived DB-backed custom programs (shown with restore controls). */
  archivedCustomPrograms?: CustomExitProgram[];
  /** Opens the Add Program modal from the catalog header. */
  onAddProgram?: () => void;
  /** Opens the Edit Program modal for a DB-backed custom program. */
  onEditCustomProgram?: (program: CustomExitProgram) => void;
  /** Opens the Duplicate Program modal for a DB-backed custom program. */
  onDuplicateCustomProgram?: (program: CustomExitProgram) => void;
  /** Archives a DB-backed draft program. */
  onArchiveCustomProgram?: (program: CustomExitProgram) => void;
  /** Restores an archived DB-backed program to draft. */
  onRestoreCustomProgram?: (program: CustomExitProgram) => void;
  /** Jumps to the MoE blueprint reference view. */
  onViewBlueprint?: (courseId: string) => void;
  /** Promotes a planned MoE catalog program into the Exit Exams dashboard. */
  onPromoteProgram?: (program: ExitProgramCatalogEntry) => void;
  onCreateProgramExam: (program: ExitProgramCatalogEntry) => void;
  onFocusLiveCourse: (courseId: string) => void;
}) {
  const [category, setCategory] = useState<string>("all");
  const [status, setStatus] = useState<
    "all" | "with_sittings" | "published" | "db_draft" | "planned"
  >("all");
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () => new Set(["Computing", "Business", "Health", "Law"]),
  );
  const { debounced: debouncedSearch, pending } = useDebouncedValue(search, 200, {
    immediateEmpty: true,
  });

  const allDbPrograms = useMemo(
    () => [...customPrograms, ...archivedCustomPrograms],
    [customPrograms, archivedCustomPrograms],
  );

  const archivedIds = useMemo(
    () => new Set(archivedCustomPrograms.map((p) => p.id)),
    [archivedCustomPrograms],
  );

  const customById = useMemo(() => new Map(allDbPrograms.map((p) => [p.id, p])), [allDbPrograms]);

  const combinedCatalog = useMemo<ExitProgramCatalogEntry[]>(() => {
    const usedDbIds = new Set<string>();
    const byCatalogCode = new Map<string, CustomExitProgram>();
    const byCode = new Map<string, CustomExitProgram>();
    for (const p of allDbPrograms) {
      byCode.set(p.code.toUpperCase(), p);
      if (p.catalogCode) byCatalogCode.set(p.catalogCode.toUpperCase(), p);
    }

    const mergedBase = ETHIOPIA_EXIT_EXAM_CATALOG.map((entry) => {
      if (entry.liveCourseId) return entry;
      const entryCode = entry.code.toUpperCase();
      const promoted = byCatalogCode.get(entryCode) ?? byCode.get(entryCode);
      if (promoted && !usedDbIds.has(promoted.id)) {
        usedDbIds.add(promoted.id);
        return customProgramToCatalogEntry(promoted);
      }
      return entry;
    });

    const extras = allDbPrograms
      .filter((p) => !usedDbIds.has(p.id))
      .map(customProgramToCatalogEntry);
    return [...extras, ...mergedBase];
  }, [allDbPrograms]);

  const totalCatalog = combinedCatalog.length;

  const withSittingsTotal = useMemo(
    () => combinedCatalog.filter((p) => Boolean(p.liveCourseId)).length,
    [combinedCatalog],
  );

  const publishedProgramsTotal = useMemo(
    () =>
      combinedCatalog.filter(
        (p) => p.liveCourseId && (publishedCountsByCourseId?.get(p.liveCourseId) ?? 0) > 0,
      ).length,
    [combinedCatalog, publishedCountsByCourseId],
  );

  const draftOnlyTotal = Math.max(0, withSittingsTotal - publishedProgramsTotal);
  const plannedTotal = Math.max(0, totalCatalog - withSittingsTotal);
  const publishedPct = totalCatalog > 0 ? (publishedProgramsTotal / totalCatalog) * 100 : 0;
  const draftPct = totalCatalog > 0 ? (draftOnlyTotal / totalCatalog) * 100 : 0;

  const categoryMeta = useMemo(() => {
    const map = new Map<string, { total: number; authored: number }>();
    for (const p of combinedCatalog) {
      const prev = map.get(p.category) ?? { total: 0, authored: 0 };
      prev.total += 1;
      if (p.liveCourseId) prev.authored += 1;
      map.set(p.category, prev);
    }
    return map;
  }, [combinedCatalog]);

  const dbDraftTotal = customPrograms.length;

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return combinedCatalog.filter((p) => {
      const pubCount = p.liveCourseId ? (publishedCountsByCourseId?.get(p.liveCourseId) ?? 0) : 0;
      const customObj = p.liveCourseId ? customById.get(p.liveCourseId) : undefined;
      if (category !== "all" && p.category !== category) return false;
      if (status === "with_sittings" && !p.liveCourseId) return false;
      if (status === "published" && pubCount === 0) return false;
      if (status === "db_draft" && !customObj) return false;
      if (status === "planned" && p.liveCourseId) return false;
      if (tokens.length === 0) return true;
      const haystack = [p.code, p.name, p.degree, p.category, p.track, ...p.coreAreas]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [combinedCatalog, category, status, debouncedSearch, publishedCountsByCourseId, customById]);

  const handleExportCatalogCsv = () => {
    exportExitProgramCatalogCsv(
      filtered.map((p) => {
        const sittings = p.liveCourseId ? (liveCountsByCourseId.get(p.liveCourseId) ?? 0) : 0;
        const publishedSittings = p.liveCourseId
          ? (publishedCountsByCourseId?.get(p.liveCourseId) ?? 0)
          : 0;
        const customObj = p.liveCourseId ? customById.get(p.liveCourseId) : undefined;
        const isArch = customObj ? archivedIds.has(customObj.id) : false;
        const rowStatus = isArch
          ? "Archived (DB)"
          : customObj
            ? "Draft (DB)"
            : publishedSittings > 0
              ? "Live"
              : sittings > 0
                ? "Built-in Draft"
                : "Planned";
        return {
          code: p.code,
          degree: p.degree,
          name: p.name,
          category: p.category,
          track: p.track,
          status: rowStatus,
          sittings,
          publishedSittings,
          coreAreas: p.coreAreas,
        };
      }),
    );
  };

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
      {/* Coverage Overview + Toolbar */}
      <div className="admin-3d-card space-y-4 rounded-2xl bg-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
              MoE Undergraduate Program Catalog
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {totalCatalog} official national exit exam degree programs organized across{" "}
              {EXIT_EXAM_CATEGORIES.length} academic fields.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
              <span className="size-2 rounded-full bg-emerald-500" />
              {publishedProgramsTotal} published
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
              <span className="size-2 rounded-full bg-amber-400" />
              {draftOnlyTotal} added/draft
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full bg-slate-300 dark:bg-slate-600" />
              {plannedTotal} planned
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleExportCatalogCsv}
              className="h-8 gap-1.5 rounded-xl px-3 text-xs font-semibold cursor-pointer"
            >
              <Download className="size-3.5" />
              Export CSV ({filtered.length})
            </Button>
            {onAddProgram && (
              <Button
                type="button"
                size="sm"
                onClick={onAddProgram}
                className="h-8 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3 text-xs font-semibold text-white hover:from-sky-700 hover:to-blue-700 cursor-pointer"
              >
                <Plus className="size-3.5" />
                Add program
              </Button>
            )}
          </div>
        </div>

        {/* Coverage Progress Bar */}
        <div
          className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
          aria-label={`${publishedProgramsTotal} published, ${draftOnlyTotal} draft-only, ${plannedTotal} planned out of ${totalCatalog} programs`}
        >
          {publishedPct > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${Math.max(1.5, publishedPct)}%` }}
            />
          )}
          {draftPct > 0 && (
            <div
              className="h-full bg-amber-400 transition-all"
              style={{ width: `${Math.max(1.5, draftPct)}%` }}
            />
          )}
        </div>

        {/* Search & Readiness Filters */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            {pending ? (
              <Loader2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : (
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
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
              placeholder="Search programs, codes, or topics…"
              className="h-9 rounded-lg bg-background pl-9 pr-8 text-xs"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear program search"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter programs by readiness"
              className="inline-flex h-9 items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs"
            >
              {(
                [
                  ["all", "All"],
                  ["with_sittings", `Authored (${withSittingsTotal})`],
                  ["published", `Live (${publishedProgramsTotal})`],
                  ...(allDbPrograms.length > 0
                    ? [
                        [
                          "db_draft",
                          `DB drafts (${dbDraftTotal}${archivedCustomPrograms.length > 0 ? ` + ${archivedCustomPrograms.length} arch.` : ""})`,
                        ] as const,
                      ]
                    : []),
                  ["planned", `Planned (${plannedTotal})`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={status === k}
                  onClick={() => setStatus(k)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition cursor-pointer",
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
                className="h-9 gap-1 rounded-lg px-2.5 text-xs cursor-pointer"
                onClick={() =>
                  setExpandedGroups(
                    allExpanded ? new Set() : new Set(grouped.map((g) => g.category)),
                  )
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
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer",
              category === "all"
                ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                : "border-border bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            All fields
            <span className="font-mono text-xs opacity-75">{totalCatalog}</span>
          </button>
          {EXIT_EXAM_CATEGORIES.map((cat) => {
            const active = category === cat;
            const meta = categoryMeta.get(cat) ?? { total: 0, authored: 0 };
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer",
                  active
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{cat}</span>
                <span className="font-mono text-xs opacity-75 tabular-nums">
                  {meta.authored > 0 ? `${meta.authored}/${meta.total}` : meta.total}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Field Groups */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card py-12 text-center text-xs text-muted-foreground">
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
                className="overflow-hidden rounded-2xl border border-border bg-card"
              >
                <button
                  type="button"
                  onClick={() => !autoExpand && toggleGroup(grp.category)}
                  aria-expanded={isOpen}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition",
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
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {grp.programs.length} program{grp.programs.length !== 1 ? "s" : ""}
                    </span>
                    {authoredCount > 0 && (
                      <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-px text-xs font-semibold text-sky-700 dark:text-sky-300">
                        {authoredCount} authored
                      </span>
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                    {grp.programs.map((prog) => {
                      const hasCourse = Boolean(prog.liveCourseId);
                      const customObj = prog.liveCourseId
                        ? customById.get(prog.liveCourseId)
                        : undefined;
                      const isArchivedCustom = customObj ? archivedIds.has(customObj.id) : false;
                      const hasBlueprint = Boolean(
                        prog.liveCourseId && !customObj && getExitBlueprint(prog.liveCourseId),
                      );
                      const course = prog.liveCourseId
                        ? getCourseById(prog.liveCourseId)
                        : undefined;
                      const sittingCount = prog.liveCourseId
                        ? (liveCountsByCourseId.get(prog.liveCourseId) ?? 0)
                        : 0;
                      const publishedCount = prog.liveCourseId
                        ? (publishedCountsByCourseId?.get(prog.liveCourseId) ?? 0)
                        : 0;

                      return (
                        <div
                          key={prog.code}
                          className={cn(
                            "flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-all",
                            isArchivedCustom
                              ? "border-dashed border-slate-300 bg-muted/20 opacity-85 dark:border-slate-700"
                              : hasCourse
                                ? "border-sky-500/25 bg-background hover:border-sky-500/50 hover:shadow-sm"
                                : "border-border bg-background/80 hover:border-border/90 hover:bg-background",
                          )}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex min-w-0 items-start gap-2.5">
                                {(() => {
                                  const thumbSrc = resolveMediaUrl(
                                    customObj?.coverUrl || course?.coverUrl,
                                  );
                                  return thumbSrc ? (
                                    <img
                                      src={thumbSrc}
                                      alt=""
                                      loading="lazy"
                                      className="size-10 shrink-0 rounded-lg border border-border object-cover shadow-2xs"
                                    />
                                  ) : (
                                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted/60 font-mono text-xs font-bold text-muted-foreground">
                                      {prog.code.replace(/-EXIT$/i, "").slice(0, 4)}
                                    </span>
                                  );
                                })()}
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold leading-snug text-foreground">
                                    {prog.degree} {prog.name}
                                  </p>
                                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                                    {prog.code} · {prog.track}
                                  </p>
                                </div>
                              </div>
                              {!hasCourse ? (
                                <span className="shrink-0 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                  Planned
                                </span>
                              ) : isArchivedCustom ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  <Archive className="size-2.5" />
                                  Archived
                                </span>
                              ) : publishedCount > 0 ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="size-2.5" />
                                  {publishedCount}/{sittingCount} live
                                </span>
                              ) : customObj ? (
                                <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
                                  Draft (DB)
                                </span>
                              ) : sittingCount === 0 ? (
                                <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
                                  Added
                                </span>
                              ) : (
                                <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                                  {sittingCount} draft{sittingCount !== 1 ? "s" : ""}
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                              {prog.coreAreas.join(" · ")}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border/70 pt-2.5">
                            {customObj ? (
                              isArchivedCustom ? (
                                <>
                                  {onRestoreCustomProgram && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-7 gap-1 rounded-lg border-sky-500/30 bg-sky-500/[0.06] text-xs font-semibold text-sky-700 hover:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                                      onClick={() => onRestoreCustomProgram(customObj)}
                                    >
                                      <ArchiveRestore className="size-3" />
                                      Restore draft
                                    </Button>
                                  )}
                                </>
                              ) : (
                                <>
                                  {onEditCustomProgram && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-7 gap-1 rounded-lg text-xs cursor-pointer"
                                      onClick={() => onEditCustomProgram(customObj)}
                                    >
                                      <Pencil className="size-3" />
                                      Edit
                                    </Button>
                                  )}
                                  {onDuplicateCustomProgram && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      title="Duplicate as draft"
                                      className="h-7 gap-1 rounded-lg px-2 text-xs cursor-pointer"
                                      onClick={() => onDuplicateCustomProgram(customObj)}
                                    >
                                      <Copy className="size-3" />
                                      <span className="sr-only">Duplicate {prog.name}</span>
                                    </Button>
                                  )}
                                  {onArchiveCustomProgram && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      title="Archive draft program"
                                      className="h-7 gap-1 rounded-lg px-2 text-xs cursor-pointer"
                                      onClick={() => onArchiveCustomProgram(customObj)}
                                    >
                                      <Archive className="size-3" />
                                      <span className="sr-only">Archive {prog.name}</span>
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 gap-1 rounded-lg border-sky-500/30 bg-sky-500/[0.06] text-xs font-semibold text-sky-700 hover:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                                    onClick={() => onFocusLiveCourse(customObj.id)}
                                  >
                                    Open
                                    <ArrowRight className="size-3" />
                                  </Button>
                                </>
                              )
                            ) : hasCourse && prog.liveCourseId ? (
                              <>
                                {hasBlueprint && onViewBlueprint && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 gap-1 rounded-lg text-xs cursor-pointer"
                                    onClick={() => onViewBlueprint(prog.liveCourseId!)}
                                  >
                                    <BookOpenCheck className="size-3" />
                                    Blueprint
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 gap-1 rounded-lg border-sky-500/30 bg-sky-500/[0.06] text-xs font-semibold text-sky-700 hover:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                                  onClick={() => onFocusLiveCourse(prog.liveCourseId!)}
                                >
                                  Manage sittings
                                  <ArrowRight className="size-3" />
                                </Button>
                              </>
                            ) : (
                              <>
                                {onPromoteProgram && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => onPromoteProgram(prog)}
                                    className="h-7 gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
                                  >
                                    <Plus className="size-3" />
                                    Add program
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  title="Open sitting editor with this program's MoE metadata (assign to an existing course)"
                                  className="h-7 gap-1 rounded-lg text-xs cursor-pointer"
                                  onClick={() => onCreateProgramExam(prog)}
                                >
                                  Template draft
                                </Button>
                              </>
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
