import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/**
 * Sitemap index: points to one sitemap per kind of page (static pages, articles, past exams,
 * topic landing pages), each built from the database — see server/services/feeds.server.ts.
 */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { siteUrl } = await import("../server/env.server");
        const { sitemapIndexXml } = await import("../server/services/feeds.server");
        try {
          return new Response(await sitemapIndexXml(siteUrl(request)), {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=900",
            },
          });
        } catch (e) {
          console.error("[sitemap]", e);
          return new Response("Sitemap temporarily unavailable", {
            status: 503,
            headers: { "Retry-After": "300" },
          });
        }
      },
    },
  },
});
