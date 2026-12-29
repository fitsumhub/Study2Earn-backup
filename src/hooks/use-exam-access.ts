/**
 * What the browser may show for each mock exam, as the server decided it. The browser never
 * decides publish state on its own: while the status is loading a chapter is "loading", and if it
 * could not be loaded every chapter is "unavailable" (never live, never payable).
 */
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { unwrap } from "@/lib/api/client";
import { examAccessFn, examPassStatsFn } from "@/lib/api/money.functions";
import { clientAccess, clientXp, type ExamAccessPayload } from "@/lib/exam-access";

export type ChapterAccess = "live" | "draft" | "unavailable" | "loading";

export function useExamAccess() {
  const query = useQuery({
    queryKey: ["exams", "access"],
    queryFn: () => unwrap(examAccessFn()),
    staleTime: 60_000,
    retry: 1,
  });
  const payload: ExamAccessPayload | null = query.data ?? null;
  const loading = query.isPending;
  const accessOf = useCallback(
    (courseId: string, chapterId: string): ChapterAccess => {
      if (loading) return "loading";
      return clientAccess(payload, `${courseId}:${chapterId}`);
    },
    [loading, payload],
  );
  /** The most XP a first pass can pay: 0 for practice, and until the server has answered. */
  const xpOf = useCallback(
    (courseId: string, chapterId: string): number => clientXp(payload, `${courseId}:${chapterId}`),
    [payload],
  );
  return {
    loading,
    xpOf,
    /** Drafts may be practised (flag off). When false, a draft is shown but cannot be opened. */
    draftPractice: payload?.draftPractice ?? false,
    /** True when the publish status could not be loaded: nothing may be started. */
    unavailable: !loading && (!payload || payload.state !== "ok"),
    accessOf,
  };
}

/** "Is this chapter live right now?" False until the server has answered. */
export function useIsLiveExam(): (courseId: string, chapterId: string) => boolean {
  const { accessOf } = useExamAccess();
  return useCallback(
    (courseId: string, chapterId: string) => accessOf(courseId, chapterId) === "live",
    [accessOf],
  );
}

export type PassStat = { students: number; passRate: number | null };
export type PassStats = {
  minStudents: number;
  courses: Record<string, PassStat>;
  chapters: Record<string, PassStat>;
};

/** Real pass rates. A rate is null until enough different students have graded the exam. */
export function useExamPassStats() {
  const query = useQuery({
    queryKey: ["exams", "pass-stats"],
    queryFn: () => unwrap(examPassStatsFn()),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return useMemo(
    () => ({
      loading: query.isPending,
      stats: (query.data ?? null) as PassStats | null,
    }),
    [query.isPending, query.data],
  );
}
