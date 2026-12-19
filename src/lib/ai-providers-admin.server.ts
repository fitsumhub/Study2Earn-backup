/**
 * What the admin's provider manager can do. Keys go in, never out: the browser only ever learns a
 * key's last four characters, and a stored key is only ever sent to the address it was saved for.
 */
import {
  assertAdminApiConfigWritable,
  envKeyFor,
  hasSavedConfig,
  readAdminApiConfig,
  writeAdminApiConfig,
  type AdminApiConfig,
} from "./admin-api-config.server";
import { AiCallError, callModel } from "./ai-call.server";
import { isDisabled, providerOrder, serverRoute } from "./ai-call-params.server";
import {
  AI_PROVIDER_IDS,
  AI_PROVIDERS_META,
  isAiProviderId,
  type AiProviderId,
} from "./ai-providers";
import {
  clearRouteHealth,
  recordFailure,
  redact,
  requestsLastMinute,
  routeState,
  type AiFailure,
  type AiRoute,
} from "./ai-router.server";
import { logAiUsage, readAiUsage } from "./ai-usage.server";

type Env = { PROD?: boolean } | undefined;

function requireId(id: string): AiProviderId {
  if (!isAiProviderId(id)) throw new Error(`Unknown AI provider "${id}"`);
  return id;
}

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
};

/** Where the stored key for a provider goes today. */
function storedDestination(id: AiProviderId, config: AdminApiConfig): string {
  const meta = AI_PROVIDERS_META[id];
  const cfg = config.providers[id];
  if (hasSavedConfig() && cfg.apiKey.trim()) return cfg.baseUrl?.trim() || meta.baseUrl;
  return (id === "custom" && process.env.CUSTOM_AI_BASE_URL?.trim()) || meta.baseUrl;
}

const storedKey = (id: AiProviderId, config: AdminApiConfig) =>
  (hasSavedConfig() && config.providers[id].apiKey.trim()) || envKeyFor(id);

/** Turning a version 1 file (which ignored `enabled`) into a managed one must not switch keys off. */
function managed(config: AdminApiConfig): AdminApiConfig {
  if (config.version >= 2) return config;
  const providers = { ...config.providers };
  for (const id of AI_PROVIDER_IDS) providers[id] = { ...providers[id], enabled: true };
  return {
    ...config,
    version: 2,
    providers,
    priority: providerOrder(config, hasSavedConfig()),
  };
}

function save(config: AdminApiConfig) {
  const priority = providerOrder(config, true);
  const active = priority.find((id) => serverRoute(id, config, true));
  writeAdminApiConfig({
    ...config,
    version: 2,
    priority,
    activeProvider: active ?? priority[0],
    aiEnabled: true,
  });
}

export function listAiProviders(env: Env = import.meta.env) {
  const saved = hasSavedConfig();
  const config = readAdminApiConfig();
  const providers = providerOrder(config, saved).map((id) => {
    const meta = AI_PROVIDERS_META[id];
    const cfg = config.providers[id];
    const key = saved ? cfg.apiKey.trim() : "";
    const env = envKeyFor(id);
    const route = serverRoute(id, config, saved, { ignoreDisabled: true });
    const enabled = !isDisabled(config, saved, id);
    const state = route && enabled ? routeState(route) : null;
    return {
      id,
      model: route?.model ?? ((saved && cfg.model) || meta.defaultModel),
      baseUrl: route?.baseUrl ?? ((saved && cfg.baseUrl) || meta.baseUrl),
      enabled,
      rpm: saved && cfg.rpm !== undefined ? cfg.rpm : meta.rpm,
      keySource: key ? ("saved" as const) : env ? ("env" as const) : null,
      // Only the tail: enough to tell two keys apart, useless to steal.
      keyHint: key || env ? `••••${(key || env).slice(-4)}` : null,
      hasEnvKey: !!env,
      usable: !!route && enabled,
      health: state,
      requestsLastMinute: route ? requestsLastMinute(route) : 0,
    };
  });
  return {
    writable: !env?.PROD,
    aiEnabled: saved ? config.aiEnabled !== false : true,
    maxAttempts: config.maxAttempts ?? 3,
    providers,
    usage: readAiUsage(),
  };
}

export type AiProvidersView = ReturnType<typeof listAiProviders>;

export interface SaveProviderInput {
  id: string;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  enabled?: boolean;
  rpm?: number;
  makePrimary?: boolean;
}

export function saveAiProvider(input: SaveProviderInput, env: Env = import.meta.env) {
  assertAdminApiConfigWritable(env);
  const id = requireId(input.id);
  const meta = AI_PROVIDERS_META[id];
  const config = managed(readAdminApiConfig());
  const cfg = config.providers[id];
  const typed = input.apiKey?.trim();
  const before = storedDestination(id, readAdminApiConfig());
  const baseUrl = input.baseUrl?.trim() || cfg.baseUrl?.trim() || meta.baseUrl;

  if (baseUrl && !/^https?:\/\//i.test(baseUrl))
    throw new Error("The address must start with http:// or https://");
  if (!typed && storedKey(id, readAdminApiConfig()) && originOf(baseUrl) !== originOf(before))
    throw new Error(
      "Enter the API key again to change the address — a stored key is never sent somewhere new.",
    );

  const providers = {
    ...config.providers,
    [id]: {
      ...cfg,
      apiKey: typed || cfg.apiKey,
      model: input.model?.trim() || cfg.model || meta.defaultModel,
      baseUrl,
      enabled: input.enabled ?? cfg.enabled ?? true,
      ...(input.rpm !== undefined ? { rpm: input.rpm } : {}),
    },
  };
  const next: AdminApiConfig = { ...config, providers };
  if (input.makePrimary)
    next.priority = [...new Set([id, ...providerOrder(next, true)])] as AiProviderId[];
  save(next);
}

export function removeAiProviderKey(rawId: string, env: Env = import.meta.env) {
  assertAdminApiConfigWritable(env);
  const id = requireId(rawId);
  const meta = AI_PROVIDERS_META[id];
  const config = managed(readAdminApiConfig());
  const route = serverRoute(id, config, true, { ignoreDisabled: true });
  if (route) clearRouteHealth(route);
  save({
    ...config,
    providers: {
      ...config.providers,
      // The address goes with the key, so a key from the environment can't be sent to it later.
      [id]: { apiKey: "", model: meta.defaultModel, baseUrl: meta.baseUrl, enabled: true },
    },
  });
}

export function orderAiProviders(order: string[], env: Env = import.meta.env) {
  assertAdminApiConfigWritable(env);
  const config = managed(readAdminApiConfig());
  save({
    ...config,
    priority: [...new Set([...order.map(requireId), ...providerOrder(config, true)])],
  });
}

export function saveAiSettings(
  input: { maxAttempts?: number; aiEnabled?: boolean },
  env: Env = import.meta.env,
) {
  assertAdminApiConfigWritable(env);
  const current = managed(readAdminApiConfig());
  const next: AdminApiConfig = {
    ...current,
    ...(input.maxAttempts !== undefined
      ? { maxAttempts: Math.min(5, Math.max(1, Math.round(input.maxAttempts))) }
      : {}),
    ...(input.aiEnabled !== undefined ? { aiEnabled: input.aiEnabled } : {}),
  };
  const priority = providerOrder(next, true);
  const active = priority.find((id) => serverRoute(id, next, true));
  writeAdminApiConfig({
    ...next,
    version: 2,
    priority,
    activeProvider: active ?? priority[0],
  });
}

/* ── Talking to a provider on the admin's behalf ───────────── */

interface ProbeInput {
  id: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

/** The key and address to use: typed values, else the stored key at its stored address only. */
function probeRoute(input: ProbeInput): AiRoute | { error: string } {
  const id = requireId(input.id);
  const meta = AI_PROVIDERS_META[id];
  const config = readAdminApiConfig();
  const typed = input.apiKey?.trim();
  const stored = storedKey(id, config);
  const destination = storedDestination(id, config);
  const asked = input.baseUrl?.trim();
  if (!typed && !stored) return { error: "Add an API key first." };
  if (!typed && asked && originOf(asked) !== originOf(destination))
    return {
      error:
        "Enter the API key to try a different address — a stored key is never sent somewhere new.",
    };
  const baseUrl = typed ? asked || destination : destination;
  if (!baseUrl) return { error: "Enter the provider's address (base URL)." };
  return {
    provider: id,
    apiKey: typed || stored,
    baseUrl,
    model:
      input.model?.trim() || (hasSavedConfig() && config.providers[id].model) || meta.defaultModel,
    source: typed ? "caller" : "saved",
    rpm: 0,
  };
}

const ADVICE: Record<AiFailure["kind"], string> = {
  auth: "The provider rejected this key.",
  quota: "This key's daily or billing quota is used up.",
  "rate-limit": "Too many requests right now — try again shortly.",
  model: "That model (or address) was not found. Use “Load models” to pick one.",
  busy: "The provider is overloaded right now. Try again in a minute.",
  network: "The address could not be reached.",
  other: "The request failed.",
};

/** One tiny request to the chosen model — nothing else, so a test costs one request. */
export async function testAiProvider(input: ProbeInput) {
  const route = probeRoute(input);
  if ("error" in route) return { ok: false, latencyMs: 0, message: route.error };
  if (!route.model) return { ok: false, latencyMs: 0, message: "Enter a model name." };
  const t0 = Date.now();
  try {
    const reply = await callModel(route, route.model, "Reply with the single word OK.", {
      timeoutMs: 25_000,
      maxTokens: 32,
      json: false,
    });
    const latencyMs = Date.now() - t0;
    clearRouteHealth(route);
    logAiUsage({
      provider: route.provider,
      model: route.model,
      task: "test",
      ok: true,
      ms: latencyMs,
      inTokens: reply.inTokens,
      outTokens: reply.outTokens,
    });
    return { ok: true, latencyMs, message: `${route.model} answered in ${latencyMs} ms.` };
  } catch (err) {
    const latencyMs = Date.now() - t0;
    const failure: AiFailure =
      err instanceof AiCallError
        ? err.failure
        : { kind: "other", message: redact(String(err), route.apiKey).slice(0, 200) };
    recordFailure(route, route.model, failure);
    logAiUsage({
      provider: route.provider,
      model: route.model,
      task: "test",
      ok: false,
      ms: latencyMs,
      kind: failure.kind,
      message: failure.message,
    });
    return { ok: false, latencyMs, message: `${ADVICE[failure.kind]} (${failure.message})` };
  }
}

/** The models the provider offers this key. For OpenRouter, only the free ones. */
export async function listAiModels(input: ProbeInput) {
  const route = probeRoute(input);
  if ("error" in route) return { ok: false, models: [] as string[], message: route.error };
  const base = route.baseUrl.replace(/\/+$/, "");
  const url = route.provider === "anthropic" ? `${base}/v1/models?limit=100` : `${base}/models`;
  const headers: Record<string, string> =
    route.provider === "anthropic"
      ? { "x-api-key": route.apiKey, "anthropic-version": "2023-06-01" }
      : { Authorization: `Bearer ${route.apiKey}` };
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (!res.ok)
      return {
        ok: false,
        models: [],
        message: `The provider answered HTTP ${res.status} to the model list request.`,
      };
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    let models = (json.data ?? []).map((m) => String(m.id ?? "").replace(/^models\//, ""));
    if (route.provider === "openrouter")
      models = models.filter((m) => m.endsWith(":free") || m === "openrouter/free");
    models = [...new Set(models.filter(Boolean))].sort().slice(0, 200);
    return { ok: true, models, message: `${models.length} models available.` };
  } catch (err) {
    return { ok: false, models: [], message: redact(String(err), route.apiKey).slice(0, 200) };
  }
}
