/** Dedicated Model Exams sub-tab reused by Mock Exams and Exit Exams. */
import { Info } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useModelExams } from "@/hooks/use-model-exams";
import {
  coursesInModelCategory,
  MODEL_CATEGORIES,
  MODEL_LIMITS,
  type ModelCategoryConfig,
  type ModelCategoryId,
} from "@/lib/model-exams";
import { cn } from "@/lib/utils";

const FIELDS = ["questions", "minutes"] as const;

export function ModelExamsTab({ level }: { level: "freshman" | "exit" }) {
  const { config, save } = useModelExams();
  const categories = MODEL_CATEGORIES.filter((c) => c.level === level);
  const activeCount = config.enabled
    ? categories.filter((c) => config.categories[c.id].enabled).length
    : 0;

  const update = (id: ModelCategoryId, patch: Partial<ModelCategoryConfig>) =>
    save({
      ...config,
      categories: { ...config.categories, [id]: { ...config.categories[id], ...patch } },
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {level === "exit" ? "Exit Model Exam Papers" : "Freshman Model Exam Papers"}
            </h3>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                activeCount > 0
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {activeCount}/{categories.length} enabled
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Full-length practice papers mixed evenly from each{" "}
            {level === "exit" ? "field's program" : "track's course"} banks.
          </p>
        </div>

        <label
          htmlFor={`model-tab-master-${level}`}
          className="flex shrink-0 items-center gap-2.5 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs font-medium text-foreground cursor-pointer"
        >
          <span>All model exams</span>
          <Switch
            id={`model-tab-master-${level}`}
            checked={config.enabled}
            onCheckedChange={(enabled) => save({ ...config, enabled })}
          />
        </label>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[0.05] px-3.5 py-2.5 text-xs text-foreground/85">
        <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <span>
          Model exams are practice-only (no XP awarded). Changes appear in the{" "}
          <strong>Save changes</strong> bar at the bottom until published.
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {categories.map((category) => {
          const settings = config.categories[category.id];
          const sourceCourses = coursesInModelCategory(category);
          const sourceCount = sourceCourses.length;
          const toggleId = `model-tab-toggle-${category.id}`;
          const active = config.enabled && settings.enabled;

          return (
            <div
              key={category.id}
              className={cn(
                "flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 transition-opacity",
                !config.enabled && "opacity-60",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <label htmlFor={toggleId} className="min-w-0 space-y-1 cursor-pointer">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{category.name}</span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                        active
                          ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {active ? "Active" : "Disabled"}
                    </span>
                  </div>
                  <span className="block text-xs text-muted-foreground">
                    Mixed from {sourceCount}{" "}
                    {level === "exit"
                      ? sourceCount === 1
                        ? "program"
                        : "programs"
                      : sourceCount === 1
                        ? "course"
                        : "courses"}
                    {sourceCount > 0 ? `: ${sourceCourses.map((c) => c.short).join(", ")}` : ""}
                  </span>
                </label>

                <Switch
                  id={toggleId}
                  aria-label={`Enable ${category.name} model exam`}
                  checked={settings.enabled}
                  disabled={!config.enabled}
                  onCheckedChange={(enabled) => update(category.id, { enabled })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                {FIELDS.map((field) => {
                  const inputId = `model-tab-${category.id}-${field}`;
                  return (
                    <div key={field} className="space-y-1">
                      <label
                        htmlFor={inputId}
                        className="block text-[11px] font-medium capitalize text-muted-foreground"
                      >
                        {field} ({MODEL_LIMITS[field].min}–{MODEL_LIMITS[field].max})
                      </label>
                      <Input
                        id={inputId}
                        name={inputId}
                        key={settings[field]}
                        type="number"
                        className="h-9 bg-background text-xs tabular-nums"
                        min={MODEL_LIMITS[field].min}
                        max={MODEL_LIMITS[field].max}
                        disabled={!config.enabled}
                        defaultValue={settings[field]}
                        onBlur={(e) => {
                          const { min, max } = MODEL_LIMITS[field];
                          const n = Math.round(Number(e.target.value));
                          const value = n > 0 ? Math.min(max, Math.max(min, n)) : settings[field];
                          e.target.value = String(value);
                          if (value !== settings[field]) update(category.id, { [field]: value });
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
