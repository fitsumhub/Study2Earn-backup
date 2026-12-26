import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** Receives raw upload bytes when files live on the server's own disk. */
export const Route = createFileRoute("/api/upload/$token")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const { handleLocalUpload } = await import("@/server/http/upload-route.server");
        return handleLocalUpload(request, params.token);
      },
    },
  },
});
