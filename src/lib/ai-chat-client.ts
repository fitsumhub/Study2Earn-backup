/**
 * Browser side of the streamed tutor chat: POST /api/ai-chat and hand the text to the page as it is
 * generated. Safe to import anywhere in the client — no keys, no server code.
 */
import { reportSessionExpired } from "@/lib/platform/session-expiry";

export interface ChatRequestBody {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  course?: string;
  tool?: string;
  language?: "en" | "am";
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  systemPrompt?: string;
  temperature?: number;
}

export interface ChatReplyMeta {
  provider: string;
  model: string;
  /** "curriculum_engine" means no AI provider answered and the built-in offline engine did. */
  source: "ai" | "curriculum_engine";
  /** Milliseconds from sending the question to the first word. */
  ttftMs: number;
  totalMs: number;
  offlineReason?: string;
}

export interface StreamedChat {
  content: string;
  meta: ChatReplyMeta | null;
  /** Set when the provider dropped the connection after some words had already arrived. */
  interrupted?: string;
}

/** The streaming endpoint cannot be used (old server build, a proxy that buffers, offline): use the one-shot path. */
export class ChatStreamUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChatStreamUnavailableError";
  }
}

/** Re-rendering formatted markdown on every chunk gets costly as the answer grows. */
function flushDelay(chars: number): number {
  return chars > 2500 ? 160 : chars > 1000 ? 100 : 60;
}

export async function streamTutorChat(
  body: ChatRequestBody,
  opts: { signal?: AbortSignal; onText?: (fullText: string) => void } = {},
): Promise<StreamedChat> {
  let res: Response;
  try {
    res = await fetch("/api/ai-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: opts.signal,
    });
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    throw new ChatStreamUnavailableError(err instanceof Error ? err.message : "network error");
  }
  if (res.status === 401) reportSessionExpired();
  if (!res.ok || !res.body) throw new ChatStreamUnavailableError(`HTTP ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  // One object, because `handle` assigns these from inside a closure.
  const end: { meta: ChatReplyMeta | null; interrupted?: string; failure?: string } = {
    meta: null,
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastFlush = 0;
  const flush = () => {
    timer = undefined;
    lastFlush = performance.now();
    opts.onText?.(text);
  };
  const scheduleFlush = () => {
    const wait = lastFlush + flushDelay(text.length) - performance.now();
    if (wait <= 0) flush();
    else if (timer === undefined) timer = setTimeout(flush, wait);
  };

  const handle = (ev: Record<string, unknown>) => {
    switch (ev.type) {
      case "delta":
        text += String(ev.text ?? "");
        scheduleFlush();
        break;
      case "reset":
        // The attempt that wrote this ended early; a new one is starting from scratch.
        text = "";
        scheduleFlush();
        break;
      case "done":
        end.meta = {
          provider: String(ev.provider ?? ""),
          model: String(ev.model ?? ""),
          source: ev.source === "curriculum_engine" ? "curriculum_engine" : "ai",
          ttftMs: Number(ev.ttftMs ?? 0),
          totalMs: Number(ev.totalMs ?? 0),
          offlineReason: typeof ev.offlineReason === "string" ? ev.offlineReason : undefined,
        };
        break;
      case "error":
        if (ev.partial) end.interrupted = String(ev.message ?? "connection lost");
        else end.failure = String(ev.message ?? "The AI Tutor failed.");
        break;
      default:
        break; // "open" and "start" only matter to the wire
    }
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        try {
          handle(JSON.parse(line));
        } catch {
          // a damaged line is skipped; the text that did arrive is still shown
        }
      }
    }
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }

  if (end.failure && !text) throw new Error(end.failure);
  if (!text && !end.meta) throw new ChatStreamUnavailableError("empty stream");
  opts.onText?.(text);
  return { content: text, meta: end.meta, interrupted: end.interrupted };
}
