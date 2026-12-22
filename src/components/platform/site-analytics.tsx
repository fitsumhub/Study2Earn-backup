import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { UNTRACKED_PATHS, validGa4Id } from "@/lib/platform/site-head";

type Gtag = (...args: unknown[]) => void;

/**
 * Sends a GA4 page_view for the first page and for every client-side navigation (the gtag
 * bootstrap in <head> is configured with send_page_view: false so nothing is counted twice).
 * Renders nothing; does nothing until a measurement ID is set in the studio.
 */
export function SiteAnalytics({ measurementId }: { measurementId: string | null | undefined }) {
  const router = useRouter();
  useEffect(() => {
    const id = validGa4Id(measurementId);
    if (!id) return;
    let last = "";
    const send = () => {
      const gtag = (window as unknown as { gtag?: Gtag }).gtag;
      const path = window.location.pathname + window.location.search;
      if (
        typeof gtag !== "function" ||
        path === last ||
        UNTRACKED_PATHS.some((re) => re.test(window.location.pathname))
      )
        return;
      last = path;
      gtag("event", "page_view", {
        send_to: id,
        page_location: window.location.href,
        page_path: path,
        page_title: document.title,
      });
    };
    // Let the new route's <title> land before reporting it.
    const first = window.setTimeout(send, 300);
    const unsubscribe = router.subscribe("onResolved", () => window.setTimeout(send, 300));
    return () => {
      window.clearTimeout(first);
      unsubscribe();
    };
  }, [measurementId, router]);
  return null;
}
