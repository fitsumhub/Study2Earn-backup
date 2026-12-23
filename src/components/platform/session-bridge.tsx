import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";

import { SESSION_KEY, usePlatformSession } from "@/hooks/use-platform-session";
import { getSessionFn } from "@/lib/api/auth.functions";
import { readAuth, scrubStoredSecrets, subscribeAuth } from "@/lib/auth-store";
import {
  SERVER_SESSION_EVENT,
  endMirroredSession,
  mirrorToLegacy,
} from "@/lib/platform/legacy-bridge";
import { SESSION_EXPIRED_EVENT, expiredLoginTarget } from "@/lib/platform/session-expiry";

/**
 * Renders nothing. The server session is the only way to be signed in; this keeps the header's
 * browser-side copy in step with it, and sends someone whose session ended back to sign in.
 */
export function SessionBridge() {
  const { user, checked, refresh } = usePlatformSession();
  const router = useRouter();
  const qc = useQueryClient();
  const checking = useRef(false);

  // Older builds kept passwords and XP in the browser. Remove them.
  useEffect(() => scrubStoredSecrets(), []);

  // A browser sign-in/out elsewhere in the app (or another tab) may have changed the server session.
  useEffect(() => {
    const on = () => void refresh();
    window.addEventListener(SERVER_SESSION_EVENT, on);
    const stop = subscribeAuth(() => {
      if (readAuth().loggedIn) void refresh();
    });
    return () => {
      window.removeEventListener(SERVER_SESSION_EVENT, on);
      stop();
    };
  }, [refresh]);

  /** The page says someone is signed in: ask the server, and if it disagrees, start over. */
  const confirmExpired = useCallback(async () => {
    if (checking.current || !readAuth().loggedIn) return;
    checking.current = true;
    try {
      // An unanswered or failed check changes nothing (offline must not sign anyone out).
      const answer = await getSessionFn().catch(() => null);
      if (!answer?.ok || answer.data.user || !readAuth().loggedIn) return;
      endMirroredSession();
      qc.setQueryData(SESSION_KEY, null);
      const { pathname, href } = router.state.location;
      const target = expiredLoginTarget(pathname, href);
      if (!target) return;
      void router.navigate(
        target.to === "/admin/login"
          ? { to: "/admin/login", search: { redirect: target.redirect } }
          : { to: "/login", search: { redirect: target.redirect, ref: undefined } },
      );
    } finally {
      checking.current = false;
    }
  }, [qc, router]);

  useEffect(() => {
    const on = () => void confirmExpired();
    window.addEventListener(SESSION_EXPIRED_EVENT, on);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, on);
  }, [confirmExpired]);

  useEffect(() => {
    if (!checked) return;
    if (user) mirrorToLegacy(user);
    // Signed out, expired or suspended: don't leave a ghost session behind.
    else void confirmExpired();
  }, [user, checked, confirmExpired]);

  return null;
}
