import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const creds = {
  provider: z.string().optional(),
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
};

const chunkSchema = z.object({
  key: z.string(),
  chapterId: z.string(),
  chapterTitle: z.string().max(200),
  range: z.string().max(60),
  // Chunks are ≤ ~9k chars; 20k is a hard ceiling against abuse.
  text: z.string().min(1).max(20000),
});

/** The server's providers in order — or only the caller's, when they bring their own key. */
async function routesFor(data: z.infer<z.ZodObject<typeof creds>>) {
  const { loadAiSettings } = await import("../ai-settings-store.server");
  await loadAiSettings();
  if (!data.apiKey?.trim()) {
    const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
    const policy = await getAiStudyPolicy().catch(() => null);
    if (policy && !policy.aiEnabled) return [];
  }
  const { resolveAiRoutes } = await import("../ai-call-params.server");
  return resolveAiRoutes(data);
}

/**
 * One A+ request for a signed-in user. It counts against their daily limit before the work starts
 * and is given back when the provider could not do it.
 */
async function chargedRequest<T>(
  data: { apiKey?: string },
  tokens: number,
  work: (userId: string) => Promise<T>,
): Promise<T> {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { ctxFromRequest, requireUser } = await import("../../server/auth/ctx.server");
  const { enforceRate } = await import("../../server/security/ratelimit.server");
  const { chargedAiCall } = await import("../../server/services/ai-study.server");
  const ctx = await ctxFromRequest(getRequest());
  const user = requireUser(ctx);
  enforceRate(`aplus:${user.id}`, 80, 60_000, "A+ generation requests");
  const ownKey = Boolean(data.apiKey?.trim());
  return chargedAiCall(
    user.id,
    tokens,
    () => work(user.id),
    undefined,
    // With their own key, a rejected key or a missing model is the caller's setting.
    (err) => !(ownKey && /AI_UNAVAILABLE\((auth|model)\)/.test(String(err))),
  );
}

/** Whether AI can be used right now, and if not, why (never returns a key). */
export const aplusStatusFn = createServerFn({ method: "POST" })
  .validator(z.object(creds))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { ctxFromRequest } = await import("../../server/auth/ctx.server");
    const { getAiStudyPolicy, getUserQuota } =
      await import("../../server/services/ai-study.server");
    const { unavailableError } = await import("../ai-router.server");
    const { AI_PROVIDERS_META } = await import("../ai-providers");
    const { readAdminApiConfig } = await import("../admin-api-config.server");
    const ctx = await ctxFromRequest(getRequest()).catch(() => ({ user: null }));
    const label = (p: string) => AI_PROVIDERS_META[p as keyof typeof AI_PROVIDERS_META]?.label ?? p;
    const policy = await getAiStudyPolicy().catch(() => null);
    const routes = await routesFor(data);
    const maxAttempts = Math.min(2, Math.max(1, readAdminApiConfig().maxAttempts ?? 2));
    const blocked = routes.length ? unavailableError(routes, label) : null;
    const dead = blocked && /^AI_UNAVAILABLE/.test(blocked.message) ? blocked.message : undefined;
    const quota = ctx.user ? await getUserQuota(ctx.user.id).catch(() => null) : null;
    const pausedReason =
      policy && !policy.aiEnabled && !data.apiKey?.trim()
        ? "AI Engine is currently paused by administrator."
        : undefined;
    return {
      authenticated: Boolean(ctx.user),
      aiAvailable: routes.length > 0 && !dead && !pausedReason,
      reason: pausedReason ?? dead?.replace(/^AI_UNAVAILABLE\([a-z-]+\):\s*/, ""),
      provider: routes[0] ? label(routes[0].provider) : undefined,
      maxAttempts,
      quota,
    };
  });

export const aplusNotesFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ...creds,
      chunk: chunkSchema,
      courseTitle: z.string().max(200),
      previousSummary: z.string().max(600).optional(),
      skipCache: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) =>
    chargedRequest(data, Math.round(data.chunk.text.length / 4), async (userId) => {
      const { genNotes } = await import("../aplus/aplus.server");
      return genNotes(await routesFor(data), data.chunk, {
        courseTitle: data.courseTitle,
        previousSummary: data.previousSummary,
        skipCache: data.skipCache,
        userId,
      });
    }),
  );

export const aplusStudyItemsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ...creds,
      chunk: chunkSchema,
      cardCount: z.number().int().min(3).max(30),
      questionCount: z.number().int().min(4).max(24),
      skipCache: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) =>
    chargedRequest(data, Math.round(data.chunk.text.length / 4), async (userId) => {
      const { genStudyItems } = await import("../aplus/aplus.server");
      return genStudyItems(await routesFor(data), data.chunk, data.cardCount, data.questionCount, {
        skipCache: data.skipCache,
        userId,
      });
    }),
  );

export const aplusCardsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ...creds,
      chunk: chunkSchema,
      count: z.number().int().min(3).max(30),
      skipCache: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) =>
    chargedRequest(data, Math.round(data.chunk.text.length / 4), async (userId) => {
      const { genCards } = await import("../aplus/aplus.server");
      return genCards(await routesFor(data), data.chunk, data.count, {
        skipCache: data.skipCache,
        userId,
      });
    }),
  );

export const aplusExamFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ...creds,
      chunk: chunkSchema,
      count: z.number().int().min(4).max(24),
      skipCache: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) =>
    chargedRequest(data, Math.round(data.chunk.text.length / 4), async (userId) => {
      const { genExam } = await import("../aplus/aplus.server");
      return genExam(await routesFor(data), data.chunk, data.count, {
        skipCache: data.skipCache,
        userId,
      });
    }),
  );

export const aplusRegenerateItemsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ...creds,
      chunk: chunkSchema,
      kind: z.enum(["cards", "questions"]),
      rejected: z
        .array(
          z.object({
            item: z.any(),
            reasons: z.array(z.string()).max(10),
          }),
        )
        .min(1)
        .max(12),
      retryNumber: z.number().int().min(1).max(2).optional(),
    }),
  )
  .handler(async ({ data }) =>
    chargedRequest(data, Math.round(data.chunk.text.length / 4), async (userId) => {
      const { regenerateRejectedItems } = await import("../aplus/aplus.server");
      return regenerateRejectedItems(await routesFor(data), data.chunk, data.kind, data.rejected, {
        userId,
        retryNumber: data.retryNumber,
      });
    }),
  );

export const aplusVerifyFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ...creds,
      sourceText: z.string().min(1).max(20000),
      items: z
        .array(
          z.object({
            id: z.string(),
            question: z.string(),
            options: z.array(z.string()).min(2).max(6),
          }),
        )
        .min(1)
        .max(30),
    }),
  )
  .handler(async ({ data }) =>
    chargedRequest(data, Math.round(data.sourceText.length / 4), async (userId) => {
      const { verifyExam } = await import("../aplus/aplus.server");
      return verifyExam(await routesFor(data), data.sourceText, data.items, { userId });
    }),
  );

export const aplusLogTimingFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      jobId: z.string().max(120),
      fileName: z.string().max(240),
      extractionMs: z.number().min(0).max(600_000),
      aiMs: z.number().min(0).max(600_000),
      savingMs: z.number().min(0).max(600_000),
      firstVisibleMs: z.number().min(0).max(600_000).nullable(),
      totalMs: z.number().min(0).max(600_000),
      chunks: z.number().int().min(0).max(5000),
      pageCoveragePct: z.number().min(0).max(100),
      cacheHits: z.number().int().min(0).max(5000).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { ctxFromRequest, requireUser } = await import("../../server/auth/ctx.server");
    const { recordGenerationMetric } = await import("../../server/services/ai-prompts.server");
    const ctx = await ctxFromRequest(getRequest());
    const user = requireUser(ctx);
    console.info(
      `[aplus-timing] job=${data.jobId} extract=${Math.round(data.extractionMs)}ms firstVisible=${data.firstVisibleMs === null ? "null" : Math.round(data.firstVisibleMs) + "ms"} ai=${Math.round(data.aiMs)}ms save=${Math.round(data.savingMs)}ms total=${Math.round(data.totalMs)}ms coverage=${data.pageCoveragePct}% cacheHits=${data.cacheHits ?? 0}`,
    );
    await recordGenerationMetric({
      userId: user.id,
      feature: "aplus_pipeline",
      promptSlug: "smart_notes",
      promptVersion: 0,
      provider: "pipeline",
      model: `coverage:${data.pageCoveragePct}%|cache:${data.cacheHits ?? 0}`,
      ok: true,
      latencyMs: Math.round(data.totalMs),
      itemsGenerated: data.chunks,
      sourceChars: Math.round(data.extractionMs),
      errorMessage: `extract=${Math.round(data.extractionMs)}ms,firstVisible=${data.firstVisibleMs === null ? "none" : Math.round(data.firstVisibleMs) + "ms"},ai=${Math.round(data.aiMs)}ms,save=${Math.round(data.savingMs)}ms`,
    });
    return { ok: true };
  });
