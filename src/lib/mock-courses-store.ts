/**
 * Browser draft store & React hooks for dynamic Mock Exam courses.
 *
 * - Admin screens use `useMockCoursesAdmin()`, which edits `study2earn-mock-courses` in
 *   localStorage until published via "Save changes".
 * - Student screens use `readPublicMockCourseConfigs()`, which reads strictly from the server's
 *   published slice (`readPublicSlice("mock-courses")`) so unpublished drafts never leak.
 */
import { useEffect, useMemo, useState } from "react";

import { examCourses } from "@/lib/exam-data";
import {
  mergeMockCourses,
  sanitizeMockCourseConfigs,
  type MockCourseChapterDef,
  type MockCourseConfig,
} from "@/lib/mock-courses";
import { readPublicSlice } from "@/lib/publish-client";

export * from "@/lib/mock-courses";

export const MOCK_COURSES_STORAGE_KEY = "study2earn-mock-courses";
export const MOCK_COURSES_CHANGE_EVENT = "mock-courses-change";

export function readMockCourseConfigs(): MockCourseConfig[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MOCK_COURSES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeMockCourseConfigs(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeMockCourseConfigs(configs: MockCourseConfig[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MOCK_COURSES_STORAGE_KEY, JSON.stringify(configs));
  window.dispatchEvent(new Event(MOCK_COURSES_CHANGE_EVENT));
}

export function readPublicMockCourseConfigs(): MockCourseConfig[] {
  const slice = readPublicSlice<unknown>("mock-courses");
  return sanitizeMockCourseConfigs(slice);
}

export function subscribeMockCourses(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === MOCK_COURSES_STORAGE_KEY || e.key === null) cb();
  };
  window.addEventListener(MOCK_COURSES_CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MOCK_COURSES_CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Admin draft hook — reads and mutates the browser's `study2earn-mock-courses` slice. */
export function useMockCoursesAdmin() {
  const [configs, setConfigs] = useState<MockCourseConfig[]>(() => readMockCourseConfigs());

  useEffect(() => {
    const sync = () => setConfigs(readMockCourseConfigs());
    sync();
    return subscribeMockCourses(sync);
  }, []);

  const saveAll = (next: MockCourseConfig[]) => {
    const clean = sanitizeMockCourseConfigs(next);
    setConfigs(clean);
    writeMockCourseConfigs(clean);
  };

  const upsertCourse = (config: MockCourseConfig) => {
    const next = [...readMockCourseConfigs()];
    const idx = next.findIndex((c) => c.id === config.id);
    const stamped: MockCourseConfig = { ...config, updatedAt: new Date().toISOString() };
    if (idx >= 0) next[idx] = stamped;
    else next.push(stamped);
    saveAll(next);
  };

  const removeCourseConfig = (courseId: string) => {
    saveAll(readMockCourseConfigs().filter((c) => c.id !== courseId));
  };

  const ensureChapterOnCourse = (courseId: string, chapter: MockCourseChapterDef) => {
    const existing = readMockCourseConfigs();
    const idx = existing.findIndex((c) => c.id === courseId);
    if (idx >= 0) {
      const target = existing[idx];
      if (target.chapters.some((ch) => ch.id === chapter.id && !ch.removed)) return;
      const nextCh = target.chapters.some((ch) => ch.id === chapter.id)
        ? target.chapters.map((ch) =>
            ch.id === chapter.id ? { ...ch, ...chapter, removed: false } : ch,
          )
        : [...target.chapters, { id: chapter.id, title: chapter.title }];
      upsertCourse({ ...target, chapters: nextCh });
      return;
    }
    const base = examCourses.find((c) => c.level !== "exit" && c.id === courseId);
    if (!base) return;
    const baseCh = base.chapters.map((ch) => ({ id: ch.id, title: ch.title }));
    if (baseCh.some((ch) => ch.id === chapter.id)) return;
    upsertCourse({
      id: base.id,
      name: base.name,
      short: base.short,
      courseCode: base.courseCode,
      category: base.category,
      durationMinutes: base.durationMinutes,
      questionsPerExam: base.questionsPerExam,
      coverUrl: base.coverUrl,
      chapters: [...baseCh, { id: chapter.id, title: chapter.title }],
      isBuiltInOverride: true,
    });
  };

  const courses = useMemo(
    () => mergeMockCourses(examCourses, configs, { includeArchived: true }),
    [configs],
  );

  return {
    configs,
    courses,
    upsertCourse,
    removeCourseConfig,
    ensureChapterOnCourse,
    saveAll,
  };
}
