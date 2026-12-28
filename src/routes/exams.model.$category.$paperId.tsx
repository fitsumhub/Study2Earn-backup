import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, RotateCcw } from "lucide-react";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { MockExamTaker } from "@/components/mock-exam-taker";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { useModelCatalog } from "@/hooks/use-model-catalog";
import { getModelCategory, modelCourseFor } from "@/lib/model-exams";

export const Route = createFileRoute("/exams/model/$category/$paperId")({
  head: () => ({
    meta: [
      { title: "Model Exam — Study2Earn" },
      {
        name: "description",
        content: "Timed practice paper. Not an official Ministry of Education exam.",
      },
    ],
  }),
  component: ModelPaperPage,
});

function ModelPaperPage() {
  const { category: categoryId, paperId } = Route.useParams();
  const meta = getModelCategory(categoryId);
  const catalog = useModelCatalog();

  if (!meta) throw notFound();

  const category = catalog.data?.categories.find((c) => c.id === meta.id);
  const paper = category?.papers.find((p) => p.id === paperId);
  const course =
    category && paper
      ? modelCourseFor(meta, category.papers, {
          questions: category.questions,
          minutes: category.minutes,
        })
      : null;
  const chapter = course?.chapters.find((ch) => ch.id === paperId);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[color:var(--s2e-night-1,#090e1a)] text-slate-900 dark:text-slate-100 transition-colors">
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Breadcrumbs
              items={[
                { label: "Mock Exams", to: "/exams" },
                { label: "Model Exams", to: "/exams" },
                { label: meta.name, to: "/exams/model/$category", params: { category: meta.id } },
                { label: chapter?.title ?? "Paper" },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              asChild
            >
              <Link to="/exams/model/$category" params={{ category: meta.id }}>
                <ArrowLeft className="size-3.5" />
                {meta.name} papers
              </Link>
            </Button>
          </div>

          {catalog.isError ? (
            <div
              role="alert"
              className="rounded-3xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-8 text-center"
            >
              <p className="font-bold text-slate-900 dark:text-white">Could not load this paper.</p>
              <Button className="mt-4 gap-2 cursor-pointer" onClick={() => void catalog.refetch()}>
                <RotateCcw className="size-3.5" /> Try again
              </Button>
            </div>
          ) : catalog.isPending ? (
            <div
              aria-busy="true"
              aria-label="Loading paper"
              className="h-96 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800"
            />
          ) : !course || !chapter ? (
            // A paper id that no longer exists (the banks changed): send the student back to the list.
            <div className="rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="font-bold text-slate-900 dark:text-white">
                This paper is no longer available.
              </p>
              <Button asChild className="mt-4">
                <Link to="/exams/model/$category" params={{ category: meta.id }}>
                  See the {meta.name} papers
                </Link>
              </Button>
            </div>
          ) : (
            /* Keyed so the next paper starts clean instead of showing this one's result. */
            <MockExamTaker key={`${course.id}:${chapter.id}`} course={course} chapter={chapter} />
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
