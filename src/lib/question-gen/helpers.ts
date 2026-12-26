/** Building blocks for chapter generators: numeric answers, look-up pairs and groups. */

import { cap, frac, listJoin, num } from "./format";
import type { Rng } from "./rng";
import type { FactRow, GenItem, Generator } from "./types";

/**
 * Look up a fact's definition by its term, to explain the label in a classification question:
 * `${label}${define(label)}` gives "hyperbole: deliberate exaggeration…", or just the label
 * when no fact has that term.
 */
export function definer(...lists: ReadonlyArray<readonly FactRow[]>): (term: string) => string {
  const map = new Map<string, string>();
  for (const list of lists) for (const [term, def] of list) map.set(term, def);
  return (term) => {
    const def = map.get(term);
    return def ? `: ${def}` : "";
  };
}

type NumItemInput = {
  q: string;
  ans: number;
  /** Values students get from common mistakes. Extra plausible values are added automatically. */
  wrong: readonly number[];
  unit?: string;
  /** Significant figures for the displayed values (default 3). */
  sig?: number;
  format?: (x: number) => string;
  why: string;
  topics?: readonly string[];
};

/** A question whose answer is a number; distractors come from typical mistakes, then near misses. */
export function numItem(input: NumItemInput): GenItem {
  const show = input.format ?? ((x: number) => num(x, input.sig ?? 3));
  const unit = input.unit ? ` ${input.unit}` : "";
  const text = (x: number) => `${show(x)}${unit}`;
  const answer = text(input.ans);
  const fallback =
    input.ans === 0
      ? [1, -1, 2, -2, 0.5]
      : [2, 0.5, 10, 0.1, 1.5, 0.75, 4, 0.25, 3].map((k) => input.ans * k);
  const wrong = [...input.wrong, ...fallback]
    .filter((x) => Number.isFinite(x))
    .map(text)
    .filter((t) => t !== answer);
  return { q: input.q, a: answer, w: wrong, why: input.why, topics: input.topics };
}

type FracItemInput = {
  q: string;
  /** Answer as numerator and denominator; shown reduced ("3/8", "−2", "5"). */
  ans: readonly [number, number];
  /** Fractions students get from common mistakes. Extra near misses are added automatically. */
  wrong: ReadonlyArray<readonly [number, number]>;
  /** Text around the fraction, e.g. (f) => `${f} m`. */
  wrap?: (fraction: string) => string;
  why: string;
  topics?: readonly string[];
};

/** A question whose answer is an exact fraction. */
export function fracItem(input: FracItemInput): GenItem {
  const wrap = input.wrap ?? ((f: string) => f);
  const [n, d] = input.ans;
  const text = ([a, b]: readonly [number, number]) => wrap(frac(a, b));
  const answer = text(input.ans);
  const fallback: Array<readonly [number, number]> = [
    [d, n],
    [n + 1, d],
    [n - 1, d],
    [n, d + 1],
    [2 * n, d],
    [n, 2 * d],
    [-n, d],
  ];
  const wrong = [...input.wrong, ...fallback]
    .filter(([a, b]) => b !== 0 && Number.isFinite(a) && Number.isFinite(b))
    .map(text)
    .filter((t) => t !== answer);
  return { q: input.q, a: answer, w: wrong, why: input.why, topics: input.topics };
}

/** A question whose options are ready-made text. */
export function textItem(
  q: string,
  a: string,
  w: readonly string[],
  why: string,
  topics?: readonly string[],
): GenItem {
  return { q, a, w, why, topics };
}

/** Pick three different items from `pool` that are not `exclude`. */
export function pickOthers<T>(r: Rng, pool: readonly T[], exclude: T, count = 3): T[] {
  return r.sample(
    pool.filter((x) => x !== exclude),
    count,
  );
}

type PairOptions = {
  /** Stem asking for the answer of a prompt. */
  ask: (prompt: string) => string;
  explain: (prompt: string, answer: string) => string;
  /** Optional reverse stem asking for the prompt of an answer. */
  askReverse?: (answer: string) => string;
  /** Capitalise the option texts (for prose options; never for formulas such as "sin x"). */
  capitalize?: boolean;
};

/**
 * Look-up pairs such as abbreviation → meaning. Wrong options are other pairs' answers, so
 * every pair in a list must have a clearly different answer.
 */
export function pairGen(
  id: string,
  pairs: ReadonlyArray<readonly [string, string]>,
  options: PairOptions,
): Generator {
  return {
    id,
    make: (r) => {
      const index = r.int(0, pairs.length - 1);
      const [prompt, answer] = pairs[index];
      const others = r.sample(
        pairs.filter((_, i) => i !== index),
        3,
      );
      if (others.length < 3) return null;
      const show = options.capitalize ? cap : (text: string) => text;
      const why = options.explain(prompt, answer);
      // Asked one way or the other, a pair is one question.
      const concept = `pair:${id}:${prompt}`;
      if (options.askReverse && r.next() < 0.4) {
        return {
          q: options.askReverse(answer),
          a: show(prompt),
          w: others.map(([p]) => show(p)),
          why,
          topics: [`${id}:${prompt}`],
          concept,
        };
      }
      return {
        q: options.ask(prompt),
        a: show(answer),
        w: others.map(([, a]) => show(a)),
        why,
        topics: [`${id}:${prompt}`],
        concept,
      };
    },
  };
}

type GroupOptions = {
  /** "Which of the following is a {label}?" */
  ask: (label: string) => string;
  /** "Which of the following is NOT a {label}?" */
  askNot?: (label: string) => string;
  explain?: (item: string, label: string) => string;
  /** Sentence about the three group members in a NOT question (default: "A, B and C are each {label}"). */
  explainMembers?: (items: readonly string[], label: string) => string;
  /** Capitalise the option texts (for prose options; never for formulas). */
  capitalize?: boolean;
};

/** Classification: groups of items with a label each; every item must belong to exactly one group. */
export function groupGen(
  id: string,
  groups: Readonly<Record<string, readonly string[]>>,
  options: GroupOptions,
): Generator {
  const labels = Object.keys(groups);
  const describe = options.explain ?? ((item: string, label: string) => `${item}: ${label}`);
  const show = options.capitalize ? cap : (text: string) => text;
  return {
    id,
    make: (r) => {
      const label = r.pick(labels);
      const members = groups[label];
      const outside = labels
        .filter((l) => l !== label)
        .flatMap((l) => groups[l].map((item) => [item, l] as const));
      if (options.askNot && members.length >= 3 && outside.length > 0 && r.next() < 0.4) {
        const [odd, oddLabel] = r.pick(outside);
        const inside = r.sample(members, 3);
        const membersLine = options.explainMembers
          ? options.explainMembers(inside, label)
          : `${listJoin(inside)} are each ${label}`;
        return {
          q: options.askNot(label),
          a: show(odd),
          w: inside.map(show),
          why: `${cap(describe(odd, oddLabel))}. ${cap(membersLine)}.`,
          topics: [`${id}:${label}`],
          // "Which is NOT a {label}?" and "Which is a {oddLabel}?" both test where `odd` belongs.
          concept: classConcept(odd),
        };
      }
      const correct = r.pick(members);
      const wrong = r.sample(outside, 3);
      if (wrong.length < 3) return null;
      return {
        q: options.ask(label),
        a: show(correct),
        w: wrong.map(([item]) => show(item)),
        why: `${cap(describe(correct, label))}. The others: ${wrong.map(([item, l]) => describe(item, l)).join("; ")}.`,
        topics: [`${id}:${label}`],
        concept: classConcept(correct),
      };
    },
  };
}

type LabelOptions = {
  /** Stem asking which label one item has, e.g. "Which fallacy does this argument commit? …" */
  ask: (item: string) => string;
  explain?: (item: string, label: string) => string;
  /**
   * What a label means, added to the explanation ("This illustrates denial: refusing to accept a
   * painful reality."), so it says why rather than only naming the answer.
   */
  define?: (label: string) => string | undefined;
  /** Capitalise the label options (for prose; never for formulas). */
  capitalize?: boolean;
};

/**
 * The reverse of groupGen: show one item and ask for its label. Wrong options are other labels,
 * so there must be four or more labels and every item must fit exactly one of them.
 */
export function labelGen(
  id: string,
  groups: Readonly<Record<string, readonly string[]>>,
  options: LabelOptions,
): Generator {
  const labels = Object.keys(groups);
  const items = labels.flatMap((label) => groups[label].map((item) => [item, label] as const));
  const describe = options.explain ?? ((item: string, label: string) => `${item}: ${label}`);
  const show = options.capitalize ? cap : (text: string) => text;
  return {
    id,
    make: (r) => {
      const [item, label] = r.pick(items);
      const others = r.sample(
        labels.filter((l) => l !== label),
        3,
      );
      if (others.length < 3) return null;
      const said = cap(describe(item, label));
      const meaning = said.includes(":") ? undefined : options.define?.(label);
      return {
        q: options.ask(item),
        a: show(label),
        w: others.map(show),
        why: meaning ? `${said}: ${meaning}.` : `${said}.`,
        topics: [`${id}:${label}`],
        concept: classConcept(item),
      };
    },
  };
}

/**
 * Concept of a classification question: where one item belongs. Shared by groupGen and labelGen,
 * so the same item is not asked about once in each direction.
 */
export function classConcept(item: string): string {
  return `class:${item.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

/** Short alias used by course files to declare a generator. */
export function gen(id: string, make: Generator["make"]): Generator {
  return { id, make };
}
