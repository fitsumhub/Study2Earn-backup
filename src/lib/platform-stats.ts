import { hasDedicatedPdf } from "@/lib/book-pdfs";
import { RULES } from "@/lib/business-rules";
import { examCourses } from "@/lib/exam-data";
import { libraryBooks } from "@/lib/mock-data";

/** Count of universities seeded into the Postgres `universities` table (`taxonomy.ts`). */
export const DB_UNIVERSITY_COUNT = 45;

export function getPlatformStats() {
  const bookCount = libraryBooks.filter(
    (b) => b.published !== false && (b.resourceType === "sample" || hasDedicatedPdf(b)),
  ).length;
  const courseCount = examCourses.length;
  const chapterExamCount = examCourses.reduce((sum, course) => sum + course.chapters.length, 0);
  return {
    bookCount,
    courseCount,
    chapterExamCount,
    universityCount: DB_UNIVERSITY_COUNT,
    passMarkPercent: RULES.examPassPercent,
  };
}
