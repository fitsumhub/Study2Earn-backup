/**
 * Computes the current Ethiopian Calendar (E.C.) year for Ethiopia's timezone (Africa/Addis_Ababa).
 * Uses `Intl.DateTimeFormat` with the `ethiopic` calendar when available, and falls back to the
 * exact Meskerem 1 boundary (September 11, or September 12 preceding a Gregorian leap year).
 */
export function getEthiopianYear(date: Date = new Date()): number {
  try {
    const formatted = new Intl.DateTimeFormat("en-US-u-ca-ethiopic", {
      timeZone: "Africa/Addis_Ababa",
      year: "numeric",
    }).format(date);
    const match = formatted.match(/\d{4}/);
    if (match) return Number(match[0]);
  } catch {
    // Fall back to deterministic date math below.
  }

  const y = date.getUTCFullYear();
  const isNextLeap = (y + 1) % 4 === 0 && ((y + 1) % 100 !== 0 || (y + 1) % 400 === 0);
  const newYearMonth = 8; // September (0-indexed)
  const newYearDay = isNextLeap ? 12 : 11;
  const isAfterNewYear =
    date.getUTCMonth() > newYearMonth ||
    (date.getUTCMonth() === newYearMonth && date.getUTCDate() >= newYearDay);
  return isAfterNewYear ? y - 7 : y - 8;
}
