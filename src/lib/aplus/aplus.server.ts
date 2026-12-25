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

export interface CallMeta {
  provider: string;
  model: string;
  inTokens: number;
  outTokens: number;
  latencyMs: number;
}

export interface CompleteJsonOpts {
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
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
  opts: CompleteJsonOpts = {},
): Promise<{ data: T; via: string; meta: CallMeta }> {
  const routes = routesOf(target);
  if (!routes.length) throw new Error("NO_AI_KEY");
  const started = Date.now();
  const perModelTimeout = opts.timeoutMs ?? PER_MODEL_TIMEOUT_MS;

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
          timeoutMs: Math.min(perModelTimeout, left),
          ...(opts.maxTokens ? { maxTokens: opts.maxTokens } : {}),
          ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        });
        recordSuccess(route, model);
        const parsed = parseModelJson<T>(reply.text, shape);
        const latencyMs = Date.now() - t0;
        logAiUsage({
          provider: route.provider,
          model,
          task,
          ok: !!parsed,
          ms: latencyMs,
          inTokens: reply.inTokens,
          outTokens: reply.outTokens,
          ...(parsed ? {} : { kind: "other", message: "Answer was not usable JSON" }),
        });
        if (parsed) {
          return {
            data: parsed,
            via: `${route.provider} · ${model}`,
            meta: {
              provider: route.provider,
              model,
              inTokens: reply.inTokens ?? Math.ceil(prompt.length / 4),
              outTokens: reply.outTokens ?? Math.ceil(reply.text.length / 4),
              latencyMs,
            },
          };
        }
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

/** Prefer prompt-configured provider/model if target is an array of server routes. */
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
  ctx: { courseTitle: string; previousSummary?: string; userId?: string },
): Promise<{ markdown: string; via: string; promptVersion: number }> {
  const { resolveActivePrompt, resolveFeatureConfigs, recordGenerationMetric } =
    await promptSvc();
  const cfgs = await resolveFeatureConfigs();
  const resolved = await resolveActivePrompt("smart_notes", {
    document_title: ctx.courseTitle,
    course_name: ctx.courseTitle,
    chapter_title: chunk.chapterTitle,
    chapter_content: chunk.text,
    source_pages: chunk.range,
    learning_objectives: "",
    academic_level: cfgs.notes.academicLevel,
    language: langLabel(cfgs.notes.language),
    previously_generated_content: ctx.previousSummary ?? "None (first section)",
    output_format: "JSON",
  });
  const prompt = `${resolved.rendered}\n\n${formatNotesDirectives(cfgs.notes)}`;
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<{ markdown?: string }>(
      orderRoutesForPrompt(c, resolved.provider),
      "notes",
      prompt,
      { textKey: "markdown" },
      {
        temperature: resolved.temperature,
        maxTokens: Math.max(resolved.maxOutputTokens, 2048),
        timeoutMs: cfgs.shared.requestTimeoutMs,
      },
    );
    if (!data.markdown || data.markdown.length < 200) throw new Error("Notes too short");
    void recordGenerationMetric({
      userId: ctx.userId,
      feature: "notes",
      promptSlug: "smart_notes",
      promptVersion: resolved.version,
      provider: meta.provider,
      model: meta.model,
      ok: true,
      latencyMs: meta.latencyMs,
      tokensIn: meta.inTokens,
      tokensOut: meta.outTokens,
      itemsGenerated: 1,
      sourceChars: chunk.text.length,
    });
    return { markdown: data.markdown, via, promptVersion: resolved.version };
  } catch (err) {
    void recordGenerationMetric({
      userId: ctx.userId,
      feature: "notes",
      promptSlug: "smart_notes",
      promptVersion: resolved.version,
      ok: false,
      latencyMs: Date.now() - t0,
      sourceChars: chunk.text.length,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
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
  opts: { userId?: string; courseTitle?: string } = {},
): Promise<{ cards: RawCard[]; via: string; promptVersion: number }> {
  const { resolveActivePrompt, resolveFeatureConfigs, recordGenerationMetric } =
    await promptSvc();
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
  const prompt = `${resolved.rendered}\n\n${formatFlashcardDirectives(cfgs.flashcards)}`;
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<unknown>(
      orderRoutesForPrompt(c, resolved.provider),
      "flashcards",
      prompt,
      { arrayKey: "cards" },
      {
        temperature: resolved.temperature,
        maxTokens: resolved.maxOutputTokens,
        timeoutMs: cfgs.shared.requestTimeoutMs,
      },
    );
    const cards = validCards(pickArray<RawCard>(data, ["cards", "flashcards"]));
    void recordGenerationMetric({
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
    return { cards, via, promptVersion: resolved.version };
  } catch (err) {
    void recordGenerationMetric({
      userId: opts.userId,
      feature: "flashcards",
      promptSlug: "flashcards",
      promptVersion: resolved.version,
      ok: false,
      latencyMs: Date.now() - t0,
      sourceChars: chunk.text.length,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

export async function genExam(
  c: AiTarget,
  chunk: ChunkInput,
  count: number,
  opts: { userId?: string; courseTitle?: string } = {},
): Promise<{ questions: RawQuestion[]; via: string; promptVersion: number }> {
  const { resolveActivePrompt, resolveFeatureConfigs, recordGenerationMetric } =
    await promptSvc();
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
  const prompt = `${resolved.rendered}\n\n${formatExamDirectives(cfgs.exam, count)}`;
  const t0 = Date.now();
  try {
    const { data, via, meta } = await completeJson<unknown>(
      orderRoutesForPrompt(c, resolved.provider),
      "exam",
      prompt,
      { arrayKey: "questions" },
      {
        temperature: resolved.temperature,
        maxTokens: resolved.maxOutputTokens,
        timeoutMs: cfgs.shared.requestTimeoutMs,
      },
    );
    const questions = pickArray<RawQuestion>(data, ["questions", "exam", "items"]);
    void recordGenerationMetric({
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
    return { questions, via, promptVersion: resolved.version };
  } catch (err) {
    void recordGenerationMetric({
      userId: opts.userId,
      feature: "exam",
      promptSlug: "exam_mcq",
      promptVersion: resolved.version,
      ok: false,
      latencyMs: Date.now() - t0,
      sourceChars: chunk.text.length,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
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
  opts: { userId?: string; courseTitle?: string } = {},
): Promise<{
  cards: RawCard[];
  questions: RawQuestion[];
  via: string;
  promptVersions: { flashcards: number; exam: number };
}> {
  const { resolveActivePrompt, resolveFeatureConfigs, recordGenerationMetric } =
    await promptSvc();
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
    const { data, via, meta } = await completeJson<{ cards?: RawCard[]; questions?: RawQuestion[] }>(
      orderRoutesForPrompt(c, examPrompt.provider ?? cardPrompt.provider),
      "cards+exam",
      prompt,
      { arrayKeys: ["cards", "questions"] },
      {
        temperature: Math.min(cardPrompt.temperature, examPrompt.temperature),
        maxTokens: Math.max(cardPrompt.maxOutputTokens, examPrompt.maxOutputTokens),
        timeoutMs: cfgs.shared.requestTimeoutMs,
      },
    );
    const cards = Array.isArray(data.cards) ? validCards(data.cards) : [];
    const questions = Array.isArray(data.questions) ? data.questions : [];
    void recordGenerationMetric({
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
    });
    void recordGenerationMetric({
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
    });
    return {
      cards,
      questions,
      via,
      promptVersions: { flashcards: cardPrompt.version, exam: examPrompt.version },
    };
  } catch (err) {
    void recordGenerationMetric({
      userId: opts.userId,
      feature: "flashcards+exam",
      promptSlug: "exam_mcq",
      promptVersion: examPrompt.version,
      ok: false,
      latencyMs: Date.now() - t0,
      sourceChars: chunk.text.length,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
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
}> {
  const { resolveActivePrompt, resolveFeatureConfigs, recordGenerationMetric } =
    await promptSvc();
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
      { arrayKey: "results" },
      {
        temperature: resolved.temperature,
        maxTokens: resolved.maxOutputTokens,
        timeoutMs: cfgs.shared.requestTimeoutMs,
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
    void recordGenerationMetric({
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
    return { results, via, promptVersion: resolved.version };
  } catch (err) {
    void recordGenerationMetric({
      userId: opts.userId,
      feature: "verify",
      promptSlug: "answer_verification",
      promptVersion: resolved.version,
      ok: false,
      latencyMs: Date.now() - t0,
      sourceChars: sourceText.length,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
