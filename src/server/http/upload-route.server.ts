/**
 * `PUT /api/upload/:token` — receives the raw bytes of an upload when files are stored on the
 * server's own disk (development / persistent-disk hosting). With an S3-compatible bucket the
 * browser uploads straight to the bucket instead and this route is never used.
 */
import { ApiError, LIMITS } from "../../lib/platform/constants";
import { assertSameOrigin, ctxFromRequest } from "../auth/ctx.server";
import { receiveLocalUpload } from "../services/files.server";

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

/**
 * Reads and discards what is left of the request body. A browser that is still sending a large
 * body when the server answers early (bad token, wrong storage, …) otherwise sees a bare network
 * error instead of our message. Bounded in size and time so it can't be used to tie up the server.
 */
async function drain(request: Request, limit: number) {
  const body = request.body;
  if (!body || request.bodyUsed || body.locked) return;
  const reader = body.getReader();
  const deadline = Date.now() + 15_000;
  let seen = 0;
  try {
    while (seen < limit && Date.now() < deadline) {
      const { done, value } = await reader.read();
      if (done) break;
      seen += value.byteLength;
    }
  } catch {
    /* the client went away */
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* already released */
    }
  }
}

export async function handleLocalUpload(request: Request, token: string): Promise<Response> {
  if (request.method.toUpperCase() !== "PUT") return json(405, { error: "Use PUT." });
  const declared = Number(request.headers.get("content-length"));
  try {
    assertSameOrigin(request);
    const ctx = await ctxFromRequest(request);
    const { size } = await receiveLocalUpload(
      ctx,
      token,
      request.body,
      Number.isFinite(declared) ? declared : null,
    );
    return json(200, { ok: true, size });
  } catch (e) {
    // Only worth draining when the client is plausibly sending an honest, bounded body.
    if (Number.isFinite(declared) && declared > 0 && declared <= LIMITS.pdfMaxBytes * 2) {
      await drain(request, LIMITS.pdfMaxBytes * 2);
    }
    if (e instanceof ApiError) return json(e.status, { ok: false, code: e.code, error: e.message });
    console.error("[upload] failed:", (e as Error).message);
    return json(500, { ok: false, code: "internal", error: "Upload failed. Please try again." });
  }
}
