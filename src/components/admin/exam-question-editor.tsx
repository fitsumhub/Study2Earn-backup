import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Copy,
  Download,
  FileCode,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getQuestionIssues } from "@/lib/admin-exam-data";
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

/** Pre-engineered high-yield Ethiopian university exam question templates */
const AI_GENERATED_POOLS: Record<string, Omit<AdminExamQuestion, "id">[]> = {
  default: [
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
  ],
};

export function ExamQuestionEditor({
  questions,
  onChange,
  maxQuestions,
  courseTitle = "Course",
}: {
  questions: AdminExamQuestion[];
  onChange: (questions: AdminExamQuestion[]) => void;
  maxQuestions?: number;
  courseTitle?: string;
}) {
  const [search, setSearch] = useState("");
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState("");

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
    toast.info("Question deleted");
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
    toast.success("Question duplicated");
  };

  const add = () => {
    onChange([...questions, newQuestion(questions.length)]);
  };

  const generateWithAi = () => {
    const pool = AI_GENERATED_POOLS.default;
    const newItems: AdminExamQuestion[] = pool.map((item, i) => ({
      ...item,
      id: `q-ai-${Date.now()}-${i}`,
      options: [...item.options],
    }));
    onChange([...questions, ...newItems]);
    toast.success(`Generated ${newItems.length} university exam questions with AI!`);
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
    a.download = `exam-question-bank-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Question bank exported as JSON");
  };

  const handleImportSubmit = () => {
    try {
      const parsed = JSON.parse(importJsonText);
      if (!Array.isArray(parsed)) throw new Error("JSON must be an array of questions");
      const validQuestions: AdminExamQuestion[] = parsed.map((item, i) => ({
        id: item.id || `q-imported-${Date.now()}-${i}`,
        question: String(item.question || ""),
        options: Array.isArray(item.options) ? item.options.map(String) : ["A", "B", "C", "D"],
        correctIndex: typeof item.correctIndex === "number" ? item.correctIndex : 0,
        explanation: String(item.explanation || ""),
      }));
      onChange([...questions, ...validQuestions]);
      setImportModalOpen(false);
      setImportJsonText("");
      toast.success(`Imported ${validQuestions.length} questions successfully!`);
    } catch (err) {
      toast.error("Invalid JSON format. Please verify your structure.");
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

  const brokenCount = useMemo(
    () => questions.filter((q) => getQuestionIssues(q).length > 0).length,
    [questions],
  );

  return (
    <div className="space-y-4">
      {/* ── Top Header & Actions ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-serif font-bold text-brand-navy">Question Bank Editor</p>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
              {questions.length} Total
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {maxQuestions
              ? `${maxQuestions} questions drawn per attempt`
              : "Chapter examination questions"}
            {brokenCount > 0 && (
              <span className="ml-1.5 font-bold text-red-600">· {brokenCount} incomplete</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* AI Generator Button */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5 border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 font-bold"
            onClick={generateWithAi}
          >
            <Sparkles className="size-3.5 text-purple-600" />
            AI Generator (+5)
          </Button>

          {/* Import JSON */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5 text-slate-600"
            onClick={() => setImportModalOpen(true)}
          >
            <Upload className="size-3.5" />
            Import JSON
          </Button>

          {/* Export JSON */}
          {questions.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5 text-slate-600"
              onClick={exportJson}
            >
              <Download className="size-3.5" />
              Export
            </Button>
          )}

          {/* Add Question Button */}
          <Button
            type="button"
            size="sm"
            className="gap-1.5 bg-brand-navy font-bold text-white hover:bg-brand-navy/90"
            onClick={add}
          >
            <Plus className="size-3.5" />
            Add Question
          </Button>
        </div>
      </div>

      {/* ── Search & Filter Controls ── */}
      {(questions.length > 2 || brokenCount > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search questions, options, explanations…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-sm bg-white"
            />
          </div>
          {brokenCount > 0 && (
            <button
              type="button"
              onClick={() => setIssuesOnly((v) => !v)}
              aria-pressed={issuesOnly}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors",
                issuesOnly
                  ? "border-red-300 bg-red-50 text-red-600"
                  : "border-slate-200 text-slate-600 hover:border-red-200 hover:text-red-600",
              )}
            >
              <AlertTriangle className="size-3.5" />
              {brokenCount} issue{brokenCount !== 1 ? "s" : ""}
            </button>
          )}
        </div>
      )}

      {/* ── Empty State ── */}
      {questions.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-12 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-brand-gold/20 text-brand-navy">
            <FileCode className="size-6" />
          </div>
          <p className="font-serif text-base font-bold text-brand-navy">Question bank is empty</p>
          <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
            Add questions manually, generate with the AI assistant, or paste a JSON batch.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <Button size="sm" onClick={add} className="gap-1.5 bg-brand-navy font-bold">
              <Plus className="size-3.5" /> Add First Question
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={generateWithAi}
              className="gap-1.5 text-purple-700"
            >
              <Sparkles className="size-3.5" /> Generate with AI
            </Button>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
          {issuesOnly && !search
            ? "No questions with issues — the bank is healthy."
            : `No questions match “${search}”.`}
        </div>
      ) : (
        /* ── Questions List ── */
        <div className="space-y-4 sm:max-h-[58vh] sm:overflow-y-auto sm:pr-1">
          {visible.map((q) => {
            const issues = getQuestionIssues(q);
            const index = questions.findIndex((item) => item.id === q.id);
            const number = index + 1;
            const canReorder = !search.trim() && !issuesOnly;
            return (
              <div
                key={q.id}
                className={cn(
                  "rounded-2xl border bg-white p-4.5 shadow-xs transition-all",
                  issues.length > 0
                    ? "border-red-300 bg-red-50/20"
                    : "border-slate-200/90 hover:border-slate-300",
                )}
              >
                {/* Header row */}
                <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-md bg-brand-navy text-[11px] font-bold text-white">
                      {number}
                    </span>
                    <span className="text-xs font-bold text-brand-navy">Question #{number}</span>
                    {issues.length > 0 && (
                      <span
                        title={issues.join("\n")}
                        className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-600"
                      >
                        <AlertTriangle className="size-2.5" />
                        {issues[0]}
                        {issues.length > 1 ? ` +${issues.length - 1}` : ""}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {canReorder && (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Move up"
                          disabled={index === 0}
                          className="size-7 text-slate-500 disabled:opacity-30"
                          onClick={() => move(q.id, -1)}
                        >
                          <ChevronUp className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Move down"
                          disabled={index === questions.length - 1}
                          className="size-7 text-slate-500 disabled:opacity-30"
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
                      title="Duplicate question"
                      className="size-7 text-slate-500 hover:text-brand-navy"
                      onClick={() => duplicate(q.id)}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title="Delete question"
                      className="size-7 text-slate-400 hover:text-destructive"
                      onClick={() => remove(q.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Question Stem */}
                <div className="mb-3 space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Question Stem
                  </Label>
                  <Textarea
                    rows={2}
                    value={q.question}
                    placeholder="Enter the question text…"
                    onChange={(e) => update(q.id, { question: e.target.value })}
                    className="bg-slate-50/60 font-medium text-slate-900 border-slate-200"
                  />
                </div>

                {/* Multiple Choice Options */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Options (Click letter to set correct answer)
                    </Label>
                    <span className="text-[10px] font-medium text-emerald-600">
                      Option {String.fromCharCode(65 + q.correctIndex)} is marked correct
                    </span>
                  </div>

                  {q.options.map((opt, oi) => {
                    const isCorrect = q.correctIndex === oi;
                    return (
                      <div
                        key={oi}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border p-1.5 transition-all",
                          isCorrect
                            ? "border-emerald-400 bg-emerald-50/40 ring-1 ring-emerald-400/30"
                            : "border-slate-200 bg-white",
                        )}
                      >
                        <button
                          type="button"
                          title="Click to mark as correct answer"
                          onClick={() => update(q.id, { correctIndex: oi })}
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-black transition-all",
                            isCorrect
                              ? "bg-emerald-600 text-white shadow-xs scale-105"
                              : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                          )}
                        >
                          {String.fromCharCode(65 + oi)}
                        </button>
                        <Input
                          value={opt}
                          placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                          onChange={(e) => updateOption(q.id, oi, e.target.value)}
                          className="min-w-0 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0 text-sm"
                        />
                        {isCorrect ? (
                          <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <CheckCircle2 className="size-3" /> Correct
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Remove option"
                            disabled={q.options.length <= MIN_OPTIONS}
                            className="size-7 shrink-0 text-slate-300 hover:text-destructive"
                            onClick={() => removeOption(q.id, oi)}
                          >
                            <X className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    );
                  })}

                  {q.options.length < MAX_OPTIONS && (
                    <button
                      type="button"
                      onClick={() => addOption(q.id)}
                      className="ml-2 text-xs font-bold text-brand-navy/70 hover:text-brand-navy"
                    >
                      + Add Option {String.fromCharCode(65 + q.options.length)}
                    </button>
                  )}
                </div>

                {/* Explanation */}
                <div className="mt-3.5 space-y-1 border-t border-slate-100 pt-3">
                  <Label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Official Solution & Explanation (Shown to student upon submit)
                  </Label>
                  <Textarea
                    rows={2}
                    value={q.explanation}
                    placeholder="Provide a clear academic explanation of why this answer is correct…"
                    onChange={(e) => update(q.id, { explanation: e.target.value })}
                    className="bg-slate-50/50 text-xs text-slate-800"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── JSON Import Modal ── */}
      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Questions from JSON</DialogTitle>
            <DialogDescription>
              Paste a JSON array of multiple choice questions. Each question should have a{" "}
              <code>question</code>, <code>options</code> array, <code>correctIndex</code> (0-3),
              and <code>explanation</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Textarea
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
            <Button onClick={handleImportSubmit} className="bg-brand-navy font-bold">
              Import Questions
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
