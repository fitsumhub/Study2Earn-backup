/**
 * Client-side helpers for the platform's server functions (safe to import anywhere).
 */
import { ApiError, type ApiResult } from "../platform/constants";

/**
 * Identity "validator" that only fixes the input type of a server function. Real validation runs
 * inside the handler (with a readable error) so a bad request never becomes an opaque 500.
 */
export const input =
  <T>() =>
  (d: T): T =>
    d;

/** True under the Vite dev server: no `import.meta.env` in plain Node, `DEV` is `false` in a build. */
const isDev = (): boolean => import.meta.env?.DEV === true;

/** Unwrap an `ApiResult`, throwing an `ApiError` (with `.code`, `.status`, `.message`) on failure. */
export async function unwrap<T>(p: Promise<ApiResult<T>>): Promise<T> {
  let r: ApiResult<T>;
  try {
    r = await p;
  } catch (e) {
    // Network drop, server restarting, or a server function that threw instead of answering.
    if (isDev()) console.error("[api] the call failed before the server answered:", e);
    throw new ApiError(
      0,
      "network",
      "Couldn't reach the server. Check your connection and try again.",
    );
  }
  if (r.ok) return r.data;
  const { status, code, message, data, debug } = r.error;
  if (!debug) throw new ApiError(status, code, message, data);
  // Only the dev server sends `debug`. Put the real cause in the message so every error screen
  // shows it, including ones rendered on the server, and log it in the browser console. (On the
  // server, `toFailure` has already printed the full error to the dev terminal.)
  if (typeof window !== "undefined") {
    console.error(
      `[api] ${code} (${status}), real server error:\n${debug.stack ?? `${debug.name}: ${debug.message}`}`,
    );
  }
  throw new ApiError(status, code, `${message} [dev] ${debug.name}: ${debug.message}`, data, debug);
}

/** The message to show a user for any thrown value. */
export function errorMessage(
  e: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

export { ApiError };
