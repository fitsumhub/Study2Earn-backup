import {
  AlertTriangle,
  BookOpen,
  Brain,
  CheckCircle2,
  Cpu,
  HelpCircle,
  Loader2,
  Save,
  ShieldAlert,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEFAULT_GENERATION_CONFIGS,
  EXAM_QUESTION_TYPES,
  FLASHCARD_TYPES,
  NOTE_SECTIONS,
  NOTE_SECTION_LABELS,
  SMART_NOTES_PRESETS,
  type AllGenerationConfigs,
  type GenerationFeatureKey,
  type NotesPresetId,
  type SectionMode,
} from "@/lib/ai-prompt-registry";
import {
  getAiGenerationConfigsFn,
  saveAiGenerationConfigFn,
} from "@/lib/api/ai-prompts.functions";
import { cn } from "@/lib/utils";

function DistBadge({ sum }: { sum: number }) {
  const ok = sum === 100;
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-mono text-[10.5px]",
        ok
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold",
      )}
    >
      Total: {sum}% {ok ? "✓" : "(must equal 100%)"}
    </Badge>
  );
}

export function GenerationConfigsPanel() {
  const [configs, setConfigs] = useState<AllGenerationConfigs>(DEFAULT_GENERATION_CONFIGS);
  const [migrationReady, setMigrationReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<GenerationFeatureKey | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAiGenerationConfigsFn();
      if (res.ok) {
        setConfigs(res.data.configs);
        setMigrationReady(res.data.migrationReady);
      } else {
        toast.error(res.error.message || "Could not load generation configs");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveFeature = async (feature: GenerationFeatureKey) => {
    setSaving(feature);
    try {
      const res = await saveAiGenerationConfigFn({
        data: { feature, config: configs[feature] },
      });
      if (!res.ok) {
        toast.error(res.error.message || `Could not save ${feature} settings`);
        return;
      }
      setConfigs((prev) => ({ ...prev, [feature]: res.data.config }));
      toast.success(`Saved ${feature} generation configuration to Postgres`);
    } finally {
      setSaving(null);
    }
  };

  const applyNotesPreset = (id: NotesPresetId) => {
    const preset = SMART_NOTES_PRESETS[id];
    setConfigs((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        ...preset.patch,
        sections: {
          ...prev.notes.sections,
          ...(preset.patch.sections ?? {}),
        },
      },
    }));
    toast.info(`Applied "${preset.label}" preset — click Save to persist`);
  };

  const fcCogSum =
    Number(configs.flashcards.cognitiveDist.foundational) +
    Number(configs.flashcards.cognitiveDist.conceptual) +
    Number(configs.flashcards.cognitiveDist.application);
  const fcDiffSum =
    Number(configs.flashcards.difficultyDist.easy) +
    Number(configs.flashcards.difficultyDist.medium) +
    Number(configs.flashcards.difficultyDist.hard);
  const examDiffSum =
    Number(configs.exam.difficultyDist.easy) +
    Number(configs.exam.difficultyDist.medium) +
    Number(configs.exam.difficultyDist.hard) +
    Number(configs.exam.difficultyDist.expert);

  if (loading) {
    return (
      <Card className="admin-3d-card rounded-2xl p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading unified generation configs…
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {!migrationReady && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
          <p>
            Migration <code className="font-mono">021_ai_prompt_management</code> is pending —
            default generation configs are displayed until the SQL migration is applied.
          </p>
        </div>
      )}

      <Tabs defaultValue="notes" className="w-full space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/40 p-1 rounded-xl w-fit">
          <TabsTrigger value="notes" className="rounded-lg text-xs gap-1.5 font-semibold">
            <BookOpen className="size-3.5" /> Smart Notes
          </TabsTrigger>
          <TabsTrigger value="flashcards" className="rounded-lg text-xs gap-1.5 font-semibold">
            <Brain className="size-3.5" /> Flashcards
          </TabsTrigger>
          <TabsTrigger value="exam" className="rounded-lg text-xs gap-1.5 font-semibold">
            <HelpCircle className="size-3.5" /> Exam Quiz
          </TabsTrigger>
          <TabsTrigger value="shared" className="rounded-lg text-xs gap-1.5 font-semibold">
            <Cpu className="size-3.5" /> Shared Pipeline
          </TabsTrigger>
        </TabsList>

        {/* ── SMART NOTES CONFIG ── */}
        <TabsContent value="notes">
          <Card className="admin-3d-card rounded-2xl bg-card">
            <CardHeader className="border-b border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-serif text-base">
                    Smart Notes Generation Controls
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Independent config for source-grounded academic notes. Saving never affects
                    Flashcards or Exam Quiz.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  disabled={!migrationReady || saving === "notes"}
                  onClick={() => void saveFeature("notes")}
                  className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
                >
                  {saving === "notes" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Smart Notes Config
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-6">
              {/* 5 Real Presets */}
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Academic Writing Presets
                </Label>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {(Object.keys(SMART_NOTES_PRESETS) as NotesPresetId[]).map((id) => {
                    const p = SMART_NOTES_PRESETS[id];
                    const active = configs.notes.preset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => applyNotesPreset(id)}
                        className={cn(
                          "rounded-xl border p-3 text-left transition cursor-pointer",
                          active
                            ? "border-sky-500 bg-sky-500/12 text-sky-900 dark:text-sky-100"
                            : "border-border hover:bg-muted/50",
                        )}
                      >
                        <p className="text-xs font-bold">{p.label}</p>
                        <p className="text-[10.5px] text-muted-foreground mt-1 leading-snug">
                          {p.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Writing Style</Label>
                  <Select
                    value={configs.notes.writingStyle}
                    onValueChange={(v) =>
                      setConfigs((p) => ({
                        ...p,
                        notes: { ...p.notes, writingStyle: v as typeof p.notes.writingStyle },
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="concise">Concise Revision</SelectItem>
                      <SelectItem value="academic">Academic Standard</SelectItem>
                      <SelectItem value="lecturer">Lecturer Narrative</SelectItem>
                      <SelectItem value="exam_drill">Exam Drill</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Explanation Depth</Label>
                  <Select
                    value={configs.notes.explanationDepth}
                    onValueChange={(v) =>
                      setConfigs((p) => ({
                        ...p,
                        notes: {
                          ...p.notes,
                          explanationDepth: v as typeof p.notes.explanationDepth,
                        },
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="brief">Brief</SelectItem>
                      <SelectItem value="standard">Standard</SelectItem>
                      <SelectItem value="deep">Deep</SelectItem>
                      <SelectItem value="exhaustive">Exhaustive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Language</Label>
                  <Select
                    value={configs.notes.language}
                    onValueChange={(v) =>
                      setConfigs((p) => ({
                        ...p,
                        notes: { ...p.notes, language: v as "auto" | "en" | "am" },
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto-detect source</SelectItem>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="am">Amharic (አማርኛ)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Examples per Topic</Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    value={configs.notes.examplesPerTopic}
                    onChange={(e) =>
                      setConfigs((p) => ({
                        ...p,
                        notes: { ...p.notes, examplesPerTopic: Number(e.target.value) },
                      }))
                    }
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ["includeTables", "Include comparison tables"],
                    ["includeDiagrams", "Include diagram descriptions"],
                    ["includePracticalApps", "Practical applications"],
                    ["includePageRefs", "Source page/slide citations"],
                    ["labelAddedExplanations", "Label supplementary explanations"],
                    ["strictSourceGrounding", "Strict source grounding (mandatory)"],
                  ] as const
                ).map(([key, label]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-xl border border-border px-3 py-2.5"
                  >
                    <Label className="text-xs">{label}</Label>
                    <Switch
                      checked={configs.notes[key]}
                      onCheckedChange={(v) =>
                        setConfigs((p) => ({ ...p, notes: { ...p.notes, [key]: v } }))
                      }
                    />
                  </div>
                ))}
              </div>

              {/* 12 Chapter Section Controls */}
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Chapter Section Rules (12 Sections)
                </Label>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {NOTE_SECTIONS.map((sec) => (
                    <div
                      key={sec}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
                    >
                      <span className="text-xs font-medium truncate">
                        {NOTE_SECTION_LABELS[sec]}
                      </span>
                      <Select
                        value={configs.notes.sections[sec]}
                        onValueChange={(mode) =>
                          setConfigs((p) => ({
                            ...p,
                            notes: {
                              ...p.notes,
                              sections: { ...p.notes.sections, [sec]: mode as SectionMode },
                            },
                          }))
                        }
                      >
                        <SelectTrigger className="h-7 w-28 text-[11px] rounded-lg">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="required">Required</SelectItem>
                          <SelectItem value="optional">Optional</SelectItem>
                          <SelectItem value="disabled">Disabled</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── FLASHCARDS CONFIG ── */}
        <TabsContent value="flashcards">
          <Card className="admin-3d-card rounded-2xl bg-card">
            <CardHeader className="border-b border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-serif text-base">
                    Flashcards Generation Studio
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Default count (editable, never hardcoded), 10 card types, and 100%-validated
                    cognitive &amp; difficulty mixes.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  disabled={
                    !migrationReady ||
                    saving === "flashcards" ||
                    fcCogSum !== 100 ||
                    fcDiffSum !== 100
                  }
                  onClick={() => void saveFeature("flashcards")}
                  className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
                >
                  {saving === "flashcards" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Flashcards Config
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Default Cards / Chapter</Label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    value={configs.flashcards.defaultPerChapter}
                    onChange={(e) =>
                      setConfigs((p) => ({
                        ...p,
                        flashcards: {
                          ...p.flashcards,
                          defaultPerChapter: Number(e.target.value),
                        },
                      }))
                    }
                    className="h-9 text-xs rounded-xl font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Minimum Cards</Label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={configs.flashcards.minCards}
                    onChange={(e) =>
                      setConfigs((p) => ({
                        ...p,
                        flashcards: { ...p.flashcards, minCards: Number(e.target.value) },
                      }))
                    }
                    className="h-9 text-xs rounded-xl font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Maximum Cards</Label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    value={configs.flashcards.maxCards}
                    onChange={(e) =>
                      setConfigs((p) => ({
                        ...p,
                        flashcards: { ...p.flashcards, maxCards: Number(e.target.value) },
                      }))
                    }
                    className="h-9 text-xs rounded-xl font-mono"
                  />
                </div>
              </div>

              {/* Cognitive Distribution */}
              <div className="space-y-2 rounded-2xl border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-bold">Cognitive Distribution</Label>
                  <DistBadge sum={fcCogSum} />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(["foundational", "conceptual", "application"] as const).map((k) => (
                    <div key={k} className="space-y-1">
                      <Label className="text-xs capitalize text-muted-foreground">{k} (%)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={configs.flashcards.cognitiveDist[k]}
                        onChange={(e) =>
                          setConfigs((p) => ({
                            ...p,
                            flashcards: {
                              ...p.flashcards,
                              cognitiveDist: {
                                ...p.flashcards.cognitiveDist,
                                [k]: Number(e.target.value),
                              },
                            },
                          }))
                        }
                        className="h-8 text-xs font-mono rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Difficulty Distribution */}
              <div className="space-y-2 rounded-2xl border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-bold">Difficulty Distribution</Label>
                  <DistBadge sum={fcDiffSum} />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(["easy", "medium", "hard"] as const).map((k) => (
                    <div key={k} className="space-y-1">
                      <Label className="text-xs capitalize text-muted-foreground">{k} (%)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={configs.flashcards.difficultyDist[k]}
                        onChange={(e) =>
                          setConfigs((p) => ({
                            ...p,
                            flashcards: {
                              ...p.flashcards,
                              difficultyDist: {
                                ...p.flashcards.difficultyDist,
                                [k]: Number(e.target.value),
                              },
                            },
                          }))
                        }
                        className="h-8 text-xs font-mono rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 10 Card Types */}
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Enabled Card Types ({configs.flashcards.enabledTypes.length}/10)
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {FLASHCARD_TYPES.map((t) => {
                    const on = configs.flashcards.enabledTypes.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setConfigs((p) => ({
                            ...p,
                            flashcards: {
                              ...p.flashcards,
                              enabledTypes: on
                                ? p.flashcards.enabledTypes.filter((x) => x !== t)
                                : [...p.flashcards.enabledTypes, t],
                            },
                          }))
                        }
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium capitalize transition cursor-pointer",
                          on
                            ? "border-amber-500 bg-amber-500/15 text-amber-900 dark:text-amber-200"
                            : "border-border text-muted-foreground hover:bg-muted",
                        )}
                      >
                        {on && <CheckCircle2 className="size-3 inline mr-1" />}
                        {t.replace(/_/g, " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── EXAM QUIZ CONFIG ── */}
        <TabsContent value="exam">
          <Card className="admin-3d-card rounded-2xl bg-card">
            <CardHeader className="border-b border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-serif text-base">
                    Exam Quiz Generation Studio
                  </CardTitle>
                  <CardDescription className="text-xs">
                    4-tier difficulty quotas (30/40/20/10 default), MCQ compatibility guard, and
                    second-pass answer verification.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  disabled={!migrationReady || saving === "exam" || examDiffSum !== 100}
                  onClick={() => void saveFeature("exam")}
                  className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
                >
                  {saving === "exam" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Exam Quiz Config
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    ["perChapter", "Questions / Chapter"],
                    ["perDocument", "Questions / Document"],
                    ["answerChoices", "MCQ Options (2–6)"],
                    ["secondsPerQuestion", "Seconds / Question"],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className="space-y-1.5">
                    <Label className="text-xs font-semibold">{label}</Label>
                    <Input
                      type="number"
                      value={configs.exam[k]}
                      onChange={(e) =>
                        setConfigs((p) => ({
                          ...p,
                          exam: { ...p.exam, [k]: Number(e.target.value) },
                        }))
                      }
                      className="h-9 text-xs font-mono rounded-xl"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2 rounded-2xl border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-bold">4-Tier Difficulty Distribution</Label>
                  <DistBadge sum={examDiffSum} />
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  {(["easy", "medium", "hard", "expert"] as const).map((k) => (
                    <div key={k} className="space-y-1">
                      <Label className="text-xs capitalize text-muted-foreground">{k} (%)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={configs.exam.difficultyDist[k]}
                        onChange={(e) =>
                          setConfigs((p) => ({
                            ...p,
                            exam: {
                              ...p.exam,
                              difficultyDist: {
                                ...p.exam.difficultyDist,
                                [k]: Number(e.target.value),
                              },
                            },
                          }))
                        }
                        className="h-8 text-xs font-mono rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-sky-500/30 bg-sky-500/8 p-3.5">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="size-4 text-sky-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-bold">Strict MCQ Compatibility Guard</p>
                    <p className="text-[11px] text-muted-foreground">
                      When enabled, forces generation to output ONLY single-best-answer MCQs for
                      strict exam interfaces.
                    </p>
                  </div>
                </div>
                <Switch
                  checked={configs.exam.strictMcqCompatibility}
                  onCheckedChange={(v) =>
                    setConfigs((p) => ({ ...p, exam: { ...p.exam, strictMcqCompatibility: v } }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Question Types ({configs.exam.strictMcqCompatibility ? 1 : configs.exam.enabledTypes.length}/8)
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {EXAM_QUESTION_TYPES.map((t) => {
                    const locked = configs.exam.strictMcqCompatibility && t !== "mcq";
                    const on = configs.exam.strictMcqCompatibility
                      ? t === "mcq"
                      : configs.exam.enabledTypes.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={locked}
                        onClick={() =>
                          setConfigs((p) => ({
                            ...p,
                            exam: {
                              ...p.exam,
                              enabledTypes: on
                                ? p.exam.enabledTypes.filter((x) => x !== t)
                                : [...p.exam.enabledTypes, t],
                            },
                          }))
                        }
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium capitalize transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
                          on
                            ? "border-purple-500 bg-purple-500/15 text-purple-900 dark:text-purple-200"
                            : "border-border text-muted-foreground hover:bg-muted",
                        )}
                      >
                        {t.replace(/-/g, " ")}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["enableSecondPassVerification", "Enable Pass-2 answer verification"],
                    ["rejectAmbiguous", "Flag/reject ambiguous distractors"],
                    ["requireExplanation", "Require explanation per question"],
                    ["requireDistractorRationale", "Explain why key distractors fail"],
                  ] as const
                ).map(([k, label]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between rounded-xl border border-border px-3 py-2.5"
                  >
                    <Label className="text-xs">{label}</Label>
                    <Switch
                      checked={configs.exam[k]}
                      onCheckedChange={(v) =>
                        setConfigs((p) => ({ ...p, exam: { ...p.exam, [k]: v } }))
                      }
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── SHARED PIPELINE CONFIG ── */}
        <TabsContent value="shared">
          <Card className="admin-3d-card rounded-2xl bg-card">
            <CardHeader className="border-b border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-serif text-base">
                    Shared Document Pipeline Settings
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Applies across upload extraction, OCR, chapter detection, retries, and provider
                    fallback.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  disabled={!migrationReady || saving === "shared"}
                  onClick={() => void saveFeature("shared")}
                  className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
                >
                  {saving === "shared" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Shared Config
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ["enableOcr", "Enable OCR for scanned PDFs"],
                    ["detectChapters", "Auto-detect chapters & sections"],
                    ["detectLanguage", "Auto-detect source language"],
                    ["strictSourceGrounding", "Global source-grounding rule"],
                    ["enableProviderFallback", "Fallback across AI providers"],
                  ] as const
                ).map(([k, label]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between rounded-xl border border-border px-3 py-2.5"
                  >
                    <Label className="text-xs">{label}</Label>
                    <Switch
                      checked={configs.shared[k]}
                      onCheckedChange={(v) =>
                        setConfigs((p) => ({ ...p, shared: { ...p.shared, [k]: v } }))
                      }
                    />
                  </div>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    ["maxSourceCharsPerChunk", "Max Chars / Chunk"],
                    ["requestTimeoutMs", "Request Timeout (ms)"],
                    ["maxRetries", "Max Retries"],
                    ["maxOutputTokens", "Max Output Tokens"],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className="space-y-1.5">
                    <Label className="text-xs font-semibold">{label}</Label>
                    <Input
                      type="number"
                      value={configs.shared[k]}
                      onChange={(e) =>
                        setConfigs((p) => ({
                          ...p,
                          shared: { ...p.shared, [k]: Number(e.target.value) },
                        }))
                      }
                      className="h-9 text-xs font-mono rounded-xl"
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
