/**
 * Helpers that turn generated lecture notes, flashcards and quiz history into a focused revision
 * workflow per chapter: identify weak concepts, trace missed questions back to the exact paragraph
 * that teaches them, order self-check flashcards by need, and extract key revision blocks.
 */

export interface WeakQuestionInput {
  id: string;
  chapterId: string;
  chapterTitle?: string;
  question: string;
  answer: string;
}

export interface WeakCardInput {
  id: string;
  topic: string;
  front: string;
  back: string;
  mastery: "unfamiliar" | "learning" | "familiar" | "mastered";
  reviewCount: number;
}

export interface WeakItem {
  id: string;
  kind: "question" | "card";
  chapterId?: string;
  topic: string;
  prompt: string;
  answer: string;
  misses: number;
}

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "these",
  "those",
  "with",
  "from",
  "into",
  "onto",
  "about",
  "what",
  "which",
  "when",
  "where",
  "whom",
  "whose",
  "who",
  "why",
  "how",
  "does",
  "did",
  "are",
  "was",
  "were",
  "can",
  "could",
  "should",
  "would",
  "will",
  "has",
  "have",
  "had",
  "been",
  "being",
  "not",
  "only",
  "each",
  "some",
  "many",
  "such",
  "than",
  "then",
  "they",
  "them",
  "their",
  "there",
  "here",
  "you",
  "your",
  "true",
  "false",
  "explain",
  "define",
  "describe",
  "identify",
  "following",
  "statement",
  "correct",
  "incorrect",
  "between",
  "within",
  "during",
  "through",
]);

function normalizeToken(raw: string): string {
  const s = raw.toLowerCase();
  if (s.length > 4 && s.endsWith("ies")) return `${s.slice(0, -3)}y`;
  if (s.length > 4 && s.endsWith("es") && !s.endsWith("ses")) return s.slice(0, -2);
  if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) return s.slice(0, -1);
  return s;
}

function keywords(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}\s-]/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    .map(normalizeToken);
  return Array.from(new Set(tokens));
}

/**
 * Weak items for one chapter: questions the student missed plus cards they reviewed and still
 * have not mastered.
 */
export function weakItems(params: {
  chapterId: string;
  title: string;
  questions: WeakQuestionInput[];
  wrong: Record<string, number>;
  cards: WeakCardInput[];
}): WeakItem[] {
  const qItems: WeakItem[] = params.questions
    .filter((q) => q.chapterId === params.chapterId && (params.wrong[q.id] ?? 0) > 0)
    .map((q) => ({
      id: q.id,
      kind: "question" as const,
      chapterId: q.chapterId,
      topic: q.chapterTitle ?? params.title,
      prompt: q.question,
      answer: q.answer,
      misses: params.wrong[q.id] ?? 1,
    }))
    .sort((a, b) => b.misses - a.misses);

  const cItems: WeakItem[] = params.cards
    .filter(
      (c) => c.topic === params.title && c.mastery !== "mastered" && (c.reviewCount ?? 0) > 0,
    )
    .map((c) => ({
      id: c.id,
      kind: "card" as const,
      topic: c.topic,
      prompt: c.front,
      answer: c.back,
      misses: c.reviewCount,
    }));

  return [...qItems, ...cItems];
}

const SKIP_TRACE_HEADING =
  /^#{2,4}\s*(?:potential examination questions|likely examination questions|exam questions|learning objectives)\b/i;

const EXPLAIN_HEADING_BOOST =
  /^#{2,4}\s*(?:detailed explanation|detailed content|key definitions|formulas|principles|examples|comparisons|introduction|background|diagram|application)/i;

/**
 * Returns the 0-based index of the note block that best teaches a missed item (excluding bare
 * chapter titles and the list of exam questions), or -1 when no section explains it.
 */
export function sectionFor(
  item: { prompt: string; answer?: string },
  blocks: string[],
): number {
  const promptTerms = keywords(item.prompt);
  const answerTerms = item.answer ? keywords(item.answer) : [];
  const allTerms = Array.from(new Set([...promptTerms, ...answerTerms]));
  if (allTerms.length === 0) return -1;

  let bestIndex = -1;
  let bestScore = 0;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i].trim();
    if (!block) continue;
    const firstLine = block.split("\n")[0]?.trim() ?? "";
    const isBareChapterHeading = /^##(?!#)\s/.test(firstLine) && !block.includes("\n");
    if (isBareChapterHeading || SKIP_TRACE_HEADING.test(firstLine)) continue;

    const blockTerms = new Set(keywords(block));
    if (blockTerms.size === 0) continue;

    let promptMatches = 0;
    for (const term of promptTerms) {
      if (blockTerms.has(term)) promptMatches++;
    }
    let answerMatches = 0;
    for (const term of answerTerms) {
      if (blockTerms.has(term)) answerMatches++;
    }

    const totalMatches = new Set([
      ...promptTerms.filter((t) => blockTerms.has(t)),
      ...answerTerms.filter((t) => blockTerms.has(t)),
    ]).size;

    const minNeeded = Math.min(2, allTerms.length);
    if (totalMatches < minNeeded) continue;
    if (promptTerms.length >= 2 && promptMatches === 0) continue;

    let score = promptMatches * 2 + answerMatches * 1.2 + totalMatches / allTerms.length;
    if (EXPLAIN_HEADING_BOOST.test(firstLine)) score += 3;
    if (/^###\s*(?:key points|section summary|important examination)/i.test(firstLine)) score -= 1;

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

/**
 * Self-check flashcards for one chapter: weak/in-progress cards first, then unseen cards, then
 * mastered cards last.
 */
export function recallCards<T extends WeakCardInput>(
  chapterTitle: string,
  cards: T[],
  limit = 10,
): T[] {
  const rank = (c: T): number => {
    if (c.mastery !== "mastered" && (c.reviewCount ?? 0) > 0) return 0;
    if ((c.reviewCount ?? 0) === 0) return 1;
    return 2;
  };
  return cards
    .filter((c) => c.topic === chapterTitle)
    .map((c, index) => ({ c, index, r: rank(c) }))
    .sort((a, b) => a.r - b.r || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map((x) => x.c);
}

const KEY_SECTION_HEADING =
  /^###\s*(?:key points to remember|key takeaways|section summary|key definitions|formulas and (?:calculations|relationships)|important examination topics|common misconceptions)/i;

/**
 * Indices of revision-focused blocks in a chapter (chapter heading + key points / summary /
 * definitions / formulas). Falls back to every block if the chapter has no dedicated key sections.
 */
export function keyBlocks(blocks: string[]): number[] {
  if (blocks.length === 0) return [];
  const picked: number[] = [];
  let hasRevisionBlock = false;
  for (let i = 0; i < blocks.length; i++) {
    const firstLine = blocks[i].trim().split("\n")[0]?.trim() ?? "";
    if (i === 0 && /^##(?!#)\s/.test(firstLine)) {
      picked.push(i);
      continue;
    }
    if (KEY_SECTION_HEADING.test(firstLine)) {
      picked.push(i);
      hasRevisionBlock = true;
    }
  }
  if (!hasRevisionBlock) return blocks.map((_, i) => i);
  return picked;
}
