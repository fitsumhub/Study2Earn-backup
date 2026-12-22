/** The visitor's own choices: a theme from those the admin offers, and light or dark. */
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { useTheme } from "@/hooks/use-theme";
import { USER_THEME_COOKIE, type ModePreference } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { useActiveTheme } from "./ThemeProvider";

const OPTIONS: { value: ModePreference; label: string; hint: string; icon: typeof Sun }[] = [
  {
    value: "platform",
    label: "Automatic light or dark",
    hint: "Follows the theme's own setting",
    icon: Monitor,
  },
  { value: "light", label: "Light mode", hint: "Always bright", icon: Sun },
  { value: "dark", label: "Dark mode", hint: "Easier on the eyes at night", icon: Moon },
];

function readPick(): string {
  const pair = document.cookie.split("; ").find((c) => c.startsWith(`${USER_THEME_COOKIE}=`));
  return pair?.slice(USER_THEME_COOKIE.length + 1) ?? "";
}

/** The themes the administrator offers. Nothing is shown when there are none. */
function ThemePicker() {
  const { theme, refresh } = useActiveTheme();
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => setPick(readPick()), []);
  if (pick === null || !theme?.choices.length) return null;

  const current = theme.choices.some((c) => c.slug === pick) ? pick : "";
  const choose = (slug: string) => {
    const age = slug ? 31_536_000 : 0;
    document.cookie = `${USER_THEME_COOKIE}=${slug}; path=/; max-age=${age}; samesite=lax`;
    setPick(slug);
    refresh();
  };
  const options = [{ slug: "", name: "Platform default", swatches: null }, ...theme.choices];

  return (
    <div className="mb-4">
      <h3 className="mb-2 text-sm font-semibold text-foreground">Theme</h3>
      <div role="radiogroup" aria-label="Theme" className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const active = current === o.slug;
          return (
            <button
              key={o.slug}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => choose(o.slug)}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold",
                active ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/50",
              )}
            >
              {o.swatches ? (
                <span className="flex shrink-0 -space-x-1" aria-hidden="true">
                  {o.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="size-4 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              ) : (
                <Monitor className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">{o.name}</span>
              {active && <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {theme.locked && (
        <p className="mt-2 text-xs text-muted-foreground">
          A special theme is running for everyone right now. Your pick returns when it ends.
        </p>
      )}
    </div>
  );
}

export function AppearancePreference() {
  const { preference, setPreference } = useTheme();
  const { theme, config } = useActiveTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? preference : "platform";

  return (
    <div>
      <ThemePicker />
      <div role="radiogroup" aria-label="Appearance" className="grid gap-2">
        {OPTIONS.map((o) => {
          const active = current === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setPreference(o.value)}
              className={cn(
                "relative flex items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold",
                active ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/50",
              )}
            >
              <o.icon
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  active ? "text-primary" : "text-muted-foreground",
                )}
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{o.label}</span>
                <span className="block text-xs text-muted-foreground">{o.hint}</span>
              </span>
              {active && (
                <Check
                  className="absolute right-2 top-2 size-3.5 text-primary"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {mounted && theme && (
        <p className="mt-3 text-xs text-muted-foreground">
          {theme.source === "personal" ? "Your theme: " : "Platform theme: "}
          <span className="font-semibold text-foreground">{theme.name}</span> (designed for{" "}
          {config.defaultMode} mode).
        </p>
      )}
    </div>
  );
}
