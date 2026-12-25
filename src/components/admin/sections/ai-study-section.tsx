import {
  Activity,
  BookOpen,
  Bot,
  Brain,
  ExternalLink,
  FileCode2,
  FileText,
  HelpCircle,
  Key,
  Pencil,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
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
import { saveAiSettingsFn } from "@/lib/api/admin-api-config.functions";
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
  const { overview, sets: studySets, policy, savePolicy, refresh } = useAdminAiStudy();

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
  const [isBenchmarkOpen, setIsBenchmarkOpen] = useState(false);
  const [sandboxTarget, setSandboxTarget] = useState<{
    slug?: PromptSlug;
    versionId?: string | null;
  }>({});

  const first = providers?.providers.find((p) => p.usable && p.health?.state !== "down");
  const liveName = first ? AI_PROVIDERS_META[first.id].label : "no provider yet";
  const liveModel = first?.model ?? "offline builder";
  const aiEnabled = policy.aiEnabled && (providers?.aiEnabled ?? true);
  // Without key access the provider list is unknown, so say only whether AI is switched on.
  const isLive = canKeys ? aiEnabled && !!first : aiEnabled;
  const totalFlashcards =
    overview?.summary.totalFlashcards ??
    studySets.reduce((sum, s) => sum + (s.flashcards?.length ?? 0), 0);
  const totalQuizzes =
    overview?.summary.totalQuizzes ??
    studySets.reduce((sum, s) => sum + (s.quizzes?.length ?? 0), 0);
  const totalWritten =
    overview?.summary.totalWritten ??
    studySets.reduce((sum, s) => sum + (s.writtenTests?.length ?? 0), 0);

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
          isLive ? (
            <Badge className="bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 gap-1.5 font-semibold text-xs">
              <span className="size-2 rounded-full bg-emerald-400" />
              {canKeys ? `Live Engine: ${liveName} (${liveModel})` : "AI Enabled"}
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="bg-amber-500/15 text-amber-200 border-amber-400/30 gap-1.5 font-medium text-xs"
            >
              <span className="size-2 rounded-full bg-amber-400" />
              {canKeys ? "Engine Standby · Select Provider & Key Below" : "AI Paused"}
            </Badge>
          )
        }
        actions={
          <>
           {canKeys && (
   <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsBenchmarkOpen(true)}
                className="h-9 rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <Zap className="size-3.5 text-amber-300" />
                Benchmark All Engines
              </Button>
           )}

            <a
              href="/ai-study"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-3 text-xs font-semibold text-white transition"
            >
              Open /ai-study
              <ExternalLink className="size-3.5 text-sky-300" />
            </a>

            <div className="flex h-9 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3">
              <Label
                htmlFor="master-ai"
                className="text-xs font-semibold text-white cursor-pointer"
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
      />

      {/* ── Live Curriculum Telemetry KPIs ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Study Sets (Postgres)"
          value={studySets.length}
          sub={`${overview?.summary.totalDocuments ?? 0} uploaded documents`}
          icon={BookOpen}
          accent="blue"
        />
        <AdminKpiCard
          label="Flashcard Cards"
          value={totalFlashcards}
          sub="Spaced repetition items"
          icon={Brain}
          accent="violet"
        />
        <AdminKpiCard
          label="Quiz Question Bank"
          value={totalQuizzes}
          sub="AI practice MCQs"
          icon={HelpCircle}
          accent="emerald"
        />
        <AdminKpiCard
          label="Written Drills"
          value={totalWritten}
          sub="Rubric-graded prompts"
          icon={Pencil}
          accent="amber"
          pulseDot={isLive}
        />
      </div>

      {/* ── Navigation Tabs ── */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <div className="admin-3d-card rounded-2xl bg-card p-1.5">
          <TabsList className="flex flex-wrap w-full h-auto gap-1 bg-transparent p-0 justify-start">
           {canKeys && (
   <TabsTrigger
                value="api"
                className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
              >
                <Key className="size-3.5" />
                1. Engines &amp; Keys
              </TabsTrigger>
           )}
            <TabsTrigger
              value="prompts"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-teal-600 data-[state=active]:text-white shadow-2xs"
            >
              <FileCode2 className="size-3.5" />
              AI Prompt Management
            </TabsTrigger>
            <TabsTrigger
              value="configs"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <SlidersHorizontal className="size-3.5" />
              Generation Configs
            </TabsTrigger>
            <TabsTrigger
              value="quality"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <ShieldCheck className="size-3.5" />
              Quality Control
            </TabsTrigger>
            <TabsTrigger
              value="curriculum"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <BookOpen className="size-3.5" />
              2. Curricula ({studySets.length})
            </TabsTrigger>
            <TabsTrigger
              value="notes"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <FileText className="size-3.5" />
              3. AI Notes Studio
            </TabsTrigger>
            <TabsTrigger
              value="flashcards"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Brain className="size-3.5" />
              4. Flashcards Deck
            </TabsTrigger>
            <TabsTrigger
              value="quizzes"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <HelpCircle className="size-3.5" />
              5. Quiz Bank
            </TabsTrigger>
            <TabsTrigger
              value="written"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Pencil className="size-3.5" />
              6. Written &amp; Rubrics
            </TabsTrigger>
            <TabsTrigger
              value="fillblanks"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <SpellCheck className="size-3.5" />
              7. Fill in Blanks
            </TabsTrigger>
            <TabsTrigger
              value="tutor"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Bot className="size-3.5" />
              8. AI Tutor Controls
            </TabsTrigger>
            <TabsTrigger
              value="ingest"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Zap className="size-3.5" />
              9. 1-Click Ingestion
            </TabsTrigger>
            <TabsTrigger
              value="analytics"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Activity className="size-3.5" />
              10. Mastery Telemetry
            </TabsTrigger>
            <TabsTrigger
              value="test"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Play className="size-3.5" />
              11. Prompt Sandbox
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            TAB 1: AI PROVIDERS & CREDENTIALS
        ═══════════════════════════════════════════════════════════════ */}
       {canKeys && (
   <TabsContent value="api" forceMount className="space-y-6 mt-4 data-[state=inactive]:hidden">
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
