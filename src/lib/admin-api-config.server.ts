/**
 * Server-only admin API configuration persistence.
 * Writes admin-saved API keys and provider settings to `.admin-api-config.json`
 * in the project root, so they survive server restarts without .env edits.
 *
 * Priority chain for API key resolution (highest to lowest):
 *   1. Admin-saved config (this file, .admin-api-config.json)
 *   2. process.env (deployment env vars / .env file)
 *   3. Empty string (no key)
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { AI_PROVIDER_IDS, AI_PROVIDERS_META, type AiProviderId } from "./ai-providers";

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
  return fs.existsSync(configPath());
}

/** Read the persisted admin API config file. Returns defaults if not found or invalid. */
export function readAdminApiConfig(): AdminApiConfig {
  const base = defaults();
  try {
    if (hasSavedConfig()) {
      const parsed = JSON.parse(fs.readFileSync(configPath(), "utf-8")) as Partial<AdminApiConfig>;
      // Deep merge with defaults to handle partial/old configs
      const providers = { ...base.providers, ...(parsed.providers || {}) };
      for (const id of AI_PROVIDER_IDS)
        providers[id] = { ...base.providers[id], ...(parsed.providers?.[id] || {}) };
      return { ...base, ...parsed, providers };
    }
  } catch {
    // Fall through to defaults
  }
  return base;
}

/**
 * The save endpoints have no server-side login check (auth is client-only), so on
 * the live site anyone could replace our keys or point a provider at their own
 * server. Production builds therefore refuse; serverless hosts can't persist this
 * file anyway. Keys for the live site come from environment variables.
 */
export function assertAdminApiConfigWritable(
  env: { PROD?: boolean } | undefined = import.meta.env,
): void {
  if (env?.PROD) {
    throw new Error(
      "AI keys can't be saved from the live site. Set them as environment variables " +
        "(e.g. GEMINI_API_KEY) in your hosting dashboard, or save them from the local dev server.",
    );
  }
}

/** Persist admin API config to the JSON file. */
export function writeAdminApiConfig(config: AdminApiConfig): void {
  assertAdminApiConfigWritable();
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
