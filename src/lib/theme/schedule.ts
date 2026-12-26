/**
 * The scheduling engine (pure, so it can be tested and reused by the admin calendar).
 *
 * Which theme is showing:
 *  - the administrator's default theme, unless a schedule covers "now";
 *  - among overlapping schedules: highest priority, then the latest start, then the latest edit;
 *  - activating a theme by hand beats a schedule that was already running — "the most recent
 *    decision wins" — and later schedules still start on time.
 */
import {
  DEFAULT_TIMEZONE,
  gregorianToJdn,
  hijriToJdn,
  isValidTimezone,
  jdnToEthiopian,
  jdnToGregorian,
  jdnToHijri,
  orthodoxEaster,
  ethiopianToJdn,
  parseLocalDateTime,
  wallClock,
  zonedToUtc,
} from "./calendar";
import { CLASSIC_SLUG, DEFAULT_THEME_SLUG } from "./builtin-themes";
import type {
  ActivationState,
  Occurrence,
  ResolvedTheme,
  ScheduleRule,
  ThemeSchedule,
} from "./types";

const DAY = 86_400_000;
export const MAX_DURATION_DAYS = 120;

/** Human-readable problem with a rule, or null when it can run. */
export function validateRule(rule: ScheduleRule, timezone: string): string | null {
  if (!isValidTimezone(timezone)) return "That timezone isn't recognised.";
  if (rule.recurrence === "once") {
    const a = parseLocalDateTime(rule.startsAt);
    const b = parseLocalDateTime(rule.endsAt);
    if (!a) return "Choose a start date and time.";
    if (!b) return "Choose an end date and time.";
    if (zonedToUtc(b, timezone) <= zonedToUtc(a, timezone))
      return "The end must be after the start.";
    return null;
  }
  const d = rule.durationDays ?? 0;
  if (!Number.isInteger(d) || d < 1 || d > MAX_DURATION_DAYS)
    return `Length must be 1 to ${MAX_DURATION_DAYS} days.`;
  if (rule.recurrence === "fasika") {
    const o = rule.offsetDays ?? 0;
    if (!Number.isInteger(o) || o < -90 || o > 90)
      return "The offset from Fasika must be between -90 and 90 days.";
    return null;
  }
  const month = rule.month ?? 0;
  const day = rule.day ?? 0;
  const maxMonth = rule.recurrence === "ethiopian" ? 13 : 12;
  if (!Number.isInteger(month) || month < 1 || month > maxMonth) return "Choose a month.";
  const maxDay =
    rule.recurrence === "gregorian"
      ? ([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31)
      : rule.recurrence === "ethiopian"
        ? month === 13
          ? 6
          : 30
        : 30;
  if (!Number.isInteger(day) || day < 1 || day > maxDay) return `That month has no day ${day}.`;
  if (rule.recurrence === "hijri") {
    const adj = rule.adjustDays ?? 0;
    if (!Number.isInteger(adj) || adj < -5 || adj > 5)
      return "The moon-sighting adjustment must be between -5 and 5 days.";
  }
  return null;
}

/** UTC instant of local midnight on a Julian day. */
function midnight(jdn: number, tz: string) {
  const g = jdnToGregorian(jdn);
  return zonedToUtc({ ...g, hour: 0, minute: 0 }, tz);
}

/** The first day (as a JDN) of each repetition that could overlap [from, to]. */
function startDays(rule: ScheduleRule, fromJdn: number, toJdn: number): number[] {
  const out: number[] = [];
  if (rule.recurrence === "gregorian" || rule.recurrence === "fasika") {
    for (let y = jdnToGregorian(fromJdn).year - 1; y <= jdnToGregorian(toJdn).year + 1; y++) {
      if (rule.recurrence === "fasika") {
        const e = orthodoxEaster(y);
        out.push(gregorianToJdn(e.year, e.month, e.day) + (rule.offsetDays ?? 0));
      } else out.push(gregorianToJdn(y, rule.month!, rule.day!));
    }
  } else if (rule.recurrence === "ethiopian") {
    for (let y = jdnToEthiopian(fromJdn).year - 1; y <= jdnToEthiopian(toJdn).year + 1; y++)
      out.push(ethiopianToJdn(y, rule.month!, rule.day!));
  } else if (rule.recurrence === "hijri") {
    for (let y = jdnToHijri(fromJdn).year - 1; y <= jdnToHijri(toJdn).year + 1; y++)
      out.push(hijriToJdn(y, rule.month!, rule.day!) + (rule.adjustDays ?? 0));
  }
  return out;
}

/** Every time `schedule` runs that overlaps [from, to), oldest first. */
export function occurrencesFor(schedule: ThemeSchedule, from: number, to: number): Occurrence[] {
  const tz = isValidTimezone(schedule.timezone) ? schedule.timezone : DEFAULT_TIMEZONE;
  if (validateRule(schedule.rule, tz)) return [];
  const windows: [number, number][] = [];
  const rule = schedule.rule;
  if (rule.recurrence === "once") {
    windows.push([
      zonedToUtc(parseLocalDateTime(rule.startsAt)!, tz),
      zonedToUtc(parseLocalDateTime(rule.endsAt)!, tz),
    ]);
  } else {
    const toJdn = (ms: number) => {
      const w = wallClock(ms, tz);
      return gregorianToJdn(w.year, w.month, w.day);
    };
    for (const jdn of startDays(rule, toJdn(from - MAX_DURATION_DAYS * DAY), toJdn(to + DAY))) {
      windows.push([midnight(jdn, tz), midnight(jdn + rule.durationDays!, tz)]);
    }
  }
  return windows
    .filter(([start, end]) => end > from && start < to)
    .sort((a, b) => a[0] - b[0])
    .map(([start, end]) => ({
      scheduleId: schedule.id,
      themeSlug: schedule.themeSlug,
      title: schedule.title,
      priority: schedule.priority,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    }));
}

export function allOccurrences(schedules: ThemeSchedule[], from: number, to: number): Occurrence[] {
  return schedules
    .filter((s) => s.enabled)
    .flatMap((s) => occurrencesFor(s, from, to))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || b.priority - a.priority);
}

export function resolveTheme(input: {
  activation: ActivationState;
  schedules: ThemeSchedule[];
  /** Themes that may be shown; schedules for others are ignored. */
  isAvailable: (slug: string) => boolean;
  now?: number;
}): ResolvedTheme {
  const now = input.now ?? Date.now();
  const manualAt = input.activation.activatedAt ? Date.parse(input.activation.activatedAt) : 0;
  const usable = input.schedules.filter((s) => s.enabled && input.isAvailable(s.themeSlug));
  const byId = new Map(usable.map((s) => [s.id, s]));
  // A year and a bit ahead is enough to know the next boundary of any yearly rule.
  const occurrences = allOccurrences(usable, now, now + 400 * DAY);

  const running = occurrences.filter((o) => {
    if (Date.parse(o.start) > now || Date.parse(o.end) <= now) return false;
    const decidedAt = Math.max(
      Date.parse(o.start),
      Date.parse(byId.get(o.scheduleId)!.updatedAt) || 0,
    );
    return decidedAt >= manualAt;
  });
  running.sort(
    (a, b) =>
      b.priority - a.priority ||
      Date.parse(b.start) - Date.parse(a.start) ||
      Date.parse(byId.get(b.scheduleId)!.updatedAt) - Date.parse(byId.get(a.scheduleId)!.updatedAt),
  );
  const winner = running[0] ?? null;

  let next: number | null = null;
  for (const o of occurrences) {
    for (const t of [Date.parse(o.start), Date.parse(o.end)])
      if (t > now && (next === null || t < next)) next = t;
  }

  const slug =
    winner?.themeSlug ??
    [input.activation.slug, DEFAULT_THEME_SLUG].find(input.isAvailable) ??
    CLASSIC_SLUG;
  return {
    slug,
    source: winner ? "schedule" : "default",
    occurrence: winner,
    nextChangeAt: next === null ? null : new Date(next).toISOString(),
  };
}

/** Plain-language summary of a rule, for lists and confirmations. */
export function describeRule(
  rule: ScheduleRule,
  months: { gregorian: readonly string[]; ethiopian: readonly string[]; hijri: readonly string[] },
): string {
  const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  switch (rule.recurrence) {
    case "once":
      return `Once: ${(rule.startsAt ?? "").replace("T", " ")} to ${(rule.endsAt ?? "").replace("T", " ")}`;
    case "gregorian":
      return `Every year from ${months.gregorian[(rule.month ?? 1) - 1]} ${rule.day}, for ${days(rule.durationDays ?? 1)}`;
    case "ethiopian":
      return `Every year from ${months.ethiopian[(rule.month ?? 1) - 1]} ${rule.day} (Ethiopian), for ${days(rule.durationDays ?? 1)}`;
    case "hijri": {
      const adj = rule.adjustDays
        ? ` (${rule.adjustDays > 0 ? "+" : ""}${rule.adjustDays} day adjustment)`
        : "";
      return `Every Islamic year from ${rule.day} ${months.hijri[(rule.month ?? 1) - 1]}, for ${days(rule.durationDays ?? 1)}${adj}`;
    }
    case "fasika": {
      const o = rule.offsetDays ?? 0;
      const when =
        o === 0 ? "on Fasika" : `${days(Math.abs(o))} ${o < 0 ? "before" : "after"} Fasika`;
      return `Every year, starting ${when}, for ${days(rule.durationDays ?? 1)}`;
    }
  }
}
