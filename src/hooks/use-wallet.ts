/**
 * The XP wallet. Every figure is read from the server's ledger; the browser only displays it.
 * `examStats` (attempts, accuracy, time) is this device's study history and pays nothing.
 */
import { useMemo } from "react";

import { useIsLiveExam } from "@/hooks/use-exam-access";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useServerWallet } from "@/hooks/use-server-account";

export function useWallet() {
  const { wallet, signedIn, loading } = useServerWallet();
  const { getOverallStats } = useExamProgress();
  const isLive = useIsLiveExam();

  return useMemo(
    () => ({
      balance: Math.max(0, wallet?.balance ?? 0),
      lifetimeEarned: wallet?.lifetimeEarned ?? 0,
      baseXp: wallet?.bonusXp ?? 0,
      examXp: wallet?.examXp ?? 0,
      referralXp: wallet?.referralXp ?? 0,
      libraryXp: wallet?.readingXp ?? 0,
      redeemedXp: wallet?.redeemedXp ?? 0,
      /** Held by withdrawals still being processed; already taken off the balance. */
      pendingXp: wallet?.pendingXp ?? 0,
      redemptionCount: wallet?.redemptionCount ?? 0,
      entries: wallet?.entries ?? [],
      examStats: getOverallStats(isLive),
      signedIn,
      loading,
    }),
    [wallet, signedIn, loading, getOverallStats, isLive],
  );
}
