/** The visitor's own choice: follow the platform theme, or always light / always dark. */
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { useTheme } from "@/hooks/use-theme";
import type { ModePreference } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { useActiveTheme } from "./ThemeProvider";
import { StudyModeThemeSection } from "./StudyModeThemeCards";

const OPTIONS: { value: ModePreference; label: string; hint: string; icon: typeof Sun }[] = [
  {
    value: "platform",
    label: "Follow platform theme",
    hint: "Uses the look Study2Earn chose",
    icon: Monitor,
  },
  { value: "light", label: "Light mode", hint: "Always bright", icon: Sun },
  { value: "dark", label: "Dark mode", hint: "Easier on the eyes at night", icon: Moon },
];

export function AppearancePreference() {
  const { preference, setPreference } = useTheme();
  const { theme, platformTheme, studyTheme, config } = useActiveTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? preference : "platform";
  const activeSiteTheme = platformTheme ?? theme;

  return (
    <div>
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

      <StudyModeThemeSection />

      {mounted && activeSiteTheme && (
        <p className="mt-3 text-xs text-muted-foreground">
          Platform theme:{" "}
          <span className="font-semibold text-foreground">{activeSiteTheme.name}</span>
          {studyTheme !== "platform" && theme ? (
            <>
              {" · "}Study mode active:{" "}
              <span className="font-semibold text-foreground">{theme.name}</span> (
              {config.defaultMode} default).
            </>
          ) : (
            <>
              {" "}
              (designed for {config.defaultMode} mode). Seasonal decorations follow the platform
              theme.
            </>
          )}
        </p>
      )}
    </div>
  );
}
