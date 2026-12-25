import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  History,
  Key,
  Layers,
  Loader2,
  Pencil,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { requestErrorText } from "@/lib/admin-load-state";
import { AI_PROMPT_TEMPLATES } from "@/lib/ai-prompt-templates";
import { AI_PROVIDERS_META, isAiProviderId } from "@/lib/ai-providers";
import {
  chatWithAiStudy,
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
import { cn } from "@/lib/utils";

type SandboxMode = "quiz" | "flashcards" | "written" | "fillblanks" | "notes" | "chat";
type NotesDepth = "concise" | "standard" | "detailed" | "deep-learning";
type NotesFocus = "exam-focused" | "conceptual" | "practical" | "quick-revision";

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
  | { type: "notes"; data: StudySetNotes & { title?: string } }
  | { type: "chat"; data: { content: string; source: string; modelUsed?: string } };

/** Who wrote a result, as the server reports it. */
type Answered = { provider?: string; model?: string; modelNote?: string };

const providerName = (id: string) => (isAiProviderId(id) ? AI_PROVIDERS_META[id].label : id);

type SandboxRun = {
  id: string;
  at: string;
  mode: SandboxMode;
  providerLabel: string;
  modelLabel: string;
  note?: string;
  latencyMs: number;
  itemCount: number;
  chars: number;
  output: StudioOutput;
};

type Preset = {
  id: string;
  label: string;
  subject: string;
  topic: string;
  question: string;
  source: string;
};

const PRESETS: Preset[] = [
  {
    id: "physics",
    label: "Physics · Mechanics",
    subject: "General Physics",
    topic: "Newton's Laws of Motion",
    question: "Explain the difference between mass and weight with an Ethiopian exam example.",
    source:
      "Newton's First Law states that an object at rest remains at rest, and an object in motion continues at constant velocity unless acted on by a net external force (inertia). Newton's Second Law states F_net = m * a, linking net force, mass, and acceleration. Newton's Third Law states that for every action force there is an equal and opposite reaction force acting on different bodies.",
  },
  {
    id: "econ",
    label: "Economics · Markets",
    subject: "Economics",
    topic: "Price Elasticity of Demand",
    question: "Why does coffee demand behave differently from luxury electronics when prices rise?",
    source:
      "Price Elasticity of Demand (PED) measures the responsiveness of quantity demanded to a change in price: PED = (% change in Qd) / (% change in P). Demand is elastic when |PED| > 1, inelastic when |PED| < 1, and unit elastic when |PED| = 1. Necessities with few substitutes tend to be inelastic, while goods with close substitutes tend to be elastic.",
  },
  {
    id: "cs",
    label: "CS · Algorithms",
    subject: "Computer Science",
    topic: "Big-O & Binary Search",
    question: "Compare O(n) linear search vs O(log n) binary search for 1,000,000 sorted IDs.",
    source:
      "Binary search operates on sorted arrays by repeatedly halving the search interval. Its worst-case and average time complexity is O(log n) with O(1) iterative space complexity. Linear search scans elements sequentially in O(n) time without requiring sorted order. Quicksort averages O(n log n) but degrades to O(n^2) with poor pivot selection.",
  },
  {
    id: "bio",
    label: "Biology · Cell Division",
    subject: "General Biology",
    topic: "Mitosis vs Meiosis",
    question: "Which phase produces genetic variation in meiosis and why?",
    source:
      "Mitosis produces two genetically identical diploid (2n) daughter cells for growth and tissue repair through prophase, metaphase, anaphase, and telophase. Meiosis consists of two divisions yielding four genetically distinct haploid (n) gametes. Crossing over during Prophase I and independent assortment during Metaphase I generate genetic diversity.",
  },
  {
    id: "acct",
    label: "Accounting · Basics",
    subject: "Accounting",
    topic: "The Accounting Equation",
    question:
      "How does purchasing office equipment on credit affect Assets, Liabilities, and Equity?",
    source:
      "The fundamental accounting equation is Assets = Liabilities + Owner's Equity. Under double-entry bookkeeping, every transaction affects at least two accounts so the equation remains balanced. Purchasing supplies for cash increases one asset and decreases another; buying on account increases both Assets and Liabilities.",
  },
  {
    id: "civics",
    label: "Civics · Exit Exam",
    subject: "Moral & Citizenship",
    topic: "Rule of Law & Ethics",
    question: "Summarize the core principles of the rule of law in two concise bullet points.",
    source:
      "The rule of law requires that all individuals and institutions—including government officials—are accountable under publicly promulgated, equally enforced, and independently adjudicated laws. Civic ethics emphasize integrity, transparency, fairness, and respect for constitutional rights and democratic participation.",
  },
];

const MODES: { id: SandboxMode; label: string; icon: typeof Activity; activeClass: string }[] = [
  {
    id: "quiz",
    label: "Diagnostic MCQs",
    icon: Activity,
    activeClass:
      "border-purple-500 bg-purple-50 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200",
  },
  {
    id: "flashcards",
    label: "Flashcards",
    icon: Layers,
    activeClass:
      "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
  },
  {
    id: "written",
    label: "Written & Rubric",
    icon: Pencil,
    activeClass:
      "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200",
  },
  {
    id: "fillblanks",
    label: "Fill in Blanks",
    icon: SpellCheck,
    activeClass: "border-cyan-500 bg-cyan-50 text-cyan-900 dark:bg-cyan-950/60 dark:text-cyan-200",
  },
  {
    id: "notes",
    label: "Summary Notes",
    icon: BookOpen,
    activeClass:
      "border-indigo-500 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200",
  },
  {
    id: "chat",
    label: "AI Tutor Chat",
    icon: Bot,
    activeClass: "border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200",
  },
];

/** The runs are kept for the browser session, so leaving the screen does not lose them. */
const RUNS_KEY = "s2e.admin.sandbox-runs";

function storedRuns(): { activeRun: SandboxRun | null; history: SandboxRun[] } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(RUNS_KEY) ?? "null");
    if (saved && Array.isArray(saved.history)) return saved;
  } catch {
    // unreadable or unavailable: start empty
  }
  return { activeRun: null, history: [] };
}

function countOutputItems(output: StudioOutput): number {
  if (output.type === "quiz") return output.data.questions.length;
  if (output.type === "notes") return output.data.keyConcepts?.length || 1;
  if (output.type === "chat") return 1;
  return output.data.length;
}

function outputSizeChars(output: StudioOutput): number {
  return output.type === "chat" ? output.data.content.length : JSON.stringify(output.data).length;
}

function extractAiError(res: unknown, fallback: string): string {
  if (res && typeof res === "object") {
    const rec = res as { message?: unknown; reason?: unknown; error?: unknown };
    if (typeof rec.message === "string" && rec.message.trim()) return rec.message;
    if (typeof rec.error === "string" && rec.error.trim()) return rec.error;
    if (typeof rec.reason === "string" && rec.reason.trim()) return `Reason: ${rec.reason}`;
  }
  return fallback;
}

export function PromptSandboxPanel({
  providers,
  policySystemPrompt,
  aiEnabled,
  onSaveSystemPrompt,
  onOpenEnginesTab,
}: {
  providers: AiProvidersView | null;
  policySystemPrompt: string;
  aiEnabled: boolean;
  onSaveSystemPrompt: (nextPrompt: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenEnginesTab: () => void;
}) {
  const usableProviders = useMemo(
    () => providers?.providers.filter((p) => p.usable) ?? [],
    [providers],
  );
  const primaryProvider =
    usableProviders.find((p) => p.health?.state !== "down") ?? usableProviders[0] ?? null;

  const [mode, setMode] = useState<SandboxMode>("quiz");
  const [selectedProvider, setSelectedProvider] = useState<string>("auto");
  const [modelOverride, setModelOverride] = useState("");
  const [temperature, setTemperature] = useState(0.25);
  const [language, setLanguage] = useState<"en" | "am">("en");
  const [itemCount, setItemCount] = useState(3);
  const [notesDepth, setNotesDepth] = useState<NotesDepth>("detailed");
  const [notesFocus, setNotesFocus] = useState<NotesFocus>("exam-focused");

  const [subject, setSubject] = useState(PRESETS[0].subject);
  const [topic, setTopic] = useState(PRESETS[0].topic);
  const [sourceText, setSourceText] = useState(PRESETS[0].source);
  const [tutorQuestion, setTutorQuestion] = useState(PRESETS[0].question);

  const [showSystemPrompt, setShowSystemPrompt] = useState(false);
  const [systemPrompt, setSystemPrompt] = useState(policySystemPrompt);
  const [savingPrompt, setSavingPrompt] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outputView, setOutputView] = useState<"formatted" | "json">("formatted");
  const [copied, setCopied] = useState(false);
  const [selectedQuizAnswers, setSelectedQuizAnswers] = useState<Record<number, number>>({});

  const [activeRun, setActiveRun] = useState<SandboxRun | null>(() => storedRuns().activeRun);
  const [history, setHistory] = useState<SandboxRun[]>(() => storedRuns().history);
  useEffect(() => {
    try {
      sessionStorage.setItem(RUNS_KEY, JSON.stringify({ activeRun, history }));
    } catch {
      // storage full or blocked: the runs still show until the screen is left
    }
  }, [activeRun, history]);

  useEffect(() => {
    setSystemPrompt((prev) => (prev.trim() ? prev : policySystemPrompt));
  }, [policySystemPrompt]);

  const effectiveProviderObj =
    selectedProvider === "auto"
      ? primaryProvider
      : (usableProviders.find((p) => p.id === selectedProvider) ?? primaryProvider);
  const effectiveProviderId =
    selectedProvider === "auto" ? (primaryProvider?.id ?? "gemini") : selectedProvider;
  const effectiveProviderName = effectiveProviderObj
    ? AI_PROVIDERS_META[effectiveProviderObj.id].label
    : "No provider configured";
  const effectiveModel = modelOverride.trim() || effectiveProviderObj?.model || "default model";
  const isLive = aiEnabled && usableProviders.length > 0;

  const applyPreset = (p: Preset) => {
    setSubject(p.subject);
    setTopic(p.topic);
    setSourceText(p.source);
    setTutorQuestion(p.question);
    setErrorMsg(null);
    toast.success(`Loaded preset: ${p.label}`);
  };

  const handleSaveSystemPrompt = async () => {
    if (systemPrompt.trim().length < 15) {
      toast.error("System prompt should be at least 15 characters");
      return;
    }
    setSavingPrompt(true);
    try {
      const res = await onSaveSystemPrompt(systemPrompt.trim());
      if (res.ok) toast.success("System prompt saved to live platform policy (Postgres)");
      else toast.error(res.error || "Could not save system prompt");
    } finally {
      setSavingPrompt(false);
    }
  };

  const handleCopyOutput = async () => {
    if (!activeRun) return;
    const payload =
      activeRun.output.type === "chat" && outputView === "formatted"
        ? activeRun.output.data.content
        : JSON.stringify(activeRun.output.data, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      toast.success("Copied output to clipboard");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Clipboard unavailable in this browser");
    }
  };

  const handleRun = async () => {
    if (mode !== "chat" && sourceText.trim().length < 10) {
      setErrorMsg("Enter at least 10 characters of source text before running the test.");
      return;
    }
    if (mode === "chat" && tutorQuestion.trim().length < 3) {
      setErrorMsg("Enter a student question for the AI Tutor chat test.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSelectedQuizAnswers({});
    const t0 = performance.now();
    const overrideModel = modelOverride.trim() || undefined;
    // exactly this model, or the reason it failed: the server never swaps it silently
    const chosen = overrideModel ? { model: overrideModel, exactModel: true } : {};
    const customSys = systemPrompt.trim() || undefined;

    try {
      let nextOutput: StudioOutput | null = null;
      let answered: Answered = {};

      if (mode === "quiz") {
        const res = await generateStudyPack({
          data: {
            text: sourceText,
            questionCount: Math.min(itemCount, 8),
            subjectHint: subject,
            provider: effectiveProviderId,
            ...chosen,
            systemPrompt: customSys,
            temperature,
          },
        });
        if (!res.ok || !res.data) {
          throw new Error(extractAiError(res, "Quiz generation failed."));
        }
        answered = res as Answered;
        nextOutput = { type: "quiz", data: res.data };
      } else if (mode === "flashcards") {
        const res = await generateMoreFlashcardsFn({
          data: {
            topic: topic || "Core Concepts",
            contextText: sourceText,
            count: itemCount,
            provider: effectiveProviderId,
            ...chosen,
          },
        });
        if (!res?.ok || !res.data) {
          throw new Error(extractAiError(res, "Flashcard generation failed."));
        }
        answered = res as Answered;
        nextOutput = { type: "flashcards", data: res.data };
      } else if (mode === "written") {
        const res = await generateMoreWrittenTestsFn({
          data: {
            topic: topic || "Core Concepts",
            contextText: sourceText,
            count: Math.min(itemCount, 5),
            provider: effectiveProviderId,
            ...chosen,
          },
        });
        if (!res?.ok || !res.data) {
          throw new Error(extractAiError(res, "Written test generation failed."));
        }
        answered = res as Answered;
        nextOutput = { type: "written", data: res.data };
      } else if (mode === "fillblanks") {
        const res = await generateMoreFillBlanksFn({
          data: {
            topic: topic || "Core Concepts",
            contextText: sourceText,
            count: Math.min(itemCount, 10),
            provider: effectiveProviderId,
            ...chosen,
          },
        });
        if (!res?.ok || !res.data) {
          throw new Error(extractAiError(res, "Fill-in-the-blank generation failed."));
        }
        answered = res as Answered;
        nextOutput = { type: "fillblanks", data: res.data };
      } else if (mode === "notes") {
        const res = await summarizeNotesFn({
          data: {
            text: sourceText,
            titleHint: topic,
            subjectHint: subject,
            depth: notesDepth,
            focus: notesFocus,
            language,
            customInstruction: customSys?.slice(0, 950),
            provider: effectiveProviderId,
            ...chosen,
          },
        });
        if (!res?.ok || !res.data) {
          throw new Error(extractAiError(res, "Notes generation failed."));
        }
        answered = res as Answered;
        nextOutput = { type: "notes", data: res.data };
      } else {
        const messages = sourceText.trim()
          ? [
              { role: "user" as const, content: `Context:\n${sourceText.trim()}` },
              { role: "user" as const, content: tutorQuestion.trim() },
            ]
          : [{ role: "user" as const, content: tutorQuestion.trim() }];
        const res = await chatWithAiStudy({
          data: {
            messages,
            course: subject,
            language,
            provider: selectedProvider === "auto" ? undefined : selectedProvider,
            ...chosen,
            systemPrompt: customSys,
            temperature,
          },
        });
        if (!res?.ok || !res.content) {
          throw new Error(res?.error || "AI Tutor chat failed. Check provider keys & quota.");
        }
        // an offline reply is not a test of the model
        if (res.source !== "ai") {
          throw new Error(
            res.offlineReason
              ? `The AI did not answer: ${res.offlineReason}`
              : "The AI did not answer; only an offline reply was available.",
          );
        }
        answered = { provider: res.provider, model: res.modelUsed };
        nextOutput = {
          type: "chat",
          data: { content: res.content, source: res.source, modelUsed: res.modelUsed },
        };
      }

      const latencyMs = Math.round(performance.now() - t0);
      const run: SandboxRun = {
        id: `run-${Date.now().toString(36)}`,
        at: new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        mode,
        providerLabel: answered.provider ? providerName(answered.provider) : effectiveProviderName,
        modelLabel: answered.model || "model not reported",
        note: answered.modelNote,
        latencyMs,
        itemCount: countOutputItems(nextOutput),
        chars: outputSizeChars(nextOutput),
        output: nextOutput,
      };
      setActiveRun(run);
      setHistory((prev) => [run, ...prev].slice(0, 6));
      toast.success(`Completed ${mode} test in ${latencyMs}ms`);
    } catch (err) {
      const msg = requestErrorText(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="admin-3d-card rounded-2xl border-slate-200 dark:border-slate-800 bg-card shadow-sm">
      <CardHeader className="pb-4 border-b border-border/60">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="font-serif text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Play className="size-5 text-emerald-600 dark:text-emerald-400" />
              Prompt Sandbox &amp; Live Generation Studio
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Test prompts, providers, models, temperature, and Amharic output live against this
              site&apos;s AI routes — then promote your system prompt directly to production.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isLive ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-semibold text-xs gap-1.5">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Live: {effectiveProviderName}
              </Badge>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenEnginesTab}
                className="h-8 gap-1.5 rounded-full border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs cursor-pointer"
              >
                <Key className="size-3.5" />
                {!aiEnabled ? "AI Paused · Open Settings" : "No Active Key · Configure"}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {/* Preset Ethiopian University Scenarios */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Quick Ethiopian University Presets
            </Label>
            <span className="text-[10.5px] text-muted-foreground">
              Tip: Press Ctrl+Enter to run
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className="rounded-full border border-border bg-muted/30 px-3 py-1 text-xs font-medium text-foreground transition hover:border-sky-500/50 hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* 6 Mode Selector */}
        <div className="space-y-2">
          <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Study Mode
          </Label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    setErrorMsg(null);
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer",
                    active
                      ? m.activeClass
                      : "border-border hover:bg-muted/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span className="truncate">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Engine, Model, Language, Temperature Bar */}
        <div className="grid gap-3 rounded-2xl border border-border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="sb-provider" className="text-xs font-semibold">
              Provider
            </Label>
            <Select value={selectedProvider} onValueChange={setSelectedProvider}>
              <SelectTrigger id="sb-provider" className="h-9 bg-background text-xs rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">
                  Auto ({primaryProvider ? AI_PROVIDERS_META[primaryProvider.id].label : "Primary"})
                </SelectItem>
                {usableProviders.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {AI_PROVIDERS_META[p.id].label} ({p.model})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-model" className="text-xs font-semibold">
              Model override <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Input
              id="sb-model"
              value={modelOverride}
              onChange={(e) => setModelOverride(e.target.value)}
              placeholder={effectiveProviderObj?.model || "e.g. gemini-3.5-flash-lite"}
              className="h-9 bg-background font-mono text-xs rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Language</Label>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-background p-0.5 h-9">
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={cn(
                  "rounded-lg text-xs font-semibold transition cursor-pointer",
                  language === "en"
                    ? "bg-sky-600 text-white"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage("am")}
                className={cn(
                  "rounded-lg text-xs font-semibold transition cursor-pointer",
                  language === "am"
                    ? "bg-sky-600 text-white"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                አማርኛ
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">Temperature</Label>
              <span className="font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300">
                {temperature.toFixed(2)}
              </span>
            </div>
            <div className="pt-2.5">
              <Slider
                value={[temperature]}
                min={0}
                max={1}
                step={0.05}
                onValueChange={([v]) => setTemperature(v)}
              />
            </div>
          </div>
        </div>

        {/* Collapsible System Prompt Editor */}
        <div className="rounded-2xl border border-border bg-muted/15">
          <button
            type="button"
            onClick={() => setShowSystemPrompt((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-semibold text-foreground hover:bg-muted/40 rounded-2xl transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="size-3.5 text-sky-600 dark:text-sky-400" />
              System Prompt / Custom Instruction
              <Badge variant="outline" className="text-[10px] font-normal">
                {systemPrompt.trim() === policySystemPrompt.trim()
                  ? "Matches live policy"
                  : "Modified"}
              </Badge>
            </span>
            <span className="text-muted-foreground">{showSystemPrompt ? "Hide" : "Customize"}</span>
          </button>

          {showSystemPrompt && (
            <div className="border-t border-border p-4 space-y-3">
              <div className="space-y-1.5">
                <Label className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                  Professional Default Prompt Presets
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {AI_PROMPT_TEMPLATES.map((tpl) => {
                    const active = systemPrompt.trim() === tpl.prompt.trim();
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSystemPrompt(tpl.prompt);
                          toast.success(`Loaded "${tpl.title}" prompt into Sandbox`);
                        }}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer",
                          active
                            ? "border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                            : "border-border bg-background text-muted-foreground hover:border-sky-400 hover:text-foreground",
                        )}
                      >
                        {tpl.title}
                        {tpl.recommended ? " ★" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Textarea
                rows={5}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Write the pedagogical instruction sent to the AI model..."
                className="font-mono text-xs leading-relaxed rounded-xl bg-background"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  Applied live to MCQs, Summary Notes, and AI Tutor Chat tests.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs cursor-pointer"
                    onClick={() => {
                      setSystemPrompt(policySystemPrompt);
                      toast.info("Reset to live platform system prompt");
                    }}
                  >
                    <RotateCcw className="size-3" />
                    Reset to Policy
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingPrompt}
                    onClick={() => void handleSaveSystemPrompt()}
                    className="h-8 gap-1.5 text-xs bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    {savingPrompt ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <Save className="size-3" />
                    )}
                    Save as Platform Prompt
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Context Parameters */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="sb-subject" className="text-xs font-semibold">
              Subject / Course
            </Label>
            <Input
              id="sb-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. General Physics"
              className="text-xs rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-topic" className="text-xs font-semibold">
              Topic Title
            </Label>
            <Input
              id="sb-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Newton's Laws of Motion"
              className="text-xs rounded-xl"
            />
          </div>

          {mode === "notes" ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Depth</Label>
                <Select value={notesDepth} onValueChange={(v) => setNotesDepth(v as NotesDepth)}>
                  <SelectTrigger className="text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="concise">Concise</SelectItem>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="detailed">Detailed</SelectItem>
                    <SelectItem value="deep-learning">Deep</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Focus</Label>
                <Select value={notesFocus} onValueChange={(v) => setNotesFocus(v as NotesFocus)}>
                  <SelectTrigger className="text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exam-focused">Exam</SelectItem>
                    <SelectItem value="conceptual">Concept</SelectItem>
                    <SelectItem value="practical">Practical</SelectItem>
                    <SelectItem value="quick-revision">Revision</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : mode === "chat" ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Mode</Label>
              <div className="flex h-9 items-center rounded-xl border border-border bg-muted/30 px-3 text-xs text-muted-foreground">
                Single-turn Tutor Q&amp;A
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Item Count</Label>
              <Select value={String(itemCount)} onValueChange={(v) => setItemCount(Number(v))}>
                <SelectTrigger className="text-xs rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">2 items (Fast)</SelectItem>
                  <SelectItem value="3">3 items (Standard)</SelectItem>
                  <SelectItem value="5">5 items (Full)</SelectItem>
                  {(mode === "quiz" || mode === "flashcards" || mode === "fillblanks") && (
                    <SelectItem value="8">8 items (Stress test)</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Chat Question (when in AI Tutor Chat mode) */}
        {mode === "chat" && (
          <div className="space-y-1.5">
            <Label htmlFor="sb-question" className="text-xs font-semibold">
              Student Question
            </Label>
            <Input
              id="sb-question"
              value={tutorQuestion}
              onChange={(e) => setTutorQuestion(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleRun();
                }
              }}
              placeholder="Ask the AI Tutor as a student would..."
              className="text-xs rounded-xl"
            />
          </div>
        )}

        {/* Source Excerpt */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="sb-source" className="text-xs font-semibold">
              Source Document Excerpt {mode === "chat" ? "(optional context)" : "*"}
            </Label>
            <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
              {sourceText.length.toLocaleString()} chars (~{Math.ceil(sourceText.length / 4)} tok)
            </span>
          </div>
          <Textarea
            id="sb-source"
            rows={4}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleRun();
              }
            }}
            placeholder="Paste lecture notes, textbook paragraphs, or exam excerpts..."
            className="text-xs leading-relaxed rounded-2xl resize-y"
          />
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <p className="text-xs text-muted-foreground">
            Target: <strong className="text-foreground">{effectiveProviderName}</strong> ·{" "}
            <code className="font-mono text-[11px]">{effectiveModel}</code>
          </p>

          <div className="flex items-center gap-2">
            {activeRun && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveRun(null);
                  setErrorMsg(null);
                  setSelectedQuizAnswers({});
                }}
                className="h-9 gap-1.5 text-xs rounded-xl cursor-pointer"
              >
                <Trash2 className="size-3.5" />
                Clear Output
              </Button>
            )}
            <Button
              type="button"
              disabled={loading}
              onClick={() => void handleRun()}
              className="h-9 gap-2 bg-gradient-to-r from-sky-600 to-blue-600 text-white hover:brightness-110 font-bold text-xs rounded-xl shadow-xs cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Running {effectiveProviderName}…
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5 text-amber-300" />
                  Run Sandbox Test
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Persistent Error Panel */}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-900 dark:text-rose-200 space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div className="space-y-1">
                <p className="font-bold">Sandbox test failed</p>
                <p className="font-mono text-[11px] break-words">{errorMsg}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-6">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs border-rose-400/50 cursor-pointer"
                onClick={() => void handleRun()}
              >
                Retry
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs cursor-pointer"
                onClick={onOpenEnginesTab}
              >
                Check Engines &amp; Keys →
              </Button>
            </div>
          </div>
        )}

        {/* Run History Bar */}
        {history.length > 0 && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <History className="size-3" />
              Recent Runs ({history.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {history.map((r) => {
                const isSelected = activeRun?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setActiveRun(r);
                      setSelectedQuizAnswers({});
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer",
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold"
                        : "border-border bg-muted/20 text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <span className="capitalize">{r.mode}</span>
                    <span>·</span>
                    <span className="font-mono">{r.latencyMs}ms</span>
                    <span className="text-[10px] opacity-75">({r.at})</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Output Inspector */}
        {activeRun && (
          <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/[0.04] p-5 space-y-4 animate-in fade-in duration-300">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="size-4.5 text-emerald-600 dark:text-emerald-400" />
                <p className="text-xs font-bold text-foreground">
                  {activeRun.providerLabel} ·{" "}
                  <code className="font-mono text-[11px] text-muted-foreground">
                    {activeRun.modelLabel}
                  </code>
                </p>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {activeRun.latencyMs}ms
                </Badge>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {activeRun.itemCount} item{activeRun.itemCount !== 1 ? "s" : ""}
                </Badge>
                <Badge variant="outline" className="font-mono text-[10px]">
                  ~{Math.ceil(activeRun.chars / 4)} tok
                </Badge>
              </div>

              {activeRun.note && (
                <p className="order-last w-full text-[11px] text-amber-700 dark:text-amber-300">
                  {activeRun.note}
                </p>
              )}

              <div className="flex items-center gap-1.5">
                <div className="flex rounded-lg border border-border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => setOutputView("formatted")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer",
                      outputView === "formatted"
                        ? "bg-sky-600 text-white"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <Eye className="size-3" /> Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputView("json")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer",
                      outputView === "json"
                        ? "bg-sky-600 text-white"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <Code2 className="size-3" /> JSON
                  </button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-[11px] cursor-pointer"
                  onClick={() => void handleCopyOutput()}
                >
                  {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            {outputView === "json" ? (
              <pre className="max-h-[420px] overflow-auto rounded-2xl bg-slate-950 p-4 text-[11px] leading-relaxed text-emerald-200 font-mono">
                {JSON.stringify(activeRun.output.data, null, 2)}
              </pre>
            ) : activeRun.output.type === "quiz" ? (
              <div className="space-y-3">
                {activeRun.output.data.questions.map((q, i) => {
                  const picked = selectedQuizAnswers[i];
                  return (
                    <div
                      key={i}
                      className="rounded-2xl bg-card p-4 border border-border space-y-2.5"
                    >
                      <p className="text-xs font-bold text-foreground">
                        {i + 1}. {q.question}
                      </p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === q.correctIndex;
                          const isPicked = picked === optIdx;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                setSelectedQuizAnswers((prev) => ({ ...prev, [i]: optIdx }))
                              }
                              className={cn(
                                "rounded-xl p-2.5 text-left text-xs border transition cursor-pointer",
                                picked !== undefined && isCorrect
                                  ? "bg-emerald-500/15 text-emerald-900 border-emerald-500/40 dark:text-emerald-200 font-semibold"
                                  : isPicked && !isCorrect
                                    ? "bg-rose-500/15 text-rose-900 border-rose-500/40 dark:text-rose-200"
                                    : isCorrect && picked === undefined
                                      ? "bg-emerald-500/5 border-emerald-500/25 text-foreground"
                                      : "bg-muted/30 text-muted-foreground border-border hover:border-sky-400",
                              )}
                            >
                              <span className="font-mono mr-1.5 opacity-70">
                                {["A", "B", "C", "D"][optIdx]})
                              </span>
                              {opt}
                              {isCorrect && " ✓"}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-muted-foreground italic pt-0.5">
                        <strong className="not-italic text-foreground">Explanation:</strong>{" "}
                        {q.explanation}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : activeRun.output.type === "flashcards" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {activeRun.output.data.map((c, i) => (
                  <div key={i} className="rounded-2xl bg-card p-4 border border-border space-y-2">
                    <Badge variant="outline" className="text-[10px]">
                      {c.topic || `Card #${i + 1}`}
                    </Badge>
                    <p className="text-xs font-bold text-foreground">Front: {c.front}</p>
                    <p className="text-xs text-muted-foreground border-t border-border pt-2">
                      Back: {c.back}
                    </p>
                  </div>
                ))}
              </div>
            ) : activeRun.output.type === "written" ? (
              <div className="space-y-3">
                {activeRun.output.data.map((w, i) => (
                  <div key={i} className="rounded-2xl bg-card p-4 border border-border space-y-2">
                    <p className="text-xs font-bold text-foreground">Prompt: {w.prompt}</p>
                    <div className="rounded-xl bg-muted/40 p-3 text-xs text-foreground">
                      <strong>Model Answer:</strong> {w.modelAnswer}
                    </div>
                    {w.keyRubricPoints && (
                      <ul className="list-disc pl-4 text-[11px] text-muted-foreground space-y-0.5">
                        {w.keyRubricPoints.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ) : activeRun.output.type === "fillblanks" ? (
              <div className="space-y-3">
                {activeRun.output.data.map((b, i) => (
                  <div key={i} className="rounded-2xl bg-card p-4 border border-border space-y-1.5">
                    <p className="text-xs font-bold text-foreground">{b.sentenceWithBlank}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Answer: {b.blankAnswer}
                      </span>
                      {b.hint && <span className="text-muted-foreground">· Hint: {b.hint}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ) : activeRun.output.type === "chat" ? (
              <div className="rounded-2xl bg-card p-5 border border-border space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                  <Bot className="size-4" /> AI Tutor Response
                </p>
                <div className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                  {activeRun.output.data.content}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-card p-5 border border-border space-y-4 text-xs">
                <div className="space-y-1">
                  <p className="font-bold text-foreground text-sm">
                    {activeRun.output.data.title || "Academic Lecture Monograph"}
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    {activeRun.output.data.summary}
                  </p>
                </div>
                {activeRun.output.data.keyConcepts?.length ? (
                  <div className="space-y-2 pt-2 border-t border-border">
                    <p className="font-bold text-xs uppercase tracking-wider text-purple-700 dark:text-purple-400">
                      Key Concepts ({activeRun.output.data.keyConcepts.length})
                    </p>
                    {activeRun.output.data.keyConcepts.map((kc, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-border bg-muted/20 p-3 space-y-1"
                      >
                        <p className="font-bold text-foreground">
                          {kc.unit ? `${kc.unit}: ` : ""}
                          {kc.concept}
                        </p>
                        {kc.definition && (
                          <p className="text-muted-foreground italic">{kc.definition}</p>
                        )}
                        <p className="text-foreground/90">{kc.explanation}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
                {activeRun.output.data.formulasAndRules?.length ? (
                  <div className="space-y-2 pt-2 border-t border-border">
                    <p className="font-bold text-xs uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      Formulas &amp; Rules ({activeRun.output.data.formulasAndRules.length})
                    </p>
                    {activeRun.output.data.formulasAndRules.map((f, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-border bg-amber-500/5 p-3 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-foreground">{f.title}</span>
                          <code className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-900 dark:text-amber-200">
                            {f.formula}
                          </code>
                        </div>
                        <p className="text-muted-foreground">{f.explanation}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
