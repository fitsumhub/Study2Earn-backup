import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  "a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])";

/**
 * Keyboard focus for a panel. Focus moves into the panel when it opens, and back to the button that
 * opened it when it closes. A modal panel also keeps Tab inside, so focus never lands on something
 * the panel covers. The panel itself needs tabIndex={-1}. Focus starts there and not on a button, so
 * Space still means "next" for a presenter who has the theme studio open.
 */
export function usePanelFocus(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  { modal = false }: { modal?: boolean } = {},
) {
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const opener = document.activeElement;
    // After a mouse click the button must not get focus back: Space would open the panel again.
    const byKeyboard = opener instanceof HTMLElement && opener.matches(":focus-visible");
    panel.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (!modal || e.key !== "Tab") return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null,
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    panel.addEventListener("keydown", onKeyDown);

    return () => {
      panel.removeEventListener("keydown", onKeyDown);
      const at = document.activeElement;
      const lost = !at || at === document.body || panel.contains(at);
      if (lost && byKeyboard && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [modal, open, ref]);
}
