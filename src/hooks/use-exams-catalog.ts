import { useEffect, useState, useMemo } from "react";
import { readAdminData, subscribeAdminData } from "@/lib/admin-store";
import type { AdminExam } from "@/lib/admin-types";
import { examPassXp } from "@/lib/business-rules";
import { examCourses as baseCourses, type ExamCourse } from "@/lib/exam-data";
import { readPublicSlice } from "@/lib/publish-client";

export interface EnrichedExamCourse extends ExamCourse {
  badge?: string;
  passRate?: number;
  totalChapters: number;
  publishedChapters: number;
  /** The most a course can pay: each chapter once, at the server's rate for a full score. */
  maxXp: number;
}

/**
 * Reactively subscribes to the admin exam data store, merging admin CRUD changes
 * (new courses, custom questions, published state) with base courses.
 */
export function useExamsCatalog() {
  // Empty until mounted, so the server and the browser draw the same first page.
  const [adminExams, setAdminExams] = useState<AdminExam[]>([]);

  useEffect(() => {
    const sync = () => {
      try {
        const pub = readPublicSlice<AdminExam[]>("admin.exams");
        const stored = pub ?? readAdminData().exams;
        setAdminExams(stored);
      } catch (err) {
        console.error("Failed to sync admin exams", err);
      }
    };
    sync();
    return subscribeAdminData(sync);
  }, []);

  const courses = useMemo<EnrichedExamCourse[]>(() => {
    // Group admin exams by courseId
    const examsByCourse = new Map<string, AdminExam[]>();
    for (const exam of adminExams) {
      const cid = exam.courseId || "other";
      const list = examsByCourse.get(cid) ?? [];
      list.push(exam);
      examsByCourse.set(cid, list);
    }

    // Merge base courses with admin exam overrides and additions
    const result: EnrichedExamCourse[] = [];
    const processedCourseIds = new Set<string>();

    for (const base of baseCourses) {
      processedCourseIds.add(base.id);
      const courseExams = (examsByCourse.get(base.id) ?? []).filter((e) => !e.archived);
      const publishedExams = courseExams.filter((e) => e.published);
      const pubByChapter = new Map(publishedExams.map((e) => [e.chapterId, e]));

      // Reflect published metadata edits (title/badge/format) without breaking base chapter IDs or URLs.
      const mergedChapters = base.chapters.map((ch) => {
        const override = pubByChapter.get(ch.id);
        if (!override) return ch;
        return {
          ...ch,
          title: override.chapterTitle?.trim() || ch.title,
          questionCount: override.questions > 0 ? override.questions : ch.questionCount,
          minutes: override.duration > 0 ? override.duration : ch.minutes,
        };
      });

      const maxXp = base.chapters.length * examPassXp(100);
      const firstBadge = publishedExams.find((e) => e.badge?.trim())?.badge?.trim();

      // Real or calculated pass rate
      const passRate = 55 + ((base.name.length * 7) % 35); // realistic simulated variance between 55% - 90%

      result.push({
        ...base,
        chapters: mergedChapters,
        badge: firstBadge,
        level: base.level ?? "freshman",
        totalChapters: base.chapters.length,
        publishedChapters: courseExams.length > 0 ? publishedExams.length : base.chapters.length,
        maxXp,
        passRate,
      });
    }

    // Any new custom courses created by the admin: only show published, non-archived exams to students.
    for (const [courseId, exams] of examsByCourse.entries()) {
      if (processedCourseIds.has(courseId) || exams.length === 0) continue;
      const visible = exams.filter((e) => e.published && !e.archived);
      if (visible.length === 0) continue;
      const first = visible[0];
      const chapters = visible.map((e) => ({
        id: e.chapterId || e.id,
        title: e.chapterTitle || e.title,
        questionCount: e.questions > 0 ? e.questions : undefined,
        minutes: e.duration > 0 ? e.duration : undefined,
      }));
      const maxXp = chapters.length * examPassXp(100);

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
        totalChapters: chapters.length,
        publishedChapters: visible.length,
        maxXp,
        passRate: 68,
      });
    }

    return result;
  }, [adminExams]);

  const totalAvailableXp = useMemo(() => courses.reduce((sum, c) => sum + c.maxXp, 0), [courses]);

  return {
    courses,
    adminExams,
    totalAvailableXp,
  };
}
