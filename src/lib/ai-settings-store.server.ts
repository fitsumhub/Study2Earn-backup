/**
 * The ai_provider_settings table behind a 30-second cache. The AI code reads settings
 * synchronously, so every entry point awaits `loadAiSettings()` first and then reads the snapshot.
 * Without the database (or AI_KEYS_SECRET) the snapshot holds no keys and the environment's are used.
 */
import { createHash } from "node:crypto";
import process from "node:process";

import { databaseUrl, env, isProd } from "../server/env.server";
import { decryptKey, encryptKey } from "./ai-key-crypto.server";

const TTL_MS = 30_000;
/** An AI request must not wait out a dead database. */
const READ_TIMEOUT_MS = 3_000;

export type StoredAiProvider = {
  provider: string;
  /** Decrypted; empty when there is no key or it cannot be opened right now. */
  apiKey: string;
  hasKey: boolean;
  baseUrl: string;
  model: string;
  enabled: boolean;
  rpm: number | null;
  sortOrder: number;
  maxAttempts: number;
};

export type AiSettingsWrite = {
  rows: Array<Omit<StoredAiProvider, "hasKey">>;
  removeKey?: string;
  deleteProvider?: string;
};

type State = {
  at: number;
  ok: boolean;
  rows: StoredAiProvider[];
  pending: AiSettingsWrite | null;
};
const g = globalThis as { __s2eAiSettings?: State };
const state = () => (g.__s2eAiSettings ??= { at: 0, ok: true, rows: [], pending: null });

export const usesDatabaseSettings = (env: { PROD?: boolean } | undefined = import.meta.env) =>
  Boolean(env?.PROD) || process.env.AI_SETTINGS_STORE === "db";

function secretInfo(): { value: string; derived: boolean } | null {
  const explicit = process.env.AI_KEYS_SECRET?.trim() ?? "";
  if (explicit.length >= 32) return { value: explicit, derived: false };
  // On real database deployments (Vercel Production / Supabase / Neon), derive a stable key from
  // APP_SECRET or the connection string so Admins can still edit keys without a read-only lockout.
  const fallbackSeed = isProd()
    ? (env("APP_SECRET") ?? env("POSTGRES_URL") ?? env("DATABASE_URL"))
    : env("S2E_DB") === "memory"
      ? undefined
      : (env("APP_SECRET") ?? databaseUrl());
  if (!fallbackSeed) return null;
  return {
    value: createHash("sha256").update(`s2e-ai-keys:${fallbackSeed}`).digest("hex"),
    derived: true,
  };
}

export const usingDerivedKeysSecret = (): boolean => secretInfo()?.derived === true;

/** Why the admin page cannot change anything, or null when it can. */
export function databaseReadOnlyReason(): string | null {
  if (!secretInfo())
    return (
      "Keys can't be saved from the live site until AI_KEYS_SECRET (at least 32 random " +
      "characters) is added to your hosting dashboard's environment variables and the site is " +
      "redeployed. Until then AI keys come from the environment variables only."
    );
  if (!state().ok)
    return "The saved AI settings could not be read, so the environment keys are being used. Try again shortly.";
  return null;
}

/** A key opens only for the provider and address it was saved with. */
const contextOf = (provider: string, baseUrl: string) => `${provider}|${baseUrl}`;

export const aiSettingsRows = (): StoredAiProvider[] => state().rows;

/** Marks the cache stale. The last rows stay until the next load replaces them. */
export function invalidateAiSettings(): void {
  state().at = 0;
}

async function readRows(): Promise<StoredAiProvider[]> {
  const { q } = await import("../server/db/client.server");
  const rows = await q(`select * from ai_provider_settings order by sort_order, provider`);
  const key = secretInfo()?.value ?? null;
  return rows.map((row) => ({
    provider: String(row.provider),
    apiKey:
      (key &&
        row.key_cipher &&
        decryptKey(String(row.key_cipher), contextOf(row.provider, row.base_url), key)) ||
      "",
    hasKey: Boolean(row.key_cipher),
    baseUrl: String(row.base_url),
    model: String(row.model),
    enabled: Boolean(row.enabled),
    rpm: row.rpm === null ? null : Number(row.rpm),
    sortOrder: Number(row.sort_order),
    maxAttempts: Number(row.max_attempts),
  }));
}

export async function loadAiSettings(
  opts: { fresh?: boolean; strict?: boolean; now?: number } = {},
): Promise<void> {
  if (!usesDatabaseSettings()) return;
  const current = state();
  const now = opts.now ?? Date.now();
  if (!opts.fresh && current.at && now - current.at < TTL_MS) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    current.rows = await Promise.race([
      readRows(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), READ_TIMEOUT_MS);
      }),
    ]);
    current.ok = true;
  } catch (e) {
    current.ok = false;
    // Switches and order are kept; saved keys are not used while the table cannot be read.
    current.rows = current.rows.map((row) => ({ ...row, apiKey: "" }));
    console.error("[ai] could not read the saved provider settings:", (e as Error).message);
    if (opts.strict)
      throw new Error("The saved AI settings could not be read. Nothing was changed.");
  } finally {
    clearTimeout(timer);
    // A failure is cached too, so a struggling database is not asked on every request.
    current.at = now;
  }
}

export function queueAiSettings(write: AiSettingsWrite): void {
  state().pending = write;
}

/** Writes what `queueAiSettings` was given. A stored key changes only when a new one is supplied. */
export async function flushAiSettings(updatedBy: string | null): Promise<void> {
  const current = state();
  const write = current.pending;
  current.pending = null;
  if (!write) return;
  const key = secretInfo()?.value ?? null;
  if (!key) throw new Error(databaseReadOnlyReason() ?? "AI_KEYS_SECRET is missing.");
  const before = new Map(current.rows.map((row) => [row.provider, row]));
  const { getDb } = await import("../server/db/client.server");
  await (
    await getDb()
  ).tx(async (db) => {
    if (write.deleteProvider) {
      await db.query(`delete from ai_provider_settings where provider = $1`, [
        write.deleteProvider,
      ]);
    }
    for (const row of write.rows) {
      if (row.provider === write.deleteProvider) continue;
      const old = before.get(row.provider);
      const remove = write.removeKey === row.provider;
      const replace =
        !remove && row.apiKey && (row.apiKey !== old?.apiKey || row.baseUrl !== old?.baseUrl);
      const keep = !replace && !remove;
      await db.query(
        `insert into ai_provider_settings
           (provider, key_cipher, key_last4, base_url, model, enabled, rpm, sort_order, max_attempts, updated_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         on conflict (provider) do update set
           key_cipher = case when $11 then ai_provider_settings.key_cipher else excluded.key_cipher end,
           key_last4 = case when $11 then ai_provider_settings.key_last4 else excluded.key_last4 end,
           base_url = case when $11 and ai_provider_settings.key_cipher is not null
                           then ai_provider_settings.base_url else excluded.base_url end,
           model = excluded.model, enabled = excluded.enabled, rpm = excluded.rpm,
           sort_order = excluded.sort_order, max_attempts = excluded.max_attempts,
           updated_at = now(), updated_by = excluded.updated_by`,
        [
          row.provider,
          replace ? encryptKey(row.apiKey, contextOf(row.provider, row.baseUrl), key) : null,
          replace ? row.apiKey.slice(-4) : null,
          row.baseUrl,
          row.model,
          row.enabled,
          row.rpm,
          row.sortOrder,
          row.maxAttempts,
          updatedBy,
          keep,
        ],
      );
    }
  });
  invalidateAiSettings();
}
