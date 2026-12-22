/** Choosing one exam paper from a chapter's question pool. */

import { createRng } from "./rng";

type PoolQuestion = {
  id: string;
  options: string[];
  correctIndex: number;
  /** Facts revealed by the question (generated questions only). */
  topics?: string[];
  /** Fact or calculation type (generated questions only). */
  group?: string;
};

/**
 * Pick `count` questions for one attempt, then shuffle each question's options.
 *
 * Order of preference: questions not seen before (`seenIds`), questions whose facts are not
 * already on the paper (so one question never gives away another's answer), and a spread
 * across calculation types. Falls back gracefully when the pool is small.
 */
export function pickExamQuestions<T extends PoolQuestion>(
  pool: readonly T[],
  count: number,
  seed: number,
  seenIds: ReadonlySet<string> = new Set(),
): T[] {
  const r = createRng(Math.abs(Math.floor(seed)) || 1);
  const shuffled = r.shuffle(pool);
  const fresh = shuffled.filter((q) => !seenIds.has(q.id));
  const ordered =
    fresh.length >= count ? fresh : [...fresh, ...shuffled.filter((q) => seenIds.has(q.id))];

  const picked: T[] = [];
  const pickedIds = new Set<string>();
  const usedTopics = new Set<string>();
  const usedGroups = new Set<string>();
  const topicsOf = (q: T) => q.topics ?? [];

  const take = (q: T) => {
    picked.push(q);
    pickedIds.add(q.id);
    for (const t of topicsOf(q)) usedTopics.add(t);
    if (q.group) usedGroups.add(q.group);
  };

  // Pass 1: new facts and new calculation types. Pass 2: new facts. Pass 3: anything left.
  const passes: Array<(q: T) => boolean> = [
    (q) => !topicsOf(q).some((t) => usedTopics.has(t)) && !(q.group && usedGroups.has(q.group)),
    (q) => !topicsOf(q).some((t) => usedTopics.has(t)),
    () => true,
  ];
  for (const accept of passes) {
    for (const q of ordered) {
      if (picked.length >= count) break;
      if (pickedIds.has(q.id) || !accept(q)) continue;
      take(q);
    }
  }

  return picked.map((q, i) => shuffleOptions(q, seed + (i + 1) * 997));
}

/** Same question with its options in a new order; the correct answer moves with them. */
export function shuffleOptions<T extends PoolQuestion>(q: T, seed: number): T {
  const r = createRng(Math.abs(Math.floor(seed)) || 1);
  const order = r.shuffle(q.options.map((_, i) => i));
  return {
    ...q,
    options: order.map((i) => q.options[i]),
    correctIndex: order.indexOf(q.correctIndex),
  };
}
