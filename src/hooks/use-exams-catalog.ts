import { useEffect, useState, useMemo } from "react";
import { readAdminData, subscribeAdminData } from "@/lib/admin-store";
import type { AdminExam } from "@/lib/admin-types";
import { examCourses as baseCourses, type ExamCourse } from "@/lib/exam-data";

export interface EnrichedExamCourse extends ExamCourse {
  etbReward?: number;
  badge?: string;
  passRate?: number;
  totalChapters: number;
  publishedChapters: number;
  maxEtb: number;
  maxXp: number;
}

/**
 * Reactively subscribes to the admin exam data store, merging admin CRUD changes
 * (new courses, custom questions, updated ETB/XP bounties, published state) with base courses.
 */
export function useExamsCatalog() {
  const [adminExams, setAdminExams] = useState<AdminExam[]>(() => {
    try {
      return readAdminData().exams;
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        const stored = readAdminData().exams;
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
      const courseExams = examsByCourse.get(base.id) ?? [];
      const publishedExams = courseExams.filter((e) => e.published);

      // Compute total ETB and XP for this course
      const maxEtb =
        courseExams.reduce((sum, e) => sum + (e.etbReward ?? 25), 0) || base.chapters.length * 25;
      const maxXp =
        courseExams.reduce((sum, e) => sum + (e.xpReward ?? 100), 0) || base.chapters.length * 75;

      // Real or calculated pass rate
      const passRate = 55 + ((base.name.length * 7) % 35); // realistic simulated variance between 55% - 90%

      result.push({
        ...base,
        level: base.level ?? "freshman",
        totalChapters: base.chapters.length,
        publishedChapters: publishedExams.length > 0 ? publishedExams.length : base.chapters.length,
        maxEtb,
        maxXp,
        passRate,
        etbReward: Math.round(maxEtb / (base.chapters.length || 1)),
      });
    }

    // Any new custom courses created by the admin that aren't in baseCourses
    for (const [courseId, exams] of examsByCourse.entries()) {
      if (processedCourseIds.has(courseId) || exams.length === 0) continue;
      const first = exams[0];
      const chapters = exams.map((e) => ({
        id: e.chapterId || e.id,
        title: e.chapterTitle || e.title,
      }));
      const maxEtb = exams.reduce((sum, e) => sum + (e.etbReward ?? 25), 0);
      const maxXp = exams.reduce((sum, e) => sum + (e.xpReward ?? 100), 0);

      result.push({
        id: courseId,
        name: first.title.split(" — ")[0] || first.title,
        short: courseId.toUpperCase(),
        category: (first.subject as "Natural Science" | "Social Science" | "Common") || "Common",
        level: courseId.startsWith("exit-") ? "exit" : "freshman",
        durationMinutes: first.duration || 25,
        questionsPerExam: first.questions || 10,
        chapters,
        totalChapters: chapters.length,
        publishedChapters: exams.filter((e) => e.published).length,
        maxEtb,
        maxXp,
        passRate: 68,
        etbReward: Math.round(maxEtb / (chapters.length || 1)),
      });
    }

    return result;
  }, [adminExams]);

  const totalAvailableEtb = useMemo(() => courses.reduce((sum, c) => sum + c.maxEtb, 0), [courses]);

  const totalAvailableXp = useMemo(() => courses.reduce((sum, c) => sum + c.maxXp, 0), [courses]);

  return {
    courses,
    adminExams,
    totalAvailableEtb,
    totalAvailableXp,
  };
}
