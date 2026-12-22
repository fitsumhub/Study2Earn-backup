import {
  Check,
  CheckCircle2,
  Clock,
  Edit,
  Eye,
  FileQuestion,
  HelpCircle,
  Layers,
  Loader2,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAiStudy } from "@/lib/admin-ai-study-store";
import { generateMoreQuizQuestionsFn } from "@/lib/api/ai-study.functions";
import type { StudySetQuizQuestion } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

export function QuizBankAdmin() {
  const { sets: studySets, loading, error, saveSet } = useAdminAiStudy();
  const [selectedSetId, setSelectedSetId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterDifficulty, setFilterDifficulty] = useState<string>("all");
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

  const quizzes = useMemo(() => currentSet?.quizzes || [], [currentSet]);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isAiBatchOpen, setIsAiBatchOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<StudySetQuizQuestion | null>(null);

  // Manual MCQ Form
  const [newQuestion, setNewQuestion] = useState("");
  const [newOptions, setNewOptions] = useState<string[]>(["", "", "", ""]);
  const [newCorrectIdx, setNewCorrectIdx] = useState<number>(0);
  const [newExplanation, setNewExplanation] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [newDifficulty, setNewDifficulty] = useState<"easy" | "medium" | "hard">("medium");

  // Edit MCQ Form
  const [editQuestionText, setEditQuestionText] = useState("");
  const [editOptions, setEditOptions] = useState<string[]>(["", "", "", ""]);
  const [editCorrectIdx, setEditCorrectIdx] = useState<number>(0);
  const [editExplanation, setEditExplanation] = useState("");
  const [editTopic, setEditTopic] = useState("");
  const [editDifficulty, setEditDifficulty] = useState<"easy" | "medium" | "hard">("medium");

  // AI Generator
  const [aiCount, setAiCount] = useState<number>(5);
  const [aiDifficulty, setAiDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [aiTopicPrompt, setAiTopicPrompt] = useState("");
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesQ = q.question.toLowerCase().includes(query);
        const matchesTopic = q.topic?.toLowerCase().includes(query);
        if (!matchesQ && !matchesTopic) return false;
      }
      if (filterDifficulty !== "all" && q.difficulty !== filterDifficulty) return false;
      return true;
    });
  }, [quizzes, searchQuery, filterDifficulty]);

  const handleOpenEdit = (q: StudySetQuizQuestion) => {
    setEditingQuestion(q);
    setEditQuestionText(q.question);
    const opts =
      Array.isArray(q.options) && q.options.length >= 4 ? q.options.slice(0, 4) : ["", "", "", ""];
    setEditOptions(opts);
    setEditCorrectIdx(q.correctIndex ?? 0);
    setEditExplanation(q.explanation || "");
    setEditTopic(q.topic || "");
    setEditDifficulty(q.difficulty || "medium");
  };

  const persistQuizzes = async (nextQuizzes: StudySetQuizQuestion[]): Promise<boolean> => {
    if (!currentSet) return false;
    setIsSaving(true);
    try {
      const res = await saveSet({
        ...currentSet,
        quizzes: nextQuizzes,
        updatedAt: new Date().toISOString(),
      });
      if (!res.ok) {
        toast.error(res.error || "Failed to save quiz changes to database.");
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
    if (!editQuestionText.trim() || editOptions.some((o) => !o.trim())) {
      toast.error("Please enter question prompt and all four options.");
      return;
    }

    const updatedQuizzes = quizzes.map((q) => {
      if (q.id === editingQuestion.id) {
        return {
          ...q,
          question: editQuestionText.trim(),
          options: editOptions.map((o) => o.trim()),
          correctIndex: editCorrectIdx,
          explanation: editExplanation.trim(),
          topic: editTopic.trim() || "Curriculum",
          difficulty: editDifficulty,
        };
      }
      return q;
    });

    if (await persistQuizzes(updatedQuizzes)) {
      toast.success("Updated quiz question in database.");
      setEditingQuestion(null);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!currentSet) return;
    const updatedQuizzes = quizzes.filter((q) => q.id !== questionId);
    if (await persistQuizzes(updatedQuizzes)) {
      toast.success("Removed quiz question.");
    }
  };

  const handleAddManualQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSet) return;
    if (!newQuestion.trim() || newOptions.some((o) => !o.trim())) {
      toast.error("Please enter question prompt and all four options.");
      return;
    }

    const newQ: StudySetQuizQuestion = {
      id: `qz-admin-${Date.now()}`,
      question: newQuestion.trim(),
      options: newOptions.map((o) => o.trim()),
      correctIndex: newCorrectIdx,
      explanation: newExplanation.trim() || "Ground truth academic rationale.",
      topic: newTopic.trim() || "Exam Foundations",
      difficulty: newDifficulty,
    };

    const updatedQuizzes = [...quizzes, newQ];
    if (await persistQuizzes(updatedQuizzes)) {
      setNewQuestion("");
      setNewOptions(["", "", "", ""]);
      setNewCorrectIdx(0);
      setNewExplanation("");
      setNewTopic("");
      setIsAddOpen(false);
      toast.success("Added MCQ to database course question bank.");
    }
  };

  const handleRunAiBatchGeneration = async () => {
    if (!currentSet) return;
    setIsAiGenerating(true);
    try {
      const topicQuery = aiTopicPrompt.trim() || `${currentSet.courseCode}: ${currentSet.title}`;
      const sourceSnippet =
        currentSet.sources?.[0]?.contentSnippet ||
        currentSet.notes?.summary ||
        currentSet.description;

      const res = await generateMoreQuizQuestionsFn({
        data: {
          topic: topicQuery,
          contextText: sourceSnippet,
          count: aiCount,
          difficulty: aiDifficulty,
        },
      });

      if (res && "ok" in res && res.ok === false) {
        const errMsg =
          "error" in res && typeof res.error === "string" ? res.error : "Failed to generate MCQs.";
        toast.error(errMsg);
        return;
      }

      if (res?.data && res.data.length > 0) {
        const newQuestions: StudySetQuizQuestion[] = res.data.map((item, i) => ({
          id: `qz-ai-${Date.now()}-${i}`,
          question: item.question,
          options: item.options,
          correctIndex: item.correctIndex ?? 0,
          explanation: item.explanation || "Curriculum explanation.",
          topic: currentSet.title,
          difficulty: aiDifficulty,
        }));

        const combined = [...quizzes, ...newQuestions];
        if (await persistQuizzes(combined)) {
          toast.success(
            `Generated and saved ${newQuestions.length} MCQs to ${currentSet.courseCode}!`,
          );
          setIsAiBatchOpen(false);
          setAiTopicPrompt("");
        }
      } else {
        toast.error("AI returned empty question pool. Check AI Provider configuration.");
      }
    } catch (err: unknown) {
      console.error("Quiz AI generation error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to synthesize MCQs.");
    } finally {
      setIsAiGenerating(false);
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
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
            <HelpCircle className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                Practice Quiz & MCQ Bank Engine
              </h3>
              <Badge className="bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border-purple-200">
                Module 3
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Govern curriculum multiple-choice questions, correct answers, distractor rationales,
              and exam simulation presets for{" "}
              <code className="text-purple-600 font-mono">/ai-study</code>.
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
                  <span className="font-bold text-purple-600 dark:text-purple-400 mr-1.5">
                    {s.courseCode}
                  </span>
                  {s.title} ({s.quizzes?.length || 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsAiBatchOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold border-purple-300 bg-purple-50/70 text-purple-800 hover:bg-purple-100 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-900"
          >
            <Sparkles className="size-3.5 text-purple-600" />
            Batch AI MCQs
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-xs"
          >
            <Plus className="size-3.5" />
            Add Question
          </Button>
        </div>
      </div>

      {/* ── Filters ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions or topics..."
            className="pl-9 text-xs rounded-xl h-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Select value={filterDifficulty} onValueChange={setFilterDifficulty}>
            <SelectTrigger className="h-9 text-xs rounded-xl w-36">
              <SelectValue placeholder="All Difficulties" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Difficulties</SelectItem>
              <SelectItem value="easy">Easy</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="hard">Hard</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* ── Question Bank List ── */}
      {filteredQuizzes.length === 0 ? (
        <Card className="rounded-3xl border-slate-200 p-8 text-center">
          <p className="text-xs text-slate-500">No MCQs found matching the filters.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredQuizzes.map((q, idx) => (
            <Card
              key={q.id || idx}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs hover:border-purple-300 transition dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-purple-100 font-mono text-xs font-bold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                    {idx + 1}
                  </span>
                  <div className="space-y-1">
                    <p className="font-serif text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {q.question}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <Badge variant="outline" className="text-[10px]">
                        {q.topic || "Exam Core"}
                      </Badge>
                      <Badge
                        className={cn(
                          "text-[9px] font-bold uppercase",
                          q.difficulty === "hard"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : q.difficulty === "easy"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200",
                        )}
                      >
                        {q.difficulty || "medium"}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpenEdit(q)}
                    className="h-7 size-7 p-0 text-slate-500 hover:text-purple-600"
                  >
                    <Edit className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteQuestion(q.id)}
                    className="h-7 size-7 p-0 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>

              {/* Options Grid */}
              <div className="mt-3 grid gap-1.5 pl-8 sm:grid-cols-2">
                {q.options?.map((opt, optIdx) => {
                  const isCorrect = optIdx === q.correctIndex;
                  return (
                    <div
                      key={optIdx}
                      className={cn(
                        "rounded-xl p-2 text-xs border flex items-center justify-between",
                        isCorrect
                          ? "bg-emerald-50 text-emerald-900 border-emerald-300 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                          : "bg-slate-50 text-slate-700 border-slate-100 dark:bg-slate-800/40 dark:text-slate-300 dark:border-slate-800",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-400">
                          {["A", "B", "C", "D"][optIdx]})
                        </span>
                        <span>{opt}</span>
                      </div>
                      {isCorrect && (
                        <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>

              {q.explanation && (
                <div className="mt-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-2.5 text-xs text-slate-600 dark:text-slate-400 pl-8">
                  <strong>Pedagogical Explanation:</strong> {q.explanation}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* ── MODAL 1: ADD QUESTION MANUALLY ── */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg font-bold">
              Add Multiple-Choice Question to {currentSet.courseCode}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddManualQuestion} className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Question Prompt</Label>
              <Textarea
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                placeholder="e.g. Which of the following best defines an inertial reference frame?"
                rows={2}
                className="mt-1 text-xs"
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold">
                Four Options (Mark the radio button for the correct answer):
              </Label>
              {["A", "B", "C", "D"].map((letter, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correct-option"
                    checked={newCorrectIdx === idx}
                    onChange={() => setNewCorrectIdx(idx)}
                    className="size-4 accent-emerald-600"
                    title={`Mark option ${letter} as correct`}
                  />
                  <span className="font-mono text-xs font-bold text-slate-500 w-4">{letter}</span>
                  <Input
                    value={newOptions[idx]}
                    onChange={(e) => {
                      const updated = [...newOptions];
                      updated[idx] = e.target.value;
                      setNewOptions(updated);
                    }}
                    placeholder={`Option ${letter}...`}
                    className="text-xs rounded-xl h-8"
                    required
                  />
                </div>
              ))}
            </div>

            <div>
              <Label className="text-xs font-bold">Explanation & Distractor Rationale</Label>
              <Textarea
                value={newExplanation}
                onChange={(e) => setNewExplanation(e.target.value)}
                placeholder="Why the correct option is true and common reasons students pick the distractors..."
                rows={2}
                className="mt-1 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Topic / Concept</Label>
                <Input
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="e.g. Classical Mechanics"
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Difficulty</Label>
                <Select
                  value={newDifficulty}
                  onValueChange={(v) => setNewDifficulty(v as typeof newDifficulty)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">Easy (Definitions & Facts)</SelectItem>
                    <SelectItem value="medium">Medium (Application & Standard)</SelectItem>
                    <SelectItem value="hard">Hard (Multi-step Derivation)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold"
              >
                Save MCQ
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 2: EDIT QUESTION ── */}
      {editingQuestion && (
        <Dialog
          open={Boolean(editingQuestion)}
          onOpenChange={(open) => !open && setEditingQuestion(null)}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-lg font-bold">Edit Quiz Question</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
              <div>
                <Label className="text-xs font-bold">Question Prompt</Label>
                <Textarea
                  value={editQuestionText}
                  onChange={(e) => setEditQuestionText(e.target.value)}
                  rows={2}
                  className="mt-1 text-xs"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold">
                  Options (Select radio for correct answer):
                </Label>
                {["A", "B", "C", "D"].map((letter, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="edit-correct-option"
                      checked={editCorrectIdx === idx}
                      onChange={() => setEditCorrectIdx(idx)}
                      className="size-4 accent-emerald-600"
                    />
                    <span className="font-mono text-xs font-bold text-slate-500 w-4">{letter}</span>
                    <Input
                      value={editOptions[idx]}
                      onChange={(e) => {
                        const updated = [...editOptions];
                        updated[idx] = e.target.value;
                        setEditOptions(updated);
                      }}
                      className="text-xs rounded-xl h-8"
                      required
                    />
                  </div>
                ))}
              </div>

              <div>
                <Label className="text-xs font-bold">Explanation</Label>
                <Textarea
                  value={editExplanation}
                  onChange={(e) => setEditExplanation(e.target.value)}
                  rows={2}
                  className="mt-1 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold">Topic</Label>
                  <Input
                    value={editTopic}
                    onChange={(e) => setEditTopic(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold">Difficulty</Label>
                  <Select
                    value={editDifficulty}
                    onValueChange={(v) => setEditDifficulty(v as typeof editDifficulty)}
                  >
                    <SelectTrigger className="mt-1 h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="easy">Easy</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="hard">Hard</SelectItem>
                    </SelectContent>
                  </Select>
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
                  className="bg-purple-600 hover:bg-purple-700 text-white font-bold"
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
              <Sparkles className="size-5 text-purple-600" />
              <DialogTitle className="font-serif text-lg font-bold">
                Synthesize MCQs with Google Gemini
              </DialogTitle>
            </div>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Target Topic Prompt</Label>
              <Textarea
                value={aiTopicPrompt}
                onChange={(e) => setAiTopicPrompt(e.target.value)}
                placeholder={`Leave blank to use ${currentSet.courseCode}: ${currentSet.title} syllabus, or enter specific exam subtopic...`}
                rows={3}
                className="mt-1 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Question Count (5, 10, 20, 25)</Label>
                <Select value={String(aiCount)} onValueChange={(v) => setAiCount(Number(v))}>
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5 Questions (Quick Check)</SelectItem>
                    <SelectItem value="10">10 Questions (Standard Quiz)</SelectItem>
                    <SelectItem value="20">20 Questions (Deep Practice)</SelectItem>
                    <SelectItem value="25">25 Questions (Full Exit Exam Blueprint)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-bold">Exam Difficulty</Label>
                <Select
                  value={aiDifficulty}
                  onValueChange={(v) => setAiDifficulty(v as typeof aiDifficulty)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">Easy (Recall & Definition)</SelectItem>
                    <SelectItem value="medium">Medium (Standard Exam)</SelectItem>
                    <SelectItem value="hard">Hard (Synthesis & Problem Solving)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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
                onClick={handleRunAiBatchGeneration}
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs gap-1.5"
              >
                {isAiGenerating ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Generating MCQs...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 text-purple-200" />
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
