import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  FileCode,
  MoreHorizontal,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getBankHealth, getQuestionIssues, rebalanceQuestionOptions } from "@/lib/admin-exam-data";
import type { AdminExamQuestion } from "@/lib/admin-types";
import { cn } from "@/lib/utils";

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 5;

function newQuestion(index: number): AdminExamQuestion {
  return {
    id: `q-${Date.now()}-${index}`,
    question: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    explanation: "",
  };
}

/** Pre-engineered starter question templates */
const STARTER_POOL: Omit<AdminExamQuestion, "id">[] = [
  {
    question:
      "Which of the following is considered a primary characteristic of systematic critical inquiry?",
    options: [
      "Relying solely on anecdotal intuition",
      "Formulating testable hypotheses and evaluating evidence",
      "Accepting established authorities without question",
      "Selecting only data that confirms personal beliefs",
    ],
    correctIndex: 1,
    explanation:
      "Systematic inquiry relies on hypothesis formulation, empirical testing, and objective evaluation of evidence.",
  },
  {
    question: "What is the primary objective of deductive reasoning in formal logic?",
    options: [
      "To extrapolate probable generalizations from limited samples",
      "To guarantee the truth of the conclusion given true premises",
      "To establish emotional resonance with an audience",
      "To create hypothetical scenarios for creative exploration",
    ],
    correctIndex: 1,
    explanation:
      "In valid deductive arguments, true premises strictly guarantee the truth of the conclusion.",
  },
  {
    question:
      "In scientific research methodology, which variable is deliberately manipulated by the experimenter?",
    options: [
      "Dependent variable",
      "Independent variable",
      "Confounding variable",
      "Extraneous control",
    ],
    correctIndex: 1,
    explanation:
      "The independent variable is the factor systematically changed to observe its effect on the dependent variable.",
  },
  {
    question:
      "Which fallacy occurs when an arguer attacks a person's character rather than addressing their actual argument?",
    options: ["Ad Hominem", "Straw Man", "Post Hoc Ergo Propter Hoc", "Appeal to Ignorance"],
    correctIndex: 0,
    explanation:
      "Ad Hominem involves attacking the opponent's person, motives, or background instead of addressing the substantive argument.",
  },
  {
    question:
      "Which principle states that among competing hypotheses, the one with the fewest assumptions should be selected?",
    options: [
      "Occam's Razor",
      "Heisenberg's Uncertainty Principle",
      "Pareto Principle",
      "Moore's Law",
    ],
    correctIndex: 0,
    explanation:
      "Occam's Razor (law of parsimony) posits that simpler explanations requiring fewer assumptions are preferred.",
  },
];

export function ExamQuestionEditor({
  questions,
  onChange,
  maxQuestions,
  examSlug = "exam",
  onLoadTemplates,
  serverBankActive,
}: {
  questions: AdminExamQuestion[];
  onChange: (questions: AdminExamQuestion[]) => void;
  maxQuestions?: number;
  examSlug?: string;
  /** Optional handler to load MoE chapter starter template bank. */
  onLoadTemplates?: () => void;
  /** Present when the real curated server bank is active and local cards are legacy placeholders. */
  serverBankActive?: { count: number; warnings?: string[] };
}) {
  const [search, setSearch] = useState("");
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const bankHealth = useMemo(
    () => getBankHealth(questions, maxQuestions ?? 0),
    [questions, maxQuestions],
  );

  const brokenCount = useMemo(
    () => questions.filter((q) => getQuestionIssues(q).length > 0).length,
    [questions],
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setExpandedIds(new Set(questions.map((q) => q.id)));
  const collapseAll = () => setExpandedIds(new Set());
  const allExpanded = questions.length > 0 && questions.every((q) => expandedIds.has(q.id));

  const update = (id: string, patch: Partial<AdminExamQuestion>) => {
    onChange(questions.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const updateOption = (id: string, optIndex: number, value: string) => {
    const q = questions.find((item) => item.id === id);
    if (!q) return;
    const options = [...q.options];
    options[optIndex] = value;
    update(id, { options });
  };

  const addOption = (id: string) => {
    const q = questions.find((item) => item.id === id);
    if (!q || q.options.length >= MAX_OPTIONS) return;
    update(id, { options: [...q.options, ""] });
  };

  const removeOption = (id: string, optIndex: number) => {
    const q = questions.find((item) => item.id === id);
    if (!q || q.options.length <= MIN_OPTIONS) return;
    const options = q.options.filter((_, i) => i !== optIndex);
    const correctIndex =
      q.correctIndex === optIndex
        ? 0
        : q.correctIndex > optIndex
          ? q.correctIndex - 1
          : q.correctIndex;
    update(id, { options, correctIndex });
  };

  const remove = (id: string) => {
    onChange(questions.filter((q) => q.id !== id));
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    toast.info("Question removed");
  };

  const duplicate = (id: string) => {
    const index = questions.findIndex((q) => q.id === id);
    if (index === -1) return;
    const source = questions[index];
    const copy: AdminExamQuestion = {
      ...source,
      id: `q-${Date.now()}-copy`,
      options: [...source.options],
    };
    onChange([...questions.slice(0, index + 1), copy, ...questions.slice(index + 1)]);
    setExpandedIds((prev) => new Set(prev).add(copy.id));
    toast.success("Question duplicated");
  };

  const add = () => {
    const q = newQuestion(questions.length);
    onChange([...questions, q]);
    setExpandedIds((prev) => new Set(prev).add(q.id));
  };

  const addStarterQuestions = () => {
    const stamp = Date.now();
    const newItems: AdminExamQuestion[] = STARTER_POOL.map((item, i) => ({
      ...item,
      id: `q-starter-${stamp}-${i}`,
      options: [...item.options],
    }));
    onChange([...questions, ...newItems]);
    toast.success(`Added ${newItems.length} starter questions`);
  };

  const shuffleAnswers = () => {
    onChange(rebalanceQuestionOptions(questions));
    toast.success("Answer positions shuffled across all questions");
  };

  const move = (id: string, direction: -1 | 1) => {
    const index = questions.findIndex((q) => q.id === id);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const exportJson = () => {
    const json = JSON.stringify(questions, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const slug = examSlug.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "exam";
    a.download = `${slug}-questions.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${questions.length} questions`);
  };

  const parseAndAppendJson = (rawText: string) => {
    const parsed: unknown = JSON.parse(rawText);
    if (!Array.isArray(parsed)) throw new Error("Expected a JSON array");
    const stamp = Date.now();
    const imported: AdminExamQuestion[] = [];
    parsed.forEach((raw: unknown, i) => {
      if (typeof raw !== "object" || raw === null) return;
      const r = raw as Record<string, unknown>;
      if (typeof r.question !== "string" || !Array.isArray(r.options)) return;
      const options = r.options.map((o) => String(o));
      if (options.length < MIN_OPTIONS) return;
      const correctIndex =
        typeof r.correctIndex === "number" && r.correctIndex >= 0 && r.correctIndex < options.length
          ? r.correctIndex
          : 0;
      imported.push({
        id: `q-import-${stamp}-${i}`,
        question: r.question,
        options,
        correctIndex,
        explanation: typeof r.explanation === "string" ? r.explanation : "",
      });
    });
    if (imported.length === 0) {
      toast.error("No valid questions found in that JSON");
      return false;
    }
    onChange([...questions, ...imported]);
    const skipped = parsed.length - imported.length;
    toast.success(
      `Imported ${imported.length} question${imported.length !== 1 ? "s" : ""}`,
      skipped > 0 ? { description: `${skipped} invalid entries skipped` } : undefined,
    );
    return true;
  };

  const handleFileImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        parseAndAppendJson(String(reader.result));
      } catch {
        toast.error("Invalid JSON file", {
          description:
            "Expected an array of { question, options[], correctIndex, explanation } objects.",
        });
      }
    };
    reader.readAsText(file);
  };

  const handlePasteImportSubmit = () => {
    try {
      if (parseAndAppendJson(importJsonText)) {
        setImportModalOpen(false);
        setImportJsonText("");
      }
    } catch {
      toast.error("Invalid JSON format. Expected an array of question objects.");
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions.filter((item) => {
      if (issuesOnly && getQuestionIssues(item).length === 0) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.options.some((o) => o.toLowerCase().includes(q)) ||
        item.explanation.toLowerCase().includes(q)
      );
    });
  }, [questions, search, issuesOnly]);

  const answerSkewed = bankHealth.warnings.some((w) => w.includes("mark Option"));
  const needsShuffleFix =
    answerSkewed ||
    bankHealth.issues.some((i) => i.toLowerCase().includes("shuffle answer positions"));

  return (
    <div className="space-y-3.5">
      {/* Hidden file input for Import JSON file */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Import questions JSON file"
        onChange={handleFileImport}
      />

      {/* ── Single Consolidated Action Toolbar ── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="relative min-w-0 flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="question-bank-search"
              name="question-bank-search"
              type="search"
              aria-label="Search questions, options, or explanations"
              placeholder="Search questions…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8.5 pl-8 pr-7 text-xs bg-background"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear question search"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {!serverBankActive && brokenCount > 0 && (
            <button
              type="button"
              onClick={() => setIssuesOnly((v) => !v)}
              aria-pressed={issuesOnly}
              className={cn(
                "inline-flex h-8.5 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition cursor-pointer",
                issuesOnly
                  ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <AlertTriangle className="size-3.5" />
              {brokenCount}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {questions.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8.5 gap-1 px-2.5 text-xs"
              onClick={allExpanded ? collapseAll : expandAll}
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="size-3.5" />
                  <span className="hidden sm:inline">Collapse</span>
                </>
              ) : (
                <>
                  <ChevronsUpDown className="size-3.5" />
                  <span className="hidden sm:inline">Expand</span>
                </>
              )}
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8.5 gap-1 px-2.5 text-xs"
              >
                <MoreHorizontal className="size-3.5" />
                <span>Tools</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {onLoadTemplates && (
                <DropdownMenuItem onClick={onLoadTemplates}>
                  <BookOpen className="mr-2 size-3.5" />
                  Load starter chapter bank
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={addStarterQuestions}>
                <Sparkles className="mr-2 size-3.5" />
                Add 5 sample questions
              </DropdownMenuItem>
              {questions.length > 1 && (
                <DropdownMenuItem onClick={shuffleAnswers}>
                  <Shuffle className="mr-2 size-3.5" />
                  Shuffle answer positions
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                <Upload className="mr-2 size-3.5" />
                Import JSON file…
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setImportModalOpen(true)}>
                <FileCode className="mr-2 size-3.5" />
                Paste JSON array…
              </DropdownMenuItem>
              <DropdownMenuItem disabled={questions.length === 0} onClick={exportJson}>
                <Download className="mr-2 size-3.5" />
                Export JSON ({questions.length})
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button type="button" size="sm" className="h-8.5 gap-1 px-3 text-xs" onClick={add}>
            <Plus className="size-3.5" />
            Add question
          </Button>
        </div>
      </div>

      {/* ── Bank Health Banner (Neutral note when real server bank supersedes placeholders) ── */}
      {questions.length > 0 && (
        <div className="space-y-2">
          {serverBankActive ? (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                Showing legacy starter placeholders ({questions.length} cards). Students receive the{" "}
                {serverBankActive.count} curated questions stored on the server.
              </p>
              {serverBankActive.warnings && serverBankActive.warnings.length > 0 && (
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-amber-800 dark:text-amber-300">
                  {serverBankActive.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : !bankHealth.ok ? (
            <div className="flex flex-col gap-2 rounded-lg border border-rose-500/30 bg-rose-500/8 px-3 py-2 text-xs text-rose-800 dark:text-rose-200 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  {bankHealth.issues.length} issue{bankHealth.issues.length !== 1 ? "s" : ""} to fix
                </p>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] opacity-90">
                  {bankHealth.issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
              {needsShuffleFix && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={shuffleAnswers}
                  className="h-7 shrink-0 gap-1 border-rose-500/40 bg-background text-[11px] text-rose-700 dark:text-rose-300"
                >
                  <Shuffle className="size-3" />
                  Shuffle answers
                </Button>
              )}
            </div>
          ) : bankHealth.warnings.length > 0 ? (
            <div className="flex flex-col gap-2 rounded-lg border border-amber-500/35 bg-amber-500/8 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  Quality review recommended ({questions.length} complete)
                </p>
                <ul className="list-inside list-disc space-y-0.5 text-[11px] opacity-90">
                  {bankHealth.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
              {answerSkewed && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={shuffleAnswers}
                  className="h-7 shrink-0 gap-1 border-amber-500/40 bg-background text-[11px]"
                >
                  <Shuffle className="size-3" />
                  Shuffle answers
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              Bank looks healthy — {questions.length} complete questions
              {maxQuestions ? ` (${maxQuestions} drawn per attempt)` : ""}.
            </div>
          )}
        </div>
      )}

      {/* ── Empty State ── */}
      {questions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center px-4">
          <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <FileCode className="size-5" />
          </div>
          <p className="text-sm font-semibold text-foreground">No questions yet</p>
          <p className="mt-1 text-xs text-muted-foreground max-w-xs mx-auto">
            Add questions manually, import a JSON file, or paste a batch.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button type="button" size="sm" onClick={add} className="gap-1.5 text-xs">
              <Plus className="size-3.5" /> Add first question
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="gap-1.5 text-xs"
            >
              <Upload className="size-3.5" /> Import JSON
            </Button>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
          {issuesOnly && !search
            ? "No incomplete questions found."
            : `No questions match “${search}”.`}
        </div>
      ) : (
        /* ── Compact Collapsible Question List ── */
        <div className="space-y-2">
          {visible.map((q) => {
            const issues = serverBankActive ? [] : getQuestionIssues(q);
            const index = questions.findIndex((item) => item.id === q.id);
            const number = index + 1;
            const isExpanded = expandedIds.has(q.id);
            const canReorder = !search.trim() && !issuesOnly;
            const answerLetter = String.fromCharCode(65 + (q.correctIndex ?? 0));
            const stemId = `q-${q.id}-stem`;
            const expId = `q-${q.id}-explanation`;

            return (
              <div
                key={q.id}
                className={cn(
                  "rounded-xl border bg-card transition-colors overflow-hidden",
                  issues.length > 0
                    ? "border-rose-500/40"
                    : isExpanded
                      ? "border-sky-500/45 ring-1 ring-sky-500/15"
                      : "border-border hover:border-border/80",
                )}
              >
                {/* Compact Row Header */}
                <div
                  className={cn(
                    "flex items-center gap-2 px-3 py-2.5",
                    isExpanded && "border-b border-border bg-muted/25",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(q.id)}
                    aria-expanded={isExpanded}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer focus-visible:rounded-md"
                  >
                    {isExpanded ? (
                      <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="flex size-5.5 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-[10px] font-bold text-foreground">
                      {number}
                    </span>
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate text-xs font-medium",
                        q.question.trim() ? "text-foreground" : "italic text-muted-foreground",
                      )}
                    >
                      {q.question.trim() || "Untitled question — click to edit"}
                    </span>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {issues.length > 0 && (
                      <span
                        title={issues.join("\n")}
                        className="inline-flex items-center gap-1 rounded bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300"
                      >
                        <AlertTriangle className="size-2.5" />
                        {issues.length}
                      </span>
                    )}
                    <span
                      title={`Correct answer: Option ${answerLetter}`}
                      className="rounded bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      {answerLetter}
                    </span>
                    <span className="hidden sm:inline font-mono text-[10px] text-muted-foreground">
                      {q.options.length} opts
                    </span>
                    {canReorder && (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Move question ${number} up`}
                          title="Move up"
                          disabled={index === 0}
                          className="size-6 text-muted-foreground disabled:opacity-30"
                          onClick={() => move(q.id, -1)}
                        >
                          <ChevronUp className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Move question ${number} down`}
                          title="Move down"
                          disabled={index === questions.length - 1}
                          className="size-6 text-muted-foreground disabled:opacity-30"
                          onClick={() => move(q.id, 1)}
                        >
                          <ChevronDown className="size-3.5" />
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Duplicate question ${number}`}
                      title="Duplicate question"
                      className="size-6 text-muted-foreground hover:text-foreground"
                      onClick={() => duplicate(q.id)}
                    >
                      <Copy className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete question ${number}`}
                      title="Delete question"
                      className="size-6 text-muted-foreground hover:text-destructive"
                      onClick={() => remove(q.id)}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>

                {/* Expanded Inline Editor */}
                {isExpanded && (
                  <div className="space-y-3.5 p-3.5">
                    {issues.length > 0 && (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        Needs attention: {issues.join(" · ")}
                      </p>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor={stemId} className="text-[11px] text-muted-foreground">
                        Question
                      </Label>
                      <Textarea
                        id={stemId}
                        name={stemId}
                        rows={2}
                        value={q.question}
                        placeholder="Enter the question text…"
                        onChange={(e) => update(q.id, { question: e.target.value })}
                        className="bg-background text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Choices (click letter to mark correct)
                        </span>
                        <span className="text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400">
                          Correct: {answerLetter}
                        </span>
                      </div>

                      {q.options.map((opt, oi) => {
                        const isCorrect = q.correctIndex === oi;
                        const letter = String.fromCharCode(65 + oi);
                        const optId = `q-${q.id}-opt-${oi}`;
                        return (
                          <div
                            key={oi}
                            className={cn(
                              "flex items-center gap-2 rounded-lg border px-1.5 py-1 transition-colors",
                              isCorrect
                                ? "border-emerald-500/45 bg-emerald-500/8"
                                : "border-border bg-background",
                            )}
                          >
                            <button
                              type="button"
                              aria-label={`Mark option ${letter} as correct for question ${number}`}
                              aria-pressed={isCorrect}
                              onClick={() => update(q.id, { correctIndex: oi })}
                              className={cn(
                                "flex size-6.5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold transition cursor-pointer",
                                isCorrect
                                  ? "bg-emerald-600 text-white"
                                  : "bg-muted text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {letter}
                            </button>
                            <Input
                              id={optId}
                              name={optId}
                              aria-label={`Question ${number} option ${letter}`}
                              value={opt}
                              placeholder={`Option ${letter}`}
                              onChange={(e) => updateOption(q.id, oi, e.target.value)}
                              className="h-7.5 min-w-0 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 text-xs"
                            />
                            {isCorrect ? (
                              <CheckCircle2 className="mr-1.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove option ${letter} from question ${number}`}
                                disabled={q.options.length <= MIN_OPTIONS}
                                className="size-6 shrink-0 text-muted-foreground hover:text-destructive disabled:opacity-30"
                                onClick={() => removeOption(q.id, oi)}
                              >
                                <X className="size-3" />
                              </Button>
                            )}
                          </div>
                        );
                      })}

                      {q.options.length < MAX_OPTIONS && (
                        <button
                          type="button"
                          onClick={() => addOption(q.id)}
                          className="pl-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
                        >
                          + Add option {String.fromCharCode(65 + q.options.length)}
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5 border-t border-border/70 pt-3">
                      <Label htmlFor={expId} className="text-[11px] text-muted-foreground">
                        Explanation (shown after submit)
                      </Label>
                      <Textarea
                        id={expId}
                        name={expId}
                        rows={2}
                        value={q.explanation}
                        placeholder="Explain briefly why the correct choice is right…"
                        onChange={(e) => update(q.id, { explanation: e.target.value })}
                        className="bg-background text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Paste JSON Import Dialog ── */}
      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Paste questions JSON</DialogTitle>
            <DialogDescription>
              Paste an array of questions with <code>question</code>, <code>options</code>,{" "}
              <code>correctIndex</code> (0-based), and <code>explanation</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="import-json-textarea" className="sr-only">
              JSON array of questions
            </Label>
            <Textarea
              id="import-json-textarea"
              name="import-json-textarea"
              rows={10}
              placeholder={`[\n  {\n    "question": "What is the unit of electric current?",\n    "options": ["Volt", "Ampere", "Ohm", "Watt"],\n    "correctIndex": 1,\n    "explanation": "The SI unit of electric current is the Ampere (A)."\n  }\n]`}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handlePasteImportSubmit}>Import questions</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
