/**
 * The signed-in account and its XP, as the server reports them. Anything that earns or spends XP
 * calls `useRefreshWallet()` afterwards; nothing computes a balance in the browser.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useCallback } from "react";

import { sessionQueryOptions } from "@/hooks/use-platform-session";
import { unwrap } from "@/lib/api/client";
import { getWalletFn } from "@/lib/api/money.functions";

export const WALLET_KEY = ["platform", "wallet"] as const;

export function useServerUser() {
  const query = useQuery(sessionQueryOptions);
  const hydrated = useHydrated();
  return {
    user: hydrated ? (query.data ?? null) : null,
    loading: !hydrated || query.isPending,
  };
}

export function useServerWallet() {
  const { user, loading } = useServerUser();
  const query = useQuery({
    queryKey: [...WALLET_KEY, user?.id ?? "nobody"],
    queryFn: () => unwrap(getWalletFn()),
    enabled: !!user,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  return {
    wallet: user ? query.data : undefined,
    signedIn: !!user,
    loading: loading || (!!user && query.isPending),
    failed: !!user && query.isError,
  };
}

export function useRefreshWallet() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: WALLET_KEY }), [qc]);
}
