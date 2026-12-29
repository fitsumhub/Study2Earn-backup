/**
 * Mistakes bank — every question a student gets wrong (or skips) in a mock
 * exam is derived from Postgres `mock_exam_attempts` and cached in memory per user.
 * Manual practice resolutions/bumps persist to Postgres `user_state` (`exam:mistake_overrides`).
 * Never writes to browser localStorage.
 */

import { subscribeAuth } from "@/lib/auth-store";
import type { ExamChapter, ExamCourse, MCQuestion } from "@/lib/exam-data";
import { getActiveStorageUserId } from "@/lib/user-scope";

export type MistakeEntry = {
  questionId: string;
  courseId: string;
  chapterId: string;
  courseName: string;
  chapterTitle: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  missCount: number;
  lastMissedAt: string; // ISO date
  resolved: boolean;
};

type MistakeOverride = {
  resolved?: boolean;
  extraMisses?: number;
  lastMissedAt?: string;
  cleared?: boolean;
};

export const MISTAKES_KEY = "study2earn-mistakes";
const CHANGE_EVENT = "mistakes-change";

const EMPTY_MISTAKES: MistakeEntry[] = [];
const scopeKey = () => getActiveStorageUserId() ?? "guest";
const mistakesByScope = new Map<string, MistakeEntry[]>();
const overridesByScope = new Map<string, Record<string, MistakeOverride>>();

function persistOverridesToServer(overrides: Record<string, MistakeOverride>) {
  if (typeof window === "undefined" || !getActiveStorageUserId()) return;
  void import("@/lib/api/ai-study-db.functions")
    .then(({ setUserStateFn }) =>
      setUserStateFn({ data: { key: "exam:mistake_overrides", value: overrides } }),
    )
    .catch(() => {});
}

export function hydrateMistakesFromServer(mistakes: MistakeEntry[]) {
  if (typeof window === "undefined") return;
  mistakesByScope.set(scopeKey(), mistakes);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function readMistakes(): MistakeEntry[] {
  if (typeof window === "undefined") return EMPTY_MISTAKES;
  return mistakesByScope.get(scopeKey()) ?? EMPTY_MISTAKES;
}

export function writeMistakes(mistakes: MistakeEntry[]) {
  if (typeof window === "undefined") return;
  mistakesByScope.set(scopeKey(), mistakes);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeMistakes(cb: () => void) {
  window.addEventListener(CHANGE_EVENT, cb);
  const unsubscribeAuth = subscribeAuth(cb); // signing in or out changes whose record this is
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    unsubscribeAuth();
  };
}

/** After a graded exam: upsert misses, resolve questions answered correctly. */
export function recordExamMistakes(
  course: ExamCourse,
  chapter: ExamChapter,
  questions: MCQuestion[],
  answers: Record<string, number>,
) {
  const now = new Date().toISOString();
  const byId = new Map(readMistakes().map((m) => [m.questionId, m]));

  for (const q of questions) {
    const missed = answers[q.id] !== q.correctIndex; // skipped counts as missed
    const existing = byId.get(q.id);

    if (missed) {
      byId.set(q.id, {
        questionId: q.id,
        courseId: course.id,
        chapterId: chapter.id,
        courseName: course.name,
        chapterTitle: chapter.title,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        missCount: (existing?.missCount ?? 0) + 1,
        lastMissedAt: now,
        resolved: false,
      });
    } else if (existing && !existing.resolved) {
      byId.set(q.id, { ...existing, resolved: true });
    }
  }

  writeMistakes([...byId.values()]);
}

/** Practice mode: answered correctly → fixed (persisted to Postgres user_state). */
export function resolveMistake(questionId: string) {
  const sk = scopeKey();
  const overrides = { ...(overridesByScope.get(sk) ?? {}) };
  overrides[questionId] = { ...overrides[questionId], resolved: true, cleared: false };
  overridesByScope.set(sk, overrides);
  persistOverridesToServer(overrides);
  writeMistakes(
    readMistakes().map((m) => (m.questionId === questionId ? { ...m, resolved: true } : m)),
  );
}

/** Practice mode: missed again → bump the counter (persisted to Postgres user_state). */
export function bumpMistake(questionId: string) {
  const now = new Date().toISOString();
  const sk = scopeKey();
  const overrides = { ...(overridesByScope.get(sk) ?? {}) };
  const prev = overrides[questionId];
  overrides[questionId] = {
    ...prev,
    resolved: false,
    cleared: false,
    extraMisses: (prev?.extraMisses ?? 0) + 1,
    lastMissedAt: now,
  };
  overridesByScope.set(sk, overrides);
  persistOverridesToServer(overrides);
  writeMistakes(
    readMistakes().map((m) =>
      m.questionId === questionId
        ? { ...m, missCount: m.missCount + 1, lastMissedAt: now, resolved: false }
        : m,
    ),
  );
}

export function clearResolvedMistakes() {
  const sk = scopeKey();
  const overrides = { ...(overridesByScope.get(sk) ?? {}) };
  for (const m of readMistakes()) {
    if (m.resolved) overrides[m.questionId] = { ...overrides[m.questionId], cleared: true };
  }
  overridesByScope.set(sk, overrides);
  persistOverridesToServer(overrides);
  writeMistakes(readMistakes().filter((m) => !m.resolved));
}
