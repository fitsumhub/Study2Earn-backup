import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { unwrap } from "@/lib/api/client";
import {
  adminSaveLeaderboardConfigFn,
  getLeaderboardConfigFn,
} from "@/lib/api/leaderboard.functions";
import {
  DEFAULT_LEADERBOARD_REWARDS,
  type LeaderboardPrize,
  type LeaderboardRewardsConfig,
} from "@/lib/leaderboard-config";

function nextPrizeId() {
  return `prize-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export const LEADERBOARD_CONFIG_QUERY_KEY = ["platform", "leaderboard-config"] as const;

/**
 * Postgres-backed access to the Leaderboard's Yearly grand-prize config (zero localStorage).
 * Admins edit a local draft and call `save()` to persist cleanly into `site_settings`.
 */
export function useLeaderboardPrizes(override?: LeaderboardRewardsConfig) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: LEADERBOARD_CONFIG_QUERY_KEY,
    queryFn: () => unwrap(getLeaderboardConfigFn()),
    staleTime: 60_000,
    enabled: !override,
  });

  const serverConfig = override ?? query.data?.prizes ?? DEFAULT_LEADERBOARD_REWARDS;
  const [draft, setDraft] = useState<LeaderboardRewardsConfig>(serverConfig);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty) setDraft(serverConfig);
  }, [serverConfig, dirty]);

  const updateMeta = useCallback(
    (patch: Partial<Pick<LeaderboardRewardsConfig, "tagline" | "description">>) => {
      setDirty(true);
      setDraft((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const addPrize = useCallback(() => {
    setDirty(true);
    setDraft((prev) => {
      const prize: LeaderboardPrize = {
        id: nextPrizeId(),
        rankLabel: `#${prev.prizes.length + 1}`,
        title: "New prize",
        icon: "gift",
        tint: "slate",
      };
      return { ...prev, prizes: [...prev.prizes, prize] };
    });
  }, []);

  const updatePrize = useCallback((id: string, patch: Partial<Omit<LeaderboardPrize, "id">>) => {
    setDirty(true);
    setDraft((prev) => ({
      ...prev,
      prizes: prev.prizes.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const removePrize = useCallback((id: string) => {
    setDirty(true);
    setDraft((prev) => ({ ...prev, prizes: prev.prizes.filter((p) => p.id !== id) }));
  }, []);

  const movePrize = useCallback((id: string, direction: "up" | "down") => {
    setDirty(true);
    setDraft((prev) => {
      const index = prev.prizes.findIndex((p) => p.id === id);
      const target = direction === "up" ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= prev.prizes.length) return prev;
      const prizes = [...prev.prizes];
      [prizes[index], prizes[target]] = [prizes[target], prizes[index]];
      return { ...prev, prizes };
    });
  }, []);

  const resetToDefaults = useCallback(() => {
    setDirty(true);
    setDraft(DEFAULT_LEADERBOARD_REWARDS);
  }, []);

  const discard = useCallback(() => {
    setDraft(serverConfig);
    setDirty(false);
  }, [serverConfig]);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const saved = await unwrap(adminSaveLeaderboardConfigFn({ data: { prizes: draft } }));
      setDraft(saved.prizes);
      setDirty(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: LEADERBOARD_CONFIG_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["platform", "leaderboard"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "leaderboard-overview"] }),
      ]);
      return saved.prizes;
    } finally {
      setSaving(false);
    }
  }, [draft, queryClient]);

  return {
    config: dirty ? draft : serverConfig,
    loading: !override && query.isPending,
    dirty,
    saving,
    updateMeta,
    addPrize,
    updatePrize,
    removePrize,
    movePrize,
    resetToDefaults,
    discard,
    save,
  };
}
