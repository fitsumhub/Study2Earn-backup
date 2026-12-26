import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  FileCode2,
  GitCompare,
  History,
  Loader2,
  Play,
  Rocket,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { AiProvidersView } from "@/components/admin/ai-providers-panel";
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
import { promptEditorState, requestErrorText } from "@/lib/admin-load-state";
import {
  TEMPLATE_VARIABLES,
  estimateTokens,
  renderPromptTemplate,
  validatePromptVariables,
  type PromptSlug,
  type TemplateVariableKey,
} from "@/lib/ai-prompt-registry";
import { AI_PROVIDERS_META } from "@/lib/ai-providers";
import {
  duplicateAiPromptVersionFn,
  getAiPromptDetailFn,
  listAiPromptsFn,
  publishAiPromptVersionFn,
  rollbackAiPromptFn,
  saveAiPromptDraftFn,
} from "@/lib/api/ai-prompts.functions";
import type { PromptSummaryDTO, PromptVersionDTO } from "@/server/services/ai-prompts.server";
import { cn } from "@/lib/utils";

const SAMPLE_VARS = Object.fromEntries(
  TEMPLATE_VARIABLES.map((v) => [v.key, v.sample]),
) as Record<TemplateVariableKey, string>;

function PromptsNotLoaded({ detail, onRetry }: { detail: string | null; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-3 py-10 text-center text-xs">
      <AlertTriangle className="size-4 text-rose-600" />
      <p className="font-semibold">Couldn't load prompts</p>
      {detail && <p className="text-muted-foreground">{detail}</p>}
      <Button type="button" size="sm" variant="outline" onClick={onRetry} className="h-8 text-xs">
        Retry
      </Button>
    </div>
  );
}

export function PromptManagementPanel({
  providers,
  onOpenSandbox,
}: {
  providers: AiProvidersView | null;
  onOpenSandbox: (slug: PromptSlug, versionId?: string | null) => void;
}) {
  const [prompts, setPrompts] = useState<PromptSummaryDTO[]>([]);
  const [migrationReady, setMigrationReady] = useState(true);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<PromptSlug>("smart_notes");

  const [versions, setVersions] = useState<PromptVersionDTO[]>([]);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  /** The prompt whose text is in the editor. */
  const [loadedSlug, setLoadedSlug] = useState<PromptSlug | null>(null);
  const latestDetail = useRef(0);

  // Editor state
  const [draftContent, setDraftContent] = useState("");
  const [draftProvider, setDraftProvider] = useState<string>("auto");
  const [draftModel, setDraftModel] = useState("");
  const [draftTemp, setDraftTemp] = useState(0.25);
  const [draftMaxTokens, setDraftMaxTokens] = useState(4096);
  const [changeNote, setChangeNote] = useState("");
  const [viewMode, setViewMode] = useState<"edit" | "preview" | "compare">("edit");
  const [busy, setBusy] = useState<string | null>(null);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await listAiPromptsFn();
      if (res.ok) {
        setPrompts(res.data.prompts);
        setMigrationReady(res.data.migrationReady);
      } else {
        setListError(requestErrorText(res.error));
      }
    } catch (e) {
      setListError(requestErrorText(e));
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadDetail = useCallback(async (slug: PromptSlug, pickVersionId?: string | null) => {
    const request = ++latestDetail.current;
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const res = await getAiPromptDetailFn({ data: { slug } });
      // the admin has moved on to another prompt
      if (request !== latestDetail.current) return;
      if (!res.ok) {
        setDetailError(requestErrorText(res.error));
        return;
      }
      setMigrationReady(res.data.migrationReady);
      setVersions(res.data.versions);
      setActiveVersionId(res.data.prompt.activeVersionId);
      const picked =
        (pickVersionId && res.data.versions.find((v) => v.id === pickVersionId)) ||
        res.data.versions.find((v) => v.id === res.data.prompt.activeVersionId) ||
        res.data.versions[0];
      if (picked) {
        setSelectedVersionId(picked.id);
        setDraftContent(picked.content);
        setDraftProvider(picked.provider || "auto");
        setDraftModel(picked.model || "");
        setDraftTemp(picked.temperature);
        setDraftMaxTokens(picked.maxOutputTokens);
        setChangeNote("");
        const alt = res.data.versions.find((v) => v.id !== picked.id);
        setCompareVersionId(alt?.id ?? null);
      }
      setLoadedSlug(slug);
    } catch (e) {
      if (request === latestDetail.current) setDetailError(requestErrorText(e));
    } finally {
      if (request === latestDetail.current) setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    void loadDetail(selectedSlug);
  }, [selectedSlug, loadDetail]);

  const editor = promptEditorState({
    selected: selectedSlug,
    loaded: loadedSlug,
    loading: loadingDetail,
    failed: detailError !== null,
  });
  const ready = editor === "ready";
  const retry = () => {
    void loadList();
    void loadDetail(selectedSlug);
  };

  const selectedSummary = prompts.find((p) => p.slug === selectedSlug) ?? null;
  const selectedVersion = versions.find((v) => v.id === selectedVersionId) ?? null;
  const compareVersion = versions.find((v) => v.id === compareVersionId) ?? null;

  const groupedPrompts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = prompts.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
    const map = new Map<string, PromptSummaryDTO[]>();
    for (const p of filtered) {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    }
    return [...map.entries()];
  }, [prompts, search]);

  const validation = useMemo(
    () => validatePromptVariables(draftContent, selectedSlug),
    [draftContent, selectedSlug],
  );
  const previewOut = useMemo(
    () => renderPromptTemplate(draftContent, SAMPLE_VARS),
    [draftContent],
  );

  const isDirty = selectedVersion
    ? draftContent !== selectedVersion.content ||
      (draftProvider === "auto" ? null : draftProvider) !== selectedVersion.provider ||
      (draftModel.trim() || null) !== selectedVersion.model ||
      Math.abs(draftTemp - selectedVersion.temperature) > 0.001 ||
      draftMaxTokens !== selectedVersion.maxOutputTokens
    : false;

  const insertVariable = (key: TemplateVariableKey) => {
    const token = `{{${key}}}`;
    const el = editorRef.current;
    if (!el) {
      setDraftContent((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${token}`);
      return;
    }
    const start = el.selectionStart ?? draftContent.length;
    const end = el.selectionEnd ?? start;
    const next = draftContent.slice(0, start) + token + draftContent.slice(end);
    setDraftContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const selectVersion = (v: PromptVersionDTO) => {
    setSelectedVersionId(v.id);
    setDraftContent(v.content);
    setDraftProvider(v.provider || "auto");
    setDraftModel(v.model || "");
    setDraftTemp(v.temperature);
    setDraftMaxTokens(v.maxOutputTokens);
    setChangeNote("");
  };

  const handleSaveDraft = async () => {
    if (!ready) return;
    setBusy("draft");
    try {
      const res = await saveAiPromptDraftFn({
        data: {
          slug: selectedSlug,
          content: draftContent,
          provider: draftProvider === "auto" ? null : draftProvider,
          model: draftModel.trim() || null,
          temperature: draftTemp,
          maxOutputTokens: draftMaxTokens,
          changeNote: changeNote.trim() || "Updated prompt draft",
        },
      });
      if (!res.ok) {
        toast.error(res.error.message || "Could not save draft");
        return;
      }
      toast.success(`Saved immutable draft v${res.data.version.version}`);
      if (res.data.validation.missingRequired.length) {
        toast.warning(
          `Note: missing required vars before publish: ${res.data.validation.missingRequired.map((v) => `{{${v}}}`).join(", ")}`,
        );
      }
      await Promise.all([loadList(), loadDetail(selectedSlug, res.data.version.id)]);
    } catch (e) {
      toast.error(requestErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const handlePublish = async (versionId: string) => {
    if (!ready) return;
    setBusy("publish");
    try {
      const res = await publishAiPromptVersionFn({
        data: { slug: selectedSlug, versionId },
      });
      if (!res.ok) {
        toast.error(res.error.message || "Publish blocked");
        return;
      }
      toast.success(
        `Published v${res.data.version.version} live for ${selectedSummary?.name ?? selectedSlug}`,
      );
      await Promise.all([loadList(), loadDetail(selectedSlug, res.data.version.id)]);
    } catch (e) {
      toast.error(requestErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const handleRollback = async (targetVersionId: string, versionNum: number) => {
    if (!ready) return;
    setBusy(`rollback-${targetVersionId}`);
    try {
      const res = await rollbackAiPromptFn({
        data: {
          slug: selectedSlug,
          targetVersionId,
          reason: `Admin rollback to v${versionNum}`,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message || "Rollback failed");
        return;
      }
      toast.success(`Rolled back ${selectedSlug} to v${res.data.version.version} (history preserved)`);
      await Promise.all([loadList(), loadDetail(selectedSlug, res.data.version.id)]);
    } catch (e) {
      toast.error(requestErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const handleDuplicate = async () => {
    if (!ready || !selectedVersionId || !migrationReady) return;
    setBusy("duplicate");
    try {
      const res = await duplicateAiPromptVersionFn({
        data: { slug: selectedSlug, versionId: selectedVersionId },
      });
      if (!res.ok) {
        toast.error(res.error.message || "Duplicate failed");
        return;
      }
      toast.success(`Created draft copy v${res.data.version.version}`);
      await Promise.all([loadList(), loadDetail(selectedSlug, res.data.version.id)]);
    } catch (e) {
      toast.error(requestErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const diffRows = useMemo(() => {
    if (!compareVersion) return [];
    const leftLines = compareVersion.content.split("\n");
    const rightLines = draftContent.split("\n");
    const maxLen = Math.max(leftLines.length, rightLines.length);
    return Array.from({ length: maxLen }, (_, i) => ({
      n: i + 1,
      left: leftLines[i] ?? "",
      right: rightLines[i] ?? "",
      changed: (leftLines[i] ?? "") !== (rightLines[i] ?? ""),
    }));
  }, [compareVersion, draftContent]);

  const usableProviders = providers?.providers ?? [];

  return (
    <div className="space-y-4">
      {!migrationReady && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <p className="font-bold">Migration 021 pending on this database</p>
            <p className="mt-0.5 opacity-90">
              Showing built-in registry defaults for all 14 prompt categories. Apply{" "}
              <code className="font-mono">021_ai_prompt_management</code> in Supabase SQL Editor to
              enable persistent draft saving, immutable versioning, rollback, and quality tracking.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[270px_minmax(0,1fr)_300px]">
        {/* ── LEFT: 14 Prompt Category Navigation ── */}
        <Card className="admin-3d-card rounded-2xl bg-card overflow-hidden">
          <CardHeader className="p-3.5 pb-2.5 border-b border-border/60">
            <CardTitle className="text-sm font-bold flex items-center gap-1.5">
              <FileCode2 className="size-4 text-sky-600" />
              AI Prompt Registry{prompts.length ? ` (${prompts.length})` : ""}
            </CardTitle>
            <div className="relative mt-2">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter prompts..."
                className="h-8 pl-8 text-xs rounded-lg"
              />
            </div>
          </CardHeader>
          <CardContent className="p-2 max-h-[680px] overflow-y-auto space-y-3">
            {listError && <PromptsNotLoaded detail={listError} onRetry={retry} />}
            {loadingList && !prompts.length ? (
              <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
                <Loader2 className="size-3.5 animate-spin" /> Loading registry…
              </div>
            ) : (
              groupedPrompts.map(([category, items]) => (
                <div key={category} className="space-y-1">
                  <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {category}
                  </p>
                  {items.map((p) => {
                    const active = p.slug === selectedSlug;
                    return (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => setSelectedSlug(p.slug)}
                        className={cn(
                          "w-full text-left rounded-xl px-2.5 py-2 transition border cursor-pointer",
                          active
                            ? "bg-sky-500/12 border-sky-500/40 text-sky-900 dark:text-sky-100"
                            : "border-transparent hover:bg-muted/60 text-foreground",
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold truncate">{p.name}</span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[9.5px] px-1.5 py-0 shrink-0 font-mono",
                              p.activeStatus === "active"
                                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "border-amber-500/40 text-amber-700 dark:text-amber-300",
                            )}
                          >
                            {p.activeStatus === "active" ? `v${p.activeVersion}` : "def"}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                          <span className="font-mono truncate">{p.slug}</span>
                          {p.draftCount > 0 && (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold shrink-0">
                              {p.draftCount} draft
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* ── CENTER: Editor / Preview / Diff Compare ── */}
        <Card className="admin-3d-card rounded-2xl bg-card flex flex-col">
          <CardHeader className="p-4 pb-3 border-b border-border/60">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="font-serif text-base">
                    {selectedSummary?.name ?? selectedSlug}
                  </CardTitle>
                  {ready && selectedVersion && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10.5px] font-mono",
                        selectedVersion.status === "active"
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                          : selectedVersion.status === "draft"
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                            : "text-muted-foreground",
                      )}
                    >
                      v{selectedVersion.version} · {selectedVersion.status}
                    </Badge>
                  )}
                  {ready && isDirty && (
                    <Badge className="bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px]">
                      Unsaved edits
                    </Badge>
                  )}
                </div>
                <CardDescription className="text-xs mt-1">
                  {selectedSummary?.description}
                </CardDescription>
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-border bg-muted/30 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("edit")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer",
                    viewMode === "edit" ? "bg-background shadow-2xs text-foreground" : "text-muted-foreground",
                  )}
                >
                  <FileCode2 className="size-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("preview")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer",
                    viewMode === "preview" ? "bg-background shadow-2xs text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Eye className="size-3.5" /> Preview
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("compare")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer",
                    viewMode === "compare" ? "bg-background shadow-2xs text-foreground" : "text-muted-foreground",
                  )}
                >
                  <GitCompare className="size-3.5" /> Compare
                </button>
              </div>
            </div>

            {/* Variable Insertion Bar */}
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                <span className="font-semibold uppercase tracking-wider">
                  Click to Insert Variable
                </span>
                {ready && (
                  <span className="font-mono tabular-nums">
                    {draftContent.length.toLocaleString()} chars · ~{estimateTokens(draftContent)}{" "}
                    tokens
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {TEMPLATE_VARIABLES.map((v) => {
                  const isReq = selectedSummary?.requiredVars.includes(v.key);
                  const isUsed = ready && validation.usedVars.includes(v.key);
                  return (
                    <button
                      key={v.key}
                      type="button"
                      disabled={!ready}
                      onClick={() => insertVariable(v.key)}
                      title={`${v.label}${isReq ? " (required)" : ""}`}
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition cursor-pointer",
                        ready && isReq && !isUsed
                          ? "border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold"
                          : isUsed
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {`{{${v.key}}}`}
                      {isReq ? "*" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 flex-1 flex flex-col gap-3">
            {/* Validation Banner */}
            {!ready ? null : validation.missingRequired.length > 0 ||
              validation.unknownVars.length > 0 ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11.5px] text-rose-800 dark:text-rose-200">
                <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  {validation.missingRequired.length > 0 && (
                    <p>
                      <strong>Missing required variables (blocks publish):</strong>{" "}
                      {validation.missingRequired.map((v) => `{{${v}}}`).join(", ")}
                    </p>
                  )}
                  {validation.unknownVars.length > 0 && (
                    <p>
                      <strong>Unknown variables:</strong>{" "}
                      {validation.unknownVars.map((v) => `{{${v}}}`).join(", ")}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="size-3.5 shrink-0" />
                All required variables present · {validation.usedVars.length} placeholders validated
              </div>
            )}

            {editor === "failed" ? (
              <PromptsNotLoaded detail={detailError} onRetry={retry} />
            ) : editor === "loading" ? (
              <div className="flex items-center justify-center py-24 text-xs text-muted-foreground gap-2">
                <Loader2 className="size-4 animate-spin" /> Loading prompt version…
              </div>
            ) : viewMode === "edit" ? (
              <Textarea
                ref={editorRef}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                rows={22}
                className="font-mono text-xs leading-relaxed rounded-xl bg-background min-h-[420px] flex-1 resize-y"
                placeholder="Write the complete prompt instructions..."
              />
            ) : viewMode === "preview" ? (
              <div className="rounded-xl border border-border bg-muted/20 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap max-h-[520px] overflow-auto">
                {previewOut.rendered}
                {previewOut.unresolved.length > 0 && (
                  <p className="mt-3 rounded-lg bg-rose-500/15 p-2 text-rose-700 dark:text-rose-300 font-sans">
                    Unresolved after sample fill: {previewOut.unresolved.join(", ")}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Label className="text-xs font-semibold">Compare against:</Label>
                  <Select
                    value={compareVersionId ?? ""}
                    onValueChange={(v) => setCompareVersionId(v || null)}
                  >
                    <SelectTrigger className="h-8 w-52 text-xs rounded-lg">
                      <SelectValue placeholder="Choose version" />
                    </SelectTrigger>
                    <SelectContent>
                      {versions.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          v{v.version} ({v.status})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Badge variant="outline" className="text-[10px]">
                    {diffRows.filter((r) => r.changed).length} changed lines
                  </Badge>
                </div>
                <div className="rounded-xl border border-border overflow-auto max-h-[460px] text-[11px] font-mono">
                  <table className="w-full border-collapse">
                    <thead className="sticky top-0 bg-muted text-muted-foreground text-[10px]">
                      <tr>
                        <th className="w-8 px-2 py-1 text-right border-r border-border">#</th>
                        <th className="w-1/2 px-2 py-1 text-left border-r border-border">
                          {compareVersion ? `v${compareVersion.version} (${compareVersion.status})` : "Base"}
                        </th>
                        <th className="w-1/2 px-2 py-1 text-left">Current Editor Buffer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffRows.map((row) => (
                        <tr
                          key={row.n}
                          className={row.changed ? "bg-amber-500/12" : "border-b border-border/30"}
                        >
                          <td className="px-2 py-0.5 text-right text-muted-foreground border-r border-border select-none">
                            {row.n}
                          </td>
                          <td className="px-2 py-0.5 whitespace-pre-wrap break-words border-r border-border align-top">
                            {row.left}
                          </td>
                          <td className="px-2 py-0.5 whitespace-pre-wrap break-words align-top">
                            {row.right}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ── RIGHT: Parameters, Actions & Immutable Version History ── */}
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader className="p-4 pb-3 border-b border-border/60">
            <CardTitle className="text-sm font-bold">Model Settings &amp; Publishing</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Preferred Provider</Label>
                <Select
                  value={ready ? draftProvider : "auto"}
                  onValueChange={setDraftProvider}
                  disabled={!ready}
                >
                  <SelectTrigger className="h-8 text-xs rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto (Server priority order)</SelectItem>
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
                  value={ready ? draftModel : ""}
                  disabled={!ready}
                  onChange={(e) => setDraftModel(e.target.value)}
                  placeholder="Optional model ID"
                  className="h-8 text-xs font-mono rounded-lg"
                />
                <p className="text-[10.5px] text-muted-foreground">
                  Used by test runs only. Live generation uses the provider&apos;s configured model.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Temperature</Label>
                  <Input
                    type="number"
                    min={0}
                    max={2}
                    step={0.05}
                    value={ready ? draftTemp : ""}
                    disabled={!ready}
                    onChange={(e) => setDraftTemp(Number(e.target.value))}
                    className="h-8 text-xs font-mono rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Max Tokens</Label>
                  <Input
                    type="number"
                    min={64}
                    max={32768}
                    step={128}
                    value={ready ? draftMaxTokens : ""}
                    disabled={!ready}
                    onChange={(e) => setDraftMaxTokens(Number(e.target.value))}
                    className="h-8 text-xs font-mono rounded-lg"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Change Note (Audit Log)</Label>
                <Input
                  value={ready ? changeNote : ""}
                  disabled={!ready}
                  onChange={(e) => setChangeNote(e.target.value)}
                  placeholder="e.g. Tighter Amharic citations"
                  className="h-8 text-xs rounded-lg"
                />
              </div>
            </div>

            <div className="grid gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                disabled={!ready || !migrationReady || busy !== null}
                onClick={() => void handleSaveDraft()}
                className="h-9 gap-1.5 text-xs bg-sky-600 hover:bg-sky-500 text-white rounded-xl cursor-pointer"
              >
                {busy === "draft" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                Save New Draft Version
              </Button>

              <Button
                type="button"
                size="sm"
                disabled={
                  !ready ||
                  !migrationReady ||
                  !selectedVersion ||
                  selectedVersion.id === activeVersionId ||
                  isDirty ||
                  !validation.ok ||
                  busy !== null
                }
                onClick={() => selectedVersion && void handlePublish(selectedVersion.id)}
                className="h-9 gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
              >
                {busy === "publish" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Rocket className="size-3.5" />
                )}
                {!ready || !selectedVersion
                  ? "Publish"
                  : selectedVersion.id === activeVersionId
                    ? `v${selectedVersion.version} is Live`
                    : isDirty
                      ? "Save Draft Before Publishing"
                      : `Publish v${selectedVersion.version} Live`}
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!ready}
                  onClick={() => onOpenSandbox(selectedSlug, selectedVersionId)}
                  className="h-8 gap-1 text-xs rounded-lg cursor-pointer"
                >
                  <Play className="size-3" /> Test
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!ready || !migrationReady || !selectedVersionId || busy !== null}
                  onClick={() => void handleDuplicate()}
                  className="h-8 gap-1 text-xs rounded-lg cursor-pointer"
                >
                  <Copy className="size-3" /> Duplicate
                </Button>
              </div>
            </div>

            {/* Version History */}
            <div className="border-t border-border pt-3 space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <History className="size-3.5" />
                Version History{ready ? ` (${versions.length})` : ""}
              </p>
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                {(ready ? versions : []).map((v) => {
                  const isCurrent = v.id === selectedVersionId;
                  const isLive = v.id === activeVersionId || v.status === "active";
                  return (
                    <div
                      key={v.id}
                      onClick={() => selectVersion(v)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && selectVersion(v)}
                      className={cn(
                        "rounded-xl border p-2.5 text-[11px] space-y-1 transition cursor-pointer",
                        isCurrent
                          ? "border-sky-500/50 bg-sky-500/10"
                          : "border-border hover:bg-muted/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold font-mono flex items-center gap-1">
                          v{v.version}
                          {isLive && (
                            <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                          )}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[9.5px] px-1.5 py-0 capitalize",
                            isLive
                              ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                              : v.status === "draft"
                                ? "border-amber-500/40 text-amber-700 dark:text-amber-300"
                                : "text-muted-foreground",
                          )}
                        >
                          {v.status}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground line-clamp-2">
                        {v.changeNote || "No change note"}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>{v.createdByName || "Admin"}</span>
                        {v.lastTestedAt && <span className="text-emerald-600">Tested</span>}
                      </div>
                      {migrationReady && !isLive && (
                        <div className="flex gap-1.5 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy !== null}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleRollback(v.id, v.version);
                            }}
                            className="h-6 text-[10px] gap-1 px-2 cursor-pointer"
                          >
                            <RotateCcw className="size-2.5" /> Restore
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCompareVersionId(v.id);
                              setViewMode("compare");
                            }}
                            className="h-6 text-[10px] gap-1 px-2 cursor-pointer"
                          >
                            <GitCompare className="size-2.5" /> Diff
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
