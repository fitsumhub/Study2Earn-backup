import { createFileRoute } from "@tanstack/react-router";

import { PresentationLayout } from "@/components/presentation/PresentationLayout";

export const Route = createFileRoute("/presentation")({
  head: () => ({
    meta: [
      { title: "Study2Earn — Interactive Project Presentation" },
      {
        name: "description",
        content:
          "Interactive 30-slide presentation deck showcasing Study2Earn: AI-powered learning, gamified university exit-exam preparation, architecture, and roadmap.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PresentationLayout,
});
