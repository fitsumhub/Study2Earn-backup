/**
 * Central registry of all 14 managed AI prompt categories, reusable template variables,
 * validation/rendering helpers, and unified generation configs for Smart Notes, Flashcards,
 * Exam Quiz, and shared document pipeline rules.
 *
 * Pure browser + server module (no server-only imports).
 */
import { RECOMMENDED_TUTOR_PROMPT } from "./ai-prompt-templates";

export const PROMPT_SLUGS = [
  "doc_understanding",
  "pdf_ocr",
  "chapter_detection",
  "academic_analysis",
  "smart_notes",
  "flashcards",
  "exam_mcq",
  "short_answer",
  "true_false",
  "fill_blank",
  "answer_verification",
  "quality_evaluation",
  "ai_tutor",
  "content_improvement",
] as const;

export type PromptSlug = (typeof PROMPT_SLUGS)[number];

export const TEMPLATE_VARIABLES = [
  { key: "document_title", label: "Document Title", sample: "Operating Systems Lecture Notes" },
  { key: "course_name", label: "Course Name", sample: "COSC 3012 — Operating Systems" },
  { key: "chapter_title", label: "Chapter Title", sample: "Virtual Memory & Paging" },
  {
    key: "chapter_content",
    label: "Chapter Content",
    sample:
      "[Slide 1] Virtual memory separates logical memory from physical memory. [Slide 2] Paging maps fixed-size pages to physical frames via the page table.",
  },
  {
    key: "learning_objectives",
    label: "Learning Objectives",
    sample: "Explain paging, handle page faults, and compare FIFO vs LRU.",
  },
  { key: "source_pages", label: "Source Pages / Slides", sample: "Slides 1–12" },
  { key: "difficulty_level", label: "Difficulty Level", sample: "medium" },
  { key: "question_count", label: "Question Count", sample: "6" },
  { key: "card_count", label: "Card Count", sample: "8" },
  { key: "academic_level", label: "Academic Level", sample: "Ethiopian University Undergraduate" },
  { key: "language", label: "Output Language", sample: "English" },
  { key: "output_format", label: "Output Format", sample: "JSON" },
  {
    key: "previously_generated_content",
    label: "Previous Content",
    sample: "Previously introduced process scheduling and deadlocks.",
  },
] as const;

export type TemplateVariableKey = (typeof TEMPLATE_VARIABLES)[number]["key"];

export type PromptDefinition = {
  slug: PromptSlug;
  name: string;
  category: string;
  description: string;
  requiredVars: TemplateVariableKey[];
  defaultTemperature: number;
  defaultMaxOutputTokens: number;
  defaultContent: string;
};

export const PROMPT_DEFINITIONS: PromptDefinition[] = [
  {
    slug: "doc_understanding",
    name: "Document Understanding",
    category: "Document Intelligence",
    description: "Classifies subject, course level, structure, and study goals from raw extracted text.",
    requiredVars: ["chapter_content"],
    defaultTemperature: 0.2,
    defaultMaxOutputTokens: 2048,
    defaultContent: `You are an academic document analyst for Ethiopian university courses on Study2Earn.
Inspect the document excerpt below and extract its subject, likely course title, academic level ({{academic_level}}), language ({{language}}), key themes, unreadable gaps, and study readiness.
Never invent chapters or citations absent from the text.

Document: {{document_title}}
Source Location: {{source_pages}}
CONTENT:
{{chapter_content}}

Respond strictly in {{output_format}} with fields: subject, courseTitle, language, academicLevel, coreThemes[], unreadableSections[], summary.`,
  },
  {
    slug: "pdf_ocr",
    name: "PDF Extraction & OCR Cleanup",
    category: "Document Intelligence",
    description: "Cleans noisy OCR text, restores equations, and flags illegible slide/page fragments.",
    requiredVars: ["chapter_content"],
    defaultTemperature: 0.1,
    defaultMaxOutputTokens: 4096,
    defaultContent: `You are a precision academic OCR transcription editor.
Clean OCR artifacts in {{document_title}} ({{source_pages}}) while preserving EVERY original academic term, number, formula (in clean LaTeX), classification list, and page/slide marker.
Mark genuinely unreadable words with [illegible] — never guess missing numbers or definitions. Keep the original language ({{language}}).

RAW TEXT:
{{chapter_content}}

Return clean structured text preserving [Page N] / [Slide N] markers.`,
  },
  {
    slug: "chapter_detection",
    name: "Chapter Detection",
    category: "Document Intelligence",
    description: "Identifies logical chapters, subsections, and unit/slide boundaries.",
    requiredVars: ["chapter_content"],
    defaultTemperature: 0.15,
    defaultMaxOutputTokens: 2048,
    defaultContent: `You are an academic curriculum architect.
Analyze {{document_title}} for {{course_name}} and segment it into logical chapters and subsections with accurate {{source_pages}} boundaries.
Never invent chapters not evidenced in the text.

CONTENT:
{{chapter_content}}

Respond strictly in {{output_format}} listing chapters: [{index, title, startUnit, endUnit, learningObjectives[]}].`,
  },
  {
    slug: "academic_analysis",
    name: "Academic Content Analysis",
    category: "Document Intelligence",
    description: "Maps definitions, formulas, classifications, examples, and learning objectives per chapter.",
    requiredVars: ["chapter_content"],
    defaultTemperature: 0.2,
    defaultMaxOutputTokens: 3072,
    defaultContent: `You are a university curriculum analyst reviewing "{{chapter_title}}" ({{source_pages}}) in {{course_name}} ({{academic_level}}).
Extract every testable definition, formula, theory, worked example, comparison, and implicit learning objective present in the source.
Language: {{language}}.

CONTENT:
{{chapter_content}}

Respond in {{output_format}} with: objectives[], definitions[], formulas[], examples[], examHotspots[].`,
  },
  {
    slug: "smart_notes",
    name: "Smart Notes Generation",
    category: "Core Generation",
    description: "Primary server prompt powering chapter-by-chapter A+ Smart Notes generation.",
    requiredVars: ["chapter_title", "chapter_content"],
    defaultTemperature: 0.25,
    defaultMaxOutputTokens: 6144,
    defaultContent: `You are an experienced Ethiopian university lecturer writing complete, exam-oriented lecture notes.
Course: {{course_name}}
Chapter: {{chapter_title}} ({{source_pages}})
Academic Level: {{academic_level}}
Language: {{language}}
Previous section covered: {{previously_generated_content}}

SOURCE-GROUNDING RULES
- Ground everything in the SOURCE below. Page/slide markers look like [Slide 4] or [Page 12]; cite only markers that appear in it.
- Preserve original academic terminology, definitions, classifications, tables, and formulas.
- Never invent facts, numbers, or formulas that contradict the source.
- Write in the same language as the SOURCE (or {{language}} when explicitly requested).
- Anything you add beyond the source MUST be placed on a single line starting with "> **Added explanation:**".
- Put multi-line diagrams, worked calculations, and code in fenced code blocks (\`\`\`), not blockquotes.

Cover EVERY important topic in the source using clear Markdown sections where applicable:
## {{chapter_title}}
### Learning objectives
### Introduction and background
### Detailed explanation
### Key definitions and terminology (Table: Term | Definition | Source)
### Formulas and calculations
### Examples and real-world applications
### Comparisons (Table when concepts differ)
### Common misconceptions and mistakes
### Diagram descriptions
### Key points to remember
### Section summary
### Important examination topics
### Potential examination questions (4-6 mixed difficulty)

SOURCE:
{{chapter_content}}

Respond with ONLY JSON: {"markdown": "<the notes>"}`,
  },
  {
    slug: "flashcards",
    name: "Flashcards Generation",
    category: "Core Generation",
    description: "Primary server prompt generating active-recall, non-trivial study flashcards.",
    requiredVars: ["chapter_content", "card_count"],
    defaultTemperature: 0.3,
    defaultMaxOutputTokens: 4096,
    defaultContent: `You are a university examination specialist writing active-recall flashcards for {{academic_level}}.
Chapter: {{chapter_title}} ({{source_pages}})
Target Language: {{language}}

RULES
- Write exactly {{card_count}} flashcards testing UNDERSTANDING, not sentence copying.
- Balance foundational definitions, conceptual explanations, comparisons, formulas, cause-and-effect, processes, and real applications.
- Front: clear self-contained question or prompt.
- Back: concise, accurate explanation (1-4 sentences).
- Zero duplicates. Cite only [Slide N] / [Page N] markers present in the source.
- Every card must be answerable from the SOURCE.

SOURCE:
{{chapter_content}}

Respond with ONLY JSON: {"cards":[{"front":string,"back":string,"kind":"definition|concept|term|formula|difference|cause-effect|conceptual|exam-fact","sourceRef":"Slide 4"}]}`,
  },
  {
    slug: "exam_mcq",
    name: "Exam MCQ & Mixed Quiz",
    category: "Assessment Generation",
    description: "Primary server prompt generating university-grade exam questions and distractors.",
    requiredVars: ["chapter_content", "question_count"],
    defaultTemperature: 0.3,
    defaultMaxOutputTokens: 6144,
    defaultContent: `You are an experienced Ethiopian university examiner writing rigorous exam questions for {{academic_level}}.
Chapter: {{chapter_title}} ({{source_pages}})
Difficulty Target: {{difficulty_level}}
Target Language: {{language}}

Write exactly {{question_count}} questions.
Use a thoughtful mix of: "mcq" (primary), "true-false", "fill-blank", "short-answer", "matching", "scenario", and "calculation" when numbers/formulas exist.

RULES
- mcq / scenario: exactly 4 plausible options, EXACTLY ONE correct, zero "all/none of the above", correctIndex 0-3.
- true-false: options ["True","False"], correctIndex 0 or 1.
- fill-blank: put "____" in the sentence; provide "answer" and "acceptable" synonyms.
- matching: "pairs" with 4 distinct {left,right} pairs.
- short-answer / calculation: complete model "answer" showing steps where numerical.
- Every question requires a clear "explanation" justifying the right answer and why key distractors fail.
- Never copy raw paragraphs verbatim as questions; zero duplicates; answerable from SOURCE only.
- Cite only [Slide N] / [Page N] markers present in SOURCE.

SOURCE:
{{chapter_content}}

Respond with ONLY JSON: {"questions":[{"type":"mcq","difficulty":"easy|medium|hard","question":string,"options":[string],"correctIndex":number,"answer":string,"acceptable":[string],"pairs":[{"left":string,"right":string}],"explanation":string,"sourceRef":"Slide 4"}]}`,
  },
  {
    slug: "short_answer",
    name: "Short Answer & Rubric",
    category: "Assessment Generation",
    description: "Generates written university exam prompts with model answers and marking rubrics.",
    requiredVars: ["chapter_content", "question_count"],
    defaultTemperature: 0.3,
    defaultMaxOutputTokens: 3072,
    defaultContent: `Write {{question_count}} concise short-answer university exam questions for "{{chapter_title}}" ({{academic_level}}, {{difficulty_level}}).
Each item requires: prompt, modelAnswer, keyRubricPoints[] (3-5 scorable criteria), and sourceRef from SOURCE only.
Language: {{language}}.

SOURCE:
{{chapter_content}}

Respond with ONLY JSON: {"questions":[{"prompt":string,"modelAnswer":string,"keyRubricPoints":[string],"sourceRef":string}]}`,
  },
  {
    slug: "true_false",
    name: "True / False Questions",
    category: "Assessment Generation",
    description: "Produces non-trivial diagnostic True/False items targeting common misconceptions.",
    requiredVars: ["chapter_content", "question_count"],
    defaultTemperature: 0.25,
    defaultMaxOutputTokens: 2048,
    defaultContent: `Create {{question_count}} diagnostic True/False statements from "{{chapter_title}}" ({{source_pages}}).
Target subtle conceptual distinctions rather than trivial facts. Balance True and False answers evenly.
Include a short explanation citing the SOURCE. Language: {{language}}.

SOURCE:
{{chapter_content}}

Respond with ONLY JSON: {"questions":[{"question":string,"options":["True","False"],"correctIndex":0|1,"explanation":string,"sourceRef":string}]}`,
  },
  {
    slug: "fill_blank",
    name: "Fill-in-the-Blank (Cloze)",
    category: "Assessment Generation",
    description: "Creates active-recall cloze items masking core academic terms and formulas.",
    requiredVars: ["chapter_content", "question_count"],
    defaultTemperature: 0.25,
    defaultMaxOutputTokens: 2048,
    defaultContent: `Generate {{question_count}} fill-in-the-blank items from "{{chapter_title}}" ({{source_pages}}).
Replace one high-value technical term or formula component with "____" inside a clear, self-contained sentence. Provide acceptable synonyms and a short hint.
Language: {{language}}.

SOURCE:
{{chapter_content}}

Respond with ONLY JSON: {"items":[{"sentenceWithBlank":string,"blankAnswer":string,"acceptable":[string],"hint":string,"sourceRef":string}]}`,
  },
  {
    slug: "answer_verification",
    name: "Answer Verification (Pass 2)",
    category: "Quality & Verification",
    description: "Primary second-pass moderator prompt validating answer keys against source text.",
    requiredVars: ["chapter_content"],
    defaultTemperature: 0.05,
    defaultMaxOutputTokens: 3072,
    defaultContent: `You are a strict university exam moderator. Using ONLY the SOURCE below, independently answer each multiple-choice question.
For every question return:
- "answerIndex": 0-based index of the single best answer
- "supported": true ONLY if the SOURCE explicitly supports a clear answer
- "ambiguous": true if more than one option could reasonably be considered correct

Never assume facts outside SOURCE.

SOURCE:
{{chapter_content}}

QUESTIONS:
{{previously_generated_content}}

Respond with ONLY JSON: {"results":[{"id":string,"answerIndex":number,"supported":boolean,"ambiguous":boolean}]}`,
  },
  {
    slug: "quality_evaluation",
    name: "Academic Quality Evaluation",
    category: "Quality & Verification",
    description: "Audits generated notes/cards/quizzes for accuracy, coverage, bias, and duplicates.",
    requiredVars: ["chapter_content", "previously_generated_content"],
    defaultTemperature: 0.1,
    defaultMaxOutputTokens: 2048,
    defaultContent: `You are an academic quality auditor evaluating generated study material against its source lecture.
Check for: unsupported claims, missing major topics, duplicate items, ambiguous wording, answer-pattern bias, and inaccurate citations.
Report strictly evidence-backed findings — never invent scores without citing concrete items.

SOURCE:
{{chapter_content}}

GENERATED CONTENT:
{{previously_generated_content}}

Respond with ONLY JSON: {"issues":[{"severity":"low|medium|high","item":string,"reason":string,"fix":string}],"coverageNotes":string,"duplicateCount":number}`,
  },
  {
    slug: "ai_tutor",
    name: "AI Tutor System Prompt",
    category: "Tutor & Refinement",
    description: "Default base pedagogical system instruction for /ai-study live student chat.",
    requiredVars: [],
    defaultTemperature: 0.35,
    defaultMaxOutputTokens: 2048,
    defaultContent: RECOMMENDED_TUTOR_PROMPT,
  },
  {
    slug: "content_improvement",
    name: "Content Improvement & Rewrite",
    category: "Tutor & Refinement",
    description: "Refines weak explanations, clarifies tricky math steps, or repairs flagged items.",
    requiredVars: ["chapter_content", "previously_generated_content"],
    defaultTemperature: 0.25,
    defaultMaxOutputTokens: 4096,
    defaultContent: `You are a senior university editor improving generated Study2Earn material for {{academic_level}}.
Preserve all accurate facts grounded in SOURCE, fix flagged ambiguities, strengthen distractors, clarify formulas in LaTeX, and remove redundant phrasing.
Language: {{language}}.

SOURCE:
{{chapter_content}}

DRAFT TO IMPROVE:
{{previously_generated_content}}

Return improved content in {{output_format}}.`,
  },
];

export function getPromptDefinition(slug: string): PromptDefinition | undefined {
  return PROMPT_DEFINITIONS.find((d) => d.slug === slug);
}

/** Extracts unique `{{var_name}}` placeholders from a prompt string. */
export function extractVariables(content: string): string[] {
  const matches = content.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g);
  return [...new Set([...matches].map((m) => m[1]))];
}

const KNOWN_VAR_SET = new Set<string>(TEMPLATE_VARIABLES.map((v) => v.key));

export type PromptValidationResult = {
  ok: boolean;
  usedVars: string[];
  missingRequired: string[];
  unknownVars: string[];
  unresolvedVars: string[];
  estimatedTokens: number;
};

export function estimateTokens(text: string): number {
  return Math.max(0, Math.ceil((text || "").length / 4));
}

export function validatePromptVariables(
  content: string,
  slug: PromptSlug | string,
): PromptValidationResult {
  const def = getPromptDefinition(slug);
  const usedVars = extractVariables(content);
  const usedSet = new Set(usedVars);
  const missingRequired = (def?.requiredVars ?? []).filter((req) => !usedSet.has(req));
  const unknownVars = usedVars.filter((v) => !KNOWN_VAR_SET.has(v));
  return {
    ok: missingRequired.length === 0 && unknownVars.length === 0 && content.trim().length >= 20,
    usedVars,
    missingRequired,
    unknownVars,
    unresolvedVars: [],
    estimatedTokens: estimateTokens(content),
  };
}

/** Substitutes `{{var}}` placeholders safely and blocks unresolved variables from reaching AI. */
export function renderPromptTemplate(
  content: string,
  vars: Partial<Record<TemplateVariableKey, string | number | undefined>>,
  opts: { allowMissingOptional?: boolean } = {},
): { rendered: string; unresolved: string[] } {
  const rendered = content.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (raw, name: string) => {
    const val = vars[name as TemplateVariableKey];
    if (val === undefined || val === null) {
      return opts.allowMissingOptional ? "" : raw;
    }
    return String(val);
  });
  const unresolved = extractVariables(rendered);
  return { rendered, unresolved };
}

// ── Unified Generation Configs (Smart Notes, Flashcards, Exam Quiz, Shared) ──────────────

export const NOTE_SECTIONS = [
  "intro",
  "objectives",
  "explanation",
  "definitions",
  "keyConcepts",
  "examples",
  "tables",
  "formulas",
  "keyPoints",
  "summary",
  "examPrep",
  "sourceRefs",
] as const;
export type NoteSectionKey = (typeof NOTE_SECTIONS)[number];
export type SectionMode = "required" | "optional" | "disabled";

export type NotesPresetId =
  | "quick_revision"
  | "standard_university"
  | "comprehensive_university"
  | "aplus_exam_prep"
  | "lecturer_detailed";

export type SmartNotesConfig = {
  preset: NotesPresetId;
  writingStyle: "concise" | "academic" | "lecturer" | "exam_drill";
  explanationDepth: "brief" | "standard" | "deep" | "exhaustive";
  detailLevel: number; // 1..5
  language: "auto" | "en" | "am";
  academicLevel: string;
  chapterOrganization: "by_chapter" | "by_topic" | "flat";
  headingHierarchy: "h2_h3" | "h2_h3_h4";
  paragraphLength: "short" | "medium" | "detailed";
  bulletUsage: "minimal" | "balanced" | "heavy";
  examplesPerTopic: number;
  includeTables: boolean;
  includeDiagrams: boolean;
  includePracticalApps: boolean;
  includePageRefs: boolean;
  labelAddedExplanations: boolean;
  strictSourceGrounding: boolean;
  sections: Record<NoteSectionKey, SectionMode>;
};

export const NOTE_SECTION_LABELS: Record<NoteSectionKey, string> = {
  intro: "Chapter introduction",
  objectives: "Learning objectives",
  explanation: "Detailed explanations",
  definitions: "Important definitions",
  keyConcepts: "Key concepts",
  examples: "Worked examples",
  tables: "Comparison & summary tables",
  formulas: "Formulas & derivations",
  keyPoints: "Key points to remember",
  summary: "Chapter summary",
  examPrep: "Exam preparation points",
  sourceRefs: "Source page/slide references",
};

const defaultSections = (mode: SectionMode = "optional"): Record<NoteSectionKey, SectionMode> => ({
  intro: "required",
  objectives: "required",
  explanation: "required",
  definitions: "required",
  keyConcepts: "required",
  examples: mode,
  tables: mode,
  formulas: "optional",
  keyPoints: "required",
  summary: "required",
  examPrep: "required",
  sourceRefs: "required",
});

export const SMART_NOTES_PRESETS: Record<
  NotesPresetId,
  { label: string; desc: string; patch: Partial<SmartNotesConfig> }
> = {
  quick_revision: {
    label: "Quick Revision Notes",
    desc: "Tight bullets, definitions, traps & summary for rapid exam review.",
    patch: {
      preset: "quick_revision",
      writingStyle: "concise",
      explanationDepth: "brief",
      detailLevel: 2,
      paragraphLength: "short",
      bulletUsage: "heavy",
      examplesPerTopic: 1,
      includeDiagrams: false,
      includePracticalApps: false,
      sections: { ...defaultSections("optional"), intro: "optional" },
    },
  },
  standard_university: {
    label: "Standard University Notes",
    desc: "Balanced explanations, definitions, examples & chapter summaries.",
    patch: {
      preset: "standard_university",
      writingStyle: "academic",
      explanationDepth: "standard",
      detailLevel: 3,
      paragraphLength: "medium",
      bulletUsage: "balanced",
      examplesPerTopic: 2,
      includeDiagrams: true,
      includePracticalApps: true,
      sections: defaultSections("optional"),
    },
  },
  comprehensive_university: {
    label: "Comprehensive University Notes",
    desc: "Full textbook-level coverage with tables, derivations & deep rationale.",
    patch: {
      preset: "comprehensive_university",
      writingStyle: "academic",
      explanationDepth: "deep",
      detailLevel: 4,
      paragraphLength: "detailed",
      bulletUsage: "balanced",
      examplesPerTopic: 3,
      includeTables: true,
      includeDiagrams: true,
      includePracticalApps: true,
      sections: defaultSections("required"),
    },
  },
  aplus_exam_prep: {
    label: "A+ Exam Preparation Notes",
    desc: "Optimized for Exit Exams: traps, comparisons, worked problems & citations.",
    patch: {
      preset: "aplus_exam_prep",
      writingStyle: "exam_drill",
      explanationDepth: "deep",
      detailLevel: 5,
      paragraphLength: "medium",
      bulletUsage: "heavy",
      examplesPerTopic: 3,
      includeTables: true,
      includeDiagrams: true,
      includePracticalApps: true,
      includePageRefs: true,
      labelAddedExplanations: true,
      sections: defaultSections("required"),
    },
  },
  lecturer_detailed: {
    label: "Lecturer-Style Detailed Notes",
    desc: "Step-by-step narrative prose like a senior professor's handout.",
    patch: {
      preset: "lecturer_detailed",
      writingStyle: "lecturer",
      explanationDepth: "exhaustive",
      detailLevel: 5,
      paragraphLength: "detailed",
      bulletUsage: "minimal",
      examplesPerTopic: 3,
      includeTables: true,
      includeDiagrams: true,
      includePracticalApps: true,
      sections: defaultSections("required"),
    },
  },
};

export const DEFAULT_SMART_NOTES_CONFIG: SmartNotesConfig = {
  preset: "aplus_exam_prep",
  writingStyle: "exam_drill",
  explanationDepth: "deep",
  detailLevel: 4,
  language: "auto",
  academicLevel: "Ethiopian University Undergraduate",
  chapterOrganization: "by_chapter",
  headingHierarchy: "h2_h3_h4",
  paragraphLength: "medium",
  bulletUsage: "balanced",
  examplesPerTopic: 2,
  includeTables: true,
  includeDiagrams: true,
  includePracticalApps: true,
  includePageRefs: true,
  labelAddedExplanations: true,
  strictSourceGrounding: true,
  sections: defaultSections("required"),
};

export const FLASHCARD_TYPES = [
  "definition",
  "concept_explanation",
  "comparison",
  "application",
  "cause_effect",
  "process_sequence",
  "formula_calculation",
  "example_based",
  "critical_thinking",
  "short_recall",
] as const;
export type FlashcardTypeKey = (typeof FLASHCARD_TYPES)[number];

export type FlashcardsConfig = {
  defaultPerChapter: number;
  minCards: number;
  maxCards: number;
  complexity: "foundational" | "balanced" | "rigorous";
  answerLength: "concise" | "standard" | "detailed";
  explanationLength: "short" | "medium" | "thorough";
  duplicatePrevention: boolean;
  sourceGroundedOnly: boolean;
  language: "auto" | "en" | "am";
  academicLevel: string;
  enabledTypes: FlashcardTypeKey[];
  cognitiveDist: { foundational: number; conceptual: number; application: number };
  difficultyDist: { easy: number; medium: number; hard: number };
};

export const DEFAULT_FLASHCARDS_CONFIG: FlashcardsConfig = {
  defaultPerChapter: 32,
  minCards: 8,
  maxCards: 60,
  complexity: "balanced",
  answerLength: "standard",
  explanationLength: "medium",
  duplicatePrevention: true,
  sourceGroundedOnly: true,
  language: "auto",
  academicLevel: "Ethiopian University Undergraduate",
  enabledTypes: [...FLASHCARD_TYPES],
  cognitiveDist: { foundational: 40, conceptual: 35, application: 25 },
  difficultyDist: { easy: 30, medium: 45, hard: 25 },
};

export const EXAM_QUESTION_TYPES = [
  "mcq",
  "true-false",
  "short-answer",
  "fill-blank",
  "matching",
  "scenario",
  "application",
  "analytical",
] as const;
export type ExamQuestionTypeKey = (typeof EXAM_QUESTION_TYPES)[number];

export type ExamQuizConfig = {
  perChapter: number;
  perCourse: number;
  perDocument: number;
  answerChoices: number;
  marksPerQuestion: number;
  secondsPerQuestion: number;
  requireExplanation: boolean;
  requireDistractorRationale: boolean;
  strictMcqCompatibility: boolean;
  enableSecondPassVerification: boolean;
  rejectAmbiguous: boolean;
  language: "auto" | "en" | "am";
  academicLevel: string;
  examStyle: "moe_exit" | "university_midterm" | "conceptual_quiz";
  enabledTypes: ExamQuestionTypeKey[];
  difficultyDist: { easy: number; medium: number; hard: number; expert: number };
};

export const DEFAULT_EXAM_QUIZ_CONFIG: ExamQuizConfig = {
  perChapter: 12,
  perCourse: 40,
  perDocument: 30,
  answerChoices: 4,
  marksPerQuestion: 1,
  secondsPerQuestion: 75,
  requireExplanation: true,
  requireDistractorRationale: true,
  strictMcqCompatibility: false,
  enableSecondPassVerification: true,
  rejectAmbiguous: true,
  language: "auto",
  academicLevel: "Ethiopian University Undergraduate",
  examStyle: "moe_exit",
  enabledTypes: ["mcq", "true-false", "fill-blank", "short-answer", "matching", "scenario"],
  difficultyDist: { easy: 30, medium: 40, hard: 20, expert: 10 },
};

export type SharedPipelineConfig = {
  enableOcr: boolean;
  detectChapters: boolean;
  detectLanguage: boolean;
  strictSourceGrounding: boolean;
  enableProviderFallback: boolean;
  maxSourceCharsPerChunk: number;
  requestTimeoutMs: number;
  maxRetries: number;
  maxOutputTokens: number;
};

export const DEFAULT_SHARED_PIPELINE_CONFIG: SharedPipelineConfig = {
  enableOcr: true,
  detectChapters: true,
  detectLanguage: true,
  strictSourceGrounding: true,
  enableProviderFallback: true,
  maxSourceCharsPerChunk: 9000,
  requestTimeoutMs: 40_000,
  maxRetries: 2,
  maxOutputTokens: 6144,
};

export type GenerationFeatureKey = "notes" | "flashcards" | "exam" | "shared";

export type AllGenerationConfigs = {
  notes: SmartNotesConfig;
  flashcards: FlashcardsConfig;
  exam: ExamQuizConfig;
  shared: SharedPipelineConfig;
};

export const DEFAULT_GENERATION_CONFIGS: AllGenerationConfigs = {
  notes: DEFAULT_SMART_NOTES_CONFIG,
  flashcards: DEFAULT_FLASHCARDS_CONFIG,
  exam: DEFAULT_EXAM_QUIZ_CONFIG,
  shared: DEFAULT_SHARED_PIPELINE_CONFIG,
};
