/**
 * Calendar arithmetic for scheduling: Gregorian, Ethiopian, Orthodox Easter (Fasika), an
 * approximate (tabular) Islamic calendar, and wall-clock time in a named timezone. Days are
 * handled as Julian Day Numbers so month lengths and leap years take care of themselves.
 */

export type Ymd = { year: number; month: number; day: number };

export const ETHIOPIAN_MONTHS = [
  "Meskerem",
  "Tikimt",
  "Hidar",
  "Tahsas",
  "Tir",
  "Yekatit",
  "Megabit",
  "Miazia",
  "Ginbot",
  "Sene",
  "Hamle",
  "Nehase",
  "Pagume",
] as const;
export const ETHIOPIAN_MONTHS_AM = [
  "መስከረም",
  "ጥቅምት",
  "ኅዳር",
  "ታኅሣሥ",
  "ጥር",
  "የካቲት",
  "መጋቢት",
  "ሚያዝያ",
  "ግንቦት",
  "ሰኔ",
  "ሐምሌ",
  "ነሐሴ",
  "ጳጉሜን",
] as const;
export const HIJRI_MONTHS = [
  "Muharram",
  "Safar",
  "Rabi al-Awwal",
  "Rabi al-Thani",
  "Jumada al-Ula",
  "Jumada al-Akhirah",
  "Rajab",
  "Shaban",
  "Ramadan",
  "Shawwal",
  "Dhu al-Qadah",
  "Dhu al-Hijjah",
] as const;
export const GREGORIAN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const div = (a: number, b: number) => Math.floor(a / b);
const mod = (a: number, b: number) => ((a % b) + b) % b;

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = div(14 - month, 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + div(153 * m + 2, 5) + 365 * y + div(y, 4) - div(y, 100) + div(y, 400) - 32045;
}

export function jdnToGregorian(jdn: number): Ymd {
  const a = jdn + 32044;
  const b = div(4 * a + 3, 146097);
  const c = a - div(146097 * b, 4);
  const d = div(4 * c + 3, 1461);
  const e = c - div(1461 * d, 4);
  const m = div(5 * e + 2, 153);
  return {
    day: e - div(153 * m + 2, 5) + 1,
    month: m + 3 - 12 * div(m, 10),
    year: 100 * b + d - 4800 + div(m, 10),
  };
}

const ETHIOPIC_EPOCH = 1723856; // Amete Mihret

export function ethiopianToJdn(year: number, month: number, day: number): number {
  return ETHIOPIC_EPOCH + 365 + 365 * (year - 1) + div(year, 4) + 30 * month + day - 31;
}

export function jdnToEthiopian(jdn: number): Ymd {
  const r = mod(jdn - ETHIOPIC_EPOCH, 1461);
  const n = mod(r, 365) + 365 * div(r, 1460);
  return {
    year: 4 * div(jdn - ETHIOPIC_EPOCH, 1461) + div(r, 365) - div(r, 1460),
    month: div(n, 30) + 1,
    day: mod(n, 30) + 1,
  };
}

/** Orthodox Easter (the date of Fasika), Gregorian. Valid for 1900–2099. */
export function orthodoxEaster(year: number): Ymd {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = div(d + e + 114, 31);
  const day = ((d + e + 114) % 31) + 1;
  // The formula yields a Julian date; the Julian calendar is 13 days behind in this era.
  return jdnToGregorian(gregorianToJdn(year, month, day) + 13);
}

/**
 * Tabular ("civil") Islamic calendar. Observed dates depend on moon sighting and can differ by a
 * day or two, which is why schedules using it carry an adjustable offset.
 */
export function hijriToJdn(year: number, month: number, day: number): number {
  return div(11 * year + 3, 30) + 354 * year + 30 * month - div(month - 1, 2) + day + 1948440 - 385;
}

export function jdnToHijri(jdn: number): Ymd {
  let year = div(30 * (jdn - 1948440) + 10646, 10631);
  if (jdn < hijriToJdn(year, 1, 1)) year -= 1;
  let month = 1;
  while (month < 12 && jdn >= hijriToJdn(year, month + 1, 1)) month++;
  return { year, month, day: jdn - hijriToJdn(year, month, 1) + 1 };
}

// ── Timezones ───────────────────────────────────────────────────────────────

export const DEFAULT_TIMEZONE = "Africa/Addis_Ababa";

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

export type WallClock = Ymd & { hour: number; minute: number };

/** The wall-clock reading in `tz` at the instant `ms`. */
export function wallClock(ms: number, tz: string): WallClock & { second: number } {
  const parts = Object.fromEntries(
    formatter(tz)
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function offsetAt(ms: number, tz: string): number {
  const w = wallClock(ms, tz);
  return (
    Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(ms / 1000) * 1000
  );
}

/** The instant at which clocks in `tz` show the given wall-clock time. */
export function zonedToUtc(t: WallClock, tz: string): number {
  const guess = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute);
  let ms = guess - offsetAt(guess, tz);
  ms = guess - offsetAt(ms, tz); // settles daylight-saving boundaries
  return ms;
}

export function parseLocalDateTime(value: string | undefined): WallClock | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value ?? "");
  if (!m) return null;
  const out = {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4] ?? 0),
    minute: Number(m[5] ?? 0),
  };
  if (
    out.month < 1 ||
    out.month > 12 ||
    out.day < 1 ||
    out.day > 31 ||
    out.hour > 23 ||
    out.minute > 59
  )
    return null;
  const check = jdnToGregorian(gregorianToJdn(out.year, out.month, out.day));
  return check.day === out.day && check.month === out.month ? out : null;
}

export function formatEthiopian(jdn: number, lang: "en" | "am" = "en"): string {
  const e = jdnToEthiopian(jdn);
  const names = lang === "am" ? ETHIOPIAN_MONTHS_AM : ETHIOPIAN_MONTHS;
  return `${names[e.month - 1]} ${e.day}, ${e.year}`;
}
