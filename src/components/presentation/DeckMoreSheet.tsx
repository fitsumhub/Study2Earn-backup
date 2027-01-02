import { Link } from "@tanstack/react-router";
import { Home, type LucideIcon } from "lucide-react";
import { Drawer } from "vaul";

import { cn } from "@/lib/utils";
import { PresentationTimer } from "./PresentationTimer";

export type DeckTool = {
  id: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  disabled?: boolean;
  /** Keeps the sheet open, for switches whose result shows on the tile itself. */
  staysOpen?: boolean;
  onSelect: () => void;
};

/**
 * Bottom sheet with every tool that does not fit on a small toolbar. It is mounted inside the deck
 * so that it uses the deck's colours and still shows in fullscreen.
 */
export function DeckMoreSheet({
  open,
  onOpenChange,
  container,
  tools,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  container: HTMLElement | null;
  tools: readonly DeckTool[];
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <Drawer.Portal container={container}>
        <Drawer.Overlay className="s2e-deck-chrome fixed inset-0 z-50 bg-black/60" />
        <Drawer.Content
          data-no-advance
          aria-describedby={undefined}
          className="s2e-deck-chrome s2e-deck-sheet fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] max-w-2xl flex-col rounded-t-2xl border border-b-0 border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel)] text-[var(--deck-chrome-text)] shadow-2xl outline-none"
        >
          <div
            className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-[var(--deck-chrome-muted)] opacity-50"
            aria-hidden="true"
          />
          <Drawer.Title className="px-5 pb-2 pt-3 font-serif text-lg font-bold">
            Presentation tools
          </Drawer.Title>

          <div className="overflow-y-auto overscroll-contain px-4 s2e-deck-scroll">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2 pb-3">
              {tools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  disabled={tool.disabled}
                  aria-pressed={tool.active}
                  onClick={() => {
                    if (!tool.staysOpen) onOpenChange(false);
                    tool.onSelect();
                  }}
                  className={cn(
                    "flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2 text-[13px] font-semibold leading-tight transition active:scale-[0.97] disabled:opacity-45",
                    tool.active
                      ? "border-[var(--deck-chrome-accent-border)] bg-[var(--deck-chrome-accent)] text-white"
                      : "border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] text-[var(--deck-chrome-text)]",
                  )}
                >
                  <tool.icon className="size-5" aria-hidden="true" />
                  {tool.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--deck-chrome-border)] py-3">
              <PresentationTimer large />
              <Link
                to="/"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] px-4 text-sm font-semibold"
              >
                <Home className="size-4" aria-hidden="true" />
                Exit presentation
              </Link>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
