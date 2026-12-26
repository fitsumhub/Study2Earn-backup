/** Upload slots + finalisation (see server/services/files.server.ts for the full flow). */
import { createServerFn } from "@tanstack/react-start";

import type { UploadPurposeName } from "../platform/schemas";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  files: await import("../../server/services/files.server"),
  schemas: await import("../platform/schemas"),
  ctx: await import("../../server/auth/ctx.server"),
});

export const startUploadFn = createServerFn({ method: "POST" })
  .validator(input<{ purpose: UploadPurposeName; filename: string; size: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, files, schemas, ctx: c } = await mods();
    return apiRun(async (ctx) => {
      const user = c.requireUser(ctx);
      return files.startUpload(ctx, user, parse(schemas.startUploadSchema, data));
    });
  });

export const finalizeUploadFn = createServerFn({ method: "POST" })
  .validator(input<{ token: string; alt?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, files, schemas, ctx: c } = await mods();
    return apiRun(async (ctx) => {
      const user = c.requireUser(ctx);
      return {
        file: await files.finalizeUpload(ctx, user, parse(schemas.finalizeUploadSchema, data)),
      };
    });
  });
