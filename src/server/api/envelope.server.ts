/**
 * Pure helpers behind the `ApiResult` envelope (no framework imports, so they can be unit-tested
 * in plain Node). `wrap.server.ts` adds the TanStack request plumbing on top.
 */
import type { z } from "zod";

import { ApiError, type ApiResult } from "../../lib/platform/constants";
import { DbNotConfiguredError } from "../db/client.server";

/** Map any thrown value to a safe, user-presentable failure (never leaks internals). */
export function toFailure(e: unknown): ApiResult<never> {
  if (e instanceof ApiError) {
    return { ok: false, error: { code: e.code, message: e.message, status: e.status, ...(e.data ? { data: e.data } : {}) } };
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
  console.error("[api] unexpected error:", String((e as Error)?.stack ?? e).slice(0, 800));
  return {
    ok: false,
    error: { code: "internal", message: "Something went wrong on our side. Please try again.", status: 500 },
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
