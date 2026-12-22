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

  const runBenchmark = async () => {
    setIsRunning(true);
    toast.info("Benchmarking all configured AI providers via server keys…");

    const latestView = view ?? (await getAiProvidersFn().catch(() => null));
    if (latestView) setView(latestView);

    const providerIds = latestView ? latestView.providers.map((p) => p.id) : [...AI_PROVIDER_IDS];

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
    const nextMap: Partial<Record<AiProviderId, BenchmarkResult>> = {};
    for (const item of settled) {
      nextMap[item.providerId] = item;
    }
    setResults(nextMap);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-serif text-lg font-bold text-brand-navy dark:text-white flex items-center gap-2">
            <Activity className="size-5 text-brand-gold" />
            Live Multi-Provider Speed &amp; Latency Benchmark
          </DialogTitle>
          <DialogDescription className="text-xs">
            Ping all 7 server-configured AI provider endpoints in parallel using stored server keys
            to measure real latency.
          </DialogDescription>
        </DialogHeader>

        {fastest && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/30 p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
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
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
              >
                Make Primary
              </Button>
            )}
          </div>
        )}

        <div className="space-y-2 py-1 max-h-[55vh] overflow-y-auto pr-1">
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
                  isCurrentActive ? "border-sky-500/50 bg-sky-500/5" : "border-border bg-card",
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground font-bold text-xs">
                    {meta.label.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-foreground">{meta.label}</p>
                      {isCurrentActive && (
                        <Badge className="bg-brand-navy text-white text-[9px] py-0 px-1.5">
                          Primary
                        </Badge>
                      )}
                      {row?.keyHint && (
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {row.keyHint}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] text-muted-foreground font-mono">
                      {row?.model || meta.defaultModel || "Not configured"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {res ? (
                    res.ok ? (
                      <div className="flex items-center gap-2">
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 font-mono text-[10px] font-bold">
                          {res.latencyMs} ms
                        </Badge>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          Online
                        </span>
                      </div>
                    ) : (
                      <div className="text-right">
                        <Badge
                          variant="outline"
                          className="bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 text-[10px]"
                        >
                          Unavailable
                        </Badge>
                        <p
                          className="text-[10px] text-muted-foreground max-w-[170px] truncate"
                          title={res.message}
                        >
                          {res.message || "No key configured"}
                        </p>
                      </div>
                    )
                  ) : (
                    <span className="text-[11px] text-muted-foreground italic">
                      {row?.keySource ? "Ready to test" : "No server key"}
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

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            Close
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isRunning}
            onClick={() => void runBenchmark()}
            className="gap-1.5 bg-brand-navy text-white hover:bg-brand-navy/90 text-xs font-semibold"
          >
            {isRunning ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Pinging Endpoints…
              </>
            ) : (
              <>
                <Play className="size-3.5" />
                Start Full Benchmark
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
