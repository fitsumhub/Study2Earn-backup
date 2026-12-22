/** Server functions for the editable public copy. Reading is public; saving is admin-only. */
import { createServerFn } from "@tanstack/react-start";

import type { SiteContent } from "../site-content-store";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  content: await import("../../server/services/site-content.server"),
});

export const getSiteContentFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun, content } = await mods();
  return apiRun(async () => content.getSiteContent());
});

export const saveSiteContentFn = createServerFn({ method: "POST" })
  .validator(input<{ content: SiteContent; baseRevision: number }>())
  .handler(async ({ data }) => {
    const { apiRun, content } = await mods();
    return apiRun(async (ctx) =>
      content.saveSiteContent(ctx, data.content, Number(data.baseRevision) || 0),
    );
  });
