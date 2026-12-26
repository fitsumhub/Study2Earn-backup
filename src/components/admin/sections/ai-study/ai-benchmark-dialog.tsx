import { Activity, CheckCircle2, Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AI_PROVIDER_IDS, AI_PROVIDERS_META, type AiProviderId } from "@/lib/ai-providers";
import {
  getAiProvidersFn,
  saveAiProviderFn,
  testAiProviderFn,
} from "@/lib/api/admin-api-config.functions";
import type { AiProvidersView } from "@/components/admin/ai-providers-panel";
import { cn } from "@/lib/utils";

interface BenchmarkResult {
  providerId: AiProviderId;
  name: string;
  model: string;
  ok: boolean;
  latencyMs?: number;
  message?: string;
  testedAt?: string;
}

export function AiBenchmarkDialog({
  open,
  onOpenChange,
  onProviderOrderUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProviderOrderUpdated?: () => void;
}) {
  const [view, setView] = useState<AiProvidersView | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [results, setResults] = useState<Partial<Record<AiProviderId, BenchmarkResult>>>({});

  useEffect(() => {
    if (!open) return;
    void getAiProvidersFn()
      .then(setView)
      .catch(() => {});
  }, [open]);

  const primaryId = view?.providers.find((p) => p.usable && p.health?.state !== "down")?.id;

  /** Make an engine the server's first choice; the order there is what every student request uses. */
  const promoteProvider = async (id: AiProviderId, name: string) => {
    try {
      const next = await saveAiProviderFn({ data: { id, enabled: true, makePrimary: true } });
      setView(next);
      if (!next.providers.find((p) => p.id === id)?.usable) {
        toast.error(`${name} has no key on the server yet. Add one under Engines & Keys.`);
        return;
      }
      onProviderOrderUpdated?.();
      toast.success(`${name} is now set as primary AI provider.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change the engine.");
    }
  };

  const runBenchmark = async (onlyConfigured = false) => {
    setIsRunning(true);

    const latestView = view ?? (await getAiProvidersFn().catch(() => null));
    if (latestView) setView(latestView);

    const allIds = latestView ? latestView.providers.map((p) => p.id) : [...AI_PROVIDER_IDS];
    const providerIds = onlyConfigured
      ? allIds.filter((id) => {
          const r = latestView?.providers.find((p) => p.id === id);
          return Boolean(r?.keySource && r.enabled && !r.blockedByFreeOnly);
        })
      : allIds;

    if (providerIds.length === 0) {
      setIsRunning(false);
      toast.warning("No enabled server keys found to benchmark.");
      return;
    }

    toast.info(
      `Benchmarking ${providerIds.length} ${onlyConfigured ? "configured" : "server"} AI provider(s)…`,
    );

    const promises = providerIds.map(async (id): Promise<BenchmarkResult> => {
      const meta = AI_PROVIDERS_META[id];
      const serverRow = latestView?.providers.find((p) => p.id === id);
      const model = serverRow?.model || meta.defaultModel || "configured model";

      try {
        const res = await testAiProviderFn({ data: { id } });
        return {
          providerId: id,
          name: meta.label,
          model,
          ok: res.ok,
          latencyMs: res.latencyMs,
          message: res.message,
          testedAt: new Date().toLocaleTimeString(),
        };
      } catch (err: unknown) {
        return {
          providerId: id,
          name: meta.label,
          model,
          ok: false,
          message: err instanceof Error ? err.message : "Connection failed",
          testedAt: new Date().toLocaleTimeString(),
        };
      }
    });

    const settled = await Promise.all(promises);
    setResults((prev) => {
      const nextMap: Partial<Record<AiProviderId, BenchmarkResult>> = onlyConfigured
        ? { ...prev }
        : {};
      for (const item of settled) {
        nextMap[item.providerId] = item;
      }
      return nextMap;
    });
    setIsRunning(false);

    const online = settled.filter((s) => s.ok);
    if (online.length > 0) {
      toast.success(`Benchmark complete: ${online.length} live provider(s) responding.`);
    } else {
      toast.warning("No live AI responses received. Check server API keys in Engines & Keys.");
    }
  };

  const successfulResults = Object.values(results)
    .filter((r): r is BenchmarkResult => Boolean(r && r.ok && r.latencyMs !== undefined))
    .sort((a, b) => (a.latencyMs || 0) - (b.latencyMs || 0));

  const fastest = successfulResults[0];
  const displayOrder = view ? view.providers.map((p) => p.id) : [...AI_PROVIDER_IDS];
  const configuredCount = view
    ? view.providers.filter((p) => p.keySource && p.enabled && !p.blockedByFreeOnly).length
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl dark:border-white/[0.08] dark:bg-[#111A2E]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900 dark:text-white">
            <Activity className="size-5 text-sky-500" />
            Live Multi-Provider Speed &amp; Latency Benchmark
          </DialogTitle>
          <DialogDescription className="text-xs">
            Ping {displayOrder.length} server-configured AI provider endpoints in parallel using
            stored server keys to measure real latency.
            {view?.freeOnly ? " Free-only routing is currently active." : ""}
          </DialogDescription>
        </DialogHeader>

        {fastest && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  Fastest Responding Engine: {fastest.name} ({fastest.latencyMs} ms)
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  Model: <code className="font-mono">{fastest.model}</code>
                </p>
              </div>
            </div>
            {primaryId !== fastest.providerId && (
              <Button
                type="button"
                size="sm"
                onClick={() => void promoteProvider(fastest.providerId, fastest.name)}
                className="shrink-0 bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
              >
                Make Primary
              </Button>
            )}
          </div>
        )}

        <div className="max-h-[55vh] space-y-2 overflow-y-auto py-1 pr-1">
          {displayOrder.map((id) => {
            const meta = AI_PROVIDERS_META[id];
            const row = view?.providers.find((p) => p.id === id);
            const res = results[id];
            const isCurrentActive = primaryId === id;

            return (
              <div
                key={id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border p-3 transition",
                  isCurrentActive
                    ? "border-sky-500/50 bg-sky-500/5 dark:bg-sky-500/10"
                    : "border-border bg-card dark:border-white/[0.08] dark:bg-[#18233B]",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold text-foreground">
                    {meta.label.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-foreground">{meta.label}</p>
                      {isCurrentActive && (
                        <Badge className="bg-sky-600 px-1.5 py-0 text-[9px] text-white">
                          Primary
                        </Badge>
                      )}
                      {row?.blockedByFreeOnly ? (
                        <Badge
                          variant="outline"
                          className="border-border px-1.5 py-0 text-[9px] text-muted-foreground"
                        >
                          Blocked (free-only)
                        </Badge>
                      ) : row ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "px-1.5 py-0 text-[9px]",
                            row.freeTier
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                          )}
                        >
                          {row.freeTier ? "Free tier" : "Paid"}
                        </Badge>
                      ) : null}
                      {row?.keyHint && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {row.keyHint}
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[10px] text-muted-foreground">
                      {row?.model || meta.defaultModel || "Not configured"}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {res ? (
                    res.ok ? (
                      <div className="flex items-center gap-2">
                        <Badge className="border-emerald-300 bg-emerald-100 font-mono text-[10px] font-bold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-200">
                          {res.latencyMs} ms
                        </Badge>
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Online
                        </span>
                      </div>
                    ) : (
                      <div className="text-right">
                        <Badge
                          variant="outline"
                          className="border-rose-200 bg-rose-50 text-[10px] text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          Unavailable
                        </Badge>
                        <p
                          className="max-w-[170px] truncate text-[10px] text-muted-foreground"
                          title={res.message}
                        >
                          {res.message || "No key configured"}
                        </p>
                      </div>
                    )
                  ) : (
                    <span className="text-[11px] italic text-muted-foreground">
                      {row?.blockedByFreeOnly
                        ? "Blocked"
                        : row?.keySource
                          ? "Ready to test"
                          : "No server key"}
                    </span>
                  )}

                  {!isCurrentActive && res?.ok && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void promoteProvider(id, meta.label)}
                      className="h-7 text-xs font-semibold"
                    >
                      Use First
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            Close
          </Button>
          {configuredCount > 0 && configuredCount < displayOrder.length && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRunning}
              onClick={() => void runBenchmark(true)}
              className="gap-1.5 text-xs font-semibold dark:border-white/[0.12]"
            >
              <Play className="size-3.5 text-sky-500" />
              Test Configured ({configuredCount})
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={isRunning}
            onClick={() => void runBenchmark(false)}
            className="gap-1.5 bg-sky-600 text-xs font-semibold text-white hover:bg-sky-700"
          >
            {isRunning ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Pinging Endpoints…
              </>
            ) : (
              <>
                <Play className="size-3.5" />
                Benchmark All ({displayOrder.length})
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
