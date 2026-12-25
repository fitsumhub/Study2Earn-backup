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
  ShieldCheck,
  Trash2,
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
  getAiProvidersFn,
  listAiModelsFn,
  orderAiProvidersFn,
  removeAiProviderFn,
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
type TestResult = { ok: boolean; message: string };

const label = (id: string) => (isAiProviderId(id) ? AI_PROVIDERS_META[id].label : id);
const fieldClass = "rounded-xl text-xs font-mono";

/** Green / amber / red / grey, in words first so colour is never the only signal. */
function statusOf(row: Row): { text: string; tone: string } {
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
  const [editing, setEditing] = useState<AiProviderId | null>(null);
  const [removing, setRemoving] = useState<AiProviderId | null>(null);
  const [results, setResults] = useState<Partial<Record<AiProviderId, TestResult>>>({});
  const [platformJobs, setPlatformJobs] = useState<AdminAiStudyOverview["jobs"]>([]);
  const [quotasToday, setQuotasToday] = useState<AdminAiStudyOverview["quotasToday"]>([]);
  const [offlineSets, setOfflineSets] = useState<OfflineBuiltSet[]>([]);

  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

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

  const test = async (id: AiProviderId) => {
    setBusy(`test:${id}`);
    try {
      const res = await testAiProviderFn({ data: { id } });
      setResults((r) => ({ ...r, [id]: res }));
      await refresh();
    } catch (e) {
      setResults((r) => ({ ...r, [id]: { ok: false, message: errorText(e) } }));
    } finally {
      setBusy(null);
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

  const { writable, providers } = view;
  const configured = providers.filter((p) => p.keySource);
  const others = providers.filter((p) => !p.keySource);
  const chain = configured.filter((p) => p.usable && p.health?.state !== "down");

  const move = (index: number, by: -1 | 1) => {
    const ids = configured.map((p) => p.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    void run(`move:${ids[index]}`, () =>
      orderAiProvidersFn({ data: { order: [...ids, ...others.map((p) => p.id)] } }),
    );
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
                    ? ". There is no fallback right now: the other providers are off or not working."
                    : ". Add a second provider so there is a fallback."}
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

      {!writable && !compact && (
        <p className="flex items-start gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-sky-600" />
          <span>
            This is the live site, where keys cannot be saved from a browser. Set them as server
            environment variables:{" "}
            <code className="font-mono">
              {AI_PROVIDER_IDS.map((id) => AI_PROVIDERS_META[id].envVar).join(", ")}
            </code>
            . Set <code className="font-mono">AI_PROVIDER_ORDER</code> (for example{" "}
            <code className="font-mono">gemini,groq,openrouter</code>) to choose the order.
          </span>
        </p>
      )}

      {!writable && compact && (
        <details className="rounded-2xl border border-border px-4 py-3 text-xs">
          <summary className="cursor-pointer font-semibold">How to add or change an AI key</summary>
          <p className="mt-2 text-muted-foreground">
            Keys cannot be typed into the live site. Add them as server environment variables (
            <code className="font-mono">
              {AI_PROVIDER_IDS.map((id) => AI_PROVIDERS_META[id].envVar).join(", ")}
            </code>
            ), then redeploy. Set <code className="font-mono">AI_PROVIDER_ORDER</code> (for example{" "}
            <code className="font-mono">gemini,groq,openrouter</code>) to choose the order.
          </p>
        </details>
      )}

      {writable && <BrowserKeys view={view} onSaved={apply} />}
      {writable && <QuickAdd hasUsable={chain.length > 0} onSaved={apply} />}

      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="font-serif text-base">
            Providers, in the order they are tried
          </CardTitle>
          <CardDescription className="text-xs">
            Only the first working provider is used. Others are contacted only when it fails.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {configured.length === 0 && (
            <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              No provider has a key yet. Add one above, or set its environment variable.
            </p>
          )}

          <ol className="space-y-2">
            {configured.map((row, index) => {
              const status = statusOf(row);
              const name = label(row.id);
              return (
                <li
                  key={row.id}
                  className="rounded-xl border border-border bg-muted/20 p-3"
                  data-provider={row.id}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-background text-xs font-bold">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {name}
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            status.tone,
                          )}
                        >
                          {status.text}
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {row.keySource === "env"
                          ? "Key from environment"
                          : "Key saved on the server"}{" "}
                        {row.keyHint} · {row.model || "no model set"}
                        {row.rpm > 0 &&
                          ` · ${row.requestsLastMinute}/${row.rpm} requests this minute`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      {writable && (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            disabled={index === 0 || !!busy}
                            aria-label={`Move ${name} up`}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp className="size-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            disabled={index === configured.length - 1 || !!busy}
                            aria-label={`Move ${name} down`}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown className="size-4" />
                          </Button>
                          <Switch
                            checked={row.enabled}
                            disabled={!!busy}
                            aria-label={`Use ${name}`}
                            onCheckedChange={(enabled) =>
                              void run(
                                `toggle:${row.id}`,
                                () => saveAiProviderFn({ data: { id: row.id, enabled } }),
                                `${name} ${enabled ? "turned on" : "turned off"}`,
                              )
                            }
                          />
                        </>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5 text-xs"
                        disabled={!!busy}
                        onClick={() => void test(row.id)}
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
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label={`Edit ${name}`}
                          aria-expanded={editing === row.id}
                          onClick={() => setEditing(editing === row.id ? null : row.id)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      )}
                      {writable &&
                        row.keySource === "saved" &&
                        (removing === row.id ? (
                          <Button
                            // Focused, so that clicking anywhere else cancels the confirmation.
                            autoFocus
                            size="sm"
                            variant="destructive"
                            className="h-8 text-xs"
                            disabled={!!busy}
                            onClick={() => {
                              setRemoving(null);
                              void run(
                                `remove:${row.id}`,
                                () => removeAiProviderFn({ data: { id: row.id } }),
                                `${name} key removed`,
                              );
                            }}
                            onBlur={() => setRemoving(null)}
                          >
                            Remove key?
                          </Button>
                        ) : (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8 text-destructive"
                            aria-label={`Remove the ${name} key`}
                            onClick={() => setRemoving(row.id)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ))}
                    </div>
                  </div>

                  {row.health && row.health.state !== "ready" && (
                    <p className="mt-2 break-words text-[11px] text-muted-foreground">
                      {row.health.message} — tried again after{" "}
                      {new Date(row.health.until).toLocaleTimeString()}.
                    </p>
                  )}

                  {results[row.id] && (
                    <div className="mt-2">
                      <ResultLine result={results[row.id]!} />
                    </div>
                  )}
                  {editing === row.id && writable && (
                    <ProviderEditor
                      key={row.id}
                      row={row}
                      onSaved={(next) => {
                        apply(next);
                        setEditing(null);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ol>

          {writable && others.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">Not set up yet</p>
              <div className="flex flex-wrap gap-2">
                {others.map((row) => (
                  <Button
                    key={row.id}
                    size="sm"
                    variant={editing === row.id ? "secondary" : "outline"}
                    className="h-8 text-xs"
                    aria-expanded={editing === row.id}
                    onClick={() => setEditing(editing === row.id ? null : row.id)}
                  >
                    + {label(row.id)}
                  </Button>
                ))}
              </div>
              {others.map(
                (row) =>
                  editing === row.id && (
                    <ProviderEditor
                      key={row.id}
                      row={row}
                      onSaved={(next) => {
                        apply(next);
                        setEditing(null);
                      }}
                    />
                  ),
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Label htmlFor="ai-attempts" className="text-xs font-semibold">
              Attempts per request before giving up
            </Label>
            <select
              id="ai-attempts"
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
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
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const detected = providerForKey(key);
  const target = picked || detected;
  const inputId = useId();

  const save = async (id: AiProviderId) => {
    const next = await saveAiProviderFn({
      data: { id, apiKey: key.trim(), enabled: true, makePrimary: !hasUsable },
    });
    onSaved(next);
    setKey("");
    setPicked("");
    setResult(null);
    toast.success(`${label(id)} added`);
  };

  const submit = async (e: FormEvent, skipTest = false) => {
    e.preventDefault();
    if (!target || !key.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      if (!skipTest) {
        const res = await testAiProviderFn({ data: { id: target, apiKey: key.trim() } });
        if (!res.ok) {
          setResult(res);
          return;
        }
      }
      await save(target);
    } catch (err) {
      setResult({ ok: false, message: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader className="pb-3">
        <CardTitle className="font-serif text-base">Add an API key</CardTitle>
        <CardDescription className="text-xs">
          The key is tested with one small request, then kept on the server. Free keys:{" "}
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
        <form onSubmit={submit} className="space-y-2" autoComplete="off">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Label htmlFor={inputId} className="sr-only">
              API key
            </Label>
            <Input
              id={inputId}
              type="password"
              autoComplete="new-password"
              value={key}
              placeholder="Paste an API key"
              className={cn(fieldClass, "flex-1")}
              onChange={(e) => {
                setKey(e.target.value);
                setResult(null);
              }}
            />
            <select
              aria-label="Provider for this key"
              className="h-9 rounded-xl border border-border bg-background px-2 text-xs"
              value={target ?? ""}
              onChange={(e) => setPicked(e.target.value as AiProviderId | "")}
            >
              <option value="">Which provider?</option>
              {AI_PROVIDER_IDS.filter((id) => id !== "custom").map((id) => (
                <option key={id} value={id}>
                  {AI_PROVIDERS_META[id].label}
                </option>
              ))}
            </select>
            <Button type="submit" className="h-9 text-xs" disabled={busy || !key.trim() || !target}>
              {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              Test and add
            </Button>
          </div>
          {result && !result.ok && (
            <div className="space-y-2">
              <ResultLine result={result} />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                disabled={busy}
                onClick={(e) => void submit(e, true)}
              >
                Save it anyway
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

/* ── One provider's settings ───────────────────────────────── */

function ProviderEditor({ row, onSaved }: { row: Row; onSaved: (view: AiProvidersView) => void }) {
  const meta = AI_PROVIDERS_META[row.id];
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(row.model);
  const [baseUrl, setBaseUrl] = useState(row.baseUrl);
  const [rpm, setRpm] = useState(String(row.rpm));
  const [models, setModels] = useState<string[]>(meta.models);
  const [busy, setBusy] = useState<"save" | "test" | "models" | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);
  const uid = useId();

  const typed = () => ({
    id: row.id,
    apiKey: apiKey.trim() || undefined,
    model: model.trim() || undefined,
    baseUrl: baseUrl.trim() || undefined,
  });

  const act = async (kind: "save" | "test" | "models") => {
    setBusy(kind);
    setResult(null);
    try {
      if (kind === "test") setResult(await testAiProviderFn({ data: typed() }));
      else if (kind === "models") {
        const res = await listAiModelsFn({ data: typed() });
        if (res.models.length) setModels(res.models);
        setResult(res);
      } else {
        const limit = Number(rpm);
        const next = await saveAiProviderFn({
          data: {
            ...typed(),
            rpm: Number.isFinite(limit)
              ? Math.min(10_000, Math.max(0, Math.round(limit)))
              : undefined,
          },
        });
        setApiKey("");
        toast.success(`${meta.label} saved`);
        onSaved(next);
      }
    } catch (e) {
      setResult({ ok: false, message: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <form
      className="mt-3 space-y-3 rounded-xl border border-border bg-background p-3"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        void act("save");
      }}
    >
      {meta.note && <p className="text-[11px] text-muted-foreground">{meta.note}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${uid}-key`} className="text-xs">
            API key
          </Label>
          <Input
            id={`${uid}-key`}
            type="password"
            autoComplete="new-password"
            className={fieldClass}
            value={apiKey}
            placeholder={row.keySource ? `Leave blank to keep ${row.keyHint}` : "Paste the key"}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label htmlFor={`${uid}-model`} className="text-xs">
              Model
            </Label>
            <button
              type="button"
              className="text-[11px] font-semibold text-sky-700 underline disabled:opacity-50 dark:text-sky-300"
              disabled={!!busy}
              onClick={() => void act("models")}
            >
              {busy === "models" ? "Loading…" : "Load models"}
            </button>
          </div>
          <Input
            id={`${uid}-model`}
            list={`${uid}-models`}
            className={fieldClass}
            value={model}
            placeholder={meta.defaultModel || "model name"}
            onChange={(e) => setModel(e.target.value)}
          />
          <datalist id={`${uid}-models`}>
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${uid}-url`} className="text-xs">
            Address (base URL)
          </Label>
          <Input
            id={`${uid}-url`}
            className={fieldClass}
            value={baseUrl}
            placeholder={meta.baseUrl || "https://your-server/v1"}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${uid}-rpm`} className="text-xs">
            Requests per minute (0 = no limit)
          </Label>
          <Input
            id={`${uid}-rpm`}
            type="number"
            min={0}
            max={10000}
            className={fieldClass}
            value={rpm}
            onChange={(e) => setRpm(e.target.value)}
          />
        </div>
      </div>
      {result && <ResultLine result={result} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!!busy}
          onClick={() => void act("test")}
        >
          {busy === "test" && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
          Test these settings
        </Button>
        <Button type="submit" size="sm" disabled={!!busy}>
          {busy === "save" && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
          Save
        </Button>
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
    status === "failed" || status === "partial" || status === "running";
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
                </p>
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
