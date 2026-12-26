/**
 * The latest payouts an admin has really marked as paid, without names or account numbers.
 * Renders nothing until there is at least one.
 */
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";

import { unwrap } from "@/lib/api/client";
import { recentPayoutsFn } from "@/lib/api/money.functions";

export function RecentPayouts() {
  const { data } = useQuery({
    queryKey: ["platform", "recent-payouts"],
    queryFn: () => unwrap(recentPayoutsFn()),
    staleTime: 5 * 60_000,
  });
  if (!data?.length) return null;
  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recently paid out</h3>
      <ul className="mt-2 space-y-1.5">
        {data.map((p, i) => (
          <li
            key={`${p.paidOn}-${i}`}
            className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
          >
            <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0 text-emerald-600" />
            <span className="font-bold text-slate-900 dark:text-white">{p.amount}</span>
            <span>to a student&apos;s {p.channel} account</span>
            <span className="ml-auto text-slate-400">{p.paidOn}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
