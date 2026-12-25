/**
 * What an admin screen may show and allow when a request fails. Pure, so it can be tested
 * without a browser.
 */

// The browser's own messages, whole: a server explanation that mentions fetching is kept.
const NETWORK =
  /^(failed to fetch|networkerror when attempting to fetch resource|load failed|fetch failed|network request failed)\.?( \(.*\))?$/i;
const UNREADABLE =
  /^(unexpected token|unexpected end of json|unexpected non-whitespace|json\.parse:)/i;

/** A failed request in words an admin can act on; the server's own explanation is kept. */
export function requestErrorText(error: unknown): string {
  const message =
    error && typeof error === "object" && "message" in error ? String(error.message) : "";
  if (NETWORK.test(message)) return "Connection problem. Try again.";
  if (UNREADABLE.test(message)) return "The server sent an unreadable reply. Try again.";
  return message || "Something went wrong. Try again.";
}

export type PanelState = "loading" | "failed" | "stale" | "ready";

/** "stale": older data is on screen and the last attempt to refresh it failed. */
export function panelState(p: {
  hasData: boolean;
  loading: boolean;
  error: string | null;
}): PanelState {
  if (p.hasData) return p.error ? "stale" : "ready";
  if (p.loading || !p.error) return "loading";
  return "failed";
}

/** Editing, saving and publishing are only safe on the selected prompt's own loaded content. */
export function promptEditorState(p: {
  selected: string;
  loaded: string | null;
  loading: boolean;
  failed: boolean;
}): "loading" | "failed" | "ready" {
  if (p.loading) return "loading";
  if (p.failed) return "failed";
  return p.loaded === p.selected ? "ready" : "loading";
}
