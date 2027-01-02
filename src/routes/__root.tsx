import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { memo, useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { BrandLogo } from "../components/brand-logo";
import { AdSenseLoader } from "../components/adsense-loader";
import { NotificationWatcher } from "../components/notification-watcher";
import { AuthDialogHost } from "../components/platform/auth-dialog";
import { SessionBridge } from "../components/platform/session-bridge";
import { PwaRegister } from "../components/pwa-register";
import { PublishSync } from "../components/publish-sync";
import { Toaster } from "../components/ui/sonner";
import { THEME_STYLE_ID, ThemeProvider } from "../components/theme/ThemeProvider";
import { ThemeGlobalDecor } from "../components/theme/ThemeDecorations";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { getPublicSiteConfigFn, getSiteAccessFn } from "../lib/api/cms.functions";
import { getSiteContentFn } from "../lib/api/content.functions";
import { getPublicThemeFn } from "../lib/api/theme.functions";
import { unwrap } from "../lib/api/client";
import { buildThemeCss, fontsHref, themeColorMeta } from "../lib/theme/engine";
import { isThemePreview } from "../lib/theme/preview";
import { DEFAULT_THEME } from "../lib/theme/builtin-themes";
import type { PublicTheme } from "../lib/theme/types";
import {
  defaultShareImage,
  ga4HeadScripts,
  siteVerificationMeta,
  twitterHandle,
  type PublicSiteConfig,
} from "../lib/platform/site-head";
import { SiteAnalytics } from "../components/platform/site-analytics";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_SEO_TITLE,
  DEFAULT_SEO_DESCRIPTION,
  PRIMARY_KEYWORDS,
  buildWebSiteSchema,
  buildEducationalOrgSchema,
  buildWebApplicationSchema,
} from "../lib/seo-metadata";

function NotFoundComponent() {
  useEffect(() => {
    document.title = "Page not found — Study2Earn";
  }, []);
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Minimal inline header */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-6 py-4">
        <Link to="/" className="flex w-fit items-center gap-2">
          <BrandLogo iconClassName="size-8 rounded-lg" wordmarkClassName="text-xl" />
        </Link>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-20">
        <div className="w-full max-w-lg text-center">
          {/* Large decorative number */}
          <div className="relative mb-8 select-none">
            <span className="font-serif text-[9rem] font-bold leading-none text-slate-100">
              404
            </span>
            <span className="absolute inset-0 flex items-center justify-center font-serif text-5xl font-bold text-brand-navy">
              Oops!
            </span>
          </div>

          <h1 className="font-serif text-2xl font-bold text-brand-navy">Page not found</h1>
          <p className="mt-3 text-slate-500">
            That page doesn't exist or has been moved. Here are some places to go instead:
          </p>

          {/* Quick nav tiles */}
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { to: "/", label: "Home", desc: "Back to start" },
              { to: "/library", label: "Library", desc: "Browse books" },
              { to: "/exams", label: "Mock Exams", desc: "Practice now" },
              { to: "/dashboard", label: "Dashboard", desc: "Your progress" },
              { to: "/rewards", label: "Rewards", desc: "Redeem XP" },
              { to: "/help", label: "Help", desc: "Get support" },
            ].map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-gold/40 hover:shadow-md"
              >
                <p className="text-sm font-bold text-brand-navy">{l.label}</p>
                <p className="text-xs text-slate-500">{l.desc}</p>
              </Link>
            ))}
          </div>

          <Link
            to="/"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-brand-navy px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-brand-navy/90"
          >
            ← Go to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}

const CHUNK_RELOAD_KEY = "s2e-chunk-reload";

function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(
    msg,
  );
}

/** Reload once when a deploy replaces hashed JS chunks behind an already-open tab. */
function tryReloadForNewVersion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? "0");
    if (Date.now() - last < 15_000) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const message = error instanceof Error ? error.message : "";
  const isChunkError = isChunkLoadError(error);
  const router = useRouter();
  useEffect(() => {
    if (isChunkError && tryReloadForNewVersion()) return;
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error, isChunkError]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {isChunkError ? "Study2Earn just updated" : "This page didn't load"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isChunkError
            ? "A newer version was deployed while this tab was open. Reload to continue."
            : "Something went wrong on our end. You can try refreshing or head back home."}
        </p>
        {message && !isChunkError && (
          <p className="mt-2 font-mono text-xs text-red-500 bg-red-50 rounded p-2 max-w-sm mx-auto overflow-hidden text-ellipsis">
            {message}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (isChunkError) {
                window.location.reload();
                return;
              }
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {isChunkError ? "Reload page" : "Try again"}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

/** Studio-controlled head extras (GA4, verification tags). Never lets a settings hiccup break a page. */
async function loadSiteConfig(): Promise<PublicSiteConfig | null> {
  try {
    return await unwrap(getPublicSiteConfigFn());
  } catch {
    return null;
  }
}

/** Maintenance switch. Fails open: a settings hiccup must never take the whole site down. */
async function loadSiteAccess(): Promise<{ maintenance: boolean; message: string } | null> {
  try {
    return await unwrap(getSiteAccessFn());
  } catch {
    return null;
  }
}

/** Shown when the theme can't be read, so a database hiccup never changes the site's look. */
const FALLBACK_THEME: PublicTheme = {
  slug: DEFAULT_THEME.slug,
  name: DEFAULT_THEME.name,
  nameAm: DEFAULT_THEME.nameAm,
  config: DEFAULT_THEME.config,
  source: "default",
  until: null,
  nextChangeAt: null,
  platformName: DEFAULT_THEME.name,
  choices: [],
  locked: false,
  version: "fallback",
};

/** The platform theme for the first paint. */
async function loadTheme(): Promise<PublicTheme> {
  try {
    return await unwrap(getPublicThemeFn());
  } catch {
    return FALLBACK_THEME;
  }
}

/** Published site copy for the first paint; the built-in text if it can't be read. */
async function loadContent() {
  try {
    return await unwrap(getSiteContentFn());
  } catch {
    return undefined;
  }
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => {
    const [site, theme, content, access] = await Promise.all([
      loadSiteConfig(),
      loadTheme(),
      loadContent(),
      loadSiteAccess(),
    ]);
    return { site, theme, content, access };
  },
  staleTime: Infinity,
  shouldReload: false,
  head: ({ loaderData }) => {
    const shown = loaderData?.theme;
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { title: DEFAULT_SEO_TITLE },
        {
          name: "description",
          content: DEFAULT_SEO_DESCRIPTION,
        },
        { name: "keywords", content: PRIMARY_KEYWORDS },
        { name: "author", content: "Study2Earn" },
        {
          name: "robots",
          content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
        },
        // Open Graph
        { property: "og:site_name", content: loaderData?.site?.siteName || SITE_NAME },
        { property: "og:title", content: DEFAULT_SEO_TITLE },
        {
          property: "og:description",
          content: DEFAULT_SEO_DESCRIPTION,
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: SITE_URL },
        { property: "og:image", content: defaultShareImage(loaderData?.site, SITE_URL) },
        { property: "og:image:alt", content: "Study2Earn Ethiopian University Exit Exam Prep" },
        { property: "og:locale", content: "en_US" },
        { property: "og:locale:alternate", content: "am_ET" },
        // Twitter
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:site", content: twitterHandle(loaderData?.site) },
        { name: "twitter:creator", content: twitterHandle(loaderData?.site) },
        { name: "twitter:title", content: DEFAULT_SEO_TITLE },
        {
          name: "twitter:description",
          content: DEFAULT_SEO_DESCRIPTION,
        },
        { name: "twitter:image", content: defaultShareImage(loaderData?.site, SITE_URL) },
        // Regional Geo Targeting (Ethiopia)
        { name: "geo.region", content: "ET" },
        { name: "geo.placename", content: "Addis Ababa" },
        { name: "target-country", content: "Ethiopia" },
        // Mobile & PWA Theme
        {
          name: "theme-color",
          content: shown ? themeColorMeta(shown.config) : "#1e3a8a",
        },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
        { name: "apple-mobile-web-app-title", content: "Study2Earn" },
        ...siteVerificationMeta(loaderData?.site),
      ],
      scripts: ga4HeadScripts(loaderData?.site),
      links: [
        // No canonical or language alternates here: these links would be added to every page.
        // Each page sets its own through buildSeoHead.
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "icon", type: "image/png", sizes: "32x32", href: "/brand/png/favicon-32.png" },
        { rel: "icon", type: "image/png", sizes: "16x16", href: "/brand/png/favicon-16.png" },
        { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
        { rel: "manifest", href: "/manifest.json" },
        { rel: "stylesheet", href: appCss },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        // Preload the font CSS — non-blocking: browser fetches it in background,
        // swaps fonts in when ready. Eliminates the render-blocking stylesheet.
        {
          rel: "preload",
          as: "style",
          href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=Noto+Sans+Ethiopic:wght@400;600;700&display=swap",
        },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=Noto+Sans+Ethiopic:wght@400;600;700&display=swap",
        },
        // Extra fonts of the active platform theme, if it uses any.
        ...(shown && fontsHref(shown.config)
          ? [{ rel: "stylesheet", href: fontsHref(shown.config)! }]
          : []),
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

// Dark or light before first paint: the visitor's own choice, else the theme's default.
const THEME_SCRIPT = `try{var p=localStorage.getItem('study2earn-theme'),d=document.documentElement;if(p==='dark'||(p!=='light'&&d.getAttribute('data-s2e-default-mode')==='dark'))d.classList.add('dark');}catch(e){}`;

const ROOT_STRUCTURED_DATA = [
  buildWebSiteSchema(),
  buildEducationalOrgSchema(),
  buildWebApplicationSchema(),
];

const StaticThemeStyle = memo(
  function StaticThemeStyle({ initialCss }: { initialCss: string }) {
    return (
      <style
        id={THEME_STYLE_ID}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: initialCss }}
      />
    );
  },
  () => true,
);

function RootShell({ children }: { children: ReactNode }) {
  const data = useRouterState({
    select: (s) => s.matches[0]?.loaderData as { theme?: PublicTheme | null } | undefined,
  });
  const theme = data?.theme ?? null;
  const themeCss = theme ? buildThemeCss(theme.config) : "";
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-s2e-theme={themeCss ? theme!.slug : undefined}
      data-s2e-default-mode={theme?.config.defaultMode ?? "light"}
    >
      <head>
        <HeadContent />
        {/* StaticThemeStyle prevents re-renders from overwriting ThemeProvider updates. */}
        <StaticThemeStyle initialCss={themeCss} />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ROOT_STRUCTURED_DATA) }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function ScrollToTop() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

/** Sign-in and the admin console stay reachable during maintenance, so staff can switch it off. */
function isMaintenanceExempt(pathname: string) {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/auth/")
  );
}

function MaintenanceScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <h1 className="font-serif text-2xl font-semibold text-foreground">Back shortly</h1>
        <p className="mt-3 text-sm text-muted-foreground">{message}</p>
      </div>
    </main>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const data = Route.useLoaderData();
  const site = data?.site ?? null;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const inMaintenance = !!data?.access?.maintenance && !isMaintenanceExempt(pathname);
  // Pages shown inside a studio theme preview must not record or prompt anything. (These render
  // nothing, so skipping them in the preview can't upset hydration.)
  const previewing = isThemePreview();

  // Auto-reload once if Vite fails to preload a hashed chunk replaced by a newer deploy.
  useEffect(() => {
    const onPreloadError = (event: Event) => {
      if (tryReloadForNewVersion()) event.preventDefault();
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider initial={data?.theme ?? null}>
        <ScrollToTop />
        {!previewing && (
          <>
            <NotificationWatcher />
            <AdSenseLoader publisherId={site?.adsensePublisherId} />
            <SiteAnalytics measurementId={site?.ga4MeasurementId} />
            <PwaRegister />
            <PublishSync />
          </>
        )}
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        {inMaintenance ? <MaintenanceScreen message={data?.access?.message ?? ""} /> : <Outlet />}
        <ThemeGlobalDecor />
        <Toaster richColors position="top-right" />
        <AuthDialogHost />
        <SessionBridge />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
