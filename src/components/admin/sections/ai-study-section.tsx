import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  Brain,
  ExternalLink,
  FileCode2,
  FileText,
  HelpCircle,
  Key,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Wrench,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIntegrations } from "@/hooks/use-integrations";
import { roleCan } from "@/lib/platform/constants";
import { AiProvidersPanel, type AiProvidersView } from "@/components/admin/ai-providers-panel";
import { useAdminAiStudy } from "@/lib/admin-ai-study-store";
import { AI_PROVIDERS_META } from "@/lib/ai-providers";
import { getAiProvidersFn, saveAiSettingsFn } from "@/lib/api/admin-api-config.functions";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";

import type { PromptSlug } from "@/lib/ai-prompt-registry";
import { AiBenchmarkDialog } from "./ai-study/ai-benchmark-dialog";
import { AiNotesManager } from "./ai-study/ai-notes-manager";
import { AiQualityDashboard } from "./ai-study/ai-quality-dashboard";
import { AiStudyAnalytics } from "./ai-study/ai-study-analytics";
import { AiTutorSettings } from "./ai-study/ai-tutor-settings";
import { FillBlanksAdmin } from "./ai-study/fill-blanks-admin";
import { FlashcardsDeckAdmin } from "./ai-study/flashcards-deck-admin";
import { GenerationConfigsPanel } from "./ai-study/generation-configs-panel";
import { LectureIngestionAdmin } from "./ai-study/lecture-ingestion-admin";
import { ManagedPromptTester } from "./ai-study/managed-prompt-tester";
import { PromptManagementPanel } from "./ai-study/prompt-management-panel";
import { PromptSandboxPanel } from "./ai-study/prompt-sandbox-panel";
import { QuizBankAdmin } from "./ai-study/quiz-bank-admin";
import { StudySetsManager } from "./ai-study/study-sets-manager";
import { WrittenTestsAdmin } from "./ai-study/written-tests-admin";

const VALID_AI_TABS = [
  "api",
  "prompts",
  "configs",
  "quality",
  "curriculum",
  "notes",
  "flashcards",
  "quizzes",
  "written",
  "fillblanks",
  "tutor",
  "ingest",
  "analytics",
  "test",
] as const;
type AiStudyTab = (typeof VALID_AI_TABS)[number];

export function AiStudySection({ admin: _admin }: { admin?: AdminDashboardState }) {
  const { setAiStudy } = useIntegrations();
  // Provider keys are the same secrets as Integrations: administrators only.
  const { role } = useAdminAccess();
  const canKeys = roleCan(role, "settings.manage");
  const {
    overview,
    sets: studySets,
    policy,
    loading: overviewLoading,
    error: overviewError,
    savePolicy,
    refresh,
  } = useAdminAiStudy();

  const [activeTab, setActiveTab] = useState<AiStudyTab>("api");
  // Once opened, the sandbox stays mounted so its output survives a change of tab.
  const [sandboxOpened, setSandboxOpened] = useState(false);
  useEffect(() => {
    if (activeTab === "test") setSandboxOpened(true);
  }, [activeTab]);
  useEffect(() => {
    if (role && !canKeys && activeTab === "api") setActiveTab("prompts");
  }, [role, canKeys, activeTab]);
  // Sync ?tab= query param on mount and popstate so Command Palette & Quick Actions deep-link live.
  useEffect(() => {
    const sync = () => {
      const params = new URLSearchParams(window.location.search);
      const t = params.get("tab") as AiStudyTab | null;
      if (t && VALID_AI_TABS.includes(t)) setActiveTab(t);
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const handleTabChange = (next: string) => {
    const tab = next as AiStudyTab;
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
  };

  // What the server says about the providers, reported by the panel on the first tab.
  const [providers, setProviders] = useState<AiProvidersView | null>(null);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [isBenchmarkOpen, setIsBenchmarkOpen] = useState(false);
  const [sandboxTarget, setSandboxTarget] = useState<{
    slug?: PromptSlug;
    versionId?: string | null;
  }>({});

  const refreshAll = async () => {
    setRefreshingAll(true);
    try {
      await Promise.all([
        refresh(),
        canKeys
          ? getAiProvidersFn()
              .then(setProviders)
              .catch(() => {})
          : Promise.resolve(),
      ]);
    } finally {
      setRefreshingAll(false);
    }
  };

  const usableProviders =
    providers?.providers.filter((p) => p.usable && p.health?.state !== "down") ?? [];
  const first = usableProviders[0];
  const liveName = first ? AI_PROVIDERS_META[first.id].label : "no provider yet";
  const liveModel = first?.model ?? "offline builder";
  const aiEnabled = policy.aiEnabled && (providers?.aiEnabled ?? true);
  // Without key access the provider list is unknown, so say only whether AI is switched on.
  const isLive = canKeys ? aiEnabled && !!first : aiEnabled;
  const checkingEngines = canKeys && !providers;

  const blockedPaidCount = providers?.providers.filter((p) => p.blockedByFreeOnly).length ?? 0;
  const unreadableKeysCount = providers?.providers.filter((p) => p.keyUnreadable).length ?? 0;
  const usableFreeCount =
    providers?.providers.filter((p) => p.freeTier && p.usable && p.health?.state !== "down")
      .length ?? 0;
  const offlineSetsCount = overview?.offlineSets?.length ?? 0;
  const failedJobsCount = overview?.jobs.filter((j) => j.status === "failed").length ?? 0;

  const totalDocuments = overview?.summary.totalDocuments ?? 0;
  const totalWords = overview?.summary.totalWords ?? 0;
  const totalFlashcards =
    overview?.summary.totalFlashcards ??
    studySets.reduce((sum, s) => sum + (s.flashcards?.length ?? 0), 0);
  const totalQuizzes =
    overview?.summary.totalQuizzes ??
    studySets.reduce((sum, s) => sum + (s.quizzes?.length ?? 0), 0);
  const totalWritten =
    overview?.summary.totalWritten ??
    studySets.reduce((sum, s) => sum + (s.writtenTests?.length ?? 0), 0);
  const totalFillBlanks = overview?.summary.totalFillBlanks ?? 0;
  const totalAttempts = overview?.summary.totalAttempts ?? 0;
  const avgQuizScorePct = overview?.summary.avgQuizScorePct ?? 0;
  const callsToday = overview?.summary.callsToday ?? 0;
  const masteryTotal = overview?.masteryDistribution.totalReviewed ?? 0;
  const masteredPct =
    masteryTotal > 0
      ? Math.round(((overview?.masteryDistribution.mastered ?? 0) / masteryTotal) * 100)
      : 0;

  const alerts: Array<{
    key: string;
    tone: "amber" | "rose";
    message: string;
    actionLabel: string;
    onAction: () => void;
  }> = [];

  if (overviewError) {
    alerts.push({
      key: "overview-error",
      tone: "rose",
      message: `Could not refresh Postgres AI Study telemetry: ${overviewError}`,
      actionLabel: "Retry",
      onAction: () => void refreshAll(),
    });
  }
  if (canKeys && unreadableKeysCount > 0) {
    alerts.push({
      key: "unreadable-keys",
      tone: "rose",
      message: `${unreadableKeysCount} saved provider key(s) cannot be decrypted with the current AI_KEYS_SECRET and must be re-entered.`,
      actionLabel: "Open Engines & Keys",
      onAction: () => handleTabChange("api"),
    });
  }
  if (canKeys && providers?.freeOnly && usableFreeCount === 0 && aiEnabled) {
    alerts.push({
      key: "no-free-provider",
      tone: "amber",
      message:
        "Free-only routing is active, but no free-tier provider is currently ready. Student requests will fall back to the offline builder.",
      actionLabel: "Configure Providers",
      onAction: () => handleTabChange("api"),
    });
  }
  if (offlineSetsCount > 0) {
    alerts.push({
      key: "offline-sets",
      tone: "amber",
      message: `${offlineSetsCount}${offlineSetsCount === 50 ? "+" : ""} study set(s) were built wholly or partly offline without AI verification.`,
      actionLabel: "Review in Quality Control",
      onAction: () => handleTabChange("quality"),
    });
  }
  if (canKeys && failedJobsCount > 0) {
    alerts.push({
      key: "failed-jobs",
      tone: "rose",
      message: `${failedJobsCount} recent generation job(s) failed.`,
      actionLabel: "Inspect in Engines & Keys",
      onAction: () => handleTabChange("api"),
    });
  }

  const tabClass =
    "shrink-0 rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-2.5 cursor-pointer data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs";

  return (
    <div className="space-y-6">
      {/* ── Top Executive Banner ── */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="AI Study & Curriculum Engine"
        eyebrowIcon={Sparkles}
        title="AI Study Configuration & Model Controls"
        description="Powers real-time question generation, spaced repetition, rubrics, and the AI Tutor on /ai-study."
        badges={
          <div className="flex flex-wrap items-center gap-1.5">
            {checkingEngines ? (
              <Badge
                variant="outline"
                className="gap-1.5 border-white/25 bg-white/10 text-xs font-medium text-slate-200"
              >
                <Loader2 className="size-3 animate-spin" />
                Checking engines…
              </Badge>
            ) : isLive ? (
              <Badge className="gap-1.5 border border-emerald-400/30 bg-emerald-500/20 text-xs font-semibold text-emerald-200">
                <span className="size-2 rounded-full bg-emerald-400" />
                {canKeys ? `Live Engine: ${liveName} (${liveModel})` : "AI Enabled"}
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="gap-1.5 border-amber-400/30 bg-amber-500/15 text-xs font-medium text-amber-200"
              >
                <span className="size-2 rounded-full bg-amber-400" />
                {canKeys ? "Engine Standby · Select Provider & Key Below" : "AI Paused"}
              </Badge>
            )}
            {canKeys && providers && (
              <Badge
                variant="outline"
                className={
                  providers.freeOnly
                    ? "gap-1 border-sky-400/30 bg-sky-500/15 text-[11px] font-semibold text-sky-200"
                    : "gap-1 border-amber-400/30 bg-amber-500/15 text-[11px] font-semibold text-amber-200"
                }
              >
                <ShieldCheck className="size-3" />
                {providers.freeOnly ? "Free-only routing" : "Paid providers allowed"}
              </Badge>
            )}
          </div>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={refreshingAll || overviewLoading}
              onClick={() => void refreshAll()}
              className="h-9 cursor-pointer gap-1.5 rounded-xl border-white/20 bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
            >
              <RefreshCw
                className={`size-3.5 ${refreshingAll || overviewLoading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>

            {canKeys && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsBenchmarkOpen(true)}
                className="h-9 cursor-pointer gap-1.5 rounded-xl border-white/20 bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Zap className="size-3.5 text-sky-300" />
                Benchmark
              </Button>
            )}

            {canKeys && (
              <a
                href="/admin?section=integrations"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <Wrench className="size-3.5 text-slate-300" />
                Integrations
              </a>
            )}

            <a
              href="/ai-study"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              Open /ai-study
              <ExternalLink className="size-3.5 text-sky-300" />
            </a>

            <div className="flex h-9 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3">
              <Label
                htmlFor="master-ai"
                className="cursor-pointer text-xs font-semibold text-white"
              >
                AI Enabled
              </Label>
              <Switch
                id="master-ai"
                className="data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-white/25"
                checked={aiEnabled}
                onCheckedChange={(enabled) => {
                  setAiStudy({ enabled });
                  void savePolicy({ aiEnabled: enabled }).then((r) => {
                    if (!r.ok) toast.error(r.error);
                  });
                  if (canKeys)
                    void saveAiSettingsFn({ data: { aiEnabled: enabled } })
                      .then((next) => setProviders(next))
                      .catch(() => {});
                  toast.success(
                    enabled
                      ? "AI Engine Enabled across platform"
                      : "AI Engine Paused — Offline curriculum active",
                  );
                }}
              />
            </div>
          </>
        }
      >
        {canKeys && providers && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-slate-200">
            <span className="font-semibold uppercase tracking-wider text-slate-400">
              Active Failover Chain
            </span>
            {usableProviders.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {usableProviders.map((p, idx) => (
                  <span key={p.id} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <ArrowRight className="size-3 text-slate-400" />}
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 font-medium text-white">
                      <span
                        className={`size-1.5 rounded-full ${p.freeTier ? "bg-emerald-400" : "bg-amber-400"}`}
                      />
                      {AI_PROVIDERS_META[p.id].label}
                      <span className="font-mono text-[10px] text-slate-300">{p.model}</span>
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-amber-200">No usable provider configured yet</span>
            )}
            {blockedPaidCount > 0 && (
              <span className="ml-auto text-[10px] text-slate-300">
                {blockedPaidCount} paid provider(s) hidden by free-only mode
              </span>
            )}
          </div>
        )}
      </AdminSectionBanner>

      {/* ── Operational Alerts (only rendered when action is needed) ── */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((alert) => (
            <div
              key={alert.key}
              role="alert"
              className={
                alert.tone === "rose"
                  ? "flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200"
                  : "flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200"
              }
            >
              <div className="flex items-center gap-2">
                {alert.tone === "rose" ? (
                  <ShieldAlert className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                ) : (
                  <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <span>{alert.message}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={alert.onAction}
                className="h-7 shrink-0 cursor-pointer rounded-lg text-[11px] font-semibold dark:border-white/15"
              >
                {alert.actionLabel}
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* ── Live Curriculum Telemetry KPIs ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Study Sets (Postgres)"
          value={studySets.length}
          sub={`${totalDocuments} docs · ${totalWords.toLocaleString()} words`}
          icon={BookOpen}
          accent="blue"
          actionLabel="Manage"
          onClick={() => handleTabChange("curriculum")}
        />
        <AdminKpiCard
          label="Flashcard Cards"
          value={totalFlashcards}
          sub={
            masteryTotal > 0
              ? `${masteredPct}% mastered (${masteryTotal} reviewed)`
              : "Spaced repetition items"
          }
          icon={Brain}
          accent="violet"
          actionLabel="Studio"
          onClick={() => handleTabChange("flashcards")}
        />
        <AdminKpiCard
          label="Quiz Question Bank"
          value={totalQuizzes}
          sub={
            totalAttempts > 0
              ? `${totalAttempts} attempts · ${avgQuizScorePct}% avg score`
              : "AI practice MCQs"
          }
          icon={HelpCircle}
          accent="emerald"
          actionLabel="Bank"
          onClick={() => handleTabChange("quizzes")}
        />
        <AdminKpiCard
          label="Written Drills"
          value={totalWritten}
          sub={`${totalFillBlanks} cloze · ${callsToday} AI calls today`}
          icon={Pencil}
          accent="amber"
          pulseDot={isLive}
          actionLabel="Rubrics"
          onClick={() => handleTabChange("written")}
        />
      </div>

      {/* ── Navigation Tabs ── */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <div className="admin-3d-card overflow-x-auto rounded-2xl bg-card p-2 dark:border-white/[0.08] dark:bg-[#111A2E]">
          <TabsList className="flex h-auto w-max min-w-full flex-nowrap items-center justify-start gap-x-2 gap-y-1.5 bg-transparent p-0 lg:w-full lg:flex-wrap">
            {/* Group 1: Engine & Quality */}
            <div className="flex items-center gap-1">
              <span className="hidden px-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:inline">
                Engine
              </span>
              {canKeys && (
                <TabsTrigger value="api" className={tabClass}>
                  <Key className="size-3.5" />
                  Engines &amp; Keys
                  {failedJobsCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0 font-mono text-[10px] text-white">
                      {failedJobsCount}
                    </span>
                  )}
                </TabsTrigger>
              )}
              <TabsTrigger value="prompts" className={tabClass}>
                <FileCode2 className="size-3.5" />
                Prompts
              </TabsTrigger>
              <TabsTrigger value="configs" className={tabClass}>
                <SlidersHorizontal className="size-3.5" />
                Configs
              </TabsTrigger>
              <TabsTrigger value="quality" className={tabClass}>
                <ShieldCheck className="size-3.5" />
                Quality Control
                {offlineSetsCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-amber-500 px-1.5 py-0 font-mono text-[10px] text-slate-950">
                    {offlineSetsCount}
                    {offlineSetsCount === 50 ? "+" : ""}
                  </span>
                )}
              </TabsTrigger>
            </div>

            <span className="h-5 w-px shrink-0 bg-border dark:bg-white/[0.1]" aria-hidden="true" />

            {/* Group 2: Content Studio */}
            <div className="flex items-center gap-1">
              <span className="hidden px-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:inline">
                Content
              </span>
              <TabsTrigger value="curriculum" className={tabClass}>
                <BookOpen className="size-3.5" />
                Curricula ({studySets.length})
              </TabsTrigger>
              <TabsTrigger value="notes" className={tabClass}>
                <FileText className="size-3.5" />
                Notes Studio
              </TabsTrigger>
              <TabsTrigger value="flashcards" className={tabClass}>
                <Brain className="size-3.5" />
                Flashcards
              </TabsTrigger>
              <TabsTrigger value="quizzes" className={tabClass}>
                <HelpCircle className="size-3.5" />
                Quiz Bank
              </TabsTrigger>
              <TabsTrigger value="written" className={tabClass}>
                <Pencil className="size-3.5" />
                Written &amp; Rubrics
              </TabsTrigger>
              <TabsTrigger value="fillblanks" className={tabClass}>
                <SpellCheck className="size-3.5" />
                Fill in Blanks
              </TabsTrigger>
            </div>

            <span className="h-5 w-px shrink-0 bg-border dark:bg-white/[0.1]" aria-hidden="true" />

            {/* Group 3: Operations & Testing */}
            <div className="flex items-center gap-1">
              <span className="hidden px-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:inline">
                Ops
              </span>
              <TabsTrigger value="tutor" className={tabClass}>
                <Bot className="size-3.5" />
                AI Tutor
              </TabsTrigger>
              <TabsTrigger value="ingest" className={tabClass}>
                <Zap className="size-3.5" />
                Ingestion
              </TabsTrigger>
              <TabsTrigger value="analytics" className={tabClass}>
                <Activity className="size-3.5" />
                Analytics
              </TabsTrigger>
              <TabsTrigger value="test" className={tabClass}>
                <Play className="size-3.5" />
                Prompt Sandbox
              </TabsTrigger>
            </div>
          </TabsList>
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 1: AI PROVIDERS & CREDENTIALS
        ═══════════════════════════════════════════════════════════════ */}
        {canKeys && (
          <TabsContent
            value="api"
            forceMount
            className="mt-4 space-y-6 data-[state=inactive]:hidden"
          >
            <AiProvidersPanel onView={setProviders} />
          </TabsContent>
        )}

        <TabsContent
          value="prompts"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <PromptManagementPanel
            providers={providers}
            onOpenSandbox={(slug, versionId) => {
              setSandboxTarget({ slug, versionId });
              handleTabChange("test");
            }}
          />
        </TabsContent>

        <TabsContent
          value="configs"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <GenerationConfigsPanel />
        </TabsContent>

        <TabsContent
          value="quality"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <AiQualityDashboard />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 2: STUDY SETS & CURRICULUM MANAGEMENT
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="curriculum"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <StudySetsManager />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 3: AI NOTES & ACADEMIC MONOGRAPH STUDIO
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="notes"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <AiNotesManager />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 4: FLASHCARDS DECK STUDIO
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="flashcards"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <FlashcardsDeckAdmin />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 5: PRACTICE QUIZ & MCQ BANK
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="quizzes"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <QuizBankAdmin />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 6: WRITTEN TEST & RUBRIC ASSESSMENTS
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="written"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <WrittenTestsAdmin />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 7: FILL IN THE BLANKS (CLOZE RECALL)
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="fillblanks"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <FillBlanksAdmin />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 8: AI TUTOR & PEDAGOGICAL CONTROLS
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="tutor"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <AiTutorSettings />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 9: 1-CLICK LECTURE INGESTION PIPELINE
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="ingest"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <LectureIngestionAdmin />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 10: MASTERY TELEMETRY & ANALYTICS
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="analytics"
          className="space-y-4 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <AiStudyAnalytics onRunBenchmark={() => setIsBenchmarkOpen(true)} />
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 11: LIVE AI PROMPT SANDBOX & GENERATION STUDIO
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="test"
          forceMount={sandboxOpened || undefined}
          className="space-y-6 mt-4 data-[state=inactive]:hidden animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <ManagedPromptTester
            providers={providers}
            initialSlug={sandboxTarget.slug}
            initialVersionId={sandboxTarget.versionId}
          />
          <PromptSandboxPanel
            providers={providers}
            policySystemPrompt={policy.systemPrompt ?? ""}
            aiEnabled={aiEnabled}
            onSaveSystemPrompt={(nextPrompt) => savePolicy({ systemPrompt: nextPrompt })}
            onOpenEnginesTab={() => handleTabChange("api")}
          />
        </TabsContent>
      </Tabs>

      {/* ── Multi-Provider Benchmark Dialog ── */}
      <AiBenchmarkDialog
        open={isBenchmarkOpen}
        onOpenChange={setIsBenchmarkOpen}
        onProviderOrderUpdated={() => void refresh()}
      />
    </div>
  );
}
