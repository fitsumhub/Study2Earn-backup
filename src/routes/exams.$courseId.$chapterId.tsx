import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { MockExamTaker } from "@/components/mock-exam-taker";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { getChapter, getCourseById } from "@/lib/exam-data";

export const Route = createFileRoute("/exams/$courseId/$chapterId")({
  head: ({ params }) => {
    const course = getCourseById(params.courseId);
    const chapter = getChapter(params.courseId, params.chapterId);
    return {
      meta: [
        {
          title:
            chapter && course
              ? `${chapter.title} — ${course.short} Mock Exam`
              : "Mock Exam — Study2Earn",
        },
        {
          name: "description",
          content: chapter
            ? course?.level === "exit"
              ? `Timed National Exit Exam practice set for ${chapter.title}.`
              : `Timed MCQ mock exam for ${chapter.title}.`
            : "Mock exam",
        },
      ],
    };
  },
  component: ChapterExamPage,
});

function ChapterExamPage() {
  const { courseId, chapterId } = Route.useParams();
  const course = getCourseById(courseId);
  const chapter = getChapter(courseId, chapterId);

  if (!course || !chapter) throw notFound();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[color:var(--s2e-night-1,#090e1a)] text-slate-900 dark:text-slate-100 transition-colors">
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Breadcrumbs
              items={[
                { label: "Mock Exams", to: "/exams" },
                { label: course.short, to: "/exams/$courseId", params: { courseId: course.id } },
                { label: chapter.title },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              asChild
            >
              <Link to="/exams/$courseId" params={{ courseId: course.id }}>
                <ArrowLeft className="size-3.5" />
                {course.short} exams
              </Link>
            </Button>
          </div>

          {/* Keyed so the next chapter starts clean instead of showing this one's result. */}
          <MockExamTaker key={`${course.id}:${chapter.id}`} course={course} chapter={chapter} />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
