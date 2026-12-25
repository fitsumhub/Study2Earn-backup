/**
 * What `/ai-study?set=…` should show when the set is not (yet) here. A set that is not one of the
 * signed-in account's reads the same as one that does not exist.
 */
export type SetLinkState = "loading" | "missing" | "load-failed" | null;

export function setLinkState(p: {
  requested: string | null;
  found: boolean;
  /** The set was here earlier: it was deleted while open. */
  openedBefore: boolean;
  /** The browser knows its local sets and whether someone is signed in. */
  ready: boolean;
  loggedIn: boolean;
  serverSets: "pending" | "loaded" | "failed";
}): SetLinkState {
  if (!p.requested || p.found || p.openedBefore) return null;
  if (!p.ready || (p.loggedIn && p.serverSets === "pending")) return "loading";
  return p.loggedIn && p.serverSets === "failed" ? "load-failed" : "missing";
}
