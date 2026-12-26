import { useEffect } from "react";

const SCRIPT_ID = "study2earn-adsense-loader";
const PUB_RE = /^ca-pub-\d{10,20}$/;

/**
 * Invisible component mounted at the root. Injects (or removes) the Google
 * AdSense loader script site-wide from the server-backed `seo.global.adsensePublisherId`
 * setting stored in Postgres (configured in Admin → Integrations or Studio → SEO).
 */
export function AdSenseLoader({ publisherId }: { publisherId?: string | null }) {
  const cleanId = publisherId?.trim() ?? "";
  const valid = PUB_RE.test(cleanId);

  useEffect(() => {
    const existing = document.getElementById(SCRIPT_ID);
    if (!valid) {
      existing?.remove();
      return;
    }
    if (existing && existing.getAttribute("data-ad-client") === cleanId) return;
    existing?.remove();

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${cleanId}`;
    script.crossOrigin = "anonymous";
    script.setAttribute("data-ad-client", cleanId);
    document.head.appendChild(script);
  }, [cleanId, valid]);

  return null;
}
