import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";

import { usePlatformSession } from "@/hooks/use-platform-session";
import type { AdminSection } from "@/lib/admin-types";
import { unwrap } from "@/lib/api/client";
import { getRbacPolicyFn } from "@/lib/api/roles.functions";
import { canAccessAdminSection, isConsoleRole } from "@/lib/platform/admin-access";
import { isAdminRole, type Role } from "@/lib/platform/constants";
import type { ToggleableConsoleRole } from "@/lib/platform/role-requests-schemas";

/**
 * Who may open the admin/staff console: the role on the server session plus live Superadmin
 * RBAC ON/OFF console policy. Every server function checks permissions again independently.
 */
export function useAdminAccess(): {
  ready: boolean;
  allowed: boolean;
  signedIn: boolean;
  role: Role | null;
  /** Staff who still owe the second sign-in step; the server treats them as a student. */
  mfa: { role: Role; enrolled: boolean } | null;
  isSuperadmin: boolean;
  isFullAdmin: boolean;
  consolePaused: boolean;
  canAccess: (section: AdminSection) => boolean;
} {
  const platform = usePlatformSession();
  const hydrated = useHydrated();
  const role = platform.user?.role ?? null;
  const isSuper = role === "superadmin";
  const roleInConsole = isConsoleRole(role);

  const policyQuery = useQuery({
    queryKey: ["rbac-policy"],
    queryFn: () => unwrap(getRbacPolicyFn()),
    enabled: hydrated && roleInConsole && !isSuper,
    staleTime: 30_000,
  });

  const consolePaused = Boolean(
    roleInConsole &&
    !isSuper &&
    policyQuery.data?.consoleAccess?.[role as ToggleableConsoleRole] === false,
  );

  return {
    ready: hydrated && !platform.loading && (!roleInConsole || isSuper || !policyQuery.isPending),
    allowed: roleInConsole && !consolePaused,
    signedIn: !!platform.user,
    role,
    mfa: platform.user?.staffMfa ?? null,
    isSuperadmin: isSuper,
    isFullAdmin: isAdminRole(role),
    consolePaused,
    canAccess: (section: AdminSection) => !consolePaused && canAccessAdminSection(role, section),
  };
}
