import { createFileRoute, redirect } from "@tanstack/react-router";

import { parseExamSearch } from "@/lib/platform/exam-query";

/**
 * Legacy /past-exams index redirects seamlessly into the unified Blog & Past Papers hub
 * with tab=papers and any filter/search parameters preserved.
 */
export const Route = createFileRoute("/past-exams/")({
  validateSearch: (s: Record<string, unknown>) => parseExamSearch(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ deps }) => {
    throw redirect({
      to: "/blog",
      search: {
        tab: "papers" as const,
        ...deps.search,
      },
      statusCode: 301,
    });
  },
});
