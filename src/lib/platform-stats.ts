import { hasDedicatedPdf } from "@/lib/book-pdfs";
import { RULES } from "@/lib/business-rules";
import { examCourses } from "@/lib/exam-data";
import { libraryBooks } from "@/lib/mock-data";

/** Count of universities seeded into the Postgres `universities` table (`taxonomy.ts`). */
export const DB_UNIVERSITY_COUNT = 45;

export function getPlatformStats(liveKeys?: ReadonlyArray<string> | ReadonlySet<string>) {
  const bookCount = libraryBooks.filter(
    (b) => b.published !== false && (b.resourceType === "sample" || hasDedicatedPdf(b)),
  ).length;
  const liveSet =
    liveKeys instanceof Set ? liveKeys : new Set<string>(Array.isArray(liveKeys) ? liveKeys : []);
  let courseCount = 0;
  let chapterExamCount = 0;
  for (const course of examCourses) {
    let liveInCourse = 0;
    for (const ch of course.chapters) {
      if (liveSet.has(`${course.id}:${ch.id}`)) liveInCourse++;
    }
    if (liveInCourse > 0) {
      courseCount++;
      chapterExamCount += liveInCourse;
    }
  }
  return {
    bookCount,
    courseCount,
    chapterExamCount,
    universityCount: DB_UNIVERSITY_COUNT,
    passMarkPercent: RULES.examPassPercent,
  };
}
