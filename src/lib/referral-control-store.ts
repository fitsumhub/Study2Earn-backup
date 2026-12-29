/**
 * Admin control plane for the referral program. Referrals are credited
 * automatically (no approval queue); the admin decides who may refer, how
 * much XP is paid, whether the leaderboard is public, and can hand out
 * rank rewards or one-off bonuses. These settings live in the admin's browser until published;
 * the referrals themselves are recorded by the server.
 */

export type ReferralRankReward = { id: string; rank: number; label: string; xp: number };

export type ReferralControl = {
  enabled: boolean;
  /** "everyone" = all students except blocked; "selected" = only allowedUserIds. */
  mode: "everyone" | "selected";
  allowedUserIds: string[];
  blockedUserIds: string[];
  referrerXp: number;
  friendBonusXp: number;
  leaderboardVisible: boolean;
  rankRewards: ReferralRankReward[];
  /** Global "stop counting": referrals are still logged but earn nothing and don't rank. */
  countingPaused: boolean;
  /** Students whose referrals are logged but not counted. */
  stoppedCountUserIds: string[];
  /** Max counted referrals per student (0 = unlimited). Extra ones are logged uncounted. */
  maxPerUser: number;
  /** Optional campaign window, "YYYY-MM-DD" ("" = open-ended). Outside it referrals aren't counted. */
  campaignStart: string;
  campaignEnd: string;
};

export type ReferralLedgerEntry = {
  id: string;
  referrerId: string;
  referrerName: string;
  referredId: string;
  referredName: string;
  university: string;
  ts: number;
  /** XP actually credited (0 when not counted). */
  xp: number;
  /** Whether this referral counts toward XP, tiers and the leaderboard. */
  counted: boolean;
  /** Why it isn't counted (automatic rule or admin action). */
  reason?: string;
  referredEmail?: string;
  referrerCode?: string;
  /** Private admin note. */
  note?: string;
};

export type ReferralAward = {
  id: string;
  userId: string;
  userName: string;
  xp: number;
  reason: string;
  ts: number;
};

export const DEFAULT_REFERRAL_CONTROL: ReferralControl = {
  enabled: true,
  mode: "everyone",
  allowedUserIds: [],
  blockedUserIds: [],
  referrerXp: 100,
  friendBonusXp: 50,
  leaderboardVisible: true,
  rankRewards: [
    { id: "rr-1", rank: 1, label: "Top referrer", xp: 1000 },
    { id: "rr-2", rank: 2, label: "Runner-up", xp: 500 },
    { id: "rr-3", rank: 3, label: "Third place", xp: 250 },
  ],
  countingPaused: false,
  stoppedCountUserIds: [],
  maxPerUser: 0,
  campaignStart: "",
  campaignEnd: "",
};

const CONTROL_KEY = "study2earn-referral-control";
export const REFERRAL_CONTROL_EVENT = "referral-control-change";

function readJson<T>(key: string, fallback: T): { raw: string | null; value: T } {
  if (typeof window === "undefined") return { raw: null, value: fallback };
  try {
    const raw = localStorage.getItem(key);
    return { raw, value: raw ? (JSON.parse(raw) as T) : fallback };
  } catch {
    return { raw: null, value: fallback };
  }
}

function emit() {
  window.dispatchEvent(new Event(REFERRAL_CONTROL_EVENT));
}

export function subscribeReferralControl(cb: () => void) {
  window.addEventListener(REFERRAL_CONTROL_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(REFERRAL_CONTROL_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

// ── Control ────────────────────────────────────────────────────────────
export function readReferralControl(): ReferralControl {
  const { value } = readJson<Partial<ReferralControl>>(CONTROL_KEY, {});
  return {
    ...DEFAULT_REFERRAL_CONTROL,
    ...value,
    allowedUserIds: Array.isArray(value.allowedUserIds) ? value.allowedUserIds : [],
    blockedUserIds: Array.isArray(value.blockedUserIds) ? value.blockedUserIds : [],
    stoppedCountUserIds: Array.isArray(value.stoppedCountUserIds) ? value.stoppedCountUserIds : [],
    rankRewards: Array.isArray(value.rankRewards)
      ? value.rankRewards
      : DEFAULT_REFERRAL_CONTROL.rankRewards,
  };
}

export function writeReferralControl(next: ReferralControl) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CONTROL_KEY, JSON.stringify(next));
  emit();
}

export function patchReferralControl(patch: Partial<ReferralControl>) {
  writeReferralControl({ ...readReferralControl(), ...patch });
}

/** Whether this user may share a code / earn from referrals right now. */
export function canUserRefer(userId: string, control = readReferralControl()): boolean {
  if (!control.enabled) return false;
  if (control.blockedUserIds.includes(userId)) return false;
  if (control.mode === "selected") return control.allowedUserIds.includes(userId);
  return true;
}

export function setUserReferralAccess(userId: string, allowed: boolean) {
  const c = readReferralControl();
  const drop = (xs: string[]) => xs.filter((id) => id !== userId);
  if (c.mode === "selected") {
    writeReferralControl({
      ...c,
      allowedUserIds: allowed ? [...drop(c.allowedUserIds), userId] : drop(c.allowedUserIds),
      blockedUserIds: drop(c.blockedUserIds),
    });
  } else {
    writeReferralControl({
      ...c,
      blockedUserIds: allowed ? drop(c.blockedUserIds) : [...drop(c.blockedUserIds), userId],
    });
  }
}

export function setUserCountingStopped(userId: string, stopped: boolean) {
  const c = readReferralControl();
  const rest = c.stoppedCountUserIds.filter((id) => id !== userId);
  writeReferralControl({ ...c, stoppedCountUserIds: stopped ? [...rest, userId] : rest });
}

/** Decides whether a brand-new referral should count, and if not, why. */
export function evaluateReferralCounting(
  referrerId: string,
  referredEmail: string | undefined,
  referredId: string,
  control = readReferralControl(),
  ledger: ReferralLedgerEntry[] = [],
  now = Date.now(),
): { counted: boolean; reason?: string } {
  if (control.countingPaused) return { counted: false, reason: "Counting is paused for everyone" };
  if (control.stoppedCountUserIds.includes(referrerId))
    return { counted: false, reason: "Counting stopped for this referrer" };
  const day = (s: string, end: boolean) => {
    const trimmed = s.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return NaN;
    return new Date(`${trimmed}T${end ? "23:59:59.999" : "00:00:00.000"}+03:00`).getTime();
  };
  const start = day(control.campaignStart, false);
  const end = day(control.campaignEnd, true);
  if (Number.isFinite(start) && now < start)
    return { counted: false, reason: "Before campaign start date" };
  if (Number.isFinite(end) && now > end)
    return { counted: false, reason: "After campaign end date" };
  const email = referredEmail?.trim().toLowerCase();
  if (
    ledger.some(
      (e) =>
        e.referredId === referredId ||
        (email && e.referredEmail && e.referredEmail.toLowerCase() === email),
    )
  )
    return { counted: false, reason: "Duplicate — this person was already referred" };
  if (control.maxPerUser > 0) {
    const mine = ledger.filter((e) => e.referrerId === referrerId && e.counted).length;
    if (mine >= control.maxPerUser)
      return { counted: false, reason: `Referral cap reached (${control.maxPerUser})` };
  }
  return { counted: true };
}

// ── Leaderboard ───────────────────────────────────────────────────────
export type ReferralPeriod = "week" | "month" | "all";

export type ReferralLeaderRow = {
  userId: string;
  name: string;
  count: number;
  xp: number;
  rank: number;
};

export function computeReferralLeaderboard(
  ledger: ReferralLedgerEntry[],
  period: ReferralPeriod,
  now = Date.now(),
): ReferralLeaderRow[] {
  const horizon = period === "week" ? 7 : period === "month" ? 30 : Infinity;
  const cutoff = horizon === Infinity ? 0 : now - horizon * 24 * 60 * 60 * 1000;
  const map = new Map<string, Omit<ReferralLeaderRow, "rank">>();
  for (const e of ledger) {
    if (e.ts < cutoff || !e.counted) continue;
    const row = map.get(e.referrerId) ?? {
      userId: e.referrerId,
      name: e.referrerName,
      count: 0,
      xp: 0,
    };
    row.count += 1;
    row.xp += e.xp;
    map.set(e.referrerId, row);
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || b.xp - a.xp || a.name.localeCompare(b.name))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
