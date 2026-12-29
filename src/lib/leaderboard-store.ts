/** Leaderboard row shapes the pages render. The rankings themselves come from the server. */

export type LeaderboardStudent = {
  id: string;
  rank: number;
  name: string;
  uni: string;
  /** Reading time the server counted, e.g. "3h 20m" or "<1m". */
  hours: string;
  xp: number;
  avatarUrl?: string;
  department?: string;
  isYou?: boolean;
};

export type UniversityStudent = LeaderboardStudent;

export type UniversityRanking = {
  rank: number;
  name: string;
  city: string;
  students: number;
  totalXp: number;
  avgXp: number;
  topStudent: string;
  isMyUni?: boolean;
};

export function formatStudyTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  if (safe > 0 && safe < 60) return "<1m";
  const minutes = Math.floor(safe / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

export function toLeaderboardRow(s: {
  id: string;
  rank: number;
  name: string;
  university: string;
  department: string;
  avatarUrl: string | null;
  xp: number;
  seconds: number;
  isYou: boolean;
}): LeaderboardStudent {
  return {
    id: s.id,
    rank: s.rank,
    name: s.name,
    uni: s.university,
    hours: formatStudyTime(s.seconds),
    xp: s.xp,
    avatarUrl: s.avatarUrl ?? undefined,
    department: s.department || undefined,
    isYou: s.isYou,
  };
}
