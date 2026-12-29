import type { ExamAttemptRecord } from "@/hooks/use-exam-progress";
import type { RedemptionRecord } from "@/lib/redemption-store";
import type { ReadingTimeRecord } from "@/lib/reading-time-store";

export type AnalyticsRange = "today" | "7d" | "30d" | "all";

type Bucket = { label: string; start: number; end: number; days: string[] };

const DAY = 24 * 60 * 60 * 1000;
/** The calendar date shown for a moment, as the database writes days: YYYY-MM-DD. */
const dayKey = (ms: number) => {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function startOfDay(ms: number) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Time buckets for a range: 7 days, 4 weeks, or 6 months (oldest → newest). */
export function buildBuckets(range: AnalyticsRange, now = Date.now()): Bucket[] {
  const today = startOfDay(now);
  const mk = (label: string, start: number, end: number): Bucket => {
    const days: string[] = [];
    for (let t = start; t < end; t += DAY) days.push(dayKey(t));
    return { label, start, end, days };
  };
  if (range === "30d") {
    return Array.from({ length: 4 }, (_, i) => {
      const end = today + DAY - (3 - i) * 7 * DAY;
      return mk(`Wk ${i + 1}`, end - 7 * DAY, end);
    });
  }
  if (range === "all") {
    const d = new Date(today);
    return Array.from({ length: 6 }, (_, i) => {
      const s = new Date(d.getFullYear(), d.getMonth() - (5 - i), 1).getTime();
      const e = new Date(d.getFullYear(), d.getMonth() - (5 - i) + 1, 1).getTime();
      return mk(new Date(s).toLocaleDateString("en-US", { month: "short" }), s, e);
    });
  }
  return Array.from({ length: 7 }, (_, i) => {
    const s = today - (6 - i) * DAY;
    return mk(new Date(s).toLocaleDateString("en-US", { weekday: "short" }), s, s + DAY);
  });
}

const inBucket = (ts: number, b: Bucket) => Number.isFinite(ts) && ts >= b.start && ts < b.end;

export function computeAnalytics(
  range: AnalyticsRange,
  attempts: ExamAttemptRecord[],
  redemptions: RedemptionRecord[],
  reading: Record<string, ReadingTimeRecord>,
) {
  const buckets = buildBuckets(range);
  const readers = Object.values(reading);

  const rows = buckets.map((b) => {
    const att = attempts.filter((a) => inBucket(Date.parse(a.date), b));
    const red = redemptions.filter((r) => inBucket(Date.parse(r.redeemedAt), b));
    let seconds = 0;
    let active = 0;
    for (const r of readers) {
      const secs = b.days.reduce((s, d) => s + (r.dailySeconds?.[d] ?? 0), 0);
      if (secs > 0) active += 1;
      seconds += secs;
    }
    return {
      label: b.label,
      exams: att.length,
      active,
      hours: Math.round((seconds / 3600) * 10) / 10,
      issued: att.reduce((s, a) => s + (a.xp || 0), 0),
      redeemed: red.reduce((s, r) => s + (r.xp || 0), 0),
      scoreSum: att.reduce((s, a) => s + a.score, 0),
      passed: att.filter((a) => a.passed).length,
    };
  });

  const first = buckets[0]?.start ?? 0;
  const windowAttempts = attempts.filter((a) => Date.parse(a.date) >= first);
  const prevSpan = (buckets[buckets.length - 1]?.end ?? first) - first;
  const prevAttempts = attempts.filter((a) => {
    const t = Date.parse(a.date);
    return t >= first - prevSpan && t < first;
  });
  const avg = (xs: ExamAttemptRecord[]) =>
    xs.length ? Math.round(xs.reduce((s, a) => s + a.score, 0) / xs.length) : null;
  const passRate = (xs: ExamAttemptRecord[]) =>
    xs.length >= 20 ? Math.round((xs.filter((a) => a.passed).length / xs.length) * 100) : null;

  // Study streak: consecutive reading days ending today (or yesterday), averaged across readers.
  const streaks = readers
    .map((r) => {
      const days = new Set(r.activeDays ?? Object.keys(r.dailySeconds ?? {}));
      let t = startOfDay(Date.now());
      if (!days.has(dayKey(t))) t -= DAY;
      let n = 0;
      while (days.has(dayKey(t))) {
        n += 1;
        t -= DAY;
      }
      return n;
    })
    .filter((n) => n > 0);

  const bySubject = new Map<string, number>();
  for (const a of windowAttempts) {
    bySubject.set(a.courseName, (bySubject.get(a.courseName) ?? 0) + 1);
  }

  return {
    rows,
    totalHours: Math.round(rows.reduce((s, r) => s + r.hours, 0) * 10) / 10,
    passRate: passRate(windowAttempts),
    prevPassRate: passRate(prevAttempts),
    avgScore: avg(windowAttempts),
    attemptCount: windowAttempts.length,
    prevAttemptCount: prevAttempts.length,
    avgStreak: streaks.length
      ? Math.round((streaks.reduce((s, n) => s + n, 0) / streaks.length) * 10) / 10
      : 0,
    subjects: [...bySubject.entries()]
      .map(([subject, count]) => ({ subject, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}

export function deltaLabel(cur: number | null, prev: number | null, suffix = "%"): string {
  if (cur === null) return "No data";
  if (prev === null || prev === 0) return "New this period";
  const d = Math.round(((cur - prev) / prev) * 100);
  return `${d >= 0 ? "+" : ""}${d}${suffix} vs prev`;
}
