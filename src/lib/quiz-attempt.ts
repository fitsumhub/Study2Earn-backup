/**
 * Browser persistence for in-progress AI Study quiz attempts (per signed-in user + study set).
 * Stores question order, option order, answers, flags, mode, and absolute timer end timestamp
 * so switching tabs or refreshing never loses progress and timed clocks keep running.
 */
import type { APlusQuestion } from "@/lib/aplus/types";
import { scopedKey } from "@/lib/user-scope";

export interface SavedAPlusAttempt<Mode extends string = string> {
  version: 1;
  mode: Mode;
  stage: "run";
  paper: APlusQuestion[];
  index: number;
  answers: Record<
    string,
    { value: string | number | Record<string, string> | null; self?: 0 | 0.5 | 1 }
  >;
  checked: Record<string, boolean>;
  marked: Record<string, boolean>;
  startedAt: number;
  endsAt: number | null;
  updatedAt: number;
}

export interface SavedSimpleQuizAttempt {
  version: 1;
  questionOrder: string[];
  optionOrders: Record<string, number[]>;
  selectedAnswers: Record<string, number>;
  expandedExplainWhy: Record<string, boolean>;
  flaggedIds: Record<string, boolean>;
  missedQuestionIds: string[];
  retryMissedOnly: boolean;
  mode: "immediate" | "end_of_test";
  currentIndex: number;
  startedAt: number;
  endsAt: number | null;
  timed: boolean;
  isFinished: boolean;
  updatedAt: number;
}

export const aplusAttemptKey = (studySetId: string) =>
  scopedKey(`study2earn-aplus-attempt:${studySetId}`);

export const simpleQuizAttemptKey = (studySetId: string) =>
  scopedKey(`study2earn-quiz-attempt:${studySetId}`);

export function remainingSeconds(endsAt: number | null | undefined, now = Date.now()): number {
  if (!endsAt || !Number.isFinite(endsAt)) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function saveAPlusAttempt<Mode extends string>(
  studySetId: string,
  attempt: Omit<SavedAPlusAttempt<Mode>, "version" | "updatedAt">,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    const payload: SavedAPlusAttempt<Mode> = {
      ...attempt,
      version: 1,
      updatedAt: Date.now(),
    };
    storage.setItem(aplusAttemptKey(studySetId), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadAPlusAttempt<Mode extends string>(
  studySetId: string,
  storage: Pick<Storage, "getItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): SavedAPlusAttempt<Mode> | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(aplusAttemptKey(studySetId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAPlusAttempt<Mode>>;
    if (
      parsed?.version !== 1 ||
      parsed.stage !== "run" ||
      !Array.isArray(parsed.paper) ||
      parsed.paper.length === 0
    ) {
      return null;
    }
    return {
      version: 1,
      mode: parsed.mode as Mode,
      stage: "run",
      paper: parsed.paper,
      index: Math.max(0, Math.min(parsed.paper.length - 1, Number(parsed.index) || 0)),
      answers: parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {},
      checked: parsed.checked && typeof parsed.checked === "object" ? parsed.checked : {},
      marked: parsed.marked && typeof parsed.marked === "object" ? parsed.marked : {},
      startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : Date.now(),
      endsAt: typeof parsed.endsAt === "number" ? parsed.endsAt : null,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearAPlusAttempt(
  studySetId: string,
  storage: Pick<Storage, "removeItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.removeItem(aplusAttemptKey(studySetId));
  } catch {
    // ignore
  }
}

export function saveSimpleQuizAttempt(
  studySetId: string,
  attempt: Omit<SavedSimpleQuizAttempt, "version" | "updatedAt">,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    const payload: SavedSimpleQuizAttempt = {
      ...attempt,
      version: 1,
      updatedAt: Date.now(),
    };
    storage.setItem(simpleQuizAttemptKey(studySetId), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSimpleQuizAttempt(
  studySetId: string,
  storage: Pick<Storage, "getItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): SavedSimpleQuizAttempt | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(simpleQuizAttemptKey(studySetId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSimpleQuizAttempt>;
    if (parsed?.version !== 1 || !Array.isArray(parsed.questionOrder)) return null;
    return {
      version: 1,
      questionOrder: parsed.questionOrder,
      optionOrders:
        parsed.optionOrders && typeof parsed.optionOrders === "object" ? parsed.optionOrders : {},
      selectedAnswers:
        parsed.selectedAnswers && typeof parsed.selectedAnswers === "object"
          ? parsed.selectedAnswers
          : {},
      expandedExplainWhy:
        parsed.expandedExplainWhy && typeof parsed.expandedExplainWhy === "object"
          ? parsed.expandedExplainWhy
          : {},
      flaggedIds:
        parsed.flaggedIds && typeof parsed.flaggedIds === "object" ? parsed.flaggedIds : {},
      missedQuestionIds: Array.isArray(parsed.missedQuestionIds) ? parsed.missedQuestionIds : [],
      retryMissedOnly: Boolean(parsed.retryMissedOnly),
      mode: parsed.mode === "end_of_test" ? "end_of_test" : "immediate",
      currentIndex: Math.max(0, Number(parsed.currentIndex) || 0),
      startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : Date.now(),
      endsAt: typeof parsed.endsAt === "number" ? parsed.endsAt : null,
      timed: Boolean(parsed.timed),
      isFinished: Boolean(parsed.isFinished),
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearSimpleQuizAttempt(
  studySetId: string,
  storage: Pick<Storage, "removeItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.removeItem(simpleQuizAttemptKey(studySetId));
  } catch {
    // ignore
  }
}
