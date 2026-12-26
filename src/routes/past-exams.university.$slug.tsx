import { createFileRoute } from "@tanstack/react-router";

import {
  ExamLandingMissing,
  ExamLandingPage,
  landingHead,
  loadExamLanding,
  parseLandingSearch,
} from "@/components/platform/exam-landing";
import type { ExamSearch } from "@/lib/platform/exam-query";

export const Route = createFileRoute("/past-exams/university/$slug")({
  validateSearch: (s: Record<string, unknown>): ExamSearch => parseLandingSearch(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ params, deps }) => loadExamLanding("university", params.slug, deps.search),
  head: ({ loaderData }) => landingHead("university", loaderData),
  notFoundComponent: ExamLandingMissing,
  component: Page,
});

function Page() {
  return <ExamLandingPage kind="university" data={Route.useLoaderData()} />;
}
