import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** One part of the sitemap: /sitemaps/pages.xml, articles.xml, exams.xml or topics.xml. */
export const Route = createFileRoute("/sitemaps/$file")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { siteUrl } = await import("../server/env.server");
        const { SITEMAP_PARTS, sitemapPartXml } = await import("../server/services/feeds.server");
        const part = params.file.replace(/\.xml$/, "") as (typeof SITEMAP_PARTS)[number];
        if (!params.file.endsWith(".xml") || !SITEMAP_PARTS.includes(part))
          return new Response("Not found", { status: 404 });
        try {
          return new Response(await sitemapPartXml(part, siteUrl(request)), {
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
