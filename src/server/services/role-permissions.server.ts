/** Reading and editing the Permissions Matrix (which role holds which permission). */
import {
  ApiError,
  canEditPermissionCell,
  isAdminRole,
  isRolePaused,
  ROLE_PERMISSIONS,
  setPausedRoles,
  setPermissionOverrides,
  type Permission,
  type PermissionOverrides,
  type Role,
  type SessionUser,
} from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { audit } from "./audit.server";
import { dropCachedSetting, getSetting, setSetting } from "./settings.server";

/**
 * Make permission checks on this server follow the stored matrix and the paused consoles.
 * Cheap: settings are cached.
 */
export async function loadPermissionOverrides(): Promise<PermissionOverrides> {
  const { overrides } = await getSetting("rbac.permissions");
  setPermissionOverrides(overrides);
  const paused: Partial<Record<string, boolean>> =
    (await getSetting("rbac.policy")).consoleAccess ?? {};
  setPausedRoles(Object.keys(paused).filter((r) => paused[r] === false) as Role[]);
  return overrides;
}

export type PermissionChange = { role: Role; permission: Permission; allowed: boolean };

/** Apply single-cell changes, or with `reset` return every cell the actor may edit to default. */
export async function savePermissionMatrix(
  ctx: Ctx,
  actor: SessionUser,
  input: { changes?: PermissionChange[]; reset?: boolean },
): Promise<PermissionOverrides> {
  if (!isAdminRole(actor.role) || isRolePaused(actor.role))
    throw new ApiError(403, "forbidden", "Only an administrator can edit the Permissions Matrix.");
  dropCachedSetting("rbac.permissions");
  const next: PermissionOverrides = structuredClone(await loadPermissionOverrides());

  let changes = input.changes ?? [];
  if (input.reset) {
    changes = (Object.keys(next) as Role[]).flatMap((role) =>
      (Object.keys(next[role] ?? {}) as Permission[])
        .filter((permission) => canEditPermissionCell(actor.role, role, permission))
        .map((permission) => ({
          role,
          permission,
          allowed: ROLE_PERMISSIONS[role].includes(permission),
        })),
    );
  }
  // Checked against the matrix as it stood before this save, so one save can't unlock another cell.
  if (changes.some((c) => !canEditPermissionCell(actor.role, c.role, c.permission)))
    throw new ApiError(403, "forbidden", "You're not allowed to change that permission.");

  for (const { role, permission, allowed } of changes) {
    const cells = { ...next[role] };
    if (allowed === ROLE_PERMISSIONS[role].includes(permission)) delete cells[permission];
    else cells[permission] = allowed;
    if (Object.keys(cells).length) next[role] = cells;
    else delete next[role];
  }

  await setSetting("rbac.permissions", { overrides: next }, actor.id);
  setPermissionOverrides(next);
  if (changes.length) {
    await audit(
      ctx,
      "rbac.permissions_changed",
      { type: "setting", id: "rbac.permissions" },
      changes.map((c) => `${c.allowed ? "+" : "-"}${c.role}:${c.permission}`).join(", "),
    );
  }
  return next;
}
