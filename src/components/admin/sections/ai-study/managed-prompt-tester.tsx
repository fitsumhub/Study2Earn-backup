import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Eye,
  History,
  Loader2,
  Play,
  Rocket,
  Search,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import type { AiProvidersView } from "@/components/admin/ai-providers-panel";
import { StudyPanelSkeleton } from "@/components/ai-study/StudySkeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { requestErrorText } from "@/lib/admin-load-state";
import {
  PROMPT_DEFINITIONS,
  TEMPLATE_VARIABLES,
  extractVariables,
  type PromptSlug,
  type TemplateVariableKey,
} from "@/lib/ai-prompt-registry";
import { AI_PROVIDERS_META } from "@/lib/ai-providers";
import {
  getAiPromptDetailFn,
  listAiPromptTestRunsFn,
  publishAiPromptVersionFn,
  runAiPromptSandboxTestFn,
} from "@/lib/api/ai-prompts.functions";
import type { PromptTestRunDTO, PromptVersionDTO } from "@/server/services/ai-prompts.server";
import { cn } from "@/lib/utils";

const MarkdownRenderer = lazy(() =>
  import("@/components/ai-study/MarkdownRenderer").then((m) => ({ default: m.MarkdownRenderer })),
);

function parseOutputForPreview(raw: string): {
  kind: "markdown" | "questions" | "cards" | "json";
  content: unknown;
} {
  const trimmed = raw.trim();
  const unfenced = trimmed.startsWith("```")
    ? trimmed.replace(/^```(?:json|markdown|md)?\s*/i, "").replace(/\s*```$/, "")
    : trimmed;
  if (unfenced.startsWith("{") || unfenced.startsWith("[")) {
    try {
      const parsed = JSON.parse(unfenced) as Record<string, unknown> | unknown[];
      if (!Array.isArray(parsed) && Array.isArray(parsed.questions)) {
        return { kind: "questions", content: parsed.questions };
      }
      if (!Array.isArray(parsed) && Array.isArray(parsed.cards)) {
        return { kind: "cards", content: parsed.cards };
      }
      if (Array.isArray(parsed) && parsed[0] && typeof parsed[0] === "object") {
        const first = parsed[0] as Record<string, unknown>;
        if ("front" in first && "back" in first) return { kind: "cards", content: parsed };
        if ("question" in first && "options" in first)
          return { kind: "questions", content: parsed };
      }
      return { kind: "json", content: parsed };
    } catch {
      /* fall back to markdown preview */
    }
  }
  return { kind: "markdown", content: raw };
}

const TEST_SCENARIOS: Array<{
  id: string;
  label: string;
  vars: Partial<Record<TemplateVariableKey, string>>;
}> = [
  {
    id: "normal_pdf",
    label: "Normal PDF",
    vars: {
      document_title: "Introduction to Operating Systems.pdf",
      course_name: "COSC 3012 — Operating Systems",
      chapter_title: "CPU Scheduling Algorithms",
      source_pages: "Pages 14–21",
      chapter_content:
        "[Page 14] CPU scheduling selects a process from the ready queue. FCFS is non-preemptive and suffers from the convoy effect. [Page 16] SJF minimizes average waiting time but requires burst-time estimation. [Page 19] Round Robin uses a fixed time quantum q.",
    },
  },
  {
    id: "scanned_ocr",
    label: "Scanned OCR",
    vars: {
      document_title: "Scanned_Biochem_Notes.pdf",
      chapter_title: "Enzyme Kinetics",
      source_pages: "Pages 2–4",
      chapter_content:
        "[Page 2] M1chaelis-Menten eq: v = (Vmax * [S]) / (Km + [S]). Km indicates [illegible] affinity. [Page 3] Compet1tive inhibltors raise apparent Km without changing Vmax.",
    },
  },
  {
    id: "formulas",
    label: "Formulas & Math",
    vars: {
      document_title: "Applied_Calculus_Lecture.pdf",
      chapter_title: "Eigenvalues & Matrix Diagonalization",
      source_pages: "Slides 5–12",
      chapter_content:
        "[Slide 5] For an n×n matrix A, scalar λ is an eigenvalue if det(A - λI) = 0 with non-zero eigenvector v satisfying Av = λv. [Slide 9] If A has n linearly independent eigenvectors, A = PDP^{-1}.",
    },
  },
  {
    id: "tables",
    label: "Tables & Comparisons",
    vars: {
      document_title: "Macroeconomics_Unit3.pptx",
      chapter_title: "Fiscal vs Monetary Policy",
      source_pages: "Slides 1–8",
      chapter_content:
        "[Slide 2] Fiscal Policy | Controlled by: Ministry of Finance | Tools: Taxes, Gov Spending | Lag: High legislative lag. [Slide 5] Monetary Policy | Controlled by: Central Bank (NBE) | Tools: Interest rate, Reserve req, Open market ops.",
    },
  },
  {
    id: "amharic_mixed",
    label: "English + Amharic",
    vars: {
      document_title: "Civics_Freshman_Unit2.pdf",
      chapter_title: "Rule of Law (የሕግ የበላይነት)",
      source_pages: "Pages 8–11",
      language: "Mixed English and Amharic",
      chapter_content:
        "[Page 8] Rule of law (የሕግ የበላይነት) means every citizen and government official is accountable under publicly enforced law. [Page 10] የፍትሕ ነፃነት (judicial independence) protects courts from executive interference.",
    },
  },
];

const defaultVarValues = (): Record<TemplateVariableKey, string> =>
  Object.fromEntries(TEMPLATE_VARIABLES.map((v) => [v.key, v.sample])) as Record<
    TemplateVariableKey,
    string
  >;

export function ManagedPromptTester({
  providers,
  initialSlug,
  initialVersionId,
}: {
  providers: AiProvidersView | null;
  initialSlug?: PromptSlug;
  initialVersionId?: string | null;
}) {
  const [slug, setSlug] = useState<PromptSlug>(initialSlug ?? "smart_notes");
  const [versions, setVersions] = useState<PromptVersionDTO[]>([]);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [versionId, setVersionId] = useState<string>(initialVersionId ?? "");
  const [provider, setProvider] = useState<string>("auto");
  const [model, setModel] = useState("");
  const [vars, setVars] = useState<Record<TemplateVariableKey, string>>(defaultVarValues);

  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    id: string | null;
    version: number | null;
    provider: string;
    model: string;
    latencyMs: number;
    tokensIn: number;
    tokensOut: number;
    ok: boolean;
    errorMessage: string | null;
    validation: {
      expectsJson: boolean;
      validJson: boolean | null;
      citationCount: number;
      citations: string[];
    };
    output: string;
  } | null>(null);
  const [savedRuns, setSavedRuns] = useState<PromptTestRunDTO[]>([]);
  const [outputView, setOutputView] = useState<"preview" | "raw">("preview");
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [runFilter, setRunFilter] = useState("");

  useEffect(() => {
    if (initialSlug) setSlug(initialSlug);
  }, [initialSlug]);

  const loadPrompt = useCallback(
    async (targetSlug: PromptSlug, preferredVersionId?: string | null) => {
      try {
        const [detailRes, runsRes] = await Promise.all([
          getAiPromptDetailFn({ data: { slug: targetSlug } }),
          listAiPromptTestRunsFn({ data: { slug: targetSlug, limit: 10 } }),
        ]);
        if (detailRes.ok) {
          setVersions(detailRes.data.versions);
          setActiveVersionId(detailRes.data.prompt.activeVersionId);
          const pick =
            (preferredVersionId &&
              detailRes.data.versions.find((v) => v.id === preferredVersionId)) ||
            detailRes.data.versions.find((v) => v.id === detailRes.data.prompt.activeVersionId) ||
            detailRes.data.versions[0];
          setVersionId(pick?.id ?? "");
        }
        if (runsRes.ok) setSavedRuns(runsRes.data.runs);
      } catch {
        // Ignore gracefully if DB migration pending
      }
    },
    [],
  );

  useEffect(() => {
    void loadPrompt(slug, initialSlug === slug ? initialVersionId : null);
  }, [slug, initialSlug, initialVersionId, loadPrompt]);

  const selectedVersion = versions.find((v) => v.id === versionId) ?? null;
  const usedVars = useMemo(() => {
    const def = PROMPT_DEFINITIONS.find((d) => d.slug === slug);
    const raw = selectedVersion?.content ?? def?.defaultContent ?? "";
    return extractVariables(raw) as TemplateVariableKey[];
  }, [selectedVersion, slug]);

  const missingVars = useMemo(
    () => usedVars.filter((k) => !String(vars[k] ?? "").trim()),
    [usedVars, vars],
  );

  const usableProviders = providers?.providers.filter((p) => p.usable) ?? [];

  const handleRun = async () => {
    if (missingVars.length > 0) {
      setErrorMsg(
        `Fill required prompt variables first: ${missingVars.map((v) => `{{${v}}}`).join(", ")}`,
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await runAiPromptSandboxTestFn({
        data: {
          slug,
          versionId: versionId && !versionId.startsWith("default-") ? versionId : null,
          variables: vars,
          provider: provider === "auto" ? undefined : provider,
          model: model.trim() || undefined,
        },
      });
      if (!res.ok) {
        setErrorMsg(res.error.message || "Sandbox test failed");
        toast.error(res.error.message || "Sandbox test failed");
        return;
      }
      setResult({
        id: res.data.id,
        version: res.data.version,
        provider: res.data.provider,
        model: res.data.model,
        latencyMs: res.data.latencyMs,
        tokensIn: res.data.tokensIn,
        tokensOut: res.data.tokensOut,
        ok: res.data.ok,
        errorMessage: res.data.errorMessage,
        validation: {
          expectsJson: Boolean(res.data.validation.expectsJson),
          validJson:
            typeof res.data.validation.validJson === "boolean"
              ? res.data.validation.validJson
              : null,
          citationCount: Number(res.data.validation.citationCount ?? 0),
          citations: Array.isArray(res.data.validation.citations)
            ? (res.data.validation.citations as string[])
            : [],
        },
        output: res.data.output,
      });
      if (res.data.ok) toast.success(`Tested ${slug} in ${res.data.latencyMs}ms (saved to DB)`);
      else toast.error(res.data.errorMessage || "Model returned an error");
      void loadPrompt(slug, versionId);
    } catch (e) {
      setErrorMsg(requestErrorText(e));
      toast.error(requestErrorText(e));
    } finally {
      setLoading(false);
    }
  };

  const handlePublishTested = async () => {
    if (!selectedVersion || selectedVersion.id.startsWith("default-")) return;
    setPublishing(true);
    try {
      const res = await publishAiPromptVersionFn({
        data: { slug, versionId: selectedVersion.id },
      });
      if (!res.ok) {
        toast.error(res.error.message || "Could not publish version");
        return;
      }
      toast.success(`Published v${res.data.version.version} live!`);
      void loadPrompt(slug, res.data.version.id);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <Card className="admin-3d-card rounded-2xl border-sky-500/30 bg-card">
      <CardHeader className="pb-3 border-b border-border/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <Database className="size-4 text-sky-600" />
              Managed 14-Prompt Version Tester
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Execute any draft, active, or archived prompt version against real test scenarios.
              Runs persist to <code className="font-mono">ai_prompt_test_runs</code> without
              affecting live student data.
            </CardDescription>
          </div>
          {selectedVersion &&
            !selectedVersion.id.startsWith("default-") &&
            selectedVersion.id !== activeVersionId && (
              <Button
                type="button"
                size="sm"
                disabled={publishing}
                onClick={() => void handlePublishTested()}
                className="h-8 gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
              >
                {publishing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Rocket className="size-3.5" />
                )}
                Publish v{selectedVersion.version} Live
              </Button>
            )}
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        {/* Scenario Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
            Test Scenarios:
          </span>
          {TEST_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                setVars((prev) => ({ ...prev, ...sc.vars }));
                toast.info(`Loaded scenario: ${sc.label}`);
              }}
              className="rounded-full border border-border bg-muted/30 px-2.5 py-0.5 text-[11px] font-medium hover:border-sky-500/50 hover:bg-sky-500/10 cursor-pointer"
            >
              {sc.label}
            </button>
          ))}
        </div>

        {/* Prompt / Version / Provider Selectors */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Managed Prompt</Label>
            <Select value={slug} onValueChange={(v) => setSlug(v as PromptSlug)}>
              <SelectTrigger className="h-9 text-xs rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROMPT_DEFINITIONS.map((d) => (
                  <SelectItem key={d.slug} value={d.slug}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Version</Label>
            <Select value={versionId} onValueChange={setVersionId}>
              <SelectTrigger className="h-9 text-xs rounded-xl">
                <SelectValue placeholder="Active version" />
              </SelectTrigger>
              <SelectContent>
                {versions.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    v{v.version} ({v.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Provider</Label>
            <Select value={provider} onValueChange={setProvider}>
              <SelectTrigger className="h-9 text-xs rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto (Server priority)</SelectItem>
                {usableProviders.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {AI_PROVIDERS_META[p.id].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Model Override</Label>
            <Input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Optional"
              className="h-9 text-xs font-mono rounded-xl"
            />
          </div>
        </div>

        {/* Dynamic Variable Inputs */}
        {usedVars.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-border bg-muted/20 p-3.5">
            {usedVars.map((k) => {
              const isBig = k === "chapter_content" || k === "previously_generated_content";
              return (
                <div key={k} className={cn("space-y-1", isBig && "sm:col-span-2")}>
                  <Label className="text-[11px] font-mono">
                    {`{{${k}}}`}
                    {!String(vars[k] ?? "").trim() && (
                      <span className="text-rose-600 ml-1 font-sans">(required)</span>
                    )}
                  </Label>
                  {isBig ? (
                    <Textarea
                      rows={3}
                      value={vars[k] ?? ""}
                      onChange={(e) => setVars((prev) => ({ ...prev, [k]: e.target.value }))}
                      className="text-xs rounded-xl bg-background"
                    />
                  ) : (
                    <Input
                      value={vars[k] ?? ""}
                      onChange={(e) => setVars((prev) => ({ ...prev, [k]: e.target.value }))}
                      className="h-8 text-xs rounded-lg bg-background"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {missingVars.length > 0
              ? `Blocked: ${missingVars.length} unresolved variable(s)`
              : `Ready: ${usedVars.length} template variable(s) validated`}
          </span>
          <Button
            type="button"
            disabled={loading || missingVars.length > 0}
            onClick={() => void handleRun()}
            className="h-9 gap-1.5 text-xs bg-sky-600 hover:bg-sky-500 text-white rounded-xl cursor-pointer"
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Play className="size-3.5" />
            )}
            Run &amp; Record Test Run
          </Button>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loading && (
          <div className="space-y-2 rounded-2xl border border-sky-500/30 bg-sky-500/[0.04] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <Loader2 className="size-3.5 animate-spin" />
              Running prompt version against live provider…
            </div>
            <StudyPanelSkeleton variant="notes" />
          </div>
        )}

        {result && !loading && (
          <div
            className={cn(
              "rounded-2xl border p-4 space-y-3",
              result.ok
                ? "border-emerald-500/30 bg-emerald-500/5"
                : "border-rose-500/35 bg-rose-500/5",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {result.ok ? (
                  <CheckCircle2 className="size-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="size-4 text-rose-600" />
                )}
                {/* On a failed run no model answered: the name is only what was asked for. */}
                <span className="font-bold">
                  {result.ok ? "" : "No answer from "}
                  {result.provider} / {result.model}
                </span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  v{result.version ?? "def"}
                </Badge>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {result.latencyMs}ms
                </Badge>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {result.tokensIn} in / {result.tokensOut} out tok
                </Badge>
                {result.validation.expectsJson && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-mono text-[10px]",
                      result.validation.validJson
                        ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                        : "border-rose-500/40 text-rose-700 dark:text-rose-300",
                    )}
                  >
                    JSON: {result.validation.validJson ? "Valid" : "Invalid"}
                  </Badge>
                )}
                <Badge variant="outline" className="font-mono text-[10px]">
                  Citations: {result.validation.citationCount}
                </Badge>
              </div>
              {!result.errorMessage && (
                <div className="flex items-center gap-1.5">
                  <div className="flex rounded-lg border border-border bg-background p-0.5 dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setOutputView("preview")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer",
                        outputView === "preview"
                          ? "bg-sky-600 text-white"
                          : "text-muted-foreground hover:bg-muted",
                      )}
                    >
                      <Eye className="size-3" /> Student View
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputView("raw")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer",
                        outputView === "raw"
                          ? "bg-sky-600 text-white"
                          : "text-muted-foreground hover:bg-muted",
                      )}
                    >
                      <Code2 className="size-3" /> Raw
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px] cursor-pointer"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(result.output)
                        .then(() => {
                          setCopiedOutput(true);
                          toast.success("Copied output");
                          window.setTimeout(() => setCopiedOutput(false), 1600);
                        })
                        .catch(() => toast.error("Clipboard unavailable"));
                    }}
                  >
                    {copiedOutput ? <Check className="size-3" /> : <Copy className="size-3" />}
                    {copiedOutput ? "Copied" : "Copy"}
                  </Button>
                </div>
              )}
            </div>
            {result.errorMessage ? (
              <p className="text-xs text-rose-700 dark:text-rose-300 font-mono">
                {result.errorMessage}
              </p>
            ) : outputView === "raw" ? (
              <pre className="max-h-96 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] font-mono text-emerald-200 whitespace-pre-wrap">
                {result.output}
              </pre>
            ) : (
              (() => {
                const parsed = parseOutputForPreview(result.output);
                if (parsed.kind === "questions") {
                  const qs = parsed.content as Array<{
                    question?: string;
                    options?: string[];
                    correctIndex?: number;
                    answer?: string;
                    explanation?: string;
                  }>;
                  return (
                    <div className="max-h-96 space-y-2.5 overflow-y-auto rounded-xl border border-border bg-card p-3.5 dark:border-white/[0.08] dark:bg-[#111A2E]">
                      {qs.map((q, i) => (
                        <div
                          key={i}
                          className="rounded-lg border border-border bg-muted/20 p-3 text-xs space-y-1.5 dark:border-white/[0.08]"
                        >
                          <p className="font-bold text-foreground">
                            {i + 1}. {q.question}
                          </p>
                          {Array.isArray(q.options) && (
                            <ul className="grid gap-1 sm:grid-cols-2">
                              {q.options.map((opt, oi) => (
                                <li
                                  key={oi}
                                  className={cn(
                                    "rounded-md border px-2 py-1 text-[11px]",
                                    oi === q.correctIndex
                                      ? "border-emerald-500/40 bg-emerald-500/10 font-semibold text-emerald-800 dark:text-emerald-200"
                                      : "border-border text-muted-foreground dark:border-white/[0.08]",
                                  )}
                                >
                                  {["A", "B", "C", "D"][oi] ?? oi + 1}) {opt}
                                </li>
                              ))}
                            </ul>
                          )}
                          {q.explanation && (
                            <p className="text-[11px] italic text-muted-foreground">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                }
                if (parsed.kind === "cards") {
                  const cards = parsed.content as Array<{
                    front?: string;
                    back?: string;
                    topic?: string;
                  }>;
                  return (
                    <div className="grid max-h-96 gap-2.5 overflow-y-auto rounded-xl border border-border bg-card p-3.5 sm:grid-cols-2 dark:border-white/[0.08] dark:bg-[#111A2E]">
                      {cards.map((c, i) => (
                        <div
                          key={i}
                          className="rounded-lg border border-border bg-muted/20 p-3 text-xs space-y-1 dark:border-white/[0.08]"
                        >
                          {c.topic && (
                            <Badge variant="outline" className="text-[10px]">
                              {c.topic}
                            </Badge>
                          )}
                          <p className="font-bold text-foreground">{c.front}</p>
                          <p className="border-t border-border pt-1 text-muted-foreground dark:border-white/[0.08]">
                            {c.back}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                }
                if (parsed.kind === "json") {
                  return (
                    <pre className="max-h-96 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] font-mono text-emerald-200 whitespace-pre-wrap">
                      {JSON.stringify(parsed.content, null, 2)}
                    </pre>
                  );
                }
                return (
                  <div className="max-h-[420px] overflow-y-auto rounded-xl border border-border bg-card p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#111A2E]">
                    <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
                      <MarkdownRenderer content={String(parsed.content)} />
                    </Suspense>
                  </div>
                );
              })()
            )}
          </div>
        )}

        {savedRuns.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                <History className="size-3.5" /> Saved DB Test Runs ({savedRuns.length})
              </p>
              {savedRuns.length > 2 && (
                <div className="relative w-44">
                  <Search className="absolute left-2 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={runFilter}
                    onChange={(e) => setRunFilter(e.target.value)}
                    placeholder="Filter by model/status…"
                    className="h-7 pl-6 text-[11px] rounded-lg"
                  />
                </div>
              )}
            </div>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {savedRuns
                .filter((r) => {
                  const q = runFilter.trim().toLowerCase();
                  if (!q) return true;
                  return `${r.provider} ${r.model} v${r.promptVersion} ${r.ok ? "ok" : "fail"}`
                    .toLowerCase()
                    .includes(q);
                })
                .map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[11px] dark:border-white/[0.08]"
                  >
                    <span className="font-mono">
                      v{r.promptVersion ?? "?"} · {r.provider || "—"} / {r.model || "—"} ·{" "}
                      <span className={r.ok ? "text-emerald-600" : "text-rose-600"}>
                        {r.ok ? "OK" : "FAIL"}
                      </span>
                    </span>
                    <span className="text-muted-foreground font-mono">
                      {r.latencyMs}ms · {r.tokensIn + r.tokensOut} tok
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
