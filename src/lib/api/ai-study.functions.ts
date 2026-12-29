import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getServerConfig } from "../config.server";
import { AI_UNAVAILABLE_MESSAGE, requireAiResult } from "../ai-result";
import { AI_TUTOR_MESSAGE_MAX_CHARS } from "../ai-study-limits";
// Admin-persisted API config — keys saved via admin UI are read from here
// so they work server-side without requiring .env edits.
import {
  resolveApiKey as resolveAdminKey,
  resolveModel as resolveAdminModel,
  resolveBaseUrl as resolveAdminBaseUrl,
} from "../admin-api-config.server";
import { loadAiSettings } from "../ai-settings-store.server";
import {
  callerBaseUrl,
  chooseModel,
  resolveAiCallParams,
  type AiCallerInput,
} from "../ai-call-params.server";

// Callers get a discriminated { ok } result and are expected to fall back to
// the local simulated question pools whenever ok is false, for any reason
// (not configured, malformed response, network/API error). The actual SDK
// usage lives in ai-study-generation.server.ts — a .server.ts module never
// included in the client bundle — imported dynamically below so those SDKs
// are only ever loaded on the server, even during dev pre-bundling.

const MAX_SOURCE_CHARS = 20000;

/** A signed-in user within the per-minute limit. The daily quota is charged per request below. */
async function requireAiUser() {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { ctxFromRequest, requireUser } = await import("../../server/auth/ctx.server");
  const { enforceRate } = await import("../../server/security/ratelimit.server");
  const { integrityRules } = await import("../../server/services/money-settings.server");
  const ctx = await ctxFromRequest(getRequest());
  const user = requireUser(ctx);
  const rules = await integrityRules().catch(() => null);
  const limit =
    rules && Number.isFinite(rules.aiRateLimitPerMinute)
      ? Math.max(1, Math.round(rules.aiRateLimitPerMinute))
      : 45;
  enforceRate(`ai-study:${user.id}`, limit, 60_000, "AI study requests");
  return user;
}

/** Staff who manage AI study: they may test any model, and are told why a request failed. */
async function managesAiStudy(user: Awaited<ReturnType<typeof requireAiUser>>) {
  const { can } = await import("../../server/auth/ctx.server");
  return can(user, "academics.manage");
}

/** True while an administrator has AI paused: then only a caller's own key may reach a provider. */
async function serverAiPaused(apiKey: string | undefined): Promise<boolean> {
  if (apiKey?.trim()) return false;
  const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
  const policy = await getAiStudyPolicy().catch(() => null);
  return Boolean(policy && !policy.aiEnabled);
}

/** Provider settings for one request. While AI is paused no server key is handed out. */
async function callParams(input: AiCallerInput) {
  await loadAiSettings();
  const params = resolveAiCallParams(input);
  return (await serverAiPaused(input.apiKey)) ? { ...params, apiKey: "" } : params;
}

/**
 * One AI request for a signed-in user. It counts against their daily limit before the work starts
 * (so parallel requests cannot slip past it) and is given back when the provider failed it.
 */
async function chargedRequest<T>(
  input: AiCallerInput & { exactModel?: boolean },
  tokens: number,
  work: (params: ReturnType<typeof resolveAiCallParams>) => Promise<T>,
  failed: (result: T) => boolean,
  metric?: { feature: string; promptSlug: string; sourceChars?: number },
) {
  const user = await requireAiUser();
  const { chargedAiCall } = await import("../../server/services/ai-study.server");
  const { isRefundable, withAiOutcome } = await import("../ai-generate.server");
  const staff = await managesAiStudy(user);
  const params = await callParams(input);
  const choice = chooseModel({
    requested: input.model,
    configured: params.model,
    exact: staff && input.exactModel,
  });
  const ownKey = Boolean(input.apiKey?.trim());
  const startedAt = Date.now();
  const run = await chargedAiCall(
    user.id,
    tokens,
    () =>
      withAiOutcome({ pinModel: choice.pinned }, () => work({ ...params, model: choice.model })),
    ({ result, outcome }) => failed(result) && isRefundable(outcome.problem, ownKey),
  );
  if (metric) {
    try {
      const { recordGenerationMetric } = await import("../../server/services/ai-prompts.server");
      const ok = !failed(run.result);
      await recordGenerationMetric({
        userId: user.id,
        feature: metric.feature,
        promptSlug: metric.promptSlug,
        provider: run.outcome.provider ?? params.provider ?? "",
        model: run.outcome.model ?? choice.model ?? "",
        ok,
        latencyMs: Date.now() - startedAt,
        tokensIn: Math.max(0, tokens),
        itemsGenerated: ok ? 1 : 0,
        sourceChars: metric.sourceChars ?? 0,
        errorMessage: ok ? undefined : (run.outcome.reason ?? "Generation failed"),
      });
    } catch {
      // Logging must never break generation.
    }
  }
  return { ...run, staff, note: choice.note };
}

/** The AI's content with the model that wrote it, or an error: never the offline filler. */
function aiContent<T extends { source?: string }>(run: {
  result: T;
  outcome: { provider?: string; model?: string; reason?: string };
  staff: boolean;
  note?: string;
}) {
  requireAiResult(run.result, run.staff ? run.outcome.reason : undefined);
  return {
    ...run.result,
    provider: run.outcome.provider,
    model: run.outcome.model,
    ...(run.note ? { modelNote: run.note } : {}),
  };
}

const notAi = (result: { source?: string }) => result.source !== "ai";

export const getAiStudyStatus = createServerFn({ method: "POST" }).handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { ctxFromRequest } = await import("../../server/auth/ctx.server");
  const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
  const ctx = await ctxFromRequest(getRequest()).catch(() => ({ user: null }));
  const policy = await getAiStudyPolicy().catch(() => null);
  await loadAiSettings();
  const config = getServerConfig();
  const enabled = policy ? policy.aiEnabled : true;
  return {
    authenticated: Boolean(ctx.user),
    aiEnabled: enabled,
    openai: enabled && (Boolean(config.openaiApiKey) || Boolean(resolveAdminKey("openai"))),
    anthropic:
      enabled && (Boolean(config.anthropicApiKey) || Boolean(resolveAdminKey("anthropic"))),
    deepseek: enabled && (Boolean(config.deepseekApiKey) || Boolean(resolveAdminKey("deepseek"))),
    groq: enabled && (Boolean(config.groqApiKey) || Boolean(resolveAdminKey("groq"))),
    gemini: enabled && (Boolean(config.geminiApiKey) || Boolean(resolveAdminKey("gemini"))),
    custom: enabled && (Boolean(config.customAiApiKey) || Boolean(resolveAdminKey("custom"))),
  };
});

export const testAiConnection = createServerFn({ method: "POST" })
  .validator(
    z.object({
      provider: z.string().max(40),
      apiKey: z.string().max(500).optional(),
      baseUrl: z.string().max(500).optional(),
      model: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { can, ctxFromRequest, requireUser } = await import("../../server/auth/ctx.server");
    const { enforceRate } = await import("../../server/security/ratelimit.server");
    const ctx = await ctxFromRequest(getRequest());
    const user = requireUser(ctx);
    enforceRate(`ai-test:${user.id}`, 15, 60_000, "connection tests");
    // Testing a key the server holds is an administrator's job; anyone else tests their own.
    if (!data.apiKey?.trim() && !can(user, "settings.manage")) {
      return { ok: false, latencyMs: 0, message: "Add your own API key to test a connection." };
    }
    await loadAiSettings();
    const config = getServerConfig();
    const { runAiConnectionTest } = await import("../ai-study-generation.server");

    // Key resolution: client UI key > admin-persisted config > server env
    let apiKey = data.apiKey?.trim();
    if (!apiKey) {
      apiKey = resolveAdminKey(data.provider);
    }
    if (!apiKey) {
      if (data.provider === "openai") apiKey = config.openaiApiKey;
      else if (data.provider === "anthropic") apiKey = config.anthropicApiKey;
      else if (data.provider === "deepseek") apiKey = config.deepseekApiKey;
      else if (data.provider === "groq") apiKey = config.groqApiKey;
      else if (data.provider === "gemini") apiKey = config.geminiApiKey;
      else if (data.provider === "custom") apiKey = config.customAiApiKey;
    }

    if (!apiKey) {
      return {
        ok: false,
        latencyMs: 0,
        message: `No API key for ${data.provider}. Add one in Admin → Integrations.`,
      };
    }

    let baseUrl = callerBaseUrl(data) || resolveAdminBaseUrl(data.provider);
    if (!baseUrl) {
      if (data.provider === "openai") baseUrl = "https://api.openai.com/v1";
      else if (data.provider === "deepseek") baseUrl = "https://api.deepseek.com";
      else if (data.provider === "groq") baseUrl = "https://api.groq.com/openai/v1";
      else if (data.provider === "gemini")
        baseUrl = "https://generativelanguage.googleapis.com/v1beta/openai/";
    }

    let model = data.model?.trim() || resolveAdminModel(data.provider);
    if (!model) {
      if (data.provider === "openai") model = "gpt-4o-mini";
      else if (data.provider === "anthropic") model = "claude-3-5-haiku-20241022";
      else if (data.provider === "deepseek") model = "deepseek-chat";
      else if (data.provider === "groq") model = "openai/gpt-oss-120b";
      else if (data.provider === "gemini") model = "gemini-3.5-flash-lite";
      else model = "gemini-3.5-flash-lite";
    }

    return runAiConnectionTest({
      provider: data.provider,
      apiKey,
      baseUrl,
      model,
    });
  });

export const generateStudyPack = createServerFn({ method: "POST" })
  .validator(
    z.object({
      text: z.string().min(1).max(MAX_SOURCE_CHARS),
      questionCount: z.number().int().min(1).max(25),
      subjectHint: z.string().optional(),
      provider: z.string(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
      systemPrompt: z.string().optional(),
      temperature: z.number().min(0).max(1).optional(),
      exactModel: z.boolean().optional(),
      deepseekModel: z.string().optional(),
      customBaseUrl: z.string().optional(),
      customModel: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
    const policy = await getAiStudyPolicy().catch(() => null);
    if (policy && !policy.aiEnabled && !data.apiKey?.trim()) {
      await requireAiUser();
      return {
        ok: false as const,
        reason: "generation_failed" as const,
        message: "AI generation is paused by administrator.",
      };
    }
    const { runStudyPackGeneration, singleRoute } = await import("../ai-study-generation.server");

    const cappedCount = policy
      ? Math.min(data.questionCount, policy.maxQuestionLimit)
      : data.questionCount;

    // The caller's own key, else the server's providers in the admin's order.
    const run = await chargedRequest(
      {
        provider: data.provider,
        apiKey: data.apiKey,
        baseUrl: data.baseUrl?.trim() || data.customBaseUrl,
        model: data.model?.trim() || data.deepseekModel?.trim() || data.customModel?.trim(),
        exactModel: data.exactModel,
      },
      Math.round(data.text.length / 4),
      async ({ provider, apiKey, baseUrl, model }) => {
        if (!apiKey) return { ok: false as const, reason: "not_configured" as const };
        return runStudyPackGeneration([singleRoute(provider, apiKey, baseUrl, model)], {
          text: data.text,
          questionCount: cappedCount,
          subjectHint: data.subjectHint,
          systemPrompt: data.systemPrompt || policy?.systemPrompt,
          temperature: data.temperature,
        });
      },
      (result) => !result.ok,
      { feature: "study_pack", promptSlug: "exam_mcq", sourceChars: data.text.length },
    );
    const { result } = run;
    if (result.ok) return { ...result, ...(run.note ? { modelNote: run.note } : {}) };
    if (result.reason === "not_configured") return result;
    return { ...result, message: run.staff ? result.message : AI_UNAVAILABLE_MESSAGE };
  });

export const chatWithAiStudy = createServerFn({ method: "POST" })
  .validator(
    z.object({
      messages: z.array(
        z.object({
          role: z.enum(["user", "assistant", "system"]),
          content: z.string().max(AI_TUTOR_MESSAGE_MAX_CHARS),
        }),
      ),
      course: z.string().optional(),
      tool: z.string().optional(),
      language: z.enum(["en", "am"]).optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
      systemPrompt: z.string().optional(),
      temperature: z.number().min(0).max(1).optional(),
      exactModel: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const user = await requireAiUser();
    const { buildPolicySystemInstruction, chargedAiCall, getAiStudyPolicy } =
      await import("../../server/services/ai-study.server");
    const { isRefundable } = await import("../ai-generate.server");
    const policy = await getAiStudyPolicy().catch(() => null);
    // An administrator testing a model gets exactly that one, on the route it belongs to.
    const exact =
      data.exactModel && data.model?.trim() && (await managesAiStudy(user))
        ? {
            ...(await callParams(data)),
            model: data.model.trim(),
            pinned: true,
            exactModel: true,
          }
        : {};
    // Otherwise the raw request, not one resolved provider: the router tries the server's providers
    // best-first, skips ones known to be down, and cuts off one that does not answer (see
    // ai-chat-stream.server.ts).
    const { collectChatCompletion } = await import("../ai-chat-stream.server");
    const ownKey = Boolean(data.apiKey?.trim());
    return chargedAiCall(
      user.id,
      0,
      () =>
        collectChatCompletion({
          ...data,
          exactModel: false,
          ...exact,
          noServerRoutes: Boolean(policy && !policy.aiEnabled && !ownKey),
          systemPrompt: policy
            ? buildPolicySystemInstruction(policy, data.systemPrompt)
            : data.systemPrompt,
        }),
      (result) => result.source !== "ai" && isRefundable(result.problem, ownKey),
    );
  });

export const generateCompleteStudySetFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      text: z.string().min(1).max(30000),
      titleHint: z.string().max(240).optional(),
      subjectHint: z.string().max(120).optional(),
      pageCount: z.number().int().min(1).optional(),
      slideCount: z.number().int().min(1).optional(),
      targetFlashcardCount: z.number().int().min(10).optional(),
      provider: z.string().max(60).optional(),
      apiKey: z.string().max(500).optional(),
      baseUrl: z.string().max(500).optional(),
      model: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runCompleteStudySetGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        Math.round(data.text.length / 4),
        (route) =>
          runCompleteStudySetGeneration({
            text: data.text,
            titleHint: data.titleHint,
            subjectHint: data.subjectHint,
            pageCount: data.pageCount,
            slideCount: data.slideCount,
            targetFlashcardCount: data.targetFlashcardCount,
            ...route,
          }),
        notAi,
        {
          feature: "complete_study_set",
          promptSlug: "exam_mcq",
          sourceChars: data.text.length,
        },
      ),
    );
  });

export const evaluateWrittenAnswerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      prompt: z.string().min(1),
      modelAnswer: z.string().min(1),
      keyRubricPoints: z.array(z.string()),
      userAnswer: z.string().min(1),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runWrittenAnswerEvaluation } = await import("../ai-study-generation.server");
    const run = await chargedRequest(
      data,
      0,
      (route) =>
        runWrittenAnswerEvaluation({
          prompt: data.prompt,
          modelAnswer: data.modelAnswer,
          keyRubricPoints: data.keyRubricPoints,
          userAnswer: data.userAnswer,
          ...route,
        }),
      // The offline keyword check is shown, but it is not an AI call.
      notAi,
      {
        feature: "evaluate_written",
        promptSlug: "answer_verification",
        sourceChars: data.userAnswer.length,
      },
    );
    return run.result;
  });

export const generateMoreFlashcardsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      topic: z.string().min(1).max(240),
      contextText: z.string().max(40000).optional(),
      count: z.number().int().min(1).max(50).optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
      exactModel: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runMoreFlashcardsGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        0,
        (route) =>
          runMoreFlashcardsGeneration({
            topic: data.topic,
            contextText: data.contextText,
            count: data.count,
            ...route,
          }),
        notAi,
        {
          feature: "flashcards",
          promptSlug: "flashcards",
          sourceChars: data.contextText?.length ?? data.topic.length,
        },
      ),
    );
  });

export const generateMoreQuizQuestionsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      topic: z.string().min(1).max(240),
      contextText: z.string().max(40000).optional(),
      count: z.number().int().min(1).max(25).optional(),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
    const policy = await getAiStudyPolicy().catch(() => null);
    const capped =
      policy && data.count ? Math.min(data.count, policy.maxQuestionLimit) : data.count;
    const { runMoreQuizGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        0,
        (route) =>
          runMoreQuizGeneration({
            topic: data.topic,
            contextText: data.contextText,
            count: capped,
            difficulty: data.difficulty,
            ...route,
          }),
        notAi,
        {
          feature: "exam",
          promptSlug: "exam_mcq",
          sourceChars: data.contextText?.length ?? data.topic.length,
        },
      ),
    );
  });

export const generateMoreWrittenTestsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      topic: z.string().min(1),
      contextText: z.string().optional(),
      count: z.number().int().min(1).max(5).optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
      exactModel: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runMoreWrittenTestsGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        0,
        (route) =>
          runMoreWrittenTestsGeneration({
            topic: data.topic,
            contextText: data.contextText,
            count: data.count,
            ...route,
          }),
        notAi,
        {
          feature: "written",
          promptSlug: "exam_mcq",
          sourceChars: data.contextText?.length ?? data.topic.length,
        },
      ),
    );
  });

export const generateMoreFillBlanksFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      topic: z.string().min(1),
      contextText: z.string().optional(),
      count: z.number().int().min(1).max(10).optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
      exactModel: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runMoreFillBlanksGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        0,
        (route) =>
          runMoreFillBlanksGeneration({
            topic: data.topic,
            contextText: data.contextText,
            count: data.count,
            ...route,
          }),
        notAi,
        {
          feature: "fill_blanks",
          promptSlug: "exam_mcq",
          sourceChars: data.contextText?.length ?? data.topic.length,
        },
      ),
    );
  });

export const generateOverviewFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      title: z.string().min(1),
      subject: z.string().optional(),
      courseCode: z.string().optional(),
      contextText: z.string().optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runOverviewGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        0,
        (route) =>
          runOverviewGeneration({
            title: data.title,
            subject: data.subject,
            courseCode: data.courseCode,
            contextText: data.contextText,
            ...route,
          }),
        notAi,
        {
          feature: "overview",
          promptSlug: "smart_notes",
          sourceChars: data.contextText?.length ?? data.title.length,
        },
      ),
    );
  });

export const summarizeNotesFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      text: z.string().min(1).max(30000),
      titleHint: z.string().optional(),
      subjectHint: z.string().optional(),
      depth: z.enum(["concise", "standard", "detailed", "deep-learning"]).optional(),
      focus: z.enum(["exam-focused", "conceptual", "practical", "quick-revision"]).optional(),
      language: z.enum(["en", "am"]).optional(),
      targetSection: z.string().optional(),
      customInstruction: z.string().max(1000).optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
      exactModel: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runSummarizeNotesGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        Math.round(data.text.length / 4),
        (route) =>
          runSummarizeNotesGeneration({
            text: data.text,
            titleHint: data.titleHint,
            subjectHint: data.subjectHint,
            depth: data.depth,
            focus: data.focus,
            language: data.language,
            targetSection: data.targetSection,
            customInstruction: data.customInstruction,
            ...route,
          }),
        notAi,
        { feature: "notes", promptSlug: "smart_notes", sourceChars: data.text.length },
      ),
    );
  });

export const generateCheatSheetFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      title: z.string().min(1),
      subject: z.string().optional(),
      contextText: z.string().optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runCheatSheetGeneration } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        0,
        (route) =>
          runCheatSheetGeneration({
            title: data.title,
            subject: data.subject,
            contextText: data.contextText,
            ...route,
          }),
        notAi,
        {
          feature: "cheat_sheet",
          promptSlug: "smart_notes",
          sourceChars: data.contextText?.length ?? data.title.length,
        },
      ),
    );
  });

export const deepLearningToolFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      tool: z.enum([
        "explain",
        "step_by_step",
        "example",
        "compare",
        "test_understanding",
        "tutor_qa",
        "study_planner",
      ]),
      query: z.string().min(1),
      contextText: z.string().optional(),
      titleHint: z.string().optional(),
      subjectHint: z.string().optional(),
      level: z.enum(["simple", "intermediate", "advanced"]).optional(),
      secondaryConcept: z.string().optional(),
      examDate: z.string().optional(),
      dailyHours: z.number().min(0.5).max(12).optional(),
      language: z.enum(["en", "am"]).optional(),
      provider: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { runDeepLearningTool } = await import("../ai-study-generation.server");
    return aiContent(
      await chargedRequest(
        data,
        0,
        (route) =>
          runDeepLearningTool({
            tool: data.tool,
            query: data.query,
            contextText: data.contextText,
            titleHint: data.titleHint,
            subjectHint: data.subjectHint,
            level: data.level,
            secondaryConcept: data.secondaryConcept,
            examDate: data.examDate,
            dailyHours: data.dailyHours,
            language: data.language,
            ...route,
          }),
        notAi,
        {
          feature: `tool_${data.tool}`,
          promptSlug: "smart_notes",
          sourceChars: data.contextText?.length ?? data.query.length,
        },
      ),
    );
  });
