/**
 * The tutor chat, streamed and routed.
 *
 * Before, a chat message waited for the *whole* reply before a single word reached the student, tried
 * one provider with up to nine Gemini model names in a row (each with the SDK's hidden retries) and
 * forgot every failure straight away — so a dead model or a used-up quota was paid for on every
 * message. Now the reply is streamed as it is generated, providers are tried best-first through the
 * router (which remembers quota/key/model failures and rate limits), a provider that has not
 * produced a word within a few seconds is skipped, and the offline curriculum engine is only the last
 * resort. Server-only; state is per server process and shared with the A+ engine.
 */
import { z } from "zod";

import { AiCallError, AiPacingError, problemOf, streamModel } from "./ai-call.server";
import type { AiProblem } from "./ai-generate.server";
import { resolveAiRoutes } from "./ai-call-params.server";
import { loadAiSettings } from "./ai-settings-store.server";
import { AI_PROVIDERS_META, isAiProviderId } from "./ai-providers";
import { isOversizedInput } from "./input-bounds";
import {
  blockFor,
  classifyAiFailure,
  msUntilOpen,
  openAttempts,
  recordFailure,
  recordSuccess,
  redact,
  routeId,
  slotWaitMs,
  syncQuotaBlocksFromDb,
  takeSlot,
  type AiFailure,
  type AiRoute,
} from "./ai-router.server";
import { extractAllowedPages, stripInvalidCitations } from "./aplus/citations";
import {
  buildChatSystemInstruction,
  offlineTutorNotice,
  isAmharicText,
  type ChatCompletionResult,
} from "./ai-study-generation.server";

export const OFFLINE_CHAT_MODEL = "Studley Ethiopian Curriculum Engine (Local Grounded)";

/** Most provider/model pairs one message may try before giving up to the offline engine. */
const MAX_ATTEMPTS = 4;
/** A provider that has not produced a word by then is skipped (unless it is the last one left). */
const FIRST_WORD_MS = 7_000;
const LAST_CHANCE_FIRST_WORD_MS = 30_000;
/**
 * After a timeout or overload a route is tried last for this long, so the next message is not
 * slowed too. It doubles with every failure in a row (an overloaded provider stays overloaded for
 * minutes, not seconds) up to the cap, and is forgotten after its first complete reply.
 */
const SLOW_PENALTY_MS = 30_000;
const SLOW_PENALTY_MAX_MS = 5 * 60_000;
const MAX_REPLY_TOKENS = 3500;
const MAX_BODY_CHARS = 400_000;
/** When every attempt failed only because of overload, pause this long and try once more... */
const SECOND_PASS_PAUSE_MS = 1_200;
/** ...but only if the answer has not already taken this long. */
const SECOND_PASS_WITHIN_MS = 25_000;

export interface ChatStreamParams {
  messages: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  course?: string;
  tool?: string;
  language?: "en" | "am";
  systemPrompt?: string;
  temperature?: number;
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  /**
   * `provider`/`apiKey`/... are already the one route to use (resolved by the caller): no failover
   * to other providers. Without it they are the caller's *request* and the server's own providers
   * back it up.
   */
  pinned?: boolean;
  /** Set by the server while an administrator has AI paused: its own providers are not used. */
  noServerRoutes?: boolean;
  /** An administrator testing a model: that one only, never another name in its place. */
  exactModel?: boolean;
}

export type ChatStreamEvent =
  | { type: "open" }
  | { type: "start"; provider: string; model: string; source: "ai" | "curriculum_engine" }
  | { type: "delta"; text: string }
  /** What was shown so far was from an attempt that ended early: throw it away, a new attempt follows. */
  | { type: "reset" }
  | {
      type: "done";
      source: "ai" | "curriculum_engine";
      provider: string;
      model: string;
      finish?: string;
      /** Milliseconds until the first word. */
      ttftMs: number;
      totalMs: number;
      /** Why the offline engine answered instead of an AI provider. */
      offlineReason?: string;
      problem?: AiProblem;
    }
  | { type: "error"; message: string; partial: boolean };

/**
 * What goes to the model: the last few turns, older answers cut short. A long answer from three
 * turns ago adds seconds to every later request and almost nothing to the next answer. The
 * messages must start with the student, which some providers insist on.
 */
export function prepareChatMessages(
  messages: ChatStreamParams["messages"],
  opts: { keep?: number; olderCap?: number } = {},
): Array<{ role: "user" | "assistant"; content: string }> {
  const { keep = 8, olderCap = 1200 } = opts;
  const turns = messages
    .filter((m): m is { role: "user" | "assistant"; content: string } => m.role !== "system")
    .slice(-keep);
  while (turns.length > 1 && turns[0].role === "assistant") turns.shift();
  const lastIndex = turns.length - 1;
  return turns.map((m, i) =>
    i === lastIndex || m.content.length <= olderCap
      ? m
      : { ...m, content: `${m.content.slice(0, olderCap)}…` },
  );
}

/** The route a caller already resolved (`pinned`), or null when it has no key. */
function pinnedRoute(params: ChatStreamParams): AiRoute | null {
  const apiKey = params.apiKey?.trim();
  if (!apiKey) return null;
  const provider = params.provider || "gemini";
  const meta = isAiProviderId(provider) ? AI_PROVIDERS_META[provider] : undefined;
  const model = params.model?.trim() || meta?.defaultModel || "";
  const baseUrl = params.baseUrl?.trim() || meta?.baseUrl || "";
  if (!model) return null;
  return { provider, apiKey, baseUrl, model, source: "caller", rpm: 0 };
}

const slowRoutes = new Map<string, { until: number; streak: number }>();
/** Forget which routes were slow (tests, and after an admin changes the providers). */
export function resetChatStreamState(): void {
  slowRoutes.clear();
}
const attemptKey = (route: AiRoute, model: string) => `${routeId(route)}|${model}`;

function markSlow(key: string, now = Date.now()): void {
  const prev = slowRoutes.get(key);
  // A failure soon after the last penalty ended is the same bad spell, not a fresh start.
  const streak = prev && now < prev.until + 60_000 ? prev.streak + 1 : 1;
  const wait = Math.min(SLOW_PENALTY_MS * 2 ** (streak - 1), SLOW_PENALTY_MAX_MS);
  slowRoutes.set(key, { until: now + wait, streak });
}

/** Best first, but a route that just timed out or ended early goes to the back. */
function orderAttempts(list: Array<{ route: AiRoute; model: string }>, now = Date.now()) {
  const fine: typeof list = [];
  const slow: typeof list = [];
  for (const a of list)
    ((slowRoutes.get(attemptKey(a.route, a.model))?.until ?? 0) > now ? slow : fine).push(a);
  return [...fine, ...slow];
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}

/** The waits above, overridable so tests need not sit through them. */
export interface ChatStreamTuning {
  firstWordMs?: number;
  lastChanceFirstWordMs?: number;
  secondPassPauseMs?: number;
}

export async function* streamChatCompletion(
  params: ChatStreamParams,
  signal?: AbortSignal,
  tuning: ChatStreamTuning = {},
): AsyncGenerator<ChatStreamEvent> {
  const startedAt = Date.now();
  const lastUser = [...params.messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const course = params.course || "General University Course";
  const tool = params.tool || "general";
  const language = params.language || (isAmharicText(lastUser) ? "am" : "en");

  const extraSystem = params.messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const allowedPages = extractAllowedPages(lastUser);
  const system = [
    buildChatSystemInstruction(
      { systemPrompt: params.systemPrompt, course, tool, language, allowedPages },
      lastUser,
    ),
    extraSystem,
  ]
    .filter(Boolean)
    .join("\n\n");
  const messages = prepareChatMessages(params.messages);

  const paused = Boolean(params.noServerRoutes) && !params.apiKey?.trim();
  await loadAiSettings();
  const routes = params.pinned
    ? [pinnedRoute(params)].filter((r): r is AiRoute => Boolean(r))
    : paused
      ? []
      : resolveAiRoutes(params);

  let lastFailure: AiFailure | undefined;
  /** The longest reply that ended early, kept in case no attempt manages to finish. */
  let bestPartial = "";

  await syncQuotaBlocksFromDb(routes);

  const open = () =>
    openAttempts(routes).filter((a) => !params.exactModel || a.model === a.route.model);
  let sent = 0;

  const openQueue = async (max: number) => {
    let attempts = open();
    if (!attempts.length && routes.length) {
      // Everything is inside its own per-minute allowance: a short wait beats a canned answer.
      const wait = msUntilOpen(routes);
      if (wait !== null && wait <= 4000) {
        await sleep(wait + 50, signal);
        attempts = open();
      }
    }
    return orderAttempts(attempts).slice(0, max);
  };

  /** Walks one queue. Returns true when the reply is finished (done, cut off for good, or stopped). */
  async function* walk(
    queue: Array<{ route: AiRoute; model: string }>,
  ): AsyncGenerator<ChatStreamEvent, boolean> {
    for (let i = 0; i < queue.length; i++) {
      if (signal?.aborted) return true;
      const { route, model } = queue[i];
      // Other requests (and A+ jobs) run at the same time, so look again right before sending.
      if (blockFor(route, model) || slotWaitMs(route) > 0) continue;
      takeSlot(route);

      let emitted = false;
      let attemptText = "";
      let ttftMs = 0;
      try {
        const gen = streamModel(route, model, {
          system,
          messages,
          temperature: params.temperature ?? 0.4,
          maxTokens: MAX_REPLY_TOKENS,
          firstTokenMs:
            i === queue.length - 1
              ? (tuning.lastChanceFirstWordMs ?? LAST_CHANCE_FIRST_WORD_MS)
              : (tuning.firstWordMs ?? FIRST_WORD_MS),
          signal,
          task: "tutor-chat",
          attempt: ++sent,
        });
        let step = await gen.next();
        while (!step.done) {
          if (!emitted) {
            emitted = true;
            ttftMs = Date.now() - startedAt;
            yield { type: "start", provider: route.provider, model, source: "ai" };
          }
          attemptText += step.value;
          yield { type: "delta", text: step.value };
          step = await gen.next();
        }
        if (signal?.aborted) return true;
        if (!emitted)
          throw new AiCallError({ kind: "other", message: "the provider sent an empty reply" });
        if (allowedPages.length > 0) {
          const cleaned = stripInvalidCitations(attemptText, allowedPages);
          if (cleaned !== attemptText) {
            yield { type: "reset" };
            yield { type: "delta", text: cleaned };
          }
        }
        recordSuccess(route, model);
        slowRoutes.delete(attemptKey(route, model));
        yield {
          type: "done",
          source: "ai",
          provider: route.provider,
          model,
          finish: step.value?.finish,
          ttftMs,
          totalMs: Date.now() - startedAt,
        };
        return true;
      } catch (err) {
        if (signal?.aborted) return true; // the student pressed Stop: not the provider's fault
        if (err instanceof AiPacingError) {
          // Refused before anything was sent: the provider was neither slow nor failing, so it is
          // not marked slow. The next route in the queue is tried.
          lastFailure = err.failure;
          continue;
        }
        const failure =
          err instanceof AiCallError
            ? err.failure
            : classifyAiFailure({
                message: err instanceof Error ? err.message : String(err),
                apiKey: route.apiKey,
              });
        lastFailure = failure;
        recordFailure(route, model, failure);
        if (failure.kind === "network" || failure.kind === "busy")
          markSlow(attemptKey(route, model));
        if (emitted) {
          if (attemptText.length > bestPartial.length) bestPartial = attemptText;
          // An overloaded provider often stops mid-answer. A few sentences are on screen, so starting
          // again on the next route (and replacing them) beats leaving the student a half answer.
          if ((failure.kind === "busy" || failure.kind === "network") && i < queue.length - 1) {
            yield { type: "reset" };
            continue;
          }
          // No route left in this queue: the caller may still try again after a pause.
          yield { type: "reset" };
        }
      }
    }
    return false;
  }

  const retryable = () => lastFailure?.kind === "busy" || lastFailure?.kind === "network";

  let finished = yield* walk(await openQueue(MAX_ATTEMPTS));
  if (
    !finished &&
    !signal?.aborted &&
    retryable() &&
    Date.now() - startedAt < SECOND_PASS_WITHIN_MS
  ) {
    // Overload usually passes in seconds: one more short pass beats a cut-off answer.
    await sleep(tuning.secondPassPauseMs ?? SECOND_PASS_PAUSE_MS, signal);
    if (!signal?.aborted) finished = yield* walk(await openQueue(2));
  }
  if (finished || signal?.aborted) return;

  if (bestPartial) {
    // Attempts ended early (or failed after writing something) and none finished: keep the longest.
    yield { type: "delta", text: bestPartial };
    yield {
      type: "error",
      message: `The reply was cut off (${lastFailure?.message ?? "the provider ended it early"})`,
      partial: true,
    };
    return;
  }

  // Nothing answered. Same last resort as before — but now it says so.
  const reason = lastFailure
    ? lastFailure.message
    : routes.length
      ? "every AI provider is busy or paused right now"
      : paused
        ? "AI is paused by the administrator"
        : "no AI provider is set up";
  const content = offlineTutorNotice(lastUser, language);
  yield {
    type: "start",
    provider: "offline",
    model: OFFLINE_CHAT_MODEL,
    source: "curriculum_engine",
  };
  yield { type: "delta", text: content };
  yield {
    type: "done",
    source: "curriculum_engine",
    provider: "offline",
    model: OFFLINE_CHAT_MODEL,
    ttftMs: Date.now() - startedAt,
    totalMs: Date.now() - startedAt,
    offlineReason: redact(reason),
    ...(lastFailure ? { problem: problemOf(lastFailure) } : {}),
  };
}

/** For callers that want the finished text (the old request/response shape). */
export async function collectChatCompletion(
  params: ChatStreamParams,
  signal?: AbortSignal,
  tuning?: ChatStreamTuning,
): Promise<ChatCompletionResult> {
  let content = "";
  let source: "ai" | "curriculum_engine" = "ai";
  let model: string | undefined;
  let provider: string | undefined;
  let error: string | undefined;
  let offlineReason: string | undefined;
  let problem: AiProblem | undefined;
  for await (const ev of streamChatCompletion(params, signal, tuning)) {
    if (ev.type === "start") {
      source = ev.source;
      model = ev.model;
      provider = ev.provider;
    } else if (ev.type === "delta") content += ev.text;
    else if (ev.type === "reset") content = "";
    else if (ev.type === "error") error = ev.message;
    else if (ev.type === "done") {
      offlineReason = ev.offlineReason;
      problem = ev.problem;
    }
  }
  return {
    ok: Boolean(content),
    content,
    source,
    provider,
    modelUsed: model,
    ...(error ? { error } : {}),
    ...(offlineReason ? { offlineReason } : {}),
    ...(problem ? { problem } : {}),
  };
}

/* ── The HTTP side: POST /api/ai-chat → newline-delimited JSON events ────────────────── */

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        content: z.string().max(16_000),
      }),
    )
    .min(1)
    .max(40),
  course: z.string().max(300).optional(),
  tool: z.string().max(60).optional(),
  language: z.enum(["en", "am"]).optional(),
  provider: z.string().max(60).optional(),
  apiKey: z.string().max(500).optional(),
  baseUrl: z.string().max(500).optional(),
  model: z.string().max(200).optional(),
  systemPrompt: z.string().max(6000).optional(),
  temperature: z.number().min(0).max(1).optional(),
});

const jsonError = (message: string, status: number) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export async function handleChatStreamRequest(
  request: Request,
  server: Pick<ChatStreamParams, "noServerRoutes"> = {},
  /** Called when a reply ended without anything from an AI provider (and was not stopped). */
  onNoAnswer?: (info: { problem?: AiProblem; ownKey: boolean }) => Promise<void>,
): Promise<Response> {
  // Measured, not read from content-length: the route rewrites the body and drops that header.
  // The largest request the schema allows is about 330,000 characters.
  const body = await request.text();
  if (body.length > MAX_BODY_CHARS) return jsonError("Request too large.", 413);
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return jsonError("Send a JSON body.", 400);
  }
  if (isOversizedInput(raw)) return jsonError("Request too large.", 413);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return jsonError("The chat request is not valid.", 400);

  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (ev: ChatStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
        } catch {
          // The client has gone; the abort signal is already stopping the provider.
        }
      };
      // Headers and a first line leave at once, so the browser (and any proxy) starts the stream.
      send({ type: "open" });
      const ownKey = Boolean(parsed.data.apiKey?.trim());
      let answered = false;
      let problem: AiProblem | undefined;
      try {
        for await (const ev of streamChatCompletion({ ...parsed.data, ...server }, abort.signal)) {
          if (ev.type === "done") {
            answered = ev.source === "ai";
            problem = ev.problem;
          } else if (ev.type === "error" && ev.partial) answered = true;
          send(ev);
        }
        if (!answered && !abort.signal.aborted) await onNoAnswer?.({ problem, ownKey });
      } catch (err) {
        await onNoAnswer?.({ problem, ownKey });
        send({
          type: "error",
          message: redact(err instanceof Error ? err.message : "The AI Tutor failed."),
          partial: false,
        });
      } finally {
        try {
          controller.close();
        } catch {
          // already closed by a cancel
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
