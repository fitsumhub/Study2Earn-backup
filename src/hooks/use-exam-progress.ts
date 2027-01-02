import { useCallback, useEffect, useSyncExternalStore } from "react";

import { subscribeAuth } from "@/lib/auth-store";
import { RULES, examPassXp } from "@/lib/business-rules";
import { getRegisteredCustomCourses } from "@/lib/custom-courses";
import { examCourses, getChapter, getCourseById } from "@/lib/exam-data";
import { hydrateMistakesFromServer, type MistakeEntry } from "@/lib/mistake-store";
import { getActiveStorageUserId } from "@/lib/user-scope";

/** Highest XP a single attempt can legitimately earn (perfect score, first pass). */
const MAX_XP_PER_ATTEMPT = calculateExamXp(100, true);
/** Newest attempts kept in the history list. Older ones roll into the archive totals. */
const HISTORY_LIMIT = 50;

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
type AttemptsArchive = { attempts: number; xp: number };

const EMPTY_PROGRESS_STORE: ProgressStore = {};
const EMPTY_ATTEMPTS: AttemptsStore = [];
const EMPTY_ARCHIVE: AttemptsArchive = { attempts: 0, xp: 0 };

const scopeKey = () => getActiveStorageUserId() ?? "guest";
const progressByScope = new Map<string, ProgressStore>();
const attemptsByScope = new Map<string, AttemptsStore>();
const archiveByScope = new Map<string, AttemptsArchive>();
const seedsByScope = new Map<string, Set<string>>();
const hydratedUsers = new Set<string>();
const inflightUsers = new Set<string>();

function progressKey(courseId: string, chapterId: string) {
  return `${courseId}:${chapterId}`;
}

function emitChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("exam-progress-change"));
  }
}

function claimSessionSeed(seed: string): boolean {
  const sk = scopeKey();
  let set = seedsByScope.get(sk);
  if (!set) {
    set = new Set<string>();
    seedsByScope.set(sk, set);
  }
  if (set.has(seed)) return false;
  set.add(seed);
  return true;
}

function readStore(): ProgressStore {
  if (typeof window === "undefined") return EMPTY_PROGRESS_STORE;
  return progressByScope.get(scopeKey()) ?? EMPTY_PROGRESS_STORE;
}

function readAttempts(): AttemptsStore {
  if (typeof window === "undefined") return EMPTY_ATTEMPTS;
  return attemptsByScope.get(scopeKey()) ?? EMPTY_ATTEMPTS;
}

function readArchive(): AttemptsArchive {
  if (typeof window === "undefined") return EMPTY_ARCHIVE;
  return archiveByScope.get(scopeKey()) ?? EMPTY_ARCHIVE;
}

/** Hydrate exam progress, attempt history, and mistakes directly from Postgres `mock_exam_attempts`. */
export function ensureExamHistoryLoaded(force = false): void {
  if (typeof window === "undefined") return;
  const uid = getActiveStorageUserId();
  if (!uid) return;
  if (!force && (hydratedUsers.has(uid) || inflightUsers.has(uid))) return;
  inflightUsers.add(uid);
  void import("@/lib/api/money.functions")
    .then(({ examHistoryFn }) => examHistoryFn())
    .then((res) => {
      if (!res.ok) return;
      const cleanProgress: ProgressStore = {};
      for (const [k, v] of Object.entries(res.data.chapterProgress ?? {})) {
        const sep = k.indexOf(":");
        if (sep < 0) continue;
        if (!isRealChapter(k.slice(0, sep), k.slice(sep + 1))) continue;
        cleanProgress[k] = v;
      }
      progressByScope.set(uid, cleanProgress);
      const validAttempts = (res.data.attempts ?? []).filter((a) =>
        isRealChapter(a.courseId, a.chapterId),
      );
      attemptsByScope.set(uid, validAttempts);
      archiveByScope.set(uid, EMPTY_ARCHIVE);
      hydrateMistakesFromServer((res.data.mistakes ?? []) as MistakeEntry[]);
      hydratedUsers.add(uid);
      // Free legacy browser-only exam storage once DB hydration succeeds.
      try {
        localStorage.removeItem(`study2earn-exam-progress:u:${uid}`);
        localStorage.removeItem(`study2earn-exam-attempts:u:${uid}`);
        localStorage.removeItem(`study2earn-exam-attempts-archive:u:${uid}`);
        localStorage.removeItem(`study2earn-exam-recorded-seeds:u:${uid}`);
        localStorage.removeItem(`study2earn-mistakes:u:${uid}`);
      } catch {
        /* ignore */
      }
      emitChange();
    })
    .catch(() => {})
    .finally(() => {
      inflightUsers.delete(uid);
    });
}

/** Non-hook access to recorded attempts (e.g. admin analytics). */
export function readExamAttempts(): ExamAttemptRecord[] {
  return readAttempts();
}

function subscribe(callback: () => void) {
  window.addEventListener("exam-progress-change", callback);
  const unsubscribeAuth = subscribeAuth(callback); // signing in or out changes whose record this is
  return () => {
    window.removeEventListener("exam-progress-change", callback);
    unsubscribeAuth();
  };
}

function getServerSnapshot(): ProgressStore {
  return EMPTY_PROGRESS_STORE;
}

function getServerAttemptsSnapshot(): AttemptsStore {
  return EMPTY_ATTEMPTS;
}

function getServerArchiveSnapshot(): AttemptsArchive {
  return EMPTY_ARCHIVE;
}

/** The XP an attempt is worth under the rules: only a chapter's first pass pays (examPassXp). */
export function calculateExamXp(score: number, firstPass: boolean) {
  return firstPass && score >= RULES.examPassPercent ? examPassXp(score) : 0;
}

/**
 * Updates the in-memory exam history right after server submission (authoritative copy lives in
 * Postgres `mock_exam_attempts`). One attempt is recorded once, even when two tabs show its result.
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

  const sk = scopeKey();
  const key = progressKey(courseId, chapterId);
  const store = readStore();
  const current = store[key];
  const xp = Math.min(MAX_XP_PER_ATTEMPT, Math.max(0, Math.floor(xpPaid) || 0));

  const next: ChapterProgress = {
    completed: (!practice && passed) || (current?.completed ?? false),
    bestScore: Math.max(score, current?.bestScore ?? 0),
    attempts: (current?.attempts ?? 0) + 1,
    lastAttempt: new Date().toISOString(),
    lastScore: score,
  };
  progressByScope.set(sk, { ...store, [key]: next });

  const course = getCourseById(courseId);
  const chapter = getChapter(courseId, chapterId);
  const record: ExamAttemptRecord = {
    id: attemptId || `${Date.now()}-${courseId}-${chapterId}`,
    courseId,
    chapterId,
    courseName: course?.name ?? courseId,
    chapterTitle: chapter?.title ?? chapterId,
    score,
    xp,
    passed,
    date: new Date().toISOString(),
  };
  const list = [record, ...readAttempts()];
  const kept = list.slice(0, HISTORY_LIMIT);
  const overflow = list.slice(HISTORY_LIMIT);
  if (overflow.length > 0) {
    const archive = readArchive();
    archiveByScope.set(sk, {
      attempts: archive.attempts + overflow.length,
      xp: archive.xp + overflow.reduce((sum, a) => sum + a.xp, 0),
    });
  }
  attemptsByScope.set(sk, kept);
  emitChange();

  return { duplicate: false as const };
}

/** Test-only: forget every in-memory record, seed and hydration flag. */
export function resetExamProgressForTests(): void {
  progressByScope.clear();
  attemptsByScope.clear();
  archiveByScope.clear();
  seedsByScope.clear();
  hydratedUsers.clear();
  inflightUsers.clear();
}

/** Exam XP and attempt totals. Non-hook. */
export function readExamTotals(): { xp: number; attempts: number } {
  const attempts = readAttempts();
  const archive = readArchive();
  return {
    xp: archive.xp + attempts.reduce((sum, a) => sum + a.xp, 0),
    attempts: archive.attempts + attempts.length,
  };
}

export function useExamProgress() {
  useEffect(() => {
    ensureExamHistoryLoaded();
  }, []);

  const store = useSyncExternalStore(subscribe, readStore, getServerSnapshot);
  const attempts = useSyncExternalStore(subscribe, readAttempts, getServerAttemptsSnapshot);
  const archive = useSyncExternalStore(subscribe, readArchive, getServerArchiveSnapshot);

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
      for (const course of [...examCourses, ...getRegisteredCustomCourses()]) {
        for (const ch of course.chapters) {
          if (isLive && !isLive(course.id, ch.id)) continue;
          total++;
          if (store[progressKey(course.id, ch.id)]?.completed) completed++;
        }
      }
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

  const getNextChapter = useCallback(
    (isLive?: (courseId: string, chapterId: string) => boolean) => {
      for (const course of [...examCourses, ...getRegisteredCustomCourses()]) {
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
