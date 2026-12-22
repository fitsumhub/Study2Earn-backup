import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** Files attached to published admin content (books, covers, ad and reward pictures). */
export const Route = createFileRoute("/api/shared/$name")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { serveSharedFile } = await import("@/server/services/published.server");
        return serveSharedFile(request, params.name);
      },
      HEAD: async ({ request, params }) => {
        const { serveSharedFile } = await import("@/server/services/published.server");
        return serveSharedFile(request, params.name);
      },
    },
  },
});
