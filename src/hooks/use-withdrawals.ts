/**
 * Cash-out requests live on the server: the student creates them there, and any admin on any
 * device sees and processes the same list.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { useServerUser, useRefreshWallet } from "@/hooks/use-server-account";
import { errorMessage, unwrap } from "@/lib/api/client";
import { roleCan } from "@/lib/platform/constants";
import {
  adminListWithdrawalsFn,
  adminSetWithdrawalStatusFn,
  createWithdrawalFn,
  myWithdrawalsFn,
} from "@/lib/api/money.functions";
import type { WithdrawalRequest } from "@/lib/withdrawal-data";
import type { Withdrawal } from "@/server/services/withdrawals.server";

export const WITHDRAWALS_KEY = ["platform", "withdrawals"] as const;

export type SubmitBankWithdrawal = {
  method: "bank";
  bankId: string;
  accountNumber: string;
  accountName: string;
  amountEtb: number;
};

export type SubmitUsdtWithdrawal = {
  method: "usdt";
  binanceUid: string;
  amountUsdt: number;
};

export type SubmitWithdrawalData = SubmitBankWithdrawal | SubmitUsdtWithdrawal;

const when = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : undefined;

function toRequest(w: Withdrawal): WithdrawalRequest {
  return {
    ...w,
    requestedAt: when(w.requestedAt) ?? "",
    processedAt: when(w.paidAt ?? w.rejectedAt ?? w.approvedAt),
  };
}

const EMPTY: Withdrawal[] = [];

/** The signed-in student's own requests. */
export function useWithdrawals() {
  const { user } = useServerUser();
  const qc = useQueryClient();
  const refreshWallet = useRefreshWallet();
  const query = useQuery({
    queryKey: [...WITHDRAWALS_KEY, "mine", user?.id ?? "nobody"],
    queryFn: () => unwrap(myWithdrawalsFn()),
    enabled: !!user,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  const myRequests = useMemo(
    () => ((user ? query.data : null) ?? EMPTY).map(toRequest),
    [user, query.data],
  );
  const pendingXp = myRequests
    .filter((r) => r.status === "pending" || r.status === "approved")
    .reduce((sum, r) => sum + r.xpDeducted, 0);

  /** `key` identifies one intended request, so a double click cannot create two. */
  const submitWithdrawal = useCallback(
    async (data: SubmitWithdrawalData, key: string) => {
      try {
        const created = await unwrap(
          createWithdrawalFn({ data: { ...data, idempotencyKey: key } }),
        );
        await Promise.all([qc.invalidateQueries({ queryKey: WITHDRAWALS_KEY }), refreshWallet()]);
        return { ok: true as const, request: toRequest(created) };
      } catch (e) {
        return { ok: false as const, error: errorMessage(e) };
      }
    },
    [qc, refreshWallet],
  );

  return { myRequests, pendingXp, submitWithdrawal, loading: !!user && query.isPending };
}

/** Every request, for administrators and payment managers. Empty for everyone else. */
export function useAdminWithdrawals() {
  const { user } = useServerUser();
  const canManagePayments = roleCan(user?.role, "payments.manage");
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: [...WITHDRAWALS_KEY, "all"],
    queryFn: () => unwrap(adminListWithdrawalsFn()),
    enabled: canManagePayments,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const all = useMemo(() => (query.data ?? EMPTY).map(toRequest), [query.data]);

  const change = useMutation({
    mutationFn: (input: {
      ids: string[];
      status: "approved" | "paid" | "rejected";
      note?: string;
      transactionReference?: string;
    }) => unwrap(adminSetWithdrawalStatusFn({ data: input })),
    onSettled: () => qc.invalidateQueries({ queryKey: WITHDRAWALS_KEY }),
  });
  const { mutateAsync } = change;

  const setStatus = useCallback(
    async (
      ids: string[],
      status: "approved" | "paid" | "rejected",
      note?: string,
      transactionReference?: string,
    ) => {
      try {
        const result = await mutateAsync({ ids, status, note, transactionReference });
        if (!result.updated.length)
          return {
            ok: false as const,
            error: "Nothing changed: the request was already processed, or it is your own request.",
          };
        return {
          ok: true as const,
          count: result.updated.length,
          skipped: result.skipped.length,
        };
      } catch (e) {
        return { ok: false as const, error: errorMessage(e) };
      }
    },
    [mutateAsync],
  );

  return {
    all,
    pendingCount: all.filter((r) => r.status === "pending").length,
    loading: query.isPending && canManagePayments,
    error: query.isError ? errorMessage(query.error) : null,
    approveWithdrawal: (id: string) => setStatus([id], "approved"),
    rejectWithdrawal: (id: string, note?: string) => setStatus([id], "rejected", note),
    markPaid: (id: string, txRef?: string, note?: string) => setStatus([id], "paid", note, txRef),
    bulkApprove: (ids: string[]) => setStatus(ids, "approved"),
    bulkMarkPaid: (ids: string[], batchRef?: string) => setStatus(ids, "paid", undefined, batchRef),
    bulkReject: (ids: string[], note?: string) => setStatus(ids, "rejected", note),
  };
}
