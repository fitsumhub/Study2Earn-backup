// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Local dev only: expose Google OAuth settings from .env / .env.local to the SSR process
// (Vite only injects VITE_* into client code, never into process.env on the server).
if (!process.env.VERCEL && !process.argv.includes("build")) {
  const localEnv = loadEnv("development", process.cwd(), "");
  for (const key of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SITE_URL"]) {
    if (!process.env[key] && localEnv[key]) process.env[key] = localEnv[key];
  }
}

// Page metadata names the site's own address. On a Vercel build that is the project's production
// domain, so it follows a custom domain once one is added.
if (!process.env.VITE_SITE_URL && process.env.VERCEL_PROJECT_PRODUCTION_URL)
  process.env.VITE_SITE_URL = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;

// Cloudflare is the default target; on Vercel the preset is picked automatically and the functions
// run in Frankfurt (fra1), next to the database. The wrapper passes every Nitro option through,
// although its type lists only a few.
const nitro: Record<string, unknown> = {
  vercel: { functions: { regions: ["fra1"], maxDuration: 300 } },
};

export default defineConfig({
  nitro,
  vite: {
    resolve: {
      preserveSymlinks: true,
    },
    server: {
      port: 3002,
      strictPort: false,
      // The embedded dev database and uploaded files live in .data/ and change on every
      // write — never let the file watcher turn those into page reloads.
      watch: { ignored: ["**/.data/**", "**/.output/**", "**/.wrangler/**"] },
    },
    build: {
      // Target modern browsers — smaller, faster output
      target: "es2020",
      // Inline small assets directly in CSS/JS to save requests
      assetsInlineLimit: 4096,
      rollupOptions: {
        output: {
          // Split large vendor bundles so the browser can cache them
          // independently and download them in parallel.
          manualChunks(id: string) {
            // Shared class-name utilities kept in their own chunk so Rollup does not fold clsx into
            // vendor-pdf and pull heavy admin/reader code onto student pages.
            if (
              id.includes("node_modules/clsx") ||
              id.includes("node_modules/tailwind-merge") ||
              id.includes("node_modules/class-variance-authority")
            ) {
              return "vendor-cn";
            }
            // PDF reader — only needed in library reading view
            if (id.includes("node_modules/pdfjs-dist") || id.includes("node_modules/react-pdf")) {
              return "vendor-pdf";
            }
            // Core React runtime — tiny, cached forever once loaded
            if (id.includes("node_modules/react/") || id.includes("node_modules/react-dom/")) {
              return "vendor-react";
            }
            // TanStack Router + Query — shared navigation infrastructure
            if (
              id.includes("node_modules/@tanstack/react-router") ||
              id.includes("node_modules/@tanstack/router-core") ||
              id.includes("node_modules/@tanstack/react-query")
            ) {
              return "vendor-tanstack";
            }
            // Radix UI primitives — design system, loaded on all pages
            if (id.includes("node_modules/@radix-ui/")) return "vendor-radix";
            // Lucide icons — tree-shaken but still sizeable
            if (id.includes("node_modules/lucide-react")) return "vendor-icons";
          },
        },
      },
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    // Vite 7's SSR environment exposes dispatchFetch, so TanStack Start skips its
    // dev middleware by default (expecting Nitro). Force it on for local dev.
    vite: { installDevServerMiddleware: true },
  },
});
