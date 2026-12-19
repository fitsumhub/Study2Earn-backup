/**
 * Keeps every open page showing the platform theme. The server renders the current theme into the
 * first response (no flash); afterwards this provider checks for changes (every 30 s, on focus, at
 * the next scheduled switch, and instantly from other tabs) and swaps the tokens without a reload.
 * Inside a studio preview iframe it shows the draft the studio sends instead.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { getPublicThemeFn } from "@/lib/api/theme.functions";
import { unwrap } from "@/lib/api/client";
import { BUILTIN_BY_SLUG, CLASSIC } from "@/lib/theme/builtin-themes";
import {
  buildThemeCss,
  fontsHref,
  isClassicLook,
  mergeConfig,
  themeColorMeta,
} from "@/lib/theme/engine";
import { isThemePreview, PREVIEW_APPLY, PREVIEW_READY } from "@/lib/theme/preview";
import type { PublicTheme, StudyThemePreference, ThemeConfig, ThemeMode } from "@/lib/theme/types";
import { applyMode, syncMode, useStudyTheme, MODE_CHANGE_EVENT } from "@/hooks/use-theme";

export const PLATFORM_THEME_KEY = ["s2e", "platform-theme"] as const;
export const THEME_CHANNEL = "study2earn-platform-theme";

export const THEME_STYLE_ID = "s2e-theme-style";
const FONTS_ID = "s2e-theme-fonts-live";

type ThemeContextValue = {
  theme: PublicTheme | null;
  platformTheme: PublicTheme | null;
  studyTheme: StudyThemePreference;
  config: ThemeConfig;
  /** The untouched original look: no decorations, no tokens. */
  isClassic: boolean;
  preview: boolean;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: null,
  platformTheme: null,
  studyTheme: "platform",
  config: CLASSIC.config,
  isClassic: true,
  preview: false,
});

export const useActiveTheme = () => useContext(ThemeContext);

/** Tell other tabs of this browser that the theme changed, so they update at once. */
export function announceThemeChange() {
  try {
    const channel = new BroadcastChannel(THEME_CHANNEL);
    channel.postMessage("changed");
    channel.close();
  } catch {
    /* older browsers still catch up by polling */
  }
}

function applyToDocument(theme: PublicTheme) {
  const root = document.documentElement;
  const css = buildThemeCss(theme.config);
  let style = document.getElementById(THEME_STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = THEME_STYLE_ID;
    document.head.appendChild(style);
  }
  if (style.textContent !== css) style.textContent = css;

  if (css) root.setAttribute("data-s2e-theme", theme.slug);
  else root.removeAttribute("data-s2e-theme");
  root.setAttribute("data-s2e-default-mode", theme.config.defaultMode);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", themeColorMeta(theme.config));

  const href = fontsHref(theme.config);
  let link = document.getElementById(FONTS_ID) as HTMLLinkElement | null;
  if (!href) link?.remove();
  else {
    if (!link) {
      link = document.createElement("link");
      link.id = FONTS_ID;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    if (link.href !== href) link.href = href;
  }
}

export function ThemeProvider({
  initial,
  children,
}: {
  initial: PublicTheme | null;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState(false);
  const [draft, setDraft] = useState<{ theme: PublicTheme; mode: ThemeMode } | null>(null);

  const query = useQuery({
    queryKey: PLATFORM_THEME_KEY,
    queryFn: async () => unwrap(getPublicThemeFn()),
    initialData: initial ?? undefined,
    enabled: !preview,
    staleTime: 5_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: "always",
    retry: false,
  });

  // A reloaded route (sign-in, navigation invalidation) brings a fresh theme with it.
  useEffect(() => {
    if (initial) queryClient.setQueryData(PLATFORM_THEME_KEY, initial);
  }, [initial, queryClient]);

  const { studyTheme } = useStudyTheme();
  const platformTheme = (preview && draft ? draft.theme : (query.data ?? initial)) ?? null;
  const theme = useMemo<PublicTheme | null>(() => {
    if (preview || studyTheme === "platform") return platformTheme;
    const preset = BUILTIN_BY_SLUG.get(studyTheme);
    if (!preset) return platformTheme;
    return {
      slug: preset.slug,
      name: preset.name,
      nameAm: preset.nameAm,
      config: preset.config,
      source: "default",
      until: null,
      nextChangeAt: platformTheme?.nextChangeAt ?? null,
      version: `${preset.slug}:${platformTheme?.version ?? "study"}`,
    };
  }, [preview, studyTheme, platformTheme]);
  const config = theme?.config ?? CLASSIC.config;
  const nextChangeAt = theme?.nextChangeAt ?? null;
  const version = theme?.version ?? "";

  useLayoutEffect(() => {
    if (!theme) return;
    applyToDocument(theme);
    if (preview && draft) {
      applyMode(draft.mode);
      window.dispatchEvent(new Event(MODE_CHANGE_EVENT));
    } else {
      syncMode();
    }
    // `version` stands for everything visible in `theme`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, studyTheme, preview, draft?.mode]);

  // Studio changes made in another tab of this browser.
  useEffect(() => {
    if (preview || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(THEME_CHANNEL);
    channel.onmessage = () => void queryClient.invalidateQueries({ queryKey: PLATFORM_THEME_KEY });
    return () => channel.close();
  }, [preview, queryClient]);

  // Switch on time when a schedule starts or ends while the page is open.
  useEffect(() => {
    if (preview || !nextChangeAt) return;
    const wait = Date.parse(nextChangeAt) - Date.now();
    if (!Number.isFinite(wait) || wait > 6 * 3_600_000) return;
    const id = window.setTimeout(
      () => void queryClient.invalidateQueries({ queryKey: PLATFORM_THEME_KEY }),
      Math.max(0, wait) + 1500,
    );
    return () => window.clearTimeout(id);
  }, [preview, nextChangeAt, queryClient]);

  // Studio preview: take drafts from the parent window (same origin only).
  useEffect(() => {
    if (!isThemePreview()) return;
    setPreview(true);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      if (event.data?.type !== PREVIEW_APPLY || !event.data.theme) return;
      const incoming = event.data.theme as PublicTheme;
      const safe = { ...incoming, config: mergeConfig(CLASSIC.config, incoming.config) };
      setDraft({
        theme: safe,
        mode:
          event.data.mode === "dark" || event.data.mode === "light"
            ? event.data.mode
            : safe.config.defaultMode,
      });
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      platformTheme,
      studyTheme: preview ? "platform" : studyTheme,
      config,
      isClassic: isClassicLook(config),
      preview,
    }),
    [theme, platformTheme, studyTheme, config, preview],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
