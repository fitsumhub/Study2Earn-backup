import { useNavigate, useRouter } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";

import { PageLoader } from "@/components/page-loader";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useAuth } from "@/hooks/use-auth";

// Loaded only for staff: every student page uses this file too.
const StaffTwoStep = lazy(() =>
  import("@/components/admin/staff-two-step").then((m) => ({ default: m.StaffTwoStep })),
);

export function RequireAuthClient({
  redirectTo,
  requireAdmin,
  loginPath = "/login",
  children,
}: {
  redirectTo: string;
  /** When true, non-admin (but logged-in) users are bounced to "/" instead of seeing children. */
  requireAdmin?: boolean;
  /**
   * The login page to redirect unauthenticated visitors to.
   * Defaults to "/login" (student login). Pass "/admin/login" for the admin console.
   */
  loginPath?: string;
  children: ReactNode;
}) {
  const { loggedIn } = useAuth();
  const admin = useAdminAccess();
  const navigate = useNavigate();
  const router = useRouter();

  // Auth is client-only (localStorage), so the server — and the first client
  // render, which must match the server markup — always sees "logged out".
  // Wait for that hydration render to settle before trusting `loggedIn`,
  // otherwise a logged-in user gets redirected off the stale first read.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const ready = hydrated && (!requireAdmin || admin.ready);
  const secondStep = requireAdmin && hydrated ? admin.mfa : null;
  const authorized = requireAdmin ? admin.allowed : loggedIn;

  // Send a blocked visitor away once. A page may pass its current address as `redirectTo`, which
  // already reads "/login?…" while the navigation is under way; redirecting again would nest it.
  const sent = useRef(false);

  useEffect(() => {
    if (!ready || authorized || secondStep) {
      sent.current = false;
      return;
    }
    if (sent.current) return;
    sent.current = true;
    if (requireAdmin) {
      // A signed-in student goes home; anyone signed out goes to the admin sign-in.
      void navigate(
        admin.signedIn
          ? { to: "/" }
          : { to: "/admin/login", search: { redirect: router.state.location.href } },
      );
    } else {
      void navigate(
        loginPath === "/admin/login"
          ? { to: "/admin/login", search: { redirect: redirectTo } }
          : { to: "/login", search: { redirect: redirectTo, ref: undefined } },
      );
    }
  }, [
    ready,
    authorized,
    secondStep,
    admin.signedIn,
    requireAdmin,
    navigate,
    router,
    redirectTo,
    loginPath,
  ]);

  if (secondStep) {
    return (
      <Suspense fallback={<PageLoader fullScreen label="Checking your session…" />}>
        <StaffTwoStep role={secondStep.role} enrolled={secondStep.enrolled} />
      </Suspense>
    );
  }
  if (!ready || !authorized) {
    // Full height keeps the footer below the screen, so it does not jump when the page appears.
    return <PageLoader fullScreen label="Checking your session…" />;
  }

  return children;
}
