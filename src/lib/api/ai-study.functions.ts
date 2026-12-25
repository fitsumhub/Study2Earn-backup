import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getServerConfig } from "../config.server";
import { requireAiResult } from "../ai-result";
// Admin-persisted API config — keys saved via admin UI are read from here
// so they work server-side without requiring .env edits.
import {
  resolveApiKey as resolveAdminKey,
  resolveModel as resolveAdminModel,
  resolveBaseUrl as resolveAdminBaseUrl,
} from "../admin-api-config.server";
import { callerBaseUrl, resolveAiCallParams, type AiCallerInput } from "../ai-call-params.server";

// Callers get a discriminated { ok } result and are expected to fall back to
// the local simulated question pools whenever ok is false, for any reason
// (not configured, malformed response, network/API error). The actual SDK
// usage lives in ai-study-generation.server.ts — a .server.ts module never
// included in the client bundle — imported dynamically below so those SDKs
// are only ever loaded on the server, even during dev pre-bundling.

const MAX_SOURCE_CHARS = 20000;

async function requireAiSession(costTokens = 0) {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { ctxFromRequest, requireUser } = await import("../../server/auth/ctx.server");
  const { enforceRate } = await import("../../server/security/ratelimit.server");
  const { consumeUserQuota } = await import("../../server/services/ai-study.server");
  const ctx = await ctxFromRequest(getRequest());
  const user = requireUser(ctx);
  enforceRate(`ai-study:${user.id}`, 45, 60_000, "AI study requests");
  await consumeUserQuota(user.id, "ai_call", costTokens);
  return user;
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
  const params = resolveAiCallParams(input);
  return (await serverAiPaused(input.apiKey)) ? { ...params, apiKey: "" } : params;
}

export const getAiStudyStatus = createServerFn({ method: "POST" }).handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { ctxFromRequest } = await import("../../server/auth/ctx.server");
  const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
  const ctx = await ctxFromRequest(getRequest()).catch(() => ({ user: null }));
  const policy = await getAiStudyPolicy().catch(() => null);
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
      else if (data.provider === "groq") model = "llama-3.3-70b-versatile";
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
      deepseekModel: z.string().optional(),
      customBaseUrl: z.string().optional(),
      customModel: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAiSession(Math.round(data.text.length / 4));
    const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
    const policy = await getAiStudyPolicy().catch(() => null);
    if (policy && !policy.aiEnabled && !data.apiKey?.trim()) {
      return {
        ok: false as const,
        reason: "generation_failed" as const,
        message: "AI generation is paused by administrator.",
      };
    }
    const { runAnthropicGeneration, runOpenAiCompatibleGeneration } =
      await import("../ai-study-generation.server");

    const cappedCount = policy
      ? Math.min(data.questionCount, policy.maxQuestionLimit)
      : data.questionCount;

    // The caller's own key, else the server's providers in the admin's order.
    const { provider, apiKey, baseUrl, model } = await callParams({
      provider: data.provider,
      apiKey: data.apiKey,
      baseUrl: data.baseUrl?.trim() || data.customBaseUrl,
      model: data.model?.trim() || data.deepseekModel?.trim() || data.customModel?.trim(),
    });

    if (!apiKey) {
      return { ok: false as const, reason: "not_configured" as const };
    }

    if (provider === "anthropic") {
      return runAnthropicGeneration(apiKey, {
        text: data.text,
        questionCount: cappedCount,
        subjectHint: data.subjectHint,
        systemPrompt: data.systemPrompt || policy?.systemPrompt,
        model,
      });
    }

    return runOpenAiCompatibleGeneration(
      {
        apiKey,
        baseUrl: baseUrl || "https://api.openai.com/v1",
        model,
      },
      {
        text: data.text,
        questionCount: cappedCount,
        subjectHint: data.subjectHint,
        systemPrompt: data.systemPrompt || policy?.systemPrompt,
        temperature: data.temperature,
      },
    );
  });

export const chatWithAiStudy = createServerFn({ method: "POST" })
  .validator(
    z.object({
      messages: z.array(
        z.object({
          role: z.enum(["user", "assistant", "system"]),
          content: z.string().max(8000),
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
    }),
  )
  .handler(async ({ data }) => {
    await requireAiSession();
    const { buildPolicySystemInstruction, getAiStudyPolicy } =
      await import("../../server/services/ai-study.server");
    const policy = await getAiStudyPolicy().catch(() => null);
    // The raw request, not one resolved provider: the router tries the server's providers best-first,
    // skips ones known to be down, and cuts off one that does not answer (see ai-chat-stream.server.ts).
    const { collectChatCompletion } = await import("../ai-chat-stream.server");
    return collectChatCompletion({
      ...data,
      noServerRoutes: Boolean(policy && !policy.aiEnabled && !data.apiKey?.trim()),
      systemPrompt: policy
        ? buildPolicySystemInstruction(policy, data.systemPrompt)
        : data.systemPrompt,
    });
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
    await requireAiSession(Math.round(data.text.length / 4));
    const { runCompleteStudySetGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);

    return requireAiResult(
      await runCompleteStudySetGeneration({
        text: data.text,
        titleHint: data.titleHint,
        subjectHint: data.subjectHint,
        pageCount: data.pageCount,
        slideCount: data.slideCount,
        targetFlashcardCount: data.targetFlashcardCount,
        provider,
        apiKey,
        baseUrl,
        model,
      }),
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
    await requireAiSession();
    const { runWrittenAnswerEvaluation } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);

    return runWrittenAnswerEvaluation({
      prompt: data.prompt,
      modelAnswer: data.modelAnswer,
      keyRubricPoints: data.keyRubricPoints,
      userAnswer: data.userAnswer,
      provider,
      apiKey,
      baseUrl,
      model,
    });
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
    }),
  )
  .handler(async ({ data }) => {
    await requireAiSession();
    const { runMoreFlashcardsGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runMoreFlashcardsGeneration({
      topic: data.topic,
      contextText: data.contextText,
      count: data.count,
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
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
    await requireAiSession();
    const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
    const policy = await getAiStudyPolicy().catch(() => null);
    const capped =
      policy && data.count ? Math.min(data.count, policy.maxQuestionLimit) : data.count;
    const { runMoreQuizGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runMoreQuizGeneration({
      topic: data.topic,
      contextText: data.contextText,
      count: capped,
      difficulty: data.difficulty,
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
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
    }),
  )
  .handler(async ({ data }) => {
    await requireAiSession();
    const { runMoreWrittenTestsGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runMoreWrittenTestsGeneration({
      topic: data.topic,
      contextText: data.contextText,
      count: data.count,
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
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
    }),
  )
  .handler(async ({ data }) => {
    await requireAiSession();
    const { runMoreFillBlanksGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runMoreFillBlanksGeneration({
      topic: data.topic,
      contextText: data.contextText,
      count: data.count,
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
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
    await requireAiSession();
    const { runOverviewGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runOverviewGeneration({
      title: data.title,
      subject: data.subject,
      courseCode: data.courseCode,
      contextText: data.contextText,
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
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
    }),
  )
  .handler(async ({ data }) => {
    await requireAiSession(Math.round(data.text.length / 4));
    const { runSummarizeNotesGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runSummarizeNotesGeneration({
      text: data.text,
      titleHint: data.titleHint,
      subjectHint: data.subjectHint,
      depth: data.depth,
      focus: data.focus,
      language: data.language,
      targetSection: data.targetSection,
      customInstruction: data.customInstruction,
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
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
    await requireAiSession();
    const { runCheatSheetGeneration } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runCheatSheetGeneration({
      title: data.title,
      subject: data.subject,
      contextText: data.contextText,
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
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
    await requireAiSession();
    const { runDeepLearningTool } = await import("../ai-study-generation.server");
    const { provider, apiKey, baseUrl, model } = await callParams(data);
    const result = await runDeepLearningTool({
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
      provider,
      apiKey,
      baseUrl,
      model,
    });
    return requireAiResult(result);
  });
