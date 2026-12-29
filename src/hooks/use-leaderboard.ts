/** The leaderboard as the server ranks it. Only signed-in users can view rankings. */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useServerUser } from "@/hooks/use-server-account";
import { unwrap } from "@/lib/api/client";
import {
  leaderboardFn,
  leaderboardHallOfFameFn,
  universityBoardFn,
} from "@/lib/api/leaderboard.functions";
import {
  DEFAULT_LEADERBOARD_CONFIG,
  toPublicLeaderboardConfig,
  type PublicLeaderboardConfig,
} from "@/lib/leaderboard-config";
import type { LeaderboardCadence } from "@/lib/leaderboard-period";
import {
  toLeaderboardRow,
  type LeaderboardStudent,
  type UniversityRanking,
} from "@/lib/leaderboard-store";

const FALLBACK_PUBLIC_CONFIG: PublicLeaderboardConfig = toPublicLeaderboardConfig(
  DEFAULT_LEADERBOARD_CONFIG,
);

export function useLeaderboard(period: LeaderboardCadence) {
  const { user, loading } = useServerUser();
  const query = useQuery({
    queryKey: ["platform", "leaderboard", period, user?.id ?? "nobody"],
    queryFn: () => unwrap(leaderboardFn({ data: { period } })),
    enabled: !!user,
    staleTime: 60_000,
  });
  const data = user ? query.data : undefined;
  const students: LeaderboardStudent[] = useMemo(
    () => (data?.students ?? []).map(toLeaderboardRow),
    [data],
  );
  const aroundMe: LeaderboardStudent[] = useMemo(
    () => (data?.aroundMe ?? []).map(toLeaderboardRow),
    [data],
  );
  const universities: UniversityRanking[] = data?.universities ?? [];
  const allUniversities: string[] = useMemo(() => {
    const names = new Set<string>(data?.allUniversities ?? []);
    for (const s of data?.students ?? []) {
      if (s.university) names.add(s.university);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [data]);
  return {
    enabled: data?.enabled ?? true,
    config: data?.config ?? FALLBACK_PUBLIC_CONFIG,
    students,
    me: data?.me ? toLeaderboardRow(data.me) : null,
    aroundMe,
    universities,
    allUniversities,
    updatedAt: data?.updatedAt ?? null,
    loading: loading || (!!user && query.isPending),
    fetching: !!user && query.isFetching,
    failed: !!user && query.isError,
    refetch: query.refetch,
  };
}

export function useUniversityBoard(period: LeaderboardCadence, university: string | null) {
  const { user } = useServerUser();
  const query = useQuery({
    queryKey: ["platform", "leaderboard", period, "university", university, user?.id ?? "nobody"],
    queryFn: () => unwrap(universityBoardFn({ data: { period, university: university! } })),
    enabled: !!user && !!university,
    staleTime: 60_000,
  });
  return {
    students: (user && university ? (query.data ?? []) : []).map(toLeaderboardRow),
    loading: !!university && query.isPending,
    failed: !!university && query.isError,
    refetch: query.refetch,
  };
}

export function useHallOfFame(enabled = true) {
  const query = useQuery({
    queryKey: ["platform", "leaderboard-hall-of-fame"],
    queryFn: () => unwrap(leaderboardHallOfFameFn()),
    enabled,
    staleTime: 120_000,
  });
  return {
    snapshots: query.data ?? [],
    loading: enabled && query.isPending,
    failed: enabled && query.isError,
    refetch: query.refetch,
  };
}
