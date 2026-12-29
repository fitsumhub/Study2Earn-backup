/** Moderation & Anti-Cheat server functions. Return an `ApiResult` envelope; wrap calls in `unwrap()`. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type {
  AttemptReviewStatus,
  ModerationRangeDays,
  ModerationRulePatch,
} from "../moderation-types";
import { input } from "./client";

const rangeSchema = z.object({
  rangeDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
});
const rulePatchSchema = z.object({
  rules: z.record(
    z.string(),
    z.object({
      enabled: z.boolean().optional(),
      threshold: z.number().finite().min(0).max(1_000_000).optional(),
      penalty: z.number().finite().min(0).max(1_000_000).optional(),
    }),
  ),
});
const lockdownSchema = z.object({ engage: z.boolean() });
const attemptsQuerySchema = z.object({
  reason: z.enum(["all", "too_fast", "tab_switches"]).optional(),
  reviewStatus: z.enum(["all", "auto", "reviewed", "dismissed"]).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
});
const reviewAttemptsSchema = z.object({
  attemptIds: z.array(z.string().uuid()).min(1).max(200),
  status: z.enum(["reviewed", "dismissed"]),
  note: z.string().trim().max(300).optional(),
});
const offendersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  minIncidents: z.number().int().min(1).max(50).optional(),
});
const strikesQuerySchema = z.object({
  userId: z.string().uuid().optional(),
  onlyOpen: z.boolean().optional(),
});
const moderationActionSchema = z.object({
  userId: z.string().uuid(),
  kind: z.enum(["warning", "strike", "suspend", "unsuspend", "resolve_strikes"]),
  reason: z.string().trim().min(3).max(300),
  clawbackXp: z.number().int().min(0).max(50_000).optional(),
  attemptId: z.string().uuid().nullish(),
});
const syndicateQuerySchema = z.object({
  minAccounts: z.number().int().min(2).max(20).optional(),
});
const auditQuerySchema = z.object({
  action: z.enum(["all", "moderation", "report", "comment", "xp"]).optional(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
});

const wrap = async () => ({
  ...(await import("../../server/api/wrap.server")),
  svc: await import("../../server/services/moderation.server"),
});

export const moderationOverviewFn = createServerFn({ method: "POST" })
  .validator(input<{ rangeDays?: ModerationRangeDays } | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.moderationOverview(ctx, parse(rangeSchema, data ?? {})));
  });

export const saveServerIntegrityRulesFn = createServerFn({ method: "POST" })
  .validator(input<{ rules: ModerationRulePatch }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) =>
      svc.saveServerIntegrityRules(
        ctx,
        parse(rulePatchSchema, data) as { rules: ModerationRulePatch },
      ),
    );
  });

export const toggleServerLockdownFn = createServerFn({ method: "POST" })
  .validator(input<{ engage: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.toggleServerLockdown(ctx, parse(lockdownSchema, data)));
  });

export const listModerationAttemptsFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      reason?: "all" | "too_fast" | "tab_switches";
      reviewStatus?: "all" | AttemptReviewStatus;
      search?: string;
      page?: number;
      pageSize?: number;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.listModerationAttempts(ctx, parse(attemptsQuerySchema, data ?? {})));
  });

export const reviewModerationAttemptsFn = createServerFn({ method: "POST" })
  .validator(input<{ attemptIds: string[]; status: "reviewed" | "dismissed"; note?: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.reviewModerationAttempts(ctx, parse(reviewAttemptsSchema, data)));
  });

export const listModerationOffendersFn = createServerFn({ method: "POST" })
  .validator(input<{ search?: string; minIncidents?: number } | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) =>
      svc.listModerationOffenders(ctx, parse(offendersQuerySchema, data ?? {})),
    );
  });

export const listUserStrikesFn = createServerFn({ method: "POST" })
  .validator(input<{ userId?: string; onlyOpen?: boolean } | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.listUserStrikes(ctx, parse(strikesQuerySchema, data ?? {})));
  });

export const issueModerationActionFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      userId: string;
      kind: "warning" | "strike" | "suspend" | "unsuspend" | "resolve_strikes";
      reason: string;
      clawbackXp?: number;
      attemptId?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.issueModerationAction(ctx, parse(moderationActionSchema, data)));
  });

export const listSyndicateAlertsFn = createServerFn({ method: "POST" })
  .validator(input<{ minAccounts?: number } | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.listSyndicateAlerts(ctx, parse(syndicateQuerySchema, data ?? {})));
  });

export const exportModerationCsvFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      reason?: "all" | "too_fast" | "tab_switches";
      reviewStatus?: "all" | AttemptReviewStatus;
      search?: string;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.exportModerationCsv(ctx, parse(attemptsQuerySchema, data ?? {})));
  });

export const listModerationAuditFn = createServerFn({ method: "POST" })
  .validator(
    input<
      | {
          action?: "all" | "moderation" | "report" | "comment" | "xp";
          page?: number;
          pageSize?: number;
        }
      | undefined
    >(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.listModerationAudit(ctx, parse(auditQuerySchema, data ?? {})));
  });
