/**
 * Server-only admin API configuration persistence.
 * Production keeps admin-saved keys and provider settings encrypted in the database
 * (ai-settings-store.server.ts); local development writes `.admin-api-config.json`.
 *
 * Priority chain for API key resolution (highest to lowest):
 *   1. Admin-saved config (the database, or the local file)
 *   2. process.env (deployment env vars / .env file)
 *   3. Empty string (no key)
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import {
  AI_PROVIDER_IDS,
  AI_PROVIDERS_META,
  isAiProviderId,
  RETIRED_AI_MODELS,
  type AiProviderId,
} from "./ai-providers";
import {
  aiSettingsRows,
  databaseReadOnlyReason,
  queueAiSettings,
  usesDatabaseSettings,
} from "./ai-settings-store.server";

// The file lives next to package.json and is gitignored. ADMIN_API_CONFIG_PATH points elsewhere,
// so tests can run against a scratch file without touching (or deleting) the real keys.
const configPath = () =>
  path.resolve(process.cwd(), process.env.ADMIN_API_CONFIG_PATH || ".admin-api-config.json");

export type AiProviderSettings = {
  apiKey: string;
  model: string;
  baseUrl?: string;
  enabled?: boolean;
  /** Requests per minute; unset = the provider's default, 0 = no limit. */
  rpm?: number;
};

export type AdminApiConfig = {
  /** 2 = written by the provider manager: `priority` and each `enabled` flag are meaningful. */
  version: number;
  activeProvider: string;
  aiEnabled: boolean;
  providers: Record<AiProviderId, AiProviderSettings>;
  priority?: string[];
  /** Attempts the app makes for one section before giving up. */
  maxAttempts?: number;
  updatedAt: string;
};

const defaultProviders = () =>
  Object.fromEntries(
    AI_PROVIDER_IDS.map((id) => [
      id,
      {
        apiKey: "",
        model: AI_PROVIDERS_META[id].defaultModel,
        baseUrl: AI_PROVIDERS_META[id].baseUrl,
        // Nothing is "switched off" until the admin switches it off.
        enabled: true,
      },
    ]),
  ) as Record<AiProviderId, AiProviderSettings>;

const defaults = (): AdminApiConfig => ({
  version: 1,
  activeProvider: "gemini",
  aiEnabled: true,
  providers: defaultProviders(),
  updatedAt: new Date().toISOString(),
});

export function hasSavedConfig(): boolean {
  return usesDatabaseSettings() ? aiSettingsRows().length > 0 : fs.existsSync(configPath());
}

/** The database rows in the shape the file has always had. */
function configFromDatabase(): AdminApiConfig {
  const base = defaults();
  const rows = aiSettingsRows();
  if (!rows.length) return base;
  for (const row of rows) {
    if (!isAiProviderId(row.provider)) continue;
    const meta = AI_PROVIDERS_META[row.provider];
    const retired = RETIRED_AI_MODELS[row.provider]?.includes(row.model);
    base.providers[row.provider] = {
      apiKey: row.apiKey,
      model: (!retired && row.model) || meta.defaultModel,
      // Without its key, the saved address is dropped: the environment key must not be sent there.
      baseUrl: row.hasKey && !row.apiKey ? meta.baseUrl : row.baseUrl || meta.baseUrl,
      enabled: row.enabled,
      ...(row.rpm !== null ? { rpm: row.rpm } : {}),
    };
  }
  const priority = rows.map((row) => row.provider).filter(isAiProviderId);
  return {
    ...base,
    version: 2,
    priority,
    activeProvider: priority[0] ?? base.activeProvider,
    maxAttempts: rows[0].maxAttempts,
  };
}

/** Read the persisted admin API config file. Returns defaults if not found or invalid. */
export function readAdminApiConfig(): AdminApiConfig {
  if (usesDatabaseSettings()) return configFromDatabase();
  const base = defaults();
  try {
    if (hasSavedConfig()) {
      const parsed = JSON.parse(fs.readFileSync(configPath(), "utf-8")) as Partial<AdminApiConfig>;
      // Deep merge with defaults to handle partial/old configs
      const providers = { ...base.providers, ...(parsed.providers || {}) };
      for (const id of AI_PROVIDER_IDS) {
        providers[id] = { ...base.providers[id], ...(parsed.providers?.[id] || {}) };
        const retired = RETIRED_AI_MODELS[id];
        if (retired?.includes(providers[id].model)) {
          providers[id].model = AI_PROVIDERS_META[id].defaultModel;
        }
      }
      return { ...base, ...parsed, providers };
    }
  } catch {
    // Fall through to defaults
  }
  return base;
}

/**
 * Why nothing can be saved, or null. A production build has no file to write, so it needs the
 * database and AI_KEYS_SECRET.
 */
export function adminApiConfigReadOnlyReason(
  env: { PROD?: boolean } | undefined = import.meta.env,
): string | null {
  return usesDatabaseSettings(env) ? databaseReadOnlyReason() : null;
}

export function assertAdminApiConfigWritable(
  env: { PROD?: boolean } | undefined = import.meta.env,
): void {
  const reason = adminApiConfigReadOnlyReason(env);
  if (reason) throw new Error(reason);
}

/**
 * Persist the config. In database mode it is queued, and `flushAiSettings` writes it: a key that is
 * not supplied stays as stored unless `removeKey` names its provider.
 */
export function writeAdminApiConfig(
  config: AdminApiConfig,
  opts: { removeKey?: string; deleteProvider?: string } = {},
): void {
  assertAdminApiConfigWritable();
  if (usesDatabaseSettings()) {
    const order = [...new Set([...(config.priority ?? []), ...AI_PROVIDER_IDS])];
    queueAiSettings({
      removeKey: opts.removeKey,
      deleteProvider: opts.deleteProvider,
      rows: order
        .filter(isAiProviderId)
        .filter((id) => id !== opts.deleteProvider)
        .map((id, sortOrder) => {
          const cfg = config.providers[id];
          return {
            provider: id,
            apiKey: cfg.apiKey.trim(),
            baseUrl: cfg.baseUrl?.trim() ?? "",
            model: cfg.model?.trim() ?? "",
            enabled: cfg.enabled !== false,
            rpm: cfg.rpm ?? null,
            sortOrder,
            maxAttempts: config.maxAttempts ?? 3,
          };
        }),
    });
    return;
  }
  const updated = { ...config, updatedAt: new Date().toISOString() };
  fs.writeFileSync(configPath(), JSON.stringify(updated, null, 2), "utf-8");
}

export function envKeyFor(provider: string): string {
  const meta = AI_PROVIDERS_META[provider as AiProviderId];
  return meta ? process.env[meta.envVar]?.trim() || "" : "";
}

/** Get the resolved API key for a provider — admin config takes priority over env vars. */
export function resolveApiKey(provider: string): string {
  const adminKey = readAdminApiConfig().providers[provider as AiProviderId]?.apiKey?.trim();
  return adminKey || envKeyFor(provider);
}

/** Get the resolved model for a provider. */
export function resolveModel(provider: string): string {
  const id = provider as AiProviderId;
  return (
    readAdminApiConfig().providers[id]?.model?.trim() ||
    AI_PROVIDERS_META[id]?.defaultModel ||
    "gemini-3.5-flash-lite"
  );
}

/** Get the resolved base URL for a provider. */
export function resolveBaseUrl(provider: string): string | undefined {
  const id = provider as AiProviderId;
  return (
    readAdminApiConfig().providers[id]?.baseUrl?.trim() ||
    AI_PROVIDERS_META[id]?.baseUrl ||
    undefined
  );
}

/** Get complete resolved settings for a provider. */
export function resolveProviderSettings(provider: string): {
  apiKey: string;
  model: string;
  baseUrl?: string;
} {
  return {
    apiKey: resolveApiKey(provider),
    model: resolveModel(provider),
    baseUrl: resolveBaseUrl(provider),
  };
}

/** Get the currently active provider from admin config. */
export function resolveActiveProvider(): {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl?: string;
} {
  const provider = readAdminApiConfig().activeProvider || "gemini";
  const settings = resolveProviderSettings(provider);
  // If active provider has no key, try gemini as fallback
  if (!settings.apiKey) {
    const gemini = resolveProviderSettings("gemini");
    if (gemini.apiKey) return { provider: "gemini", ...gemini };
  }
  return { provider, ...settings };
}
