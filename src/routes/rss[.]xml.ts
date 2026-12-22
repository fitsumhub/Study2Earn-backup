import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** RSS 2.0 feed of the newest published articles. */
export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { siteUrl } = await import("../server/env.server");
        const { rssXml } = await import("../server/services/feeds.server");
        try {
          return new Response(await rssXml(siteUrl(request)), {
            headers: {
              "Content-Type": "application/rss+xml; charset=utf-8",
              "Cache-Control": "public, max-age=900",
            },
          });
        } catch (e) {
          console.error("[rss]", e);
          return new Response("Feed temporarily unavailable", {
            status: 503,
            headers: { "Retry-After": "300" },
          });
        }
      },
    },
  },
});
