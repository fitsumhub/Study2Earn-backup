/** Dates for the studio: Gregorian in the schedule's timezone, with the Ethiopian date alongside. */
import { DEFAULT_TIMEZONE, formatEthiopian, gregorianToJdn, wallClock } from "@/lib/theme/calendar";
import type { Occurrence } from "@/lib/theme/types";

export function formatInZone(
  iso: string | number,
  tz = DEFAULT_TIMEZONE,
  opts: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  },
) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...opts }).format(new Date(iso));
}

export function ethiopianInZone(iso: string | number, tz = DEFAULT_TIMEZONE) {
  const w = wallClock(new Date(iso).getTime(), tz);
  return formatEthiopian(gregorianToJdn(w.year, w.month, w.day));
}

/** "Wed 7 Jan 2027 – Sun 11 Jan 2027": a range ending at midnight ends the day before. */
export function formatRange(o: Pick<Occurrence, "start" | "end">, tz = DEFAULT_TIMEZONE) {
  const end = new Date(o.end);
  const w = wallClock(end.getTime(), tz);
  const wholeDays = w.hour === 0 && w.minute === 0;
  const last = wholeDays ? end.getTime() - 60_000 : end.getTime();
  const start = wallClock(Date.parse(o.start), tz);
  const time = (ms: number) => formatInZone(ms, tz, { hour: "2-digit", minute: "2-digit" });
  const from =
    formatInZone(o.start, tz) + (start.hour || start.minute ? ` ${time(Date.parse(o.start))}` : "");
  const to = formatInZone(last, tz) + (wholeDays ? "" : ` ${time(end.getTime())}`);
  return from === to ? from : `${from} – ${to}`;
}

export function relativeDays(iso: string, now = Date.now()) {
  const diff = Date.parse(iso) - now;
  const days = Math.ceil(diff / 86_400_000);
  if (diff <= 0) return "now";
  if (diff < 3_600_000) return `in ${Math.max(1, Math.round(diff / 60_000))} min`;
  if (diff < 86_400_000) return `in ${Math.round(diff / 3_600_000)} h`;
  return days === 1 ? "tomorrow" : `in ${days} days`;
}
