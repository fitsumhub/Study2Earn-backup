/**
 * Comments, reactions, saves, reading progress and reports — plus the moderation queues that
 * staff use. Signed-in actions return a 401 envelope for anonymous callers (the UI turns that
 * into "sign in to continue").
 */
import { createServerFn } from "@tanstack/react-start";

import type { ReactionKind, ReportReason, ReportStatus } from "../platform/constants";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  eng: await import("../../server/services/engagement.server"),
  schemas: await import("../platform/schemas"),
});

export const listCommentsFn = createServerFn({ method: "POST" })
  .validator(input<{ articleId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, eng, schemas } = await mods();
    return apiRun(async (ctx) =>
      eng.listComments(
        ctx,
        parse(schemas.commentAddSchema.pick({ articleId: true }), data).articleId,
      ),
    );
  });

export const addCommentFn = createServerFn({ method: "POST" })
  .validator(input<{ articleId: string; body: string; parentId?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) =>
      eng.addComment(ctx, ctxMod.requireUser(ctx), parse(schemas.commentAddSchema, data)),
    );
  });

export const editCommentFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; body: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.commentEditSchema, data);
      return eng.editComment(ctxMod.requireUser(ctx), v.id, v.body);
    });
  });

export const deleteCommentFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) => {
      await eng.deleteComment(ctx, ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id);
      return { ok: true as const };
    });
  });

export const toggleCommentLikeFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) =>
      eng.toggleCommentLike(ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id),
    );
  });

export const setReactionFn = createServerFn({ method: "POST" })
  .validator(input<{ articleId: string; kind: ReactionKind | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.reactionSchema, data);
      return eng.setArticleReaction(ctxMod.requireUser(ctx), v.articleId, v.kind);
    });
  });

export const setBookmarkFn = createServerFn({ method: "POST" })
  .validator(input<{ type: "article" | "exam"; id: string; on: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.bookmarkSchema, data);
      return eng.setBookmark(ctxMod.requireUser(ctx), v.type, v.id, v.on);
    });
  });

export const saveReadingProgressFn = createServerFn({ method: "POST" })
  .validator(input<{ articleId: string; progress: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.progressSchema, data);
      await eng.saveReadingProgress(ctxMod.requireUser(ctx), v.articleId, v.progress);
      return { ok: true as const };
    });
  });

export const createReportFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      entityType: "article" | "comment" | "exam";
      entityId: string;
      reason: ReportReason;
      details?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) =>
      eng.createReport(ctx, ctxMod.requireUser(ctx), parse(schemas.reportSchema, data)),
    );
  });

// ── Moderation (staff) ──────────────────────────────────────────────────────

export const listCommentsAdminFn = createServerFn({ method: "POST" })
  .validator(input<{ status?: string; q?: string; page?: number; pageSize?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) =>
      eng.listCommentsAdmin(
        ctxMod.requireUser(ctx),
        parse(schemas.adminCommentListSchema, data ?? {}),
      ),
    );
  });

export const moderateCommentFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; action: "approve" | "hide" | "spam" }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.commentModerateSchema, data);
      await eng.moderateComment(ctx, ctxMod.requireUser(ctx), v.id, v.action);
      return { ok: true as const };
    });
  });

export const listReportsFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      status?: ReportStatus;
      entityType?: "article" | "comment" | "exam";
      page?: number;
      pageSize?: number;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) =>
      eng.listReports(ctxMod.requireUser(ctx), parse(schemas.reportListSchema, data ?? {})),
    );
  });

export const resolveReportFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; status: ReportStatus; note?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, eng, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.reportResolveSchema, data);
      await eng.resolveReport(ctx, ctxMod.requireUser(ctx), v.id, v.status, v.note);
      return { ok: true as const };
    });
  });
