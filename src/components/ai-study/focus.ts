import type React from "react";

/**
 * After a mouse click on one of the deck's buttons, let go of focus so Space flips the card
 * instead of pressing that button again. A click made with the keyboard (`detail` 0) keeps focus
 * where the keyboard user is.
 */
export function releaseFocusAfterClick(e: React.MouseEvent<HTMLElement>) {
  if (e.detail === 0) return;
  (e.target as HTMLElement).closest("button")?.blur();
}
