/**
 * Public contact/promotion inquiry submission and staff inbox management server functions.
 */
import { createServerFn } from "@tanstack/react-start";

import type {
  InquiryStatus,
  InquiryTopic,
  SubmitInquiryInput,
} from "../platform/contact-schemas";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  schemas: await import("../platform/contact-schemas"),
  base: await import("../platform/schemas"),
});

/** Public: submit a promotion, partnership, support, content, feedback, or general inquiry. */
export const submitInquiryFn = createServerFn({ method: "POST" })
  .validator(input<SubmitInquiryInput>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const svc = await import("../../server/services/inquiries.server");
    const { enforceSharedRate } = await import("../../server/security/ratelimit.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.submitInquirySchema, data);
      await enforceSharedRate(`inquiry:${ctx.ipHash}`, 5, 15 * 60_000, "messages");
      return svc.submitInquiry(ctx, v);
    });
  });

/** Staff: paginated list of contact & promotion inquiries with summary counts. */
export const listInquiriesFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      status?: InquiryStatus | null;
      topic?: InquiryTopic | null;
      q?: string | null;
      page?: number;
      pageSize?: number;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/inquiries.server");
    return apiRun(async (ctx) =>
      svc.listInquiries(ctxMod.requireUser(ctx), parse(schemas.listInquiriesSchema, data ?? {})),
    );
  });

/** Staff: summary counts for the admin sidebar badge. */
export const getInquiryCountsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod } = await mods();
  const svc = await import("../../server/services/inquiries.server");
  return apiRun(async (ctx) => svc.getInquiryCounts(ctxMod.requireUser(ctx)));
});

/** Staff: update status and internal notes for an inquiry. */
export const updateInquiryFn = createServerFn({ method: "POST" })
  .validator(
    input<{ id: string; status: InquiryStatus; adminNotes?: string | null }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/inquiries.server");
    return apiRun(async (ctx) =>
      svc.updateInquiry(ctx, ctxMod.requireUser(ctx), parse(schemas.updateInquirySchema, data)),
    );
  });

/** Staff: delete an inquiry permanently. */
export const deleteInquiryFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, base } = await mods();
    const svc = await import("../../server/services/inquiries.server");
    return apiRun(async (ctx) => {
      await svc.deleteInquiry(ctx, ctxMod.requireUser(ctx), parse(base.idSchema, data).id);
      return { ok: true as const };
    });
  });
