/** Full-screen preview of one theme on real pages, with Apply / Cancel. */
import { Check, Loader2, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { ThemeMode, ThemeRecord } from "@/lib/theme/types";

import { draftTheme, PreviewControls, PreviewFrame, type DeviceKey } from "./PreviewFrame";

export function PreviewDialog({
  theme,
  isActive,
  applying,
  onApply,
  onCustomize,
  onClose,
}: {
  theme: ThemeRecord | null;
  isActive: boolean;
  applying: boolean;
  onApply: (slug: string) => void;
  onCustomize: (slug: string) => void;
  onClose: () => void;
}) {
  const [device, setDevice] = useState<DeviceKey>("desktop");
  const [path, setPath] = useState("/");
  const [mode, setMode] = useState<ThemeMode>("light");
  const slug = theme?.slug;

  useEffect(() => {
    if (!theme) return;
    setMode(theme.config.defaultMode);
    setPath("/");
    if (window.innerWidth < 700) setDevice("mobile");
    // Only when a different theme is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const draft = useMemo(
    () => (theme ? draftTheme(theme.slug, theme.name, theme.config) : null),
    [theme],
  );

  return (
    <Dialog open={!!theme} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[94dvh] w-[96vw] max-w-[1500px] flex-col gap-3 p-3 sm:p-4">
        {theme && draft && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
              <div className="min-w-0">
                <DialogTitle className="truncate font-serif text-lg">
                  Preview: {theme.name}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Real pages of the site with this theme. Only you can see it until you apply it.
                </DialogDescription>
              </div>
              <PreviewControls
                device={device}
                onDevice={setDevice}
                path={path}
                onPath={setPath}
                mode={mode}
                onMode={setMode}
              />
            </div>
            <PreviewFrame
              theme={draft}
              mode={mode}
              path={path}
              device={device}
              className="flex-1 rounded-xl bg-muted/40 p-2"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="outline" onClick={() => onCustomize(theme.slug)} className="gap-2">
                <SlidersHorizontal className="size-4" /> Customize
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  onClick={() => onApply(theme.slug)}
                  disabled={!theme.enabled || isActive || applying}
                  className="gap-2"
                >
                  {applying ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Check className="size-4" />
                  )}
                  {isActive
                    ? "Already the platform theme"
                    : theme.enabled
                      ? "Apply theme"
                      : "Enable it to apply"}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
