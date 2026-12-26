import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** "Continue with Google" starts here. */
export const Route = createFileRoute("/api/auth/google")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { beginGoogle } = await import("@/server/auth/google.server");
        return beginGoogle(request);
      },
    },
  },
});
