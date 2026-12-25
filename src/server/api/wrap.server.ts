/**
 * Glue between TanStack server functions and the service layer.
 *
 *  - builds the request context (session user, ip, origin) from the live request
 *  - converts every failure into the `ApiResult` envelope (see constants.ts / envelope.server.ts)
 *  - sets / clears the HttpOnly session cookie
 */
import { deleteCookie, getRequest, setCookie } from "@tanstack/react-start/server";

import type { ApiResult } from "../../lib/platform/constants";
import { SESSION_COOKIE } from "../auth/session.server";
import { ctxFromRequest, type Ctx } from "../auth/ctx.server";
import { parse, toFailure } from "./envelope.server";

export { parse };

/** Run a service call for the current request and wrap the outcome in an `ApiResult`. */
export async function apiRun<T>(fn: (ctx: Ctx) => Promise<T>): Promise<ApiResult<T>> {
  let ctx: Ctx | undefined;
  try {
    ctx = await ctxFromRequest(getRequest());
    return { ok: true, data: await fn(ctx) };
  } catch (e) {
    return toFailure(e);
  } finally {
    if (ctx?.pendingCookies?.length) {
      for (const c of ctx.pendingCookies) {
        const opts = {
          httpOnly: c.options.httpOnly ?? true,
          sameSite: (c.options.sameSite as "lax" | "strict" | "none") ?? "lax",
          secure: c.options.secure ?? ctx.secure,
          path: c.options.path ?? "/",
          ...(c.options.maxAge !== undefined ? { maxAge: c.options.maxAge } : {}),
          ...(c.options.expires ? { expires: new Date(c.options.expires) } : {}),
        };
        if (c.value === "" || c.options.maxAge === 0) {
          deleteCookie(c.name, opts);
        } else {
          setCookie(c.name, c.value, opts);
        }
      }
    }
  }
}

export function setSessionCookie(ctx: Pick<Ctx, "secure">, token: string, expires: Date) {
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: ctx.secure,
    path: "/",
    expires,
  });
}

export function clearSessionCookie(ctx: Pick<Ctx, "secure">) {
  deleteCookie(SESSION_COOKIE, { path: "/", httpOnly: true, sameSite: "lax", secure: ctx.secure });
}
