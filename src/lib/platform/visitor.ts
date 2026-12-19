/**
 * An anonymous, random id kept in the browser so a page view or download from the same device is
 * counted once, not on every refresh. It is never linked to a name or e-mail.
 */
const VISITOR_KEY = "study2earn-visitor";

export function visitorId(): string | null {
  try {
    let v = localStorage.getItem(VISITOR_KEY);
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, v);
    }
    return v;
  } catch {
    return null;
  }
}
