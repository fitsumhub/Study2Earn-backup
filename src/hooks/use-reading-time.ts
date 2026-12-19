import { useCallback, useSyncExternalStore } from "react";

import { useAuth } from "@/hooks/use-auth";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { formatReadingDuration } from "@/lib/reading-time-data";
import {
  claimReadingReward,
  readReadingTime,
  readingDayKey,
  subscribeReadingTime,
  type ReadingTimeRecord,
} from "@/lib/reading-time-store";
import { calcReadingRewardXp, calcReadingTargetSeconds } from "@/lib/rewards-control-store";

let cachedUserId = "";
let cachedRecord: ReadingTimeRecord = { totalSeconds: 0, rewardClaimed: false };

function refreshReadingCache(userId: string) {
  cachedUserId = userId;
  cachedRecord = readReadingTime(userId);
}

const serverRecord: ReadingTimeRecord = { totalSeconds: 0, rewardClaimed: false };

export function useReadingTime() {
  const { loggedIn, user } = useAuth();
  const userId = loggedIn && user ? user.id : "";

  const subscribe = useCallback(
    (callback: () => void) => {
      refreshReadingCache(userId);
      return subscribeReadingTime(() => {
        refreshReadingCache(userId);
        callback();
      });
    },
    [userId],
  );

  const getSnapshot = useCallback(() => {
    if (cachedUserId !== userId) refreshReadingCache(userId);
    return cachedRecord;
  }, [userId]);

  const record = useSyncExternalStore(subscribe, getSnapshot, () => serverRecord);

  const { config: rewardsControl } = useRewardsControl();
  const targetSeconds = calcReadingTargetSeconds(rewardsControl);
  const rewardEtb = rewardsControl.readingRewardEtb;
  const rewardXp = calcReadingRewardXp(rewardsControl);

  const totalSeconds = record.totalSeconds;
  const rewardClaimed = record.rewardClaimed;
  const canClaim = loggedIn && !rewardClaimed && totalSeconds >= targetSeconds;

  const claim = useCallback(() => {
    if (!userId) return { ok: false as const, error: "Sign in required" };
    return claimReadingReward(userId);
  }, [userId]);

  const progressPercent =
    targetSeconds > 0 ? Math.min(100, Math.round((totalSeconds / targetSeconds) * 100)) : 0;
  const hoursRemaining = Math.ceil(Math.max(0, targetSeconds - totalSeconds) / 3600);

  return {
    totalSeconds,
    /** Verified reading seconds today (0 until today's first reading session). */
    todaySeconds: record.dailySeconds?.[readingDayKey()] ?? 0,
    rewardClaimed,
    canClaim,
    streakDays: record.activeDays?.length ?? 0,
    progressPercent,
    hoursRemaining,
    formatted: formatReadingDuration(totalSeconds),
    targetFormatted: `${rewardsControl.readingRewardHours}h`,
    targetSeconds,
    rewardEtb,
    rewardXp,
    claimedAt: record.claimedAt,
    claim,
    loggedIn,
  };
}
