import { useCallback, useSyncExternalStore } from "react";

import { subscribeAuth } from "@/lib/auth-store";
import { RULES, examPassXp } from "@/lib/business-rules";
import { examCourses, getChapter, getCourseById } from "@/lib/exam-data";
import { historyKey, historySnapshot } from "@/lib/user-scope";

/** Highest XP a single attempt can legitimately earn (perfect score, first pass). */
const MAX_XP_PER_ATTEMPT = calculateExamXp(100, true);

function isRealChapter(courseId: string, chapterId: string) {
  return !!getChapter(courseId, chapterId);
}

export type ChapterProgress = {
  completed: boolean;
  bestScore: number;
  attempts: number;
  lastAttempt?: string;
  lastScore?: number;
};

export type ExamAttemptRecord = {
  id: string;
  courseId: string;
  chapterId: string;
  courseName: string;
  chapterTitle: string;
  score: number;
  xp: number;
  passed: boolean;
  date: string;
};

type ProgressStore = Record<string, ChapterProgress>;
type AttemptsStore = ExamAttemptRecord[];

const STORAGE_KEY = "study2earn-exam-progress";
const ATTEMPTS_KEY = "study2earn-exam-attempts";
/** Totals of attempts trimmed from the history, so their XP still counts in the wallet. */
const ARCHIVE_KEY = "study2earn-exam-attempts-archive";
const RECORDED_SEEDS_KEY = "study2earn-exam-recorded-seeds";
const MAX_RECORDED_SEEDS = 200;
/** Attempts kept in full in the history list. */
const MAX_STORED_ATTEMPTS = 50;

type AttemptsArchive = { attempts: number; xp: number };
const EMPTY_ARCHIVE: AttemptsArchive = { attempts: 0, xp: 0 };

/** Sanitized like the attempts: XP can never exceed what that many attempts could award. */
function readArchive(): AttemptsArchive {
  if (typeof window === "undefined") return EMPTY_ARCHIVE;
  try {
    const raw = localStorage.getItem(historyKey(ARCHIVE_KEY));
    if (!raw) return EMPTY_ARCHIVE;
    const parsed = JSON.parse(raw) as Partial<AttemptsArchive> | null;
    const attempts = Math.max(0, Math.floor(Number(parsed?.attempts) || 0));
    const xp = Math.min(
      attempts * MAX_XP_PER_ATTEMPT,
      Math.max(0, Math.floor(Number(parsed?.xp) || 0)),
    );
    return attempts === 0 && xp === 0 ? EMPTY_ARCHIVE : { attempts, xp };
  } catch {
    return EMPTY_ARCHIVE;
  }
}

/**
 * Marks an exam session as "already graded" so the same resumed session
 * opened in two tabs can't both award XP for one logical completion. Returns
 * false (and records nothing) if this exact session was already recorded.
 */
function claimSessionSeed(seed: string): boolean {
  if (typeof window === "undefined") return true;
  let seeds: string[] = [];
  try {
    const raw = localStorage.getItem(historyKey(RECORDED_SEEDS_KEY));
    seeds = raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    seeds = [];
  }
  if (seeds.includes(seed)) return false;
  localStorage.setItem(
    historyKey(RECORDED_SEEDS_KEY),
    JSON.stringify([seed, ...seeds].slice(0, MAX_RECORDED_SEEDS)),
  );
  return true;
}

function progressKey(courseId: string, chapterId: string) {
  return `${courseId}:${chapterId}`;
}

/**
 * Reads are sanitized against plausible bounds — this can't stop someone
 * from editing their own localStorage (there's no backend to be the source
 * of truth), but it does stop a raw `{xp: 999999}` write from being trusted
 * at face value: scores clamp to 0–100, XP clamps to what that chapter could
 * legitimately award, and entries referencing a chapter that doesn't exist
 * are dropped.
 */
function readStore(): ProgressStore {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(historyKey(STORAGE_KEY));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ProgressStore;
    if (!parsed || typeof parsed !== "object") return {};
    const clean: ProgressStore = {};
    for (const [key, value] of Object.entries(parsed)) {
      const sep = key.indexOf(":");
      if (sep < 0) continue;
      const courseId = key.slice(0, sep);
      const chapterId = key.slice(sep + 1);
      if (!isRealChapter(courseId, chapterId)) continue;
      if (!value || typeof value !== "object") continue;
      clean[key] = {
        completed: !!value.completed,
        bestScore: Math.min(100, Math.max(0, Number(value.bestScore) || 0)),
        attempts: Math.max(0, Math.floor(Number(value.attempts) || 0)),
        lastAttempt: value.lastAttempt,
        lastScore:
          value.lastScore === undefined
            ? undefined
            : Math.min(100, Math.max(0, Number(value.lastScore) || 0)),
      };
    }
    return clean;
  } catch {
    return {};
  }
}

function readAttempts(): AttemptsStore {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(historyKey(ATTEMPTS_KEY));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AttemptsStore;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (a) =>
          a &&
          typeof a.courseId === "string" &&
          typeof a.chapterId === "string" &&
          isRealChapter(a.courseId, a.chapterId),
      )
      .map((a) => ({
        ...a,
        score: Math.min(100, Math.max(0, Number(a.score) || 0)),
        xp: Math.min(MAX_XP_PER_ATTEMPT, Math.max(0, Number(a.xp) || 0)),
      }));
  } catch {
    return [];
  }
}

/** Non-hook access to recorded attempts (e.g. admin analytics). */
export function readExamAttempts(): ExamAttemptRecord[] {
  return readAttempts();
}

function writeStore(store: ProgressStore) {
  localStorage.setItem(historyKey(STORAGE_KEY), JSON.stringify(store));
  window.dispatchEvent(new Event("exam-progress-change"));
}

function writeAttempts(attempts: AttemptsStore) {
  // Attempts beyond the history limit move into the archive totals instead of vanishing, so the
  // XP they earned stays in the wallet (it used to drop out after the 50th attempt).
  const dropped = attempts.slice(MAX_STORED_ATTEMPTS);
  if (dropped.length > 0) {
    const archive = readArchive();
    localStorage.setItem(
      historyKey(ARCHIVE_KEY),
      JSON.stringify({
        attempts: archive.attempts + dropped.length,
        xp: archive.xp + dropped.reduce((sum, a) => sum + a.xp, 0),
      }),
    );
  }
  localStorage.setItem(
    historyKey(ATTEMPTS_KEY),
    JSON.stringify(attempts.slice(0, MAX_STORED_ATTEMPTS)),
  );
  window.dispatchEvent(new Event("exam-progress-change"));
}

function subscribe(callback: () => void) {
  window.addEventListener("exam-progress-change", callback);
  window.addEventListener("storage", callback);
  const unsubscribeAuth = subscribeAuth(callback); // signing in or out changes whose record this is
  return () => {
    window.removeEventListener("exam-progress-change", callback);
    window.removeEventListener("storage", callback);
    unsubscribeAuth();
  };
}

const getSnapshot = historySnapshot(STORAGE_KEY, readStore);
const getAttemptsSnapshot = historySnapshot(ATTEMPTS_KEY, readAttempts);
const getArchiveSnapshot = historySnapshot(ARCHIVE_KEY, readArchive);

function getServerArchiveSnapshot(): AttemptsArchive {
  return EMPTY_ARCHIVE;
}

// Stable module-level defaults — a fresh `{}`/`[]` literal on every call
// would make React think the store never settles and warn about a possible
// infinite loop (it also does needlessly bust memoization on every render).
const EMPTY_PROGRESS_STORE: ProgressStore = {};
const EMPTY_ATTEMPTS: AttemptsStore = [];

function getServerSnapshot(): ProgressStore {
  return EMPTY_PROGRESS_STORE;
}

function getServerAttemptsSnapshot(): AttemptsStore {
  return EMPTY_ATTEMPTS;
}

/** The XP an attempt is worth under the rules: only a chapter's first pass pays (examPassXp). */
export function calculateExamXp(score: number, firstPass: boolean) {
  return firstPass && score >= RULES.examPassPercent ? examPassXp(score) : 0;
}

/**
 * Keeps this device's study history of a graded attempt (the server holds the XP): the chapter's
 * progress and the attempt with the XP the server paid. One attempt is recorded once, even when
 * two tabs show its result. Plain function (the hook calls it), so it can be tested without React.
 */
export function recordExamAttempt(
  courseId: string,
  chapterId: string,
  score: number,
  passed: boolean,
  attemptId: string,
  xpPaid: number,
  /** A practice-only attempt (a draft, or drafts blocked) never completes a chapter. */
  practice = false,
) {
  if (!claimSessionSeed(`${courseId}:${chapterId}:${attemptId}`)) {
    return { duplicate: true as const };
  }

  const key = progressKey(courseId, chapterId);
  const current = readStore()[key];
  const xp = Math.min(MAX_XP_PER_ATTEMPT, Math.max(0, Math.floor(xpPaid) || 0));

  const next: ChapterProgress = {
    completed: (!practice && passed) || (current?.completed ?? false),
    bestScore: Math.max(score, current?.bestScore ?? 0),
    attempts: (current?.attempts ?? 0) + 1,
    lastAttempt: new Date().toISOString(),
    lastScore: score,
  };
  writeStore({ ...readStore(), [key]: next });

  const course = getCourseById(courseId);
  const chapter = getChapter(courseId, chapterId);
  const record: ExamAttemptRecord = {
    id: `${Date.now()}-${courseId}-${chapterId}`,
    courseId,
    chapterId,
    courseName: course?.name ?? courseId,
    chapterTitle: chapter?.title ?? chapterId,
    score,
    xp,
    passed,
    date: new Date().toISOString(),
  };
  writeAttempts([record, ...readAttempts()]);

  return { duplicate: false as const };
}

/** Exam XP and attempt totals: the history plus the archived (trimmed) attempts. Non-hook. */
export function readExamTotals(): { xp: number; attempts: number } {
  const attempts = readAttempts();
  const archive = readArchive();
  return {
    xp: archive.xp + attempts.reduce((sum, a) => sum + a.xp, 0),
    attempts: archive.attempts + attempts.length,
  };
}

export function useExamProgress() {
  const store = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const attempts = useSyncExternalStore(subscribe, getAttemptsSnapshot, getServerAttemptsSnapshot);
  const archive = useSyncExternalStore(subscribe, getArchiveSnapshot, getServerArchiveSnapshot);

  const getChapterProgress = useCallback(
    (courseId: string, chapterId: string): ChapterProgress | undefined => {
      return store[progressKey(courseId, chapterId)];
    },
    [store],
  );

  const isChapterCompleted = useCallback(
    (courseId: string, chapterId: string) => {
      return store[progressKey(courseId, chapterId)]?.completed ?? false;
    },
    [store],
  );

  const getCourseStats = useCallback(
    (courseId: string, totalChapters: number) => {
      const prefix = `${courseId}:`;
      const entries = Object.entries(store).filter(([k]) => k.startsWith(prefix));
      const completed = entries.filter(([, v]) => v.completed).length;
      return {
        completed,
        total: totalChapters,
        percent: totalChapters ? Math.round((completed / totalChapters) * 100) : 0,
      };
    },
    [store],
  );

  // With isLive, only chapters that are live now count (drafts are not part of the totals).
  const getOverallStats = useCallback(
    (isLive?: (courseId: string, chapterId: string) => boolean) => {
      let completed = 0;
      let total = 0;
      for (const course of examCourses) {
        for (const ch of course.chapters) {
          if (isLive && !isLive(course.id, ch.id)) continue;
          total++;
          if (store[progressKey(course.id, ch.id)]?.completed) completed++;
        }
      }
      // Archived attempts (trimmed from the history list) still count.
      const totalXp = archive.xp + attempts.reduce((sum, a) => sum + a.xp, 0);
      return {
        completed,
        total,
        percent: total ? Math.round((completed / total) * 100) : 0,
        totalAttempts: archive.attempts + attempts.length,
        totalXp,
      };
    },
    [store, attempts, archive],
  );

  const getRecentAttempts = useCallback((limit = 5) => attempts.slice(0, limit), [attempts]);

  // With isLive, the next chapter is a live one; when none is left there is no next chapter.
  const getNextChapter = useCallback(
    (isLive?: (courseId: string, chapterId: string) => boolean) => {
      for (const course of examCourses) {
        for (const chapter of course.chapters) {
          if (isLive && !isLive(course.id, chapter.id)) continue;
          if (!store[progressKey(course.id, chapter.id)]?.completed) {
            return { course, chapter };
          }
        }
      }
      if (isLive) return null;
      const course = examCourses[0];
      return course ? { course, chapter: course.chapters[0] } : null;
    },
    [store],
  );

  const recordAttempt = useCallback(
    (
      courseId: string,
      chapterId: string,
      score: number,
      passed: boolean,
      attemptId: string,
      xpPaid: number,
      practice?: boolean,
    ) => recordExamAttempt(courseId, chapterId, score, passed, attemptId, xpPaid, practice),
    [],
  );

  return {
    getChapterProgress,
    isChapterCompleted,
    getCourseStats,
    getOverallStats,
    getRecentAttempts,
    getNextChapter,
    recordAttempt,
  };
}
