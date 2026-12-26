import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** Google sends the person back here. */
export const Route = createFileRoute("/api/auth/google_/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { completeGoogle } = await import("@/server/auth/google.server");
        return completeGoogle(request);
      },
    },
  },
});
