/**
 * Document analysis: pages/slides → chapters → chunks, with coverage tracking.
 * Pure functions (no DOM / network) so they run in the browser and in tests.
 */
import type { AnalysisResult, APlusChapter, Chunk, SourceUnit } from "./types";

const MARKER = /^---\s*\[(Page|Slide)\s+(\d+)\s+of\s+\d+\]\s*---\s*$/gim;

/** FNV-1a 53-bit-ish hash → short base36 string. Stable across runs. */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function detectLanguage(text: string): "en" | "am" {
  const sample = text.slice(0, 20_000);
  const ethiopic = sample.match(/[\u1200-\u137F]/g)?.length ?? 0;
  const latin = sample.match(/[A-Za-z]/g)?.length ?? 0;
  return ethiopic > 0.25 * (ethiopic + latin) ? "am" : "en";
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Split extracted text on the page/slide markers the extractors emit. */
export function splitUnits(text: string): SourceUnit[] {
  const matches = [...text.matchAll(MARKER)];
  if (matches.length === 0) {
    // No markers (DOCX/TXT): group paragraphs into ~350-word "sections" so
    // coverage and references stay meaningful.
    const paras = text
      .split("\n")
      .map((p) => p.trim())
      .filter(Boolean);
    const units: SourceUnit[] = [];
    let buf: string[] = [];
    let words = 0;
    for (const p of paras) {
      // A top-level heading always starts a new section.
      if (/^#\s+\S/.test(p) && buf.length) {
        units.push({ n: units.length + 1, kind: "section", text: buf.join("\n") });
        buf = [];
        words = 0;
      }
      buf.push(p);
      words += countWords(p);
      if (words >= 350) {
        units.push({ n: units.length + 1, kind: "section", text: buf.join("\n") });
        buf = [];
        words = 0;
      }
    }
    if (buf.length) units.push({ n: units.length + 1, kind: "section", text: buf.join("\n") });
    return units;
  }
  const units: SourceUnit[] = [];
  const pre = text.slice(0, matches[0].index ?? 0).trim();
  matches.forEach((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
    units.push({
      n: Number(m[2]),
      kind: m[1].toLowerCase() === "slide" ? "slide" : "page",
      text: (i === 0 && pre ? `${pre}\n` : "") + text.slice(start, end).trim(),
    });
  });
  return units;
}

const HEADING =
  /^\s*(?:(?:chapter|unit|module|part|lecture|week|topic)\s+(?:\d+|[ivxlc]+)\b[:.\-–—)]?\s*.{0,90}|\d{1,2}(?:\.\d{1,2})?[.)]?\s+[A-Z][^.!?]{3,80})\s*$/i;

function unitLabel(kind: SourceUnit["kind"], a: number, b: number): string {
  const word = kind === "slide" ? "Slide" : kind === "page" ? "Page" : "Section";
  return a === b ? `${word} ${a}` : `${word}s ${a}–${b}`;
}

function firstLine(text: string): string {
  return (
    text
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 2) ?? ""
  );
}

/** A unit "starts a chapter" when its first line looks like a chapter heading. */
function chapterTitleAt(unit: SourceUnit): string | null {
  const line = firstLine(unit.text);
  const md = line.match(/^#\s+(.{3,100})$/);
  if (md) return md[1].trim();
  if (line && HEADING.test(line) && /^(chapter|unit|module|part|lecture|week|topic)\b/i.test(line))
    return line.replace(/\s+/g, " ").slice(0, 100);
  // A heading anywhere in the first 3 lines for page-based docs.
  const head = unit.text
    .split("\n")
    .slice(0, 3)
    .map((l) => l.trim());
  const hit = head.find((l) =>
    /^(chapter|unit|module|part|lecture|week)\s+(\d+|[ivxlc]+)\b/i.test(l),
  );
  return hit ? hit.replace(/\s+/g, " ").slice(0, 100) : null;
}

/** A short document is a single chapter, and its own first line usually names it. */
function shortTitle(units: SourceUnit[]): string {
  const line = firstLine(units[0].text)
    .replace(/^#+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  const isTitle =
    line.length >= 5 &&
    line.length <= 80 &&
    line.split(" ").length <= 10 &&
    // not a sentence, a table row or a bare number
    !/[.,;:]$|\.\s+\p{Lu}|\||^\d+$/u.test(line);
  return isTitle ? line : "Lecture";
}

/**
 * Detect chapters from explicit headings; if the document has none, fall back
 * to even windows (size depends on how large the document is).
 */
export function detectChapters(units: SourceUnit[]): Array<{ title: string; units: SourceUnit[] }> {
  if (units.length === 0) return [];
  const starts: Array<{ at: number; title: string }> = [];
  units.forEach((u, i) => {
    const t = chapterTitleAt(u);
    if (t) starts.push({ at: i, title: t });
  });

  // Only explicit "Chapter/Unit/…" or Heading-1 markers count, so two is enough.
  if (starts.length >= 2) {
    const out: Array<{ title: string; units: SourceUnit[] }> = [];
    if (starts[0].at > 0) out.push({ title: "Introduction", units: units.slice(0, starts[0].at) });
    starts.forEach((s, i) => {
      const end = i + 1 < starts.length ? starts[i + 1].at : units.length;
      out.push({ title: s.title, units: units.slice(s.at, end) });
    });
    return out;
  }

  if (units.length <= 6) return [{ title: shortTitle(units), units }];
  const size = units.length <= 24 ? 6 : units.length <= 80 ? 10 : 15;
  const out: Array<{ title: string; units: SourceUnit[] }> = [];
  for (let i = 0; i < units.length; i += size) {
    const slice = units.slice(i, i + size);
    const lead = firstLine(slice[0].text).slice(0, 70);
    const base = unitLabel(slice[0].kind, slice[0].n, slice[slice.length - 1].n);
    out.push({
      title:
        lead && lead.length > 4 && !/^\d+$/.test(lead)
          ? `${lead} (${base})`
          : `Part ${out.length + 1} (${base})`,
      units: slice,
    });
  }
  return out;
}

/** Split text into chunks ≤ maxChars at unit boundaries; never drops content. */
function chunkUnits(units: SourceUnit[], maxChars: number): SourceUnit[][] {
  const groups: SourceUnit[][] = [];
  let cur: SourceUnit[] = [];
  let size = 0;
  for (const u of units) {
    if (u.text.length > maxChars) {
      // One huge unit: split on paragraph boundaries, keep the same number.
      if (cur.length) {
        groups.push(cur);
        cur = [];
        size = 0;
      }
      const paras = u.text.split(/\n{2,}/);
      let part: string[] = [];
      let psize = 0;
      for (const p of paras) {
        if (psize + p.length > maxChars && part.length) {
          groups.push([{ ...u, text: part.join("\n\n") }]);
          part = [];
          psize = 0;
        }
        // A single paragraph beyond the limit is hard-wrapped.
        for (let i = 0; i < p.length; i += maxChars) {
          const piece = p.slice(i, i + maxChars);
          if (p.length > maxChars) groups.push([{ ...u, text: piece }]);
          else {
            part.push(piece);
            psize += piece.length;
          }
        }
      }
      if (part.length) groups.push([{ ...u, text: part.join("\n\n") }]);
      continue;
    }
    if (size + u.text.length > maxChars && cur.length) {
      groups.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(u);
    size += u.text.length;
  }
  if (cur.length) groups.push(cur);
  return groups;
}

export function analyzeDocument(
  text: string,
  opts: { maxChunkChars?: number; minCharsPerUnit?: number } = {},
): AnalysisResult {
  const maxChunkChars = opts.maxChunkChars ?? 9000;
  const minChars = opts.minCharsPerUnit ?? 40;
  const warnings: string[] = [];
  const units = splitUnits(text);
  const wordCount = countWords(text);

  const lowTextUnits = units
    .filter((u) => u.text.replace(/\s+/g, "").length < minChars)
    .map((u) => u.n);
  if (units.length === 0 || wordCount < 30)
    warnings.push("Very little text could be read from this document.");
  else if (lowTextUnits.length > 0 && lowTextUnits.length / units.length > 0.3)
    warnings.push(
      `${lowTextUnits.length} of ${units.length} pages/slides contain almost no text — they may be scanned images or diagrams.`,
    );

  const detected = detectChapters(units);
  const chapters: APlusChapter[] = [];
  const chunks: Chunk[] = [];

  detected.forEach((d, i) => {
    const id = `ch-${i + 1}`;
    const first = d.units[0];
    const last = d.units[d.units.length - 1];
    const groups = chunkUnits(d.units, maxChunkChars);
    const body = d.units.map((u) => u.text).join("\n");
    chapters.push({
      id,
      index: i + 1,
      title: d.title,
      range: unitLabel(first.kind, first.n, last.n),
      startUnit: first.n,
      endUnit: last.n,
      wordCount: countWords(body),
      chunkCount: groups.length,
    });
    groups.forEach((g, gi) => {
      const range = unitLabel(g[0].kind, g[0].n, g[g.length - 1].n);
      const label = (u: SourceUnit) =>
        `[${u.kind === "slide" ? "Slide" : u.kind === "page" ? "Page" : "Section"} ${u.n}]`;
      const body = g.map((u) => `${label(u)}\n${u.text}`).join("\n\n");
      chunks.push({
        key: hashText(`${id}|${gi}|${body}`),
        chapterId: id,
        chapterTitle: d.title,
        range,
        text: body,
      });
    });
  });

  const language = detectLanguage(text);
  return { units, chapters, chunks, wordCount, language, lowTextUnits, warnings };
}

/** Coverage = share of source units that fall inside a processed chunk range. */
export function unitsInChunks(chunks: Array<{ text: string }>): Set<number> {
  const covered = new Set<number>();
  for (const c of chunks)
    for (const m of c.text.matchAll(/^\[(?:Page|Slide|Section)\s+(\d+)\]/gm))
      covered.add(Number(m[1]));
  return covered;
}
