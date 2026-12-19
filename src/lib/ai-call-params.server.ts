import process from "node:process";

import {
  envKeyFor,
  hasSavedConfig,
  readAdminApiConfig,
  resolveBaseUrl as resolveAdminBaseUrl,
  resolveModel as resolveAdminModel,
  type AdminApiConfig,
} from "./admin-api-config.server";
import {
  AI_PROVIDER_IDS,
  AI_PROVIDERS_META,
  isAiProviderId,
  type AiProviderId,
} from "./ai-providers";
import { routeState, type AiRoute } from "./ai-router.server";

export interface AiCallerInput {
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

/**
 * The endpoint a caller asked for, but only if they also brought their own key.
 * A key held by the server (admin config or env) must only ever go to the
 * server-configured endpoint: otherwise anyone could pass their own URL, leave
 * the key blank, and read our key off the incoming request.
 */
export function callerBaseUrl(input: { apiKey?: string; baseUrl?: string }): string | undefined {
  if (!input.apiKey?.trim()) return undefined;
  return input.baseUrl?.trim() || undefined;
}

/**
 * The order providers are tried in: the one the admin saved, else AI_PROVIDER_ORDER (for hosts where
 * nothing can be saved), else whatever the caller asked for, then the built-in order.
 */
export function providerOrder(
  config: AdminApiConfig,
  saved: boolean,
  requested?: string,
): AiProviderId[] {
  const fromEnv = (process.env.AI_PROVIDER_ORDER ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(isAiProviderId);
  const first = saved
    ? config.priority?.length
      ? config.priority
      : [config.activeProvider]
    : fromEnv.length
      ? fromEnv
      : [requested || "gemini"];
  return [...new Set([...first.filter(isAiProviderId), ...AI_PROVIDER_IDS])];
}

/** Version 1 files never set `enabled` on purpose, so only the provider manager's flag counts. */
export const isDisabled = (config: AdminApiConfig, saved: boolean, id: AiProviderId) =>
  saved && config.version >= 2 && config.providers[id].enabled === false;

/** The server's own route for one provider, or null when it has no key, address or is switched off. */
export function serverRoute(
  id: AiProviderId,
  config = readAdminApiConfig(),
  saved = hasSavedConfig(),
  opts: { ignoreDisabled?: boolean; caller?: AiCallerInput } = {},
): AiRoute | null {
  if (!opts.ignoreDisabled && isDisabled(config, saved, id)) return null;
  const meta = AI_PROVIDERS_META[id];
  const cfg = config.providers[id];
  const savedKey = saved ? cfg.apiKey.trim() : "";
  const apiKey = savedKey || envKeyFor(id);
  if (!apiKey) return null;
  const envBase = id === "custom" ? process.env.CUSTOM_AI_BASE_URL?.trim() || "" : "";
  // A key from the environment only ever goes to the provider's own address (or the one set beside
  // it in the environment) — never to an address saved through the admin endpoints.
  const baseUrl = savedKey
    ? cfg.baseUrl?.trim() || meta.baseUrl || envBase
    : envBase || meta.baseUrl;
  if (!baseUrl) return null;
  const model =
    (saved && cfg.model?.trim()) ||
    (id === "custom" && process.env.CUSTOM_AI_MODEL?.trim()) ||
    (!saved && opts.caller?.provider === id && opts.caller.model?.trim()) ||
    meta.defaultModel;
  return {
    provider: id,
    apiKey,
    baseUrl,
    model,
    source: savedKey ? "saved" : "env",
    rpm: saved && cfg.rpm !== undefined ? cfg.rpm : meta.rpm,
  };
}

/**
 * Who serves a request, best first. A caller with their own key gets only their own route; everyone
 * else gets the server's providers in the admin's order, so there is something to fall back to.
 */
export function resolveAiRoutes(input: AiCallerInput): AiRoute[] {
  if (input.apiKey?.trim()) {
    const own = callerRoute(input);
    return own ? [own] : [];
  }
  const saved = hasSavedConfig();
  const config = readAdminApiConfig();
  if (saved && config.aiEnabled === false) return [];
  return providerOrder(config, saved, input.provider).flatMap(
    (id) => serverRoute(id, config, saved, { caller: input }) ?? [],
  );
}

function callerRoute(input: AiCallerInput): AiRoute | null {
  const provider = input.provider || "gemini";
  const meta = AI_PROVIDERS_META[provider as AiProviderId];
  const apiKey = input.apiKey?.trim() || "";
  if (!apiKey) return null;
  return {
    provider,
    apiKey,
    baseUrl: callerBaseUrl(input) || resolveAdminBaseUrl(provider) || meta?.baseUrl || "",
    model: input.model?.trim() || resolveAdminModel(provider) || meta?.defaultModel || "",
    source: "caller",
    rpm: 0,
  };
}

/** One provider for the features that don't fail over: the first one that is not known to be dead. */
export function resolveAiCallParams(input: AiCallerInput) {
  const routes = resolveAiRoutes(input);
  const pick = routes.find((r) => routeState(r).state !== "down") ?? routes[0];
  if (pick)
    return {
      provider: pick.provider,
      apiKey: pick.apiKey,
      baseUrl: pick.baseUrl,
      model: pick.model,
    };
  // Nothing usable (no key, or switched off): no key, so callers take their offline path.
  const provider = input.provider || "gemini";
  return {
    provider,
    apiKey: "",
    baseUrl: resolveAdminBaseUrl(provider) || "",
    model: input.model?.trim() || resolveAdminModel(provider),
  };
}
