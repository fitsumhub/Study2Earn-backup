import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  History,
  Key,
  Layers,
  Loader2,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Trash2,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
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
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { requestErrorText } from "@/lib/admin-load-state";
import { AI_PROMPT_TEMPLATES } from "@/lib/ai-prompt-templates";
import { AI_PROVIDERS_META, isAiProviderId } from "@/lib/ai-providers";
import { adminSaveAiStudySetFn } from "@/lib/api/ai-study-db.functions";
import {
  chatWithAiStudy,
  generateMoreFillBlanksFn,
  generateMoreFlashcardsFn,
  generateMoreWrittenTestsFn,
  generateStudyPack,
  summarizeNotesFn,
} from "@/lib/api/ai-study.functions";
import {
  clozeLeaksAnswer,
  isIncompleteSentence,
  validateCard,
  validateQuestion,
} from "@/lib/aplus/validate";
import type {
  StudySetFillBlank,
  StudySetFlashcard,
  StudySetNotes,
  StudySetQuizQuestion,
  StudySetWrittenQuestion,
} from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

const MarkdownRenderer = lazy(() =>
  import("@/components/ai-study/MarkdownRenderer").then((m) => ({ default: m.MarkdownRenderer })),
);

/** Build student-grade Markdown from sandbox notes JSON so admins preview notes identically to students. */
function buildSandboxNotesMarkdown(notes: StudySetNotes & { title?: string }): string {
  const parts: string[] = [];
  if (notes.title) parts.push(`# ${notes.title}`);
  if (notes.summary?.trim()) parts.push(`## Summary\n\n${notes.summary.trim()}`);
  if (notes.keyConcepts?.length) {
    parts.push(
      `## Key Concepts\n\n` +
        notes.keyConcepts
          .map((kc) => {
            const heading = `### ${kc.unit ? `${kc.unit}: ` : ""}${kc.concept}`;
            const def = kc.definition ? `> **Definition:** ${kc.definition}\n\n` : "";
            const tip = kc.examTip ? `\n\n> 💡 **Exam tip:** ${kc.examTip}` : "";
            return `${heading}\n\n${def}${kc.explanation ?? ""}${tip}`;
          })
          .join("\n\n"),
    );
  }
  if (notes.definitions?.length) {
    parts.push(
      `## Definitions\n\n` +
        notes.definitions
          .map(
            (d) => `- **${d.term}:** ${d.definition}${d.example ? ` *(e.g. ${d.example})*` : ""}`,
          )
          .join("\n"),
    );
  }
  if (notes.formulasAndRules?.length) {
    parts.push(
      `## Formulas & Rules\n\n` +
        notes.formulasAndRules
          .map((f) => `### ${f.title}\n\n$$\n${f.formula}\n$$\n\n${f.explanation ?? ""}`)
          .join("\n\n"),
    );
  }
  if (notes.studyTips?.length) {
    parts.push(`## Study Tips\n\n` + notes.studyTips.map((t) => `- ${t}`).join("\n"));
  }
  return parts.join("\n\n").trim() || "*No structured content returned.*";
}

function getItemIssues(output: StudioOutput, index: number): string[] {
  if (output.type === "quiz") {
    const q = output.data.questions[index];
    if (!q) return [];
    const res = validateQuestion(
      {
        id: `sb-q-${index}`,
        type: "mcq",
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        answer: q.options?.[q.correctIndex] ?? "",
        explanation: q.explanation ?? "",
        difficulty: "medium",
        chapterId: "sandbox",
        chapterTitle: "Sandbox",
        sourceRef: "Page 1",
      },
      { requireSourceRef: false },
    );
    return res.reasons;
  }
  if (output.type === "flashcards") {
    const c = output.data[index];
    if (!c) return [];
    return validateCard(
      {
        front: c.front,
        back: c.back,
        topic: c.topic || "Sandbox",
        sourceRef: "Page 1",
      },
      { requireSourceRef: false },
    ).reasons;
  }
  if (output.type === "fillblanks") {
    const b = output.data[index];
    if (!b) return [];
    const issues: string[] = [];
    if (!/_{2,}|\[[^\]]*\]/.test(b.sentenceWithBlank)) issues.push("missing blank marker");
    if (clozeLeaksAnswer(b.sentenceWithBlank, b.blankAnswer, b.hint))
      issues.push("answer leaked in sentence or hint");
    if (!b.blankAnswer?.trim()) issues.push("empty answer");
    return issues;
  }
  if (output.type === "written") {
    const w = output.data[index];
    if (!w) return [];
    const issues: string[] = [];
    if (isIncompleteSentence(w.modelAnswer)) issues.push("incomplete model answer");
    if ((w.modelAnswer?.split(/\s+/).filter(Boolean).length ?? 0) < 15)
      issues.push("model answer may be too brief");
    return issues;
  }
  return [];
}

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
  const [outputView, setOutputView] = useState<"formatted" | "cards" | "json">("formatted");
  const [copied, setCopied] = useState(false);
  const [selectedQuizAnswers, setSelectedQuizAnswers] = useState<Record<number, number>>({});
  const [revealAnswers, setRevealAnswers] = useState(true);
  const [itemFilter, setItemFilter] = useState("");
  const [historyFilter, setHistoryFilter] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(6);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, unknown> | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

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

  /** Update the active run output and keep its entry synced inside session history. */
  const mutateActiveOutput = (updater: (cur: StudioOutput) => StudioOutput) => {
    setActiveRun((cur) => {
      if (!cur) return cur;
      const nextOutput = updater(cur.output);
      const updated: SandboxRun = {
        ...cur,
        output: nextOutput,
        itemCount: countOutputItems(nextOutput),
        chars: outputSizeChars(nextOutput),
      };
      setHistory((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      return updated;
    });
  };

  const handleReorderItem = (idx: number, dir: -1 | 1) => {
    mutateActiveOutput((out) => {
      const swap = <T,>(arr: T[]) => {
        const j = idx + dir;
        if (j < 0 || j >= arr.length) return arr;
        const copy = [...arr];
        [copy[idx], copy[j]] = [copy[j], copy[idx]];
        return copy;
      };
      if (out.type === "quiz") return { ...out, data: { questions: swap(out.data.questions) } };
      if (out.type === "flashcards") return { ...out, data: swap(out.data) };
      if (out.type === "written") return { ...out, data: swap(out.data) };
      if (out.type === "fillblanks") return { ...out, data: swap(out.data) };
      return out;
    });
    setEditingIdx(null);
    setEditDraft(null);
  };

  const handleDuplicateItem = (idx: number) => {
    mutateActiveOutput((out) => {
      const dup = <T,>(arr: T[]) => {
        const copy = [...arr];
        copy.splice(idx + 1, 0, structuredClone(arr[idx]));
        return copy;
      };
      if (out.type === "quiz") return { ...out, data: { questions: dup(out.data.questions) } };
      if (out.type === "flashcards") return { ...out, data: dup(out.data) };
      if (out.type === "written") return { ...out, data: dup(out.data) };
      if (out.type === "fillblanks") return { ...out, data: dup(out.data) };
      return out;
    });
    toast.success("Duplicated item");
  };

  const handleDeleteItem = (idx: number) => {
    mutateActiveOutput((out) => {
      if (out.type === "quiz")
        return { ...out, data: { questions: out.data.questions.filter((_, i) => i !== idx) } };
      if (out.type === "flashcards") return { ...out, data: out.data.filter((_, i) => i !== idx) };
      if (out.type === "written") return { ...out, data: out.data.filter((_, i) => i !== idx) };
      if (out.type === "fillblanks") return { ...out, data: out.data.filter((_, i) => i !== idx) };
      return out;
    });
    setEditingIdx(null);
    setEditDraft(null);
    toast.info("Removed item from test output");
  };

  const startEditItem = (idx: number) => {
    if (!activeRun) return;
    setEditingIdx(idx);
    if (activeRun.output.type === "quiz")
      setEditDraft(
        structuredClone(activeRun.output.data.questions[idx]) as unknown as Record<string, unknown>,
      );
    else if (activeRun.output.type === "flashcards")
      setEditDraft(
        structuredClone(activeRun.output.data[idx]) as unknown as Record<string, unknown>,
      );
    else if (activeRun.output.type === "written")
      setEditDraft(
        structuredClone(activeRun.output.data[idx]) as unknown as Record<string, unknown>,
      );
    else if (activeRun.output.type === "fillblanks")
      setEditDraft(
        structuredClone(activeRun.output.data[idx]) as unknown as Record<string, unknown>,
      );
  };

  const commitEditItem = (idx: number) => {
    if (!editDraft) return;
    mutateActiveOutput((out) => {
      if (out.type === "quiz") {
        const qs = [...out.data.questions];
        qs[idx] = editDraft as unknown as (typeof qs)[number];
        return { ...out, data: { questions: qs } };
      }
      if (out.type === "flashcards") {
        const cs = [...out.data];
        cs[idx] = editDraft as unknown as (typeof cs)[number];
        return { ...out, data: cs };
      }
      if (out.type === "written") {
        const ws = [...out.data];
        ws[idx] = editDraft as unknown as (typeof ws)[number];
        return { ...out, data: ws };
      }
      if (out.type === "fillblanks") {
        const bs = [...out.data];
        bs[idx] = editDraft as unknown as (typeof bs)[number];
        return { ...out, data: bs };
      }
      return out;
    });
    setEditingIdx(null);
    setEditDraft(null);
    toast.success("Updated item");
  };

  /** Persist the current sandbox run as an archived draft study set in Postgres via adminSaveAiStudySetFn. */
  const handleSaveAsDraftStudySet = async () => {
    if (!activeRun || activeRun.output.type === "chat") return;
    setSavingDraft(true);
    try {
      const id = `draft-sb-${Date.now().toString(36)}`;
      const now = new Date().toISOString();
      const title = `${topic.trim() || "Sandbox Draft"} (Draft)`;
      const out = activeRun.output;
      const res = await adminSaveAiStudySetFn({
        data: {
          id,
          title,
          subject: subject.trim() || "General Studies",
          description: `Created from Admin Prompt Sandbox (${activeRun.providerLabel} · ${activeRun.modelLabel}).`,
          isArchived: true,
          data: {
            id,
            title,
            subject: subject.trim() || "General Studies",
            courseCode: "",
            description: `Sandbox draft generated ${now}`,
            sourceText,
            flashcards:
              out.type === "flashcards"
                ? out.data.map((c, i) => ({
                    id: `${id}-fc-${i}`,
                    front: c.front,
                    back: c.back,
                    topic: c.topic || topic,
                    mastery: "learning",
                    reviewCount: 0,
                  }))
                : [],
            quizzes:
              out.type === "quiz"
                ? out.data.questions.map((q, i) => ({
                    id: `${id}-q-${i}`,
                    question: q.question,
                    options: q.options,
                    correctIndex: q.correctIndex,
                    explanation: q.explanation,
                  }))
                : [],
            writtenTests:
              out.type === "written"
                ? out.data.map((w, i) => ({
                    id: `${id}-w-${i}`,
                    prompt: w.prompt,
                    modelAnswer: w.modelAnswer,
                    keyRubricPoints: w.keyRubricPoints ?? [],
                  }))
                : [],
            fillBlanks:
              out.type === "fillblanks"
                ? out.data.map((b, i) => ({
                    id: `${id}-fb-${i}`,
                    sentenceWithBlank: b.sentenceWithBlank,
                    blankAnswer: b.blankAnswer,
                    hint: b.hint ?? "",
                  }))
                : [],
            notes:
              out.type === "notes"
                ? {
                    ...out.data,
                    rawMarkdown: buildSandboxNotesMarkdown(out.data),
                  }
                : {
                    summary: "",
                    keyConcepts: [],
                    definitions: [],
                    formulasAndRules: [],
                    studyTips: [],
                  },
            sources: [
              {
                id: `${id}-src-1`,
                title: `${topic} (Excerpt)`,
                type: "paste",
                content: sourceText,
              },
            ],
            createdAt: now,
            updatedAt: now,
          },
        },
      });
      if (!res.ok) {
        toast.error(res.error?.message || "Could not save draft study set");
        return;
      }
      toast.success("Saved as archived draft study set (check Study Sets tab)");
    } catch (e) {
      toast.error(requestErrorText(e));
    } finally {
      setSavingDraft(false);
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

        {/* Loading Skeleton during live generation */}
        {loading && (
          <div className="space-y-2 rounded-3xl border border-sky-500/30 bg-sky-500/[0.04] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <Loader2 className="size-4 animate-spin" />
              Generating {mode} preview via {effectiveProviderName}…
            </div>
            <StudyPanelSkeleton
              variant={mode === "flashcards" ? "cards" : mode === "notes" ? "notes" : "quiz"}
            />
          </div>
        )}

        {/* Run History Bar with search */}
        {history.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <History className="size-3" />
                Recent Runs ({history.length})
              </p>
              {history.length > 2 && (
                <div className="relative w-44">
                  <Search className="absolute left-2 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={historyFilter}
                    onChange={(e) => setHistoryFilter(e.target.value)}
                    placeholder="Filter runs…"
                    className="h-7 pl-6 text-[11px] rounded-lg"
                  />
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {history
                .filter((r) => {
                  const q = historyFilter.trim().toLowerCase();
                  if (!q) return true;
                  return `${r.mode} ${r.providerLabel} ${r.modelLabel}`.toLowerCase().includes(q);
                })
                .map((r) => {
                  const isSelected = activeRun?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setActiveRun(r);
                        setSelectedQuizAnswers({});
                        setEditingIdx(null);
                        setEditDraft(null);
                        setVisibleLimit(6);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer",
                        isSelected
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold"
                          : "border-border bg-muted/20 text-muted-foreground hover:bg-muted dark:border-white/[0.08]",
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
        {activeRun && !loading && (
          <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/[0.04] p-5 space-y-4 animate-in fade-in duration-300 dark:bg-[#111A2E]">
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
                {(() => {
                  const total =
                    activeRun.output.type === "quiz"
                      ? activeRun.output.data.questions.length
                      : Array.isArray(activeRun.output.data)
                        ? activeRun.output.data.length
                        : 0;
                  let flagged = 0;
                  for (let idx = 0; idx < total; idx++) {
                    if (getItemIssues(activeRun.output, idx).length > 0) flagged++;
                  }
                  if (total === 0) return null;
                  return flagged > 0 ? (
                    <Badge
                      variant="outline"
                      className="border-amber-500/40 bg-amber-500/10 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                    >
                      {flagged} validation warning{flagged === 1 ? "" : "s"}
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 bg-emerald-500/10 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      Validator passed
                    </Badge>
                  );
                })()}
              </div>

              {activeRun.note && (
                <p className="order-last w-full text-[11px] text-amber-700 dark:text-amber-300">
                  {activeRun.note}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {(activeRun.output.type === "quiz" || activeRun.output.type === "fillblanks") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRevealAnswers((v) => !v)}
                    className="h-7 gap-1 px-2 text-[11px] cursor-pointer"
                  >
                    {revealAnswers ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                    {revealAnswers ? "Hide Answers" : "Reveal Answers"}
                  </Button>
                )}

                <div className="flex rounded-lg border border-border bg-background p-0.5 dark:border-white/[0.08]">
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
                    <Eye className="size-3" />{" "}
                    {activeRun.output.type === "notes" ? "Student View" : "Preview"}
                  </button>
                  {activeRun.output.type === "notes" && (
                    <button
                      type="button"
                      onClick={() => setOutputView("cards")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer",
                        outputView === "cards"
                          ? "bg-sky-600 text-white"
                          : "text-muted-foreground hover:bg-muted",
                      )}
                    >
                      <Layers className="size-3" /> Cards
                    </button>
                  )}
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

                {activeRun.output.type !== "chat" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={savingDraft}
                    onClick={() => void handleSaveAsDraftStudySet()}
                    className="h-7 gap-1 px-2 text-[11px] border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300 cursor-pointer"
                  >
                    {savingDraft ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <Save className="size-3" />
                    )}
                    Save as Draft
                  </Button>
                )}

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

            {/* Search filter for list-based outputs */}
            {outputView !== "json" &&
              (activeRun.output.type === "quiz" ||
                activeRun.output.type === "flashcards" ||
                activeRun.output.type === "written" ||
                activeRun.output.type === "fillblanks") && (
                <div className="relative max-w-xs">
                  <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={itemFilter}
                    onChange={(e) => setItemFilter(e.target.value)}
                    placeholder="Filter generated items…"
                    className="h-8 pl-8 text-xs rounded-lg bg-background"
                  />
                </div>
              )}

            {outputView === "json" ? (
              <pre className="max-h-[420px] overflow-auto rounded-2xl bg-slate-950 p-4 text-[11px] leading-relaxed text-emerald-200 font-mono">
                {JSON.stringify(activeRun.output.data, null, 2)}
              </pre>
            ) : activeRun.output.type === "quiz" ? (
              <div className="space-y-3">
                {(() => {
                  const needle = itemFilter.trim().toLowerCase();
                  const rows = activeRun.output.data.questions
                    .map((q, i) => ({ q, i }))
                    .filter(({ q }) =>
                      !needle
                        ? true
                        : `${q.question} ${q.options.join(" ")} ${q.explanation ?? ""}`
                            .toLowerCase()
                            .includes(needle),
                    );
                  const shown = rows.slice(0, visibleLimit);
                  const totalQuestions = activeRun.output.data.questions.length;
                  return (
                    <>
                      {shown.map(({ q, i }) => {
                        const picked = selectedQuizAnswers[i];
                        const issues = getItemIssues(activeRun.output, i);
                        const isEditing = editingIdx === i && editDraft;
                        return (
                          <div
                            key={i}
                            className="rounded-2xl bg-card p-4 border border-border space-y-2.5 dark:border-white/[0.08] dark:bg-[#18233B]"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline" className="font-mono text-[10px]">
                                  Q{i + 1}
                                </Badge>
                                {issues.length > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
                                  >
                                    <AlertTriangle className="mr-1 size-2.5" />
                                    {issues.join(" · ")}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-0.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="size-7 p-0"
                                  disabled={i === 0}
                                  onClick={() => handleReorderItem(i, -1)}
                                  title="Move up"
                                >
                                  <ArrowUp className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="size-7 p-0"
                                  disabled={i === totalQuestions - 1}
                                  onClick={() => handleReorderItem(i, 1)}
                                  title="Move down"
                                >
                                  <ArrowDown className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="size-7 p-0"
                                  onClick={() => startEditItem(i)}
                                  title="Edit question"
                                >
                                  <Pencil className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="size-7 p-0"
                                  onClick={() => handleDuplicateItem(i)}
                                  title="Duplicate question"
                                >
                                  <CopyPlus className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="size-7 p-0 text-rose-600 hover:text-rose-700"
                                  onClick={() => handleDeleteItem(i)}
                                  title="Delete question"
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </div>
                            </div>

                            {isEditing ? (
                              <div className="space-y-2 pt-1">
                                <Textarea
                                  rows={2}
                                  value={String(editDraft.question ?? "")}
                                  onChange={(e) =>
                                    setEditDraft({ ...editDraft, question: e.target.value })
                                  }
                                  className="text-xs"
                                />
                                <div className="grid gap-1.5 sm:grid-cols-2">
                                  {((editDraft.options as string[]) ?? []).map((opt, oi) => (
                                    <Input
                                      key={oi}
                                      value={opt}
                                      onChange={(e) => {
                                        const opts = [...((editDraft.options as string[]) ?? [])];
                                        opts[oi] = e.target.value;
                                        setEditDraft({ ...editDraft, options: opts });
                                      }}
                                      className="h-8 text-xs"
                                      placeholder={`Option ${["A", "B", "C", "D"][oi]}`}
                                    />
                                  ))}
                                </div>
                                <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
                                  <Select
                                    value={String(editDraft.correctIndex ?? 0)}
                                    onValueChange={(v) =>
                                      setEditDraft({ ...editDraft, correctIndex: Number(v) })
                                    }
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {[0, 1, 2, 3].map((oi) => (
                                        <SelectItem key={oi} value={String(oi)}>
                                          Correct: {["A", "B", "C", "D"][oi]}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  <Input
                                    value={String(editDraft.explanation ?? "")}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, explanation: e.target.value })
                                    }
                                    className="h-8 text-xs"
                                    placeholder="Explanation"
                                  />
                                </div>
                                <div className="flex justify-end gap-1.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs"
                                    onClick={() => {
                                      setEditingIdx(null);
                                      setEditDraft(null);
                                    }}
                                  >
                                    <X className="mr-1 size-3" /> Cancel
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-7 text-xs bg-sky-600 text-white"
                                    onClick={() => commitEditItem(i)}
                                  >
                                    <Check className="mr-1 size-3" /> Save
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <p className="text-xs font-bold text-foreground">
                                  {i + 1}. {q.question}
                                </p>
                                <div className="grid gap-1.5 sm:grid-cols-2">
                                  {q.options.map((opt, optIdx) => {
                                    const isCorrect = optIdx === q.correctIndex;
                                    const isPicked = picked === optIdx;
                                    const showRight = revealAnswers || picked !== undefined;
                                    return (
                                      <button
                                        key={optIdx}
                                        type="button"
                                        onClick={() =>
                                          setSelectedQuizAnswers((prev) => ({
                                            ...prev,
                                            [i]: optIdx,
                                          }))
                                        }
                                        className={cn(
                                          "rounded-xl p-2.5 text-left text-xs border transition cursor-pointer",
                                          showRight && isCorrect
                                            ? "bg-emerald-500/15 text-emerald-900 border-emerald-500/40 dark:text-emerald-200 font-semibold"
                                            : isPicked && !isCorrect
                                              ? "bg-rose-500/15 text-rose-900 border-rose-500/40 dark:text-rose-200"
                                              : "bg-muted/30 text-muted-foreground border-border hover:border-sky-400 dark:border-white/[0.08]",
                                        )}
                                      >
                                        <span className="font-mono mr-1.5 opacity-70">
                                          {["A", "B", "C", "D"][optIdx]})
                                        </span>
                                        {opt}
                                        {showRight && isCorrect && " ✓"}
                                      </button>
                                    );
                                  })}
                                </div>
                                {(revealAnswers || picked !== undefined) && (
                                  <p className="text-[11px] text-muted-foreground italic pt-0.5">
                                    <strong className="not-italic text-foreground">
                                      Explanation:
                                    </strong>{" "}
                                    {q.explanation}
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                      {rows.length > visibleLimit && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setVisibleLimit((n) => n + 6)}
                          className="w-full text-xs"
                        >
                          Show {rows.length - visibleLimit} more question(s)
                        </Button>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : activeRun.output.type === "flashcards" ? (
              (() => {
                const totalCards = activeRun.output.data.length;
                return (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {activeRun.output.data
                        .map((c, i) => ({ c, i }))
                        .filter(({ c }) => {
                          const q = itemFilter.trim().toLowerCase();
                          return !q || `${c.topic} ${c.front} ${c.back}`.toLowerCase().includes(q);
                        })
                        .slice(0, visibleLimit)
                        .map(({ c, i }) => {
                          const issues = getItemIssues(activeRun.output, i);
                          const isEditing = editingIdx === i && editDraft;
                          return (
                            <div
                              key={i}
                              className="rounded-2xl bg-card p-4 border border-border space-y-2 dark:border-white/[0.08] dark:bg-[#18233B]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Badge variant="outline" className="text-[10px]">
                                  {c.topic || `Card #${i + 1}`}
                                </Badge>
                                <div className="flex items-center gap-0.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="size-6 p-0"
                                    disabled={i === 0}
                                    onClick={() => handleReorderItem(i, -1)}
                                  >
                                    <ArrowUp className="size-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="size-6 p-0"
                                    disabled={i === totalCards - 1}
                                    onClick={() => handleReorderItem(i, 1)}
                                  >
                                    <ArrowDown className="size-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="size-6 p-0"
                                    onClick={() => startEditItem(i)}
                                  >
                                    <Pencil className="size-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="size-6 p-0"
                                    onClick={() => handleDuplicateItem(i)}
                                  >
                                    <CopyPlus className="size-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="size-6 p-0 text-rose-600"
                                    onClick={() => handleDeleteItem(i)}
                                  >
                                    <Trash2 className="size-3" />
                                  </Button>
                                </div>
                              </div>
                              {issues.length > 0 && (
                                <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                  ⚠ {issues.join(" · ")}
                                </p>
                              )}
                              {isEditing ? (
                                <div className="space-y-1.5">
                                  <Input
                                    value={String(editDraft.topic ?? "")}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, topic: e.target.value })
                                    }
                                    placeholder="Topic"
                                    className="h-7 text-xs"
                                  />
                                  <Textarea
                                    rows={2}
                                    value={String(editDraft.front ?? "")}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, front: e.target.value })
                                    }
                                    className="text-xs"
                                  />
                                  <Textarea
                                    rows={2}
                                    value={String(editDraft.back ?? "")}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, back: e.target.value })
                                    }
                                    className="text-xs"
                                  />
                                  <div className="flex justify-end gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-6 text-[11px]"
                                      onClick={() => {
                                        setEditingIdx(null);
                                        setEditDraft(null);
                                      }}
                                    >
                                      Cancel
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-6 text-[11px] bg-sky-600 text-white"
                                      onClick={() => commitEditItem(i)}
                                    >
                                      Save
                                    </Button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <p className="text-xs font-bold text-foreground">
                                    Front: {c.front}
                                  </p>
                                  <p className="text-xs text-muted-foreground border-t border-border pt-2 dark:border-white/[0.08]">
                                    Back: {c.back}
                                  </p>
                                </>
                              )}
                            </div>
                          );
                        })}
                    </div>
                    {activeRun.output.data.length > visibleLimit && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setVisibleLimit((n) => n + 6)}
                        className="w-full text-xs"
                      >
                        Show {activeRun.output.data.length - visibleLimit} more card(s)
                      </Button>
                    )}
                  </div>
                );
              })()
            ) : activeRun.output.type === "written" ? (
              <div className="space-y-3">
                {activeRun.output.data
                  .map((w, i) => ({ w, i }))
                  .filter(({ w }) => {
                    const q = itemFilter.trim().toLowerCase();
                    return !q || `${w.prompt} ${w.modelAnswer}`.toLowerCase().includes(q);
                  })
                  .map(({ w, i }) => {
                    const issues = getItemIssues(activeRun.output, i);
                    const isEditing = editingIdx === i && editDraft;
                    return (
                      <div
                        key={i}
                        className="rounded-2xl bg-card p-4 border border-border space-y-2 dark:border-white/[0.08] dark:bg-[#18233B]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              W{i + 1}
                            </Badge>
                            {issues.length > 0 && (
                              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                ⚠ {issues.join(" · ")}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="size-6 p-0"
                              onClick={() => startEditItem(i)}
                            >
                              <Pencil className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="size-6 p-0"
                              onClick={() => handleDuplicateItem(i)}
                            >
                              <CopyPlus className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="size-6 p-0 text-rose-600"
                              onClick={() => handleDeleteItem(i)}
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </div>
                        {isEditing ? (
                          <div className="space-y-2">
                            <Textarea
                              rows={2}
                              value={String(editDraft.prompt ?? "")}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, prompt: e.target.value })
                              }
                              className="text-xs"
                            />
                            <Textarea
                              rows={4}
                              value={String(editDraft.modelAnswer ?? "")}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, modelAnswer: e.target.value })
                              }
                              className="text-xs"
                            />
                            <div className="flex justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setEditingIdx(null);
                                  setEditDraft(null);
                                }}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 text-xs bg-sky-600 text-white"
                                onClick={() => commitEditItem(i)}
                              >
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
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
                          </>
                        )}
                      </div>
                    );
                  })}
              </div>
            ) : activeRun.output.type === "fillblanks" ? (
              <div className="space-y-3">
                {activeRun.output.data
                  .map((b, i) => ({ b, i }))
                  .filter(({ b }) => {
                    const q = itemFilter.trim().toLowerCase();
                    return (
                      !q || `${b.sentenceWithBlank} ${b.blankAnswer}`.toLowerCase().includes(q)
                    );
                  })
                  .map(({ b, i }) => {
                    const issues = getItemIssues(activeRun.output, i);
                    const isEditing = editingIdx === i && editDraft;
                    return (
                      <div
                        key={i}
                        className="rounded-2xl bg-card p-4 border border-border space-y-1.5 dark:border-white/[0.08] dark:bg-[#18233B]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              #{i + 1}
                            </Badge>
                            {issues.length > 0 && (
                              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                ⚠ {issues.join(" · ")}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="size-6 p-0"
                              onClick={() => startEditItem(i)}
                            >
                              <Pencil className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="size-6 p-0"
                              onClick={() => handleDuplicateItem(i)}
                            >
                              <CopyPlus className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="size-6 p-0 text-rose-600"
                              onClick={() => handleDeleteItem(i)}
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </div>
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <Textarea
                              rows={2}
                              value={String(editDraft.sentenceWithBlank ?? "")}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, sentenceWithBlank: e.target.value })
                              }
                              className="text-xs"
                            />
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              <Input
                                value={String(editDraft.blankAnswer ?? "")}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, blankAnswer: e.target.value })
                                }
                                placeholder="Blank answer"
                                className="h-7 text-xs"
                              />
                              <Input
                                value={String(editDraft.hint ?? "")}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, hint: e.target.value })
                                }
                                placeholder="Hint"
                                className="h-7 text-xs"
                              />
                            </div>
                            <div className="flex justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 text-[11px]"
                                onClick={() => {
                                  setEditingIdx(null);
                                  setEditDraft(null);
                                }}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="h-6 text-[11px] bg-sky-600 text-white"
                                onClick={() => commitEditItem(i)}
                              >
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="text-xs font-bold text-foreground">
                              {b.sentenceWithBlank}
                            </p>
                            {revealAnswers ? (
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                  Answer: {b.blankAnswer}
                                </span>
                                {b.hint && (
                                  <span className="text-muted-foreground">· Hint: {b.hint}</span>
                                )}
                              </div>
                            ) : (
                              <p className="text-[11px] text-muted-foreground italic">
                                Answer hidden (student preview mode)
                                {b.hint ? ` · Hint: ${b.hint}` : ""}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
              </div>
            ) : activeRun.output.type === "chat" ? (
              <div className="rounded-2xl bg-card p-5 border border-border space-y-2 dark:border-white/[0.08] dark:bg-[#18233B]">
                <p className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                  <Bot className="size-4" /> AI Tutor Response (Student View)
                </p>
                <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
                  <MarkdownRenderer content={activeRun.output.data.content} />
                </Suspense>
              </div>
            ) : outputView === "formatted" ? (
              <div className="rounded-2xl bg-card p-5 sm:p-7 border border-border dark:border-white/[0.08] dark:bg-[#111A2E]">
                <div className="mb-3 flex items-center justify-between border-b border-border pb-2 text-[11px] text-muted-foreground dark:border-white/[0.08]">
                  <span className="font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    Exact Student Textbook Preview
                  </span>
                  <span>Rendered with MarkdownRenderer &amp; KaTeX</span>
                </div>
                <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
                  <MarkdownRenderer content={buildSandboxNotesMarkdown(activeRun.output.data)} />
                </Suspense>
              </div>
            ) : (
              <div className="rounded-2xl bg-card p-5 border border-border space-y-4 text-xs dark:border-white/[0.08] dark:bg-[#18233B]">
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
