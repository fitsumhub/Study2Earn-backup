/**
 * Generation job records — status tracking, resumability, duplicate-upload
 * detection and chunk-level caching. Heavy data lives in blobs.
 */
import { dropBlob, getBlob, putBlob } from "./blob";
import { CHUNK_FIELDS, dropOfflineFields } from "./concurrency";
import type { JobSource } from "./source";
import { scopedKey } from "../user-scope";
import {
  PIPELINE_STAGES,
  type APlusTaskKey,
  type APlusTaskState,
  type ChunkField,
  type ChunkResult,
  type PipelineStageId,
  type PipelineStageMap,
  type PipelineStageState,
  type PipelineTimings,
} from "./types";

const KEY_BASE = "study2earn-aplus-jobs-v1";
const KEY = () => scopedKey(KEY_BASE);
const EVENT = "study2earn-aplus-jobs-change";

export type JobStatus = "running" | "queued" | "done" | "partial" | "failed" | "cancelled";

export function defaultStageMap(): PipelineStageMap {
  return PIPELINE_STAGES.reduce((acc, s) => {
    acc[s.id] = "pending";
    return acc;
  }, {} as PipelineStageMap);
}

export interface APlusJob {
  id: string;
  fingerprint: string;
  fileName: string;
  fileSize: number;
  createdAt: number;
  updatedAt: number;
  status: JobStatus;
  stage: PipelineStageId | string;
  percent?: number;
  message?: string;
  tasks: Record<APlusTaskKey, APlusTaskState>;
  stages?: Partial<Record<PipelineStageId, PipelineStageState>>;
  documentId?: string;
  textRef: string;
  resultsRef: string | null;
  setId?: string;
  error?: string;
  fallbackReason?: string | null;
  retryCount?: number;
  nextRetryAt?: string | null;
  folderId?: string;
  logs: Array<{ t: number; msg: string }>;
  /** What extraction found, shown on the progress screen (also after a resume). */
  info?: APlusDocInfo;
  /** Which engine wrote each chapter, recorded when the materials are saved. */
  generation?: JobSource;
  /** Per-chunk part states so individual failed sections can be retried independently. */
  chunkStatus?: Record<
    string,
    { chapterTitle: string; range: string } & Partial<Record<APlusTaskKey, APlusTaskState>>
  >;
  /** Pipeline stage timings logged during generation. */
  timings?: PipelineTimings;
}

export interface APlusDocInfo {
  unitKind: "page" | "slide" | "section";
  units: number;
  ocrPages: number;
  language: "en" | "am";
  plan?: 1 | 2;
}

function read(): Record<string, APlusJob> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY()) ?? "{}");
  } catch {
    return {};
  }
}

function write(all: Record<string, APlusJob>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY(), JSON.stringify(all));
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeJobs(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function listJobs(): APlusJob[] {
  return Object.values(read()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getJob(id: string): APlusJob | undefined {
  return read()[id];
}

export function createJob(p: {
  id?: string;
  fingerprint: string;
  fileName: string;
  fileSize: number;
  text: string;
  folderId?: string;
  documentId?: string;
  info?: APlusDocInfo;
}): APlusJob {
  const job: APlusJob = {
    id: p.id ?? `aj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    fingerprint: p.fingerprint,
    fileName: p.fileName,
    fileSize: p.fileSize,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    status: "running",
    stage: "upload",
    percent: 5,
    message: "Document stored — preparing analysis",
    tasks: { notes: "pending", flashcards: "pending", exam: "pending" },
    stages: {
      ...defaultStageMap(),
      upload: "done",
      validate: "done",
      extract: "done",
    },
    documentId: p.documentId,
    textRef: putBlob(p.text, null, "job"),
    resultsRef: null,
    folderId: p.folderId,
    info: p.info,
    logs: [],
  };
  const all = read();
  all[job.id] = job;
  write(all);
  return job;
}

export function patchJob(id: string, patch: Partial<APlusJob>, log?: string) {
  const all = read();
  const j = all[id];
  if (!j) return;
  all[id] = {
    ...j,
    ...patch,
    updatedAt: Date.now(),
    logs: log ? [...j.logs.slice(-40), { t: Date.now(), msg: log }] : (patch.logs ?? j.logs),
  };
  write(all);
}

export function loadResults(job: APlusJob): Record<string, ChunkResult> {
  return getBlob<Record<string, ChunkResult>>(job.resultsRef) ?? {};
}

export function saveResults(id: string, results: Record<string, ChunkResult>) {
  const j = getJob(id);
  if (!j) return;
  const ref = putBlob(results, j.resultsRef, "job");
  patchJob(id, { resultsRef: ref });
}

export function loadText(job: APlusJob): string | null {
  return getBlob<string>(job.textRef);
}

/** A finished job for the same document whose study set still exists. */
export function findDuplicate(
  fingerprint: string,
  setExists: (setId: string) => boolean,
): APlusJob | undefined {
  return listJobs().find(
    (j) =>
      j.fingerprint === fingerprint &&
      j.setId &&
      (j.status === "done" || j.status === "partial") &&
      setExists(j.setId),
  );
}

/** The newest unfinished job for the same document, so a re-upload continues it. */
export function findUnfinished(fingerprint: string): APlusJob | undefined {
  return listJobs().find(
    (j) => j.fingerprint === fingerprint && j.status !== "done" && j.status !== "partial",
  );
}

/**
 * Reuse what the AI wrote for identical text in any earlier job — field by field, so a chunk whose
 * notes were AI-written but whose questions fell back to the offline engine still contributes its notes.
 * Each earlier job's results are read once, however many chunks are looked up.
 */
export function cachedChunks(
  keys: string[],
  excludeJob?: string,
  filter?: {
    contentHashes?: Record<string, string>;
    promptVersions?: Partial<Record<ChunkField, number>>;
    model?: string;
  },
): Map<string, ChunkResult> {
  const found = new Map<string, ChunkResult>();
  for (const j of listJobs()) {
    if (j.id === excludeJob || !j.resultsRef) continue;
    const results = loadResults(j);
    for (const key of keys) {
      const hit = results[key];
      const have = found.get(key);
      if (!hit || (have && CHUNK_FIELDS.every((f) => have[f] !== undefined))) continue;
      const ai = dropOfflineFields(hit).result;
      if (!ai) continue;
      if (filter && (filter.promptVersions || filter.model || filter.contentHashes)) {
        const filtered: ChunkResult = { engine: "ai", cacheMeta: ai.cacheMeta };
        for (const f of CHUNK_FIELDS) {
          if (ai[f] === undefined) continue;
          const meta = ai.cacheMeta?.[f];
          if (
            filter.contentHashes?.[key] &&
            meta?.contentHash &&
            meta.contentHash !== filter.contentHashes[key]
          )
            continue;
          if (
            filter.promptVersions?.[f] !== undefined &&
            meta?.promptVersion !== undefined &&
            meta.promptVersion !== filter.promptVersions[f]
          )
            continue;
          if (filter.model && meta?.model && meta.model !== filter.model) continue;
          Object.assign(filtered, { [f]: ai[f] });
        }
        if (CHUNK_FIELDS.some((f) => filtered[f] !== undefined)) {
          found.set(key, { ...filtered, ...have, engine: "ai" });
        }
        continue;
      }
      found.set(key, { ...ai, ...have, engine: "ai" });
    }
  }
  return found;
}

export function findJobBySetId(setId: string): APlusJob | undefined {
  return listJobs().find((j) => j.setId === setId);
}

/** Merge server-persisted jobs (from Postgres) into the current user's local job cache. */
export function hydrateJobsFromServer(
  serverJobs: Array<{
    id: string;
    setId?: string;
    documentId?: string;
    fingerprint: string;
    fileName: string;
    fileSize: number;
    status: string;
    stage: string;
    percent?: number;
    message?: string;
    folderId?: string;
    tasks?: Record<string, unknown>;
    stages?: Record<string, unknown>;
    info?: unknown;
    logs?: unknown[];
    error?: string;
    fallbackReason?: string | null;
    retryCount?: number;
    nextRetryAt?: string | null;
    createdAt: number;
    updatedAt: number;
  }>,
) {
  if (typeof window === "undefined") return;
  const all = read();
  let changed = false;
  for (const sj of serverJobs) {
    const local = all[sj.id];
    if (local && local.updatedAt >= sj.updatedAt) continue;
    all[sj.id] = {
      id: sj.id,
      fingerprint: sj.fingerprint,
      fileName: sj.fileName,
      fileSize: sj.fileSize,
      createdAt: sj.createdAt,
      updatedAt: sj.updatedAt,
      status: (sj.status as JobStatus) || "running",
      stage: sj.stage || "upload",
      percent: sj.percent ?? 0,
      message: sj.message ?? "",
      tasks: (sj.tasks as Record<APlusTaskKey, APlusTaskState>) ?? {
        notes: "pending",
        flashcards: "pending",
        exam: "pending",
      },
      stages:
        (sj.stages as Partial<Record<PipelineStageId, PipelineStageState>>) ?? defaultStageMap(),
      documentId: sj.documentId,
      textRef: local?.textRef ?? "",
      resultsRef: local?.resultsRef ?? null,
      setId: sj.setId,
      error: sj.error,
      fallbackReason: sj.fallbackReason ?? null,
      retryCount: sj.retryCount ?? 0,
      nextRetryAt: sj.nextRetryAt ?? null,
      folderId: sj.folderId,
      info: sj.info as APlusDocInfo | undefined,
      logs: Array.isArray(sj.logs) ? (sj.logs as Array<{ t: number; msg: string }>) : [],
    };
    changed = true;
  }
  if (changed) write(all);
}

/** Seed a server-restored job's text + results blobs locally when resuming on another session/browser. */
export function restoreJobBlobs(
  jobId: string,
  text: string,
  results?: Record<string, ChunkResult>,
) {
  const j = getJob(jobId);
  if (!j) return;
  const textRef = j.textRef || putBlob(text, null, "job");
  const resultsRef =
    results && Object.keys(results).length ? putBlob(results, j.resultsRef, "job") : j.resultsRef;
  patchJob(jobId, { textRef, resultsRef });
}

/** What the account keeps of a job: enough to run it again in a browser that never held it. */
export interface ServerJobCopy {
  id: string;
  fingerprint: string;
  fileName: string;
  fileSize: number;
  extractedText?: string | null;
  results?: Record<string, ChunkResult>;
  folderId?: string;
  documentId?: string;
  info?: APlusDocInfo;
  status?: string;
  stage?: string;
  percent?: number;
  setId?: string;
  message?: string;
  tasks?: APlusJob["tasks"];
  stages?: APlusJob["stages"];
  logs?: APlusJob["logs"];
}

/**
 * A job and its document text for another run. When this browser lacks either (another device, or
 * cleared storage) both come back from the account's copy; whatever is still missing afterwards is
 * for the caller to report.
 */
export async function jobForRerun(
  jobId: string,
  fetchCopy: (jobId: string) => Promise<ServerJobCopy | null>,
): Promise<{ job: APlusJob | undefined; text: string | null }> {
  let job = getJob(jobId);
  let text = job ? loadText(job) : null;
  if (job && text) return { job, text };
  try {
    const copy = await fetchCopy(jobId);
    if (!copy?.extractedText) return { job, text };
    if (!job) {
      job = createJob({ ...copy, text: copy.extractedText });
      // The job is saved back to the account, so it keeps what the account already records.
      patchJob(job.id, {
        status: (copy.status as JobStatus | undefined) ?? job.status,
        stage: copy.stage ?? job.stage,
        percent: copy.percent ?? job.percent,
        message: copy.message ?? job.message,
        tasks: copy.tasks ?? job.tasks,
        stages: copy.stages ?? job.stages,
        logs: copy.logs ?? job.logs,
        setId: copy.setId,
      });
    }
    restoreJobBlobs(job.id, copy.extractedText, copy.results);
    job = getJob(job.id) ?? job;
    text = loadText(job);
  } catch {
    /* the caller says what is missing */
  }
  return { job, text };
}

export function deleteJob(id: string) {
  const all = read();
  const j = all[id];
  if (!j) return;
  dropBlob(j.textRef);
  dropBlob(j.resultsRef);
  delete all[id];
  write(all);
}

/**
 * A live run touches its job record every few seconds (see `generate`). A "running" job that has gone
 * quiet for longer than this belongs to a tab that was closed or reloaded.
 */
export const JOB_STALE_MS = 25_000;

/** Is this job unfinished business — interrupted, paused, or failed — rather than a run in progress? */
export function isInterrupted(j: APlusJob, now = Date.now()): boolean {
  return (
    (j.status === "running" && now - j.updatedAt > JOB_STALE_MS) ||
    j.status === "cancelled" ||
    j.status === "failed" ||
    j.status === "partial"
  );
}

/** Jobs the student can resume: interrupted by a closed tab, paused, failed, or finished with gaps. */
export function resumableJobs(): APlusJob[] {
  const now = Date.now();
  return listJobs().filter((j) => isInterrupted(j, now));
}
