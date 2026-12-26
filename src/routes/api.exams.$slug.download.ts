import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/** Counted, access-checked PDF download for a past exam (see exam-download-route.server.ts). */
export const Route = createFileRoute("/api/exams/$slug/download")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { handleExamDownload } = await import("@/server/http/exam-download-route.server");
        return handleExamDownload(request, params.slug);
      },
      HEAD: async ({ request, params }) => {
        const { handleExamDownload } = await import("@/server/http/exam-download-route.server");
        return handleExamDownload(request, params.slug);
      },
    },
  },
});
