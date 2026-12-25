import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Gauge,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { AdminKpiCard } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { OfflineBuiltSet } from "@/lib/admin-ai-study-store";
import { panelState, requestErrorText } from "@/lib/admin-load-state";
import { getAiQualityDashboardFn } from "@/lib/api/ai-prompts.functions";
import { describeSource, offlineChapterLines } from "@/lib/aplus/source";

type QualityData = {
  migrationReady: boolean;
  offlineSets?: OfflineBuiltSet[];
  overview: {
    documentsProcessed: number;
    studySetsTotal: number;
    totalJobs: number;
    completedJobs: number;
    failedJobs: number;
    totalCalls: number;
    successfulCalls: number;
    failedCalls: number;
    needsReviewCount: number;
    avgLatencyMs: number | null;
    avgTokensPerCall: number | null;
    avgSourceChars: number | null;
    notesGenerated: number;
    flashcardsGenerated: number;
    questionsGenerated: number;
    itemsVerified: number;
    itemsFlagged: number;
    duplicatesRemoved: number;
    regeneratedCount: number;
    verificationPassRate: number | null;
    duplicateRate: number | null;
    regenerationRate: number | null;
    promptTestRuns: number;
  };
  byProvider: Array<{
    provider: string;
    calls: number;
    okCount: number;
    failedCount: number;
    successRate: number | null;
    avgLatencyMs: number;
    totalTokens: number;
  }>;
  byPromptVersion: Array<{
    promptSlug: string;
    promptVersion: number;
    calls: number;
    okCount: number;
    successRate: number | null;
    avgLatencyMs: number;
    avgTokens: number;
    itemsGenerated: number;
    itemsVerified: number;
    itemsFlagged: number;
  }>;
  recentFailures: Array<{
    id: string;
    promptSlug: string;
    provider: string;
    model: string;
    errorMessage: string;
    createdAt: string;
  }>;
};

const fmtPct = (v: number | null) => (v === null ? "—" : `${v}%`);
const fmtNum = (v: number | null, suffix = "") =>
  v === null ? "—" : `${v.toLocaleString()}${suffix}`;

/** Study sets the offline engine wrote: their content has not been through any AI check. */
function OfflineBuiltSets({ sets }: { sets: OfflineBuiltSet[] }) {
  return (
    <Card className="admin-3d-card rounded-2xl border-amber-500/30 bg-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-bold flex items-center gap-1.5">
          <AlertTriangle className="size-4 text-amber-600" />
          Offline-built study sets ({sets.length}
          {sets.length === 50 ? "+" : ""})
        </CardTitle>
        <CardDescription className="text-xs">
          Built without AI, wholly or partly, and in need of review. The owner can retry with AI
          from the study set.
        </CardDescription>
      </CardHeader>
      <CardContent className="max-h-80 overflow-y-auto p-4 pt-2 space-y-2">
        {sets.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No offline-built study sets.
          </p>
        ) : (
          sets.map((set) => (
            <div key={set.id} className="rounded-xl border border-border p-2.5 text-xs">
              <p>
                <span className="font-semibold">{set.title}</span>{" "}
                <span className="text-muted-foreground">
                  · {set.ownerName} ({set.ownerEmail}) · {describeSource(set.generation.source)} ·{" "}
                  {new Date(set.updatedAt).toLocaleDateString()}
                </span>
              </p>
              {offlineChapterLines(set.generation.chapters).map((line) => (
                <p key={line} className="mt-0.5 break-words text-muted-foreground">
                  {line}
                </p>
              ))}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export function AiQualityDashboard() {
  const [data, setData] = useState<QualityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAiQualityDashboardFn();
      if (res.ok) {
        setData(res.data);
        setLoadedAt(new Date());
        setError(null);
      } else setError(requestErrorText(res.error));
    } catch (e) {
      setError(requestErrorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const state = panelState({ hasData: data !== null, loading, error });

  if (state === "failed") {
    return (
      <Card
        role="alert"
        className="admin-3d-card rounded-2xl p-10 flex flex-col items-center gap-2 text-center text-xs"
      >
        <AlertTriangle className="size-5 text-rose-600" />
        <p className="text-sm font-semibold">Couldn&apos;t load quality metrics</p>
        <p className="text-muted-foreground">{error}</p>
        <Button size="sm" variant="outline" onClick={() => void load()} className="h-8 text-xs">
          Retry
        </Button>
      </Card>
    );
  }
  if (!data) {
    return (
      <Card className="admin-3d-card rounded-2xl p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Calculating real SQL quality telemetry…
      </Card>
    );
  }
  const o = data.overview;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-base font-bold">
            AI Quality Control &amp; Real Telemetry
          </h3>
          <p className="text-xs text-muted-foreground">
            Computed directly from stored Postgres generation, verification, and job records. Zero
            estimated or fabricated scores — metrics show &ldquo;—&rdquo; until real runs exist.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
          className="h-8 gap-1.5 text-xs rounded-xl cursor-pointer"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {state === "stale" && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs"
        >
          <AlertTriangle className="size-4 shrink-0 text-rose-600" />
          <p>
            <span className="font-semibold">Refresh failed.</span> {error} Showing data from{" "}
            {loadedAt?.toLocaleTimeString()}.
          </p>
          <Button size="sm" variant="outline" onClick={() => void load()} className="h-7 text-xs">
            Retry
          </Button>
        </div>
      )}

      {!data.migrationReady && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
          <p>
            Migration <code className="font-mono">021_ai_prompt_management</code> is pending — live
            document/study-set counts are shown below; per-call AI telemetry activates automatically
            once the migration runs.
          </p>
        </div>
      )}

      {/* Primary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Documents Processed"
          value={o.documentsProcessed}
          sub={`${o.studySetsTotal} study sets · ${o.completedJobs}/${o.totalJobs} jobs done`}
          icon={FileText}
          accent="blue"
        />
        <AdminKpiCard
          label="Verification Pass Rate"
          value={fmtPct(o.verificationPassRate)}
          sub={`${o.itemsVerified} verified · ${o.needsReviewCount} needs review`}
          icon={ShieldCheck}
          accent="emerald"
        />
        <AdminKpiCard
          label="Avg Latency / Call"
          value={fmtNum(o.avgLatencyMs, " ms")}
          sub={`${o.successfulCalls} ok / ${o.failedCalls} failed (${o.totalCalls} total)`}
          icon={Clock}
          accent="amber"
        />
        <AdminKpiCard
          label="Avg Tokens / Call"
          value={fmtNum(o.avgTokensPerCall)}
          sub={`Avg source excerpt: ${fmtNum(o.avgSourceChars, " chars")}`}
          icon={Gauge}
          accent="violet"
        />
      </div>

      {/* Secondary Output & Quality Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Smart Notes Calls", val: o.notesGenerated },
          { label: "Flashcards Generated", val: o.flashcardsGenerated },
          { label: "Questions Generated", val: o.questionsGenerated },
          { label: "Duplicate Rate", val: fmtPct(o.duplicateRate) },
          { label: "Sandbox Test Runs", val: o.promptTestRuns },
        ].map((item) => (
          <Card key={item.label} className="admin-3d-card rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              {item.label}
            </p>
            <p className="text-xl font-bold font-mono mt-1">{item.val}</p>
          </Card>
        ))}
      </div>

      {/* Provider & Prompt Version Tables */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-1.5">
              <Activity className="size-4 text-sky-600" />
              Provider Success Rates
            </CardTitle>
            <CardDescription className="text-xs">
              Actual logged calls grouped by AI provider.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {data.byProvider.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No generation calls logged yet. Generate notes, cards, or quizzes to populate live
                metrics.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-[10.5px] uppercase text-muted-foreground">
                      <th className="py-1.5 pr-2">Provider</th>
                      <th className="py-1.5 px-2 text-right">Calls</th>
                      <th className="py-1.5 px-2 text-right">Success</th>
                      <th className="py-1.5 px-2 text-right">Avg ms</th>
                      <th className="py-1.5 pl-2 text-right">Tokens</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byProvider.map((p) => (
                      <tr key={p.provider} className="border-b border-border/40">
                        <td className="py-2 pr-2 font-semibold capitalize">{p.provider}</td>
                        <td className="py-2 px-2 text-right font-mono">{p.calls}</td>
                        <td className="py-2 px-2 text-right">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {fmtPct(p.successRate)}
                          </Badge>
                        </td>
                        <td className="py-2 px-2 text-right font-mono">
                          {p.avgLatencyMs.toLocaleString()}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono">
                          {p.totalTokens.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-1.5">
              <CheckCircle2 className="size-4 text-emerald-600" />
              Prompt Version Performance
            </CardTitle>
            <CardDescription className="text-xs">
              Compare real latency, tokens, and pass rates across published prompt versions.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {data.byPromptVersion.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No prompt-versioned generation rows recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-[10.5px] uppercase text-muted-foreground">
                      <th className="py-1.5 pr-2">Prompt</th>
                      <th className="py-1.5 px-2 text-right">Ver</th>
                      <th className="py-1.5 px-2 text-right">Calls</th>
                      <th className="py-1.5 px-2 text-right">Success</th>
                      <th className="py-1.5 px-2 text-right">Items</th>
                      <th className="py-1.5 pl-2 text-right">Avg tok</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byPromptVersion.map((v) => (
                      <tr
                        key={`${v.promptSlug}-${v.promptVersion}`}
                        className="border-b border-border/40"
                      >
                        <td className="py-2 pr-2 font-mono text-[11px]">{v.promptSlug}</td>
                        <td className="py-2 px-2 text-right font-mono">v{v.promptVersion}</td>
                        <td className="py-2 px-2 text-right font-mono">{v.calls}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtPct(v.successRate)}</td>
                        <td className="py-2 px-2 text-right font-mono">{v.itemsGenerated}</td>
                        <td className="py-2 pl-2 text-right font-mono">{v.avgTokens}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {data.offlineSets && <OfflineBuiltSets sets={data.offlineSets} />}

      {/* Recent Failures */}
      {data.recentFailures.length > 0 && (
        <Card className="admin-3d-card rounded-2xl border-rose-500/30 bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="size-4" />
              Recent Failed Calls ({data.recentFailures.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-2">
            {data.recentFailures.map((f) => (
              <div
                key={f.id}
                className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-2.5 text-xs flex flex-wrap items-start justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-mono font-semibold text-foreground">
                    {f.promptSlug} · {f.provider || "unknown"} / {f.model || "—"}
                  </p>
                  <p className="text-rose-800 dark:text-rose-200 break-words">{f.errorMessage}</p>
                </div>
                <span className="text-[10.5px] font-mono text-muted-foreground shrink-0">
                  {new Date(f.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
