import { BookOpen, Check, Leaf, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { useStudyTheme } from "@/hooks/use-theme";
import { STUDY_MODE_THEMES } from "@/lib/theme/builtin-themes";
import type { StudyThemePreference, StudyThemeSlug, ThemeDefinition } from "@/lib/theme/types";
import { cn } from "@/lib/utils";
import { useActiveTheme } from "./ThemeProvider";

type StudyPresetView = {
  slug: StudyThemeSlug;
  theme: ThemeDefinition;
  badge: string;
  shortLabel: string;
  focusHint: string;
  icon: typeof Sun;
};

const PRESET_META: Record<
  StudyThemeSlug,
  { badge: string; shortLabel: string; focusHint: string; icon: typeof Sun }
> = {
  "study-paper": {
    badge: "Daylight focus",
    shortLabel: "Paper",
    focusHint: "Warm parchment canvas · easy on daytime eyes",
    icon: BookOpen,
  },
  "study-sage": {
    badge: "Calm focus",
    shortLabel: "Sage",
    focusHint: "Soft botanical contrast · zero visual motion",
    icon: Leaf,
  },
  "study-midnight": {
    badge: "Night prep",
    shortLabel: "Midnight",
    focusHint: "Low-glare charcoal dark · warm focus highlights",
    icon: Moon,
  },
};

export const STUDY_MODE_PRESETS: StudyPresetView[] = STUDY_MODE_THEMES.map((theme) => {
  const slug = theme.slug as StudyThemeSlug;
  return {
    slug,
    theme,
    ...PRESET_META[slug],
  };
});

function signatureColors(theme: ThemeDefinition) {
  const c = theme.config.colors;
  const dark = theme.config.defaultMode === "dark";
  return {
    bg: dark ? c.darkBackground : c.background,
    surface: dark ? c.darkSurface : c.surface,
    text: dark ? c.darkText : c.text,
    primary: c.primary,
    accent: c.accent,
    border: dark ? "rgba(255,255,255,0.14)" : c.border,
  };
}

/** Mini preview specimen rendered inside each student study-mode theme card. */
function MiniStudySpecimen({ theme }: { theme: ThemeDefinition }) {
  const p = signatureColors(theme);
  return (
    <div
      aria-hidden="true"
      className="mb-2.5 overflow-hidden rounded-lg border p-2"
      style={{ backgroundColor: p.bg, borderColor: p.border }}
    >
      <div
        className="rounded-md border px-2 py-1.5"
        style={{ backgroundColor: p.surface, borderColor: p.border }}
      >
        <div className="mb-1 flex items-center justify-between gap-1.5">
          <span
            className="inline-block h-1.5 w-9 rounded-full"
            style={{ backgroundColor: p.primary }}
          />
          <span
            className="inline-block size-2 rounded-full"
            style={{ backgroundColor: p.accent }}
          />
        </div>
        <div className="space-y-1">
          <span
            className="block h-1.5 w-4/5 rounded-full opacity-80"
            style={{ backgroundColor: p.text }}
          />
          <span
            className="block h-1.5 w-3/5 rounded-full opacity-45"
            style={{ backgroundColor: p.text }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Full 3-theme Study Mode picker section for the student Appearance card on `/profile`.
 */
export function StudyModeThemeSection() {
  const { studyTheme, setStudyTheme } = useStudyTheme();
  const { platformTheme } = useActiveTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const current: StudyThemePreference = mounted ? studyTheme : "platform";
  const headingId = useId();

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 id={headingId} className="text-sm font-semibold text-foreground">
            Student study mode themes
          </h3>
          <p className="text-xs text-muted-foreground">
            Switch to a distraction-free reading palette for your browser.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
          3 best presets
        </span>
      </div>

      <div role="radiogroup" aria-labelledby={headingId} className="space-y-2">
        {/* Reset to site-wide platform theme */}
        <button
          type="button"
          role="radio"
          aria-checked={current === "platform"}
          onClick={() => setStudyTheme("platform")}
          className={cn(
            "relative flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold",
            current === "platform"
              ? "border-primary bg-primary/5"
              : "border-border bg-card hover:bg-muted/50",
          )}
        >
          <Monitor
            className={cn(
              "size-4 shrink-0",
              current === "platform" ? "text-primary" : "text-muted-foreground",
            )}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-foreground">
              Platform theme default
            </span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {mounted && platformTheme
                ? `Use ${platformTheme.name} with site decorations`
                : "Follow the site-wide look"}
            </span>
          </span>
          {current === "platform" && (
            <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          )}
        </button>

        {/* 3 Curated Student Study Mode Theme Cards */}
        <div className="grid gap-2 sm:grid-cols-3">
          {STUDY_MODE_PRESETS.map((preset) => {
            const active = current === preset.slug;
            const Icon = preset.icon;
            return (
              <button
                key={preset.slug}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setStudyTheme(preset.slug)}
                className={cn(
                  "group relative flex flex-col rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold",
                  active
                    ? "border-primary bg-primary/5 shadow-xs"
                    : "border-border bg-card hover:-translate-y-0.5 hover:bg-muted/40 hover:shadow-xs",
                )}
              >
                <MiniStudySpecimen theme={preset.theme} />

                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-3.5 top-3.5 grid size-4.5 place-items-center rounded-full bg-primary text-primary-foreground shadow-xs"
                  >
                    <Check className="size-3" />
                  </span>
                )}

                <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-foreground">
                  <Icon
                    className={cn(
                      "size-3.5 shrink-0",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                  {preset.theme.name}
                </span>

                <span className="mt-0.5 text-[10px] font-medium text-primary/90">
                  {preset.badge}
                </span>
                <span className="mt-1 text-[11px] leading-snug text-muted-foreground">
                  {preset.focusHint}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Compact popover theme picker for inside the AI Study Workspace header.
 * Lets students swap among the 3 distraction-free study themes without leaving their notes.
 */
export function StudyModeThemePopover() {
  const { studyTheme, setStudyTheme } = useStudyTheme();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current: StudyThemePreference = mounted ? studyTheme : "platform";
  const activePreset = STUDY_MODE_PRESETS.find((p) => p.slug === current);
  const activeSwatch = activePreset ? signatureColors(activePreset.theme) : null;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Study mode themes"
        title="Switch distraction-free study mode theme"
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold",
          activePreset
            ? "border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15"
            : "border-border bg-card text-slate-600 hover:bg-muted hover:text-foreground dark:text-slate-300",
        )}
      >
        <Palette className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">{activePreset ? activePreset.shortLabel : "Theme"}</span>
        {activeSwatch && (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full border border-black/15 dark:border-white/25"
            style={{ backgroundColor: activeSwatch.primary }}
          />
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Student study mode themes"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-lg"
        >
          <div className="mb-1.5 flex items-center justify-between px-2 pt-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Study mode themes
            </span>
            <span className="text-[10px] font-medium text-muted-foreground">Focus</span>
          </div>

          <div className="space-y-1">
            {STUDY_MODE_PRESETS.map((preset) => {
              const active = current === preset.slug;
              const p = signatureColors(preset.theme);
              const Icon = preset.icon;
              return (
                <button
                  key={preset.slug}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    setStudyTheme(preset.slug);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                    active ? "bg-primary/10 text-foreground" : "hover:bg-muted/70",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-lg border"
                    style={{ backgroundColor: p.bg, borderColor: p.border, color: p.primary }}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      {preset.theme.name}
                      <span className="rounded bg-muted px-1 py-0.2 text-[10px] font-medium text-muted-foreground">
                        {preset.badge}
                      </span>
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {preset.focusHint}
                    </span>
                  </span>
                  {active && (
                    <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 border-t border-border pt-1.5">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={current === "platform"}
              onClick={() => {
                setStudyTheme("platform");
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors",
                current === "platform"
                  ? "bg-primary/10 font-semibold text-foreground"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              )}
            >
              <span className="inline-flex items-center gap-2">
                <Monitor className="size-3.5" aria-hidden="true" />
                Platform default theme
              </span>
              {current === "platform" && <Check className="size-3.5 text-primary" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
