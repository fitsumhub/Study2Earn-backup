/** Admin control of the model exams. Changes are a draft until "Save changes". */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

const FIELDS = ["questions", "minutes"] as const;

export function ModelExamsCard({ level }: { level: "freshman" | "exit" }) {
  const { config, save } = useModelExams();
  const update = (id: ModelCategoryId, patch: Partial<ModelCategoryConfig>) =>
    save({
      ...config,
      categories: { ...config.categories, [id]: { ...config.categories[id], ...patch } },
    });

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>Model exams</CardTitle>
          <CardDescription>
            Full practice papers mixed from the question banks. No XP. Press “Save changes” to
            publish.
          </CardDescription>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-medium">
          All model exams
          <Switch
            checked={config.enabled}
            onCheckedChange={(enabled) => save({ ...config, enabled })}
          />
        </label>
      </CardHeader>
      <CardContent className="space-y-2">
        {MODEL_CATEGORIES.filter((c) => c.level === level).map((category) => {
          const settings = config.categories[category.id];
          return (
            <div
              key={category.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border p-3"
            >
              <Switch
                aria-label={`Show the ${category.name} model exam`}
                checked={settings.enabled}
                disabled={!config.enabled}
                onCheckedChange={(enabled) => update(category.id, { enabled })}
              />
              <div className="min-w-40 flex-1">
                <p className="text-sm font-semibold">{category.name}</p>
                <p className="text-xs text-muted-foreground">
                  From {coursesInModelCategory(category).length} course(s)
                </p>
              </div>
              {FIELDS.map((field) => (
                <label key={field} className="flex items-center gap-2 text-xs capitalize">
                  {field}
                  {/* Saved on leaving the box, so a half-typed number isn't clamped mid-way. */}
                  <Input
                    key={settings[field]}
                    type="number"
                    className="h-8 w-20"
                    min={MODEL_LIMITS[field].min}
                    max={MODEL_LIMITS[field].max}
                    defaultValue={settings[field]}
                    onBlur={(e) => {
                      const { min, max } = MODEL_LIMITS[field];
                      const n = Math.round(Number(e.target.value));
                      const value = n > 0 ? Math.min(max, Math.max(min, n)) : settings[field];
                      e.target.value = String(value);
                      if (value !== settings[field]) update(category.id, { [field]: value });
                    }}
                  />
                </label>
              ))}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
