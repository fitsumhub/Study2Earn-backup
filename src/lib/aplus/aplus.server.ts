// .server.ts: keeps the AI SDKs and API keys out of the client bundle. Only
// import from createServerFn handlers (see src/lib/api/aplus.functions.ts).
import { AiCallError, callModel } from "../ai-call.server";
import { AI_PROVIDERS_META, type AiProviderId } from "../ai-providers";
import {
  blockFor,
  msUntilOpen,
  openAttempts,
  recordFailure,
  recordSuccess,
  slotWaitMs,
  takeSlot,
  unavailableError,
  type AiRoute,
} from "../ai-router.server";
import { logAiUsage } from "../ai-usage.server";
import { safeParseJson } from "../ai-study-generation.server";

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

/** A stalled provider must fail fast so fallback models/client can retry, not hold a request open for minutes. */
const PER_MODEL_TIMEOUT_MS = 40_000;
const TOTAL_BUDGET_MS = 75_000;
/** A short per-minute wait is better spent here than on another round trip from the browser. */
const MAX_SLOT_WAIT_MS = 15_000;

const labelOf = (provider: string) =>
  AI_PROVIDERS_META[provider as AiProviderId]?.label ?? provider;

interface JsonShape {
  /** The model sometimes answers with the bare array although the prompt asks for {"key":[…]}. */
  arrayKey?: string;
  /** Answers holding several arrays ({"cards":[…],"questions":[…]}): salvage each on its own. */
  arrayKeys?: string[];
  /** …or with plain Markdown instead of {"key":"…"}. */
  textKey?: string;
}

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
      const after = text.slice(i + 1).trim();
      if (!after || after.startsWith("}") || after.startsWith(",")) break;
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
  const fence = text.match(/```(?:json|markdown|md)?\s*([\s\S]*?)\s*```/);
  if (fence) text = fence[1].trim();

  // 1. The whole answer is valid JSON — an object, or a bare array.
  try {
    const v: unknown = JSON.parse(text);
    if (Array.isArray(v)) return shape.arrayKey ? ({ [shape.arrayKey]: v } as T) : null;
    if (v && typeof v === "object") return v as T;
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
    if (salvaged) return { [shape.textKey]: salvaged } as T;
    if (!/^\s*\{/.test(text) && text.length > 200 && /^#{1,4}\s/m.test(text))
      return { [shape.textKey]: text } as T;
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

/**
 * One JSON completion, trying the next provider/model when one fails; throws so the client can
 * retry — or, when nothing can work (`AI_UNAVAILABLE`), stop.
 */
export async function completeJson<T>(
  target: AiTarget,
  task: string,
  prompt: string,
  shape: JsonShape = {},
): Promise<{ data: T; via: string }> {
  const routes = routesOf(target);
  if (!routes.length) throw new Error("NO_AI_KEY");
  const started = Date.now();

  // Every provider is waiting for its per-minute window: sit it out if it is short.
  while (!openAttempts(routes).length) {
    const wait = msUntilOpen(routes);
    if (wait === null || Date.now() - started + wait > MAX_SLOT_WAIT_MS)
      throw unavailableError(routes, labelOf) ?? new Error("AI request failed");
    await new Promise((r) => setTimeout(r, wait + 50));
  }

  const failures: string[] = [];
  for (const { route, model } of openAttempts(routes)) {
    // An earlier attempt may have condemned this one (rejected key), or used the last slot.
    if (blockFor(route, model) || slotWaitMs(route) > 0) continue;
    // Two samples per model: a second answer is usually well-formed when the first was not.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const left = TOTAL_BUDGET_MS - (Date.now() - started);
      if (left < 5000) {
        failures.push("time budget exhausted");
        throw new Error(`AI request failed — ${failures.join(" | ")}`.slice(0, 900));
      }
      const t0 = Date.now();
      takeSlot(route);
      try {
        const reply = await callModel(route, model, prompt, {
          timeoutMs: Math.min(PER_MODEL_TIMEOUT_MS, left),
        });
        recordSuccess(route, model);
        const parsed = parseModelJson<T>(reply.text, shape);
        logAiUsage({
          provider: route.provider,
          model,
          task,
          ok: !!parsed,
          ms: Date.now() - t0,
          inTokens: reply.inTokens,
          outTokens: reply.outTokens,
          ...(parsed ? {} : { kind: "other", message: "Answer was not usable JSON" }),
        });
        if (parsed) return { data: parsed, via: `${route.provider} · ${model}` };
        const head = reply.text.slice(0, 60).replace(/\s+/g, " ");
        failures.push(
          `${model}: malformed JSON (finish=${reply.finish ?? "?"}, ${reply.text.length} chars${head ? `, starts "${head}"` : ""})`,
        );
        if (Date.now() - t0 >= 20_000) break; // slow model: move straight to the next fallback model
      } catch (err) {
        if (!(err instanceof AiCallError)) throw err;
        recordFailure(route, model, err.failure);
        logAiUsage({
          provider: route.provider,
          model,
          task,
          ok: false,
          ms: Date.now() - t0,
          kind: err.failure.kind,
          message: err.failure.message,
        });
        failures.push(
          `${route.provider}/${model}: ${err.failure.message} (${Math.round((Date.now() - t0) / 1000)}s)`,
        );
        break; // HTTP/transport error: no point asking the same model again — try the next one
      }
    }
  }
  throw (
    unavailableError(routes, labelOf) ??
    new Error(`AI request failed — ${failures.join(" | ")}`.slice(0, 900))
  );
}

const SOURCE_RULES = `RULES
- Ground everything in the SOURCE below. Page/slide markers look like [Slide 4] or [Page 12]; cite only markers that appear in it.
- Never invent facts, numbers or formulas that contradict the source.
- Keep technical terminology exactly as the source uses it.
- Write in the same language as the SOURCE (an Amharic lecture gets Amharic answers).`;

export async function genNotes(
  c: AiTarget,
  chunk: ChunkInput,
  ctx: { courseTitle: string; previousSummary?: string },
): Promise<{ markdown: string; via: string }> {
  const prompt = `You are an experienced university lecturer writing complete, exam-oriented lecture notes.
Course: ${ctx.courseTitle}
Chapter: ${chunk.chapterTitle} (${chunk.range})
${ctx.previousSummary ? `Previous section covered: ${ctx.previousSummary}\n` : ""}
${SOURCE_RULES}

Write the notes for this part of the chapter in Markdown. Cover EVERY topic in the source; never skip or shorten important explanations. Use these sections where the material supports them (omit a section only if truly not applicable):
## ${chunk.chapterTitle}
### Learning objectives
### Introduction and background
### Detailed explanation (use #### subtopic headings, step-by-step reasoning, and cite the slide/page like "(Slide 4)")
### Key definitions and terminology  (table: Term | Definition | Source)
### Formulas and calculations  (show every formula; include a worked example when the source has numbers)
### Examples and real-world applications
### Comparisons  (Markdown table when concepts differ)
### Advantages and disadvantages
### Principles and theories
### Common misconceptions and mistakes
### Diagram descriptions  (describe each diagram/figure in words; use a simple ASCII/Markdown flow if helpful)
### Key points to remember
### Section summary
### Important examination topics
### Potential examination questions  (4-6, mixed difficulty)

Anything you add that is NOT in the source must be placed in a blockquote starting with "> **Added explanation:**" so students can tell source material from supplementary teaching. Keep each blockquote to ONE line (one paragraph); never continue it on the next line. Put multi-line diagrams, worked calculations and code in a fenced code block (three backticks), not in a blockquote.

SOURCE:
${chunk.text}

Respond with ONLY JSON: {"markdown": "<the notes>"}`;
  const { data, via } = await completeJson<{ markdown?: string }>(c, "notes", prompt, {
    textKey: "markdown",
  });
  if (!data.markdown || data.markdown.length < 200) throw new Error("Notes too short");
  return { markdown: data.markdown, via };
}

type RawCard = { front: string; back: string; kind?: string; sourceRef?: string };
type JsonPrim = string | number | boolean | null;
export type RawQuestion = {
  [k: string]: JsonPrim | JsonPrim[] | Array<{ [k: string]: JsonPrim }> | undefined;
};

const cardTask = (
  count: number,
) => `Write ${count} flashcards that test UNDERSTANDING, not sentence recall. Mix: definitions, key concepts, terminology, formulas (front names the situation, back gives the formula and what each symbol means), differences between related concepts, applications, cause-and-effect, "why/how" conceptual questions, and facts likely to be examined.
- Front: a clear self-contained question or prompt. Never copy a sentence from the source as the front.
- Back: complete but concise (1-4 sentences).
- No duplicates. Every card must be answerable from the SOURCE.`;

/** Per-chunk quota for the document-wide 30/40/30 target. */
function difficultyQuota(count: number, key: string) {
  // Medium gets its 40% first; the odd question out goes to easy or hard depending on the chunk, so
  // small chunks average out instead of always skewing the same way.
  const medium = Math.round(count * 0.4);
  const rest = count - medium;
  const parity = [...key].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 2;
  const easy = Math.floor(rest / 2) + (rest % 2 ? parity : 0);
  return { easy, medium, hard: rest - easy };
}

const examTask = (count: number, key: string) => {
  const { easy, medium, hard } = difficultyQuota(count, key);
  return `Write exactly ${count} questions: ${easy} easy (fundamental recall), ${medium} medium (conceptual understanding), ${hard} hard (application, analysis, critical thinking).
Use a MIX of types: "mcq" (most), "true-false", "fill-blank", "short-answer", "matching", "scenario" (a short realistic case with 4 options), and "calculation" if the source has numbers/formulas.
Rules:
- mcq/scenario: exactly 4 options, EXACTLY ONE correct, three plausible distractors built from real misconceptions or near-miss concepts; never "all/none of the above"; correctIndex is 0-3.
- true-false: options ["True","False"], correctIndex 0 or 1.
- fill-blank: put "____" in the sentence; "answer" is the missing term; "acceptable" lists other correct spellings/synonyms.
- matching: "pairs" with 4 {left,right} items, all distinct.
- short-answer/calculation: "answer" is a complete model answer (calculation shows steps).
- Every question needs an "explanation" saying why the answer is right and, for mcq, why the key distractors are wrong.
- No duplicate or near-duplicate questions. Every question must be answerable from the SOURCE.`;
};

const CARD_JSON = `"cards":[{"front":string,"back":string,"kind":"definition|concept|term|formula|difference|cause-effect|conceptual|exam-fact","sourceRef":"Slide 4"}]`;
const QUESTION_JSON = `"questions":[{"type":"mcq","difficulty":"easy|medium|hard","question":string,"options":[string],"correctIndex":number,"answer":string,"acceptable":[string],"pairs":[{"left":string,"right":string}],"explanation":string,"sourceRef":"Slide 4"}]`;

const chapterHead = (chunk: ChunkInput) =>
  `Chapter: ${chunk.chapterTitle} (${chunk.range})\n${SOURCE_RULES}`;

const validCards = (list: RawCard[]) =>
  list.filter((x) => x && typeof x.front === "string" && typeof x.back === "string");

export async function genCards(
  c: AiTarget,
  chunk: ChunkInput,
  count: number,
): Promise<{ cards: RawCard[]; via: string }> {
  const prompt = `You are a university examination specialist writing active-recall flashcards.
${chapterHead(chunk)}

${cardTask(count)}

SOURCE:
${chunk.text}

Respond with ONLY JSON: {${CARD_JSON}}`;
  const { data, via } = await completeJson<unknown>(c, "flashcards", prompt, { arrayKey: "cards" });
  return { cards: validCards(pickArray<RawCard>(data, ["cards", "flashcards"])), via };
}

export async function genExam(
  c: AiTarget,
  chunk: ChunkInput,
  count: number,
): Promise<{ questions: RawQuestion[]; via: string }> {
  const prompt = `You are an experienced university examiner writing an exam from a lecture.
${chapterHead(chunk)}

${examTask(count, chunk.key)}

SOURCE:
${chunk.text}

Respond with ONLY JSON: {${QUESTION_JSON}}`;
  const { data, via } = await completeJson<unknown>(c, "exam", prompt, { arrayKey: "questions" });
  return { questions: pickArray<RawQuestion>(data, ["questions", "exam", "items"]), via };
}

/**
 * Flashcards and exam questions for one chunk in a single request — a third fewer requests per
 * lecture, which is what a free tier counts. Either list can come back empty (cut-off answer); the
 * caller then asks for that one on its own.
 */
export async function genStudyItems(
  c: AiTarget,
  chunk: ChunkInput,
  cardCount: number,
  questionCount: number,
): Promise<{ cards: RawCard[]; questions: RawQuestion[]; via: string }> {
  const prompt = `You are a university examination specialist preparing revision material from a lecture.
${chapterHead(chunk)}

PART 1 — FLASHCARDS
${cardTask(cardCount)}

PART 2 — EXAM QUESTIONS
${examTask(questionCount, chunk.key)}

SOURCE:
${chunk.text}

Respond with ONLY JSON: {${CARD_JSON},${QUESTION_JSON}}`;
  const { data, via } = await completeJson<{ cards?: RawCard[]; questions?: RawQuestion[] }>(
    c,
    "cards+exam",
    prompt,
    { arrayKeys: ["cards", "questions"] },
  );
  return {
    cards: Array.isArray(data.cards) ? validCards(data.cards) : [],
    questions: Array.isArray(data.questions) ? data.questions : [],
    via,
  };
}

/** Independent answer-key check: the model answers each question from the source alone. */
export async function verifyExam(
  c: AiTarget,
  sourceText: string,
  items: Array<{ id: string; question: string; options: string[] }>,
): Promise<{
  results: Array<{ id: string; answerIndex: number; supported: boolean; ambiguous: boolean }>;
  via: string;
}> {
  const prompt = `You are a strict exam moderator. Using ONLY the SOURCE, independently answer each multiple-choice question.
For each question return: the index (0-based) of the single best answer, whether the source supports a clear answer ("supported"), and whether more than one option could reasonably be correct ("ambiguous").

SOURCE:
${sourceText}

QUESTIONS:
${JSON.stringify(items)}

Respond with ONLY JSON: {"results":[{"id":string,"answerIndex":number,"supported":boolean,"ambiguous":boolean}]}`;
  const { data, via } = await completeJson<unknown>(c, "verify", prompt, { arrayKey: "results" });
  return {
    results: pickArray<{ id: string; answerIndex: number; supported: boolean; ambiguous: boolean }>(
      data,
      ["results", "answers"],
    ),
    via,
  };
}
