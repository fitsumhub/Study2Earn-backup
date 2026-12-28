/**
 * The one place to manage AI providers: keys, order, on/off, models, limits, usage and failures.
 * Keys are typed here and sent to the server; the server only ever sends back the last four characters.
 */
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useIntegrations } from "@/hooks/use-integrations";
import type { AdminAiStudyOverview, OfflineBuiltSet } from "@/lib/admin-ai-study-store";
import { requestErrorText as errorText } from "@/lib/admin-load-state";
import type { AiProvidersView } from "@/lib/ai-providers-admin.server";
import {
  AI_PROVIDER_IDS,
  AI_PROVIDERS_META,
  isAiProviderId,
  providerForKey,
  type AiProviderId,
} from "@/lib/ai-providers";
import {
  clearAiProviderHealthFn,
  getAiProvidersFn,
  listAiModelsFn,
  orderAiProvidersFn,
  removeAiProviderFn,
  resetAiProviderFn,
  saveAiProviderFn,
  saveAiSettingsFn,
  testAiProviderFn,
} from "@/lib/api/admin-api-config.functions";
import { adminAiStudyOverviewFn, adminDeleteAiStudyJobFn } from "@/lib/api/ai-study-db.functions";
import { offlineFieldsOf } from "@/lib/aplus/concurrency";
import { describeSource, offlineChapterLines, type ChapterSource } from "@/lib/aplus/source";
import {
  listJobs,
  loadResults,
  subscribeJobs,
  isInterrupted,
  type APlusJob,
} from "@/lib/aplus/jobs";
import { mediaReady } from "@/lib/media-store";
import { SERVER_SESSION_EVENT } from "@/lib/platform/legacy-bridge";
import type { AiStudyProvider } from "@/lib/integrations-store";
import { cn } from "@/lib/utils";

export type { AiProvidersView };
type Row = AiProvidersView["providers"][number];
type TestResult = { ok: boolean; message: string; kind?: string; suggestedModel?: string };

const label = (id: string) => (isAiProviderId(id) ? AI_PROVIDERS_META[id].label : id);
const fieldClass = "rounded-xl text-xs font-mono";

/** Green / amber / red / grey, in words first so colour is never the only signal. */
function statusOf(row: Row): { text: string; tone: string } {
  if (row.blockedByFreeOnly)
    return {
      text: "Blocked (free-only)",
      tone: "bg-muted text-muted-foreground border-border",
    };
  if (!row.enabled) return { text: "Off", tone: "bg-muted text-muted-foreground border-border" };
  if (!row.usable)
    return {
      text: "Needs setup",
      tone: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    };
  if (row.health?.state === "down")
    return {
      text: "Not working",
      tone: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    };
  if (row.health?.state === "cooling")
    return {
      text: "Waiting on a limit",
      tone: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    };
  return {
    text: "Ready",
    tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  };
}

const ROUTING_NOTES: Partial<Record<AiProviderId, string>> = {
  gemini:
    "Uses gemini-3.5-flash-lite first with automatic fallback to gemini-flash-lite-latest and gemini-flash-latest.",
  groq: "Auto-falls back openai/gpt-oss-120b ↔ openai/gpt-oss-20b (reasoning_effort: low). Skipped automatically on 401.",
  openrouter:
    "Tier 3 fallback (12s timeout; defaults to google/gemma-4-31b-it:free with reasoning capped — openrouter/free is disabled due to empty length-truncated responses).",
};

function ResultLine({ result }: { result: TestResult }) {
  return (
    <p
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-xl border px-3 py-2 text-xs",
        result.ok
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
          : "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200",
      )}
    >
      {result.ok ? (
        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
      ) : (
        <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
      )}
      <span className="break-words">{result.message}</span>
    </p>
  );
}

export function AiProvidersPanel({
  onView,
  compact = false,
}: {
  onView?: (view: AiProvidersView) => void;
  /** Folds the setup notes, usage and job logs away until asked for. */
  compact?: boolean;
}) {
  const [view, setView] = useState<AiProvidersView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Partial<Record<AiProviderId, TestResult>>>({});
  const [platformJobs, setPlatformJobs] = useState<AdminAiStudyOverview["jobs"]>([]);
  const [quotasToday, setQuotasToday] = useState<AdminAiStudyOverview["quotasToday"]>([]);
  const [offlineSets, setOfflineSets] = useState<OfflineBuiltSet[]>([]);

  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "free" | "configured">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const applyOverview = useCallback((data: AdminAiStudyOverview) => {
    setJobsLoaded(true);
    setPlatformJobs(Array.isArray(data.jobs) ? data.jobs : []);
    setQuotasToday(Array.isArray(data.quotasToday) ? data.quotasToday : []);
    setOfflineSets(Array.isArray(data.offlineSets) ? data.offlineSets : []);
  }, []);

  const apply = useCallback(
    (next: AiProvidersView) => {
      setView(next);
      onView?.(next);
    },
    [onView],
  );

  /** Loads the providers, jobs and usage. Returns false when any of it could not be loaded. */
  const load = useCallback(
    async (report: boolean): Promise<boolean> => {
      const [next, overview] = await Promise.allSettled([
        getAiProvidersFn(),
        adminAiStudyOverviewFn(),
      ]);
      if (next.status === "fulfilled") apply(next.value);
      if (overview.status === "fulfilled" && overview.value.ok) {
        applyOverview(overview.value.data as AdminAiStudyOverview);
      }
      const problem =
        next.status === "rejected"
          ? errorText(next.reason)
          : overview.status === "rejected"
            ? errorText(overview.reason)
            : overview.value.ok
              ? null
              : errorText(overview.value.error);
      if (!problem) setLoadedAt(new Date());
      if (!problem || report) setLoadError(problem);
      return problem === null;
    },
    [apply, applyOverview],
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load(true);
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    let active = true;
    let retryTimer: number | undefined;
    const loadWithRetry = async (attempt = 0) => {
      // early failures are retried quietly: the session may still be starting
      const ok = await load(attempt >= 3);
      if (active && !ok && attempt < 3) {
        retryTimer = window.setTimeout(() => void loadWithRetry(attempt + 1), 450);
      }
    };
    const onSession = () => {
      if (active) void loadWithRetry(0);
    };
    window.addEventListener(SERVER_SESSION_EVENT, onSession);
    void loadWithRetry(0);
    return () => {
      active = false;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      window.removeEventListener(SERVER_SESSION_EVENT, onSession);
    };
  }, [load]);

  /** Every change returns the new state, so the screen is always what the server holds. */
  const run = async (tag: string, action: () => Promise<AiProvidersView>, done?: string) => {
    setBusy(tag);
    try {
      apply(await action());
      if (done) toast.success(done);
      return true;
    } catch (e) {
      toast.error(errorText(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const testOne = async (id: AiProviderId) => {
    setBusy(`test:${id}`);
    try {
      const res = await testAiProviderFn({ data: { id } });
      setResults((r) => ({ ...r, [id]: res }));
    } catch (e) {
      setResults((r) => ({ ...r, [id]: { ok: false, message: errorText(e) } }));
    }
  };

  const test = async (id: AiProviderId) => {
    await testOne(id);
    await refresh();
    setBusy(null);
  };

  /** One at a time: a burst would trip the providers' own per-minute limits. */
  const testAll = async (ids: AiProviderId[]) => {
    setResults({});
    let passed = 0;
    for (const id of ids) {
      setBusy(`test:${id}`);
      try {
        const res = await testAiProviderFn({ data: { id } });
        setResults((r) => ({ ...r, [id]: res }));
        if (res.ok) passed++;
      } catch (e) {
        setResults((r) => ({ ...r, [id]: { ok: false, message: errorText(e) } }));
      }
    }
    await refresh();
    setBusy(null);
    if (ids.length > 0) {
      if (passed === ids.length) toast.success(`All ${passed} providers passed`);
      else toast.warning(`${passed} of ${ids.length} providers passed`);
    }
  };

  if (!view) {
    return (
      <Card className="rounded-2xl">
        <CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
          {loadError ? (
            <>
              <AlertCircle className="size-4 text-rose-500" />
              <span>Could not load the AI providers: {loadError}</span>
              <Button size="sm" variant="outline" onClick={() => void refresh()}>
                Try again
              </Button>
            </>
          ) : (
            <>
              <Loader2 className="size-4 animate-spin" /> Loading AI providers…
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  const { writable, providers, readOnlyReason, freeOnly } = view;
  const canEditKeys = writable && Boolean(view.canEditKeys);
  const configured = providers.filter((p) => p.keySource);
  const chain = configured.filter((p) => p.usable && p.health?.state !== "down");
  const hasAnyDegraded = providers.some((p) => p.health && p.health.state !== "ready");
  const visibleProviders = providers
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      if (filter === "free" && !row.freeTier) return false;
      if (filter === "configured" && !row.keySource && !row.hasSavedOverride) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return `${label(row.id)} ${row.id} ${row.model} ${row.baseUrl}`.toLowerCase().includes(q);
    });

  const move = (index: number, by: -1 | 1) => {
    const ids = providers.map((p) => p.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    void run(`move:${ids[index]}`, () => orderAiProvidersFn({ data: { order: ids } }));
  };

  return (
    <div className="space-y-4" data-testid="ai-providers-panel">
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-foreground"
        >
          <AlertCircle className="size-4 shrink-0 text-rose-500" />
          <p>
            <span className="font-semibold">Refresh failed.</span> {loadError}{" "}
            {loadedAt
              ? `Showing data last updated at ${loadedAt.toLocaleTimeString()}.`
              : "Some of this screen has not loaded."}
          </p>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            Retry
          </Button>
        </div>
      )}

      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm",
          chain.length
            ? "border-emerald-500/25 bg-emerald-500/10"
            : "border-amber-500/30 bg-amber-500/10",
        )}
      >
        <p className="min-w-0 text-foreground">
          {chain.length ? (
            <>
              <span className="font-semibold">AI requests go to: </span>
              {chain.map((p) => label(p.id)).join(" → ")}
              <span className="text-muted-foreground">
                {chain.length > 1
                  ? ". The next one takes over when one fails."
                  : configured.length > 1
                    ? ". There is no fallback right now: the other providers are off, blocked, or not working."
                    : ". Add a second provider (e.g. Groq or OpenRouter) so there is a fallback."}
              </span>
            </>
          ) : (
            <>
              <span className="font-semibold">No provider can be used right now. </span>
              <span className="text-muted-foreground">
                Students still get study material from the offline builder, marked as such.
              </span>
            </>
          )}
          {freeOnly && (
            <span className="ml-1 text-xs font-medium text-sky-700 dark:text-sky-300">
              (Free-only mode active — paid providers stay disabled unless AI_FREE_ONLY=false.)
            </span>
          )}
        </p>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 gap-1.5 text-xs"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} /> Refresh
        </Button>
      </div>

      {!writable && (
        <p className="flex items-start gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-sky-600" />
          <span className="min-w-0 break-words">
            <span className="font-semibold">Read-only. </span>
            {readOnlyReason}
          </span>
        </p>
      )}
      {writable && !view.canEditKeys && (
        <p className="flex items-start gap-2 rounded-2xl border border-border px-4 py-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          Only an administrator can add, replace or remove keys. You can test, order and switch
          providers on or off.
        </p>
      )}
      {writable && view.usingDerivedSecret && (
        <p className="flex items-start gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/5 px-4 py-2.5 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Keys save right away using your host-derived encryption secret. Add a dedicated{" "}
            <code className="font-mono text-foreground">AI_KEYS_SECRET</code> (32+ chars) in hosting
            env vars if you plan to rotate database credentials later.
          </span>
        </p>
      )}

      {canEditKeys && <BrowserKeys view={view} onSaved={apply} />}
      {canEditKeys && <QuickAdd hasUsable={chain.length > 0} onSaved={apply} />}

      <Card className="rounded-2xl dark:border-white/[0.08] dark:bg-[#18233B]">
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0 pb-3">
          <div className="space-y-1.5">
            <CardTitle className="font-serif text-base">
              Providers, in the order they are tried
            </CardTitle>
            <CardDescription className="text-xs">
              Only the first working provider is used. Others are contacted only when it fails.
            </CardDescription>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative min-w-[160px] flex-1 sm:w-44 sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter engine or model…"
                aria-label="Filter providers or models"
                className="h-9 pl-8 pr-7 text-xs sm:h-8 dark:border-white/[0.08] dark:bg-[#111A2E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear provider search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <div
              role="group"
              aria-label="Filter providers"
              className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] dark:border-white/[0.08] dark:bg-[#111A2E]"
            >
              {(
                [
                  ["all", "All"],
                  ["free", "Free tier"],
                  ["configured", "Configured"],
                ] as const
              ).map(([key, text]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    filter === key
                      ? "bg-background text-foreground shadow-2xs dark:bg-[#18233B]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {text}
                </button>
              ))}
            </div>
            {hasAnyDegraded && (
              <Button
                size="sm"
                variant="outline"
                className="h-9 gap-1.5 text-xs sm:h-8 cursor-pointer"
                disabled={!!busy}
                onClick={() => {
                  setResults({});
                  void run(
                    "clear-all-health",
                    () => clearAiProviderHealthFn({ data: { id: "all" } }),
                    "Cleared provider cooldowns",
                  );
                }}
              >
                <RotateCcw className="size-3.5" />
                Clear Cooldowns
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="h-9 gap-1.5 text-xs sm:h-8 cursor-pointer"
              disabled={!writable || !!busy}
              title="Restore default Gemini → Groq → OpenRouter priority order"
              onClick={() =>
                void run(
                  "reset-order",
                  () => orderAiProvidersFn({ data: { order: [...AI_PROVIDER_IDS] } }),
                  "Restored default provider priority order",
                )
              }
            >
              <RotateCcw className="size-3.5" />
              Default Order
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-9 flex-1 gap-1.5 text-xs sm:h-8 sm:flex-none cursor-pointer"
              disabled={!!busy || configured.length === 0}
              onClick={() => void testAll(configured.map((p) => p.id))}
            >
              {busy?.startsWith("test:") ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Zap className="size-3.5" />
              )}
              Test all ({configured.length})
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 px-3 sm:px-6">
          <ol className="grid gap-3 lg:grid-cols-2">
            {visibleProviders.map(({ row, index }) => (
              <ProviderCard
                key={row.id}
                row={row}
                position={index + 1}
                first={index === 0}
                last={index === providers.length - 1}
                writable={writable}
                canEditKeys={canEditKeys}
                busy={busy}
                result={results[row.id]}
                onTest={() => void test(row.id)}
                onMove={(by) => move(index, by)}
                onRun={(tag, action, done) => {
                  // A removed key makes the last test result wrong.
                  if (tag === "remove") setResults((r) => ({ ...r, [row.id]: undefined }));
                  return run(`${tag}:${row.id}`, action, done);
                }}
                onSaved={(next) => {
                  setResults((r) => ({ ...r, [row.id]: undefined }));
                  apply(next);
                }}
              />
            ))}
          </ol>
          {visibleProviders.length === 0 && (
            <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              No providers match this filter.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Label htmlFor="ai-attempts" className="text-xs font-semibold">
              Attempts per request before giving up
            </Label>
            <select
              id="ai-attempts"
              className="h-10 rounded-lg border border-border bg-background px-2 text-xs sm:h-8"
              value={view.maxAttempts}
              disabled={!writable || !!busy}
              onChange={(e) =>
                void run(
                  "attempts",
                  () => saveAiSettingsFn({ data: { maxAttempts: Number(e.target.value) } }),
                  "Retry limit saved",
                )
              }
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-muted-foreground">
              Each attempt can go to a different provider or model.
            </span>
          </div>
        </CardContent>
      </Card>

      <Activity compact={compact}>
        <Usage view={view} quotasToday={quotasToday} />
        <FailedJobs
          loaded={jobsLoaded}
          platformJobs={platformJobs}
          offlineSets={offlineSets}
          onDismissed={() => void refresh()}
        />
      </Activity>
    </div>
  );
}

function Activity({ compact, children }: { compact: boolean; children: ReactNode }) {
  if (!compact) return <>{children}</>;
  return (
    <details className="rounded-2xl border border-border px-4 py-3">
      <summary className="cursor-pointer text-sm font-semibold">Usage, errors and jobs</summary>
      <div className="mt-3 space-y-4">{children}</div>
    </details>
  );
}

/* ── Add a key in one step ─────────────────────────────────── */

function QuickAdd({
  hasUsable,
  onSaved,
}: {
  hasUsable: boolean;
  onSaved: (view: AiProvidersView) => void;
}) {
  const [key, setKey] = useState("");
  const [picked, setPicked] = useState<AiProviderId | "">("");
  const [customUrl, setCustomUrl] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const detected = providerForKey(key);
  const target = picked || detected;
  const inputId = useId();
  const isCustom = target === "custom";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target || !key.trim()) return;
    if (isCustom && !customUrl.trim()) {
      setResult({
        ok: false,
        message: "Enter the custom endpoint Base URL (e.g. https://host/v1).",
      });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const next = await saveAiProviderFn({
        data: {
          id: target,
          apiKey: key.trim(),
          ...(isCustom && customUrl.trim() ? { baseUrl: customUrl.trim() } : {}),
          ...(isCustom && customModel.trim() ? { model: customModel.trim() } : {}),
          enabled: true,
          makePrimary: !hasUsable,
        },
      });
      onSaved(next);
      setKey("");
      setPicked("");
      setCustomUrl("");
      setCustomModel("");
      toast.success(`${label(target)} added`);
    } catch (err) {
      setResult({ ok: false, message: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="rounded-2xl dark:border-white/[0.08] dark:bg-[#18233B]">
      <CardHeader className="pb-3">
        <CardTitle className="font-serif text-base">Add or Update an API Key</CardTitle>
        <CardDescription className="text-xs">
          Every key is verified live with a tiny probe before saving, then encrypted on the server.
          Free keys:{" "}
          {(["gemini", "groq", "openrouter"] as const).map((id, i) => (
            <span key={id}>
              {i > 0 && ", "}
              <a
                href={AI_PROVIDERS_META[id].keyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold text-sky-700 underline dark:text-sky-300"
              >
                {AI_PROVIDERS_META[id].label}
                <ExternalLink className="size-3" />
              </a>
            </span>
          ))}
          . Free plans have request limits.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-2.5" autoComplete="off">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Label htmlFor={inputId} className="sr-only">
              API key
            </Label>
            <Input
              id={inputId}
              type="password"
              autoComplete="new-password"
              value={key}
              placeholder="Paste API key (auto-detects Gemini / Groq / OpenRouter / OpenAI)…"
              className={cn(fieldClass, "flex-1")}
              onChange={(e) => {
                setKey(e.target.value);
                setResult(null);
              }}
            />
            <select
              aria-label="Provider for this key"
              className="h-10 rounded-xl border border-border bg-background px-2 text-xs sm:h-9 dark:border-white/[0.08] dark:bg-[#111A2E]"
              value={target ?? ""}
              onChange={(e) => setPicked(e.target.value as AiProviderId | "")}
            >
              <option value="">Which provider?</option>
              {AI_PROVIDER_IDS.map((id) => (
                <option key={id} value={id}>
                  {AI_PROVIDERS_META[id].label}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              className="h-9 bg-sky-600 text-xs text-white hover:bg-sky-500 cursor-pointer"
              disabled={busy || !key.trim() || !target}
            >
              {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              Test and save
            </Button>
          </div>
          {isCustom && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="Base URL (e.g. https://api.together.xyz/v1)"
                className={fieldClass}
              />
              <Input
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                placeholder="Model ID (e.g. meta-llama/Llama-3.3-70B-Instruct-Turbo)"
                className={fieldClass}
              />
            </div>
          )}
          {result && !result.ok && <ResultLine result={result} />}
        </form>
      </CardContent>
    </Card>
  );
}

/* ── One provider ──────────────────────────────────────────── */

/** Full-width, finger-sized on a phone; compact from small screens up. */
const actionClass = "h-10 flex-1 gap-1.5 text-xs sm:h-8 sm:flex-none";

function ProviderCard({
  row,
  position,
  first,
  last,
  writable,
  canEditKeys,
  busy,
  result,
  onTest,
  onMove,
  onRun,
  onSaved,
}: {
  row: Row;
  position: number;
  first: boolean;
  last: boolean;
  writable: boolean;
  canEditKeys: boolean;
  busy: string | null;
  result?: TestResult;
  onTest: () => void;
  onMove: (by: -1 | 1) => void;
  onRun: (tag: string, action: () => Promise<AiProvidersView>, done: string) => Promise<boolean>;
  onSaved: (view: AiProvidersView) => void;
}) {
  const meta = AI_PROVIDERS_META[row.id];
  const name = label(row.id);
  const status = statusOf(row);
  const [editing, setEditing] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"remove" | "reset" | null>(null);
  const [loaded, setLoaded] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelNote, setModelNote] = useState<TestResult | null>(null);
  const uid = useId();

  const models = [...new Set([...meta.models, ...loaded, row.model].filter(Boolean))];
  const hasSavedKey = row.keySource === "saved" || row.keyUnreadable;
  const hasOverride = Boolean(row.hasSavedOverride);
  const canResetRow =
    hasOverride &&
    (canEditKeys || (!hasSavedKey && (!row.baseUrl || row.baseUrl === meta.baseUrl)));
  // The model is gone: either the test just said so, or the live requests did.
  const gone =
    result?.kind === "model" || (row.health?.state === "down" && row.health.kind === "model");
  const replacement = gone
    ? (result?.suggestedModel ?? meta.models.find((m) => m !== row.model))
    : undefined;

  const setModel = (model: string) =>
    void onRun(
      "model",
      async () => {
        const next = await saveAiProviderFn({ data: { id: row.id, model } });
        onSaved(next);
        return next;
      },
      `${name} now uses ${model}`,
    );

  const loadModels = async () => {
    setLoadingModels(true);
    setModelNote(null);
    try {
      const res = await listAiModelsFn({ data: { id: row.id } });
      setLoaded(res.models);
      setModelNote(res);
    } catch (e) {
      setModelNote({ ok: false, message: errorText(e) });
    } finally {
      setLoadingModels(false);
    }
  };

  return (
    <li
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-muted/20 p-3.5 dark:border-white/[0.08] dark:bg-[#111A2E]",
        row.blockedByFreeOnly && "opacity-75",
      )}
      data-provider={row.id}
    >
      <div className="flex items-start gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-background text-xs font-bold dark:bg-[#18233B]">
          {position}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
            {name}
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                row.freeTier
                  ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  : "border-border bg-muted text-muted-foreground",
              )}
            >
              {row.freeTier ? "Free tier" : "Paid"}
            </span>
            <span
              className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", status.tone)}
            >
              {status.text}
            </span>
            {hasOverride && (
              <span className="rounded-full border border-border/80 bg-background/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground dark:border-white/[0.08]">
                Saved config
              </span>
            )}
          </p>
          <p className="break-words text-[11px] text-muted-foreground">
            {row.keySource === "saved"
              ? `Key saved in DB ${row.keyHint}`
              : row.keySource === "env"
                ? `Key from env ${row.keyHint}`
                : "No key"}
            {row.rpm > 0 && row.keySource && ` · ${row.requestsLastMinute}/${row.rpm} req/min`}
          </p>
          {ROUTING_NOTES[row.id] && (
            <p className="mt-1 text-[11px] text-muted-foreground/90">{ROUTING_NOTES[row.id]}</p>
          )}
        </div>
        <Switch
          checked={row.enabled}
          disabled={!writable || !!busy}
          aria-label={`Use ${name}`}
          onCheckedChange={(enabled) =>
            void onRun(
              "toggle",
              () => saveAiProviderFn({ data: { id: row.id, enabled } }),
              `${name} ${enabled ? "turned on" : "turned off"}`,
            )
          }
        />
      </div>

      {row.keyUnreadable && (
        <p role="alert" className="text-[11px] text-rose-700 dark:text-rose-300">
          Saved key cannot be decrypted (AI_KEYS_SECRET changed?). Replace or reset it.
        </p>
      )}

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`${uid}-model`} className="text-xs">
            Model
          </Label>
          {row.keySource && (
            <button
              type="button"
              className="min-h-10 py-1 sm:min-h-0 text-[11px] font-semibold text-sky-700 underline disabled:opacity-50 dark:text-sky-300 cursor-pointer"
              disabled={loadingModels || !!busy}
              onClick={() => void loadModels()}
            >
              {loadingModels ? "Loading…" : "Fetch live models"}
            </button>
          )}
        </div>
        <select
          id={`${uid}-model`}
          className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-2 font-mono text-xs sm:h-9 dark:border-white/[0.08] dark:bg-[#0B1120]"
          value={row.model}
          disabled={!writable || !!busy || models.length === 0}
          onChange={(e) => setModel(e.target.value)}
        >
          {!row.model && <option value="">Click Edit to set model…</option>}
          {models.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        {modelNote && !modelNote.ok && <ResultLine result={modelNote} />}
      </div>

      {row.health && row.health.state !== "ready" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px]">
          <span className="break-words text-amber-900 dark:text-amber-200">
            {row.health.message} — retry after {new Date(row.health.until).toLocaleTimeString()}.
          </span>
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void onRun(
                "clear-health",
                () => clearAiProviderHealthFn({ data: { id: row.id } }),
                `Cleared cooldown for ${name}`,
              )
            }
            className="shrink-0 font-semibold text-sky-700 underline dark:text-sky-300 cursor-pointer"
          >
            Clear cooldown
          </button>
        </div>
      )}
      {result && <ResultLine result={result} />}
      {replacement && writable && (
        <Button
          size="sm"
          className="h-auto min-h-10 whitespace-normal break-all text-xs sm:min-h-8"
          disabled={!!busy}
          onClick={() => setModel(replacement)}
        >
          Switch to {replacement}
        </Button>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        <Button
          size="icon"
          variant="outline"
          className="size-10 sm:size-8 cursor-pointer"
          disabled={!writable || first || !!busy}
          aria-label={`Move ${name} up`}
          onClick={() => onMove(-1)}
        >
          <ArrowUp className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="size-10 sm:size-8 cursor-pointer"
          disabled={!writable || last || !!busy}
          aria-label={`Move ${name} down`}
          onClick={() => onMove(1)}
        >
          <ArrowDown className="size-4" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          className={cn(actionClass, "cursor-pointer")}
          disabled={!!busy || !row.keySource}
          onClick={onTest}
        >
          {busy === `test:${row.id}` ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Zap className="size-3.5" />
          )}
          Test
        </Button>
        {writable && (
          <Button
            size="sm"
            variant={editing ? "secondary" : "outline"}
            className={cn(actionClass, "cursor-pointer")}
            aria-expanded={editing}
            disabled={!!busy}
            onClick={() => setEditing((v) => !v)}
          >
            <Pencil className="size-3.5" />
            {editing ? "Close" : "Edit"}
          </Button>
        )}
        {canEditKeys &&
          hasSavedKey &&
          (confirmAction === "remove" ? (
            <Button
              autoFocus
              size="sm"
              variant="destructive"
              className={cn(actionClass, "cursor-pointer")}
              disabled={!!busy}
              onClick={() => {
                setConfirmAction(null);
                void onRun(
                  "remove",
                  () => removeAiProviderFn({ data: { id: row.id } }),
                  `${name} saved key deleted`,
                );
              }}
              onBlur={() => setConfirmAction(null)}
            >
              Confirm remove
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className={cn(actionClass, "text-destructive cursor-pointer")}
              disabled={!!busy}
              onClick={() => setConfirmAction("remove")}
            >
              <Trash2 className="size-3.5" />
              Remove key
            </Button>
          ))}
        {writable &&
          canResetRow &&
          (confirmAction === "reset" ? (
            <Button
              autoFocus
              size="sm"
              variant="destructive"
              className={cn(actionClass, "cursor-pointer")}
              disabled={!!busy}
              onClick={() => {
                setConfirmAction(null);
                setEditing(false);
                void onRun(
                  "reset",
                  () => resetAiProviderFn({ data: { id: row.id } }),
                  `Deleted saved config for ${name}`,
                );
              }}
              onBlur={() => setConfirmAction(null)}
            >
              Confirm delete
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              title="Delete saved database/file override and restore default settings"
              className={cn(
                actionClass,
                "text-muted-foreground hover:text-destructive cursor-pointer",
              )}
              disabled={!!busy}
              onClick={() => setConfirmAction("reset")}
            >
              <RotateCcw className="size-3.5" />
              Delete config
            </Button>
          ))}
      </div>

      {editing && writable && (
        <ProviderEditForm
          row={row}
          position={position}
          models={models}
          canEditKeys={canEditKeys}
          onCancel={() => setEditing(false)}
          onSaved={(next) => {
            onSaved(next);
            setEditing(false);
          }}
        />
      )}
    </li>
  );
}

/** Unified Edit / Update form: Model ID, RPM, Priority, Endpoint, and Key replacement + live probe. */
function ProviderEditForm({
  row,
  position,
  models,
  canEditKeys,
  onCancel,
  onSaved,
}: {
  row: Row;
  position: number;
  models: string[];
  canEditKeys: boolean;
  onCancel: () => void;
  onSaved: (view: AiProvidersView) => void;
}) {
  const meta = AI_PROVIDERS_META[row.id];
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(row.model);
  const [baseUrl, setBaseUrl] = useState(row.baseUrl);
  const [rpm, setRpm] = useState(String(row.rpm));
  const [makePrimary, setMakePrimary] = useState(position === 1);
  const [busy, setBusy] = useState(false);
  const [probing, setProbing] = useState(false);
  const [status, setStatus] = useState<TestResult | null>(null);
  const uid = useId();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    const limit = Number(rpm);
    try {
      const next = await saveAiProviderFn({
        data: {
          id: row.id,
          apiKey: canEditKeys ? apiKey.trim() || undefined : undefined,
          model: model.trim() || undefined,
          baseUrl:
            canEditKeys && baseUrl.trim() !== row.baseUrl
              ? baseUrl.trim() || meta.baseUrl || undefined
              : undefined,
          rpm: Number.isFinite(limit)
            ? Math.min(10_000, Math.max(0, Math.round(limit)))
            : undefined,
          ...(makePrimary && position !== 1 ? { makePrimary: true } : {}),
        },
      });
      toast.success(`${meta.label} updated`);
      onSaved(next);
    } catch (err) {
      setStatus({ ok: false, message: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleProbe = async () => {
    setProbing(true);
    setStatus(null);
    try {
      const res = await testAiProviderFn({
        data: {
          id: row.id,
          apiKey: canEditKeys ? apiKey.trim() || undefined : undefined,
          model: model.trim() || undefined,
          baseUrl:
            canEditKeys && baseUrl.trim() !== row.baseUrl ? baseUrl.trim() || undefined : undefined,
        },
      });
      setStatus(res);
    } catch (err) {
      setStatus({ ok: false, message: errorText(err) });
    } finally {
      setProbing(false);
    }
  };

  return (
    <form
      className="space-y-3 rounded-xl border border-border bg-background p-3.5 dark:border-white/[0.08] dark:bg-[#0B1120]"
      autoComplete="off"
      onSubmit={submit}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-2 dark:border-white/[0.08]">
        <span className="text-xs font-bold text-foreground">Edit {meta.label}</span>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close editor"
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {meta.note && <p className="text-[11px] text-muted-foreground">{meta.note}</p>}

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`${uid}-edit-model`} className="text-xs">
            Model ID (type any model or pick below)
          </Label>
          {meta.defaultModel && model !== meta.defaultModel && (
            <button
              type="button"
              onClick={() => setModel(meta.defaultModel)}
              className="text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
            >
              Default ({meta.defaultModel})
            </button>
          )}
        </div>
        <Input
          id={`${uid}-edit-model`}
          className={cn(fieldClass, "h-9")}
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder={meta.defaultModel || "e.g. gpt-4o-mini or custom model id"}
        />
        {models.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {models.slice(0, 6).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModel(m)}
                className={cn(
                  "rounded-md border px-2 py-0.5 font-mono text-[10px] transition cursor-pointer",
                  model === m
                    ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold"
                    : "border-border text-muted-foreground hover:bg-muted dark:border-white/[0.08]",
                )}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${uid}-edit-rpm`} className="text-xs">
            Rate limit (req/min, 0 = none)
          </Label>
          <Input
            id={`${uid}-edit-rpm`}
            type="number"
            min={0}
            max={10000}
            className={cn(fieldClass, "h-9")}
            value={rpm}
            onChange={(e) => setRpm(e.target.value)}
          />
        </div>
        <div className="flex items-end pb-1">
          <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
            <Switch checked={makePrimary} onCheckedChange={setMakePrimary} />
            Make #1 Primary Provider
          </label>
        </div>
      </div>

      {canEditKeys && (
        <>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`${uid}-edit-url`} className="text-xs">
                Endpoint (Base URL)
              </Label>
              {meta.baseUrl && baseUrl !== meta.baseUrl && (
                <button
                  type="button"
                  onClick={() => setBaseUrl(meta.baseUrl)}
                  className="text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
                >
                  Reset URL
                </button>
              )}
            </div>
            <Input
              id={`${uid}-edit-url`}
              className={cn(fieldClass, "h-9")}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={meta.baseUrl || "https://your-endpoint/v1"}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor={`${uid}-edit-key`} className="text-xs">
              {row.keySource === "saved"
                ? "Replace API Key (leave blank to keep current)"
                : "API Key"}
            </Label>
            <Input
              id={`${uid}-edit-key`}
              type="password"
              autoComplete="new-password"
              className={cn(fieldClass, "h-9")}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={row.keyHint ? `Current: ${row.keyHint}` : "Paste API key"}
            />
          </div>
        </>
      )}

      {status && <ResultLine result={status} />}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || probing}
          onClick={() => void handleProbe()}
          className="h-8 gap-1.5 text-xs cursor-pointer"
        >
          {probing ? <Loader2 className="size-3.5 animate-spin" /> : <Zap className="size-3.5" />}
          Probe Settings
        </Button>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onCancel}
            className="h-8 text-xs cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={busy || probing}
            className="h-8 gap-1.5 bg-sky-600 text-xs text-white hover:bg-sky-500 cursor-pointer"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            {apiKey.trim() ? "Test & Save" : "Save Updates"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/* ── Keys still sitting in this browser ────────────────────── */

const BROWSER_PROVIDERS: AiStudyProvider[] = [
  "gemini",
  "groq",
  "openai",
  "anthropic",
  "deepseek",
  "custom",
];

/** Older versions kept keys in this browser. Offer to move them to the server, or forget them. */
function BrowserKeys({
  view,
  onSaved,
}: {
  view: AiProvidersView;
  onSaved: (view: AiProvidersView) => void;
}) {
  const { config, setAiStudy, setAiStudyProviderSettings } = useIntegrations();
  const [busy, setBusy] = useState(false);
  const held = BROWSER_PROVIDERS.map((id) => {
    const own = config.aiStudy.providers?.[id]?.apiKey?.trim();
    const top = config.aiStudy.provider === id ? config.aiStudy.apiKey?.trim() : "";
    return { id, key: own || top || "" };
  }).filter((h) => h.key);

  if (!held.length) return null;

  const forget = (id: AiStudyProvider) => {
    setAiStudyProviderSettings(id, { apiKey: "" });
    if (config.aiStudy.provider === id) setAiStudy({ apiKey: "" });
  };

  const move = async (id: AiStudyProvider, key: string) => {
    setBusy(true);
    try {
      const settings = config.aiStudy.providers?.[id];
      const row = view.providers.find((p) => p.id === id);
      const next = await saveAiProviderFn({
        data: {
          id,
          apiKey: key,
          enabled: true,
          model: row?.keySource ? row.model : settings?.model || undefined,
          baseUrl: id === "custom" ? settings?.baseUrl || undefined : undefined,
        },
      });
      forget(id);
      onSaved(next);
      toast.success(`${label(id)} key moved to the server`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
      <p className="flex items-start gap-2 text-xs">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <span>
          This browser still holds API keys. Anyone using this computer could read them, and
          requests sent with them skip the fallback order.
        </span>
      </p>
      {held.map(({ id, key }) => (
        <div key={id} className="flex flex-wrap items-center gap-2 pl-6 text-xs">
          <span className="font-semibold">
            {label(id)} ••••{key.slice(-4)}
          </span>
          <Button
            size="sm"
            className="h-7 text-xs"
            disabled={busy}
            onClick={() => void move(id, key)}
          >
            Move to server
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={busy}
            onClick={() => forget(id)}
          >
            Forget
          </Button>
        </div>
      ))}
    </div>
  );
}

/* ── Usage and errors ──────────────────────────────────────── */

function Usage({
  view,
  quotasToday,
}: {
  view: AiProvidersView;
  quotasToday: AdminAiStudyOverview["quotasToday"];
}) {
  const { total, today, recentErrors, days } = view.usage;
  const ids = Object.keys(total);
  return (
    <Card className="rounded-2xl">
      <CardHeader className="pb-3">
        <CardTitle className="font-serif text-base">Usage, Student Quotas and Errors</CardTitle>
        <CardDescription className="text-xs">
          Requests this server sent in the last {days} days and today&apos;s per-student Postgres
          quota usage.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {ids.length === 0 ? (
          <p className="text-xs text-muted-foreground">No AI requests recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 pr-3 font-medium">Provider</th>
                  <th className="py-1 pr-3 font-medium">Today</th>
                  <th className="py-1 pr-3 font-medium">{days} days</th>
                  <th className="py-1 pr-3 font-medium">Failed</th>
                  <th className="py-1 pr-3 font-medium">Tokens in / out</th>
                  <th className="py-1 font-medium">Average time</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {ids.map((id) => {
                  const t = total[id];
                  return (
                    <tr key={id} className="border-t border-border">
                      <td className="py-1.5 pr-3 font-semibold">{label(id)}</td>
                      <td className="py-1.5 pr-3">{today[id]?.requests ?? 0}</td>
                      <td className="py-1.5 pr-3">{t.requests}</td>
                      <td className="py-1.5 pr-3">{t.failed}</td>
                      <td className="py-1.5 pr-3">
                        {t.inTokens.toLocaleString()} / {t.outTokens.toLocaleString()}
                      </td>
                      <td className="py-1.5">
                        {(t.ms / Math.max(1, t.requests) / 1000).toFixed(1)} s
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {quotasToday.length > 0 && (
          <details className="rounded-xl border border-border p-3" open>
            <summary className="cursor-pointer text-xs font-semibold">
              Student Daily Quotas Used Today ({quotasToday.length} active account
              {quotasToday.length === 1 ? "" : "s"})
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-3 font-medium">User</th>
                    <th className="py-1 pr-3 font-medium">AI Calls</th>
                    <th className="py-1 pr-3 font-medium">Doc Uploads</th>
                    <th className="py-1 font-medium">Est. Tokens</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {quotasToday.map((qRow) => (
                    <tr key={String(qRow.userId)} className="border-t border-border">
                      <td className="py-1.5 pr-3">
                        <span className="font-semibold">{qRow.name}</span>{" "}
                        <span className="text-[11px] text-muted-foreground">({qRow.email})</span>
                      </td>
                      <td className="py-1.5 pr-3">{qRow.aiCalls}</td>
                      <td className="py-1.5 pr-3">{qRow.uploadsCount}</td>
                      <td className="py-1.5">{Number(qRow.tokensEst || 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}

        {recentErrors.length > 0 && (
          <details className="rounded-xl border border-border p-3">
            <summary className="cursor-pointer text-xs font-semibold">
              Recent API errors ({recentErrors.length})
            </summary>
            <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto text-[11px]">
              {recentErrors.map((e, i) => (
                <li key={`${e.at}-${i}`} className="border-t border-border pt-2">
                  <p className="font-semibold">
                    {label(e.provider)} · {e.model} · {e.kind ?? "error"}
                  </p>
                  <p className="text-muted-foreground">
                    {new Date(e.at).toLocaleString()} · while making {e.task}
                  </p>
                  {e.message && <p className="break-words">{e.message}</p>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

/* ── Generation jobs that need attention ───────────────────── */

/** How many sections of a finished job the offline engine wrote instead of the AI. */
function offlineSections(job: APlusJob): number {
  if (job.status !== "done" && job.status !== "partial") return 0;
  return Object.values(loadResults(job)).filter((r) => offlineFieldsOf(r).length).length;
}

function jobOutcome(job: APlusJob, offline: number): string {
  if (job.status === "running") return "interrupted";
  if (job.status === "failed") return "failed";
  const without = offline ? `${offline} section${offline === 1 ? "" : "s"} built without AI` : null;
  if (job.status === "partial") {
    return without ? `finished with gaps, ${without}` : "finished with gaps";
  }
  return `finished, ${without}`;
}

/** What the offline engine wrote, chapter by chapter. */
function OfflineChapters({ chapters, whole }: { chapters: ChapterSource[]; whole: boolean }) {
  const lines = offlineChapterLines(chapters);
  if (!lines.length) {
    return (
      <p className="mt-2">
        {whole
          ? "The whole set was built without AI."
          : "Parts of this set were built without AI (no record of which chapters)."}
      </p>
    );
  }
  return (
    <div className="mt-2">
      <p>Written by the offline engine, without AI:</p>
      <ul className="mt-1 max-h-32 list-disc overflow-y-auto pl-4">
        {lines.map((line) => (
          <li key={line} className="break-words">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FailedJobs({
  loaded,
  platformJobs,
  offlineSets,
  onDismissed,
}: {
  loaded: boolean;
  platformJobs: AdminAiStudyOverview["jobs"];
  offlineSets: OfflineBuiltSet[];
  onDismissed: () => void;
}) {
  const [localRows, setLocalRows] = useState<Array<{ job: APlusJob; offline: number }>>([]);
  const [dismissingId, setDismissingId] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      if (!live) return;
      setLocalRows(
        listJobs()
          .filter((job) => job.status !== "cancelled")
          .map((job) => ({ job, offline: offlineSections(job) }))
          .filter(({ job, offline }) => offline > 0 || isInterrupted(job))
          .slice(0, 20),
      );
    };
    load();
    void mediaReady.then(load);
    const unsubscribe = subscribeJobs(load);
    return () => {
      live = false;
      unsubscribe();
    };
  }, []);

  const unfinished = (status: string) =>
    status === "failed" || status === "partial" || status === "running" || status === "queued";
  const dbAttentionJobs = platformJobs.filter(
    (j) => unfinished(j.status) || (j.generation && j.generation.source !== "ai"),
  );
  // Offline-built sets whose job is not listed above (older sets, or a dismissed job).
  const otherSets = offlineSets.filter(
    (set) => !dbAttentionJobs.some((j) => j.studySetId === set.id),
  );

  const dismissDbJob = async (jobId: string) => {
    setDismissingId(jobId);
    try {
      const res = await adminDeleteAiStudyJobFn({ data: { jobId } });
      if (res.ok) {
        toast.success("Job record dismissed");
        onDismissed();
      } else {
        toast.error(res.error.message);
      }
    } finally {
      setDismissingId(null);
    }
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader className="pb-3">
        <CardTitle className="font-serif text-base">
          Platform Study Generation Jobs (Postgres &amp; Local)
        </CardTitle>
        <CardDescription className="text-xs">
          Failed, interrupted, partial or offline-built student document pipelines across all
          accounts ({platformJobs.length} total tracked in Postgres).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {dbAttentionJobs.length === 0 && localRows.length === 0 && otherSets.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {loaded
              ? "No failed, interrupted or offline-built jobs or study sets across the platform."
              : "The job list could not be loaded."}
          </p>
        ) : (
          <>
            {dbAttentionJobs.map((j) => (
              <details key={String(j.id)} className="rounded-xl border border-border p-3 text-xs">
                <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold">{j.fileName}</span>{" "}
                    <span className="text-muted-foreground">
                      · {j.ownerName} ({j.ownerEmail}) · {j.status} ({j.percent}%) ·{" "}
                      {j.generation && j.generation.source !== "ai"
                        ? `${describeSource(j.generation.source)} · `
                        : ""}
                      {new Date(j.updatedAt).toLocaleString()}
                    </span>
                  </span>
                </summary>
                <p className="mt-2">
                  Stage: {j.stage} — {j.message || "In progress"}
                  {typeof j.retryCount === "number" && j.retryCount > 0
                    ? ` · Retry #${j.retryCount}`
                    : ""}
                  {j.nextRetryAt
                    ? ` · Next retry: ${new Date(j.nextRetryAt).toLocaleString()}`
                    : ""}
                </p>
                {j.fallbackReason && (
                  <p className="mt-1 text-amber-700 dark:text-amber-300">
                    Fallback reason: {j.fallbackReason}
                  </p>
                )}
                {j.error && <p className="mt-1 text-rose-600 dark:text-rose-400">{j.error}</p>}
                {j.generation && j.generation.source !== "ai" && (
                  <OfflineChapters
                    chapters={j.generation.chapters}
                    whole={j.generation.source === "offline"}
                  />
                )}
                {Array.isArray(j.logs) && j.logs.length > 0 && (
                  <ul className="mt-1 max-h-40 overflow-y-auto text-[11px] text-muted-foreground">
                    {j.logs.slice(-10).map((l: { t?: number; msg?: string }, idx: number) => (
                      <li key={idx} className="break-words">
                        {l.t ? new Date(l.t).toLocaleTimeString() : ""} — {l.msg}
                      </li>
                    ))}
                  </ul>
                )}
                {unfinished(j.status) && (
                  <div className="mt-2 flex items-center gap-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      disabled={dismissingId === j.id}
                      onClick={() => void dismissDbJob(String(j.id))}
                    >
                      {dismissingId === j.id ? "Removing…" : "Dismiss job"}
                    </Button>
                  </div>
                )}
              </details>
            ))}

            {otherSets.map((set) => (
              <details key={set.id} className="rounded-xl border border-border p-3 text-xs">
                <summary className="cursor-pointer">
                  <span className="font-semibold">{set.title}</span>{" "}
                  <span className="text-muted-foreground">
                    · {set.ownerName} ({set.ownerEmail}) · study set ·{" "}
                    {describeSource(set.generation.source)} ·{" "}
                    {new Date(set.updatedAt).toLocaleString()}
                  </span>
                </summary>
                <OfflineChapters
                  chapters={set.generation.chapters}
                  whole={set.generation.source === "offline"}
                />
              </details>
            ))}

            {localRows
              .filter(({ job }) => !dbAttentionJobs.some((dbj) => dbj.id === job.id))
              .map(({ job, offline }) => (
                <details key={job.id} className="rounded-xl border border-border p-3 text-xs">
                  <summary className="cursor-pointer">
                    <span className="font-semibold">{job.fileName}</span>{" "}
                    <span className="text-muted-foreground">
                      · {jobOutcome(job, offline)} (this browser) ·{" "}
                      {new Date(job.updatedAt).toLocaleString()}
                    </span>
                  </summary>
                  <p className="mt-2">
                    Notes: {job.tasks.notes} · Flashcards: {job.tasks.flashcards} · Exam:{" "}
                    {job.tasks.exam}
                  </p>
                  {job.error && <p className="text-rose-600 dark:text-rose-400">{job.error}</p>}
                  <ul className="mt-1 max-h-40 overflow-y-auto text-[11px] text-muted-foreground">
                    {job.logs.slice(-12).map((l, i) => (
                      <li key={`${l.t}-${i}`} className="break-words">
                        {new Date(l.t).toLocaleTimeString()} — {l.msg}
                      </li>
                    ))}
                  </ul>
                  <a
                    href="/ai-study"
                    className="mt-2 inline-block font-semibold text-sky-700 underline dark:text-sky-300"
                  >
                    {offline > 0 ? "Open AI Study to improve with AI" : "Open AI Study to resume"}
                  </a>
                </details>
              ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
