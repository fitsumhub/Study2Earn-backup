import { useCallback, useEffect, useState } from "react";

import {
  adminAiStudyOverviewFn,
  adminDeleteAiStudyJobFn,
  adminDeleteAiStudySetFn,
  adminGetAiStudyPolicyFn,
  adminSaveAiStudyPolicyFn,
  adminSaveAiStudySetFn,
} from "@/lib/api/ai-study-db.functions";
import type { JobSource, SetSource } from "@/lib/aplus/source";
import { SERVER_SESSION_EVENT } from "@/lib/platform/legacy-bridge";
import type { StudySet } from "@/lib/study-set-store";

export interface AdminAiStudyPolicy {
  aiEnabled: boolean;
  tutorPersona: "socratic" | "strict_exam" | "friendly_tutor";
  tutorTone: "academic" | "simplified" | "exam_prep";
  enableAmharicSupport: boolean;
  maxQuestionLimit: number;
  fallbackMode: "question_bank" | "strict_error";
  systemPrompt: string;
  suggestedPrompts: string[];
  dailyCallLimit: number;
  dailyUploadLimit: number;
  updatedAt: string;
}

export interface AdminStudySetRow extends StudySet {
  ownerId?: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerRole?: string;
  documentsCount?: number;
}

/** A saved study set the offline engine wrote, wholly or partly. */
export interface OfflineBuiltSet {
  id: string;
  title: string;
  ownerName: string;
  ownerEmail: string;
  updatedAt: string;
  generation: SetSource;
  hasPreviousSnapshot?: boolean;
}

export interface AdminAiStudyOverview {
  summary: {
    totalSets: number;
    totalDocuments: number;
    totalWords: number;
    totalFlashcards: number;
    totalQuizzes: number;
    totalWritten: number;
    totalFillBlanks: number;
    totalAttempts: number;
    avgQuizScorePct: number;
    unresolvedMistakes: number;
    resolvedMistakes: number;
    callsToday: number;
    uploadsToday: number;
    tokensToday: number;
  };
  masteryDistribution: {
    mastered: number;
    familiar: number;
    learning: number;
    unfamiliar: number;
    totalReviewed: number;
  };
  subjectCounts: Record<string, number>;
  topWeakTopics: Array<{
    topic: string;
    unresolvedCount: number;
    resolvedCount: number;
    sampleQuestion: string;
  }>;
  sets: AdminStudySetRow[];
  documents: Array<{
    id: string;
    studySetId?: string;
    ownerName: string;
    ownerEmail: string;
    title: string;
    fileName: string;
    fileExt: string;
    sizeBytes: number;
    wordCount: number;
    unitCount: number;
    unitKind: string;
    language: string;
    ocrPages: number;
    createdAt: string;
  }>;
  jobs: Array<{
    id: string;
    userId: string;
    ownerName: string;
    ownerEmail: string;
    studySetId?: string;
    fileName: string;
    fileSize: number;
    status: string;
    stage: string;
    percent: number;
    message: string;
    tasks: Record<string, string>;
    stages: Record<string, string>;
    logs: Array<{ t?: number; msg?: string }>;
    error?: string;
    fallbackReason?: string;
    retryCount?: number;
    nextRetryAt?: string;
    createdAt: string;
    updatedAt: string;
    generation?: JobSource | null;
  }>;
  offlineSets?: OfflineBuiltSet[];
  recentAttempts: Array<{
    id: string;
    ownerName: string;
    studySetId: string;
    setTitle: string;
    mode: string;
    totalQuestions: number;
    correctCount: number;
    scorePct: number;
    durationSec: number;
    weakTopics: string[];
    createdAt: string;
  }>;
  quotasToday: Array<{
    userId: string;
    name: string;
    email: string;
    aiCalls: number;
    tokensEst: number;
    uploadsCount: number;
    updatedAt: string;
  }>;
}

const DEFAULT_POLICY: AdminAiStudyPolicy = {
  aiEnabled: true,
  tutorPersona: "socratic",
  tutorTone: "academic",
  enableAmharicSupport: true,
  maxQuestionLimit: 20,
  fallbackMode: "question_bank",
  systemPrompt:
    "You tutor Ethiopian university students preparing for National Exit Exams. Answer their questions directly. When study material is provided, use it as additional context.",
  suggestedPrompts: [
    "Explain with an Ethiopian real-world example",
    "Give me a 5-question pop quiz on this topic",
    "What are the most common exam traps for this concept?",
    "Summarize the key formulas and when they apply",
  ],
  dailyCallLimit: 300,
  dailyUploadLimit: 60,
  updatedAt: new Date(0).toISOString(),
};

interface SharedStoreState {
  overview: AdminAiStudyOverview | null;
  policy: AdminAiStudyPolicy;
  loading: boolean;
  error: string | null;
  loadedOnce: boolean;
}

let state: SharedStoreState = {
  overview: null,
  policy: DEFAULT_POLICY,
  loading: false,
  error: null,
  loadedOnce: false,
};

const listeners = new Set<() => void>();
let inFlightFetch: Promise<void> | null = null;

function notify() {
  for (const l of listeners) l();
}

export function refreshAdminAiStudy(force = false): Promise<void> {
  if (inFlightFetch && !force) return inFlightFetch;
  state = { ...state, loading: true, error: null };
  notify();

  const runFetch = async (attempt = 0): Promise<void> => {
    try {
      const [ovRes, polRes] = await Promise.all([
        adminAiStudyOverviewFn(),
        adminGetAiStudyPolicyFn(),
      ]);
      if (!ovRes.ok) {
        if (ovRes.error.status === 401 && attempt < 3) {
          await new Promise((r) => setTimeout(r, 400));
          return runFetch(attempt + 1);
        }
        state = {
          ...state,
          loading: false,
          loadedOnce: true,
          error: ovRes.error.message,
        };
        notify();
        return;
      }
      state = {
        overview: ovRes.data as unknown as AdminAiStudyOverview,
        policy: polRes.ok ? (polRes.data as AdminAiStudyPolicy) : state.policy,
        loading: false,
        error: null,
        loadedOnce: true,
      };
      notify();
    } catch (err) {
      state = {
        ...state,
        loading: false,
        loadedOnce: true,
        error: err instanceof Error ? err.message : "Failed to load admin AI Study data.",
      };
      notify();
    }
  };

  inFlightFetch = runFetch().finally(() => {
    inFlightFetch = null;
  });
  return inFlightFetch;
}

export async function saveAdminStudySetToDb(
  set: StudySet,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await adminSaveAiStudySetFn({
    data: {
      id: set.id,
      folderId: set.folderId || undefined,
      title: set.title,
      subject: set.subject,
      courseCode: set.courseCode,
      description: set.description,
      isFavorite: set.isFavorite,
      isArchived: set.isArchived,
      data: set as unknown as Record<string, unknown>,
      createdAt: set.createdAt,
      updatedAt: new Date().toISOString(),
      lastStudiedAt: set.lastStudiedAt,
    },
  });
  if (!res.ok) return { ok: false, error: res.error.message };
  await refreshAdminAiStudy(true);
  return { ok: true };
}

export async function deleteAdminStudySetFromDb(
  setId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await adminDeleteAiStudySetFn({ data: { setId } });
  if (!res.ok) return { ok: false, error: res.error.message };
  await refreshAdminAiStudy(true);
  return { ok: true };
}

export async function saveAdminAiPolicyToDb(
  patch: Partial<AdminAiStudyPolicy>,
): Promise<{ ok: true; data: AdminAiStudyPolicy } | { ok: false; error: string }> {
  const res = await adminSaveAiStudyPolicyFn({ data: patch });
  if (!res.ok) return { ok: false, error: res.error.message };
  state = { ...state, policy: res.data as AdminAiStudyPolicy };
  notify();
  return { ok: true, data: res.data as AdminAiStudyPolicy };
}

export async function dismissAdminJobFromDb(jobId: string) {
  const res = await adminDeleteAiStudyJobFn({ data: { jobId } });
  if (res.ok) await refreshAdminAiStudy(true);
  return res;
}

export function useAdminAiStudy() {
  const [snap, setSnap] = useState<SharedStoreState>(state);

  useEffect(() => {
    const sync = () => setSnap(state);
    listeners.add(sync);
    const onSession = () => void refreshAdminAiStudy(true);
    window.addEventListener(SERVER_SESSION_EVENT, onSession);
    if (!state.loadedOnce && !inFlightFetch) {
      void refreshAdminAiStudy(false);
    } else {
      sync();
    }
    return () => {
      listeners.delete(sync);
      window.removeEventListener(SERVER_SESSION_EVENT, onSession);
    };
  }, []);

  const refresh = useCallback(() => refreshAdminAiStudy(true), []);

  return {
    overview: snap.overview,
    sets: snap.overview?.sets ?? [],
    policy: snap.policy,
    loading: snap.loading,
    error: snap.error,
    refresh,
    saveSet: saveAdminStudySetToDb,
    deleteSet: deleteAdminStudySetFromDb,
    savePolicy: saveAdminAiPolicyToDb,
    dismissJob: dismissAdminJobFromDb,
  };
}
