/**
 * One request to one provider/model. Throws `AiCallError`, which carries a classified failure —
 * including the provider's own error body, which the SDKs drop for Gemini ("no body").
 */
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

import type { AiProblem } from "./ai-generate.server";
import { CHAT_MAX_WAIT_MS, GENERATION_MAX_WAIT_MS, reserveProviderSlot } from "./ai-pacing.server";
import { classifyAiFailure, type AiFailure, type AiRoute } from "./ai-router.server";
import { logAiUsage } from "./ai-usage.server";

export class AiCallError extends Error {
  failure: AiFailure;
  constructor(failure: AiFailure) {
    super(failure.message);
    this.name = "AiCallError";
    this.failure = failure;
  }
}

/** A request not sent because its provider's shared slot is too far off (see ai-pacing.server.ts). */
export class AiPacingError extends AiCallError {
  waitMs: number;
  constructor(route: AiRoute, waitMs: number) {
    super({
      kind: "busy",
      message: `${route.provider} is at its request limit (${route.rpm} a minute); next slot in ${Math.ceil(waitMs / 1000)}s`,
      retryAfterMs: waitMs,
    });
    this.name = "AiPacingError";
    this.waitMs = waitMs;
  }
}

/**
 * Waits for this provider's shared request slot (every server instance counts together). When the
 * slot is further off than `maxWaitMs`, the request is refused: nothing is sent, and the caller's
 * failover moves on.
 */
async function paceOrRefuse(route: AiRoute, maxWaitMs: number, signal?: AbortSignal): Promise<void> {
  const slot = await reserveProviderSlot(route, { maxWaitMs, signal });
  if (!slot.ok) throw new AiPacingError(route, slot.waitMs);
}

export interface AiReply {
  text: string;
  finish?: string;
  inTokens?: number;
  outTokens?: number;
}

/** Why a reply that arrived is no use. */
export interface ReplyProblem {
  kind: AiProblem;
  message: string;
}

/** A content filter leaves the answer empty: Gemini says "content_filter: RECITATION". */
export const FILTERED = /content_filter|recitation|safety|refusal|blocklist|prohibited/i;

export function emptyReply(reply: AiReply): ReplyProblem | null {
  if (reply.text.trim()) return null;
  return {
    kind: FILTERED.test(reply.finish ?? "") ? "blocked" : "empty",
    message: `finish_reason=${reply.finish ?? "none"}`,
  };
}

/** The router's failure kinds, with a timeout told apart from a lost connection. */
export const problemOf = (failure: AiFailure): AiProblem =>
  failure.kind === "network" && /timed?[ _-]?out|timeout/i.test(failure.message)
    ? "timeout"
    : failure.kind;

export interface StreamModelOptions {
  system?: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  temperature?: number;
  maxTokens?: number;
  /** No word by then means the provider is stuck: the caller should try the next one. */
  firstTokenMs?: number;
  /** The stream went quiet for this long after it had started. */
  idleMs?: number;
  /** Cancels the upstream request (the student pressed Stop or closed the page). */
  signal?: AbortSignal;
  minimalThinking?: boolean;
  /** For the usage log. */
  task?: string;
  attempt?: number;
}

/**
 * AI APIs do not redirect. Following one would let a public address send the server on to a
 * private one, past the check in ai-call-params.server.ts. ("manual", not "error": Workers only
 * accepts "follow" and "manual".)
 */
export const noRedirectFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, redirect: "manual" });

/**
 * One streaming request to one provider/model: yields the answer's text as it is generated, so the
 * first words can reach the student in about a second instead of after the whole reply. Like
 * `callModel` it makes no hidden retries and throws `AiCallError`; unlike it, a request that is
 * stuck is cut off after `firstTokenMs` / `idleMs` so the router can move on. When the consumer
 * stops reading, or `signal` fires, the upstream request is aborted so no more tokens are paid for.
 * Returns how the reply ended (`stop`, `length`, ...).
 */
export async function* streamModel(
  route: AiRoute,
  model: string,
  opts: StreamModelOptions,
): AsyncGenerator<string, { finish?: string }, void> {
  const { firstTokenMs = 15_000, idleMs = 25_000, maxTokens = 3500, temperature = 0.4 } = opts;
  // Before the first-token timer starts: waiting for a shared slot is not the provider being slow.
  await paceOrRefuse(route, CHAT_MAX_WAIT_MS, opts.signal);
  const started = Date.now();
  let gotText = false;
  let recorded = false;
  const record = async (problem: ReplyProblem | null) => {
    recorded = true;
    await logAiUsage({
      provider: route.provider,
      model,
      task: opts.task ?? "stream",
      attempt: opts.attempt,
      ok: !problem,
      ms: Date.now() - started,
      ...(problem ? { kind: problem.kind, message: problem.message } : {}),
    });
  };
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ms);
  };
  const relay = () => controller.abort();
  if (opts.signal?.aborted) controller.abort();
  else opts.signal?.addEventListener("abort", relay, { once: true });

  let body: string | undefined;
  let retryAfter: string | null = null;
  const capture: typeof fetch = async (input, init) => {
    const res = await noRedirectFetch(input, init);
    if (!res.ok) {
      retryAfter = res.headers.get("retry-after");
      body = await res
        .clone()
        .text()
        .catch(() => undefined);
    }
    return res;
  };

  let finish: string | undefined;
  try {
    arm(firstTokenMs);
    if (route.provider === "anthropic") {
      const client = new Anthropic({
        apiKey: route.apiKey,
        baseURL: route.baseUrl || undefined,
        maxRetries: 0,
        fetch: capture,
      });
      const stream = await client.messages.create(
        {
          model,
          max_tokens: maxTokens,
          temperature,
          ...(opts.system ? { system: opts.system } : {}),
          messages: opts.messages,
          stream: true,
        },
        { signal: controller.signal },
      );
      for await (const ev of stream) {
        if (ev.type === "content_block_delta" && ev.delta.type === "text_delta" && ev.delta.text) {
          // The clock only runs while we wait on the provider, not while the consumer is busy.
          clearTimeout(timer);
          gotText = true;
          yield ev.delta.text;
          arm(idleMs);
        } else if (ev.type === "message_delta" && ev.delta.stop_reason) {
          finish = ev.delta.stop_reason;
        }
      }
    } else {
      const client = new OpenAI({
        apiKey: route.apiKey,
        baseURL: route.baseUrl || undefined,
        maxRetries: 0,
        fetch: capture,
      });
      const stream = await client.chat.completions.create(
        {
          model,
          temperature,
          max_tokens: maxTokens,
          ...reasoningOptions(route, model, opts.minimalThinking),
          stream: true,
          messages: [
            ...(opts.system ? [{ role: "system" as const, content: opts.system }] : []),
            ...opts.messages,
          ],
        },
        { signal: controller.signal },
      );
      for await (const chunk of stream) {
        const choice = chunk.choices?.[0];
        const text = choice?.delta?.content;
        if (text) {
          clearTimeout(timer);
          gotText = true;
          yield text;
          arm(idleMs);
        }
        if (choice?.finish_reason) finish = choice.finish_reason;
      }
    }
    // The SDKs end a stream quietly when it is aborted: without this, a Stop or an idle timeout
    // would look like a reply that simply finished.
    if (timedOut) throw new Error("the stream went quiet");
    if (opts.signal?.aborted) throw new Error("aborted");
    // An overloaded Gemini announces it mid-stream as a bare `[{"error":{"code":503}}]` line that
    // the SDK's SSE reader drops, so the reply just stops: no finish reason, no [DONE]. Every hosted
    // provider ends a complete reply with a finish reason; only self-hosted servers may not.
    if (!finish && route.provider !== "custom") {
      throw new AiCallError({
        kind: "busy",
        message: "the provider ended the reply early (it may be overloaded)",
      });
    }
    await record(gotText ? null : emptyReply({ text: "", finish }));
    return { finish };
  } catch (err) {
    if (err instanceof AiCallError) {
      await record({ kind: problemOf(err.failure), message: err.failure.message });
      throw err;
    }
    if (opts.signal?.aborted) throw err; // stopped on purpose: not a provider failure
    const e = err as { status?: number; message?: string };
    const failure = classifyAiFailure({
      status: e.status,
      body,
      message: timedOut
        ? `timed out waiting for ${route.provider} to answer`
        : e.status
          ? (e.message ?? String(err))
          : // No HTTP status means the connection itself failed (reset, "terminated", DNS...).
            `connection problem: ${e.message ?? String(err)}`,
      retryAfter,
      apiKey: route.apiKey,
    });
    await record({ kind: problemOf(failure), message: failure.message });
    throw new AiCallError(failure);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", relay);
    controller.abort();
    // Stopped by the student or dropped by the consumer: a request was still sent.
    if (!recorded) await record(null);
  }
}

/** Minimal thinking on speed-critical routes keeps latency & thinking-token burn near zero. */
export const reasoningOptions = (route: AiRoute, model: string, minimalThinking?: boolean) => {
  if (route.provider === "groq" && model.startsWith("openai/gpt-oss-")) {
    return { reasoning_effort: "low" as const };
  }
  if (route.provider === "gemini" && minimalThinking) {
    return { reasoning_effort: "minimal" as const };
  }
  if (route.provider === "openrouter") {
    // Cap reasoning tokens so free models cannot exhaust max_tokens thinking and return empty text.
    return { reasoning: { max_tokens: minimalThinking ? 256 : 512, exclude: true } };
  }
  return {};
};

export interface JsonSchemaSpec {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
}

export interface CallOptions {
  timeoutMs?: number;
  maxTokens?: number;
  json?: boolean;
  jsonSchema?: JsonSchemaSpec;
  minimalThinking?: boolean;
  temperature?: number;
  system?: string;
  /** For the usage log. */
  task?: string;
  attempt?: number;
  /** What is wrong with the reply, if anything. By default an empty or filtered one. */
  check?: (reply: AiReply) => ReplyProblem | null;
}

/** One request, counted in the usage log whatever happens. `problem` marks an unusable reply. */
export async function callModel(
  route: AiRoute,
  model: string,
  prompt: string,
  opts: CallOptions = {},
): Promise<AiReply & { problem?: ReplyProblem }> {
  // A refused slot never reached the provider, so it is not logged as a request.
  await paceOrRefuse(route, Math.min(GENERATION_MAX_WAIT_MS, opts.timeoutMs ?? 15_000));
  const started = Date.now();
  const entry = {
    provider: route.provider,
    model,
    task: opts.task ?? "generate",
    attempt: opts.attempt,
  };
  let reply: AiReply;
  try {
    reply = await sendOnce(route, model, prompt, opts);
  } catch (err) {
    if (err instanceof AiCallError)
      await logAiUsage({
        ...entry,
        ok: false,
        ms: Date.now() - started,
        kind: problemOf(err.failure),
        message: err.failure.message,
      });
    throw err;
  }
  const problem = (opts.check ?? emptyReply)(reply);
  await logAiUsage({
    ...entry,
    ok: !problem,
    ms: Date.now() - started,
    inTokens: reply.inTokens,
    outTokens: reply.outTokens,
    ...(problem ? { kind: problem.kind, message: problem.message } : {}),
  });
  return problem ? { ...reply, problem } : reply;
}

async function sendOnce(
  route: AiRoute,
  model: string,
  prompt: string,
  opts: CallOptions,
): Promise<AiReply> {
  const { timeoutMs = 15_000, maxTokens = 8000, json = true, temperature = 0.2 } = opts;
  // Free OpenRouter endpoints can queue; cap them short so failover completes on time.
  const effectiveTimeoutMs =
    route.provider === "openrouter" ? Math.min(timeoutMs, 12_000) : timeoutMs;
  const deadline = Date.now() + effectiveTimeoutMs;
  const nextSignal = () => AbortSignal.timeout(Math.max(1, deadline - Date.now()));
  let body: string | undefined;
  let retryAfter: string | null = null;
  const capture: typeof fetch = async (input, init) => {
    const res = await noRedirectFetch(input, init);
    if (!res.ok) {
      retryAfter = res.headers.get("retry-after");
      body = await res
        .clone()
        .text()
        .catch(() => undefined);
    }
    return res;
  };
  try {
    if (route.provider === "anthropic") {
      const client = new Anthropic({
        apiKey: route.apiKey,
        baseURL: route.baseUrl || undefined,
        timeout: effectiveTimeoutMs,
        maxRetries: 0,
        fetch: capture,
      });
      const res = await client.messages.create(
        {
          model,
          max_tokens: maxTokens,
          temperature,
          ...(opts.system ? { system: opts.system } : {}),
          messages: [{ role: "user", content: prompt }],
        },
        // Request-level deadline: the SDK timeout alone only covers the wait for the first byte.
        { signal: nextSignal() },
      );
      return {
        text: res.content[0]?.type === "text" ? res.content[0].text : "",
        finish: res.stop_reason ?? undefined,
        inTokens: res.usage?.input_tokens,
        outTokens: res.usage?.output_tokens,
      };
    }
    // maxRetries 0: the SDK's hidden retries (with long Retry-After waits) made a single request
    // hang for minutes; the router's fallbacks and the client's backoff replace them.
    const client = new OpenAI({
      apiKey: route.apiKey,
      baseURL: route.baseUrl || undefined,
      timeout: effectiveTimeoutMs,
      maxRetries: 0,
      fetch: capture,
    });
    const send = (
      mode: "schema" | "object" | "none",
      useMinimal = Boolean(opts.minimalThinking),
      includeReasoning = true,
    ) =>
      client.chat.completions.create(
        {
          model,
          temperature,
          max_tokens: maxTokens,
          ...(includeReasoning ? reasoningOptions(route, model, useMinimal) : {}),
          ...(mode === "schema" && opts.jsonSchema
            ? {
                response_format: {
                  type: "json_schema" as const,
                  json_schema: {
                    name: opts.jsonSchema.name,
                    strict: opts.jsonSchema.strict ?? true,
                    schema: opts.jsonSchema.schema,
                  },
                },
              }
            : mode !== "none"
              ? { response_format: { type: "json_object" as const } }
              : {}),
          messages: [
            ...(opts.system ? [{ role: "system" as const, content: opts.system }] : []),
            { role: "user" as const, content: prompt },
          ],
        },
        // Request-level deadline: the SDK timeout alone only covers the wait for the first byte.
        { signal: nextSignal() },
      );
    const initialMode = !json ? "none" : opts.jsonSchema ? "schema" : "object";
    let res;
    try {
      res = await send(initialMode);
    } catch (err) {
      // Some free/self-hosted models reject json_schema, reasoning, or reasoning_effort; degrade cleanly.
      const status = (err as { status?: number }).status;
      if (status !== 400) throw err;
      const errBody = body ?? "";
      if (/reasoning_effort|reasoning|thinking/i.test(errBody)) {
        try {
          res = await send(initialMode, false, false);
        } catch (err2) {
          const s2 = (err2 as { status?: number }).status;
          if (!json || s2 !== 400 || !/response_format|json_schema|json/i.test(body ?? ""))
            throw err2;
          res = await send(initialMode === "schema" ? "object" : "none", false, false);
        }
      } else if (json && /response_format|json_schema|json/i.test(errBody)) {
        if (initialMode === "schema") {
          try {
            res = await send("object");
          } catch (err2) {
            const s2 = (err2 as { status?: number }).status;
            if (s2 !== 400 || !/response_format|json/i.test(body ?? "")) throw err2;
            res = await send("none");
          }
        } else {
          res = await send("none");
        }
      } else {
        throw err;
      }
    }
    const choice = res.choices?.[0];
    return {
      text: choice?.message?.content || "",
      finish: choice?.finish_reason,
      inTokens: res.usage?.prompt_tokens,
      outTokens: res.usage?.completion_tokens,
    };
  } catch (err) {
    const e = err as { status?: number; name?: string; message?: string };
    const timedOut =
      !e.status &&
      (e.name === "TimeoutError" ||
        e.name === "AbortError" ||
        /aborted due to timeout|operation was aborted/i.test(e.message ?? "") ||
        Date.now() >= deadline - 50);
    throw new AiCallError(
      classifyAiFailure({
        status: e.status,
        body,
        message: timedOut
          ? `timed out waiting for ${route.provider} response body (${effectiveTimeoutMs}ms)`
          : (e.message ?? String(err)),
        retryAfter,
        apiKey: route.apiKey,
      }),
    );
  }
}
