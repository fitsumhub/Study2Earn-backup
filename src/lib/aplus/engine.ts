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
  type PipelineStageId,
  type PipelineStageMap,
} from "./types";
import {
  balanceDifficulty,
  buildReport,
  checkedRef,
  cleanCards,
  cleanNoteRefs,
  cleanQuestions,
  collectMaterials,
  keepOwnItems,
  mulberry32,
  normaliseQuestion,
  questionIssue,
  shuffleQuestion,
  stableItemSignature,
  stripRefs,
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
  state: "waiting" | "working" | "done" | "fallback";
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
}

export type EngineResult =
  | { ok: true; setId: string; jobId: string; partial: boolean; report: APlusReport }
  | { ok: false; duplicateOf: { setId: string; fileName: string } }
  | { ok: false; error: string; code?: string; jobId?: string; queued?: boolean };

interface RunBase {
  creds: EngineCreds;
  onProgress?: (p: EngineProgress) => void;
  signal?: AbortSignal;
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
  const analysed = analyzeDocument(combinedText);
  const info: APlusDocInfo = {
    unitKind: totalUnits ? unitKind : "section",
    units: totalUnits || analysed.units.length,
    ocrPages: totalOcr,
    language: analysed.language,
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
  });
}

/** The account's copy of a job, for running it again where this browser lacks it. */
async function serverJobCopy(jobId: string): Promise<ServerJobCopy | null> {
  const detail = await getAiStudyJobDetailFn({ data: { jobId } });
  return detail.ok ? (detail.data as unknown as ServerJobCopy) : null;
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

const checkable = (q: APlusQuestion) =>
  (q.type === "mcq" || q.type === "scenario" || q.type === "true-false") &&
  !!q.options &&
  q.correctIndex !== undefined;

async function generateRun(ctx: GenerateCtx): Promise<EngineResult> {
  const { job, text, creds, prog, signal, emit } = ctx;
  const analysis: AnalysisResult = analyzeDocument(text);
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

  let ai = false;
  let issue: string | null = null;
  let maxAttempts = 3;
  try {
    const status = await aplusStatusFn({ data: creds });
    if (status && status.authenticated === false) {
      return failJob(job.id, "Please sign in to generate study materials.");
    }
    ai = status.aiAvailable;
    issue = status.reason ?? null;
    maxAttempts = status.maxAttempts;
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
  const cache = cachedChunks(
    analysis.chunks.map((c) => c.key),
    job.id,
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
    saveResults(job.id, results);
    if (!syncTimer) {
      syncTimer = setTimeout(() => {
        syncTimer = null;
        void syncJobToServer(job.id, true);
      }, 3000);
    }
  };

  /* ── Progress ── */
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
      const fellBack = ai && chunks.some((c) => offlineFieldsOf(results[c.key]).length);
      return {
        id: ch.id,
        title: ch.title,
        state: chunks.some((c) => active.get(c.key))
          ? "working"
          : complete
            ? fellBack
              ? "fallback"
              : "done"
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
            : "Preparing validation check";
    const pct = 20 + Math.round((done / (analysis.chunks.length * 3)) * 62);
    patchJob(job.id, {
      stage: stageNow,
      percent: pct,
      message: stageMsg,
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
  /** Set once the server says no provider can serve us: stop asking, finish offline. */
  let aiDown: string | null = null;
  const limit = createLimit(5, 2, 6);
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
    const data = { ...creds, chunk };
    const cardCount = clamp(Math.round(words / 55), 4, 20);
    const questionCount = clamp(Math.round(words / 70), 5, 16);
    const retry = <T>(fn: () => Promise<T>) =>
      withRetry(fn, {
        signal,
        // Server completeJson already walks fallback models/samples within TOTAL_BUDGET_MS.
        tries: Math.min(2, tries),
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
    const answered = (via: string) => {
      limit.succeeded();
      emit({ provider: via });
    };
    inflight++;
    try {
      if (request === "notes") {
        const r = await retry(() =>
          aplusNotesFn({
            data: {
              ...data,
              courseTitle: course.title,
              previousSummary: `Document outline: ${outline}`,
            },
          }),
        );
        answered(r.via);
        return { notes: cleanNoteRefs(r.markdown, chunk) };
      }
      if (request === "flashcards") {
        const r = await retry(() => aplusCardsFn({ data: { ...data, count: cardCount } }));
        answered(r.via);
        if (r.fallbackReason) patchJob(job.id, { fallbackReason: r.fallbackReason });
        return { cards: cards(r.cards) };
      }
      if (request === "exam") {
        const r = await retry(() => aplusExamFn({ data: { ...data, count: questionCount } }));
        answered(r.via);
        if (r.fallbackReason) patchJob(job.id, { fallbackReason: r.fallbackReason });
        return { questions: questions(r.questions) };
      }
      const r = await retry(() =>
        aplusStudyItemsFn({ data: { ...data, cardCount, questionCount } }),
      );
      answered(r.via);
      if (r.fallbackReason) patchJob(job.id, { fallbackReason: r.fallbackReason });
      return { cards: cards(r.cards), questions: questions(r.questions) };
    } finally {
      inflight--;
    }
  };

  /* ── Answer-key check: a second pass answers each AI question blind from the source ── */
  /** Batches whose check the provider could not complete (after retries). */
  let pendingChecks: Array<{ chunk: Chunk; batch: APlusQuestion[] }> = [];
  const checkBatch = async (chunk: Chunk, batch: APlusQuestion[]): Promise<boolean> => {
    try {
      await throttle();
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
          signal,
          tries: 2,
          onFail: (attempt, message) => {
            noteFailure(message);
            log(`AI verify · ${chunk.chapterTitle} · attempt ${attempt}: ${message}`);
          },
        },
      );
      limit.succeeded();
      const byId = new Map(r.results.map((x) => [x.id, x]));
      for (const q of batch) {
        const v = byId.get(q.id);
        if (!v) q.verification = "unverified";
        else if (v.supported && !v.ambiguous && v.answerIndex === q.correctIndex)
          q.verification = "verified";
        else {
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
      onAiError(e, "answer-key check");
      return false;
    }
  };
  const verifyChunk = async (chunk: Chunk) => {
    const result = results[chunk.key];
    // The offline engine's questions are not checked: they are flagged as offline-built anyway.
    if (!ai || !result?.questions || offlineFieldsOf(result).includes("questions")) return;
    const todo = result.questions.filter(
      (q) => checkable(q) && q.verification !== "verified" && q.verification !== "review",
    );
    for (let i = 0; i < todo.length; i += 20) {
      const batch = todo.slice(i, i + 20);
      if (aiDown || !(await checkBatch(chunk, batch))) pendingChecks.push({ chunk, batch });
    }
  };

  /** Once every chunk has notes, save them so the student can start reading. */
  const offerNotes = () => {
    if (previewSetId || !ai || aiDown) return;
    if (!analysis.chunks.every((c) => has(c, "notes"))) return;
    if (analysis.chunks.every((c) => has(c, "cards") && has(c, "questions"))) return;
    const chapters = noteChapters(analysis, results);
    previewSetId = saveStudySetFromAplus({
      job,
      course,
      analysis,
      generation: sourceOfResults(results, analysis.chunks),
      notesChapters: chapters,
      cards: [],
      questions: [],
      preview: true,
      report: buildReport({
        analysis,
        results,
        cards: [],
        questions: [],
        notesChapters: new Set(chapters.map((n) => n.chapterId)),
        removed: { cards: 0, questions: 0 },
        verified: { questions: 0, confirmed: 0, flagged: 0 },
      }),
    });
    patchJob(job.id, { setId: previewSetId }, "Notes ready to read");
    void syncSetToServer(previewSetId);
    void syncJobToServer(job.id, false);
    emit({ previewSetId });
    sendBrowserNotification(
      "Smart Notes ready",
      `${course.title}: read the notes while the flashcards and exam are built.`,
    );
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
    if (fields.includes("questions")) await verifyChunk(chunk);
    busy(chunk, -1);
    offerNotes();
    snapshot();
  };

  // Notes for every chunk first (the thing students read first), then flashcards with questions.
  const tasks: Array<{ chunk: Chunk; request: Request }> = [];
  for (const chunk of analysis.chunks)
    if (!has(chunk, "notes")) tasks.push({ chunk, request: "notes" });
  for (const chunk of analysis.chunks) {
    const need = (["cards", "questions"] as const).filter((f) => !has(chunk, f));
    if (need.length) tasks.push({ chunk, request: requestFor([...need]) });
  }

  try {
    if (ai) await adaptivePool(tasks, limit, work, signal);
    else await pool(tasks, 6, work, signal);

    /*
     * Provider hiccups (503/429) are usually gone a minute later. Rather than leave the student with
     * sections built by the offline fallback, wait a little and retry just those, replacing a section
     * only when the AI really delivers. Bounded, and abandoned early if the provider is plainly down.
     */
    const deadline = Date.now() + 5 * 60_000;
    for (let round = 1; round <= 2 && ai && !aiDown && !signal?.aborted; round++) {
      const todo = analysis.chunks.flatMap((chunk) => {
        const offline = offlineFieldsOf(results[chunk.key]);
        const study = offline.filter((f) => f !== "notes");
        return [
          ...(offline.includes("notes") ? [{ chunk, request: "notes" as Request }] : []),
          ...(study.length ? [{ chunk, request: requestFor(study) }] : []),
        ];
      });
      if (!todo.length || Date.now() > deadline) break;
      emit({
        message: `The AI provider was busy — retrying ${plural(todo.length, "section")} (attempt ${round} of 2)`,
      });
      // Quota windows are about a minute long: wait long enough for one to reopen.
      await sleepUnlessAborted(
        round === 1 ? clamp(cooldownUntil - Date.now(), 10_000, 30_000) : 45_000,
        signal,
      );
      let recovered = 0;
      let misses = 0;
      await pool(
        todo,
        2,
        async ({ chunk, request }) => {
          if (aiDown || signal?.aborted || Date.now() > deadline) return;
          if (recovered === 0 && misses >= 4) return; // plainly still down: stop wasting time
          try {
            const got = await callAi(chunk, request, 2);
            const fields = FIELDS[request].filter((f) => !isEmpty(got[f]));
            if (!fields.length) {
              misses++;
              return;
            }
            for (const f of fields)
              results[chunk.key] = mergeChunkResult(results[chunk.key], f, got[f], false, ai);
            recovered++;
            lastProgressAt = Date.now();
            persist();
            if (fields.includes("questions")) await verifyChunk(chunk);
            emit({
              message: `Retrying with the AI provider — ${recovered} of ${plural(todo.length, "section")} recovered`,
              chapterList: chapterList(),
              verification: verification(),
            });
          } catch (e) {
            onAiError(e, "retry");
            misses++; // stays offline-built (flagged) and is offered under "Improve with AI"
          }
        },
        signal,
      );
      if (recovered === 0) break;
    }

    /* ── Check answer keys that are still unchecked (reused or resumed sections) ── */
    if (!signal?.aborted) {
      emit({ stage: "verify", message: "Verifying academic quality", percent: 84 });
      pendingChecks = [];
      await pool(analysis.chunks, 3, verifyChunk, signal);
      // Same idea as the generation recovery: a busy provider is usually fine a few seconds later.
      for (
        let round = 1;
        round <= 2 && pendingChecks.length && !aiDown && !signal?.aborted;
        round++
      ) {
        emit({
          message: `Retrying the answer-key check for ${plural(pendingChecks.length, "batch")} (attempt ${round} of 2)`,
        });
        await sleepUnlessAborted(round === 1 ? 20_000 : 45_000, signal);
        const todo = pendingChecks;
        pendingChecks = [];
        await pool(
          todo,
          2,
          async (p) => {
            if (aiDown || signal?.aborted || !(await checkBatch(p.chunk, p.batch)))
              pendingChecks.push(p);
          },
          signal,
        );
        if (pendingChecks.length === todo.length) break; // nothing got through: still down
      }
    }
  } finally {
    clearInterval(heartbeat);
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
  }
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
  if (unverified)
    warnings.push(
      `${plural(unverified, "question")} could not be independently verified and ${unverified === 1 ? "is" : "are"} marked "not verified".`,
    );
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
  const generation = sourceOfResults(results, analysis.chunks);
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
    },
    partial ? "Finished with gaps" : "Finished",
  );
  await syncSetToServer(setId);
  await syncJobToServer(job.id, true);

  emit({
    stage: "done",
    stages: doneStages,
    message: "Your A+ materials are ready",
    percent: 100,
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
    const parts = inChapter.map((c) => results[c.key]?.notes).filter(Boolean) as string[];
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
