// .server.ts: keeps the AI SDKs and API keys out of the client bundle. Only
// import from createServerFn handlers (see src/lib/api/aplus.functions.ts).
import {
  AiCallError,
  AiPacingError,
  callModel,
  emptyReply,
  streamModel,
  type JsonSchemaSpec,
} from "../ai-call.server";
import { AI_PROVIDERS_META, type AiProviderId } from "../ai-providers";
import {
  blockFor,
  msUntilOpen,
  openAttempts,
  recordFailure,
  recordSuccess,
  redact,
  slotWaitMs,
  syncQuotaBlocksFromDb,
  takeSlot,
  unavailableError,
  type AiRoute,
} from "../ai-router.server";
import { safeParseJson } from "../ai-study-generation.server";
import { hashText } from "./analyze";
import { readChunkCache, writeChunkCache } from "./cache.server";
import { normalizeAiMarkdown, noteMarkdownIssue } from "./markdown";

export interface AiCreds {
  provider: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

/** A single set of credentials, or the server's providers in the order to try them. */
export type AiTarget = AiCreds | AiRoute[];

export type ChunkInput = {
  key: string;
  chapterId: string;
  chapterTitle: string;
  range: string;
  text: string;
};

export function hasKey(c: AiCreds): boolean {
  return !!c.apiKey && c.apiKey.trim().length > 0;
}

function routesOf(target: AiTarget): AiRoute[] {
  if (Array.isArray(target)) return target;
  if (!hasKey(target)) return [];
  const meta = AI_PROVIDERS_META[target.provider as AiProviderId];
  return [
    {
      provider: target.provider,
      apiKey: target.apiKey!,
      baseUrl: target.baseUrl || meta?.baseUrl || "",
      model: target.model || meta?.defaultModel || "gpt-4o-mini",
      source: "caller",
      rpm: 0,
    },
  ];
}

/** Fit all 3 providers (Gemini -> Groq -> OpenRouter) under the 75s server AI budget & 90s client wait (Vercel maxDuration=300s). */
export const PER_MODEL_TIMEOUT_MS = 15_000;
export const TOTAL_BUDGET_MS = 45_000;
/** Minimum time held back for each later open provider so provider #1 cannot starve failover. */
export const PROVIDER_RESERVE_MS = 10_000;
/** Jittered backoff schedule for transient Gemini HTTP 503 overload responses (~1s, ~3s). */
export const GEMINI_503_BACKOFF_MS = [1_000, 3_000] as const;

export function jitteredDelayMs(baseMs: number, rng: () => number = Math.random): number {
  return Math.round(baseMs * (0.8 + Math.max(0, Math.min(1, rng())) * 0.4));
}
/** Max attempts per request path before failing fast or switching provider. */
export const MAX_PIPELINE_ATTEMPTS = 2;
/** A short per-minute wait is better spent here than on another round trip from the browser. */
const MAX_SLOT_WAIT_MS = 4_000;
/** An attempt shorter than this cannot finish, so it is not sent. */
const MIN_ATTEMPT_MS = 1_500;

export interface AttemptLog {
  provider: string;
  model: string;
  ok: boolean;
  latencyMs: number;
  status?: number;
  reason?: string;
}

/** Error carrying the structured per-attempt history and redacted fallback reason. */
export class AiPipelineError extends Error {
  attempts: AttemptLog[];
  fallbackReason: string;
  constructor(message: string, attempts: AttemptLog[], fallbackReason: string) {
    super(message);
    this.name = "AiPipelineError";
    this.attempts = attempts;
    this.fallbackReason = fallbackReason;
  }
}

async function safeRecordMetric(
  input: import("../../server/services/ai-prompts.server").GenerationMetricInput,
  recorder?: (
    m: import("../../server/services/ai-prompts.server").GenerationMetricInput,
  ) => Promise<void>,
): Promise<void> {
  try {
    if (recorder) {
      await recorder(input);
      return;
    }
    const { recordGenerationMetric } = await promptSvc();
    await recordGenerationMetric(input);
  } catch {
    // Logging must never break generation.
  }
}

function summarizeAttempts(attempts: AttemptLog[]): string {
  return attempts
    .map((a) => `${a.provider}/${a.model}: ${a.ok ? "ok" : a.reason || "failed"}`)
    .join(" | ")
    .slice(0, 600);
}

const labelOf = (provider: string) =>
  AI_PROVIDERS_META[provider as AiProviderId]?.label ?? provider;

interface JsonShape {
  /** The model sometimes answers with the bare array although the prompt asks for {"key":[…]}. */
  arrayKey?: string;
  /** Answers holding several arrays ({"cards":[…],"questions":[…]}): salvage each on its own. */
  arrayKeys?: string[];
  /** …or with plain Markdown instead of {"key":"…"}. */
  textKey?: string;
  /** Strict JSON schema enforced when supported by provider. */
  schema?: JsonSchemaSpec;
  /** Optional content validator run after parsing; returning a message rejects and triggers retry. */
  validate?: (data: unknown) => string | null;
}

const CARD_ITEM_SCHEMA = {
  type: "object",
  properties: {
    front: { type: "string" },
    back: { type: "string" },
    kind: {
      type: "string",
      enum: [
        "definition",
        "concept",
        "term",
        "formula",
        "difference",
        "cause-effect",
        "conceptual",
        "exam-fact",
      ],
    },
    sourceRef: { type: "string" },
  },
  required: ["front", "back", "kind", "sourceRef"],
  additionalProperties: false,
};

const QUESTION_ITEM_SCHEMA = {
  type: "object",
  properties: {
    type: {
      type: "string",
      enum: [
        "mcq",
        "true-false",
        "fill-blank",
        "short-answer",
        "matching",
        "scenario",
        "calculation",
      ],
    },
    difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
    question: { type: "string" },
    options: { type: "array", items: { type: "string" } },
    correctIndex: { type: "number" },
    answer: { type: "string" },
    acceptable: { type: "array", items: { type: "string" } },
    pairs: {
      type: "array",
      items: {
        type: "object",
        properties: { left: { type: "string" }, right: { type: "string" } },
        required: ["left", "right"],
        additionalProperties: false,
      },
    },
    explanation: { type: "string" },
    sourceRef: { type: "string" },
  },
  required: ["type", "difficulty", "question", "explanation", "sourceRef"],
  additionalProperties: false,
};

export const NOTES_JSON_SCHEMA: JsonSchemaSpec = {
  name: "smart_notes",
  strict: true,
  schema: {
    type: "object",
    properties: { markdown: { type: "string" } },
    required: ["markdown"],
    additionalProperties: false,
  },
};

export const CARDS_JSON_SCHEMA: JsonSchemaSpec = {
  name: "flashcards",
  strict: true,
  schema: {
    type: "object",
    properties: { cards: { type: "array", items: CARD_ITEM_SCHEMA } },
    required: ["cards"],
    additionalProperties: false,
  },
};

export const EXAM_JSON_SCHEMA: JsonSchemaSpec = {
  name: "exam_questions",
  strict: true,
  schema: {
    type: "object",
    properties: { questions: { type: "array", items: QUESTION_ITEM_SCHEMA } },
    required: ["questions"],
    additionalProperties: false,
  },
};

export const STUDY_ITEMS_JSON_SCHEMA: JsonSchemaSpec = {
  name: "study_items",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: { type: "array", items: CARD_ITEM_SCHEMA },
      questions: { type: "array", items: QUESTION_ITEM_SCHEMA },
    },
    required: ["cards", "questions"],
    additionalProperties: false,
  },
};

export const VERIFY_JSON_SCHEMA: JsonSchemaSpec = {
  name: "answer_verification",
  strict: true,
  schema: {
    type: "object",
    properties: {
      results: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            answerIndex: { type: "number" },
            supported: { type: "boolean" },
            ambiguous: { type: "boolean" },
          },
          required: ["id", "answerIndex", "supported", "ambiguous"],
          additionalProperties: false,
        },
      },
    },
    required: ["results"],
    additionalProperties: false,
  },
};

/** Complete top-level `{…}` items of a (possibly truncated) array — string- and nesting-aware. */
export function salvageArray(text: string): unknown[] {
  const from = text.indexOf("[");
  if (from < 0) return [];
  const items: unknown[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = from + 1; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "]" && depth === 0)
      break; // this array is over; what follows belongs to another
    else if (ch === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === "}") {
      if (depth > 0 && --depth === 0 && start >= 0) {
        try {
          items.push(JSON.parse(text.slice(start, i + 1)));
        } catch {
          // skip a malformed item, keep the rest
        }
        start = -1;
      }
    }
  }
  return items;
}

/** Recover a long string field (e.g. truncated or slightly unescaped `"markdown"`) before discarding 40s of output. */
function salvageStringField(text: string, key: string): string | null {
  const re = new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s*:\\s*"`);
  const match = re.exec(text);
  if (!match) return null;
  let i = match.index + match[0].length;
  let out = "";
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\") {
      const next = text[i + 1];
      if (next === undefined) break;
      if (next === "n") out += "\n";
      else if (next === "r") out += "\r";
      else if (next === "t") out += "\t";
      else if (next === '"' || next === "\\" || next === "/") out += next;
      else if (next === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) {
        out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16));
        i += 4;
      } else {
        out += next;
      }
      i += 2;
      continue;
    }
    if (ch === '"') {
      const tail = text.slice(i + 1);
      if (/^\s*(?:\}\s*(?:```)?\s*$|,\s*"[A-Za-z0-9_]+"\s*:)/.test(tail)) break;
      out += ch;
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  const trimmed = out.trim();
  return trimmed.length >= 200 ? trimmed : null;
}

/** Tolerant parser: objects, bare arrays (wrapped under arrayKey), truncated output, plain text. */
export function parseModelJson<T>(raw: string, shape: JsonShape = {}): T | null {
  if (!raw || typeof raw !== "string") return null;
  let text = raw.trim();
  if (text.startsWith("```")) {
    const outer = text.match(/^```(?:json|markdown|md)?\s*(?:\r?\n)?([\s\S]*)\s*```\s*$/);
    if (outer) text = outer[1].trim();
  } else if (!text.startsWith("{") && !text.startsWith("[")) {
    const fence = text.match(/```(?:json|markdown|md)?\s*([\s\S]*)\s*```/);
    if (fence) text = fence[1].trim();
  }

  // 1. The whole answer is valid JSON — an object, or a bare array.
  try {
    const v: unknown = JSON.parse(text);
    if (Array.isArray(v)) return shape.arrayKey ? ({ [shape.arrayKey]: v } as T) : null;
    if (v && typeof v === "object") {
      if (shape.textKey) {
        const rec = v as Record<string, unknown>;
        if (typeof rec[shape.textKey] === "string") {
          rec[shape.textKey] = normalizeAiMarkdown(rec[shape.textKey] as string);
        }
      }
      return v as T;
    }
  } catch {
    // fall through to the repairing parsers
  }

  if (shape.arrayKeys) {
    const found: Record<string, unknown[]> = {};
    for (const key of shape.arrayKeys) {
      const at = text.indexOf(`"${key}"`);
      const items = at < 0 ? [] : salvageArray(text.slice(at));
      if (items.length) found[key] = items;
    }
    return Object.keys(found).length ? (found as T) : null;
  }

  // 2. Repairs (trailing commas, unquoted keys, truncation). For array-shaped answers only accept
  //    an object that really holds an array — the repairer can otherwise hand back one inner item.
  const repaired = safeParseJson<T>(raw);
  if (repaired && typeof repaired === "object" && !Array.isArray(repaired)) {
    if (!shape.arrayKey || Array.isArray((repaired as Record<string, unknown>)[shape.arrayKey]))
      return repaired;
  }

  // 3. A truncated array still contains whole items worth keeping.
  if (shape.arrayKey) {
    const items = salvageArray(text);
    if (items.length) return { [shape.arrayKey]: items } as T;
  }

  // 4. Truncated/unescaped {"markdown":"..."} JSON wrapper, or plain Markdown instead of JSON (notes).
  if (shape.textKey) {
    const salvaged = salvageStringField(text, shape.textKey);
    if (salvaged) return { [shape.textKey]: normalizeAiMarkdown(salvaged) } as T;
    if (!/^\s*\{/.test(text) && text.length > 200 && /^#{1,4}\s/m.test(text))
      return { [shape.textKey]: normalizeAiMarkdown(text) } as T;
  }
  return null;
}

/** First array in a model answer, whatever the key was called. */
export function pickArray<T>(out: unknown, preferred: string[]): T[] {
  if (Array.isArray(out)) return out as T[];
  if (!out || typeof out !== "object") return [];
  const o = out as Record<string, unknown>;
  for (const k of preferred) if (Array.isArray(o[k])) return o[k] as T[];
  for (const v of Object.values(o)) if (Array.isArray(v)) return v as T[];
  return [];
}

export interface CallMeta {
  provider: string;
  model: string;
  inTokens: number;
  outTokens: number;
  latencyMs: number;
  attempts: AttemptLog[];
  fallbackReason?: string;
}

export interface CompleteJsonOpts {
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  totalBudgetMs?: number;
  /** Absolute time (Date.now() based) by which every attempt must be over. Caps `totalBudgetMs`. */
  deadlineAt?: number;
  reservePerProviderMs?: number;
  minimalThinking?: boolean;
  maxModelAttempts?: number;
  userId?: string;
  promptSlug?: string;
  promptVersion?: number;
  sourceChars?: number;
  /** Request plain Markdown/text directly (`json: false`) instead of JSON wrapping. */
  plainText?: boolean;
  /** Test seam — avoids hitting live provider APIs or DB in unit tests. */
  callImpl?: typeof callModel;
  /** Test seam — observes/skips backoff waits when verifying retry schedules. */
  sleepFn?: (ms: number) => Promise<void>;
  /** Test seam — deterministic jitter source (0..1) for retry delay tests. */
  randomFn?: () => number;
  recordMetricImpl?: (
    m: import("../../server/services/ai-prompts.server").GenerationMetricInput,
  ) => Promise<void>;
  skipQuotaSync?: boolean;
}

/**
 * One JSON completion, reserving budget across providers (Gemini -> Groq -> OpenRouter) so an
 * overloaded first provider cannot starve failover. Awaits metric writes safely for every attempt.
 */
export async function completeJson<T>(
  target: AiTarget,
  task: string,
  prompt: string,
  shape: JsonShape = {},
  opts: CompleteJsonOpts = {},
): Promise<{ data: T; via: string; meta: CallMeta }> {
  const routes = routesOf(target);
  if (!routes.length) throw new Error("NO_AI_KEY");
  if (!opts.skipQuotaSync) await syncQuotaBlocksFromDb(routes);
  const started = Date.now();
  const totalBudget = Math.min(
    opts.totalBudgetMs ?? TOTAL_BUDGET_MS,
    opts.deadlineAt !== undefined ? opts.deadlineAt - started : Infinity,
  );
  if (totalBudget < MIN_ATTEMPT_MS) {
    const reason = "Run time limit reached before the AI call could start";
    throw new AiPipelineError(reason, [], reason);
  }
  const perModelTimeout = Math.min(opts.timeoutMs ?? PER_MODEL_TIMEOUT_MS, totalBudget);
  const reservePerProvider = opts.reservePerProviderMs ?? PROVIDER_RESERVE_MS;
  const callFn = opts.callImpl ?? callModel;
  const sleepFn = opts.sleepFn ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const randomFn = opts.randomFn ?? Math.random;

  // Every provider is waiting for its per-minute window: sit it out if it is short.
  while (!openAttempts(routes).length) {
    const wait = msUntilOpen(routes);
    if (
      wait === null ||
      Date.now() - started + wait > Math.min(MAX_SLOT_WAIT_MS, totalBudget - MIN_ATTEMPT_MS)
    ) {
      const err = unavailableError(routes, labelOf) ?? new Error("AI request failed");
      const reason = redact(err.message);
      await safeRecordMetric(
        {
          userId: opts.userId,
          feature: task,
          promptSlug: opts.promptSlug ?? task,
          promptVersion: opts.promptVersion ?? 0,
          provider: routes[0]?.provider ?? "",
          model: routes[0]?.model ?? "",
          ok: false,
          latencyMs: Date.now() - started,
          sourceChars: opts.sourceChars ?? prompt.length,
          errorMessage: reason,
        },
        opts.recordMetricImpl,
      );
      throw new AiPipelineError(err.message, [], reason);
    }
    await new Promise((r) => setTimeout(r, wait + 50));
  }

  // Group open attempts by provider so we can guarantee time for Groq and OpenRouter.
  const allOpen = openAttempts(routes);
  const grouped: Array<{ route: AiRoute; models: string[] }> = [];
  for (const entry of allOpen) {
    const existing = grouped.find((g) => g.route === entry.route);
    if (existing) existing.models.push(entry.model);
    else grouped.push({ route: entry.route, models: [entry.model] });
  }

  const failures: string[] = [];
  const attempts: AttemptLog[] = [];
  let sent = 0;
  /** Longest wait a shared-slot refusal asked for; reported as AI_BUSY when nothing else answered. */
  let pacingWaitMs = 0;

  for (let pIdx = 0; pIdx < grouped.length; pIdx++) {
    const { route, models } = grouped[pIdx];
    const laterOpen = grouped.length - 1 - pIdx;
    const reserveMs =
      laterOpen > 0 ? Math.min(laterOpen * reservePerProvider, totalBudget * 0.65) : 0;
    const maxModelsHere =
      laterOpen > 0 ? 1 : Math.min(models.length, opts.maxModelAttempts ?? MAX_PIPELINE_ATTEMPTS);
    // Allow 1 fast retry on malformed JSON while inside this provider's reserved time budget;
    // HTTP/timeout errors break immediately to hand off to the next model or provider.
    const maxSamples = shape.schema && task !== "notes" ? 1 : 2;
    const providerDeadline = started + totalBudget - reserveMs;
    const modelQueue = models.slice(0, maxModelsHere);
    const flashLiteModel =
      route.provider === "gemini" && models.includes("gemini-flash-lite-latest")
        ? "gemini-flash-lite-latest"
        : null;
    let queuedFlashLiteAfter503 = false;

    for (let mIdx = 0; mIdx < modelQueue.length; mIdx++) {
      const model = modelQueue[mIdx];
      // An earlier attempt may have condemned this one (rejected key), or used the last slot.
      if (blockFor(route, model) || slotWaitMs(route) > 0) continue;

      const isFlashLiteFallback = queuedFlashLiteAfter503 && model === flashLiteModel;
      let gemini503Retries = 0;
      let geminiSaw503 = false;
      for (let sample = 1; sample <= maxSamples; sample++) {
        const now = Date.now();
        const totalLeft = started + totalBudget - now;
        const left = laterOpen > 0 ? providerDeadline - now : totalLeft;
        if (left < MIN_ATTEMPT_MS) break;

        const attemptTimeout = Math.min(perModelTimeout, left, totalLeft);
        const t0 = Date.now();
        takeSlot(route);
        try {
          let parsed: T | null = null;
          const reply = await callFn(route, model, prompt, {
            timeoutMs: attemptTimeout,
            ...(opts.plainText ? { json: false } : {}),
            ...(!opts.plainText && shape.schema ? { jsonSchema: shape.schema } : {}),
            minimalThinking: opts.minimalThinking ?? true,
            ...(opts.maxTokens ? { maxTokens: opts.maxTokens } : {}),
            ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
            task,
            attempt: ++sent,
            check: (r) => {
              let candidate: T | null = null;
              if (opts.plainText && shape.textKey) {
                const empty = emptyReply(r);
                if (empty) return empty;
                if (/^\s*\{/.test(r.text)) {
                  candidate = parseModelJson<T>(r.text, shape);
                }
                if (!candidate) {
                  candidate = { [shape.textKey]: normalizeAiMarkdown(r.text) } as T;
                }
              } else {
                candidate = parseModelJson<T>(r.text, shape);
                if (!candidate) {
                  return (
                    emptyReply(r) ?? { kind: "invalid_json", message: "Answer was not usable JSON" }
                  );
                }
              }
              if (shape.textKey && typeof candidate === "object" && candidate !== null) {
                const rec = candidate as Record<string, unknown>;
                if (typeof rec[shape.textKey] === "string") {
                  rec[shape.textKey] = normalizeAiMarkdown(rec[shape.textKey] as string);
                }
              }
              const issue = shape.validate?.(candidate);
              if (issue) return { kind: "invalid_json", message: issue };
              parsed = candidate;
              return null;
            },
          });
          recordSuccess(route, model);
          const latencyMs = Date.now() - t0;
          if (parsed) {
            attempts.push({ provider: route.provider, model, ok: true, latencyMs });
            const failedBefore = attempts.filter((a) => !a.ok);
            const fallbackReason = failedBefore.length
              ? summarizeAttempts(failedBefore)
              : undefined;
            return {
              data: parsed,
              via: `${route.provider} · ${model}`,
              meta: {
                provider: route.provider,
                model,
                inTokens: reply.inTokens ?? Math.ceil(prompt.length / 4),
                outTokens: reply.outTokens ?? Math.ceil(reply.text.length / 4),
                latencyMs,
                attempts,
                fallbackReason,
              },
            };
          }
          const head = reply.text.slice(0, 60).replace(/\s+/g, " ");
          const reason = redact(
            `malformed JSON (finish=${reply.finish ?? "?"}, ${reply.text.length} chars${head ? `, starts "${head}"` : ""})`,
            route.apiKey,
          );
          attempts.push({ provider: route.provider, model, ok: false, latencyMs, reason });
          failures.push(`${route.provider}/${model}: ${reason}`);
          await safeRecordMetric(
            {
              userId: opts.userId,
              feature: task,
              promptSlug: opts.promptSlug ?? task,
              promptVersion: opts.promptVersion ?? 0,
              provider: route.provider,
              model,
              ok: false,
              latencyMs,
              tokensIn: reply.inTokens ?? Math.ceil(prompt.length / 4),
              tokensOut: reply.outTokens ?? Math.ceil(reply.text.length / 4),
              sourceChars: opts.sourceChars ?? prompt.length,
              errorMessage: reason,
            },
            opts.recordMetricImpl,
          );
          if (latencyMs >= 10_000) break;
        } catch (err) {
          const latencyMs = Date.now() - t0;
          if (!(err instanceof AiCallError)) {
            const msg = redact(err instanceof Error ? err.message : String(err), route.apiKey);
            attempts.push({ provider: route.provider, model, ok: false, latencyMs, reason: msg });
            await safeRecordMetric(
              {
                userId: opts.userId,
                feature: task,
                promptSlug: opts.promptSlug ?? task,
                promptVersion: opts.promptVersion ?? 0,
                provider: route.provider,
                model,
                ok: false,
                latencyMs,
                sourceChars: opts.sourceChars ?? prompt.length,
                errorMessage: msg,
              },
              opts.recordMetricImpl,
            );
            throw err;
          }
          recordFailure(route, model, err.failure);
          if (err instanceof AiPacingError) pacingWaitMs = Math.max(pacingWaitMs, err.waitMs);
          const reason = redact(err.failure.message, route.apiKey);
          attempts.push({
            provider: route.provider,
            model,
            ok: false,
            latencyMs,
            status: err.failure.status,
            reason,
          });
          failures.push(`${route.provider}/${model}: ${reason} (${Math.round(latencyMs / 1000)}s)`);
          await safeRecordMetric(
            {
              userId: opts.userId,
              feature: task,
              promptSlug: opts.promptSlug ?? task,
              promptVersion: opts.promptVersion ?? 0,
              provider: route.provider,
              model,
              ok: false,
              latencyMs,
              sourceChars: opts.sourceChars ?? prompt.length,
              errorMessage: reason,
            },
            opts.recordMetricImpl,
          );
          if (route.provider === "gemini" && err.failure.status === 503) {
            geminiSaw503 = true;
            if (!isFlashLiteFallback && gemini503Retries < GEMINI_503_BACKOFF_MS.length) {
              const delayMs = jitteredDelayMs(GEMINI_503_BACKOFF_MS[gemini503Retries++], randomFn);
              const waitLimit =
                (laterOpen > 0 ? providerDeadline : started + totalBudget) - Date.now();
              if (waitLimit >= delayMs + MIN_ATTEMPT_MS) {
                await sleepFn(delayMs);
                sample -= 1; // keep sample budget for malformed JSON retries
                continue;
              }
            }
          }
          break; // HTTP/transport error: move straight to next model/provider
        }
      }
      // On a Gemini 503, try gemini-flash-lite-latest before failing over to backup providers.
      if (
        route.provider === "gemini" &&
        geminiSaw503 &&
        flashLiteModel &&
        !modelQueue.includes(flashLiteModel) &&
        !blockFor(route, flashLiteModel) &&
        (laterOpen > 0 ? providerDeadline : started + totalBudget) - Date.now() >= MIN_ATTEMPT_MS
      ) {
        modelQueue.push(flashLiteModel);
        queuedFlashLiteAfter503 = true;
        continue;
      }
      // If this provider's reserved window is over and another provider is waiting, hand off now.
      if (laterOpen > 0 && Date.now() >= providerDeadline - 1000) break;
    }
  }

  const fallbackReason =
    summarizeAttempts(attempts) || redact(failures.join(" | ") || "all providers failed");
  // A refusal by the shared pacer says "wait", not "stop": report it as AI_BUSY with the wait, so the
  // engine's retry loop sleeps for the slot instead of retrying straight away.
  const unavail =
    unavailableError(routes, labelOf) ??
    (pacingWaitMs > 0
      ? new Error(
          `AI_BUSY: a provider is at its request limit — retry-after=${Math.ceil(pacingWaitMs / 1000)}s`,
        )
      : null);
  const message = unavail
    ? `${unavail.message} [${fallbackReason}]`.slice(0, 900)
    : `AI request failed — ${failures.join(" | ")}`.slice(0, 900);
  throw new AiPipelineError(message, attempts, fallbackReason);
}

const promptSvc = () => import("../../server/services/ai-prompts.server");

const langLabel = (lang: string | undefined) =>
  lang === "am" ? "Amharic" : lang === "en" ? "English" : "same language as the SOURCE";

function formatNotesDirectives(cfg: import("../ai-prompt-registry").SmartNotesConfig): string {
  const required = Object.entries(cfg.sections)
    .filter(([, m]) => m === "required")
    .map(([k]) => k);
  const disabled = Object.entries(cfg.sections)
    .filter(([, m]) => m === "disabled")
    .map(([k]) => k);
  const lines = [
    `ACTIVE ADMIN NOTES CONFIGURATION (preset=${cfg.preset}):`,
    `- Writing style: ${cfg.writingStyle} | Depth: ${cfg.explanationDepth} (level ${cfg.detailLevel}/5) | Paragraphs: ${cfg.paragraphLength} | Bullets: ${cfg.bulletUsage}`,
    `- Examples per topic: ${cfg.examplesPerTopic} | Tables: ${cfg.includeTables ? "yes" : "no"} | Diagrams: ${cfg.includeDiagrams ? "yes" : "no"} | Practical applications: ${cfg.includePracticalApps ? "yes" : "no"}`,
    `- Source page/slide references: ${cfg.includePageRefs ? "include exact citations" : "optional"} | Strict source grounding: ${cfg.strictSourceGrounding ? "MANDATORY" : "allow brief framing"}`,
    cfg.labelAddedExplanations
      ? `- Label any supplementary explanation with a single-line '> **Added explanation:**'.`
      : "",
    required.length ? `- Required sections: ${required.join(", ")}` : "",
    disabled.length ? `- Omit disabled sections: ${disabled.join(", ")}` : "",
  ];
  return lines.filter(Boolean).join("\n");
}

function formatFlashcardDirectives(cfg: import("../ai-prompt-registry").FlashcardsConfig): string {
  return [
    `ACTIVE ADMIN FLASHCARDS CONFIGURATION:`,
    `- Enabled card types: ${cfg.enabledTypes.join(", ")}`,
    `- Complexity: ${cfg.complexity} | Answer length: ${cfg.answerLength} | Explanation length: ${cfg.explanationLength}`,
    `- Cognitive distribution target: ${cfg.cognitiveDist.foundational}% foundational / ${cfg.cognitiveDist.conceptual}% conceptual / ${cfg.cognitiveDist.application}% application`,
    `- Difficulty distribution target: ${cfg.difficultyDist.easy}% easy / ${cfg.difficultyDist.medium}% medium / ${cfg.difficultyDist.hard}% hard`,
    `- Duplicate prevention: ${cfg.duplicatePrevention ? "strict" : "normal"} | Source-grounded only: ${cfg.sourceGroundedOnly ? "yes" : "allow supplementary"}`,
  ].join("\n");
}

function formatExamDirectives(
  cfg: import("../ai-prompt-registry").ExamQuizConfig,
  count: number,
): string {
  const dist = cfg.difficultyDist;
  const totalPct = dist.easy + dist.medium + dist.hard + dist.expert || 100;
  const easy = Math.round((count * dist.easy) / totalPct);
  const medium = Math.round((count * dist.medium) / totalPct);
  const expert = Math.round((count * dist.expert) / totalPct);
  const hard = Math.max(0, count - easy - medium - expert);
  const types = cfg.strictMcqCompatibility ? ["mcq"] : cfg.enabledTypes;
  return [
    `ACTIVE ADMIN EXAM QUIZ CONFIGURATION (style=${cfg.examStyle}):`,
    `- Exact difficulty quota for ${count} items: ${easy} easy, ${medium} medium, ${hard} hard, ${expert} expert`,
    `- Allowed question types: ${types.join(", ")}${cfg.strictMcqCompatibility ? " (STRICT MCQ COMPATIBILITY MODE — output ONLY mcq)" : ""}`,
    `- Answer choices per MCQ: ${cfg.answerChoices} | Marks/question: ${cfg.marksPerQuestion} | Explanation required: ${cfg.requireExplanation ? "yes" : "no"} | Explain why distractors fail: ${cfg.requireDistractorRationale ? "yes" : "no"}`,
  ].join("\n");
}

/** Prefer prompt-configured provider/model ONLY if it is already an allowed route in `target`. */
function orderRoutesForPrompt(target: AiTarget, preferredProvider?: string | null): AiTarget {
  if (!preferredProvider || !Array.isArray(target) || target.length <= 1) return target;
  const matching = target.filter((r) => r.provider === preferredProvider);
  if (!matching.length) return target;
  const rest = target.filter((r) => r.provider !== preferredProvider);
  return [...matching, ...rest];
}

export async function genNotes(
  c: AiTarget,
  chunk: ChunkInput,
  ctx: {
    courseTitle: string;
    previousSummary?: string;
    userId?: string;
    deadlineAt?: number;
    skipCache?: boolean;
  },
): Promise<{
  markdown: string;
  via: string;
  model: string;
  promptVersion: number;
  contentHash: string;
  cacheHit?: boolean;
  fallbackReason?: string;
  attempts?: AttemptLog[];
}> {
  const { resolveActivePrompt, resolveFeatureConfigs } = await promptSvc();
  const cfgs = await resolveFeatureConfigs();
  const finalPromptObj = await resolveActivePrompt("smart_notes", {
    document_title: ctx.courseTitle,
    course_name: ctx.courseTitle,
    chapter_title: chunk.chapterTitle,
    chapter_content: chunk.text,
    source_pages: chunk.range,
    learning_objectives: "",
    academic_level: cfgs.notes.academicLevel,
    language: langLabel(cfgs.notes.language),
    previously_generated_content: ctx.previousSummary ?? "None (first section)",
    output_format: "Markdown",
  });

  const contentHash = hashText(chunk.text);
  const orderedRoutes = orderRoutesForPrompt(c, finalPromptObj.provider);
  const primaryModel =
    (Array.isArray(orderedRoutes) ? orderedRoutes[0]?.model : orderedRoutes.model) ||
    "gemini-3.5-flash-lite";
  if (ctx.userId && !ctx.skipCache) {
    const cached = await readChunkCache<{ markdown: string }>({
      userId: ctx.userId,
      task: "notes",
      contentHash,
      promptVersion: finalPromptObj.version,
      model: primaryModel,
    });
    if (cached?.payload?.markdown && cached.payload.markdown.length >= 200) {
      const normalizedCached = normalizeAiMarkdown(cached.payload.markdown);
      if (!noteMarkdownIssue(normalizedCached)) {
        return {
          markdown: normalizedCached,
          via: `${cached.provider || "cache"} · ${cached.model} (cached)`,
          model: cached.model,
          promptVersion: cached.promptVersion,
          contentHash,
          cacheHit: true,
        };
      }
    }
  }

  const prompt = `${finalPromptObj.rendered}\n\n${formatNotesDirectives(cfgs.notes)}\n\nReturn clean Markdown directly without wrapping in JSON or an outer code fence.`;
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<{ markdown?: string }>(
      orderedRoutes,
      "notes",
      prompt,
      {
        textKey: "markdown",
        validate: (d) => {
          const md =
            d && typeof d === "object" ? (d as { markdown?: unknown }).markdown : undefined;
          if (typeof md !== "string" || md.length < 200) return "Notes too short";
          return noteMarkdownIssue(md);
        },
      },
      {
        plainText: true,
        temperature: finalPromptObj.temperature,
        maxTokens: Math.max(finalPromptObj.maxOutputTokens, 2048),
        timeoutMs: Math.min(
          cfgs.shared.requestTimeoutMs || PER_MODEL_TIMEOUT_MS,
          PER_MODEL_TIMEOUT_MS,
        ),
        minimalThinking: true,
        userId: ctx.userId,
        promptSlug: "smart_notes",
        promptVersion: finalPromptObj.version,
        sourceChars: chunk.text.length,
        deadlineAt: ctx.deadlineAt,
      },
    );
    const markdown = normalizeAiMarkdown(data.markdown ?? "");
    const mdIssue = markdown.length < 200 ? "Notes too short" : noteMarkdownIssue(markdown);
    if (mdIssue) throw new Error(mdIssue);
    if (ctx.userId) {
      void writeChunkCache({
        userId: ctx.userId,
        task: "notes",
        contentHash,
        promptVersion: finalPromptObj.version,
        model: meta.model,
        provider: meta.provider,
        payload: { markdown },
      });
    }
    await safeRecordMetric({
      userId: ctx.userId,
      feature: "notes",
      promptSlug: "smart_notes",
      promptVersion: finalPromptObj.version,
      provider: meta.provider,
      model: meta.model,
      ok: true,
      latencyMs: meta.latencyMs,
      tokensIn: meta.inTokens,
      tokensOut: meta.outTokens,
      itemsGenerated: 1,
      sourceChars: chunk.text.length,
    });
    return {
      markdown,
      via,
      model: meta.model,
      promptVersion: finalPromptObj.version,
      contentHash,
      cacheHit: false,
      fallbackReason: meta.fallbackReason,
      attempts: meta.attempts,
    };
  } catch (err) {
    if (!(err instanceof AiPipelineError)) {
      await safeRecordMetric({
        userId: ctx.userId,
        feature: "notes",
        promptSlug: "smart_notes",
        promptVersion: finalPromptObj.version,
        ok: false,
        latencyMs: Date.now() - t0,
        sourceChars: chunk.text.length,
        errorMessage: redact(err instanceof Error ? err.message : String(err)),
      });
    }
    throw err;
  }
}

/** Stream raw markdown/JSON tokens immediately so UI displays the first chunk as it arrives. */
export async function* genNotesStream(
  c: AiTarget,
  chunk: ChunkInput,
  ctx: { courseTitle: string; previousSummary?: string; signal?: AbortSignal },
): AsyncGenerator<string, { model: string; provider: string }, void> {
  const routes = routesOf(c);
  if (!routes.length) throw new Error("NO_AI_KEY");
  const { resolveActivePrompt, resolveFeatureConfigs } = await promptSvc();
  const [cfgs, resolved] = await Promise.all([
    resolveFeatureConfigs(),
    resolveActivePrompt("smart_notes", {
      document_title: ctx.courseTitle,
      course_name: ctx.courseTitle,
      chapter_title: chunk.chapterTitle,
      chapter_content: chunk.text,
      source_pages: chunk.range,
      learning_objectives: "",
      academic_level: "Ethiopian University Undergraduate",
      language: "same language as the SOURCE",
      previously_generated_content: ctx.previousSummary ?? "None (first section)",
      output_format: "Markdown",
    }),
  ]);
  const prompt = `${resolved.rendered}\n\n${formatNotesDirectives(cfgs.notes)}\n\nStream clean Markdown directly without wrapping in JSON.`;
  const ordered = orderRoutesForPrompt(routes, resolved.provider) as AiRoute[];
  const route = ordered[0];
  const model = route.model;
  for await (const delta of streamModel(route, model, {
    messages: [{ role: "user", content: prompt }],
    temperature: resolved.temperature,
    maxTokens: Math.max(resolved.maxOutputTokens, 2048),
    firstTokenMs: PER_MODEL_TIMEOUT_MS,
    idleMs: PER_MODEL_TIMEOUT_MS,
    minimalThinking: true,
    signal: ctx.signal,
    task: "notes_stream",
  })) {
    yield delta;
  }
  return { model, provider: route.provider };
}

type RawCard = { front: string; back: string; kind?: string; sourceRef?: string };
type JsonPrim = string | number | boolean | null;
export type RawQuestion = {
  [k: string]: JsonPrim | JsonPrim[] | Array<{ [k: string]: JsonPrim }> | undefined;
};

const CARD_JSON = `"cards":[{"front":string,"back":string,"kind":"definition|concept|term|formula|difference|cause-effect|conceptual|exam-fact","sourceRef":"Slide 4"}]`;
const QUESTION_JSON = `"questions":[{"type":"mcq","difficulty":"easy|medium|hard","question":string,"options":[string],"correctIndex":number,"answer":string,"acceptable":[string],"pairs":[{"left":string,"right":string}],"explanation":string,"sourceRef":"Slide 4"}]`;

const validCards = (list: RawCard[]) =>
  list.filter((x) => x && typeof x.front === "string" && typeof x.back === "string");

export async function genCards(
  c: AiTarget,
  chunk: ChunkInput,
  count: number,
  opts: { userId?: string; courseTitle?: string; deadlineAt?: number; skipCache?: boolean } = {},
): Promise<{
  cards: RawCard[];
  via: string;
  model: string;
  promptVersion: number;
  contentHash: string;
  cacheHit?: boolean;
  fallbackReason?: string;
  attempts?: AttemptLog[];
}> {
  const { resolveActivePrompt, resolveFeatureConfigs } = await promptSvc();
  const cfgs = await resolveFeatureConfigs();
  const resolved = await resolveActivePrompt("flashcards", {
    document_title: opts.courseTitle ?? chunk.chapterTitle,
    course_name: opts.courseTitle ?? chunk.chapterTitle,
    chapter_title: chunk.chapterTitle,
    chapter_content: chunk.text,
    source_pages: chunk.range,
    card_count: count,
    academic_level: cfgs.flashcards.academicLevel,
    language: langLabel(cfgs.flashcards.language),
    output_format: "JSON",
  });
  const contentHash = hashText(chunk.text);
  const orderedRoutes = orderRoutesForPrompt(c, resolved.provider);
  const primaryModel =
    (Array.isArray(orderedRoutes) ? orderedRoutes[0]?.model : orderedRoutes.model) ||
    "gemini-3.5-flash-lite";
  if (opts.userId && !opts.skipCache) {
    const cached = await readChunkCache<{ cards: RawCard[] }>({
      userId: opts.userId,
      task: "cards",
      contentHash,
      promptVersion: resolved.version,
      model: primaryModel,
    });
    if (cached?.payload?.cards?.length) {
      return {
        cards: validCards(cached.payload.cards),
        via: `${cached.provider || "cache"} · ${cached.model} (cached)`,
        model: cached.model,
        promptVersion: cached.promptVersion,
        contentHash,
        cacheHit: true,
      };
    }
  }
  const prompt = `${resolved.rendered}\n\n${formatFlashcardDirectives(cfgs.flashcards)}`;
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<unknown>(
      orderedRoutes,
      "flashcards",
      prompt,
      { arrayKey: "cards", schema: CARDS_JSON_SCHEMA },
      {
        temperature: resolved.temperature,
        maxTokens: resolved.maxOutputTokens,
        timeoutMs: Math.min(
          cfgs.shared.requestTimeoutMs || PER_MODEL_TIMEOUT_MS,
          PER_MODEL_TIMEOUT_MS,
        ),
        minimalThinking: true,
        userId: opts.userId,
        promptSlug: "flashcards",
        promptVersion: resolved.version,
        sourceChars: chunk.text.length,
        deadlineAt: opts.deadlineAt,
      },
    );
    const cards = validCards(pickArray<RawCard>(data, ["cards", "flashcards"]));
    if (opts.userId && cards.length) {
      void writeChunkCache({
        userId: opts.userId,
        task: "cards",
        contentHash,
        promptVersion: resolved.version,
        model: meta.model,
        provider: meta.provider,
        payload: { cards },
      });
    }
    await safeRecordMetric({
      userId: opts.userId,
      feature: "flashcards",
      promptSlug: "flashcards",
      promptVersion: resolved.version,
      provider: meta.provider,
      model: meta.model,
      ok: true,
      latencyMs: meta.latencyMs,
      tokensIn: meta.inTokens,
      tokensOut: meta.outTokens,
      itemsGenerated: cards.length,
      sourceChars: chunk.text.length,
    });
    return {
      cards,
      via,
      model: meta.model,
      promptVersion: resolved.version,
      contentHash,
      cacheHit: false,
      fallbackReason: meta.fallbackReason,
      attempts: meta.attempts,
    };
  } catch (err) {
    if (!(err instanceof AiPipelineError)) {
      await safeRecordMetric({
        userId: opts.userId,
        feature: "flashcards",
        promptSlug: "flashcards",
        promptVersion: resolved.version,
        ok: false,
        latencyMs: Date.now() - t0,
        sourceChars: chunk.text.length,
        errorMessage: redact(err instanceof Error ? err.message : String(err)),
      });
    }
    throw err;
  }
}

export async function genExam(
  c: AiTarget,
  chunk: ChunkInput,
  count: number,
  opts: { userId?: string; courseTitle?: string; deadlineAt?: number; skipCache?: boolean } = {},
): Promise<{
  questions: RawQuestion[];
  via: string;
  model: string;
  promptVersion: number;
  contentHash: string;
  cacheHit?: boolean;
  fallbackReason?: string;
  attempts?: AttemptLog[];
}> {
  const { resolveActivePrompt, resolveFeatureConfigs } = await promptSvc();
  const cfgs = await resolveFeatureConfigs();
  const resolved = await resolveActivePrompt("exam_mcq", {
    document_title: opts.courseTitle ?? chunk.chapterTitle,
    course_name: opts.courseTitle ?? chunk.chapterTitle,
    chapter_title: chunk.chapterTitle,
    chapter_content: chunk.text,
    source_pages: chunk.range,
    question_count: count,
    difficulty_level: `${cfgs.exam.difficultyDist.easy}% easy / ${cfgs.exam.difficultyDist.medium}% medium / ${cfgs.exam.difficultyDist.hard}% hard / ${cfgs.exam.difficultyDist.expert}% expert`,
    academic_level: cfgs.exam.academicLevel,
    language: langLabel(cfgs.exam.language),
    output_format: "JSON",
  });
  const contentHash = hashText(chunk.text);
  const orderedRoutes = orderRoutesForPrompt(c, resolved.provider);
  const primaryModel =
    (Array.isArray(orderedRoutes) ? orderedRoutes[0]?.model : orderedRoutes.model) ||
    "gemini-3.5-flash-lite";
  if (opts.userId && !opts.skipCache) {
    const cached = await readChunkCache<{ questions: RawQuestion[] }>({
      userId: opts.userId,
      task: "exam",
      contentHash,
      promptVersion: resolved.version,
      model: primaryModel,
    });
    if (cached?.payload?.questions?.length) {
      return {
        questions: cached.payload.questions,
        via: `${cached.provider || "cache"} · ${cached.model} (cached)`,
        model: cached.model,
        promptVersion: cached.promptVersion,
        contentHash,
        cacheHit: true,
      };
    }
  }
  const prompt = `${resolved.rendered}\n\n${formatExamDirectives(cfgs.exam, count)}`;
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<unknown>(
      orderedRoutes,
      "exam",
      prompt,
      { arrayKey: "questions", schema: EXAM_JSON_SCHEMA },
      {
        temperature: resolved.temperature,
        maxTokens: resolved.maxOutputTokens,
        timeoutMs: Math.min(
          cfgs.shared.requestTimeoutMs || PER_MODEL_TIMEOUT_MS,
          PER_MODEL_TIMEOUT_MS,
        ),
        minimalThinking: true,
        userId: opts.userId,
        promptSlug: "exam_mcq",
        promptVersion: resolved.version,
        sourceChars: chunk.text.length,
        deadlineAt: opts.deadlineAt,
      },
    );
    const questions = pickArray<RawQuestion>(data, ["questions", "exam", "items"]);
    if (opts.userId && questions.length) {
      void writeChunkCache({
        userId: opts.userId,
        task: "exam",
        contentHash,
        promptVersion: resolved.version,
        model: meta.model,
        provider: meta.provider,
        payload: { questions },
      });
    }
    await safeRecordMetric({
      userId: opts.userId,
      feature: "exam",
      promptSlug: "exam_mcq",
      promptVersion: resolved.version,
      provider: meta.provider,
      model: meta.model,
      ok: true,
      latencyMs: meta.latencyMs,
      tokensIn: meta.inTokens,
      tokensOut: meta.outTokens,
      itemsGenerated: questions.length,
      sourceChars: chunk.text.length,
    });
    return {
      questions,
      via,
      model: meta.model,
      promptVersion: resolved.version,
      contentHash,
      cacheHit: false,
      fallbackReason: meta.fallbackReason,
      attempts: meta.attempts,
    };
  } catch (err) {
    if (!(err instanceof AiPipelineError)) {
      await safeRecordMetric({
        userId: opts.userId,
        feature: "exam",
        promptSlug: "exam_mcq",
        promptVersion: resolved.version,
        ok: false,
        latencyMs: Date.now() - t0,
        sourceChars: chunk.text.length,
        errorMessage: redact(err instanceof Error ? err.message : String(err)),
      });
    }
    throw err;
  }
}

/**
 * Flashcards and exam questions for one chunk in a single request — resolves BOTH active DB
 * prompts independently so editing Flashcards never alters Exam Quiz instructions.
 */
export async function genStudyItems(
  c: AiTarget,
  chunk: ChunkInput,
  cardCount: number,
  questionCount: number,
  opts: { userId?: string; courseTitle?: string; deadlineAt?: number; skipCache?: boolean } = {},
): Promise<{
  cards: RawCard[];
  questions: RawQuestion[];
  via: string;
  model: string;
  promptVersions: { flashcards: number; exam: number };
  contentHash: string;
  cacheHit?: boolean;
  fallbackReason?: string;
  attempts?: AttemptLog[];
}> {
  const { resolveActivePrompt, resolveFeatureConfigs } = await promptSvc();
  const cfgs = await resolveFeatureConfigs();
  const [cardPrompt, examPrompt] = await Promise.all([
    resolveActivePrompt("flashcards", {
      document_title: opts.courseTitle ?? chunk.chapterTitle,
      course_name: opts.courseTitle ?? chunk.chapterTitle,
      chapter_title: chunk.chapterTitle,
      chapter_content: chunk.text,
      source_pages: chunk.range,
      card_count: cardCount,
      academic_level: cfgs.flashcards.academicLevel,
      language: langLabel(cfgs.flashcards.language),
      output_format: "JSON",
    }),
    resolveActivePrompt("exam_mcq", {
      document_title: opts.courseTitle ?? chunk.chapterTitle,
      course_name: opts.courseTitle ?? chunk.chapterTitle,
      chapter_title: chunk.chapterTitle,
      chapter_content: chunk.text,
      source_pages: chunk.range,
      question_count: questionCount,
      difficulty_level: `${cfgs.exam.difficultyDist.easy}% easy / ${cfgs.exam.difficultyDist.medium}% medium / ${cfgs.exam.difficultyDist.hard}% hard / ${cfgs.exam.difficultyDist.expert}% expert`,
      academic_level: cfgs.exam.academicLevel,
      language: langLabel(cfgs.exam.language),
      output_format: "JSON",
    }),
  ]);
  const contentHash = hashText(chunk.text);
  const combinedPromptVersion = cardPrompt.version * 1000 + examPrompt.version;
  const orderedRoutes = orderRoutesForPrompt(c, examPrompt.provider ?? cardPrompt.provider);
  const primaryModel =
    (Array.isArray(orderedRoutes) ? orderedRoutes[0]?.model : orderedRoutes.model) ||
    "gemini-3.5-flash-lite";
  if (opts.userId && !opts.skipCache) {
    const cached = await readChunkCache<{ cards: RawCard[]; questions: RawQuestion[] }>({
      userId: opts.userId,
      task: "cards+exam",
      contentHash,
      promptVersion: combinedPromptVersion,
      model: primaryModel,
    });
    if (cached?.payload?.cards?.length && cached?.payload?.questions?.length) {
      return {
        cards: validCards(cached.payload.cards),
        questions: cached.payload.questions,
        via: `${cached.provider || "cache"} · ${cached.model} (cached)`,
        model: cached.model,
        promptVersions: { flashcards: cardPrompt.version, exam: examPrompt.version },
        contentHash,
        cacheHit: true,
      };
    }
  }
  const prompt = `Produce BOTH flashcards and exam questions for this single lecture excerpt in one combined JSON response.

PART 1 — FLASHCARDS (follow strictly)
${cardPrompt.rendered}
${formatFlashcardDirectives(cfgs.flashcards)}

PART 2 — EXAM QUESTIONS (follow strictly)
${examPrompt.rendered}
${formatExamDirectives(cfgs.exam, questionCount)}

Respond with ONLY JSON: {${CARD_JSON},${QUESTION_JSON}}`;
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<{
      cards?: RawCard[];
      questions?: RawQuestion[];
    }>(
      orderedRoutes,
      "cards+exam",
      prompt,
      { arrayKeys: ["cards", "questions"], schema: STUDY_ITEMS_JSON_SCHEMA },
      {
        temperature: Math.min(cardPrompt.temperature, examPrompt.temperature),
        maxTokens: Math.max(cardPrompt.maxOutputTokens, examPrompt.maxOutputTokens),
        timeoutMs: Math.min(
          cfgs.shared.requestTimeoutMs || PER_MODEL_TIMEOUT_MS,
          PER_MODEL_TIMEOUT_MS,
        ),
        minimalThinking: true,
        userId: opts.userId,
        promptSlug: "exam_mcq",
        promptVersion: examPrompt.version,
        sourceChars: chunk.text.length,
        deadlineAt: opts.deadlineAt,
      },
    );
    const cards = Array.isArray(data.cards) ? validCards(data.cards) : [];
    const questions = Array.isArray(data.questions) ? data.questions : [];
    if (opts.userId && (cards.length || questions.length)) {
      void writeChunkCache({
        userId: opts.userId,
        task: "cards+exam",
        contentHash,
        promptVersion: combinedPromptVersion,
        model: meta.model,
        provider: meta.provider,
        payload: { cards, questions },
      });
    }
    await Promise.all([
      safeRecordMetric({
        userId: opts.userId,
        feature: "flashcards",
        promptSlug: "flashcards",
        promptVersion: cardPrompt.version,
        provider: meta.provider,
        model: meta.model,
        ok: true,
        latencyMs: meta.latencyMs,
        tokensIn: Math.round(meta.inTokens / 2),
        tokensOut: Math.round(meta.outTokens / 2),
        itemsGenerated: cards.length,
        sourceChars: chunk.text.length,
      }),
      safeRecordMetric({
        userId: opts.userId,
        feature: "exam",
        promptSlug: "exam_mcq",
        promptVersion: examPrompt.version,
        provider: meta.provider,
        model: meta.model,
        ok: true,
        latencyMs: meta.latencyMs,
        tokensIn: Math.round(meta.inTokens / 2),
        tokensOut: Math.round(meta.outTokens / 2),
        itemsGenerated: questions.length,
        sourceChars: chunk.text.length,
      }),
    ]);
    return {
      cards,
      questions,
      via,
      model: meta.model,
      promptVersions: { flashcards: cardPrompt.version, exam: examPrompt.version },
      contentHash,
      cacheHit: false,
      fallbackReason: meta.fallbackReason,
      attempts: meta.attempts,
    };
  } catch (err) {
    if (!(err instanceof AiPipelineError)) {
      await safeRecordMetric({
        userId: opts.userId,
        feature: "flashcards+exam",
        promptSlug: "exam_mcq",
        promptVersion: examPrompt.version,
        ok: false,
        latencyMs: Date.now() - t0,
        sourceChars: chunk.text.length,
        errorMessage: redact(err instanceof Error ? err.message : String(err)),
      });
    }
    throw err;
  }
}

/**
 * Regenerate ONLY the rejected cards or questions, passing back the exact validation failures.
 * Never touches already-valid items.
 */
export async function regenerateRejectedItems(
  c: AiTarget,
  chunk: ChunkInput,
  kind: "cards" | "questions",
  rejected: Array<{ item: unknown; reasons: string[] }>,
  opts: { userId?: string; retryNumber?: number; deadlineAt?: number } = {},
): Promise<{
  cards: RawCard[];
  questions: RawQuestion[];
  via: string;
  fallbackReason?: string;
}> {
  if (!rejected.length) return { cards: [], questions: [], via: "none" };
  const slug = kind === "cards" ? "flashcards" : "exam_mcq";
  const schema = kind === "cards" ? `{${CARD_JSON}}` : `{${QUESTION_JSON}}`;
  const prompt = `Fix ONLY the ${rejected.length} rejected ${kind} below using ONLY the provided SOURCE.
Do NOT invent facts. Follow every requirement:
- Every term must be a real concept/noun phrase (never pronouns like "They"/"It" or generic bare words like "Tables").
- Every definition/answer must be a complete, grammatical sentence (no cut-off phrases, no broken verbs like "is represents", no circular definitions).
- Every item must cite a real sourceRef from the SOURCE (${chunk.range}).
- For MCQ: exactly 4 distinct options, exactly 1 correctIndex (0-3), never reveal the answer in the question stem, never use "all/none of the above".
- For fill-blank: put "____" where the answer goes, make sure the grammar reads smoothly around the blank, and do not reveal the answer in the stem or hint.
- For short-answer/written: give a thorough multi-sentence model answer (at least 25 words covering definition, mechanism, and example from the source).

SOURCE (${chunk.chapterTitle}, ${chunk.range}):
${chunk.text}

REJECTED ${kind.toUpperCase()} AND REASONS:
${JSON.stringify(rejected.slice(0, 12), null, 2)}

Respond with ONLY JSON containing the replacement ${rejected.length} item(s): ${schema}`;
  const { data, via, meta } = await completeJson<{ cards?: RawCard[]; questions?: RawQuestion[] }>(
    c,
    `regen_${kind}`,
    prompt,
    {
      arrayKey: kind,
      schema: kind === "cards" ? CARDS_JSON_SCHEMA : EXAM_JSON_SCHEMA,
    },
    {
      temperature: 0.25,
      timeoutMs: PER_MODEL_TIMEOUT_MS,
      minimalThinking: true,
      userId: opts.userId,
      promptSlug: slug,
      sourceChars: chunk.text.length,
      deadlineAt: opts.deadlineAt,
    },
  );
  const cards =
    kind === "cards" ? validCards(pickArray<RawCard>(data, ["cards", "flashcards"])) : [];
  const questions =
    kind === "questions" ? pickArray<RawQuestion>(data, ["questions", "exam", "items"]) : [];
  await safeRecordMetric({
    userId: opts.userId,
    feature: `regen_${kind}`,
    promptSlug: slug,
    provider: meta.provider,
    model: meta.model,
    ok: true,
    latencyMs: meta.latencyMs,
    tokensIn: meta.inTokens,
    tokensOut: meta.outTokens,
    itemsGenerated: kind === "cards" ? cards.length : questions.length,
    regeneratedCount: rejected.length,
    sourceChars: chunk.text.length,
  });
  return { cards, questions, via, fallbackReason: meta.fallbackReason };
}

/** Independent answer-key check: the model answers each question from the source alone. */
export async function verifyExam(
  c: AiTarget,
  sourceText: string,
  items: Array<{ id: string; question: string; options: string[] }>,
  opts: { userId?: string } = {},
): Promise<{
  results: Array<{ id: string; answerIndex: number; supported: boolean; ambiguous: boolean }>;
  via: string;
  promptVersion: number;
  fallbackReason?: string;
}> {
  const { resolveActivePrompt, resolveFeatureConfigs } = await promptSvc();
  const cfgs = await resolveFeatureConfigs();
  const resolved = await resolveActivePrompt("answer_verification", {
    chapter_content: sourceText,
    previously_generated_content: JSON.stringify(items),
    output_format: "JSON",
  });
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<unknown>(
      orderRoutesForPrompt(c, resolved.provider),
      "verify",
      resolved.rendered,
      { arrayKey: "results", schema: VERIFY_JSON_SCHEMA },
      {
        temperature: resolved.temperature,
        maxTokens: resolved.maxOutputTokens,
        timeoutMs: Math.min(
          cfgs.shared.requestTimeoutMs || PER_MODEL_TIMEOUT_MS,
          PER_MODEL_TIMEOUT_MS,
        ),
        minimalThinking: true,
        userId: opts.userId,
        promptSlug: "answer_verification",
        promptVersion: resolved.version,
        sourceChars: sourceText.length,
      },
    );
    const results = pickArray<{
      id: string;
      answerIndex: number;
      supported: boolean;
      ambiguous: boolean;
    }>(data, ["results", "answers"]);
    const verified = results.filter((r) => r && r.supported && !r.ambiguous).length;
    const flagged = Math.max(0, results.length - verified);
    await safeRecordMetric({
      userId: opts.userId,
      feature: "verify",
      promptSlug: "answer_verification",
      promptVersion: resolved.version,
      provider: meta.provider,
      model: meta.model,
      ok: true,
      latencyMs: meta.latencyMs,
      tokensIn: meta.inTokens,
      tokensOut: meta.outTokens,
      itemsGenerated: results.length,
      itemsVerified: verified,
      itemsFlagged: flagged,
      sourceChars: sourceText.length,
    });
    return { results, via, promptVersion: resolved.version, fallbackReason: meta.fallbackReason };
  } catch (err) {
    if (!(err instanceof AiPipelineError)) {
      await safeRecordMetric({
        userId: opts.userId,
        feature: "verify",
        promptSlug: "answer_verification",
        promptVersion: resolved.version,
        ok: false,
        latencyMs: Date.now() - t0,
        sourceChars: sourceText.length,
        errorMessage: redact(err instanceof Error ? err.message : String(err)),
      });
    }
    throw err;
  }
}
