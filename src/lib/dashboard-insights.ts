/**
 * Pure, honest values derived for the student dashboard. Everything here is computed
 * from data the stores actually hold; nothing is estimated or padded.
 *
 * Day keys are the same "YYYY-MM-DD" (UTC) keys the reading and exam stores record,
 * so a streak or a daily goal can never disagree with stored data.
 */
import { calcEtbToXp, calcXpToEtb, readRewardsControl } from "@/lib/rewards-control-store";
import type { LeaderboardStudent } from "@/lib/leaderboard-store";
import { readingDayKey } from "@/lib/reading-time-store";
import { type WithdrawalRequest, type WithdrawalStatus } from "@/lib/withdrawal-data";

export const DAILY_READING_GOAL_MINUTES = 15;

/**
 * Consecutive active days ending today. A streak that reached yesterday is still alive
 * until today ends, so it counts back from yesterday when today has no activity yet.
 */
export function calcStreak(
  activeDates: string[],
  now: Date = new Date(),
): { current: number; activeToday: boolean } {
  const days = new Set(activeDates.map((date) => date.slice(0, 10)));
  const today = readingDayKey(now);
  const activeToday = days.has(today);
  let current = activeToday ? 1 : 0;
  const cursor = new Date(`${today}T00:00:00Z`);
  for (;;) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!days.has(readingDayKey(cursor))) break;
    current++;
  }
  return { current, activeToday };
}

/** True only when a mock exam attempt was made today. Reading never counts here. */
export function practicedExamToday(attemptDates: string[], now: Date = new Date()): boolean {
  const today = readingDayKey(now);
  return attemptDates.some((date) => date.slice(0, 10) === today);
}

/** Progress toward today's reading goal, from today's verified reading seconds only. */
export function dailyReadingGoal(
  todaySeconds: number,
  goalMinutes: number = DAILY_READING_GOAL_MINUTES,
): { minutes: number; goalMinutes: number; met: boolean; pct: number } {
  const minutes = Math.floor(Math.max(0, todaySeconds) / 60);
  return {
    minutes,
    goalMinutes,
    met: minutes >= goalMinutes,
    pct: Math.min(100, Math.round((minutes / goalMinutes) * 100)),
  };
}

/** How close a balance is to the minimum cash-out (MIN_WITHDRAWAL_ETB at XP_PER_ETB). */
export function cashoutReadiness(balanceXp: number, cfg = readRewardsControl()) {
  const balance = Math.max(0, balanceXp);
  const minXp = calcEtbToXp(cfg.minWithdrawalEtb, cfg);
  const shortfallXp = Math.max(0, minXp - balance);
  return {
    balanceEtb: calcXpToEtb(balance, cfg),
    minEtb: cfg.minWithdrawalEtb,
    minXp,
    ready: balance >= minXp,
    pct: Math.min(100, Math.round((balance / minXp) * 100)),
    shortfallXp,
    shortfallEtb: Math.ceil(shortfallXp / cfg.xpPerEtb),
  };
}

const PAYOUT_STATUS_LABEL: Record<WithdrawalStatus, string> = {
  pending: "Under review",
  approved: "Approved",
  paid: "Paid",
  rejected: "Rejected",
};

function lastFourDigits(value?: string): string {
  return (value ?? "").replace(/\D/g, "").slice(-4);
}

type PayoutFields = Pick<WithdrawalRequest, "method" | "amountEtb" | "status"> &
  Partial<Pick<WithdrawalRequest, "amountUsdt" | "binanceUid" | "bankName" | "accountNumber">>;

/** A payout request in its own currency and destination, e.g. "8 USDT" to "Binance UID •••1558". */
export function describePayout(request: PayoutFields): {
  amount: string;
  destination: string;
  status: string;
} {
  const status = PAYOUT_STATUS_LABEL[request.status] ?? request.status;
  const etb = `${request.amountEtb.toLocaleString("en-US")} ETB`;

  if (request.method === "usdt") {
    const uid = lastFourDigits(request.binanceUid);
    return {
      amount:
        request.amountUsdt == null
          ? etb
          : `${request.amountUsdt.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT`,
      destination: uid ? `Binance UID •••${uid}` : "Binance account",
      status,
    };
  }

  const bank = request.bankName?.trim();
  const account = lastFourDigits(request.accountNumber);
  const destination =
    bank && account
      ? `${bank} •••${account}`
      : bank || (account ? `Account •••${account}` : "Bank account");
  return { amount: etb, destination, status };
}

export type MistakeNotebookState =
  | { kind: "no-exams" }
  | { kind: "clear" }
  | { kind: "open"; count: number };

/** "clear" is only claimed after at least one exam; before that the notebook is just empty. */
export function mistakeNotebookState(
  unresolvedCount: number,
  attemptCount: number,
): MistakeNotebookState {
  if (unresolvedCount > 0) return { kind: "open", count: unresolvedCount };
  return attemptCount > 0 ? { kind: "clear" } : { kind: "no-exams" };
}

export type RankSummary = {
  rank: number;
  total: number;
  xp: number;
  /** The student directly above, and the XP needed to pass them. Null at #1. */
  next: { name: string; xpToPass: number } | null;
};

/** The student's real place on a board (the row marked isYou), or null if they aren't on it. */
export function rankSummary(board: LeaderboardStudent[]): RankSummary | null {
  const index = board.findIndex((student) => student.isYou);
  if (index < 0) return null;
  const me = board[index];
  const above = index > 0 ? board[index - 1] : null;
  return {
    rank: me.rank,
    total: board.length,
    xp: me.xp,
    next: above ? { name: above.name, xpToPass: Math.max(1, above.xp - me.xp + 1) } : null,
  };
}

/** "Abebe Balcha" -> "Abebe B." — how other students' names are shown. */
export function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

/** Greeting for the student's local time of day. */
export function greetingFor(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
