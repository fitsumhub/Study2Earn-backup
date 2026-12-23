export type StudyTrack = "natural" | "social";

export const STUDY_TRACK_LABELS: Record<StudyTrack, string> = {
  natural: "Natural Science",
  social: "Social Science",
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  university: string;
  department?: string;
  bio?: string;
  xp: number;
  studyTrack?: StudyTrack;
  role?: "admin" | "developer" | "student";
  /** Either a `local:<id>` pointer into the media store, or a direct URL. */
  avatarUrl?: string;
  authProvider?: "email" | "google";
  googleId?: string;
};

export type AuthSession = {
  loggedIn: boolean;
  user: AuthUser | null;
};

/** A browser record's role only changes what is shown. Every staff action is checked on the server. */
export function isAdminUser(user: AuthUser | null | undefined) {
  return user?.role === "admin" || user?.role === "developer";
}

export function isDeveloperUser(user: AuthUser | null | undefined) {
  return user?.role === "developer";
}

export const defaultSession: AuthSession = {
  loggedIn: false,
  user: null,
};

export const PROTECTED_ROUTES = ["/rewards", "/leaderboard"] as const;

export function isProtectedRoute(path: string) {
  return PROTECTED_ROUTES.some((route) => path === route || path.startsWith(`${route}/`));
}
