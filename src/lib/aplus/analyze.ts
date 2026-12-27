/**
 * Document analysis: pages/slides → chapters → chunks, with coverage tracking.
 * Pure functions (no DOM / network) so they run in the browser and in tests.
 */
import type { AnalysisResult, APlusChapter, Chunk, SourceUnit } from "./types";
import { cleanExtractedText } from "./extract";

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

const NUMBER_WORDS =
  "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty";

const HEADING = new RegExp(
  `^\\s*(?:(?:chapter|unit|module|part|lecture|week|topic|ምዕራፍ|ክፍል)\\s+(?:\\d+|[ivxlc]+|[፩-፼]+|${NUMBER_WORDS})\\b[:.\\-–—)]?\\s*.{0,90}|\\d{1,2}(?:\\.\\d{1,2})+[.)]?\\s+[\\p{Lu}\\u1200-\\u137F][^.!?።]{3,80})\\s*$`,
  "iu",
);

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

const CHAPTER_LINE_RE = new RegExp(
  `^(?:chapter|unit|module|part|lecture|week|topic|ምዕራፍ|ክፍል)\\s+(?:\\d+|[ivxlc]+|[፩-፼]+|${NUMBER_WORDS})\\b`,
  "iu",
);
const TOC_PAGE_RE = /\b(?:table of contents|course contents)\b/i;
const TRAILING_PAGE_NUM_RE = /(?:\.{2,}|\s{1,})\d{1,4}\s*$/;

function isTocCandidateLine(line: string): boolean {
  // e.g. "UNIT 1: Study Skills 6", "Unit 4: Wildlife .... 49", but keep "Unit 1", "Part 2"
  const withoutLead = line.replace(CHAPTER_LINE_RE, "").trim();
  return withoutLead.length >= 3 && TRAILING_PAGE_NUM_RE.test(withoutLead);
}

/** A unit "starts a chapter" when its first line looks like a chapter heading (and not a TOC). */
function chapterTitleAt(unit: SourceUnit): string | null {
  const rows = unit.text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!rows.length) return null;
  if (TOC_PAGE_RE.test(rows.slice(0, 4).join(" "))) return null;
  // Multiple Unit/Chapter lines on one page (or trailing page numbers) signal a TOC page, not content.
  const chapterLines = rows.filter((r) => CHAPTER_LINE_RE.test(r));
  if (chapterLines.length >= 2 || (chapterLines[0] && isTocCandidateLine(chapterLines[0]))) {
    return null;
  }

  const line = rows[0] ?? "";
  const md = line.match(/^#{1,3}\s+(.{3,100})$/);
  if (md && letterCount(md[1]) >= 3 && !TRAILING_PAGE_NUM_RE.test(md[1])) {
    return usableTitle(md[1]) ?? md[1].trim();
  }
  if (
    line &&
    HEADING.test(line) &&
    /^(chapter|unit|module|part|lecture|week|topic|ምዕራፍ|ክፍል)\b/iu.test(line) &&
    !isTocCandidateLine(line)
  )
    return line.replace(/\s+/g, " ").slice(0, 100);
  // A heading anywhere in the first 3 lines for page-based docs.
  const hit = rows.slice(0, 3).find((l) => CHAPTER_LINE_RE.test(l) && !isTocCandidateLine(l));
  return hit ? hit.replace(/\s+/g, " ").slice(0, 100) : null;
}

const letterCount = (text: string): number => text.match(/\p{L}/gu)?.length ?? 0;

/** A line fit to name a chapter: not a stray number, OCR artifact, fragment, sentence, or footer. */
function usableTitle(line: string): string | null {
  const title = line
    .replace(/^#+\s*/, "")
    .replace(/\s+/g, " ")
    // bullets, quotes, OCR noise, and section numbers ("3.", "1.2", "“41 .") are not part of the name
    .replace(/^(?:[•▪◦●*\-–—"'“”‘’«»]\s*)+/u, "")
    .replace(/^\d{1,4}(?:\s*[.)]\s*|\.(?:\d{1,3})+[.)]?\s*)/, "")
    .replace(/^(?:[•▪◦●*\-–—"'“”‘’«»]\s*)+/u, "")
    .replace(/["'“”‘’»\s]+$/u, "")
    .trim();
  const words = title.split(" ").filter(Boolean).length;
  if (title.length < 4 || title.length > 80 || words > 12) return null;
  const letters = letterCount(title);
  if (letters < 4 || letters < title.replace(/\s/g, "").length * 0.6) return null;
  // Reject OCR/page/code/table artifacts (allow real year-prefixed titles like "2008 Financial Crisis").
  if (
    /^\d/.test(title) &&
    !/^(?:19|20)\d{2}\s+[\p{Lu}\u1200-\u137F]/u.test(title) &&
    !/^\d{1,2}\.\d{1,2}\s+[\p{Lu}\u1200-\u137F]/u.test(title)
  )
    return null;
  // Reject fragments that start mid-sentence or stop mid-thought
  if (!/^[\p{L}\p{N}]/u.test(title) || /^\p{Ll}/u.test(title)) return null;
  if (
    /[.,;:(\-–—&/]$/.test(title) ||
    /\b(?:a|an|the|and|or|of|to|in|for|with|by|from|on|at)$/i.test(title)
  )
    return null;
  // Reject whole sentences, prose statements, table rows, footers, URLs, and "Page N"
  if (/[.!?።]\s+[\p{Lu}\u1200-\u137F]/u.test(title)) return null;
  if (/[.!?።]$/.test(title) && !title.endsWith("?")) return null;
  if (
    !title.endsWith("?") &&
    /\b(?:is|are|was|were|means|refers|represents|shows|describes|consists|provides|content on)\b/i.test(
      title,
    )
  )
    return null;
  if (
    /\||©|copyright|all rights reserved|www\.|https?:|@|^(?:page|slide|section|figure|table|ገጽ)\b/iu.test(
      title,
    )
  )
    return null;
  return title;
}

/** The first real heading in the opening lines; stray page numbers and prose are skipped. */
function headingOf(text: string): string | null {
  const rows = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  for (let i = 0; i < Math.min(rows.length, 4); i++) {
    const row = rows[i];
    if (letterCount(row) < 4) continue;
    // Skip lines that look like continuation prose
    if (/^\p{Ll}/u.test(rows[i + 1] ?? "")) continue;
    // Prefer markdown or numbered headings immediately
    if (/^(?:#{1,3}\s+|\d{1,2}(?:\.\d{1,2})+\s+)/.test(row)) {
      const t = usableTitle(row);
      if (t) return t;
    }
    const candidate = usableTitle(row);
    if (candidate) return candidate;
  }
  return null;
}

/** A short document is a single chapter, and its own first line usually names it. */
function shortTitle(units: SourceUnit[]): string {
  return headingOf(units[0].text) ?? "Lecture";
}

/**
 * Detect chapters from explicit headings; if the document has none, fall back
 * to even windows (size depends on how large the document is).
 */
export function detectChapters(
  units: SourceUnit[],
  opts: { plan?: 1 | 2; maxChunkChars?: number } = {},
): Array<{ title: string; units: SourceUnit[] }> {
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

  if (opts.plan === 2) {
    const allSlides = units.every((u) => u.kind === "slide");
    const totalChars = units.reduce((n, u) => n + u.text.length, 0);
    // Let short chapterless decks/lectures stay whole so topic/size chunking groups them cleanly.
    if ((allSlides && totalChars <= (opts.maxChunkChars ?? 10_000) * 2) || units.length <= 12) {
      return [{ title: shortTitle(units), units }];
    }
  }

  if (units.length <= 6) return [{ title: shortTitle(units), units }];
  const size = units.length <= 24 ? 6 : units.length <= 80 ? 10 : 15;
  const parts: SourceUnit[][] = [];
  for (let i = 0; i < units.length; i += size) parts.push(units.slice(i, i + size));
  const leads = parts.map((part) => headingOf(part[0].text));
  return parts.map((part, i) => {
    const lead = leads[i];
    // a line that opens several parts is a running header, not the name of any one of them
    const own = lead && leads.indexOf(lead) === leads.lastIndexOf(lead);
    // The chapter's page range is shown beside the title, so the title is the topic alone.
    return { title: own ? lead : `Part ${i + 1}`, units: part };
  });
}

const TOPIC_SUBHEADING_RE = /^(?:#{1,4}\s+\S|\d{1,2}(?:\.\d{1,2})+\.?\s+\S)/;

/** Legacy greedy chunker (plan 1) preserved so existing saved sets keep their exact chunk keys. */
function chunkUnitsLegacy(units: SourceUnit[], maxChars: number): SourceUnit[][] {
  const groups: SourceUnit[][] = [];
  let cur: SourceUnit[] = [];
  let size = 0;
  for (const u of units) {
    if (u.text.length > maxChars) {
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

/**
 * Plan 2 chunker: splits at mid-page topic subheadings when helpful, groups short slides by
 * character budget, and packs topic-aligned segments into <= maxChunkPages (default 5) chunks.
 */
function chunkUnitsTopicSafe(
  units: SourceUnit[],
  maxChunkChars: number,
  maxChunkPages = 5,
): SourceUnit[][] {
  if (units.length === 0) return [];
  const allSlides = units.every((u) => u.kind === "slide");
  const effectiveMaxPages = allSlides ? units.length : maxChunkPages;

  // 1. Expand mid-page subheadings into clean unit fragments sharing the same page number.
  const expanded: Array<SourceUnit & { startsTopic: boolean }> = [];
  for (let ui = 0; ui < units.length; ui++) {
    const u = units[ui];
    const lines = u.text.split("\n");
    const splitPoints: number[] = [];
    for (let li = 1; li < lines.length; li++) {
      if (TOPIC_SUBHEADING_RE.test(lines[li].trim())) {
        const beforeLen = lines.slice(0, li).join("\n").trim().length;
        const afterLen = lines.slice(li).join("\n").trim().length;
        if (beforeLen >= 10 && afterLen >= 15) splitPoints.push(li);
      }
    }
    if (!splitPoints.length) {
      expanded.push({ ...u, startsTopic: ui === 0 || TOPIC_SUBHEADING_RE.test(firstLine(u.text)) });
      continue;
    }
    let startLine = 0;
    for (let spIdx = 0; spIdx <= splitPoints.length; spIdx++) {
      const endLine = spIdx < splitPoints.length ? splitPoints[spIdx] : lines.length;
      const piece = lines.slice(startLine, endLine).join("\n").trim();
      if (piece) {
        expanded.push({
          ...u,
          text: piece,
          startsTopic: startLine > 0 || ui === 0 || TOPIC_SUBHEADING_RE.test(firstLine(piece)),
        });
      }
      startLine = endLine;
    }
  }

  // 2. Group into atomic topic segments (starting at topic headings).
  const segments: Array<SourceUnit[]> = [];
  let seg: SourceUnit[] = [];
  for (const item of expanded) {
    if (item.startsTopic && seg.length) {
      segments.push(seg);
      seg = [];
    }
    seg.push({ n: item.n, kind: item.kind, text: item.text });
  }
  if (seg.length) segments.push(seg);

  const distinctUnits = (arr: SourceUnit[]) => new Set(arr.map((u) => u.n)).size;
  const charSum = (arr: SourceUnit[]) => arr.reduce((n, u) => n + u.text.length, 0);

  // 3. Split any huge topic segment that exceeds maxChunkChars or stretches well past maxChunkPages.
  const atomic: Array<SourceUnit[]> = [];
  for (const s of segments) {
    if (
      charSum(s) <= maxChunkChars &&
      (distinctUnits(s) <= effectiveMaxPages || distinctUnits(s) <= effectiveMaxPages + 1)
    ) {
      atomic.push(s);
    } else {
      atomic.push(...chunkUnitsBalanced(s, maxChunkChars, effectiveMaxPages));
    }
  }

  // 4. Pack consecutive topic segments greedily around 4-5 pages (allow 6 when finishing a short tail or matching total <= maxChunkChars).
  const packed: SourceUnit[][] = [];
  let cur: SourceUnit[] = [];
  for (let i = 0; i < atomic.length; i++) {
    const piece = atomic[i];
    const combined = [...cur, ...piece];
    const combinedPages = distinctUnits(combined);
    const remainingAtomic = atomic.length - i;
    const allowSingleTail =
      remainingAtomic === 1 &&
      combinedPages === effectiveMaxPages + 1 &&
      charSum(combined) <= maxChunkChars;
    const allowTinyTopicTail =
      charSum(piece) <= 1800 &&
      combinedPages <= effectiveMaxPages + 1 &&
      charSum(combined) <= maxChunkChars;
    if (
      cur.length > 0 &&
      !allowSingleTail &&
      !allowTinyTopicTail &&
      (combinedPages > effectiveMaxPages || charSum(combined) > maxChunkChars)
    ) {
      packed.push(cur);
      cur = [...piece];
    } else {
      cur = combined;
    }
  }
  if (cur.length) packed.push(cur);
  return packed;
}

function chunkUnitsBalanced(
  units: SourceUnit[],
  maxChunkChars: number,
  maxChunkPages = 5,
): SourceUnit[][] {
  if (units.length === 0) return [];
  const totalChars = units.reduce((n, u) => n + u.text.length, 0);
  const targetGroups = Math.max(
    Math.ceil(units.length / Math.max(1, maxChunkPages)),
    Math.ceil((totalChars * 1.05) / Math.max(1, maxChunkChars)),
  );
  const idealPagesPerChunk = units.length / Math.max(1, targetGroups);
  const idealCharsPerChunk = totalChars / Math.max(1, targetGroups);

  const groups: SourceUnit[][] = [];
  let cur: SourceUnit[] = [];
  let size = 0;

  for (let idx = 0; idx < units.length; idx++) {
    const u = units[idx];
    if (u.text.length > maxChunkChars) {
      if (cur.length) {
        groups.push(cur);
        cur = [];
        size = 0;
      }
      const paras = u.text.split(/\n{2,}/);
      let part: string[] = [];
      let psize = 0;
      for (const p of paras) {
        if (psize + p.length > maxChunkChars && part.length) {
          groups.push([{ ...u, text: part.join("\n\n") }]);
          part = [];
          psize = 0;
        }
        for (let i = 0; i < p.length; i += maxChunkChars) {
          const piece = p.slice(i, i + maxChunkChars);
          if (p.length > maxChunkChars) groups.push([{ ...u, text: piece }]);
          else {
            part.push(piece);
            psize += piece.length;
          }
        }
      }
      if (part.length) groups.push([{ ...u, text: part.join("\n\n") }]);
      continue;
    }

    const wouldExceedLimit = cur.length >= maxChunkPages || size + u.text.length > maxChunkChars;
    const remUnits = units.length - idx;
    const remAfter = Math.max(1, targetGroups - groups.length - 1);
    const shouldBalanceSplit =
      targetGroups > 1 &&
      groups.length < targetGroups - 1 &&
      remUnits >= 2 &&
      remUnits <= remAfter * maxChunkPages &&
      (size >= idealCharsPerChunk ||
        cur.length >= Math.ceil(idealPagesPerChunk) ||
        (cur.length >= Math.max(3, Math.floor(idealPagesPerChunk)) &&
          TOPIC_SUBHEADING_RE.test(firstLine(u.text))));

    if ((wouldExceedLimit || shouldBalanceSplit) && cur.length) {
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

/**
 * Split one truncated or over-large chunk into two balanced halves without losing text or source markers.
 * Returns `null` when the text is too short to split meaningfully.
 */
export function splitChunk(chunk: Chunk): [Chunk, Chunk] | null {
  const markerRe = /^\[(Page|Slide|Section)\s+(\d+)\]\n/gm;
  const matches = [...chunk.text.matchAll(markerRe)];
  if (matches.length >= 2) {
    const mid = Math.ceil(matches.length / 2);
    const splitAt = matches[mid].index!;
    const sepAt = chunk.text.lastIndexOf("\n\n", splitAt);
    const leftEnd = sepAt >= 0 && sepAt + 2 === splitAt ? sepAt : splitAt;
    const leftText = chunk.text.slice(0, leftEnd);
    const rightText = chunk.text.slice(splitAt);
    const kindWord = matches[0][1].toLowerCase() as "page" | "slide" | "section";
    const leftFirst = Number(matches[0][2]);
    const leftLast = Number(matches[mid - 1][2]);
    const rightFirst = Number(matches[mid][2]);
    const rightLast = Number(matches[matches.length - 1][2]);
    return [
      {
        ...chunk,
        key: hashText(`split|0|${chunk.key}|${leftText}`),
        range: unitLabel(kindWord, leftFirst, leftLast),
        text: leftText,
      },
      {
        ...chunk,
        key: hashText(`split|1|${chunk.key}|${rightText}`),
        range: unitLabel(kindWord, rightFirst, rightLast),
        text: rightText,
      },
    ];
  }

  const singleHeader = matches[0]?.[0] ?? "";
  const body = singleHeader ? chunk.text.slice(singleHeader.length) : chunk.text;
  if (body.trim().length < 240) return null;
  const lines = body.split("\n");
  if (lines.length < 2) return null;

  const halfChars = body.length / 2;
  let acc = 0;
  let cut = Math.floor(lines.length / 2);
  let bestDist = Infinity;
  for (let i = 1; i < lines.length; i++) {
    acc += lines[i - 1].length + 1;
    const dist = Math.abs(acc - halfChars);
    if (dist < bestDist) {
      bestDist = dist;
      cut = i;
    }
  }
  const partA = lines.slice(0, cut).join("\n");
  const partB = lines.slice(cut).join("\n");
  if (!partA.trim() || !partB.trim()) return null;
  const textA = `${singleHeader}${partA}`;
  const textB = `${singleHeader}${partB}`;
  return [
    { ...chunk, key: hashText(`split|0|${chunk.key}|${textA}`), text: textA },
    { ...chunk, key: hashText(`split|1|${chunk.key}|${textB}`), text: textB },
  ];
}

export function analyzeDocument(
  text: string,
  opts: {
    plan?: 1 | 2;
    maxChunkChars?: number;
    maxChunkPages?: number;
    minCharsPerUnit?: number;
  } = {},
): AnalysisResult {
  const plan = opts.plan ?? 1;
  const maxChunkChars = opts.maxChunkChars ?? (plan === 2 ? 10_000 : 9000);
  const maxChunkPages = opts.maxChunkPages ?? 5;
  const minChars = opts.minCharsPerUnit ?? 40;
  const warnings: string[] = [];
  const cleanedText = cleanExtractedText(text);
  const units = splitUnits(cleanedText);
  const wordCount = countWords(cleanedText);

  const lowTextUnits = units
    .filter((u) => u.text.replace(/\s+/g, "").length < minChars)
    .map((u) => u.n);
  if (units.length === 0 || wordCount < 30)
    warnings.push("Very little text could be read from this document.");
  else if (lowTextUnits.length > 0 && lowTextUnits.length / units.length > 0.3)
    warnings.push(
      `${lowTextUnits.length} of ${units.length} pages/slides contain almost no text — they may be scanned images or diagrams.`,
    );

  const detected = detectChapters(units, { plan, maxChunkChars });
  const chapters: APlusChapter[] = [];
  const chunks: Chunk[] = [];

  detected.forEach((d, i) => {
    const id = `ch-${i + 1}`;
    const first = d.units[0];
    const last = d.units[d.units.length - 1];
    const groups =
      plan === 2
        ? chunkUnitsTopicSafe(d.units, maxChunkChars, maxChunkPages)
        : chunkUnitsBalanced(d.units, maxChunkChars, maxChunkPages);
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

  const language = detectLanguage(cleanedText);
  return { units, chapters, chunks, wordCount, language, lowTextUnits, warnings, plan };
}

/** Coverage = share of source units that fall inside a processed chunk range. */
export function unitsInChunks(chunks: Array<{ text: string }>): Set<number> {
  const covered = new Set<number>();
  for (const c of chunks)
    for (const m of c.text.matchAll(/^\[(?:Page|Slide|Section)\s+(\d+)\]/gm))
      covered.add(Number(m[1]));
  return covered;
}
