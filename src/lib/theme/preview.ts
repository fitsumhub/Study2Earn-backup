/**
 * The studio previews real pages inside an iframe with this window name (a name survives
 * in-frame navigation). While previewing, pages must not record anything: no analytics, no saved
 * sessions, no exam attempts.
 */
export const PREVIEW_FRAME_NAME = "study2earn-theme-preview";

export function isThemePreview(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.name === PREVIEW_FRAME_NAME && window.parent !== window;
  } catch {
    return false;
  }
}

export const PREVIEW_READY = "s2e-preview-ready";
export const PREVIEW_APPLY = "s2e-preview-apply";
