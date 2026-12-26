import { useEffect, useState } from "react";

import {
  DEFAULT_PAST_EXAM_CONTROL,
  readPastExamControl,
  readPastExams,
  subscribePastExams,
  type PastExam,
  type PastExamControl,
} from "@/lib/past-exam-store";

export function usePastExams(): { exams: PastExam[]; loaded: boolean } {
  const [state, setState] = useState<{ exams: PastExam[]; loaded: boolean }>({
    exams: [],
    loaded: false,
  });
  useEffect(() => {
    const refresh = () => setState({ exams: readPastExams(), loaded: true });
    refresh();
    return subscribePastExams(refresh);
  }, []);
  return state;
}

export function usePastExamControl(): { control: PastExamControl; loaded: boolean } {
  const [state, setState] = useState<{ control: PastExamControl; loaded: boolean }>({
    control: DEFAULT_PAST_EXAM_CONTROL,
    loaded: false,
  });
  useEffect(() => {
    const refresh = () => setState({ control: readPastExamControl(), loaded: true });
    refresh();
    return subscribePastExams(refresh);
  }, []);
  return state;
}
