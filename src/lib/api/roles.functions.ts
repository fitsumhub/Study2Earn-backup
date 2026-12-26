/**
 * User role-request submission & Admin RBAC approval server functions.
 */
import { createServerFn } from "@tanstack/react-start";

import type {
  RbacPolicyDto,
  RequestableRole,
  RoleRequestStatus,
  SubmitRoleRequestInput,
} from "../platform/role-requests-schemas";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  schemas: await import("../platform/role-requests-schemas"),
  base: await import("../platform/schemas"),
});

/** Signed-in user: submit a request for contributor, author, editor, or admin access. */
export const submitRoleRequestFn = createServerFn({ method: "POST" })
  .validator(input<SubmitRoleRequestInput>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/role-requests.server");
    const { enforceSharedRate } = await import("../../server/security/ratelimit.server");
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      await enforceSharedRate(`role-req:${user.id}`, 5, 3_600_000, "role requests");
      return svc.submitRoleRequest(ctx, user, parse(schemas.submitRoleRequestSchema, data));
    });
  });

/** Signed-in user: list their own role requests. */
export const getMyRoleRequestsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod } = await mods();
  const svc = await import("../../server/services/role-requests.server");
  return apiRun(async (ctx) => svc.getMyRoleRequests(ctxMod.requireUser(ctx)));
});

/** Signed-in user: cancel one of their own pending role requests. */
export const cancelRoleRequestFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, base } = await mods();
    const svc = await import("../../server/services/role-requests.server");
    return apiRun(async (ctx) => {
      await svc.cancelMyRoleRequest(ctx, ctxMod.requireUser(ctx), parse(base.idSchema, data).id);
      return { ok: true as const };
    });
  });

/** Admin only (`users.manage`): list role requests and role distribution counts. */
export const listRoleRequestsFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      status?: RoleRequestStatus | null;
      role?: RequestableRole | null;
      q?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/role-requests.server");
    return apiRun(async (ctx) =>
      svc.listRoleRequests(
        ctxMod.requirePerm(ctx, "users.manage"),
        parse(schemas.listRoleRequestsSchema, data ?? {}),
      ),
    );
  });

/** Admin only (`users.manage`): approve or reject a pending role request. */
export const reviewRoleRequestFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      id: string;
      decision: "approved" | "rejected";
      reviewNote?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/role-requests.server");
    return apiRun(async (ctx) =>
      svc.reviewRoleRequest(
        ctx,
        ctxMod.requirePerm(ctx, "users.manage"),
        parse(schemas.reviewRoleRequestSchema, data),
      ),
    );
  });

/** Public boolean-only RBAC policy so /profile can disable paused request options cleanly. */
export const getRbacPolicyFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const svc = await import("../../server/services/role-requests.server");
  return apiRun(async () => svc.getRbacPolicy());
});

/** Superadmin only (`rbac.manage`): update RBAC ON/OFF controls & revoke disabled console roles. */
export const saveRbacPolicyFn = createServerFn({ method: "POST" })
  .validator(input<RbacPolicyDto>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const svc = await import("../../server/services/role-requests.server");
    return apiRun(async (ctx) =>
      svc.saveRbacPolicy(
        ctx,
        ctxMod.requirePerm(ctx, "rbac.manage"),
        parse(schemas.saveRbacPolicySchema, data),
      ),
    );
  });

/** Administrators only: edit the Permissions Matrix. */
export const savePermissionMatrixFn = createServerFn({ method: "POST" })
  .validator(
    input<{ changes?: { role: string; permission: string; allowed: boolean }[]; reset?: boolean }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod } = await mods();
    const { z } = await import("zod");
    const { ROLES, ROLE_PERMISSIONS } = await import("../platform/constants");
    const svc = await import("../../server/services/role-permissions.server");
    const schema = z.object({
      reset: z.boolean().optional(),
      changes: z
        .array(
          z.object({
            role: z.enum(ROLES),
            permission: z.custom<(typeof ROLE_PERMISSIONS)["superadmin"][number]>(
              (v) => ROLE_PERMISSIONS.superadmin.includes(v as never),
              "Unknown permission.",
            ),
            allowed: z.boolean(),
          }),
        )
        .max(300)
        .optional(),
    });
    return apiRun(async (ctx) => ({
      permissions: await svc.savePermissionMatrix(
        ctx,
        ctxMod.requireUser(ctx),
        parse(schema, data),
      ),
    }));
  });
