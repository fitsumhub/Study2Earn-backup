import { readRegisteredUsers } from "@/lib/auth-store";
import { generateReferralCode, type ReferralRecord } from "@/lib/referral-data";
import {
  appendReferralAward,
  appendReferralLedger,
  canUserRefer,
  evaluateReferralCounting,
  updateReferralLedgerEntry,
  readReferralControl,
  removeReferralLedgerEntry,
  type ReferralLedgerEntry,
} from "@/lib/referral-control-store";

export type ReferralStore = {
  code: string;
  referrals: ReferralRecord[];
  tierBonusesClaimed: number[];
  /** XP handed out by an admin (rank rewards / manual bonuses). */
  adminBonusXp?: number;
};

const STORAGE_PREFIX = "study2earn-referrals:";
// Maps a referral code to the account that owns it, so a signup can only
// credit a real, existing account — not an arbitrary typed-in string.
const DIRECTORY_KEY = "study2earn-referral-directory";

function emptyStore(): ReferralStore {
  return { code: "", referrals: [], tierBonusesClaimed: [] };
}

function keyFor(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

function readDirectory(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(DIRECTORY_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function registerCode(code: string, userId: string) {
  if (typeof window === "undefined") return;
  const dir = readDirectory();
  dir[code.toUpperCase()] = userId;
  localStorage.setItem(DIRECTORY_KEY, JSON.stringify(dir));
}

function resolveOwnerIdByCode(code: string): string | null {
  return readDirectory()[code.toUpperCase()] ?? null;
}

/** Each account's own code/history — never a shared pool another account can inflate. */
export function readReferralStore(userId: string): ReferralStore {
  if (!userId || typeof window === "undefined") return emptyStore();
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (raw) return JSON.parse(raw) as ReferralStore;
  } catch {
    /* fall through and mint a fresh store below */
  }
  const fresh: ReferralStore = {
    code: generateReferralCode(),
    referrals: [],
    tierBonusesClaimed: [],
  };
  localStorage.setItem(keyFor(userId), JSON.stringify(fresh));
  registerCode(fresh.code, userId);
  return fresh;
}

export function writeReferralStore(userId: string, store: ReferralStore) {
  if (!userId || typeof window === "undefined") return;
  localStorage.setItem(keyFor(userId), JSON.stringify(store));
  window.dispatchEvent(new Event("referral-change"));
}

export function subscribeReferrals(cb: () => void) {
  window.addEventListener("referral-change", cb);
  return () => window.removeEventListener("referral-change", cb);
}

/**
 * Credits a referral automatically (no approval step) to whichever real
 * account owns this code. Returns the new account's signup bonus, or `null`
 * if the code is unknown, self-referral, or the program/referrer is switched
 * off by an admin (in which case no XP is credited anywhere).
 */
export function recordReferralSignup(
  referralCode: string,
  friendName: string,
  friendUniversity: string,
  newAccountId: string,
  friendEmail?: string,
): number | null {
  const code = referralCode.trim().toUpperCase();
  if (!code) return null;

  const ownerId = resolveOwnerIdByCode(code);
  if (!ownerId || ownerId === newAccountId) return null;

  const control = readReferralControl();
  if (!canUserRefer(ownerId, control)) return null;

  const verdict = evaluateReferralCounting(ownerId, friendEmail, newAccountId, control);
  const credited = verdict.counted ? control.referrerXp : 0;
  const owner = readRegisteredUsers().find((u) => u.id === ownerId);
  const store = readReferralStore(ownerId);
  const now = Date.now();
  const id = `ref-${now}`;
  const entry: ReferralRecord = {
    id,
    name: friendName.trim() || "New student",
    university: friendUniversity.trim() || "Unknown university",
    status: verdict.counted ? "completed" : "signed_up",
    xpEarned: credited,
    date: new Date(now).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
  };

  writeReferralStore(ownerId, {
    ...store,
    referrals: [entry, ...store.referrals],
  });

  const ledgerEntry: ReferralLedgerEntry = {
    id,
    referrerId: ownerId,
    referrerName: owner?.name ?? ownerId,
    referredId: newAccountId,
    referredName: entry.name,
    university: entry.university,
    ts: now,
    xp: credited,
    counted: verdict.counted,
    reason: verdict.reason,
    referredEmail: friendEmail?.trim() || undefined,
    referrerCode: code,
  };
  appendReferralLedger(ledgerEntry);

  return verdict.counted ? control.friendBonusXp : null;
}

/** Admin: remove a credited referral and take its XP back from the referrer. */
export function revokeReferral(entry: ReferralLedgerEntry) {
  const store = readReferralStore(entry.referrerId);
  writeReferralStore(entry.referrerId, {
    ...store,
    referrals: store.referrals.filter((r) => r.id !== entry.id),
  });
  removeReferralLedgerEntry(entry.id);
}

/** Admin: hand a user bonus XP (rank reward or manual). Recorded in award history. */
export function grantReferralBonus(userId: string, xp: number, reason: string) {
  if (!userId || !Number.isFinite(xp) || xp === 0) return;
  const user = readRegisteredUsers().find((u) => u.id === userId);
  const store = readReferralStore(userId);
  writeReferralStore(userId, { ...store, adminBonusXp: (store.adminBonusXp ?? 0) + xp });
  appendReferralAward({
    id: `aw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    userName: user?.name ?? userId,
    xp,
    reason,
    ts: Date.now(),
  });
}

/** Admin: stop or resume counting a single referral (adjusts the referrer's XP and tiers). */
export function setReferralCounted(entry: ReferralLedgerEntry, counted: boolean) {
  if (entry.counted === counted) return;
  const xp = counted ? readReferralControl().referrerXp : 0;
  const store = readReferralStore(entry.referrerId);
  writeReferralStore(entry.referrerId, {
    ...store,
    referrals: store.referrals.map((r) =>
      r.id === entry.id ? { ...r, status: counted ? "completed" : "signed_up", xpEarned: xp } : r,
    ),
  });
  updateReferralLedgerEntry(entry.id, {
    counted,
    xp,
    reason: counted ? undefined : "Counting stopped by admin",
  });
}
