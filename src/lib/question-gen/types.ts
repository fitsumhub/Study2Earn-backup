import type { MCQuestion } from "@/lib/exam-data";

import type { Rng } from "./rng";

/** One generated multiple-choice item before its options are shuffled. */
export type GenItem = {
  /** Question stem. */
  q: string;
  /** Correct option text. */
  a: string;
  /** Wrong options: at least three distinct values different from the answer (extras are ignored). */
  w: readonly string[];
  /** Explanation shown after the exam. */
  why: string;
  /** Facts this item reveals. Two items sharing a topic are never put in the same exam if avoidable. */
  topics?: readonly string[];
  /**
   * What this item tests. Two items with the same concept are the same question however they are
   * worded, so a bank keeps only one of them. Defaults to the generator plus the numbers in the stem
   * and the answer (a calculation with new numbers is a new question).
   */
  concept?: string;
};

/** A calculation or rule-based question maker. Return null when the random values don't work out. */
export type Generator = {
  id: string;
  make: (r: Rng) => GenItem | null;
};

/**
 * [term, description, example?, kind?]
 * - term: written as it should appear mid-sentence ("skimming", "Lake Tana", "Ivan Pavlov").
 * - description: a phrase without a final full stop, starting in lower case unless it starts with a name.
 * - example: a full sentence describing a situation that shows the term (optional). Give a list for
 *   several different situations: each one becomes its own application question.
 * - kind: facts of the same kind are used as each other's wrong options first (units with
 *   units, rivers with rivers). "person" also makes stems ask "Who is this?".
 */
export type FactRow = readonly [
  term: string,
  def: string,
  example?: string | readonly string[],
  kind?: string,
];

export type ChapterSpec = {
  facts?: readonly FactRow[];
  gens?: readonly Generator[];
  /** Share of calculation questions when a chapter has both facts and generators (0–1). Default 0.5. */
  genShare?: number;
  /**
   * Largest share of the bank one generator may fill (0–1). Default 0.15, so a pool is never mostly
   * one kind of calculation with new numbers.
   */
  maxShare?: number;
};

export type CourseSpec = Readonly<Record<string, ChapterSpec>>;

export type GeneratedQuestion = MCQuestion & {
  /** Hard topics: facts revealed by this question; an exam avoids repeating them. */
  topics: string[];
  /** Soft group (fact or calculation type); an exam spreads across groups first. */
  group: string;
  source: "fact" | "calc";
  /** What the question tests; unique within a chapter bank (see GenItem.concept). */
  concept: string;
  /** How a fact is asked ("recall" or "example"), or the generator id for calculations. */
  form: string;
};
