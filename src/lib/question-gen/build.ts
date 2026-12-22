/**
 * Turns a chapter spec (facts + generators) into a fixed bank of distinct, validated
 * multiple-choice questions.
 *
 * Uniqueness is strict, so a bank never pads itself with the same question in another form:
 * - a fact is recalled once (described, named or matched: one of these, never several), and each
 *   worked example of it is asked once;
 * - an item of a classification or look-up list is asked about once, in one direction;
 * - a calculation is never repeated with the same numbers and answer;
 * - two questions never share a stem and answer, and a near-paraphrase of an earlier question with
 *   the same answer is dropped;
 * - new wrong options alone never make a new question;
 * - one generator fills at most `maxShare` of the bank.
 * A chapter whose content cannot fill the target gets fewer questions, never repeats.
 */

import { agreeArticles, cap, listJoin } from "./format";
import { createRng, hashString, type Rng } from "./rng";
import type { ChapterSpec, FactRow, GenItem, GeneratedQuestion, Generator } from "./types";

/** Bump when generated content changes, so stored question ids from older banks are ignored. */
export const GENERATOR_VERSION = 2;
/** Most generated questions built for one chapter. */
export const GENERATED_PER_CHAPTER = 1000;
/** Default largest share of a bank that one generator may fill. */
export const DEFAULT_MAX_SHARE = 0.15;

export function normText(text: string): string {
  return optionKey(text).toLowerCase();
}

/**
 * Comparison key for answer options. Unlike normText it keeps letter case, because case can be
 * the whole difference between options (the genotypes TT, Tt and tt). Quote marks are ignored,
 * but the ASCII apostrophe is kept: it is the whole difference between "it's" and "its",
 * "children's" and "childrens", or f'(x) and f(x).
 */
export function optionKey(text: string): string {
  return text
    .replace(/[“”"‘’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set(
  (
    "a an the of to in on at by for with from as is are was were be been being this that these " +
    "those which what who whom whose how why when where does do did following best most likely " +
    "would could should it its their his her they them than then and or not no can will has have " +
    "had one each example describes describe description shows show matches match fits term"
  ).split(" "),
);

/** Content words of a text, used to spot paraphrases. */
export function contentWords(text: string): Set<string> {
  const words = normText(text).match(/[\p{L}\p{N}]+(?:[.,]\d+)*%?/gu) ?? [];
  return new Set(words.filter((w) => !STOPWORDS.has(w)));
}

/** The numbers in a text, sorted: a calculation's inputs in a comparable form. */
export function numberSignature(text: string): string {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
    .map((n) => n.replace(/,/g, ""))
    .sort()
    .join(" ");
}

function overlap(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/**
 * Two stems with the same answer that share at least this share of their content words count as
 * one question asked twice (a paraphrase). Stems with numbers are compared by their numbers instead.
 */
export const PARAPHRASE_OVERLAP = 0.75;

export type RepeatReason = "concept" | "stem" | "paraphrase";

/** Remembers accepted questions and spots a new one that repeats an earlier one. */
export class RepeatGuard {
  private readonly concepts = new Set<string>();
  private readonly stemAnswers = new Set<string>();
  private readonly stems = new Set<string>();
  private readonly wordsByAnswer = new Map<string, Array<ReadonlySet<string>>>();

  /** Why `question` repeats an accepted one, or null when it is new. */
  check(question: string, answer: string, concept?: string): RepeatReason | null {
    if (concept && this.concepts.has(concept)) return "concept";
    const stem = normText(question);
    const answerKey = normText(answer);
    if (this.stemAnswers.has(`${stem}=>${answerKey}`)) return "stem";
    if (!/\d/.test(question)) {
      const words = contentWords(question);
      for (const other of this.wordsByAnswer.get(answerKey) ?? []) {
        if (overlap(words, other) >= PARAPHRASE_OVERLAP) return "paraphrase";
      }
    }
    return null;
  }

  /** True when a question with exactly this wording was accepted (whatever its answer). */
  hasStem(question: string): boolean {
    return this.stems.has(normText(question));
  }

  add(question: string, answer: string, concept?: string): void {
    if (concept) this.concepts.add(concept);
    const stem = normText(question);
    const answerKey = normText(answer);
    this.stems.add(stem);
    this.stemAnswers.add(`${stem}=>${answerKey}`);
    if (!/\d/.test(question)) {
      const list = this.wordsByAnswer.get(answerKey) ?? [];
      list.push(contentWords(question));
      this.wordsByAnswer.set(answerKey, list);
    }
  }
}

function sentence(text: string): string {
  const t = cap(text.trim());
  return /[.?!:]$/.test(t) ? t : `${t}.`;
}

type Fact = {
  id: string;
  term: string;
  def: string;
  examples: string[];
  kind: string;
  person: boolean;
};

function toFacts(rows: readonly FactRow[], chapterId: string): Fact[] {
  return rows.map(([term, def, example, kind], i) => ({
    id: `${chapterId}:f${i + 1}`,
    term: term.trim(),
    def: def.trim(),
    examples: (typeof example === "string" ? [example] : [...(example ?? [])])
      .map((e) => e.trim())
      .filter(Boolean),
    kind: kind ?? "",
    person: kind === "person",
  }));
}

/**
 * Other facts for wrong options: the same kind first (people with people, units with units),
 * topped up with other facts of the chapter when there are not enough of that kind.
 */
function otherFacts(all: readonly Fact[], f: Fact, r: Rng, count: number): Fact[] {
  const rest = all.filter((x) => x.id !== f.id);
  const same = r.shuffle(rest.filter((x) => x.kind === f.kind));
  if (same.length >= count) return same.slice(0, count);
  // Top up with other facts, keeping people out of questions about ideas when possible.
  const different = rest.filter((x) => x.kind !== f.kind);
  const preferred = f.person ? different : different.filter((x) => !x.person);
  const pool = same.length + preferred.length >= count ? preferred : different;
  return [...same, ...r.shuffle(pool)].slice(0, count);
}

/** "Who is this?" needs at least three other people as options. */
function enoughPeople(all: readonly Fact[], f: Fact): boolean {
  return !f.person || all.filter((x) => x.person && x.id !== f.id).length >= 3;
}

function mentions(text: string, term: string): boolean {
  return normText(text).includes(normText(term));
}

function explainFact(f: Fact, example?: string): string {
  const base = `${cap(f.term)}: ${f.def}.`;
  const shown = example ?? f.examples[0];
  return shown ? `${base} Example: ${sentence(shown)}` : base;
}

type RecallForm = "define" | "name" | "match" | "notmatch";
type RecallMaker = (f: Fact, all: readonly Fact[], r: Rng) => GenItem | null;

/** Ways to test whether a student knows what a fact means. A fact gets one of them, never several. */
const RECALL: Record<RecallForm, RecallMaker> = {
  define: (f, all, r) => {
    const o = otherFacts(all, f, r, 3);
    if (o.length < 3) return null;
    return {
      // No "X is …" template: terms can be plural ("white blood cells"), names or phrases.
      q: r.pick([
        `Which of the following best describes ${f.term}?`,
        `Which description fits ${f.term}?`,
      ]),
      a: cap(f.def),
      w: o.map((x) => cap(x.def)),
      why: explainFact(f),
      topics: [f.id],
    };
  },

  name: (f, all, r) => {
    if (mentions(f.def, f.term) || !enoughPeople(all, f)) return null;
    const o = otherFacts(all, f, r, 3);
    if (o.length < 3) return null;
    const d = sentence(f.def);
    return {
      q: f.person
        ? r.pick([`${d} Who is this?`, `Who is described here? ${d}`])
        : r.pick([
            `${d} Which of the following does this describe?`,
            `Which of the following matches this description? ${d}`,
          ]),
      a: cap(f.term),
      w: o.map((x) => cap(x.term)),
      why: explainFact(f),
      topics: [f.id],
    };
  },

  match: (f, all, r) => {
    const o = otherFacts(all, f, r, 6);
    if (o.length < 6) return null;
    const pair = (t: Fact, d: Fact) => `${cap(t.term)} — ${d.def}`;
    return {
      q: r.pick([
        "Which of the following pairs is correctly matched?",
        "Which pairing is correct?",
      ]),
      a: pair(f, f),
      w: [pair(o[0], o[3]), pair(o[1], o[4]), pair(o[2], o[5])],
      why: `${explainFact(f)} The other descriptions belong to ${listJoin([o[3].term, o[4].term, o[5].term])}.`,
      topics: [f.id],
    };
  },

  notmatch: (f, all, r) => {
    const o = otherFacts(all, f, r, 4);
    if (o.length < 4) return null;
    const [g, ...rest] = o;
    return {
      q: r.pick([
        "Which of the following pairs is NOT correctly matched?",
        "Which pairing is wrong?",
      ]),
      a: `${cap(f.term)} — ${g.def}`,
      w: rest.map((x) => `${cap(x.term)} — ${x.def}`),
      why: `That description belongs to ${g.term}, not ${f.term}. ${explainFact(f)} The other three pairs are correct.`,
      topics: [f.id, g.id, ...rest.map((x) => x.id)],
    };
  },
};

/** How often each recall form is chosen for a fact. */
const RECALL_WEIGHTS: ReadonlyArray<readonly [RecallForm, number]> = [
  ["define", 3],
  ["name", 3],
  ["match", 1],
  ["notmatch", 1],
];

/** The recall forms in a random order that favours the heavier ones. */
function recallOrder(r: Rng): RecallForm[] {
  const bag = RECALL_WEIGHTS.flatMap(([form, weight]) => Array<RecallForm>(weight).fill(form));
  const order: RecallForm[] = [];
  for (const form of r.shuffle(bag)) if (!order.includes(form)) order.push(form);
  return order;
}

/** Application question: one situation that shows the fact. */
function exampleItem(f: Fact, example: string, all: readonly Fact[], r: Rng): GenItem | null {
  if (mentions(example, f.term) || !enoughPeople(all, f)) return null;
  const o = otherFacts(all, f, r, 3);
  if (o.length < 3) return null;
  const e = sentence(example);
  return {
    q: f.person
      ? r.pick([`${e} Who is this linked to?`, `Who is linked to the following? ${e}`])
      : r.pick([
          `${e} Which of the following does this example show?`,
          `Which of the following does this situation illustrate? ${e}`,
        ]),
    a: cap(f.term),
    w: o.map((x) => cap(x.term)),
    why: `${e} This is ${f.person ? "linked to" : "an example of"} ${f.term}: ${f.def}.`,
    topics: [f.id],
  };
}

type Cleaned = {
  q: string;
  a: string;
  w: string[];
  why: string;
  topics: string[];
  concept?: string;
};

function clean(item: GenItem): Cleaned | null {
  const q = agreeArticles(item.q.trim());
  const a = agreeArticles(item.a.trim());
  const why = agreeArticles(item.why.trim());
  if (!q || !a || !why) return null;
  const used = new Set([optionKey(a)]);
  const w: string[] = [];
  for (const raw of item.w) {
    const t = agreeArticles(raw.trim());
    const key = optionKey(t);
    if (!t || used.has(key)) continue;
    used.add(key);
    w.push(t);
    if (w.length === 3) break;
  }
  if (w.length < 3) return null;
  return { q, a, w, why, topics: [...(item.topics ?? [])], concept: item.concept };
}

/** What a generator's question tests, when the generator does not say. */
function defaultConcept(g: Generator, q: string, a: string): string {
  return /\d/.test(q)
    ? `${g.id}|${numberSignature(q)}|${normText(a)}`
    : `${g.id}|${normText(q)}|${normText(a)}`;
}

export type SourceStats = {
  made: number;
  invalid: number;
  duplicate: number;
  /** Repeats spotted by kind (same concept, same stem and answer, or paraphrase). */
  repeats?: Partial<Record<RepeatReason, number>>;
  /** True when the generator reached its share cap rather than running out of new questions. */
  capped?: boolean;
};
export type BuildStats = { attempts: number; sources: Record<string, SourceStats> };

export type BuildOptions = {
  target?: number;
  /** Hand-written questions of the chapter: never repeated, reworded or re-asked. */
  avoid?: ReadonlyArray<{ question: string; answer: string }>;
  /** Stems already used elsewhere; never repeated. */
  skipStems?: Iterable<string>;
  /** Pass an object to collect per-source counts (tests and tooling). */
  stats?: BuildStats;
};

/** Consecutive repeats or invalid items after which a generator counts as used up. */
const MISS_LIMIT = 80;

/** Build a chapter's generated questions. Deterministic: same inputs, same questions, same order. */
export function buildChapterQuestions(
  courseId: string,
  chapterId: string,
  spec: ChapterSpec,
  options: BuildOptions = {},
): GeneratedQuestion[] {
  const target = options.target ?? GENERATED_PER_CHAPTER;
  const r = createRng(hashString(`${courseId}:${chapterId}:v${GENERATOR_VERSION}`));
  const facts = toFacts(spec.facts ?? [], chapterId);
  const gens = spec.gens ?? [];
  const maxShare = Math.min(1, Math.max(0.01, spec.maxShare ?? DEFAULT_MAX_SHARE));
  const perGenCap = Math.max(20, Math.ceil(target * maxShare));

  const guard = new RepeatGuard();
  const blockedStems = new Set<string>();
  for (const stem of options.skipStems ?? []) blockedStems.add(normText(stem));
  for (const h of options.avoid ?? []) {
    blockedStems.add(normText(h.question));
    guard.add(h.question, h.answer);
  }

  const stats = options.stats;
  const tally = (source: string, field: "made" | "invalid" | "duplicate") => {
    if (!stats) return;
    const entry = (stats.sources[source] ??= { made: 0, invalid: 0, duplicate: 0 });
    entry[field] += 1;
  };
  const tallyRepeat = (source: string, reason: RepeatReason) => {
    if (!stats) return;
    const entry = (stats.sources[source] ??= { made: 0, invalid: 0, duplicate: 0 });
    entry.duplicate += 1;
    entry.repeats ??= {};
    entry.repeats[reason] = (entry.repeats[reason] ?? 0) + 1;
  };

  const out: GeneratedQuestion[] = [];
  /** Accept a cleaned item when it is new; returns why it was refused otherwise. */
  const accept = (
    cleaned: Cleaned,
    concept: string,
    meta: { group: string; source: "fact" | "calc"; form: string },
  ): RepeatReason | "blocked" | null => {
    if (blockedStems.has(normText(cleaned.q))) return "blocked";
    const reason = guard.check(cleaned.q, cleaned.a, concept);
    if (reason) return reason;
    guard.add(cleaned.q, cleaned.a, concept);
    const optionsOrder = r.shuffle([cleaned.a, ...cleaned.w]);
    out.push({
      id: `${courseId}-${chapterId}-g${out.length + 1}`,
      question: cleaned.q,
      options: optionsOrder,
      correctIndex: optionsOrder.indexOf(cleaned.a),
      explanation: cleaned.why,
      topics: cleaned.topics,
      group: meta.group,
      source: meta.source,
      concept,
      form: meta.form,
    });
    return null;
  };

  // Fact slots: one recall question per fact, plus one application question per example.
  type Slot = { fact: Fact; example: number | null };
  const slots: Slot[] = [];
  if (facts.length >= 4) {
    for (const f of facts) {
      slots.push({ fact: f, example: null });
      f.examples.forEach((_, i) => slots.push({ fact: f, example: i }));
    }
  }
  const slotQueue = r.shuffle(slots);
  let slotIndex = 0;

  /** Fill the next fact slot that yields a new question; false when no slot is left. */
  const nextFact = (): boolean => {
    while (slotIndex < slotQueue.length) {
      const { fact, example } = slotQueue[slotIndex];
      slotIndex += 1;
      if (example !== null) {
        const item = exampleItem(fact, fact.examples[example], facts, r);
        const cleaned = item ? clean(item) : null;
        if (!cleaned) {
          tally("example", "invalid");
          continue;
        }
        const refused = accept(cleaned, `example:${fact.id}:${example}`, {
          group: fact.id,
          source: "fact",
          form: "example",
        });
        if (refused) {
          tallyRepeat("example", refused === "blocked" ? "stem" : refused);
          continue;
        }
        tally("example", "made");
        return true;
      }
      for (const form of recallOrder(r)) {
        const item = RECALL[form](fact, facts, r);
        const cleaned = item ? clean(item) : null;
        if (!cleaned) {
          tally(form, "invalid");
          continue;
        }
        const refused = accept(cleaned, `recall:${fact.id}`, {
          group: fact.id,
          source: "fact",
          form: "recall",
        });
        if (refused) {
          tallyRepeat(form, refused === "blocked" ? "stem" : refused);
          continue;
        }
        tally(form, "made");
        return true;
      }
    }
    return false;
  };

  type GenState = { g: Generator; made: number; misses: number; done: boolean };
  const genStates: GenState[] = gens.map((g) => ({ g, made: 0, misses: 0, done: false }));
  let genCursor = 0;
  let attempts = 0;
  const maxAttempts = target * 60;

  /** One attempt at the next generator that is not used up; false when all are used up. */
  const nextGen = (): boolean | "miss" => {
    const live = genStates.filter((s) => !s.done);
    if (live.length === 0) return false;
    const s = live[genCursor % live.length];
    genCursor += 1;
    attempts += 1;
    const item = s.g.make(r);
    const cleaned = item ? clean(item) : null;
    if (!cleaned) {
      tally(s.g.id, "invalid");
      s.misses += 1;
    } else {
      const concept = cleaned.concept ?? defaultConcept(s.g, cleaned.q, cleaned.a);
      const refused = accept(cleaned, concept, { group: s.g.id, source: "calc", form: s.g.id });
      if (refused) {
        tallyRepeat(s.g.id, refused === "blocked" ? "stem" : refused);
        s.misses += 1;
      } else {
        tally(s.g.id, "made");
        s.made += 1;
        s.misses = 0;
        if (s.made >= perGenCap) {
          s.done = true;
          if (stats)
            (stats.sources[s.g.id] ??= { made: 0, invalid: 0, duplicate: 0 }).capped = true;
        }
        return true;
      }
    }
    if (s.misses >= MISS_LIMIT) s.done = true;
    return "miss";
  };

  const genShare =
    gens.length === 0 ? 0 : slots.length === 0 ? 1 : Math.min(1, Math.max(0, spec.genShare ?? 0.5));
  let genCredit = 0;
  let factsLeft = slotQueue.length > 0;

  while (out.length < target && attempts < maxAttempts) {
    const gensLeft = genStates.some((s) => !s.done);
    if (!gensLeft && !factsLeft) break;
    genCredit += genShare;
    const useGen = gensLeft && (!factsLeft || genCredit >= 1);
    if (useGen) {
      if (genCredit >= 1) genCredit -= 1;
      // Keep trying generators until one question is accepted or all are used up.
      let result = nextGen();
      while (result === "miss" && attempts < maxAttempts) result = nextGen();
    } else {
      attempts += 1;
      factsLeft = nextFact();
    }
  }

  if (stats) stats.attempts += attempts;
  return out;
}
