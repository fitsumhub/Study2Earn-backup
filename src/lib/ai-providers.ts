/**
 * The AI providers the app knows about. Safe to import in the browser: names, addresses and
 * defaults only — keys live on the server.
 */
export const AI_PROVIDER_IDS = [
  "gemini",
  "groq",
  "openrouter",
  "openai",
  "anthropic",
  "deepseek",
  "custom",
] as const;

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

/** Providers allowed when free-only mode is on (the default). Paid providers require AI_FREE_ONLY=false. */
export const FREE_AI_PROVIDER_IDS = ["gemini", "groq", "openrouter", "custom"] as const;

export const isFreeAiProvider = (id: string): boolean =>
  (FREE_AI_PROVIDER_IDS as readonly string[]).includes(id);

/** Retired provider models replaced automatically if still present in saved configs. */
export const RETIRED_AI_MODELS: Partial<Record<AiProviderId, readonly string[]>> = {
  groq: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"],
  // openrouter/free frequently hangs 38-49s and returns empty output (finish_reason=length).
  openrouter: ["openrouter/free"],
};

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  defaultModel: string;
  /** Suggestions only; "Load models" asks the provider for the live list. */
  models: string[];
  baseUrl: string;
  envVar: string;
  keyUrl: string;
  /** Requests per minute the router allows itself (0 = no limit). Editable in the admin page. */
  rpm: number;
  note?: string;
}

/** Listed in the default priority order. */
export const AI_PROVIDERS_META: Record<AiProviderId, AiProviderMeta> = {
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    models: [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-flash-lite-latest",
      "gemini-flash-latest",
    ],
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    envVar: "GEMINI_API_KEY",
    keyUrl: "https://aistudio.google.com/apikey",
    rpm: 15,
    note: "Free tier has a daily request limit per model; gemini-3.8-flash allows very few, so it is only used if chosen here.",
  },
  groq: {
    id: "groq",
    label: "Groq",
    defaultModel: "openai/gpt-oss-120b",
    models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
    baseUrl: "https://api.groq.com/openai/v1",
    envVar: "GROQ_API_KEY",
    keyUrl: "https://console.groq.com/keys",
    rpm: 30,
    note: "Free tier also limits tokens per minute, so large lectures may pause.",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    defaultModel: "google/gemma-4-31b-it:free",
    models: [
      "google/gemma-4-31b-it:free",
      "google/gemma-4-26b-a4b-it:free",
      "nvidia/nemotron-3.5-lightning:free",
    ],
    baseUrl: "https://openrouter.ai/api/v1",
    envVar: "OPENROUTER_API_KEY",
    keyUrl: "https://openrouter.ai/keys",
    rpm: 20,
    note: "Uses a named :free model by default (reasoning capped). Free models rotate, so use Load models if one stops answering. openrouter/free is disabled because it burns tokens on reasoning and returns empty output.",
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini"],
    baseUrl: "https://api.openai.com/v1",
    envVar: "OPENAI_API_KEY",
    keyUrl: "https://platform.openai.com/api-keys",
    rpm: 60,
    note: "Paid.",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic Claude",
    defaultModel: "claude-3-5-haiku-20241022",
    models: ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-3-5-haiku-20241022"],
    baseUrl: "https://api.anthropic.com",
    envVar: "ANTHROPIC_API_KEY",
    keyUrl: "https://console.anthropic.com/settings/keys",
    rpm: 50,
    note: "Paid.",
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat"],
    baseUrl: "https://api.deepseek.com",
    envVar: "DEEPSEEK_API_KEY",
    keyUrl: "https://platform.deepseek.com/api_keys",
    rpm: 60,
    note: "Paid.",
  },
  custom: {
    id: "custom",
    label: "Custom (OpenAI-compatible)",
    defaultModel: "",
    models: [],
    baseUrl: "",
    envVar: "CUSTOM_AI_API_KEY",
    keyUrl: "",
    rpm: 0,
    note: "A self-hosted or gateway endpoint.",
  },
};

export const isAiProviderId = (v: unknown): v is AiProviderId =>
  typeof v === "string" && (AI_PROVIDER_IDS as readonly string[]).includes(v);

/** Which provider a pasted key belongs to, when its prefix says so. */
export function providerForKey(raw: string): AiProviderId | null {
  const key = raw.trim();
  if (/^(AIza|AQ\.)/.test(key)) return "gemini";
  if (key.startsWith("gsk_")) return "groq";
  if (key.startsWith("sk-or-")) return "openrouter";
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (key.startsWith("sk-proj-")) return "openai";
  return null;
}
