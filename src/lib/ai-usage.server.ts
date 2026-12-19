/**
 * A small record of what was sent to AI providers: counts, latency, tokens and recent errors.
 * No prompts, no answers, no keys. Kept in memory and, where the disk is writable, in a gitignored
 * file so it survives a server restart.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import type { AiFailureKind } from "./ai-router.server";

export interface AiUsageEntry {
  provider: string;
  model: string;
  task: string;
  ok: boolean;
  ms: number;
  kind?: AiFailureKind;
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

export function logAiUsage(entry: AiUsageEntry, now = Date.now()): void {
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
}

export function readAiUsage(now = Date.now()) {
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
