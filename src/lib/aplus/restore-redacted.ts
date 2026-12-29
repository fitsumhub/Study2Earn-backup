/**
 * The server hides fill-in-the-blank answers before a study set reaches the browser. The browser
 * later saves its whole copy back, so without this step the hidden copy would erase the stored
 * answers. Items marked `redacted` get their hidden fields back from the stored version.
 */
type Item = Record<string, unknown>;

const isItem = (v: unknown): v is Item => !!v && typeof v === "object" && !Array.isArray(v);

function restoreItems(incoming: unknown[], stored: unknown, hidden: readonly string[]): unknown[] {
  const byId = new Map<string, Item>();
  for (const item of Array.isArray(stored) ? stored : []) {
    if (isItem(item) && typeof item.id === "string") byId.set(item.id, item);
  }
  return incoming.map((item) => {
    if (!isItem(item) || item.redacted !== true) return item;
    const original = byId.get(String(item.id ?? ""));
    // The stored copy may itself have lost its answers: there is nothing to restore then.
    if (!original || original.redacted === true) return item;
    const restored: Item = { ...item };
    delete restored.redacted;
    for (const key of hidden) {
      if (original[key] !== undefined) restored[key] = original[key];
    }
    return restored;
  });
}

export function restoreRedactedStudySetData<T>(incoming: T, stored: unknown): T {
  if (!isItem(incoming) || !Array.isArray(incoming.fillBlanks)) return incoming;
  return {
    ...incoming,
    fillBlanks: restoreItems(incoming.fillBlanks, isItem(stored) ? stored.fillBlanks : null, [
      "sentenceWithBlank",
      "blankAnswer",
      "acceptedAlternatives",
      "explanation",
      "hint",
    ]),
  };
}

export function restoreRedactedAplusExam<T>(incoming: T, stored: unknown): T {
  if (!isItem(incoming) || !Array.isArray(incoming.questions)) return incoming;
  return {
    ...incoming,
    questions: restoreItems(incoming.questions, isItem(stored) ? stored.questions : null, [
      "question",
      "answer",
      "acceptable",
      "explanation",
      "hint",
    ]),
  };
}
