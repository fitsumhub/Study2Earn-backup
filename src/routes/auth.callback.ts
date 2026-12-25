import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/**
 * Supabase Auth PKCE / OTP callback endpoint.
 * Handles email verification, Google OAuth, and password recovery redirects.
 */
export const Route = createFileRoute("/auth/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleSupabaseCallback } = await import("@/server/auth/supabase-callback.server");
        return handleSupabaseCallback(request);
      },
    },
  },
});
