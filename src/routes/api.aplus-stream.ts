/**
 * Streaming SSE endpoint for Smart Notes first-chunk visibility (<10s target).
 * Streams raw tokens from `genNotesStream` as `data: {"type":"delta","text":"..."}\n\n` events.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const bodySchema = z.object({
  provider: z.string().optional(),
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  courseTitle: z.string().max(200),
  previousSummary: z.string().max(600).optional(),
  chunk: z.object({
    key: z.string(),
    chapterId: z.string(),
    chapterTitle: z.string().max(200),
    range: z.string().max(60),
    text: z.string().min(1).max(20000),
  }),
});

export const Route = createFileRoute("/api/aplus-stream")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { ctxFromRequest } = await import("../server/auth/ctx.server");
        const { enforceRate } = await import("../server/security/ratelimit.server");
        const { loadAiSettings } = await import("../lib/ai-settings-store.server");
        const { resolveAiRoutes } = await import("../lib/ai-call-params.server");
        const { genNotesStream } = await import("../lib/aplus/aplus.server");
        const { normalizeAiMarkdown } = await import("../lib/aplus/markdown");

        const ctx = await ctxFromRequest(request);
        if (!ctx.user) {
          return new Response(JSON.stringify({ ok: false, error: "Sign in required." }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }
        enforceRate(`aplus:${ctx.user.id}`, 80, 60_000, "A+ streaming requests");

        const rawBody = await request.json().catch(() => null);
        const parsed = bodySchema.safeParse(rawBody);
        if (!parsed.success) {
          return new Response(JSON.stringify({ ok: false, error: "Invalid streaming payload." }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }
        await loadAiSettings();
        const routes = resolveAiRoutes(parsed.data);
        if (!routes.length) {
          return new Response(JSON.stringify({ ok: false, error: "NO_AI_KEY" }), {
            status: 503,
            headers: { "content-type": "application/json" },
          });
        }

        const ac = new AbortController();
        request.signal.addEventListener("abort", () => ac.abort(), { once: true });

        const enc = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const send = (obj: unknown) =>
              controller.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
            try {
              const iter = genNotesStream(routes, parsed.data.chunk, {
                courseTitle: parsed.data.courseTitle,
                previousSummary: parsed.data.previousSummary,
                signal: ac.signal,
              });
              let fullText = "";
              while (true) {
                const step = await iter.next();
                if (step.done) {
                  send({
                    type: "done",
                    markdown: normalizeAiMarkdown(fullText),
                    model: step.value.model,
                    provider: step.value.provider,
                  });
                  break;
                }
                fullText += step.value;
                send({ type: "delta", text: step.value });
              }
            } catch (err) {
              send({
                type: "error",
                error: err instanceof Error ? err.message : "Streaming failed",
              });
            } finally {
              controller.close();
            }
          },
        });

        return new Response(stream, {
          status: 200,
          headers: {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache, no-transform",
          },
        });
      },
    },
  },
});
