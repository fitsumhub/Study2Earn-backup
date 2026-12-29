/**
 * One validated answer from an AI provider: a time limit per try and for the whole request, retries
 * (with a pause) only for trouble that passes on its own, and a specific, safe reason when it still
 * fails. `callModel` counts every request sent. Server-only.
 */
import { AsyncLocalStorage } from "node:async_hooks";

import { AiCallError, callModel, emptyReply, FILTERED, problemOf } from "./ai-call.server";
import { AI_PROVIDERS_META, type AiProviderId } from "./ai-providers";
import {
  blockFor,
  modelCandidates,
  msUntilOpen,
  openAttempts,
  recordFailure,
  recordSuccess,
  slotWaitMs,
  syncQuotaBlocksFromDb,
  takeSlot,
  type AiFailureKind,
  type AiRoute,
} from "./ai-router.server";

export type AiProblem =
  | AiFailureKind
  | "timeout"
  | "blocked"
  | "empty"
  | "invalid_json"
  | "wrong_shape";

export type Verdict<T> =
  | { ok: true; value: T }
  | { ok: false; problem: "invalid_json" | "wrong_shape"; detail?: string };

export interface GenerationTuning {
  maxAttempts?: number;
  attemptTimeoutMs?: number;
  /** Ceiling for all attempts and pauses together; never more than HOST_SAFE_BUDGET_MS. */
  budgetMs?: number;
  backoffMs?: number;
}

export interface AiAttempt {
  provider: string;
  model: string;
  attempt: number;
  ms: number;
  problem?: AiProblem;
  detail?: string;
}

export type Generated<T> =
  | { ok: true; value: T; provider: string; model: string; attempts: AiAttempt[] }
  | { ok: false; problem: AiProblem; reason: string; attempts: AiAttempt[] };

/**
 * Vercel kills a function after `maxDuration` (300 s, vite.config.ts). Keep every on-demand server
 * AI budget <= 75 s (and under the browser's 90 s wait) so requests always end with a clear reply.
 */
export const HOST_SAFE_BUDGET_MS = 50_000;

const DEFAULTS = {
  maxAttempts: 3,
  attemptTimeoutMs: 24_000,
  budgetMs: HOST_SAFE_BUDGET_MS,
  backoffMs: 800,
};

/** Asking again can help: the provider's load, the network, or one bad sample from the model. */
const TEMPORARY: ReadonlySet<AiProblem> = new Set<AiProblem>([
  "busy",
  "rate-limit",
  "network",
  "timeout",
  "blocked",
  "empty",
  "invalid_json",
  "wrong_shape",
]);
const NEEDS_PAUSE: ReadonlySet<AiProblem> = new Set<AiProblem>([
  "busy",
  "rate-limit",
  "network",
  "timeout",
]);

/**
 * Whether a failed request should be given back to the user's daily quota. With their own key, a
 * rejected key or an unknown model is their setting; everything else is the provider's or ours.
 */
export function isRefundable(problem: AiProblem | undefined, ownKey: boolean): boolean {
  return !(ownKey && (problem === "auth" || problem === "model"));
}

const labelOf = (provider: string) =>
  AI_PROVIDERS_META[provider as AiProviderId]?.label ?? "The AI provider";

/** Words for an admin. Built from our own categories: no key and no provider text is echoed. */
export function describeProblem(
  problem: AiProblem,
  ctx: { provider: string; model: string; detail?: string; status?: number; timeoutMs?: number },
): string {
  const who = labelOf(ctx.provider);
  const http = ctx.status ? ` (HTTP ${ctx.status})` : "";
  switch (problem) {
    case "blocked": {
      const filter = /RECITATION|SAFETY|PROHIBITED|BLOCKLIST|refusal/i.exec(ctx.detail ?? "")?.[0];
      return `${who}'s content filter blocked the answer${filter ? ` (${filter.toUpperCase()})` : ""}. Rewording the source text or choosing another model usually helps.`;
    }
    case "empty":
      return `${who} returned an empty answer.`;
    case "invalid_json":
      return `The answer from ${who} was not valid JSON${/cut off/.test(ctx.detail ?? "") ? " (it was cut off at the length limit)" : ""}.`;
    case "wrong_shape":
      return `The answer from ${who} did not match the required format${ctx.detail ? ` (${ctx.detail})` : ""}.`;
    case "timeout":
      return `${who} did not answer within ${Math.round((ctx.timeoutMs ?? DEFAULTS.attemptTimeoutMs) / 1000)} s.`;
    case "rate-limit":
      return `${who} is rate limiting this key${http}. Wait a minute and try again.`;
    case "quota":
      return `This key's quota at ${who} is used up${http}.`;
    case "auth":
      return `${who} rejected the API key${http}.`;
    case "model":
      return `Model "${ctx.model}" was not found at ${who}${http}.`;
    case "busy":
      return `${who} is overloaded${http}. Try again in a minute.`;
    case "network":
      return `Could not reach ${who}.`;
    default:
      return `${who} refused the request${http}.`;
  }
}

/* ── What happened, for the caller of a run that only returns its content ── */

export interface AiOutcome {
  provider?: string;
  model?: string;
  problem?: AiProblem;
  reason?: string;
}

const context = new AsyncLocalStorage<{ pinModel: boolean; outcome: AiOutcome }>();

/**
 * Runs a generator and reports which model answered (or why none did). `pinModel` keeps every
 * request on the requested model: nothing is swapped in for it.
 */
export async function withAiOutcome<T>(
  opts: { pinModel?: boolean },
  fn: () => Promise<T>,
): Promise<{ result: T; outcome: AiOutcome }> {
  const store = { pinModel: Boolean(opts.pinModel), outcome: {} as AiOutcome };
  const result = await context.run(store, fn);
  return { result, outcome: store.outcome };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function generateValidated<T>(input: {
  /** Tried in order; a later one only when an earlier one cannot work at all. */
  routes: AiRoute[];
  task: string;
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  /** Set false for plain Markdown responses (no JSON response_format). Defaults to true. */
  json?: boolean;
  parse: (text: string) => Verdict<T>;
  pinModel?: boolean;
  tuning?: GenerationTuning;
}): Promise<Generated<T>> {
  const t = { ...DEFAULTS, ...input.tuning };
  const store = context.getStore();
  const pin = input.pinModel ?? store?.pinModel ?? false;
  const deadline = Date.now() + Math.min(t.budgetMs, HOST_SAFE_BUDGET_MS);
  /** Not worth starting a request with less time than this. */
  const minLeft = Math.min(3000, t.attemptTimeoutMs / 4);
  const attempts: AiAttempt[] = [];
  let temperature = input.temperature ?? 0.2;
  let last: { problem: AiProblem; reason: string } | undefined;

  await syncQuotaBlocksFromDb(input.routes);

  routes: for (const [index, route] of input.routes.entries()) {
    const models = pin ? [route.model] : modelCandidates(route);
    const tried = new Set<string>();
    // Keep one attempt for each later provider that could answer now, so an overloaded first
    // provider cannot spend them all on its own model names.
    const later = input.routes.slice(index + 1).filter((r) => openAttempts([r]).length > 0).length;
    const limit = Math.min(t.maxAttempts, Math.max(attempts.length + 1, t.maxAttempts - later));
    while (attempts.length < limit) {
      const left = deadline - Date.now();
      if (left < minLeft) break routes;
      const open = models.filter((m) => !blockFor(route, m));
      if (!open.length || slotWaitMs(route) > 0) {
        // Known to be unusable right now: wait only for a short rate limit, else move on.
        const wait = msUntilOpen([route]);
        if (wait !== null && wait > 0 && wait <= 10_000 && wait < left - minLeft) {
          await sleep(wait + 50);
          continue;
        }
        const blocked = blockFor(route, models[0]);
        last ??= {
          problem: blocked?.kind ?? "rate-limit",
          reason: describeProblem(blocked?.kind ?? "rate-limit", {
            provider: route.provider,
            model: route.model,
          }),
        };
        continue routes;
      }
      // A name not tried yet, else the first one again.
      const model = open.find((m) => !tried.has(m)) ?? open[0];
      tried.add(model);
      const attempt = attempts.length + 1;
      const started = Date.now();
      const timeoutMs = Math.min(t.attemptTimeoutMs, left);
      let value: T | undefined;
      let problem: AiProblem;
      let detail: string | undefined;
      let status: number | undefined;
      let retryAfterMs: number | undefined;
      takeSlot(route);
      try {
        const reply = await callModel(route, model, input.prompt, {
          system: input.system,
          timeoutMs,
          maxTokens: input.maxTokens,
          json: input.json ?? true,
          temperature,
          task: input.task,
          attempt,
          check: (r) => {
            const empty = emptyReply(r);
            if (empty) return empty;
            const verdict = input.parse(r.text);
            if (verdict.ok) {
              value = verdict.value;
              return null;
            }
            if (FILTERED.test(r.finish ?? ""))
              return { kind: "blocked", message: `finish_reason=${r.finish}` };
            return {
              kind: verdict.problem,
              message:
                r.finish === "length"
                  ? "answer cut off at the length limit"
                  : (verdict.detail ?? ""),
            };
          },
        });
        if (!reply.problem) {
          recordSuccess(route, model);
          attempts.push({ provider: route.provider, model, attempt, ms: Date.now() - started });
          if (store) {
            store.outcome = { provider: route.provider, model };
          }
          return { ok: true, value: value as T, provider: route.provider, model, attempts };
        }
        problem = reply.problem.kind;
        detail = reply.problem.message;
      } catch (err) {
        if (!(err instanceof AiCallError)) throw err;
        recordFailure(route, model, err.failure);
        problem = problemOf(err.failure);
        detail = err.failure.message;
        status = err.failure.status;
        retryAfterMs = err.failure.retryAfterMs;
      }
      attempts.push({
        provider: route.provider,
        model,
        attempt,
        ms: Date.now() - started,
        problem,
        detail,
      });
      last = {
        problem,
        reason: describeProblem(problem, {
          provider: route.provider,
          model,
          detail,
          status,
          timeoutMs,
        }),
      };
      if (!TEMPORARY.has(problem)) {
        // A missing model or a spent quota belongs to one model name; another may still work.
        const another = models.some((m) => !tried.has(m) && !blockFor(route, m));
        if ((problem === "model" || problem === "quota") && another) continue;
        continue routes;
      }
      // A filtered or empty answer is a matter of sampling: sample a little more freely.
      if (problem === "blocked" || problem === "empty")
        temperature = Math.min(1, temperature + 0.3);
      if (attempts.length >= t.maxAttempts) break routes;
      if (attempts.length >= limit) continue routes;
      if (NEEDS_PAUSE.has(problem)) {
        const pause = Math.max(
          t.backoffMs * 2 ** (attempts.length - 1),
          Math.min(retryAfterMs ?? 0, 10_000),
        );
        if (Date.now() + pause > deadline - minLeft) break routes;
        await sleep(pause);
      }
    }
  }

  const problem = last?.problem ?? "other";
  const tries = attempts.length > 1 ? ` (${attempts.length} attempts)` : "";
  const reason = last ? `${last.reason}${tries}` : "No AI provider is set up.";
  if (store) store.outcome = { ...store.outcome, problem, reason };
  return { ok: false, problem, reason, attempts };
}
