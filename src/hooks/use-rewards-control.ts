import { useCallback, useSyncExternalStore } from "react";

import {
  DEFAULT_REWARDS_CONTROL,
  patchRewardsControl,
  readRewardsControl,
  resetRewardsControl,
  subscribeRewardsControl,
  writeRewardsControl,
  type RewardsControlConfig,
} from "@/lib/rewards-control-store";

let cached = DEFAULT_REWARDS_CONTROL;
let loaded = false;

function refresh() {
  cached = readRewardsControl();
  loaded = true;
}

function subscribe(cb: () => void) {
  refresh();
  return subscribeRewardsControl(() => {
    refresh();
    cb();
  });
}

function getSnapshot() {
  if (!loaded && typeof window !== "undefined") refresh();
  return cached;
}

function getServerSnapshot() {
  return DEFAULT_REWARDS_CONTROL;
}

export function useRewardsControl() {
  const config = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const update = useCallback((next: RewardsControlConfig) => {
    writeRewardsControl(next);
  }, []);

  const patch = useCallback((partial: Partial<RewardsControlConfig>) => {
    patchRewardsControl(partial);
  }, []);

  const reset = useCallback(() => {
    resetRewardsControl();
  }, []);

  return { config, update, patch, reset };
}
