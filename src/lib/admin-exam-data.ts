import type { AdminExam, AdminExamQuestion } from "@/lib/admin-types";
import { isDefaultLive } from "@/lib/exam-access";
import {
  buildQuestionBank,
  examCourses,
  getChapter,
  getCourseById,
  isBuiltInChapter,
  PASSING_SCORE,
  type ExamCourse,
} from "@/lib/exam-data";
import { readExamAttempts } from "@/hooks/use-exam-progress";
import { examPassXp } from "@/lib/business-rules";
import {
  evaluateExamQuality,
  getQuestionQualityIssues,
  shuffleQuestionOptions,
} from "@/lib/exam-quality";

export const EXAM_DIFFICULTIES = ["Easy", "Intermediate", "Advanced"] as const;

/* ── Real attempt analytics ─────────────────────────────────────────────────
 * Aggregated from the actual attempt records students generate — replaces the
 * seeded random `attempts` numbers that shipped with the demo data. */

export type ExamRealStats = {
  attempts: number;
  avgScore: number;
  passRate: number; // 0–100
  lastAttempt?: string; // ISO date
};

export function buildRealExamStats(): Map<string, ExamRealStats> {
  const map = new Map<string, { scores: number[]; passed: number; last?: string }>();
  for (const a of readExamAttempts()) {
    const key = `${a.courseId}:${a.chapterId}`;
    const agg = map.get(key) ?? { scores: [], passed: 0, last: undefined };
    agg.scores.push(a.score);
    if (a.passed) agg.passed += 1;
    if (!agg.last || a.date > agg.last) agg.last = a.date;
    map.set(key, agg);
  }
  const stats = new Map<string, ExamRealStats>();
  for (const [key, agg] of map) {
    const attempts = agg.scores.length;
    stats.set(key, {
      attempts,
      avgScore: Math.round(agg.scores.reduce((s, n) => s + n, 0) / attempts),
      passRate: Math.round((agg.passed / attempts) * 100),
      lastAttempt: agg.last,
    });
  }
  return stats;
}

export function realStatsKey(exam: Pick<AdminExam, "courseId" | "chapterId">) {
  return `${exam.courseId}:${exam.chapterId}`;
}

/* ── Question-bank health checks ────────────────────────────────────────────
 * Surfaced as badges in the exam list and inside the manager sheet so an
 * admin can't publish a broken exam without noticing. */

export function getQuestionIssues(q: AdminExamQuestion): string[] {
  return getQuestionQualityIssues(q).map((issue) => issue.message);
}

export type BankHealth = {
  ok: boolean;
  issues: string[];
  /** Non-blocking quality advisories (e.g. slight answer skew or missing explanations). */
  warnings: string[];
  brokenQuestions: number;
  templateCount: number;
};

export function getBankHealth(bank: AdminExamQuestion[], questionsPerAttempt: number): BankHealth {
  const report = evaluateExamQuality({
    id: "preview",
    questions: questionsPerAttempt,
    questionBank: bank,
  });
  return {
    ok: report.canPublish,
    issues: report.blocking.map((i) => i.message),
    warnings: report.warnings.map((w) => w.message),
    brokenQuestions: report.brokenCount,
    templateCount: report.templateCount,
  };
}

/** Shuffle each safe question's options while preserving the right answer. */
export function rebalanceQuestionOptions(questions: AdminExamQuestion[]): AdminExamQuestion[] {
  return shuffleQuestionOptions(questions).questions;
}

export function adminQuestionFromMc(q: {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}): AdminExamQuestion {
  return {
    id: q.id,
    question: q.question,
    options: [...q.options],
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  };
}

export function templateQuestionsForChapter(
  courseId: string,
  chapterId: string,
): AdminExamQuestion[] {
  if (!isBuiltInChapter(courseId, chapterId)) return [];
  const course = getCourseById(courseId);
  const chapter = getChapter(courseId, chapterId);
  if (!course || !chapter) return [];
  return buildQuestionBank(course, chapter).map(adminQuestionFromMc);
}

function difficultyForCourse(course: ExamCourse): string {
  if (course.durationMinutes >= 30) return "Advanced";
  if (course.durationMinutes >= 20) return "Intermediate";
  return "Easy";
}

export function buildExamFromChapter(
  course: ExamCourse,
  chapter: { id: string; title: string },
  index: number,
  published = false,
): AdminExam {
  const bank = buildQuestionBank(course, chapter).map(adminQuestionFromMc);
  return {
    id: `EX-${1000 + index}`,
    title: `${course.short} — ${chapter.title}`,
    subject: course.level === "exit" && course.department ? course.department : course.category,
    difficulty: difficultyForCourse(course),
    duration: course.durationMinutes,
    questions: course.questionsPerExam,
    published,
    courseId: course.id,
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    description:
      course.level === "exit"
        ? `National Exit Exam practice set for ${chapter.title} (${course.name}).`
        : `Chapter mock exam for ${chapter.title} (${course.name}).`,
    passScore: PASSING_SCORE,
    xpReward: examPassXp(100),
    etbReward: course.durationMinutes >= 30 ? 50 : 25,
    badge: index === 0 ? "Featured" : undefined,
    questionBank: bank,
    attempts: 0,
  };
}

/** One admin exam per course chapter — aligned with student /exams routes. */
export function buildDefaultAdminExams(): AdminExam[] {
  const exams: AdminExam[] = [];
  let index = 0;
  for (const course of examCourses) {
    for (const chapter of course.chapters) {
      exams.push(
        buildExamFromChapter(course, chapter, index, isDefaultLive(course.id, chapter.id)),
      );
      index += 1;
    }
  }
  return exams;
}

export function getCourseOptions() {
  return examCourses.map((c) => ({ id: c.id, name: c.name, category: c.category }));
}

export function getChapterOptions(courseId: string) {
  const course = getCourseById(courseId);
  return course?.chapters.map((ch) => ({ id: ch.id, title: ch.title })) ?? [];
}

export function mergeExamWithCourseDefaults(
  exam: Partial<AdminExam> & Pick<AdminExam, "id">,
): AdminExam {
  const defaults = buildDefaultAdminExams().find((e) => e.id === exam.id);
  const course = exam.courseId ? getCourseById(exam.courseId) : undefined;
  const chapter =
    exam.courseId && exam.chapterId ? getChapter(exam.courseId, exam.chapterId) : undefined;

  return {
    id: exam.id,
    title: exam.title ?? defaults?.title ?? "Untitled exam",
    subject: exam.subject ?? course?.category ?? defaults?.subject ?? "Common",
    difficulty: exam.difficulty ?? defaults?.difficulty ?? "Intermediate",
    duration: exam.duration ?? course?.durationMinutes ?? defaults?.duration ?? 60,
    questions: exam.questions ?? course?.questionsPerExam ?? defaults?.questions ?? 40,
    published: exam.published ?? defaults?.published ?? false,
    courseId: exam.courseId ?? defaults?.courseId ?? course?.id ?? "",
    chapterId: exam.chapterId ?? defaults?.chapterId ?? "",
    chapterTitle: exam.chapterTitle ?? chapter?.title ?? defaults?.chapterTitle ?? "",
    description: exam.description ?? defaults?.description ?? "",
    // One pass mark for every exam. Entries saved with another number never had any effect.
    passScore: PASSING_SCORE,
    xpReward: exam.xpReward ?? defaults?.xpReward ?? examPassXp(100),
    etbReward: exam.etbReward ?? defaults?.etbReward ?? 25,
    badge: exam.badge ?? defaults?.badge,
    ...(exam.customCourse ? { customCourse: exam.customCourse } : null),
    questionBank: exam.questionBank ?? defaults?.questionBank ?? [],
    attempts: exam.attempts ?? defaults?.attempts ?? 0,
    // Kept only when set: an exam that was never archived or edited has no such fields.
    ...(exam.archived ? { archived: true, archivedAt: exam.archivedAt } : null),
    ...(exam.updatedAt ? { updatedAt: exam.updatedAt } : null),
  };
}

/**
 * True when this is the only exam left for a built-in chapter. The catalog always lists built-in
 * chapters, so such an exam can be archived (hidden from students) but not deleted.
 */
export function isBuiltInExam(
  exam: Pick<AdminExam, "id" | "courseId" | "chapterId">,
  all: readonly Pick<AdminExam, "id" | "courseId" | "chapterId">[],
): boolean {
  if (!isBuiltInChapter(exam.courseId, exam.chapterId)) return false;
  return !all.some(
    (e) => e.id !== exam.id && e.courseId === exam.courseId && e.chapterId === exam.chapterId,
  );
}
