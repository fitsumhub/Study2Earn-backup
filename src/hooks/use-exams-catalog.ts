import { useEffect, useMemo, useState } from "react";

import { subscribeAdminData } from "@/lib/admin-store";
import type { AdminExam } from "@/lib/admin-types";
import { examCourses as baseCourses, type ExamChapter, type ExamCourse } from "@/lib/exam-data";
import { readPublicSlice } from "@/lib/publish-client";
import { useExamAccess, useExamPassStats, type ChapterAccess } from "@/hooks/use-exam-access";

/** A chapter as students see it: what the server decided for it right now. */
/** `xp`: the most a first pass pays right now, as the server says. 0 = practice. */
export type CatalogChapter = ExamChapter & { access: ChapterAccess; xp?: number };

/** "loading" until the server has answered; "unavailable" when it could not say what is live. */
export type CatalogState = "loading" | "ready" | "unavailable";

export interface EnrichedExamCourse extends Omit<ExamCourse, "chapters"> {
  /** Live chapters only, in catalog order. Only these are counted, pay XP and get Take Exam. */
  chapters: CatalogChapter[];
  /**
   * Live chapters and drafts, in catalog order. A draft is practice only when draftPractice is on;
   * otherwise it is shown as not open yet. Empty while the catalog is loading or unavailable.
   */
  shownChapters: CatalogChapter[];
  badge?: string;
  /** Real pass rate. Undefined (hidden) until enough different students have graded it. */
  passRate?: number;
  /** Live chapters. */
  totalChapters: number;
  /** Live chapters. Zero means "Coming soon", with no Take Exam button. */
  publishedChapters: number;
  /** The most the course can pay now: each live chapter once, at the shared maximum. */
  maxXp: number;
  catalogState: CatalogState;
}

/**
 * The student catalog. Counts, XP promises and pass rates come from live chapters only, as the
 * server published them. Nothing is read from the browser's admin store.
 */
export function useExamsCatalog() {
  const access = useExamAccess();
  const { accessOf, xpOf } = access;
  const { stats } = useExamPassStats();
  // Published exam titles and settings (never the draft content, never answers).
  const [adminExams, setAdminExams] = useState<AdminExam[]>([]);

  useEffect(() => {
    const sync = () => {
      try {
        setAdminExams(readPublicSlice<AdminExam[]>("admin.exams") ?? []);
      } catch (err) {
        console.error("Failed to sync published exams", err);
      }
    };
    sync();
    return subscribeAdminData(sync);
  }, []);

  const catalogState: CatalogState = access.loading
    ? "loading"
    : access.unavailable
      ? "unavailable"
      : "ready";
  const ready = catalogState === "ready";

  const courses = useMemo<EnrichedExamCourse[]>(() => {
    const examsByCourse = new Map<string, AdminExam[]>();
    for (const exam of adminExams) {
      const cid = exam.courseId || "other";
      const list = examsByCourse.get(cid) ?? [];
      list.push(exam);
      examsByCourse.set(cid, list);
    }

    const result: EnrichedExamCourse[] = [];
    const processedCourseIds = new Set<string>();

    for (const base of baseCourses) {
      processedCourseIds.add(base.id);
      const published = (examsByCourse.get(base.id) ?? []).filter(
        (e) => e.published && !e.archived,
      );
      const titleByChapter = new Map(published.map((e) => [e.chapterId, e]));

      const all: CatalogChapter[] = base.chapters.map((ch) => {
        const override = titleByChapter.get(ch.id);
        const merged: ExamChapter = override
          ? {
              ...ch,
              title: override.chapterTitle?.trim() || ch.title,
              questionCount: override.questions > 0 ? override.questions : ch.questionCount,
              minutes: override.duration > 0 ? override.duration : ch.minutes,
            }
          : ch;
        return { ...merged, access: accessOf(base.id, ch.id), xp: xpOf(base.id, ch.id) };
      });
      const live = all.filter((ch) => ch.access === "live");
      const shown = all.filter((ch) => ch.access === "live" || ch.access === "draft");

      result.push({
        ...base,
        chapters: ready ? live : [],
        shownChapters: ready ? shown : [],
        badge: published.find((e) => e.badge?.trim())?.badge?.trim(),
        level: base.level ?? "freshman",
        totalChapters: ready ? live.length : 0,
        publishedChapters: ready ? live.length : 0,
        maxXp: ready ? live.reduce((sum, ch) => sum + (ch.xp ?? 0), 0) : 0,
        passRate: ready ? (stats?.courses[base.id]?.passRate ?? undefined) : undefined,
        catalogState,
      });
    }

    // Courses the admin created outside the built-in catalog: listed only when published, and only
    // once the server has said what is live (never while loading or unavailable).
    if (ready) {
      for (const [courseId, exams] of examsByCourse.entries()) {
        if (processedCourseIds.has(courseId) || exams.length === 0) continue;
        const visible = exams.filter((e) => e.published && !e.archived);
        if (visible.length === 0) continue;
        const first = visible[0];
        const chapters: CatalogChapter[] = visible.map((e) => ({
          id: e.chapterId || e.id,
          title: e.chapterTitle || e.title,
          questionCount: e.questions > 0 ? e.questions : undefined,
          minutes: e.duration > 0 ? e.duration : undefined,
          access: "live" as const,
          xp: xpOf(courseId, e.chapterId || e.id),
        }));

        result.push({
          id: courseId,
          name: first.title.split(" — ")[0] || first.title,
          short: courseId.toUpperCase(),
          category: (first.subject as "Natural Science" | "Social Science" | "Common") || "Common",
          level: courseId.startsWith("exit-") ? "exit" : "freshman",
          durationMinutes: first.duration || 25,
          questionsPerExam: first.questions || 10,
          badge: first.badge?.trim() || undefined,
          chapters,
          shownChapters: chapters,
          totalChapters: chapters.length,
          publishedChapters: chapters.length,
          maxXp: chapters.reduce((sum, ch) => sum + (ch.xp ?? 0), 0),
          passRate: undefined,
          catalogState,
        });
      }
    }

    return result;
  }, [adminExams, accessOf, xpOf, catalogState, ready, stats]);

  const totalAvailableXp = useMemo(() => courses.reduce((sum, c) => sum + c.maxXp, 0), [courses]);

  return {
    courses,
    adminExams,
    totalAvailableXp,
    catalogState,
    /** Drafts may be practised right now (flag off). */
    draftPractice: access.draftPractice,
  };
}
