/** Shared types for the A+ AI Learning Engine. Pure — no runtime imports. */
import type { ChapterSource } from "./source";

export type APlusTaskKey = "notes" | "flashcards" | "exam";
export type APlusTaskState = "pending" | "running" | "done" | "partial" | "failed";
export type APlusEngine = "ai" | "offline";

export const PIPELINE_STAGES = [
  { id: "upload", label: "Uploading document" },
  { id: "validate", label: "Validating file" },
  { id: "extract", label: "Extracting content" },
  { id: "chapters", label: "Detecting chapters" },
  { id: "objectives", label: "Analyzing learning objectives" },
  { id: "notes", label: "Generating Smart Notes" },
  { id: "flashcards", label: "Generating Flashcards" },
  { id: "exam", label: "Generating Exam Questions" },
  { id: "verify", label: "Validating generated content" },
  { id: "save", label: "Saving results" },
  { id: "done", label: "Generation complete" },
] as const;

export type PipelineStageId = (typeof PIPELINE_STAGES)[number]["id"];
export type PipelineStageState = "pending" | "running" | "done" | "partial" | "failed";
export type PipelineStageMap = Record<PipelineStageId, PipelineStageState>;

/** One page (PDF/DOCX) or slide (PPTX) of the source. */
export interface SourceUnit {
  n: number;
  kind: "page" | "slide" | "section";
  text: string;
}

export interface APlusChapter {
  id: string;
  index: number;
  title: string;
  /** Human range, e.g. "Slides 4–11". */
  range: string;
  startUnit: number;
  endUnit: number;
  wordCount: number;
  chunkCount: number;
}

export interface Chunk {
  key: string; // content hash — also the cache key
  chapterId: string;
  chapterTitle: string;
  range: string;
  text: string;
}

export interface AnalysisResult {
  units: SourceUnit[];
  chapters: APlusChapter[];
  chunks: Chunk[];
  wordCount: number;
  /** "am" when the text is mostly Ethiopic script. */
  language: "en" | "am";
  /** Units with almost no extractable text (likely scanned images). */
  lowTextUnits: number[];
  warnings: string[];
  plan?: 1 | 2;
}

export interface APlusNoteChapter {
  chapterId: string;
  title: string;
  range: string;
  markdown: string;
  engine: APlusEngine;
}

export type ExamQType =
  | "mcq"
  | "true-false"
  | "fill-blank"
  | "short-answer"
  | "matching"
  | "scenario"
  | "calculation";

export type Difficulty = "easy" | "medium" | "hard";

export interface APlusQuestion {
  id: string;
  chapterId: string;
  chapterTitle: string;
  type: ExamQType;
  difficulty: Difficulty;
  question: string;
  /** mcq / true-false / scenario: choices. */
  options?: string[];
  correctIndex?: number;
  /** fill-blank / short-answer / calculation: model answer. */
  answer: string;
  /** Accepted alternatives for fill-blank. */
  acceptable?: string[];
  /** matching: left → right pairs. */
  pairs?: Array<{ left: string; right: string }>;
  explanation: string;
  sourceRef?: string;
  /**
   * "verified": a second AI pass answered it from the source and agreed. "review": that pass
   * disagreed (kept apart from the quizzes). "unverified": never checked, or the check failed.
   */
  verification?: "verified" | "unverified" | "review";
  /** Why it needs review. */
  flag?: string;
  /** Written by the offline engine, without AI: it needs the student's review. */
  offline?: boolean;
  /** True when server stripped fill-blank answer fields until the student submits. */
  redacted?: boolean;
}

export interface APlusCardDraft {
  front: string;
  back: string;
  topic: string;
  kind?: string;
  sourceRef?: string;
  /** Written by the offline engine, without AI: it needs the student's review. */
  offline?: boolean;
}

/** The three things generated for every chunk of the document. */
export type ChunkField = "notes" | "cards" | "questions";

export interface ChunkCacheMeta {
  contentHash: string;
  promptVersion: number;
  model: string;
}

export interface ChunkResult {
  notes?: string;
  cards?: APlusCardDraft[];
  questions?: APlusQuestion[];
  /** "ai" only when every present field was written by the AI provider. */
  engine: APlusEngine;
  /**
   * The fields the offline fallback wrote because the AI provider failed — so a later "Improve with
   * AI" redoes just those. Absent on results saved before this was tracked: an "offline" chunk
   * without it counts as offline in every field.
   */
  offline?: ChunkField[];
  /** Cache metadata per generated field so prompt/model changes invalidate stale hits. */
  cacheMeta?: Partial<Record<ChunkField, ChunkCacheMeta>>;
}

export interface PipelineTimings {
  extractionMs: number;
  aiMs: number;
  savingMs: number;
  firstVisibleMs: number | null;
  totalMs: number;
  cacheHits?: number;
}

export interface CoverageRow {
  chapterId: string;
  title: string;
  range: string;
  notes: boolean;
  cards: number;
  questions: number;
}

export interface MissingChunkEntry {
  key: string;
  chapterId: string;
  chapterTitle: string;
  range: string;
  fields: ChunkField[];
}

export interface APlusReport {
  sourcePct: number;
  unitsTotal: number;
  unitsCovered: number;
  coverage: CoverageRow[];
  /** Per-chunk missing outputs so UI can report exact page/slide ranges and retry failed chunks only. */
  missingChunks?: MissingChunkEntry[];
  warnings: string[];
  difficulty: { easy: number; medium: number; hard: number };
  removed: { cards: number; questions: number };
  /** `questions` = checked by the second pass; `flagged` = set aside for review. */
  verified: { questions: number; confirmed: number; flagged: number; unverified?: number };
  ocrPages?: number;
  engine: "ai" | "mixed" | "offline";
  tokensEstimated: number;
  timings?: PipelineTimings;
}

/** Stored (compactly) on the StudySet. Heavy payloads live in blob refs. */
export interface APlusMeta {
  version: 1;
  jobId: string;
  documentId?: string;
  fingerprint: string;
  fileName: string;
  sourceFiles?: Array<{ fileName: string; fileSize: number; wordCount?: number }>;
  chapters: APlusChapter[];
  notesRef: string;
  examRef: string;
  report: APlusReport;
  /** Which engine wrote each chapter (absent on sets saved before this was recorded). */
  chapterSources?: ChapterSource[];
  generatedAt: string;
  /** Saved early with notes only; the final save replaces it. */
  preview?: boolean;
}
