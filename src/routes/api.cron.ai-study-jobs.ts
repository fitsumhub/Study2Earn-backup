/**
 * Cron endpoint that retries queued AI Study jobs on the server with the browser closed.
 * Protected by CRON_SECRET (constant-time Bearer token check).
 */
import { timingSafeEqual } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

export function isCronAuthorized(
  request: Request,
  secret: string | undefined = process.env.CRON_SECRET,
): boolean {
  const trimmed = secret?.trim();
  if (!trimmed || trimmed.length < 16) return false;
  const auth = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  if (!match) return false;
  const a = Buffer.from(match[1].trim(), "utf8");
  const b = Buffer.from(trimmed, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function handleCronAiStudyJobs(
  request: Request,
  secret: string | undefined = process.env.CRON_SECRET,
): Promise<Response> {
  const startedAt = Date.now();
  if (!isCronAuthorized(request, secret)) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }
  const { drainQueuedJobs } = await import("../server/services/ai-study-queue.server");
  const result = await drainQueuedJobs({
    maxJobs: 1,
    maxChunksPerRun: 2,
    workerId: "vercel-cron",
    startedAt,
  });
  return new Response(JSON.stringify({ ok: true, ...result }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

export const Route = createFileRoute("/api/cron/ai-study-jobs")({
  server: {
    handlers: {
      GET: ({ request }) => handleCronAiStudyJobs(request),
      POST: ({ request }) => handleCronAiStudyJobs(request),
    },
  },
});
