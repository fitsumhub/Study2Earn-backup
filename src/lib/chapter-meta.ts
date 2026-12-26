import type { ExamChapter, ExamCourse } from "@/lib/exam-data";
import { PASSING_SCORE } from "@/lib/exam-data";

export type ChapterMeta = {
  summary: string;
  objectives: string[];
  topics: string[];
  studyMinutes: number;
  examTips: string[];
};

export function getChapterMeta(
  course: ExamCourse,
  chapter: ExamChapter,
  chapterIndex: number,
): ChapterMeta {
  const moduleNum = chapterIndex + 1;
  const isExit = course.level === "exit";
  return {
    summary: isExit
      ? `${chapter.title} is a multi-subject practice paper for ${course.name}, covering core competencies of the degree. It is practice material, not an official Exit Exam paper.`
      : `${chapter.title} is module ${moduleNum} of ${course.name}. Its practice questions cover ${chapter.title.toLowerCase()}.`,
    objectives: isExit
      ? [
          `Simulate timed ${chapter.title} exam conditions across all core degree subjects`,
          "Practice competency-based, scenario, and calculation MCQs with worked explanations",
          "Spot weak areas across topics before sitting the real national exam",
          `Score ${PASSING_SCORE}% or higher to pass this yearly practice paper`,
        ]
      : [
          `Master the core concepts and terminology of ${chapter.title}`,
          `Apply module knowledge to scenario-based multiple-choice questions`,
          `Identify common misconceptions tested in exit exams`,
          `Score ${PASSING_SCORE}% or higher on the timed chapter mock exam`,
        ],
    topics: isExit
      ? [
          "Mixed questions from every core subject in the program",
          "Scenario-based application & problem-solving items",
          "Instant answer key with explanations after submission",
          "Randomized order on every attempt",
        ]
      : [
          `${chapter.title} — key definitions`,
          `${chapter.title} — theory & principles`,
          `${chapter.title} — worked examples`,
          `${chapter.title} — exit exam practice`,
        ],
    studyMinutes: Math.max(20, Math.round(course.durationMinutes * 1.5)),
    examTips: [
      `You have ${course.durationMinutes} minutes for ${course.questionsPerExam} MCQ questions`,
      "Questions and answer order change on every attempt",
      "Read all four options before selecting your answer",
      "Flag difficult questions mentally and return if time allows",
    ],
  };
}
