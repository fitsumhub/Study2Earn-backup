/**
 * `GET /api/exams/:slug/download?kind=paper|answer` — the "Download" button on a paper.
 *
 * Unlike the plain file URL (which pdf.js uses for the in-page preview and which a CDN may cache)
 * this goes through the app first, so the download can be counted per person and the premium
 * tier enforced, then streams the same PDF with a readable file name.
 */
import { ApiError } from "../../lib/platform/constants";
import { ctxFromRequest } from "../auth/ctx.server";
import { q1, type Row } from "../db/client.server";
import { rateLimit } from "../security/ratelimit.server";
import { assertExamVisible, isLockedFor, logDownload } from "../services/exams.server";
import { serveFile } from "./files-route.server";

const json = (
  status: number,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });

/** "Study2Earn - <title> (Answer key).pdf", safe for every OS. */
export function examDownloadName(title: string, kind: "paper" | "answer", ext = ".pdf"): string {
  const clean = title
    // Control characters are exactly what a file name must not contain.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 110);
  return `Study2Earn - ${clean || "past exam"}${kind === "answer" ? " (Answer key)" : ""}${ext}`;
}

export async function handleExamDownload(request: Request, slug: string): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD")
    return json(405, { error: "Method not allowed" }, { allow: "GET, HEAD" });
  try {
    const ctx = await ctxFromRequest(request);
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "answer" ? "answer" : "paper";
    const e = await q1<Row>(
      `select e.id, e.title, e.verification_status, e.access_tier, e.submitted_by,
              e.file_id, e.extra_file_ids, e.answer_file_id, e.answer_extra_file_ids,
              e.paper_text, e.answer_text,
              fl.kind as file_kind, afl.kind as answer_kind
         from exams e
         left join files fl on fl.id = e.file_id
         left join files afl on afl.id = e.answer_file_id
        where e.slug = $1 and e.deleted_at is null`,
      [
        String(slug ?? "")
          .toLowerCase()
          .slice(0, 160),
      ],
    );
    if (!e) return json(404, { error: "Paper not found." });
    const verified = e.verification_status === "verified";
    assertExamVisible({ verified, ownerId: e.submitted_by }, ctx.user);
    const baseFileId: string | null = kind === "answer" ? e.answer_file_id : e.file_id;
    const textContent: string | null = !baseFileId
      ? ((kind === "answer" ? e.answer_text : e.paper_text) ?? null)
      : null;
    const extraIds: string[] = Array.isArray(
      kind === "answer" ? e.answer_extra_file_ids : e.extra_file_ids,
    )
      ? ((kind === "answer" ? e.answer_extra_file_ids : e.extra_file_ids) as string[])
      : [];
    const allIds = baseFileId ? [baseFileId, ...extraIds] : [];
    const reqPage = Number(url.searchParams.get("page"));
    const pageIdx =
      Number.isInteger(reqPage) && reqPage >= 1 ? Math.min(allIds.length - 1, reqPage - 1) : 0;
    const fileId: string | null = allIds[pageIdx] ?? null;
    if (!fileId && !textContent)
      return json(404, {
        error:
          kind === "answer" ? "This paper has no answer key attached." : "This paper has no file.",
      });
    if (await isLockedFor(ctx.user, e.access_tier, e.submitted_by)) {
      return json(403, {
        error: "This paper is part of Study2Earn Premium.",
        code: "premium_required",
      });
    }
    const rate = rateLimit(`download:${ctx.ipHash}`, 60, 10 * 60_000);
    if (!rate.ok)
      return json(
        429,
        {
          error: "Too many downloads in a short time. Please wait a moment.",
          code: "rate_limited",
        },
        { "retry-after": String(rate.retryAfterSec) },
      );

    // Count real, complete downloads once — not HEAD probes or resumed byte ranges.
    const range = request.headers.get("range");
    if (method === "GET" && (!range || /^bytes=0-/.test(range))) {
      await logDownload(ctx, { id: e.id, verified }, kind, fileId).catch((err) =>
        console.error("[exams] download log failed:", (err as Error).message),
      );
    }

    if (!fileId && textContent) {
      const dlName = examDownloadName(e.title, kind, ".txt");
      const bodyText = `${e.title}${kind === "answer" ? " — Answer Key" : ""}\n${"=".repeat(48)}\n\n${textContent}\n`;
      const bytes = new TextEncoder().encode(bodyText);
      const asciiName = dlName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
      const headers = new Headers({
        "content-type": "text/plain; charset=utf-8",
        "content-length": String(bytes.byteLength),
        "content-disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(dlName)}`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
      return new Response(method === "HEAD" ? null : bytes, { status: 200, headers });
    }

    const fileKind = kind === "answer" ? e.answer_kind : e.file_kind;
    const suffix =
      fileKind === "image" ? (allIds.length > 1 ? `-p${pageIdx + 1}.webp` : ".webp") : ".pdf";
    const inner = new Request(new URL(`/api/files/${fileId}`, request.url), {
      method,
      headers: request.headers,
    });
    return serveFile(inner, fileId!, {
      forceDownload: true,
      downloadName: examDownloadName(e.title, kind, suffix),
      noStore: true,
    });
  } catch (err) {
    if (err instanceof ApiError) return json(err.status, { error: err.message, code: err.code });
    console.error("[exams] download failed:", (err as Error).message);
    return json(500, { error: "Download failed. Please try again." });
  }
}
