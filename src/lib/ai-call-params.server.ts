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
  isFreeAiProvider,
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
export function callerBaseUrl(
  input: { apiKey?: string; baseUrl?: string },
  env: { PROD?: boolean } | undefined = import.meta.env,
): string | undefined {
  if (!input.apiKey?.trim()) return undefined;
  const url = input.baseUrl?.trim() || undefined;
  if (url && env?.PROD && !isPublicHttps(url)) {
    throw new Error("On the live site a custom AI address must be a public https address.");
  }
  return url;
}

/**
 * The server fetches this address, so on the live site it must not point at the server itself or
 * a private network. Names that only resolve to private addresses are not caught.
 */
export function isPublicHttps(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.replace(/\.+$/, "");
  if (host.startsWith("[") || !host.includes(".")) return false; // IPv6 literal or bare name
  if (/\.(localhost|local|internal|home\.arpa)$/.test(host)) return false;
  // new URL() has already turned every way of writing an IPv4 address into dotted form.
  const ip = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host);
  if (!ip) return true;
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/** Free-only is the default so a missing env var can never allow paid server-key calls. */
export function isFreeOnly(value: string | undefined = process.env.AI_FREE_ONLY): boolean {
  if (!value || !value.trim()) return true;
  return !/^(false|0|no|off)$/i.test(value.trim());
}

/**
 * The order providers are tried in: the one the admin saved, else AI_PROVIDER_ORDER (for hosts where
 * nothing can be saved), else whatever the caller asked for, then the built-in order.
 */
export function providerOrder(
  config: AdminApiConfig,
  saved: boolean,
  requested?: string,
  freeOnly = isFreeOnly(),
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
  const all = [...new Set([...first.filter(isAiProviderId), ...AI_PROVIDER_IDS])];
  return freeOnly ? all.filter(isFreeAiProvider) : all;
}

/** Version 1 files never set `enabled` on purpose, so only the provider manager's flag counts. */
export const isDisabled = (config: AdminApiConfig, saved: boolean, id: AiProviderId) =>
  saved && config.version >= 2 && config.providers[id].enabled === false;

/** A caller may pick among the provider's listed models, not choose what our key is billed for. */
function listedModel(meta: { models: string[] }, model: string | undefined): string | undefined {
  const name = model?.trim();
  return name && meta.models.includes(name) ? name : undefined;
}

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
    (!saved && opts.caller?.provider === id && listedModel(meta, opts.caller.model)) ||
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

/**
 * What happens to a model a caller asked for. `configured` is what `resolveAiCallParams` settled on
 * (the caller's own when they bring a key). `exact` is an administrator testing a model: it is sent
 * as it is, so the provider accepts or rejects it, and nothing is swapped in. Anyone else gets the
 * configured model, and is told when that is not the one they asked for.
 */
export function chooseModel(input: { requested?: string; configured: string; exact?: boolean }): {
  model: string;
  pinned: boolean;
  note?: string;
} {
  const requested = input.requested?.trim();
  if (!requested || requested === input.configured)
    return { model: input.configured, pinned: Boolean(input.exact && requested) };
  if (input.exact) return { model: requested, pinned: true };
  return {
    model: input.configured,
    pinned: false,
    note: `The model "${requested}" is not available here, so "${input.configured}" was used.`,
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
