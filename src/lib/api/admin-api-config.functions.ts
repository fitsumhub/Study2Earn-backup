/**
 * Server functions for the admin's AI provider manager. They never return a key.
 * The logic lives in ai-providers-admin.server.ts.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const id = z.string().max(20);
const probe = z.object({
  id,
  apiKey: z.string().max(400).optional(),
  baseUrl: z.string().max(400).optional(),
  model: z.string().max(200).optional(),
});

const admin = () => import("../ai-providers-admin.server");

/** The providers as the admin pages show them, with the usage every instance has saved. */
async function providersView() {
  const { listAiProviders } = await admin();
  const { readAiUsageSummary } = await import("../ai-usage.server");
  return { ...listAiProviders(), usage: await readAiUsageSummary() };
}

async function assertAdmin() {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { ctxFromRequest, requirePerm } = await import("../../server/auth/ctx.server");
  const ctx = await ctxFromRequest(getRequest());
  requirePerm(ctx, "settings.manage");
  return ctx;
}

export const getAiProvidersFn = createServerFn({ method: "POST" }).handler(async () => {
  await assertAdmin();
  const view = await providersView();
  try {
    const { getAiStudyPolicy } = await import("../../server/services/ai-study.server");
    const policy = await getAiStudyPolicy();
    return { ...view, aiEnabled: view.aiEnabled && policy.aiEnabled };
  } catch {
    return view;
  }
});

export const saveAiProviderFn = createServerFn({ method: "POST" })
  .validator(
    probe.extend({
      enabled: z.boolean().optional(),
      rpm: z.number().int().min(0).max(10_000).optional(),
      makePrimary: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await assertAdmin();
    const { saveAiProvider } = await admin();
    saveAiProvider(data);
    return providersView();
  });

export const removeAiProviderFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    await assertAdmin();
    const { removeAiProviderKey } = await admin();
    removeAiProviderKey(data.id);
    return providersView();
  });

export const orderAiProvidersFn = createServerFn({ method: "POST" })
  .validator(z.object({ order: z.array(id).max(20) }))
  .handler(async ({ data }) => {
    await assertAdmin();
    const { orderAiProviders } = await admin();
    orderAiProviders(data.order);
    return providersView();
  });

export const saveAiSettingsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      maxAttempts: z.number().int().min(1).max(5).optional(),
      aiEnabled: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const ctx = await assertAdmin();
    const { saveAiSettings } = await admin();
    if (data.maxAttempts !== undefined || !import.meta.env?.PROD) {
      saveAiSettings(data);
    }
    if (data.aiEnabled !== undefined && ctx.user) {
      const { saveAiStudyPolicy } = await import("../../server/services/ai-study.server");
      await saveAiStudyPolicy(ctx, ctx.user, { aiEnabled: data.aiEnabled }).catch(() => {});
    }
    const view = await providersView();
    return data.aiEnabled !== undefined ? { ...view, aiEnabled: data.aiEnabled } : view;
  });

export const testAiProviderFn = createServerFn({ method: "POST" })
  .validator(probe)
  .handler(async ({ data }) => {
    await assertAdmin();
    const { testAiProvider } = await admin();
    return testAiProvider(data);
  });

export const listAiModelsFn = createServerFn({ method: "POST" })
  .validator(probe)
  .handler(async ({ data }) => {
    await assertAdmin();
    const { listAiModels } = await admin();
    return listAiModels(data);
  });
