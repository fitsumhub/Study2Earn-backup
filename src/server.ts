import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { isWorkers } from "./lib/platform/runtime";
import { runInRequestScope } from "./server/db/request-scope.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// ── Studio redirects ────────────────────────────────────────────────────────
// Paths that never go through the redirect table (framework, API, build assets).
const NO_REDIRECT = /^\/(?:_serverFn|api|assets|@vite|@fs|@id|@react-refresh|node_modules|src|__)/;
const ASSET_EXT =
  /\.(?:m?js|css|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|webmanifest|json)$/i;

async function studioRedirect(request: Request): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  // A Worker renders pages in the browser, so route loaders (and their redirects) do not run on the
  // server. The one permanent route redirect is answered here to stay a real 301.
  if (isWorkers() && /^\/past-exams\/?$/.test(url.pathname)) {
    const target = new URL("/blog?tab=papers", url);
    url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
    return new Response(null, {
      status: 301,
      headers: {
        location: `${target.pathname}${target.search}`,
        "cache-control": "public, max-age=3600",
      },
    });
  }
  // Canonicalize mixed-case /admin/LOGIN → /admin/login so it never 404s.
  if (/^\/admin\/login\/?$/i.test(url.pathname) && url.pathname !== "/admin/login") {
    return new Response(null, {
      status: 301,
      headers: {
        location: `/admin/login${url.search}`,
        "cache-control": "no-store",
      },
    });
  }
  if (url.pathname === "/" || NO_REDIRECT.test(url.pathname) || ASSET_EXT.test(url.pathname))
    return null;
  try {
    const { resolveRedirect } = await import("./server/services/seo-admin.server");
    const hit = await resolveRedirect(url.pathname);
    if (!hit) return null;
    const target = new URL(hit.to, url);
    if (!target.search && url.search) target.search = url.search;
    const location = hit.to.startsWith("/")
      ? `${target.pathname}${target.search}${target.hash}`
      : target.toString();
    const permanent = hit.status === 301 || hit.status === 308;
    return new Response(null, {
      status: hit.status,
      headers: { location, "cache-control": permanent ? "public, max-age=3600" : "no-cache" },
    });
  } catch (error) {
    // A database hiccup must never take the site down: serve the page as if there were no redirect.
    console.error("[redirects]", error);
    return null;
  }
}

// ── Security headers ────────────────────────────────────────────────────────
const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
  "content-security-policy": "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
};

const SENSITIVE_PATH =
  /^\/(?:admin(?:\/|$)|api\/auth(?:\/|$)|forgot-password(?:\/|$)|reset-password(?:\/|$))/i;

function withSecurityHeaders(request: Request, response: Response): Response {
  const extra: Record<string, string> = { ...SECURITY_HEADERS };
  const url = new URL(request.url);
  const sensitive = SENSITIVE_PATH.test(url.pathname);
  if (url.protocol === "https:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) {
    extra["strict-transport-security"] = "max-age=15552000";
  }
  if (sensitive) {
    extra["x-frame-options"] = "DENY";
    extra["content-security-policy"] = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'";
    // same-origin hides the URL from every external site while allowing same-origin
    // TanStack Start GET server functions (e.g. authProvidersFn, getSessionFn) to pass CSRF checks.
    extra["referrer-policy"] = "same-origin";
    extra["cache-control"] = "no-store, no-cache, must-revalidate, private";
    extra["x-robots-tag"] = "noindex, nofollow, noarchive";
  }
  try {
    for (const [k, v] of Object.entries(extra)) {
      if (sensitive || !response.headers.has(k)) response.headers.set(k, v);
    }
    return response;
  } catch {
    // Immutable headers (e.g. a fetched response): copy into a new response.
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(extra)) {
      if (sensitive || !headers.has(k)) headers.set(k, v);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

// Build files and library books that exist are served before this code runs, so a request that
// reaches it for one is for a missing file. It is answered without loading the app, whose start-up
// costs far more CPU than the free Worker's 10 ms.
const STATIC_PATH = /^\/(?:assets|pdfs)\//;

async function handle(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  try {
    const redirected = await studioRedirect(request);
    if (redirected) return withSecurityHeaders(request, redirected);
    if (STATIC_PATH.test(new URL(request.url).pathname)) {
      return withSecurityHeaders(
        request,
        new Response("Not found", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        }),
      );
    }
    const handler = await getServerEntry();
    const response = await handler.fetch(request, env, ctx);
    return withSecurityHeaders(request, await normalizeCatastrophicSsrResponse(response));
  } catch (error) {
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
}

export default {
  fetch(request: Request, env: unknown, ctx: unknown) {
    return runInRequestScope(() => handle(request, env, ctx));
  },
};
