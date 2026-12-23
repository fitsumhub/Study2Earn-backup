import { usePlatformSession } from "@/hooks/use-platform-session";
import { useHydrated } from "@tanstack/react-router";

/**
 * Who may open the admin console: the role on the server session, nothing else. The browser's own
 * account record can be edited by anyone. (Every admin server function checks the role again.)
 */
export function useAdminAccess(): { ready: boolean; allowed: boolean; signedIn: boolean } {
  const platform = usePlatformSession();
  // The server render knows nobody, so wait for hydration to settle.
  const hydrated = useHydrated();
  const role = platform.user?.role;
  return {
    ready: hydrated && !platform.loading,
    allowed: role === "admin" || role === "editor",
    signedIn: !!platform.user,
  };
}
