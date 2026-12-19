/** Pure text / date helpers shared by server and client. No imports from server code. */

/** ASCII slug. Ethiopic (and any non-latin) text is dropped, so callers must handle "". */
export function slugify(input: string, max = 80): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

export function randomSuffix(len = 5): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/** Strips tags/entities from sanitized HTML to plain text (for search + reading time). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr|br)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function countWords(text: string): number {
  // Ethiopic text is space-separated too ("አማርኛ ቃል"), so a whitespace split is fine for both.
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** ~200 wpm for English, ~150 wpm for Amharic (denser script, slower reading). */
export function readingMinutes(text: string): number {
  const words = countWords(text);
  const ethiopic = (text.match(/[ሀ-፿]/g) ?? []).length;
  const wpm = ethiopic > text.length * 0.3 ? 150 : 200;
  return Math.max(1, Math.ceil(words / wpm));
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Normalised lowercase text used for search matching. */
export function normalizeForSearch(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// ── Academic years ──────────────────────────────────────────────────────────
// We store ONE number — the Gregorian year the academic year starts in (e.g. 2023 for
// 2023/24). The Ethiopian academic year starts in Meskerem (September), so EC = GC − 7.

export function gcToEc(startYearGc: number): number {
  return startYearGc - 7;
}
export function ecToGc(ecYear: number): number {
  return ecYear + 7;
}

/** "2023/24 G.C." */
export function formatYearGc(startYearGc: number): string {
  return `${startYearGc}/${String((startYearGc + 1) % 100).padStart(2, "0")} G.C.`;
}
/** "2016 E.C." */
export function formatYearEc(startYearGc: number): string {
  return `${gcToEc(startYearGc)} E.C.`;
}
/** "2016 E.C. (2023/24)" — both calendars so nobody has to convert in their head. */
export function formatAcademicYear(startYearGc: number, lang: "en" | "am" = "en"): string {
  const gc = `${startYearGc}/${String((startYearGc + 1) % 100).padStart(2, "0")}`;
  return lang === "am"
    ? `${gcToEc(startYearGc)} ዓ.ም (${gc})`
    : `${gcToEc(startYearGc)} E.C. (${gc})`;
}

export const MIN_EXAM_YEAR_GC = 1990;
/**
 * The latest academic year a past paper can be from: the one in progress. It starts in
 * September (Meskerem), so before September that is last calendar year's.
 */
export function maxExamYearGc(now = new Date()): number {
  return now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
}

// ── Dates ───────────────────────────────────────────────────────────────────

export function formatDate(
  iso: string | Date | null | undefined,
  lang: "en" | "am" = "en",
  opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" },
): string {
  if (!iso) return "";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  try {
    // "am-ET" renders month names in Amharic in Chrome/Node with full ICU.
    return new Intl.DateTimeFormat(lang === "am" ? "am-ET" : "en-US", {
      timeZone: "Africa/Addis_Ababa",
      ...opts,
    }).format(d);
  } catch {
    return d.toDateString();
  }
}

export function timeAgo(iso: string | Date, lang: "en" | "am" = "en", now = Date.now()): string {
  const t = (typeof iso === "string" ? new Date(iso) : iso).getTime();
  const s = Math.max(0, Math.round((now - t) / 1000));
  const units: [number, string, string][] = [
    [60, "second", "ሰከንድ"],
    [60, "minute", "ደቂቃ"],
    [24, "hour", "ሰዓት"],
    [30, "day", "ቀን"],
    [12, "month", "ወር"],
    [Number.POSITIVE_INFINITY, "year", "ዓመት"],
  ];
  let v = s;
  for (const [step, en, am] of units) {
    if (v < step) {
      if (en === "second" && v < 45) return lang === "am" ? "አሁን" : "just now";
      const n = Math.max(1, Math.round(v));
      return lang === "am" ? `ከ${n} ${am} በፊት` : `${n} ${en}${n === 1 ? "" : "s"} ago`;
    }
    v = v / step;
  }
  return "";
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

/** Only http(s)/mailto/relative URLs may ever reach an href. */
export function safeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const u = url.trim();
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  try {
    const parsed = new URL(u);
    return ["http:", "https:", "mailto:"].includes(parsed.protocol) ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => Array.from(w)[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?"
  );
}
