/**
 * Redesigned Model Exams management workspace reused by both Mock Exams and Exit Exams.
 * Connects admin draft config (`useModelExams`) with real server-generated papers (`useModelCatalog`),
 * adding search, status filter, sorting, bulk enable/disable, validation, and paper previews.
 */
import {
  Activity,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Code2,
  ExternalLink,
  Layers,
  Power,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  Stethoscope,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { AdminEmptyState, AdminKpiCard } from "@/components/admin/admin-ui";
import { CmsErrorState, CmsTableSkeleton } from "@/components/admin/exams/cms-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useModelCatalog } from "@/hooks/use-model-catalog";
import { useModelExams } from "@/hooks/use-model-exams";
import {
  coursesInModelCategory,
  MODEL_CATEGORIES,
  MODEL_LIMITS,
  MODEL_RATE_MIN_ATTEMPTS,
  modelPaperTitle,
  modelPassRate,
  type ModelCatalogCategory,
  type ModelCategory,
  type ModelCategoryConfig,
  type ModelCategoryId,
} from "@/lib/model-exams";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "active" | "disabled";
type SortKey = "name" | "papers" | "attempts" | "passRate";

const CATEGORY_ICON: Record<string, typeof Layers> = {
  "natural-science": Sparkles,
  "social-science": Layers,
  common: ClipboardList,
  computing: Code2,
  business: Briefcase,
  law: Scale,
  health: Stethoscope,
};

function defaultSettings(
  level: "freshman" | "exit",
): Pick<ModelCategoryConfig, "questions" | "minutes"> {
  return level === "exit" ? { questions: 100, minutes: 120 } : { questions: 50, minutes: 60 };
}

function yearSpanLabel(cat?: ModelCatalogCategory): string | null {
  if (!cat) return null;
  const years = cat.papers.map((p) => p.year).filter((y): y is number => typeof y === "number");
  if (years.length === 0) return null;
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? `${max} E.C.` : `${min}–${max} E.C.`;
}

function ModelCategoryCard({
  category,
  masterEnabled,
  settings,
  catalog,
  expanded,
  onToggleExpand,
  onUpdate,
}: {
  category: ModelCategory;
  masterEnabled: boolean;
  settings: ModelCategoryConfig;
  catalog?: ModelCatalogCategory;
  expanded: boolean;
  onToggleExpand: () => void;
  onUpdate: (patch: Partial<ModelCategoryConfig>) => void;
}) {
  const [qDraft, setQDraft] = useState(String(settings.questions));
  const [mDraft, setMDraft] = useState(String(settings.minutes));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQDraft(String(settings.questions));
    setMDraft(String(settings.minutes));
    setError(null);
  }, [settings.questions, settings.minutes]);

  const Icon = CATEGORY_ICON[category.id] ?? Layers;
  const sourceCourses = useMemo(() => coursesInModelCategory(category), [category]);
  const active = masterEnabled && settings.enabled;
  // "Live" needs a switch on AND at least one published sitting to build papers from.
  const publishedSittings = catalog?.publishedSittings ?? 0;
  const live = active && publishedSittings > 0;
  const papers = catalog?.papers ?? [];
  const totalAttempts = papers.reduce((sum, p) => sum + p.community.attempts, 0);
  const rate = modelPassRate(papers);
  const years = yearSpanLabel(catalog);
  const unsavedVsServer =
    catalog !== undefined &&
    (catalog.open !== live ||
      catalog.questions !== settings.questions ||
      catalog.minutes !== settings.minutes);

  const defaults = defaultSettings(category.level);
  const dirtyInputs = qDraft !== String(settings.questions) || mDraft !== String(settings.minutes);

  const commitNumbers = (rawQ = qDraft, rawM = mDraft) => {
    const q = Math.round(Number(rawQ));
    const m = Math.round(Number(rawM));
    if (!Number.isFinite(q) || q < MODEL_LIMITS.questions.min || q > MODEL_LIMITS.questions.max) {
      setError(
        `Questions must be between ${MODEL_LIMITS.questions.min} and ${MODEL_LIMITS.questions.max}.`,
      );
      return;
    }
    if (!Number.isFinite(m) || m < MODEL_LIMITS.minutes.min || m > MODEL_LIMITS.minutes.max) {
      setError(
        `Minutes must be between ${MODEL_LIMITS.minutes.min} and ${MODEL_LIMITS.minutes.max}.`,
      );
      return;
    }
    setError(null);
    if (q !== settings.questions || m !== settings.minutes) {
      onUpdate({ questions: q, minutes: m });
      toast.success(`${category.name} model updated (${q} Q · ${m} min)`);
    }
  };

  const resetToDefaults = () => {
    setQDraft(String(defaults.questions));
    setMDraft(String(defaults.minutes));
    setError(null);
    if (settings.questions !== defaults.questions || settings.minutes !== defaults.minutes) {
      onUpdate(defaults);
      toast.info(
        `Reset ${category.name} to defaults (${defaults.questions} Q · ${defaults.minutes} min)`,
      );
    }
  };

  return (
    <Card
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-card shadow-none transition-all",
        !masterEnabled && "opacity-65",
        active && "hover:border-sky-500/40",
      )}
    >
      <CardContent className="space-y-4 p-4 sm:p-5">
        {/* Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-xl border",
                active
                  ? "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  : "border-border bg-muted/60 text-muted-foreground",
              )}
            >
              <Icon className="size-4.5" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-foreground">{category.name}</h4>
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-muted-foreground">
                  {category.code}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-semibold",
                    live
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : active
                        ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                        : "border-border bg-muted/60 text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      live ? "bg-emerald-500" : active ? "bg-amber-500" : "bg-muted-foreground/60",
                    )}
                    aria-hidden="true"
                  />
                  {live ? "Live" : active ? "No published sittings" : "Disabled"}
                </span>
                {unsavedVsServer && (
                  <Badge
                    variant="outline"
                    className="h-5 border-amber-500/35 bg-amber-500/10 px-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
                  >
                    Unsaved draft
                  </Badge>
                )}
              </div>

              <p className="text-xs text-muted-foreground">
                Mixed from{" "}
                <strong className="font-medium text-foreground">{sourceCourses.length}</strong>{" "}
                {category.level === "exit"
                  ? sourceCourses.length === 1
                    ? "program"
                    : "programs"
                  : sourceCourses.length === 1
                    ? "course"
                    : "courses"}
                {sourceCourses.length > 0
                  ? `: ${sourceCourses.map((c) => c.short).join(", ")}`
                  : ""}
              </p>
            </div>
          </div>

          <label
            htmlFor={`model-tab-toggle-${category.id}`}
            className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-xs font-medium text-foreground cursor-pointer"
          >
            <span className="hidden sm:inline">{settings.enabled ? "On" : "Off"}</span>
            <Switch
              id={`model-tab-toggle-${category.id}`}
              aria-label={`Enable ${category.name} model exam`}
              checked={settings.enabled}
              disabled={!masterEnabled}
              onCheckedChange={(enabled) => onUpdate({ enabled })}
            />
          </label>
        </div>

        {/* Live Telemetry Chips */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2 text-xs tabular-nums">
          <span>
            <strong className="font-semibold text-foreground">{papers.length}</strong>{" "}
            <span className="text-muted-foreground">paper{papers.length === 1 ? "" : "s"}</span>
          </span>
          {years && (
            <span className="text-muted-foreground">
              Years: <strong className="font-medium text-foreground">{years}</strong>
            </span>
          )}
          <span className="text-muted-foreground">
            Attempts: <strong className="font-medium text-foreground">{totalAttempts}</strong>
          </span>
          <span className="text-muted-foreground">
            Pass rate:{" "}
            <strong className="font-medium text-foreground">
              {rate !== undefined ? `${rate}%` : `— (min ${MODEL_RATE_MIN_ATTEMPTS})`}
            </strong>
          </span>
        </div>

        {/* Length & Time Settings */}
        <div className="space-y-2 border-t border-border pt-3">
          <div className="grid gap-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div className="space-y-1">
              <label
                htmlFor={`model-tab-${category.id}-questions`}
                className="block text-xs font-medium text-muted-foreground"
              >
                Questions / paper ({MODEL_LIMITS.questions.min}–{MODEL_LIMITS.questions.max})
              </label>
              <Input
                id={`model-tab-${category.id}-questions`}
                name={`model-tab-${category.id}-questions`}
                type="number"
                min={MODEL_LIMITS.questions.min}
                max={MODEL_LIMITS.questions.max}
                disabled={!masterEnabled}
                value={qDraft}
                onChange={(e) => {
                  setQDraft(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitNumbers();
                  }
                }}
                className="h-9 bg-background text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`model-tab-${category.id}-minutes`}
                className="block text-xs font-medium text-muted-foreground"
              >
                Minutes / paper ({MODEL_LIMITS.minutes.min}–{MODEL_LIMITS.minutes.max})
              </label>
              <Input
                id={`model-tab-${category.id}-minutes`}
                name={`model-tab-${category.id}-minutes`}
                type="number"
                min={MODEL_LIMITS.minutes.min}
                max={MODEL_LIMITS.minutes.max}
                disabled={!masterEnabled}
                value={mDraft}
                onChange={(e) => {
                  setMDraft(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitNumbers();
                  }
                }}
                className="h-9 bg-background text-xs tabular-nums"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                disabled={!masterEnabled || !dirtyInputs}
                onClick={() => commitNumbers()}
                className="h-9 px-3 text-xs cursor-pointer"
              >
                Apply
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                title={`Reset to ${defaults.questions} Q · ${defaults.minutes} min`}
                disabled={
                  !masterEnabled ||
                  (settings.questions === defaults.questions &&
                    settings.minutes === defaults.minutes &&
                    !dirtyInputs)
                }
                onClick={resetToDefaults}
                className="h-9 gap-1 px-2.5 text-xs cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span className="hidden lg:inline">Reset</span>
              </Button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>

        {/* Expandable Generated Papers Table */}
        <div className="border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={onToggleExpand}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
            >
              {expanded ? (
                <ChevronDown className="size-3.5 text-muted-foreground" />
              ) : (
                <ChevronRight className="size-3.5 text-muted-foreground" />
              )}
              <span>
                {expanded ? "Hide" : "View"} generated papers ({papers.length})
              </span>
            </button>

            {papers.length > 0 && (
              <a
                href={`/exams/model/${category.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Open student page
                <ExternalLink className="size-3" />
              </a>
            )}
          </div>

          {expanded && (
            <div className="mt-3 overflow-hidden rounded-xl border border-border">
              {papers.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                  No papers generated yet for this category. Save changes or add source banks.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/35 hover:bg-muted/35">
                        <TableHead className="text-xs font-semibold">Paper</TableHead>
                        <TableHead className="text-center text-xs font-semibold">Qs</TableHead>
                        <TableHead className="text-center text-xs font-semibold">Time</TableHead>
                        <TableHead className="text-center text-xs font-semibold">
                          Attempts
                        </TableHead>
                        <TableHead className="text-center text-xs font-semibold">
                          Pass rate
                        </TableHead>
                        <TableHead className="text-right text-xs font-semibold">Preview</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {papers.map((paper) => {
                        const paperRate =
                          paper.community.attempts >= MODEL_RATE_MIN_ATTEMPTS
                            ? `${Math.round((paper.community.passed / paper.community.attempts) * 100)}%`
                            : "—";
                        return (
                          <TableRow key={paper.id}>
                            <TableCell>
                              <span className="block text-xs font-medium text-foreground">
                                {modelPaperTitle(paper)}
                              </span>
                              <span className="font-mono text-xs text-muted-foreground">
                                {paper.id}
                              </span>
                            </TableCell>
                            <TableCell className="text-center font-mono text-xs tabular-nums">
                              {paper.questionCount}
                            </TableCell>
                            <TableCell className="text-center text-xs tabular-nums text-muted-foreground">
                              {paper.minutes}m
                            </TableCell>
                            <TableCell className="text-center text-xs tabular-nums text-muted-foreground">
                              {paper.community.attempts}
                            </TableCell>
                            <TableCell className="text-center text-xs tabular-nums">
                              {paperRate}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                asChild
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 px-2 text-xs"
                              >
                                <a
                                  href={`/exams/model/${category.id}/${paper.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Preview
                                  <ExternalLink className="size-3" />
                                </a>
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function ModelExamsTab({ level }: { level: "freshman" | "exit" }) {
  const { config, save } = useModelExams();
  const modelCatalog = useModelCatalog();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("name");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [confirmDisableAll, setConfirmDisableAll] = useState(false);

  const categories = useMemo(() => MODEL_CATEGORIES.filter((c) => c.level === level), [level]);
  const catalogById = useMemo(() => {
    const map = new Map<string, ModelCatalogCategory>();
    for (const cat of modelCatalog.data?.categories ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [modelCatalog.data]);

  const summary = useMemo(() => {
    let activeCount = 0;
    let totalPapers = 0;
    let totalAttempts = 0;
    let totalPassed = 0;
    let unsavedCount = 0;
    for (const category of categories) {
      const settings = config.categories[category.id];
      const cat = catalogById.get(category.id);
      const isActive = config.enabled && settings.enabled;
      // Live needs a published sitting too (see CategoryCard).
      const isLive = isActive && (cat?.publishedSittings ?? 0) > 0;
      if (isLive) activeCount += 1;
      if (cat) {
        totalPapers += cat.papers.length;
        for (const p of cat.papers) {
          totalAttempts += p.community.attempts;
          totalPassed += p.community.passed;
        }
        if (
          cat.open !== isLive ||
          cat.questions !== settings.questions ||
          cat.minutes !== settings.minutes
        ) {
          unsavedCount += 1;
        }
      }
    }
    const avgPassRate =
      totalAttempts >= MODEL_RATE_MIN_ATTEMPTS
        ? `${Math.round((totalPassed / totalAttempts) * 100)}%`
        : "—";
    return { activeCount, totalPapers, totalAttempts, avgPassRate, unsavedCount };
  }, [categories, config, catalogById]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = categories.filter((c) => {
      const active = config.enabled && config.categories[c.id].enabled;
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "disabled" && active) return false;
      if (!q) return true;
      const courses = coursesInModelCategory(c);
      const haystack = [c.name, c.code, c.id, ...courses.flatMap((x) => [x.name, x.short])]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      const catA = catalogById.get(a.id);
      const catB = catalogById.get(b.id);
      switch (sortBy) {
        case "papers":
          return (catB?.papers.length ?? 0) - (catA?.papers.length ?? 0);
        case "attempts": {
          const attA = (catA?.papers ?? []).reduce((s, p) => s + p.community.attempts, 0);
          const attB = (catB?.papers ?? []).reduce((s, p) => s + p.community.attempts, 0);
          return attB - attA;
        }
        case "passRate": {
          const rA = modelPassRate(catA?.papers ?? []) ?? -1;
          const rB = modelPassRate(catB?.papers ?? []) ?? -1;
          return rB - rA;
        }
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [categories, config, catalogById, search, statusFilter, sortBy]);

  const update = (id: ModelCategoryId, patch: Partial<ModelCategoryConfig>) =>
    save({
      ...config,
      categories: { ...config.categories, [id]: { ...config.categories[id], ...patch } },
    });

  const setAllLevelCategories = (enabled: boolean) => {
    const nextCats = { ...config.categories };
    for (const c of categories) {
      nextCats[c.id] = { ...nextCats[c.id], enabled };
    }
    save({ ...config, categories: nextCats });
    toast.success(
      enabled
        ? `Enabled all ${categories.length} ${level === "exit" ? "exit" : "freshman"} model categories`
        : `Disabled all ${categories.length} ${level === "exit" ? "exit" : "freshman"} model categories`,
    );
  };

  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allExpanded = filtered.length > 0 && filtered.every((c) => expandedIds.has(c.id));
  const toggleExpandAll = () =>
    setExpandedIds(allExpanded ? new Set() : new Set(filtered.map((c) => c.id)));

  return (
    <div className="space-y-5">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminKpiCard
          label="Active models"
          value={`${summary.activeCount}/${categories.length}`}
          sub={config.enabled ? "Master switch ON" : "Master switch OFF"}
          icon={CheckCircle2}
          accent={summary.activeCount > 0 ? "emerald" : "slate"}
          onClick={() => setStatusFilter(statusFilter === "active" ? "all" : "active")}
          active={statusFilter === "active"}
        />
        <AdminKpiCard
          label="Generated papers"
          value={modelCatalog.isPending ? "—" : summary.totalPapers}
          sub="Built from real server banks"
          icon={ClipboardList}
          accent="blue"
        />
        <AdminKpiCard
          label="Submitted attempts"
          value={modelCatalog.isPending ? "—" : summary.totalAttempts}
          sub="Practice only · no XP"
          icon={Activity}
          accent="violet"
        />
        <AdminKpiCard
          label="Avg pass rate"
          value={modelCatalog.isPending ? "—" : summary.avgPassRate}
          sub={`Shown from ${MODEL_RATE_MIN_ATTEMPTS}+ attempts`}
          icon={BarChart3}
          accent="amber"
        />
      </div>

      {/* Master Control + Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                {level === "exit" ? "Exit Model Exam Workspace" : "Freshman Model Exam Workspace"}
              </h3>
              {summary.unsavedCount > 0 ? (
                <Badge
                  variant="outline"
                  className="border-amber-500/35 bg-amber-500/10 text-xs font-semibold text-amber-800 dark:text-amber-300"
                >
                  {summary.unsavedCount} unsaved — press Save changes
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  Synced with server
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Full-length practice papers interleaved evenly from each{" "}
              {level === "exit" ? "field's program" : "track's course"} banks. No XP awarded; draft
              edits require <strong>Save changes</strong> to go live.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!config.enabled}
              onClick={() => setAllLevelCategories(true)}
              className="h-8.5 gap-1 text-xs cursor-pointer"
            >
              <CheckCircle2 className="size-3.5 text-emerald-600" />
              Enable all
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!config.enabled || summary.activeCount === 0}
              onClick={() => setAllLevelCategories(false)}
              className="h-8.5 gap-1 text-xs cursor-pointer"
            >
              <Power className="size-3.5" />
              Disable all
            </Button>
            <label
              htmlFor={`model-tab-master-${level}`}
              className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-muted/35 px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer"
            >
              <span>All model exams</span>
              <Switch
                id={`model-tab-master-${level}`}
                checked={config.enabled}
                onCheckedChange={(enabled) => {
                  if (!enabled) setConfirmDisableAll(true);
                  else save({ ...config, enabled: true });
                }}
              />
            </label>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={`model-search-${level}`}
              aria-label="Search model exam categories"
              placeholder="Search category, code, or course…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && search) {
                  e.preventDefault();
                  setSearch("");
                }
              }}
              className="h-9 bg-background pl-9 pr-8 text-xs"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear model search"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
              <SelectTrigger
                aria-label="Filter model status"
                className="h-9 w-full bg-background text-xs sm:w-36"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="active">Live only</SelectItem>
                <SelectItem value="disabled">Disabled only</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
              <SelectTrigger
                aria-label="Sort model categories"
                className="h-9 w-full bg-background text-xs sm:w-44"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Sort: Name</SelectItem>
                <SelectItem value="papers">Sort: Most papers</SelectItem>
                <SelectItem value="attempts">Sort: Most attempts</SelectItem>
                <SelectItem value="passRate">Sort: Pass rate</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filtered.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={toggleExpandAll}
              className="h-9 text-xs cursor-pointer"
            >
              {allExpanded ? "Collapse papers" : "Expand all papers"}
            </Button>
          )}

          {(search || statusFilter !== "all") && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
              className="h-9 text-xs text-sky-700 dark:text-sky-400"
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {/* Category Cards Grid */}
      {modelCatalog.isError ? (
        <CmsErrorState
          title="Could not load live model papers"
          message="Your draft configuration is still editable above, but live paper counts and attempt telemetry could not be fetched."
          onRetry={() => void modelCatalog.refetch()}
        />
      ) : modelCatalog.isPending ? (
        <CmsTableSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={Layers}
          title="No model categories match"
          description="Try clearing your search or changing the status filter."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {filtered.map((category) => (
            <ModelCategoryCard
              key={category.id}
              category={category}
              masterEnabled={config.enabled}
              settings={config.categories[category.id]}
              catalog={catalogById.get(category.id)}
              expanded={expandedIds.has(category.id)}
              onToggleExpand={() => toggleExpand(category.id)}
              onUpdate={(patch) => update(category.id, patch)}
            />
          ))}
        </div>
      )}

      {/* Confirm global disable */}
      <AlertDialog open={confirmDisableAll} onOpenChange={setConfirmDisableAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable all model exams platform-wide?</AlertDialogTitle>
            <AlertDialogDescription>
              Once you press Save changes, students will no longer see Freshman or Exit Model Exams
              on <code>/exams</code>. No questions or past attempt records will be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                save({ ...config, enabled: false });
                setConfirmDisableAll(false);
              }}
            >
              Disable all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
