import { useEffect, useRef } from "react";

import { usePlatformSession } from "@/hooks/use-platform-session";
import {
  SERVER_SESSION_EVENT,
  endMirroredSession,
  mirrorToLegacy,
  wasMirrored,
} from "@/lib/platform/legacy-bridge";

/**
 * Renders nothing. Keeps the header's browser-side session in step with the real (server) one:
 * sign in with either and you're signed in everywhere; sign out of a mirrored session and the
 * browser copy goes too.
 */
export function SessionBridge() {
  const { user, loading, refresh } = usePlatformSession();
  const hadUser = useRef(false);

  // A browser sign-in/out elsewhere in the app may have opened/closed the server session.
  useEffect(() => {
    const on = () => void refresh();
    window.addEventListener(SERVER_SESSION_EVENT, on);
    return () => window.removeEventListener(SERVER_SESSION_EVENT, on);
  }, [refresh]);

  useEffect(() => {
    if (loading) return;
    if (user) {
      hadUser.current = true;
      mirrorToLegacy(user);
    } else if (hadUser.current || wasMirrored()) {
      // The server session ended (sign-out, expiry, suspension): don't leave a ghost session behind.
      hadUser.current = false;
      if (wasMirrored()) endMirroredSession();
    }
  }, [user, loading]);

  return null;
}
