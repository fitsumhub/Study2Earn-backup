/**
 * Spending XP happens on the server: it prices the item, checks the balance and keeps the record.
 * These hooks show that record and ask for new purchases.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";

import { useRefreshWallet, useServerUser } from "@/hooks/use-server-account";
import { ApiError, errorMessage, unwrap } from "@/lib/api/client";
import { roleCan } from "@/lib/platform/constants";
import { adminListRedemptionsFn, myRedemptionsFn, redeemFn } from "@/lib/api/money.functions";
import { voucherCodeFor, type RedemptionRecord } from "@/lib/redemption-store";
import { newRequestKey } from "@/lib/request-key";

export const REDEMPTIONS_KEY = ["platform", "redemptions"] as const;

type ServerRecord = {
  id: string;
  title: string;
  tag: string;
  xp: number;
  redeemedAt: string;
  userId?: string;
  userName?: string;
};

const toRecord = (r: ServerRecord, ownerId: string): RedemptionRecord => ({
  id: r.id,
  userId: r.userId ?? ownerId,
  userName: r.userName,
  title: r.title,
  xp: r.xp,
  tag: r.tag,
  redeemedAt: new Date(r.redeemedAt).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }),
  voucherCode: voucherCodeFor(r.id),
});

const NONE: RedemptionRecord[] = [];

/** The signed-in student's own redemptions. */
export function useRedemptions() {
  const { user, loading: sessionLoading } = useServerUser();
  const qc = useQueryClient();
  const refreshWallet = useRefreshWallet();
  const userId = user?.id;
  const query = useQuery({
    queryKey: [...REDEMPTIONS_KEY, "mine", userId ?? "nobody"],
    queryFn: () => unwrap(myRedemptionsFn()),
    enabled: !!userId,
    staleTime: 30_000,
  });
  const records = useMemo(
    () => (userId && query.data ? query.data.map((r) => toRecord(r, userId)) : NONE),
    [userId, query.data],
  );

  // The key of a purchase whose answer never arrived is reused, so a retry cannot charge twice.
  const pending = useRef(new Map<string, string>());
  const busy = useRef(new Set<string>());

  const redeem = useCallback(
    async (item: { kind?: "reward" | "frame"; itemId: string; label?: string }) => {
      if (!userId) return { ok: false as const, code: "unauthenticated", error: "Sign in first." };
      const { kind = "reward", itemId, label } = item;
      const what = `${kind}:${itemId}:${label ?? ""}`;
      if (busy.current.has(what))
        return { ok: false as const, code: "busy", error: "Still working on it…" };
      busy.current.add(what);
      const key = pending.current.get(what) ?? newRequestKey();
      pending.current.set(what, key);
      try {
        const done = await unwrap(redeemFn({ data: { kind, itemId, label, key } }));
        pending.current.delete(what);
        await Promise.all([qc.invalidateQueries({ queryKey: REDEMPTIONS_KEY }), refreshWallet()]);
        return { ok: true as const, record: toRecord(done, userId) };
      } catch (e) {
        const code = e instanceof ApiError ? e.code : "error";
        if (code !== "network") pending.current.delete(what);
        return { ok: false as const, code, error: errorMessage(e) };
      } finally {
        busy.current.delete(what);
      }
    },
    [userId, qc, refreshWallet],
  );

  return {
    records,
    redemptionCount: records.length,
    redeem,
    loading: sessionLoading || (!!userId && query.isPending),
  };
}

/** Everyone's redemptions, for administrators. Empty for everyone else. */
export function useAdminRedemptions() {
  const { user } = useServerUser();
  const isAdmin = roleCan(user?.role, "users.manage");
  const query = useQuery({
    queryKey: [...REDEMPTIONS_KEY, "all"],
    queryFn: () => unwrap(adminListRedemptionsFn()),
    enabled: isAdmin,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  return useMemo(
    () => (isAdmin && query.data ? query.data.map((r) => toRecord(r, "")) : NONE),
    [isAdmin, query.data],
  );
}
