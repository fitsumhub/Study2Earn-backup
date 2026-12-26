import { useSyncExternalStore } from "react";

import {
  bumpMistake,
  clearResolvedMistakes,
  MISTAKES_KEY,
  readMistakes,
  resolveMistake,
  subscribeMistakes,
  type MistakeEntry,
} from "@/lib/mistake-store";
import { historySnapshot } from "@/lib/user-scope";

const getSnapshot = historySnapshot(MISTAKES_KEY, readMistakes);

const EMPTY: MistakeEntry[] = [];

function getServerSnapshot() {
  return EMPTY;
}

export function useMistakes() {
  const mistakes = useSyncExternalStore(subscribeMistakes, getSnapshot, getServerSnapshot);
  const unresolved = mistakes.filter((m) => !m.resolved);

  return {
    mistakes,
    unresolved,
    unresolvedCount: unresolved.length,
    resolvedCount: mistakes.length - unresolved.length,
    resolveMistake,
    bumpMistake,
    clearResolvedMistakes,
  };
}
