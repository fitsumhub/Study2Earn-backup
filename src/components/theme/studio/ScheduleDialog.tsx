/**
 * Create or edit a schedule: one-off, or repeating by the Gregorian, Ethiopian or Islamic calendar
 * or around Fasika. Dates are always the administrator's to choose; suggestions only fill the form.
 */
import { CalendarClock, Loader2, Wand2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_TIMEZONE,
  ETHIOPIAN_MONTHS,
  GREGORIAN_MONTHS,
  HIJRI_MONTHS,
  gregorianToJdn,
  jdnToGregorian,
  wallClock,
} from "@/lib/theme/calendar";
import { occurrencesFor, validateRule } from "@/lib/theme/schedule";
import {
  RECURRENCE_LABELS,
  RECURRENCES,
  type Recurrence,
  type ScheduleRule,
  type ThemeRecord,
  type ThemeSchedule,
} from "@/lib/theme/types";

import { ethiopianInZone, formatRange } from "./format";

export type ScheduleDraft = {
  id?: string | null;
  themeSlug: string;
  title: string;
  rule: ScheduleRule;
  timezone: string;
  priority: number;
  enabled: boolean;
};

export type ScheduleRequest = { themeSlug?: string; schedule?: ThemeSchedule } | null;

const pad = (n: number) => String(n).padStart(2, "0");
const localStamp = (daysAhead: number) => {
  const w = wallClock(Date.now(), DEFAULT_TIMEZONE);
  const g = jdnToGregorian(gregorianToJdn(w.year, w.month, w.day) + daysAhead);
  return `${g.year}-${pad(g.month)}-${pad(g.day)}T00:00`;
};

const TIMEZONES = [
  DEFAULT_TIMEZONE,
  "Africa/Nairobi",
  "UTC",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Riyadh",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Shanghai",
  "America/New_York",
  "America/Los_Angeles",
];

/** Sensible starting values when the recurrence type changes. */
function blankRule(recurrence: Recurrence): ScheduleRule {
  switch (recurrence) {
    case "once":
      return { recurrence, startsAt: localStamp(1), endsAt: localStamp(8) };
    case "gregorian":
      return { recurrence, month: 1, day: 1, durationDays: 3 };
    case "ethiopian":
      return { recurrence, month: 1, day: 1, durationDays: 3 };
    case "hijri":
      return { recurrence, month: 9, day: 1, durationDays: 30, adjustDays: 0 };
    case "fasika":
      return { recurrence, offsetDays: -2, durationDays: 9 };
  }
}

export function initialDraft(
  request: NonNullable<ScheduleRequest>,
  themes: ThemeRecord[],
): ScheduleDraft {
  if (request.schedule) {
    const s = request.schedule;
    return {
      id: s.id,
      themeSlug: s.themeSlug,
      title: s.title,
      rule: s.rule,
      timezone: s.timezone,
      priority: s.priority,
      enabled: s.enabled,
    };
  }
  const theme =
    themes.find((t) => t.slug === request.themeSlug) ??
    themes.find((t) => t.enabled && t.slug !== "classic") ??
    themes[0];
  return {
    themeSlug: theme.slug,
    title: theme.name,
    rule: theme.suggestedRule ?? blankRule("once"),
    timezone: DEFAULT_TIMEZONE,
    priority: 10,
    enabled: true,
  };
}

function NumberInput({
  id,
  label,
  value,
  min,
  max,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  hint?: string;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? Number.NaN : Math.round(Number(e.target.value)))
        }
      />
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function MonthSelect({
  id,
  value,
  months,
  onChange,
}: {
  id: string;
  value: number;
  months: readonly string[];
  onChange: (m: number) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        Starts in
      </Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
      >
        {months.map((m, i) => (
          <option key={m} value={i + 1}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ScheduleDialog({
  request,
  themes,
  saving,
  onSave,
  onClose,
}: {
  request: ScheduleRequest;
  themes: ThemeRecord[];
  saving: boolean;
  onSave: (draft: ScheduleDraft) => Promise<boolean>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  useEffect(() => {
    setDraft(request ? initialDraft(request, themes) : null);
    // The dialog keeps its own copy while open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const theme = themes.find((t) => t.slug === draft?.themeSlug);
  const problem = draft
    ? draft.title.trim().length < 2
      ? "Name this schedule."
      : !Number.isInteger(draft.priority) || draft.priority < 1 || draft.priority > 100
        ? "Priority is 1 to 100."
        : validateRule(draft.rule, draft.timezone)
    : null;
  const next = useMemo(() => {
    if (!draft || problem) return [];
    const now = Date.now();
    return occurrencesFor(
      { ...draft, id: "draft", createdAt: "", updatedAt: "" },
      now,
      now + 3 * 366 * 86_400_000,
    ).slice(0, 3);
  }, [draft, problem]);

  if (!draft) return null;
  const rule = draft.rule;
  const setRule = (patch: Partial<ScheduleRule>) =>
    setDraft({ ...draft, rule: { ...rule, ...patch } });
  const zones = [
    ...new Set([...TIMEZONES, draft.timezone, Intl.DateTimeFormat().resolvedOptions().timeZone]),
  ];

  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif">
            <CalendarClock className="size-5" /> {draft.id ? "Edit schedule" : "Schedule a theme"}
          </DialogTitle>
          <DialogDescription>
            The theme shows during this window, then the platform returns to its default theme.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="s-theme" className="text-xs text-muted-foreground">
                Theme
              </Label>
              <select
                id="s-theme"
                value={draft.themeSlug}
                onChange={(e) => {
                  const t = themes.find((x) => x.slug === e.target.value)!;
                  setDraft({
                    ...draft,
                    themeSlug: t.slug,
                    title: draft.id ? draft.title : t.name,
                    rule: !draft.id && t.suggestedRule ? t.suggestedRule : draft.rule,
                  });
                }}
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
              >
                {themes
                  .filter((t) => t.enabled || t.slug === draft.themeSlug)
                  .map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-title" className="text-xs text-muted-foreground">
                Name
              </Label>
              <Input
                id="s-title"
                value={draft.title}
                maxLength={80}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="s-rec" className="text-xs text-muted-foreground">
              Repeats
            </Label>
            <select
              id="s-rec"
              value={rule.recurrence}
              onChange={(e) =>
                setDraft({ ...draft, rule: blankRule(e.target.value as Recurrence) })
              }
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
            >
              {RECURRENCES.map((r) => (
                <option key={r} value={r}>
                  {RECURRENCE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          {theme?.suggestedRule && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setDraft({ ...draft, rule: theme.suggestedRule! })}
            >
              <Wand2 className="size-3.5" /> Use the usual {theme.name} dates
            </Button>
          )}

          {rule.recurrence === "once" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="s-start" className="text-xs text-muted-foreground">
                  Starts
                </Label>
                <Input
                  id="s-start"
                  type="datetime-local"
                  value={rule.startsAt ?? ""}
                  onChange={(e) => setRule({ startsAt: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-end" className="text-xs text-muted-foreground">
                  Ends
                </Label>
                <Input
                  id="s-end"
                  type="datetime-local"
                  value={rule.endsAt ?? ""}
                  onChange={(e) => setRule({ endsAt: e.target.value })}
                />
              </div>
            </div>
          )}

          {(rule.recurrence === "gregorian" ||
            rule.recurrence === "ethiopian" ||
            rule.recurrence === "hijri") && (
            <div className="grid grid-cols-3 gap-3">
              <MonthSelect
                id="s-month"
                value={rule.month ?? 1}
                months={
                  rule.recurrence === "gregorian"
                    ? GREGORIAN_MONTHS
                    : rule.recurrence === "ethiopian"
                      ? ETHIOPIAN_MONTHS
                      : HIJRI_MONTHS
                }
                onChange={(month) => setRule({ month })}
              />
              <NumberInput
                id="s-day"
                label="Day"
                value={rule.day ?? 1}
                min={1}
                max={31}
                onChange={(day) => setRule({ day })}
              />
              <NumberInput
                id="s-len"
                label="Lasts (days)"
                value={rule.durationDays ?? 1}
                min={1}
                max={120}
                onChange={(durationDays) => setRule({ durationDays })}
              />
            </div>
          )}
          {rule.recurrence === "hijri" && (
            <NumberInput
              id="s-adj"
              label="Moon-sighting adjustment (days)"
              value={rule.adjustDays ?? 0}
              min={-5}
              max={5}
              onChange={(adjustDays) => setRule({ adjustDays })}
              hint="Islamic dates are calculated and can differ by a day or two from the announced date. Adjust them here."
            />
          )}
          {rule.recurrence === "fasika" && (
            <div className="grid grid-cols-2 gap-3">
              <NumberInput
                id="s-off"
                label="Start: days before (-) or after Fasika"
                value={rule.offsetDays ?? 0}
                min={-90}
                max={90}
                onChange={(offsetDays) => setRule({ offsetDays })}
              />
              <NumberInput
                id="s-len2"
                label="Lasts (days)"
                value={rule.durationDays ?? 1}
                min={1}
                max={120}
                onChange={(durationDays) => setRule({ durationDays })}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="s-tz" className="text-xs text-muted-foreground">
                Timezone
              </Label>
              <select
                id="s-tz"
                value={draft.timezone}
                onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
              >
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
            <NumberInput
              id="s-prio"
              label="Priority (higher wins overlaps)"
              value={draft.priority}
              min={1}
              max={100}
              onChange={(priority) => setDraft({ ...draft, priority })}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <Label htmlFor="s-on" className="text-sm">
              Active (uncheck to pause)
            </Label>
            <Switch
              id="s-on"
              checked={draft.enabled}
              onCheckedChange={(enabled) => setDraft({ ...draft, enabled })}
            />
          </div>

          <div className="rounded-lg bg-muted/50 p-3 text-xs" aria-live="polite">
            {problem ? (
              <p className="font-semibold text-destructive">{problem}</p>
            ) : next.length === 0 ? (
              <p className="text-muted-foreground">
                This window is in the past: it will never run.
              </p>
            ) : (
              <>
                <p className="mb-1 font-semibold text-foreground">
                  {rule.recurrence === "once" ? "Runs" : "Next times it runs"}
                </p>
                {next.map((o) => (
                  <p key={o.start} className="text-muted-foreground">
                    {formatRange(o, draft.timezone)}{" "}
                    <span className="opacity-80">
                      ({ethiopianInZone(o.start, draft.timezone)} E.C.)
                    </span>
                  </p>
                ))}
              </>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!!problem || saving}
            className="gap-2"
            onClick={async () => {
              if (await onSave({ ...draft, title: draft.title.trim() })) onClose();
            }}
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            {draft.id ? "Save schedule" : "Add schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
