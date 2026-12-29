import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  DEFAULT_PROFILE_FRAMES,
  bulkSetFramesActive,
  deleteFrame,
  duplicateFrame,
  getMissingDefaultFrames,
  mergeMissingDefaultFrames,
  readFramesCatalog,
  resetFramesCatalog,
  saveFrame,
  subscribeFramesCatalog,
  toggleFrameActive,
  toggleFrameFeatured,
  updateFramePrice,
  type ProfileFrame,
} from "@/lib/frame-data";

let cachedFrames: ProfileFrame[] = DEFAULT_PROFILE_FRAMES;

function refreshFramesCache() {
  cachedFrames = readFramesCatalog();
}

function subscribe(callback: () => void) {
  refreshFramesCache();
  return subscribeFramesCatalog(() => {
    refreshFramesCache();
    callback();
  });
}

function getSnapshot(): ProfileFrame[] {
  return cachedFrames;
}

function getServerSnapshot(): ProfileFrame[] {
  return DEFAULT_PROFILE_FRAMES;
}

/**
 * Reactive hook to observe and manipulate the Profile Frames catalog across the app.
 * Any update (price change, frame creation, toggle, duplicate, bulk edit, reset)
 * automatically re-renders all consuming components in the admin dashboard and student store.
 */
export function useFramesCatalog() {
  const frames = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const activeFrames = useMemo(() => frames.filter((f) => f.active !== false), [frames]);
  const missingDefaults = useMemo(() => getMissingDefaultFrames(frames), [frames]);

  return {
    frames,
    activeFrames,
    missingDefaults,
    save: useCallback((frame: ProfileFrame) => saveFrame(frame), []),
    updatePrice: useCallback((id: string, price: number) => updateFramePrice(id, price), []),
    toggleActive: useCallback((id: string) => toggleFrameActive(id), []),
    toggleFeatured: useCallback((id: string) => toggleFrameFeatured(id), []),
    duplicate: useCallback((id: string) => duplicateFrame(id), []),
    bulkSetActive: useCallback(
      (ids: string[], active: boolean) => bulkSetFramesActive(ids, active),
      [],
    ),
    importMissingDefaults: useCallback(() => mergeMissingDefaultFrames(), []),
    remove: useCallback((id: string) => deleteFrame(id), []),
    reset: useCallback(() => resetFramesCatalog(), []),
  };
}
