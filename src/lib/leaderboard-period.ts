/**
 * Leaderboard periods in Addis Ababa time (UTC+3, no daylight saving). The server ranks by them and
 * the page counts down to their end, so both agree.
 */
export type LeaderboardCadence = "weekly" | "monthly" | "yearly";

const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;

/** The Addis calendar date (YYYY-MM-DD) of an instant. */
export function addisDate(instant: Date): string {
  return new Date(instant.getTime() + ADDIS_OFFSET_MS).toISOString().slice(0, 10);
}

/** Start (included) and end (excluded) of the week (from Monday), month or year holding `now`. */
export function periodBounds(
  period: LeaderboardCadence,
  now: Date = new Date(),
): { start: Date; end: Date } {
  // Shifted so the UTC fields read as Addis wall-clock time.
  const local = new Date(now.getTime() + ADDIS_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  const at = (year: number, month: number, day: number) =>
    new Date(Date.UTC(year, month, day) - ADDIS_OFFSET_MS);

  if (period === "weekly") {
    const monday = d - ((local.getUTCDay() + 6) % 7);
    return { start: at(y, m, monday), end: at(y, m, monday + 7) };
  }
  if (period === "monthly") return { start: at(y, m, 1), end: at(y, m + 1, 1) };
  // The Ethiopian budget year starts on Hamle 1 (8 July).
  const startYear = m > 6 || (m === 6 && d >= 8) ? y : y - 1;
  return { start: at(startYear, 6, 8), end: at(startYear + 1, 6, 8) };
}
