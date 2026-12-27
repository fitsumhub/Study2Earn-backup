/** Admin control of the model exams. Collapsible summary bar so chapter exams stay front and center. */
import { ChevronDown, ChevronRight, Layers } from "lucide-react";
import { useState } from "react";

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

export function ModelExamsCard({ level }: { level: "freshman" | "exit" }) {
  const { config, save } = useModelExams();
  const [open, setOpen] = useState(false);

  const visibleCategories = MODEL_CATEGORIES.filter((c) => c.level === level);
  const activeCount = config.enabled
    ? visibleCategories.filter((c) => config.categories[c.id].enabled).length
    : 0;
  const sampleSettings = visibleCategories[0] ? config.categories[visibleCategories[0].id] : null;
  const uniformDefaults =
    sampleSettings &&
    visibleCategories.every(
      (c) =>
        config.categories[c.id].questions === sampleSettings.questions &&
        config.categories[c.id].minutes === sampleSettings.minutes,
    );

  const update = (id: ModelCategoryId, patch: Partial<ModelCategoryConfig>) =>
    save({
      ...config,
      categories: { ...config.categories, [id]: { ...config.categories[id], ...patch } },
    });

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-left cursor-pointer focus-visible:rounded-md"
        >
          {open ? (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <Layers className="size-3.5 shrink-0 text-foreground/75" />
          <span className="text-xs font-semibold text-foreground">Model Exams</span>
          <span
            className={cn(
              "rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums",
              activeCount > 0
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "bg-muted text-muted-foreground",
            )}
          >
            {activeCount}/{visibleCategories.length} active
          </span>
          {uniformDefaults && sampleSettings && (
            <span className="hidden sm:inline text-xs text-muted-foreground tabular-nums">
              {sampleSettings.questions} Q · {sampleSettings.minutes} min
            </span>
          )}
          <span className="hidden md:inline text-[11px] text-muted-foreground">
            Practice only · no XP
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-3">
          <label
            htmlFor={`model-exams-master-${level}`}
            className="flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer"
          >
            <span className="hidden sm:inline">All enabled</span>
            <Switch
              id={`model-exams-master-${level}`}
              checked={config.enabled}
              onCheckedChange={(enabled) => save({ ...config, enabled })}
            />
          </label>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
          >
            {open ? "Hide" : "Configure"}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-border bg-muted/15 p-3.5 space-y-2.5">
          <p className="text-[11.5px] text-muted-foreground">
            Full-length papers mixed evenly from each track&apos;s question banks (practice only, no
            XP). Edits appear in the <strong className="text-foreground">Save changes</strong> bar
            at the bottom until you publish them.
          </p>

          <div className="grid gap-2">
            {visibleCategories.map((category) => {
              const settings = config.categories[category.id];
              const sourceCount = coursesInModelCategory(category).length;
              const switchId = `model-exam-toggle-${category.id}`;
              return (
                <div
                  key={category.id}
                  className={cn(
                    "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-3 py-2.5 transition-opacity",
                    !config.enabled && "opacity-60",
                  )}
                >
                  <div className="flex min-w-44 flex-1 items-center gap-2.5">
                    <Switch
                      id={switchId}
                      aria-label={`Show the ${category.name} model exam`}
                      checked={settings.enabled}
                      disabled={!config.enabled}
                      onCheckedChange={(enabled) => update(category.id, { enabled })}
                    />
                    <label htmlFor={switchId} className="min-w-0 cursor-pointer">
                      <span className="block text-xs font-semibold text-foreground">
                        {category.name}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        Mixed from {sourceCount} {sourceCount === 1 ? "course" : "courses"}
                      </span>
                    </label>
                  </div>

                  <div className="flex items-center gap-3">
                    {FIELDS.map((field) => {
                      const inputId = `model-exam-${category.id}-${field}`;
                      return (
                        <label
                          key={field}
                          htmlFor={inputId}
                          className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground capitalize"
                        >
                          {field}
                          {/* Saved on blur so a half-typed number isn't clamped mid-way. */}
                          <Input
                            id={inputId}
                            name={inputId}
                            key={settings[field]}
                            type="number"
                            className="h-8 w-20 bg-background text-xs tabular-nums"
                            min={MODEL_LIMITS[field].min}
                            max={MODEL_LIMITS[field].max}
                            disabled={!config.enabled}
                            defaultValue={settings[field]}
                            onBlur={(e) => {
                              const { min, max } = MODEL_LIMITS[field];
                              const n = Math.round(Number(e.target.value));
                              const value =
                                n > 0 ? Math.min(max, Math.max(min, n)) : settings[field];
                              e.target.value = String(value);
                              if (value !== settings[field])
                                update(category.id, { [field]: value });
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
