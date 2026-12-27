/**
 * A small record of what was sent to AI providers: counts, latency, tokens and recent errors.
 * No prompts, no answers, no keys. Saved in Postgres when this process has a database (every
 * deployment does), because serverless instances share no memory and their disk is read-only. Also
 * kept in memory and, where the disk is writable, in a gitignored file, for processes without one.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { isDbOpen } from "../server/db/client.server";
import type { AiProblem } from "./ai-generate.server";

export interface AiUsageEntry {
  provider: string;
  model: string;
  task: string;
  /** 1 for the first try, 2 and up for retries. */
  attempt?: number;
  ok: boolean;
  ms: number;
  kind?: AiProblem;
  message?: string;
  inTokens?: number;
  outTokens?: number;
}

export interface AiUsageTotals {
  requests: number;
  failed: number;
  inTokens: number;
  outTokens: number;
  ms: number;
}

export interface AiUsageSummary {
  today: Record<string, AiUsageTotals>;
  total: Record<string, AiUsageTotals>;
  days: number;
  recentErrors: Array<AiUsageEntry & { at: number }>;
}

interface Store {
  /** day (YYYY-MM-DD) → provider → totals */
  days: Record<string, Record<string, AiUsageTotals>>;
  errors: Array<AiUsageEntry & { at: number }>;
}

const KEEP_DAYS = 14;
const KEEP_ERRORS = 50;

const filePath = () =>
  path.resolve(process.cwd(), process.env.AI_USAGE_LOG_PATH || ".ai-usage.json");

let store: Store | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function load(): Store {
  if (store) return store;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath(), "utf-8")) as Store;
    store = { days: parsed.days ?? {}, errors: parsed.errors ?? [] };
  } catch {
    store = { days: {}, errors: [] };
  }
  return store;
}

function persistSoon() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    try {
      fs.writeFileSync(filePath(), JSON.stringify(store), "utf-8");
    } catch {
      // read-only host: the in-memory record still works
    }
  }, 1500);
  timer.unref?.();
}

/**
 * Counts one provider request. Await it: a serverless function may be frozen as soon as its
 * response is sent. It never throws.
 */
export async function logAiUsage(entry: AiUsageEntry, now = Date.now()): Promise<void> {
  const line = `[ai] task=${entry.task} provider=${entry.provider} model=${entry.model} attempt=${entry.attempt ?? 1} ms=${entry.ms} outcome=${entry.ok ? "ok" : (entry.kind ?? "failed")}`;
  if (entry.ok) console.info(line);
  else console.warn(`${line} ${entry.message ?? ""}`.trim());
  const s = load();
  const day = new Date(now).toISOString().slice(0, 10);
  const byProvider = (s.days[day] ??= {});
  const t = (byProvider[entry.provider] ??= {
    requests: 0,
    failed: 0,
    inTokens: 0,
    outTokens: 0,
    ms: 0,
  });
  t.requests++;
  t.ms += entry.ms;
  t.inTokens += entry.inTokens ?? 0;
  t.outTokens += entry.outTokens ?? 0;
  if (!entry.ok) {
    t.failed++;
    s.errors = [...s.errors, { ...entry, at: now }].slice(-KEEP_ERRORS);
  }
  for (const old of Object.keys(s.days).sort().slice(0, -KEEP_DAYS)) delete s.days[old];
  persistSoon();
  if (!isDbOpen()) return;
  try {
    const { insertAiUsage } = await import("../server/services/ai-usage.server");
    await insertAiUsage(entry);
  } catch (err) {
    console.warn("[ai] could not save usage:", err instanceof Error ? err.message : err);
  }
}

/** Recent unresolved quota/auth hits from Postgres, or [] when no database is open or the query fails. */
export async function readRecentQuotaCooldowns(
  windowMs = 3_600_000,
  now = Date.now(),
): Promise<
  Array<{ provider: string; model: string; at: number; message: string; kind?: "quota" | "auth" }>
> {
  if (!isDbOpen()) return [];
  const { readRecentQuotaCooldownsFromDb } = await import("../server/services/ai-usage.server");
  return readRecentQuotaCooldownsFromDb(windowMs, now);
}

/** What admins see: the database's figures, or this process's own when it has no database. */
export async function readAiUsageSummary(now = Date.now()): Promise<AiUsageSummary> {
  if (isDbOpen()) {
    try {
      const { readAiUsageFromDb } = await import("../server/services/ai-usage.server");
      return await readAiUsageFromDb(KEEP_DAYS, now);
    } catch (err) {
      console.warn("[ai] could not read saved usage:", err instanceof Error ? err.message : err);
    }
  }
  return readAiUsage(now);
}

export function readAiUsage(now = Date.now()): AiUsageSummary {
  const s = load();
  const today = new Date(now).toISOString().slice(0, 10);
  const total: Record<string, AiUsageTotals> = {};
  for (const byProvider of Object.values(s.days))
    for (const [provider, t] of Object.entries(byProvider)) {
      const sum = (total[provider] ??= {
        requests: 0,
        failed: 0,
        inTokens: 0,
        outTokens: 0,
        ms: 0,
      });
      for (const k of Object.keys(sum) as Array<keyof AiUsageTotals>) sum[k] += t[k];
    }
  return {
    today: s.days[today] ?? {},
    total,
    days: KEEP_DAYS,
    recentErrors: [...s.errors].reverse().slice(0, 20),
  };
}
