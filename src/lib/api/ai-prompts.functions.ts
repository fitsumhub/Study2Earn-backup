/**
 * Guarded server functions for Central AI Prompt Management, version control,
 * unified generation configs, persisted prompt sandbox tests, and real AI quality metrics.
 * Every endpoint enforces `requirePerm(ctx, "academics.manage")` inside the service layer.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  svc: await import("../../server/services/ai-prompts.server"),
});

const slugSchema = z.string().trim().min(1).max(60);
const uuidSchema = z.string().trim().min(1).max(120);

export const listAiPromptsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, svc } = await mods();
  return apiRun((ctx) => svc.listPrompts(ctx));
});

export const getAiPromptDetailFn = createServerFn({ method: "POST" })
  .validator(z.object({ slug: slugSchema }))
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) => svc.getPromptDetail(ctx, data.slug));
  });

export const saveAiPromptDraftFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slug: slugSchema,
      content: z.string().min(1).max(40_000),
      provider: z.string().max(40).nullable().optional(),
      model: z.string().max(120).nullable().optional(),
      temperature: z.number().min(0).max(2).optional(),
      maxOutputTokens: z.number().int().min(64).max(32768).optional(),
      changeNote: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) => svc.savePromptDraft(ctx, data));
  });

export const publishAiPromptVersionFn = createServerFn({ method: "POST" })
  .validator(z.object({ slug: slugSchema, versionId: uuidSchema }))
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) => svc.publishPromptVersion(ctx, data));
  });

export const rollbackAiPromptFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slug: slugSchema,
      targetVersionId: uuidSchema,
      reason: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) => svc.rollbackPrompt(ctx, data));
  });

export const duplicateAiPromptVersionFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slug: slugSchema,
      versionId: uuidSchema,
      changeNote: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) => svc.duplicatePromptVersion(ctx, data));
  });

export const getAiGenerationConfigsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, svc } = await mods();
  return apiRun((ctx) => svc.getGenerationConfigs(ctx));
});

export const saveAiGenerationConfigFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      feature: z.enum(["notes", "flashcards", "exam", "shared"]),
      config: z.record(z.string(), z.any()),
    }),
  )
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) => svc.saveGenerationConfig(ctx, data));
  });

export const listAiPromptTestRunsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slug: slugSchema.optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) => svc.listPromptTestRuns(ctx, data.slug, data.limit));
  });

export const runAiPromptSandboxTestFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slug: slugSchema,
      versionId: z.string().max(120).nullable().optional(),
      overrideContent: z.string().max(40_000).optional(),
      variables: z.record(z.string(), z.union([z.string(), z.number()])),
      provider: z.string().max(40).optional(),
      model: z.string().max(120).optional(),
      temperature: z.number().min(0).max(2).optional(),
      maxOutputTokens: z.number().int().min(64).max(32768).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { apiRun, svc } = await mods();
    return apiRun((ctx) =>
      svc.runPromptSandboxTest(ctx, {
        ...data,
        variables: data.variables as Partial<
          Record<import("../ai-prompt-registry").TemplateVariableKey, string | number>
        >,
      }),
    );
  });

export const getAiQualityDashboardFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, svc } = await mods();
  return apiRun((ctx) => svc.getAiQualityDashboard(ctx));
});
