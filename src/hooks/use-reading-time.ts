/**
 * Reading time as the server counted it. Only verified minutes earn XP, so this, not anything kept
 * in the browser, is what the screens show.
 */
import { useQuery } from "@tanstack/react-query";

import { useServerUser } from "@/hooks/use-server-account";
import { unwrap } from "@/lib/api/client";
import { readingSummaryFn } from "@/lib/api/money.functions";
import { RULES } from "@/lib/business-rules";
import { formatReadingDuration } from "@/lib/reading-time-data";
import { readingDayKey } from "@/lib/reading-time-store";

export const READING_KEY = ["platform", "reading"] as const;

const BLOCK_SECONDS = RULES.readingBlockMinutes * 60;

export function useReadingTime() {
  const { user } = useServerUser();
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
  const intoBlock = totalSeconds % BLOCK_SECONDS;

  return {
    totalSeconds,
    /** Verified reading seconds today (0 until today's first reading session). */
    todaySeconds: data?.days.find((d) => d.day === readingDayKey())?.seconds ?? 0,
    streakDays: data?.days.length ?? 0,
    /** 0–100 toward the next XP award. */
    progressPercent: Math.round((intoBlock / BLOCK_SECONDS) * 100),
    minutesToNextXp: Math.ceil((BLOCK_SECONDS - intoBlock) / 60),
    xpEarned: Math.floor(totalSeconds / BLOCK_SECONDS) * RULES.readingXpPerBlock,
    xpPerBlock: RULES.readingXpPerBlock,
    blockMinutes: RULES.readingBlockMinutes,
    formatted: formatReadingDuration(totalSeconds),
    loggedIn: !!userId,
  };
}
