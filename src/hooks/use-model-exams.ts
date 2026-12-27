import { useCallback, useEffect, useState } from "react";

import { MODEL_EXAMS_KEY, modelExamsConfig, type ModelExamsConfig } from "@/lib/model-exams";

const EVENT = "model-exams-change";

const read = () => {
  try {
    return modelExamsConfig(JSON.parse(localStorage.getItem(MODEL_EXAMS_KEY) ?? "{}"));
  } catch {
    return modelExamsConfig(undefined);
  }
};

/**
 * Model-exam settings. Students get the published copy; an admin's changes are a draft in this
 * browser until "Save changes".
 */
export function useModelExams() {
  const [config, setConfig] = useState<ModelExamsConfig>(() => modelExamsConfig(undefined));

  useEffect(() => {
    const sync = () => setConfig(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const save = useCallback((next: ModelExamsConfig) => {
    localStorage.setItem(MODEL_EXAMS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { config, save };
}
