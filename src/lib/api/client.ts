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

/** Unwrap an `ApiResult`, throwing an `ApiError` (with `.code`, `.status`, `.message`) on failure. */
export async function unwrap<T>(p: Promise<ApiResult<T>>): Promise<T> {
  let r: ApiResult<T>;
  try {
    r = await p;
  } catch (e) {
    // Network drop, server restarting, etc.
    throw new ApiError(0, "network", "Couldn't reach the server. Check your connection and try again.");
  }
  if (r.ok) return r.data;
  throw new ApiError(r.error.status, r.error.code, r.error.message, r.error.data);
}

/** The message to show a user for any thrown value. */
export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again."): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

export { ApiError };
