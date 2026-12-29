import {
  Check,
  CheckCircle2,
  Clock,
  Edit,
  Eye,
  GraduationCap,
  Layers,
  Lightbulb,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAiStudy } from "@/lib/admin-ai-study-store";
import { evaluateWrittenAnswerFn, generateMoreWrittenTestsFn } from "@/lib/api/ai-study.functions";
import type { StudySetWrittenQuestion, WrittenEvaluation } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

export function WrittenTestsAdmin() {
  const { sets: studySets, loading, error, saveSet } = useAdminAiStudy();
  const [selectedSetId, setSelectedSetId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (
      studySets.length > 0 &&
      (!selectedSetId || !studySets.some((s) => s.id === selectedSetId))
    ) {
      setSelectedSetId(studySets[0].id);
    }
  }, [studySets, selectedSetId]);

  const currentSet = useMemo(() => {
    return studySets.find((s) => s.id === selectedSetId) || studySets[0];
  }, [studySets, selectedSetId]);

  const writtenQuestions = useMemo(() => currentSet?.writtenTests || [], [currentSet]);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isAiBatchOpen, setIsAiBatchOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<StudySetWrittenQuestion | null>(null);

  // Manual Form States
  const [newPrompt, setNewPrompt] = useState("");
  const [newModelAnswer, setNewModelAnswer] = useState("");
  const [newRubricPoints, setNewRubricPoints] = useState<string[]>([
    "Clear conceptual definition",
    "Proper step-by-step reasoning or mathematical derivation",
    "Practical application or physical interpretation",
  ]);
  const [newRubricInput, setNewRubricInput] = useState("");
  const [newMarks, setNewMarks] = useState<number>(10);
  const [newTopic, setNewTopic] = useState("");

  // Edit Form States
  const [editPrompt, setEditPrompt] = useState("");
  const [editModelAnswer, setEditModelAnswer] = useState("");
  const [editRubricPoints, setEditRubricPoints] = useState<string[]>([]);
  const [editRubricInput, setEditRubricInput] = useState("");
  const [editMarks, setEditMarks] = useState<number>(10);
  const [editTopic, setEditTopic] = useState("");

  // AI Generator
  const [aiTopicPrompt, setAiTopicPrompt] = useState("");
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  // Auto-Grader Simulator State
  const [simQuestionId, setSimQuestionId] = useState<string>(writtenQuestions[0]?.id || "");
  const [simStudentAnswer, setSimStudentAnswer] = useState(
    "Inertia is the tendency of a body to remain in state of rest or uniform motion. An example is passengers lunging forward when bus brakes suddenly.",
  );
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [simEvaluation, setSimEvaluation] = useState<WrittenEvaluation | null>(null);

  const filteredQuestions = useMemo(() => {
    return writtenQuestions.filter((q) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesPrompt = q.prompt.toLowerCase().includes(query);
        const matchesTopic = q.topic?.toLowerCase().includes(query);
        if (!matchesPrompt && !matchesTopic) return false;
      }
      return true;
    });
  }, [writtenQuestions, searchQuery]);

  const handleOpenEdit = (q: StudySetWrittenQuestion) => {
    setEditingQuestion(q);
    setEditPrompt(q.prompt);
    setEditModelAnswer(q.modelAnswer);
    setEditRubricPoints(q.keyRubricPoints ? [...q.keyRubricPoints] : []);
    setEditMarks(q.marks || 10);
    setEditTopic(q.topic || "");
  };

  const persistWrittenTests = async (nextWritten: StudySetWrittenQuestion[]): Promise<boolean> => {
    if (!currentSet) return false;
    setIsSaving(true);
    try {
      const res = await saveSet({
        ...currentSet,
        writtenTests: nextWritten,
        updatedAt: new Date().toISOString(),
      });
      if (!res.ok) {
        toast.error(res.error || "Failed to save written tests to database.");
        return false;
      }
      return true;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSet || !editingQuestion) return;
    if (!editPrompt.trim() || !editModelAnswer.trim()) {
      toast.error("Please provide prompt and model answer.");
      return;
    }

    const updated = writtenQuestions.map((q) => {
      if (q.id === editingQuestion.id) {
        return {
          ...q,
          prompt: editPrompt.trim(),
          modelAnswer: editModelAnswer.trim(),
          keyRubricPoints: editRubricPoints,
          marks: editMarks,
          topic: editTopic.trim() || "Descriptive Problem",
        };
      }
      return q;
    });

    if (await persistWrittenTests(updated)) {
      toast.success("Updated written exam question in database.");
      setEditingQuestion(null);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    if (!currentSet) return;
    const updated = writtenQuestions.filter((q) => q.id !== id);
    if (await persistWrittenTests(updated)) {
      toast.success("Removed written question.");
    }
  };

  const handleAddManualQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSet) return;
    if (!newPrompt.trim() || !newModelAnswer.trim()) {
      toast.error("Please provide prompt and model answer.");
      return;
    }

    const newQ: StudySetWrittenQuestion = {
      id: `wt-admin-${Date.now()}`,
      prompt: newPrompt.trim(),
      modelAnswer: newModelAnswer.trim(),
      keyRubricPoints:
        newRubricPoints.length > 0
          ? newRubricPoints
          : ["Accurate definition", "Concrete application"],
      marks: newMarks,
      topic: newTopic.trim() || "University Exit Assessment",
    };

    if (await persistWrittenTests([...writtenQuestions, newQ])) {
      setNewPrompt("");
      setNewModelAnswer("");
      setNewTopic("");
      setIsAddOpen(false);
      toast.success("Added written exam assessment to database.");
    }
  };

  const handleRunAiBatch = async () => {
    if (!currentSet) return;
    setIsAiGenerating(true);
    try {
      const topicQuery = aiTopicPrompt.trim() || `${currentSet.courseCode}: ${currentSet.title}`;
      const sourceSnippet =
        currentSet.sources?.[0]?.contentSnippet ||
        currentSet.notes?.summary ||
        currentSet.description;

      const res = await generateMoreWrittenTestsFn({
        data: {
          topic: topicQuery,
          contextText: sourceSnippet,
        },
      });

      if (res && "ok" in res && res.ok === false) {
        const errMsg =
          "error" in res && typeof res.error === "string"
            ? res.error
            : "Failed to generate written tests.";
        toast.error(errMsg);
        return;
      }

      if (res?.data && res.data.length > 0) {
        const newQuestions: StudySetWrittenQuestion[] = res.data.map((item, i) => ({
          id: `wt-ai-${Date.now()}-${i}`,
          prompt: item.prompt,
          modelAnswer: item.modelAnswer,
          keyRubricPoints: item.keyRubricPoints,
          marks: 10,
          topic: currentSet.title,
        }));

        const combined = [...writtenQuestions, ...newQuestions];
        if (await persistWrittenTests(combined)) {
          toast.success(
            `Generated and saved ${newQuestions.length} written problems to ${currentSet.courseCode}!`,
          );
          setIsAiBatchOpen(false);
          setAiTopicPrompt("");
        }
      } else {
        toast.error("AI returned empty written tests. Check AI Provider configuration.");
      }
    } catch (err: unknown) {
      console.error("Written test generation error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to synthesize written tests.");
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleSimulateGrading = async () => {
    const qTarget = writtenQuestions.find((q) => q.id === simQuestionId) || writtenQuestions[0];
    if (!qTarget) {
      toast.error("No question selected.");
      return;
    }
    if (!simStudentAnswer.trim()) {
      toast.error("Please enter a sample student answer.");
      return;
    }

    setIsEvaluating(true);
    setSimEvaluation(null);

    try {
      const res = await evaluateWrittenAnswerFn({
        data: {
          prompt: qTarget.prompt,
          modelAnswer: qTarget.modelAnswer,
          keyRubricPoints: qTarget.keyRubricPoints || ["Concept accuracy", "Key examples"],
          userAnswer: simStudentAnswer.trim(),
        },
      });

      if (res && "ok" in res && res.ok === false) {
        const errText =
          "error" in res && typeof res.error === "string" ? res.error : "Grading failed.";
        toast.error(errText);
        return;
      }

      if (res && typeof res.scorePct === "number") {
        setSimEvaluation({
          ...res,
          evaluatedAt: new Date().toISOString(),
        });
        toast.success(`Graded with ${res.scorePct}% score!`);
      } else {
        toast.error("Grading failed. Check AI Provider configuration.");
      }
    } catch (err: unknown) {
      console.error("Evaluation error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to evaluate student answer.");
    } finally {
      setIsEvaluating(false);
    }
  };

  if (!currentSet) {
    return (
      <Card className="rounded-3xl border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-500">
          {loading ? "Loading database curricula..." : error ? error : "No study sets found."}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Top Bar ── */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Pencil className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                Written Exam Assessment & Rubric Engine
              </h3>
              <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200">
                Module 5
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Govern descriptive essay prompts, model answers, multi-criteria rubric evaluation, and
              test auto-grader scoring for{" "}
              <code className="text-emerald-600 font-mono">/ai-study</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select value={selectedSetId} onValueChange={setSelectedSetId}>
            <SelectTrigger className="w-[260px] h-9 text-xs rounded-xl font-semibold border-slate-200 dark:border-slate-700">
              <SelectValue placeholder="Select course..." />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {studySets.map((s) => (
                <SelectItem key={s.id} value={s.id} className="text-xs">
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 mr-1.5">
                    {s.courseCode}
                  </span>
                  {s.title} ({s.writtenTests?.length || 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsAiBatchOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900"
          >
            <Sparkles className="size-3.5 text-emerald-600" />
            AI Written Problems
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
          >
            <Plus className="size-3.5" />
            Add Problem
          </Button>
        </div>
      </div>

      {/* ── Subtabs: Questions Bank vs Rubric Auto-Grader Sandbox ── */}
      <Tabs defaultValue="bank">
        <TabsList className="grid w-full sm:w-80 grid-cols-2 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
          <TabsTrigger value="bank" className="rounded-lg text-xs gap-1.5">
            <GraduationCap className="size-3.5" />
            Question Bank ({writtenQuestions.length})
          </TabsTrigger>
          <TabsTrigger value="sandbox" className="rounded-lg text-xs gap-1.5">
            <Play className="size-3.5 text-emerald-600" />
            Rubric Grader Sandbox
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1: QUESTION BANK ── */}
        <TabsContent value="bank" className="space-y-4 mt-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search written prompts or topics..."
              className="pl-9 text-xs rounded-xl h-9"
            />
          </div>

          {filteredQuestions.length === 0 ? (
            <Card className="rounded-3xl border-slate-200 p-8 text-center">
              <p className="text-xs text-slate-500">No written test questions found.</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map((wt, idx) => (
                <Card
                  key={wt.id || idx}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs hover:border-emerald-300 transition dark:border-slate-800 dark:bg-slate-900 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-emerald-600">
                          Problem #{idx + 1}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {wt.topic || "Core Synthesis"}
                        </Badge>
                        <Badge className="bg-emerald-50 text-emerald-700 text-[10px]">
                          {wt.marks || 10} Marks
                        </Badge>
                      </div>
                      <h4 className="font-serif text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {wt.prompt}
                      </h4>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(wt)}
                        className="h-7 size-7 p-0 text-slate-500 hover:text-emerald-600"
                      >
                        <Edit className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteQuestion(wt.id)}
                        className="h-7 size-7 p-0 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Model Answer */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3.5 space-y-1 border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Academic Model Answer:
                    </span>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {wt.modelAnswer}
                    </p>
                  </div>

                  {/* Rubric Criteria */}
                  {wt.keyRubricPoints && wt.keyRubricPoints.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Mandatory Rubric Benchmark Criteria:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {wt.keyRubricPoints.map((rb, rIdx) => (
                          <span
                            key={rIdx}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                          >
                            <Check className="size-3 text-emerald-600" />
                            {rb}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── TAB 2: RUBRIC AUTO-GRADER SANDBOX ── */}
        <TabsContent value="sandbox" className="mt-4">
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-6 space-y-5 bg-white dark:bg-slate-900">
            <div>
              <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                Live AI Rubric Grading Simulator
              </h4>
              <p className="text-xs text-slate-500">
                Test how Google Gemini / active AI evaluates real student essays against the
                academic rubric criteria.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <Label className="text-xs font-bold">Select Question to Evaluate</Label>
                <Select value={simQuestionId} onValueChange={setSimQuestionId}>
                  <SelectTrigger className="h-9 text-xs rounded-xl mt-1">
                    <SelectValue placeholder="Select question..." />
                  </SelectTrigger>
                  <SelectContent>
                    {writtenQuestions.map((q, i) => (
                      <SelectItem key={q.id} value={q.id} className="text-xs">
                        Problem #{i + 1}: {q.prompt.slice(0, 75)}...
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-bold">Paste Sample Student Answer</Label>
                <Textarea
                  value={simStudentAnswer}
                  onChange={(e) => setSimStudentAnswer(e.target.value)}
                  rows={4}
                  placeholder="Paste student answer..."
                  className="rounded-xl text-xs mt-1"
                />
              </div>

              <Button
                type="button"
                disabled={isEvaluating}
                onClick={handleSimulateGrading}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5"
              >
                {isEvaluating ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Running Multi-Criteria Rubric Evaluation...
                  </>
                ) : (
                  <>
                    <Play className="size-3.5" />
                    Run AI Rubric Evaluation
                  </>
                )}
              </Button>
            </div>

            {/* Evaluation Result View */}
            {simEvaluation && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-4 dark:border-emerald-900 dark:bg-emerald-950/20 animate-in fade-in duration-200">
                <div className="flex items-center justify-between border-b border-emerald-200 dark:border-emerald-900 pb-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-5 text-emerald-600" />
                    <span className="font-serif text-base font-bold text-emerald-950 dark:text-emerald-200">
                      Evaluated Score: {simEvaluation.scorePct}%
                    </span>
                  </div>
                  <Badge className="bg-emerald-600 text-white font-bold">
                    {simEvaluation.scorePct >= 75
                      ? "First-Class"
                      : simEvaluation.scorePct >= 50
                        ? "Satisfactory"
                        : "Needs Remediation"}
                  </Badge>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                    AI Pedagogical Feedback:
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {simEvaluation.aiFeedback}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-emerald-100 dark:border-emerald-900 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-emerald-700">
                      ✓ What Was Correct:
                    </span>
                    <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                      {simEvaluation.whatWasCorrect?.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-rose-100 dark:border-rose-900 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-rose-700">
                      ⚠️ Missing / Needs Work:
                    </span>
                    <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                      {simEvaluation.whatWasMissing?.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── MODAL 1: ADD WRITTEN QUESTION ── */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg font-bold">
              Add Written Assessment to {currentSet.courseCode}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddManualQuestion} className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Problem Prompt</Label>
              <Textarea
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                placeholder="e.g. State and explain the Law of Conservation of Energy. Give two distinct practical examples..."
                rows={3}
                className="mt-1 text-xs"
                required
              />
            </div>

            <div>
              <Label className="text-xs font-bold">Model Answer (Academic Benchmark)</Label>
              <Textarea
                value={newModelAnswer}
                onChange={(e) => setNewModelAnswer(e.target.value)}
                placeholder="Comprehensive university-level answer containing all key facts, formulas, and derivations..."
                rows={4}
                className="mt-1 text-xs"
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold">Rubric Benchmark Criteria:</Label>
              <div className="flex flex-wrap gap-1.5">
                {newRubricPoints.map((rb, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 border border-emerald-200"
                  >
                    <span>{rb}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewRubricPoints(newRubricPoints.filter((_, i) => i !== idx))
                      }
                      className="text-emerald-600 hover:text-red-600"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  value={newRubricInput}
                  onChange={(e) => setNewRubricInput(e.target.value)}
                  placeholder="e.g. Discusses conservation in closed systems"
                  className="text-xs h-8"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (newRubricInput.trim()) {
                      setNewRubricPoints([...newRubricPoints, newRubricInput.trim()]);
                      setNewRubricInput("");
                    }
                  }}
                  className="h-8 text-xs shrink-0"
                >
                  Add Point
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Topic</Label>
                <Input
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="e.g. Core Synthesis"
                  className="text-xs mt-1"
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Max Marks</Label>
                <Input
                  type="number"
                  value={newMarks}
                  onChange={(e) => setNewMarks(Number(e.target.value))}
                  className="text-xs mt-1"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                Save Assessment
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 2: EDIT WRITTEN QUESTION ── */}
      {editingQuestion && (
        <Dialog
          open={Boolean(editingQuestion)}
          onOpenChange={(open) => !open && setEditingQuestion(null)}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-lg font-bold">
                Edit Written Assessment
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
              <div>
                <Label className="text-xs font-bold">Prompt</Label>
                <Textarea
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  rows={3}
                  className="mt-1 text-xs"
                  required
                />
              </div>

              <div>
                <Label className="text-xs font-bold">Model Answer</Label>
                <Textarea
                  value={editModelAnswer}
                  onChange={(e) => setEditModelAnswer(e.target.value)}
                  rows={4}
                  className="mt-1 text-xs"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold">Rubric Points:</Label>
                <div className="flex flex-wrap gap-1.5">
                  {editRubricPoints.map((rb, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 border border-emerald-200"
                    >
                      <span>{rb}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditRubricPoints(editRubricPoints.filter((_, i) => i !== idx))
                        }
                        className="text-emerald-600 hover:text-red-600"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={editRubricInput}
                    onChange={(e) => setEditRubricInput(e.target.value)}
                    placeholder="New rubric criterion..."
                    className="text-xs h-8"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (editRubricInput.trim()) {
                        setEditRubricPoints([...editRubricPoints, editRubricInput.trim()]);
                        setEditRubricInput("");
                      }
                    }}
                    className="h-8 text-xs shrink-0"
                  >
                    Add
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold">Topic</Label>
                  <Input
                    value={editTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    className="text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold">Marks</Label>
                  <Input
                    type="number"
                    value={editMarks}
                    onChange={(e) => setEditMarks(Number(e.target.value))}
                    className="text-xs mt-1"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingQuestion(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  Save Changes
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* ── MODAL 3: BATCH AI GENERATOR ── */}
      <Dialog open={isAiBatchOpen} onOpenChange={setIsAiBatchOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="size-5 text-emerald-600" />
              <DialogTitle className="font-serif text-lg font-bold">
                Synthesize Written Assessments with Google Gemini
              </DialogTitle>
            </div>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Target Topic Prompt</Label>
              <Textarea
                value={aiTopicPrompt}
                onChange={(e) => setAiTopicPrompt(e.target.value)}
                placeholder={`Leave blank to use ${currentSet.courseCode}: ${currentSet.title} syllabus, or enter specific exam problem scope...`}
                rows={3}
                className="mt-1 text-xs"
              />
            </div>

            <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900 border border-emerald-200">
              ⚡ Synthesizes university exam descriptive problems, multi-point model solutions, and
              4-tier rubric evaluation criteria.
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAiBatchOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isAiGenerating}
                onClick={handleRunAiBatch}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5"
              >
                {isAiGenerating ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Generating Assessments...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 text-emerald-200" />
                    Generate & Append
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
