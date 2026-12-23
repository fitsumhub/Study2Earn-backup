import { createCsrfMiddleware, createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { isOversizedInput } from "./lib/input-bounds";
import { isSessionExpired, reportSessionExpired } from "./lib/platform/session-expiry";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Runs before each server function's own validator, so oversized data never reaches a schema.
const inputSizeGuard = createMiddleware({ type: "function" }).server(async ({ next, data }) => {
  if (isOversizedInput(data)) throw new Error("Request too large.");
  return next();
});

// In the browser: a "please sign in" answer from any server function means the session ended.
const sessionWatch = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const outcome = await next();
  if (isSessionExpired((outcome as { result?: unknown }).result)) reportSessionExpired();
  return outcome;
});

export const startInstance = createStart(() => ({
  requestMiddleware: [
    createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" }),
    errorMiddleware,
  ],
  functionMiddleware: [sessionWatch, inputSizeGuard],
}));
