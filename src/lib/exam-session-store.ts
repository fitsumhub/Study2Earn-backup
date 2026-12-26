/**
 * Active exam session — this device's note of an in-progress mock exam, so a refresh, crash or
 * lost connection doesn't wipe the student's answers.
 *
 * The server holds the attempt itself (the paper, the clock and the grading). The browser keeps
 * only the attempt id, the answers and flags, and whether those answers reached the server yet.
 * The paper and its answer key are never stored here.
 *
 * Single-slot store: starting a new exam replaces any unfinished one.
 */

import { isThemePreview } from "./theme/preview";
import { historyKey } from "./user-scope";

export type ActiveExamSession = {
  courseId: string;
  chapterId: string;
  /** The server's attempt. Sessions saved by older versions have none and cannot be resumed. */
  attemptId: string;
  answers: Record<string, number>;
  flagged: string[];
  /** Epoch ms deadline, from the server's clock. */
  endsAt: number;
  /** Number of questions in this attempt. */
  questionCount?: number;
  /** True while these answers have not reached the server. */
  unsynced?: boolean;
};

const STORAGE_KEY = "study2earn-active-exam";

export function readExamSession(): ActiveExamSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(historyKey(STORAGE_KEY));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveExamSession;
    if (!parsed.courseId || !parsed.chapterId || typeof parsed.endsAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeExamSession(session: ActiveExamSession) {
  if (typeof window === "undefined" || isThemePreview()) return; // never from a theme preview
  localStorage.setItem(historyKey(STORAGE_KEY), JSON.stringify(session));
}

export function clearExamSession() {
  if (typeof window === "undefined" || isThemePreview()) return;
  localStorage.removeItem(historyKey(STORAGE_KEY));
}
