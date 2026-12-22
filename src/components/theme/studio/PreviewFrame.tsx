/**
 * A real page of the app in an iframe at a real device size, scaled to fit. The draft theme is
 * posted into it and applied by the same ThemeProvider students run, so what you see is what
 * they will get.
 */
import { Monitor, Moon, Smartphone, Sun, Tablet } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { fingerprint } from "@/lib/theme/engine";
import { PREVIEW_APPLY, PREVIEW_FRAME_NAME, PREVIEW_READY } from "@/lib/theme/preview";
import type { PublicTheme, ThemeConfig, ThemeMode } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

export const DEVICES = {
  desktop: { label: "Desktop", icon: Monitor, width: 1340, height: 820 },
  tablet: { label: "Tablet", icon: Tablet, width: 820, height: 1100 },
  mobile: { label: "Mobile", icon: Smartphone, width: 390, height: 800 },
} as const;
export type DeviceKey = keyof typeof DEVICES;

export const PREVIEW_PAGES: { path: string; label: string }[] = [
  { path: "/", label: "Homepage" },
  { path: "/dashboard", label: "Student dashboard" },
  { path: "/library", label: "Courses & books" },
  { path: "/ai-study", label: "Study materials (AI Study)" },
  { path: "/exams", label: "Mock exams" },
  { path: "/exams/emerging-tech/ch-1", label: "Exam interface" },
  { path: "/rewards", label: "Wallet & rewards" },
  { path: "/leaderboard", label: "Leaderboard" },
  { path: "/profile", label: "Profile & settings" },
  { path: "/blog", label: "Blog & past papers" },
  { path: "/theme-preview", label: "Components sheet" },
];

export function draftTheme(slug: string, name: string, config: ThemeConfig): PublicTheme {
  return {
    slug,
    name,
    nameAm: "",
    config,
    source: "default",
    until: null,
    nextChangeAt: null,
    platformName: name,
    choices: [],
    locked: false,
    version: fingerprint([slug, config]),
  };
}

export function PreviewFrame({
  theme,
  mode,
  path,
  device,
  className,
}: {
  theme: PublicTheme;
  mode: ThemeMode;
  path: string;
  device: DeviceKey;
  className?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const size = DEVICES[device];

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () =>
      setScale(
        Math.max(
          0.18,
          Math.min(1, (el.clientWidth - 20) / size.width, (el.clientHeight - 20) / size.height),
        ),
      );
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [size.width, size.height]);

  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage(
      { type: PREVIEW_APPLY, theme, mode },
      window.location.origin,
    );
  }, [theme, mode]);

  // The page inside announces itself once it can listen.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow)
        return;
      if (event.data?.type === PREVIEW_READY) send();
    };
    window.addEventListener("message", onMessage);
    send();
    return () => window.removeEventListener("message", onMessage);
  }, [send]);

  return (
    <div
      ref={box}
      className={cn("grid min-h-0 w-full min-w-0 place-items-center overflow-hidden", className)}
    >
      <div
        style={{ width: size.width * scale, height: size.height * scale }}
        className="overflow-hidden rounded-xl border border-border bg-card shadow-lg"
      >
        <iframe
          ref={frame}
          key={path}
          name={PREVIEW_FRAME_NAME}
          src={path}
          title={`${size.label} preview of ${theme.name}`}
          onLoad={send}
          style={{
            width: size.width,
            height: size.height,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            border: 0,
          }}
        />
      </div>
    </div>
  );
}

export function PreviewControls({
  device,
  onDevice,
  path,
  onPath,
  mode,
  onMode,
}: {
  device: DeviceKey;
  onDevice: (d: DeviceKey) => void;
  path: string;
  onPath: (p: string) => void;
  mode: ThemeMode;
  onMode: (m: ThemeMode) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Device size"
        className="flex rounded-lg border border-border bg-muted/50 p-0.5"
      >
        {(Object.keys(DEVICES) as DeviceKey[]).map((key) => {
          const Icon = DEVICES[key].icon;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onDevice(key)}
              aria-pressed={device === key}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold",
                device === key
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{DEVICES[key].label}</span>
              <span className="sr-only sm:hidden">{DEVICES[key].label}</span>
            </button>
          );
        })}
      </div>
      <label
        htmlFor="preview-page-select"
        className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
      >
        <span className="sr-only sm:not-sr-only">Page</span>
        <select
          id="preview-page-select"
          name="previewPage"
          value={path}
          onChange={(e) => onPath(e.target.value)}
          className="h-8 rounded-lg border border-border bg-card px-2 text-xs font-medium text-foreground"
        >
          {PREVIEW_PAGES.map((p) => (
            <option key={p.path} value={p.path}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => onMode(mode === "dark" ? "light" : "dark")}
        className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground"
        aria-label={`Previewing ${mode} mode; switch`}
      >
        {mode === "dark" ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
        {mode === "dark" ? "Dark" : "Light"}
      </button>
    </div>
  );
}
