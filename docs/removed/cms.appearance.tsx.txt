import { createFileRoute } from "@tanstack/react-router";

import { CmsPageHeader } from "@/components/cms/cms-shell";
import { ThemeStudio } from "@/components/theme/studio/ThemeStudio";

export const Route = createFileRoute("/cms/appearance")({
  head: () => ({ meta: [{ title: "Theme Management | Study2Earn Studio" }] }),
  component: AppearancePage,
});

function AppearancePage() {
  return (
    <div>
      <CmsPageHeader
        title="Theme Management"
        description="Choose, customise, preview and schedule the look of the whole platform. Administrators only."
      />
      <ThemeStudio />
    </div>
  );
}
