import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** robots.txt: built-in rules plus the extra rules saved in the site settings. */
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { siteUrl } = await import("../server/env.server");
        const { robotsTxt } = await import("../server/services/feeds.server");
        let body: string;
        try {
          body = await robotsTxt(siteUrl(request));
        } catch (e) {
          console.error("[robots]", e);
          body = `User-agent: *\nAllow: /\nDisallow: /cms\nDisallow: /admin\n\nSitemap: ${siteUrl(request)}/sitemap.xml\n`;
        }
        return new Response(body, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=900",
          },
        });
      },
    },
  },
});
