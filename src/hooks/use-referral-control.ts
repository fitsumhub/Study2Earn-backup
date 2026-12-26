import { useSyncExternalStore } from "react";

import {
  DEFAULT_REFERRAL_CONTROL,
  readReferralControl,
  subscribeReferralControl,
  type ReferralControl,
} from "@/lib/referral-control-store";

/** Returns a stable snapshot: re-parses only when the store emits a change. */
function makeStore<T>(read: () => T, fallback: T) {
  let cached = fallback;
  let loaded = false;
  const refresh = () => {
    cached = read();
    loaded = true;
  };
  return {
    subscribe(cb: () => void) {
      refresh();
      return subscribeReferralControl(() => {
        refresh();
        cb();
      });
    },
    get() {
      if (!loaded && typeof window !== "undefined") refresh();
      return cached;
    },
    server: () => fallback,
  };
}

const controlStore = makeStore<ReferralControl>(readReferralControl, DEFAULT_REFERRAL_CONTROL);

export const useReferralControl = () =>
  useSyncExternalStore(controlStore.subscribe, controlStore.get, controlStore.server);
