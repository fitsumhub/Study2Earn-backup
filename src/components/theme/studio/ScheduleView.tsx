/** The scheduling calendar, the list of schedules and what is coming up. */
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_TIMEZONE,
  ETHIOPIAN_MONTHS,
  GREGORIAN_MONTHS,
  HIJRI_MONTHS,
  gregorianToJdn,
  jdnToEthiopian,
  jdnToGregorian,
  wallClock,
  zonedToUtc,
} from "@/lib/theme/calendar";
import { allOccurrences, describeRule, occurrencesFor } from "@/lib/theme/schedule";
import type { Occurrence, ThemeRecord, ThemeSchedule } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { ethiopianInZone, formatRange, relativeDays } from "./format";

const MONTHS = { gregorian: GREGORIAN_MONTHS, ethiopian: ETHIOPIAN_MONTHS, hijri: HIJRI_MONTHS };
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function themeColor(themes: ThemeRecord[], slug: string) {
  return themes.find((t) => t.slug === slug)?.config.colors.primary ?? "#64748b";
}
const themeName = (themes: ThemeRecord[], slug: string) =>
  themes.find((t) => t.slug === slug)?.name ?? slug;

/** Highest priority first, then the latest start: the same order the site uses. */
const byWinner = (a: Occurrence, b: Occurrence) =>
  b.priority - a.priority || Date.parse(b.start) - Date.parse(a.start);

/** Local midnight (Addis Ababa) at the start of a Julian day. */
const midnight = (jdn: number) =>
  zonedToUtc({ ...jdnToGregorian(jdn), hour: 0, minute: 0 }, DEFAULT_TIMEZONE);

function CalendarMonth({
  themes,
  schedules,
}: {
  themes: ThemeRecord[];
  schedules: ThemeSchedule[];
}) {
  const today = wallClock(Date.now(), DEFAULT_TIMEZONE);
  const [cursor, setCursor] = useState({ year: today.year, month: today.month });
  const [selected, setSelected] = useState<number | null>(null);

  const firstJdn = gregorianToJdn(cursor.year, cursor.month, 1);
  const gridStart = firstJdn - (firstJdn % 7); // Julian day 0 was a Monday
  const nextMonth =
    cursor.month === 12
      ? { year: cursor.year + 1, month: 1 }
      : { year: cursor.year, month: cursor.month + 1 };
  const weeks = Math.ceil((gregorianToJdn(nextMonth.year, nextMonth.month, 1) - gridStart) / 7);
  const todayJdn = gregorianToJdn(today.year, today.month, today.day);

  const occurrences = useMemo(
    () => allOccurrences(schedules, midnight(gridStart), midnight(gridStart + weeks * 7)),
    [schedules, gridStart, weeks],
  );
  const onDay = (jdn: number) => {
    const from = midnight(jdn);
    const to = midnight(jdn + 1);
    return occurrences
      .filter((o) => Date.parse(o.start) < to && Date.parse(o.end) > from)
      .sort(byWinner);
  };

  const step = (n: number) => {
    const m = cursor.month - 1 + n;
    setCursor({ year: cursor.year + Math.floor(m / 12), month: (((m % 12) + 12) % 12) + 1 });
    setSelected(null);
  };
  const ethFirst = jdnToEthiopian(firstJdn);
  const ethLast = jdnToEthiopian(gregorianToJdn(nextMonth.year, nextMonth.month, 1) - 1);
  const ethLabel = `${ETHIOPIAN_MONTHS[ethFirst.month - 1]}${ethFirst.year !== ethLast.year ? ` ${ethFirst.year}` : ""} – ${ETHIOPIAN_MONTHS[ethLast.month - 1]} ${ethLast.year} E.C.`;
  const detail = selected === null ? [] : onDay(selected);

  return (
    <div className="rounded-2xl border border-border bg-card p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-bold text-foreground">
            {GREGORIAN_MONTHS[cursor.month - 1]} {cursor.year}
          </h3>
          <p className="text-xs text-muted-foreground">
            {ethLabel} · times are {DEFAULT_TIMEZONE.replace("_", " ")}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => step(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => {
              setCursor({ year: today.year, month: today.month });
              setSelected(todayJdn);
            }}
          >
            Today
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => step(1)}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-border bg-border text-xs">
        {DAY_NAMES.map((d) => (
          <div
            key={d}
            className="bg-muted px-1 py-1 text-center font-semibold text-muted-foreground"
          >
            {d}
          </div>
        ))}
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const jdn = gridStart + i;
          const g = jdnToGregorian(jdn);
          const e = jdnToEthiopian(jdn);
          const items = onDay(jdn);
          const outside = g.month !== cursor.month;
          return (
            <button
              key={jdn}
              type="button"
              onClick={() => setSelected(jdn)}
              aria-label={`${g.day} ${GREGORIAN_MONTHS[g.month - 1]}: ${items.length ? items.map((o) => themeName(themes, o.themeSlug)).join(", ") : "default theme"}`}
              aria-pressed={selected === jdn}
              className={cn(
                "min-h-16 bg-card p-1 text-left align-top hover:bg-muted/60 sm:min-h-20",
                outside && "opacity-45",
                selected === jdn && "ring-2 ring-inset ring-brand-navy",
              )}
            >
              <span className="flex items-baseline justify-between gap-1">
                <span
                  className={cn(
                    "grid size-5 place-items-center rounded-full font-bold",
                    jdn === todayJdn ? "bg-brand-navy text-white" : "text-foreground",
                  )}
                >
                  {g.day}
                </span>
                <span className="truncate text-[9px] text-muted-foreground">
                  {e.day === 1 ? ETHIOPIAN_MONTHS[e.month - 1] : e.day}
                </span>
              </span>
              <span className="mt-1 block space-y-0.5">
                {items.slice(0, 2).map((o, k) => (
                  <span
                    key={`${o.scheduleId}-${o.start}`}
                    className={cn(
                      "block truncate rounded px-1 text-[9px] font-semibold text-white sm:text-[10px]",
                      k > 0 && "opacity-55",
                    )}
                    style={{ backgroundColor: themeColor(themes, o.themeSlug) }}
                  >
                    <span className="hidden sm:inline">{themeName(themes, o.themeSlug)}</span>
                    <span className="sm:hidden">&nbsp;</span>
                  </span>
                ))}
                {items.length > 2 && (
                  <span className="block text-[9px] text-muted-foreground">
                    +{items.length - 2}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {selected !== null && (
        <div className="mt-3 rounded-xl border border-border bg-muted/40 p-3 text-xs">
          <p className="font-semibold text-foreground">
            {jdnToGregorian(selected).day} {GREGORIAN_MONTHS[jdnToGregorian(selected).month - 1]} ·{" "}
            {ethiopianInZone(midnight(selected) + 43_200_000)} E.C.
          </p>
          {detail.length === 0 ? (
            <p className="text-muted-foreground">No schedule: the default theme shows.</p>
          ) : (
            detail.map((o, i) => (
              <p key={`${o.scheduleId}-${o.start}`} className="text-muted-foreground">
                <span className="font-semibold" style={{ color: themeColor(themes, o.themeSlug) }}>
                  {themeName(themes, o.themeSlug)}
                </span>{" "}
                · {o.title} · priority {o.priority}
                {i === 0 && detail.length > 1 ? " · wins" : ""}
              </p>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function ScheduleView({
  themes,
  schedules,
  busy,
  onAdd,
  onEdit,
  onToggle,
  onDelete,
}: {
  themes: ThemeRecord[];
  schedules: ThemeSchedule[];
  busy: boolean;
  onAdd: (themeSlug?: string) => void;
  onEdit: (schedule: ThemeSchedule) => void;
  onToggle: (schedule: ThemeSchedule, enabled: boolean) => void;
  onDelete: (schedule: ThemeSchedule) => void;
}) {
  const now = Date.now();
  const upcoming = useMemo(() => {
    const from = Date.now();
    return allOccurrences(schedules, from, from + 366 * 86_400_000).slice(0, 12);
  }, [schedules]);
  const scheduled = new Set(schedules.map((s) => s.themeSlug));
  const suggestions = themes.filter(
    (t) => t.enabled && t.suggestedRule && !scheduled.has(t.slug) && t.builtin,
  );
  const nextOf = (s: ThemeSchedule) => occurrencesFor(s, now, now + 800 * 86_400_000)[0];
  const suggestedNext = (t: ThemeRecord) =>
    occurrencesFor(
      {
        id: t.slug,
        themeSlug: t.slug,
        title: t.name,
        rule: t.suggestedRule!,
        timezone: DEFAULT_TIMEZONE,
        priority: 10,
        enabled: true,
        createdAt: "",
        updatedAt: "",
      },
      now,
      now + 800 * 86_400_000,
    )[0];

  return (
    <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        <CalendarMonth themes={themes} schedules={schedules} />

        <div className="rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h3 className="text-sm font-bold text-foreground">Schedules ({schedules.length})</h3>
            <Button size="sm" className="gap-1.5" onClick={() => onAdd()}>
              <Plus className="size-3.5" /> New schedule
            </Button>
          </div>
          {schedules.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Nothing scheduled yet. Add one, or start from the suggested seasonal calendar.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {schedules.map((s) => {
                const next = s.enabled ? nextOf(s) : undefined;
                const running = next && Date.parse(next.start) <= now;
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span
                      className="h-9 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: themeColor(themes, s.themeSlug) }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                        {s.title}
                        <Badge variant="outline" className="text-[10px]">
                          {themeName(themes, s.themeSlug)}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          priority {s.priority}
                        </Badge>
                        {running && (
                          <Badge className="bg-emerald-600 text-[10px] text-white">
                            Running now
                          </Badge>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {describeRule(s.rule, MONTHS)} · {s.timezone.replace(/_/g, " ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {!s.enabled
                          ? "Paused"
                          : next
                            ? running
                              ? `Until ${formatRange({ start: next.end, end: next.end }, s.timezone)}`
                              : `Next: ${formatRange(next, s.timezone)} (${relativeDays(next.start)})`
                            : "No future date"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Switch
                        checked={s.enabled}
                        disabled={busy}
                        onCheckedChange={(v) => onToggle(s, v)}
                        aria-label={`${s.enabled ? "Pause" : "Resume"} ${s.title}`}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => onEdit(s)}
                        aria-label={`Edit ${s.title}`}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        onClick={() => onDelete(s)}
                        aria-label={`Delete ${s.title}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-2 text-sm font-bold text-foreground">Coming up (12 months)</h3>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No scheduled changes.</p>
          ) : (
            <ol className="space-y-2">
              {upcoming.map((o) => (
                <li key={`${o.scheduleId}-${o.start}`} className="flex gap-2.5 text-xs">
                  <span
                    className="mt-1 size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: themeColor(themes, o.themeSlug) }}
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block font-semibold text-foreground">
                      {themeName(themes, o.themeSlug)}
                    </span>
                    <span className="block text-muted-foreground">
                      {formatRange(o)} · {ethiopianInZone(o.start)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {suggestions.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4">
            <h3 className="text-sm font-bold text-foreground">Suggested seasonal calendar</h3>
            <p className="mb-2 text-xs text-muted-foreground">
              Nothing is scheduled until you add it. Check religious and holiday dates each year;
              you can change them.
            </p>
            <ul className="space-y-1.5">
              {suggestions.map((t) => {
                const n = suggestedNext(t);
                return (
                  <li key={t.slug} className="flex items-center gap-2 text-xs">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: t.config.colors.primary }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-foreground">{t.name}</span>
                      {n && <span className="block text-muted-foreground">{formatRange(n)}</span>}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => onAdd(t.slug)}
                    >
                      Review & add
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
