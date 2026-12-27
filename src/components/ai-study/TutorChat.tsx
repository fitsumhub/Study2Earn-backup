import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Check,
  CloudOff,
  Copy,
  FileText,
  GraduationCap,
  Layers,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import React, { memo, useEffect, useRef, useState } from "react";
import { useNotesReadPct } from "@/lib/aplus/notes-progress";
import type { StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { HighlightToAskPopover } from "./HighlightToAskPopover";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { StudyNextPanel } from "./StudyNextPanel";
import type {
  HighlightActionType,
  PastedSourceNote,
  TutorChatMessage,
  TutorReplyMeta,
} from "./workspace-types";

/** Finished answers never change; without this every streamed update re-parses all of them (KaTeX included). */
const StableMarkdown = memo(MarkdownRenderer);

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** A live clock while waiting for the first word, so a slow provider reads as waiting, not as a freeze. */
function WaitClock() {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <>
      <span aria-hidden className="text-[11px] font-medium tabular-nums text-muted-foreground">
        {secs}s
      </span>
      {secs >= 10 && (
        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
          Taking longer than usual: you can stop and ask again.
        </span>
      )}
    </>
  );
}

/** Under each answer: how fast it came (or, honestly, that it is the offline engine's answer). */
function ReplyMeta({ meta }: { meta: TutorReplyMeta }) {
  if (meta.offline) {
    return (
      <span
        title={meta.offlineReason ? `Why: ${meta.offlineReason}` : undefined}
        className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-300"
      >
        <CloudOff className="size-3 shrink-0" aria-hidden />
        <span>Not an AI answer: the tutor is unavailable. Ask again to retry.</span>
      </span>
    );
  }
  return (
    <span
      title={`${meta.model}: first word after ${seconds(meta.ttftMs)}, complete after ${seconds(meta.totalMs)}`}
      className="ml-auto inline-flex items-center gap-1 text-[11px] tabular-nums text-muted-foreground"
    >
      <Zap className="size-3 text-amber-500" aria-hidden />
      <span>
        {seconds(meta.ttftMs)} to first word · {seconds(meta.totalMs)}
      </span>
      <span className="hidden max-w-[11rem] truncate sm:inline">· {meta.model}</span>
    </span>
  );
}

export interface TutorChatProps {
  activeStudySet: StudySet | null;
  pastedNote: PastedSourceNote | null;
  quickCourses: StudySet[];
  messages: TutorChatMessage[];
  savedMessageIds: string[];
  streamingText: string | null;
  isAwaitingResponse: boolean;
  errorBanner: string | null;
  onRetryLastError: () => void;
  onDismissError: () => void;
  onStopGenerating: () => void;
  onSendPrompt: (prompt: string, displayLabel?: string) => void;
  onSelectCourse: (setId: string) => void;
  onSaveToNotes: (message: TutorChatMessage) => void;
  onMakeFlashcard: (message: TutorChatMessage) => void;
  onSimplifyResponse: (message: TutorChatMessage) => void;
  onHighlightAction: (action: HighlightActionType, selectedText: string) => void;
  /** Empty-state 3 starter card callbacks */
  onStarterSummarizeChapter: () => void;
  onStarterPracticeExam: () => void;
  onStarterPasteNotes: () => void;
  /** Jump to another study mode (used by the "pick up where you left off" panel). */
  onOpenMode?: (mode: "notes" | "flashcards" | "quiz") => void;
}

/** Shared % Read + Sample badges for the loaded study material card in AI Tutor. */
function LoadedStudyBadges({ studySet }: { studySet: StudySet }) {
  const notesReadPct = useNotesReadPct(studySet);
  return (
    <>
      {studySet.isSample && (
        <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300">
          Sample set
        </span>
      )}
      <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300 tabular-nums">
        {notesReadPct}% Read
      </span>
    </>
  );
}

export function TutorChat({
  activeStudySet,
  pastedNote,
  quickCourses,
  messages,
  savedMessageIds,
  streamingText,
  isAwaitingResponse,
  errorBanner,
  onRetryLastError,
  onDismissError,
  onStopGenerating,
  onSendPrompt,
  onSelectCourse,
  onSaveToNotes,
  onMakeFlashcard,
  onSimplifyResponse,
  onHighlightAction,
  onStarterSummarizeChapter,
  onStarterPracticeExam,
  onStarterPasteNotes,
  onOpenMode,
}: TutorChatProps) {
  const readingContainerRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cardAddedId, setCardAddedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    // With no conversation yet there is nothing to follow; stay at the welcome heading.
    if (messages.length === 0 && !streamingText && !isAwaitingResponse) return;
    const anchor = bottomAnchorRef.current;
    if (!anchor) return;
    const streaming = streamingText !== null;
    if (streaming) {
      // Follow the words as they arrive, but never yank the page if the student scrolled up to read.
      const scroller = anchor.closest<HTMLElement>("[data-scroll-restoration-id]");
      if (scroller && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 240)
        return;
    }
    // Smooth-scrolling on every streamed update makes the page fight itself; jump while streaming.
    anchor.scrollIntoView({ behavior: streaming ? "auto" : "smooth", block: "end" });
  }, [messages.length, streamingText, isAwaitingResponse]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleCopy = (msg: TutorChatMessage) => {
    navigator.clipboard.writeText(msg.content);
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleFlashcard = (msg: TutorChatMessage) => {
    onMakeFlashcard(msg);
    setCardAddedId(msg.id);
    setTimeout(() => setCardAddedId(null), 2000);
  };

  const handleToggleSpeech = (msg: TutorChatMessage) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = msg.content
      .replace(/[#*`$>]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const utterance = new SpeechSynthesisUtterance(plain.slice(0, 1800));
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const hasContext = Boolean(activeStudySet || pastedNote);
  const isPureEmptyState =
    !hasContext &&
    messages.length === 0 &&
    !isAwaitingResponse &&
    streamingText === null &&
    !errorBanner;

  return (
    <div ref={readingContainerRef} className="relative space-y-5 pb-6">
      <HighlightToAskPopover containerRef={readingContainerRef} onAction={onHighlightAction} />

      {/* Smart Empty State (No active source or messages yet) */}
      {isPureEmptyState && (
        <div className="space-y-6 py-4 sm:py-8">
          {/* Single Signature Emphasis Card */}
          <div className="relative overflow-hidden rounded-2xl border border-sky-500/20 bg-card bg-gradient-to-br from-sky-500/10 via-transparent to-blue-600/10 p-6 sm:p-8 text-center shadow-xs">
            <div className="mx-auto mb-3.5 flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-600/20">
              <Sparkles className="size-5" aria-hidden />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              What are we mastering today?
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Load a course chapter or paste lecture notes once — your AI Tutor, Smart Notes, Active
              Recall Flashcards, and Exam Quiz stay synchronized as you switch tabs.
            </p>
          </div>

          {/* 3 Clickable Starter Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={onStarterSummarizeChapter}
              className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 text-left shadow-xs transition-colors duration-150 hover:border-sky-500/40 hover:bg-muted/40 focus-visible:rounded-2xl"
            >
              <div>
                <div className="mb-3 flex size-9 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
                  <BookOpen className="size-4" aria-hidden />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Summarize a Chapter</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Extract Core Concepts, Key Definitions, Formulas & Exam Traps cleanly.
                </p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
                <span>Choose chapter</span>
                <ArrowRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
            </button>

            <button
              type="button"
              onClick={onStarterPracticeExam}
              className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 text-left shadow-xs transition-colors duration-150 hover:border-emerald-500/40 hover:bg-muted/40 focus-visible:rounded-2xl"
            >
              <div>
                <div className="mb-3 flex size-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                  <GraduationCap className="size-4" aria-hidden />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Practice Exam Questions</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Instant green/red feedback with step-by-step rationales for every option.
                </p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <span>Open Exam Quiz</span>
                <ArrowRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
            </button>

            <button
              type="button"
              onClick={onStarterPasteNotes}
              className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 text-left shadow-xs transition-colors duration-150 hover:border-amber-500/40 hover:bg-muted/40 focus-visible:rounded-2xl"
            >
              <div>
                <div className="mb-3 flex size-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400">
                  <FileText className="size-4" aria-hidden />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Paste Lecture Notes</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Drop slides or textbook excerpts to generate notes, flashcards & MCQs.
                </p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                <span>Paste notes now</span>
                <ArrowRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
            </button>
          </div>

          {/* Direct Course Quick-Jump Strip */}
          {quickCourses.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Jump into University Study Sets
              </p>
              <div className="flex flex-wrap gap-2">
                {quickCourses.slice(0, 4).map((course) => (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => onSelectCourse(course.id)}
                    className="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:border-sky-500/40 hover:bg-sky-500/10 focus-visible:rounded-xl"
                  >
                    <span className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                      {course.courseCode || course.subject}
                    </span>
                    <span className="truncate max-w-[180px]">{course.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Loaded Source Brief Card when course/notes loaded but chat hasn't started yet */}
      {hasContext && messages.length === 0 && !isAwaitingResponse && streamingText === null && (
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  <Sparkles className="size-3" aria-hidden />
                  <span>Active Study Material Loaded</span>
                </span>
                {activeStudySet && <LoadedStudyBadges studySet={activeStudySet} />}
              </div>
              <h2 className="mt-2 font-serif text-xl font-bold text-foreground">
                {activeStudySet?.title || pastedNote?.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {activeStudySet?.description ||
                  pastedNote?.content.slice(0, 220) +
                    (pastedNote && pastedNote.content.length > 220 ? "..." : "")}
              </p>
            </div>
          </div>

          {activeStudySet && onOpenMode && (
            <StudyNextPanel studySet={activeStudySet} onOpenMode={onOpenMode} />
          )}

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Or ask the tutor
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                onSendPrompt(
                  `Walk me through the core concepts of ${activeStudySet?.title || pastedNote?.title} step by step with key definitions and formulas.`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:border-sky-500/40 hover:bg-sky-500/10 focus-visible:rounded-xl"
            >
              <BookOpen className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden />
              <span>Explain core concepts step-by-step</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSendPrompt(
                  `What formulas, rules, and exam traps in ${activeStudySet?.title || pastedNote?.title} do students miss most often?`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:border-rose-500/40 hover:bg-rose-500/10 focus-visible:rounded-xl"
            >
              <AlertCircle className="size-3.5 text-rose-600 dark:text-rose-400" aria-hidden />
              <span>Highlight top exam traps</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSendPrompt(
                  `Create a worked exam-style practice problem from ${activeStudySet?.title || pastedNote?.title} and solve it clearly.`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:border-emerald-500/40 hover:bg-emerald-500/10 focus-visible:rounded-xl"
            >
              <GraduationCap
                className="size-3.5 text-emerald-600 dark:text-emerald-400"
                aria-hidden
              />
              <span>Walk through a worked example</span>
            </button>
          </div>
        </div>
      )}

      {/* Conversation Turn List */}
      <div className="space-y-4">
        {messages.map((msg) => {
          if (msg.sender === "user") {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-r from-sky-600 to-blue-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-xs">
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            );
          }

          const isSaved = savedMessageIds.includes(msg.id);
          const isCopied = copiedId === msg.id;
          const isCardAdded = cardAddedId === msg.id;
          const isSpeaking = speakingId === msg.id;

          return (
            <article
              key={msg.id}
              aria-label="AI Tutor response"
              className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-colors duration-150"
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
                    <Sparkles className="size-3.5" aria-hidden />
                  </span>
                  <span className="text-xs font-semibold text-foreground">AI Tutor</span>
                  {msg.modeTag && (
                    <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                      {msg.modeTag}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {msg.timestamp}
                </span>
              </div>

              <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                <StableMarkdown content={msg.content} highlightKeyPoints={true} />
              </div>

              {/* Inline Response Action Bar */}
              <div
                data-no-highlight-popover
                className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3"
              >
                <button
                  type="button"
                  onClick={() => handleCopy(msg)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-muted focus-visible:rounded-xl dark:text-slate-200"
                >
                  {isCopied ? (
                    <Check
                      className="size-3.5 text-emerald-600 dark:text-emerald-400"
                      aria-hidden
                    />
                  ) : (
                    <Copy className="size-3.5" aria-hidden />
                  )}
                  <span>{isCopied ? "Copied" : "Copy"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSaveToNotes(msg)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:rounded-xl",
                    isSaved
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-border bg-muted/40 text-slate-700 hover:bg-muted dark:text-slate-200",
                  )}
                >
                  {isSaved ? (
                    <BookmarkCheck className="size-3.5" aria-hidden />
                  ) : (
                    <BookmarkPlus className="size-3.5" aria-hidden />
                  )}
                  <span>{isSaved ? "Saved to Notes" : "Save to Notes"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleFlashcard(msg)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:rounded-xl",
                    isCardAdded
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400"
                      : "border-border bg-muted/40 text-slate-700 hover:bg-muted dark:text-slate-200",
                  )}
                >
                  <Layers className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden />
                  <span>{isCardAdded ? "Added to Deck" : "Make Flashcard"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSimplifyResponse(msg)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors duration-150 hover:border-sky-500/40 hover:bg-sky-500/10 hover:text-sky-700 focus-visible:rounded-xl dark:text-slate-200 dark:hover:text-sky-300"
                >
                  <Wand2 className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden />
                  <span>Simplify</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleSpeech(msg)}
                  aria-label={isSpeaking ? "Stop listening" : "Listen to response"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:rounded-xl",
                    isSpeaking
                      ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                      : "border-border bg-muted/40 text-slate-600 hover:bg-muted dark:text-slate-300",
                  )}
                >
                  {isSpeaking ? (
                    <VolumeX className="size-3.5" aria-hidden />
                  ) : (
                    <Volume2 className="size-3.5" aria-hidden />
                  )}
                  <span>{isSpeaking ? "Stop" : "Listen"}</span>
                </button>

                {msg.meta && <ReplyMeta meta={msg.meta} />}
              </div>
            </article>
          );
        })}

        {/* Progressive Streaming Response Preview */}
        {streamingText !== null && (
          <article
            aria-label="Streaming AI response"
            className="rounded-2xl border border-sky-500/35 bg-card p-5 shadow-xs"
          >
            <div className="mb-3 flex items-center justify-between border-b border-border/70 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
                  <Sparkles className="size-3.5" aria-hidden />
                </span>
                <span className="text-xs font-semibold text-foreground">
                  AI Tutor is writing...
                </span>
              </div>
              <button
                type="button"
                onClick={onStopGenerating}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 focus-visible:rounded-lg dark:text-rose-400"
              >
                <Square className="size-2.5 fill-current" aria-hidden />
                <span>Stop Generating</span>
              </button>
            </div>
            <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              <StableMarkdown content={streamingText} highlightKeyPoints={true} />
            </div>
          </article>
        )}

        {/* Skeleton Loader While Waiting for First Token */}
        {isAwaitingResponse && streamingText === null && (
          <div
            role="status"
            aria-busy="true"
            aria-label="Generating AI Tutor response"
            className="rounded-2xl border border-border bg-card p-5 shadow-xs"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="flex size-6 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
                  <Sparkles className="size-3.5" aria-hidden />
                </span>
                <span className="text-xs font-semibold text-foreground">
                  Thinking through your study material...
                </span>
                <WaitClock />
              </div>
              <button
                type="button"
                onClick={onStopGenerating}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted focus-visible:rounded-lg"
              >
                <Square className="size-3 fill-current" aria-hidden />
                <span>Stop Generating</span>
              </button>
            </div>

            <div className="space-y-3 motion-safe:animate-pulse">
              <div className="h-4 w-2/5 rounded-lg bg-muted" />
              <div className="h-3.5 w-full rounded-lg bg-muted/70" />
              <div className="h-3.5 w-11/12 rounded-lg bg-muted/70" />
              <div className="h-16 w-full rounded-xl border border-border/70 bg-muted/40" />
            </div>
          </div>
        )}

        {/* Error & Retry Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-400"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="size-4 shrink-0" aria-hidden />
              <p className="font-medium">{errorBanner}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRetryLastError}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white transition-colors duration-150 hover:bg-rose-700 focus-visible:rounded-lg"
              >
                <RotateCcw className="size-3" aria-hidden />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Dismiss error"
                className="rounded-lg p-1 hover:bg-rose-500/20 focus-visible:rounded-lg"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div ref={bottomAnchorRef} />
    </div>
  );
}
