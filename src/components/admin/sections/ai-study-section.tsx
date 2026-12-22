import {
  Activity,
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  Key,
  Layers,
  Loader2,
  Pencil,
  Play,
  Sparkles,
  SpellCheck,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useIntegrations } from "@/hooks/use-integrations";
import { AiProvidersPanel, type AiProvidersView } from "@/components/admin/ai-providers-panel";
import { useAdminAiStudy } from "@/lib/admin-ai-study-store";
import { AI_PROVIDERS_META } from "@/lib/ai-providers";
import { saveAiSettingsFn } from "@/lib/api/admin-api-config.functions";
import {
  generateMoreFillBlanksFn,
  generateMoreFlashcardsFn,
  generateMoreWrittenTestsFn,
  generateStudyPack,
  summarizeNotesFn,
} from "@/lib/api/ai-study.functions";
import type {
  StudySetFillBlank,
  StudySetFlashcard,
  StudySetNotes,
  StudySetQuizQuestion,
  StudySetWrittenQuestion,
} from "@/lib/study-set-store";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { cn } from "@/lib/utils";

import { AiBenchmarkDialog } from "./ai-study/ai-benchmark-dialog";
import { AiNotesManager } from "./ai-study/ai-notes-manager";
import { AiStudyAnalytics } from "./ai-study/ai-study-analytics";
import { AiTutorSettings } from "./ai-study/ai-tutor-settings";
import { FillBlanksAdmin } from "./ai-study/fill-blanks-admin";
import { FlashcardsDeckAdmin } from "./ai-study/flashcards-deck-admin";
import { LectureIngestionAdmin } from "./ai-study/lecture-ingestion-admin";
import { QuizBankAdmin } from "./ai-study/quiz-bank-admin";
import { StudySetsManager } from "./ai-study/study-sets-manager";
import { WrittenTestsAdmin } from "./ai-study/written-tests-admin";

type AiStudyTab =
  | "api"
  | "curriculum"
  | "notes"
  | "flashcards"
  | "quizzes"
  | "written"
  | "fillblanks"
  | "tutor"
  | "ingest"
  | "analytics"
  | "test";
type StudioOutput =
  | {
      type: "quiz";
      data: {
        questions: Array<
          Pick<StudySetQuizQuestion, "question" | "options" | "correctIndex" | "explanation">
        >;
      };
    }
  | { type: "flashcards"; data: Array<Pick<StudySetFlashcard, "topic" | "front" | "back">> }
  | {
      type: "written";
      data: Array<Pick<StudySetWrittenQuestion, "prompt" | "modelAnswer" | "keyRubricPoints">>;
    }
  | {
      type: "fillblanks";
      data: Array<Pick<StudySetFillBlank, "sentenceWithBlank" | "blankAnswer" | "hint">>;
    }
  | { type: "notes"; data: StudySetNotes & { title?: string } };

export function AiStudySection({ admin: _admin }: { admin?: AdminDashboardState }) {
  const { setAiStudy } = useIntegrations();
  const { overview, sets: studySets, policy, savePolicy, refresh } = useAdminAiStudy();

  const [activeTab, setActiveTab] = useState<AiStudyTab>("api");
  // What the server says about the providers, reported by the panel on the first tab.
  const [providers, setProviders] = useState<AiProvidersView | null>(null);
  const [isBenchmarkOpen, setIsBenchmarkOpen] = useState(false);

  // Live Test Sandbox Studio State
  const [studioMode, setStudioMode] = useState<
    "quiz" | "flashcards" | "notes" | "written" | "fillblanks"
  >("quiz");
  const [studioPrompt, setStudioPrompt] = useState(
    `Newton's First Law states that an object at rest remains at rest, and an object in motion continues in motion with constant velocity unless acted upon by a net external force. This property to resist changes in motion is inertia.\nNewton's Second Law establishes F_net = m * a, where net force equals mass times acceleration.`,
  );
  const [studioTopic, setStudioTopic] = useState("Classical Mechanics & Newton's Laws");
  const [studioCount, setStudioCount] = useState(3);
  const [isStudioLoading, setIsStudioLoading] = useState(false);
  const [studioLatencyMs, setStudioLatencyMs] = useState<number | null>(null);
  const [studioOutput, setStudioOutput] = useState<StudioOutput | null>(null);

  const first = providers?.providers.find((p) => p.usable && p.health?.state !== "down");
  const liveName = first ? AI_PROVIDERS_META[first.id].label : "no provider yet";
  const liveModel = first?.model ?? "offline builder";
  const aiEnabled = policy.aiEnabled && (providers?.aiEnabled ?? true);
  const isLive = aiEnabled && !!first;
  const totalFlashcards =
    overview?.summary.totalFlashcards ??
    studySets.reduce((sum, s) => sum + (s.flashcards?.length ?? 0), 0);
  const totalQuizzes =
    overview?.summary.totalQuizzes ??
    studySets.reduce((sum, s) => sum + (s.quizzes?.length ?? 0), 0);
  const totalWritten =
    overview?.summary.totalWritten ??
    studySets.reduce((sum, s) => sum + (s.writtenTests?.length ?? 0), 0);

  // Run Live AI Studio Generator via server-managed provider priority chain
  const handleRunStudioTest = async () => {
    setIsStudioLoading(true);
    setStudioOutput(null);
    setStudioLatencyMs(null);

    const startTime = performance.now();
    const activeProvider = first?.id || "gemini";

    try {
      if (studioMode === "quiz") {
        const res = await generateStudyPack({
          data: {
            text: studioPrompt,
            questionCount: studioCount,
            provider: activeProvider,
            temperature: 0.2,
          },
        });
        const elapsed = Math.round(performance.now() - startTime);
        setStudioLatencyMs(elapsed);
        if (res.ok && res.data) {
          setStudioOutput({ type: "quiz", data: res.data });
          toast.success(`Generated ${res.data.questions.length} quiz questions in ${elapsed}ms!`);
        } else {
          toast.error(
            "reason" in res && res.reason ? String(res.reason) : "Quiz generation failed.",
          );
        }
      } else if (studioMode === "flashcards") {
        const res = await generateMoreFlashcardsFn({
          data: {
            topic: studioTopic || "Core Concepts",
            contextText: studioPrompt,
            count: studioCount,
            provider: activeProvider,
          },
        });
        const elapsed = Math.round(performance.now() - startTime);
        setStudioLatencyMs(elapsed);
        if (res?.ok && res.data) {
          setStudioOutput({ type: "flashcards", data: res.data });
          toast.success(`Generated ${res.data.length} flashcards in ${elapsed}ms!`);
        } else {
          toast.error(
            "reason" in res && res.reason ? String(res.reason) : "Flashcard generation failed.",
          );
        }
      } else if (studioMode === "written") {
        const res = await generateMoreWrittenTestsFn({
          data: {
            topic: studioTopic || "Core Concepts",
            contextText: studioPrompt,
            count: studioCount,
            provider: activeProvider,
          },
        });
        const elapsed = Math.round(performance.now() - startTime);
        setStudioLatencyMs(elapsed);
        if (res?.ok && res.data) {
          setStudioOutput({ type: "written", data: res.data });
          toast.success(`Generated ${res.data.length} written test exercises in ${elapsed}ms!`);
        } else {
          toast.error(
            "reason" in res && res.reason ? String(res.reason) : "Written test generation failed.",
          );
        }
      } else if (studioMode === "fillblanks") {
        const res = await generateMoreFillBlanksFn({
          data: {
            topic: studioTopic || "Core Concepts",
            contextText: studioPrompt,
            count: studioCount,
            provider: activeProvider,
          },
        });
        const elapsed = Math.round(performance.now() - startTime);
        setStudioLatencyMs(elapsed);
        if (res?.ok && res.data) {
          setStudioOutput({ type: "fillblanks", data: res.data });
          toast.success(`Generated ${res.data.length} fill-in-the-blank items in ${elapsed}ms!`);
        } else {
          toast.error(
            "reason" in res && res.reason
              ? String(res.reason)
              : "Fill-in-the-blanks generation failed.",
          );
        }
      } else if (studioMode === "notes") {
        const res = await summarizeNotesFn({
          data: {
            text: studioPrompt,
            titleHint: studioTopic,
            subjectHint: "University Science",
            depth: "detailed",
            focus: "exam-focused",
            language: "en",
            provider: activeProvider,
          },
        });
        const elapsed = Math.round(performance.now() - startTime);
        setStudioLatencyMs(elapsed);
        if (res?.ok && res.data) {
          setStudioOutput({ type: "notes", data: res.data });
          toast.success(`Generated detailed academic notes in ${elapsed}ms!`);
        } else {
          toast.error(
            "reason" in res && res.reason ? String(res.reason) : "Notes generation failed.",
          );
        }
      }
    } catch (err: unknown) {
      console.error("Studio generation error:", err);
      toast.error(
        err instanceof Error ? err.message : "Generation error. Check your provider credentials.",
      );
    } finally {
      setIsStudioLoading(false);
    }
  };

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
              Live Engine: {liveName} ({liveModel})
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="bg-amber-500/15 text-amber-200 border-amber-400/30 gap-1.5 font-medium text-xs"
            >
              <span className="size-2 rounded-full bg-amber-400" />
              Engine Standby · Select Provider &amp; Key Below
            </Badge>
          )
        }
        actions={
          <>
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
                checked={aiEnabled}
                onCheckedChange={(enabled) => {
                  setAiStudy({ enabled });
                  void savePolicy({ aiEnabled: enabled }).then((r) => {
                    if (!r.ok) toast.error(r.error);
                  });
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
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as AiStudyTab)}
        className="w-full"
      >
        <div className="admin-3d-card rounded-2xl bg-card p-1.5">
          <TabsList className="flex flex-wrap w-full h-auto gap-1 bg-transparent p-0 justify-start">
            <TabsTrigger
              value="api"
              className="rounded-xl gap-1.5 text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-600 data-[state=active]:to-blue-600 data-[state=active]:text-white shadow-2xs"
            >
              <Key className="size-3.5" />
              1. Engines &amp; Keys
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
        <TabsContent value="api" forceMount className="space-y-6 mt-4 data-[state=inactive]:hidden">
          <AiProvidersPanel onView={setProviders} />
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
            TAB 4: LIVE AI TEST SANDBOX & GENERATION STUDIO
        ═══════════════════════════════════════════════════════════════ */}
        <TabsContent
          value="test"
          className="space-y-6 mt-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-300 ease-out fill-mode-both"
        >
          <Card className="border-slate-200 dark:border-slate-800 shadow-sm dark:bg-slate-900">
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="font-serif text-lg text-brand-navy dark:text-white flex items-center gap-2">
                    <Play className="size-5 text-emerald-600 dark:text-emerald-400" />
                    Live AI Generation Studio
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Test generating academic material with your live active provider (
                    <strong className="text-slate-800 dark:text-slate-200">{liveName}</strong> ·
                    model: <code className="font-mono text-[11px]">{liveModel}</code>).
                  </CardDescription>
                </div>

                <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 font-semibold text-xs">
                  Active Provider Live
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Mode Selector */}
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Select Study Mode to Test
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => setStudioMode("quiz")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer",
                      studioMode === "quiz"
                        ? "border-purple-500 bg-purple-50 text-purple-900 dark:bg-purple-950/60 dark:text-purple-300"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300",
                    )}
                  >
                    <Activity className="size-3.5" />
                    Diagnostic MCQs
                  </button>

                  <button
                    type="button"
                    onClick={() => setStudioMode("flashcards")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer",
                      studioMode === "flashcards"
                        ? "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300",
                    )}
                  >
                    <Layers className="size-3.5" />
                    Flashcards
                  </button>

                  <button
                    type="button"
                    onClick={() => setStudioMode("written")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer",
                      studioMode === "written"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300",
                    )}
                  >
                    <Pencil className="size-3.5" />
                    Written & Rubric
                  </button>

                  <button
                    type="button"
                    onClick={() => setStudioMode("fillblanks")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer",
                      studioMode === "fillblanks"
                        ? "border-cyan-500 bg-cyan-50 text-cyan-900 dark:bg-cyan-950/60 dark:text-cyan-300"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300",
                    )}
                  >
                    <SpellCheck className="size-3.5" />
                    Fill in Blanks
                  </button>

                  <button
                    type="button"
                    onClick={() => setStudioMode("notes")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer",
                      studioMode === "notes"
                        ? "border-indigo-500 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300",
                    )}
                  >
                    <BookOpen className="size-3.5" />
                    Summary Notes
                  </button>
                </div>
              </div>

              {/* Input Parameters */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Topic Title
                  </Label>
                  <Input
                    value={studioTopic}
                    onChange={(e) => setStudioTopic(e.target.value)}
                    placeholder="e.g., Computer Networking, AVL Trees, Thermodynamics"
                    className="text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Item Count
                  </Label>
                  <Select
                    value={String(studioCount)}
                    onValueChange={(v) => setStudioCount(Number(v))}
                  >
                    <SelectTrigger className="text-xs rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2">2 items (Fast test)</SelectItem>
                      <SelectItem value="3">3 items (Standard)</SelectItem>
                      <SelectItem value="5">5 items (Comprehensive)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Source Document Context */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Source Document Context / Excerpt
                </Label>
                <Textarea
                  rows={4}
                  value={studioPrompt}
                  onChange={(e) => setStudioPrompt(e.target.value)}
                  placeholder="Paste lecture notes or textbook excerpt here..."
                  className="text-xs leading-relaxed font-sans rounded-2xl resize-y"
                />
              </div>

              {/* Action Button */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-400">
                  Target Engine: <strong>{liveName}</strong>
                </span>

                <Button
                  type="button"
                  disabled={isStudioLoading}
                  onClick={handleRunStudioTest}
                  className="gap-2 bg-brand-navy dark:bg-blue-600 text-white hover:bg-brand-navy/90 dark:hover:bg-blue-700 font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                >
                  {isStudioLoading ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Calling {liveName}…
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-3.5 text-brand-gold" />
                      Run Live Generation Test
                    </>
                  )}
                </Button>
              </div>

              {/* Generated Studio Results */}
              {studioOutput && (
                <div className="rounded-3xl border border-emerald-200 bg-emerald-50/20 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/20 space-y-4 animate-in fade-in duration-300">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/60 dark:border-emerald-800/60 pb-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="size-4.5 text-emerald-600 dark:text-emerald-400" />
                      <p className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                        Live Response Received from {liveName}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {studioLatencyMs !== null && (
                        <Badge
                          variant="outline"
                          className="text-[11px] font-mono border-emerald-300 text-emerald-800 dark:text-emerald-300"
                        >
                          Latency: {studioLatencyMs}ms
                        </Badge>
                      )}
                      <Badge className="bg-emerald-600 text-white text-[10px]">
                        Validated Schema
                      </Badge>
                    </div>
                  </div>

                  {/* Render based on mode */}
                  {studioOutput.type === "quiz" && (
                    <div className="space-y-3">
                      {studioOutput.data.questions?.map((q, i) => (
                        <div
                          key={i}
                          className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <p className="text-xs font-bold text-brand-navy dark:text-white">
                            {i + 1}. {q.question}
                          </p>
                          <div className="grid gap-1 sm:grid-cols-2">
                            {q.options?.map((opt: string, optIdx: number) => (
                              <div
                                key={optIdx}
                                className={cn(
                                  "rounded-xl p-2 text-xs border",
                                  optIdx === q.correctIndex
                                    ? "bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 font-semibold"
                                    : "bg-slate-50 text-slate-600 border-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
                                )}
                              >
                                <span className="font-mono mr-1 text-slate-400">
                                  {["A", "B", "C", "D"][optIdx]})
                                </span>
                                {opt}
                                {optIdx === q.correctIndex && " ✓ Correct"}
                              </div>
                            ))}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 italic pt-1">
                            <strong>Explanation:</strong> {q.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {studioOutput.type === "flashcards" && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {studioOutput.data.map((c, i) => (
                        <div
                          key={i}
                          className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <Badge variant="outline" className="text-[10px]">
                            {c.topic || "Card #" + (i + 1)}
                          </Badge>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Front: {c.front}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2">
                            Back: {c.back}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {studioOutput.type === "written" && (
                    <div className="space-y-3">
                      {studioOutput.data.map((w, i) => (
                        <div
                          key={i}
                          className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Prompt: {w.prompt}
                          </p>
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-700 dark:text-slate-300">
                            <strong>Model Answer:</strong> {w.modelAnswer}
                          </div>
                          {w.keyRubricPoints && (
                            <div className="text-[11px] text-slate-500 space-y-1">
                              <strong>Rubric Points:</strong>
                              <ul className="list-disc pl-4 space-y-0.5">
                                {w.keyRubricPoints.map((r: string, idx: number) => (
                                  <li key={idx}>{r}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {studioOutput.type === "fillblanks" && (
                    <div className="space-y-3">
                      {studioOutput.data.map((b, i) => (
                        <div
                          key={i}
                          className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 space-y-1.5"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {b.sentenceWithBlank}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-emerald-600">
                              Answer: {b.blankAnswer}
                            </span>
                            {b.hint && <span className="text-slate-400">· Hint: {b.hint}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {studioOutput.type === "notes" && (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 p-5 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                      <div className="space-y-1">
                        <p className="font-bold text-slate-900 dark:text-white text-sm">
                          {studioOutput.data.title || "Academic Lecture Monograph"}
                        </p>
                        <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                          {studioOutput.data.summary}
                        </p>
                      </div>

                      {/* Key Concepts with Worked Examples */}
                      {studioOutput.data.keyConcepts &&
                        studioOutput.data.keyConcepts.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <p className="font-bold text-xs uppercase tracking-wider text-purple-700 dark:text-purple-400">
                              Key Concepts & Worked Examination Problems (
                              {studioOutput.data.keyConcepts.length})
                            </p>
                            <div className="space-y-2.5">
                              {studioOutput.data.keyConcepts.map((kc, i) => (
                                <div
                                  key={i}
                                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-slate-900 dark:text-white text-xs">
                                      {kc.unit ? `${kc.unit}: ` : ""}
                                      {kc.concept}
                                    </span>
                                  </div>
                                  {kc.definition && (
                                    <p className="text-slate-600 dark:text-slate-300 italic">
                                      <strong className="text-slate-700 dark:text-slate-200 not-italic">
                                        Definition:
                                      </strong>{" "}
                                      {kc.definition}
                                    </p>
                                  )}
                                  <p className="text-slate-600 dark:text-slate-300">
                                    {kc.explanation}
                                  </p>
                                  {kc.workedExample && (
                                    <div className="rounded-lg border border-purple-200 dark:border-purple-900/60 bg-purple-50/80 dark:bg-purple-950/30 p-2.5 space-y-1 text-[11px]">
                                      <p className="font-semibold text-purple-900 dark:text-purple-300">
                                        💡 Worked Examination Problem & Solution:
                                      </p>
                                      <p className="text-purple-800 dark:text-purple-200">
                                        <strong>Scenario:</strong>{" "}
                                        {typeof kc.workedExample === "object"
                                          ? kc.workedExample.problemStatement
                                          : kc.workedExample}
                                      </p>
                                      {typeof kc.workedExample === "object" &&
                                        kc.workedExample.stepByStepSolution && (
                                          <pre className="whitespace-pre-wrap font-sans text-purple-900 dark:text-purple-200 pt-1 text-[11px] leading-relaxed">
                                            {kc.workedExample.stepByStepSolution}
                                          </pre>
                                        )}
                                      {typeof kc.workedExample === "object" &&
                                        kc.workedExample.keyTakeaway && (
                                          <p className="text-purple-950 dark:text-purple-100 font-medium pt-1">
                                            🔑 <strong>Takeaway:</strong>{" "}
                                            {kc.workedExample.keyTakeaway}
                                          </p>
                                        )}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Formulas & Calculation Examples */}
                      {studioOutput.data.formulasAndRules &&
                        studioOutput.data.formulasAndRules.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <p className="font-bold text-xs uppercase tracking-wider text-amber-700 dark:text-amber-400">
                              Formulas & Worked Calculation Examples (
                              {studioOutput.data.formulasAndRules.length})
                            </p>
                            <div className="space-y-2">
                              {studioOutput.data.formulasAndRules.map((f, i) => (
                                <div
                                  key={i}
                                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-amber-50/40 dark:bg-amber-950/20 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-slate-900 dark:text-white text-xs">
                                      {f.title}
                                    </span>
                                    <code className="text-amber-800 dark:text-amber-300 font-mono text-xs px-2 py-0.5 bg-amber-100 dark:bg-amber-900/60 rounded">
                                      {f.formula}
                                    </code>
                                  </div>
                                  <p className="text-slate-600 dark:text-slate-300">
                                    {f.explanation}
                                  </p>
                                  {f.workedCalculationExample && (
                                    <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/40 p-2 text-[11px] space-y-1">
                                      <p className="font-semibold text-amber-900 dark:text-amber-200">
                                        🧮 Numerical Calculation Example:
                                      </p>
                                      {typeof f.workedCalculationExample === "object" ? (
                                        <>
                                          <p className="text-amber-900 dark:text-amber-300">
                                            <strong>Given:</strong>{" "}
                                            {f.workedCalculationExample.given}
                                          </p>
                                          <p className="text-amber-900 dark:text-amber-300">
                                            <strong>Substitutions:</strong>{" "}
                                            {f.workedCalculationExample.substitutions}
                                          </p>
                                          <p className="font-bold text-amber-950 dark:text-amber-100">
                                            <strong>Result:</strong>{" "}
                                            {f.workedCalculationExample.result}
                                          </p>
                                        </>
                                      ) : (
                                        <p className="text-amber-900 dark:text-amber-200">
                                          {f.workedCalculationExample}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Clarifying Examples & Examiner Traps */}
                      {studioOutput.data.clarifyingExamples &&
                        studioOutput.data.clarifyingExamples.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <p className="font-bold text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                              Worked Examination Scenarios & Examiner Traps (
                              {studioOutput.data.clarifyingExamples.length})
                            </p>
                            <div className="space-y-2">
                              {studioOutput.data.clarifyingExamples.map((ex, i) => (
                                <div
                                  key={i}
                                  className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1.5 text-xs"
                                >
                                  <p className="font-bold text-emerald-900 dark:text-emerald-200">
                                    {ex.title}
                                  </p>
                                  <p className="text-slate-700 dark:text-slate-300">
                                    <strong>Scenario:</strong> {ex.scenario}
                                  </p>
                                  <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                                    <strong>Analysis:</strong> {ex.analysis}
                                  </p>
                                  {ex.examinerTrap && (
                                    <div className="rounded p-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-900 dark:text-red-200 text-[11px]">
                                      ⚠️ <strong>Examiner Trap:</strong> {ex.examinerTrap}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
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
