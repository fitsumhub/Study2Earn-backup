import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** Streams stored PDFs / images with access rules, range requests and caching. */
export const Route = createFileRoute("/api/files/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { serveFile } = await import("@/server/http/files-route.server");
        return serveFile(request, params.id);
      },
      HEAD: async ({ request, params }) => {
        const { serveFile } = await import("@/server/http/files-route.server");
        return serveFile(request, params.id);
      },
    },
  },
});
