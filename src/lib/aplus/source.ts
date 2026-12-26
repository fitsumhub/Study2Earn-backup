/**
 * Which engine built what: the AI, the offline engine, or both. Recorded per chapter on each
 * generation job and study set, and worked out from whatever older rows still hold.
 * Pure — runs in the browser, on the server and in tests.
 */
import { CHUNK_FIELDS, offlineFieldsOf } from "./concurrency";
import type { Chunk, ChunkField, ChunkResult } from "./types";

export type GenerationSource = "ai" | "mixed" | "offline";

export interface ChapterSource {
  title: string;
  source: GenerationSource;
  /** The parts of the chapter the offline engine wrote. */
  offline: ChunkField[];
}

export interface JobSource {
  source: GenerationSource;
  sections: number;
  offlineSections: number;
  chapters: ChapterSource[];
}

export interface SetSource {
  source: GenerationSource;
  chapters: ChapterSource[];
}

/** The parts of a saved set that say how it was built. */
export interface StoredSet {
  description?: string;
  aplus?: { report?: { engine?: GenerationSource }; chapterSources?: ChapterSource[] };
}

/** The server's earlier stand-in builder, used when no AI answered, described its sets like this. */
const STAND_IN_DESCRIPTION = /^AI-synthesized comprehensive study set covering /;

const combine = (some: boolean, all: boolean): GenerationSource =>
  all ? "offline" : some ? "mixed" : "ai";

const ordered = (fields: Iterable<ChunkField>): ChunkField[] => {
  const set = new Set(fields);
  return CHUNK_FIELDS.filter((f) => set.has(f));
};

/** A stored result does not say which chapter it belongs to, but its content usually does. */
function titleIn(result: ChunkResult): string {
  return (
    result.cards?.[0]?.topic ||
    result.questions?.[0]?.chapterTitle ||
    /^## (.+)$/m.exec(result.notes ?? "")?.[1]?.trim() ||
    "Untitled section"
  );
}

/**
 * The source of a job, from the results it stored. `chunks` gives each result its chapter; without
 * it (rows saved before this) the chapter is read from the content.
 */
export function sourceOfResults(
  results: Record<string, ChunkResult>,
  chunks?: Array<Pick<Chunk, "key" | "chapterTitle">>,
): JobSource | null {
  const entries: Array<[string, ChunkResult]> = chunks
    ? chunks.flatMap((c) =>
        results[c.key] ? [[c.chapterTitle, results[c.key]] as [string, ChunkResult]] : [],
      )
    : Object.values(results)
        .filter((r) => r && typeof r === "object")
        .map((r) => [titleIn(r), r]);
  if (!entries.length) return null;

  const chapters = new Map<string, { present: Set<ChunkField>; offline: Set<ChunkField> }>();
  let offlineSections = 0;
  for (const [title, result] of entries) {
    const chapter = chapters.get(title) ?? { present: new Set(), offline: new Set() };
    for (const f of CHUNK_FIELDS) if (result[f] !== undefined) chapter.present.add(f);
    const offline = offlineFieldsOf(result);
    for (const f of offline) chapter.offline.add(f);
    if (offline.length) offlineSections++;
    chapters.set(title, chapter);
  }
  const list = [...chapters].map(([title, c]) => ({
    title,
    source: combine(c.offline.size > 0, c.offline.size === c.present.size && c.offline.size > 0),
    offline: ordered(c.offline),
  }));
  return {
    source: combine(
      list.some((c) => c.source !== "ai"),
      list.every((c) => c.source === "offline"),
    ),
    sections: entries.length,
    offlineSections,
    chapters: list,
  };
}

/**
 * The source of a saved study set. `noteChapters` is the engine of each chapter's notes, which
 * sets have always stored. Returns null when nothing says how the set was built.
 */
export function sourceOfSet(
  set: StoredSet,
  noteChapters: Array<{ title: string; engine?: string }> = [],
): SetSource | null {
  const recorded = set.aplus?.chapterSources;
  if (recorded?.length)
    return {
      source: combine(
        recorded.some((c) => c.source !== "ai"),
        recorded.every((c) => c.source === "offline"),
      ),
      chapters: recorded.filter((c) => c.source !== "ai"),
    };
  const engine = set.aplus?.report?.engine;
  if (engine)
    return {
      source: engine,
      chapters: noteChapters
        .filter((c) => c.engine === "offline")
        .map((c) => ({ title: c.title, source: "offline", offline: ["notes"] })),
    };
  return STAND_IN_DESCRIPTION.test(set.description ?? "")
    ? { source: "offline", chapters: [] }
    : null;
}

const FIELD_NAME: Record<ChunkField, string> = {
  notes: "notes",
  cards: "flashcards",
  questions: "exam questions",
};

/** The label the admin screens show. */
export function describeSource(source: GenerationSource): string {
  if (source === "ai") return "AI-written";
  return `${source === "offline" ? "Offline-built" : "Partly offline-built"} · needs review`;
}

/** "Chapter: what the offline engine wrote in it", for each chapter it touched. */
export function offlineChapterLines(chapters: ChapterSource[]): string[] {
  return chapters
    .filter((c) => c.offline.length)
    .map((c) => `${c.title}: ${c.offline.map((f) => FIELD_NAME[f]).join(", ")}`);
}
