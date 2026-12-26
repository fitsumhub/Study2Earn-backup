/**
 * Server functions for the admin's AI provider manager. They never return a key. Only a superadmin
 * may set, remove or re-address one, and every change is written to the audit log.
 * The logic lives in ai-providers-admin.server.ts.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Ctx } from "../../server/auth/ctx.server";

const id = z.string().max(20);
const probe = z.object({
  id,
  apiKey: z.string().max(400).optional(),
  baseUrl: z.string().max(400).optional(),
  model: z.string().max(200).optional(),
});

const admin = () => import("../ai-providers-admin.server");
const store = () => import("../ai-settings-store.server");

/** The providers as the admin pages show them, with the usage every instance has saved. */
async function providersView(ctx: Ctx) {
  const { listAiProviders } = await admin();
  const { readAiUsageSummary } = await import("../ai-usage.server");
  const isKeyManager = ctx.user?.role === "superadmin" || ctx.user?.role === "admin";
  return {
    ...listAiProviders(),
    canEditKeys: isKeyManager,
    usage: await readAiUsageSummary(),
  };
}

async function assertAdmin() {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { ctxFromRequest, requirePerm } = await import("../../server/auth/ctx.server");
  const ctx = await ctxFromRequest(getRequest());
  requirePerm(ctx, "settings.manage");
  return ctx;
}

async function assertKeyManager(ctx: Ctx) {
  if (ctx.user?.role === "superadmin" || ctx.user?.role === "admin") return;
  const { ApiError } = await import("../platform/constants");
  throw new ApiError(403, "forbidden", "Only an administrator can change AI keys and addresses.");
}

async function limit(ctx: Ctx, what: "save" | "test") {
  const { enforceSharedRate } = await import("../../server/security/ratelimit.server");
  const max = what === "save" ? 20 : 40;
  await enforceSharedRate(`ai-keys-${what}:${ctx.user?.id}`, max, 60_000, `AI key ${what}s`);
}

/** Sends a key or picks where the server connects, so it needs the superadmin. */
async function needsSuperadmin(data: { id: string; apiKey?: string; baseUrl?: string }) {
  if (data.apiKey?.trim()) return true;
  const asked = data.baseUrl?.trim();
  if (!asked) return false;
  const { listAiProviders } = await admin();
  return asked !== listAiProviders().providers.find((p) => p.id === data.id)?.baseUrl;
}

/** Runs one change on a fresh copy of the settings, stores it and records who made it. */
async function change(
  ctx: Ctx,
  action: string,
  providerId: string | null,
  details: Record<string, unknown>,
  apply: () => void,
) {
  const { loadAiSettings, flushAiSettings } = await store();
  await loadAiSettings({ fresh: true, strict: true });
  apply();
  await flushAiSettings(ctx.user?.id ?? null);
  await loadAiSettings({ fresh: true });
  const { audit } = await import("../../server/services/audit.server");
  await audit(
    ctx,
    action,
    providerId ? { type: "ai_provider", id: providerId } : null,
    `${action}${providerId ? ` ${providerId}` : ""}`,
    details,
  );
}

async function freshSettings() {
  const { loadAiSettings } = await store();
  await loadAiSettings({ fresh: true });
}

export const getAiProvidersFn = createServerFn({ method: "POST" }).handler(async () => {
  const ctx = await assertAdmin();
  await freshSettings();
  const view = await providersView(ctx);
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
    const ctx = await assertAdmin();
    await freshSettings();
    if (await needsSuperadmin(data)) await assertKeyManager(ctx);
    await limit(ctx, "save");
    const { saveAiProvider, testAiProvider } = await admin();
    const { assertAdminApiConfigWritable } = await import("../admin-api-config.server");
    assertAdminApiConfigWritable();
    // A new key has to work before it replaces anything.
    if (data.apiKey?.trim()) {
      const result = await testAiProvider(data);
      if (!result.ok)
        throw new Error(`${result.message} The key was not saved, and nothing else changed.`);
    }
    const { redact } = await import("../ai-router.server");
    await change(
      ctx,
      "ai.provider.save",
      data.id,
      {
        keyReplaced: Boolean(data.apiKey?.trim()),
        model: data.model && redact(data.model, data.apiKey?.trim()),
        address: data.baseUrl && redact(data.baseUrl.replace(/\/\/[^/@]*@/, "//")),
        enabled: data.enabled,
        rpm: data.rpm,
        makePrimary: data.makePrimary,
      },
      () => saveAiProvider(data),
    );
    return providersView(ctx);
  });

export const removeAiProviderFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const ctx = await assertAdmin();
    await assertKeyManager(ctx);
    await limit(ctx, "save");
    const { removeAiProviderKey } = await admin();
    await change(ctx, "ai.provider.remove_key", data.id, {}, () => removeAiProviderKey(data.id));
    return providersView(ctx);
  });

/** Delete a provider's saved DB row / file override completely and restore clean defaults. */
export const resetAiProviderFn = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const ctx = await assertAdmin();
    await freshSettings();
    const { listAiProviders, resetAiProvider } = await admin();
    const { AI_PROVIDERS_META, isAiProviderId } = await import("../ai-providers");
    const row = listAiProviders().providers.find((p) => p.id === data.id);
    const defaultUrl = isAiProviderId(data.id) ? AI_PROVIDERS_META[data.id].baseUrl : "";
    const hasKeyOrCustomUrl =
      row?.keySource === "saved" ||
      Boolean(row?.keyUnreadable) ||
      Boolean(row?.baseUrl && row.baseUrl !== defaultUrl);
    if (hasKeyOrCustomUrl) await assertKeyManager(ctx);
    await limit(ctx, "save");
    await change(ctx, "ai.provider.reset", data.id, {}, () => resetAiProvider(data.id));
    return providersView(ctx);
  });

/** Clear runtime error/cooldown state so a repaired provider can be retried immediately. */
export const clearAiProviderHealthFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().max(20).optional() }))
  .handler(async ({ data }) => {
    const ctx = await assertAdmin();
    await freshSettings();
    await limit(ctx, "test");
    const { clearAiProviderHealth } = await admin();
    clearAiProviderHealth(data?.id);
    const { audit } = await import("../../server/services/audit.server");
    await audit(
      ctx,
      "ai.provider.clear_health",
      data?.id && data.id !== "all" ? { type: "ai_provider", id: data.id } : null,
      `ai.provider.clear_health ${data?.id || "all"}`,
      {},
    );
    return providersView(ctx);
  });

export const orderAiProvidersFn = createServerFn({ method: "POST" })
  .validator(z.object({ order: z.array(id).max(20) }))
  .handler(async ({ data }) => {
    const ctx = await assertAdmin();
    await limit(ctx, "save");
    const { orderAiProviders } = await admin();
    await change(ctx, "ai.provider.order", null, { order: data.order }, () =>
      orderAiProviders(data.order),
    );
    return providersView(ctx);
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
    await limit(ctx, "save");
    const { saveAiSettings } = await admin();
    const { usesDatabaseSettings } = await store();
    // In the database the on/off switch lives in the AI Study policy below, not with the providers.
    if (data.maxAttempts !== undefined || !usesDatabaseSettings()) {
      await change(ctx, "ai.settings.save", null, data, () => saveAiSettings(data));
    }
    if (data.aiEnabled !== undefined && ctx.user) {
      const { saveAiStudyPolicy } = await import("../../server/services/ai-study.server");
      await saveAiStudyPolicy(ctx, ctx.user, { aiEnabled: data.aiEnabled }).catch(() => {});
    }
    await freshSettings();
    const view = await providersView(ctx);
    return data.aiEnabled !== undefined ? { ...view, aiEnabled: data.aiEnabled } : view;
  });

export const testAiProviderFn = createServerFn({ method: "POST" })
  .validator(probe)
  .handler(async ({ data }) => {
    const ctx = await assertAdmin();
    await freshSettings();
    if (await needsSuperadmin(data)) await assertKeyManager(ctx);
    await limit(ctx, "test");
    const { testAiProvider } = await admin();
    return testAiProvider(data);
  });

export const listAiModelsFn = createServerFn({ method: "POST" })
  .validator(probe)
  .handler(async ({ data }) => {
    const ctx = await assertAdmin();
    await freshSettings();
    if (await needsSuperadmin(data)) await assertKeyManager(ctx);
    await limit(ctx, "test");
    const { listAiModels } = await admin();
    return listAiModels(data);
  });
