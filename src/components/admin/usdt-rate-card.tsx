/** The one place the ETB price of 1 USDT is changed. Saves on its own, not through "Save changes". */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { UsdtLogo } from "@/components/usdt-logo";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { unwrap } from "@/lib/api/client";
import { getUsdtRateFn, setUsdtRateFn } from "@/lib/api/money.functions";
import { adoptUsdtRate } from "@/lib/publish-client";
import type { RateChange } from "@/server/services/usdt-rate.server";

const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

export function UsdtRateCard() {
  const { config } = useRewardsControl();
  const [info, setInfo] = useState<{ rate: number; history: RateChange[] } | null>(null);
  const [failed, setFailed] = useState("");
  const [value, setValue] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await unwrap(getUsdtRateFn());
      setInfo(next);
      setValue(String(next.rate));
      setFailed("");
    } catch (e) {
      setFailed((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rate = info?.rate ?? 0;
  const next = Number(value);
  const usable =
    value.trim() !== "" &&
    next >= 1 &&
    next <= 100_000 &&
    Math.abs(next * 100 - Math.round(next * 100)) < 1e-6;
  const changed = info !== null && usable && next !== rate;
  const percent = changed ? ((next - rate) / rate) * 100 : 0;
  const large = Math.abs(percent) > 50;
  const shown = changed ? next : rate;
  const example = Math.max(10, config.minWithdrawalUsdt);
  const last = info?.history[0];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (changed && !saving) setConfirming(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await unwrap(
        setUsdtRateFn({ data: { rate: next, expected: rate, confirmLarge: large } }),
      );
      adoptUsdtRate(saved);
      toast.success(`USDT rate saved: 1 USDT = ${num(saved.rate)} ETB`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await load();
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="usdt-rate-title"
      className="admin-3d-card rounded-2xl bg-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="usdt-rate-title" className="flex items-center gap-2 text-sm font-bold">
          <UsdtLogo size="sm" />
          USDT rate
        </h2>
        {last && (
          <p className="text-[11px] text-muted-foreground">
            Last changed {when(last.at)} by {last.by}
          </p>
        )}
      </div>

      {failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-rose-600 dark:text-rose-400">{failed}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <Label htmlFor="usdt-rate" className="text-[11px] font-semibold">
              ETB for 1 USDT
            </Label>
            <Input
              id="usdt-rate"
              type="number"
              inputMode="decimal"
              min={1}
              max={100000}
              step="0.01"
              disabled={!info || saving}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="h-10 w-40 font-mono text-lg"
            />
          </div>
          <Button type="submit" disabled={!changed || saving} className="h-10">
            {saving ? "Saving…" : "Save rate"}
          </Button>
          <div className="min-w-48 flex-1 text-xs text-muted-foreground" aria-live="polite">
            {!info ? (
              "Loading the current rate…"
            ) : !usable ? (
              "Enter a rate from 1 to 100,000 ETB, with at most 2 decimals."
            ) : (
              <>
                {changed && (
                  <p className="font-semibold text-foreground">
                    New: {num(next)} ETB ({percent > 0 ? "+" : ""}
                    {percent.toFixed(1)}%)
                  </p>
                )}
                <p>
                  1 USDT = {num(Math.round(shown * config.xpPerEtb))} XP · a {num(example)} USDT
                  payout is {num(Math.round(example * shown))} ETB /{" "}
                  {num(Math.round(example * shown * config.xpPerEtb))} XP
                </p>
              </>
            )}
          </div>
        </form>
      )}

      {info && info.history.length > 0 && (
        <ul className="space-y-1 border-t border-border pt-3 text-[11px] text-muted-foreground">
          {info.history.map((h) => (
            <li key={h.at} className="flex flex-wrap gap-x-2">
              <span className="font-mono text-foreground">
                {num(h.from)} → {num(h.to)} ETB
              </span>
              <span>
                {when(h.at)} · {h.by}
              </span>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Change 1 USDT from {num(rate)} to {num(next)} ETB?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Students see the new rate right away and new USDT requests use it. Requests already
              submitted keep their amounts.
              {large && (
                <strong className="mt-2 block text-destructive">
                  This is a {Math.round(Math.abs(percent))}% change. Check for a missing or extra
                  digit before you confirm.
                </strong>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void save()}>
              {large ? "Yes, make this large change" : "Change rate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
