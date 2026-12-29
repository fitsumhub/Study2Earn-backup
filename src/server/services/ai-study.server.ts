/**
 * Per-user Postgres persistence, user data isolation, duplicate document detection,
 * 11-stage background job tracking, flashcard/SRS sync, quiz attempts, mistakes notebook,
 * notes reading progress, chat history, and AI usage quotas.
 */
import { createHash, randomUUID } from "node:crypto";
import process from "node:process";

import { RECOMMENDED_TUTOR_PROMPT } from "../../lib/ai-prompt-templates";
import {
  preserveRedactedAplusExam,
  preserveRedactedFillBlanks,
  redactStudentAplusExam,
  redactStudentStudySetData,
} from "../../lib/aplus/validate";
import {
  sourceOfResults,
  sourceOfSet,
  type JobSource,
  type StoredSet,
} from "../../lib/aplus/source";
import type { ChunkResult } from "../../lib/aplus/types";
import { APLUS_EXTENSIONS } from "../../lib/aplus/extract";
import { ApiError, type SessionUser } from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, tx } from "../db/client.server";
import { audit } from "./audit.server";

/**
 * Both database drivers return timestamptz columns as Date objects, but this service's API (and the
 * browser code that consumes it) deals in ISO strings. Convert at the boundary, like the other services do.
 */
const iso = (d: unknown): string => {
  const t = d instanceof Date ? d : new Date(d as string);
  return Number.isNaN(t.getTime()) ? String(d ?? "") : t.toISOString();
};

export const ALLOWED_DOC_EXTS = new Set<string>(APLUS_EXTENSIONS);
export const MAX_DOCUMENT_BYTES = 100 * 1024 * 1024;
export const MAX_EXTRACTED_TEXT_CHARS = 1_500_000;

export type JsonPrim = string | number | boolean | null;
export type JsonVal = JsonPrim | JsonVal[] | { [key: string]: JsonVal };
export type JsonObj = { [key: string]: JsonVal };

export interface AiStudyPolicy {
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

export const DEFAULT_AI_STUDY_POLICY: AiStudyPolicy = {
  aiEnabled: true,
  tutorPersona: "socratic",
  tutorTone: "academic",
  enableAmharicSupport: true,
  maxQuestionLimit: 20,
  fallbackMode: "question_bank",
  systemPrompt: RECOMMENDED_TUTOR_PROMPT,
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

/** The first default told the tutor to refuse anything outside an upload; saved copies are upgraded. */
const RETIRED_DEFAULT_PROMPT =
  "You write exam-style study material and guide Ethiopian university students preparing for National Exit Exams. Ground every explanation strictly in the uploaded source material.";
/** The question writer's prompt (saved by the admin AI page) is not an instruction for the tutor. */
const QUESTION_WRITER_PROMPT_START = "You write exam-style multiple-choice study material";

const POLICY_SETTING_KEY = "ai_study.policy";
type GlobalPolicyCache = typeof globalThis & {
  __s2eAiPolicy?: { value: AiStudyPolicy; at: number };
};
const gp = globalThis as GlobalPolicyCache;

function normalizePolicy(raw: unknown): AiStudyPolicy {
  const v = (raw && typeof raw === "object" ? raw : {}) as Partial<AiStudyPolicy>;
  const prompts = Array.isArray(v.suggestedPrompts)
    ? v.suggestedPrompts
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 12)
    : DEFAULT_AI_STUDY_POLICY.suggestedPrompts;
  return {
    aiEnabled: v.aiEnabled !== false,
    tutorPersona:
      v.tutorPersona === "strict_exam" || v.tutorPersona === "friendly_tutor"
        ? v.tutorPersona
        : "socratic",
    tutorTone:
      v.tutorTone === "simplified" || v.tutorTone === "exam_prep" ? v.tutorTone : "academic",
    enableAmharicSupport: v.enableAmharicSupport !== false,
    maxQuestionLimit: Math.max(3, Math.min(50, Math.round(Number(v.maxQuestionLimit) || 20))),
    fallbackMode: v.fallbackMode === "strict_error" ? "strict_error" : "question_bank",
    systemPrompt:
      typeof v.systemPrompt === "string" &&
      v.systemPrompt.trim() &&
      v.systemPrompt.trim() !== RETIRED_DEFAULT_PROMPT
        ? v.systemPrompt.trim().slice(0, 4000)
        : DEFAULT_AI_STUDY_POLICY.systemPrompt,
    suggestedPrompts: prompts.length > 0 ? prompts : DEFAULT_AI_STUDY_POLICY.suggestedPrompts,
    dailyCallLimit: Math.max(20, Math.min(5000, Math.round(Number(v.dailyCallLimit) || 300))),
    dailyUploadLimit: Math.max(5, Math.min(500, Math.round(Number(v.dailyUploadLimit) || 60))),
    updatedAt: typeof v.updatedAt === "string" ? v.updatedAt : new Date().toISOString(),
  };
}

export async function getAiStudyPolicy(): Promise<AiStudyPolicy> {
  const hit = gp.__s2eAiPolicy;
  if (hit && Date.now() - hit.at < 10_000) return hit.value;
  try {
    const row = await q1<{ value: unknown }>(`select value from site_settings where key = $1`, [
      POLICY_SETTING_KEY,
    ]);
    const merged = normalizePolicy(row?.value);
    gp.__s2eAiPolicy = { value: merged, at: Date.now() };
    return merged;
  } catch {
    return DEFAULT_AI_STUDY_POLICY;
  }
}

export async function saveAiStudyPolicy(
  ctx: Ctx,
  actor: SessionUser,
  patch: Partial<AiStudyPolicy>,
): Promise<AiStudyPolicy> {
  const current = await getAiStudyPolicy();
  const next = normalizePolicy({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  await run(
    `insert into site_settings (key, value, updated_by, updated_at)
     values ($1, $2::jsonb, $3, now())
     on conflict (key) do update
       set value = excluded.value,
           updated_by = excluded.updated_by,
           updated_at = now()`,
    [POLICY_SETTING_KEY, JSON.stringify(next), actor.id],
  );
  gp.__s2eAiPolicy = { value: next, at: Date.now() };
  await audit(
    ctx,
    "ai_study.policy_updated",
    { type: "ai_study", id: "policy" },
    "Updated AI Study policy",
    {
      aiEnabled: next.aiEnabled,
      tutorPersona: next.tutorPersona,
      tutorTone: next.tutorTone,
      maxQuestionLimit: next.maxQuestionLimit,
      dailyCallLimit: next.dailyCallLimit,
    },
  );
  return next;
}

export function buildPolicySystemInstruction(policy: AiStudyPolicy, extraPrompt?: string): string {
  const personaLine =
    policy.tutorPersona === "strict_exam"
      ? "Pedagogical Persona: Strict National Exit Exam Drillmaster — focus on Ethiopian Ministry of Education exit-exam grading rigor, formulas, edge cases, and classic distractor traps."
      : policy.tutorPersona === "friendly_tutor"
        ? "Pedagogical Persona: Encouraging Academic Coach — explain with empathy, approachable analogies, and supportive encouragement."
        : "Pedagogical Persona: Socratic Mentor — answer the question, then help the student go further with a short follow-up question or hint.";
  const toneLine =
    policy.tutorTone === "simplified"
      ? "Tone: Clear, intuitive, everyday analogies avoiding unnecessary jargon."
      : policy.tutorTone === "exam_prep"
        ? "Tone: High-yield exam drill style focusing on formulas, scoring criteria, and exam traps."
        : "Tone: University-level academic rigor and exact technical terminology.";
  // Which language to use is the student's choice (see the tutor rules); this only limits it.
  const langLine = policy.enableAmharicSupport ? "" : "Language Policy: English only.";
  const extra = extraPrompt?.trim();
  return [
    policy.systemPrompt,
    personaLine,
    toneLine,
    langLine,
    extra?.startsWith(QUESTION_WRITER_PROMPT_START) ? "" : extra,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function resolveQuotaLimits() {
  const policy = await getAiStudyPolicy().catch(() => DEFAULT_AI_STUDY_POLICY);
  const envCall = process.env.AI_STUDY_DAILY_CALL_LIMIT;
  const envUpload = process.env.AI_STUDY_DAILY_UPLOAD_LIMIT;
  return {
    callLimit: envCall ? Math.max(20, Number(envCall)) : policy.dailyCallLimit,
    uploadLimit: envUpload ? Math.max(5, Number(envUpload)) : policy.dailyUploadLimit,
  };
}

function asJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/* ── Per-user daily AI & upload usage limits ─────────────────────────────── */

export async function consumeUserQuota(
  userId: string,
  kind: "ai_call" | "upload",
  tokensEst = 0,
): Promise<{
  day: string;
  callsToday: number;
  callLimit: number;
  uploadsToday: number;
  uploadLimit: number;
}> {
  const day = new Date().toISOString().slice(0, 10);
  const { callLimit: callLim, uploadLimit: upLim } = await resolveQuotaLimits();
  const limit = kind === "ai_call" ? callLim : upLim;
  const used = () =>
    kind === "ai_call"
      ? new ApiError(
          429,
          "ai_quota_exceeded",
          `Daily AI study limit reached (${callLim} AI requests/day). Add your own API key in AI settings or try again tomorrow.`,
        )
      : new ApiError(
          429,
          "upload_quota_exceeded",
          `Daily document upload limit reached (${upLim} uploads/day). Try again tomorrow.`,
        );
  if (limit <= 0) throw used();

  // One statement, so simultaneous requests cannot each see room for the last one.
  const counted = kind === "ai_call" ? "ai_calls" : "uploads_count";
  const row = await q1<{ ai_calls: number; uploads_count: number }>(
    `insert into ai_study_usage_quotas (user_id, usage_date, ai_calls, tokens_est, uploads_count, updated_at)
     values ($1, $2::date, $3, $4, $5, now())
     on conflict (user_id, usage_date) do update
       set ai_calls = ai_study_usage_quotas.ai_calls + excluded.ai_calls,
           tokens_est = ai_study_usage_quotas.tokens_est + excluded.tokens_est,
           uploads_count = ai_study_usage_quotas.uploads_count + excluded.uploads_count,
           updated_at = now()
       where ai_study_usage_quotas.${counted} < $6
     returning ai_calls, uploads_count`,
    [
      userId,
      day,
      kind === "ai_call" ? 1 : 0,
      Math.max(0, Math.round(tokensEst)),
      kind === "upload" ? 1 : 0,
      limit,
    ],
  );
  if (!row) throw used();
  return {
    day,
    callsToday: row.ai_calls,
    callLimit: callLim,
    uploadsToday: row.uploads_count,
    uploadLimit: upLim,
  };
}

/** Gives back one reserved AI call, on the day it was counted. */
export async function refundAiCall(userId: string, day: string, tokensEst = 0): Promise<void> {
  await run(
    `update ai_study_usage_quotas
        set ai_calls = greatest(ai_calls - 1, 0),
            tokens_est = greatest(tokens_est - $3, 0),
            updated_at = now()
      where user_id = $1 and usage_date = $2::date`,
    [userId, day, Math.max(0, Math.round(tokensEst))],
  );
}

/**
 * Runs one AI request against the user's daily limit. The call is reserved before the work starts
 * (so parallel requests cannot all slip under the limit) and given back when it failed through no
 * fault of the user's: by throwing, or when `refund` says so.
 */
export async function chargedAiCall<T>(
  userId: string,
  tokensEst: number,
  work: () => Promise<T>,
  refund: (result: T) => boolean = () => false,
  refundThrown: (err: unknown) => boolean = () => true,
): Promise<T> {
  const { day } = await consumeUserQuota(userId, "ai_call", tokensEst);
  const giveBack = () =>
    refundAiCall(userId, day, tokensEst).catch((err) =>
      console.warn(
        "[ai] could not refund a failed call:",
        err instanceof Error ? err.message : err,
      ),
    );
  let result: T;
  try {
    result = await work();
  } catch (err) {
    if (refundThrown(err)) await giveBack();
    throw err;
  }
  if (refund(result)) await giveBack();
  return result;
}

export async function getUserQuota(userId: string) {
  const day = new Date().toISOString().slice(0, 10);
  const [{ callLimit: callLim, uploadLimit: upLim }, row] = await Promise.all([
    resolveQuotaLimits(),
    q1<{ ai_calls: number; tokens_est: number; uploads_count: number }>(
      `select ai_calls, tokens_est, uploads_count from ai_study_usage_quotas
       where user_id = $1 and usage_date = $2::date`,
      [userId, day],
    ),
  ]);
  return {
    callsToday: row?.ai_calls ?? 0,
    callLimit: callLim,
    uploadsToday: row?.uploads_count ?? 0,
    uploadLimit: upLim,
    tokensEst: row?.tokens_est ?? 0,
  };
}

/* ── Folders ─────────────────────────────────────────────────────────────── */

export async function listFolders(user: SessionUser) {
  const rows = await q<{ id: string; name: string; color: string; created_at: string }>(
    `select id, name, color, created_at from ai_study_folders where user_id = $1 order by created_at asc`,
    [user.id],
  );
  return rows.map((f) => ({ ...f, created_at: iso(f.created_at) }));
}

export async function createFolder(
  user: SessionUser,
  input: { id?: string; name: string; color?: string },
) {
  const id = input.id?.trim() || `fld-${randomUUID().slice(0, 12)}`;
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new ApiError(400, "invalid_folder", "Folder name cannot be empty.");
  const color = /^#[0-9a-fA-F]{6}$/.test(input.color ?? "") ? input.color! : "#3B82F6";
  await run(
    `insert into ai_study_folders (id, user_id, name, color)
     values ($1, $2, $3, $4)
     on conflict (id) do update set name = excluded.name, color = excluded.color
     where ai_study_folders.user_id = $2`,
    [id, user.id, name, color],
  );
  return { id, name, color };
}

/* ── Study Sets + A+ Heavy Payloads ──────────────────────────────────────── */

export interface PersistedStudySetPayload {
  id: string;
  folderId?: string;
  title: string;
  subject?: string;
  courseCode?: string;
  description?: string;
  isFavorite?: boolean;
  isArchived?: boolean;
  data: Record<string, unknown>;
  aplusNotes?: unknown;
  aplusExam?: unknown;
  createdAt?: string;
  updatedAt?: string;
  lastStudiedAt?: string;
}

export async function listStudySets(user: SessionUser) {
  const rows = await q<{
    id: string;
    folder_id: string | null;
    title: string;
    subject: string;
    course_code: string;
    description: string;
    is_favorite: boolean;
    is_archived: boolean;
    data_json: unknown;
    created_at: string;
    updated_at: string;
    last_studied_at: string;
  }>(
    `select id, folder_id, title, subject, course_code, description, is_favorite, is_archived,
            data_json, created_at, updated_at, last_studied_at
     from ai_study_sets
     where user_id = $1
     order by greatest(updated_at, last_studied_at) desc`,
    [user.id],
  );

  const docs = await q<{
    id: string;
    study_set_id: string | null;
    title: string;
    file_name: string;
    file_ext: string;
    size_bytes: number;
    word_count: number;
    unit_count: number;
    unit_kind: string;
    language: string;
    ocr_pages: number;
    created_at: string;
  }>(
    `select id, study_set_id, title, file_name, file_ext, size_bytes, word_count,
            unit_count, unit_kind, language, ocr_pages, created_at
     from ai_study_documents
     where user_id = $1
     order by created_at asc`,
    [user.id],
  );

  const srsRows = await q<{
    study_set_id: string;
    card_id: string;
    mastery: string;
    review_count: number;
    starred: boolean;
    srs_due: number;
    srs_interval: number;
    srs_ease: number;
    srs_reps: number;
    last_reviewed_at: string | null;
  }>(
    `select study_set_id, card_id, mastery, review_count, starred, srs_due, srs_interval,
            srs_ease, srs_reps, last_reviewed_at
     from ai_study_flashcard_progress
     where user_id = $1`,
    [user.id],
  );

  return {
    sets: rows.map((r) => ({
      id: r.id,
      folderId: r.folder_id ?? undefined,
      title: r.title,
      subject: r.subject,
      courseCode: r.course_code,
      description: r.description,
      isFavorite: r.is_favorite,
      isArchived: r.is_archived,
      data: redactStudentStudySetData(asJson<JsonObj>(r.data_json, {})),
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      lastStudiedAt: iso(r.last_studied_at),
    })),
    documents: docs.map((d) => ({
      id: d.id,
      studySetId: d.study_set_id ?? undefined,
      title: d.title,
      fileName: d.file_name,
      fileExt: d.file_ext,
      sizeBytes: Number(d.size_bytes),
      wordCount: d.word_count,
      unitCount: d.unit_count,
      unitKind: d.unit_kind,
      language: d.language,
      ocrPages: d.ocr_pages,
      createdAt: iso(d.created_at),
    })),
    flashcardProgress: srsRows.map((p) => ({
      studySetId: p.study_set_id,
      cardId: p.card_id,
      mastery: p.mastery,
      reviewCount: p.review_count,
      starred: p.starred,
      srsDue: Number(p.srs_due),
      srsInterval: p.srs_interval,
      srsEase: Number(p.srs_ease),
      srsReps: p.srs_reps,
      lastReviewedAt: p.last_reviewed_at ? iso(p.last_reviewed_at) : undefined,
    })),
  };
}

export async function getStudySetDetail(user: SessionUser, setId: string) {
  const row = await q1<{
    id: string;
    folder_id: string | null;
    title: string;
    subject: string;
    course_code: string;
    description: string;
    is_favorite: boolean;
    is_archived: boolean;
    data_json: unknown;
    aplus_notes_json: unknown;
    aplus_exam_json: unknown;
    created_at: string;
    updated_at: string;
    last_studied_at: string;
  }>(
    `select id, folder_id, title, subject, course_code, description, is_favorite, is_archived,
            data_json, aplus_notes_json, aplus_exam_json, created_at, updated_at, last_studied_at
     from ai_study_sets
     where id = $1 and user_id = $2`,
    [setId, user.id],
  );
  if (!row) throw new ApiError(404, "not_found", "Study set not found.");

  const documents = await q<{
    id: string;
    title: string;
    file_name: string;
    file_ext: string;
    size_bytes: number;
    word_count: number;
    unit_count: number;
    unit_kind: string;
    language: string;
    ocr_pages: number;
    extracted_text: string;
    chapters_json: unknown;
    created_at: string;
  }>(
    `select id, title, file_name, file_ext, size_bytes, word_count, unit_count, unit_kind,
            language, ocr_pages, extracted_text, chapters_json, created_at
     from ai_study_documents
     where study_set_id = $1 and user_id = $2
     order by created_at asc`,
    [setId, user.id],
  );

  const attempts = await q<{
    id: string;
    mode: string;
    total_questions: number;
    correct_count: number;
    score_pct: number;
    duration_sec: number;
    weak_topics_json: unknown;
    wrong_ids_json: unknown;
    created_at: string;
  }>(
    `select id, mode, total_questions, correct_count, score_pct, duration_sec,
            weak_topics_json, wrong_ids_json, created_at
     from ai_study_quiz_attempts
     where study_set_id = $1 and user_id = $2
     order by created_at desc limit 40`,
    [setId, user.id],
  );

  const notesProgress = await q1<{
    active_chapter: string;
    read_chapters_json: unknown;
    bookmarks_json: unknown;
    scroll_json: unknown;
  }>(
    `select active_chapter, read_chapters_json, bookmarks_json, scroll_json
     from ai_study_notes_progress
     where study_set_id = $1 and user_id = $2`,
    [setId, user.id],
  );

  return {
    id: row.id,
    folderId: row.folder_id ?? undefined,
    title: row.title,
    subject: row.subject,
    courseCode: row.course_code,
    description: row.description,
    isFavorite: row.is_favorite,
    isArchived: row.is_archived,
    data: redactStudentStudySetData(asJson<JsonObj>(row.data_json, {})),
    aplusNotes: asJson<{ chapters: JsonObj[] } | null>(row.aplus_notes_json, null),
    aplusExam: redactStudentAplusExam(
      asJson<{ questions: JsonObj[] } | null>(row.aplus_exam_json, null),
    ),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    lastStudiedAt: iso(row.last_studied_at),
    documents: documents.map((d) => ({
      id: d.id,
      title: d.title,
      fileName: d.file_name,
      fileExt: d.file_ext,
      sizeBytes: Number(d.size_bytes),
      wordCount: d.word_count,
      unitCount: d.unit_count,
      unitKind: d.unit_kind,
      language: d.language,
      ocrPages: d.ocr_pages,
      extractedText: d.extracted_text,
      chapters: asJson<JsonObj[]>(d.chapters_json, []),
      createdAt: iso(d.created_at),
    })),
    quizAttempts: attempts.map((a) => ({
      id: a.id,
      mode: a.mode,
      totalQuestions: a.total_questions,
      correctCount: a.correct_count,
      scorePct: a.score_pct,
      durationSec: a.duration_sec,
      weakTopics: asJson<string[]>(a.weak_topics_json, []),
      wrongIds: asJson<string[]>(a.wrong_ids_json, []),
      createdAt: iso(a.created_at),
    })),
    notesProgress: notesProgress
      ? {
          active: notesProgress.active_chapter,
          read: asJson<string[]>(notesProgress.read_chapters_json, []),
          bookmarks: asJson<string[]>(notesProgress.bookmarks_json, []),
          scroll: asJson<Record<string, number>>(notesProgress.scroll_json, {}),
        }
      : null,
  };
}

export async function saveStudySet(user: SessionUser, input: PersistedStudySetPayload) {
  if (!input.id || input.id.length > 120) {
    throw new ApiError(400, "invalid_id", "Invalid study set id.");
  }
  const existingOwner = await q1<{
    user_id: string;
    data_json: unknown;
    aplus_exam_json: unknown;
  }>(`select user_id, data_json, aplus_exam_json from ai_study_sets where id = $1`, [input.id]);
  if (existingOwner && existingOwner.user_id !== user.id) {
    throw new ApiError(403, "forbidden", "You do not own this study set.");
  }

  const safeData = existingOwner
    ? preserveRedactedFillBlanks(input.data ?? {}, asJson<JsonObj>(existingOwner.data_json, {}))
    : (input.data ?? {});
  const safeExam =
    input.aplusExam !== undefined
      ? existingOwner
        ? preserveRedactedAplusExam(
            input.aplusExam as { questions?: unknown[] } | null,
            asJson<{ questions?: unknown[] } | null>(existingOwner.aplus_exam_json, null),
          )
        : input.aplusExam
      : undefined;

  let folderId: string | null = input.folderId?.trim() || null;
  if (folderId) {
    const ownedFolder = await q1<{ id: string }>(
      `select id from ai_study_folders where id = $1 and user_id = $2`,
      [folderId, user.id],
    );
    if (!ownedFolder) folderId = null;
  }

  await run(
    `insert into ai_study_sets (
       id, user_id, folder_id, title, subject, course_code, description,
       is_favorite, is_archived, data_json, aplus_notes_json, aplus_exam_json,
       created_at, updated_at, last_studied_at
     ) values (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12::jsonb,
       coalesce($13::timestamptz, now()), now(), coalesce($14::timestamptz, now())
     )
     on conflict (id) do update set
       folder_id = excluded.folder_id,
       title = excluded.title,
       subject = excluded.subject,
       course_code = excluded.course_code,
       description = excluded.description,
       is_favorite = excluded.is_favorite,
       is_archived = excluded.is_archived,
       data_json = excluded.data_json,
       aplus_notes_json = coalesce(excluded.aplus_notes_json, ai_study_sets.aplus_notes_json),
       aplus_exam_json = coalesce(excluded.aplus_exam_json, ai_study_sets.aplus_exam_json),
       updated_at = now(),
       last_studied_at = coalesce($14::timestamptz, now())
     where ai_study_sets.user_id = $2`,
    [
      input.id,
      user.id,
      folderId,
      (input.title || "Untitled Study Set").slice(0, 240),
      (input.subject || "General").slice(0, 120),
      (input.courseCode || "GEN 1000").slice(0, 60),
      (input.description || "").slice(0, 2000),
      Boolean(input.isFavorite),
      Boolean(input.isArchived),
      JSON.stringify(safeData),
      input.aplusNotes !== undefined ? JSON.stringify(input.aplusNotes) : null,
      safeExam !== undefined ? JSON.stringify(safeExam) : null,
      input.createdAt || null,
      input.lastStudiedAt || null,
    ],
  );
  const docId = (input.data as { aplusMeta?: { documentId?: string } } | undefined)?.aplusMeta
    ?.documentId;
  if (typeof docId === "string" && docId.trim()) {
    await run(
      `update ai_study_documents set study_set_id = $1 where id = $2 and user_id = $3 and study_set_id is null`,
      [input.id, docId.trim(), user.id],
    );
  }
  return { id: input.id, ok: true };
}

export async function deleteStudySet(ctx: Ctx, user: SessionUser, setId: string) {
  const row = await q1<{ id: string; title: string }>(
    `select id, title from ai_study_sets where id = $1 and user_id = $2`,
    [setId, user.id],
  );
  if (!row) throw new ApiError(404, "not_found", "Study set not found.");

  const summary = await tx(async (db) => {
    const docsDel = await db.query(
      `delete from ai_study_documents where study_set_id = $1 and user_id = $2`,
      [setId, user.id],
    );
    const jobsDel = await db.query(
      `delete from ai_study_jobs where study_set_id = $1 and user_id = $2`,
      [setId, user.id],
    );
    const fpDel = await db.query(
      `delete from ai_study_flashcard_progress where study_set_id = $1 and user_id = $2`,
      [setId, user.id],
    );
    const attDel = await db.query(
      `delete from ai_study_quiz_attempts where study_set_id = $1 and user_id = $2`,
      [setId, user.id],
    );
    const misDel = await db.query(
      `delete from ai_study_mistakes where study_set_id = $1 and user_id = $2`,
      [setId, user.id],
    );
    const npDel = await db.query(
      `delete from ai_study_notes_progress where study_set_id = $1 and user_id = $2`,
      [setId, user.id],
    );
    const chDel = await db.query(
      `delete from ai_study_chat_sessions where study_set_id = $1 and user_id = $2`,
      [setId, user.id],
    );
    const setDel = await db.query(`delete from ai_study_sets where id = $1 and user_id = $2`, [
      setId,
      user.id,
    ]);
    return {
      sets: setDel.rowCount,
      documents: docsDel.rowCount,
      jobs: jobsDel.rowCount,
      flashcardsProgress: fpDel.rowCount,
      quizAttempts: attDel.rowCount,
      mistakes: misDel.rowCount,
      notesProgress: npDel.rowCount,
      chats: chDel.rowCount,
    };
  });

  await audit(ctx, "ai_study.set.delete", { type: "ai_study_set", id: setId }, row.title, summary);
  return { ok: true, deleted: summary };
}

/* ── Documents (validated & per-user isolated) ───────────────────────────── */

export interface SaveDocumentInput {
  id?: string;
  studySetId?: string | null;
  fileName: string;
  sizeBytes: number;
  mimeType?: string;
  sha256?: string;
  extractedText: string;
  unitCount?: number;
  unitKind?: "page" | "slide" | "section";
  language?: "en" | "am";
  ocrPages?: number;
  chapters?: unknown[];
}

export async function saveDocument(ctx: Ctx, user: SessionUser, input: SaveDocumentInput) {
  const ext = input.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_DOC_EXTS.has(ext)) {
    throw new ApiError(400, "unsupported_type", `File extension .${ext || "?"} is not supported.`);
  }
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_DOCUMENT_BYTES) {
    throw new ApiError(
      400,
      "invalid_size",
      `Document size must be between 1 byte and ${MAX_DOCUMENT_BYTES / (1024 * 1024)} MB.`,
    );
  }
  const cleanText = input.extractedText.split("\0").join("").trim();
  const words = cleanText.split(/\s+/).filter(Boolean).length;
  if (words < 10) {
    throw new ApiError(
      400,
      "empty_document",
      "Document yielded no usable text (corrupted, empty, password-protected, or unreadable scan).",
    );
  }

  await consumeUserQuota(user.id, "upload", Math.round(words * 1.3));

  const digest = input.sha256?.trim() || sha256Text(cleanText);
  if (input.studySetId) {
    const owner = await q1<{ user_id: string }>(`select user_id from ai_study_sets where id = $1`, [
      input.studySetId,
    ]);
    if (!owner || owner.user_id !== user.id) {
      throw new ApiError(403, "forbidden", "Target study set is not accessible.");
    }
  }

  const docId = input.id?.trim() || `doc-${randomUUID().slice(0, 12)}`;
  const cappedText = cleanText.slice(0, MAX_EXTRACTED_TEXT_CHARS);

  await run(
    `insert into ai_study_documents (
       id, user_id, study_set_id, title, file_name, file_ext, mime_type, size_bytes,
       sha256, word_count, unit_count, unit_kind, language, ocr_pages, extracted_text, chapters_json
     ) values (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb
     )
     on conflict (id) do update set
       study_set_id = coalesce(excluded.study_set_id, ai_study_documents.study_set_id),
       extracted_text = excluded.extracted_text,
       word_count = excluded.word_count,
       chapters_json = excluded.chapters_json
     where ai_study_documents.user_id = $2`,
    [
      docId,
      user.id,
      input.studySetId || null,
      input.fileName.replace(/\.[^/.]+$/, "").slice(0, 200) || input.fileName,
      input.fileName.slice(0, 240),
      ext,
      (input.mimeType || "").slice(0, 120),
      Math.round(input.sizeBytes),
      digest,
      words,
      Math.max(0, Math.round(input.unitCount ?? 0)),
      input.unitKind ?? "section",
      input.language ?? "en",
      Math.max(0, Math.round(input.ocrPages ?? 0)),
      cappedText,
      JSON.stringify(input.chapters ?? []),
    ],
  );

  await audit(
    ctx,
    "ai_study.document.upload",
    { type: "ai_study_document", id: docId },
    input.fileName,
    {
      words,
      ext,
      sha256: digest.slice(0, 16),
    },
  );

  return { id: docId, sha256: digest, wordCount: words };
}

export async function findDuplicateDocument(user: SessionUser, sha256: string) {
  const existingSet = await q1<{ id: string; title: string; file_name: string }>(
    `select s.id, s.title, d.file_name
     from ai_study_documents d
     join ai_study_sets s on s.id = d.study_set_id
     where d.user_id = $1 and d.sha256 = $2
     order by d.created_at desc limit 1`,
    [user.id, sha256],
  );
  if (existingSet) {
    return { kind: "completed" as const, setId: existingSet.id, fileName: existingSet.file_name };
  }
  const activeJob = await q1<{ id: string; file_name: string; status: string }>(
    `select id, file_name, status from ai_study_jobs
     where user_id = $1 and fingerprint = $2 and status not in ('done', 'partial')
     order by updated_at desc limit 1`,
    [user.id, sha256],
  );
  if (activeJob) {
    return {
      kind: "unfinished" as const,
      jobId: activeJob.id,
      fileName: activeJob.file_name,
      status: activeJob.status,
    };
  }
  return null;
}

/* ── 11-Stage Jobs ───────────────────────────────────────────────────────── */

export async function upsertJob(
  user: SessionUser,
  input: {
    id: string;
    studySetId?: string | null;
    documentId?: string | null;
    fingerprint: string;
    fileName: string;
    fileSize: number;
    status: string;
    stage: string;
    percent: number;
    message?: string;
    folderId?: string;
    tasks?: Record<string, unknown>;
    stages?: Record<string, unknown>;
    info?: unknown;
    results?: unknown;
    generation?: JobSource;
    logs?: unknown[];
    error?: string | null;
    fallbackReason?: string | null;
    retryCount?: number;
    nextRetryAt?: string | null;
  },
) {
  const existingOwner = await q1<{ user_id: string }>(
    `select user_id from ai_study_jobs where id = $1`,
    [input.id],
  );
  if (existingOwner && existingOwner.user_id !== user.id) {
    throw new ApiError(403, "forbidden", "Job belongs to another user.");
  }

  let studySetId = input.studySetId ?? null;
  if (studySetId) {
    const s = await q1<{ user_id: string }>(`select user_id from ai_study_sets where id = $1`, [
      studySetId,
    ]);
    if (!s || s.user_id !== user.id) studySetId = null;
  }

  let docId = input.documentId ?? null;
  if (docId) {
    const d = await q1<{ user_id: string }>(
      `select user_id from ai_study_documents where id = $1`,
      [docId],
    );
    if (!d || d.user_id !== user.id) docId = null;
  }

  // Which engine wrote each chapter; worked out here when the sender did not say.
  const generation =
    input.generation ??
    (input.results ? sourceOfResults(input.results as Record<string, ChunkResult>) : null);

  const params = [
    input.id,
    user.id,
    studySetId,
    docId,
    input.fingerprint.slice(0, 128),
    input.fileName.slice(0, 240),
    Math.max(0, Math.round(input.fileSize)),
    input.status,
    input.stage,
    Math.max(0, Math.min(100, Math.round(input.percent))),
    (input.message ?? "").slice(0, 400),
    input.folderId ?? null,
    JSON.stringify(input.tasks ?? {}),
    JSON.stringify(input.stages ?? {}),
    input.info !== undefined ? JSON.stringify(input.info) : null,
    input.results !== undefined ? JSON.stringify(input.results) : null,
    JSON.stringify(input.logs ?? []),
    input.error ? input.error.slice(0, 1000) : null,
    generation ? JSON.stringify(generation) : null,
  ];

  try {
    await run(
      `insert into ai_study_jobs (
         id, user_id, study_set_id, document_id, fingerprint, file_name, file_size,
         status, stage, percent, message, folder_id, tasks_json, stages_json,
         info_json, results_json, logs_json, error, generation_json,
         fallback_reason, retry_count, next_retry_at, created_at, updated_at
       ) values (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb,
         $15::jsonb, $16::jsonb, $17::jsonb, $18, $19::jsonb,
         $20, $21, $22::timestamptz, now(), now()
       )
       on conflict (id) do update set
         study_set_id = coalesce(excluded.study_set_id, ai_study_jobs.study_set_id),
         document_id = coalesce(excluded.document_id, ai_study_jobs.document_id),
         status = excluded.status,
         stage = excluded.stage,
         percent = excluded.percent,
         message = excluded.message,
         tasks_json = excluded.tasks_json,
         stages_json = excluded.stages_json,
         info_json = coalesce(excluded.info_json, ai_study_jobs.info_json),
         results_json = coalesce(excluded.results_json, ai_study_jobs.results_json),
         logs_json = excluded.logs_json,
         error = excluded.error,
         generation_json = coalesce(excluded.generation_json, ai_study_jobs.generation_json),
         fallback_reason = coalesce(excluded.fallback_reason, ai_study_jobs.fallback_reason),
         retry_count = excluded.retry_count,
         next_retry_at = excluded.next_retry_at,
         updated_at = now()
       where ai_study_jobs.user_id = $2`,
      [
        ...params,
        input.fallbackReason ? input.fallbackReason.slice(0, 800) : null,
        Math.max(0, Math.round(input.retryCount ?? 0)),
        input.nextRetryAt ??
          (input.status === "queued" ? new Date(Date.now() + 2 * 60_000).toISOString() : null),
      ],
    );
  } catch (err) {
    // Safe fallback if migration 028 has not yet been applied in this environment.
    if (!/column "(fallback_reason|retry_count|next_retry_at)" does not exist/i.test(String(err))) {
      throw err;
    }
    await run(
      `insert into ai_study_jobs (
         id, user_id, study_set_id, document_id, fingerprint, file_name, file_size,
         status, stage, percent, message, folder_id, tasks_json, stages_json,
         info_json, results_json, logs_json, error, generation_json, created_at, updated_at
       ) values (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb,
         $15::jsonb, $16::jsonb, $17::jsonb, $18, $19::jsonb, now(), now()
       )
       on conflict (id) do update set
         study_set_id = coalesce(excluded.study_set_id, ai_study_jobs.study_set_id),
         document_id = coalesce(excluded.document_id, ai_study_jobs.document_id),
         status = excluded.status,
         stage = excluded.stage,
         percent = excluded.percent,
         message = excluded.message,
         tasks_json = excluded.tasks_json,
         stages_json = excluded.stages_json,
         info_json = coalesce(excluded.info_json, ai_study_jobs.info_json),
         results_json = coalesce(excluded.results_json, ai_study_jobs.results_json),
         logs_json = excluded.logs_json,
         error = excluded.error,
         generation_json = coalesce(excluded.generation_json, ai_study_jobs.generation_json),
         updated_at = now()
       where ai_study_jobs.user_id = $2`,
      params,
    );
  }
  if (studySetId && docId) {
    await run(
      `update ai_study_documents set study_set_id = $1 where id = $2 and user_id = $3 and study_set_id is null`,
      [studySetId, docId, user.id],
    );
  }
  return { id: input.id, ok: true };
}

export async function listJobs(user: SessionUser) {
  const rows = await q<{
    id: string;
    study_set_id: string | null;
    document_id: string | null;
    fingerprint: string;
    file_name: string;
    file_size: number;
    status: string;
    stage: string;
    percent: number;
    message: string;
    folder_id: string | null;
    tasks_json: unknown;
    stages_json: unknown;
    info_json: unknown;
    logs_json: unknown;
    error: string | null;
    created_at: string;
    updated_at: string;
  }>(
    `select id, study_set_id, document_id, fingerprint, file_name, file_size, status, stage,
            percent, message, folder_id, tasks_json, stages_json, info_json, logs_json, error,
            created_at, updated_at
     from ai_study_jobs
     where user_id = $1
     order by updated_at desc limit 40`,
    [user.id],
  );
  return rows.map((r) => ({
    id: r.id,
    setId: r.study_set_id ?? undefined,
    documentId: r.document_id ?? undefined,
    fingerprint: r.fingerprint,
    fileName: r.file_name,
    fileSize: Number(r.file_size),
    status: r.status,
    stage: r.stage,
    percent: r.percent,
    message: r.message,
    folderId: r.folder_id ?? undefined,
    tasks: asJson<Record<string, string>>(r.tasks_json, {}),
    stages: asJson<Record<string, string>>(r.stages_json, {}),
    info: asJson<JsonObj | undefined>(r.info_json, undefined),
    logs: asJson<Array<{ t: number; msg: string }>>(r.logs_json, []),
    error: r.error ?? undefined,
    createdAt: new Date(r.created_at).getTime(),
    updatedAt: new Date(r.updated_at).getTime(),
  }));
}

export async function getJobDetail(user: SessionUser, jobId: string) {
  const row = await q1<{
    id: string;
    study_set_id: string | null;
    document_id: string | null;
    fingerprint: string;
    file_name: string;
    file_size: number;
    status: string;
    stage: string;
    percent: number;
    message: string;
    folder_id: string | null;
    tasks_json: unknown;
    stages_json: unknown;
    info_json: unknown;
    results_json: unknown;
    logs_json: unknown;
    error: string | null;
    extracted_text: string | null;
  }>(
    `select j.id, j.study_set_id, j.document_id, j.fingerprint, j.file_name, j.file_size,
            j.status, j.stage, j.percent, j.message, j.folder_id, j.tasks_json, j.stages_json,
            j.info_json, j.results_json, j.logs_json, j.error, d.extracted_text
     from ai_study_jobs j
     left join ai_study_documents d on d.id = j.document_id and d.user_id = $2
     where j.id = $1 and j.user_id = $2`,
    [jobId, user.id],
  );
  if (!row) throw new ApiError(404, "not_found", "Generation job not found.");
  return {
    id: row.id,
    setId: row.study_set_id ?? undefined,
    documentId: row.document_id ?? undefined,
    fingerprint: row.fingerprint,
    fileName: row.file_name,
    fileSize: Number(row.file_size),
    status: row.status,
    stage: row.stage,
    percent: row.percent,
    message: row.message,
    folderId: row.folder_id ?? undefined,
    tasks: asJson<Record<string, string>>(row.tasks_json, {}),
    stages: asJson<Record<string, string>>(row.stages_json, {}),
    info: asJson<JsonObj | undefined>(row.info_json, undefined),
    results: asJson<JsonObj>(row.results_json, {}),
    logs: asJson<Array<{ t: number; msg: string }>>(row.logs_json, []),
    error: row.error ?? undefined,
    extractedText: row.extracted_text ?? undefined,
  };
}

export async function deleteJob(user: SessionUser, jobId: string) {
  const n = await run(`delete from ai_study_jobs where id = $1 and user_id = $2`, [jobId, user.id]);
  if (n === 0) throw new ApiError(404, "not_found", "Job not found.");
  return { ok: true };
}

/* ── Flashcards, Quiz Attempts, Mistakes Notebook & Notes Progress ───────── */

export async function syncFlashcardProgress(
  user: SessionUser,
  input: {
    studySetId: string;
    cardId: string;
    mastery: "unfamiliar" | "learning" | "familiar" | "mastered";
    reviewCount: number;
    starred: boolean;
    srs?: { due: number; interval: number; ease: number; reps: number };
  },
) {
  const owns = await q1<{ id: string }>(
    `select id from ai_study_sets where id = $1 and user_id = $2`,
    [input.studySetId, user.id],
  );
  if (!owns) throw new ApiError(404, "not_found", "Study set not found.");

  await run(
    `insert into ai_study_flashcard_progress (
       user_id, study_set_id, card_id, mastery, review_count, starred,
       srs_due, srs_interval, srs_ease, srs_reps, last_reviewed_at
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
     on conflict (user_id, study_set_id, card_id) do update set
       mastery = excluded.mastery,
       review_count = greatest(ai_study_flashcard_progress.review_count, excluded.review_count),
       starred = excluded.starred,
       srs_due = excluded.srs_due,
       srs_interval = excluded.srs_interval,
       srs_ease = excluded.srs_ease,
       srs_reps = excluded.srs_reps,
       last_reviewed_at = now()`,
    [
      user.id,
      input.studySetId,
      input.cardId,
      input.mastery,
      input.reviewCount,
      input.starred,
      input.srs?.due ?? 0,
      input.srs?.interval ?? 0,
      input.srs?.ease ?? 2.5,
      input.srs?.reps ?? 0,
    ],
  );
  return { ok: true };
}

export interface MistakeItemInput {
  questionId: string;
  chapterTitle: string;
  questionText: string;
  correctAnswer: string;
  userAnswer: string;
  explanation: string;
  sourceRef?: string;
}

export async function recordQuizAttempt(
  user: SessionUser,
  input: {
    id?: string;
    studySetId: string;
    mode: string;
    totalQuestions: number;
    correctCount: number;
    scorePct: number;
    durationSec: number;
    weakTopics: string[];
    wrongIds: string[];
    masteredIds?: string[];
    mistakes?: MistakeItemInput[];
    details?: unknown;
  },
) {
  const owns = await q1<{ id: string }>(
    `select id from ai_study_sets where id = $1 and user_id = $2`,
    [input.studySetId, user.id],
  );
  if (!owns) throw new ApiError(404, "not_found", "Study set not found.");

  const attemptId = input.id || `qa-${randomUUID().slice(0, 12)}`;
  await tx(async (db) => {
    await db.query(
      `insert into ai_study_quiz_attempts (
         id, user_id, study_set_id, mode, total_questions, correct_count,
         score_pct, duration_sec, weak_topics_json, wrong_ids_json, details_json
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11::jsonb)`,
      [
        attemptId,
        user.id,
        input.studySetId,
        input.mode,
        input.totalQuestions,
        input.correctCount,
        input.scorePct,
        input.durationSec,
        JSON.stringify(input.weakTopics ?? []),
        JSON.stringify(input.wrongIds ?? []),
        input.details ? JSON.stringify(input.details) : null,
      ],
    );

    for (const m of input.mistakes ?? []) {
      await db.query(
        `insert into ai_study_mistakes (
           user_id, study_set_id, question_id, chapter_title, question_text,
           correct_answer, user_answer, explanation, source_ref, miss_count, resolved, last_missed_at
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1, false, now())
         on conflict (user_id, study_set_id, question_id) do update set
           miss_count = ai_study_mistakes.miss_count + 1,
           resolved = false,
           user_answer = excluded.user_answer,
           last_missed_at = now()`,
        [
          user.id,
          input.studySetId,
          m.questionId,
          m.chapterTitle.slice(0, 200),
          m.questionText.slice(0, 2000),
          m.correctAnswer.slice(0, 1000),
          m.userAnswer.slice(0, 1000),
          m.explanation.slice(0, 2000),
          m.sourceRef ?? null,
        ],
      );
    }

    for (const qid of input.masteredIds ?? []) {
      await db.query(
        `update ai_study_mistakes set resolved = true
         where user_id = $1 and study_set_id = $2 and question_id = $3`,
        [user.id, input.studySetId, qid],
      );
    }

    await db.query(
      `update ai_study_sets set last_studied_at = now(), updated_at = now()
       where id = $1 and user_id = $2`,
      [input.studySetId, user.id],
    );
  });

  // AI Study practice quizzes never award redeemable XP (especially offline-built sets marked "Needs review").
  return { id: attemptId, ok: true, xpAwarded: 0 };
}

/**
 * Server-side cloze grading: reads the authoritative answer from Postgres (never sent to the
 * browser before submission), grades normalized input, persists attempt state, and returns the
 * answer + explanation only after submission.
 */
export async function gradeFillBlank(
  user: SessionUser,
  input: { studySetId: string; blankId: string; answer: string },
) {
  const row = await q1<{ data_json: unknown; aplus_exam_json: unknown }>(
    `select data_json, aplus_exam_json from ai_study_sets where id = $1 and user_id = $2`,
    [input.studySetId, user.id],
  );
  if (!row) throw new ApiError(404, "not_found", "Study set not found.");

  const data = asJson<Record<string, unknown>>(row.data_json, {});
  const blanks = Array.isArray(data.fillBlanks)
    ? (data.fillBlanks as Array<Record<string, unknown>>)
    : [];
  const idx = blanks.findIndex((b) => String(b?.id ?? "") === input.blankId);

  let targetAnswer = "";
  let acceptedAlternatives: string[] = [];
  let explanation = "";

  if (idx >= 0) {
    const b = blanks[idx];
    targetAnswer = String(b.blankAnswer ?? "");
    acceptedAlternatives = Array.isArray(b.acceptedAlternatives)
      ? b.acceptedAlternatives.map(String)
      : [];
    explanation = String(b.explanation ?? "");
  } else {
    const exam = asJson<{ questions?: Array<Record<string, unknown>> } | null>(
      row.aplus_exam_json,
      null,
    );
    const eq = (exam?.questions ?? []).find(
      (qItem) => qItem.type === "fill-blank" && String(qItem.id ?? "") === input.blankId,
    );
    if (!eq) throw new ApiError(404, "not_found", "Fill-in-the-blank item not found.");
    targetAnswer = String(eq.answer ?? "");
    acceptedAlternatives = Array.isArray(eq.acceptable) ? eq.acceptable.map(String) : [];
    explanation = String(eq.explanation ?? "");
  }

  const norm = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .replace(/^[.,;:!?"'`]+|[.,;:!?"'`]+$/g, "")
      .replace(/\s+/g, " ");
  const submitted = norm(input.answer);
  const isCorrect =
    Boolean(submitted) &&
    (submitted === norm(targetAnswer) ||
      acceptedAlternatives.some((alt) => norm(alt) === submitted));

  if (idx >= 0) {
    const nextBlanks = [...blanks];
    nextBlanks[idx] = {
      ...nextBlanks[idx],
      userAnswer: input.answer.trim(),
      isCorrect,
    };
    const nextData = { ...data, fillBlanks: nextBlanks };
    await run(
      `update ai_study_sets set data_json = $3::jsonb, last_studied_at = now(), updated_at = now()
        where id = $1 and user_id = $2`,
      [input.studySetId, user.id, JSON.stringify(nextData)],
    );
  }

  return {
    ok: true,
    isCorrect,
    blankAnswer: targetAnswer,
    acceptedAlternatives,
    explanation,
    xpAwarded: 0,
  };
}

export async function listMistakes(user: SessionUser, studySetId?: string) {
  const params: unknown[] = [user.id];
  const filter = studySetId ? `and m.study_set_id = $2` : "";
  if (studySetId) params.push(studySetId);

  const rows = await q<{
    study_set_id: string;
    set_title: string;
    question_id: string;
    chapter_title: string;
    question_text: string;
    correct_answer: string;
    user_answer: string;
    explanation: string;
    source_ref: string | null;
    miss_count: number;
    resolved: boolean;
    last_missed_at: string;
  }>(
    `select m.study_set_id, s.title as set_title, m.question_id, m.chapter_title,
            m.question_text, m.correct_answer, m.user_answer, m.explanation,
            m.source_ref, m.miss_count, m.resolved, m.last_missed_at
     from ai_study_mistakes m
     join ai_study_sets s on s.id = m.study_set_id
     where m.user_id = $1 ${filter}
     order by m.resolved asc, m.last_missed_at desc limit 200`,
    params,
  );
  return rows.map((r) => ({
    studySetId: r.study_set_id,
    setTitle: r.set_title,
    questionId: r.question_id,
    chapterTitle: r.chapter_title,
    questionText: r.question_text,
    correctAnswer: r.correct_answer,
    userAnswer: r.user_answer,
    explanation: r.explanation,
    sourceRef: r.source_ref ?? undefined,
    missCount: r.miss_count,
    resolved: r.resolved,
    lastMissedAt: iso(r.last_missed_at),
  }));
}

export async function setMistakeResolved(
  user: SessionUser,
  studySetId: string,
  questionId: string,
  resolved: boolean,
) {
  const n = await run(
    `update ai_study_mistakes set resolved = $4
     where user_id = $1 and study_set_id = $2 and question_id = $3`,
    [user.id, studySetId, questionId, resolved],
  );
  if (n === 0) throw new ApiError(404, "not_found", "Mistake entry not found.");
  return { ok: true };
}

export async function saveNotesProgress(
  user: SessionUser,
  input: {
    studySetId: string;
    active: string;
    read: string[];
    bookmarks: string[];
    scroll: Record<string, number>;
  },
) {
  const owns = await q1<{ id: string }>(
    `select id from ai_study_sets where id = $1 and user_id = $2`,
    [input.studySetId, user.id],
  );
  if (!owns) throw new ApiError(404, "not_found", "Study set not found.");
  await run(
    `insert into ai_study_notes_progress (
       user_id, study_set_id, active_chapter, read_chapters_json, bookmarks_json, scroll_json, updated_at
     ) values ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, now())
     on conflict (user_id, study_set_id) do update set
       active_chapter = excluded.active_chapter,
       read_chapters_json = excluded.read_chapters_json,
       bookmarks_json = excluded.bookmarks_json,
       scroll_json = excluded.scroll_json,
       updated_at = now()`,
    [
      user.id,
      input.studySetId,
      input.active.slice(0, 120),
      JSON.stringify(input.read),
      JSON.stringify(input.bookmarks),
      JSON.stringify(input.scroll),
    ],
  );
  return { ok: true };
}

export async function getStudyAnalytics(user: SessionUser) {
  const quota = await getUserQuota(user.id);
  const attempts = await q<{
    study_set_id: string;
    set_title: string;
    mode: string;
    total_questions: number;
    correct_count: number;
    score_pct: number;
    duration_sec: number;
    weak_topics_json: unknown;
    created_at: string;
  }>(
    `select a.study_set_id, s.title as set_title, a.mode, a.total_questions, a.correct_count,
            a.score_pct, a.duration_sec, a.weak_topics_json, a.created_at
     from ai_study_quiz_attempts a
     join ai_study_sets s on s.id = a.study_set_id
     where a.user_id = $1
     order by a.created_at desc limit 50`,
    [user.id],
  );
  const mistakes = await listMistakes(user);
  const setStats = await q1<{ count: number }>(
    `select count(*)::int as count from ai_study_sets where user_id = $1 and is_archived = false`,
    [user.id],
  );
  const cardStats = await q1<{ total: number; mastered: number }>(
    `select count(*)::int as total,
            count(*) filter (where mastery = 'mastered')::int as mastered
     from ai_study_flashcard_progress where user_id = $1`,
    [user.id],
  );
  return {
    quota,
    studySetsCount: setStats?.count ?? 0,
    cardsReviewed: cardStats?.total ?? 0,
    cardsMastered: cardStats?.mastered ?? 0,
    attempts: attempts.map((a) => ({
      studySetId: a.study_set_id,
      setTitle: a.set_title,
      mode: a.mode,
      totalQuestions: a.total_questions,
      correctCount: a.correct_count,
      scorePct: a.score_pct,
      durationSec: a.duration_sec,
      weakTopics: asJson<string[]>(a.weak_topics_json, []),
      createdAt: iso(a.created_at),
    })),
    unresolvedMistakes: mistakes.filter((m) => !m.resolved),
    resolvedMistakesCount: mistakes.filter((m) => m.resolved).length,
  };
}

/* ── AI Tutor Chat Persistence ───────────────────────────────────────────── */

export async function listChatSessions(user: SessionUser) {
  const rows = await q<{
    id: string;
    study_set_id: string | null;
    title: string;
    messages_json: unknown;
    active_mode: string;
    created_at: string;
    updated_at: string;
  }>(
    `select id, study_set_id, title, messages_json, active_mode, created_at, updated_at
     from ai_study_chat_sessions
     where user_id = $1
     order by updated_at desc limit 40`,
    [user.id],
  );
  return rows.map((r) => ({
    id: r.id,
    studySetId: r.study_set_id,
    title: r.title,
    messages: asJson<JsonObj[]>(r.messages_json, []),
    activeMode: r.active_mode,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }));
}

export async function upsertChatSession(
  user: SessionUser,
  input: {
    id: string;
    studySetId: string | null;
    title: string;
    messages: unknown[];
    activeMode: string;
  },
) {
  const owner = await q1<{ user_id: string }>(
    `select user_id from ai_study_chat_sessions where id = $1`,
    [input.id],
  );
  if (owner && owner.user_id !== user.id) {
    throw new ApiError(403, "forbidden", "Chat session belongs to another user.");
  }

  let studySetId = input.studySetId;
  if (studySetId) {
    const ownsSet = await q1<{ id: string }>(
      `select id from ai_study_sets where id = $1 and user_id = $2`,
      [studySetId, user.id],
    );
    if (!ownsSet) studySetId = null;
  }

  await run(
    `insert into ai_study_chat_sessions (
       id, user_id, study_set_id, title, messages_json, active_mode, created_at, updated_at
     ) values ($1, $2, $3, $4, $5::jsonb, $6, now(), now())
     on conflict (id) do update set
       study_set_id = excluded.study_set_id,
       title = excluded.title,
       messages_json = excluded.messages_json,
       active_mode = excluded.active_mode,
       updated_at = now()
     where ai_study_chat_sessions.user_id = $2`,
    [
      input.id,
      user.id,
      studySetId,
      (input.title || "AI Tutor Chat").slice(0, 200),
      JSON.stringify(input.messages.slice(-100)),
      input.activeMode || "tutor",
    ],
  );
  return { id: input.id, ok: true };
}

export async function deleteChatSession(user: SessionUser, sessionId: string) {
  await run(`delete from ai_study_chat_sessions where id = $1 and user_id = $2`, [
    sessionId,
    user.id,
  ]);
  return { ok: true };
}

/* ── Per-user JSON state (replaces browser localStorage) ─────────────────── */

const USER_STATE_KEY_RE = /^[a-z0-9][a-z0-9_.:-]{1,179}$/i;
const USER_STATE_PREFIXES = [
  "quiz_attempt:",
  "aplus_attempt:",
  "coach:",
  "notes_highlights:",
  "notes_reader_prefs",
  "smart_notes_mastery:",
  "flashcards_mode:",
  "exam:",
];
const MAX_USER_STATE_BYTES = 512 * 1024;

function assertValidUserStateKey(key: string): string {
  const clean = key.trim();
  if (!USER_STATE_KEY_RE.test(clean) || !USER_STATE_PREFIXES.some((p) => clean.startsWith(p))) {
    throw new ApiError(400, "invalid_state_key", "Invalid user state key.");
  }
  return clean;
}

export async function listUserState(
  user: SessionUser,
  prefixes?: string[],
): Promise<Record<string, JsonVal>> {
  const rows = await q<{ state_key: string; value_json: unknown }>(
    `select state_key, value_json from user_state where user_id = $1`,
    [user.id],
  );
  const out: Record<string, JsonVal> = {};
  for (const r of rows) {
    if (prefixes?.length && !prefixes.some((p) => r.state_key.startsWith(p))) continue;
    out[r.state_key] = r.value_json as JsonVal;
  }
  return out;
}

export async function putUserState(user: SessionUser, key: string, value: unknown) {
  const cleanKey = assertValidUserStateKey(key);
  const serialized = JSON.stringify(value ?? null);
  if (serialized.length > MAX_USER_STATE_BYTES) {
    throw new ApiError(413, "state_too_large", "State payload exceeds the 512 KB limit.");
  }
  await run(
    `insert into user_state (user_id, state_key, value_json, updated_at)
     values ($1, $2, $3::jsonb, now())
     on conflict (user_id, state_key) do update set
       value_json = excluded.value_json,
       updated_at = now()`,
    [user.id, cleanKey, serialized],
  );
  return { ok: true, key: cleanKey };
}

export async function deleteUserState(user: SessionUser, key: string) {
  const cleanKey = assertValidUserStateKey(key);
  await run(`delete from user_state where user_id = $1 and state_key = $2`, [user.id, cleanKey]);
  return { ok: true, key: cleanKey };
}

/* ── Admin Platform Overview & Curriculum Controls (RBAC: settings.manage) ─ */

/** The engine of each chapter's notes, without loading the notes themselves. */
const NOTE_CHAPTERS_SQL = `(
  select jsonb_agg(jsonb_build_object('title', c->>'title', 'engine', c->>'engine'))
    from jsonb_array_elements(
      case when jsonb_typeof(s.aplus_notes_json->'chapters') = 'array'
           then s.aplus_notes_json->'chapters' else '[]'::jsonb end
    ) as c
)`;

type NoteChapters = Array<{ title: string; engine?: string }>;

/** Saved study sets the offline engine wrote, wholly or partly, newest first. */
export async function listOfflineBuiltSets(limit = 100) {
  let rows: Array<{
    id: string;
    title: string;
    description: string;
    owner_name: string;
    owner_email: string;
    updated_at: string;
    report_engine: string | null;
    chapter_sources: unknown;
    note_chapters: unknown;
    has_snapshot?: boolean;
  }>;
  try {
    rows = await q(
      `select s.id, s.title, s.description, u.name as owner_name, u.email as owner_email,
              s.updated_at, s.data_json->'aplus'->'report'->>'engine' as report_engine,
              s.data_json->'aplus'->'chapterSources' as chapter_sources,
              ${NOTE_CHAPTERS_SQL} as note_chapters,
              (s.previous_snapshot_json is not null) as has_snapshot
         from ai_study_sets s
         join users u on u.id = s.user_id
        where s.data_json->'aplus'->'report'->>'engine' in ('offline', 'mixed')
           or s.description like 'AI-synthesized comprehensive study set covering %'
           or s.aplus_notes_json @> '{"chapters": [{"engine": "offline"}]}'::jsonb
           or s.previous_snapshot_json is not null
        order by s.updated_at desc
        limit $1`,
      [limit],
    );
  } catch {
    rows = await q(
      `select s.id, s.title, s.description, u.name as owner_name, u.email as owner_email,
              s.updated_at, s.data_json->'aplus'->'report'->>'engine' as report_engine,
              s.data_json->'aplus'->'chapterSources' as chapter_sources,
              ${NOTE_CHAPTERS_SQL} as note_chapters
         from ai_study_sets s
         join users u on u.id = s.user_id
        where s.data_json->'aplus'->'report'->>'engine' in ('offline', 'mixed')
           or s.description like 'AI-synthesized comprehensive study set covering %'
           or s.aplus_notes_json @> '{"chapters": [{"engine": "offline"}]}'::jsonb
        order by s.updated_at desc
        limit $1`,
      [limit],
    );
  }
  return rows.flatMap((r) => {
    const stored: StoredSet = {
      description: r.description,
      aplus: {
        report: { engine: (r.report_engine ?? undefined) as JobSource["source"] | undefined },
        chapterSources: asJson(r.chapter_sources, undefined),
      },
    };
    const generation = sourceOfSet(stored, asJson<NoteChapters>(r.note_chapters, []));
    const hasPreviousSnapshot = Boolean(r.has_snapshot);
    if ((!generation || generation.source === "ai") && !hasPreviousSnapshot) return [];
    return [
      {
        id: r.id,
        title: r.title,
        ownerName: r.owner_name,
        ownerEmail: r.owner_email,
        updatedAt: iso(r.updated_at),
        generation: generation ?? { source: "ai" as const, chapters: [] },
        hasPreviousSnapshot,
      },
    ];
  });
}

export async function adminGetOverview() {
  const day = new Date().toISOString().slice(0, 10);
  const [setRows, docRows, jobRows, srsStats, attemptRows, mistakeRows, quotaRows] =
    await Promise.all([
      q<{
        id: string;
        user_id: string;
        owner_name: string;
        owner_email: string;
        owner_role: string;
        folder_id: string | null;
        title: string;
        subject: string;
        course_code: string;
        description: string;
        is_favorite: boolean;
        is_archived: boolean;
        data_json: unknown;
        created_at: string;
        updated_at: string;
        last_studied_at: string;
      }>(
        `select s.id, s.user_id, u.name as owner_name, u.email as owner_email, u.role as owner_role,
                s.folder_id, s.title, s.subject, s.course_code, s.description,
                s.is_favorite, s.is_archived, s.data_json, s.created_at, s.updated_at, s.last_studied_at
         from ai_study_sets s
         join users u on u.id = s.user_id
         order by greatest(s.updated_at, s.last_studied_at) desc
         limit 200`,
      ),
      q<{
        id: string;
        user_id: string;
        study_set_id: string | null;
        owner_name: string;
        owner_email: string;
        title: string;
        file_name: string;
        file_ext: string;
        size_bytes: number;
        word_count: number;
        unit_count: number;
        unit_kind: string;
        language: string;
        ocr_pages: number;
        created_at: string;
      }>(
        `select d.id, d.user_id, d.study_set_id, u.name as owner_name, u.email as owner_email,
                d.title, d.file_name, d.file_ext, d.size_bytes, d.word_count,
                d.unit_count, d.unit_kind, d.language, d.ocr_pages, d.created_at
         from ai_study_documents d
         join users u on u.id = d.user_id
         order by d.created_at desc
         limit 150`,
      ),
      q<{
        id: string;
        user_id: string;
        study_set_id: string | null;
        owner_name: string;
        owner_email: string;
        file_name: string;
        file_size: number;
        status: string;
        stage: string;
        percent: number;
        message: string;
        tasks_json: unknown;
        stages_json: unknown;
        logs_json: unknown;
        error: string | null;
        fallback_reason?: string | null;
        retry_count?: number;
        next_retry_at?: string | null;
        created_at: string;
        updated_at: string;
        generation_json: unknown;
        results_json: unknown;
      }>(
        `select j.id, j.user_id, j.study_set_id, u.name as owner_name, u.email as owner_email,
                j.file_name, j.file_size, j.status, j.stage, j.percent, j.message,
                j.tasks_json, j.stages_json, j.logs_json, j.error,
                j.fallback_reason, j.retry_count, j.next_retry_at,
                j.created_at, j.updated_at,
                j.generation_json,
                case when j.generation_json is null then j.results_json end as results_json
         from ai_study_jobs j
         join users u on u.id = j.user_id
         order by j.updated_at desc
         limit 80`,
      ).catch(() =>
        q<{
          id: string;
          user_id: string;
          study_set_id: string | null;
          owner_name: string;
          owner_email: string;
          file_name: string;
          file_size: number;
          status: string;
          stage: string;
          percent: number;
          message: string;
          tasks_json: unknown;
          stages_json: unknown;
          logs_json: unknown;
          error: string | null;
          created_at: string;
          updated_at: string;
          generation_json: unknown;
          results_json: unknown;
        }>(
          `select j.id, j.user_id, j.study_set_id, u.name as owner_name, u.email as owner_email,
                  j.file_name, j.file_size, j.status, j.stage, j.percent, j.message,
                  j.tasks_json, j.stages_json, j.logs_json, j.error, j.created_at, j.updated_at,
                  j.generation_json,
                  case when j.generation_json is null then j.results_json end as results_json
           from ai_study_jobs j
           join users u on u.id = j.user_id
           order by j.updated_at desc
           limit 80`,
        ),
      ),
      q1<{
        mastered: number;
        familiar: number;
        learning: number;
        unfamiliar: number;
        total: number;
      }>(
        `select count(*)::int as total,
                count(*) filter (where mastery = 'mastered')::int as mastered,
                count(*) filter (where mastery = 'familiar')::int as familiar,
                count(*) filter (where mastery = 'learning')::int as learning,
                count(*) filter (where mastery = 'unfamiliar')::int as unfamiliar
         from ai_study_flashcard_progress`,
      ),
      q<{
        id: string;
        user_id: string;
        owner_name: string;
        study_set_id: string;
        set_title: string;
        mode: string;
        total_questions: number;
        correct_count: number;
        score_pct: number;
        duration_sec: number;
        weak_topics_json: unknown;
        created_at: string;
      }>(
        `select a.id, a.user_id, u.name as owner_name, a.study_set_id, s.title as set_title,
                a.mode, a.total_questions, a.correct_count, a.score_pct, a.duration_sec,
                a.weak_topics_json, a.created_at
         from ai_study_quiz_attempts a
         join users u on u.id = a.user_id
         join ai_study_sets s on s.id = a.study_set_id
         order by a.created_at desc
         limit 100`,
      ),
      q<{
        chapter_title: string;
        unresolved_count: number;
        resolved_count: number;
        sample_question: string;
      }>(
        `select chapter_title,
                count(*) filter (where not resolved)::int as unresolved_count,
                count(*) filter (where resolved)::int as resolved_count,
                max(question_text) as sample_question
         from ai_study_mistakes
         group by chapter_title
         order by unresolved_count desc, count(*) desc
         limit 30`,
      ),
      q<{
        user_id: string;
        name: string;
        email: string;
        ai_calls: number;
        tokens_est: number;
        uploads_count: number;
        updated_at: string;
      }>(
        `select q.user_id, u.name, u.email, q.ai_calls, q.tokens_est, q.uploads_count, q.updated_at
         from ai_study_usage_quotas q
         join users u on u.id = q.user_id
         where q.usage_date = $1::date
         order by q.ai_calls desc, q.uploads_count desc
         limit 40`,
        [day],
      ),
    ]);

  const docsBySet = new Map<string, number>();
  let totalWords = 0;
  for (const d of docRows) {
    totalWords += Number(d.word_count || 0);
    if (d.study_set_id) docsBySet.set(d.study_set_id, (docsBySet.get(d.study_set_id) ?? 0) + 1);
  }

  let totalFlashcards = 0;
  let totalQuizzes = 0;
  let totalWritten = 0;
  let totalFillBlanks = 0;
  const subjectCounts: Record<string, number> = {};
  const setMasteryCounts = { mastered: 0, familiar: 0, learning: 0, unfamiliar: 0 };

  const sets = setRows.map((r) => {
    const data = asJson<JsonObj>(r.data_json, {});
    const flashcards = Array.isArray(data.flashcards) ? data.flashcards : [];
    const quizzes = Array.isArray(data.quizzes) ? data.quizzes : [];
    const writtenTests = Array.isArray(data.writtenTests) ? data.writtenTests : [];
    const fillBlanks = Array.isArray(data.fillBlanks) ? data.fillBlanks : [];
    totalFlashcards += flashcards.length;
    totalQuizzes += quizzes.length;
    totalWritten += writtenTests.length;
    totalFillBlanks += fillBlanks.length;
    const subj = r.subject || "General";
    subjectCounts[subj] = (subjectCounts[subj] || 0) + 1;

    for (const rawCard of flashcards) {
      const c =
        rawCard && typeof rawCard === "object" && !Array.isArray(rawCard)
          ? (rawCard as JsonObj)
          : null;
      if (c?.mastery === "mastered") setMasteryCounts.mastered++;
      else if (c?.mastery === "familiar") setMasteryCounts.familiar++;
      else if (c?.mastery === "learning") setMasteryCounts.learning++;
      else setMasteryCounts.unfamiliar++;
    }

    return {
      ...data,
      id: r.id,
      ownerId: r.user_id,
      ownerName: r.owner_name,
      ownerEmail: r.owner_email,
      ownerRole: r.owner_role,
      documentsCount: docsBySet.get(r.id) ?? 0,
      folderId: r.folder_id ?? undefined,
      title: r.title,
      subject: r.subject,
      courseCode: r.course_code,
      description: r.description,
      isFavorite: r.is_favorite,
      isArchived: r.is_archived,
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      lastStudiedAt: iso(r.last_studied_at),
    };
  });

  const avgQuizScorePct =
    attemptRows.length > 0
      ? Math.round(attemptRows.reduce((acc, a) => acc + a.score_pct, 0) / attemptRows.length)
      : 0;
  let callsToday = 0;
  let uploadsToday = 0;
  let tokensToday = 0;
  for (const qRow of quotaRows) {
    callsToday += qRow.ai_calls;
    uploadsToday += qRow.uploads_count;
    tokensToday += qRow.tokens_est;
  }

  let unresolvedMistakes = 0;
  let resolvedMistakes = 0;
  for (const m of mistakeRows) {
    unresolvedMistakes += m.unresolved_count;
    resolvedMistakes += m.resolved_count;
  }

  const useRealSrs = (srsStats?.total ?? 0) > 0;
  const masteryDistribution = useRealSrs
    ? {
        mastered: srsStats!.mastered,
        familiar: srsStats!.familiar,
        learning: srsStats!.learning,
        unfamiliar: srsStats!.unfamiliar,
        totalReviewed: srsStats!.total,
      }
    : { ...setMasteryCounts, totalReviewed: totalFlashcards };

  return {
    summary: {
      totalSets: sets.length,
      totalDocuments: docRows.length,
      totalWords,
      totalFlashcards,
      totalQuizzes,
      totalWritten,
      totalFillBlanks,
      totalAttempts: attemptRows.length,
      avgQuizScorePct,
      unresolvedMistakes,
      resolvedMistakes,
      callsToday,
      uploadsToday,
      tokensToday,
    },
    masteryDistribution,
    subjectCounts,
    topWeakTopics: mistakeRows.map((m) => ({
      topic: m.chapter_title,
      unresolvedCount: m.unresolved_count,
      resolvedCount: m.resolved_count,
      sampleQuestion: m.sample_question,
    })),
    sets,
    documents: docRows.map((d) => ({
      id: d.id,
      studySetId: d.study_set_id ?? undefined,
      ownerName: d.owner_name,
      ownerEmail: d.owner_email,
      title: d.title,
      fileName: d.file_name,
      fileExt: d.file_ext,
      sizeBytes: Number(d.size_bytes),
      wordCount: d.word_count,
      unitCount: d.unit_count,
      unitKind: d.unit_kind,
      language: d.language,
      ocrPages: d.ocr_pages,
      createdAt: iso(d.created_at),
    })),
    jobs: jobRows.map((j) => ({
      id: j.id,
      userId: j.user_id,
      ownerName: j.owner_name,
      ownerEmail: j.owner_email,
      studySetId: j.study_set_id ?? undefined,
      fileName: j.file_name,
      fileSize: Number(j.file_size),
      status: j.status,
      stage: j.stage,
      percent: j.percent,
      message: j.message,
      tasks: asJson<Record<string, string>>(j.tasks_json, {}),
      stages: asJson<Record<string, string>>(j.stages_json, {}),
      logs: asJson<Array<{ t?: number; msg?: string }>>(j.logs_json, []),
      error: j.error ?? undefined,
      fallbackReason: ("fallback_reason" in j ? j.fallback_reason : null) ?? undefined,
      retryCount: "retry_count" in j ? Number(j.retry_count ?? 0) : 0,
      nextRetryAt: "next_retry_at" in j && j.next_retry_at ? iso(j.next_retry_at) : undefined,
      // Saved on newer jobs; older ones are read from what they stored.
      generation:
        asJson<JobSource | null>(j.generation_json, null) ??
        sourceOfResults(asJson<Record<string, ChunkResult>>(j.results_json, {})),
      createdAt: iso(j.created_at),
      updatedAt: iso(j.updated_at),
    })),
    recentAttempts: attemptRows.map((a) => ({
      id: a.id,
      ownerName: a.owner_name,
      studySetId: a.study_set_id,
      setTitle: a.set_title,
      mode: a.mode,
      totalQuestions: a.total_questions,
      correctCount: a.correct_count,
      scorePct: a.score_pct,
      durationSec: a.duration_sec,
      weakTopics: asJson<string[]>(a.weak_topics_json, []),
      createdAt: iso(a.created_at),
    })),
    quotasToday: quotaRows.map((r) => ({
      userId: r.user_id,
      name: r.name,
      email: r.email,
      aiCalls: r.ai_calls,
      tokensEst: r.tokens_est,
      uploadsCount: r.uploads_count,
      updatedAt: iso(r.updated_at),
    })),
    offlineSets: await listOfflineBuiltSets(100),
  };
}

export async function adminGetSetDetail(setId: string) {
  const row = await q1<{
    id: string;
    user_id: string;
    folder_id: string | null;
    title: string;
    subject: string;
    course_code: string;
    description: string;
    is_favorite: boolean;
    is_archived: boolean;
    data_json: unknown;
    aplus_notes_json: unknown;
    aplus_exam_json: unknown;
    created_at: string;
    updated_at: string;
    last_studied_at: string;
  }>(
    `select id, user_id, folder_id, title, subject, course_code, description,
            is_favorite, is_archived, data_json, aplus_notes_json, aplus_exam_json,
            created_at, updated_at, last_studied_at
     from ai_study_sets where id = $1`,
    [setId],
  );
  if (!row) throw new ApiError(404, "not_found", "Study set not found.");
  const docs = await q<{
    id: string;
    file_name: string;
    file_ext: string;
    size_bytes: number;
    word_count: number;
    unit_count: number;
    unit_kind: string;
    language: string;
    extracted_text: string;
  }>(
    `select id, file_name, file_ext, size_bytes, word_count, unit_count, unit_kind, language, extracted_text
     from ai_study_documents where study_set_id = $1 order by created_at asc`,
    [setId],
  );
  const parsed = asJson<JsonObj>(row.data_json, {});
  return {
    ...parsed,
    id: row.id,
    ownerId: row.user_id,
    folderId: row.folder_id ?? undefined,
    title: row.title,
    subject: row.subject,
    courseCode: row.course_code,
    description: row.description,
    isFavorite: row.is_favorite,
    isArchived: row.is_archived,
    aplusNotes: asJson<JsonObj | null>(row.aplus_notes_json, null),
    aplusExam: asJson<JsonObj | null>(row.aplus_exam_json, null),
    documents: docs.map((d) => ({
      id: d.id,
      fileName: d.file_name,
      fileExt: d.file_ext,
      sizeBytes: Number(d.size_bytes),
      wordCount: d.word_count,
      unitCount: d.unit_count,
      unitKind: d.unit_kind,
      language: d.language,
      extractedText: d.extracted_text.slice(0, 60_000),
    })),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    lastStudiedAt: iso(row.last_studied_at),
  };
}

export async function adminSaveStudySet(
  ctx: Ctx,
  actor: SessionUser,
  input: PersistedStudySetPayload,
) {
  if (!input.id || input.id.length > 120) {
    throw new ApiError(400, "invalid_id", "Invalid study set id.");
  }
  const existing = await q1<{
    user_id: string;
    data_json: unknown;
    aplus_exam_json: unknown;
  }>(`select user_id, data_json, aplus_exam_json from ai_study_sets where id = $1`, [input.id]);
  const ownerId = existing?.user_id ?? actor.id;
  const safeData = existing
    ? preserveRedactedFillBlanks(input.data ?? {}, asJson<JsonObj>(existing.data_json, {}))
    : (input.data ?? {});
  const safeExam =
    input.aplusExam !== undefined
      ? existing
        ? preserveRedactedAplusExam(
            input.aplusExam as { questions?: unknown[] } | null,
            asJson<{ questions?: unknown[] } | null>(existing.aplus_exam_json, null),
          )
        : input.aplusExam
      : undefined;

  let folderId: string | null = input.folderId?.trim() || null;
  if (folderId) {
    const validFolder = await q1<{ id: string }>(
      `select id from ai_study_folders where id = $1 and user_id = $2`,
      [folderId, ownerId],
    );
    if (!validFolder) folderId = null;
  }

  await run(
    `insert into ai_study_sets (
       id, user_id, folder_id, title, subject, course_code, description,
       is_favorite, is_archived, data_json, aplus_notes_json, aplus_exam_json,
       created_at, updated_at, last_studied_at
     ) values (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12::jsonb,
       coalesce($13::timestamptz, now()), now(), coalesce($14::timestamptz, now())
     )
     on conflict (id) do update set
       title = excluded.title,
       subject = excluded.subject,
       course_code = excluded.course_code,
       description = excluded.description,
       is_favorite = excluded.is_favorite,
       is_archived = excluded.is_archived,
       data_json = excluded.data_json,
       aplus_notes_json = coalesce(excluded.aplus_notes_json, ai_study_sets.aplus_notes_json),
       aplus_exam_json = coalesce(excluded.aplus_exam_json, ai_study_sets.aplus_exam_json),
       updated_at = now()`,
    [
      input.id,
      ownerId,
      folderId,
      (input.title || "Untitled Study Set").slice(0, 240),
      (input.subject || "General").slice(0, 120),
      (input.courseCode || "GEN 1000").slice(0, 60),
      (input.description || "").slice(0, 2000),
      Boolean(input.isFavorite),
      Boolean(input.isArchived),
      JSON.stringify(safeData),
      input.aplusNotes !== undefined ? JSON.stringify(input.aplusNotes) : null,
      safeExam !== undefined ? JSON.stringify(safeExam) : null,
      input.createdAt || null,
      input.lastStudiedAt || null,
    ],
  );
  await audit(
    ctx,
    existing ? "ai_study.admin_set_updated" : "ai_study.admin_set_created",
    { type: "ai_study_set", id: input.id },
    `${existing ? "Updated" : "Created"} AI study set "${(input.title || input.id).slice(0, 80)}"`,
  );
  return { id: input.id, ok: true };
}

export async function adminDeleteStudySet(ctx: Ctx, _actor: SessionUser, setId: string) {
  const existing = await q1<{ id: string; title: string }>(
    `select id, title from ai_study_sets where id = $1`,
    [setId],
  );
  if (!existing) throw new ApiError(404, "not_found", "Study set not found.");
  await tx(async (db) => {
    await db.query(`delete from ai_study_documents where study_set_id = $1`, [setId]);
    await db.query(`delete from ai_study_jobs where study_set_id = $1`, [setId]);
    await db.query(`delete from ai_study_sets where id = $1`, [setId]);
  });
  await audit(
    ctx,
    "ai_study.admin_set_deleted",
    { type: "ai_study_set", id: setId },
    `Admin deleted AI study set "${existing.title}"`,
  );
  return { id: setId, ok: true };
}

export async function adminDeleteJob(ctx: Ctx, _actor: SessionUser, jobId: string) {
  await run(`delete from ai_study_jobs where id = $1`, [jobId]);
  await audit(
    ctx,
    "ai_study.admin_job_deleted",
    { type: "ai_study_job", id: jobId },
    "Dismissed AI study job",
  );
  return { ok: true };
}

/** Generate a side-by-side Rebuild with AI preview without modifying the database. */
export async function adminPreviewRebuildStudySet(setId: string) {
  const row = await q1<{
    id: string;
    user_id: string;
    title: string;
    description: string;
    data_json: unknown;
    aplus_notes_json: unknown;
    aplus_exam_json: unknown;
  }>(
    `select id, user_id, title, description, data_json, aplus_notes_json, aplus_exam_json
       from ai_study_sets where id = $1`,
    [setId],
  );
  if (!row) throw new ApiError(404, "not_found", "Study set not found.");
  const docs = await q<{ extracted_text: string; file_name: string }>(
    `select extracted_text, file_name from ai_study_documents where study_set_id = $1 order by created_at asc`,
    [setId],
  );
  const extractedText = docs
    .map((d) => d.extracted_text)
    .filter(Boolean)
    .join("\n\n");
  if (!extractedText.trim()) {
    throw new ApiError(
      400,
      "missing_source",
      "No extracted source document text is stored for this study set. Re-upload the file to rebuild.",
    );
  }
  const existingData = asJson<Record<string, unknown>>(row.data_json, {});
  const oldNotes = asJson<{ chapters?: Array<{ title?: string }> }>(row.aplus_notes_json, {});
  const oldChapters = (oldNotes.chapters ?? [])
    .map((c) => String(c.title ?? "").trim())
    .filter(Boolean);
  const { buildVerifiedStudyMaterials } = await import("./ai-study-queue.server");
  const built = await buildVerifiedStudyMaterials({
    extractedText,
    courseTitle: row.title,
    userId: row.user_id,
    existing: {
      flashcards: Array.isArray(existingData.flashcards)
        ? (existingData.flashcards as Array<{ id: string; front: string; back: string }>)
        : [],
      quizzes: Array.isArray(existingData.quizzes)
        ? (existingData.quizzes as Array<{ id: string; question: string; options?: string[] }>)
        : [],
      writtenTests: Array.isArray(existingData.writtenTests)
        ? (existingData.writtenTests as Array<{ id: string; prompt: string; modelAnswer: string }>)
        : [],
      fillBlanks: Array.isArray(existingData.fillBlanks)
        ? (existingData.fillBlanks as Array<{
            id: string;
            sentenceWithBlank: string;
            blankAnswer: string;
          }>)
        : [],
    },
  });
  if (!built.ok) {
    throw new ApiError(503, "ai_unavailable", built.error);
  }
  const oldFlashcardIds = new Set(
    (Array.isArray(existingData.flashcards) ? existingData.flashcards : []).map(
      (f: { id?: string }) => String(f?.id ?? ""),
    ),
  );
  const preservedCardIds = built.flashcards.filter((f) => oldFlashcardIds.has(String(f.id))).length;
  return {
    setId: row.id,
    title: row.title,
    oldSummary: {
      chapters: oldChapters,
      flashcards: Array.isArray(existingData.flashcards) ? existingData.flashcards.length : 0,
      quizzes: Array.isArray(existingData.quizzes) ? existingData.quizzes.length : 0,
      writtenTests: Array.isArray(existingData.writtenTests) ? existingData.writtenTests.length : 0,
      fillBlanks: Array.isArray(existingData.fillBlanks) ? existingData.fillBlanks.length : 0,
    },
    newSummary: {
      chapters: built.chapters.map((c) => c.title),
      flashcards: built.flashcards.length,
      quizzes: built.quizzes.length,
      writtenTests: built.writtenTests.length,
      fillBlanks: built.fillBlanks.length,
      preservedCardIds,
      rejectedCount: built.rejectedCount,
      rejectedReasons: built.rejectedReasons,
      regeneratedCount: built.regeneratedCount,
      duplicatesRemoved: built.duplicatesRemoved,
      providersUsed: built.providersUsed,
      fallbackReason: built.fallbackReason ?? null,
    },
    preview: built,
  };
}

/**
 * Atomically saves the previous study set into `previous_snapshot_json` and applies the verified
 * rebuilt payload without deleting student progress tables.
 */
export async function adminApplyRebuildStudySet(
  ctx: Ctx,
  _actor: SessionUser,
  setId: string,
  preview: Record<string, unknown>,
) {
  const row = await q1<{
    id: string;
    title: string;
    description: string;
    data_json: unknown;
    aplus_notes_json: unknown;
    aplus_exam_json: unknown;
  }>(
    `select id, title, description, data_json, aplus_notes_json, aplus_exam_json
       from ai_study_sets where id = $1`,
    [setId],
  );
  if (!row) throw new ApiError(404, "not_found", "Study set not found.");
  const existingData = asJson<Record<string, unknown>>(row.data_json, {});
  const chapters = Array.isArray(preview.chapters) ? preview.chapters : [];
  const notesChapters = Array.isArray(preview.notesChapters) ? preview.notesChapters : [];
  const flashcards = Array.isArray(preview.flashcards) ? preview.flashcards : [];
  const quizzes = Array.isArray(preview.quizzes) ? preview.quizzes : [];
  const writtenTests = Array.isArray(preview.writtenTests) ? preview.writtenTests : [];
  const fillBlanks = Array.isArray(preview.fillBlanks) ? preview.fillBlanks : [];
  const examQuestions = Array.isArray(preview.examQuestions) ? preview.examQuestions : [];
  if (!notesChapters.length && !flashcards.length && !quizzes.length) {
    throw new ApiError(400, "invalid_preview", "Rebuild preview contains no valid content.");
  }

  const snapshot = {
    title: row.title,
    description: row.description,
    data: existingData,
    aplusNotes: asJson(row.aplus_notes_json, null),
    aplusExam: asJson(row.aplus_exam_json, null),
    savedAt: new Date().toISOString(),
  };

  const chapterSources = chapters.map((ch: { title?: string }) => ({
    title: String(ch?.title ?? "Section"),
    source: "ai" as const,
    offline: [] as string[],
  }));
  const nextData = {
    ...existingData,
    flashcards,
    quizzes,
    writtenTests,
    fillBlanks,
    aplus: {
      ...((existingData.aplus as Record<string, unknown> | undefined) ?? {}),
      chapters,
      chapterSources,
      generatedAt: new Date().toISOString(),
      report: {
        ...(((existingData.aplus as Record<string, unknown> | undefined)?.report as
          | Record<string, unknown>
          | undefined) ?? {}),
        engine: "ai",
        removed: {
          cards: Number(preview.rejectedCount ?? 0),
          questions: Number(preview.duplicatesRemoved ?? 0),
        },
      },
    },
  };
  const nextDesc = `AI-rebuilt & validated study set: ${chapters.length} chapter(s), ${flashcards.length} flashcards, ${quizzes.length} MCQs.`;

  await tx(async (db) => {
    await db.query(
      `update ai_study_sets
          set previous_snapshot_json = $2::jsonb,
              data_json = $3::jsonb,
              aplus_notes_json = $4::jsonb,
              aplus_exam_json = $5::jsonb,
              description = $6,
              updated_at = now()
        where id = $1`,
      [
        setId,
        JSON.stringify(snapshot),
        JSON.stringify(nextData),
        JSON.stringify({ chapters: notesChapters }),
        JSON.stringify({ questions: examQuestions }),
        nextDesc,
      ],
    );
    await db.query(
      `update ai_study_jobs
          set status = 'done',
              stage = 'done',
              percent = 100,
              message = 'Rebuilt with AI by admin',
              generation_json = $2::jsonb,
              error = null,
              updated_at = now()
        where study_set_id = $1`,
      [
        setId,
        JSON.stringify({
          source: "ai",
          sections: notesChapters.length,
          offlineSections: 0,
          chapters: chapterSources,
        }),
      ],
    );
  });
  await audit(
    ctx,
    "ai_study.admin_set_rebuilt",
    { type: "ai_study_set", id: setId },
    `Rebuilt "${row.title}" with AI (${flashcards.length} cards, ${quizzes.length} MCQs)`,
  );
  return { ok: true, setId };
}

/** Reversibly restore the previous snapshot saved before the last Rebuild with AI. */
export async function adminRestoreStudySetSnapshot(ctx: Ctx, _actor: SessionUser, setId: string) {
  const row = await q1<{
    id: string;
    title: string;
    description: string;
    data_json: unknown;
    aplus_notes_json: unknown;
    aplus_exam_json: unknown;
    previous_snapshot_json: unknown;
  }>(
    `select id, title, description, data_json, aplus_notes_json, aplus_exam_json, previous_snapshot_json
       from ai_study_sets where id = $1`,
    [setId],
  );
  if (!row) throw new ApiError(404, "not_found", "Study set not found.");
  const snap = asJson<{
    title?: string;
    description?: string;
    data?: Record<string, unknown>;
    aplusNotes?: unknown;
    aplusExam?: unknown;
  } | null>(row.previous_snapshot_json, null);
  if (!snap?.data) {
    throw new ApiError(404, "no_snapshot", "No previous snapshot is available to restore.");
  }
  const currentAsPrev = {
    title: row.title,
    description: row.description,
    data: asJson(row.data_json, {}),
    aplusNotes: asJson(row.aplus_notes_json, null),
    aplusExam: asJson(row.aplus_exam_json, null),
    savedAt: new Date().toISOString(),
  };
  await run(
    `update ai_study_sets
        set title = $2,
            description = $3,
            data_json = $4::jsonb,
            aplus_notes_json = $5::jsonb,
            aplus_exam_json = $6::jsonb,
            previous_snapshot_json = $7::jsonb,
            updated_at = now()
      where id = $1`,
    [
      setId,
      snap.title ?? row.title,
      snap.description ?? row.description,
      JSON.stringify(snap.data),
      snap.aplusNotes !== undefined && snap.aplusNotes !== null
        ? JSON.stringify(snap.aplusNotes)
        : null,
      snap.aplusExam !== undefined && snap.aplusExam !== null
        ? JSON.stringify(snap.aplusExam)
        : null,
      JSON.stringify(currentAsPrev),
    ],
  );
  await audit(
    ctx,
    "ai_study.admin_set_restored",
    { type: "ai_study_set", id: setId },
    `Restored previous version of "${row.title}"`,
  );
  return { ok: true, setId };
}
