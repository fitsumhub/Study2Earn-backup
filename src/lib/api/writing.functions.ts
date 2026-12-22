/** Server functions for the article-submission controls. The service layer checks permissions. */
import { createServerFn } from "@tanstack/react-start";

import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  controls: await import("../../server/services/submission-controls.server"),
});

export const getSubmissionControlsFn = createServerFn({ method: "POST" })
  .validator(input<{ writerId?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, ctxMod, controls } = await mods();
    return apiRun(async (ctx) =>
      controls.getSubmissionControls(ctxMod.requireUser(ctx), data?.writerId),
    );
  });

export const saveSubmissionControlsFn = createServerFn({ method: "POST" })
  .validator(input<{ enabled?: boolean; writerId?: string; blocked?: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, ctxMod, controls } = await mods();
    return apiRun(async (ctx) => {
      await controls.saveSubmissionControls(ctx, ctxMod.requireUser(ctx), data ?? {});
      return { ok: true as const };
    });
  });

export const canSubmitNowFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, controls } = await mods();
  return apiRun(async (ctx) => ({ open: await controls.canSubmitNow(ctxMod.requireUser(ctx)) }));
});

export const getExamControlsFn = createServerFn({ method: "POST" })
  .validator(input<{ writerId?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, ctxMod, controls } = await mods();
    return apiRun(async (ctx) => controls.getExamControls(ctxMod.requireUser(ctx), data?.writerId));
  });

export const saveExamControlsFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      enabled?: boolean;
      approvalMode?: "manual" | "auto";
      maxPendingPerUser?: number;
      writerId?: string;
      blocked?: boolean;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, ctxMod, controls } = await mods();
    return apiRun(async (ctx) => {
      await controls.saveExamControls(ctx, ctxMod.requireUser(ctx), data ?? {});
      return { ok: true as const };
    });
  });

export const examSubmitClosedFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, controls } = await mods();
  return apiRun(async (ctx) => ({
    reason: await controls.examSubmitClosed(ctxMod.requireUser(ctx)),
  }));
});
