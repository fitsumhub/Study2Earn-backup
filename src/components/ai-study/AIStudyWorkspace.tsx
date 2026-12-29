import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BookOpen,
  Cpu,
  FileSearch,
  FileText,
  Flame,
  GraduationCap,
  House,
  Layers,
  LayoutGrid,
  MessageSquare,
  PanelLeft,
  PencilLine,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Target,
  Upload,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useIntegrations } from "@/hooks/use-integrations";
import { useLang } from "@/hooks/use-lang";
import {
  deleteAiStudyChatSessionFn,
  getAiStudyPolicyFn,
  listAiStudyStateFn,
  recordAiStudyQuizAttemptFn,
  upsertAiStudyChatSessionFn,
} from "@/lib/api/ai-study-db.functions";
import { hydrateJobsFromServer } from "@/lib/aplus/jobs";
import { useNotesReadPct } from "@/lib/aplus/notes-progress";
import { SERVER_SESSION_EVENT } from "@/lib/platform/legacy-bridge";
import { setLinkState } from "@/lib/study-set-link";
import { StudySetUnavailable } from "./StudySetUnavailable";
import { addSavedResponse } from "@/lib/ai-chat-store";
import {
  ChatStreamUnavailableError,
  streamTutorChat,
  type ChatRequestBody,
  type StreamedChat,
} from "@/lib/ai-chat-client";
import {
  buildCoachPlan,
  coachDigest,
  hydrateCoachStateFromServer,
  logActivity,
  reviewCard,
} from "@/lib/study-coach-store";
import {
  chatWithAiStudy,
  deepLearningToolFn,
  generateMoreFlashcardsFn,
  generateMoreQuizQuestionsFn,
  summarizeNotesFn,
} from "@/lib/api/ai-study.functions";
import {
  SEED_STUDY_SETS,
  addFlashcardToSet,
  getStudySetById,
  getStudySets,
  hydrateStudySetsFromServer,
  recordQuizAttempt,
  subscribeStudySets,
  updateFlashcardMastery,
  updateStudySet,
  type FlashcardMastery,
  type StudySet,
  type StudySetFlashcard,
  type StudySetQuizQuestion,
} from "@/lib/study-set-store";
import { scopedKey } from "@/lib/user-scope";
import { cn } from "@/lib/utils";
import { AIStudyHome, UPLOAD_ACCEPT } from "./AIStudyHome";
import { CopilotPromptBar } from "./CopilotPromptBar";
import type { IngestionTab } from "./CreateStudySetModal";
import { StudyAutopilot } from "./StudyAutopilot";
import { getBlob } from "@/lib/aplus/blob";
import { offlineShare } from "@/lib/aplus/validate";
import {
  APlusFlashcardsBar,
  DEFAULT_APLUS_FILTER,
  filterAplusCards,
  type APlusCardFilter,
} from "./APlusFlashcardsBar";
import { APlusUploader } from "./APlusUploader";
import { MissingChunksNotice } from "./MissingChunksNotice";
import { OfflineNotice } from "./OfflineNotice";
import { SmartNotesErrorBoundary } from "./SmartNotesErrorBoundary";
import { StudyPanelSkeleton } from "./StudySkeletons";
import { StudySidebar } from "./StudySidebar";
import { TutorChat } from "./TutorChat";
import {
  clearSimpleQuizAttempt,
  hydrateQuizAttemptsFromServer,
  loadSimpleQuizAttempt,
  saveSimpleQuizAttempt,
} from "@/lib/quiz-attempt";
import type { ChunkField, MissingChunkEntry } from "@/lib/aplus/types";

// Code-split heavy study modes and dialogs so /ai-study opens immediately with minimal JS.
const AiProviderSettingsModal = lazy(() =>
  import("./AiProviderSettingsModal").then((m) => ({ default: m.AiProviderSettingsModal })),
);
const CreateStudySetModal = lazy(() =>
  import("./CreateStudySetModal").then((m) => ({ default: m.CreateStudySetModal })),
);
const PasteNotesModal = lazy(() =>
  import("./PasteNotesModal").then((m) => ({ default: m.PasteNotesModal })),
);
const APlusNotesViewer = lazy(() =>
  import("./APlusNotesViewer").then((m) => ({ default: m.APlusNotesViewer })),
);
const APlusExam = lazy(() => import("./APlusExam").then((m) => ({ default: m.APlusExam })));
const SmartNotes = lazy(() => import("./SmartNotes").then((m) => ({ default: m.SmartNotes })));
const FlashcardDeck = lazy(() =>
  import("./FlashcardDeck").then((m) => ({ default: m.FlashcardDeck })),
);
const ExamQuiz = lazy(() => import("./ExamQuiz").then((m) => ({ default: m.ExamQuiz })));
const StudySetLibrary = lazy(() =>
  import("./StudySetLibrary").then((m) => ({ default: m.StudySetLibrary })),
);
const StudyProgress = lazy(() =>
  import("./StudyProgress").then((m) => ({ default: m.StudyProgress })),
);
const MistakesNotebookPanel = lazy(() =>
  import("./MistakesNotebookPanel").then((m) => ({ default: m.MistakesNotebookPanel })),
);
const StudySetWrittenTab = lazy(() =>
  import("./StudySetWrittenTab").then((m) => ({ default: m.StudySetWrittenTab })),
);
const StudySetFillBlanksTab = lazy(() =>
  import("./StudySetFillBlanksTab").then((m) => ({ default: m.StudySetFillBlanksTab })),
);
const StudySetSourcesTab = lazy(() =>
  import("./StudySetSourcesTab").then((m) => ({ default: m.StudySetSourcesTab })),
);
import {
  buildSessionContextText,
  type FlashcardSessionProgress,
  type HighlightActionType,
  type PastedSourceNote,
  type QuizSessionProgress,
  type SmartNotesEnhanceOptions,
  type SmartNotesSectionState,
  type StudySessionRecord,
  type TutorChatMessage,
  type WorkspaceMode,
} from "./workspace-types";
import { isThemePreview } from "@/lib/theme/preview";
import {
  AI_TUTOR_MESSAGE_MAX_CHARS,
  buildTutorContextMessage,
  isTutorTooLongError,
} from "@/lib/ai-study-limits";

const SESSIONS_STORAGE_KEY_BASE = "study2earn-ai-workspace-sessions-v1";
const sessionsStorageKey = () => scopedKey(SESSIONS_STORAGE_KEY_BASE);
const INITIAL_SESSION_ID = "sess-default";

const INITIAL_SESSION_RECORD: StudySessionRecord = {
  id: INITIAL_SESSION_ID,
  title: "New Study Session",
  studySetId: null,
  pastedNote: null,
  messages: [],
  savedSnippets: [],
  customFlashcards: [],
  customQuizzes: [],
  customNotes: null,
  activeMode: "tutor",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function createDefaultSession(overrides?: Partial<StudySessionRecord>): StudySessionRecord {
  const now = new Date().toISOString();
  return {
    id: `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: "New Study Session",
    studySetId: null,
    pastedNote: null,
    messages: [],
    savedSnippets: [],
    customFlashcards: [],
    customQuizzes: [],
    customNotes: null,
    activeMode: "tutor",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** A session nothing has been put into yet. */
function isBlankSession(s: StudySessionRecord): boolean {
  return (
    s.title === "New Study Session" &&
    !s.studySetId &&
    !s.pastedNote &&
    !s.customNotes &&
    [s.messages, s.savedSnippets, s.customFlashcards, s.customQuizzes].every((l) => !l?.length)
  );
}

function makeDefaultFlashcardProgress(): FlashcardSessionProgress {
  return { currentIndex: 0, isFlipped: false, filter: "all" };
}

function makeDefaultQuizProgress(): QuizSessionProgress {
  return {
    currentIndex: 0,
    selectedAnswers: {},
    expandedExplainWhy: {},
    isFinished: false,
    retryMissedOnly: false,
    missedQuestionIds: [],
    questionLimit: 5,
    startedAt: 0,
    completedSeconds: 0,
  };
}

function makeDefaultNotesSections(): SmartNotesSectionState {
  return {
    overviewOutcomes: true,
    coreConcepts: true,
    comparisons: true,
    workflows: true,
    definitionsFormulas: true,
    scenarios: true,
    examTraps: true,
    savedSnippets: true,
  };
}

function synthesizeFlashcardFromText(
  text: string,
  topic: string,
): {
  front: string;
  back: string;
  topic: string;
} {
  const cleaned = text
    .replace(/[#>*`]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  const firstSentence = sentences[0] || cleaned.slice(0, 110);
  const answerBody = sentences.slice(1).join(" ").trim() || cleaned;

  const front =
    firstSentence.length > 16 && firstSentence.endsWith("?")
      ? firstSentence
      : `Explain the key concept behind: "${firstSentence.slice(0, 95)}${firstSentence.length > 95 ? "..." : ""}"`;

  return {
    front,
    back: answerBody.slice(0, 380),
    topic,
  };
}

function normalizeUrlTab(tabParam: string | null): WorkspaceMode {
  if (tabParam === "notes" || tabParam === "summary") return "notes";
  if (tabParam === "flashcards") return "flashcards";
  if (tabParam === "quiz") return "quiz";
  return "tutor";
}

export interface AIStudyWorkspaceProps {
  initialSetId?: string | null;
  initialTab?: string | null;
}

type ExtraToolView = "written" | "fillblanks" | "library" | "sources" | "progress" | "mistakes";

function buildInitialSessionState(
  initialSetId: string | null,
  initialTab: string | null,
): { sessions: StudySessionRecord[]; activeSessionId: string } {
  if (initialSetId) {
    const seedSet = SEED_STUDY_SETS.find((s) => s.id === initialSetId);
    if (seedSet) {
      const id = `sess-init-${seedSet.id}`;
      const record: StudySessionRecord = {
        ...INITIAL_SESSION_RECORD,
        id,
        title: seedSet.title,
        studySetId: seedSet.id,
        activeMode: normalizeUrlTab(initialTab),
      };
      return { sessions: [record], activeSessionId: id };
    }
  }
  return {
    sessions: [
      initialTab
        ? { ...INITIAL_SESSION_RECORD, activeMode: normalizeUrlTab(initialTab) }
        : INITIAL_SESSION_RECORD,
    ],
    activeSessionId: INITIAL_SESSION_ID,
  };
}

/** Shared % Read indicator synced with Smart Notes and AI Tutor. */
function WorkspaceNotesReadBadge({ studySet }: { studySet: StudySet }) {
  const notesReadPct = useNotesReadPct(studySet);
  return (
    <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300 tabular-nums @[52rem]:hidden">
      <BookOpen className="size-3" aria-hidden />
      <span>{notesReadPct}% Read</span>
    </span>
  );
}

export function AIStudyWorkspace({
  initialSetId = null,
  initialTab = null,
}: AIStudyWorkspaceProps) {
  const { lang } = useLang();
  const { loggedIn, user, ready: authReady } = useAuth();
  const { config: integrations } = useIntegrations();

  const initialSessionState = useMemo(
    () => buildInitialSessionState(initialSetId, initialTab),
    // Computed once for deterministic SSR + first client hydration pass
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [studySets, setStudySets] = useState<StudySet[]>(SEED_STUDY_SETS);
  const [sessions, setSessions] = useState<StudySessionRecord[]>(initialSessionState.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    initialSessionState.activeSessionId,
  );
  const hasHydratedRef = useRef(false);
  /** The URL's set while it has not arrived yet (it may be on the server only). */
  const pendingSetRef = useRef<{ setId: string; tab: string | null } | null>(null);
  const [serverSets, setServerSets] = useState<"pending" | "loaded" | "failed">("pending");
  const [openedSetId, setOpenedSetId] = useState<string | null>(null);

  // Per-session learning progress state (survives tab switching with zero loss)
  const [flashcardProgressMap, setFlashcardProgressMap] = useState<
    Record<string, FlashcardSessionProgress>
  >({});
  const [quizProgressMap, setQuizProgressMap] = useState<Record<string, QuizSessionProgress>>({});
  const [notesSectionMap, setNotesSectionMap] = useState<Record<string, SmartNotesSectionState>>(
    {},
  );

  // Layout & Modal states
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadModalTab, setUploadModalTab] = useState<IngestionTab>("files");
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [isChapterPickerOpen, setIsChapterPickerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [extraToolOpen, setExtraToolOpen] = useState<ExtraToolView | null>(null);

  // A bare /ai-study shows the start screen (upload in the middle); a `set` or `tab` in the URL
  // opens the workspace. The router sees replaceState, so choosing a set switches the view too.
  const showHome = useRouterState({
    select: (s) => {
      const query = s.location.search as Record<string, unknown>;
      return query.set === undefined && query.tab === undefined;
    },
  });
  const navigate = useNavigate();
  const goHome = () => void navigate({ to: "/ai-study", replace: true });
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const chooseFile = () => uploadInputRef.current?.click();
  const [isDragging, setIsDragging] = useState(false);
  // What localStorage holds is only known in the browser: list it after mount, so the server and
  // the first client render agree.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Generation & streaming states
  const [isAwaitingTutor, setIsAwaitingTutor] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  // The words shown right now, readable from event handlers without a state-updater side effect.
  const streamingTextRef = useRef<string | null>(null);
  useEffect(() => {
    streamingTextRef.current = streamingText;
  }, [streamingText]);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [isGeneratingNotes, setIsGeneratingNotes] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [isGeneratingCards, setIsGeneratingCards] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [savedMessageIds, setSavedMessageIds] = useState<string[]>([]);
  const [aiPolicy, setAiPolicy] = useState<{
    aiEnabled: boolean;
    enableAmharicSupport: boolean;
    maxQuestionLimit: number;
    suggestedPrompts: string[];
    updatedAt: string;
  } | null>(null);

  const requestGenerationIdRef = useRef(0);
  const timedExamActiveRef = useRef(false);
  const streamIntervalRef = useRef<number | null>(null);
  /** The in-flight streamed tutor request, so Stop / a new question can cancel it upstream. */
  const chatAbortRef = useRef<AbortController | null>(null);
  const lastFailedPromptRef = useRef<{
    prompt: string;
    displayLabel?: string;
  } | null>(null);

  useEffect(() => {
    const refresh = () => setStudySets(getStudySets());
    refresh();
    return subscribeStudySets(refresh);
  }, []);

  // Load and stay in sync with Postgres AI Study policy configured from /admin
  useEffect(() => {
    let cancelled = false;
    const loadPolicy = () => {
      void getAiStudyPolicyFn()
        .then((res) => {
          if (!cancelled && res.ok) setAiPolicy(res.data);
        })
        .catch(() => {});
    };
    loadPolicy();
    window.addEventListener(SERVER_SESSION_EVENT, loadPolicy);
    window.addEventListener("focus", loadPolicy);
    return () => {
      cancelled = true;
      window.removeEventListener(SERVER_SESSION_EVENT, loadPolicy);
      window.removeEventListener("focus", loadPolicy);
    };
  }, []);

  // Hydrate user scope + study sets + sessions from memory (populated from Postgres below)
  const lastAuthUserRef = useRef<string | null | undefined>(undefined);
  const chatSyncTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const uid = user?.id ?? null;
    if (lastAuthUserRef.current === uid && hasHydratedRef.current) return;
    lastAuthUserRef.current = uid;

    const hydratedSets = getStudySets();
    setStudySets(hydratedSets);

    let loaded: StudySessionRecord[] = [INITIAL_SESSION_RECORD];
    // Free legacy localStorage sessions key once migrated to Postgres ai_study_chat_sessions.
    try {
      localStorage.removeItem(sessionsStorageKey());
    } catch {
      // ignore
    }

    const urlParams =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const effectiveSetId = initialSetId ?? urlParams?.get("set") ?? null;
    const effectiveTab = initialTab ?? urlParams?.get("tab") ?? null;

    if (effectiveSetId) {
      const foundSet =
        hydratedSets.find((s) => s.id === effectiveSetId) ?? getStudySetById(effectiveSetId);
      if (!foundSet) pendingSetRef.current = { setId: effectiveSetId, tab: effectiveTab };
      if (foundSet) {
        const targetMode = normalizeUrlTab(effectiveTab);
        const existing = loaded.find((s) => s.studySetId === effectiveSetId);
        if (existing) {
          loaded = loaded.map((s) => (s.id === existing.id ? { ...s, activeMode: targetMode } : s));
          setActiveSessionId(existing.id);
        } else {
          const created = createDefaultSession({
            title: foundSet.title,
            studySetId: foundSet.id,
            activeMode: targetMode,
          });
          loaded = [created, ...loaded];
          setActiveSessionId(created.id);
        }
      }
    } else if (effectiveTab) {
      const targetMode = normalizeUrlTab(effectiveTab);
      loaded = loaded.map((s, idx) => (idx === 0 ? { ...s, activeMode: targetMode } : s));
      setActiveSessionId(loaded[0].id);
    } else {
      setActiveSessionId(loaded[0].id);
    }

    setSessions(loaded);
    hasHydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, user?.id]);

  // Fetch persistent Postgres data when signed in (separate effect so React StrictMode double-invoke never cancels hydration cleanly).
  useEffect(() => {
    const uid = user?.id ?? null;
    if (!loggedIn || !uid) return;

    let cancelled = false;
    let retryTimer: number | undefined;
    let hydratedRemote = false;
    setServerSets("pending");

    const applyServerState = (res: Awaited<ReturnType<typeof listAiStudyStateFn>>) => {
      if (cancelled || !res.ok) return false;
      hydratedRemote = true;
      hydrateStudySetsFromServer(res.data);
      hydrateJobsFromServer(res.data.jobs);
      const userState = (res.data as { userState?: Record<string, unknown> }).userState;
      hydrateCoachStateFromServer(userState);
      hydrateQuizAttemptsFromServer(userState);
      void Promise.all([
        import("./SmartNotes").then((m) => m.hydrateSmartNotesMasteryFromServer(userState)),
        import("./APlusNotesViewer").then((m) => m.hydrateNotesViewerStateFromServer(userState)),
      ]).catch(() => {});
      setStudySets(getStudySets());
      setServerSets("loaded");

      if (res.data.chatSessions?.length) {
        setSessions((prev) => {
          const byId = new Map(prev.map((s) => [s.id, s]));
          for (const cs of res.data.chatSessions) {
            const local = byId.get(cs.id);
            if (!local || new Date(cs.updatedAt).getTime() >= new Date(local.updatedAt).getTime()) {
              byId.set(cs.id, {
                id: cs.id,
                title: cs.title,
                studySetId: cs.studySetId,
                pastedNote: local?.pastedNote ?? null,
                messages: cs.messages as unknown as TutorChatMessage[],
                savedSnippets: local?.savedSnippets ?? [],
                customFlashcards: local?.customFlashcards ?? [],
                customQuizzes: local?.customQuizzes ?? [],
                customNotes: local?.customNotes ?? null,
                activeMode: (cs.activeMode as WorkspaceMode) || "tutor",
                createdAt: cs.createdAt,
                updatedAt: cs.updatedAt,
              });
            }
          }
          return Array.from(byId.values()).slice(0, 30);
        });
      }
      return true;
    };

    const fetchServerState = (attempt = 0) => {
      if (cancelled || hydratedRemote) return;
      void listAiStudyStateFn()
        .then((res) => {
          if (cancelled) return;
          if (!applyServerState(res)) {
            if (attempt < 5) {
              retryTimer = window.setTimeout(() => fetchServerState(attempt + 1), 450);
            } else setServerSets("failed");
          }
        })
        .catch((err) => {
          console.error("[AIStudyWorkspace] listAiStudyStateFn / hydrate error:", err);
          if (!cancelled && !hydratedRemote) {
            if (attempt < 5) {
              retryTimer = window.setTimeout(() => fetchServerState(attempt + 1), 450);
            } else setServerSets("failed");
          }
        });
    };

    const onServerSession = () => {
      if (!cancelled && !hydratedRemote) fetchServerState(0);
    };

    window.addEventListener(SERVER_SESSION_EVENT, onServerSession);
    fetchServerState(0);
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      window.removeEventListener(SERVER_SESSION_EVENT, onServerSession);
    };
  }, [loggedIn, user?.id]);

  // Respond to external URL search changes (e.g., browser back/forward or link navigation)
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (!initialSetId && !initialTab) return;
    if (initialSetId) {
      const current = sessions.find((s) => s.id === activeSessionId);
      const targetMode = initialTab
        ? normalizeUrlTab(initialTab)
        : (current?.activeMode ?? "notes");
      if (current?.studySetId === initialSetId && current?.activeMode === targetMode) return;

      const foundSet =
        studySets.find((s) => s.id === initialSetId) ?? getStudySetById(initialSetId);
      if (!foundSet) {
        pendingSetRef.current = { setId: initialSetId, tab: initialTab ?? null };
        return;
      }

      const existing = sessions.find((s) => s.studySetId === initialSetId);
      if (existing) {
        setSessions((prev) =>
          prev.map((s) => (s.id === existing.id ? { ...s, activeMode: targetMode } : s)),
        );
        setActiveSessionId(existing.id);
      } else {
        const created = createDefaultSession({
          title: foundSet.title,
          studySetId: foundSet.id,
          activeMode: targetMode,
        });
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(created.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSetId, initialTab]);

  // Persist workspace sessions directly to Supabase Postgres (zero localStorage).
  useEffect(() => {
    if (!hasHydratedRef.current || isThemePreview()) return; // previews save nothing
    if (!loggedIn) return;
    const active = sessions.find((s) => s.id === activeSessionId);
    if (!active || (active.messages.length === 0 && !active.pastedNote && !active.customNotes)) {
      return;
    }
    window.clearTimeout(chatSyncTimerRef.current);
    chatSyncTimerRef.current = window.setTimeout(() => {
      void upsertAiStudyChatSessionFn({
        data: {
          id: active.id,
          studySetId: active.studySetId,
          title: active.title,
          messages: active.messages,
          activeMode: active.activeMode,
        },
      }).catch(() => {});
    }, 1000);
  }, [sessions, loggedIn, activeSessionId]);

  useEffect(() => {
    return () => {
      if (streamIntervalRef.current !== null) {
        window.clearInterval(streamIntervalRef.current);
      }
      chatAbortRef.current?.abort();
    };
  }, []);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId],
  );

  const storedActiveSet = useMemo(
    () =>
      activeSession?.studySetId
        ? (studySets.find((s) => s.id === activeSession.studySetId) ?? null)
        : null,
    [activeSession, studySets],
  );
  // Sets saved before missing pages were recorded: worked out once when opened, kept in memory.
  const [legacyMissing, setLegacyMissing] = useState<Record<string, MissingChunkEntry[]>>({});
  const activeStudySet = useMemo(() => {
    const aplus = storedActiveSet?.aplus;
    const found = storedActiveSet ? legacyMissing[storedActiveSet.id] : undefined;
    if (!storedActiveSet || !aplus?.report || aplus.report.missingChunks || !found)
      return storedActiveSet;
    return {
      ...storedActiveSet,
      aplus: { ...aplus, report: { ...aplus.report, missingChunks: found } },
    };
  }, [storedActiveSet, legacyMissing]);
  const legacySetId =
    storedActiveSet?.aplus?.report && !storedActiveSet.aplus.report.missingChunks
      ? storedActiveSet.id
      : null;
  useEffect(() => {
    if (!legacySetId) return;
    const meta = getStudySetById(legacySetId)?.aplus;
    if (!meta) return;
    let cancelled = false;
    void import("@/lib/aplus/engine")
      .then(({ detectMissingChunks }) => detectMissingChunks(meta))
      .then((found) => {
        if (!cancelled) setLegacyMissing((prev) => ({ ...prev, [legacySetId]: found }));
      })
      .catch(() => {
        /* the notice is extra information: the set still opens without it */
      });
    return () => {
      cancelled = true;
    };
  }, [legacySetId]);

  // A link to a set that is not here must say so, never show another set's chat.
  const urlSetId = useRouterState({
    select: (s) => {
      const value = (s.location.search as Record<string, unknown>).set;
      return value === undefined || value === "" ? null : String(value);
    },
  });
  const urlSetFound =
    urlSetId !== null &&
    (studySets.some((s) => s.id === urlSetId) || (mounted && !!getStudySetById(urlSetId)));
  useEffect(() => {
    if (urlSetFound) setOpenedSetId(urlSetId);
  }, [urlSetFound, urlSetId]);
  useEffect(() => {
    const pending = pendingSetRef.current;
    if (!pending) return;
    const found = studySets.find((s) => s.id === pending.setId);
    if (!found) return;
    pendingSetRef.current = null;
    if (pending.setId !== urlSetId) return;
    const mode = normalizeUrlTab(pending.tab);
    const existing = sessions.find((s) => s.studySetId === found.id);
    if (existing) {
      setSessions((prev) =>
        prev.map((s) => (s.id === existing.id ? { ...s, activeMode: mode } : s)),
      );
      setActiveSessionId(existing.id);
    } else {
      const created = createDefaultSession({
        title: found.title,
        studySetId: found.id,
        activeMode: mode,
      });
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studySets]);
  const linkState = showHome
    ? null
    : setLinkState({
        requested: urlSetId,
        found: urlSetFound,
        openedBefore: openedSetId !== null && openedSetId === urlSetId,
        ready: mounted && authReady,
        loggedIn,
        serverSets,
      });

  // Each view (start screen, or a study tab for one set) gets its own scroll container,
  // so it never inherits the previous view's scroll offset.
  const stageMode = showHome ? "home" : linkState ? "unavailable" : activeSession?.activeMode;
  const stageKey = `${stageMode}:${activeStudySet?.id ?? ""}`;

  const updateActiveSession = useCallback(
    (updater: (session: StudySessionRecord) => StudySessionRecord) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id ? { ...updater(s), updatedAt: new Date().toISOString() } : s,
        ),
      );
    },
    [activeSession.id],
  );

  const syncUrlParams = useCallback((setId: string | null, mode: WorkspaceMode) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (setId) url.searchParams.set("set", setId);
    else url.searchParams.delete("set");
    url.searchParams.set("tab", mode);
    window.history.replaceState({}, "", url);
  }, []);

  const setActiveMode = useCallback(
    (mode: WorkspaceMode) => {
      if (
        mode !== activeSession.activeMode &&
        activeSession.activeMode === "quiz" &&
        timedExamActiveRef.current &&
        typeof window !== "undefined" &&
        !window.confirm(
          "You have a timed exam in progress. The clock will keep running while you are away — leave this tab?",
        )
      ) {
        return;
      }
      updateActiveSession((s) => ({ ...s, activeMode: mode }));
      syncUrlParams(activeSession.studySetId, mode);
    },
    [updateActiveSession, syncUrlParams, activeSession.studySetId, activeSession.activeMode],
  );

  const getAiCredentials = useCallback(() => {
    const provider = integrations.aiStudy.provider;
    const settings = integrations.aiStudy.providers?.[provider];
    const apiKey = settings?.apiKey?.trim() || integrations.aiStudy.apiKey?.trim();
    return {
      provider,
      apiKey: apiKey || undefined,
      baseUrl: settings?.baseUrl || undefined,
      model: settings?.model || undefined,
      systemPrompt: integrations.aiStudy.systemPrompt,
      temperature: integrations.aiStudy.temperature,
    };
  }, [integrations.aiStudy]);

  const handleStopGenerating = useCallback(() => {
    requestGenerationIdRef.current += 1;
    // Also stops the provider, so no more words are generated (and paid for) behind the scenes.
    chatAbortRef.current?.abort();
    if (streamIntervalRef.current !== null) {
      window.clearInterval(streamIntervalRef.current);
      streamIntervalRef.current = null;
    }

    setIsAwaitingTutor(false);
    // Keep what was already written. (Done here, not inside a `setStreamingText` updater: React runs
    // updaters twice in development, which saved the partial answer twice.)
    const written = streamingTextRef.current;
    streamingTextRef.current = null;
    setStreamingText(null);
    if (written && written.trim().length > 0) {
      const partialMsg: TutorChatMessage = {
        id: `asst-${Date.now()}`,
        sender: "assistant",
        content: `${written.trimEnd()}\n\n*(Generation stopped by user)*`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      updateActiveSession((s) => ({
        ...s,
        messages: [...s.messages, partialMsg],
      }));
    }
  }, [updateActiveSession]);

  const streamAssistantReply = useCallback(
    (fullContent: string, reqId: number, modeTag?: string) => {
      if (requestGenerationIdRef.current !== reqId) return;

      if (streamIntervalRef.current !== null) {
        window.clearInterval(streamIntervalRef.current);
      }

      const words = fullContent.split(/(\s+)/);
      const totalTokens = words.length;
      if (totalTokens <= 24) {
        setIsAwaitingTutor(false);
        setStreamingText(null);
        const msg: TutorChatMessage = {
          id: `asst-${Date.now()}`,
          sender: "assistant",
          content: fullContent,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          modeTag,
        };
        updateActiveSession((s) => ({
          ...s,
          messages: [...s.messages, msg],
        }));
        return;
      }

      let cursor = 0;
      const chunkStep = Math.max(4, Math.ceil(totalTokens / 35));
      setStreamingText("");

      streamIntervalRef.current = window.setInterval(() => {
        if (requestGenerationIdRef.current !== reqId) {
          if (streamIntervalRef.current !== null) {
            window.clearInterval(streamIntervalRef.current);
            streamIntervalRef.current = null;
          }
          return;
        }

        cursor = Math.min(totalTokens, cursor + chunkStep);
        const slice = words.slice(0, cursor).join("");

        if (cursor >= totalTokens) {
          if (streamIntervalRef.current !== null) {
            window.clearInterval(streamIntervalRef.current);
            streamIntervalRef.current = null;
          }
          setStreamingText(null);
          setIsAwaitingTutor(false);
          const doneMsg: TutorChatMessage = {
            id: `asst-${Date.now()}`,
            sender: "assistant",
            content: fullContent,
            timestamp: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            modeTag,
          };
          updateActiveSession((s) => ({
            ...s,
            messages: [...s.messages, doneMsg],
          }));
        } else {
          setStreamingText(slice);
        }
      }, 22);
    },
    [updateActiveSession],
  );

  const handleSendPrompt = useCallback(
    async (prompt: string, displayLabel?: string) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;
      if (aiPolicy && !aiPolicy.aiEnabled) {
        const msg = "AI Study is currently paused by administrator policy.";
        setTutorError(msg);
        toast.error(msg);
        return;
      }

      if (activeSession.activeMode !== "tutor") {
        setActiveMode("tutor");
      }

      setTutorError(null);
      lastFailedPromptRef.current = { prompt: trimmed, displayLabel };

      const userMsg: TutorChatMessage = {
        id: `usr-${Date.now()}`,
        sender: "user",
        content: displayLabel || trimmed,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      const nextTitle =
        activeSession.messages.length === 0 && !activeStudySet && !activeSession.pastedNote
          ? (displayLabel || trimmed).slice(0, 44)
          : activeSession.title;

      const updatedHistory = [...activeSession.messages, userMsg];
      updateActiveSession((s) => ({
        ...s,
        title: nextTitle,
        messages: updatedHistory,
      }));

      const reqId = ++requestGenerationIdRef.current;
      setIsAwaitingTutor(true);
      // A new question replaces any answer still being written.
      chatAbortRef.current?.abort();
      const abort = new AbortController();
      chatAbortRef.current = abort;

      try {
        const creds = getAiCredentials();
        const contextText = buildSessionContextText(activeStudySet, activeSession.pastedNote);

        const apiMessages = updatedHistory.slice(-8).map((m) => ({
          role: m.sender === "user" ? ("user" as const) : ("assistant" as const),
          content: m.content.slice(0, AI_TUTOR_MESSAGE_MAX_CHARS),
        }));

        if (contextText && apiMessages.length > 0) {
          const lastIdx = apiMessages.length - 1;
          const withContext = buildTutorContextMessage(contextText, trimmed);
          if (withContext === null) {
            throw new Error(
              "That question is too long for the AI Tutor. Shorten it and try again.",
            );
          }
          apiMessages[lastIdx] = { ...apiMessages[lastIdx], content: withContext };
        }

        const request: ChatRequestBody = {
          messages: apiMessages,
          course:
            activeStudySet?.title || activeSession.pastedNote?.title || "General University Course",
          tool: "general",
          language: lang,
          provider: creds.provider,
          apiKey: creds.apiKey,
          model: creds.model,
          baseUrl: creds.baseUrl,
          systemPrompt: creds.systemPrompt,
          temperature: creds.temperature,
        };

        // Stream the answer: the first words show in about a second instead of after the whole reply.
        let streamed: StreamedChat | null = null;
        try {
          streamed = await streamTutorChat(request, {
            signal: abort.signal,
            onText: (full) => {
              if (requestGenerationIdRef.current === reqId) setStreamingText(full);
            },
          });
        } catch (streamErr) {
          if (!(streamErr instanceof ChatStreamUnavailableError)) throw streamErr;
        }
        if (requestGenerationIdRef.current !== reqId) return;

        if (streamed) {
          let reply = streamed.content.trim();
          if (!reply) throw new Error("Empty response from AI provider.");
          if (streamed.interrupted) {
            reply += `\n\n*(The reply was cut off: ${streamed.interrupted}. Ask again to continue.)*`;
          }
          const meta = streamed.meta;
          const doneMsg: TutorChatMessage = {
            id: `asst-${Date.now()}`,
            sender: "assistant",
            content: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            meta: meta
              ? {
                  model: meta.model,
                  ttftMs: meta.ttftMs,
                  totalMs: meta.totalMs,
                  offline: meta.source === "curriculum_engine" ? true : undefined,
                  offlineReason: meta.offlineReason,
                }
              : undefined,
          };
          setStreamingText(null);
          setIsAwaitingTutor(false);
          updateActiveSession((s) => ({ ...s, messages: [...s.messages, doneMsg] }));
          return;
        }

        // The streaming endpoint cannot be reached (old server build, a proxy that buffers):
        // the one-shot request still works, just without the live text.
        const res = await chatWithAiStudy({ data: request });

        if (requestGenerationIdRef.current !== reqId) return;
        const reply = res?.content?.trim();
        if (!reply) throw new Error("Empty response from AI provider.");
        streamAssistantReply(reply, reqId);
      } catch (err) {
        if (requestGenerationIdRef.current !== reqId) return;
        setIsAwaitingTutor(false);
        setStreamingText(null);
        setTutorError(
          err instanceof Error && isTutorTooLongError(err.message)
            ? "The study material is too large for one tutor message. Try a shorter question or a smaller set."
            : err instanceof Error
              ? err.message
              : "Could not reach the AI Tutor service. Check your connection or API settings.",
        );
      }
    },
    [
      activeSession,
      activeStudySet,
      aiPolicy,
      getAiCredentials,
      setActiveMode,
      streamAssistantReply,
      updateActiveSession,
      lang,
    ],
  );

  const handleSelectStudySet = useCallback(
    (setId: string, preferredMode?: WorkspaceMode) => {
      if (
        setId !== activeSession.studySetId &&
        timedExamActiveRef.current &&
        typeof window !== "undefined" &&
        !window.confirm(
          "You have a timed exam in progress. The clock will keep running while you are away — switch study set?",
        )
      ) {
        return;
      }
      let targetSet = studySets.find((s) => s.id === setId);
      if (!targetSet) {
        // The set may have been created a moment ago (e.g. by the A+ engine) and not be in React
        // state yet — fall back to storage instead of silently doing nothing.
        const fresh = getStudySets();
        targetSet = fresh.find((s) => s.id === setId);
        if (!targetSet) return;
        setStudySets(fresh);
      }

      const existing = sessions.find((s) => s.studySetId === setId);
      if (existing) {
        const targetMode = preferredMode ?? existing.activeMode;
        if (preferredMode) {
          setSessions((prev) =>
            prev.map((s) => (s.id === existing.id ? { ...s, activeMode: targetMode } : s)),
          );
        }
        setActiveSessionId(existing.id);
        syncUrlParams(setId, targetMode);
        return;
      }

      const freshSession = createDefaultSession({
        title: targetSet.title,
        studySetId: targetSet.id,
        activeMode: preferredMode ?? activeSession.activeMode,
      });
      setSessions((prev) => [freshSession, ...prev]);
      setActiveSessionId(freshSession.id);
      syncUrlParams(setId, freshSession.activeMode);
      toast.success(`Loaded "${targetSet.title}"`);
    },
    [studySets, sessions, activeSession.activeMode, activeSession.studySetId, syncUrlParams],
  );

  const handleNewSession = useCallback(() => {
    const fresh = createDefaultSession({ activeMode: "tutor" });
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setTutorError(null);
    syncUrlParams(null, "tutor");
  }, [syncUrlParams]);

  // The start screen reuses an untouched session, so repeated clicks do not pile up empty ones
  const openBlankSession = useCallback(() => {
    const blank = sessions.find(isBlankSession);
    if (!blank) {
      handleNewSession();
      return;
    }
    setSessions((prev) =>
      prev.map((s) => (s.id === blank.id ? { ...s, activeMode: "tutor" as const } : s)),
    );
    setActiveSessionId(blank.id);
    setTutorError(null);
    syncUrlParams(null, "tutor");
  }, [sessions, handleNewSession, syncUrlParams]);

  const handleRegenerateSmartNotes = useCallback(
    async (
      overrideNote?: PastedSourceNote,
      options?: SmartNotesEnhanceOptions,
      targetSessionId?: string,
    ) => {
      if (aiPolicy && !aiPolicy.aiEnabled) {
        const msg = "AI Study generators are currently paused by administrator policy.";
        setNotesError(msg);
        toast.error(msg);
        return;
      }
      const targetPasted = overrideNote ?? activeSession.pastedNote;
      const sourceText = buildSessionContextText(
        overrideNote ? null : activeStudySet,
        targetPasted,
      );
      if (!sourceText) {
        toast.info("Attach a chapter or paste notes first to generate Smart Notes.");
        return;
      }

      const effectiveLanguage =
        aiPolicy && !aiPolicy.enableAmharicSupport && options?.language === "am"
          ? "en"
          : (options?.language ?? lang);
      if (aiPolicy && !aiPolicy.enableAmharicSupport && options?.language === "am") {
        toast.info(
          "Amharic bilingual mode is disabled by administrator policy; generating in English.",
        );
      }

      setIsGeneratingNotes(true);
      setNotesError(null);

      try {
        const creds = getAiCredentials();
        const res = await summarizeNotesFn({
          data: {
            text: sourceText,
            titleHint: activeStudySet?.title || targetPasted?.title,
            subjectHint: activeStudySet?.subject || targetPasted?.subject,
            depth: options?.depth ?? "detailed",
            focus: options?.focus ?? "exam-focused",
            language: effectiveLanguage,
            targetSection: options?.targetSection,
            customInstruction: options?.customInstruction,
            provider: creds.provider,
            apiKey: creds.apiKey,
            baseUrl: creds.baseUrl,
            model: creds.model,
          },
        });

        // Without an AI the request fails above, so existing notes are never overwritten.
        if (res?.data) {
          if (activeStudySet && !overrideNote) {
            updateStudySet(activeStudySet.id, { notes: res.data });
            setStudySets(getStudySets());
          } else if (targetSessionId) {
            setSessions((prev) =>
              prev.map((s) =>
                s.id === targetSessionId
                  ? { ...s, customNotes: res.data, updatedAt: new Date().toISOString() }
                  : s,
              ),
            );
          } else {
            updateActiveSession((s) => ({ ...s, customNotes: res.data }));
          }
          toast.success(
            effectiveLanguage === "am"
              ? "Smart Notes generated in Amharic & English!"
              : "Smart Notes enhanced successfully",
          );
        } else {
          throw new Error("Smart Notes AI returned empty data.");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to summarize notes.";
        setNotesError(msg);
      } finally {
        setIsGeneratingNotes(false);
      }
    },
    [
      activeSession.pastedNote,
      activeStudySet,
      aiPolicy,
      getAiCredentials,
      updateActiveSession,
      lang,
    ],
  );

  const handleLoadPastedNotes = useCallback(
    (note: PastedSourceNote, generateStructureNow: boolean) => {
      const nextSession = createDefaultSession({
        title: note.title,
        studySetId: null,
        pastedNote: note,
        customNotes: null,
        activeMode: generateStructureNow ? "notes" : "tutor",
      });
      setSessions((prev) => [nextSession, ...prev]);
      setActiveSessionId(nextSession.id);
      syncUrlParams(null, nextSession.activeMode);
      toast.success(`Loaded "${note.title}" (${note.wordCount} words)`);
      if (generateStructureNow) {
        void handleRegenerateSmartNotes(note, undefined, nextSession.id);
      }
    },
    [handleRegenerateSmartNotes, syncUrlParams],
  );

  const handleSaveToNotes = useCallback(
    (msg: TutorChatMessage) => {
      const firstLine = msg.content
        .split("\n")
        .find((l) => l.trim().length > 0)
        ?.replace(/^#+\s*|\*\*/g, "")
        .slice(0, 65);

      const snippetTitle = firstLine || "Tutor Explanation";
      updateActiveSession((s) => {
        if (s.savedSnippets.some((sn) => sn.id === `snip-${msg.id}`)) return s;
        return {
          ...s,
          savedSnippets: [
            {
              id: `snip-${msg.id}`,
              title: snippetTitle,
              content: msg.content,
              sourceLabel: activeStudySet?.title || activeSession.pastedNote?.title || "AI Tutor",
              createdAt: new Date().toISOString(),
            },
            ...s.savedSnippets,
          ],
        };
      });

      addSavedResponse({
        title: snippetTitle,
        content: msg.content,
        course: activeStudySet?.title || activeSession.pastedNote?.title || "AI Study",
        tags: [activeStudySet?.subject || "ai-tutor"],
      });

      setSavedMessageIds((prev) => (prev.includes(msg.id) ? prev : [...prev, msg.id]));
      toast.success("Saved takeaway to Smart Notes");
    },
    [
      activeSession.pastedNote?.title,
      activeStudySet?.subject,
      activeStudySet?.title,
      updateActiveSession,
    ],
  );

  const createFlashcardFromSnippet = useCallback(
    async (sourceText: string) => {
      const topic = activeStudySet?.title || activeSession.pastedNote?.title || "Study Concept";
      const draft = synthesizeFlashcardFromText(sourceText, topic);

      if (activeStudySet) {
        const added = addFlashcardToSet(activeStudySet.id, draft);
        if (added) setStudySets(getStudySets());
      } else {
        const newCard: StudySetFlashcard = {
          id: `fc-${Date.now().toString(36)}`,
          front: draft.front,
          back: draft.back,
          topic: draft.topic,
          mastery: "unfamiliar",
          reviewCount: 0,
          starred: false,
        };
        updateActiveSession((s) => ({
          ...s,
          customFlashcards: [newCard, ...s.customFlashcards],
        }));
      }
      toast.success("Added flashcard to Active Recall Deck");
    },
    [activeStudySet, activeSession.pastedNote?.title, updateActiveSession],
  );

  const handleSimplifyResponse = useCallback(
    (msg: TutorChatMessage) => {
      const excerpt = msg.content.slice(0, 420);
      void handleSendPrompt(
        `Simplify this explanation using plain intuition, short steps, and an everyday analogy:\n\n"${excerpt}"`,
        "Simplify the explanation above",
      );
    },
    [handleSendPrompt],
  );

  const handleGenerateMoreCards = useCallback(async () => {
    if (aiPolicy && !aiPolicy.aiEnabled) {
      toast.error("AI Study generators are currently paused by administrator policy.");
      return;
    }
    const topic =
      activeStudySet?.title || activeSession.pastedNote?.title || "University Foundations";
    const contextText = buildSessionContextText(activeStudySet, activeSession.pastedNote);
    setIsGeneratingCards(true);

    try {
      const creds = getAiCredentials();
      const res = await generateMoreFlashcardsFn({
        data: {
          topic,
          contextText: contextText || undefined,
          count: 5,
          provider: creds.provider,
          apiKey: creds.apiKey,
          baseUrl: creds.baseUrl,
          model: creds.model,
        },
      });

      const incoming = res?.data ?? [];
      if (incoming.length === 0) throw new Error("No flashcards generated.");

      if (activeStudySet) {
        const freshCards: StudySetFlashcard[] = incoming.map((c, idx) => ({
          id: `fc-gen-${Date.now()}-${idx}`,
          front: c.front,
          back: c.back,
          topic: c.topic || activeStudySet.title,
          mastery: "unfamiliar",
          reviewCount: 0,
        }));
        updateStudySet(activeStudySet.id, {
          flashcards: [...freshCards, ...activeStudySet.flashcards],
        });
        setStudySets(getStudySets());
      } else {
        const freshCards: StudySetFlashcard[] = incoming.map((c, idx) => ({
          id: `fc-gen-${Date.now()}-${idx}`,
          front: c.front,
          back: c.back,
          topic: c.topic || topic,
          mastery: "unfamiliar",
          reviewCount: 0,
        }));
        updateActiveSession((s) => ({
          ...s,
          customFlashcards: [...freshCards, ...s.customFlashcards],
        }));
      }

      setFlashcardProgressMap((prev) => ({
        ...prev,
        [activeSession.id]: {
          ...(prev[activeSession.id] ?? makeDefaultFlashcardProgress()),
          currentIndex: 0,
          isFlipped: false,
        },
      }));
      toast.success(`Generated ${incoming.length} flashcards`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate flashcards right now.");
    } finally {
      setIsGeneratingCards(false);
    }
  }, [
    activeStudySet,
    activeSession.id,
    activeSession.pastedNote,
    aiPolicy,
    getAiCredentials,
    updateActiveSession,
  ]);

  const handleGenerateMoreQuestions = useCallback(
    async (count: 5 | 8 | 10, focusedSnippet?: string) => {
      if (aiPolicy && !aiPolicy.aiEnabled) {
        toast.error("AI Study generators are currently paused by administrator policy.");
        return;
      }
      const effectiveCount = Math.max(1, Math.min(count, aiPolicy?.maxQuestionLimit ?? 20));
      const topic = activeStudySet?.title || activeSession.pastedNote?.title || "Exam Practice";
      const contextText =
        focusedSnippet || buildSessionContextText(activeStudySet, activeSession.pastedNote);

      setIsGeneratingQuiz(true);
      try {
        const creds = getAiCredentials();
        const res = await generateMoreQuizQuestionsFn({
          data: {
            topic: focusedSnippet ? `Concept Check: ${topic}` : topic,
            contextText: contextText || undefined,
            count: effectiveCount,
            difficulty: "medium",
            provider: creds.provider,
            apiKey: creds.apiKey,
            baseUrl: creds.baseUrl,
            model: creds.model,
          },
        });

        const incoming = res?.data ?? [];
        if (incoming.length === 0) throw new Error("No quiz questions generated.");

        const formatted: StudySetQuizQuestion[] = incoming.map((q, idx) => ({
          id: `qz-gen-${Date.now()}-${idx}`,
          question: q.question,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          topic: q.topic || topic,
          difficulty: q.difficulty || "medium",
        }));

        if (activeStudySet && !focusedSnippet) {
          updateStudySet(activeStudySet.id, {
            quizzes: [...formatted, ...activeStudySet.quizzes],
          });
          setStudySets(getStudySets());
        } else {
          updateActiveSession((s) => ({
            ...s,
            customQuizzes: [...formatted, ...s.customQuizzes],
          }));
        }

        setQuizProgressMap((prev) => ({
          ...prev,
          [activeSession.id]: {
            ...makeDefaultQuizProgress(),
            questionLimit: count,
          },
        }));
        toast.success(`Loaded ${formatted.length} practice questions`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not generate quiz questions.");
      } finally {
        setIsGeneratingQuiz(false);
      }
    },
    [
      activeStudySet,
      activeSession.id,
      activeSession.pastedNote,
      aiPolicy,
      getAiCredentials,
      updateActiveSession,
    ],
  );

  const handleHighlightAction = useCallback(
    async (action: HighlightActionType, selectedText: string) => {
      if (action === "flashcard") {
        await createFlashcardFromSnippet(selectedText);
        return;
      }

      if (action === "quiz") {
        setActiveMode("quiz");
        await handleGenerateMoreQuestions(5, selectedText);
        return;
      }

      if (action === "simplify") {
        setActiveMode("tutor");
        const reqId = ++requestGenerationIdRef.current;
        setIsAwaitingTutor(true);
        setTutorError(null);

        const userMsg: TutorChatMessage = {
          id: `usr-${Date.now()}`,
          sender: "user",
          content: `Explain simpler: "${selectedText.slice(0, 140)}${selectedText.length > 140 ? "..." : ""}"`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };

        updateActiveSession((s) => ({
          ...s,
          messages: [...s.messages, userMsg],
        }));

        try {
          const creds = getAiCredentials();
          const res = await deepLearningToolFn({
            data: {
              tool: "explain",
              query: selectedText,
              contextText: buildSessionContextText(activeStudySet, activeSession.pastedNote),
              titleHint: activeStudySet?.title || activeSession.pastedNote?.title,
              subjectHint: activeStudySet?.subject || activeSession.pastedNote?.subject,
              level: "simple",
              language: lang,
              provider: creds.provider,
              apiKey: creds.apiKey,
              baseUrl: creds.baseUrl,
              model: creds.model,
            },
          });

          if (requestGenerationIdRef.current !== reqId) return;
          streamAssistantReply(
            res?.content || `Here is a simpler breakdown:\n\n${selectedText}`,
            reqId,
            "Simplified",
          );
        } catch (err) {
          if (requestGenerationIdRef.current !== reqId) return;
          setIsAwaitingTutor(false);
          setTutorError(err instanceof Error ? err.message : "Could not simplify selected text.");
        }
      }
    },
    [
      activeSession.pastedNote,
      activeStudySet,
      createFlashcardFromSnippet,
      getAiCredentials,
      handleGenerateMoreQuestions,
      setActiveMode,
      streamAssistantReply,
      updateActiveSession,
      lang,
    ],
  );

  const handleCopilotQuickAction = useCallback(
    (actionId: string, promptText?: string) => {
      if (actionId === "plan") {
        setActiveMode("tutor");
        void handleSendPrompt(
          `Build me a realistic study plan for the next 7 days from my real progress below. Prioritise weak topics and due reviews, keep each day under 90 minutes, and end with one motivating tip.\n\n${coachDigest(studySets)}`,
          "/plan — build my study plan",
        );
        return;
      }
      if (actionId === "review") {
        const top = buildCoachPlan(studySets).tasks.find((t) => t.kind === "review");
        if (top) {
          handleSelectStudySet(top.setId, "flashcards");
          toast.success("Opening your due cards");
        } else {
          toast.message("Nothing is due right now — you're all caught up.");
        }
        return;
      }
      if (actionId === "regen_notes") {
        setActiveMode("notes");
        void handleRegenerateSmartNotes();
        return;
      }
      if (actionId === "notes_to_cards" || actionId === "gen_more_cards") {
        setActiveMode("flashcards");
        void handleGenerateMoreCards();
        return;
      }
      if (actionId === "filter_learning") {
        setActiveMode("flashcards");
        setFlashcardProgressMap((prev) => ({
          ...prev,
          [activeSession.id]: {
            ...(prev[activeSession.id] ?? makeDefaultFlashcardProgress()),
            filter: "learning",
            currentIndex: 0,
            isFlipped: false,
          },
        }));
        return;
      }
      if (actionId === "gen_more_quiz") {
        setActiveMode("quiz");
        void handleGenerateMoreQuestions(5);
        return;
      }
      if (promptText) {
        void handleSendPrompt(promptText);
      }
    },
    [
      activeSession.id,
      handleGenerateMoreCards,
      handleGenerateMoreQuestions,
      handleRegenerateSmartNotes,
      handleSendPrompt,
      handleSelectStudySet,
      studySets,
      setActiveMode,
    ],
  );

  const combinedFlashcards = useMemo(() => {
    const custom = activeSession.customFlashcards;
    const setCards = activeStudySet?.flashcards ?? [];
    return [...custom, ...setCards];
  }, [activeSession.customFlashcards, activeStudySet]);

  const [aplusFilter, setAplusFilter] = useState<APlusCardFilter>(DEFAULT_APLUS_FILTER);
  const [aplusFile, setAplusFile] = useState<File | null>(null);
  const [aplusFiles, setAplusFiles] = useState<File[] | null>(null);
  const [aplusUpgradeSetId, setAplusUpgradeSetId] = useState<string | null>(null);
  const [aplusRegen, setAplusRegen] = useState<{
    setId: string;
    target: "notes" | "flashcards" | "exam";
  } | null>(null);
  const [isAplusOpen, setIsAplusOpen] = useState(false);
  useEffect(() => {
    setAplusFilter(DEFAULT_APLUS_FILTER);
  }, [activeStudySet?.id]);
  // The tab badge counts every exam question (multiple-choice, written, fill-in, matching…).
  const aplusExamCount = useMemo(
    () =>
      activeStudySet?.aplus
        ? (getBlob<{ questions: Array<{ verification?: string }> }>(
            activeStudySet.aplus.examRef,
          )?.questions.filter((q) => q.verification !== "review").length ?? 0)
        : 0,
    [activeStudySet?.aplus],
  );
  const flashcardsForDeck = useMemo(
    () =>
      activeStudySet?.aplus
        ? filterAplusCards(combinedFlashcards, aplusFilter)
        : combinedFlashcards,
    [combinedFlashcards, activeStudySet?.aplus, aplusFilter],
  );

  /** Opens the uploader to rewrite what was built offline; it asks before replacing anything. */
  const retryWithAi = (setId: string) => {
    setAplusUpgradeSetId(setId);
    setAplusRegen(null);
    setIsAplusOpen(true);
  };

  /** Retry only failed/missing chunks for an A+ study set (never overwrites completed chunks). */
  const retryFailedChunks = useCallback(
    async (setId: string, chunkKeys: string[], field?: ChunkField) => {
      const set = getStudySetById(setId);
      if (!set?.aplus?.jobId || chunkKeys.length === 0) return;
      const target =
        field === "notes"
          ? "notes"
          : field === "cards"
            ? "flashcards"
            : field === "questions"
              ? "exam"
              : undefined;
      const toastId = toast.loading(
        `Retrying ${chunkKeys.length} failed ${chunkKeys.length === 1 ? "chunk" : "chunks"}…`,
      );
      try {
        const { retryAplusSection } = await import("@/lib/aplus/engine");
        const res = await retryAplusSection({
          creds: getAiCredentials(),
          jobId: set.aplus.jobId,
          setId,
          chunkKeys,
          target,
        });
        setStudySets(getStudySets());
        if (res.ok) {
          toast.success("Missing section regenerated successfully", { id: toastId });
        } else if ("error" in res) {
          toast.error(res.error || "Could not retry missing chunks.", { id: toastId });
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Retry failed.", { id: toastId });
      }
    },
    [getAiCredentials],
  );

  const [verifyingSetId, setVerifyingSetId] = useState<string | null>(null);

  /** Independently verify unverified answer keys on an existing A+ study set. */
  const verifyExistingSet = useCallback(
    async (setId: string) => {
      if (verifyingSetId) return;
      setVerifyingSetId(setId);
      const toastId = toast.loading("Verifying answer keys against your source…");
      try {
        const { verifyStudySetAnswers } = await import("@/lib/aplus/engine");
        const res = await verifyStudySetAnswers({ setId, creds: getAiCredentials() });
        setStudySets(getStudySets());
        if (res.ok) {
          if (res.remainingUnverified === 0) {
            toast.success(
              `Verified ${res.confirmed} answer${res.confirmed === 1 ? "" : "s"}${res.flagged ? ` · ${res.flagged} flagged for review` : ""}.`,
              { id: toastId },
            );
          } else {
            toast.info(
              `Verified ${res.confirmed}; ${res.remainingUnverified} could not be verified.`,
              { id: toastId },
            );
          }
        } else {
          toast.error(res.error || "Could not verify answer keys.", { id: toastId });
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Verification failed.", { id: toastId });
      } finally {
        setVerifyingSetId(null);
      }
    },
    [getAiCredentials, verifyingSetId],
  );

  // Hydrate persisted ExamQuiz attempt per user + study set/session across refreshes.
  const quizPersistKey = activeStudySet?.id ?? activeSession.id;
  useEffect(() => {
    if (!hasHydratedRef.current || activeStudySet?.aplus) return;
    if (quizProgressMap[activeSession.id]) return;
    const saved = loadSimpleQuizAttempt(quizPersistKey);
    if (!saved || saved.isFinished) return;
    setQuizProgressMap((prev) => ({
      ...prev,
      [activeSession.id]: {
        ...makeDefaultQuizProgress(),
        currentIndex: saved.currentIndex,
        selectedAnswers: saved.selectedAnswers,
        expandedExplainWhy: saved.expandedExplainWhy,
        missedQuestionIds: saved.missedQuestionIds,
        retryMissedOnly: saved.retryMissedOnly,
        questionOrder: saved.questionOrder,
        optionOrders: saved.optionOrders,
        flaggedIds: saved.flaggedIds,
        startedAt: saved.startedAt,
        endsAt: saved.endsAt,
        isFinished: saved.isFinished,
      },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizPersistKey, activeStudySet?.aplus]);

  const combinedQuizzes = useMemo(() => {
    const custom = activeSession.customQuizzes;
    const setQuizzes = activeStudySet?.quizzes ?? [];
    return [...custom, ...setQuizzes];
  }, [activeSession.customQuizzes, activeStudySet]);

  const currentFlashcardProgress =
    flashcardProgressMap[activeSession.id] ?? makeDefaultFlashcardProgress();
  const currentQuizProgress = quizProgressMap[activeSession.id] ?? makeDefaultQuizProgress();
  const currentNotesSections = notesSectionMap[activeSession.id] ?? makeDefaultNotesSections();

  const handleGradeCard = (cardId: string, mastery: FlashcardMastery) => {
    if (activeStudySet?.flashcards.some((c) => c.id === cardId)) {
      updateFlashcardMastery(activeStudySet.id, cardId, mastery);
      setStudySets(getStudySets());
    } else {
      // Cards that belong to no study set are scheduled and counted too, like a set's own cards.
      reviewCard(cardId, mastery);
      logActivity(1);
      updateActiveSession((s) => ({
        ...s,
        customFlashcards: s.customFlashcards.map((c) =>
          c.id === cardId ? { ...c, mastery, reviewCount: c.reviewCount + 1 } : c,
        ),
      }));
    }
  };

  const handleAddManualCard = (card: { front: string; back: string; topic?: string }) => {
    if (activeStudySet) {
      addFlashcardToSet(activeStudySet.id, card);
      setStudySets(getStudySets());
    } else {
      const created: StudySetFlashcard = {
        id: `fc-man-${Date.now().toString(36)}`,
        front: card.front,
        back: card.back,
        topic: card.topic || "Custom Card",
        mastery: "unfamiliar",
        reviewCount: 0,
      };
      updateActiveSession((s) => ({
        ...s,
        customFlashcards: [created, ...s.customFlashcards],
      }));
    }
    toast.success("Added card to deck");
  };

  const handleCompleteQuiz = (scorePct: number, weakTopics: string[]) => {
    if (activeStudySet) {
      recordQuizAttempt(activeStudySet.id, { scorePct, weakTopics });
      setStudySets(getStudySets());
      if (loggedIn) {
        const totalQuestions = Math.max(1, activeStudySet.quizzes.length);
        const correctCount = Math.round((scorePct / 100) * totalQuestions);
        void recordAiStudyQuizAttemptFn({
          data: {
            studySetId: activeStudySet.id,
            mode: "exam_quiz",
            totalQuestions,
            correctCount,
            scorePct,
            durationSec: 0,
            weakTopics,
            wrongIds: [],
          },
        }).catch(() => {});
      }
    }
    toast.success(`Quiz completed · ${scorePct}%`);
  };

  const activeAnyGeneration =
    isAwaitingTutor ||
    streamingText !== null ||
    isGeneratingNotes ||
    isGeneratingCards ||
    isGeneratingQuiz;

  const extraToolStudySet = activeStudySet ?? studySets[0] ?? null;

  // Chosen or dropped documents go straight to generation / batch queue.
  const startUpload = (files: File | File[]) => {
    const arr = Array.isArray(files) ? files : [files];
    if (arr.length === 0) return;
    setAplusUpgradeSetId(null);
    setAplusRegen(null);
    setAplusFile(arr.length === 1 ? arr[0] : null);
    setAplusFiles(arr.length > 1 ? arr : null);
    setIsAplusOpen(true);
  };
  // Dialogs have their own drop areas, so the page only takes drops while none of them is open.
  const isDialogOpen =
    isAplusOpen ||
    isUploadModalOpen ||
    isPasteModalOpen ||
    isChapterPickerOpen ||
    isSettingsOpen ||
    extraToolOpen !== null;
  const dragHasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");

  return (
    <div
      className="relative flex flex-1 min-h-0 overflow-hidden bg-background text-foreground transition-colors duration-150"
      onDragOver={(e) => {
        if (!dragHasFiles(e)) return;
        // Also with a dialog open: otherwise a stray drop would replace the page with the file.
        e.preventDefault();
        if (!isDialogOpen) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
      }}
      onDrop={(e) => {
        if (!dragHasFiles(e)) return;
        e.preventDefault();
        setIsDragging(false);
        if (isDialogOpen) return;
        const dropped = Array.from(e.dataTransfer.files);
        if (dropped.length === 0) return;
        startUpload(dropped);
      }}
    >
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept={UPLOAD_ACCEPT}
        className="hidden"
        aria-label="Upload any book, slide, or document file"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          if (picked.length > 0) startUpload(picked);
          e.target.value = "";
        }}
      />
      {isDragging && !showHome && (
        <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-sky-500 bg-card/95 px-6 text-center">
          <Upload className="size-10 text-sky-600 dark:text-sky-400" aria-hidden />
          <p className="text-lg font-bold">Drop your file to make notes, flashcards and an exam</p>
        </div>
      )}

      {/* Zone 1: Collapsible Left Sidebar (260px) */}
      <StudySidebar
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        isMobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
        studySets={studySets}
        activeStudySetId={showHome || linkState ? null : (activeStudySet?.id ?? null)}
        onSelectStudySet={(setId) => handleSelectStudySet(setId)}
        onOpenUploadModal={chooseFile}
        onOpenPasteNotesModal={() => setIsPasteModalOpen(true)}
        onOpenExtraToolsModal={(tool) => setExtraToolOpen(tool)}
        sessions={sessions}
        activeSessionId={activeSession.id}
        onSelectSession={(id) => {
          if (
            id !== activeSession.id &&
            timedExamActiveRef.current &&
            typeof window !== "undefined" &&
            !window.confirm(
              "You have a timed exam in progress. The clock will keep running while you are away — switch session?",
            )
          ) {
            return;
          }
          const target = sessions.find((s) => s.id === id);
          setActiveSessionId(id);
          setTutorError(null);
          if (target) syncUrlParams(target.studySetId, target.activeMode);
        }}
        onNewSession={handleNewSession}
        onRenameSession={(id, title) =>
          setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)))
        }
        onDeleteSession={(id) => {
          if (loggedIn) {
            void deleteAiStudyChatSessionFn({ data: { sessionId: id } }).catch(() => {});
          }
          setSessions((prev) => {
            const next = prev.filter((s) => s.id !== id);
            if (next.length === 0) {
              const fallback = createDefaultSession();
              setActiveSessionId(fallback.id);
              return [fallback];
            }
            if (activeSessionId === id) {
              setActiveSessionId(next[0].id);
            }
            return next;
          });
        }}
      />

      {/* Zone 2 & 3: Fluid Center Reading Stage + Sticky Bottom Copilot Bar */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Docked Stage Top Bar + Segmented Mode Switcher */}
        <header
          className={cn(
            "shrink-0 z-20 border-b border-border bg-card/95 px-3 py-2 backdrop-blur-md @container sm:px-6 print:hidden",
            stageMode === "notes" && "overflow-hidden [scrollbar-gutter:stable_both-edges]",
          )}
        >
          {/* Where the header is wide enough, title, mode switcher and tools share one row (the
              top-row wrapper uses `contents` so its two halves flank the switcher) and the tools
              are icons only; narrower, the switcher drops to a second row. */}
          <div
            className={cn(
              "mx-auto space-y-2 @[52rem]:flex @[52rem]:items-center @[52rem]:gap-3 @[52rem]:space-y-0",
              // Same column as the notes below, which are wider for sets with a chapter outline.
              stageMode === "notes" && activeStudySet?.aplus ? "max-w-6xl" : "max-w-4xl",
            )}
          >
            {/* Top Row: Toggle + Title + Course Code + Utility Buttons */}
            <div className="flex items-center justify-between gap-2.5 max-sm:flex-wrap max-sm:gap-y-1 @[52rem]:contents">
              <div className="flex min-w-0 items-center gap-2 max-sm:contents @[52rem]:order-1 @[52rem]:flex-1">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  aria-label="Open study sidebar"
                  className="inline-flex lg:hidden size-8 max-md:size-11 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-foreground transition-colors duration-150 hover:bg-muted focus-visible:rounded-xl"
                >
                  <PanelLeft className="size-4" />
                </button>

                {sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(false)}
                    aria-label="Expand sidebar"
                    title="Expand sidebar"
                    className="hidden lg:inline-flex size-8 max-md:size-11 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-foreground transition-colors duration-150 hover:bg-muted focus-visible:rounded-xl"
                  >
                    <PanelLeft className="size-4" />
                  </button>
                )}

                {!showHome && (
                  <button
                    type="button"
                    onClick={goHome}
                    aria-label="Back to the start screen"
                    title="Start screen"
                    className="inline-flex size-8 max-md:size-11 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-slate-600 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-300"
                  >
                    <House className="size-4" aria-hidden />
                  </button>
                )}

                <h1
                  title={activeStudySet?.title || activeSession.pastedNote?.title}
                  className="truncate max-sm:order-last max-sm:basis-full max-sm:text-base font-serif text-lg sm:text-xl font-bold tracking-tight text-foreground @[52rem]:text-base"
                >
                  {showHome || linkState
                    ? "AI Study"
                    : activeStudySet?.title ||
                      activeSession.pastedNote?.title ||
                      "AI Study Workspace"}
                </h1>

                {!showHome && !linkState && activeStudySet?.courseCode && (
                  <span className="hidden sm:inline-flex shrink-0 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300 @[52rem]:hidden">
                    {activeStudySet.courseCode}
                  </span>
                )}
                {!showHome && !linkState && activeStudySet?.isSample && (
                  <span className="hidden sm:inline-flex shrink-0 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300 @[52rem]:hidden">
                    Sample set
                  </span>
                )}
                {!showHome && !linkState && activeStudySet && (
                  <WorkspaceNotesReadBadge studySet={activeStudySet} />
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5 max-sm:ml-auto @[52rem]:order-3">
                {!showHome && (
                  <button
                    type="button"
                    onClick={chooseFile}
                    aria-label="Upload any book, slide, or document file"
                    className="inline-flex h-8 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3 text-xs font-bold text-white shadow-xs transition hover:brightness-110 focus-visible:rounded-xl"
                  >
                    <Upload className="size-3.5" aria-hidden />
                    <span className="hidden sm:inline @[52rem]:hidden">Upload</span>
                  </button>
                )}
                {!showHome && !linkState && activeStudySet && (
                  <button
                    type="button"
                    onClick={() => setExtraToolOpen("sources")}
                    aria-label="Preview uploaded source documents"
                    title="Source Document Preview & Search"
                    className="inline-flex h-8 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-slate-600 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-300"
                  >
                    <FileSearch className="size-3.5" aria-hidden />
                    <span className="hidden lg:inline @[52rem]:hidden">Sources</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExtraToolOpen("library")}
                  aria-label="Open study sets, progress, mistakes, and extra study modes"
                  title="Study Library, Analytics, Mistakes & Written Practice"
                  className="inline-flex h-8 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-slate-600 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-300"
                >
                  <LayoutGrid className="size-3.5" aria-hidden />
                  <span className="hidden md:inline @[52rem]:hidden">Tools</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  aria-label="Configure AI model settings"
                  title="AI Model & Provider Settings"
                  className="inline-flex size-8 max-md:size-11 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-slate-600 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:rounded-xl dark:text-slate-300"
                >
                  <SlidersHorizontal className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Bottom Row: 4-Mode Switcher (Always legible on mobile & desktop) */}
            <nav
              aria-label="Study workspace modes"
              className={cn(
                "grid grid-cols-4 sm:inline-flex w-full sm:w-auto items-center rounded-xl border border-border bg-muted/50 p-0.5 @[52rem]:order-2 @[52rem]:shrink-0",
                (showHome || linkState) && "hidden sm:hidden",
              )}
            >
              {(
                [
                  { id: "tutor", label: "AI Tutor", shortLabel: "Tutor", icon: MessageSquare },
                  { id: "notes", label: "Smart Notes", shortLabel: "Notes", icon: FileText },
                  {
                    id: "flashcards",
                    label: "Flashcards",
                    shortLabel: "Cards",
                    icon: Layers,
                    count: combinedFlashcards.length,
                  },
                  {
                    id: "quiz",
                    label: "Exam Quiz",
                    shortLabel: "Quiz",
                    icon: GraduationCap,
                    count: activeStudySet?.aplus ? aplusExamCount : combinedQuizzes.length,
                  },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                const isActive = activeSession.activeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setActiveMode(mode.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "inline-flex max-md:min-h-11 pointer-coarse:min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:rounded-lg",
                      isActive
                        ? "bg-card text-foreground shadow-xs"
                        : "text-slate-600 hover:text-foreground dark:text-slate-300",
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-3.5 shrink-0",
                        isActive
                          ? "text-sky-600 dark:text-sky-400"
                          : "text-slate-500 dark:text-slate-400",
                      )}
                      aria-hidden
                    />
                    <span className="sm:hidden">{mode.shortLabel}</span>
                    <span className="hidden sm:inline">{mode.label}</span>
                    {"count" in mode && mode.count > 0 && (
                      <span className="hidden md:inline-flex rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                        {mode.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        <div className="shrink-0 empty:hidden print:hidden">
          {aiPolicy && !aiPolicy.aiEnabled && (
            <div
              role="status"
              className="mx-3 mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 sm:mx-6"
            >
              AI Study assistant and generators are temporarily paused by administrator policy. Your
              saved study sets, notes, and decks remain available.
            </div>
          )}
          {/* A+ engine: any PDF/PPT/Word upload auto-generates notes + flashcards + exam. Its
              "unfinished" and "building" notices are slim strips here, in the page, not floating. */}
          <APlusUploader
            open={isAplusOpen}
            initialFile={aplusFile}
            initialFiles={aplusFiles}
            upgradeSetId={aplusUpgradeSetId}
            regenerateTarget={aplusRegen}
            onReopen={() => setIsAplusOpen(true)}
            onClose={() => {
              setIsAplusOpen(false);
              setAplusFile(null);
              setAplusFiles(null);
              setAplusUpgradeSetId(null);
              setAplusRegen(null);
              setStudySets(getStudySets());
            }}
            onOpenSet={(setId, mode) => {
              setStudySets(getStudySets());
              handleSelectStudySet(setId, mode);
            }}
          />
        </div>

        {/* Scrollable Fluid Center Study Stage (max-w-3xl) */}
        {/* The key and restoration id stop the router's scroll restoration from copying one
            view's scroll position onto the next */}
        <div
          key={stageKey}
          data-scroll-restoration-id={`ai-study-stage:${stageKey}`}
          // No top padding here: a bar stuck to the top would sit below it, with notes showing in the gap.
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-3 pb-4 sm:px-6 sm:pb-5",
            // Equal room on both sides, so the notes line up with the header and the chat box.
            stageMode === "notes" && "[scrollbar-gutter:stable_both-edges]",
          )}
        >
          <div
            className={cn(
              "mx-auto w-full pt-4 sm:pt-5",
              stageMode === "notes"
                ? activeStudySet?.aplus
                  ? "max-w-6xl"
                  : "max-w-4xl"
                : "max-w-3xl",
            )}
          >
            {showHome && (
              <AIStudyHome
                studySets={mounted ? studySets : []}
                isDragging={isDragging}
                loggedIn={loggedIn || !authReady}
                onChooseFile={chooseFile}
                onOpenSet={(setId, mode) => handleSelectStudySet(setId, mode)}
                onPasteNotes={() => {
                  openBlankSession();
                  setIsPasteModalOpen(true);
                }}
                onAskTutor={openBlankSession}
                onMoreSources={() => {
                  setUploadModalTab("images");
                  setIsUploadModalOpen(true);
                }}
                onSeeAll={() => setExtraToolOpen("library")}
              >
                {mounted && (
                  <StudyAutopilot
                    studySets={studySets}
                    onOpen={(setId, mode) => handleSelectStudySet(setId, mode)}
                  />
                )}
              </AIStudyHome>
            )}

            {stageMode === "unavailable" && linkState && <StudySetUnavailable state={linkState} />}

            {stageMode === "tutor" && (
              <TutorChat
                activeStudySet={activeStudySet}
                pastedNote={activeSession.pastedNote}
                quickCourses={studySets}
                messages={activeSession.messages}
                savedMessageIds={savedMessageIds}
                streamingText={streamingText}
                isAwaitingResponse={isAwaitingTutor}
                errorBanner={tutorError}
                onRetryLastError={() => {
                  if (lastFailedPromptRef.current) {
                    void handleSendPrompt(
                      lastFailedPromptRef.current.prompt,
                      lastFailedPromptRef.current.displayLabel,
                    );
                  }
                }}
                onDismissError={() => setTutorError(null)}
                onStopGenerating={handleStopGenerating}
                onSendPrompt={(p, label) => void handleSendPrompt(p, label)}
                onSelectCourse={(id) => handleSelectStudySet(id)}
                onSaveToNotes={handleSaveToNotes}
                onMakeFlashcard={(m) => void createFlashcardFromSnippet(m.content)}
                onSimplifyResponse={handleSimplifyResponse}
                onHighlightAction={(action, snippet) => void handleHighlightAction(action, snippet)}
                onStarterSummarizeChapter={() => setIsChapterPickerOpen(true)}
                onStarterPracticeExam={() => {
                  if (!activeStudySet && studySets.length > 0) {
                    handleSelectStudySet(studySets[0].id, "quiz");
                  } else {
                    setActiveMode("quiz");
                  }
                }}
                onStarterPasteNotes={() => setIsPasteModalOpen(true)}
                onOpenMode={(mode) => setActiveMode(mode)}
              />
            )}

            {stageMode === "notes" && activeStudySet?.aplus && (
              <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
                <APlusNotesViewer
                  key={activeStudySet.id}
                  studySet={activeStudySet}
                  onUpgrade={() => retryWithAi(activeStudySet.id)}
                  onRegenerate={() => {
                    setAplusRegen({ setId: activeStudySet.id, target: "notes" });
                    setAplusUpgradeSetId(null);
                    setIsAplusOpen(true);
                  }}
                  onRetryChunks={(keys) => void retryFailedChunks(activeStudySet.id, keys, "notes")}
                  onVerifyAnswers={() => void verifyExistingSet(activeStudySet.id)}
                  verifying={verifyingSetId === activeStudySet.id}
                  onAskChapter={(chapterTitle, excerpt) =>
                    void handleSendPrompt(
                      `Using chapter "${chapterTitle}", explain the core concepts clearly with exam takeaways:\n\n${excerpt}`,
                      `Explain chapter: ${chapterTitle}`,
                    )
                  }
                />
              </Suspense>
            )}

            {stageMode === "notes" && !activeStudySet?.aplus && (
              <Suspense fallback={<StudyPanelSkeleton variant="notes" />}>
                <SmartNotesErrorBoundary
                  onRetry={() => void handleRegenerateSmartNotes()}
                  onOpenPasteNotes={() => setIsPasteModalOpen(true)}
                >
                  <SmartNotes
                    activeStudySet={activeStudySet}
                    pastedNote={activeSession.pastedNote}
                    customNotes={activeSession.customNotes}
                    savedSnippets={activeSession.savedSnippets}
                    sectionState={currentNotesSections}
                    isGenerating={isGeneratingNotes}
                    errorBanner={notesError}
                    onToggleSection={(section) =>
                      setNotesSectionMap((prev) => {
                        const current = prev[activeSession.id] ?? makeDefaultNotesSections();
                        return {
                          ...prev,
                          [activeSession.id]: {
                            ...current,
                            [section]: !current[section],
                          },
                        };
                      })
                    }
                    onSetAllSections={(expanded) =>
                      setNotesSectionMap((prev) => ({
                        ...prev,
                        [activeSession.id]: {
                          overviewOutcomes: expanded,
                          coreConcepts: expanded,
                          comparisons: expanded,
                          workflows: expanded,
                          definitionsFormulas: expanded,
                          scenarios: expanded,
                          examTraps: expanded,
                          savedSnippets: expanded,
                        },
                      }))
                    }
                    onRegenerateNotes={(options) =>
                      void handleRegenerateSmartNotes(undefined, options)
                    }
                    onRemoveSnippet={(snippetId) =>
                      updateActiveSession((s) => ({
                        ...s,
                        savedSnippets: s.savedSnippets.filter((sn) => sn.id !== snippetId),
                      }))
                    }
                    onAskTutorAboutSection={(prompt) => void handleSendPrompt(prompt)}
                    onAddFlashcard={handleAddManualCard}
                    onQuickQuiz={(snippet) => void handleHighlightAction("quiz", snippet)}
                    onHighlightAction={(action, snippet) =>
                      void handleHighlightAction(action, snippet)
                    }
                    onOpenPasteNotes={() => setIsPasteModalOpen(true)}
                  />
                </SmartNotesErrorBoundary>
              </Suspense>
            )}

            {stageMode === "flashcards" && activeStudySet?.aplus && (
              <MissingChunksNotice
                report={activeStudySet.aplus.report}
                field="cards"
                onRetryChunks={(keys) => void retryFailedChunks(activeStudySet.id, keys, "cards")}
              />
            )}

            {stageMode === "flashcards" && activeStudySet?.aplus && (
              <OfflineNotice
                share={offlineShare(activeStudySet.flashcards, activeStudySet.aplus.report.engine)}
                what="flashcards"
                onRetry={() => retryWithAi(activeStudySet.id)}
              />
            )}

            {stageMode === "flashcards" && activeStudySet?.aplus && (
              <APlusFlashcardsBar
                studySet={activeStudySet}
                filter={aplusFilter}
                onChange={setAplusFilter}
                shownCount={flashcardsForDeck.length}
              />
            )}

            {stageMode === "flashcards" && (
              <Suspense fallback={<StudyPanelSkeleton variant="cards" />}>
                <FlashcardDeck
                  cards={flashcardsForDeck}
                  topicTitle={
                    activeStudySet?.title || activeSession.pastedNote?.title || "Active Recall Deck"
                  }
                  progress={currentFlashcardProgress}
                  isGenerating={isGeneratingCards}
                  onProgressChange={(next) =>
                    setFlashcardProgressMap((prev) => ({
                      ...prev,
                      [activeSession.id]: next,
                    }))
                  }
                  onGradeCard={handleGradeCard}
                  onGenerateMoreCards={() => void handleGenerateMoreCards()}
                  onAddManualCard={handleAddManualCard}
                  onRegenerateCards={
                    activeStudySet?.aplus
                      ? () => {
                          setAplusRegen({ setId: activeStudySet.id, target: "flashcards" });
                          setAplusUpgradeSetId(null);
                          setIsAplusOpen(true);
                        }
                      : undefined
                  }
                />
              </Suspense>
            )}

            {stageMode === "quiz" && activeStudySet?.aplus && (
              <Suspense fallback={<StudyPanelSkeleton variant="quiz" />}>
                <APlusExam
                  key={activeStudySet.id}
                  studySet={activeStudySet}
                  onRegenerate={() => {
                    setAplusRegen({ setId: activeStudySet.id, target: "exam" });
                    setAplusUpgradeSetId(null);
                    setIsAplusOpen(true);
                  }}
                  onRetryWithAi={() => retryWithAi(activeStudySet.id)}
                  onRetryChunks={(keys) =>
                    void retryFailedChunks(activeStudySet.id, keys, "questions")
                  }
                  onVerifyAnswers={() => void verifyExistingSet(activeStudySet.id)}
                  verifying={verifyingSetId === activeStudySet.id}
                  onTimedActiveChange={(active) => {
                    timedExamActiveRef.current = active;
                  }}
                  onPracticeWeakWithAi={(topics) =>
                    void handleSendPrompt(
                      `Generate additional targeted practice questions and clear explanations for my weak topics: ${topics.join(", ")}. Ground every question strictly in the uploaded material.`,
                      `Practice weak topics: ${topics.join(", ")}`,
                    )
                  }
                />
              </Suspense>
            )}

            {stageMode === "quiz" && !activeStudySet?.aplus && (
              <Suspense fallback={<StudyPanelSkeleton variant="quiz" />}>
                <ExamQuiz
                  questions={combinedQuizzes}
                  topicTitle={
                    activeStudySet?.title || activeSession.pastedNote?.title || "Exam Arena"
                  }
                  progress={currentQuizProgress}
                  isGenerating={isGeneratingQuiz}
                  onProgressChange={(next) => {
                    setQuizProgressMap((prev) => ({
                      ...prev,
                      [activeSession.id]: next,
                    }));
                    if (next.isFinished) {
                      clearSimpleQuizAttempt(quizPersistKey);
                    } else {
                      saveSimpleQuizAttempt(quizPersistKey, {
                        questionOrder: next.questionOrder ?? [],
                        optionOrders: next.optionOrders ?? {},
                        selectedAnswers: next.selectedAnswers,
                        expandedExplainWhy: next.expandedExplainWhy,
                        flaggedIds: next.flaggedIds ?? {},
                        missedQuestionIds: next.missedQuestionIds,
                        retryMissedOnly: next.retryMissedOnly,
                        mode: "immediate",
                        currentIndex: next.currentIndex,
                        startedAt: next.startedAt || Date.now(),
                        endsAt: next.endsAt ?? null,
                        timed: Boolean(next.endsAt),
                        isFinished: false,
                      });
                    }
                  }}
                  onGenerateMoreQuestions={(count) => void handleGenerateMoreQuestions(count)}
                  onCompleteQuiz={handleCompleteQuiz}
                  onReviewWeakInTutor={(topics) =>
                    void handleSendPrompt(
                      `Focus on teaching me the concepts behind these missed exam topics: ${topics.join(", ")}. Include common exam traps.`,
                      `Review weak topics: ${topics.join(", ")}`,
                    )
                  }
                />
              </Suspense>
            )}
          </div>
        </div>

        {/* Sticky Bottom Copilot Prompt Bar */}
        {!showHome && !linkState && (
          <CopilotPromptBar
            activeMode={activeSession.activeMode}
            activeStudySet={activeStudySet}
            pastedNote={activeSession.pastedNote}
            isGenerating={activeAnyGeneration}
            aiDisabled={aiPolicy ? !aiPolicy.aiEnabled : false}
            suggestedPrompts={aiPolicy?.suggestedPrompts}
            onDetachStudySet={() => {
              updateActiveSession((s) => ({ ...s, studySetId: null }));
              syncUrlParams(null, activeSession.activeMode);
            }}
            onDetachPastedNote={() =>
              updateActiveSession((s) => ({
                ...s,
                pastedNote: null,
                customNotes: null,
              }))
            }
            onOpenAttachNotes={() => setIsPasteModalOpen(true)}
            onSubmitPrompt={(p, label) => void handleSendPrompt(p, label)}
            onStopGenerating={handleStopGenerating}
            onQuickAction={handleCopilotQuickAction}
          />
        )}
      </div>

      {/* Paste Lecture Notes Modal */}
      {isPasteModalOpen && (
        <Suspense fallback={null}>
          <PasteNotesModal
            isOpen={isPasteModalOpen}
            initialNote={null}
            onClose={() => setIsPasteModalOpen(false)}
            onLoadNotes={handleLoadPastedNotes}
          />
        </Suspense>
      )}

      {/* Chapter Picker Dialog from Starter Card */}
      <Dialog open={isChapterPickerOpen} onOpenChange={setIsChapterPickerOpen}>
        <DialogContent className="sm:max-w-lg rounded-2xl border border-border bg-card">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
              <BookOpen className="size-4 text-sky-600 dark:text-sky-400" aria-hidden />
              <span>Choose a Chapter to Summarize</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              Open a loaded university chapter in Smart Notes or upload your own PDF/slides.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {studySets.map((set) => (
              <button
                key={set.id}
                type="button"
                onClick={() => {
                  setIsChapterPickerOpen(false);
                  handleSelectStudySet(set.id, "notes");
                }}
                className="flex w-full items-center justify-between rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-left transition-colors duration-150 hover:border-sky-500/40 hover:bg-sky-500/10 focus-visible:rounded-xl"
              >
                <div className="min-w-0 pr-3">
                  <p className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {set.title}
                    </span>
                    {set.isSample && (
                      <span className="shrink-0 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300">
                        Sample set
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono text-[11px]">{set.courseCode}</span> · {set.subject}
                  </p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  <Sparkles className="size-3" aria-hidden />
                  <span>Open Notes</span>
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setIsChapterPickerOpen(false);
                setUploadModalTab("files");
                setIsUploadModalOpen(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-xs font-semibold text-sky-700 hover:border-sky-500/50 hover:bg-sky-500/10 focus-visible:rounded-xl dark:text-sky-300"
            >
              <Cpu className="size-3.5" aria-hidden />
              <span>Upload New Book, Slide or Document Chapter</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Extra Study Modalities Hub (Written Practice, Fill Blanks, Library) */}
      <Dialog
        open={extraToolOpen !== null}
        onOpenChange={(open) => !open && setExtraToolOpen(null)}
      >
        <DialogContent className="sm:max-w-5xl max-h-[85vh] overflow-y-auto overflow-x-hidden rounded-2xl border border-border bg-card">
          <DialogHeader className="min-w-0">
            <DialogTitle className="flex flex-wrap items-center justify-between gap-2 pr-9 text-base font-semibold text-foreground">
              <span>Extended Study Tools & Library</span>
              <div className="inline-flex max-w-full flex-wrap rounded-xl border border-border bg-muted/50 p-0.5">
                {(
                  [
                    { id: "library", label: "Library", icon: LayoutGrid },
                    { id: "sources", label: "Sources", icon: FileSearch },
                    { id: "progress", label: "Progress", icon: Target },
                    { id: "mistakes", label: "Mistakes", icon: Flame },
                    { id: "written", label: "Written", icon: PencilLine },
                    { id: "fillblanks", label: "Cloze", icon: SpellCheck },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = extraToolOpen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setExtraToolOpen(item.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:rounded-lg",
                        active
                          ? "bg-card text-foreground shadow-xs"
                          : "text-slate-600 hover:text-foreground dark:text-slate-300",
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              {extraToolOpen === "library"
                ? "Browse, organize, duplicate, or reset your full Study Sets collection."
                : extraToolOpen === "progress"
                  ? "Track reading completion, flashcard mastery, quiz history, and XP analytics."
                  : extraToolOpen === "mistakes"
                    ? "Review missed quiz questions and ask the AI Tutor to break them down."
                    : extraToolStudySet
                      ? `${extraToolStudySet.title} (${extraToolStudySet.courseCode || extraToolStudySet.subject})`
                      : "Select or create a Study Set first."}
            </DialogDescription>
          </DialogHeader>

          <div className="min-w-0 pt-2">
            <Suspense fallback={<StudyPanelSkeleton variant="list" />}>
              {extraToolOpen === "library" && (
                <StudySetLibrary
                  onOpenStudySet={(setId, tab) => {
                    setExtraToolOpen(null);
                    handleSelectStudySet(setId, normalizeUrlTab(tab ?? null));
                  }}
                  onOpenCreateWithTab={(tab) => {
                    setExtraToolOpen(null);
                    setUploadModalTab(tab);
                    setIsUploadModalOpen(true);
                  }}
                />
              )}

              {extraToolOpen === "sources" && extraToolStudySet && (
                <StudySetSourcesTab studySet={extraToolStudySet} />
              )}

              {extraToolOpen === "progress" && (
                <StudyProgress
                  onStartStudy={() => setExtraToolOpen("library")}
                  onOpenStudySet={(setId, tab) => {
                    setExtraToolOpen(null);
                    handleSelectStudySet(setId, normalizeUrlTab(tab ?? null));
                  }}
                />
              )}

              {extraToolOpen === "mistakes" && (
                <MistakesNotebookPanel
                  studySet={activeStudySet}
                  onAskTutor={(prompt, label) => {
                    setExtraToolOpen(null);
                    void handleSendPrompt(prompt, label);
                  }}
                  onPracticeWeak={(setId) => {
                    setExtraToolOpen(null);
                    handleSelectStudySet(setId, "quiz");
                  }}
                />
              )}

              {extraToolOpen === "written" && extraToolStudySet && (
                <>
                  <OfflineNotice
                    share={offlineShare(
                      extraToolStudySet.writtenTests,
                      extraToolStudySet.aplus?.report.engine,
                    )}
                    what="questions"
                    onRetry={
                      extraToolStudySet.aplus
                        ? () => {
                            setExtraToolOpen(null);
                            retryWithAi(extraToolStudySet.id);
                          }
                        : undefined
                    }
                  />
                  <StudySetWrittenTab
                    studySet={extraToolStudySet}
                    onStudySetUpdated={() => setStudySets(getStudySets())}
                  />
                </>
              )}

              {extraToolOpen === "fillblanks" && extraToolStudySet && (
                <>
                  <OfflineNotice
                    share={offlineShare(
                      extraToolStudySet.fillBlanks,
                      extraToolStudySet.aplus?.report.engine,
                    )}
                    what="questions"
                    onRetry={
                      extraToolStudySet.aplus
                        ? () => {
                            setExtraToolOpen(null);
                            retryWithAi(extraToolStudySet.id);
                          }
                        : undefined
                    }
                  />
                  <StudySetFillBlanksTab
                    studySet={extraToolStudySet}
                    onStudySetUpdated={() => setStudySets(getStudySets())}
                  />
                </>
              )}
            </Suspense>
          </div>
        </DialogContent>
      </Dialog>

      {/* Full File/Media Ingestion Pipeline */}
      {isUploadModalOpen && (
        <Suspense fallback={null}>
          <CreateStudySetModal
            isOpen={isUploadModalOpen}
            onAplusUpload={(files) => {
              setIsUploadModalOpen(false);
              startUpload(files);
            }}
            initialTab={uploadModalTab}
            onClose={() => setIsUploadModalOpen(false)}
            onSuccess={(newSetId) => {
              setStudySets(getStudySets());
              setIsUploadModalOpen(false);
              handleSelectStudySet(newSetId);
            }}
          />
        </Suspense>
      )}

      {/* AI Provider & Model Settings Modal */}
      {isSettingsOpen && (
        <Suspense fallback={null}>
          <AiProviderSettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
