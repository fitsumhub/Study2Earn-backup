import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** ads.txt for Google AdSense, generated from the publisher ID in the site settings. */
export const Route = createFileRoute("/ads.txt")({
  server: {
    handlers: {
      GET: async () => {
        const { adsTxt } = await import("../server/services/feeds.server");
        const body = await adsTxt().catch(() => null);
        if (!body)
          return new Response("# No ad sellers are authorised yet.\n", {
            status: 404,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        return new Response(body, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
