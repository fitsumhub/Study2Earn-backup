import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";

import { getSessionFn, loginFn, logoutFn, registerFn } from "@/lib/api/auth.functions";
import { unwrap } from "@/lib/api/client";
import { isStaffRole, roleCan, type Permission, type SessionUser } from "@/lib/platform/constants";
import { SERVER_SESSION_EVENT } from "@/lib/platform/legacy-bridge";

/**
 * The signed-in member of the real (server-side) account system that powers the blog, the
 * past-exam archive, comments, bookmarks and the CMS. The session lives in an HttpOnly cookie; the
 * browser only ever sees the public profile returned here.
 */
export const SESSION_KEY = ["platform", "session"] as const;

export function usePlatformSession() {
  const qc = useQueryClient();
  const router = useRouter();

  const query = useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => (await unwrap(getSessionFn())).user,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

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
    await afterChange(null);
  }, [afterChange]);

  const can = useCallback((perm: Permission) => roleCan(user?.role, perm), [user?.role]);

  return {
    user,
    /** True until the first answer arrives (so pages don't flash a "sign in" prompt). */
    loading: !hydrated || query.isPending,
    isStaff: isStaffRole(user?.role),
    can,
    signIn,
    signUp,
    signOut,
    refresh: () => qc.invalidateQueries({ queryKey: SESSION_KEY }),
  };
}
