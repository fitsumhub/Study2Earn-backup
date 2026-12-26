/**
 * Per-request state for Cloudflare Workers, which may not share a connection (or anything else that
 * does I/O) between requests. server.ts opens one scope around every request.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export type RequestScope = {
  /** The request's database connection, opened on first use. */
  client?: Promise<unknown>;
  /** Tail of the statement queue: a connection runs one statement at a time. */
  last: Promise<unknown>;
};

const scopes = new AsyncLocalStorage<RequestScope>();

export const runInRequestScope = <T>(fn: () => T): T => scopes.run({ last: Promise.resolve() }, fn);
export const requestScope = () => scopes.getStore();
