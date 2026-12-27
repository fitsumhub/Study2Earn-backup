/**
 * The AI usage log in Postgres (table `ai_usage_events`): every provider request, shared by all
 * serverless instances. Rows older than 30 days are removed when an admin reads the log.
 */
import type { AiUsageEntry, AiUsageSummary, AiUsageTotals } from "../../lib/ai-usage.server";
import { q, run } from "../db/client.server";

export async function insertAiUsage(entry: AiUsageEntry): Promise<void> {
  await run(
    `insert into ai_usage_events
       (provider, model, task, attempt, ok, kind, message, ms, in_tokens, out_tokens)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      entry.provider,
      entry.model,
      entry.task,
      entry.attempt ?? 1,
      entry.ok,
      entry.kind ?? null,
      entry.message?.slice(0, 300) ?? null,
      Math.max(0, Math.round(entry.ms)),
      entry.inTokens ?? null,
      entry.outTokens ?? null,
    ],
  );
}

const blank = (): AiUsageTotals => ({ requests: 0, failed: 0, inTokens: 0, outTokens: 0, ms: 0 });

export async function readAiUsageFromDb(days: number, now = Date.now()): Promise<AiUsageSummary> {
  await run(`delete from ai_usage_events where at < now() - interval '30 days'`);
  const since = new Date(now - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const rows = await q<{
    day: string;
    provider: string;
    requests: number;
    failed: number;
    in_tokens: number;
    out_tokens: number;
    ms: number;
  }>(
    `select to_char(at at time zone 'UTC', 'YYYY-MM-DD') as day, provider,
            count(*)::int as requests,
            count(*) filter (where not ok)::int as failed,
            coalesce(sum(in_tokens), 0)::int as in_tokens,
            coalesce(sum(out_tokens), 0)::int as out_tokens,
            coalesce(sum(ms), 0)::int as ms
     from ai_usage_events
     where at >= $1::date
     group by 1, 2`,
    [since],
  );
  const today = new Date(now).toISOString().slice(0, 10);
  const summary: AiUsageSummary = { today: {}, total: {}, days, recentErrors: [] };
  for (const r of rows) {
    const add = (t: AiUsageTotals) => {
      t.requests += r.requests;
      t.failed += r.failed;
      t.inTokens += r.in_tokens;
      t.outTokens += r.out_tokens;
      t.ms += r.ms;
    };
    add((summary.total[r.provider] ??= blank()));
    if (r.day === today) add((summary.today[r.provider] ??= blank()));
  }
  const errors = await q<{
    at: string | Date;
    provider: string;
    model: string;
    task: string;
    kind: string | null;
    message: string | null;
    ms: number;
  }>(
    `select at, provider, model, task, kind, message, ms
     from ai_usage_events where not ok order by at desc, id desc limit 20`,
  );
  summary.recentErrors = errors.map((e) => ({
    at: new Date(e.at).getTime(),
    provider: e.provider,
    model: e.model,
    task: e.task,
    ok: false,
    ms: e.ms,
    ...(e.kind ? { kind: e.kind as AiUsageEntry["kind"] } : {}),
    ...(e.message ? { message: e.message } : {}),
  }));
  return summary;
}

/** Latest unresolved quota/auth errors per (provider, model) so cold instances skip exhausted or rejected keys. */
export async function readRecentQuotaCooldownsFromDb(
  windowMs = 3_600_000,
  now = Date.now(),
): Promise<
  Array<{ provider: string; model: string; at: number; message: string; kind?: "quota" | "auth" }>
> {
  const since = new Date(now - windowMs).toISOString();
  const rows = await q<{
    provider: string;
    model: string;
    kind: string;
    at: string | Date;
    message: string | null;
  }>(
    `with latest_block as (
       select distinct on (provider, model, kind) provider, model, kind, at, message
       from ai_usage_events
       where not ok and kind in ('quota', 'auth') and at >= $1::timestamptz
       order by provider, model, kind, at desc
     )
     select l.provider, l.model, l.kind, l.at, l.message
     from latest_block l
     where not exists (
       select 1 from ai_usage_events ok_ev
       where ok_ev.ok
         and ok_ev.provider = l.provider
         and ok_ev.model = l.model
         and ok_ev.at > l.at
     )`,
    [since],
  );
  return rows.map((r) => ({
    provider: r.provider,
    model: r.model,
    kind: r.kind === "auth" ? "auth" : "quota",
    at: new Date(r.at).getTime(),
    message: r.message ?? (r.kind === "auth" ? "auth rejected" : "daily or billing quota exhausted"),
  }));
}
