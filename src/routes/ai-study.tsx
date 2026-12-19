import { createFileRoute } from "@tanstack/react-router";
import { AIStudyWorkspace } from "@/components/ai-study/AIStudyWorkspace";
import { ComingSoonGate } from "@/components/coming-soon-gate";
import { SiteHeader } from "@/components/site-chrome";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";

export const Route = createFileRoute("/ai-study")({
  validateSearch: (search: Record<string, unknown>): { set?: string; tab?: string } => {
    const out: { set?: string; tab?: string } = {};
    if (typeof search.set === "string" && search.set.trim()) out.set = search.set.trim();
    if (typeof search.tab === "string" && search.tab.trim()) out.tab = search.tab.trim();
    return out;
  },
  head: () =>
    buildSeoHead({
      title: "AI Study Workspace, Smart Notes & Exam Quiz — Study2Earn",
      description:
        "Focused NotebookLM-inspired university study workspace with AI Tutor, Smart Notes, Active Recall Flashcards, and Exam Quiz Arena.",
      path: "/ai-study",
    }),
  component: AIStudyPage,
});

function AIStudyPage() {
  const { set, tab } = Route.useSearch();

  return (
    <ComingSoonGate pageKey="aiStudy">
      <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground transition-colors">
        <JsonLd
          data={buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "AI Study Workspace", path: "/ai-study" },
          ])}
        />
        <div className="shrink-0 print:hidden">
          <SiteHeader />
        </div>
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <AIStudyWorkspace
            initialSetId={set ?? null}
            initialTab={tab ?? null}
          />
        </main>
      </div>
    </ComingSoonGate>
  );
}
