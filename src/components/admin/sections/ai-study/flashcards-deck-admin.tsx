import {
  Brain,
  Check,
  ChevronDown,
  Download,
  Edit,
  Eye,
  Flame,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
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
import { generateMoreFlashcardsFn } from "@/lib/api/ai-study.functions";
import type { FlashcardMastery, StudySetFlashcard } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

export function FlashcardsDeckAdmin() {
  const { sets: studySets, loading, error, saveSet } = useAdminAiStudy();
  const [selectedSetId, setSelectedSetId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTopic, setFilterTopic] = useState("all");
  const [filterMastery, setFilterMastery] = useState<string>("all");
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

  // Modals
  const [isAddCardOpen, setIsAddCardOpen] = useState(false);
  const [isAiBatchOpen, setIsAiBatchOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<StudySetFlashcard | null>(null);

  // Form states for manual card
  const [newFront, setNewFront] = useState("");
  const [newBack, setNewBack] = useState("");
  const [newTopic, setNewTopic] = useState("");

  // Edit card form states
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [editTopic, setEditTopic] = useState("");

  // AI Generator state
  const [aiCount, setAiCount] = useState<number>(10);
  const [aiDifficulty, setAiDifficulty] = useState<"easy" | "intermediate" | "advanced" | "mixed">(
    "mixed",
  );
  const [aiTopicPrompt, setAiTopicPrompt] = useState("");
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  // Stats
  const cards = useMemo(() => currentSet?.flashcards || [], [currentSet]);
  const totalCards = cards.length;
  const masteredCount = cards.filter((c) => c.mastery === "mastered").length;
  const familiarCount = cards.filter((c) => c.mastery === "familiar").length;
  const learningCount = cards.filter((c) => c.mastery === "learning").length;
  const unfamiliarCount = cards.filter((c) => c.mastery === "unfamiliar" || !c.mastery).length;

  const topicsList = useMemo(() => {
    const s = new Set<string>();
    cards.forEach((c) => {
      if (c.topic) s.add(c.topic);
    });
    return Array.from(s);
  }, [cards]);

  const filteredCards = useMemo(() => {
    return cards.filter((card) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesFront = card.front.toLowerCase().includes(q);
        const matchesBack = card.back.toLowerCase().includes(q);
        const matchesTopic = card.topic?.toLowerCase().includes(q);
        if (!matchesFront && !matchesBack && !matchesTopic) return false;
      }
      if (filterTopic !== "all" && card.topic !== filterTopic) return false;
      if (filterMastery !== "all" && card.mastery !== filterMastery) return false;
      return true;
    });
  }, [cards, searchQuery, filterTopic, filterMastery]);

  const handleOpenEdit = (card: StudySetFlashcard) => {
    setEditingCard(card);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditTopic(card.topic || "");
  };

  const persistFlashcards = async (nextCards: StudySetFlashcard[]): Promise<boolean> => {
    if (!currentSet) return false;
    setIsSaving(true);
    try {
      const res = await saveSet({
        ...currentSet,
        flashcards: nextCards,
        updatedAt: new Date().toISOString(),
      });
      if (!res.ok) {
        toast.error(res.error || "Failed to persist flashcards to database.");
        return false;
      }
      return true;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSet || !editingCard) return;
    if (!editFront.trim() || !editBack.trim()) {
      toast.error("Please enter both front and back text.");
      return;
    }
    const nextCards = cards.map((card) =>
      card.id === editingCard.id
        ? {
            ...card,
            front: editFront.trim(),
            back: editBack.trim(),
            topic: editTopic.trim() || "General",
          }
        : card,
    );
    if (await persistFlashcards(nextCards)) {
      toast.success("Updated flashcard in database.");
      setEditingCard(null);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!currentSet) return;
    const nextCards = cards.filter((card) => card.id !== cardId);
    if (await persistFlashcards(nextCards)) {
      toast.success("Flashcard removed from deck.");
    }
  };

  const handleAddManualCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSet) return;
    if (!newFront.trim() || !newBack.trim()) {
      toast.error("Please enter both prompt and explanation.");
      return;
    }

    const createdCard: StudySetFlashcard = {
      id: `fc-admin-${Date.now()}`,
      front: newFront.trim(),
      back: newBack.trim(),
      topic: newTopic.trim() || "Core Concepts",
      mastery: "unfamiliar",
      reviewCount: 0,
    };

    if (await persistFlashcards([...cards, createdCard])) {
      setNewFront("");
      setNewBack("");
      setNewTopic("");
      setIsAddCardOpen(false);
      toast.success("Added flashcard to database deck.");
    }
  };

  const handleResetMastery = () => {
    if (!currentSet) return;
    setIsResetConfirmOpen(true);
  };

  const confirmResetMastery = async () => {
    if (!currentSet) return;
    const resetCards = cards.map((c) => ({
      ...c,
      mastery: "unfamiliar" as FlashcardMastery,
      reviewCount: 0,
    }));
    if (await persistFlashcards(resetCards)) {
      setIsResetConfirmOpen(false);
      toast.success("Mastery progress reset to unfamiliar.");
    }
  };

  const handleRunAiBatchGeneration = async () => {
    if (!currentSet) return;
    setIsAiGenerating(true);
    try {
      const topicQuery =
        aiTopicPrompt.trim() ||
        `${currentSet.courseCode}: ${currentSet.title} (Difficulty: ${aiDifficulty})`;
      const sourceSnippet =
        currentSet.sources?.[0]?.contentSnippet ||
        currentSet.notes?.summary ||
        currentSet.description;

      const res = await generateMoreFlashcardsFn({
        data: {
          topic: topicQuery,
          contextText: sourceSnippet,
          count: Math.max(10, aiCount),
        },
      });

      if (res && "ok" in res && res.ok === false) {
        const errMsg =
          "error" in res && typeof res.error === "string"
            ? res.error
            : "Failed to synthesize flashcards.";
        toast.error(errMsg);
        return;
      }

      if (res?.data && res.data.length > 0) {
        const newFlashcards: StudySetFlashcard[] = res.data.map((item, i) => ({
          id: `fc-ai-${Date.now()}-${i}`,
          front: item.front,
          back: item.back,
          topic: item.topic || currentSet.title,
          mastery: "unfamiliar",
          reviewCount: 0,
        }));

        const combined = [...(currentSet.flashcards || []), ...newFlashcards];
        if (await persistFlashcards(combined)) {
          toast.success(
            `Generated and saved ${newFlashcards.length} flashcards to ${currentSet.courseCode}!`,
          );
          setIsAiBatchOpen(false);
          setAiTopicPrompt("");
        }
      } else {
        toast.error("AI returned empty flashcards. Check AI Provider settings.");
      }
    } catch (err: unknown) {
      console.error("Flashcards AI batch generation error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to synthesize flashcards.");
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleExportJson = () => {
    if (!currentSet) return;
    const jsonStr = JSON.stringify(currentSet.flashcards, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentSet.courseCode.replace(/\s+/g, "_")}_flashcards.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Exported flashcards JSON.");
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
      {/* ── Top Bar: Course Selector & Quick Actions ── */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <Brain className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                Flashcards Deck Engineering Studio
              </h3>
              <Badge className="bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200">
                Module 2
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Govern 3D flip card decks, active recall intervals, and batch AI generation for{" "}
              <code className="text-amber-600 font-mono">/ai-study</code>.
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
                  <span className="font-bold text-amber-600 dark:text-amber-400 mr-1.5">
                    {s.courseCode}
                  </span>
                  {s.title} ({s.flashcards?.length || 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsAiBatchOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold border-amber-300 bg-amber-50/70 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900"
          >
            <Sparkles className="size-3.5 text-amber-600" />
            AI Batch Generator
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setIsAddCardOpen(true)}
            className="rounded-xl gap-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
          >
            <Plus className="size-3.5" />
            Add Flashcard
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleExportJson}
            className="rounded-xl h-9 text-xs gap-1 text-slate-600 hover:text-slate-900"
            title="Export JSON"
          >
            <Download className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* ── Deck Mastery Telemetry Bar ── */}
      <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Deck Mastery ({totalCards} Total Cards):
            </span>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300">
                <span className="size-2 rounded-full bg-emerald-500" />
                {masteredCount} Mastered
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 font-bold text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300">
                <span className="size-2 rounded-full bg-blue-500" />
                {familiarCount} Familiar
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300">
                <span className="size-2 rounded-full bg-amber-500" />
                {learningCount} Learning
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300">
                <span className="size-2 rounded-full bg-slate-400" />
                {unfamiliarCount} Unfamiliar
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetMastery}
            className="rounded-xl h-8 text-xs text-slate-400 hover:text-slate-700 gap-1.5"
          >
            <RotateCcw className="size-3" />
            Reset Spaced Repetition Stats
          </Button>
        </div>
      </Card>

      {/* ── Filters & Search ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search prompt, answer, or concept..."
            className="pl-9 text-xs rounded-xl h-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {topicsList.length > 0 && (
            <Select value={filterTopic} onValueChange={setFilterTopic}>
              <SelectTrigger className="h-9 text-xs rounded-xl w-40">
                <SelectValue placeholder="All Topics" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Topics ({topicsList.length})</SelectItem>
                {topicsList.map((t) => (
                  <SelectItem key={t} value={t} className="text-xs">
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select value={filterMastery} onValueChange={setFilterMastery}>
            <SelectTrigger className="h-9 text-xs rounded-xl w-36">
              <SelectValue placeholder="All Mastery" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Mastery</SelectItem>
              <SelectItem value="mastered">Mastered</SelectItem>
              <SelectItem value="familiar">Familiar</SelectItem>
              <SelectItem value="learning">Learning</SelectItem>
              <SelectItem value="unfamiliar">Unfamiliar</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* ── Flashcard Cards Grid ── */}
      {filteredCards.length === 0 ? (
        <Card className="rounded-3xl border-slate-200 p-8 text-center">
          <p className="text-xs text-slate-500">No flashcards matching the filter criteria.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCards.map((card, idx) => (
            <Card
              key={card.id || idx}
              className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs hover:border-amber-400/50 hover:shadow-md transition dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-amber-600">#{idx + 1}</span>
                    <Badge variant="outline" className="text-[10px] font-semibold">
                      {card.topic || "Core"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    {card.mastery === "mastered" ? (
                      <Badge className="bg-emerald-50 text-emerald-700 text-[9px]">Mastered</Badge>
                    ) : card.mastery === "familiar" ? (
                      <Badge className="bg-blue-50 text-blue-700 text-[9px]">Familiar</Badge>
                    ) : card.mastery === "learning" ? (
                      <Badge className="bg-amber-50 text-amber-700 text-[9px]">Learning</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[9px] text-slate-400">
                        Unfamiliar
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Front (Prompt):
                  </span>
                  <p className="font-serif text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    {card.front}
                  </p>
                </div>

                <div className="space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Back (Answer):
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-4">
                    {card.back}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2.5">
                <span className="text-[10px] text-slate-400 font-mono">
                  {card.reviewCount ? `${card.reviewCount} reviews` : "0 reviews"}
                </span>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpenEdit(card)}
                    className="h-7 size-7 p-0 text-slate-500 hover:text-amber-600"
                    title="Edit card"
                  >
                    <Edit className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteCard(card.id)}
                    className="h-7 size-7 p-0 text-slate-400 hover:text-red-600"
                    title="Delete card"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* ── MODAL 1: ADD CARD MANUALLY ── */}
      <Dialog open={isAddCardOpen} onOpenChange={setIsAddCardOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg font-bold">
              Add Flashcard to {currentSet.courseCode}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddManualCard} className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Front (Prompt / Term / Question)</Label>
              <Textarea
                value={newFront}
                onChange={(e) => setNewFront(e.target.value)}
                placeholder="e.g. What is the First Law of Thermodynamics?"
                rows={2}
                className="mt-1 text-xs"
                required
              />
            </div>
            <div>
              <Label className="text-xs font-bold">Back (Answer / Formal Explanation)</Label>
              <Textarea
                value={newBack}
                onChange={(e) => setNewBack(e.target.value)}
                placeholder="e.g. Energy cannot be created or destroyed, only transformed from one form to another..."
                rows={4}
                className="mt-1 text-xs"
                required
              />
            </div>
            <div>
              <Label className="text-xs font-bold">Topic Tag</Label>
              <Input
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="e.g. Thermodynamics, Axioms, Definitions"
                className="mt-1 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAddCardOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold"
              >
                Save Flashcard
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 2: EDIT CARD ── */}
      {editingCard && (
        <Dialog open={Boolean(editingCard)} onOpenChange={(open) => !open && setEditingCard(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="font-serif text-lg font-bold">Edit Flashcard</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
              <div>
                <Label className="text-xs font-bold">Front (Prompt)</Label>
                <Textarea
                  value={editFront}
                  onChange={(e) => setEditFront(e.target.value)}
                  rows={2}
                  className="mt-1 text-xs"
                  required
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Back (Answer)</Label>
                <Textarea
                  value={editBack}
                  onChange={(e) => setEditBack(e.target.value)}
                  rows={4}
                  className="mt-1 text-xs"
                  required
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Topic</Label>
                <Input
                  value={editTopic}
                  onChange={(e) => setEditTopic(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingCard(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-amber-600 hover:bg-amber-700 text-white font-bold"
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
              <Sparkles className="size-5 text-amber-500" />
              <DialogTitle className="font-serif text-lg font-bold">
                Synthesize Flashcards with Google Gemini
              </DialogTitle>
            </div>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold">Target Chapter Topic or Concept Prompt</Label>
              <Textarea
                value={aiTopicPrompt}
                onChange={(e) => setAiTopicPrompt(e.target.value)}
                placeholder={`Leave blank to use "${currentSet.title}" syllabus, or enter specific subtopics...`}
                rows={3}
                className="mt-1 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Quantity (Min 10 Cards)</Label>
                <Select value={String(aiCount)} onValueChange={(v) => setAiCount(Number(v))}>
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 Cards (Minimum Standard)</SelectItem>
                    <SelectItem value="20">20 Cards (Deep Revision)</SelectItem>
                    <SelectItem value="30">30 Cards (Exit Exam Intensive)</SelectItem>
                    <SelectItem value="50">50 Cards (Full Syllabus Coverage)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-bold">Difficulty</Label>
                <Select
                  value={aiDifficulty}
                  onValueChange={(v) => setAiDifficulty(v as typeof aiDifficulty)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">Easy (Definitions First)</SelectItem>
                    <SelectItem value="intermediate">Intermediate (Standard Exam)</SelectItem>
                    <SelectItem value="advanced">Advanced (Deep Analysis)</SelectItem>
                    <SelectItem value="mixed">Mixed (All Levels)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 border border-amber-200">
              ⚡ Generated cards are appended directly to <strong>{currentSet.courseCode}</strong>{" "}
              and become immediately active in the student 3D flashcard viewer.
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
                disabled={isAiGenerating || isSaving}
                onClick={handleRunAiBatchGeneration}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5"
              >
                {isAiGenerating ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Generating Cards...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 text-amber-200" />
                    Generate & Append
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isResetConfirmOpen} onOpenChange={setIsResetConfirmOpen}>
        <DialogContent className="rounded-3xl max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-base">
              Reset Spaced Repetition Mastery?
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            This resets mastery ratings for all {totalCards} flashcards in{" "}
            <strong>{currentSet.courseCode}</strong> back to Unfamiliar in Postgres.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsResetConfirmOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              onClick={confirmResetMastery}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
            >
              {isSaving ? "Resetting..." : "Confirm Reset"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
