/**
 * Active exam session — persists an in-progress mock exam so a refresh,
 * crash, or lost connection doesn't wipe the student's answers.
 *
 * The session keeps a snapshot of its exact questions (`paper`) and the
 * fingerprint of the question pool they came from (`poolVersion`), so a
 * question-bank update never silently changes a resumed attempt (see
 * restorePaper in exam-paper.ts). Older sessions without a snapshot are
 * rebuilt from `attemptSeed` only when the pool is provably unchanged.
 * Storing `endsAt` (instead of seconds remaining) means the timer keeps
 * counting while the tab is closed — resuming late costs time, same as a
 * real exam hall.
 *
 * Single-slot store: starting a new exam replaces any unfinished one.
 */

import type { PaperQuestion } from "./exam-paper";

import { isThemePreview } from "./theme/preview";

export type ActiveExamSession = {
  courseId: string;
  chapterId: string;
  attemptSeed: number;
  answers: Record<string, number>;
  flagged: string[];
  /** Epoch ms deadline — exam auto-submits when the clock passes this. */
  endsAt: number;
  /** University / Exit Exam Blueprint ID */
  universityId?: string;
  /** Number of questions selected for this attempt (e.g. 10, 25, or 50). */
  questionCount?: number;
  /** Exact questions of this attempt, so resuming never changes them. */
  paper?: PaperQuestion[];
  /** Fingerprint of the question pool the paper was drawn from. */
  poolVersion?: string;
};

const STORAGE_KEY = "study2earn-active-exam";

export function readExamSession(): ActiveExamSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearExamSession() {
  if (typeof window === "undefined" || isThemePreview()) return;
  localStorage.removeItem(STORAGE_KEY);
}
