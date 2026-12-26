/**
 * Unsaved admin edits. Kept outside the component so switching admin sections doesn't lose them,
 * and the browser warns before the tab is closed while anything is unsaved.
 */
import { useSyncExternalStore } from "react";

export function createDraftStore<T>() {
  let value: T | null = null;
  const listeners = new Set<() => void>();
  const warn = (e: BeforeUnloadEvent) => e.preventDefault();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return {
    get: () => value,
    set(next: T | null) {
      if (typeof window !== "undefined") {
        if (next !== null && value === null) window.addEventListener("beforeunload", warn);
        if (next === null) window.removeEventListener("beforeunload", warn);
      }
      value = next;
      listeners.forEach((l) => l());
    },
    use: () =>
      useSyncExternalStore(
        subscribe,
        () => value,
        () => null,
      ),
  };
}
