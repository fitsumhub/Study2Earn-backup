import {
  Check,
  CheckCircle2,
  Edit,
  Eye,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  SpellCheck,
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
import { generateMoreFillBlanksFn } from "@/lib/api/ai-study.functions";
import type { StudySetFillBlank } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

export function FillBlanksAdmin() {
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

  const blanks = useMemo(() => currentSet?.fillBlanks || [], [currentSet]);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isAiBatchOpen, setIsAiBatchOpen] = useState(false);
  const [editingBlank, setEditingBlank] = useState<StudySetFillBlank | null>(null);

  // Manual Form
  const [newSentence, setNewSentence] = useState("");
  const [newTargetAnswer, setNewTargetAnswer] = useState("");
  const [newAlternatives, setNewAlternatives] = useState("");
  const [newHint, setNewHint] = useState("");
  const [newExplanation, setNewExplanation] = useState("");
  const [newTopic, setNewTopic] = useState("");

  // Edit Form
  const [editSentence, setEditSentence] = useState("");
  const [editTargetAnswer, setEditTargetAnswer] = useState("");
  const [editAlternatives, setEditAlternatives] = useState("");
  const [editHint, setEditHint] = useState("");
  const [editExplanation, setEditExplanation] = useState("");
  const [editTopic, setEditTopic] = useState("");

  // AI Generator
  const [aiCount, setAiCount] = useState<number>(5);
  const [aiTopicPrompt, setAiTopicPrompt] = useState("");
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  const filteredBlanks = useMemo(() => {
    return blanks.filter((b) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesSentence = b.sentenceWithBlank.toLowerCase().includes(query);
        const matchesAns = b.blankAnswer.toLowerCase().includes(query);
        const matchesTopic = b.topic?.toLowerCase().includes(query);
        if (!matchesSentence && !matchesAns && !matchesTopic) return false;
      }
      return true;
    });
  }, [blanks, searchQuery]);

  const handleOpenEdit = (b: StudySetFillBlank) => {
    setEditingBlank(b);
    setEditSentence(b.sentenceWithBlank);
    setEditTargetAnswer(b.blankAnswer);
    setEditAlternatives(b.acceptedAlternatives ? b.acceptedAlternatives.join(", ") : "");
    setEditHint(b.hint || "");
    setEditExplanation(b.explanation || "");
    setEditTopic(b.topic || "");
  };

  const persistBlanks = async (nextBlanks: StudySetFillBlank[]): Promise<boolean> => {
    if (!currentSet) return false;
    setIsSaving(true);
    try {
      const res = await saveSet({
        ...currentSet,
        fillBlanks: nextBlanks,
        updatedAt: new Date().toISOString(),
      });
      if (!res.ok) {
        toast.error(res.error || "Failed to persist cloze items to database.");
        return false;
      }
      return true;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSet || !editingBlank) return;
    if (!editSentence.trim() || !editTargetAnswer.trim()) {
      toast.error("Please provide both sentence and target blank answer.");
      return;
    }
    if (!editSentence.includes("[blank]") && !editSentence.includes("____")) {
      toast.error("Sentence must contain '[blank]' token.");
      return;
    }

    const alts = editAlternatives
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const updated = blanks.map((b) => {
      if (b.id === editingBlank.id) {
        return {
          ...b,
          sentenceWithBlank: editSentence.trim(),
          blankAnswer: editTargetAnswer.trim(),
          acceptedAlternatives: alts.length > 0 ? alts : undefined,
          hint: editHint.trim() || undefined,
          explanation: editExplanation.trim(),
          topic: editTopic.trim() || "Terminology",
        };
      }
      return b;
    });

    if (await persistBlanks(updated)) {
      toast.success("Updated cloze test in database.");
      setEditingBlank(null);
    }
  };

  const handleDeleteBlank = async (id: string) => {
    if (!currentSet) return;
    const updated = blanks.filter((b) => b.id !== id);
    if (await persistBlanks(updated)) {
      toast.success("Removed fill-in-the-blank item.");
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSet) return;
    if (!newSentence.trim() || !newTargetAnswer.trim()) {
      toast.error("Please provide sentence and target answer.");
      return;
    }

    let sentenceFixed = newSentence.trim();
    if (!sentenceFixed.includes("[blank]")) {
      sentenceFixed = `${sentenceFixed} [blank]`;
    }

    const alts = newAlternatives
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const newB: StudySetFillBlank = {
      id: `fb-admin-${Date.now()}`,
      sentenceWithBlank: sentenceFixed,
      blankAnswer: newTargetAnswer.trim(),
      acceptedAlternatives: alts.length > 0 ? alts : undefined,
      hint: newHint.trim() || undefined,
      explanation: newExplanation.trim() || "Standard academic terminology.",
      topic: newTopic.trim() || "Vocabulary & Axioms",
    };

    if (await persistBlanks([...blanks, newB])) {
      setNewSentence("");
      setNewTargetAnswer("");
      setNewAlternatives("");
      setNewHint("");
      setNewExplanation("");
      setNewTopic("");
      setIsAddOpen(false);
      toast.success("Added fill-in-the-blank item to database.");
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

      const res = await generateMoreFillBlanksFn({
        data: {
          topic: topicQuery,
          contextText: sourceSnippet,
          count: aiCount,
        },
      });

      if (res && "ok" in res && res.ok === false) {
        const errMsg =
          "error" in res && typeof res.error === "string"
            ? res.error
            : "Failed to generate cloze tests.";
        toast.error(errMsg);
        return;
      }

      if (res?.data && res.data.length > 0) {
        const newItems: StudySetFillBlank[] = res.data.map((item, i) => ({
          id: `fb-ai-${Date.now()}-${i}`,
          sentenceWithBlank: item.sentenceWithBlank,
          blankAnswer: item.blankAnswer,
          acceptedAlternatives: item.acceptedAlternatives,
          hint: item.hint,
          explanation: item.explanation || "Curriculum terminology.",
          topic: currentSet.title,
        }));

        const combined = [...blanks, ...newItems];
        if (await persistBlanks(combined)) {
          toast.success(
            `Generated and saved ${newItems.length} cloze questions to ${currentSet.courseCode}!`,
          );
          setIsAiBatchOpen(false);
          setAiTopicPrompt("");
        }
      } else {
        toast.error("AI returned empty fill-in-the-blank items. Check AI Provider configuration.");
      }
    } catch (err: unknown) {
      console.error("Fill-in-the-blanks AI generation error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to synthesize cloze tests.");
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
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-teal-500/10 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
            <SpellCheck className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                Fill in the Blanks (Cloze Recall Engine)
              </h3>
              <Badge className="bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300 border-teal-200">
                Module 6
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Govern cloze sentence blanks, target answers, synonym matching, and context hints for{" "}
              <code className="text-teal-600 font-mono">/ai-study</code>.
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
                  <span className="font-bold text-teal-600 dark:text-teal-400 mr-1.5">
                    {s.courseCode}
                  </span>
                  {s.title} ({s.fillBlanks?.length || 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsAiBatchOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold border-teal-300 bg-teal-50/70 text-teal-800 hover:bg-teal-100 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900"
          >
            <Sparkles className="size-3.5 text-teal-600" />
            Batch AI Cloze
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
          >
            <Plus className="size-3.5" />
            Add Blank Item
          </Button>
        </div>
      </div>

      {/* ── Search & Filter ── */}
      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search sentence or target answer..."
          className="pl-9 text-xs rounded-xl h-9"
        />
      </div>

      {/* ── Cloze List ── */}
      {filteredBlanks.length === 0 ? (
        <Card className="rounded-3xl border-slate-200 p-8 text-center">
          <p className="text-xs text-slate-500">No cloze questions found.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredBlanks.map((b, idx) => {
            // Render sentence with illuminated [blank] highlight
            const parts = b.sentenceWithBlank.split("[blank]");
            return (
              <Card
                key={b.id || idx}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs hover:border-teal-300 transition dark:border-slate-800 dark:bg-slate-900 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-teal-100 font-mono text-xs font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                      {idx + 1}
                    </span>
                    <div className="space-y-1.5">
                      <p className="font-serif text-sm text-slate-900 dark:text-white leading-relaxed">
                        {parts.map((p, pIdx) => (
                          <span key={pIdx}>
                            {p}
                            {pIdx < parts.length - 1 && (
                              <span className="inline-flex items-center mx-1 rounded-md bg-teal-100 px-2 py-0.5 font-mono text-xs font-bold text-teal-800 border border-teal-300 dark:bg-teal-950 dark:text-teal-300">
                                [blank: {b.blankAnswer}]
                              </span>
                            )}
                          </span>
                        ))}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950 px-2.5 py-0.5 rounded-lg border border-teal-200">
                          Target:{" "}
                          <strong className="underline underline-offset-2">{b.blankAnswer}</strong>
                        </span>

                        {b.acceptedAlternatives && b.acceptedAlternatives.length > 0 && (
                          <span className="text-slate-500 text-[11px]">
                            Alternatives: {b.acceptedAlternatives.join(", ")}
                          </span>
                        )}

                        {b.hint && (
                          <span className="text-amber-700 dark:text-amber-400 text-[11px] italic">
                            Hint: {b.hint}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenEdit(b)}
                      className="h-7 size-7 p-0 text-slate-500 hover:text-teal-600"
                    >
                      <Edit className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteBlank(b.id)}
                      className="h-7 size-7 p-0 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>

                {b.explanation && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-2 text-xs text-slate-600 dark:text-slate-400 pl-8">
                    <strong>Rationale:</strong> {b.explanation}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* ── MODAL 1: ADD CLOZE ── */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg font-bold">
              Add Fill-in-the-Blank to {currentSet.courseCode}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddManual} className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Sentence with [blank] token</Label>
              <Textarea
                value={newSentence}
                onChange={(e) => setNewSentence(e.target.value)}
                placeholder="e.g. In Newtonian mechanics, [blank] is the resistance of an object to changes in its state of motion."
                rows={3}
                className="mt-1 text-xs"
                required
              />
              <span className="text-[10px] text-slate-400">
                Note: Use <code>[blank]</code> where the student needs to type the missing keyword.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Target Answer</Label>
                <Input
                  value={newTargetAnswer}
                  onChange={(e) => setNewTargetAnswer(e.target.value)}
                  placeholder="e.g. inertia"
                  className="mt-1 text-xs"
                  required
                />
              </div>

              <div>
                <Label className="text-xs font-bold">Accepted Synonyms (Comma-separated)</Label>
                <Input
                  value={newAlternatives}
                  onChange={(e) => setNewAlternatives(e.target.value)}
                  placeholder="e.g. mass inertia, rotational inertia"
                  className="mt-1 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Student Hint (Optional)</Label>
                <Input
                  value={newHint}
                  onChange={(e) => setNewHint(e.target.value)}
                  placeholder="e.g. Starts with 'I'"
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Topic</Label>
                <Input
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="e.g. Mechanics"
                  className="mt-1 text-xs"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-bold">Explanation</Label>
              <Textarea
                value={newExplanation}
                onChange={(e) => setNewExplanation(e.target.value)}
                placeholder="Why this term is correct..."
                rows={2}
                className="mt-1 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
              >
                Save Item
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 2: EDIT CLOZE ── */}
      {editingBlank && (
        <Dialog
          open={Boolean(editingBlank)}
          onOpenChange={(open) => !open && setEditingBlank(null)}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-lg font-bold">
                Edit Cloze Recall Item
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
              <div>
                <Label className="text-xs font-bold">Sentence (must contain [blank])</Label>
                <Textarea
                  value={editSentence}
                  onChange={(e) => setEditSentence(e.target.value)}
                  rows={3}
                  className="mt-1 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold">Target Answer</Label>
                  <Input
                    value={editTargetAnswer}
                    onChange={(e) => setEditTargetAnswer(e.target.value)}
                    className="mt-1 text-xs"
                    required
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold">Synonyms (Comma-separated)</Label>
                  <Input
                    value={editAlternatives}
                    onChange={(e) => setEditAlternatives(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold">Hint</Label>
                  <Input
                    value={editHint}
                    onChange={(e) => setEditHint(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold">Topic</Label>
                  <Input
                    value={editTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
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

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingBlank(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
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
              <Sparkles className="size-5 text-teal-600" />
              <DialogTitle className="font-serif text-lg font-bold">
                Synthesize Cloze Recalls with Google Gemini
              </DialogTitle>
            </div>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Target Topic Prompt</Label>
              <Textarea
                value={aiTopicPrompt}
                onChange={(e) => setAiTopicPrompt(e.target.value)}
                placeholder={`Leave blank to use ${currentSet.courseCode}: ${currentSet.title} syllabus, or enter specific terminology scope...`}
                rows={3}
                className="mt-1 text-xs"
              />
            </div>

            <div className="rounded-xl bg-teal-50 p-3 text-xs text-teal-900 border border-teal-200">
              ⚡ Synthesizes active recall cloze sentences with primary answers, accepted
              alternative synonyms, and hints.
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
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs gap-1.5"
              >
                {isAiGenerating ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Generating Cloze Items...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 text-teal-200" />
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
