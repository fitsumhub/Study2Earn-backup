/**
 * Admin Broadcast Notification System server functions (strictly `users.manage`).
 */
import { createServerFn } from "@tanstack/react-start";

import type {
  BroadcastAudience,
  SendBroadcastInput,
} from "../platform/broadcast-schemas";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  schemas: await import("../platform/broadcast-schemas"),
  base: await import("../platform/schemas"),
});

export const previewBroadcastFn = createServerFn({ method: "POST" })
  .validator(input<{ audience: BroadcastAudience; targetValue?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/broadcasts.server");
    return apiRun(async (ctx) =>
      svc.previewBroadcastAudience(
        ctxMod.requirePerm(ctx, "users.manage"),
        parse(schemas.previewBroadcastSchema, data),
      ),
    );
  });

export const listBroadcastsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod } = await mods();
  const svc = await import("../../server/services/broadcasts.server");
  return apiRun(async (ctx) => svc.listBroadcasts(ctxMod.requirePerm(ctx, "users.manage")));
});

export const sendBroadcastFn = createServerFn({ method: "POST" })
  .validator(input<SendBroadcastInput>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/broadcasts.server");
    const { enforceSharedRate } = await import("../../server/security/ratelimit.server");
    return apiRun(async (ctx) => {
      const actor = ctxMod.requirePerm(ctx, "users.manage");
      await enforceSharedRate(`broadcast:${actor.id}`, 10, 3_600_000, "broadcasts");
      return svc.sendBroadcast(ctx, actor, parse(schemas.sendBroadcastSchema, data));
    });
  });

export const deleteBroadcastFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, base } = await mods();
    const svc = await import("../../server/services/broadcasts.server");
    return apiRun(async (ctx) => {
      await svc.deleteBroadcast(
        ctx,
        ctxMod.requirePerm(ctx, "users.manage"),
        parse(base.idSchema, data).id,
      );
      return { ok: true as const };
    });
  });
