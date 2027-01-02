/**
 * Reading time as the server counted it. Only verified minutes earn XP, so this, not anything kept
 * in the browser, is what the screens show.
 */
import { useQuery } from "@tanstack/react-query";

import { useRewardsControl } from "@/hooks/use-rewards-control";
import { useServerUser } from "@/hooks/use-server-account";
import { unwrap } from "@/lib/api/client";
import { readingSummaryFn } from "@/lib/api/money.functions";
import { formatReadingDuration } from "@/lib/reading-time-data";
import { readingDayKey } from "@/lib/reading-time-store";

export const READING_KEY = ["platform", "reading"] as const;

export function useReadingTime() {
  const { user } = useServerUser();
  const { config: rewardsControl } = useRewardsControl();
  const userId = user?.id;
  const query = useQuery({
    queryKey: [...READING_KEY, userId ?? "nobody"],
    queryFn: () => unwrap(readingSummaryFn()),
    enabled: !!userId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  const data = userId ? query.data : undefined;
  const totalSeconds = data?.totalSeconds ?? 0;
  const xpPerBlock =
    typeof data?.xpPerBlock === "number" ? data.xpPerBlock : rewardsControl.readingXpPerBlock;
  const blockMinutes = Math.max(
    1,
    typeof data?.blockMinutes === "number" ? data.blockMinutes : rewardsControl.readingBlockMinutes,
  );
  const blockSeconds = blockMinutes * 60;
  const intoBlock = totalSeconds % blockSeconds;

  return {
    totalSeconds,
    /** Verified reading seconds today (0 until today's first reading session). */
    todaySeconds: data?.days.find((d) => d.day === readingDayKey())?.seconds ?? 0,
    streakDays: data?.days.length ?? 0,
    /** 0–100 toward the next XP award. */
    progressPercent: Math.round((intoBlock / blockSeconds) * 100),
    minutesToNextXp: Math.ceil((blockSeconds - intoBlock) / 60),
    xpEarned: Math.floor(totalSeconds / blockSeconds) * xpPerBlock,
    xpPerBlock,
    blockMinutes,
    formatted: formatReadingDuration(totalSeconds),
    loggedIn: !!userId,
  };
}
