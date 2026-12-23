import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { errorMessage, unwrap } from "@/lib/api/client";
import { adminListBalancesFn } from "@/lib/api/money.functions";
import type { AdminUser } from "@/lib/admin-types";

export const BALANCES_KEY = ["platform", "admin", "balances"] as const;

/** Real accounts and their XP, from the server ledger. The table below holds sample records. */
export function AccountXpCard({ onAdjust }: { onAdjust: (user: AdminUser) => void }) {
  const [query, setQuery] = useState("");
  const accounts = useQuery({
    queryKey: BALANCES_KEY,
    queryFn: () => unwrap(adminListBalancesFn()),
  });
  const needle = query.trim().toLowerCase();
  const rows = (accounts.data ?? []).filter(
    (a) =>
      a.role === "student" &&
      `${a.name} ${a.email} ${a.university ?? ""}`.toLowerCase().includes(needle),
  );

  return (
    <Card className="admin-3d-card bg-card rounded-2xl">
      <CardHeader>
        <CardTitle className="font-serif text-slate-900 dark:text-white">
          Student accounts and XP
        </CardTitle>
        <CardDescription>
          Real accounts on the server. Balances come from the XP ledger, and every change made here
          is recorded in it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input
          placeholder="Search accounts by name or email…"
          aria-label="Search student accounts"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="max-w-sm rounded-xl"
        />
        {accounts.isPending ? (
          <p className="text-sm text-muted-foreground">Loading accounts…</p>
        ) : accounts.isError ? (
          <p role="alert" className="text-sm text-destructive">
            Couldn&apos;t load accounts. {errorMessage(accounts.error)}
          </p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {needle ? "No account matches that search." : "No student accounts yet."}
          </p>
        ) : (
          <ul className="max-h-80 divide-y divide-border overflow-auto">
            {rows.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{a.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {a.email}
                    {a.university ? ` · ${a.university}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-mono text-sm tabular-nums">
                    {a.balance.toLocaleString()} XP
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onAdjust({
                        id: a.id,
                        name: a.name,
                        university: a.university ?? "",
                        program: "",
                        status: "active",
                        joined: "",
                        xp: a.balance,
                      })
                    }
                  >
                    Adjust XP
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
