/**
 * Server-side AI Study generation engine & retry queue worker.
 *
 * - Runs completely on the server using `ai_study_documents.extracted_text` (browser may be closed).
 * - Uses atomic `FOR UPDATE SKIP LOCKED` claims so concurrent cron/admin triggers cannot double-process.
 * - Runs the single pre-save validator (`validateBatch`) and regenerates ONLY rejected items (max 2 retries).
 * - Never publishes offline-built questions as finished content.
 */
import { randomUUID } from "node:crypto";

import { resolveAiRoutes } from "../../lib/ai-call-params.server";
import { redact, type AiRoute } from "../../lib/ai-router.server";
import { loadAiSettings } from "../../lib/ai-settings-store.server";
import { analyzeDocument, countWords, hashText } from "../../lib/aplus/analyze";
import {
  AiPipelineError,
  genNotes,
  genStudyItems,
  regenerateRejectedItems,
} from "../../lib/aplus/aplus.server";
import { cleanExtractedText } from "../../lib/aplus/extract";
import { normalizeAiMarkdown, noteMarkdownIssue } from "../../lib/aplus/markdown";
import type {
  APlusCardDraft,
  APlusChapter,
  APlusNoteChapter,
  APlusQuestion,
  Chunk,
} from "../../lib/aplus/types";
import {
  balanceDifficulty,
  checkedRef,
  cleanNoteRefs,
  mulberry32,
  normaliseQuestion,
  shuffleQuestion,
  stableItemSignature,
  stripRefs,
  validateBatch,
  validateCard,
  validateQuestion,
} from "../../lib/aplus/validate";
import { q, q1, run, tx } from "../db/client.server";

export const MAX_JOB_RETRIES = 5;
export const RETRY_BACKOFF_MINUTES = [2, 5, 15, 30, 60] as const;

/** One queue run, counted from the start of the request; stays under Vercel's maxDuration of 300s. */
export const RUN_LIMIT_MS = 270_000;
/** Held back at the end of a run for database writes. No AI call may run into it. */
export const DB_RESERVE_MS = 10_000;
/** A section is not started, and a job not claimed, with less AI time than this left. */
export const MIN_CHUNK_START_MS = 20_000;
/** The second step of a section (cards + questions) and the repair calls need at least this. */
export const MIN_STEP_START_MS = 12_000;
/** A lock older than this belongs to a run that was killed (must exceed RUN_LIMIT_MS=270s). */
export const STALE_LOCK_MINUTES = 8;

export interface RebuiltCard {
  id: string;
  front: string;
  back: string;
  topic: string;
  mastery: string;
  reviewCount: number;
  lastReviewedAt?: string;
  starred: boolean;
  sourceGrounding: string;
  offline: boolean;
}

export interface RebuiltQuiz {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: string;
  questionType: string;
  sourceReference?: string;
  offline: boolean;
}

export interface RebuiltWritten {
  id: string;
  prompt: string;
  modelAnswer: string;
  keyRubricPoints: string[];
  marks: number;
  topic: string;
  offline: boolean;
}

export interface RebuiltFillBlank {
  id: string;
  sentenceWithBlank: string;
  blankAnswer: string;
  acceptedAlternatives?: string[];
  explanation: string;
  topic: string;
  offline: boolean;
}

export interface ChunkProgressPayload {
  chapterId: string;
  chapterTitle: string;
  range: string;
  markdown: string;
  cards: APlusCardDraft[];
  questions: APlusQuestion[];
  providersUsed: string[];
  fallbackReason?: string;
  rejectedCount: number;
  rejectedReasons: Record<string, number>;
  regeneratedCount: number;
  duplicatesRemoved: number;
}

/** Notes already written for a section whose cards and questions did not fit in the same run. */
export interface ChunkDraft {
  markdown: string;
  via: string;
  fallbackReason?: string;
}

/** Thrown when another worker took the job over, so this one must stop without writing. */
export class JobLockLostError extends Error {
  constructor(jobId: string) {
    super(`Lost the lock on AI Study job ${jobId}`);
    this.name = "JobLockLostError";
  }
}

export interface RebuiltMaterialBundle {
  ok: true;
  partial: boolean;
  completedChunks: number;
  totalChunks: number;
  chunkResults: Record<string, ChunkProgressPayload>;
  chunkDrafts: Record<string, ChunkDraft>;
  chapters: APlusChapter[];
  notesChapters: APlusNoteChapter[];
  flashcards: RebuiltCard[];
  quizzes: RebuiltQuiz[];
  writtenTests: RebuiltWritten[];
  fillBlanks: RebuiltFillBlank[];
  examQuestions: APlusQuestion[];
  rejectedCount: number;
  rejectedReasons: Record<string, number>;
  regeneratedCount: number;
  duplicatesRemoved: number;
  providersUsed: string[];
  fallbackReason?: string;
}

export interface RebuiltMaterialFailure {
  ok: false;
  fallbackReason: string;
  error: string;
  /** Verified chunks completed BEFORE the failure, saved so retries never duplicate work. */
  chunkResults: Record<string, ChunkProgressPayload>;
  chunkDrafts: Record<string, ChunkDraft>;
  completedChunks: number;
  totalChunks: number;
  /** The run's time was up, not a provider failure: continue next run without using up a retry. */
  outOfTime?: boolean;
}

export interface ExistingSetItems {
  flashcards?: Array<{ id: string; front: string; back: string; [k: string]: unknown }>;
  quizzes?: Array<{ id: string; question: string; options?: string[]; [k: string]: unknown }>;
  writtenTests?: Array<{ id: string; prompt: string; modelAnswer: string; [k: string]: unknown }>;
  fillBlanks?: Array<{
    id: string;
    sentenceWithBlank: string;
    blankAnswer: string;
    [k: string]: unknown;
  }>;
}

export interface ServerBuildDeps {
  routes?: AiRoute[];
  genNotesFn?: typeof genNotes;
  genStudyItemsFn?: typeof genStudyItems;
  regenerateFn?: typeof regenerateRejectedItems;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function parseDefsFromMarkdown(markdown: string): Array<{ term: string; definition: string }> {
  const out: Array<{ term: string; definition: string }> = [];
  for (const m of markdown.matchAll(/^\|\s*\**([^|*]{2,60}?)\**\s*\|\s*([^|]{15,400}?)\s*\|/gm)) {
    if (/^(term|---)/i.test(m[1].trim()) || /^-+$/.test(m[2].trim())) continue;
    out.push({ term: m[1].trim(), definition: m[2].trim() });
  }
  return out;
}

/** Assemble deduplicated study materials from all completed verified chunk results in order. */
function assembleFromChunkResults(
  analysis: ReturnType<typeof analyzeDocument>,
  chunkResults: Record<string, ChunkProgressPayload>,
  existing?: ExistingSetItems,
): Omit<RebuiltMaterialBundle, "ok" | "chunkDrafts"> {
  const notesByChapter = new Map<string, string[]>();
  const allCards: APlusCardDraft[] = [];
  const allQuestions: APlusQuestion[] = [];
  const providersUsed = new Set<string>();
  const fallbackReasons: string[] = [];
  const rejectedReasons: Record<string, number> = {};
  let rejectedCount = 0;
  let regeneratedCount = 0;
  let duplicatesRemoved = 0;

  for (const ch of analysis.chunks) {
    const saved = chunkResults[ch.key];
    if (!saved) continue;
    const list = notesByChapter.get(ch.chapterId) ?? [];
    list.push(saved.markdown);
    notesByChapter.set(ch.chapterId, list);
    allCards.push(...saved.cards);
    allQuestions.push(...saved.questions);
    saved.providersUsed.forEach((p) => providersUsed.add(p));
    if (saved.fallbackReason) fallbackReasons.push(saved.fallbackReason);
    rejectedCount += saved.rejectedCount;
    regeneratedCount += saved.regeneratedCount;
    duplicatesRemoved += saved.duplicatesRemoved;
    for (const [k, v] of Object.entries(saved.rejectedReasons)) {
      rejectedReasons[k] = (rejectedReasons[k] ?? 0) + v;
    }
  }

  // Cross-chunk deduplication so resuming never introduces duplicate cards or questions.
  const seenCardSigs = new Set<string>();
  const dedupedCards = allCards.filter((c) => {
    const sig = stableItemSignature({ front: c.front, back: c.back });
    if (seenCardSigs.has(sig)) {
      duplicatesRemoved++;
      return false;
    }
    seenCardSigs.add(sig);
    return true;
  });
  const seenQSigs = new Set<string>();
  const dedupedQuestions = allQuestions.filter((item) => {
    const sig = stableItemSignature({
      question: item.question,
      options: item.options,
      answer: item.answer,
    });
    if (seenQSigs.has(sig)) {
      duplicatesRemoved++;
      return false;
    }
    seenQSigs.add(sig);
    return true;
  });

  const rng = mulberry32(
    parseInt(hashText(analysis.chunks.map((c) => c.key).join("|")).slice(0, 6), 36) || 1,
  );
  const balanced = balanceDifficulty(dedupedQuestions, rng).map((item) =>
    shuffleQuestion(item, rng),
  );
  const now = Date.now();

  const existingCardMap = new Map(
    (existing?.flashcards ?? []).map((f) => [
      stableItemSignature({ front: String(f.front), back: String(f.back) }),
      f,
    ]),
  );
  const existingQuizMap = new Map(
    (existing?.quizzes ?? []).map((qz) => [
      stableItemSignature({ question: String(qz.question), options: qz.options }),
      qz,
    ]),
  );
  const existingWrittenMap = new Map(
    (existing?.writtenTests ?? []).map((w) => [
      stableItemSignature({ prompt: String(w.prompt), modelAnswer: String(w.modelAnswer) }),
      w,
    ]),
  );
  const existingClozeMap = new Map(
    (existing?.fillBlanks ?? []).map((b) => [
      stableItemSignature({
        sentenceWithBlank: String(b.sentenceWithBlank),
        blankAnswer: String(b.blankAnswer),
      }),
      b,
    ]),
  );

  const flashcards: RebuiltCard[] = dedupedCards.map((c, i) => {
    const old = existingCardMap.get(stableItemSignature({ front: c.front, back: c.back }));
    return {
      id: old ? String(old.id) : `fc-ap-${now.toString(36)}-${i}`,
      front: c.front,
      back: c.back,
      topic: c.topic,
      mastery: typeof old?.mastery === "string" ? old.mastery : "unfamiliar",
      reviewCount: typeof old?.reviewCount === "number" ? old.reviewCount : 0,
      lastReviewedAt: typeof old?.lastReviewedAt === "string" ? old.lastReviewedAt : undefined,
      starred: Boolean(old?.starred),
      sourceGrounding: "source",
      offline: false,
    };
  });

  const quizzes: RebuiltQuiz[] = balanced
    .filter(
      (item) =>
        (item.type === "mcq" || item.type === "scenario" || item.type === "true-false") &&
        item.options &&
        item.correctIndex !== undefined,
    )
    .map((item, i) => {
      const old = existingQuizMap.get(
        stableItemSignature({ question: item.question, options: item.options }),
      );
      return {
        id: old ? String(old.id) : `q-${hashText(`quiz|${item.question}|${i}`)}`,
        question: item.question,
        options: item.options!,
        correctIndex: item.correctIndex!,
        explanation: item.explanation,
        topic: item.chapterTitle,
        difficulty: item.difficulty,
        questionType:
          item.type === "true-false"
            ? "true-false"
            : item.type === "scenario"
              ? "scenario-based"
              : "multiple-choice",
        sourceReference: item.sourceRef,
        offline: false,
      };
    });

  const writtenTests: RebuiltWritten[] = balanced
    .filter((item) => item.type === "short-answer" || item.type === "calculation")
    .map((item, i) => {
      const old = existingWrittenMap.get(
        stableItemSignature({ prompt: item.question, modelAnswer: item.answer }),
      );
      return {
        id: old ? String(old.id) : `q-${hashText(`written|${item.question}|${i}`)}`,
        prompt: item.question,
        modelAnswer: item.answer,
        keyRubricPoints: item.answer
          .split(/(?<=[.;])\s+/)
          .filter((s) => s.length > 8)
          .slice(0, 5),
        marks: 10,
        topic: item.chapterTitle,
        offline: false,
      };
    });

  const fillBlanks: RebuiltFillBlank[] = balanced
    .filter((item) => item.type === "fill-blank")
    .map((item, i) => {
      const sentenceWithBlank = item.question.replace(
        /_{3,}|\[\s*\]|\[blank\]/i,
        `[${item.answer}]`,
      );
      const old = existingClozeMap.get(
        stableItemSignature({ sentenceWithBlank, blankAnswer: item.answer }),
      );
      return {
        id: old ? String(old.id) : `q-${hashText(`cloze|${sentenceWithBlank}|${i}`)}`,
        sentenceWithBlank,
        blankAnswer: item.answer,
        acceptedAlternatives: item.acceptable,
        explanation: item.explanation,
        topic: item.chapterTitle,
        offline: false,
      };
    });

  const notesChapters: APlusNoteChapter[] = analysis.chapters.flatMap((ch) => {
    const parts = notesByChapter.get(ch.id);
    if (!parts?.length) return [];
    return [
      {
        chapterId: ch.id,
        title: ch.title,
        range: ch.range,
        markdown: parts.join("\n\n"),
        engine: "ai" as const,
      },
    ];
  });

  const completedChunks = analysis.chunks.filter((c) => Boolean(chunkResults[c.key])).length;
  const totalChunks = analysis.chunks.length;
  return {
    partial: completedChunks < totalChunks,
    completedChunks,
    totalChunks,
    chunkResults,
    chapters: analysis.chapters,
    notesChapters,
    flashcards,
    quizzes,
    writtenTests,
    fillBlanks,
    examQuestions: balanced,
    rejectedCount,
    rejectedReasons,
    regeneratedCount,
    duplicatesRemoved,
    providersUsed: [...providersUsed],
    fallbackReason: fallbackReasons.length
      ? Array.from(new Set(fallbackReasons)).join(" | ").slice(0, 600)
      : undefined,
  };
}

/**
 * Generates, validates, and selectively regenerates (max 2 retries) verified study materials
 * incrementally from raw extracted document text. Completed chunks are kept in `priorChunkResults`
 * so documents with > 8 chunks resume cleanly through the queue with zero duplicate items.
 */
export async function buildVerifiedStudyMaterials(input: {
  extractedText: string;
  courseTitle: string;
  userId?: string;
  existing?: ExistingSetItems;
  priorChunkResults?: Record<string, ChunkProgressPayload>;
  priorChunkDrafts?: Record<string, ChunkDraft>;
  maxChunksPerRun?: number;
  /** Absolute time by which all AI calls must be over. Without it, nothing is time-limited here. */
  deadlineAt?: number;
  /** Called after each saved step. If it throws, the build stops. */
  onCheckpoint?: (state: {
    chunkResults: Record<string, ChunkProgressPayload>;
    chunkDrafts: Record<string, ChunkDraft>;
    completedChunks: number;
    totalChunks: number;
  }) => Promise<void>;
  deps?: ServerBuildDeps;
}): Promise<RebuiltMaterialBundle | RebuiltMaterialFailure> {
  const deadlineAt = input.deadlineAt;
  const timeLeft = () => (deadlineAt === undefined ? Infinity : deadlineAt - Date.now());
  let routes = input.deps?.routes;
  if (!routes) {
    await loadAiSettings();
    routes = resolveAiRoutes({});
  }
  const chunkResults: Record<string, ChunkProgressPayload> = {
    ...(input.priorChunkResults ?? {}),
  };
  const chunkDrafts: Record<string, ChunkDraft> = { ...(input.priorChunkDrafts ?? {}) };
  if (!routes.length) {
    return {
      ok: false,
      fallbackReason:
        "No usable AI provider configured on server (check API keys and free-only mode).",
      error: "No AI provider is configured on the server.",
      chunkResults,
      chunkDrafts,
      completedChunks: Object.keys(chunkResults).length,
      totalChunks: 0,
    };
  }

  const cleaned = cleanExtractedText(input.extractedText);
  const analysis = analyzeDocument(cleaned);
  if (!analysis.chunks.length) {
    return {
      ok: false,
      fallbackReason: "Document contains no readable text after cleaning.",
      error: "No readable content was found in this document.",
      chunkResults,
      chunkDrafts,
      completedChunks: 0,
      totalChunks: 0,
    };
  }

  const totalChunks = analysis.chunks.length;
  const pending = analysis.chunks.filter((c) => !chunkResults[c.key]);
  const batch = pending.slice(0, input.maxChunksPerRun ?? 8);
  const notesFn = input.deps?.genNotesFn ?? genNotes;
  const itemsFn = input.deps?.genStudyItemsFn ?? genStudyItems;
  const regenFn = input.deps?.regenerateFn ?? regenerateRejectedItems;

  const doneCount = () => analysis.chunks.filter((c) => Boolean(chunkResults[c.key])).length;
  const checkpoint = async () =>
    input.onCheckpoint?.({ chunkResults, chunkDrafts, completedChunks: doneCount(), totalChunks });
  const stopped = (reason: string, error: string, outOfTime: boolean): RebuiltMaterialFailure => ({
    ok: false,
    fallbackReason: reason,
    error,
    chunkResults,
    chunkDrafts,
    completedChunks: doneCount(),
    totalChunks,
    outOfTime,
  });
  // A failure in a call that was cut short by the run's deadline says nothing about the providers,
  // but only counts as "out of time" when this run saved something, so a job cannot loop forever.
  let savedThisRun = false;
  const ranOut = () => savedThisRun && timeLeft() < MIN_STEP_START_MS;

  for (const chunk of batch) {
    // Notes and items are saved separately: slow failover can use a whole run on one of them.
    if (timeLeft() < (chunkDrafts[chunk.key] ? MIN_STEP_START_MS : MIN_CHUNK_START_MS)) break;
    const words = countWords(chunk.text);
    const cardCount = clamp(Math.round(words / 60), 4, 14);
    const qCount = clamp(Math.round(words / 75), 4, 12);
    const chunkProviders = new Set<string>();
    const chunkFallbacks: string[] = [];
    const chunkRejectedReasons: Record<string, number> = {};
    let chunkRejected = 0;
    let chunkRegenerated = 0;
    let chunkDuplicates = 0;
    const bumpReasons = (reasons: string[]) => {
      for (const r of reasons) chunkRejectedReasons[r] = (chunkRejectedReasons[r] ?? 0) + 1;
    };

    let markdown = "";
    const draft = chunkDrafts[chunk.key];
    const draftNormalized = draft ? normalizeAiMarkdown(draft.markdown) : "";
    if (draft && !noteMarkdownIssue(draftNormalized)) {
      markdown = draftNormalized;
      chunkProviders.add(draft.via);
      if (draft.fallbackReason) chunkFallbacks.push(draft.fallbackReason);
    } else {
      try {
        const nRes = await notesFn(routes, chunk, {
          courseTitle: input.courseTitle,
          previousSummary:
            `Document outline: ${analysis.chapters.map((c) => c.title).join(" › ")}`.slice(0, 400),
          userId: input.userId,
          deadlineAt,
        });
        chunkProviders.add(nRes.via);
        if (nRes.fallbackReason) chunkFallbacks.push(nRes.fallbackReason);
        markdown = cleanNoteRefs(normalizeAiMarkdown(nRes.markdown), chunk);
        chunkDrafts[chunk.key] = {
          markdown,
          via: nRes.via,
          fallbackReason: nRes.fallbackReason,
        };
      } catch (err) {
        const reason =
          err instanceof AiPipelineError
            ? err.fallbackReason
            : redact(err instanceof Error ? err.message : String(err));
        return stopped(
          reason,
          `All AI providers failed during notes generation: ${reason}`,
          ranOut(),
        );
      }
      await checkpoint();
      savedThisRun = true;
      if (timeLeft() < MIN_STEP_START_MS) break;
    }

    let rawCards: APlusCardDraft[] = [];
    let rawQuestions: APlusQuestion[] = [];
    try {
      const iRes = await itemsFn(routes, chunk, cardCount, qCount, {
        userId: input.userId,
        courseTitle: input.courseTitle,
        deadlineAt,
      });
      chunkProviders.add(iRes.via);
      if (iRes.fallbackReason) chunkFallbacks.push(iRes.fallbackReason);
      rawCards = iRes.cards.map((c) => ({
        front: stripRefs(c.front),
        back: c.back.trim(),
        kind: c.kind,
        sourceRef: checkedRef(c.sourceRef, chunk),
        topic: chunk.chapterTitle,
        offline: false,
      }));
      rawQuestions = iRes.questions
        .map((raw, i) => normaliseQuestion(raw, chunk, i))
        .filter((x): x is APlusQuestion => Boolean(x))
        .map((item) => ({ ...item, offline: false }));
    } catch (err) {
      const reason =
        err instanceof AiPipelineError
          ? err.fallbackReason
          : redact(err instanceof Error ? err.message : String(err));
      return stopped(
        reason,
        `All AI providers failed during study item generation: ${reason}`,
        ranOut(),
      );
    }

    // Validate before accepting any item; regenerate ONLY rejected items (max 2 retries).
    const initial = validateBatch(rawCards, rawQuestions, { requireSourceRef: true });
    const goodCards = initial.validCards;
    const goodQuestions = initial.validQuestions;
    let badCards = initial.rejectedCards;
    let badQuestions = initial.rejectedQuestions;
    chunkDuplicates += initial.duplicatesRemoved;

    for (let retry = 1; retry <= 2 && (badCards.length > 0 || badQuestions.length > 0); retry++) {
      // Repairs are optional: without time for them, keep the good items and count the rest rejected.
      if (timeLeft() < MIN_STEP_START_MS) break;
      if (badCards.length > 0) {
        chunkRegenerated += badCards.length;
        try {
          const fixed = await regenFn(routes, chunk, "cards", badCards.slice(0, 10), {
            userId: input.userId,
            retryNumber: retry,
            deadlineAt,
          });
          chunkProviders.add(fixed.via);
          if (fixed.fallbackReason) chunkFallbacks.push(fixed.fallbackReason);
          const nextBad: typeof badCards = [];
          for (const rc of fixed.cards) {
            const candidate: APlusCardDraft = {
              front: stripRefs(rc.front),
              back: rc.back.trim(),
              kind: rc.kind,
              sourceRef: checkedRef(rc.sourceRef, chunk),
              topic: chunk.chapterTitle,
              offline: false,
            };
            const check = validateCard(candidate, { requireSourceRef: true });
            if (check.ok) goodCards.push(candidate);
            else nextBad.push({ item: candidate, reasons: check.reasons });
          }
          badCards = nextBad;
        } catch {
          break;
        }
      }
      if (badQuestions.length > 0 && timeLeft() >= MIN_STEP_START_MS) {
        chunkRegenerated += badQuestions.length;
        try {
          const fixed = await regenFn(routes, chunk, "questions", badQuestions.slice(0, 10), {
            userId: input.userId,
            retryNumber: retry,
            deadlineAt,
          });
          chunkProviders.add(fixed.via);
          if (fixed.fallbackReason) chunkFallbacks.push(fixed.fallbackReason);
          const nextBad: typeof badQuestions = [];
          fixed.questions.forEach((rq, idx) => {
            const norm = normaliseQuestion(rq, chunk, 500 + retry * 50 + idx);
            if (!norm) return;
            const candidate = { ...norm, offline: false };
            const check = validateQuestion(candidate, { requireSourceRef: true });
            if (check.ok) goodQuestions.push(candidate);
            else nextBad.push({ item: candidate, reasons: check.reasons });
          });
          badQuestions = nextBad;
        } catch {
          break;
        }
      }
    }

    const finalChunk = validateBatch(goodCards, goodQuestions, { requireSourceRef: true });
    chunkDuplicates += finalChunk.duplicatesRemoved;
    for (const r of [
      ...badCards,
      ...badQuestions,
      ...finalChunk.rejectedCards,
      ...finalChunk.rejectedQuestions,
    ]) {
      chunkRejected++;
      bumpReasons(r.reasons);
    }

    chunkResults[chunk.key] = {
      chapterId: chunk.chapterId,
      chapterTitle: chunk.chapterTitle,
      range: chunk.range,
      markdown,
      cards: finalChunk.validCards,
      questions: finalChunk.validQuestions,
      providersUsed: [...chunkProviders],
      fallbackReason: chunkFallbacks.length
        ? Array.from(new Set(chunkFallbacks)).join(" | ").slice(0, 400)
        : undefined,
      rejectedCount: chunkRejected,
      rejectedReasons: chunkRejectedReasons,
      regeneratedCount: chunkRegenerated,
      duplicatesRemoved: chunkDuplicates,
    };
    delete chunkDrafts[chunk.key];
    await checkpoint();
    savedThisRun = true;
  }

  // Nothing finished yet, but a section's notes are saved: carry on next run.
  if (!doneCount()) {
    const reason = "Run time limit reached before the first section was complete";
    return stopped(reason, reason, savedThisRun);
  }

  const assembled = assembleFromChunkResults(analysis, chunkResults, input.existing);
  if (
    !assembled.notesChapters.length &&
    !assembled.flashcards.length &&
    !assembled.quizzes.length
  ) {
    return {
      ok: false,
      fallbackReason: "AI returned no items that passed quality validation.",
      error: "No valid AI-generated study materials passed validation.",
      chunkResults,
      chunkDrafts,
      completedChunks: assembled.completedChunks,
      totalChunks,
    };
  }
  return { ok: true, ...assembled, chunkDrafts };
}

export interface QueuedJobRow {
  id: string;
  user_id: string;
  study_set_id: string | null;
  document_id: string | null;
  fingerprint: string;
  file_name: string;
  file_size: number;
  retry_count: number;
  folder_id: string | null;
  results_json?: unknown;
}

/**
 * Atomically claim one due job using FOR UPDATE SKIP LOCKED so double processing cannot occur.
 * Also takes over a server run that was killed: it stays 'running' with an old lock. Jobs running
 * in a student's browser have no lock and are never touched.
 */
export async function claimNextQueuedJob(
  workerId = `w-${randomUUID().slice(0, 8)}`,
  maxRetries = MAX_JOB_RETRIES,
): Promise<QueuedJobRow | null> {
  return q1<QueuedJobRow>(
    `update ai_study_jobs
        set status = 'running',
            stage = 'notes',
            message = 'Server retry started',
            locked_at = now(),
            locked_by = $1,
            retry_count = coalesce(retry_count, 0) + 1,
            updated_at = now()
      where id = (
        select id from ai_study_jobs
         where coalesce(retry_count, 0) < $2
           and (
             (status = 'queued'
               and (next_retry_at is null or next_retry_at <= now())
               and (locked_at is null or locked_at < now() - interval '${STALE_LOCK_MINUTES} minutes'))
             or (status = 'running'
               and locked_by is not null
               and locked_at < now() - interval '${STALE_LOCK_MINUTES} minutes')
           )
         order by next_retry_at nulls first, updated_at asc
         limit 1
         for update skip locked
      )
      returning id, user_id, study_set_id, document_id, fingerprint, file_name, file_size, retry_count, folder_id, results_json`,
    [workerId, maxRetries],
  );
}

/** A run killed on its last allowed attempt can no longer be claimed: close it instead of leaving it 'running'. */
async function failAbandonedJobs(maxRetries: number): Promise<void> {
  await run(
    `update ai_study_jobs
        set status = 'failed',
            stage = 'failed',
            message = 'Retry limit reached',
            error = 'The server stopped before this document was finished, and the retry limit was reached.',
            locked_at = null,
            locked_by = null,
            next_retry_at = null,
            updated_at = now()
      where status = 'running'
        and locked_by is not null
        and locked_at < now() - interval '${STALE_LOCK_MINUTES} minutes'
        and coalesce(retry_count, 0) >= $1`,
    [maxRetries],
  );
}

function readSaved<T>(raw: unknown, key: "__chunkResults" | "__chunkDrafts"): Record<string, T> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const saved = (raw as Record<string, unknown>)[key];
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  return saved as Record<string, T>;
}

/** `results_json` with the queue's working data replaced, or removed once the set is complete. */
function withProgress(
  raw: unknown,
  progress: {
    chunkResults: Record<string, ChunkProgressPayload>;
    chunkDrafts: Record<string, ChunkDraft>;
  } | null,
): string {
  const next: Record<string, unknown> =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? { ...(raw as Record<string, unknown>) }
      : {};
  delete next.__chunkResults;
  delete next.__chunkDrafts;
  if (progress) {
    next.__chunkResults = progress.chunkResults;
    if (Object.keys(progress.chunkDrafts).length) next.__chunkDrafts = progress.chunkDrafts;
  }
  return JSON.stringify(next);
}

/**
 * Process up to `maxJobs` queued jobs from Postgres (safe to invoke from cron or admin button).
 * The whole call shares one deadline counted from `startedAt`: AI calls end DB_RESERVE_MS before
 * RUN_LIMIT_MS, every finished step is saved at once, and only the lock's owner may write.
 */
export async function drainQueuedJobs(
  opts: {
    maxJobs?: number;
    maxChunksPerRun?: number;
    workerId?: string;
    maxRetries?: number;
    /** When the request began (Date.now()). */
    startedAt?: number;
    deps?: ServerBuildDeps;
  } = {},
): Promise<{
  processed: number;
  succeeded: number;
  requeued: number;
  failed: number;
  details: Array<{
    jobId: string;
    outcome: "done" | "queued" | "failed" | "skipped";
    completedChunks?: number;
    totalChunks?: number;
    reason?: string;
  }>;
}> {
  const maxJobs = Math.max(1, Math.min(5, opts.maxJobs ?? 1));
  const maxChunksPerRun = Math.max(1, Math.min(12, opts.maxChunksPerRun ?? 6));
  const maxRetries = opts.maxRetries ?? MAX_JOB_RETRIES;
  // Unique per run, so a run that lost its lock can never pass for the one that took over.
  const workerId = `${opts.workerId ?? "cron"}-${randomUUID().slice(0, 8)}`;
  const aiDeadlineAt = (opts.startedAt ?? Date.now()) + RUN_LIMIT_MS - DB_RESERVE_MS;
  const details: Array<{
    jobId: string;
    outcome: "done" | "queued" | "failed" | "skipped";
    completedChunks?: number;
    totalChunks?: number;
    reason?: string;
  }> = [];
  let succeeded = 0;
  let requeued = 0;
  let failed = 0;

  /** Every closing write names the lock's owner; no row means another run took the job over. */
  const closeJob = async (jobId: string, sql: string, params: unknown[]) => {
    const row = await q1<{ id: string }>(
      `${sql} and status = 'running' and locked_by = $${params.length + 1} returning id`,
      [...params, workerId],
    );
    if (!row) throw new JobLockLostError(jobId);
  };

  await failAbandonedJobs(maxRetries);

  const processJob = async (job: QueuedJobRow): Promise<void> => {
    const doc = job.document_id
      ? await q1<{ extracted_text: string }>(
          `select extracted_text from ai_study_documents where id = $1`,
          [job.document_id],
        )
      : job.study_set_id
        ? await q1<{ extracted_text: string }>(
            `select extracted_text from ai_study_documents where study_set_id = $1 order by created_at desc limit 1`,
            [job.study_set_id],
          )
        : null;

    if (!doc?.extracted_text) {
      const msg = "Stored extracted document text is missing; please upload the file again.";
      await closeJob(
        job.id,
        `update ai_study_jobs
            set status = 'failed', error = $2, fallback_reason = $2, locked_at = null, locked_by = null, next_retry_at = null, updated_at = now()
          where id = $1`,
        [job.id, msg],
      );
      failed++;
      details.push({ jobId: job.id, outcome: "failed", reason: msg });
      return;
    }

    const title =
      job.file_name
        .replace(/\.[^.]+$/, "")
        .replace(/_/g, " ")
        .trim() || "Lecture";
    let existingSet: {
      id: string;
      data_json: Record<string, unknown>;
      aplus_notes_json: unknown;
      aplus_exam_json: unknown;
      title: string;
      description: string;
    } | null = null;
    if (job.study_set_id) {
      existingSet = await q1(
        `select id, title, description, data_json, aplus_notes_json, aplus_exam_json
           from ai_study_sets where id = $1`,
        [job.study_set_id],
      );
    }

    const priorChunkResults = readSaved<ChunkProgressPayload>(job.results_json, "__chunkResults");
    const priorChunkDrafts = readSaved<ChunkDraft>(job.results_json, "__chunkDrafts");
    let madeProgress = false;
    const built = await buildVerifiedStudyMaterials({
      extractedText: doc.extracted_text,
      courseTitle: existingSet?.title || title,
      userId: job.user_id,
      existing: existingSet?.data_json as ExistingSetItems | undefined,
      priorChunkResults,
      priorChunkDrafts,
      maxChunksPerRun,
      deadlineAt: aiDeadlineAt,
      // Saves the step, renews the lock and starts the retry count again after real progress.
      onCheckpoint: async (state) => {
        await closeJob(
          job.id,
          `update ai_study_jobs
              set results_json = $2::jsonb,
                  percent = $3,
                  message = $4,
                  retry_count = 1,
                  locked_at = now(),
                  updated_at = now()
            where id = $1`,
          [
            job.id,
            withProgress(job.results_json, state),
            Math.min(
              99,
              Math.round((state.completedChunks / Math.max(1, state.totalChunks)) * 100),
            ),
            `Partial: ${state.completedChunks} of ${state.totalChunks} sections`,
          ],
        );
        madeProgress = true;
      },
      deps: opts.deps,
    });
    const attempt = madeProgress ? 1 : job.retry_count;

    if (!built.ok) {
      const partialJson = withProgress(job.results_json, built);
      if (built.outOfTime) {
        const msg = `Partial: ${built.completedChunks} of ${built.totalChunks} sections`;
        await closeJob(
          job.id,
          `update ai_study_jobs
              set status = 'queued',
                  stage = 'queued',
                  message = $2,
                  error = null,
                  results_json = $3::jsonb,
                  retry_count = 0,
                  next_retry_at = now() + interval '1 minute',
                  locked_at = null,
                  locked_by = null,
                  updated_at = now()
            where id = $1`,
          [job.id, msg, partialJson],
        );
        requeued++;
        details.push({
          jobId: job.id,
          outcome: "queued",
          completedChunks: built.completedChunks,
          totalChunks: built.totalChunks,
          reason: built.fallbackReason,
        });
        return;
      }
      if (attempt >= maxRetries) {
        const msg =
          built.completedChunks > 0
            ? `Failed after ${attempt} retry attempts (Partial: ${built.completedChunks} of ${built.totalChunks} sections saved) — ${built.fallbackReason}`
            : `Failed after ${attempt} retry attempts — ${built.fallbackReason}`;
        await closeJob(
          job.id,
          `update ai_study_jobs
              set status = 'failed',
                  stage = 'failed',
                  message = $4,
                  error = $2,
                  fallback_reason = $3,
                  results_json = $5::jsonb,
                  locked_at = null,
                  locked_by = null,
                  next_retry_at = null,
                  updated_at = now()
            where id = $1`,
          [
            job.id,
            msg.slice(0, 1000),
            built.fallbackReason.slice(0, 800),
            built.completedChunks > 0
              ? `Partial: ${built.completedChunks} of ${built.totalChunks} sections (retry limit reached)`
              : "Retry limit reached",
            partialJson,
          ],
        );
        failed++;
        details.push({
          jobId: job.id,
          outcome: "failed",
          completedChunks: built.completedChunks,
          totalChunks: built.totalChunks,
          reason: msg,
        });
      } else {
        const delayMin =
          RETRY_BACKOFF_MINUTES[Math.min(attempt - 1, RETRY_BACKOFF_MINUTES.length - 1)];
        const msg =
          built.completedChunks > 0
            ? `Partial: ${built.completedChunks} of ${built.totalChunks} sections — retry ${attempt}/${maxRetries} in ${delayMin}m`
            : `All AI providers busy — retry ${attempt}/${maxRetries} scheduled in ${delayMin}m`;
        await closeJob(
          job.id,
          `update ai_study_jobs
              set status = 'queued',
                  stage = 'queued',
                  percent = $5,
                  message = $2,
                  fallback_reason = $3,
                  error = $3,
                  results_json = $6::jsonb,
                  next_retry_at = now() + ($4::int * interval '1 minute'),
                  locked_at = null,
                  locked_by = null,
                  updated_at = now()
            where id = $1`,
          [
            job.id,
            msg,
            built.fallbackReason.slice(0, 800),
            delayMin,
            built.totalChunks > 0
              ? Math.round((built.completedChunks / built.totalChunks) * 100)
              : 0,
            partialJson,
          ],
        );
        requeued++;
        details.push({
          jobId: job.id,
          outcome: "queued",
          completedChunks: built.completedChunks,
          totalChunks: built.totalChunks,
          reason: built.fallbackReason,
        });
      }
      return;
    }

    const setId = existingSet?.id ?? `set-${job.id}`;
    const isPartial = built.partial;
    const partialPct = Math.round((built.completedChunks / Math.max(1, built.totalChunks)) * 100);
    const defs = built.notesChapters.flatMap((n) => parseDefsFromMarkdown(n.markdown)).slice(0, 60);
    const generation = {
      source: "ai" as const,
      sections: built.completedChunks,
      offlineSections: 0,
      chapters: built.chapters.map((ch) => ({
        title: ch.title,
        source: "ai" as const,
        offline: [],
      })),
    };
    // The finished set holds everything, so the working copy is dropped in the same transaction.
    const storedResults = withProgress(job.results_json, isPartial ? built : null);
    const setDesc = isPartial
      ? `Partial: ${built.completedChunks} of ${built.totalChunks} sections built from ${job.file_name} — remaining sections queued.`
      : `AI-verified materials from ${job.file_name}: ${built.chapters.length} chapter(s), ${built.flashcards.length} flashcards, ${built.quizzes.length} MCQs.`;

    const nextData = {
      ...(existingSet?.data_json ?? {}),
      id: setId,
      title: existingSet?.title || title,
      flashcards: built.flashcards,
      quizzes: built.quizzes,
      writtenTests: built.writtenTests,
      fillBlanks: built.fillBlanks,
      notes: {
        summary: built.notesChapters[0]?.markdown.slice(0, 480) ?? "",
        learningObjectives: [],
        keyConcepts: defs.map((d) => ({
          concept: d.term,
          definition: d.definition,
          explanation: d.definition,
        })),
        definitions: defs,
        formulasAndRules: [],
        studyTips: [],
      },
      aplus: {
        ...((existingSet?.data_json?.aplus as Record<string, unknown> | undefined) ?? {}),
        version: 1,
        jobId: job.id,
        documentId: job.document_id ?? undefined,
        fingerprint: job.fingerprint,
        fileName: job.file_name,
        chapters: built.chapters,
        chapterSources: generation.chapters,
        generatedAt: new Date().toISOString(),
        partial: isPartial,
        report: {
          sourcePct: partialPct,
          unitsTotal: built.totalChunks,
          unitsCovered: built.completedChunks,
          coverage: built.chapters.map((ch) => ({
            chapterId: ch.id,
            title: ch.title,
            range: ch.range,
            notes: built.notesChapters.some((n) => n.chapterId === ch.id),
            cards: built.flashcards.filter((c) => c.topic === ch.title).length,
            questions: built.examQuestions.filter((eq) => eq.chapterId === ch.id).length,
          })),
          warnings: [
            ...(isPartial
              ? [
                  `Partial: ${built.completedChunks} of ${built.totalChunks} sections processed — remaining sections queued.`,
                ]
              : []),
            ...(built.rejectedCount
              ? [`${built.rejectedCount} weak item(s) were rejected by validation and not saved.`]
              : []),
          ],
          difficulty: {
            easy: built.examQuestions.filter((eq) => eq.difficulty === "easy").length,
            medium: built.examQuestions.filter((eq) => eq.difficulty === "medium").length,
            hard: built.examQuestions.filter((eq) => eq.difficulty === "hard").length,
          },
          removed: { cards: built.rejectedCount, questions: built.duplicatesRemoved },
          verified: { questions: 0, confirmed: 0, flagged: 0 },
          engine: "ai" as const,
          tokensEstimated: Math.ceil(doc.extracted_text.length / 4),
        },
      },
    };

    await tx(async (db) => {
      const mine = await db.query(
        `select id from ai_study_jobs
          where id = $1 and status = 'running' and locked_by = $2 for update`,
        [job.id, workerId],
      );
      if (!mine.rows.length) throw new JobLockLostError(job.id);
      if (existingSet) {
        const snapshot =
          existingSet.data_json &&
          !(existingSet.data_json.aplus as { partial?: boolean } | undefined)?.partial
            ? {
                title: existingSet.title,
                description: existingSet.description,
                data: existingSet.data_json,
                aplusNotes: existingSet.aplus_notes_json,
                aplusExam: existingSet.aplus_exam_json,
                savedAt: new Date().toISOString(),
              }
            : null;
        await db.query(
          snapshot
            ? `update ai_study_sets
                  set previous_snapshot_json = $2::jsonb,
                      data_json = $3::jsonb,
                      aplus_notes_json = $4::jsonb,
                      aplus_exam_json = $5::jsonb,
                      description = $6,
                      updated_at = now()
                where id = $1`
            : `update ai_study_sets
                  set data_json = $2::jsonb,
                      aplus_notes_json = $3::jsonb,
                      aplus_exam_json = $4::jsonb,
                      description = $5,
                      updated_at = now()
                where id = $1`,
          snapshot
            ? [
                setId,
                JSON.stringify(snapshot),
                JSON.stringify(nextData),
                JSON.stringify({ chapters: built.notesChapters }),
                JSON.stringify({ questions: built.examQuestions }),
                setDesc,
              ]
            : [
                setId,
                JSON.stringify(nextData),
                JSON.stringify({ chapters: built.notesChapters }),
                JSON.stringify({ questions: built.examQuestions }),
                setDesc,
              ],
        );
      } else {
        await db.query(
          `insert into ai_study_sets (
             id, user_id, folder_id, title, subject, course_code, description,
             data_json, aplus_notes_json, aplus_exam_json, created_at, updated_at, last_studied_at
           ) values ($1,$2,$3,$4,'General','GEN 1000',$5,$6::jsonb,$7::jsonb,$8::jsonb,now(),now(),now())`,
          [
            setId,
            job.user_id,
            job.folder_id ?? null,
            title.slice(0, 240),
            setDesc,
            JSON.stringify(nextData),
            JSON.stringify({ chapters: built.notesChapters }),
            JSON.stringify({ questions: built.examQuestions }),
          ],
        );
      }

      if (isPartial) {
        // Keep queued for next chunk batch; reset retry_count since forward progress succeeded.
        await db.query(
          `update ai_study_jobs
              set status = 'queued',
                  stage = 'queued',
                  percent = $3,
                  study_set_id = $2,
                  message = $4,
                  results_json = $5::jsonb,
                  generation_json = $6::jsonb,
                  fallback_reason = $7,
                  error = null,
                  retry_count = $8,
                  locked_at = null,
                  locked_by = null,
                  next_retry_at = now() + interval '1 minute',
                  updated_at = now()
            where id = $1`,
          [
            job.id,
            setId,
            partialPct,
            `Partial: ${built.completedChunks} of ${built.totalChunks} sections`,
            storedResults,
            JSON.stringify(generation),
            built.fallbackReason ?? null,
            madeProgress ? 0 : job.retry_count,
          ],
        );
      } else {
        await db.query(
          `update ai_study_jobs
              set status = 'done',
                  stage = 'done',
                  percent = 100,
                  study_set_id = $2,
                  message = $3,
                  results_json = $4::jsonb,
                  generation_json = $5::jsonb,
                  fallback_reason = $6,
                  error = null,
                  locked_at = null,
                  locked_by = null,
                  next_retry_at = null,
                  updated_at = now()
            where id = $1`,
          [
            job.id,
            setId,
            `Verified AI generation complete (${built.completedChunks} of ${built.totalChunks} sections)`,
            storedResults,
            JSON.stringify(generation),
            built.fallbackReason ?? null,
          ],
        );
      }
    });
    if (isPartial) {
      requeued++;
      details.push({
        jobId: job.id,
        outcome: "queued",
        completedChunks: built.completedChunks,
        totalChunks: built.totalChunks,
      });
    } else {
      succeeded++;
      details.push({
        jobId: job.id,
        outcome: "done",
        completedChunks: built.completedChunks,
        totalChunks: built.totalChunks,
      });
    }
  };

  for (let i = 0; i < maxJobs; i++) {
    if (aiDeadlineAt - Date.now() < MIN_CHUNK_START_MS) break;
    const job = await claimNextQueuedJob(workerId, maxRetries);
    if (!job) break;
    try {
      await processJob(job);
    } catch (err) {
      if (err instanceof JobLockLostError) {
        details.push({ jobId: job.id, outcome: "skipped", reason: err.message });
        continue;
      }
      // Unexpected error: never leave the job locked. Saved sections stay in results_json.
      const reason = redact(err instanceof Error ? err.message : String(err)).slice(0, 800);
      const giveUp = job.retry_count >= maxRetries;
      await run(
        `update ai_study_jobs
            set status = $3,
                stage = $3,
                error = $4,
                fallback_reason = $4,
                next_retry_at = case when $3 = 'queued' then now() + ($5::int * interval '1 minute') end,
                locked_at = null,
                locked_by = null,
                updated_at = now()
          where id = $1 and status = 'running' and locked_by = $2`,
        [
          job.id,
          workerId,
          giveUp ? "failed" : "queued",
          reason,
          RETRY_BACKOFF_MINUTES[Math.min(job.retry_count - 1, RETRY_BACKOFF_MINUTES.length - 1)],
        ],
      );
      if (giveUp) failed++;
      else requeued++;
      details.push({ jobId: job.id, outcome: giveUp ? "failed" : "queued", reason });
    }
  }

  return {
    processed: succeeded + requeued + failed,
    succeeded,
    requeued,
    failed,
    details,
  };
}

/** Read-only count of queued jobs for admin banners. Never throws if migration 028 is pending. */
export async function countQueuedJobsSafe(): Promise<number> {
  try {
    const rows = await q<{ n: number }>(
      `select count(*)::int as n from ai_study_jobs where status = 'queued'`,
    );
    return Number(rows[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

export type _UnusedChunkType = Chunk;

/** What the admin needs to know about automatic retries. No secret is returned, only whether one is set. */
export async function aiQueueHealth(): Promise<{
  retryReady: boolean;
  waiting: number;
  overdue: number;
  stuck: number;
  failed7d: number;
}> {
  const row = await q1<{ waiting: number; overdue: number; stuck: number; failed7d: number }>(
    `select count(*) filter (where status = 'queued')::int as waiting,
            count(*) filter (where status = 'queued' and coalesce(retry_count, 0) < $1
              and coalesce(next_retry_at, updated_at) < now() - interval '30 minutes')::int as overdue,
            count(*) filter (where status = 'running' and locked_by is not null
              and locked_at < now() - interval '${STALE_LOCK_MINUTES} minutes')::int as stuck,
            count(*) filter (where status = 'failed'
              and updated_at > now() - interval '7 days')::int as failed7d
       from ai_study_jobs`,
    [MAX_JOB_RETRIES],
  );
  return {
    retryReady: (process.env.CRON_SECRET?.trim().length ?? 0) >= 16,
    waiting: row?.waiting ?? 0,
    overdue: row?.overdue ?? 0,
    stuck: row?.stuck ?? 0,
    failed7d: row?.failed7d ?? 0,
  };
}
