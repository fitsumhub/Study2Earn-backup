/**
 * Referrals are recorded by the server when a friend creates an account with an invite code.
 * These hooks show that record; they never create or credit anything themselves.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { useReferralTiers } from "@/hooks/use-referral-tiers";
import { useRefreshWallet, useServerUser } from "@/hooks/use-server-account";
import { errorMessage, unwrap } from "@/lib/api/client";
import { roleCan } from "@/lib/platform/constants";
import {
  adminAdjustXpFn,
  adminListBalancesFn,
  adminListReferralsFn,
  adminListXpAdjustmentsFn,
  adminSetReferralCountedFn,
  adminSetReferralNoteFn,
  myReferralsFn,
  referralBoardFn,
} from "@/lib/api/money.functions";
import type {
  ReferralAward,
  ReferralLedgerEntry,
  ReferralPeriod,
} from "@/lib/referral-control-store";
import { getReferralLink, type ReferralRecord } from "@/lib/referral-data";
import { newRequestKey } from "@/lib/request-key";

export const REFERRALS_KEY = ["platform", "referrals"] as const;

/** The signed-in student's invite code and who has joined with it. */
export function useReferral() {
  const { user } = useServerUser();
  const { tiers: referralTiers } = useReferralTiers();
  const userId = user?.id;
  const query = useQuery({
    queryKey: [...REFERRALS_KEY, "mine", userId ?? "nobody"],
    queryFn: () => unwrap(myReferralsFn()),
    enabled: !!userId,
    staleTime: 30_000,
  });
  const data = userId ? query.data : undefined;

  const referrals: ReferralRecord[] = useMemo(
    () =>
      (data?.referrals ?? []).map((r) => ({
        ...r,
        date: new Date(r.date).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
      })),
    [data],
  );

  const completed = referrals.filter((r) => r.status === "completed").length;
  const totalReferralXp = referrals.reduce((sum, r) => sum + r.xpEarned, 0) + (data?.tierXp ?? 0);
  const effectiveTiers = useMemo(
    () => (data?.tiers && data.tiers.length > 0 ? data.tiers : referralTiers),
    [data?.tiers, referralTiers],
  );
  const nextTier = effectiveTiers.find((t) => completed < t.count) ?? null;
  const code = data?.code ?? "";

  const copyToClipboard = useCallback(async (text: string) => {
    await navigator.clipboard.writeText(text);
  }, []);

  return {
    referrals,
    code,
    canRefer: data?.canRefer ?? true,
    enabled: data?.enabled,
    leaderboardVisible: data?.leaderboardVisible,
    referrerXp: data?.referrerXp,
    friendBonusXp: data?.friendBonusXp,
    rankRewards: data?.rankRewards,
    tiers: effectiveTiers,
    referralLink: code ? getReferralLink(code) : "",
    completed,
    signedUp: referrals.length,
    totalReferralXp,
    nextTier,
    progressToNext: nextTier ? Math.round((completed / nextTier.count) * 100) : 100,
    copyToClipboard,
  };
}

/** Top referrers, ranked by the server. */
export function useReferralBoard(period: ReferralPeriod) {
  const { user } = useServerUser();
  const query = useQuery({
    queryKey: [...REFERRALS_KEY, "board", period, user?.id ?? "nobody"],
    queryFn: () => unwrap(referralBoardFn({ data: { period } })),
    enabled: !!user,
    staleTime: 60_000,
  });
  return (user ? query.data : undefined) ?? [];
}

const NO_LEDGER: ReferralLedgerEntry[] = [];
const NO_AWARDS: ReferralAward[] = [];

/** Everything the admin referral screen shows and changes. Empty for everyone else. */
export function useAdminReferrals() {
  const { user } = useServerUser();
  const isAdmin = roleCan(user?.role, "users.manage");
  const qc = useQueryClient();
  const refreshWallet = useRefreshWallet();
  const list = useQuery({
    queryKey: [...REFERRALS_KEY, "all"],
    queryFn: () => unwrap(adminListReferralsFn()),
    enabled: isAdmin,
    staleTime: 30_000,
  });
  const grants = useQuery({
    queryKey: [...REFERRALS_KEY, "grants"],
    queryFn: () => unwrap(adminListXpAdjustmentsFn()),
    enabled: isAdmin,
    staleTime: 30_000,
  });
  const accounts = useQuery({
    queryKey: [...REFERRALS_KEY, "accounts"],
    queryFn: () => unwrap(adminListBalancesFn()),
    enabled: isAdmin,
    staleTime: 30_000,
  });

  const changed = useCallback(
    () => Promise.all([qc.invalidateQueries({ queryKey: REFERRALS_KEY }), refreshWallet()]),
    [qc, refreshWallet],
  );

  const grant = useCallback(
    async (userId: string, xp: number, reason: string) => {
      try {
        await unwrap(
          adminAdjustXpFn({ data: { userId, delta: xp, reason, key: newRequestKey() } }),
        );
        await changed();
        return { ok: true as const };
      } catch (e) {
        return { ok: false as const, error: errorMessage(e) };
      }
    },
    [changed],
  );

  const setCounted = useCallback(
    async (id: string, counted: boolean) => {
      try {
        await unwrap(adminSetReferralCountedFn({ data: { id, counted } }));
        await changed();
        return { ok: true as const };
      } catch (e) {
        return { ok: false as const, error: errorMessage(e) };
      }
    },
    [changed],
  );

  const saveNote = useCallback(
    async (id: string, note: string) => {
      try {
        const res = await unwrap(adminSetReferralNoteFn({ data: { id, note } }));
        await qc.invalidateQueries({ queryKey: [...REFERRALS_KEY, "all"] });
        return { ok: true as const, note: res.note };
      } catch (e) {
        return { ok: false as const, error: errorMessage(e) };
      }
    },
    [qc],
  );

  const students = useMemo(
    () =>
      ((isAdmin ? accounts.data : undefined) ?? [])
        .filter((a) => a.role === "student")
        .map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          university: a.university ?? "",
        })),
    [isAdmin, accounts.data],
  );

  const failure = list.error ?? grants.error ?? accounts.error;

  return {
    ledger: (isAdmin ? (list.data as ReferralLedgerEntry[] | undefined) : undefined) ?? NO_LEDGER,
    awards: (isAdmin ? grants.data : undefined) ?? NO_AWARDS,
    students,
    loading: isAdmin && (list.isLoading || grants.isLoading || accounts.isLoading),
    error: isAdmin && failure ? errorMessage(failure) : null,
    refresh: changed,
    grant,
    setCounted,
    saveNote,
  };
}
