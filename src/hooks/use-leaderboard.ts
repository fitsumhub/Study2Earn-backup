/** The leaderboard as the server ranks it. Only signed-in students can see it. */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useServerUser } from "@/hooks/use-server-account";
import { unwrap } from "@/lib/api/client";
import { leaderboardFn, universityBoardFn } from "@/lib/api/leaderboard.functions";
import type { LeaderboardCadence } from "@/lib/leaderboard-period";
import {
  toLeaderboardRow,
  type LeaderboardStudent,
  type UniversityRanking,
} from "@/lib/leaderboard-store";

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
  const universities: UniversityRanking[] = data?.universities ?? [];
  return {
    students,
    me: data?.me ? toLeaderboardRow(data.me) : null,
    universities,
    loading: loading || (!!user && query.isPending),
    failed: !!user && query.isError,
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
  };
}
