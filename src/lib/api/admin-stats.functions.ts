/**
 * Staff functions behind the admin overview and Students screen. The services check the caller's
 * permission, so it holds however they are reached.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const adminRecordsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await import("../../server/api/wrap.server");
  const { adminRecords } = await import("../../server/services/admin-stats.server");
  return apiRun((ctx) => adminRecords(ctx));
});

export const adminWithheldExamsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await import("../../server/api/wrap.server");
  const { withheldExams } = await import("../../server/services/admin-stats.server");
  return apiRun((ctx) => withheldExams(ctx));
});

export const adminMessageStudentFn = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().uuid(), message: z.string().trim().min(1).max(500) }))
  .handler(async ({ data }) => {
    const { apiRun } = await import("../../server/api/wrap.server");
    const { messageStudent } = await import("../../server/services/notifications.server");
    return apiRun((ctx) => messageStudent(ctx, data.userId, data.message));
  });

export const adminSystemHealthFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await import("../../server/api/wrap.server");
  const { getAdminSystemHealth } = await import("../../server/services/system-health.server");
  return apiRun((ctx) => getAdminSystemHealth(ctx));
});
