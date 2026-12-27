/** Keeps this browser on the published copy of admin-managed content. */
import { useEffect } from "react";

import { usePlatformSession } from "@/hooks/use-platform-session";
import { pull } from "@/lib/publish-client";

export function PublishSync() {
  const { loading, can } = usePlatformSession();
  const editor =
    can("settings.manage") || can("academics.manage") || can("payments.manage");

  useEffect(() => {
    if (loading) return;
    let last = 0;
    const load = () => {
      if (Date.now() - last < 30_000) return;
      last = Date.now();
      // Offline or server restarting: keep what is here and try again on the next focus.
      void pull(editor).catch(() => (last = 0));
    };
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [loading, editor]);

  return null;
}
