import { useEffect, useMemo, useState } from "react";

import { useRewardsControl } from "@/hooks/use-rewards-control";
import { cashRewardXp } from "@/lib/live-rates";
import { readAdminData, subscribeAdminData } from "@/lib/admin-store";
import type { AdminReward } from "@/lib/admin-types";
import { rewards as fallbackRewards } from "@/lib/mock-data";
import { readPublicSlice } from "@/lib/publish-client";

export type CatalogReward = {
  id: string;
  title: string;
  xp: number;
  tag: string;
  imageUrl?: string;
  description?: string;
};

function toCatalog(rewards: AdminReward[]): CatalogReward[] {
  return rewards
    .filter((r) => r.active)
    .map((r) => ({
      id: r.id,
      title: r.title,
      xp: r.xp,
      tag: r.tag,
      imageUrl: r.imageUrl,
      description: r.description,
    }));
}

function getFallbackCatalog(): CatalogReward[] {
  return fallbackRewards.map((r, i) => ({
    id: `mock-${i}`,
    title: r.title,
    xp: r.xp,
    tag: r.tag,
    description: (r as { description?: string }).description,
  }));
}

export function useRewardsCatalog() {
  const [catalog, setCatalog] = useState<CatalogReward[]>(getFallbackCatalog());

  useEffect(() => {
    const sync = () => {
      const pub = readPublicSlice<AdminReward[]>("admin.rewards");
      if (pub !== null) {
        setCatalog(toCatalog(Array.isArray(pub) ? pub : []));
        return;
      }
      // Check whether admin.rewards has ever been stored in localStorage/editor state;
      // if so, honor an intentionally empty/all-paused catalog instead of resurrecting mocks.
      let hasStored = false;
      try {
        const raw = localStorage.getItem("study2earn-admin-data");
        if (raw) {
          const parsed = JSON.parse(raw) as { rewards?: unknown };
          hasStored = Array.isArray(parsed?.rewards);
        }
      } catch {
        hasStored = false;
      }
      if (hasStored) {
        setCatalog(toCatalog(readAdminData().rewards));
        return;
      }
      const active = toCatalog(readAdminData().rewards);
      setCatalog(active.length > 0 ? active : getFallbackCatalog());
    };
    sync();
    return subscribeAdminData(sync);
  }, []);

  // Cash payouts are priced from the current rate, not from the number stored with the reward.
  const { config } = useRewardsControl();
  return useMemo(
    () => catalog.map((r) => ({ ...r, xp: cashRewardXp(r, config) })),
    [catalog, config],
  );
}
