import {
  AlertTriangle,
  BookmarkCheck,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  GitCompare,
  GraduationCap,
  HelpCircle,
  Highlighter,
  Layers,
  Lightbulb,
  ListChecks,
  Printer,
  RotateCcw,
  Search,
  Sigma,
  Sparkles,
  Target,
  Workflow,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import type {
  NoteClassificationTable,
  NoteCommonConfusion,
  NoteProcessWorkflow,
  StudySet,
  StudySetNotes,
} from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { HighlightToAskPopover } from "./HighlightToAskPopover";
import { MarkdownRenderer, renderKatex } from "./MarkdownRenderer";
import type {
  HighlightActionType,
  PastedSourceNote,
  SavedNoteSnippet,
  SmartNotesEnhanceOptions,
  SmartNotesSectionState,
} from "./workspace-types";

export interface SmartNotesProps {
  activeStudySet: StudySet | null;
  pastedNote: PastedSourceNote | null;
  customNotes: StudySetNotes | null;
  savedSnippets: SavedNoteSnippet[];
  sectionState: SmartNotesSectionState;
  isGenerating: boolean;
  errorBanner: string | null;
  onToggleSection: (section: keyof SmartNotesSectionState) => void;
  onSetAllSections: (expanded: boolean) => void;
  onRegenerateNotes: (options?: SmartNotesEnhanceOptions) => void;
  onRemoveSnippet: (snippetId: string) => void;
  onAskTutorAboutSection: (sectionPrompt: string) => void;
  onAddFlashcard?: (card: { front: string; back: string; topic?: string }) => void;
  onQuickQuiz?: (snippet: string) => void;
  onHighlightAction: (action: HighlightActionType, selectedText: string) => void;
  onOpenPasteNotes: () => void;
}

const conceptMasteryMemory = new Map<string, Record<string, boolean>>();
const masterySyncTimers = new Map<string, number>();

export function hydrateSmartNotesMasteryFromServer(userState: Record<string, unknown> | undefined) {
  if (typeof window === "undefined" || !userState) return;
  for (const [k, v] of Object.entries(userState)) {
    if (k.startsWith("smart_notes_mastery:") && v && typeof v === "object") {
      conceptMasteryMemory.set(
        k.slice("smart_notes_mastery:".length),
        v as Record<string, boolean>,
      );
    }
  }
}

function loadConceptMastery(storageId: string): Record<string, boolean> {
  return conceptMasteryMemory.get(storageId) ?? {};
}

function saveConceptMastery(storageId: string, map: Record<string, boolean>) {
  if (typeof window === "undefined") return;
  conceptMasteryMemory.set(storageId, map);
  window.clearTimeout(masterySyncTimers.get(storageId));
  const timer = window.setTimeout(() => {
    void import("@/lib/api/ai-study-db.functions")
      .then(({ setUserStateFn }) =>
        setUserStateFn({ data: { key: `smart_notes_mastery:${storageId}`, value: map } }),
      )
      .catch(() => {});
  }, 400);
  masterySyncTimers.set(storageId, timer);
}

function parsePastedNotesFallback(note: PastedSourceNote): StudySetNotes {
  const lines = note.content
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const summary = lines.slice(0, 3).join(" ").slice(0, 420);
  const formulaLines = lines.filter(
    (l) =>
      l.toLowerCase().includes("formula") ||
      /[=^*/]/.test(l) ||
      l.includes("\\(") ||
      l.includes("$"),
  );
  const trapLines = lines.filter(
    (l) =>
      l.toLowerCase().includes("trap") ||
      l.toLowerCase().includes("mistake") ||
      l.toLowerCase().includes("warning") ||
      l.toLowerCase().includes("caution") ||
      l.toLowerCase().includes("always check"),
  );
  const definitionLines = lines.filter(
    (l) =>
      l.includes(":") &&
      !l.toLowerCase().startsWith("formula") &&
      !l.toLowerCase().startsWith("exam trap") &&
      l.split(":")[0].length < 48,
  );
  const conceptLines = lines.filter(
    (l) => !trapLines.includes(l) && !formulaLines.includes(l) && l.length > 20,
  );

  return {
    summary,
    keyConcepts: conceptLines.slice(0, 8).map((line, i) => ({
      unit: `Point ${i + 1}`,
      concept: line.includes(":")
        ? line.split(":")[0].replace(/^[-*\d.]+\s*/, "")
        : `Concept Point ${i + 1}`,
      explanation: line.includes(":") ? line.split(":").slice(1).join(":").trim() : line,
    })),
    definitions: definitionLines.slice(0, 8).map((line) => ({
      term: line
        .split(":")[0]
        .replace(/^[-*\d.]+\s*/, "")
        .trim(),
      definition: line.split(":").slice(1).join(":").trim(),
      highYield: true,
    })),
    formulasAndRules: formulaLines.slice(0, 6).map((line, i) => ({
      title: line.includes(":") ? line.split(":")[0].trim() : `Key Relation ${i + 1}`,
      formula: line.includes(":") ? line.split(":").slice(1).join(":").trim() : line,
      explanation: "Extracted directly from your loaded notes.",
    })),
    studyTips: trapLines.length
      ? trapLines
      : [
          "Verify definitions, sign conventions, and boundary conditions when answering exam questions.",
        ],
  };
}

function buildExportMarkdown(
  title: string,
  notes: StudySetNotes,
  comparisons: NoteClassificationTable[],
  workflows: NoteProcessWorkflow[],
  confusions: NoteCommonConfusion[],
  savedSnippets: SavedNoteSnippet[],
): string {
  const parts: string[] = [];
  parts.push(`# ${title} — Smart Study Notes\n`);
  if (notes.summary) {
    parts.push(`## Executive Summary\n\n${notes.summary}\n`);
  }

  if (notes.learningObjectives?.length) {
    parts.push(`## Learning Objectives\n`);
    notes.learningObjectives.forEach((obj) => parts.push(`- ${obj}`));
    parts.push("");
  }

  if (notes.keyConcepts.length > 0) {
    parts.push(`## Core Concepts\n`);
    notes.keyConcepts.forEach((c, idx) => {
      parts.push(`### ${idx + 1}. ${c.concept}`);
      if (c.definition) parts.push(`**Definition:** ${c.definition}`);
      parts.push(c.explanation);
      if (c.whyItMatters) parts.push(`- **Why it matters:** ${c.whyItMatters}`);
      if (c.tradeoffs) parts.push(`- **Trade-offs:** ${c.tradeoffs}`);
      if (c.example) parts.push(`- **Example:**\n${c.example}`);
      if (c.workedExample && typeof c.workedExample === "object") {
        parts.push(
          `- **Worked Problem:** ${c.workedExample.problemStatement}\n${c.workedExample.stepByStepSolution}`,
        );
      }
      if (c.examTip) parts.push(`- **Exam Tip:** ${c.examTip}`);
      parts.push("");
    });
  }

  if (comparisons.length > 0) {
    parts.push(`## Comparative Analysis\n`);
    comparisons.forEach((t) => {
      parts.push(`### ${t.title}`);
      parts.push(`| ${t.headers.join(" | ")} |`);
      parts.push(`| ${t.headers.map(() => "---").join(" | ")} |`);
      t.rows.forEach((r) => parts.push(`| ${r.join(" | ")} |`));
      parts.push("");
    });
  }

  if (workflows.length > 0) {
    parts.push(`## Step-by-Step Protocols\n`);
    workflows.forEach((w) => {
      parts.push(`### ${w.processName}\n*${w.objective}*`);
      w.steps.forEach((s) => parts.push(`${s.stepNumber}. **${s.title}:** ${s.description}`));
      parts.push("");
    });
  }

  if (notes.definitions.length > 0 || notes.formulasAndRules.length > 0) {
    parts.push(`## Key Definitions & Formulas\n`);
    notes.formulasAndRules.forEach((f) => {
      parts.push(`### ${f.title}\n$$\n${f.formula}\n$$\n${f.explanation}`);
      if (f.validityConditions) parts.push(`- **Validity:** ${f.validityConditions}`);
    });
    notes.definitions.forEach((d) => {
      parts.push(`- **${d.term}:** ${d.definition}`);
    });
    parts.push("");
  }

  if (notes.clarifyingExamples?.length) {
    parts.push(`## Worked Exam Scenarios\n`);
    notes.clarifyingExamples.forEach((ex) => {
      parts.push(`### ${ex.title}\n**Scenario:** ${ex.scenario}\n\n${ex.analysis}`);
      if (ex.examinerTrap) parts.push(`\n**Examiner Trap:** ${ex.examinerTrap}`);
      parts.push("");
    });
  }

  parts.push(`## Exam Traps & High-Yield Tips\n`);
  confusions.forEach((c) => {
    parts.push(
      `- **${c.conceptA} vs. ${c.conceptB}:** ${c.keyDistinction} (*Rule:* ${c.mnemonicOrRule})`,
    );
  });
  notes.examFocusedKnowledge?.topExamMistakes?.forEach((m) => {
    parts.push(`- **Exam Trap:** ${m}`);
  });
  notes.studyTips?.forEach((tip) => {
    parts.push(`- ${tip}`);
  });

  if (savedSnippets.length > 0) {
    parts.push(`\n## Saved from AI Tutor\n`);
    savedSnippets.forEach((s) => {
      parts.push(`### ${s.title}\n${s.content}\n`);
    });
  }

  return parts.join("\n");
}

function stripOuterMath(tex: string): string {
  return tex
    .trim()
    .replace(/^\$\$?/, "")
    .replace(/\$\$?$/, "")
    .trim();
}

export function SmartNotes({
  activeStudySet,
  pastedNote,
  customNotes,
  savedSnippets,
  sectionState,
  isGenerating,
  errorBanner,
  onToggleSection,
  onSetAllSections,
  onRegenerateNotes,
  onRemoveSnippet,
  onAskTutorAboutSection,
  onAddFlashcard,
  onQuickQuiz,
  onHighlightAction,
  onOpenPasteNotes,
}: SmartNotesProps) {
  const readingContainerRef = useRef<HTMLDivElement>(null);

  const storageId = activeStudySet?.id || pastedNote?.id || "session-notes";

  // Interactive learning & UI state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [recallMode, setRecallMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [expandedWorkedIds, setExpandedWorkedIds] = useState<Record<string, boolean>>({});
  const [highlightKeyPoints, setHighlightKeyPoints] = useState(false);
  const [comfortSize, setComfortSize] = useState<"compact" | "comfortable">("comfortable");
  const [isEnhanceOpen, setIsEnhanceOpen] = useState(false);
  const [customEnhanceGoal, setCustomEnhanceGoal] = useState("");
  const [copiedFormulaKey, setCopiedFormulaKey] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [masteredMap, setMasteredMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setMasteredMap(loadConceptMastery(storageId));
    setSelectedTopic("all");
    setSearchQuery("");
    setRevealedIds({});
  }, [storageId]);

  const notes: StudySetNotes | null = useMemo(() => {
    const raw =
      customNotes ??
      activeStudySet?.notes ??
      (pastedNote ? parsePastedNotesFallback(pastedNote) : null);
    if (!raw || typeof raw !== "object") return null;
    return {
      ...raw,
      summary: typeof raw.summary === "string" ? raw.summary : "",
      keyConcepts: Array.isArray(raw.keyConcepts) ? raw.keyConcepts : [],
      definitions: Array.isArray(raw.definitions) ? raw.definitions : [],
      formulasAndRules: Array.isArray(raw.formulasAndRules) ? raw.formulasAndRules : [],
      studyTips: Array.isArray(raw.studyTips) ? raw.studyTips : [],
      learningObjectives: Array.isArray(raw.learningObjectives) ? raw.learningObjectives : [],
      classificationsAndCategories: Array.isArray(raw.classificationsAndCategories)
        ? raw.classificationsAndCategories
        : [],
      processesAndWorkflows: Array.isArray(raw.processesAndWorkflows)
        ? raw.processesAndWorkflows
        : [],
      clarifyingExamples: Array.isArray(raw.clarifyingExamples) ? raw.clarifyingExamples : [],
      commonConfusions: Array.isArray(raw.commonConfusions) ? raw.commonConfusions : [],
    };
  }, [customNotes, activeStudySet, pastedNote]);

  const activeTitle = activeStudySet?.title || pastedNote?.title || "Smart Study Notes";
  const courseCode = activeStudySet?.courseCode;
  const subjectLabel = activeStudySet?.subject || pastedNote?.subject || "University Curriculum";

  // Merge rich fallback data from overview & cheatSheet if fields on `notes` are sparse
  const learningObjectives = useMemo(() => {
    if (notes?.learningObjectives?.length) return notes.learningObjectives;
    if (activeStudySet?.overview?.learningObjectives?.length) {
      return activeStudySet.overview.learningObjectives;
    }
    return [];
  }, [notes?.learningObjectives, activeStudySet?.overview?.learningObjectives]);

  const comparisonTables: NoteClassificationTable[] = useMemo(() => {
    if (notes?.classificationsAndCategories?.length) return notes.classificationsAndCategories;
    if (activeStudySet?.cheatSheet?.comparisonsTable?.length) {
      return [
        {
          title: "Concept Comparison Matrix",
          description: "Key technical differences and exam distinctions.",
          headers: ["Concept", "Operational Meaning", "Crucial Distinction", "Exam Context"],
          rows: activeStudySet.cheatSheet.comparisonsTable.map((r) => [
            r.concept,
            r.meaning,
            r.keyDifference,
            r.example || "Core Distinction",
          ]),
        },
      ];
    }
    return [];
  }, [notes?.classificationsAndCategories, activeStudySet?.cheatSheet?.comparisonsTable]);

  const workflows: NoteProcessWorkflow[] = useMemo(() => {
    if (notes?.processesAndWorkflows?.length) return notes.processesAndWorkflows;
    if (activeStudySet?.cheatSheet?.processesAndWorkflows?.length) {
      return activeStudySet.cheatSheet.processesAndWorkflows.map((p) => ({
        processName: p.title,
        objective: p.summary,
        steps: p.steps.map((step, i) => ({
          stepNumber: i + 1,
          title: `Step ${i + 1}`,
          description: step,
        })),
      }));
    }
    return [];
  }, [notes?.processesAndWorkflows, activeStudySet?.cheatSheet?.processesAndWorkflows]);

  const confusionsList: NoteCommonConfusion[] = useMemo(() => {
    if (notes?.commonConfusions?.length) return notes.commonConfusions;
    if (activeStudySet?.cheatSheet?.commonMistakes?.length) {
      return activeStudySet.cheatSheet.commonMistakes.map((m) => ({
        conceptA: "Common Misconception",
        conceptB: "Correct Principle",
        keyDistinction: `${m.misconception} — ${m.correctUnderstanding}`,
        mnemonicOrRule: "Verify formal conditions before answering.",
      }));
    }
    return [];
  }, [notes?.commonConfusions, activeStudySet?.cheatSheet?.commonMistakes]);

  const examCheckpoints = useMemo(() => {
    if (!notes) return [];
    const items: Array<{ label: string; detail: string; kind: "mistake" | "tip" | "trigger" }> = [];
    notes.examFocusedKnowledge?.topExamMistakes?.forEach((m, i) => {
      items.push({ label: `High-Risk Pitfall ${i + 1}`, detail: m, kind: "mistake" });
    });
    notes.formulasAndRules.forEach((f) => {
      if (f.examTrick) {
        items.push({ label: `Rule Tip (${f.title})`, detail: f.examTrick, kind: "trigger" });
      }
    });
    notes.studyTips?.forEach((tip, i) => {
      items.push({ label: `Exam Strategy ${i + 1}`, detail: tip, kind: "tip" });
    });
    return items;
  }, [notes]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  // Extract topic filter tags from concepts & definitions
  const topicOptions = useMemo(() => {
    if (!notes) return [];
    const tags = new Set<string>();
    notes.keyConcepts.forEach((c) => {
      if (c.unit) tags.add(c.unit);
    });
    return Array.from(tags);
  }, [notes]);

  const filteredConcepts = useMemo(() => {
    if (!notes) return [];
    return notes.keyConcepts.filter((c, idx) => {
      if (selectedTopic === "needs-review" && masteredMap[`concept-${idx}`]) return false;
      if (selectedTopic !== "all" && selectedTopic !== "needs-review" && c.unit !== selectedTopic) {
        return false;
      }
      if (!normalizedSearch) return true;
      const haystack = [
        c.concept,
        c.definition,
        c.explanation,
        c.whyItMatters,
        c.example,
        c.tradeoffs,
        c.examTip,
        c.takeaway,
        ...(c.relatedConcepts || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [notes, selectedTopic, masteredMap, normalizedSearch]);

  const filteredFormulas = useMemo(() => {
    if (!notes) return [];
    if (!normalizedSearch) return notes.formulasAndRules;
    return notes.formulasAndRules.filter((f) =>
      `${f.title} ${f.formula} ${f.explanation} ${f.examTrick || ""}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [notes, normalizedSearch]);

  const filteredDefinitions = useMemo(() => {
    if (!notes) return [];
    if (!normalizedSearch) return notes.definitions;
    return notes.definitions.filter((d) =>
      `${d.term} ${d.definition} ${d.academicContext || ""}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [notes, normalizedSearch]);

  const filteredComparisons = useMemo(() => {
    if (!normalizedSearch) return comparisonTables;
    return comparisonTables.filter((t) =>
      `${t.title} ${t.description || ""} ${t.headers.join(" ")} ${t.rows.flat().join(" ")}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [comparisonTables, normalizedSearch]);

  const filteredWorkflows = useMemo(() => {
    if (!normalizedSearch) return workflows;
    return workflows.filter((w) =>
      `${w.processName} ${w.objective} ${w.steps.map((s) => `${s.title} ${s.description}`).join(" ")}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [workflows, normalizedSearch]);

  const filteredScenarios = useMemo(() => {
    const list = notes?.clarifyingExamples || [];
    if (!normalizedSearch) return list;
    return list.filter((s) =>
      `${s.title} ${s.conceptIllustrated} ${s.scenario} ${s.analysis} ${s.examinerTrap || ""}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [notes?.clarifyingExamples, normalizedSearch]);

  const filteredConfusions = useMemo(() => {
    if (!normalizedSearch) return confusionsList;
    return confusionsList.filter((c) =>
      `${c.conceptA} ${c.conceptB} ${c.keyDistinction} ${c.mnemonicOrRule}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [confusionsList, normalizedSearch]);

  const filteredCheckpoints = useMemo(() => {
    if (!normalizedSearch) return examCheckpoints;
    return examCheckpoints.filter((item) =>
      `${item.label} ${item.detail}`.toLowerCase().includes(normalizedSearch),
    );
  }, [examCheckpoints, normalizedSearch]);

  const readMetrics = useMemo(() => {
    const md = notes
      ? buildExportMarkdown(
          activeTitle,
          notes,
          comparisonTables,
          workflows,
          confusionsList,
          savedSnippets,
        )
      : savedSnippets.map((s) => s.content).join(" ");
    const words = md.trim() ? md.trim().split(/\s+/).length : 0;
    const mins = Math.max(1, Math.ceil(words / 180));
    return { words, mins };
  }, [notes, activeTitle, comparisonTables, workflows, confusionsList, savedSnippets]);

  const totalConcepts = notes?.keyConcepts.length ?? 0;
  const masteredCount = useMemo(() => {
    if (!notes) return 0;
    return notes.keyConcepts.filter((_, idx) => masteredMap[`concept-${idx}`]).length;
  }, [notes, masteredMap]);
  const masteryPct = totalConcepts > 0 ? Math.round((masteredCount / totalConcepts) * 100) : 0;

  const toggleMastered = (conceptKey: string) => {
    setMasteredMap((prev) => {
      const next = { ...prev, [conceptKey]: !prev[conceptKey] };
      saveConceptMastery(storageId, next);
      return next;
    });
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleWorkedSolution = (id: string) => {
    setExpandedWorkedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isVisible = (id: string) => !recallMode || Boolean(revealedIds[id]);

  const handleCopyFormula = (tex: string, key: string) => {
    navigator.clipboard.writeText(tex);
    setCopiedFormulaKey(key);
    toast.success("Copied LaTeX formula");
    setTimeout(() => setCopiedFormulaKey(null), 1800);
  };

  const handleCopyAllMarkdown = () => {
    if (!notes && savedSnippets.length === 0) return;
    const safeNotes: StudySetNotes = notes ?? {
      summary: "",
      keyConcepts: [],
      definitions: [],
      formulasAndRules: [],
      studyTips: [],
    };
    const md = buildExportMarkdown(
      activeTitle,
      safeNotes,
      comparisonTables,
      workflows,
      confusionsList,
      savedSnippets,
    );
    navigator.clipboard.writeText(md);
    setCopiedAll(true);
    toast.success("Copied full Smart Notes markdown");
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleExportMarkdown = () => {
    if (!notes && savedSnippets.length === 0) return;
    const safeNotes: StudySetNotes = notes ?? {
      summary: "",
      keyConcepts: [],
      definitions: [],
      formulasAndRules: [],
      studyTips: [],
    };
    const md = buildExportMarkdown(
      activeTitle,
      safeNotes,
      comparisonTables,
      workflows,
      confusionsList,
      savedSnippets,
    );
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeTitle.replace(/[^a-z0-9]+/gi, "_")}_Smart_Notes.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Exported Smart Notes (.md)");
  };

  const handlePrintPdf = () => {
    onSetAllSections(true);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleCreateCard = (card: { front: string; back: string; topic?: string }) => {
    if (onAddFlashcard) {
      onAddFlashcard(card);
    } else {
      onHighlightAction("flashcard", `${card.front}\n\n${card.back}`);
    }
  };

  const jumpToSection = (sectionKey: keyof SmartNotesSectionState, domId: string) => {
    if (!sectionState[sectionKey]) {
      onToggleSection(sectionKey);
    }
    setTimeout(() => {
      document.getElementById(domId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  if (!notes && savedSnippets.length === 0 && !isGenerating) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center shadow-xs">
        <span className="mb-3 grid size-11 place-items-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
          <FileText className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-semibold text-foreground">No Smart Notes loaded yet</p>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Select a course chapter in the sidebar, paste lecture notes, or save an AI Tutor takeaway
          to build interactive study notes.
        </p>
        <button
          type="button"
          onClick={onOpenPasteNotes}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 transition hover:brightness-110 focus-visible:rounded-xl"
        >
          <FileText className="size-3.5" aria-hidden />
          <span>Paste Lecture Notes</span>
        </button>
      </div>
    );
  }

  const allExpanded =
    sectionState.overviewOutcomes &&
    sectionState.coreConcepts &&
    sectionState.comparisons &&
    sectionState.workflows &&
    sectionState.definitionsFormulas &&
    sectionState.scenarios &&
    sectionState.examTraps;

  const outlineItems: Array<{
    key: keyof SmartNotesSectionState;
    domId: string;
    label: string;
    count?: number;
    icon: React.ElementType;
    show: boolean;
  }> = [
    {
      key: "overviewOutcomes",
      domId: "sn-overview",
      label: "Overview",
      icon: Target,
      show: Boolean(notes?.summary || learningObjectives.length > 0),
    },
    {
      key: "coreConcepts",
      domId: "sn-concepts",
      label: "Concepts",
      count: filteredConcepts.length,
      icon: BookOpen,
      show: Boolean(notes && notes.keyConcepts.length > 0),
    },
    {
      key: "comparisons",
      domId: "sn-comparisons",
      label: "Compare",
      count: filteredComparisons.length,
      icon: GitCompare,
      show: comparisonTables.length > 0,
    },
    {
      key: "workflows",
      domId: "sn-workflows",
      label: "Algorithms",
      count: filteredWorkflows.length,
      icon: Workflow,
      show: workflows.length > 0,
    },
    {
      key: "definitionsFormulas",
      domId: "sn-formulas",
      label: "Formulas & Terms",
      count: filteredFormulas.length + filteredDefinitions.length,
      icon: Sigma,
      show: Boolean(notes && (notes.formulasAndRules.length > 0 || notes.definitions.length > 0)),
    },
    {
      key: "scenarios",
      domId: "sn-scenarios",
      label: "Worked Cases",
      count: filteredScenarios.length,
      icon: Lightbulb,
      show: Boolean(notes?.clarifyingExamples?.length),
    },
    {
      key: "examTraps",
      domId: "sn-traps",
      label: "Exam Traps",
      count: filteredConfusions.length + filteredCheckpoints.length,
      icon: AlertTriangle,
      show: confusionsList.length > 0 || examCheckpoints.length > 0,
    },
    {
      key: "savedSnippets",
      domId: "sn-saved",
      label: "Saved",
      count: savedSnippets.length,
      icon: BookmarkCheck,
      show: savedSnippets.length > 0,
    },
  ];

  const isCompactText = comfortSize === "compact";

  return (
    <div ref={readingContainerRef} className="relative min-w-0 space-y-4 pb-8">
      <HighlightToAskPopover containerRef={readingContainerRef} onAction={onHighlightAction} />

      {/* 1. Editorial Document Hero Card (Full Title, Telemetry & Mastery Meter) */}
      <header className="rounded-2xl border border-border bg-card p-4 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {courseCode && (
              <span className="inline-flex items-center rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                {courseCode}
              </span>
            )}
            <span className="inline-flex items-center rounded-full border border-slate-500/20 bg-slate-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {subjectLabel}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <GraduationCap className="size-3" aria-hidden />
              <span>{pastedNote && !activeStudySet ? "Custom Notes" : "Exit Exam Ready"}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              <span>{readMetrics.mins} min read</span>
            </span>
            <span aria-hidden>·</span>
            <span>{readMetrics.words.toLocaleString()} words</span>
          </div>
        </div>

        <h1 className="mt-3 font-serif text-xl sm:text-2xl font-bold tracking-tight text-foreground leading-snug">
          {activeTitle}
        </h1>

        {activeStudySet?.description && (
          <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {activeStudySet.description}
          </p>
        )}

        {/* Concept Mastery Progress Strip */}
        {totalConcepts > 0 && (
          <div className="mt-4 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <CheckCircle2
                  className={cn(
                    "size-3.5",
                    masteryPct === 100
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-sky-600 dark:text-sky-400",
                  )}
                  aria-hidden
                />
                <span>Notes Mastery</span>
              </span>
              <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {masteredCount} of {totalConcepts} concepts understood ({masteryPct}%)
              </span>
            </div>
            <Progress
              value={masteryPct}
              aria-label="Smart notes concept mastery"
              className="h-1.5 bg-sky-500/15 [&>div]:bg-gradient-to-r [&>div]:from-sky-500 [&>div]:to-emerald-500"
            />
          </div>
        )}
      </header>

      {/* 2. Smart Control Studio (Clean Hierarchy, Mobile-Friendly) */}
      <div className="rounded-2xl border border-border bg-card p-3 sm:px-4 sm:py-3 shadow-xs space-y-2.5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Primary AI CTA + Recall Mode */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(activeStudySet || pastedNote) && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => setIsEnhanceOpen((v) => !v)}
                aria-expanded={isEnhanceOpen}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 transition hover:brightness-110 disabled:opacity-50 focus-visible:rounded-xl"
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span>{isGenerating ? "Enhancing..." : "AI Enhance"}</span>
                <ChevronDown
                  className={cn("size-3.5 transition-transform", isEnhanceOpen && "rotate-180")}
                  aria-hidden
                />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setRecallMode((v) => !v);
                setRevealedIds({});
              }}
              aria-pressed={recallMode}
              title="Hide definitions, formulas, and answers to quiz yourself while reading"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:rounded-xl",
                recallMode
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  : "border-border bg-muted/40 text-slate-700 hover:bg-muted dark:text-slate-200",
              )}
            >
              {recallMode ? (
                <EyeOff className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden />
              ) : (
                <Eye className="size-3.5 text-slate-500 dark:text-slate-400" aria-hidden />
              )}
              <span>{recallMode ? "Recall Mode ON" : "Recall Mode"}</span>
            </button>
          </div>

          {/* Right: Find, Highlights, Density, Collapse & Export Utilities */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery("");
              }}
              aria-pressed={searchOpen}
              aria-label="Find in notes"
              title="Find in notes"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:rounded-xl",
                searchOpen || searchQuery
                  ? "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  : "border-border bg-muted/40 text-slate-700 hover:bg-muted dark:text-slate-200",
              )}
            >
              <Search className="size-3.5" aria-hidden />
              <span className="hidden md:inline">Find</span>
            </button>

            <button
              type="button"
              onClick={() => setHighlightKeyPoints((v) => !v)}
              aria-pressed={highlightKeyPoints}
              aria-label="Highlight key points"
              title="Highlight bold exam keywords"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:rounded-xl",
                highlightKeyPoints
                  ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  : "border-border bg-muted/40 text-slate-700 hover:bg-muted dark:text-slate-200",
              )}
            >
              <Highlighter className="size-3.5" aria-hidden />
              <span className="hidden md:inline">Highlights</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setComfortSize((s) => (s === "comfortable" ? "compact" : "comfortable"))
              }
              aria-label={
                comfortSize === "comfortable"
                  ? "Switch to compact text"
                  : "Switch to comfortable text"
              }
              title={
                comfortSize === "comfortable"
                  ? "Switch to compact density"
                  : "Switch to comfortable reading"
              }
              className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-300"
            >
              <span>{comfortSize === "comfortable" ? "A+" : "A−"}</span>
            </button>

            <button
              type="button"
              onClick={() => onSetAllSections(!allExpanded)}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-muted focus-visible:rounded-xl dark:text-slate-200"
            >
              <span>{allExpanded ? "Collapse" : "Expand"}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyAllMarkdown}
              title="Copy full notes as Markdown"
              aria-label="Copy notes markdown"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-300"
            >
              {copiedAll ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden />
              ) : (
                <Copy className="size-3.5" aria-hidden />
              )}
              <span className="hidden md:inline">{copiedAll ? "Copied" : "Copy"}</span>
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              title="Download Markdown (.md)"
              aria-label="Export Markdown"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-300"
            >
              <Download className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden />
              <span className="hidden sm:inline">.md</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              title="Print or save PDF"
              aria-label="Print PDF"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-200"
            >
              <Printer className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">PDF</span>
            </button>
          </div>
        </div>

        {/* Inline AI Enhancement Studio Drawer */}
        {isEnhanceOpen && (
          <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">Enhance Smart Notes with AI</p>
              <button
                type="button"
                onClick={() => setIsEnhanceOpen(false)}
                aria-label="Close AI enhance options"
                className="rounded-md p-1 text-slate-500 hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  {
                    label: "Exam Deep Dive",
                    opts: { depth: "detailed", focus: "exam-focused" },
                  },
                  {
                    label: "More Worked Examples",
                    opts: {
                      depth: "deep-learning",
                      focus: "practical",
                      customInstruction:
                        "Add detailed step-by-step worked exam problems and concrete examples for every concept.",
                    },
                  },
                  {
                    label: "2-Min Cram Sheet",
                    opts: { depth: "concise", focus: "quick-revision" },
                  },
                  {
                    label: "Intuition First",
                    opts: { depth: "standard", focus: "conceptual" },
                  },
                  {
                    label: "አማርኛ + English",
                    opts: { depth: "detailed", focus: "exam-focused", language: "am" },
                  },
                ] as Array<{ label: string; opts: SmartNotesEnhanceOptions }>
              ).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setIsEnhanceOpen(false);
                    onRegenerateNotes(preset.opts);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/25 bg-card px-2.5 py-1 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-500/10 disabled:opacity-50 dark:text-sky-300"
                >
                  <Sparkles className="size-3" aria-hidden />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customEnhanceGoal.trim() || isGenerating) return;
                const goal = customEnhanceGoal.trim();
                setCustomEnhanceGoal("");
                setIsEnhanceOpen(false);
                onRegenerateNotes({
                  depth: "detailed",
                  focus: "exam-focused",
                  customInstruction: goal,
                });
              }}
              className="flex items-center gap-2"
            >
              <input
                id="smart-notes-custom-goal"
                name="smartNotesCustomGoal"
                type="text"
                value={customEnhanceGoal}
                onChange={(e) => setCustomEnhanceGoal(e.target.value)}
                placeholder="Optional: tell AI what to expand (e.g., BCNF proofs, SQL triggers)..."
                className="h-8 flex-1 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-slate-500 focus:border-sky-500 focus:outline-none dark:placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!customEnhanceGoal.trim() || isGenerating}
                className="h-8 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:opacity-40"
              >
                Apply
              </button>
            </form>
          </div>
        )}

        {/* Inline Search & Topic Filter */}
        {searchOpen && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
              aria-hidden
            />
            <input
              id="smart-notes-search"
              name="smartNotesSearch"
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search concepts, formulas, SQL, definitions, or exam traps..."
              aria-label="Search within Smart Notes"
              className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-8 text-xs sm:text-sm text-foreground placeholder:text-slate-500 focus:border-sky-500 focus:outline-none dark:placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear note search"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Quick Section Jump Rail */}
        <div className="relative flex items-center gap-1.5 overflow-x-auto pt-0.5 pr-6 scrollbar-none">
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
            <Compass className="size-3" aria-hidden />
            <span className="hidden sm:inline">Jump:</span>
          </span>
          {outlineItems
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.domId}
                  type="button"
                  onClick={() => jumpToSection(item.key, item.domId)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-sky-500/35 hover:bg-sky-500/10 hover:text-sky-700 focus-visible:rounded-full dark:text-slate-200 dark:hover:text-sky-300"
                >
                  <Icon className="size-3 text-sky-600 dark:text-sky-400" aria-hidden />
                  <span>{item.label}</span>
                  {item.count !== undefined && item.count > 0 && (
                    <span className="tabular-nums text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* Recall Mode Active Banner */}
      {recallMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300 print:hidden">
          <div className="flex items-center gap-2">
            <EyeOff className="size-4 shrink-0" aria-hidden />
            <span>
              <strong>Active Recall Mode is ON:</strong> Definitions, formulas, and solutions are
              masked. Click any hidden card to test your recall!
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setRecallMode(false);
              setRevealedIds({});
            }}
            className="font-semibold underline underline-offset-2 hover:opacity-80"
          >
            Show all
          </button>
        </div>
      )}

      {/* Skeleton Loader */}
      {isGenerating && (
        <div
          role="status"
          aria-busy="true"
          aria-label="Generating structured notes"
          className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs"
        >
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
            Enhancing Smart Notes with worked examples, comparison matrices & exam traps...
          </p>
          <div className="space-y-2.5 motion-safe:animate-pulse">
            <div className="h-4 w-1/3 rounded-lg bg-muted" />
            <div className="h-3.5 w-full rounded-lg bg-muted/70" />
            <div className="h-3.5 w-4/5 rounded-lg bg-muted/70" />
          </div>
        </div>
      )}

      {/* Error Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-400"
        >
          <span className="font-medium">{errorBanner}</span>
          <button
            type="button"
            onClick={() => onRegenerateNotes()}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 focus-visible:rounded-lg"
          >
            <RotateCcw className="size-3" aria-hidden />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* 3. Executive Overview & Learning Outcomes */}
      {(notes?.summary || learningObjectives.length > 0) && (
        <section
          id="sn-overview"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <button
            type="button"
            onClick={() => onToggleSection("overviewOutcomes")}
            aria-expanded={sectionState.overviewOutcomes}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:rounded-2xl"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
                <Target className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Executive Overview & Outcomes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Core syllabus synthesis
                  {learningObjectives.length > 0
                    ? ` · ${learningObjectives.length} learning outcomes`
                    : ""}
                </p>
              </div>
            </div>
            {sectionState.overviewOutcomes ? (
              <ChevronDown className="size-4 text-slate-500 dark:text-slate-400" />
            ) : (
              <ChevronRight className="size-4 text-slate-500 dark:text-slate-400" />
            )}
          </button>

          {sectionState.overviewOutcomes && (
            <div className="space-y-4 border-t border-border/70 p-5">
              {notes?.summary && (
                <div className="text-slate-700 dark:text-slate-200">
                  <MarkdownRenderer
                    content={notes.summary}
                    hideAnswers
                    highlightKeyPoints={highlightKeyPoints}
                    compact={isCompactText}
                  />
                </div>
              )}

              {learningObjectives.length > 0 && (
                <div className="rounded-xl border border-border/70 bg-muted/35 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ListChecks className="size-4 text-sky-600 dark:text-sky-400" aria-hidden />
                    <span>By the end of these notes, you should be able to:</span>
                  </div>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {learningObjectives.map((obj, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-lg border border-border/60 bg-card px-3 py-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200"
                      >
                        <span className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-[10px] font-bold tabular-nums text-sky-700 dark:text-sky-300">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <MarkdownRenderer content={obj} compact />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {notes?.examFocusedKnowledge?.mustKnowRelationships?.length ? (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/8 p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Must-Know Exam Invariants
                  </p>
                  <ul className="space-y-1">
                    {notes.examFocusedKnowledge.mustKnowRelationships.map((rel, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200"
                      >
                        <Check
                          className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                          aria-hidden
                        />
                        <div className="min-w-0 flex-1">
                          <MarkdownRenderer content={rel} compact />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </section>
      )}

      {/* 4. Core Concepts (Interactive Mastery Cards) */}
      {notes && notes.keyConcepts.length > 0 && (
        <section
          id="sn-concepts"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
            <button
              type="button"
              onClick={() => onToggleSection("coreConcepts")}
              aria-expanded={sectionState.coreConcepts}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85 focus-visible:rounded-lg"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
                <BookOpen className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Core Concepts
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredConcepts.length} of {notes.keyConcepts.length} conceptual units
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onAskTutorAboutSection(
                    `Give me a clear intuitive walkthrough connecting all Core Concepts of ${activeTitle}.`,
                  )
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/10 focus-visible:rounded-lg dark:text-sky-300 print:hidden"
              >
                <Sparkles className="size-3" aria-hidden />
                <span>Ask Tutor</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleSection("coreConcepts")}
                aria-label={
                  sectionState.coreConcepts ? "Collapse Core Concepts" : "Expand Core Concepts"
                }
                className="rounded-lg p-1 text-slate-500 hover:bg-muted dark:text-slate-400"
              >
                {sectionState.coreConcepts ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </button>
            </div>
          </div>

          {sectionState.coreConcepts && (
            <div className="border-t border-border/70">
              {/* Topic / Needs-Review Filter Strip */}
              {(topicOptions.length > 1 || masteredCount > 0) && (
                <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border/60 bg-muted/25 px-5 py-2 scrollbar-none print:hidden">
                  <button
                    type="button"
                    onClick={() => setSelectedTopic("all")}
                    className={cn(
                      "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                      selectedTopic === "all"
                        ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                        : "border-border bg-card text-slate-600 hover:bg-muted dark:text-slate-300",
                    )}
                  >
                    All ({notes.keyConcepts.length})
                  </button>
                  {masteredCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTopic("needs-review")}
                      className={cn(
                        "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                        selectedTopic === "needs-review"
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : "border-border bg-card text-slate-600 hover:bg-muted dark:text-slate-300",
                      )}
                    >
                      Needs Review ({totalConcepts - masteredCount})
                    </button>
                  )}
                  {topicOptions.map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => setSelectedTopic(unit)}
                      className={cn(
                        "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                        selectedTopic === unit
                          ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          : "border-border bg-card text-slate-600 hover:bg-muted dark:text-slate-300",
                      )}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              )}

              {filteredConcepts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No concepts match your current search or filter.
                </div>
              ) : (
                <div className="divide-y divide-border/70">
                  {filteredConcepts.map((item) => {
                    const originalIdx = notes.keyConcepts.indexOf(item);
                    const conceptKey = `concept-${originalIdx}`;
                    const isMastered = Boolean(masteredMap[conceptKey]);
                    const defRevealId = `def-${originalIdx}`;
                    const recallRevealId = `recall-${originalIdx}`;
                    const workedObj =
                      item.workedExample && typeof item.workedExample === "object"
                        ? item.workedExample
                        : null;
                    const workedVisible =
                      Boolean(expandedWorkedIds[conceptKey]) && isVisible(`worked-${originalIdx}`);

                    return (
                      <article key={`${item.concept}-${originalIdx}`} className="p-5 space-y-3">
                        {/* Concept Header + Mastery + Micro-Actions */}
                        <div className="flex flex-wrap items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                {item.unit || `Unit ${originalIdx + 1}`}
                              </span>
                              {item.relatedConcepts?.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] text-slate-500 dark:text-slate-400"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                            <h3 className="text-base font-semibold text-foreground leading-snug">
                              {originalIdx + 1}. {item.concept}
                            </h3>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                            <button
                              type="button"
                              onClick={() => toggleMastered(conceptKey)}
                              aria-pressed={isMastered}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:rounded-lg",
                                isMastered
                                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : "border-border bg-muted/40 text-slate-600 hover:bg-muted dark:text-slate-300",
                              )}
                            >
                              <Check className="size-3" aria-hidden />
                              <span>{isMastered ? "Got it" : "Mark understood"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleCreateCard({
                                  front: `Explain ${item.concept} in ${activeTitle}`,
                                  back:
                                    item.takeaway ||
                                    item.definition ||
                                    item.explanation.slice(0, 320),
                                  topic: item.unit || activeTitle,
                                })
                              }
                              title="Create flashcard from this concept"
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-muted hover:text-foreground focus-visible:rounded-lg dark:text-slate-300"
                            >
                              <Layers
                                className="size-3 text-amber-600 dark:text-amber-400"
                                aria-hidden
                              />
                              <span>Card</span>
                            </button>

                            {onQuickQuiz && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickQuiz(
                                    `${item.concept}: ${item.definition || ""} ${item.explanation}`,
                                  )
                                }
                                title="Quiz me on this concept"
                                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-muted hover:text-foreground focus-visible:rounded-lg dark:text-slate-300"
                              >
                                <HelpCircle
                                  className="size-3 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden
                                />
                                <span>Quiz</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                onAskTutorAboutSection(
                                  `Explain "${item.concept}" from ${activeTitle} with simple intuition and one exam example.`,
                                )
                              }
                              title="Ask AI Tutor about this concept"
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-sky-700 transition-colors hover:bg-sky-500/10 focus-visible:rounded-lg dark:text-sky-300"
                            >
                              <Sparkles className="size-3" aria-hidden />
                              <span>Ask</span>
                            </button>
                          </div>
                        </div>

                        {/* Formal Definition Callout (Recall-mode maskable) */}
                        {item.definition && (
                          <div className="rounded-xl border border-sky-500/20 bg-sky-500/8 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
                            <span className="font-semibold text-sky-700 dark:text-sky-300">
                              Definition:{" "}
                            </span>
                            {isVisible(defRevealId) ? (
                              <MarkdownRenderer
                                content={item.definition}
                                compact
                                className="inline"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleReveal(defRevealId)}
                                className="ml-1 inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-card px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                              >
                                <Eye className="size-3" aria-hidden />
                                <span>Reveal definition</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Core Mechanistic Explanation */}
                        <div className="text-slate-700 dark:text-slate-200">
                          <MarkdownRenderer
                            content={item.explanation}
                            hideAnswers
                            highlightKeyPoints={highlightKeyPoints}
                            compact={isCompactText}
                          />
                        </div>

                        {/* Why It Matters + Trade-offs Grid */}
                        {(item.whyItMatters || item.tradeoffs) && (
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {item.whyItMatters && (
                              <div className="rounded-xl border border-border/70 bg-muted/40 p-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                <p className="mb-1 font-semibold text-foreground">Why it matters</p>
                                <MarkdownRenderer content={item.whyItMatters} compact />
                              </div>
                            )}
                            {item.tradeoffs && (
                              <div className="rounded-xl border border-border/70 bg-muted/40 p-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                <p className="mb-1 font-semibold text-foreground">
                                  Design trade-offs
                                </p>
                                <MarkdownRenderer content={item.tradeoffs} compact />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Concrete / SQL / Code Example */}
                        {(item.example || item.lecturerExample) && (
                          <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Concrete Example
                            </p>
                            <MarkdownRenderer
                              content={item.example || item.lecturerExample || ""}
                              compact
                            />
                          </div>
                        )}

                        {/* Interactive Worked Exam Problem */}
                        {workedObj && (
                          <div className="rounded-xl border border-sky-500/20 bg-card p-3.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
                                <Lightbulb className="size-3.5" aria-hidden />
                                <span>Worked Exam Problem</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  toggleWorkedSolution(conceptKey);
                                  if (recallMode && !revealedIds[`worked-${originalIdx}`]) {
                                    toggleReveal(`worked-${originalIdx}`);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted"
                              >
                                {workedVisible ? "Hide solution" : "Show step-by-step solution"}
                                <ChevronDown
                                  className={cn(
                                    "size-3 transition-transform",
                                    workedVisible && "rotate-180",
                                  )}
                                  aria-hidden
                                />
                              </button>
                            </div>
                            <div className="text-xs leading-relaxed text-foreground">
                              <MarkdownRenderer content={workedObj.problemStatement} compact />
                            </div>
                            {workedVisible && (
                              <div className="space-y-2 border-t border-border/70 pt-2.5">
                                <MarkdownRenderer content={workedObj.stepByStepSolution} compact />
                                {workedObj.keyTakeaway && (
                                  <div className="rounded-lg border border-sky-500/20 bg-sky-500/8 px-3 py-2 text-xs text-sky-800 dark:text-sky-300">
                                    <strong>Problem Insight: </strong>
                                    <MarkdownRenderer
                                      content={workedObj.keyTakeaway}
                                      compact
                                      className="inline"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Examiner Tip & Takeaway */}
                        {(item.examTip || item.takeaway) && (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {item.takeaway && (
                              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">
                                <span className="font-semibold">Key Takeaway: </span>
                                <MarkdownRenderer
                                  content={item.takeaway}
                                  compact
                                  className="inline"
                                />
                              </div>
                            )}
                            {item.examTip && (
                              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                                <span className="font-semibold">Examiner Tip: </span>
                                <MarkdownRenderer
                                  content={item.examTip}
                                  compact
                                  className="inline"
                                />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Active Recall Self-Check */}
                        {item.activeRecallPrompt && (
                          <div className="rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-foreground">
                                Self-Check:{" "}
                                <span className="font-normal">{item.activeRecallPrompt}</span>
                              </p>
                              <button
                                type="button"
                                onClick={() => toggleReveal(recallRevealId)}
                                className="shrink-0 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                              >
                                {revealedIds[recallRevealId] ? "Hide answer" : "Check answer"}
                              </button>
                            </div>
                            {revealedIds[recallRevealId] && item.activeRecallAnswer && (
                              <div className="border-t border-border/60 pt-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                                <MarkdownRenderer content={item.activeRecallAnswer} compact />
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 5. Comparative Analysis Matrices (Responsive Table + Mobile Cards) */}
      {comparisonTables.length > 0 && (
        <section
          id="sn-comparisons"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <div className="flex items-center justify-between px-5 py-3.5">
            <button
              type="button"
              onClick={() => onToggleSection("comparisons")}
              aria-expanded={sectionState.comparisons}
              className="flex flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85 focus-visible:rounded-lg"
            >
              <span className="flex size-8 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
                <GitCompare className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Side-by-Side Comparisons
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredComparisons.length} comparison{" "}
                  {filteredComparisons.length === 1 ? "matrix" : "matrices"}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onAskTutorAboutSection(
                    `Quiz me on the key differences in the comparison tables for ${activeTitle}.`,
                  )
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/10 dark:text-sky-300 print:hidden"
              >
                <Sparkles className="size-3" aria-hidden />
                <span>Ask Tutor</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleSection("comparisons")}
                aria-label={
                  sectionState.comparisons ? "Collapse Comparisons" : "Expand Comparisons"
                }
                className="rounded-lg p-1 text-slate-500 hover:bg-muted dark:text-slate-400"
              >
                {sectionState.comparisons ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </button>
            </div>
          </div>

          {sectionState.comparisons && (
            <div className="space-y-5 border-t border-border/70 p-5">
              {filteredComparisons.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No comparison tables match your search.
                </p>
              ) : (
                filteredComparisons.map((table, tIdx) => (
                  <div key={`${table.title}-${tIdx}`} className="space-y-2.5">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{table.title}</h3>
                      {table.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {table.description}
                        </p>
                      )}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden sm:block overflow-x-auto rounded-xl border border-border">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border bg-muted/70">
                          <tr>
                            {table.headers.map((h, hIdx) => (
                              <th
                                key={hIdx}
                                className="px-3.5 py-2.5 font-semibold text-foreground"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/70">
                          {table.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="transition-colors hover:bg-muted/35">
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={cn(
                                    "px-3.5 py-2.5 align-top leading-relaxed",
                                    cIdx === 0
                                      ? "font-semibold text-foreground"
                                      : "text-slate-700 dark:text-slate-300",
                                  )}
                                >
                                  <MarkdownRenderer content={cell} compact />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Stacked Cards (avoids horizontal table squeeze on 390px) */}
                    <div className="space-y-2.5 sm:hidden">
                      {table.rows.map((row, rIdx) => (
                        <div
                          key={rIdx}
                          className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-1.5"
                        >
                          <p className="text-xs font-semibold text-foreground">{row[0]}</p>
                          <div className="space-y-1 border-t border-border/60 pt-1.5">
                            {row.slice(1).map((cell, cIdx) => (
                              <div
                                key={cIdx}
                                className="text-xs text-slate-600 dark:text-slate-300"
                              >
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                  {table.headers[cIdx + 1]}:{" "}
                                </span>
                                <MarkdownRenderer content={cell} compact className="inline" />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}

      {/* 6. Step-by-Step Algorithms & Problem-Solving Protocols */}
      {workflows.length > 0 && (
        <section
          id="sn-workflows"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <div className="flex items-center justify-between px-5 py-3.5">
            <button
              type="button"
              onClick={() => onToggleSection("workflows")}
              aria-expanded={sectionState.workflows}
              className="flex flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85 focus-visible:rounded-lg"
            >
              <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                <Workflow className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Step-by-Step Algorithms & Protocols
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredWorkflows.length} repeatable exam procedures
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onToggleSection("workflows")}
              aria-label={sectionState.workflows ? "Collapse Algorithms" : "Expand Algorithms"}
              className="rounded-lg p-1 text-slate-500 hover:bg-muted dark:text-slate-400"
            >
              {sectionState.workflows ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronRight className="size-4" />
              )}
            </button>
          </div>

          {sectionState.workflows && (
            <div className="space-y-4 border-t border-border/70 p-5">
              {filteredWorkflows.map((wf, wIdx) => (
                <div
                  key={`${wf.processName}-${wIdx}`}
                  className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-foreground">
                        <MarkdownRenderer content={wf.processName} compact className="inline" />
                      </h3>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <MarkdownRenderer content={wf.objective} compact />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAskTutorAboutSection(
                          `Walk me through a concrete practice problem using "${wf.processName}" in ${activeTitle}.`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/10 dark:text-sky-300 print:hidden"
                    >
                      <Sparkles className="size-3" aria-hidden />
                      <span>Practice with Tutor</span>
                    </button>
                  </div>

                  <ol className="space-y-2">
                    {wf.steps.map((step) => (
                      <li
                        key={step.stepNumber}
                        className="flex items-start gap-3 rounded-xl border border-border/70 bg-card p-3"
                      >
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {step.stepNumber}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-xs font-semibold text-foreground">
                            <MarkdownRenderer content={step.title} compact className="inline" />
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            <MarkdownRenderer content={step.description} compact />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 7. Key Formulas, Theorems & Academic Lexicon */}
      {notes && (notes.definitions.length > 0 || notes.formulasAndRules.length > 0) && (
        <section
          id="sn-formulas"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
            <button
              type="button"
              onClick={() => onToggleSection("definitionsFormulas")}
              aria-expanded={sectionState.definitionsFormulas}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85 focus-visible:rounded-lg"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400">
                <Sigma className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Key Formulas, Rules & Lexicon
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredFormulas.length} formal rules · {filteredDefinitions.length} definitions
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onAskTutorAboutSection(
                    `Walk through each formal rule and formula in ${activeTitle} with a concrete example.`,
                  )
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/10 dark:text-sky-300 print:hidden"
              >
                <Sparkles className="size-3" aria-hidden />
                <span>Ask Tutor</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleSection("definitionsFormulas")}
                aria-label={
                  sectionState.definitionsFormulas
                    ? "Collapse Formulas & Lexicon"
                    : "Expand Formulas & Lexicon"
                }
                className="rounded-lg p-1 text-slate-500 hover:bg-muted dark:text-slate-400"
              >
                {sectionState.definitionsFormulas ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </button>
            </div>
          </div>

          {sectionState.definitionsFormulas && (
            <div className="space-y-5 border-t border-border/70 p-5">
              {/* Formulas & Formal Rules Grid (no orphan cell!) */}
              {filteredFormulas.length > 0 && (
                <div className="space-y-3.5">
                  {filteredFormulas.map((f, idx) => {
                    const cleanTex = stripOuterMath(f.formula);
                    const formulaKey = `formula-${idx}`;
                    const workedCalc =
                      f.workedCalculationExample && typeof f.workedCalculationExample === "object"
                        ? f.workedCalculationExample
                        : null;
                    const hasMetadata = Boolean(
                      f.variables?.length || f.validityConditions || f.examTrick || workedCalc,
                    );

                    return (
                      <div
                        key={`${f.title}-${idx}`}
                        className="min-w-0 rounded-xl border border-amber-500/25 bg-amber-500/8 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="min-w-0 text-xs sm:text-sm font-semibold text-amber-800 dark:text-amber-300">
                            <MarkdownRenderer content={f.title} compact className="inline" />
                          </h3>
                          <div className="flex items-center gap-1 shrink-0 print:hidden">
                            <button
                              type="button"
                              onClick={() => handleCopyFormula(cleanTex, formulaKey)}
                              title="Copy LaTeX"
                              aria-label={`Copy ${f.title} formula`}
                              className="rounded-md border border-border/70 bg-card p-1 text-slate-600 hover:text-foreground dark:text-slate-300"
                            >
                              {copiedFormulaKey === formulaKey ? (
                                <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="size-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCreateCard({
                                  front: `State ${f.title}`,
                                  back: `${cleanTex}\n\n${f.explanation}`,
                                  topic: activeTitle,
                                })
                              }
                              title="Make flashcard from this formula"
                              aria-label={`Add ${f.title} to flashcards`}
                              className="rounded-md border border-border/70 bg-card p-1 text-amber-600 hover:text-amber-700 dark:text-amber-400"
                            >
                              <Layers className="size-3" />
                            </button>
                          </div>
                        </div>

                        <div
                          className={cn(
                            "grid gap-3.5 items-start",
                            hasMetadata && "md:grid-cols-[1.2fr_1fr]",
                          )}
                        >
                          {/* Left: KaTeX Display Equation + Explanation */}
                          <div className="min-w-0 space-y-2.5">
                            {isVisible(formulaKey) ? (
                              <div
                                className="max-w-full overflow-x-auto rounded-lg border border-border bg-card px-3 py-2.5 text-center text-foreground"
                                dangerouslySetInnerHTML={{
                                  __html: renderKatex(cleanTex, true),
                                }}
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleReveal(formulaKey)}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-amber-500/40 bg-card py-4 text-xs font-semibold text-amber-800 hover:bg-amber-500/10 dark:text-amber-300"
                              >
                                <Eye className="size-3.5" aria-hidden />
                                <span>Click to reveal formula</span>
                              </button>
                            )}

                            <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                              <MarkdownRenderer content={f.explanation} compact />
                            </div>
                          </div>

                          {/* Right: Variable Key, Validity, Exam Shortcut & Worked Calculation */}
                          {hasMetadata && (
                            <div className="min-w-0 space-y-2">
                              {f.variables && f.variables.length > 0 && (
                                <div className="space-y-1">
                                  {f.variables.map((v, vIdx) => (
                                    <div
                                      key={vIdx}
                                      className="flex items-baseline gap-2 text-[11px] text-slate-600 dark:text-slate-300"
                                    >
                                      <span
                                        className="inline-katex shrink-0 rounded border border-border/70 bg-card px-1.5 py-0.5 font-mono font-semibold text-foreground"
                                        dangerouslySetInnerHTML={{
                                          __html: renderKatex(v.symbol, false),
                                        }}
                                      />
                                      <span className="min-w-0">{v.label}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {f.validityConditions && (
                                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                  <strong className="text-foreground">Validity: </strong>
                                  <MarkdownRenderer
                                    content={f.validityConditions}
                                    compact
                                    className="inline"
                                  />
                                </div>
                              )}

                              {f.examTrick && (
                                <div className="rounded-lg border border-border/70 bg-card/80 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200">
                                  <strong className="text-amber-700 dark:text-amber-400">
                                    Exam shortcut:{" "}
                                  </strong>
                                  <MarkdownRenderer
                                    content={f.examTrick}
                                    compact
                                    className="inline"
                                  />
                                </div>
                              )}

                              {workedCalc && (
                                <div className="rounded-lg border border-border/80 bg-card p-2.5 text-[11px] space-y-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleWorkedSolution(formulaKey)}
                                    className="flex w-full items-center justify-between font-semibold text-sky-700 dark:text-sky-300"
                                  >
                                    <span>Worked Trace / Calculation</span>
                                    <ChevronDown
                                      className={cn(
                                        "size-3.5 transition-transform",
                                        expandedWorkedIds[formulaKey] && "rotate-180",
                                      )}
                                    />
                                  </button>
                                  {expandedWorkedIds[formulaKey] && (
                                    <div className="space-y-1 border-t border-border/60 pt-1.5 text-slate-700 dark:text-slate-300">
                                      <div>
                                        <strong>Given: </strong>
                                        <MarkdownRenderer
                                          content={workedCalc.given}
                                          compact
                                          className="inline"
                                        />
                                      </div>
                                      <div>
                                        <strong>Steps: </strong>
                                        <MarkdownRenderer
                                          content={workedCalc.substitutions}
                                          compact
                                          className="inline"
                                        />
                                      </div>
                                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                                        <span>Result: </span>
                                        <MarkdownRenderer
                                          content={workedCalc.result}
                                          compact
                                          className="inline"
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Academic Lexicon / Definitions Grid */}
              {filteredDefinitions.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Academic Lexicon & Terms
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {filteredDefinitions.map((d, idx) => {
                      const termRevealId = `term-${idx}`;
                      return (
                        <div
                          key={`${d.term}-${idx}`}
                          className="min-w-0 flex flex-col justify-between rounded-xl border border-border/70 bg-muted/35 p-3.5 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-foreground">
                                <MarkdownRenderer content={d.term} compact className="inline" />
                              </div>
                              {d.academicContext && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {d.academicContext}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {d.highYield && (
                                <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                  High-Yield
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleCreateCard({
                                    front: `Define: ${d.term}`,
                                    back: d.definition,
                                    topic: d.academicContext || activeTitle,
                                  })
                                }
                                title="Turn term into flashcard"
                                aria-label={`Create flashcard for ${d.term}`}
                                className="rounded-md p-1 text-slate-500 hover:bg-card hover:text-amber-600 dark:text-slate-400 print:hidden"
                              >
                                <Layers className="size-3" />
                              </button>
                            </div>
                          </div>

                          {isVisible(termRevealId) ? (
                            <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                              <MarkdownRenderer content={d.definition} compact />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleReveal(termRevealId)}
                              className="inline-flex w-fit items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                            >
                              <Eye className="size-3" aria-hidden />
                              <span>Reveal definition</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 8. Worked Exam Scenarios */}
      {notes?.clarifyingExamples && notes.clarifyingExamples.length > 0 && (
        <section
          id="sn-scenarios"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <div className="flex items-center justify-between px-5 py-3.5">
            <button
              type="button"
              onClick={() => onToggleSection("scenarios")}
              aria-expanded={sectionState.scenarios}
              className="flex flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85 focus-visible:rounded-lg"
            >
              <span className="flex size-8 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
                <Lightbulb className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Worked Exam Scenarios
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredScenarios.length} realistic exam problem walkthroughs
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onToggleSection("scenarios")}
              aria-label={sectionState.scenarios ? "Collapse Scenarios" : "Expand Scenarios"}
              className="rounded-lg p-1 text-slate-500 hover:bg-muted dark:text-slate-400"
            >
              {sectionState.scenarios ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronRight className="size-4" />
              )}
            </button>
          </div>

          {sectionState.scenarios && (
            <div className="space-y-3.5 border-t border-border/70 p-5">
              {filteredScenarios.map((ex, idx) => {
                const scenKey = `scenario-${idx}`;
                const showAnalysis = !recallMode || Boolean(revealedIds[scenKey]);
                return (
                  <div
                    key={`${ex.title}-${idx}`}
                    className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                          {ex.conceptIllustrated}
                        </span>
                        <h3 className="text-sm font-semibold text-foreground">{ex.title}</h3>
                      </div>
                      {recallMode && (
                        <button
                          type="button"
                          onClick={() => toggleReveal(scenKey)}
                          className="rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300"
                        >
                          {showAnalysis ? "Hide analysis" : "Reveal analysis"}
                        </button>
                      )}
                    </div>

                    <div className="rounded-lg border border-border/70 bg-card p-3 text-xs">
                      <span className="font-semibold text-foreground">Prompt: </span>
                      <MarkdownRenderer content={ex.scenario} compact className="inline" />
                    </div>

                    {showAnalysis && (
                      <>
                        <div className="text-xs text-slate-700 dark:text-slate-200">
                          <MarkdownRenderer content={ex.analysis} compact />
                        </div>
                        {ex.examinerTrap && (
                          <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
                            <strong>Examiner Trap: </strong>
                            <MarkdownRenderer
                              content={ex.examinerTrap}
                              compact
                              className="inline"
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 9. Exam Traps, Confusions & Rapid Checkpoints */}
      {(confusionsList.length > 0 || examCheckpoints.length > 0) && (
        <section
          id="sn-traps"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
            <button
              type="button"
              onClick={() => onToggleSection("examTraps")}
              aria-expanded={sectionState.examTraps}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85 focus-visible:rounded-lg"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-400">
                <AlertTriangle className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Exam Traps & Common Confusions
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredConfusions.length} concept{" "}
                  {filteredConfusions.length === 1 ? "contrast" : "contrasts"} ·{" "}
                  {filteredCheckpoints.length} exam{" "}
                  {filteredCheckpoints.length === 1 ? "checkpoint" : "checkpoints"}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onAskTutorAboutSection(
                    `Give me tricky multiple-choice questions that test the most common exam traps in ${activeTitle}.`,
                  )
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/10 dark:text-sky-300 print:hidden"
              >
                <Sparkles className="size-3" aria-hidden />
                <span>Ask Tutor</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleSection("examTraps")}
                aria-label={sectionState.examTraps ? "Collapse Exam Traps" : "Expand Exam Traps"}
                className="rounded-lg p-1 text-slate-500 hover:bg-muted dark:text-slate-400"
              >
                {sectionState.examTraps ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </button>
            </div>
          </div>

          {sectionState.examTraps && (
            <div className="space-y-4 border-t border-border/70 p-5">
              {/* Concept A vs Concept B Contrast Cards */}
              {filteredConfusions.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredConfusions.map((c, idx) => (
                    <div
                      key={`${c.conceptA}-${idx}`}
                      className="flex flex-col justify-between rounded-xl border border-rose-500/25 bg-rose-500/8 p-3.5 space-y-2"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                            {c.conceptA}{" "}
                            <span className="text-slate-500 dark:text-slate-400">vs.</span>{" "}
                            {c.conceptB}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCreateCard({
                                front: `What is the key difference between ${c.conceptA} and ${c.conceptB}?`,
                                back: `${c.keyDistinction}\n\nRule: ${c.mnemonicOrRule}`,
                                topic: activeTitle,
                              })
                            }
                            title="Make flashcard from this contrast"
                            aria-label={`Add ${c.conceptA} vs ${c.conceptB} to flashcards`}
                            className="shrink-0 rounded-md p-1 text-slate-500 hover:bg-card hover:text-amber-600 dark:text-slate-400 print:hidden"
                          >
                            <Layers className="size-3" />
                          </button>
                        </div>
                        <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                          <MarkdownRenderer content={c.keyDistinction} compact />
                        </div>
                      </div>
                      <div className="rounded-lg border border-emerald-500/20 bg-card/80 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <strong>Rule of thumb: </strong>
                        {c.mnemonicOrRule}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* High-Yield Checkpoints */}
              {filteredCheckpoints.length > 0 && (
                <div className="space-y-2">
                  {filteredCheckpoints.map((item, idx) => (
                    <div
                      key={`${item.label}-${idx}`}
                      className={cn(
                        "rounded-xl border p-3 text-xs leading-relaxed",
                        item.kind === "mistake"
                          ? "border-rose-500/25 bg-rose-500/8 text-slate-700 dark:text-slate-200"
                          : "border-border/70 bg-muted/35 text-slate-700 dark:text-slate-200",
                      )}
                    >
                      <span
                        className={cn(
                          "font-semibold",
                          item.kind === "mistake"
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-sky-700 dark:text-sky-300",
                        )}
                      >
                        {item.label}:{" "}
                      </span>
                      <MarkdownRenderer content={item.detail} compact className="inline" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 10. Saved Tutor Takeaways */}
      {savedSnippets.length > 0 && (
        <section
          id="sn-saved"
          className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        >
          <button
            type="button"
            onClick={() => onToggleSection("savedSnippets")}
            aria-expanded={sectionState.savedSnippets}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors duration-150 hover:bg-muted/40 focus-visible:rounded-2xl"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                <BookmarkCheck className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-serif text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Saved from AI Tutor
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {savedSnippets.length} pinned tutor explanations
                </p>
              </div>
            </div>
            {sectionState.savedSnippets ? (
              <ChevronDown className="size-4 text-slate-500 dark:text-slate-400" />
            ) : (
              <ChevronRight className="size-4 text-slate-500 dark:text-slate-400" />
            )}
          </button>

          {sectionState.savedSnippets && (
            <div className="divide-y divide-border/70 border-t border-border/70">
              {savedSnippets.map((snippet) => (
                <div key={snippet.id} className="p-4 sm:p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">{snippet.title}</span>
                    <div className="flex items-center gap-2 print:hidden">
                      <button
                        type="button"
                        onClick={() =>
                          handleCreateCard({
                            front: snippet.title,
                            back: snippet.content.slice(0, 380),
                            topic: snippet.sourceLabel,
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 hover:underline dark:text-amber-400"
                      >
                        <Layers className="size-3" aria-hidden />
                        <span>Card</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSnippet(snippet.id)}
                        className="text-xs font-medium text-slate-500 hover:text-rose-700 focus-visible:rounded-md dark:text-slate-400 dark:hover:text-rose-400"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <div className="text-sm text-slate-700 dark:text-slate-300">
                    <MarkdownRenderer content={snippet.content} compact={isCompactText} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
