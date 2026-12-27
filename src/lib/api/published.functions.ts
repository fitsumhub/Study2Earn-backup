/** Server functions for "Save changes". Reading is public; publishing is admin-only. */
import { createServerFn } from "@tanstack/react-start";

import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  published: await import("../../server/services/published.server"),
});

export const getPublishedFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, published } = await mods();
  return apiRun(async () => published.getPublished());
});

export const getAdminPublishedFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, published } = await mods();
  return apiRun(async (ctx) => published.getAdminPublished(ctx));
});

export const publishFn = createServerFn({ method: "POST" })
  .validator(input<{ changes: { id: string; value: string; baseRevision: number }[] }>())
  .handler(async ({ data }) => {
    const { apiRun, published } = await mods();
    return apiRun(async (ctx) => published.publish(ctx, data.changes));
  });

export const startSharedUploadFn = createServerFn({ method: "POST" })
  .validator(input<{ ext: string; size: number }>())
  .handler(async ({ data }) => {
    const { apiRun, published } = await mods();
    return apiRun(async (ctx) => published.startSharedUpload(ctx, data));
  });

export const finishSharedUploadFn = createServerFn({ method: "POST" })
  .validator(input<{ token: string }>())
  .handler(async ({ data }) => {
    const { apiRun, published } = await mods();
    return apiRun(async (ctx) => published.finishSharedUpload(ctx, data));
  });
