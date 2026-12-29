import { getBlob } from "@/lib/aplus/blob";
import type { APlusNoteChapter } from "@/lib/aplus/types";
import type {
  StudySet,
  StudySetFlashcard,
  StudySetNotes,
  StudySetQuizQuestion,
} from "@/lib/study-set-store";

export type WorkspaceMode = "tutor" | "notes" | "flashcards" | "quiz";

export interface PastedSourceNote {
  id: string;
  title: string;
  content: string;
  subject: string;
  wordCount: number;
  createdAt: string;
}

export interface TutorChatMessage {
  id: string;
  sender: "user" | "assistant";
  content: string;
  timestamp: string;
  modeTag?: string;
  isError?: boolean;
  retryPrompt?: string;
  /** How an assistant answer was produced (shown under it). */
  meta?: TutorReplyMeta;
}

export interface TutorReplyMeta {
  /** Model name, or the offline engine's name. */
  model: string;
  /** Milliseconds until the first word appeared. */
  ttftMs: number;
  totalMs: number;
  /** True when no AI provider answered and the built-in offline engine did. */
  offline?: boolean;
  offlineReason?: string;
}

export interface SavedNoteSnippet {
  id: string;
  title: string;
  content: string;
  sourceLabel: string;
  createdAt: string;
}

export interface StudySessionRecord {
  id: string;
  title: string;
  studySetId: string | null;
  pastedNote: PastedSourceNote | null;
  messages: TutorChatMessage[];
  savedSnippets: SavedNoteSnippet[];
  customFlashcards: StudySetFlashcard[];
  customQuizzes: StudySetQuizQuestion[];
  customNotes: StudySetNotes | null;
  activeMode: WorkspaceMode;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardSessionProgress {
  currentIndex: number;
  isFlipped: boolean;
  filter: "all" | "learning" | "mastered";
}

export interface QuizSessionProgress {
  currentIndex: number;
  selectedAnswers: Record<string, number>;
  expandedExplainWhy: Record<string, boolean>;
  isFinished: boolean;
  retryMissedOnly: boolean;
  missedQuestionIds: string[];
  questionLimit: 5 | 8 | 10;
  /** Optional per-attempt shuffled question & option order (persisted across tab switches & reloads). */
  questionOrder?: string[];
  optionOrders?: Record<string, number[]>;
  flaggedIds?: Record<string, boolean>;
  startedAt: number;
  endsAt?: number | null;
  completedSeconds: number;
}

export interface SmartNotesSectionState {
  overviewOutcomes: boolean;
  coreConcepts: boolean;
  comparisons: boolean;
  workflows: boolean;
  definitionsFormulas: boolean;
  scenarios: boolean;
  examTraps: boolean;
  savedSnippets: boolean;
}

export interface SmartNotesEnhanceOptions {
  depth?: "concise" | "standard" | "detailed" | "deep-learning";
  focus?: "exam-focused" | "conceptual" | "practical" | "quick-revision";
  language?: "en" | "am";
  targetSection?: string;
  customInstruction?: string;
}

export type HighlightActionType = "simplify" | "quiz" | "flashcard";

export function buildSessionContextText(
  studySet: StudySet | null,
  pastedNote: PastedSourceNote | null,
): string {
  const parts: string[] = [];

  if (pastedNote?.content.trim()) {
    parts.push(`Pasted Study Material (${pastedNote.title}):\n${pastedNote.content.trim()}`);
  }

  if (studySet) {
    parts.push(`Course: ${studySet.title} (${studySet.courseCode || studySet.subject})`);
    if (studySet.description) parts.push(`Overview: ${studySet.description}`);
    if (studySet.notes?.summary) parts.push(`Summary: ${studySet.notes.summary}`);

    if (studySet.notes?.keyConcepts?.length) {
      const conceptLines = studySet.notes.keyConcepts
        .slice(0, 8)
        .map((c) => `- ${c.concept}: ${c.explanation}`)
        .join("\n");
      parts.push(`Core Concepts:\n${conceptLines}`);
    }

    if (studySet.notes?.formulasAndRules?.length) {
      const ruleLines = studySet.notes.formulasAndRules
        .slice(0, 6)
        .map((f) => `- ${f.title}: ${f.formula} (${f.explanation})`)
        .join("\n");
      parts.push(`Key Rules & Formulas:\n${ruleLines}`);
    }

    if (studySet.notes?.definitions?.length) {
      const defLines = studySet.notes.definitions
        .slice(0, 10)
        .map((d) => `- ${d.term}: ${d.definition}`)
        .join("\n");
      parts.push(`Key Definitions:\n${defLines}`);
    }

    if (studySet.sources?.length) {
      const snippets = studySet.sources
        .map((s) => s.fullText || s.contentSnippet)
        .filter(Boolean)
        .join("\n");
      if (snippets) parts.push(`Source Excerpts:\n${snippets.slice(0, 10000)}`);
    }

    if (studySet.aplus?.notesRef) {
      const chapters =
        getBlob<{ chapters: APlusNoteChapter[] }>(studySet.aplus.notesRef)?.chapters ?? [];
      if (chapters.length > 0) {
        const chapterText = chapters
          .map((c) => `### ${c.title} (${c.range})\n${c.markdown.slice(0, 1400)}`)
          .join("\n\n")
          .slice(0, 7000);
        parts.push(`Uploaded Document Chapter Notes:\n${chapterText}`);
      }
    }
  }

  return parts.join("\n\n").slice(0, 14000);
}
