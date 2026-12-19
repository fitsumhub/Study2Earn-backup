import { useSyncExternalStore } from "react";

import {
  DEFAULT_REFERRAL_CONTROL,
  readReferralAwards,
  readReferralControl,
  readReferralLedger,
  subscribeReferralControl,
  type ReferralAward,
  type ReferralControl,
  type ReferralLedgerEntry,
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
const ledgerStore = makeStore<ReferralLedgerEntry[]>(readReferralLedger, []);
const awardsStore = makeStore<ReferralAward[]>(readReferralAwards, []);

export const useReferralControl = () =>
  useSyncExternalStore(controlStore.subscribe, controlStore.get, controlStore.server);
export const useReferralLedger = () =>
  useSyncExternalStore(ledgerStore.subscribe, ledgerStore.get, ledgerStore.server);
export const useReferralAwards = () =>
  useSyncExternalStore(awardsStore.subscribe, awardsStore.get, awardsStore.server);
