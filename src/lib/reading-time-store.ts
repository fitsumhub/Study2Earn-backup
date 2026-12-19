import { readAuth, signIn } from "@/lib/auth-store";
import {
  calcReadingRewardXp,
  calcReadingTargetSeconds,
  readRewardsControl,
} from "@/lib/rewards-control-store";

export type ReadingTimeRecord = {
  totalSeconds: number;
  rewardClaimed: boolean;
  claimedAt?: string;
  /** Distinct "YYYY-MM-DD" days with verified reading — feeds the study streak. */
  activeDays?: string[];
  /** Verified reading seconds per day, keyed like activeDays — feeds the daily reading goal. */
  dailySeconds?: Record<string, number>;
};

const MAX_ACTIVE_DAYS = 120;

/** The day reading time is filed under: "YYYY-MM-DD" in UTC, the same key exam attempt dates use. */
export function readingDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function keepRecentDays(daily: Record<string, number>): Record<string, number> {
  const recent = Object.keys(daily).sort().reverse().slice(0, MAX_ACTIVE_DAYS);
  return Object.fromEntries(recent.map((day) => [day, daily[day]]));
}

type ReadingTimeStore = Record<string, ReadingTimeRecord>;

const STORAGE_KEY = "study2earn-reading-time";

function emptyRecord(): ReadingTimeRecord {
  return { totalSeconds: 0, rewardClaimed: false };
}

function readStore(): ReadingTimeStore {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ReadingTimeStore) : {};
  } catch {
    return {};
  }
}

function writeStore(store: ReadingTimeStore) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  window.dispatchEvent(new Event("reading-time-change"));
}

export function subscribeReadingTime(cb: () => void) {
  window.addEventListener("reading-time-change", cb);
  return () => window.removeEventListener("reading-time-change", cb);
}

export function readReadingTime(userId: string): ReadingTimeRecord {
  if (!userId) return emptyRecord();
  return readStore()[userId] ?? emptyRecord();
}

export function addReadingSeconds(userId: string, seconds: number, now: Date = new Date()) {
  if (!userId || seconds <= 0) return;
  const store = readStore();
  const current = store[userId] ?? emptyRecord();
  const today = readingDayKey(now);
  const activeDays = current.activeDays?.includes(today)
    ? current.activeDays
    : [today, ...(current.activeDays ?? [])].slice(0, MAX_ACTIVE_DAYS);
  const dailySeconds = keepRecentDays({
    ...current.dailySeconds,
    [today]: (current.dailySeconds?.[today] ?? 0) + seconds,
  });
  store[userId] = {
    ...current,
    totalSeconds: current.totalSeconds + seconds,
    activeDays,
    dailySeconds,
  };
  writeStore(store);
}

/** Verified reading seconds on one day (0 for days, or records, from before per-day tracking). */
export function getReadingSecondsOn(userId: string, day: string = readingDayKey()): number {
  return readReadingTime(userId).dailySeconds?.[day] ?? 0;
}

/** Distinct days this student has verified reading time on — used for the study streak. */
export function getReadingActiveDays(userId: string): string[] {
  return readReadingTime(userId).activeDays ?? [];
}

/**
 * Claw back already-counted reading time — used by the anti-abuse engine when a
 * student is caught idling with a book open. Never drops below zero.
 */
export function penalizeReadingSeconds(userId: string, seconds: number, now: Date = new Date()) {
  if (!userId || seconds <= 0) return;
  const store = readStore();
  const current = store[userId] ?? emptyRecord();
  const today = readingDayKey(now);
  const todaySeconds = current.dailySeconds?.[today];
  store[userId] = {
    ...current,
    totalSeconds: Math.max(0, current.totalSeconds - seconds),
    dailySeconds:
      todaySeconds === undefined
        ? current.dailySeconds
        : { ...current.dailySeconds, [today]: Math.max(0, todaySeconds - seconds) },
  };
  writeStore(store);
}

export function canClaimReadingReward(userId: string): boolean {
  const record = readReadingTime(userId);
  const targetSeconds = calcReadingTargetSeconds(readRewardsControl());
  return !record.rewardClaimed && record.totalSeconds >= targetSeconds;
}

export function claimReadingReward(userId: string) {
  const record = readReadingTime(userId);
  if (record.rewardClaimed) {
    return { ok: false as const, error: "Reading reward already claimed" };
  }
  const cfg = readRewardsControl();
  const targetSeconds = calcReadingTargetSeconds(cfg);
  const rewardEtb = cfg.readingRewardEtb;
  const rewardXp = calcReadingRewardXp(cfg);

  if (record.totalSeconds < targetSeconds) {
    const hoursLeft = ((targetSeconds - record.totalSeconds) / 3600).toFixed(1);
    return { ok: false as const, error: `${hoursLeft}h of reading still needed` };
  }

  const session = readAuth();
  if (!session.loggedIn || !session.user || session.user.id !== userId) {
    return { ok: false as const, error: "Sign in to claim your reward" };
  }

  const store = readStore();
  store[userId] = {
    ...record,
    rewardClaimed: true,
    claimedAt: new Date().toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
  };
  writeStore(store);

  signIn({ ...session.user, xp: session.user.xp + rewardXp });

  return {
    ok: true as const,
    etb: rewardEtb,
    xp: rewardXp,
  };
}

/** Every student's reading record on this device — used by admin analytics. */
export function readAllReadingTime(): ReadingTimeStore {
  return readStore();
}
