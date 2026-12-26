import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useSyncExternalStore } from "react";

import { getSessionFn, loginFn, logoutFn, registerFn } from "@/lib/api/auth.functions";
import { unwrap } from "@/lib/api/client";
import {
  isStaffRole,
  permissionsVersion,
  roleCan,
  setPermissionOverrides,
  watchPermissions,
  type Permission,
  type SessionUser,
} from "@/lib/platform/constants";
import { SERVER_SESSION_EVENT, endMirroredSession } from "@/lib/platform/legacy-bridge";

/**
 * The signed-in member of the real (server-side) account system that powers the blog, the
 * past-exam archive, comments, bookmarks and the CMS. The session lives in an HttpOnly cookie; the
 * browser only ever sees the public profile returned here.
 */
export const SESSION_KEY = ["platform", "session"] as const;

export const sessionQueryOptions = {
  queryKey: SESSION_KEY,
  queryFn: async () => {
    const session = await unwrap(getSessionFn());
    setPermissionOverrides(session.permissions);
    return session.user;
  },
  staleTime: 5 * 60_000,
  refetchOnWindowFocus: true,
  retry: false,
} as const;

export function usePlatformSession() {
  const qc = useQueryClient();
  const router = useRouter();

  const query = useQuery(sessionQueryOptions);

  // Stay in sync when /login or /admin/login opens or closes the server session via legacy-bridge.
  useEffect(() => {
    const onChanged = () => {
      void qc.invalidateQueries({ queryKey: SESSION_KEY });
    };
    window.addEventListener(SERVER_SESSION_EVENT, onChanged);
    return () => window.removeEventListener(SERVER_SESSION_EVENT, onChanged);
  }, [qc]);
  // The server never knows the session, and a lazily loaded page can hydrate after the header has
  // already fetched it. So the first pass must say "not known yet", exactly as the server did.
  const hydrated = useHydrated();
  const user: SessionUser | null = hydrated ? (query.data ?? null) : null;

  /** Anything that depends on who is looking (bookmarks, drafts, locks) must be re-read. */
  const afterChange = useCallback(
    async (next: SessionUser | null) => {
      qc.setQueryData(SESSION_KEY, next);
      await qc.invalidateQueries({
        queryKey: ["platform"],
        predicate: (q) => q.queryKey[1] !== "session",
      });
      await router.invalidate();
    },
    [qc, router],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { user: u } = await unwrap(loginFn({ data: { email, password } }));
      await afterChange(u);
      return u;
    },
    [afterChange],
  );

  const signUp = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      university?: string | null;
      legacyId?: string | null;
    }) => {
      const { user: u } = await unwrap(registerFn({ data: input }));
      await afterChange(u);
      return u;
    },
    [afterChange],
  );

  const signOut = useCallback(async () => {
    await unwrap(logoutFn());
    // A deliberate sign-out: clear the browser's copy now, so it isn't taken for an expired session.
    endMirroredSession();
    await afterChange(null);
  }, [afterChange]);

  // Redraw when the Permissions Matrix changes, even though the user didn't.
  const matrix = useSyncExternalStore(watchPermissions, permissionsVersion, () => 0);
  const can = useCallback(
    (perm: Permission) => roleCan(user?.role, perm),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.role, matrix],
  );

  return {
    user,
    /** True until the first answer arrives (so pages don't flash a "sign in" prompt). */
    loading: !hydrated || query.isPending,
    /** True once the server has actually answered (not merely failed to). */
    checked: hydrated && query.isSuccess,
    isStaff: isStaffRole(user?.role),
    can,
    signIn,
    signUp,
    signOut,
    refresh: () => qc.invalidateQueries({ queryKey: SESSION_KEY }),
  };
}
