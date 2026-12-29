/**
 * Persistence for in-progress AI Study quiz attempts (per signed-in user + study set).
 * Stores question order, option order, answers, flags, mode, and absolute timer end timestamp
 * in memory + Supabase Postgres `user_state` (never writes to browser localStorage).
 */
import type { APlusQuestion } from "@/lib/aplus/types";
import { getActiveStorageUserId, scopedKey } from "@/lib/user-scope";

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

const aplusServerKey = (studySetId: string) => `aplus_attempt:${studySetId}`;
const quizServerKey = (studySetId: string) => `quiz_attempt:${studySetId}`;

const memoryAttempts = new Map<string, string>();
const syncTimers = new Map<string, number>();

function syncAttemptToServer(stateKey: string, payload: unknown | null) {
  if (typeof window === "undefined" || !getActiveStorageUserId()) return;
  window.clearTimeout(syncTimers.get(stateKey));
  if (payload === null) {
    void import("@/lib/api/ai-study-db.functions")
      .then(({ deleteUserStateFn }) => deleteUserStateFn({ data: { key: stateKey } }))
      .catch(() => {});
    return;
  }
  const timer = window.setTimeout(() => {
    void import("@/lib/api/ai-study-db.functions")
      .then(({ setUserStateFn }) => setUserStateFn({ data: { key: stateKey, value: payload } }))
      .catch(() => {});
  }, 500);
  syncTimers.set(stateKey, timer);
}

/** Hydrate all saved in-progress attempts from Postgres `user_state`. */
export function hydrateQuizAttemptsFromServer(userState: Record<string, unknown> | undefined) {
  if (typeof window === "undefined" || !userState) return;
  for (const [k, v] of Object.entries(userState)) {
    if (!v || typeof v !== "object") continue;
    if (k.startsWith("aplus_attempt:")) {
      const setId = k.slice("aplus_attempt:".length);
      memoryAttempts.set(aplusAttemptKey(setId), JSON.stringify(v));
    } else if (k.startsWith("quiz_attempt:")) {
      const setId = k.slice("quiz_attempt:".length);
      memoryAttempts.set(simpleQuizAttemptKey(setId), JSON.stringify(v));
    }
  }
}

export function remainingSeconds(endsAt: number | null | undefined, now = Date.now()): number {
  if (!endsAt || !Number.isFinite(endsAt)) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function saveAPlusAttempt<Mode extends string>(
  studySetId: string,
  attempt: Omit<SavedAPlusAttempt<Mode>, "version" | "updatedAt">,
  storage?: Pick<Storage, "setItem"> | null,
): void {
  const payload: SavedAPlusAttempt<Mode> = {
    ...attempt,
    version: 1,
    updatedAt: Date.now(),
  };
  if (storage) {
    try {
      storage.setItem(aplusAttemptKey(studySetId), JSON.stringify(payload));
    } catch {
      // ignore explicit test storage errors
    }
    return;
  }
  memoryAttempts.set(aplusAttemptKey(studySetId), JSON.stringify(payload));
  syncAttemptToServer(aplusServerKey(studySetId), payload);
}

export function loadAPlusAttempt<Mode extends string>(
  studySetId: string,
  storage?: Pick<Storage, "getItem"> | null,
): SavedAPlusAttempt<Mode> | null {
  try {
    const raw = storage
      ? storage.getItem(aplusAttemptKey(studySetId))
      : (memoryAttempts.get(aplusAttemptKey(studySetId)) ?? null);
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
  storage?: Pick<Storage, "removeItem"> | null,
): void {
  if (storage) {
    try {
      storage.removeItem(aplusAttemptKey(studySetId));
    } catch {
      // ignore
    }
    return;
  }
  memoryAttempts.delete(aplusAttemptKey(studySetId));
  syncAttemptToServer(aplusServerKey(studySetId), null);
}

export function saveSimpleQuizAttempt(
  studySetId: string,
  attempt: Omit<SavedSimpleQuizAttempt, "version" | "updatedAt">,
  storage?: Pick<Storage, "setItem"> | null,
): void {
  const payload: SavedSimpleQuizAttempt = {
    ...attempt,
    version: 1,
    updatedAt: Date.now(),
  };
  if (storage) {
    try {
      storage.setItem(simpleQuizAttemptKey(studySetId), JSON.stringify(payload));
    } catch {
      // ignore explicit test storage errors
    }
    return;
  }
  memoryAttempts.set(simpleQuizAttemptKey(studySetId), JSON.stringify(payload));
  syncAttemptToServer(quizServerKey(studySetId), payload);
}

export function loadSimpleQuizAttempt(
  studySetId: string,
  storage?: Pick<Storage, "getItem"> | null,
): SavedSimpleQuizAttempt | null {
  try {
    const raw = storage
      ? storage.getItem(simpleQuizAttemptKey(studySetId))
      : (memoryAttempts.get(simpleQuizAttemptKey(studySetId)) ?? null);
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
  storage?: Pick<Storage, "removeItem"> | null,
): void {
  if (storage) {
    try {
      storage.removeItem(simpleQuizAttemptKey(studySetId));
    } catch {
      // ignore
    }
    return;
  }
  memoryAttempts.delete(simpleQuizAttemptKey(studySetId));
  syncAttemptToServer(quizServerKey(studySetId), null);
}
