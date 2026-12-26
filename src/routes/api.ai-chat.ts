import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/**
 * The tutor chat, streamed: POST a chat request, read newline-delimited JSON events (see
 * `ChatStreamEvent` in ai-chat-stream.server.ts). The words arrive as they are generated.
 */
export const Route = createFileRoute("/api/ai-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { assertSameOrigin, ctxFromRequest, requireUser } =
          await import("@/server/auth/ctx.server");
        const { enforceRate } = await import("@/server/security/ratelimit.server");
        const { buildPolicySystemInstruction, consumeUserQuota, getAiStudyPolicy, refundAiCall } =
          await import("@/server/services/ai-study.server");
        const { ApiError } = await import("@/lib/platform/constants");
        // Counted before the reply starts, given back when no AI provider could answer.
        let refund: () => Promise<void>;
        try {
          assertSameOrigin(request);
          const ctx = await ctxFromRequest(request);
          const user = requireUser(ctx);
          enforceRate(`ai-chat:${user.id}`, 30, 60_000, "AI Tutor messages");
          const { day } = await consumeUserQuota(user.id, "ai_call");
          refund = () =>
            refundAiCall(user.id, day).catch((err) =>
              console.error("[ai-chat] couldn't refund a failed message:", err),
            );
        } catch (err) {
          // Only our own refusals are shown; anything else is a fault on our side, not a sign-in.
          const known = err instanceof ApiError;
          if (!known) console.error("[ai-chat] couldn't check the request:", err);
          const status = known ? err.status : 500;
          const code = known ? err.code : "internal";
          const message = known ? err.message : "The AI Tutor is unavailable. Please try again.";
          return new Response(JSON.stringify({ error: message, code }), {
            status,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          });
        }

        const policy = await getAiStudyPolicy().catch(() => null);
        let forwardRequest = request;
        // While AI is paused the server's providers stay unused; the offline engine answers.
        let noServerRoutes = false;
        if (policy) {
          const raw = (await request
            .clone()
            .json()
            .catch(() => null)) as Record<string, unknown> | null;
          if (raw && typeof raw === "object") {
            const hasOwnKey = typeof raw.apiKey === "string" && raw.apiKey.trim().length > 0;
            noServerRoutes = !policy.aiEnabled && !hasOwnKey;
            if (noServerRoutes && policy.fallbackMode === "strict_error") {
              await refund();
              return new Response(
                JSON.stringify({ error: "AI Tutor is temporarily paused by administrator." }),
                {
                  status: 503,
                  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
                },
              );
            }
            const sys = buildPolicySystemInstruction(
              policy,
              typeof raw.systemPrompt === "string" ? raw.systemPrompt : undefined,
            );
            const enriched = {
              ...raw,
              systemPrompt: sys,
              ...(policy.enableAmharicSupport === false && raw.language === "am"
                ? { language: "en" }
                : {}),
            };
            const headers = new Headers(request.headers);
            headers.delete("content-length");
            forwardRequest = new Request(request.url, {
              method: "POST",
              headers,
              body: JSON.stringify(enriched),
            });
          }
        }
        const { handleChatStreamRequest } = await import("@/lib/ai-chat-stream.server");
        const { isRefundable } = await import("@/lib/ai-generate.server");
        return handleChatStreamRequest(forwardRequest, { noServerRoutes }, async (info) => {
          if (isRefundable(info.problem, info.ownKey)) await refund();
        });
      },
    },
  },
});
