/** A Superadmin can pause a staff role's console; that stops its changes too, not just the screens. */
import { ApiError, ROLE_LABELS } from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { getSetting } from "./settings.server";

export async function assertConsoleOpen(user: NonNullable<Ctx["user"]>) {
  if (user.role === "superadmin") return;
  const paused: Partial<Record<string, boolean>> = (await getSetting("rbac.policy")).consoleAccess;
  if (paused?.[user.role] === false) {
    throw new ApiError(
      403,
      "role_console_disabled",
      `${ROLE_LABELS[user.role].en} console access is currently paused by a Superadmin.`,
    );
  }
}
