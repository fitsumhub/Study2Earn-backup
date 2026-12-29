/**
 * Authenticated, Zod-validated server functions for persistent per-user AI Study data
 * stored in PostgreSQL / PGlite. Every handler enforces `requireUser(ctx)` and scopes
 * all queries to `user.id` for strict user data isolation.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  svc: await import("../../server/services/ai-study.server"),
  rl: await import("../../server/security/ratelimit.server"),
});

const idStr = z.string().trim().min(1).max(120);
const shortStr = (max = 240) => z.string().max(max);

const saveSetSchema = z.object({
  id: idStr,
  folderId: z.string().max(120).optional(),
  title: shortStr(240),
  subject: shortStr(120).optional(),
  courseCode: shortStr(60).optional(),
  description: shortStr(2000).optional(),
  isFavorite: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  data: z.record(z.string(), z.any()),
  aplusNotes: z.any().optional(),
  aplusExam: z.any().optional(),
  createdAt: shortStr(60).optional(),
  updatedAt: shortStr(60).optional(),
  lastStudiedAt: shortStr(60).optional(),
});

const saveDocSchema = z.object({
  id: idStr.optional(),
  studySetId: z.string().max(120).nullable().optional(),
  fileName: z.string().trim().min(1).max(240),
  sizeBytes: z
    .number()
    .int()
    .min(1)
    .max(100 * 1024 * 1024),
  mimeType: z.string().max(120).optional(),
  sha256: z.string().max(128).optional(),
  extractedText: z.string().min(10).max(1_600_000),
  unitCount: z.number().int().min(0).max(5000).optional(),
  unitKind: z.enum(["page", "slide", "section"]).optional(),
  language: z.enum(["en", "am"]).optional(),
  ocrPages: z.number().int().min(0).max(1000).optional(),
  chapters: z.array(z.any()).max(500).optional(),
});

const upsertJobSchema = z.object({
  id: idStr,
  studySetId: z.string().max(120).nullable().optional(),
  documentId: z.string().max(120).nullable().optional(),
  fingerprint: z.string().min(1).max(128),
  fileName: z.string().min(1).max(240),
  fileSize: z
    .number()
    .int()
    .min(0)
    .max(100 * 1024 * 1024),
  status: z.enum(["running", "queued", "done", "partial", "failed", "cancelled"]),
  stage: z.string().min(1).max(40),
  percent: z.number().min(0).max(100),
  message: z.string().max(400).optional(),
  folderId: z.string().max(120).optional(),
  tasks: z.record(z.string(), z.any()).optional(),
  stages: z.record(z.string(), z.any()).optional(),
  info: z.any().optional(),
  results: z.record(z.string(), z.any()).optional(),
  generation: z
    .object({
      source: z.enum(["ai", "mixed", "offline"]),
      sections: z.number().int().min(0).max(5000),
      offlineSections: z.number().int().min(0).max(5000),
      chapters: z
        .array(
          z.object({
            title: z.string().max(300),
            source: z.enum(["ai", "mixed", "offline"]),
            offline: z.array(z.enum(["notes", "cards", "questions"])).max(3),
          }),
        )
        .max(500),
    })
    .optional(),
  logs: z.array(z.any()).max(100).optional(),
  error: z.string().max(1000).nullable().optional(),
  fallbackReason: z.string().max(800).nullable().optional(),
  retryCount: z.number().int().min(0).max(50).optional(),
  nextRetryAt: z.string().max(60).nullable().optional(),
});

const flashcardProgressSchema = z.object({
  studySetId: idStr,
  cardId: idStr,
  mastery: z.enum(["unfamiliar", "learning", "familiar", "mastered"]),
  reviewCount: z.number().int().min(0).max(100_000),
  starred: z.boolean(),
  srs: z
    .object({
      due: z.number().finite(),
      interval: z.number().int().min(0).max(36500),
      ease: z.number().min(1).max(5),
      reps: z.number().int().min(0).max(100_000),
    })
    .optional(),
});

const quizAttemptSchema = z.object({
  id: idStr.optional(),
  studySetId: idStr,
  mode: z.string().min(1).max(40),
  totalQuestions: z.number().int().min(1).max(500),
  correctCount: z.number().int().min(0).max(500),
  scorePct: z.number().int().min(0).max(100),
  durationSec: z.number().int().min(0).max(86400),
  weakTopics: z.array(z.string().max(200)).max(100),
  wrongIds: z.array(z.string().max(120)).max(500),
  masteredIds: z.array(z.string().max(120)).max(500).optional(),
  mistakes: z
    .array(
      z.object({
        questionId: idStr,
        chapterTitle: z.string().max(200),
        questionText: z.string().max(2000),
        correctAnswer: z.string().max(1000),
        userAnswer: z.string().max(1000),
        explanation: z.string().max(2000),
        sourceRef: z.string().max(120).optional(),
      }),
    )
    .max(200)
    .optional(),
  details: z.any().optional(),
});

const notesProgressSchema = z.object({
  studySetId: idStr,
  active: z.string().max(120),
  read: z.array(z.string().max(120)).max(500),
  bookmarks: z.array(z.string().max(160)).max(500),
  scroll: z.record(z.string(), z.number().finite()).default({}),
});

const chatSessionSchema = z.object({
  id: idStr,
  studySetId: z.string().max(120).nullable(),
  title: z.string().max(200),
  messages: z.array(z.any()).max(120),
  activeMode: z.enum(["tutor", "notes", "flashcards", "quiz"]),
});

export const listAiStudyStateFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, svc } = await mods();
  return apiRun(async (ctx) => {
    const user = ctxMod.requireUser(ctx);
    const [studyData, folders, jobs, analytics, chatSessions, userState] = await Promise.all([
      svc.listStudySets(user),
      svc.listFolders(user),
      svc.listJobs(user),
      svc.getStudyAnalytics(user),
      svc.listChatSessions(user),
      svc.listUserState(user),
    ]);
    return { ...studyData, folders, jobs, analytics, chatSessions, userState };
  });
});

export const getAiStudySetDetailFn = createServerFn({ method: "POST" })
  .validator(input<{ setId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const { setId } = parse(z.object({ setId: idStr }), data);
      return svc.getStudySetDetail(user, setId);
    });
  });

export const saveAiStudySetFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof saveSetSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc, rl } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      rl.enforceRate(`ai-db-write:${user.id}`, 120, 60_000, "save requests");
      const v = parse(saveSetSchema, data);
      return svc.saveStudySet(user, v);
    });
  });

export const deleteAiStudySetFn = createServerFn({ method: "POST" })
  .validator(input<{ setId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc, rl } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      rl.enforceRate(`ai-db-del:${user.id}`, 30, 60_000, "delete requests");
      const { setId } = parse(z.object({ setId: idStr }), data);
      return svc.deleteStudySet(ctx, user, setId);
    });
  });

export const saveAiStudyDocumentFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof saveDocSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc, rl } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      rl.enforceRate(`ai-doc-upload:${user.id}`, 25, 60_000, "document uploads");
      const v = parse(saveDocSchema, data);
      return svc.saveDocument(ctx, user, v);
    });
  });

export const checkDuplicateDocumentFn = createServerFn({ method: "POST" })
  .validator(input<{ sha256: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const { sha256 } = parse(z.object({ sha256: z.string().min(1).max(128) }), data);
      return svc.findDuplicateDocument(user, sha256);
    });
  });

export const upsertAiStudyJobFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof upsertJobSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(upsertJobSchema, data);
      return svc.upsertJob(user, v);
    });
  });

export const getAiStudyJobDetailFn = createServerFn({ method: "POST" })
  .validator(input<{ jobId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const { jobId } = parse(z.object({ jobId: idStr }), data);
      return svc.getJobDetail(user, jobId);
    });
  });

export const deleteAiStudyJobFn = createServerFn({ method: "POST" })
  .validator(input<{ jobId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const { jobId } = parse(z.object({ jobId: idStr }), data);
      return svc.deleteJob(user, jobId);
    });
  });

export const createAiStudyFolderFn = createServerFn({ method: "POST" })
  .validator(input<{ id?: string; name: string; color?: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(
        z.object({
          id: z.string().max(120).optional(),
          name: z.string().trim().min(1).max(80),
          color: z.string().max(20).optional(),
        }),
        data,
      );
      return svc.createFolder(user, v);
    });
  });

export const syncFlashcardProgressFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof flashcardProgressSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(flashcardProgressSchema, data);
      return svc.syncFlashcardProgress(user, v);
    });
  });

export const recordAiStudyQuizAttemptFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof quizAttemptSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(quizAttemptSchema, data);
      return svc.recordQuizAttempt(user, v);
    });
  });

export const listAiStudyMistakesFn = createServerFn({ method: "POST" })
  .validator(input<{ studySetId?: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(z.object({ studySetId: z.string().max(120).optional() }), data ?? {});
      return svc.listMistakes(user, v.studySetId);
    });
  });

export const resolveAiStudyMistakeFn = createServerFn({ method: "POST" })
  .validator(input<{ studySetId: string; questionId: string; resolved: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(
        z.object({ studySetId: idStr, questionId: idStr, resolved: z.boolean() }),
        data,
      );
      return svc.setMistakeResolved(user, v.studySetId, v.questionId, v.resolved);
    });
  });

export const saveNotesProgressFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof notesProgressSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(notesProgressSchema, data);
      return svc.saveNotesProgress(user, v);
    });
  });

export const upsertAiStudyChatSessionFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof chatSessionSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(chatSessionSchema, data);
      return svc.upsertChatSession(user, v);
    });
  });

export const deleteAiStudyChatSessionFn = createServerFn({ method: "POST" })
  .validator(input<{ sessionId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const { sessionId } = parse(z.object({ sessionId: idStr }), data);
      return svc.deleteChatSession(user, sessionId);
    });
  });

export const getUserStateFn = createServerFn({ method: "POST" })
  .validator(input<{ prefixes?: string[] } | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(
        z.object({ prefixes: z.array(z.string().max(60)).max(20).optional() }).optional(),
        data,
      );
      return svc.listUserState(user, v?.prefixes);
    });
  });

export const setUserStateFn = createServerFn({ method: "POST" })
  .validator(input<{ key: string; value: unknown }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc, rl } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      rl.enforceRate(`user-state:${user.id}`, 300, 60_000, "state updates");
      const v = parse(z.object({ key: z.string().min(2).max(180), value: z.any() }), data);
      return svc.putUserState(user, v.key, v.value);
    });
  });

export const deleteUserStateFn = createServerFn({ method: "POST" })
  .validator(input<{ key: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(z.object({ key: z.string().min(2).max(180) }), data);
      return svc.deleteUserState(user, v.key);
    });
  });

export const getAiStudyAnalyticsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, svc } = await mods();
  return apiRun(async (ctx) => {
    const user = ctxMod.requireUser(ctx);
    return svc.getStudyAnalytics(user);
  });
});

/* ── AI Study Runtime Policy & Admin Management (RBAC: academics.manage) ──── */

const aiPolicyPatchSchema = z.object({
  aiEnabled: z.boolean().optional(),
  tutorPersona: z.enum(["socratic", "strict_exam", "friendly_tutor"]).optional(),
  tutorTone: z.enum(["academic", "simplified", "exam_prep"]).optional(),
  enableAmharicSupport: z.boolean().optional(),
  maxQuestionLimit: z.number().int().min(3).max(50).optional(),
  fallbackMode: z.enum(["question_bank", "strict_error"]).optional(),
  systemPrompt: z.string().max(4000).optional(),
  suggestedPrompts: z.array(z.string().trim().min(1).max(200)).max(12).optional(),
  dailyCallLimit: z.number().int().min(20).max(5000).optional(),
  dailyUploadLimit: z.number().int().min(5).max(500).optional(),
});

/** Public-safe subset of AI Study policy returned to the student workspace (never exposes systemPrompt). */
export const getAiStudyPolicyFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, svc } = await mods();
  return apiRun(async () => {
    const p = await svc.getAiStudyPolicy();
    return {
      aiEnabled: p.aiEnabled,
      enableAmharicSupport: p.enableAmharicSupport,
      maxQuestionLimit: p.maxQuestionLimit,
      suggestedPrompts: p.suggestedPrompts,
      updatedAt: p.updatedAt,
    };
  });
});

export const adminGetAiStudyPolicyFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, svc } = await mods();
  return apiRun(async (ctx) => {
    ctxMod.requirePerm(ctx, "academics.manage");
    return svc.getAiStudyPolicy();
  });
});

export const adminSaveAiStudyPolicyFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof aiPolicyPatchSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const actor = ctxMod.requirePerm(ctx, "academics.manage");
      const patch = parse(aiPolicyPatchSchema, data ?? {});
      const saved = await svc.saveAiStudyPolicy(ctx, actor, patch);
      if (patch.aiEnabled !== undefined && !import.meta.env?.PROD) {
        try {
          const { saveAiSettings } = await import("../ai-providers-admin.server");
          saveAiSettings({ aiEnabled: patch.aiEnabled });
        } catch {
          // ignore if disk config is read-only
        }
      }
      return saved;
    });
  });

export const adminAiStudyOverviewFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, svc } = await mods();
  return apiRun(async (ctx) => {
    ctxMod.requirePerm(ctx, "academics.manage");
    return svc.adminGetOverview();
  });
});

export const adminAiStudySetDetailFn = createServerFn({ method: "POST" })
  .validator(input<{ setId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      ctxMod.requirePerm(ctx, "academics.manage");
      const { setId } = parse(z.object({ setId: idStr }), data);
      return svc.adminGetSetDetail(setId);
    });
  });

export const adminSaveAiStudySetFn = createServerFn({ method: "POST" })
  .validator(input<z.infer<typeof saveSetSchema>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const actor = ctxMod.requirePerm(ctx, "academics.manage");
      const v = parse(saveSetSchema, data);
      return svc.adminSaveStudySet(ctx, actor, v);
    });
  });

export const adminDeleteAiStudySetFn = createServerFn({ method: "POST" })
  .validator(input<{ setId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const actor = ctxMod.requirePerm(ctx, "academics.manage");
      const { setId } = parse(z.object({ setId: idStr }), data);
      return svc.adminDeleteStudySet(ctx, actor, setId);
    });
  });

export const gradeFillBlankFn = createServerFn({ method: "POST" })
  .validator(input<{ studySetId: string; blankId: string; answer: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      const v = parse(
        z.object({
          studySetId: idStr,
          blankId: idStr,
          answer: z.string().min(1).max(500),
        }),
        data,
      );
      return svc.gradeFillBlank(user, v);
    });
  });

export const adminDeleteAiStudyJobFn = createServerFn({ method: "POST" })
  .validator(input<{ jobId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const actor = ctxMod.requirePerm(ctx, "academics.manage");
      const { jobId } = parse(z.object({ jobId: idStr }), data);
      return svc.adminDeleteJob(ctx, actor, jobId);
    });
  });

export const adminPreviewRebuildStudySetFn = createServerFn({ method: "POST" })
  .validator(input<{ setId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      ctxMod.requirePerm(ctx, "academics.manage");
      const { setId } = parse(z.object({ setId: idStr }), data);
      return svc.adminPreviewRebuildStudySet(setId);
    });
  });

export const adminApplyRebuildStudySetFn = createServerFn({ method: "POST" })
  .validator(input<{ setId: string; preview: Record<string, unknown> }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const actor = ctxMod.requirePerm(ctx, "academics.manage");
      const v = parse(z.object({ setId: idStr, preview: z.record(z.string(), z.any()) }), data);
      return svc.adminApplyRebuildStudySet(ctx, actor, v.setId, v.preview);
    });
  });

export const adminRestoreStudySetSnapshotFn = createServerFn({ method: "POST" })
  .validator(input<{ setId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, svc } = await mods();
    return apiRun(async (ctx) => {
      const actor = ctxMod.requirePerm(ctx, "academics.manage");
      const { setId } = parse(z.object({ setId: idStr }), data);
      return svc.adminRestoreStudySetSnapshot(ctx, actor, setId);
    });
  });

export const adminProcessQueuedAiJobsFn = createServerFn({ method: "POST" })
  .validator(input<{ maxJobs?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod } = await mods();
    return apiRun(async (ctx) => {
      ctxMod.requirePerm(ctx, "academics.manage");
      const { maxJobs } = parse(
        z.object({ maxJobs: z.number().int().min(1).max(5).optional() }),
        data ?? {},
      );
      const { drainQueuedJobs } = await import("../../server/services/ai-study-queue.server");
      return drainQueuedJobs({ maxJobs: maxJobs ?? 2, workerId: "admin-manual" });
    });
  });
