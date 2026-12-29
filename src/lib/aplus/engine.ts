/**
 * A+ AI Learning Engine — client-side orchestrator.
 *
 *   validate → extract → analyze → [notes] → [flashcards + exam] per chunk
 *   → answer-key check → quality control → save → notify
 *
 * Every finished section is saved at once, so a reload resumes where it stopped and one failure
 * never discards the rest. Identical chunks are served from earlier runs.
 */
import { extractFileText } from "@/components/ai-study/text-extraction";
import {
  checkDuplicateDocumentFn,
  getAiStudyJobDetailFn,
  getAiStudySetDetailFn,
  saveAiStudyDocumentFn,
  saveAiStudySetFn,
  upsertAiStudyJobFn,
} from "@/lib/api/ai-study-db.functions";
import {
  aplusCardsFn,
  aplusExamFn,
  aplusLogTimingFn,
  aplusNotesFn,
  aplusRegenerateItemsFn,
  aplusStatusFn,
  aplusStudyItemsFn,
  aplusVerifyFn,
} from "@/lib/api/aplus.functions";
import { ApiError } from "@/lib/platform/constants";
import { mediaReady } from "@/lib/media-store";
import { sendBrowserNotification } from "@/lib/notification-store";
import {
  createStudySet,
  getStudySetById,
  updateStudySet,
  type StudySet,
  type StudySetFillBlank,
  type StudySetFlashcard,
  type StudySetQuizQuestion,
  type StudySetWrittenQuestion,
} from "@/lib/study-set-store";

import { analyzeDocument, countWords, estimateTokens, hashText } from "./analyze";
import { dropBlob, getBlob, putBlob } from "./blob";
import {
  adaptivePool,
  createLimit,
  mergeChunkResult,
  offlineFieldsOf,
  pool,
  RATE_LIMITED,
  retryAfterMs,
  sleepUnlessAborted,
  unavailableReason,
  withRetry,
  withoutOfflineParts,
  aiReplacedSomething,
} from "./concurrency";
import { extractForAplus, ExtractError } from "./extract";
import { normalizeAiMarkdown, noteMarkdownIssue } from "./markdown";
import {
  cachedChunks,
  createJob,
  defaultStageMap,
  findDuplicate,
  findUnfinished,
  getJob,
  jobForRerun,
  loadResults,
  loadText,
  patchJob,
  restoreJobBlobs,
  saveResults,
  type APlusDocInfo,
  type ServerJobCopy,
  type APlusJob,
} from "./jobs";
import { buildTermPool, offlineChunk } from "./offline";
import { sourceOfResults, type JobSource } from "./source";
import {
  PIPELINE_STAGES,
  type AnalysisResult,
  type APlusCardDraft,
  type APlusMeta,
  type APlusNoteChapter,
  type APlusQuestion,
  type APlusReport,
  type APlusTaskKey,
  type APlusTaskState,
  type Chunk,
  type ChunkField,
  type ChunkResult,
  type MissingChunkEntry,
  type PipelineStageId,
  type PipelineStageMap,
  type PipelineTimings,
} from "./types";
import {
  balanceDifficulty,
  buildReport,
  checkedRef,
  cleanCards,
  cleanNoteRefs,
  cleanQuestions,
  collectMaterials,
  findMissingChunks,
  keepOwnItems,
  missingFromCoverage,
  mulberry32,
  normaliseQuestion,
  questionIssue,
  shuffleQuestion,
  stableItemSignature,
  stripRefs,
  unitNumbers,
  validateBatch,
  validateCard,
  validateQuestion,
} from "./validate";

export interface EngineCreds {
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

export type StageId = PipelineStageId;

export interface TaskProgress {
  state: APlusTaskState;
  done: number;
  total: number;
}

export interface ChapterProgress {
  id: string;
  title: string;
  /** "fallback": finished, but partly by the offline engine although AI was expected. */
  state: "waiting" | "working" | "done" | "fallback" | "failed";
}

export interface EngineProgress {
  jobId: string | null;
  stage: StageId;
  stages: PipelineStageMap;
  message: string;
  percent: number;
  tasks: Record<APlusTaskKey, TaskProgress>;
  chapters: number;
  engine: "ai" | "offline" | "pending";
  warnings: string[];
  fileName: string;
  filesCount: number;
  info: APlusDocInfo | null;
  chapterList: ChapterProgress[];
  /** Which provider and model gave the latest answer. */
  provider: string | null;
  /** Why AI is not (or no longer) being used. */
  aiIssue: string | null;
  verification: { checked: number; confirmed: number; review: number };
  /** Share of pages/slides that have notes so far. */
  sourcePct: number;
  /** Set once the notes can be read, while the rest is still being built. */
  previewSetId: string | null;
  /** Live streamed partial markdown from the active notes stream before chunk completion. */
  streamingPreview?: string | null;
  /** Measured stage timings across extraction, first-visible, AI, save, and total. */
  timings?: PipelineTimings;
}

export type EngineResult =
  | { ok: true; setId: string; jobId: string; partial: boolean; report: APlusReport }
  | { ok: false; duplicateOf: { setId: string; fileName: string } }
  | { ok: false; error: string; code?: string; jobId?: string; queued?: boolean };

interface RunBase {
  creds: EngineCreds;
  onProgress?: (p: EngineProgress) => void;
  /** Called when asynchronous background verification finishes updating the saved study set report. */
  onVerificationUpdate?: (setId: string, report: APlusReport) => void;
  signal?: AbortSignal;
  /** Bypass chunk result cache (used on forced fresh regenerations or uncached benchmarks). */
  skipCache?: boolean;
}

/** "## Heading … | **Term** | Definition |" rows → key concepts for other study tabs. */
export function parseDefinitions(markdown: string): Array<{ term: string; definition: string }> {
  const out: Array<{ term: string; definition: string }> = [];
  for (const m of markdown.matchAll(/^\|\s*\**([^|*]{2,60}?)\**\s*\|\s*([^|]{15,400}?)\s*\|/gm)) {
    if (/^(term|---)/i.test(m[1].trim()) || /^-+$/.test(m[2].trim())) continue;
    out.push({ term: m[1].trim(), definition: m[2].trim() });
  }
  return out;
}

function guessCourse(fileName: string): { title: string; code: string } {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const code = base.match(/\b([A-Za-z]{2,5})[\s-]?(\d{3,4})\b/);
  return {
    title: base || "Lecture",
    code: code ? `${code[1].toUpperCase()} ${code[2]}` : "GEN 1000",
  };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function emptyProgress(): EngineProgress {
  const t = (): TaskProgress => ({ state: "pending", done: 0, total: 0 });
  return {
    jobId: null,
    stage: "validate",
    stages: defaultStageMap(),
    message: "Checking your document",
    percent: 2,
    tasks: { notes: t(), flashcards: t(), exam: t() },
    chapters: 0,
    engine: "pending",
    warnings: [],
    fileName: "",
    filesCount: 1,
    info: null,
    chapterList: [],
    provider: null,
    aiIssue: null,
    verification: { checked: 0, confirmed: 0, review: 0 },
    sourcePct: 0,
    previewSetId: null,
  };
}

function advanceStages(
  current: PipelineStageMap,
  activeStage: PipelineStageId,
  patch: Partial<PipelineStageMap> = {},
): PipelineStageMap {
  const idx = PIPELINE_STAGES.findIndex((s) => s.id === activeStage);
  const next = { ...current };
  for (let k = 0; k < PIPELINE_STAGES.length; k++) {
    const id = PIPELINE_STAGES[k].id;
    if (next[id] === "failed") continue;
    if (k < idx) next[id] = "done";
    else if (k === idx) next[id] = activeStage === "done" ? "done" : "running";
  }
  return { ...next, ...patch };
}

function reporter(opts: RunBase, jobId: string | null) {
  const prog = emptyProgress();
  prog.jobId = jobId;
  const emit = (patch: Partial<EngineProgress>) => {
    Object.assign(prog, patch);
    if (patch.stage && !patch.stages) {
      prog.stages = advanceStages(prog.stages, patch.stage);
    }
    opts.onProgress?.({ ...prog, tasks: { ...prog.tasks }, stages: { ...prog.stages } });
  };
  return { prog, emit };
}

function isFatalAuthOrQuota(err: unknown): { fatal: boolean; code?: string; message: string } {
  if (err instanceof ApiError) {
    if (err.status === 401 || err.code === "unauthenticated") {
      return { fatal: true, code: "unauthenticated", message: err.message };
    }
    if (err.code === "ai_quota_exceeded" || err.code === "upload_quota_exceeded") {
      return { fatal: true, code: "quota", message: err.message };
    }
  }
  const msg = String((err as Error)?.message ?? err ?? "");
  if (/unauthenticated|please sign in/i.test(msg)) {
    return {
      fatal: true,
      code: "unauthenticated",
      message: "Please sign in to use AI study generation.",
    };
  }
  if (/ai_quota_exceeded|daily ai study limit/i.test(msg)) {
    return { fatal: true, code: "quota", message: msg };
  }
  return { fatal: false, message: msg };
}

async function syncJobToServer(jobId: string, includeResults = false) {
  const job = getJob(jobId);
  if (!job) return;
  try {
    await upsertAiStudyJobFn({
      data: {
        id: job.id,
        studySetId: job.setId ?? null,
        documentId: job.documentId ?? null,
        fingerprint: job.fingerprint,
        fileName: job.fileName,
        fileSize: job.fileSize,
        status: job.status,
        stage: job.stage,
        percent: job.percent ?? 0,
        message: job.message ?? "",
        folderId: job.folderId,
        tasks: job.tasks,
        stages: job.stages,
        info: job.info,
        generation: job.generation,
        ...(includeResults ? { results: loadResults(job) } : {}),
        logs: job.logs,
        error: job.error ?? null,
        fallbackReason: job.fallbackReason ?? null,
        retryCount: job.retryCount ?? 0,
        nextRetryAt: job.nextRetryAt ?? null,
      },
    });
  } catch {
    // Non-fatal background sync (network hiccup or unauthenticated context).
  }
}

async function syncSetToServer(setId: string) {
  const set = getStudySetById(setId);
  if (!set) return;
  try {
    const { aplus } = set;
    const { aplus: _drop, ...rest } = set;
    const notesBlob = aplus?.notesRef
      ? getBlob<{ chapters: APlusNoteChapter[] }>(aplus.notesRef)
      : null;
    const examBlob = aplus?.examRef ? getBlob<{ questions: APlusQuestion[] }>(aplus.examRef) : null;
    await saveAiStudySetFn({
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
        aplusNotes: notesBlob ?? undefined,
        aplusExam: examBlob ?? undefined,
        createdAt: set.createdAt,
        updatedAt: set.updatedAt,
        lastStudiedAt: set.lastStudiedAt,
      },
    });
  } catch {
    // Non-fatal background sync when saving study sets.
  }
}

/* ── One run per job, across tabs ──────────────────────────── */

/** Browser wait limit per AI request — always above the <=75s server AI budgets. */
export const CLIENT_AI_TIMEOUT_MS = 90_000;

const LOCK = "study2earn-aplus-job:";
const locks = () => (typeof navigator === "undefined" ? undefined : navigator.locks);

/** Jobs being generated right now, in this tab or another. */
export async function runningJobIds(): Promise<Set<string>> {
  const held = (await locks()?.query())?.held ?? [];
  return new Set(
    held.flatMap((l) => (l.name?.startsWith(LOCK) ? [l.name.slice(LOCK.length)] : [])),
  );
}

/* ── Public API ────────────────────────────────────────────── */

export async function runAplus(
  opts: RunBase & {
    file?: File;
    files?: File[];
    folderId?: string;
    allowDuplicate?: boolean;
  },
): Promise<EngineResult> {
  const fileList = opts.files?.length ? opts.files : opts.file ? [opts.file] : [];
  if (fileList.length === 0) {
    return { ok: false, code: "empty", error: "Please select a document to upload." };
  }
  const primary = fileList[0];
  const displayName =
    fileList.length === 1 ? primary.name : `${primary.name} (+${fileList.length - 1} more)`;
  const totalSize = fileList.reduce((acc, f) => acc + f.size, 0);

  const { prog, emit } = reporter(opts, null);
  emit({ fileName: displayName, filesCount: fileList.length, stage: "validate", percent: 2 });

  // Verify authentication upfront so unauthenticated requests fail cleanly without starting work.
  try {
    const status = await aplusStatusFn({ data: opts.creds });
    if (status && status.authenticated === false) {
      return {
        ok: false,
        code: "unauthenticated",
        error: "Please sign in to upload documents and generate AI study materials.",
      };
    }
  } catch (err) {
    const fatal = isFatalAuthOrQuota(err);
    if (fatal.fatal) return { ok: false, code: fatal.code, error: fatal.message };
  }

  const runStartedAt = Date.now();
  const extractStartedAt = runStartedAt;
  const parts: string[] = [];
  const combinedWarnings: string[] = [];
  let totalOcr = 0;
  let totalUnits = 0;
  let unitKind: APlusDocInfo["unitKind"] = "section";

  for (let idx = 0; idx < fileList.length; idx++) {
    const f = fileList[idx];
    emit({
      stage: "extract",
      message:
        fileList.length > 1
          ? `Extracting ${idx + 1}/${fileList.length}: ${f.name}`
          : `Reading ${f.name}`,
      percent: 4 + Math.round(((idx + 0.1) / fileList.length) * 10),
    });
    let extracted;
    try {
      extracted = await extractForAplus(f, {
        legacyFallback: extractFileText,
        onProgress: (m, frac) =>
          emit({
            message: fileList.length > 1 ? `(${idx + 1}/${fileList.length}) ${m}` : m,
            percent: 4 + Math.round(((idx + frac) / fileList.length) * 10),
          }),
      });
    } catch (e) {
      const code = e instanceof ExtractError ? e.code : "corrupt";
      return {
        ok: false,
        code,
        error: e instanceof Error ? e.message : `Could not read "${f.name}".`,
      };
    }
    const fileWords = countWords(extracted.text);
    if (fileWords < 15) {
      return {
        ok: false,
        code: "empty",
        error:
          fileList.length > 1
            ? `"${f.name}" had no readable text (it may be scanned without OCR, password-protected, or empty).`
            : "We could not read any text from this file. If it is a scan, make sure the pages are clear; otherwise try exporting it as a text-based PDF, DOCX, PPTX, or TXT.",
      };
    }
    parts.push(
      fileList.length > 1 ? `=== [Document: ${f.name}] ===\n${extracted.text}` : extracted.text,
    );
    combinedWarnings.push(...extracted.warnings);
    totalOcr += extracted.ocrPages;
    totalUnits += extracted.unitCount;
    if (idx === 0) unitKind = extracted.unitKind;
  }

  const combinedText = parts.join("\n\n");
  const words = countWords(combinedText);
  if (words < 30) {
    return {
      ok: false,
      code: "empty",
      error: "We could not read enough usable text from your upload (at least 30 words required).",
    };
  }

  await mediaReady;
  const fingerprint = hashText(combinedText);
  if (!opts.allowDuplicate) {
    try {
      const serverDup = await checkDuplicateDocumentFn({ data: { sha256: fingerprint } });
      if (serverDup.ok && serverDup.data?.kind === "completed") {
        return {
          ok: false,
          duplicateOf: { setId: serverDup.data.setId, fileName: serverDup.data.fileName },
        };
      }
      if (serverDup.ok && serverDup.data?.kind === "unfinished") {
        return resumeAplus({ ...opts, jobId: serverDup.data.jobId });
      }
    } catch {
      /* fallback to local dup check */
    }
    const dup = findDuplicate(fingerprint, (id) => !!getStudySetById(id));
    if (dup?.setId) return { ok: false, duplicateOf: { setId: dup.setId, fileName: dup.fileName } };
    const unfinished = findUnfinished(fingerprint);
    if (unfinished && loadText(unfinished)) return resumeAplus({ ...opts, jobId: unfinished.id });
  }

  emit({ stage: "chapters", message: "Detecting chapters and topics", percent: 15 });
  const analysed = analyzeDocument(combinedText, { plan: 2 });
  const extractionMs = Date.now() - extractStartedAt;
  const info: APlusDocInfo = {
    unitKind: totalUnits ? unitKind : "section",
    units: totalUnits || analysed.units.length,
    ocrPages: totalOcr,
    language: analysed.language,
    plan: 2,
  };

  emit({ stage: "objectives", message: "Analyzing learning objectives", percent: 17 });

  emit({ stage: "upload", message: "Saving document to your account", percent: 18 });
  let savedDocId: string | undefined;
  try {
    const docRes = await saveAiStudyDocumentFn({
      data: {
        fileName: primary.name,
        sizeBytes: Math.max(1, totalSize),
        mimeType: primary.type || undefined,
        sha256: fingerprint,
        extractedText: combinedText,
        unitCount: info.units,
        unitKind: info.unitKind,
        language: info.language,
        ocrPages: info.ocrPages,
        chapters: analysed.chapters,
      },
    });
    if (!docRes.ok) {
      return { ok: false, code: docRes.error.code, error: docRes.error.message };
    }
    savedDocId = docRes.data.id;
  } catch (err) {
    const fatal = isFatalAuthOrQuota(err);
    if (fatal.fatal) return { ok: false, code: fatal.code, error: fatal.message };
  }

  const job = createJob({
    fingerprint,
    fileName: displayName,
    fileSize: totalSize,
    text: combinedText,
    folderId: opts.folderId,
    documentId: savedDocId,
    info,
  });
  prog.jobId = job.id;
  prog.warnings.push(...combinedWarnings);
  patchJob(
    job.id,
    {
      stage: "notes",
      percent: 19,
      stages: advanceStages(prog.stages, "notes"),
    },
    `Extracted ${words} words (${info.units} ${info.unitKind}s)`,
  );
  void syncJobToServer(job.id);
  return generate({
    ...opts,
    job,
    text: combinedText,
    prog,
    emit,
    extraWarnings: combinedWarnings,
    runStartedAt,
    extractionMs,
  });
}

/** The account's copy of a job, for running it again where this browser lacks it. */
async function serverJobCopy(jobId: string): Promise<ServerJobCopy | null> {
  const detail = await getAiStudyJobDetailFn({ data: { jobId } });
  return detail.ok ? (detail.data as unknown as ServerJobCopy) : null;
}

/**
 * What a set saved before `report.missingChunks` existed is still missing, worked out from its
 * stored document and results (this browser's, else the account's copy).
 */
export async function detectMissingChunks(meta: APlusMeta): Promise<MissingChunkEntry[]> {
  await mediaReady;
  const { job, text } = await jobForRerun(meta.jobId, serverJobCopy);
  if (job && text) {
    const results = loadResults(job);
    const analysis = analyzeDocument(text, { plan: job.info?.plan ?? 1 });
    // No key in common means the results are gone or were cut differently: all would look missing.
    if (analysis.chunks.some((c) => results[c.key])) return findMissingChunks(analysis, results);
  }
  return missingFromCoverage(meta.report?.coverage);
}

export async function resumeAplus(opts: RunBase & { jobId: string }): Promise<EngineResult> {
  await mediaReady; // right after a reload the stored text may still be loading
  // Cross-browser / cross-session resume: document text and partial chunks come from the account.
  const { job, text } = await jobForRerun(opts.jobId, serverJobCopy);

  if (!job) return { ok: false, error: "That job no longer exists." };
  if (!text)
    return {
      ok: false,
      error: "The stored document is gone — please upload it again.",
      jobId: job.id,
    };
  const { prog, emit } = reporter(opts, job.id);
  emit({ fileName: job.fileName, stage: "chapters", message: "Resuming where it stopped" });
  patchJob(job.id, { status: "running", error: undefined }, "Resumed");
  return generate({ ...opts, job, text, prog, emit, extraWarnings: [] });
}

/**
 * Re-run ONLY a single output ("notes" | "flashcards" | "exam") for an existing A+ study set,
 * preserving the other two generated outputs and user progress safely.
 */
export async function regenerateAplusOutput(
  opts: RunBase & { setId: string; target: "notes" | "flashcards" | "exam" },
): Promise<EngineResult> {
  await mediaReady;
  const set = getStudySetById(opts.setId);
  let job = set?.aplus ? getJob(set.aplus.jobId) : undefined;
  let text = job ? loadText(job) : null;

  if (!job || !text) {
    try {
      const serverSet = await getAiStudySetDetailFn({ data: { setId: opts.setId } });
      if (serverSet.ok) {
        const docText = serverSet.data.documents.map((d) => d.extractedText).join("\n\n");
        const serverData = serverSet.data.data as { aplus?: { jobId?: string } } | null | undefined;
        const setJobId = set?.aplus?.jobId || serverData?.aplus?.jobId;
        if (docText) {
          if (setJobId) {
            const detail = await getAiStudyJobDetailFn({ data: { jobId: setJobId } });
            if (detail.ok) {
              if (!job) {
                job = createJob({
                  id: detail.data.id,
                  fingerprint: detail.data.fingerprint,
                  fileName: detail.data.fileName,
                  fileSize: detail.data.fileSize,
                  text: docText,
                  folderId: detail.data.folderId,
                  documentId: detail.data.documentId,
                  info: detail.data.info as unknown as APlusDocInfo | undefined,
                });
                patchJob(job.id, { setId: opts.setId });
              }
              restoreJobBlobs(
                job.id,
                docText,
                detail.data.results as unknown as Record<string, ChunkResult> | undefined,
              );
              job = getJob(job.id) ?? job;
              text = loadText(job);
            }
          }
        }
      }
    } catch {
      /* handled below */
    }
  }

  if (!set?.aplus || !job || !text) {
    return {
      ok: false,
      error: "The source document for this study set could not be found — upload the file again.",
    };
  }

  const fieldMap: Record<"notes" | "flashcards" | "exam", ChunkField> = {
    notes: "notes",
    flashcards: "cards",
    exam: "questions",
  };
  const field = fieldMap[opts.target];
  const results = loadResults(job);
  const replacing = loadResults(job);
  const byAi = Object.values(results).some(
    (r) => r[field] !== undefined && !offlineFieldsOf(r).includes(field),
  );
  if (byAi) {
    // Nothing the AI wrote is taken apart unless the AI can write it again.
    try {
      const status = await aplusStatusFn({ data: opts.creds });
      if (!status.aiAvailable)
        return {
          ok: false,
          code: "no-ai",
          error: `AI can't be used right now — ${status.reason || "no AI provider is configured."} Your materials are unchanged.`,
          jobId: job.id,
        };
    } catch {
      // generate() reports provider problems itself, and keeps what the AI wrote before
    }
  }
  for (const [key, value] of Object.entries(results)) {
    const copy = { ...value };
    delete copy[field];
    if (copy.offline) copy.offline = copy.offline.filter((f) => f !== field);
    if (!copy.notes && !copy.cards?.length && !copy.questions?.length) delete results[key];
    else results[key] = copy;
  }
  saveResults(job.id, results);

  const { prog, emit } = reporter(opts, job.id);
  emit({
    fileName: job.fileName,
    stage: opts.target === "notes" ? "notes" : opts.target === "flashcards" ? "flashcards" : "exam",
    message: `Regenerating ${opts.target}`,
  });
  patchJob(
    job.id,
    { status: "running", error: undefined, setId: opts.setId },
    `Regenerating ${opts.target}`,
  );
  return generate({
    ...opts,
    job: getJob(job.id) ?? job,
    text,
    prog,
    emit,
    extraWarnings: [],
    replacing,
  });
}

/**
 * Re-run only the sections that were written by the offline fallback (the AI provider was down or
 * throttled the first time). Sections the AI already wrote are kept as they are.
 */
/**
 * Retry ONLY a single failed/missing chapter or task part for a job or study set, without
 * discarding or overwriting completed chapters/sections.
 */
export async function retryAplusSection(
  opts: RunBase & {
    jobId: string;
    setId?: string;
    chapterId?: string;
    chunkKeys?: string[];
    target?: APlusTaskKey;
  },
): Promise<EngineResult> {
  await mediaReady;
  const { job, text } = await jobForRerun(opts.jobId, serverJobCopy);
  if (!job || !text) {
    return {
      ok: false,
      error: "The source document for this job could not be found — please upload it again.",
    };
  }
  const previous = loadResults(job);
  const results = loadResults(job);
  const analysis = analyzeDocument(text, { plan: job.info?.plan ?? 1 });
  const fieldForTarget: Partial<Record<APlusTaskKey, ChunkField>> = {
    notes: "notes",
    flashcards: "cards",
    exam: "questions",
  };
  const onlyField = opts.target ? fieldForTarget[opts.target] : undefined;
  let cleared = 0;

  const onlyChunks = opts.chunkKeys?.length ? new Set(opts.chunkKeys) : null;
  for (const ch of analysis.chunks) {
    if (onlyChunks && !onlyChunks.has(ch.key)) continue;
    if (opts.chapterId && ch.chapterId !== opts.chapterId) continue;
    const cur = results[ch.key];
    if (!cur) continue;
    const copy = { ...cur };
    const off = offlineFieldsOf(cur);
    const fieldsToRetry: ChunkField[] = onlyField
      ? [onlyField]
      : (["notes", "cards", "questions"] as ChunkField[]).filter(
          (f) => copy[f] === undefined || off.includes(f),
        );
    for (const f of fieldsToRetry) {
      if (copy[f] !== undefined || off.includes(f)) {
        delete copy[f];
        if (copy.offline) copy.offline = copy.offline.filter((x) => x !== f);
        cleared++;
      }
    }
    if (!copy.notes && !copy.cards?.length && !copy.questions?.length) delete results[ch.key];
    else results[ch.key] = copy;
  }

  saveResults(job.id, results);
  const { prog, emit } = reporter(opts, job.id);
  emit({
    fileName: job.fileName,
    stage: opts.target === "notes" ? "notes" : opts.target === "flashcards" ? "flashcards" : "exam",
    message: opts.chapterId
      ? `Retrying failed chapter sections (${cleared} updated)`
      : `Retrying ${opts.target ?? "incomplete"} section`,
  });
  patchJob(
    job.id,
    { status: "running", error: undefined, ...(opts.setId ? { setId: opts.setId } : {}) },
    `Individual retry (${opts.chapterId ?? opts.target ?? "partial"})`,
  );
  return generate({
    ...opts,
    skipCache: true,
    job: getJob(job.id) ?? job,
    text,
    prog,
    emit,
    extraWarnings: [],
    replacing: previous,
    retryOf: job,
  });
}

/**
 * Re-run only the sections that were written by the offline fallback (the AI provider was down or
 * throttled the first time). Sections the AI already wrote are kept as they are.
 */
export async function upgradeAplus(opts: RunBase & { setId: string }): Promise<EngineResult> {
  await mediaReady;
  const set = getStudySetById(opts.setId);
  // On another device the set is listed but its document and results are still on the account.
  const found = set?.aplus ? await jobForRerun(set.aplus.jobId, serverJobCopy) : undefined;
  const job = found?.job;
  const gone: EngineResult = {
    ok: false,
    error: "The original generation data for this set is gone — upload the file again.",
  };
  if (!job) return gone;
  const text = found.text;
  if (!text)
    return {
      ok: false,
      error: "The stored document is gone — please upload it again.",
      jobId: job.id,
    };
  try {
    const status = await aplusStatusFn({ data: opts.creds });
    if (!status.aiAvailable)
      return {
        ok: false,
        code: "no-ai",
        error: status.reason
          ? `AI can't be used right now — ${status.reason} Your materials are unchanged; try again later or add a backup provider in Admin → Integrations.`
          : "No AI provider is configured, so these sections cannot be improved yet. Add an API key in AI settings and try again.",
        jobId: job.id,
      };
  } catch {
    // generate() reports provider problems itself
  }

  // Clear only the fields the offline fallback wrote; whatever the AI already produced is kept.
  const previous = loadResults(job);
  const redo = withoutOfflineParts(previous);
  if (!redo) return gone;
  const { results, cleared } = redo;
  if (cleared === 0)
    return {
      ok: false,
      code: "nothing-to-improve",
      error: "Every section of this set was already written by the AI provider.",
      jobId: job.id,
    };
  saveResults(job.id, results);

  const { prog, emit } = reporter(opts, job.id);
  emit({ fileName: job.fileName });
  patchJob(
    job.id,
    // The re-run saves into this set, also when the job was just brought back from the account.
    { status: "running", error: undefined, setId: opts.setId },
    `Improving ${plural(cleared, "offline-built section")} with AI`,
  );
  // saveResults() swaps the stored blob for a new one, so the job object read earlier now points at a
  // deleted blob — hand generate() the fresh record or it would start from nothing.
  return generate({
    ...opts,
    job: getJob(job.id) ?? job,
    text,
    prog,
    emit,
    extraWarnings: [],
    replacing: previous,
    retryOf: job,
  });
}

/* ── Core ──────────────────────────────────────────────────── */

type GenerateCtx = RunBase & {
  job: APlusJob;
  text: string;
  prog: EngineProgress;
  emit: (p: Partial<EngineProgress>) => void;
  extraWarnings: string[];
  runStartedAt?: number;
  extractionMs?: number;
  /** On a regeneration: the results being replaced, so AI-written parts survive an AI failure. */
  replacing?: Record<string, ChunkResult>;
  /**
   * "Retry with AI": the job as it stood. Offline text the AI does not redo is kept, and if it redoes
   * nothing the job is put back and the study set is left alone.
   */
  retryOf?: APlusJob;
};

/**
 * Runs the pipeline while holding the job's lock (so no second tab works on it) and keeping the job
 * record fresh (so a run whose tab was closed can be told apart from a busy one).
 */
async function generate(ctx: GenerateCtx): Promise<EngineResult> {
  const run = async () => {
    const alive = setInterval(() => patchJob(ctx.job.id, {}), 5000);
    try {
      return await generateRun(ctx);
    } finally {
      clearInterval(alive);
    }
  };
  const manager = locks();
  if (!manager) return run();
  const busy: EngineResult = {
    ok: false,
    code: "busy",
    error: "This upload is already being generated in another tab.",
    jobId: ctx.job.id,
  };
  return await manager.request(LOCK + ctx.job.id, { ifAvailable: true }, (lock) =>
    lock ? run() : Promise.resolve(busy),
  );
}

/** What one AI request asks for. "items" = flashcards and exam questions together. */
type Request = "notes" | "items" | "flashcards" | "exam";
const FIELDS: Record<Request, ChunkField[]> = {
  notes: ["notes"],
  items: ["cards", "questions"],
  flashcards: ["cards"],
  exam: ["questions"],
};
const ALL_FIELDS: ChunkField[] = ["notes", "cards", "questions"];
const requestFor = (fields: ChunkField[]): Request =>
  fields.length === 2
    ? "items"
    : fields[0] === "cards"
      ? "flashcards"
      : fields[0] === "questions"
        ? "exam"
        : "notes";

const isEmpty = (v: unknown) => v === undefined || (Array.isArray(v) && v.length === 0);

const VERIFY_BATCH_SIZE = 10;
const VERIFY_WARNING_RE = /could not be independently verified|failed the answer-key check/i;

function verificationWarnings(unverified: number, flagged: number): string[] {
  const out: string[] = [];
  if (unverified > 0) {
    out.push(
      `${plural(unverified, "question")} could not be independently verified and ${unverified === 1 ? "is" : "are"} marked "not verified".`,
    );
  }
  if (flagged > 0) {
    out.push(
      `${plural(flagged, "question")} failed the answer-key check and ${flagged === 1 ? "was" : "were"} set aside under "Needs review".`,
    );
  }
  return out;
}

function rewriteVerificationWarnings(
  existingWarnings: string[],
  unverified: number,
  flagged: number,
): string[] {
  const kept = existingWarnings.filter((w) => !VERIFY_WARNING_RE.test(w));
  return Array.from(new Set([...kept, ...verificationWarnings(unverified, flagged)]));
}

function applyVerificationToStudySet(params: {
  setId: string;
  jobId: string;
  results: Record<string, ChunkResult>;
  verifiedById: Map<string, Pick<APlusQuestion, "verification" | "flag">>;
}): APlusReport | null {
  const updatedSet = getStudySetById(params.setId);
  if (!updatedSet?.aplus) return null;
  const currentExam =
    getBlob<{ questions: APlusQuestion[] }>(updatedSet.aplus.examRef)?.questions ?? [];
  const reviewIds = new Set<string>();
  const nextExam = currentExam.map((q) => {
    const v = params.verifiedById.get(q.id);
    if (!v) return q;
    const next: APlusQuestion = { ...q, verification: v.verification };
    if (v.flag) next.flag = v.flag;
    else delete next.flag;
    if (next.verification === "review") reviewIds.add(next.id);
    return next;
  });
  const examRef = putBlob({ questions: nextExam }, updatedSet.aplus.examRef);
  const confirmed = nextExam.filter((q) => q.verification === "verified").length;
  const flagged = nextExam.filter((q) => q.verification === "review").length;
  const remainingUnverified = nextExam.filter(
    (q) => checkable(q) && q.verification !== "verified" && q.verification !== "review",
  ).length;
  const nextReport: APlusReport = {
    ...updatedSet.aplus.report,
    verified: {
      questions: confirmed + flagged,
      confirmed,
      flagged,
      unverified: remainingUnverified,
    },
    warnings: rewriteVerificationWarnings(
      updatedSet.aplus.report.warnings ?? [],
      remainingUnverified,
      flagged,
    ),
  };
  const nextQuizzes =
    reviewIds.size > 0
      ? updatedSet.quizzes.filter((qz) => !reviewIds.has(qz.id))
      : updatedSet.quizzes;
  updateStudySet(params.setId, {
    quizzes: nextQuizzes,
    aplus: {
      ...updatedSet.aplus,
      examRef,
      report: nextReport,
    },
  });
  saveResults(params.jobId, params.results);
  return nextReport;
}

/**
 * Independently verify checkable MCQ / scenario / true-false questions for an already-saved
 * A+ study set against its stored source document, without regenerating notes or cards.
 */
export async function verifyStudySetAnswers(opts: {
  setId: string;
  creds: EngineCreds;
  signal?: AbortSignal;
}): Promise<
  | {
      ok: true;
      report: APlusReport;
      confirmed: number;
      flagged: number;
      remainingUnverified: number;
    }
  | { ok: false; error: string }
> {
  await mediaReady;
  let set = getStudySetById(opts.setId);
  if (!set?.aplus) return { ok: false, error: "Study set not found." };
  const aplusMeta = set.aplus;

  let storedQuestions = getBlob<{ questions: APlusQuestion[] }>(aplusMeta.examRef)?.questions ?? [];
  const found = await jobForRerun(aplusMeta.jobId, serverJobCopy);
  let text = found?.text ?? null;
  const job = found?.job ?? null;

  if (!text || storedQuestions.length === 0) {
    try {
      const detail = await getAiStudySetDetailFn({ data: { setId: opts.setId } });
      if (detail.ok) {
        if (!text && detail.data.documents?.length) {
          text = detail.data.documents.map((d) => d.extractedText).join("\n\n");
        }
        const remoteExam = detail.data.aplusExam as { questions?: APlusQuestion[] } | null;
        if (!storedQuestions.length && remoteExam?.questions?.length) {
          storedQuestions = remoteExam.questions;
          const ref = putBlob({ questions: storedQuestions }, aplusMeta.examRef);
          updateStudySet(opts.setId, { aplus: { ...aplusMeta, examRef: ref } });
          set = getStudySetById(opts.setId) ?? set;
        }
      }
    } catch {
      /* handled below */
    }
  }
  if (!text) {
    return {
      ok: false,
      error: "The source document for this study set could not be found — upload the file again.",
    };
  }

  const analysis = analyzeDocument(text, { plan: job?.info?.plan ?? 2 });
  const todo = storedQuestions.filter(
    (q) => checkable(q) && q.verification !== "verified" && q.verification !== "review",
  );
  const results = job ? loadResults(job) : {};
  const verifiedById = new Map<string, Pick<APlusQuestion, "verification" | "flag">>();

  if (todo.length > 0) {
    const byChunk = new Map<string, { sourceText: string; items: APlusQuestion[] }>();
    for (const q of todo) {
      const chChunks = analysis.chunks.filter((c) => c.chapterId === q.chapterId);
      let targetChunk = chChunks[0];
      if (q.sourceRef && chChunks.length > 1) {
        const refNums = (q.sourceRef.match(/\d+/g) ?? []).map(Number);
        const match = chChunks.find((c) => {
          const u = unitNumbers(c);
          return refNums.some((n) => u.has(n));
        });
        if (match) targetChunk = match;
      }
      const key = targetChunk?.key ?? q.chapterId;
      const sourceText =
        targetChunk?.text ??
        (chChunks.length
          ? chChunks
              .map((c) => c.text)
              .join("\n\n")
              .slice(0, 18_000)
          : text.slice(0, 18_000));
      const group = byChunk.get(key) ?? { sourceText, items: [] };
      group.items.push(q);
      byChunk.set(key, group);
    }

    const pending: Array<{ sourceText: string; batch: APlusQuestion[] }> = [];
    for (const group of byChunk.values()) {
      for (let i = 0; i < group.items.length; i += VERIFY_BATCH_SIZE) {
        pending.push({
          sourceText: group.sourceText,
          batch: group.items.slice(i, i + VERIFY_BATCH_SIZE),
        });
      }
    }

    const runBatch = async (item: { sourceText: string; batch: APlusQuestion[] }) => {
      try {
        const r = await withRetry(
          () =>
            aplusVerifyFn({
              data: {
                ...opts.creds,
                sourceText: item.sourceText,
                items: item.batch.map((q) => ({
                  id: q.id,
                  question: q.question,
                  options: q.options!,
                })),
              },
            }),
          { signal: opts.signal, tries: 1, timeoutMs: CLIENT_AI_TIMEOUT_MS },
        );
        const byId = new Map(r.results.map((x) => [x.id, x]));
        for (const q of item.batch) {
          const v = byId.get(q.id);
          if (!v) verifiedById.set(q.id, { verification: "unverified" });
          else if (v.supported && !v.ambiguous && v.answerIndex === q.correctIndex) {
            verifiedById.set(q.id, { verification: "verified" });
          } else {
            verifiedById.set(q.id, {
              verification: "review",
              flag: !v.supported
                ? "The checker could not support it from the lecture."
                : v.ambiguous
                  ? "The checker found more than one possible answer."
                  : "The checker chose a different answer.",
            });
          }
        }
        return true;
      } catch {
        return false;
      }
    };

    const failed: typeof pending = [];
    await pool(
      pending,
      2,
      async (p) => {
        if (!(await runBatch(p))) failed.push(p);
      },
      opts.signal,
    );
    if (failed.length && !opts.signal?.aborted) {
      await sleepUnlessAborted(4_000, opts.signal);
      await pool(failed, 2, async (p) => void (await runBatch(p)), opts.signal);
    }
  }

  for (const ch of analysis.chunks) {
    const qs = results[ch.key]?.questions;
    if (!qs) continue;
    for (const q of qs) {
      const v = verifiedById.get(q.id);
      if (!v) continue;
      q.verification = v.verification;
      if (v.flag) q.flag = v.flag;
      else delete q.flag;
    }
  }

  const report = applyVerificationToStudySet({
    setId: opts.setId,
    jobId: aplusMeta.jobId,
    results,
    verifiedById,
  });
  if (!report) return { ok: false, error: "Could not update study set verification status." };

  await syncSetToServer(opts.setId);
  if (job) await syncJobToServer(job.id, true);
  return {
    ok: true,
    report,
    confirmed: report.verified.confirmed,
    flagged: report.verified.flagged,
    remainingUnverified: report.verified.unverified ?? 0,
  };
}

const checkable = (q: APlusQuestion) =>
  (q.type === "mcq" || q.type === "scenario" || q.type === "true-false") &&
  !!q.options &&
  q.correctIndex !== undefined;

async function generateRun(ctx: GenerateCtx): Promise<EngineResult> {
  const { job, text, creds, prog, signal, emit } = ctx;
  const plan = job.info?.plan ?? 1;
  const analysis: AnalysisResult = analyzeDocument(text, { plan });
  const warnings = [...ctx.extraWarnings, ...analysis.warnings];
  if (analysis.chunks.length === 0)
    return failJob(job.id, "No readable content was found in this document.");

  const info: APlusDocInfo = job.info ?? {
    unitKind: analysis.units[0]?.kind ?? "section",
    units: analysis.units.length,
    ocrPages: 0,
    language: analysis.language,
  };
  let previewSetId = job.setId && getStudySetById(job.setId) ? job.setId : null;
  emit({
    chapters: analysis.chapters.length,
    fileName: job.fileName,
    info,
    previewSetId,
    warnings: [...warnings],
  });

  const runStartedAt = ctx.runStartedAt ?? Date.now();
  const extractionMs = ctx.extractionMs ?? 0;
  let firstVisibleMs: number | null = null;
  let savingMs = 0;
  let cacheHits = 0;
  const aiStartedAt = Date.now();
  let ai = false;
  let issue: string | null = null;
  let maxAttempts = 2;
  try {
    const status = await aplusStatusFn({ data: creds });
    if (status && status.authenticated === false) {
      return failJob(job.id, "Please sign in to generate study materials.");
    }
    ai = status.aiAvailable;
    issue = status.reason ?? null;
    maxAttempts = Math.min(2, Math.max(1, status.maxAttempts ?? 2));
    emit({ provider: status.provider ?? null, aiIssue: issue });
  } catch (err) {
    const fatal = isFatalAuthOrQuota(err);
    if (fatal.fatal) return failJob(job.id, fatal.message);
    ai = false;
  }
  if (!ai)
    warnings.push(
      issue
        ? `AI can't be used right now — ${issue} Materials were built by the offline engine (extractive, lower quality). Use "Improve with AI" later.`
        : "No AI provider is configured, so materials were built by the offline engine (extractive, lower quality). Add an API key in AI settings and regenerate for A+ quality.",
    );
  if (analysis.language === "am")
    warnings.push(
      "This lecture is in Amharic. The AI is asked to answer in Amharic; check the results, as the offline engine and the answer-key check are less reliable for Amharic.",
    );
  emit({ engine: ai ? "ai" : "offline", warnings: [...warnings] });

  const results = loadResults(job);
  const termPool = buildTermPool(analysis.chunks);
  const rng = mulberry32(parseInt(hashText(job.fingerprint).slice(0, 6), 36) || 1);
  const course = guessCourse(job.fileName);
  const outline = analysis.chapters
    .map((c) => c.title)
    .join(" › ")
    .slice(0, 500);
  const contentHashes = Object.fromEntries(analysis.chunks.map((c) => [c.key, hashText(c.text)]));
  const cache = ctx.skipCache
    ? new Map<string, ChunkResult>()
    : cachedChunks(
        analysis.chunks.map((c) => c.key),
        job.id,
        { contentHashes },
      );

  const offlineCache = new Map<string, ChunkResult>();
  const offlineFor = (chunk: Chunk) => {
    if (!offlineCache.has(chunk.key))
      offlineCache.set(chunk.key, offlineChunk(chunk, termPool, rng));
    return offlineCache.get(chunk.key)!;
  };
  /** Each section is saved the moment it is done: a reload loses at most the requests in flight. */
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  const persist = () => {
    const tSave = Date.now();
    saveResults(job.id, results);
    savingMs += Date.now() - tSave;
    if (!syncTimer) {
      syncTimer = setTimeout(() => {
        syncTimer = null;
        void syncJobToServer(job.id, true);
      }, 1500);
    }
  };

  /* ── Progress ── */
  /** Set once the server says no provider can serve us: stop asking, finish offline.
   * Declared before chapterList and snapshot, which read it on their very first call. */
  let aiDown: string | null = null;
  const active = new Map<string, number>();
  const busy = (chunk: Chunk, by: 1 | -1) =>
    active.set(chunk.key, (active.get(chunk.key) ?? 0) + by);
  const has = (chunk: Chunk, field: ChunkField) => results[chunk.key]?.[field] !== undefined;
  const verification = () => {
    const all = analysis.chunks.flatMap((c) => results[c.key]?.questions ?? []);
    const confirmed = all.filter((q) => q.verification === "verified").length;
    const review = all.filter((q) => q.verification === "review").length;
    return { checked: confirmed + review, confirmed, review };
  };
  const chapterList = (): ChapterProgress[] =>
    analysis.chapters.map((ch) => {
      const chunks = analysis.chunks.filter((c) => c.chapterId === ch.id);
      const complete = chunks.every((c) => ALL_FIELDS.every((f) => has(c, f)));
      const someOffline = ai && chunks.some((c) => offlineFieldsOf(results[c.key]).length > 0);
      const someMissing = !chunks.every((c) => ALL_FIELDS.every((f) => has(c, f)));
      return {
        id: ch.id,
        title: ch.title,
        state: chunks.some((c) => active.get(c.key))
          ? "working"
          : complete
            ? someOffline
              ? "fallback"
              : "done"
            : someMissing && (aiDown || job.status === "partial" || job.status === "failed")
              ? "failed"
              : "waiting",
      };
    });
  const snapshot = () => {
    const task = (field: ChunkField): TaskProgress => {
      const done = analysis.chunks.filter((c) => has(c, field)).length;
      const total = analysis.chunks.length;
      return { state: done === total ? "done" : done > 0 ? "running" : "pending", done, total };
    };
    const tasks = { notes: task("notes"), flashcards: task("cards"), exam: task("questions") };
    const chunkStatus: NonNullable<APlusJob["chunkStatus"]> = {};
    for (const c of analysis.chunks) {
      chunkStatus[c.key] = {
        chapterTitle: c.chapterTitle,
        range: c.range,
        notes: has(c, "notes")
          ? "done"
          : active.get(c.key)
            ? "running"
            : aiDown
              ? "failed"
              : "pending",
        flashcards: has(c, "cards")
          ? "done"
          : active.get(c.key)
            ? "running"
            : aiDown
              ? "failed"
              : "pending",
        exam: has(c, "questions")
          ? "done"
          : active.get(c.key)
            ? "running"
            : aiDown
              ? "failed"
              : "pending",
      };
    }
    const done = tasks.notes.done + tasks.flashcards.done + tasks.exam.done;
    const units = new Set(
      analysis.chunks
        .filter((c) => has(c, "notes"))
        .flatMap((c) =>
          [...c.text.matchAll(/^\[(?:Page|Slide|Section)\s+(\d+)\]/gm)].map((m) => m[1]),
        ),
    );
    const stageNow: StageId =
      tasks.notes.state !== "done"
        ? "notes"
        : tasks.flashcards.state !== "done"
          ? "flashcards"
          : tasks.exam.state !== "done"
            ? "exam"
            : "verify";
    const stageMsg =
      stageNow === "notes"
        ? `Generating Smart Notes (${tasks.notes.done}/${tasks.notes.total} sections)`
        : stageNow === "flashcards"
          ? `Generating Flashcards (${tasks.flashcards.done}/${tasks.flashcards.total} sections)`
          : stageNow === "exam"
            ? `Generating Exam Questions (${tasks.exam.done}/${tasks.exam.total} sections)`
            : "Finalizing materials";
    const pct = 20 + Math.round((done / (analysis.chunks.length * 3)) * 70);
    patchJob(job.id, {
      stage: stageNow,
      percent: pct,
      message: stageMsg,
      chunkStatus,
      tasks: {
        notes: tasks.notes.state,
        flashcards: tasks.flashcards.state,
        exam: tasks.exam.state,
      },
      stages: advanceStages(prog.stages, stageNow),
    });
    emit({
      stage: stageNow,
      message: stageMsg,
      percent: pct,
      tasks,
      chapterList: chapterList(),
      verification: verification(),
      sourcePct: Math.round((units.size / Math.max(1, analysis.units.length)) * 100),
      warnings: [...warnings],
    });
  };
  snapshot();

  /* ── Talking to the AI ── */
  let inflight = 0;
  let logged = 0;
  let lastProgressAt = Date.now();
  const limit = createLimit(4, 1, 4);
  // Shared throttle: when the providers are all busy, every worker pauses instead of hammering them.
  let cooldownUntil = 0;
  const throttle = async () => {
    const wait = cooldownUntil - Date.now();
    if (wait > 0) await sleepUnlessAborted(wait + Math.random() * 1500, signal);
  };
  const noteFailure = (message: string) => {
    if (!RATE_LIMITED.test(message)) return;
    limit.throttled();
    const wait = Math.min(60_000, retryAfterMs(message) ?? 12_000);
    cooldownUntil = Math.max(cooldownUntil, Date.now() + wait);
    emit({ message: "The AI provider is busy — pausing briefly before retrying" });
  };
  const log = (line: string) => {
    if (logged++ < 24) patchJob(job.id, {}, line.slice(0, 300));
  };
  const onAiError = (error: unknown, what: string) => {
    const rawMsg = String((error as Error)?.message ?? error ?? "");
    const reason = unavailableReason(rawMsg) || rawMsg.slice(0, 400);
    if (reason) patchJob(job.id, { fallbackReason: reason });
    if (!unavailableReason(rawMsg) || aiDown) return;
    aiDown = reason;
    log(`AI unavailable during ${what}: ${reason}`);
    warnings.push(
      `The AI stopped being available part-way — ${reason} Remaining sections are queued for server retry rather than published as offline questions.`,
    );
    emit({ aiIssue: reason, message: "AI unavailable — queuing remaining work for retry" });
  };

  // The student should never stare at a frozen bar: say so when the provider is slow.
  const heartbeat = setInterval(() => {
    const idle = Date.now() - lastProgressAt;
    if (ai && inflight > 0 && idle > 20_000)
      emit({
        message: `Waiting for the AI provider (${Math.round(idle / 1000)}s) — still working, slow requests are retried automatically`,
      });
  }, 5000);

  /** One AI request for one chunk; throws once its attempts are used up. */
  const callAi = async (
    chunk: Chunk,
    request: Request,
    tries: number,
  ): Promise<Partial<Record<ChunkField, unknown>>> => {
    await throttle();
    const words = countWords(chunk.text);
    const data = { ...creds, chunk, skipCache: Boolean(ctx.skipCache) };
    const cardCount = clamp(Math.round(words / 55), 4, 20);
    const questionCount = clamp(Math.round(words / 70), 5, 16);
    const onOffline = () => {
      emit({
        message:
          "Connection lost — finished sections are saved. Waiting to reconnect so work can continue…",
      });
      log(`Connection paused during ${request} · ${chunk.chapterTitle} — waiting for internet`);
    };
    const onOnline = () => {
      emit({ message: "Back online — continuing where we stopped" });
    };
    const retry = <T>(fn: () => Promise<T>) =>
      withRetry(fn, {
        signal,
        // Browser waits 90s so every server AI budget (<=75s) finishes with a real reply first.
        tries: Math.min(2, tries),
        timeoutMs: CLIENT_AI_TIMEOUT_MS,
        stopIf: (message) => /^AI request failed\b/.test(message),
        onOffline,
        onOnline,
        onFail: (attempt, message) => {
          noteFailure(message);
          log(`AI ${request} · ${chunk.chapterTitle} · attempt ${attempt}: ${message}`);
        },
      });
    const cards = (
      list: Array<{ front: string; back: string; kind?: string; sourceRef?: string }>,
    ) =>
      list.map(
        (c): APlusCardDraft => ({
          front: stripRefs(c.front),
          back: c.back,
          kind: c.kind,
          sourceRef: checkedRef(c.sourceRef, chunk),
          topic: chunk.chapterTitle,
        }),
      );
    const questions = (list: unknown[]) =>
      list.map((q, i) => normaliseQuestion(q, chunk, i)).filter(Boolean);
    const answered = (via: string, isCacheHit?: boolean) => {
      if (isCacheHit) cacheHits++;
      limit.succeeded();
      emit({ provider: via });
    };
    const isFirstNotes = request === "notes" && chunk.key === analysis.chunks[0]?.key;
    inflight++;
    try {
      if (request === "notes") {
        // Stream Chunk 0 tokens over SSE in the browser when live so first text appears <2s.
        if (
          isFirstNotes &&
          !ctx.skipCache &&
          typeof window !== "undefined" &&
          typeof fetch === "function"
        ) {
          try {
            const resp = await withRetry(
              async () => {
                const res = await fetch("/api/aplus-stream", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  signal,
                  body: JSON.stringify({
                    ...creds,
                    chunk,
                    courseTitle: course.title,
                    previousSummary: `Document outline: ${outline}`,
                  }),
                });
                if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
                const reader = res.body.getReader();
                const dec = new TextDecoder();
                let buf = "";
                let streamed = "";
                let streamModel = "";
                let streamProv = "";
                while (true) {
                  const { value, done } = await reader.read();
                  if (done) break;
                  buf += dec.decode(value, { stream: true });
                  const lines = buf.split("\n\n");
                  buf = lines.pop() ?? "";
                  for (const block of lines) {
                    const m = block.match(/^data:\s*(.+)$/m);
                    if (!m) continue;
                    const ev = JSON.parse(m[1]) as {
                      type: string;
                      text?: string;
                      markdown?: string;
                      model?: string;
                      provider?: string;
                      error?: string;
                    };
                    if (ev.type === "error") throw new Error(ev.error || "Stream failed");
                    if (ev.type === "delta" && ev.text) {
                      streamed += ev.text;
                      emit({ streamingPreview: streamed.slice(-1800) });
                    } else if (ev.type === "done") {
                      streamed = ev.markdown || streamed;
                      streamModel = ev.model || "";
                      streamProv = ev.provider || "";
                    }
                  }
                }
                if (streamed.trim().length < 200) throw new Error("Streamed notes too short");
                return {
                  markdown: streamed,
                  via: streamProv && streamModel ? `${streamProv} · ${streamModel}` : "stream",
                  cacheHit: false,
                };
              },
              { signal, tries: 1, timeoutMs: CLIENT_AI_TIMEOUT_MS, onOffline, onOnline },
            );
            answered(resp.via, resp.cacheHit);
            emit({ streamingPreview: null });
            const normalizedStream = normalizeAiMarkdown(resp.markdown);
            const streamIssue = noteMarkdownIssue(normalizedStream);
            if (streamIssue) throw new Error(streamIssue);
            return { notes: cleanNoteRefs(normalizedStream, chunk) };
          } catch {
            emit({ streamingPreview: null });
            // Fall through cleanly to fast structured JSON call (aplusNotesFn)
          }
        }
        const r = await retry(() =>
          aplusNotesFn({
            data: {
              ...data,
              courseTitle: course.title,
              previousSummary: `Document outline: ${outline}`,
            },
          }),
        );
        answered(r.via, r.cacheHit);
        if (r.model) {
          results[chunk.key] = {
            ...(results[chunk.key] ?? { engine: "ai" }),
            cacheMeta: {
              ...(results[chunk.key]?.cacheMeta ?? {}),
              notes: {
                contentHash: r.contentHash,
                promptVersion: r.promptVersion,
                model: r.model,
              },
            },
          };
        }
        return { notes: cleanNoteRefs(normalizeAiMarkdown(r.markdown), chunk) };
      }
      if (request === "flashcards") {
        const r = await retry(() => aplusCardsFn({ data: { ...data, count: cardCount } }));
        answered(r.via, r.cacheHit);
        if (r.fallbackReason) patchJob(job.id, { fallbackReason: r.fallbackReason });
        return { cards: cards(r.cards) };
      }
      if (request === "exam") {
        const r = await retry(() => aplusExamFn({ data: { ...data, count: questionCount } }));
        answered(r.via, r.cacheHit);
        if (r.fallbackReason) patchJob(job.id, { fallbackReason: r.fallbackReason });
        return { questions: questions(r.questions) };
      }
      const r = await retry(() =>
        aplusStudyItemsFn({ data: { ...data, cardCount, questionCount } }),
      );
      answered(r.via, r.cacheHit);
      if (r.fallbackReason) patchJob(job.id, { fallbackReason: r.fallbackReason });
      if (r.model) {
        results[chunk.key] = {
          ...(results[chunk.key] ?? { engine: "ai" }),
          cacheMeta: {
            ...(results[chunk.key]?.cacheMeta ?? {}),
            cards: {
              contentHash: r.contentHash,
              promptVersion: r.promptVersions.flashcards,
              model: r.model,
            },
            questions: {
              contentHash: r.contentHash,
              promptVersion: r.promptVersions.exam,
              model: r.model,
            },
          },
        };
      }
      return { cards: cards(r.cards), questions: questions(r.questions) };
    } finally {
      inflight--;
    }
  };

  /* ── Answer-key check: a second pass answers each AI question blind from the source ── */
  const verifyPendingBatch = async (
    chunk: Chunk,
    batch: APlusQuestion[],
    verifySignal?: AbortSignal,
    verifyThrottle?: () => Promise<void>,
    background = false,
  ): Promise<boolean> => {
    try {
      await verifyThrottle?.();
      const r = await withRetry(
        () =>
          aplusVerifyFn({
            data: {
              ...creds,
              sourceText: chunk.text,
              items: batch.map((q) => ({ id: q.id, question: q.question, options: q.options! })),
            },
          }),
        {
          signal: verifySignal,
          tries: background ? 1 : 2,
          // The server may queue this call for its provider's shared slot before it answers,
          // so the browser waits as long as the other AI calls do.
          timeoutMs: CLIENT_AI_TIMEOUT_MS,
          onFail: (attempt, message) => {
            if (!background) noteFailure(message);
            log(`AI verify · ${chunk.chapterTitle} · attempt ${attempt}: ${message}`);
          },
        },
      );
      limit.succeeded();
      const byId = new Map(r.results.map((x) => [x.id, x]));
      for (const q of batch) {
        const v = byId.get(q.id);
        if (!v) q.verification = "unverified";
        else if (v.supported && !v.ambiguous && v.answerIndex === q.correctIndex) {
          q.verification = "verified";
          delete q.flag;
        } else {
          q.verification = "review";
          q.flag = !v.supported
            ? "The checker could not support it from the lecture."
            : v.ambiguous
              ? "The checker found more than one possible answer."
              : "The checker chose a different answer.";
        }
      }
      persist();
      return true;
    } catch (e) {
      log(
        `AI verify failed · ${chunk.chapterTitle}: ${String((e as Error)?.message ?? e).slice(0, 200)}`,
      );
      return false;
    }
  };

  /** Immediately save completed parts as they arrive; reveal first notes chunk right away (<10s). */
  const saveCompletedPart = () => {
    if (!ai || aiDown) return;
    const chapters = noteChapters(analysis, results);
    if (!chapters.length) return;
    const tSave = Date.now();
    const collectedSoFar = collectMaterials(analysis.chunks, results);
    const cardsSoFar = cleanCards(collectedSoFar.cards).kept;
    const qsSoFar = cleanQuestions(collectedSoFar.questions).kept;
    const allComplete = analysis.chunks.every((c) => ALL_FIELDS.every((f) => has(c, f)));
    const firstNow = firstVisibleMs === null;
    if (firstNow) firstVisibleMs = Date.now() - runStartedAt;
    previewSetId = saveStudySetFromAplus({
      job: { ...job, setId: previewSetId ?? job.setId },
      course,
      analysis,
      generation: sourceOfResults(results, analysis.chunks),
      notesChapters: chapters,
      cards: cardsSoFar,
      questions: qsSoFar,
      preview: !allComplete,
      report: buildReport({
        analysis,
        results,
        cards: cardsSoFar,
        questions: qsSoFar,
        notesChapters: new Set(chapters.map((n) => n.chapterId)),
        removed: { cards: 0, questions: 0 },
        verified: { questions: 0, confirmed: 0, flagged: 0 },
      }),
    });
    savingMs += Date.now() - tSave;
    if (firstNow) {
      patchJob(job.id, { setId: previewSetId }, `First notes visible in ${firstVisibleMs}ms`);
      void syncSetToServer(previewSetId);
      void syncJobToServer(job.id, false);
      emit({
        previewSetId,
        timings: {
          extractionMs,
          aiMs: Date.now() - aiStartedAt,
          savingMs,
          firstVisibleMs,
          totalMs: Date.now() - runStartedAt,
          cacheHits,
        },
      });
      sendBrowserNotification(
        "Smart Notes ready",
        `${course.title}: start reading while remaining sections finish building.`,
      );
    } else if (previewSetId) {
      void syncSetToServer(previewSetId);
    }
  };

  /** Generate one request's worth of a chunk, falling back to the offline engine per field. */
  let fatalError: { code?: string; message: string } | null = null;
  /** Sections a regeneration could not redo, where the earlier AI version was kept. */
  const keptSections = new Set<string>();
  const work = async ({ chunk, request }: { chunk: Chunk; request: Request }) => {
    busy(chunk, 1);
    snapshot();
    const fields = FIELDS[request];
    const values: Partial<Record<ChunkField, unknown>> = {};
    for (const f of fields) values[f] = cache.get(chunk.key)?.[f];
    const missing = () => fields.filter((f) => isEmpty(values[f]));
    if (missing().length && ai && !aiDown && !fatalError) {
      try {
        const asked = missing();
        const got = await callAi(chunk, requestFor(asked), maxAttempts);
        for (const f of asked) values[f] = got[f];
        // A combined answer can be cut off: ask for the missing half on its own.
        const half = missing();
        if (asked.length === 2 && half.length === 1)
          values[half[0]] = (await callAi(chunk, requestFor(half), maxAttempts))[half[0]];
      } catch (e) {
        const fatal = isFatalAuthOrQuota(e);
        if (fatal.fatal) {
          fatalError = { code: fatal.code, message: fatal.message };
          aiDown = fatal.message;
        } else {
          onAiError(e, `${request} · ${chunk.chapterTitle}`);
        }
      }
    }
    if (signal?.aborted || fatalError) return;
    // Validate AI output before saving; regenerate ONLY rejected items (max 2 retries).
    if (ai && !aiDown) {
      const rawCards = (Array.isArray(values.cards) ? values.cards : []) as APlusCardDraft[];
      const rawQs = (Array.isArray(values.questions) ? values.questions : []) as APlusQuestion[];
      if (rawCards.length || rawQs.length) {
        const initial = validateBatch(rawCards, rawQs, { requireSourceRef: true });
        const keptCards = [...initial.validCards];
        const keptQs = [...initial.validQuestions];
        let badCards = initial.rejectedCards;
        let badQs = initial.rejectedQuestions;
        for (let r = 1; r <= 2 && (badCards.length > 0 || badQs.length > 0) && !aiDown; r++) {
          if (badCards.length > 0 && fields.includes("cards")) {
            try {
              const fixed = await aplusRegenerateItemsFn({
                data: {
                  ...creds,
                  chunk,
                  kind: "cards",
                  rejected: badCards.slice(0, 10),
                  retryNumber: r,
                },
              });
              const nextBad: typeof badCards = [];
              for (const rc of fixed.cards) {
                const c: APlusCardDraft = {
                  front: stripRefs(rc.front),
                  back: rc.back,
                  kind: rc.kind,
                  sourceRef: checkedRef(rc.sourceRef, chunk),
                  topic: chunk.chapterTitle,
                };
                const v = validateCard(c, { requireSourceRef: true });
                if (v.ok) keptCards.push(c);
                else nextBad.push({ item: c, reasons: v.reasons });
              }
              badCards = nextBad;
            } catch {
              break;
            }
          }
          if (badQs.length > 0 && fields.includes("questions")) {
            try {
              const fixed = await aplusRegenerateItemsFn({
                data: {
                  ...creds,
                  chunk,
                  kind: "questions",
                  rejected: badQs.slice(0, 10),
                  retryNumber: r,
                },
              });
              const nextBad: typeof badQs = [];
              fixed.questions.forEach((rq, idx) => {
                const norm = normaliseQuestion(rq, chunk, 500 + r * 50 + idx);
                if (!norm) return;
                const v = validateQuestion(norm, { requireSourceRef: true });
                if (v.ok) keptQs.push(norm);
                else nextBad.push({ item: norm, reasons: v.reasons });
              });
              badQs = nextBad;
            } catch {
              break;
            }
          }
        }
        if (fields.includes("cards")) values.cards = keptCards;
        if (fields.includes("questions")) values.questions = keptQs;
      }
    }
    for (const f of fields) {
      let value = values[f];
      let usedOffline = false;
      if (isEmpty(value)) {
        // Never publish offline-built questions/cards as finished content. Only preserve earlier
        // AI-written content (or explicit retryOf preservation).
        const prev = ctx.replacing?.[chunk.key];
        const prevVal = prev?.[f];
        const hasPrev = prevVal !== undefined && !(Array.isArray(prevVal) && prevVal.length === 0);
        const prevWasOffline = offlineFieldsOf(prev).includes(f);
        if (hasPrev && (!prevWasOffline || Boolean(ctx.retryOf))) {
          value = prevVal;
          usedOffline = prevWasOffline;
          if (!usedOffline) keptSections.add(chunk.chapterTitle);
        } else if (f === "notes" && !ai) {
          // Only keep extractive notes fallback internally when needed; never publish offline questions.
          value = offlineFor(chunk).notes;
          usedOffline = true;
        } else {
          continue;
        }
      }
      if (value === undefined) continue;
      // Merge into the latest stored result: requests of one chunk finish in any order.
      results[chunk.key] = mergeChunkResult(results[chunk.key], f, value, usedOffline, ai);
    }
    lastProgressAt = Date.now();
    persist();
    busy(chunk, -1);
    saveCompletedPart();
    snapshot();
  };

  // Prioritize Chunk 0 notes first for fast first-visible UI, then remaining notes & cards/exam concurrently (limit 4).
  const tasks: Array<{ chunk: Chunk; request: Request }> = [];
  for (const chunk of analysis.chunks)
    if (!has(chunk, "notes")) tasks.push({ chunk, request: "notes" });
  for (const chunk of analysis.chunks) {
    const need = (["cards", "questions"] as const).filter((f) => !has(chunk, f));
    if (need.length) tasks.push({ chunk, request: requestFor([...need]) });
  }

  try {
    if (ai) await adaptivePool(tasks, limit, work, signal);
    else await pool(tasks, 4, work, signal);
  } finally {
    clearInterval(heartbeat);
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
  }
  const aiMs = Math.max(0, Date.now() - aiStartedAt - savingMs);
  persist();
  // Assigned inside the worker callback, which TypeScript does not follow.
  const fatal = fatalError as { code?: string; message: string } | null;

  if (ctx.retryOf && !aiReplacedSomething(ctx.replacing ?? {}, results)) {
    const { status, stage, percent, message, tasks, stages } = ctx.retryOf;
    saveResults(job.id, ctx.replacing ?? {});
    patchJob(
      job.id,
      { status, stage, percent, message, tasks, stages, error: undefined },
      "The AI did not answer the retry: nothing changed",
    );
    await syncJobToServer(job.id, true);
    const why = signal?.aborted
      ? "Stopped before the AI answered."
      : (fatal?.message ?? "The AI did not answer with anything usable.");
    // No job id: there is nothing to resume, and "Retry with AI" on the set starts it again.
    return {
      ok: false,
      code: fatal?.code ?? "no-ai",
      error: `${why} Your materials are unchanged.`,
    };
  }

  if (fatal) {
    return failJob(job.id, fatal.message);
  }

  if (signal?.aborted) {
    patchJob(job.id, { status: "cancelled" }, "Cancelled");
    return {
      ok: false,
      error: "Generation was cancelled. You can resume it later.",
      code: "cancelled",
      jobId: job.id,
    };
  }
  if (ai) {
    const fellBack = [
      ...new Set(
        analysis.chunks
          .filter((c) => offlineFieldsOf(results[c.key]).length)
          .map((c) => c.chapterTitle),
      ),
    ];
    if (fellBack.length)
      warnings.push(
        `The AI could not complete some sections (${fellBack.slice(0, 3).join("; ")}${fellBack.length > 3 ? "…" : ""}); those were built by the offline engine. Use "Improve with AI" in the quality report to try again.`,
      );
  }

  if (keptSections.size)
    warnings.push(
      `The AI could not redo some sections (${[...keptSections].slice(0, 3).join("; ")}${keptSections.size > 3 ? "…" : ""}), so the earlier AI version of them was kept.`,
    );

  /* ── Quality control ── */
  emit({ stage: "verify", message: "Cleaning and balancing materials", percent: 90 });
  const ordered = analysis.chunks;
  const collected = collectMaterials(ordered, results);
  const cardClean = cleanCards(collected.cards);
  const all = collected.questions.map((q) => ({
    ...q,
    verification: q.verification ?? ("unverified" as const),
  }));
  const qClean = cleanQuestions(all.filter((q) => q.verification !== "review"));
  const balanced = balanceDifficulty(qClean.kept, rng).map((q) => shuffleQuestion(q, rng));
  // Questions the checker disagreed with are kept apart, for the student to look at — not quizzed.
  const review = all
    .filter((q) => q.verification === "review" && !questionIssue(q))
    .map((q) => shuffleQuestion(q, rng));
  const unverified = ai
    ? balanced.filter((q) => checkable(q) && q.verification === "unverified").length
    : 0;
  const willVerifyAsync = ai && !aiDown && !signal?.aborted && unverified > 0;
  if (unverified && !willVerifyAsync) warnings.push(...verificationWarnings(unverified, 0));
  if (review.length)
    warnings.push(
      `${plural(review.length, "question")} failed the answer-key check and ${review.length === 1 ? "was" : "were"} set aside under "Needs review".`,
    );
  if (qClean.removed)
    warnings.push(`${qClean.removed} weak or duplicate question(s) were removed.`);

  const notesChapters = noteChapters(analysis, results);
  const { confirmed } = verification();
  const report = buildReport({
    analysis,
    results,
    cards: cardClean.kept,
    questions: balanced,
    notesChapters: new Set(notesChapters.map((n) => n.chapterId)),
    removed: { cards: cardClean.removed, questions: qClean.removed },
    verified: {
      questions: confirmed + review.length,
      confirmed,
      flagged: review.length,
      unverified,
    },
    extraWarnings: warnings.filter((w) => !analysis.warnings.includes(w)),
    tokens: ordered.reduce((n, c) => n + estimateTokens(c.text) * 3, 0),
  });
  report.warnings = Array.from(new Set(report.warnings));
  report.ocrPages = info.ocrPages;

  const complete = (field: ChunkField) => analysis.chunks.every((c) => has(c, field));
  const taskStates: Record<APlusTaskKey, APlusTaskState> = {
    notes:
      notesChapters.length === analysis.chapters.length
        ? "done"
        : notesChapters.length
          ? "partial"
          : "failed",
    flashcards: cardClean.kept.length === 0 ? "failed" : complete("cards") ? "done" : "partial",
    exam: balanced.length === 0 ? "failed" : complete("questions") ? "done" : "partial",
  };
  const anyUsable = notesChapters.length > 0 || cardClean.kept.length > 0 || balanced.length > 0;
  const missingAiQuestions =
    balanced.length === 0 || (!ai && !ctx.retryOf) || Boolean(aiDown && !complete("questions"));
  if (!anyUsable || (missingAiQuestions && !ctx.retryOf && !ctx.replacing)) {
    const reason =
      aiDown ||
      issue ||
      getJob(job.id)?.fallbackReason ||
      "All AI providers were unavailable — queued for automatic retry on the server.";
    const nextRetryAt = new Date(Date.now() + 2 * 60_000).toISOString();
    patchJob(
      job.id,
      {
        status: "queued",
        stage: "queued",
        percent: 25,
        message: "Queued for automatic AI retry — no offline questions published.",
        error: reason.slice(0, 1000),
        fallbackReason: reason.slice(0, 800),
        retryCount: 0,
        nextRetryAt,
        tasks: taskStates,
      },
      `Queued for server retry: ${reason.slice(0, 200)}`,
    );
    await syncJobToServer(job.id, true);
    emit({
      stage: "save",
      aiIssue: reason,
      message: "All AI providers failed — queued for automatic retry on the server.",
      warnings: [...report.warnings, "Queued for automatic AI retry."],
    });
    return {
      ok: false,
      queued: true,
      code: "queued",
      error: `All AI providers are unavailable right now (${reason}). Your document is saved and queued for automatic retry.`,
      jobId: job.id,
    };
  }

  /* ── Save ── */
  emit({ stage: "save", message: "Saving study set and progress to your account", percent: 95 });
  const tFinalSave = Date.now();
  const generation = sourceOfResults(results, analysis.chunks);
  const timings: PipelineTimings = {
    extractionMs,
    aiMs,
    savingMs: savingMs + (Date.now() - tFinalSave),
    firstVisibleMs,
    totalMs: Date.now() - runStartedAt,
    cacheHits,
  };
  report.timings = timings;
  const setId = saveStudySetFromAplus({
    job: { ...job, setId: previewSetId ?? job.setId },
    course,
    analysis,
    generation,
    notesChapters,
    cards: cardClean.kept,
    questions: [...balanced, ...review],
    report,
  });
  const partial = Object.values(taskStates).some((s) => s !== "done");
  const doneStages = advanceStages(prog.stages, "done", {
    notes: taskStates.notes === "failed" ? "failed" : "done",
    flashcards: taskStates.flashcards === "failed" ? "failed" : "done",
    exam: taskStates.exam === "failed" ? "failed" : "done",
    done: "done",
  });
  timings.savingMs += Date.now() - tFinalSave;
  timings.totalMs = Date.now() - runStartedAt;
  patchJob(
    job.id,
    {
      status: partial ? "partial" : "done",
      stage: "done",
      percent: 100,
      message: partial ? "Completed with partial gaps" : "Generation complete",
      tasks: taskStates,
      stages: doneStages,
      setId,
      generation: generation ?? undefined,
      timings,
    },
    `[aplus-timing] extract=${timings.extractionMs}ms firstVisible=${timings.firstVisibleMs ?? "null"}ms ai=${timings.aiMs}ms save=${timings.savingMs}ms total=${timings.totalMs}ms coverage=${report.sourcePct}% cacheHits=${cacheHits}`,
  );
  await syncSetToServer(setId);
  await syncJobToServer(job.id, true);
  if (typeof window !== "undefined") {
    void aplusLogTimingFn({
      data: {
        jobId: job.id,
        fileName: job.fileName,
        extractionMs: timings.extractionMs,
        aiMs: timings.aiMs,
        savingMs: timings.savingMs,
        firstVisibleMs: timings.firstVisibleMs,
        totalMs: timings.totalMs,
        chunks: analysis.chunks.length,
        pageCoveragePct: report.sourcePct,
        cacheHits,
      },
    }).catch(() => {});
  }

  // Asynchronous background verification: never blocks generation completion or student UI.
  // Once finished, update only {verification, flag} so shuffled options stay intact, remove
  // newly-flagged items from quizzes, and rewrite report.warnings accurately.
  if (willVerifyAsync) {
    void (async () => {
      try {
        const pendingBatches: Array<{ chunk: Chunk; batch: APlusQuestion[] }> = [];
        for (const chunk of analysis.chunks) {
          const result = results[chunk.key];
          if (!result?.questions || offlineFieldsOf(result).includes("questions")) continue;
          const todo = result.questions.filter(
            (q) => checkable(q) && q.verification !== "verified" && q.verification !== "review",
          );
          for (let i = 0; i < todo.length; i += VERIFY_BATCH_SIZE) {
            pendingBatches.push({ chunk, batch: todo.slice(i, i + VERIFY_BATCH_SIZE) });
          }
        }
        const retryQueue: typeof pendingBatches = [];
        await pool(pendingBatches, 2, async (item) => {
          if (!(await verifyPendingBatch(item.chunk, item.batch, undefined, undefined, true))) {
            retryQueue.push(item);
          }
        });
        if (retryQueue.length > 0) {
          // Single bounded pause before one retry pass (avoids cascading 12s sleeps per batch).
          await sleepUnlessAborted(4_000);
          await pool(retryQueue, 2, async (item) => {
            await verifyPendingBatch(item.chunk, item.batch, undefined, undefined, true);
          });
        }
        const verifiedById = new Map<string, Pick<APlusQuestion, "verification" | "flag">>();
        for (const chunk of analysis.chunks) {
          for (const q of results[chunk.key]?.questions ?? []) {
            if (q.verification === "verified" || q.verification === "review") {
              verifiedById.set(q.id, { verification: q.verification, flag: q.flag });
            } else if (checkable(q)) {
              verifiedById.set(q.id, { verification: "unverified" });
            }
          }
        }
        const nextReport = applyVerificationToStudySet({
          setId,
          jobId: job.id,
          results,
          verifiedById,
        });
        if (nextReport) {
          ctx.onVerificationUpdate?.(setId, nextReport);
          emit({ verification: verification(), warnings: nextReport.warnings });
        }
        await syncSetToServer(setId);
        await syncJobToServer(job.id, true);
      } catch {
        // Non-fatal background verification.
      }
    })();
  }

  emit({
    stage: "done",
    stages: doneStages,
    message: "Your A+ materials are ready",
    percent: 100,
    timings,
    warnings: report.warnings,
  });
  sendBrowserNotification(
    "A+ materials ready",
    `${course.title}: notes, flashcards and exam are ready.`,
  );
  return { ok: true, setId, jobId: job.id, partial, report };
}

function noteChapters(
  analysis: AnalysisResult,
  results: Record<string, ChunkResult>,
): APlusNoteChapter[] {
  return analysis.chapters.flatMap((ch) => {
    const inChapter = analysis.chunks.filter((c) => c.chapterId === ch.id);
    const parts = inChapter
      .map((c) => results[c.key]?.notes)
      .filter(Boolean)
      .map((md) => normalizeAiMarkdown(md as string));
    if (!parts.length) return [];
    // The "offline" flag on a chapter's notes is about its notes, not its flashcards or questions.
    const offline = inChapter.some((c) => offlineFieldsOf(results[c.key]).includes("notes"));
    return [
      {
        chapterId: ch.id,
        title: ch.title,
        range: ch.range,
        markdown: parts.join("\n\n"),
        engine: offline ? "offline" : "ai",
      } as APlusNoteChapter,
    ];
  });
}

function failJob(
  jobId: string,
  error: string,
  tasks?: Record<APlusTaskKey, APlusTaskState>,
): EngineResult {
  patchJob(jobId, { status: "failed", error, ...(tasks ? { tasks } : {}) }, error);
  void syncJobToServer(jobId, false);
  return { ok: false, error, jobId };
}

/* ── Persist into the study-set model ──────────────────────── */

function saveStudySetFromAplus(p: {
  job: APlusJob;
  course: { title: string; code: string };
  analysis: AnalysisResult;
  notesChapters: APlusNoteChapter[];
  cards: APlusCardDraft[];
  questions: APlusQuestion[];
  report: APlusReport;
  generation: JobSource | null;
  /** Notes only, saved early; flashcards and exam follow. */
  preview?: boolean;
}): string {
  const { job, course, analysis, notesChapters, cards, questions, report, preview } = p;
  const now = Date.now();
  const quizzed = questions.filter((q) => q.verification !== "review");
  const mc = quizzed.filter(
    (q) => (q.type === "mcq" || q.type === "scenario" || q.type === "true-false") && q.options,
  );
  const quizzes: StudySetQuizQuestion[] = mc.map((q) => ({
    id: q.id,
    question: q.question,
    options: q.options!,
    correctIndex: q.correctIndex!,
    explanation: q.explanation,
    topic: q.chapterTitle,
    difficulty: q.difficulty,
    questionType:
      q.type === "true-false"
        ? "true-false"
        : q.type === "scenario"
          ? "scenario-based"
          : "multiple-choice",
    sourceReference: q.sourceRef,
    offline: Boolean(q.offline),
  }));
  const writtenTests: StudySetWrittenQuestion[] = quizzed
    .filter((q) => q.type === "short-answer" || q.type === "calculation")
    .map((q) => ({
      id: q.id,
      prompt: q.question,
      modelAnswer: q.answer,
      keyRubricPoints: q.answer
        .split(/(?<=[.;])\s+/)
        .filter((s) => s.length > 8)
        .slice(0, 5),
      topic: q.chapterTitle,
      offline: Boolean(q.offline),
    }));
  const fillBlanks: StudySetFillBlank[] = quizzed
    .filter((q) => q.type === "fill-blank")
    .map((q) => ({
      id: q.id,
      sentenceWithBlank: q.question.replace(/_{3,}|\[\s*\]|\[blank\]/i, `[${q.answer}]`),
      blankAnswer: q.answer,
      acceptedAlternatives: q.acceptable,
      explanation: q.explanation,
      topic: q.chapterTitle,
      offline: Boolean(q.offline),
    }));
  // When a set is regenerated or improved, keep IDs and student progress ONLY for unchanged items.
  const existing = job.setId ? getStudySetById(job.setId) : undefined;
  const previousCards = new Map(
    existing?.flashcards
      .filter((f) => f.id.startsWith("fc-ap-"))
      .map((f) => [stableItemSignature({ front: f.front, back: f.back }), f]),
  );
  const previousQuizzes = new Map(
    existing?.quizzes.map((qz) => [
      stableItemSignature({ question: qz.question, options: qz.options }),
      qz.id,
    ]),
  );
  const previousWritten = new Map(
    existing?.writtenTests.map((w) => [
      stableItemSignature({ prompt: w.prompt, modelAnswer: w.modelAnswer }),
      w.id,
    ]),
  );
  const previousBlanks = new Map(
    existing?.fillBlanks.map((b) => [
      stableItemSignature({
        sentenceWithBlank: b.sentenceWithBlank,
        blankAnswer: b.blankAnswer,
      }),
      b.id,
    ]),
  );
  const flashcards: StudySetFlashcard[] = cards.map((c, i) => {
    const old = previousCards.get(stableItemSignature({ front: c.front, back: c.back }));
    return {
      id: old?.id ?? `fc-ap-${now.toString(36)}-${i}`,
      front: c.front,
      back: c.back,
      topic: c.topic,
      mastery: old?.mastery ?? "unfamiliar",
      reviewCount: old?.reviewCount ?? 0,
      lastReviewedAt: old?.lastReviewedAt,
      starred: old?.starred ?? false,
      sourceGrounding: "source",
      offline: Boolean(c.offline),
    };
  });
  for (const qz of quizzes) {
    const oldId = previousQuizzes.get(
      stableItemSignature({ question: qz.question, options: qz.options }),
    );
    if (oldId) qz.id = oldId;
  }
  for (const w of writtenTests) {
    const oldId = previousWritten.get(
      stableItemSignature({ prompt: w.prompt, modelAnswer: w.modelAnswer }),
    );
    if (oldId) w.id = oldId;
  }
  for (const b of fillBlanks) {
    const oldId = previousBlanks.get(
      stableItemSignature({
        sentenceWithBlank: b.sentenceWithBlank,
        blankAnswer: b.blankAnswer,
      }),
    );
    if (oldId) b.id = oldId;
  }

  const defs = notesChapters.flatMap((n) => parseDefinitions(n.markdown)).slice(0, 60);
  const firstNotes = notesChapters[0]?.markdown ?? "";
  const summary =
    firstNotes
      .split("\n")
      .filter((l) => l.trim() && !/^[#|>*-]/.test(l.trim()))
      .slice(0, 3)
      .join(" ")
      .slice(0, 500) || `Complete A+ materials generated from ${job.fileName}.`;

  const notesRef = putBlob({ chapters: notesChapters });
  const examRef = putBlob({ questions });
  const meta: APlusMeta = {
    version: 1,
    jobId: job.id,
    documentId: job.documentId,
    fingerprint: job.fingerprint,
    fileName: job.fileName,
    chapters: analysis.chapters,
    notesRef,
    examRef,
    report,
    chapterSources: p.generation?.chapters,
    generatedAt: new Date().toISOString(),
    ...(preview ? { preview: true } : {}),
  };

  const ext = job.fileName.split(".").pop()?.toLowerCase();
  const sourceType =
    ext === "pdf"
      ? "pdf"
      : ext === "ppt" || ext === "pptx"
        ? "ppt"
        : ext === "txt" || ext === "md"
          ? "txt"
          : "doc";
  const rawDocText = loadText(job);
  const chapterCount = `${analysis.chapters.length} chapter${analysis.chapters.length === 1 ? "" : "s"}`;
  const data = {
    title: course.title,
    subject: "General",
    courseCode: course.code,
    description: preview
      ? `A+ notes from ${job.fileName} (${chapterCount}). Flashcards and exam are still being built.`
      : `A+ materials from ${job.fileName}: ${chapterCount}, ${flashcards.length} flashcards, ${quizzed.length} exam questions.`,
    folderId: job.folderId,
    sources: [
      {
        id: `src-${job.id}`,
        title: job.fileName,
        type: sourceType as StudySet["sources"][number]["type"],
        filename: job.fileName,
        sizeBytes: job.fileSize,
        contentSnippet: summary.slice(0, 220),
        fullText: rawDocText ? rawDocText.slice(0, 48_000) : undefined,
        uploadedAt: new Date().toISOString(),
      },
    ],
    // A rebuild replaces what came from the document; cards and questions added since are kept.
    flashcards: keepOwnItems(existing?.flashcards, flashcards, "fc-ap-"),
    quizzes: keepOwnItems(existing?.quizzes, quizzes, "q-"),
    writtenTests: keepOwnItems(existing?.writtenTests, writtenTests, "q-"),
    fillBlanks: keepOwnItems(existing?.fillBlanks, fillBlanks, "q-"),
    notes: {
      summary,
      learningObjectives: [],
      keyConcepts: defs.map((d) => ({
        concept: d.term,
        definition: d.definition,
        explanation: d.definition,
      })),
      definitions: defs.map((d) => ({ term: d.term, definition: d.definition })),
      formulasAndRules: [],
      studyTips: [],
    } as unknown as StudySet["notes"],
    podcast: {
      title: course.title,
      hosts: ["Alex (Tutor)", "Jordan (Student)"],
      durationEstimate: "",
      dialogue: [],
    } as StudySet["podcast"],
  };

  if (existing) {
    const stale = existing.aplus?.preview ? existing.aplus : undefined;
    updateStudySet(existing.id, { ...data, aplus: meta } as Partial<StudySet>);
    // Only the early save's own copies are certainly unshared (a duplicated set may hold others).
    dropBlob(stale?.notesRef);
    dropBlob(stale?.examRef);
    return existing.id;
  }
  const created = createStudySet(data as Parameters<typeof createStudySet>[0]);
  updateStudySet(created.id, { aplus: meta });
  return created.id;
}
