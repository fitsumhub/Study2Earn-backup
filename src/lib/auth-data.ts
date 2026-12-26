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
  role?:
    | "superadmin"
    | "admin"
    | "editor"
    | "content_manager"
    | "payment_manager"
    | "author"
    | "contributor"
    | "developer"
    | "student";
  /** Either a `local:<id>` pointer into the media store, or a direct URL. */
  avatarUrl?: string;
};

export type AuthSession = {
  loggedIn: boolean;
  user: AuthUser | null;
};

/** A browser record's role only changes what is shown. Every staff action is checked on the server. */
export function isAdminUser(user: AuthUser | null | undefined) {
  return user?.role === "superadmin" || user?.role === "admin" || user?.role === "developer";
}

/** True for roles that can open the /admin console (each gated to its own sections). */
export function isStaffUser(user: AuthUser | null | undefined) {
  return (
    user?.role === "superadmin" ||
    user?.role === "admin" ||
    user?.role === "developer" ||
    user?.role === "editor" ||
    user?.role === "content_manager" ||
    user?.role === "payment_manager" ||
    user?.role === "author"
  );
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
