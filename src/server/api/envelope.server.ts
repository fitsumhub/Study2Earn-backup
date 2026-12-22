/**
 * Pure helpers behind the `ApiResult` envelope (no framework imports, so they can be unit-tested
 * in plain Node). `wrap.server.ts` adds the TanStack request plumbing on top.
 */
import type { z } from "zod";

import { ApiError, type ApiErrorDebug, type ApiResult } from "../../lib/platform/constants";
import { DbLockedError, DbNotConfiguredError } from "../db/client.server";

/**
 * True only under the Vite dev server: `import.meta.env` does not exist in plain Node (tests) and
 * `DEV` is statically `false` in a production build.
 */
export const exposeErrorDetails = (): boolean => import.meta.env?.DEV === true;

/** The parts of a thrown value a developer needs, with the stack cut to its useful top. */
function debugOf(e: unknown): ApiErrorDebug {
  if (e instanceof Error) {
    return {
      name: e.name,
      message: e.message,
      stack: e.stack?.split("\n").slice(0, 12).join("\n"),
    };
  }
  return { name: typeof e, message: String(e) };
}

/**
 * Map any thrown value to a safe, user-presentable failure. Internals never leak, except that the
 * dev server (or a caller passing `details: true`) adds them under `error.debug`.
 */
export function toFailure(
  e: unknown,
  { details = exposeErrorDetails() }: { details?: boolean } = {},
): ApiResult<never> {
  if (e instanceof ApiError) {
    return {
      ok: false,
      error: {
        code: e.code,
        message: e.message,
        status: e.status,
        ...(e.data ? { data: e.data } : {}),
      },
    };
  }
  if (e instanceof DbNotConfiguredError) {
    return {
      ok: false,
      error: {
        code: "db_not_configured",
        message: "The database isn't configured on this server yet (set DATABASE_URL).",
        status: 503,
      },
    };
  }
  if (e instanceof DbLockedError) {
    // Only the embedded dev database has this lock, so the message is for a developer.
    console.warn(`[db] ${e.message}`);
    return { ok: false, error: { code: "db_locked", message: e.message, status: 503 } };
  }
  console.error("[api] unexpected error:", String((e as Error)?.stack ?? e).slice(0, 800));
  return {
    ok: false,
    error: {
      code: "internal",
      message: "Something went wrong on our side. Please try again.",
      status: 500,
      ...(details ? { debug: debugOf(e) } : {}),
    },
  };
}

/** Validate untrusted input; the first problem becomes a clear, user-readable 400. */
export function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    const issue = r.error.issues[0];
    const where = issue.path.length ? `${issue.path.join(".")}: ` : "";
    throw new ApiError(400, "invalid_input", `${where}${issue.message}`);
  }
  return r.data;
}
