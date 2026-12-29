import {
  BookOpen,
  Check,
  Edit,
  Eye,
  FileText,
  GraduationCap,
  Layers,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { MarkdownRenderer } from "@/components/ai-study/MarkdownRenderer";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAiStudy } from "@/lib/admin-ai-study-store";
import { summarizeNotesFn } from "@/lib/api/ai-study.functions";
import type { StudySet, StudySetNotes } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

export function AiNotesManager() {
  const { sets: studySets, loading, error, saveSet } = useAdminAiStudy();
  const [selectedSetId, setSelectedSetId] = useState<string>("");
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

  // Working state for active note fields
  const [summaryDraft, setSummaryDraft] = useState("");
  const [notesObj, setNotesObj] = useState<StudySetNotes | undefined>(undefined);
  const [activeNotesSubTab, setActiveNotesSubTab] = useState<"edit" | "preview">("edit");

  // Sync draft whenever currentSet changes
  useEffect(() => {
    if (currentSet) {
      setSummaryDraft(currentSet.notes?.summary || currentSet.description || "");
      setNotesObj(
        currentSet.notes || {
          summary: currentSet.description || "",
          keyConcepts: [],
          definitions: [],
          formulasAndRules: [],
          studyTips: [],
        },
      );
    }
  }, [currentSet]);

  // AI Regenerator State
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiPromptTopic, setAiPromptTopic] = useState("");
  const [aiDepth, setAiDepth] = useState<"concise" | "standard" | "detailed" | "deep-learning">(
    "detailed",
  );
  const [aiFocus, setAiFocus] = useState<
    "exam-focused" | "conceptual" | "practical" | "quick-revision"
  >("exam-focused");
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);

  // Add Item States
  const [newDefTerm, setNewDefTerm] = useState("");
  const [newDefDesc, setNewDefDesc] = useState("");
  const [newConceptTitle, setNewConceptTitle] = useState("");
  const [newConceptDesc, setNewConceptDesc] = useState("");
  const [newFormulaRule, setNewFormulaRule] = useState("");
  const [newFormulaMeaning, setNewFormulaMeaning] = useState("");
  const [newFormulaMistake, setNewFormulaMistake] = useState("");
  const [newTipText, setNewTipText] = useState("");

  const getCleanNotes = (override?: Partial<StudySetNotes>): StudySetNotes => {
    return {
      summary: summaryDraft.trim(),
      keyConcepts: notesObj?.keyConcepts || [],
      definitions: notesObj?.definitions || [],
      formulasAndRules: notesObj?.formulasAndRules || [],
      studyTips: notesObj?.studyTips || [],
      ...(notesObj || {}),
      ...(override || {}),
    };
  };

  const persistNotes = async (
    updatedNotes: StudySetNotes,
    descriptionOverride?: string,
  ): Promise<boolean> => {
    if (!currentSet) return false;
    setIsSaving(true);
    try {
      const res = await saveSet({
        ...currentSet,
        notes: updatedNotes,
        ...(descriptionOverride !== undefined ? { description: descriptionOverride } : {}),
        updatedAt: new Date().toISOString(),
      });
      if (!res.ok) {
        toast.error(res.error || "Failed to persist academic notes to database.");
        return false;
      }
      setNotesObj(updatedNotes);
      return true;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!currentSet) return;
    const updatedNotes = getCleanNotes({ summary: summaryDraft.trim() });
    const ok = await persistNotes(updatedNotes, summaryDraft.trim().slice(0, 240));
    if (ok) {
      toast.success(`Academic Notes for "${currentSet.title}" saved to database!`);
    }
  };

  const handleAddDefinition = async () => {
    if (!newDefTerm.trim() || !newDefDesc.trim()) {
      toast.error("Please enter both term and definition.");
      return;
    }
    const currentDefs = notesObj?.definitions ? [...notesObj.definitions] : [];
    currentDefs.push({ term: newDefTerm.trim(), definition: newDefDesc.trim() });
    const updated = getCleanNotes({ definitions: currentDefs });
    const ok = await persistNotes(updated);
    if (ok) {
      setNewDefTerm("");
      setNewDefDesc("");
      toast.success("Added definition.");
    }
  };

  const handleDeleteDefinition = async (idx: number) => {
    if (!notesObj?.definitions) return;
    const currentDefs = notesObj.definitions.filter((_, i) => i !== idx);
    const updated = getCleanNotes({ definitions: currentDefs });
    if (await persistNotes(updated)) {
      toast.success("Removed definition.");
    }
  };

  const handleAddConcept = async () => {
    if (!newConceptTitle.trim() || !newConceptDesc.trim()) {
      toast.error("Please enter concept title and explanation.");
      return;
    }
    const currentConcepts = notesObj?.keyConcepts ? [...notesObj.keyConcepts] : [];
    currentConcepts.push({ concept: newConceptTitle.trim(), explanation: newConceptDesc.trim() });
    const updated = getCleanNotes({ keyConcepts: currentConcepts });
    if (await persistNotes(updated)) {
      setNewConceptTitle("");
      setNewConceptDesc("");
      toast.success("Added core concept.");
    }
  };

  const handleDeleteConcept = async (idx: number) => {
    if (!notesObj?.keyConcepts) return;
    const currentConcepts = notesObj.keyConcepts.filter((_, i) => i !== idx);
    const updated = getCleanNotes({ keyConcepts: currentConcepts });
    if (await persistNotes(updated)) {
      toast.success("Removed concept.");
    }
  };

  const handleAddFormula = async () => {
    if (!newFormulaRule.trim()) {
      toast.error("Please enter a formula or governing rule.");
      return;
    }
    const currentFormulas = notesObj?.formulasAndRules ? [...notesObj.formulasAndRules] : [];
    currentFormulas.push({
      title: newFormulaRule.trim(),
      formula: newFormulaRule.trim(),
      explanation: newFormulaMeaning.trim() || "Governing mathematical or physical principle.",
      examTrick: newFormulaMistake.trim() || undefined,
    });
    const updated = getCleanNotes({ formulasAndRules: currentFormulas });
    if (await persistNotes(updated)) {
      setNewFormulaRule("");
      setNewFormulaMeaning("");
      setNewFormulaMistake("");
      toast.success("Added formula / rule.");
    }
  };

  const handleDeleteFormula = async (idx: number) => {
    if (!notesObj?.formulasAndRules) return;
    const currentFormulas = notesObj.formulasAndRules.filter((_, i) => i !== idx);
    const updated = getCleanNotes({ formulasAndRules: currentFormulas });
    if (await persistNotes(updated)) {
      toast.success("Removed formula.");
    }
  };

  const handleAddTip = async () => {
    if (!newTipText.trim()) return;
    const currentTips = notesObj?.studyTips ? [...notesObj.studyTips] : [];
    currentTips.push(newTipText.trim());
    const updated = getCleanNotes({ studyTips: currentTips });
    if (await persistNotes(updated)) {
      setNewTipText("");
      toast.success("Added study tip.");
    }
  };

  const handleDeleteTip = async (idx: number) => {
    if (!notesObj?.studyTips) return;
    const currentTips = notesObj.studyTips.filter((_, i) => i !== idx);
    const updated = getCleanNotes({ studyTips: currentTips });
    if (await persistNotes(updated)) {
      toast.success("Removed study tip.");
    }
  };

  // Run AI Summarizer & Persist Notes to Postgres
  const handleRunAiNotesGeneration = async () => {
    if (!currentSet) return;
    setIsAiGenerating(true);
    try {
      const sourceSnippet =
        currentSet.sources?.[0]?.contentSnippet || currentSet.description || currentSet.title;
      const combinedPrompt = aiPromptTopic.trim()
        ? `${aiPromptTopic.trim()}\n\nCourse Context: ${currentSet.courseCode} - ${currentSet.title}\n${sourceSnippet}`
        : `Course: ${currentSet.courseCode} - ${currentSet.title}\nSubject: ${currentSet.subject}\n\nReference Material:\n${sourceSnippet}`;

      const res = await summarizeNotesFn({
        data: {
          text: combinedPrompt,
          titleHint: currentSet.title,
          subjectHint: currentSet.subject,
          depth: aiDepth,
          focus: aiFocus,
          language: "en",
        },
      });

      if (res && "ok" in res && res.ok === false) {
        const errMsg =
          "error" in res && typeof res.error === "string"
            ? res.error
            : "Failed to synthesize academic notes.";
        toast.error(errMsg);
        return;
      }

      if (res?.data) {
        const generatedNotes: StudySetNotes = {
          summary: res.data.summary || currentSet.description,
          keyConcepts: res.data.keyConcepts || [],
          definitions: res.data.definitions || [],
          formulasAndRules: res.data.formulasAndRules || [],
          studyTips: res.data.studyTips || [],
          classificationsAndCategories: res.data.classificationsAndCategories,
          processesAndWorkflows: res.data.processesAndWorkflows,
          commonConfusions: res.data.commonConfusions,
        };

        setSummaryDraft(generatedNotes.summary);
        const ok = await persistNotes(generatedNotes, generatedNotes.summary.slice(0, 240));
        if (ok) {
          toast.success(`Synthesized and saved comprehensive monograph for "${currentSet.title}"!`);
          setIsGeneratorOpen(false);
        }
      } else {
        toast.error("Generation returned empty response. Check AI Provider configuration.");
      }
    } catch (err: unknown) {
      console.error("AI Notes synthesis error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to synthesize academic notes.");
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Generate markdown representation for preview
  const previewMarkdown = useMemo(() => {
    if (!currentSet) return "";
    let md = `# ${currentSet.courseCode}: ${currentSet.title}\n\n`;
    md += `> **High-Yield Course Summary:** ${summaryDraft || currentSet.description}\n\n`;

    if (notesObj?.keyConcepts && notesObj.keyConcepts.length > 0) {
      md += `## Foundational Core Concepts\n\n`;
      notesObj.keyConcepts.forEach((kc) => {
        md += `* **${kc.concept}:** ${kc.explanation}\n`;
      });
      md += `\n`;
    }

    if (notesObj?.definitions && notesObj.definitions.length > 0) {
      md += `## Academic Lexicon & Terminology\n\n`;
      notesObj.definitions.forEach((def) => {
        md += `* **${def.term}:** ${def.definition}\n`;
      });
      md += `\n`;
    }

    if (notesObj?.formulasAndRules && notesObj.formulasAndRules.length > 0) {
      md += `## Governing Formulas & Quantitative Axioms\n\n`;
      notesObj.formulasAndRules.forEach((f) => {
        const formulaText = f.formula || f.title;
        md += `$$ ${formulaText} $$\n`;
        md += `* **Interpretation:** ${f.explanation}\n`;
        if (f.examTrick) {
          md += `> **Examiner Trap:** ${f.examTrick}\n`;
        }
        md += `\n`;
      });
    }

    if (notesObj?.studyTips && notesObj.studyTips.length > 0) {
      md += `## High-Yield University Exam Tips\n\n`;
      notesObj.studyTips.forEach((tip) => {
        md += `> **Exam Tip:** ${tip}\n\n`;
      });
    }

    return md;
  }, [currentSet, summaryDraft, notesObj]);

  if (!currentSet) {
    return (
      <Card className="rounded-3xl border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-500">
          {loading
            ? "Loading database curricula..."
            : error
              ? error
              : "No study sets found in Postgres. Create or upload one in Curricula or Document Ingestion."}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Header Selector & Actions ── */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <FileText className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                Academic Notes & Monograph Studio
              </h3>
              <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200">
                Module 1
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Govern structured 7-part chapter monograph, definitions, formulas, and examiner tips
              for students on <code className="text-blue-600 font-mono">/ai-study</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Study Set Selector */}
          <Select value={selectedSetId} onValueChange={setSelectedSetId}>
            <SelectTrigger className="w-[260px] h-9 text-xs rounded-xl font-semibold border-slate-200 dark:border-slate-700">
              <SelectValue placeholder="Select course..." />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {studySets.map((s) => (
                <SelectItem key={s.id} value={s.id} className="text-xs">
                  <span className="font-bold text-blue-700 dark:text-blue-400 mr-1.5">
                    {s.courseCode}
                  </span>
                  {s.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsGeneratorOpen(!isGeneratorOpen)}
            className="rounded-xl gap-1.5 text-xs font-bold border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900"
          >
            <Sparkles className="size-3.5 text-blue-600" />
            AI Monograph Synthesizer
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleSaveNotes}
            disabled={isSaving}
            className="rounded-xl gap-1.5 text-xs font-bold bg-brand-navy hover:bg-brand-navy/90 text-white shadow-xs"
          >
            <Save className="size-3.5" />
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>

      {/* ── AI Generator Drawer / Card ── */}
      {isGeneratorOpen && (
        <Card className="rounded-3xl border-2 border-blue-200 bg-gradient-to-br from-blue-50/40 via-white to-indigo-50/30 p-6 dark:border-blue-900/60 dark:bg-slate-900 shadow-md animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-blue-100 dark:border-blue-900/40">
            <div className="flex items-center gap-2">
              <Sparkles className="size-5 text-blue-600" />
              <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                Generate Academic Monograph with Active AI Engine
              </h4>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsGeneratorOpen(false)}
              className="rounded-lg h-7 text-xs"
            >
              Cancel
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 pt-4">
            <div className="sm:col-span-2 space-y-2">
              <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Topic Prompt or Additional Lecture Excerpt (Optional)
              </Label>
              <Textarea
                value={aiPromptTopic}
                onChange={(e) => setAiPromptTopic(e.target.value)}
                placeholder={`Leave blank to use ${currentSet.courseCode}: ${currentSet.title} default syllabus, or paste specific lecture transcript here...`}
                rows={3}
                className="rounded-xl text-xs bg-white dark:bg-slate-950"
              />
            </div>

            <div className="space-y-3">
              <div>
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Monograph Depth
                </Label>
                <Select value={aiDepth} onValueChange={(v) => setAiDepth(v as typeof aiDepth)}>
                  <SelectTrigger className="h-8 text-xs rounded-xl mt-1 bg-white dark:bg-slate-950">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="concise">Concise (High-Yield Overview)</SelectItem>
                    <SelectItem value="detailed">Detailed (Full University Level)</SelectItem>
                    <SelectItem value="comprehensive">
                      Comprehensive (Derivations & Examples)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Pedagogical Focus
                </Label>
                <Select value={aiFocus} onValueChange={(v) => setAiFocus(v as typeof aiFocus)}>
                  <SelectTrigger className="h-8 text-xs rounded-xl mt-1 bg-white dark:bg-slate-950">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exam-focused">Exam-Focused (Scoring & Traps)</SelectItem>
                    <SelectItem value="general">Foundational General</SelectItem>
                    <SelectItem value="definitions-only">Glossary & Definitions First</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="button"
                disabled={isAiGenerating}
                onClick={handleRunAiNotesGeneration}
                className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1.5 shadow-sm mt-2"
              >
                {isAiGenerating ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Synthesizing Monograph...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 text-amber-300" />
                    Synthesize & Overwrite
                  </>
                )}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* ── Sub-Tab Switcher: Edit Fields vs Live Student Preview ── */}
      <Tabs
        value={activeNotesSubTab}
        onValueChange={(v) => setActiveNotesSubTab(v as typeof activeNotesSubTab)}
      >
        <TabsList className="grid w-full sm:w-64 grid-cols-2 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
          <TabsTrigger value="edit" className="rounded-lg text-xs gap-1.5">
            <Edit className="size-3.5" />
            Field Editor
          </TabsTrigger>
          <TabsTrigger value="preview" className="rounded-lg text-xs gap-1.5">
            <Eye className="size-3.5" />
            Live Student Preview
          </TabsTrigger>
        </TabsList>

        {/* ── SUBTAB 1: FIELD EDITORS ── */}
        <TabsContent value="edit" className="space-y-6 mt-4">
          {/* Executive Summary Section */}
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Executive Summary & Learning Overview
              </Label>
              <span className="text-[11px] text-slate-400 font-mono">
                {summaryDraft.length} chars
              </span>
            </div>
            <Textarea
              value={summaryDraft}
              onChange={(e) => setSummaryDraft(e.target.value)}
              rows={4}
              placeholder="Comprehensive executive summary of the lecture..."
              className="rounded-2xl text-xs leading-relaxed"
            />
          </Card>

          {/* Definitions Table Section */}
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. Academic Lexicon & Definitions ({notesObj?.definitions?.length || 0})
                </Label>
                <p className="text-[11px] text-slate-400">
                  Formal university definitions tested in exit exams
                </p>
              </div>
            </div>

            {/* Existing Definitions List */}
            <div className="space-y-2">
              {notesObj?.definitions?.map((def, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="space-y-0.5">
                    <span className="font-bold text-xs text-blue-900 dark:text-blue-300">
                      {def.term}
                    </span>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {def.definition}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteDefinition(idx)}
                    className="h-7 size-7 p-0 text-slate-400 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            {/* Add New Definition */}
            <div className="rounded-2xl border border-dashed border-slate-200 p-3.5 space-y-2.5 dark:border-slate-700">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Add New Term:
              </span>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  value={newDefTerm}
                  onChange={(e) => setNewDefTerm(e.target.value)}
                  placeholder="Term (e.g., Inertia)"
                  className="rounded-xl text-xs"
                />
                <Input
                  value={newDefDesc}
                  onChange={(e) => setNewDefDesc(e.target.value)}
                  placeholder="Formal academic definition..."
                  className="sm:col-span-2 rounded-xl text-xs"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddDefinition}
                className="rounded-xl text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5" />
                Add Definition
              </Button>
            </div>
          </Card>

          {/* Key Concepts Section */}
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  3. Foundational Core Concepts ({notesObj?.keyConcepts?.length || 0})
                </Label>
                <p className="text-[11px] text-slate-400">Deep progressive conceptual models</p>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {notesObj?.keyConcepts?.map((kc, idx) => (
                <div
                  key={idx}
                  className="relative rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {kc.concept}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteConcept(idx)}
                      className="text-slate-400 hover:text-red-600 transition"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {kc.explanation}
                  </p>
                </div>
              ))}
            </div>

            {/* Add New Concept */}
            <div className="rounded-2xl border border-dashed border-slate-200 p-3.5 space-y-2.5 dark:border-slate-700">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Add New Concept:
              </span>
              <div className="space-y-2">
                <Input
                  value={newConceptTitle}
                  onChange={(e) => setNewConceptTitle(e.target.value)}
                  placeholder="Concept Title (e.g., Conservation of Momentum)"
                  className="rounded-xl text-xs"
                />
                <Textarea
                  value={newConceptDesc}
                  onChange={(e) => setNewConceptDesc(e.target.value)}
                  placeholder="Detailed theoretical explanation..."
                  rows={2}
                  className="rounded-xl text-xs"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddConcept}
                className="rounded-xl text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5" />
                Add Concept
              </Button>
            </div>
          </Card>

          {/* Formulas & Rules Section */}
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  4. Governing Formulas & Quantitative Axioms (
                  {notesObj?.formulasAndRules?.length || 0})
                </Label>
                <p className="text-[11px] text-slate-400">
                  Mathematical derivations and calculation shortcuts
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {notesObj?.formulasAndRules?.map((fm, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-2 dark:border-amber-900/60 dark:bg-amber-950/20"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-amber-900 dark:text-amber-300">
                      {fm.formula || fm.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteFormula(idx)}
                      className="text-slate-400 hover:text-red-600 transition"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <strong>Interpretation:</strong> {fm.explanation}
                  </p>
                  {fm.examTrick && (
                    <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                      ⚠️ <strong>Trap:</strong> {fm.examTrick}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Add New Formula */}
            <div className="rounded-2xl border border-dashed border-amber-300/80 p-3.5 space-y-2.5 dark:border-amber-900/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                Add Formula or Quantitative Law:
              </span>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  value={newFormulaRule}
                  onChange={(e) => setNewFormulaRule(e.target.value)}
                  placeholder="Formula (e.g. F = m * a)"
                  className="font-mono rounded-xl text-xs"
                />
                <Input
                  value={newFormulaMeaning}
                  onChange={(e) => setNewFormulaMeaning(e.target.value)}
                  placeholder="Interpretation / Variables..."
                  className="rounded-xl text-xs"
                />
                <Input
                  value={newFormulaMistake}
                  onChange={(e) => setNewFormulaMistake(e.target.value)}
                  placeholder="Examiner trap / common mistake..."
                  className="rounded-xl text-xs"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddFormula}
                className="rounded-xl text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5" />
                Add Formula
              </Button>
            </div>
          </Card>

          {/* Exam Tips Section */}
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              5. High-Yield Exam Tips & Scoring Guidelines ({notesObj?.studyTips?.length || 0})
            </Label>
            <div className="space-y-2">
              {notesObj?.studyTips?.map((tip, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-indigo-50/50 p-2.5 dark:border-slate-800 dark:bg-indigo-950/20"
                >
                  <span className="text-xs text-indigo-900 dark:text-indigo-200">🎯 {tip}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteTip(idx)}
                    className="text-slate-400 hover:text-red-600 transition"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Input
                value={newTipText}
                onChange={(e) => setNewTipText(e.target.value)}
                placeholder="New exam strategy or mnemonic..."
                className="rounded-xl text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddTip}
                className="rounded-xl text-xs shrink-0"
              >
                Add Tip
              </Button>
            </div>
          </Card>
        </TabsContent>

        {/* ── SUBTAB 2: LIVE PREVIEW ── */}
        <TabsContent value="preview" className="mt-4">
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-6 sm:p-8 bg-white dark:bg-slate-900 shadow-sm">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                Exact Student Rendering on /ai-study
              </Badge>
              <a
                href={`/ai-study?set=${currentSet.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-blue-600 hover:underline"
              >
                Open in Student Tab →
              </a>
            </div>
            <MarkdownRenderer content={previewMarkdown} />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
