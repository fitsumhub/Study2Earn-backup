import { useEffect, useSyncExternalStore } from "react";

import { ensureExamHistoryLoaded } from "@/hooks/use-exam-progress";
import {
  bumpMistake,
  clearResolvedMistakes,
  readMistakes,
  resolveMistake,
  subscribeMistakes,
  type MistakeEntry,
} from "@/lib/mistake-store";

const EMPTY: MistakeEntry[] = [];

function getServerSnapshot() {
  return EMPTY;
}

export function useMistakes() {
  useEffect(() => {
    ensureExamHistoryLoaded();
  }, []);

  const mistakes = useSyncExternalStore(subscribeMistakes, readMistakes, getServerSnapshot);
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
