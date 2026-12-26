/**
 * Offline (no AI provider) engine. Extractive: it never invents facts — every
 * note line, card and question is built from sentences actually present in the
 * source chunk. Quality is lower than the AI engine; results are labelled so.
 *
 * It keeps only what it can read whole: a sentence cut off mid-way, a pronoun in
 * place of a term, or a remark that is not a definition is dropped, not saved.
 */
import type { APlusCardDraft, APlusQuestion, Chunk, ChunkResult, Difficulty } from "./types";
import { hashText } from "./analyze";
import { shuffle, type Rng } from "./validate";

interface Def {
  term: string;
  /** The linking verb the document used, or null for a "Term: description" line. */
  verb: string | null;
  definition: string;
  ref: string;
}

interface Sentence {
  s: string;
  ref: string;
  /** It ended with its own full stop, question mark or exclamation mark. */
  stopped: boolean;
}

const DEF_RE =
  /^(?<term>[A-Z][\p{L}\p{N}\s\-()/',&]{2,55}?)\s+(?<verb>is defined as|are defined as|can be defined as|is called|are called|refers to|means|is|are)\s+(?<def>.{25,320})$/u;
const COLON_RE = /^(?<term>[A-Z][\p{L}\p{N}\s\-()/']{2,45}):\s+(?<def>.{25,320})$/u;

/** A row that starts something of its own: a bullet, a numbered item, a heading or a marker. */
const NEW_ITEM = /^(?:[•\-–*▪◦●]|\d{1,2}[.)]\s|#{1,6}\s|\[)/u;
/** No English sentence ends like this, so a row that does was cut by the width of the page. */
const HANGING =
  /(?:^|\s)(?:a|an|the|and|or|nor|but|of|to|in|on|at|for|with|by|from|as|that|which|who|whose|is|are|was|were|be|been|being|such|than|if|when|while|where|because|into|onto|upon|about|between|through|via|per|its|their|his|her|your|our|this|these|those|can|may|will|should|would|could|not|including)$|[,(\-–—&/]$/i;
/** Where one sentence ends and the next begins (not after "e.g." and the like). */
const SENTENCE_BREAK =
  /(?<=[.!?]|[.!?]["”')\]])(?<!\b(?:e\.g|i\.e|vs|Dr|Mr|Mrs|Ms|Prof|Fig|No|al)\.)\s+(?=[\p{Lu}“"(])/u;
const STOP = /[.!?]["”')\]]*$/;

function refOf(line: string, cur: string): string {
  const m = line.match(/^\[(Page|Slide|Section)\s+(\d+)\]/);
  return m ? `${m[1]} ${m[2]}` : cur;
}

/** Does this row carry on the sentence so far? PDF text arrives one printed row at a time. */
function continues(sofar: string, row: string, paged: boolean): boolean {
  if (STOP.test(sofar) || sofar.endsWith(":")) return false;
  if (NEW_ITEM.test(row) || row.includes(" | ") || sofar.includes(" | ")) return false;
  if (/^[\p{Ll}(]/u.test(row) || HANGING.test(sofar)) return true;
  // A full-width row of a PDF page nearly always runs on; a slide bullet or paragraph does not.
  return paged && sofar.length >= 55;
}

/** The chunk's rows put back together into sentences, each with the page or slide it starts on. */
function sentences(chunk: Chunk): Sentence[] {
  const blocks: Array<{ text: string; ref: string }> = [];
  let ref = chunk.range;
  let paged = false;
  let open = false; // the last block may still be added to
  let turned = false; // a page marker came since the last row
  for (const raw of chunk.text.split("\n")) {
    const row = raw.trim();
    if (/^\[(?:Page|Slide|Section)\s+\d+\]$/.test(row)) {
      ref = refOf(row, ref);
      paged = row.startsWith("[Page");
      turned = true;
      continue;
    }
    if (!row) {
      open = false;
      continue;
    }
    if (paged && /^\d{1,4}$/.test(row)) continue; // a printed page number
    const last = blocks.at(-1);
    const joins =
      last !== undefined &&
      (turned
        ? // only a sentence visibly unfinished runs over the page
          paged && !STOP.test(last.text) && /^\p{Ll}/u.test(row)
        : open && continues(last.text, row, paged));
    if (joins) {
      // a word split at the end of a row is mended
      last.text =
        /\p{L}-$/u.test(last.text) && /^\p{Ll}/u.test(row)
          ? last.text.slice(0, -1) + row
          : `${last.text} ${row}`;
    } else blocks.push({ text: row, ref });
    open = true;
    turned = false;
  }
  return blocks.flatMap((block) =>
    block.text
      .split(SENTENCE_BREAK)
      .map((part) => part.replace(/^(?:[•\-–*▪◦●]\s*|\d{1,2}(?:\.\d{1,2})*[.)]?\s+)+/u, "").trim())
      .filter((s) => s.length >= 25)
      .map((s) => ({ s, ref: block.ref, stopped: STOP.test(s) })),
  );
}

/** A word or phrase that points at something else, or opens a clause: never a term. */
const NOT_A_TERM =
  /^(?:they|them|it|its|this|that|these|those|he|him|she|we|us|you|i|there|here|what|which|who|whom|whose|why|how|when|where|each|every|some|any|many|most|all|both|several|few|other|others|another|such|their|his|her|our|my|your|one of|in|on|at|for|by|with|from|as|if|so|and|but|or|yet|also|then|thus|hence|however|therefore|moreover|furthermore|additionally|finally|first of all|secondly|thirdly|similarly|instead|consequently|nevertheless|meanwhile|indeed|overall|now|although|though|because|since|while|whereas|unlike|after|before|during|according|note that|for example|for instance|no|yes|figure(?=\s*\d)|table(?=\s*\d))(?![\p{L}\p{N}-])/iu;
/** A clause or a whole sentence caught as a "term". */
const CLAUSE =
  /,|\b(?:that|which|who|can|could|may|might|must|shall|should|will|would|do|does|did|has|have|had|not|was|were)\b/;
/** Nouns that are too generic to stand alone as a term ("Tables are…", "The reason is…"). */
const STAND_IN =
  /^(?:(?:main|first|second|third|last|next|final|other|major|primary|only|best|most \w+)\s+)?(?:reason|result|answer|question|solution|purpose|goal|aim|objective|point|idea|fact|way|step|thing|table|figure|chart|diagram|graph|data|item|type|kind|list|example|note|following|above|below|difference|advantage|disadvantage|importance|conclusion|summary|introduction|definition|chapter|section|page|slide|unit|lesson|course)s?$/i;

/** "Chapter 1", "Step IV": a numbered heading, not something that has a definition. */
const NUMBERED_HEADING =
  /^(?:chapter|unit|section|part|module|lecture|lesson|topic|week|page|slide|step|example|exercise|question|appendix)\s+(?:\d+|[ivx]+|[a-h])\b/i;

/** The term without its article, or null when it is not a name for anything. */
function cleanTerm(raw: string): string | null {
  const text = raw.trim();
  const term = text.replace(/^(?:a|an|the)\s+/i, "");
  if (term.length < 3 || term.split(/\s+/).length > 6) return null;
  if (NOT_A_TERM.test(term) || NUMBERED_HEADING.test(term) || CLAUSE.test(text)) return null;
  // Bare generic nouns ("Tables", "Data", "Point") cannot stand alone as terms.
  if (STAND_IN.test(term)) return null;
  return term.charAt(0).toUpperCase() + term.slice(1);
}

/** What a definition after "is"/"are" opens with: a noun phrase, not an adjective, verb or participle. */
const DEFINES =
  /^(?:a|an|the|any|one|each|all|those|both|when|how|where|what)\b|^[\p{Ll}-]+ing\s+(?:a|an|the|of)\b|^(?:[\p{Ll}-]+\s+){0,2}[\p{Ll}-]+\s+(?:of|that|which|who|in which|by which)\b/u;
/** Verb-first fragments after "is"/"are" produce broken grammar like "is represents". */
const BROKEN_IS_VERB =
  /^(?:represents?|means?|describes?|shows?|contains?|consists?|provides?|measures?|studies?|explains?|stores?|uses?|defines?|gives?|makes?|causes?|produces?|allows?|enables?|helps?|forms?|creates?|builds?|calculates?|computes?|displays?)\b/i;
/** "Important in research": a remark about the term, not a definition of it. */
const REMARK =
  /^(?:not|no|never|very|widely|often|usually|generally|commonly|mainly|primarily|particularly|especially|typically|sometimes|always|also|more|less|highly|quite|really|important|essential|useful|necessary|common|crucial|vital|critical|possible|difficult|easy|available|needed|required|expected|able|unable|likely|that|why|because|if)\b/i;

/** True when a definition stops mid-thought, however it was punctuated. */
function isCutOff(text: string, stopped: boolean): boolean {
  if (
    /(?:^|\s)(?:and|or|nor|the|a|an|of|such|than|to|in|on|for|with|by|from|showing\s+the\s+count|displaying\s+the\s+count|showing\s+the\s+number)\.?$/i.test(
      text,
    )
  )
    return true;
  if (!stopped && HANGING.test(text)) return true;
  const opened = text.match(/[([“]/g)?.length ?? 0;
  const closed = text.match(/[)\]”]/g)?.length ?? 0;
  return opened !== closed;
}

export function extractDefinitions(chunk: Chunk): Def[] {
  const defs: Def[] = [];
  const seen = new Set<string>();
  for (const { s, ref, stopped } of sentences(chunk)) {
    const m = s.match(DEF_RE) ?? s.match(COLON_RE);
    if (!m?.groups) continue;
    const verb = m.groups.verb ?? null;
    const body = m.groups.def.trim();
    const term = cleanTerm(m.groups.term);
    if (!term || seen.has(term.toLowerCase()) || isCutOff(body, stopped)) continue;
    if ((verb === "is" || verb === "are") && (BROKEN_IS_VERB.test(body) || !DEFINES.test(body)))
      continue;
    if (!verb && REMARK.test(body)) continue;
    seen.add(term.toLowerCase());
    defs.push({ term, verb, definition: body.replace(/[.;\s]+$/, ""), ref });
  }
  return defs;
}

/** A colon line's description that starts with a verb reads on from the term. */
const VERB_FIRST =
  /^(?:(?:is|are|was|were|involves?|refers?|describes?|includes?|consists?|comprises?|contains?|deals?|examines|explains?|represents?|allows?|enables?|occurs?|happens?|requires?|helps?|gives?|has|have)\b|(?:means|measures?|studies|states?|uses?|shows?|focus(?:es)?|concerns?|provides?)\b(?!\s+of\b))/i;

/** "<subject> …" in the document's own words: never a verb the text did not use. */
function statement(subject: string, d: Def): string {
  if (d.verb) return `${subject} ${d.verb} ${d.definition}`;
  return `${subject}${VERB_FIRST.test(d.definition) ? " " : ": "}${d.definition}`;
}

/** At most `max` characters, cut between words. */
function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

/** The definition with the term blanked out, so a question does not give its own answer away. */
const hide = (d: Def): string =>
  d.definition.replace(new RegExp(d.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "____");

const FORMULA_RE = /^.{0,60}[=≈≤≥∝].{1,80}$/;

export function offlineNotes(chunk: Chunk, defs: Def[]): string {
  const lines = chunk.text.split("\n");
  const formulas = lines
    .map((l) => l.trim())
    .filter(
      (l) =>
        FORMULA_RE.test(l) && /[\d\p{L}]/u.test(l) && !/^\[/.test(l) && l.split(" ").length <= 14,
    );
  const md: string[] = [];
  md.push(`## ${chunk.chapterTitle}`);
  md.push(
    `*Source: ${chunk.range} — compiled by the offline engine directly from your document, without AI. Please review.*`,
  );
  if (defs.length) {
    md.push("\n### Learning objectives");
    defs.slice(0, 6).forEach((d) => md.push(`- Define and explain **${d.term}**`));
    md.push("\n### Key definitions");
    md.push("| Term | Definition | Source |\n|---|---|---|");
    defs.forEach((d) =>
      md.push(`| **${d.term}** | ${d.definition.replace(/\|/g, "/")} | ${d.ref} |`),
    );
  }
  if (formulas.length) {
    md.push("\n### Formulas and relationships");
    formulas.slice(0, 12).forEach((f) => md.push(`- \`${f.replace(/`/g, "")}\``));
  }
  md.push("\n### Detailed content");
  let ref = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const marker = line.match(/^\[(Page|Slide|Section)\s+(\d+)\]$/);
    if (marker) {
      ref = `${marker[1]} ${marker[2]}`;
      md.push(`\n#### ${ref}`);
      continue;
    }
    md.push(/^[•\-–*]\s+/.test(line) ? `- ${line.replace(/^[•\-–*]\s+/, "")}` : line);
  }
  if (defs.length) {
    md.push("\n### Key points to remember");
    defs.slice(0, 8).forEach((d) => md.push(`- **${d.term}:** ${d.definition}`));
    md.push("\n### Likely examination questions");
    defs
      .slice(0, 6)
      .forEach((d) =>
        md.push(`1. Define **${d.term}** and explain its role in ${chunk.chapterTitle}.`),
      );
  }
  return md.join("\n");
}

/** A sentence that points back at the one before it cannot stand alone on a card. */
const POINTS_BACK =
  /^(?:this|that|these|those|it|they|he|she|we|you|i|there|here|so|and|but|however|also|then|thus)\b/i;

export function offlineCards(chunk: Chunk, defs: Def[]): APlusCardDraft[] {
  const cards: APlusCardDraft[] = [];
  const topic = chunk.chapterTitle;
  defs.forEach((d, i) => {
    const card = { topic, kind: "definition", sourceRef: d.ref };
    if (i % 3 === 2)
      cards.push({
        front: `Which term matches this description: “${clip(hide(d), 160)}”?`,
        back: d.term,
        ...card,
      });
    else
      cards.push({
        front: i % 2 ? `Define "${d.term}" in your own words.` : `What is meant by "${d.term}"?`,
        back: d.definition,
        ...card,
      });
  });
  // cause-and-effect sentences, asked in the direction the sentence gives them
  for (const { s, ref, stopped } of sentences(chunk)) {
    const m = s.match(
      /^(.{15,120}?)\s+(because|so that|which leads to|results in)\s+(.{15,160})$/i,
    );
    if (!m || cards.length >= 40) continue;
    const [, first, link, rest] = m;
    if (POINTS_BACK.test(first.trim()) || isCutOff(rest, stopped)) continue;
    const reason = /^(?:because|so that)$/i.test(link);
    const second = rest.replace(/[.;\s]+$/, "");
    cards.push({
      front: reason
        ? `Why does this hold: "${first.trim()}"?`
        : `What does this lead to: "${first.trim()}"?`,
      back: reason
        ? `${link.charAt(0).toUpperCase()}${link.slice(1).toLowerCase()} ${second}.`
        : `${second.charAt(0).toUpperCase()}${second.slice(1)}.`,
      topic,
      kind: "cause-effect",
      sourceRef: ref,
    });
  }
  return cards;
}

export function offlineQuestions(
  chunk: Chunk,
  defs: Def[],
  termPool: string[],
  rng: Rng,
): APlusQuestion[] {
  const out: APlusQuestion[] = [];
  const mk = (
    n: number,
    type: APlusQuestion["type"],
    difficulty: Difficulty,
    p: Partial<APlusQuestion> & { question: string; answer: string; explanation: string },
  ): APlusQuestion => ({
    id: `q-${hashText(chunk.key + n + p.question)}`,
    chapterId: chunk.chapterId,
    chapterTitle: chunk.chapterTitle,
    type,
    difficulty,
    ...p,
  });
  const distractors = (term: string) =>
    shuffle(
      termPool.filter((t) => t.toLowerCase() !== term.toLowerCase()),
      rng,
    ).slice(0, 3);

  defs.forEach((d, i) => {
    const others = distractors(d.term);
    const says = `The source (${d.ref}) says: “${statement(d.term, d)}.”`;
    const base = i * 10;
    if (others.length === 3) {
      const options = [d.term, ...others];
      out.push(
        mk(base, "mcq", "easy", {
          question: `Which term is described as: "${hide(d)}"?`,
          options,
          correctIndex: 0,
          answer: d.term,
          explanation: says,
          sourceRef: d.ref,
        }),
      );
    }
    if (others[0]) {
      const truth = i % 2 === 0;
      out.push(
        mk(base + 1, "true-false", "medium", {
          question: `True or false: this describes ${truth ? d.term : others[0]} — “${d.definition}”.`,
          options: ["True", "False"],
          correctIndex: truth ? 0 : 1,
          answer: truth ? "True" : "False",
          explanation: truth
            ? says
            : `${says} The statement attributes it to ${others[0]}, which is incorrect.`,
          sourceRef: d.ref,
        }),
      );
    }
    if (d.definition.length > 40) {
      out.push(
        mk(base + 2, "fill-blank", "medium", {
          question: `Fill in the blank: ${statement("____", d)}.`,
          answer: d.term,
          acceptable: [d.term.toLowerCase()],
          explanation: `The source (${d.ref}) defines ${d.term} this way.`,
          sourceRef: d.ref,
        }),
      );
    }
    // Do not emit 1-line stub answers as 10-mark written exam questions.
    if (d.definition.split(/\s+/).length >= 20) {
      out.push(
        mk(base + 3, "short-answer", "hard", {
          question: `Explain ${d.term} and describe why it matters within "${chunk.chapterTitle}".`,
          answer: `${d.term}: ${d.definition}.`,
          explanation: `A full answer states the definition (${d.ref}) and connects it to the chapter's main ideas.`,
          sourceRef: d.ref,
        }),
      );
    }
  });

  if (defs.length >= 4) {
    const group = defs.slice(0, 4);
    out.push(
      mk(900, "matching", "hard", {
        question: "Match each term with its correct description.",
        pairs: group.map((d) => ({ left: d.term, right: clip(d.definition, 110) })),
        answer: group.map((d) => `${d.term} → ${clip(d.definition, 110)}`).join("; "),
        explanation: "Each description is taken from the source definitions.",
        sourceRef: chunk.range,
      }),
    );
  }
  return out;
}

export function offlineChunk(chunk: Chunk, termPool: string[], rng: Rng): ChunkResult {
  const defs = extractDefinitions(chunk);
  return {
    notes: offlineNotes(chunk, defs),
    cards: offlineCards(chunk, defs),
    questions: offlineQuestions(chunk, defs, termPool, rng),
    engine: "offline",
  };
}

/** All definition terms in the document, used as realistic distractors. */
export function buildTermPool(chunks: Chunk[]): string[] {
  return Array.from(new Set(chunks.flatMap((c) => extractDefinitions(c).map((d) => d.term))));
}
