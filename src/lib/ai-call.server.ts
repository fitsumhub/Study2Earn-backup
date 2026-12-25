/**
 * One request to one provider/model. Throws `AiCallError`, which carries a classified failure —
 * including the provider's own error body, which the SDKs drop for Gemini ("no body").
 */
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

import { classifyAiFailure, type AiFailure, type AiRoute } from "./ai-router.server";

export class AiCallError extends Error {
  failure: AiFailure;
  constructor(failure: AiFailure) {
    super(failure.message);
    this.name = "AiCallError";
    this.failure = failure;
  }
}

export interface AiReply {
  text: string;
  finish?: string;
  inTokens?: number;
  outTokens?: number;
}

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
    return { finish };
  } catch (err) {
    if (err instanceof AiCallError) throw err;
    if (opts.signal?.aborted) throw err; // stopped on purpose: not a provider failure
    const e = err as { status?: number; message?: string };
    throw new AiCallError(
      classifyAiFailure({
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
      }),
    );
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", relay);
    controller.abort();
  }
}

export async function callModel(
  route: AiRoute,
  model: string,
  prompt: string,
  opts: { timeoutMs?: number; maxTokens?: number; json?: boolean; temperature?: number } = {},
): Promise<AiReply> {
  const { timeoutMs = 60_000, maxTokens = 8000, json = true, temperature = 0.2 } = opts;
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
        timeout: timeoutMs,
        maxRetries: 0,
        fetch: capture,
      });
      const res = await client.messages.create({
        model,
        max_tokens: maxTokens,
        temperature,
        messages: [{ role: "user", content: prompt }],
      });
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
      timeout: timeoutMs,
      maxRetries: 0,
      fetch: capture,
    });
    const send = (asJson: boolean) =>
      client.chat.completions.create({
        model,
        temperature,
        max_tokens: maxTokens,
        ...(asJson ? { response_format: { type: "json_object" as const } } : {}),
        messages: [{ role: "user", content: prompt }],
      });
    let res;
    try {
      res = await send(json);
    } catch (err) {
      // Some free and self-hosted models refuse JSON mode; the prompt still asks for JSON.
      const status = (err as { status?: number }).status;
      if (!json || status !== 400 || !/response_format|json/i.test(body ?? "")) throw err;
      res = await send(false);
    }
    const choice = res.choices?.[0];
    return {
      text: choice?.message?.content || "",
      finish: choice?.finish_reason,
      inTokens: res.usage?.prompt_tokens,
      outTokens: res.usage?.completion_tokens,
    };
  } catch (err) {
    const e = err as { status?: number; message?: string };
    throw new AiCallError(
      classifyAiFailure({
        status: e.status,
        body,
        message: e.message ?? String(err),
        retryAfter,
        apiKey: route.apiKey,
      }),
    );
  }
}
